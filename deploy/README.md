# Single-instance Render deployment

This configuration runs the dashboard/API, FastText, ELECTRA, sentiment inference,
and outbreak forecasting on one existing Render service. XLM-R is excluded. It does not create
additional paid services or deploy anything automatically.

The model APIs share one Python process and one PyTorch installation. They bind
only to loopback ports 8001 (language), 8002 (disease), 8003 (sentiment), and
8005 (forecasting). Port 8004 remains reserved for optional XLM-R. CPU work is serialized across
models and uses internal batches of four by default. Their existing API schemas,
trained weights, classification thresholds, and standalone entry points remain
in place. Small-batch floating-point results can differ slightly from larger
batches; verify predictions on representative inputs before UAT.

The backend has its own Python environment with NumPy 1.26.4. The shared model
environment lives in ignored `.runtime/models/` and uses NumPy 2.4.6 on Python
3.11. Existing Python 3.12+ model environments retain their NumPy 2.5.1 pins.
The CPU-only PyTorch wheel is installed from PyTorch's official CPU index.

## Package the artifacts

From the repository root:

```bash
python deploy/model_artifacts.py package --output /private/tmp/healthph-model-artifacts
```

This creates three ZIPs and `artifacts.json` with SHA256 checksums. It includes
the required tokenizers, label mappings, thresholds, and inference metadata, and
excludes virtual environments, training data, and XLM-R. No weights are added
to Git. The command refuses to overwrite existing archives.

Upload the three ZIPs as assets on an immutable/versioned GitHub Release or other
HTTPS artifact storage. Record the direct download URL and SHA256 for each.
Do not use GitHub's automatic source-code ZIP: it excludes these ignored weights.

For private GitHub releases, use each release asset's API URL and set
`HEALTHPH_ARTIFACT_BEARER_TOKEN` as a Render secret. The downloader sends
`Accept: application/octet-stream` and strips authorization on cross-host redirects.
No download URLs or tokens are printed by the build script.

## Existing Render service settings

Keep the existing service, region, and compute plan. Use the repository root as
the Root Directory, with:

- Python version: `PYTHON_VERSION=3.11.17` (also recorded in `.python-version`).
- Build Command: `bash deploy/render_build.sh`.
- Start Command: `bash deploy/render_start.sh`.
- Health Check Path: `/api/health/ready`.

Configure all six required artifact environment variables before deploying:

```text
HEALTHPH_LANGUAGE_ARTIFACT_URL
HEALTHPH_LANGUAGE_ARTIFACT_SHA256
HEALTHPH_DISEASE_ARTIFACT_URL
HEALTHPH_DISEASE_ARTIFACT_SHA256
HEALTHPH_SENTIMENT_ARTIFACT_URL
HEALTHPH_SENTIMENT_ARTIFACT_SHA256
```

Retain the existing database, SMTP, signing secrets, public API URL, frontend API
URL, and invitation/client URL settings. They are not copied from your Mac.
Keep `ACCESS_TOKEN_EXPIRE_MINUTES=480` for the existing eight-hour web session.
For this shared-CPU setup set all four `HEALTHPH_*_TIMEOUT_SECONDS` values to
120; existing explicit values otherwise override the launcher's defaults.

The start script points backend model calls at loopback and uses Supervisor to
restart a failed backend or model worker. The backend has exactly one worker;
each of the four internal listeners also has one worker. No model endpoints
are mounted on the public website. The existing `/api/health/live` remains a
process-only check. `/api/health/ready` additionally checks MongoDB and all four
model services without database writes or report processing, returning 503 when
any required dependency is unavailable.

The artifact fetcher verifies checksums, validates ZIP paths/size/required files,
and extracts into staging before replacing a bundle. Missing artifacts or failed
checks stop the build rather than starting with partial or different weights.

## Memory and functional verification

The 2 GB service limit is RAM, not the model ZIP sizes. This setup is a candidate
for the existing budget, not a guarantee that every workload fits. Test on Linux
and monitor the complete Render service's memory, including the backend, during
startup and simultaneous survey/report processing. Do not use only idle memory.

For an isolated model-worker check (never alongside another loaded model worker):

```bash
.runtime/models/bin/python -B services/serve_models.py --profile
```

This uses synthetic inputs only, loads all three checkpoints, fits a forecast,
and reports peak process and child-process RSS after warmup, batches, and fitting.
The child peak is not simultaneous total memory. On Linux cgroup v2 it
also reports container memory when exposed by the host. A Mac result is not a
Linux/Render certification. The full Linux build and live memory test must pass
before considering deployment/UAT readiness complete.

