from uuid import uuid4
import logging
import json
import pymongo
from typing_extensions import Annotated
import pandas as pd
import math

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import BackgroundTasks, Depends, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse
from gridfs import NoFile

from config.database import (
    user_collection,
    dataset_collection,
    analytics_entries_collection,
    db,
)
from middleware.requireAuth import require_auth
from middleware.requireRole import require_role
from schema.datasetSchema import individual_dataset, list_datasets
from helpers.dateTimeHelpers import get_ph_datetime
from helpers.datasetImportHelpers import (
    RAW_DATASET_REQUIRED_HEADERS,
    normalize_csv_header,
    is_template_dataset,
    normalize_dataset_dates,
    validate_dataset_required_values,
    dataset_upload_limit_bytes,
)
from helpers.fileStorageHelpers import GridFSFileStore, safe_filename, file_download_response
from helpers.analyticsEntryHelpers import (
    build_social_media_analytics_entries,
    get_valid_analytics_entries,
)
from helpers.languageDetectionHelpers import detect_languages
from helpers.diseaseDetectionHelpers import detect_diseases
from helpers.analyticsSentimentHelpers import run_sentiment_processing
from helpers.processingJobHelpers import (
    ProcessingLease, ProcessingLeaseLost, new_processing_job, job_guard, utc_now,
    live_lease_guard, INTERRUPTED_MESSAGE,
)

from collections import Counter, defaultdict

DATASET_FILE_BUCKET = "dataset_files"
logger = logging.getLogger(__name__)


def get_dataset_file_store():
    return GridFSFileStore(db, DATASET_FILE_BUCKET)

