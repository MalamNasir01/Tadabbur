# Architecture

See CLAUDE.md §3 for the diagram and the rules on which component talks to which.

| Component | Where | Talks to |
|---|---|---|
| Mobile app (Expo) | phones | Supabase (auth + RLS-protected user data, public key only), `api` |
| `api` (FastAPI, CPU) | Cloud Run `tadabbur-api` | Supabase Postgres (server-side), `reflection`, `speech` (issues session tokens), Quran Foundation |
| `speech` (FastAPI + WebSocket, L4 GPU) | Cloud Run `tadabbur-speech` | app (WSS), Postgres (mistakes only) |
| `reflection` (FastAPI, CPU) | Cloud Run `tadabbur-reflection` | NVIDIA API Catalog, Postgres (pgvector) |
| `jobs` | Cloud Run Jobs `tadabbur-job-*` | QF, Sunnah.com, YouTube metadata, NVIDIA embeddings |
| `review-admin` (Next.js) | TBD (M2) | Supabase Auth, `api` admin endpoints |

**Mock mode.** Every external dependency sits behind an interface (`QuranContentProvider`, `LLMClient`, `Embedder`, `ASREngine`) with a mock. `MOCK_MODE=true` + `supabase start` runs the whole system offline. In prod, services refuse to start with mocks on.

**GCP.** Shared project `propabridge-prod` (DECISIONS #7). Every resource is prefixed `tadabbur-` and labelled `app=tadabbur`.
