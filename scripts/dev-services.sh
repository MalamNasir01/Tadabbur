#!/usr/bin/env bash
# Start local Supabase + the four Python services in MOCK_MODE. Ctrl-C stops the services.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm exec supabase start
export MOCK_MODE=true APP_ENV=local
# 0.0.0.0 so a phone on the same Wi-Fi (Expo Go) can reach the API.
uv run uvicorn tadabbur_api.main:app --host 0.0.0.0 --port 8000 --reload --app-dir services/api &
# ASR_ENGINE=whisper for real recognition (needs: uv sync --all-packages --extra whisper)
ASR_ENGINE=${ASR_ENGINE:-mock} uv run uvicorn tadabbur_speech.main:app --host 0.0.0.0 --port 8001 --app-dir services/speech &
uv run uvicorn tadabbur_reflection.main:app --port 8002 --reload --app-dir services/reflection &
trap 'kill $(jobs -p) 2>/dev/null' EXIT
echo "API http://127.0.0.1:8000/docs · Speech :8001 · Reflection :8002 · Supabase Studio http://127.0.0.1:54323"
wait