def run_dataset_processing_job(dataset_id: str, job_id: str):
    object_id = ObjectId(dataset_id)
    worker_id = str(uuid4())
    try:
        claimed = dataset_collection.update_one({
            "_id": object_id, "dataset_type": "RAW", "dataset_status": "QUEUED",
            **job_guard(job_id, require_live=True),
        }, {"$set": {
            "dataset_status": "PROCESSING", "processing_error": "",
            "processing_started_at": get_ph_datetime(), "processed_at": None,
            "processing_job.worker_id": worker_id,
        }})
        if not claimed.matched_count:
            return
        with ProcessingLease(
            dataset_collection, "dataset_status", job_id, worker_id,
            related_collection=analytics_entries_collection, dataset_id=dataset_id,
            scope={"_id": object_id},
        ) as lease:
            lease.ensure_active()
            owned_dataset = dataset_collection.find_one({"_id": object_id, **lease.guard()})
            if not owned_dataset:
                raise ProcessingLeaseLost(INTERRUPTED_MESSAGE)
            analytics_entries_collection.update_many({
                "dataset_id": dataset_id, "source_type": "social_media",
                "$or": [
                    {"dataset_processing_job": {"$exists": False}},
                    {"dataset_processing_job.id": job_id, "dataset_processing_job.worker_id": worker_id},
                    {"dataset_processing_job.lease_expires_at": {"$lte": utc_now()}},
                ],
            }, {"$set": {"dataset_processing_job": owned_dataset["processing_job"]}})

            entries = list(
                analytics_entries_collection.find(
                    {
                        "dataset_id": dataset_id,
                        "source_type": "social_media",
                    }
                ).sort("_id", pymongo.ASCENDING)
            )

            if not entries:
                raise RuntimeError(
                    "Dataset has no social-media analytics entries to process."
                )

            texts = [
                entry["text"]
                for entry in entries
            ]

            language_predictions = detect_languages(texts)
            disease_predictions = detect_diseases(texts)

            completed_at = get_ph_datetime()
            language_counts = Counter()
            disease_counts = Counter()
            location_language_counts = defaultdict(Counter)
            updates = []

            for entry, language_prediction, disease_prediction in zip(
                entries,
                language_predictions,
                disease_predictions,
                strict=True,
            ):
                is_supported = language_prediction["is_supported"]
                language = (
                    language_prediction["language"]
                    if is_supported
                    else ""
                )

                disease_labels = disease_prediction["labels"]
                disease_counts.update(disease_labels)

                detection_status = (
                    "completed" if is_supported else "unsupported"
                )

                if is_supported:
                    language_counts[language] += 1

                    location = entry.get("location") or {}
                    raw_location = str(location.get("raw") or "").strip()

                    if raw_location:
                        location_language_counts[raw_location][language] += 1

                updates.append(
                    pymongo.UpdateOne(
                        {
                            "_id": entry["_id"],
                            "dataset_id": dataset_id,
                            "source_type": "social_media",
                            "dataset_processing_job.id": job_id,
                            "dataset_processing_job.worker_id": worker_id,
                            **live_lease_guard("dataset_processing_job"),
                        },
                        {
                            "$set": {
                                "language": language,
                                "analysis.language_detection": {
                                    "status": detection_status,
                                    "detection_source": language_prediction["detection_source"],
                                    "confidence": (
                                        language_prediction["confidence"]
                                        if is_supported
                                        else None
                                    ),
                                    "completed_at": completed_at,
                                },
                                "analysis.disease_labels": disease_labels,
                                "analysis.disease_probabilities": (
                                    disease_prediction["probabilities"]
                                ),
                                "analysis.disease_classification": {
                                    "status": "completed",
                                    "thresholds_used": (
                                        disease_prediction["thresholds_used"]
                                    ),
                                    "model_version": (
                                        disease_prediction["model_version"]
                                    ),
                                    "completed_at": completed_at,
                                },
                                "analysis.symptoms": disease_prediction["symptoms"],
                                "analysis.symptom_extraction": {
                                    "status": "completed",
                                    "model_version": (
                                        disease_prediction["symptom_model_version"]
                                    ),
                                    "completed_at": completed_at,
                                },
                                "analysis_status": "PROCESSED",
                                "analysis_error": "",
                                "analyzed_at": completed_at,
                                "updated_at": completed_at,
                            }
                        },
                    )
                )

            lease.ensure_active()
            update_result = analytics_entries_collection.bulk_write(updates)

            if update_result.matched_count != len(entries):
                raise RuntimeError(
                    "Not all analytics entries were updated."
                )

            # Clear child ownership before making the dataset processable again.
            analytics_entries_collection.update_many({
                "dataset_id": dataset_id,
                "dataset_processing_job.id": job_id,
                "dataset_processing_job.worker_id": worker_id,
            }, {"$unset": {"dataset_processing_job": ""}})
            finished = dataset_collection.update_one(
                {"_id": object_id, **lease.guard()},
                {
                    "$set": {
                        "dataset_status": "PROCESSED",
                        "languages": sorted(language_counts),
                        "language_counts": dict(language_counts),
                        "diseases": sorted(disease_counts),
                        "disease_counts": dict(disease_counts),
                        "location_language_counts": {
                            location: dict(counts)
                            for location, counts in location_language_counts.items()
                        },
                        "processing_error": "",
                        "processed_at": completed_at,
                    }
                },
            )

            if not finished.matched_count:
                raise ProcessingLeaseLost(INTERRUPTED_MESSAGE)

    except Exception as error:
        # A stale worker may fail only its own attempt, never a later retry.
        analytics_entries_collection.update_many({
            "dataset_id": dataset_id,
            "dataset_processing_job.id": job_id,
            "dataset_processing_job.worker_id": worker_id,
        }, {"$unset": {"dataset_processing_job": ""}})
        dataset_collection.update_one({
            "_id": object_id, "dataset_status": "PROCESSING",
            **job_guard(job_id, worker_id),
        }, {"$set": {
            "dataset_status": "FAILED", "processing_error": str(error),
            "processed_at": get_ph_datetime(),
        }})
        return

    # Sentiment has its own status/retry handling; it cannot fail a completed dataset.
    try:
        run_sentiment_processing(analytics_entries_collection, [entry["_id"] for entry in entries])
    except Exception:
        logging.getLogger(__name__).exception("Sentiment processing failed after dataset processing completed")




"""
@desc     Upload a single dataset
route     POST api/datasets/upload
@access   Private
"""


