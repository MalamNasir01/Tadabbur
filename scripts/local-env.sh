#!/usr/bin/env bash
# Write git-ignored .env.local files with the LOCAL Supabase public values (URL + anon key).
set -euo pipefail
cd "$(dirname "$0")/.."
ANON=$(pnpm exec supabase status -o json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["ANON_KEY"])')
printf 'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nNEXT_PUBLIC_SUPABASE_ANON_KEY=%s\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8000\n' "$ANON" > apps/review-admin/.env.local
printf 'EXPO_PUBLIC_SUPABASE_ANON_KEY=%s\nEXPO_PUBLIC_MOCK_MODE=true\n' "$ANON" > apps/mobile/.env.local
# API: the LOCAL Supabase service key (the standard local demo value) for account deletion.
SVC=$(pnpm exec supabase status -o json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["SERVICE_ROLE_KEY"])')
touch services/api/.env
grep -v '^SUPABASE_SERVICE_ROLE_KEY=' services/api/.env > services/api/.env.tmp || true
printf 'SUPABASE_SERVICE_ROLE_KEY=%s\n' "$SVC" >> services/api/.env.tmp && mv services/api/.env.tmp services/api/.env
echo "wrote apps/review-admin/.env.local, apps/mobile/.env.local (public keys) and services/api/.env (local service key, git-ignored)"
