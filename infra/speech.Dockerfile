# Speech service for Cloud Run with an NVIDIA L4 GPU (CLAUDE.md §11.1).
# Build context: repo root. The Whisper weights are the safetensors conversion of the official
# model (ml/models/convert_whisper.sh), baked in so start-up never downloads or unpickles anything.
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1
WORKDIR /app
# ffmpeg decodes voice notes (AAC/m4a from phones) to 16 kHz PCM in memory.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.9.11 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
COPY packages/quran-text packages/quran-text
COPY services services
RUN uv sync --frozen --no-dev --package tadabbur-speech --extra whisper \
 && rm -rf /root/.cache

COPY .cache/models/whisper-base-ar-quran .cache/models/whisper-base-ar-quran

# Multilingual Whisper for Journal voice notes (English/Hausa; DECISIONS #65), official MIT
# weights fetched at build time as safetensors only.
RUN HF_HUB_OFFLINE=0 uv run --no-sync python -I -c "from huggingface_hub import snapshot_download; snapshot_download('openai/whisper-small', local_dir='.cache/models/whisper-small', allow_patterns=['model.safetensors', '*.json', '*.txt'])" \
 && rm -rf /root/.cache


RUN useradd --uid 10001 --create-home app && chown -R app /app
USER app
ENV ASR_ENGINE=whisper MOCK_MODE=false APP_ENV=prod PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "uv run --no-sync uvicorn tadabbur_speech.main:app --app-dir services/speech --host 0.0.0.0 --port ${PORT} --ws-max-size 131072"]
