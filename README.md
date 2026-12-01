# Tadabbur (تدبّر)

Quran learning app: reflect ('Ilm) → act ('Amal) → teach (Ta'lim), plus memorisation. iOS + Android.
Build instructions for Claude Code live in [CLAUDE.md](CLAUDE.md). Settings: [docs/CONFIG.md](docs/CONFIG.md).

## Run it locally (mock mode, no keys needed)

Needs: Node 22, pnpm, Python 3.12 + [uv](https://docs.astral.sh/uv/), Docker Desktop (running).

```bash
pnpm install
uv sync --all-packages
pnpm dev:services          # local Supabase + API/speech/reflection in MOCK_MODE
cd apps/mobile && pnpm start   # then press i (iOS simulator) or a (Android emulator)
```

## Checks (same as CI)

```bash
pnpm lint && pnpm typecheck && pnpm test      # TypeScript
pnpm py:lint && pnpm py:typecheck && pnpm py:test   # Python
pnpm exec supabase test db                    # RLS guard + cross-user isolation
pnpm scan:youtube                             # no YouTube downloaders
pnpm --filter @tadabbur/mobile export && pnpm scan:bundle   # no secrets in the app bundle
```

One-time: `pre-commit install` (gitleaks + YouTube scan before every commit).

## Layout

`apps/mobile` Expo app · `apps/review-admin` scholar review (Next.js) · `services/*` FastAPI services ·
`supabase/` migrations + tests · `packages/*` shared TS/Python code · `docs/` everything else.
