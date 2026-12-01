# Tadabbur (تدبّر)

Quran learning app: reflect ('Ilm) → act ('Amal) → teach (Ta'lim), plus memorisation. iOS + Android.
Build instructions for Claude Code live in [CLAUDE.md](CLAUDE.md). Settings: [docs/CONFIG.md](docs/CONFIG.md).

## Run it locally (mock mode, no keys needed)

Needs: Node 22, pnpm, Python 3.12 + [uv](https://docs.astral.sh/uv/), Docker Desktop (running).

```bash
pnpm install
uv sync --all-packages
pnpm seed:fetch            # one-time: launch-scope Quran text + translations into local Supabase
pnpm env:local             # one-time: local public Supabase keys for the app and review web app
pnpm dev:services          # local Supabase + API/speech/reflection in MOCK_MODE
cd apps/mobile && pnpm start   # scan the QR code with Expo Go on your phone (same Wi-Fi)
pnpm dev:admin             # scholar review web app on http://localhost:3001 (see docs/M2.md)
```

- **On your phone:** install **Expo Go** (App Store / Play Store), keep the phone on the same Wi-Fi as the Mac, and scan the QR code from `pnpm start`. The app finds the local API by itself.
- **In a browser (preview only):** `cd apps/mobile && pnpm web`, then open http://localhost:8081.
- **Simulators:** press `i` (needs Xcode) or `a` (needs Android Studio).

`pnpm seed:fetch` needs internet once. The data is git-ignored because the translations are copyrighted (DECISIONS #15). `pnpm types:gen` regenerates the app's API and database types after backend changes.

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
