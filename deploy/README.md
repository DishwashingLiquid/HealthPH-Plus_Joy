# Single-instance Render deployment

This configuration runs the dashboard/API and FastText, ELECTRA, and sentiment
inference on one existing Render service. XLM-R is excluded. It does not create
additional paid services or deploy anything automatically.

The model APIs share one Python process and one PyTorch installation. They bind
only to loopback ports 8001, 8002, and 8003. CPU inference is serialized across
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
For this shared-CPU setup set all three `HEALTHPH_*_TIMEOUT_SECONDS` values to
120; existing explicit values otherwise override the launcher's defaults.

The start script points backend model calls at loopback and uses Supervisor to
restart a failed backend or model worker. The backend has exactly one worker;
each of the three internal listeners also has one worker. No model endpoints
are mounted on the public website. The existing `/api/health/live` remains a
process-only check. `/api/health/ready` additionally checks MongoDB and all three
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

This uses synthetic inputs only, loads all three checkpoints, and reports peak
process RSS after warmup, normal batches, and long inputs. On Linux cgroup v2 it
also reports container memory when exposed by the host. A Mac result is not a
Linux/Render certification. The full Linux build and live memory test must pass
before considering deployment/UAT readiness complete.

Verify existing health checks, login/invitation behavior, a small dataset, a
self-report, survey sentiment, saved results, and dashboard/print totals. Check
that the site remains responsive while processing. If memory is tight, test a
smaller `HEALTHPH_MODEL_MICROBATCH_SIZE` (1–32); do not silently quantize weights,
change thresholds, or omit a required model.

## Uploaded dataset storage remains a separate requirement

This deployment change does not move existing uploaded CSVs from
`server/public/datasets`. Configure durable dataset storage before relying on
uploads surviving a restart/redeployment. Health Literacy media already uses
MongoDB/GridFS. The deployment runner does not delete or migrate database data.
