# Decisions log

Format: date · decision · reason · alternative considered.

## 2026-12-01: Step 0

1. **Architecture: Supabase + Cloud Run.** Reason: product owner confirmed the default. Alternative: all-Google (Firebase Auth + Cloud SQL).
2. **Zaitun palette replaces the CLAUDE.md default colours.** Reason: product owner's brand choice. Contrast is AA-safe for white text on `#1E5631` and `#556B2F`. `#708238` is decorative only. Alternative: teal/sand defaults.
3. **Regions: Supabase Frankfurt (`eu-central-1`), Cloud Run `europe-west1` (backup `europe-west4`).** Reason: the two sit close together (low DB latency from Cloud Run), are reasonably close to Lagos, and `europe-west1` offers L4 GPUs (confirmed by product owner from the Cloud Run docs). Alternative: London `eu-west-2`.
4. **NVIDIA model IDs are configuration, not code** (`LLM_MODEL_ID`, `LLM_MODEL_ID_BULK`, `EMBED_MODEL_ID`, `EMBED_DIMS`). Reason: NVIDIA renames and retires endpoints. A no-key call to `GET /v1/models` on 2026-12-01 returned 30 models: it lists `nemotron-3.5-lightning-30b-a3b`, `nemotron-3.5-embed-1b`, `nemotron-3.5-embed-8b`, `nemotron-3.5-super-vl-120b-a12b` and `nemotron-3-ultra-550b-a55b`, but **not** `nemotron-3-super-120b-a12b` or `nemotron-3-embed-1b`. The unauthenticated list may be partial, so the chosen defaults stay in place until checked with a real key (OPEN_ITEMS #7). The pgvector column size comes from `EMBED_DIMS` at migration time.
5. **Repo location: `~/Desktop/Tadabbur`, cloned from GitHub.** The remote was empty, so `main` has no commits yet. Step 0 docs sit on branch `m0-setup`. Reason: CLAUDE.md forbids committing to `main` directly. Alternative: seed `main` with a single initial commit (needs your OK).
6. **Placeholder bundle ID `com.example.tadabbur`** until a real domain is chosen. Reason: keeps the build running; it must be replaced before the first store upload.

## 2026-12-01: M0

7. **Tadabbur shares the existing GCP project `propabridge-prod` (ID `studio-6084005125-75144`) and its billing account.** Reason: product owner's choice; billing and the Cloud Run, Artifact Registry, Secret Manager and Cloud Build APIs are already on. Mitigations: every Tadabbur resource is prefixed `tadabbur-` and labelled `app=tadabbur`, so costs can be filtered in billing reports. Each Tadabbur service gets its own service account, scoped to only its own secrets. A Tadabbur-only budget alert filters on the `app=tadabbur` label. Trade-off accepted: IAM, quotas (including the L4 GPU quota) and the project's blast radius are shared with Propabridge. Alternative: a separate project on the same billing account (free to create, cleaner isolation). This can be migrated later because everything is defined in Terraform.
8. **Supabase CLI v3, with config in `supabase/config.jsonc`** (CLAUDE.md says `config.toml`; v3 changed the format). The CLI is installed per-project via npm (`pnpm exec supabase`), so CI and every laptop use the same version. Anonymous sign-ins are on locally.
9. **Local tools from PyPI/npm, not Homebrew.** On this Intel Mac, Homebrew was compiling LLVM and Rust from source (hours). `uv` and `pre-commit` came from pip; gitleaks runs via pre-commit and CI.
10. **Expo SDK 58 with Expo Router native tabs** (`expo-router/native-tabs`). Reason: gives the real iOS tab bar and Material 3 Android bar from §12.2 with no extra code. Alternative: the JS `Tabs` component (easier to restyle). Routes live in `apps/mobile/src/app`.
11. **ESLint pinned to v9.** eslint-plugin-react (used by eslint-config-expo) crashes on ESLint 10. Revisit when it's fixed.
12. **App targets iOS + Android only** (no web build). The review app is the only web surface.
13. **pnpm isolated installs (default), not hoisted.** Expo SDK 54+ supports this. Fall back to `nodeLinker: hoisted` only if native builds break.
14. **Arabic normalisation strips the dagger alef (U+0670).** So `ٱلْعَٰلَمِينَ` → `العلمين`, while ASR may hear `العالمين`. The M3 alignment will treat alef insertions as a near-zero-cost edit, so this never flags a correct word (it prefers missing a mistake over a false flag).
