# Speech service for Cloud Run with an NVIDIA L4 GPU (CLAUDE.md §11.1).
# Build context: repo root. The Whisper weights are the safetensors conversion of the official
# model (ml/models/convert_whisper.sh), baked in so start-up never downloads or unpickles anything.
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.9.11 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
COPY packages/quran-text packages/quran-text
COPY services services
RUN uv sync --frozen --no-dev --package tadabbur-speech --extra whisper \
 && rm -rf /root/.cache

COPY .cache/models/whisper-base-ar-quran .cache/models/whisper-base-ar-quran

RUN useradd --uid 10001 --create-home app && chown -R app /app
USER app
ENV ASR_ENGINE=whisper MOCK_MODE=false APP_ENV=prod PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "uv run --no-sync uvicorn tadabbur_speech.main:app --app-dir services/speech --host 0.0.0.0 --port ${PORT} --ws-max-size 131072"]
