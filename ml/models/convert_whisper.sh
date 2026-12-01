#!/usr/bin/env bash
# One-time: official Whisper Quran weights → .cache/models/whisper-base-ar-quran (safetensors).
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p .cache/models/whisper-base-ar-quran
docker rm -f tadabbur-convert >/dev/null 2>&1 || true
docker run --name tadabbur-convert \
  -v tadabbur-pip-cache:/root/.cache \
  -v "$PWD/ml/models:/work:ro" \
  -v "$PWD/.cache/models/whisper-base-ar-quran:/out" \
  -e HF_HUB_DISABLE_TELEMETRY=1 \
  python:3.12-slim bash -c "
    pip install --progress-bar off torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu &&
    pip install --progress-bar off 'transformers>=4.44,<5' huggingface_hub safetensors &&
    python /work/convert_whisper.py"
docker rm tadabbur-convert >/dev/null
ls -la .cache/models/whisper-base-ar-quran
