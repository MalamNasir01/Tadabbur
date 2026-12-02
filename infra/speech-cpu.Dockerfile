# Speech service on CPU only (no GPU): the free-tier demo deployment (DECISIONS #54).
# Same Whisper Quran model and code as speech.Dockerfile, but CPU PyTorch wheels (~5x smaller
# image). Slower than the L4 GPU, so latency is higher; the GPU image stays the production plan.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1
WORKDIR /app
# ffmpeg decodes voice notes (AAC/m4a from phones) to 16 kHz PCM in memory.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.9.11 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
COPY packages/quran-text packages/quran-text
COPY services services
# Versions match uv.lock; torch comes from the CPU-only index.
RUN uv sync --frozen --no-dev --package tadabbur-speech \
 && uv pip install --python .venv --index-url https://download.pytorch.org/whl/cpu "torch==2.15.0" \
 && uv pip install --python .venv "transformers==4.57.6" "tokenizers==0.22.2" "safetensors==0.8.0" "huggingface-hub==0.36.2" \
 && rm -rf /root/.cache

COPY .cache/models/whisper-base-ar-quran .cache/models/whisper-base-ar-quran

# Multilingual Whisper for Journal voice notes (English/Hausa; DECISIONS #65), official MIT
# weights fetched at build time as safetensors only.
RUN HF_HUB_OFFLINE=0 uv run --no-sync python -I -c "from huggingface_hub import snapshot_download; snapshot_download('openai/whisper-small', local_dir='.cache/models/whisper-small', allow_patterns=['model.safetensors', '*.json', '*.txt'])" \
 && rm -rf /root/.cache


RUN useradd --uid 10001 --create-home app && chown -R app /app
USER app
ENV ASR_ENGINE=whisper MOCK_MODE=false PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "exec uv run --no-sync uvicorn tadabbur_speech.main:app --app-dir services/speech --host 0.0.0.0 --port ${PORT} --ws-max-size 131072"]