def upload_dataset(
    file: UploadFile,
    current_user: Annotated[dict, Depends(require_role(["Admin", "SUPERADMIN"]))],
):
    dataset_data = {"user_id": str(current_user["_id"])}

    to_encode = dict(dataset_data).copy()

    # Check if id is valid object ID
    if not ObjectId.is_valid(to_encode["user_id"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to upload dataset",
        )

    user_data = user_collection.find_one({"_id": ObjectId(to_encode["user_id"])})

    if not user_data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to upload dataset",
        )

    original_filename = safe_filename(file.filename)
    if not original_filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select a CSV file.",
        )

    source = file.file
    source.seek(0, 2)
    file_size = source.tell()
    source.seek(0)
    max_bytes = dataset_upload_limit_bytes()
    if file_size > max_bytes:
        raise HTTPException(413, f"CSV file exceeds the {max_bytes // (1024 * 1024)} MiB upload limit.")

    try:
        raw_dataset_df = pd.read_csv(source, dtype=str, keep_default_na=False)
    except pd.errors.EmptyDataError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file is empty",
        )
    except (pd.errors.ParserError, UnicodeDecodeError) as error:
        raise HTTPException(400, "Unable to read this CSV. Save it as a UTF-8 CSV and try again.") from error
    
    # Check if there is missing headers
    raw_dataset_df.columns = [
        normalize_csv_header(column) for column in raw_dataset_df.columns
    ]

    missing_headers = [
        header
        for header in RAW_DATASET_REQUIRED_HEADERS
        if header not in raw_dataset_df.columns
    ]

    if missing_headers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required columns: {', '.join(missing_headers)}",
        )

    unexpected_headers = [
        header
        for header in raw_dataset_df.columns
        if header not in RAW_DATASET_REQUIRED_HEADERS
    ]

    if unexpected_headers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unexpected columns: {', '.join(unexpected_headers)}",
        )
    
    # remove blank comma rows
    raw_dataset_df = raw_dataset_df.replace(r"^\s*$", pd.NA, regex=True)

    raw_dataset_df = raw_dataset_df.dropna(
        subset=RAW_DATASET_REQUIRED_HEADERS,
        how="all",
    )

    raw_dataset_df = raw_dataset_df.fillna("")

    if raw_dataset_df.empty:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file has no data rows.",
        )

    # Check if uploaded is same as template
    if is_template_dataset(raw_dataset_df):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please replace all sample template rows with real scraped data before uploading.",
        )

    try:
        validate_dataset_required_values(raw_dataset_df)
        raw_dataset_df = normalize_dataset_dates(raw_dataset_df)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    # count rows
    num_of_rows = len(raw_dataset_df)

    # language metadata is populated when the dataset is processed.
    languages = []
    language_counts = {}
    location_language_counts = {}

    # preview atleast 5% of total rows
    preview_row_count = 0
    
    if num_of_rows > 0:
        preview_row_count = min(
            num_of_rows,
            max(10, math.ceil(num_of_rows * 0.05)),
        )

    preview_headers = "+".join(RAW_DATASET_REQUIRED_HEADERS)

    preview_data = raw_dataset_df[RAW_DATASET_REQUIRED_HEADERS].head(preview_row_count).to_json(
        orient="records"
    )

    dataset_id = ObjectId()
    filename = f"{dataset_id}-{original_filename}"
    to_encode.update(
        {
            "_id": dataset_id,
            "user_name": f"{user_data['first_name']} {user_data['last_name']}",
            "filename": filename,
            "original_filename": original_filename,
            "file_size": file_size,
            "num_of_rows": num_of_rows,
            "languages": languages,
            "language_counts": language_counts,
            "location_language_counts": location_language_counts,
            "preview_row_count": preview_row_count,
            "preview_headers": str(preview_headers),
            "preview_data": json.dumps(preview_data),
            "dataset_type": "RAW",
            "dataset_status": "UPLOADED",
            "description": "",
            "processing_error": "",
            "queued_at": None,
            "processing_started_at": None,
            "processed_at": None,
            "created_at": get_ph_datetime(),
        }
    )

    analytics_entries = get_valid_analytics_entries(
        build_social_media_analytics_entries(
            raw_dataset_df=raw_dataset_df,
            dataset_id=dataset_id,
            uploaded_by=user_data["_id"],
        )
    )

    if len(analytics_entries) != num_of_rows:
        raise HTTPException(400, "Some CSV rows could not be imported. Check their IDs, text and dates.")
    to_encode["analytics_entry_count"] = len(analytics_entries)

    source.seek(0)
    store = get_dataset_file_store()
    try:
        original_file = store.upload(
            source, original_filename, "text/csv", max_bytes=max_bytes,
            metadata={"dataset_id": str(dataset_id), "uploaded_by": to_encode["user_id"]},
        )
    except HTTPException:
        raise
    except Exception as error:
        logger.error("Dataset file upload failed (%s)", type(error).__name__)
        raise HTTPException(503, "Unable to save the original CSV. Please try again.") from error
    to_encode["original_file"] = original_file
    try:
        # Publish the dataset only after its original and all imported rows exist.
        analytics_entries_collection.insert_many(analytics_entries)
        dataset_collection.insert_one(dict(to_encode))
    except Exception as error:
        try:
            # An acknowledged timeout may still have committed the final insert.
            published = dataset_collection.find_one({"_id": dataset_id})
            if not published:
                analytics_entries_collection.delete_many({"dataset_id": str(dataset_id), "source_type": "social_media"})
                store.delete(original_file["fileId"])
            elif published.get("original_file") != original_file:
                raise RuntimeError("Dataset reference changed during upload")
            else:
                return JSONResponse(status_code=200, content={"message": "Dataset uploaded successfully"})
        except Exception as cleanup_error:
            logger.error("Dataset upload cleanup deferred for %s (%s)", dataset_id, type(cleanup_error).__name__)
        logger.error("Dataset import failed for %s (%s)", dataset_id, type(error).__name__)
        raise HTTPException(503, "Unable to complete the dataset upload. Please try again.") from error

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content={"message": "Dataset uploaded successfully"},
    )


