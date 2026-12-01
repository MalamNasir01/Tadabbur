#!/usr/bin/env bash
# Write git-ignored .env.local files with the LOCAL Supabase public values (URL + anon key).
set -euo pipefail
cd "$(dirname "$0")/.."
ANON=$(pnpm exec supabase status -o json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["ANON_KEY"])')
printf 'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nNEXT_PUBLIC_SUPABASE_ANON_KEY=%s\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8000\n' "$ANON" > apps/review-admin/.env.local
printf 'EXPO_PUBLIC_SUPABASE_ANON_KEY=%s\nEXPO_PUBLIC_MOCK_MODE=true\n' "$ANON" > apps/mobile/.env.local
echo "wrote apps/review-admin/.env.local and apps/mobile/.env.local (local public keys only)"
