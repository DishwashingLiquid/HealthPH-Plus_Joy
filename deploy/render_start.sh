#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export HEALTHPH_ROOT="$PWD"
export HEALTHPH_BACKEND_PYTHON="$(python -c 'import sys; print(sys.executable)')"
export HEALTHPH_MODEL_PYTHON="$PWD/.runtime/models/bin/python"
export PORT="${PORT:-10000}"
export PYTHONUNBUFFERED=1
export PYTHONDONTWRITEBYTECODE=1
export HEALTHPH_LANGUAGE_URL="http://127.0.0.1:8001"
export HEALTHPH_DISEASE_URL="http://127.0.0.1:8002"
export HEALTHPH_SENTIMENT_URL="http://127.0.0.1:8003"
export HEALTHPH_LANGUAGE_TIMEOUT_SECONDS="${HEALTHPH_LANGUAGE_TIMEOUT_SECONDS:-120}"
export HEALTHPH_DISEASE_TIMEOUT_SECONDS="${HEALTHPH_DISEASE_TIMEOUT_SECONDS:-120}"
export HEALTHPH_SENTIMENT_TIMEOUT_SECONDS="${HEALTHPH_SENTIMENT_TIMEOUT_SECONDS:-120}"
export OMP_NUM_THREADS=1
export MKL_NUM_THREADS=1
export OPENBLAS_NUM_THREADS=1
export TOKENIZERS_PARALLELISM=false

test -x "$HEALTHPH_MODEL_PYTHON" || { echo "Run deploy/render_build.sh before starting" >&2; exit 1; }
exec "$HEALTHPH_BACKEND_PYTHON" -m supervisor.supervisord -c deploy/supervisord.conf