async def process_dataset(
    background_tasks: BackgroundTasks,
    id: str,
    current_user: Annotated[dict, Depends(require_role(["Admin", "SUPERADMIN"]))],
):
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid dataset ID",
        )
    
    dataset_data = dataset_collection.find_one({"_id": ObjectId(id)})

    if not dataset_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )
    
    if current_user["user_type"] != "SUPERADMIN":
        if str(dataset_data.get("user_id")) != str(current_user["_id"]):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to process this dataset.",
            )
        
    if dataset_data.get("dataset_type") != "RAW":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only raw datasets can be processed.",
        )
    
    if dataset_data.get("dataset_status") == "DELETING":
        raise HTTPException(409, "This dataset is being deleted.")

    if dataset_data.get("dataset_status") in ["QUEUED", "PROCESSING"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dataset is already queued or processing.",
        )
    
    job = new_processing_job()
    queued = dataset_collection.update_one(
        {"_id": ObjectId(id), "dataset_type": "RAW", "dataset_status": {"$nin": ["QUEUED", "PROCESSING", "DELETING"]}},
        {
            "$set": {
                "dataset_status": "QUEUED",
                "processing_job": job,
                "queued_at": get_ph_datetime(),
                "processing_started_at": None,
                "processing_error": "",
                "processed_at": None,
            }
        },
    )

    if not queued.matched_count:
        raise HTTPException(status_code=409, detail="Dataset is already queued or processing.")
    background_tasks.add_task(run_dataset_processing_job, id, job["id"])

    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={"message": "Dataset queued for processing"},
    )


"""
@desc     Download an original CSV by dataset ID
route     GET api/datasets/download/{id}
@access   Private
"""


def download_dataset(
    id: str,
    current_user: Annotated[dict, Depends(require_role(["Admin", "SUPERADMIN"]))],

):
    # Check if there is id
    if not id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Error downloading dataset...",
        )

    # Check if id is valid object ID
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Failed to download dataset"
        )

    # Check if data exists in database
    dataset_data = dataset_collection.find_one({"_id": ObjectId(id)})

    if not (dataset_data):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found"
        )

    if current_user["user_type"] != "SUPERADMIN":
        if str(dataset_data.get("user_id")) != str(current_user["_id"]):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to download this dataset.",
            )

    if dataset_data.get("dataset_status") == "DELETING":
        raise HTTPException(409, "This dataset is being deleted.")
    original_file = dataset_data.get("original_file") or {}
    if not original_file.get("fileId"):
        raise HTTPException(404, "The original CSV is unavailable for this older upload. Please contact your administrator.")
    try:
        stored = get_dataset_file_store().open(original_file["fileId"])
    except (NoFile, InvalidId, ValueError, TypeError) as error:
        raise HTTPException(404, "The original CSV could not be found.") from error
    except pymongo.errors.PyMongoError as error:
        raise HTTPException(503, "Unable to download the original CSV. Please try again.") from error
    metadata = stored.metadata or {}
    if (
        metadata.get("dataset_id") != str(dataset_data["_id"]) or not metadata.get("verified")
        or stored.length != original_file.get("size")
        or metadata.get("sha256") != original_file.get("sha256")
    ):
        stored.close()
        raise HTTPException(404, "The original CSV could not be verified.")
    return file_download_response(
        stored, dataset_data.get("original_filename") or stored.filename, "text/csv",
    )