Verify existing health checks, login/invitation behavior, a small dataset, a
self-report, survey sentiment, saved results, and dashboard/print totals. Check
that the site remains responsive while processing. If memory is tight, test a
smaller `HEALTHPH_MODEL_MICROBATCH_SIZE` (1–32); do not silently quantize weights,
change thresholds, or omit a required model.

## Forecasting contract

Forecasting has no pretrained checkpoint, so it needs no fourth artifact ZIP.
Its Prophet/CmdStan and statistical dependencies install only in the model environment.
The scientist's updated Python runtime is preserved in `services/forecasting-service`.
The handoff had no dependency manifest; integration pins and the runtime's dependency
fingerprint identify the tested environment, rather than claiming an identical research environment.

`GET /api/analytics-entries/outbreak-forecast` is an authenticated, AI Surveillance
page-authorized read endpoint with `region` and `disease` filters. It aggregates saved
disease labels from **both self-reports and social-media rows** by event date in
Asia/Manila. No report text, identifiers, personal fields, or coordinates are sent
to the forecasting process. Disease-negative classified reports remain in the
eligible denominator. Region permissions apply before aggregation.

History ends yesterday and covers the latest 77–366 consecutive completed days.
Missing days, pending/failed classifications, or changed disease-model versions or
thresholds end the usable history. Fewer than 77 days returns an explicit unavailable
result; it does not fill gaps with zeros or call the model. A day with observed,
classified reports and no matching disease label is a valid observed zero. This
does not assert that uploaded reports are a complete population sample.

The chart's observed series follows the dashboard's 24h/7d/30d filter, using the
same event-time/date-only convention as the other analytics. Counts are grouped
by Philippine calendar date; today and boundary days may be partial, and dates
without observed reports remain gaps. Forecast fitting still uses the longer
completed-day history behind the scenes; region and impact filters apply to both.
Changing the display range reuses the same cached forecast when model inputs
are unchanged. Print reports include the filtered observations and predictions.
The seven days after the last completed day are predicted
report-signal counts, **not confirmed disease cases or outbreak probabilities**.
Combining sources is an application decision approved by the project owner; the
research package calls its input `post_count`. Its chronological candidate selection
can choose a baseline, ETS, or Prophet. The shared worker caches at most 16 unchanged
aggregate forecasts and serializes fitting with NLP inference to bound CPU/memory.
Nothing trains or overwrites the saved language/disease/sentiment checkpoints.

For local standalone forecasting (after installing its inference requirements):

```bash
cd services/forecasting-service
python -m healthph_forecasting.api --host 127.0.0.1 --port 8005
```

Then restart the backend to load `HEALTHPH_FORECAST_URL` from its environment.
The standalone scientist entry point defaults to 8004; use the explicit 8005 above
to follow this application's port allocation.

## Uploaded dataset storage

New CSV uploads store their original bytes in MongoDB/GridFS in the separate
`dataset_files.files` and `dataset_files.chunks` collections. Dataset metadata
references the verified original through `original_file`; imported report rows
and model results remain in their existing collections. No Render persistent
disk or additional file-hosting service is needed for these originals. Files
consume the existing MongoDB storage allowance.

CSV parsing, schema/date/blank-row checks run before persistent file creation.
The default upload limit is 25 MiB, configurable with
`HEALTHPH_DATASET_MAX_UPLOAD_MB` (a positive integer). Original bytes are preserved,
including their original line endings; normalization affects the imported rows.
Uploads and downloads use bounded file reads; parsing still uses pandas and
therefore needs memory proportional to the uploaded data.

The existing authenticated download route retains its owner/SUPERADMIN checks
and streams the CSV as a private attachment. Deletion removes the referenced
original, imported social-media entries, and dataset metadata. Queued/processing
datasets must finish before deletion. Cleanup failures leave a retryable
`DELETING` record. Delete-all operates on its initial dataset snapshot and does
not drop GridFS buckets or delete concurrent new uploads or Health Literacy media.

Health Literacy media shares verified GridFS upload/read-back operations while
retaining its own media validation, permissions, bucket, and delivery routes.

Existing disk-only uploads are **not automatically migrated or deleted**.
Their records and saved analytics remain intact; the original download returns
a clear 404 until that original is transferred into GridFS. Re-uploading creates
a separate dataset and report entries, so avoid re-uploading the same reports
alongside existing processed data merely to recover a download. Any transfer of
existing originals should be a separate, explicit maintenance operation.

After deployment, upload a small valid CSV, download it and compare its bytes,
then redeploy and confirm it still downloads. Verify ownership restrictions,
invalid/oversized CSV rejection, and dataset deletion. The deployment scripts
do not delete or migrate database data.
