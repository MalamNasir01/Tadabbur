# Decisions log

Format: date · decision · reason · alternative considered.

## 2026-12-01: Step 0

1. **Architecture: Supabase + Cloud Run.** Reason: product owner confirmed the default. Alternative: all-Google (Firebase Auth + Cloud SQL).
2. **Zaitun palette replaces the CLAUDE.md default colours.** Reason: product owner's brand choice. Contrast is AA-safe for white text on `#1E5631` and `#556B2F`. `#708238` is decorative only. Alternative: teal/sand defaults.
3. **Regions: Supabase Frankfurt (`eu-central-1`), Cloud Run `europe-west1` (backup `europe-west4`).** Reason: the two sit close together (low DB latency from Cloud Run), are reasonably close to Lagos, and `europe-west1` offers L4 GPUs (confirmed by product owner from the Cloud Run docs). Alternative: London `eu-west-2`.
4. **NVIDIA model IDs are configuration, not code** (`LLM_MODEL_ID`, `LLM_MODEL_ID_BULK`, `EMBED_MODEL_ID`, `EMBED_DIMS`). Reason: NVIDIA renames and retires endpoints. A no-key call to `GET /v1/models` on 2026-12-01 returned 30 models: it lists `nemotron-3.5-lightning-30b-a3b`, `nemotron-3.5-embed-1b`, `nemotron-3.5-embed-8b`, `nemotron-3.5-super-vl-120b-a12b` and `nemotron-3-ultra-550b-a55b`, but **not** `nemotron-3-super-120b-a12b` or `nemotron-3-embed-1b`. The unauthenticated list may be partial, so the chosen defaults stay in place until checked with a real key (OPEN_ITEMS #7). The pgvector column size comes from `EMBED_DIMS` at migration time.
5. **Repo location: `~/Desktop/Tadabbur`, cloned from GitHub.** The remote was empty, so `main` has no commits yet. Step 0 docs sit on branch `m0-setup`. Reason: CLAUDE.md forbids committing to `main` directly. Alternative: seed `main` with a single initial commit (needs your OK).
6. **Placeholder bundle ID `com.example.tadabbur`** until a real domain is chosen. Reason: keeps the build running; it must be replaced before the first store upload.
