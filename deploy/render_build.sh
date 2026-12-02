#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
python -c 'import sys; assert sys.version_info[:2] == (3, 11), "Set Render PYTHON_VERSION=3.11.17"'

# Artifact download fails early if release URLs/checksums have not been configured.
python deploy/model_artifacts.py fetch

python -m pip install -r server/requirements.txt supervisor==4.3.0
python -m venv .runtime/models

# Render uses Linux CPUs. Avoid installing CUDA libraries on this CPU-only service.
.runtime/models/bin/python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.14.0
.runtime/models/bin/python -m pip install \
  -r services/language-detection-service/requirements-inference.txt \
  -r services/disease-detection-service/requirements-inference.txt \
  -r services/sentiment-analysis-service/requirements-inference.txt \
  -r services/forecasting-service/requirements-inference.txt
.runtime/models/bin/python -m pip check

cd client
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 build
