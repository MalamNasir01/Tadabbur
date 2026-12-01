# M0 – Setup: plan

**Goal:** an empty-but-real monorepo that runs end to end on your laptop with `MOCK_MODE=true` and no keys, with CI enforcing the safety rules from day one. No features yet, and nothing that costs money.

## What I'll do (≤ 15 steps)

1. Set up the monorepo: pnpm workspaces for TypeScript, uv for Python, one shared Prettier/ESLint/Ruff config.
2. Create the Expo app skeleton (`apps/mobile`): TypeScript strict, Expo Router with the 5 tabs (Today · Quran · Hifz · Journal · Circles) as blank screens, i18next with English + Hausa + an RTL test locale, and the "SAMPLE — NOT SCHOLAR-REVIEWED" banner when in mock mode.
3. Add a first cut of `packages/design-tokens` from the Zaitun palette (light, dark, high-contrast), plus an automated WCAG contrast test. *Why now:* every later screen depends on it.
4. Add a Next.js skeleton for `apps/review-admin` (login page placeholder only).
5. Add FastAPI skeletons for `api`, `reflection`, `speech` and `jobs`, each with `/healthz`, settings loaded from `.env`, and a mock adapter for every external service (QF, Sunnah, NVIDIA, ASR, YouTube).
6. Set up local Supabase (`supabase/config.toml`) and a first migration: `profiles` only, with RLS, to prove the pattern. The full schema is M1.
7. Add an RLS guard test: fails if any `public` table has RLS off.
8. Add a `packages/quran-text` stub: Arabic normalisation in Python **and** TypeScript, with shared test vectors that both must pass.
9. Add a gitleaks pre-commit hook and CI scan.
10. Add a CI bundle scan: build the JS bundle and fail on `nvapi-`, `sb_secret_`, service-role JWTs, `hf_`, `sk-` and private keys.
11. Add a CI YouTube guard: fail if `yt-dlp`, `youtube-dl`, `pytube`, `ytdl-core` etc. appear anywhere.
12. Add a GitHub Actions workflow: lint → typecheck → tests (with local Supabase) → the three scans above.
13. Add `docker-compose`/scripts: one command (`pnpm dev`) starts Supabase, the 4 services in mock mode and Expo.
14. Write the docs skeleton: ARCHITECTURE, API, CONTENT_POLICY, PRIVACY, RELEASE, plus a README "run it in 5 minutes" section.
15. Run lint and tests locally, write the milestone summary and open a PR from `m0-setup`. **Pushing and opening the PR need your OK first.**

## Files I'll create

```
package.json, pnpm-workspace.yaml, pyproject.toml (uv workspace), .prettierrc, eslint.config.js, ruff.toml
.pre-commit-config.yaml, .gitleaks.toml
.github/workflows/ci.yml
apps/mobile/            (Expo app: app.config.ts, app/(tabs)/*, src/i18n, src/theme)
apps/review-admin/      (Next.js skeleton)
services/{api,reflection,speech,jobs}/  (pyproject.toml, app/main.py, app/settings.py, adapters/mock_*.py, tests/)
packages/design-tokens/ packages/quran-text/ packages/shared-types/
supabase/config.toml, supabase/migrations/0001_profiles.sql, supabase/seed.sql, supabase/tests/rls_guard.sql
scripts/scan-bundle.mjs, scripts/scan-media-downloaders.sh
infra/README.md         (Terraform comes in M3, when we first deploy)
docs/ARCHITECTURE.md, API.md, CONTENT_POLICY.md, PRIVACY.md, RELEASE.md, README.md
```

## What you'll need installed on your Mac for M0

Node 22 LTS, pnpm, Python 3.12, uv, **Docker Desktop** (for local Supabase), the Supabase CLI, and Xcode / Android Studio to view the app. I'll check what's missing at the start of M0 and give you the install commands.

## Not in M0 (deliberately)

No hosted Supabase, no Cloud Run, no Terraform apply, no EAS builds. All of these cost money or touch real accounts, and none are needed until M1–M3.
