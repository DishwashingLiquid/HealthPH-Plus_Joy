"""Verified GridFS file storage shared by datasets and Health Literacy media."""

import hashlib
import logging
import re
from urllib.parse import quote

from bson import ObjectId
from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from gridfs import GridFS
from pymongo import ReadPreference
from pymongo.write_concern import WriteConcern
from starlette.background import BackgroundTask

BLOCK_SIZE = 256 * 1024
logger = logging.getLogger(__name__)


def safe_filename(value):
    name = str(value or "upload").replace("\\", "/").split("/")[-1]
    return re.sub(r"[^A-Za-z0-9._-]+", "-", name)[:180] or "upload"


class GridFSFileStore:
    def __init__(self, db, bucket):
        self.db = db.with_options(
            read_preference=ReadPreference.PRIMARY,
            write_concern=WriteConcern(w="majority"),
        )
        self.fs = GridFS(self.db, collection=bucket)
        self.files = self.db[f"{bucket}.files"]
        self.chunks = self.db[f"{bucket}.chunks"]

    def upload(self, source, filename, mime, *, max_bytes, metadata=None, validate_header=None):
        header = source.read(BLOCK_SIZE)
        if validate_header:
            validate_header(header)
        filename = safe_filename(filename)
        file_id, stream = ObjectId(), None
        digest, size = hashlib.sha256(), 0
        try:
            stream = self.fs.new_file(
                _id=file_id, filename=filename, chunk_size=BLOCK_SIZE,
                metadata={**(metadata or {}), "contentType": mime},
            )
            block = header
            while block:
                size += len(block)
                if size > max_bytes:
                    raise HTTPException(413, f"File exceeds the {max_bytes // (1024 * 1024)} MiB upload limit.")
                digest.update(block)
                stream.write(block)
                block = source.read(BLOCK_SIZE)
            stream.close()
            result = {"fileId": str(file_id), "filename": filename, "contentType": mime,
                      "size": size, "sha256": digest.hexdigest()}
            self.verify(result)
            verified = self.files.update_one({"_id": file_id}, {"$set": {
                "metadata.sha256": result["sha256"], "metadata.verified": True,
            }})
            if verified.matched_count != 1:
                raise ValueError("Stored file could not be confirmed")
            return result
        except BaseException:
            if stream is not None:
                try:
                    stream.abort()
                except Exception:
                    logger.exception("GridFS upload abort failed for %s", file_id)
            try:
                self.fs.delete(file_id)
            except Exception:
                logger.exception("GridFS upload cleanup deferred for %s", file_id)
            raise

    def verify(self, file):
        digest, size = hashlib.sha256(), 0
        with self.open(file["fileId"]) as stored:
            while block := stored.read(BLOCK_SIZE):
                digest.update(block)
                size += len(block)
        if size != file["size"] or digest.hexdigest() != file["sha256"]:
            raise ValueError("GridFS read-back verification failed")

    def open(self, file_id):
        return self.fs.get(ObjectId(str(file_id)))

    def delete(self, file_id):
        self.fs.delete(ObjectId(str(file_id)))


def file_download_response(stored, filename, mime):
    """Private, bounded-memory attachment delivery; always close the GridOut."""
    length = stored.length

    def chunks():
        try:
            remaining = length
            while remaining:
                block = stored.read(min(BLOCK_SIZE, remaining))
                if not block:
                    raise IOError("Stored file is truncated")
                remaining -= len(block)
                yield block
        finally:
            stored.close()

    return StreamingResponse(
        chunks(), media_type=mime,
        headers={
            "Content-Length": str(length), "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(safe_filename(filename), safe='')}",
        },
        background=BackgroundTask(stored.close),
    )