"""
@desc     Fetch all datasets
route     GET api/datasets
@access   Private
"""


def fetch_datasets(
    current_user_id: Annotated[str, Depends(require_auth)],
):
    current_user = user_collection.find_one(
        {"_id": ObjectId(current_user_id)},
        {"user_type": 1, "role_label": 1},
    )

    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session is invalid. Please sign in again.",
        )

    if current_user.get("user_type") == "SUPERADMIN":
        query = {}
    elif current_user.get("role_label") == "Admin":
        query = {"user_id": current_user_id}
    else:
        return []

    datasets = dataset_collection.find(query).sort(
        "created_at",
        pymongo.DESCENDING,
    )

    return list_datasets(datasets)


"""
@desc     Fetch all datasets uploaded by a specific user
route     GET api/datasets/user/{user_id}
@access   Private
"""


def fetch_datasets_by_user(
    user_id: str,
    current_user_id: Annotated[str, Depends(require_auth)],
):
    if not ObjectId.is_valid(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID.",
        )

    if ObjectId(user_id) != ObjectId(current_user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot request another account's dataset list.",
        )

    return fetch_datasets(current_user_id)


"""
@desc     Delete a single dataset
route     DELETE api/datasets/{id}
@access   Private
"""


def _delete_dataset_record(dataset_data):
    object_id = dataset_data["_id"]
    # Claim before cleanup so processing cannot start midway through deletion.
    claimed = dataset_collection.find_one_and_update(
        {"_id": object_id, "dataset_status": {"$nin": ["QUEUED", "PROCESSING"]}},
        {"$set": {"dataset_status": "DELETING"}},
        return_document=pymongo.ReturnDocument.AFTER,
    )
    if not claimed:
        raise HTTPException(409, "This dataset is queued or processing. Wait for processing to finish before deleting it.")
    try:
        original_file = claimed.get("original_file") or {}
        if original_file.get("fileId"):
            store = get_dataset_file_store()
            try:
                with store.open(original_file["fileId"]) as stored:
                    if (stored.metadata or {}).get("dataset_id") != str(object_id):
                        raise ValueError("Original file belongs to a different dataset")
            except NoFile:
                pass  # A previous deletion attempt may already have removed it.
            store.delete(original_file["fileId"])
        analytics_entries_collection.delete_many({"dataset_id": str(object_id), "source_type": "social_media"})
        dataset_collection.delete_one({"_id": object_id, "dataset_status": "DELETING"})
    except Exception as error:
        # Keep the reference until every cleanup step succeeds; retry is safe.
        logger.error("Dataset deletion incomplete for %s (%s)", object_id, type(error).__name__)
        raise HTTPException(503, "Dataset deletion could not finish. Please retry.") from error


def delete_dataset(
    id: str,
    current_user: Annotated[
        dict,
        Depends(require_role(["Admin", "SUPERADMIN"])),
    ],
):
    # Check if there is id
    if not id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Error deleting dataset...",
        )

    # Check if id is valid object ID
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Failed to delete dataset"
        )

    # Check if data exists in database
    dataset_data = dataset_collection.find_one({"_id": ObjectId(id)})

    if not (dataset_data):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found"
        )
    
    if current_user["user_type"] != "SUPERADMIN":
        if str(dataset_data.get("user_id")) != str(current_user["_id"]):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to delete this dataset.",
            )

    _delete_dataset_record(dataset_data)

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content={
            "message": "Dataset deleted successfully",
            "dataset": individual_dataset(dataset_data),
        },
    )


"""
@desc     Delete all datasets
route     DELETE api/datasets/all-datasets
@access   Private
"""


def delete_all_datasets(
    current_user: Annotated[
        dict,
        Depends(require_role(["SUPERADMIN"])),
    ]
):  
    datasets_to_delete = list(
        dataset_collection.find({}, {"_id": 1, "dataset_status": 1})
    )

    if any(dataset.get("dataset_status") in {"QUEUED", "PROCESSING"} for dataset in datasets_to_delete):
        raise HTTPException(409, "Some datasets are queued or processing. Wait for processing to finish before deleting all datasets.")
    # Snapshot only: never drop the bucket or delete files from concurrent uploads.
    for dataset in datasets_to_delete:
        _delete_dataset_record(dataset)

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content={"message": "All datasets deleted successfully"},
    )
