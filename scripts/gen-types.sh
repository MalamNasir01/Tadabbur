#!/usr/bin/env bash
# Regenerate packages/shared-types from the API's OpenAPI spec and the database schema.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .cache
uv run python -c "import json; from tadabbur_api.main import app; print(json.dumps(app.openapi()))" > .cache/openapi.json
pnpm exec openapi-typescript .cache/openapi.json -o packages/shared-types/src/api.ts
if pnpm exec supabase status >/dev/null 2>&1; then
  pnpm exec supabase gen types typescript --schema public 2>/dev/null > packages/shared-types/src/database.ts
fi
pnpm exec prettier --write packages/shared-types/src >/dev/null
