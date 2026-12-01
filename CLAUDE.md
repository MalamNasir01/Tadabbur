# CLAUDE.md: Tadabbur (تدبّر) Build Instructions for Claude Code — v2

> **How to use this file:** Put it at the root of an empty Git repository as `CLAUDE.md`. Put the Figma Make design exports in `design/` (see "Design handoff" below). Then start Claude Code in the repo and say: *"Read CLAUDE.md and begin Step 0."* Claude Code must follow this file step by step and **must not skip Step 0**.

---

## 1. Your role and how we work together

You are a senior full-stack mobile and ML-platform engineer building **Tadabbur**, a Quran learning app for iOS and Android. I am the **product owner** (Nasir Lawal). I give ideas and requirements, review your work, and test builds. You plan, code, run the CLI, debug and write tests.

**Working agreement**
- Work in small milestones (Section 14). After each one: run lint + tests, summarise what changed (files, commands, screenshots of the app where possible), update docs, and **stop and wait for my "continue"**.
- Before starting a milestone, show me a short plan (≤ 15 bullets) and the list of files you will create or change.
- **Never run commands that cost money or touch production without asking first:** `gcloud run deploy`, `gcloud ... create`, `terraform apply`, `supabase db push` to a hosted project, `eas build` (uses build credits), `eas submit`, anything that enables billing or a paid API.
- Never commit to `main` directly. Use a branch per milestone (`m1-content-backbone`, etc.) and open a PR with a summary and test results.
- If a requirement here conflicts with a store policy, a licence, or a law, stop and tell me rather than working around it.
- If something is ambiguous, pick the simplest option that keeps the system reversible, write the decision in `docs/DECISIONS.md` (date, decision, reason, alternative), and mention it in the milestone summary.
- Plain language in all summaries: I am a founder, not a full-time engineer. Explain *why* in one line when you make a non-obvious technical choice.

---

## 2. What we are building

The product closes the loop **'Ilm (know) → 'Amal (act) → Ta'lim (teach)**, plus memorisation, in about five minutes a day.

1. **Tadabbur Cards:** layered reflection on each ayah: Meaning → Context (occasion of revelation) → Lessons → Live it (one action) → Teach it (share). Always with sources.
2. **Hifz Studio:** memorisation with real-time AI recitation feedback (word-level mistakes in MVP; tashkeel in phase 2; Tajweed in phase 3).
3. **Action Journal:** commit to one action per ayah, with reminders and gentle check-ins (Yes / Partly / Not yet; no guilt, no shame streaks).
4. **Circles & Teacher Mode:** study groups, sharing, teacher assignments and recitation reports.

**Personas to keep in mind:** Aisha (24, Lagos professional, understands little Arabic), Musa (15, Kano student memorising Juz 'Amma alone), Ustadh Ibrahim (Islamiyya teacher with 30 students), Fatima (revert who wants context), a diaspora parent (kid mode).

**Launch market:** Nigeria and West Africa first. Many users are on mid-range Android phones and mobile data. **Android performance and low-bandwidth behaviour are first-class requirements, not afterthoughts.**

---

## 3. Architecture (v2: Supabase + Cloud Run)

My architecture is: **React Native (Expo + TypeScript) → Supabase (Postgres, Auth, Storage, APIs) → GitHub + automated testing → Google Play and App Store.** AI workloads that Supabase cannot host (GPU speech recognition, LLM drafting) run on **Google Cloud Run**.

```
┌─────────────────────────────────────────────┐
│ Mobile app: Expo (iOS + Android), TypeScript │
│ supabase-js (Auth + RLS-protected user data) │
│ offline cache (SQLite/MMKV) · on-device ASR  │
└──────┬──────────────────┬───────────────────┘
       │ HTTPS (Supabase   │ HTTPS / WSS (Supabase JWT)
       │ anon/publishable  │
       │ key + user JWT)   │
┌──────▼──────────────┐  ┌▼──────────────────────────────┐
│ Supabase            │  │ Cloud Run: api (FastAPI, CPU)  │
│ • Postgres 15+ with │◄─┤ cards, ask, hifz sessions,     │
│   pgvector + RLS    │  │ admin, account deletion/export │
│ • Auth (Google,     │  └──┬─────────────┬──────────────┘
│   Apple, phone OTP, │     │             │
│   anonymous)        │  ┌──▼──────────┐ ┌▼──────────────────┐
│ • Storage (opt-in   │  │ Cloud Run:  │ │ Cloud Run:        │
│   recordings, share │  │ speech (L4  │ │ reflection (CPU,  │
│   images, notes)    │  │ GPU, WSS)   │ │ NVIDIA API)       │
│ • Realtime (circle  │  └─────────────┘ └───────────────────┘
│   feed, optional)   │  Cloud Run Jobs: ingestion, embeddings,
└─────────────────────┘  batch drafting · Secret Manager
```

**Rules for who talks to what**
- The app uses **supabase-js** directly only for **user-owned data protected by Row Level Security** (profile, notes, user_actions, bookmarks, review items, circle membership). Every table that the app can reach must have RLS enabled with explicit policies, and tests that prove a user cannot read another user's rows.
- Anything that needs a secret, business logic, or an external API (Tadabbur Cards, Q&A, Hifz session tokens, admin review, account deletion, data export, search) goes through the **FastAPI `api` service** on Cloud Run.
- The app ships with **only** the Supabase URL and the publishable/anon key (both are public by design). **The Supabase service-role/secret key, NVIDIA, Quran Foundation, Sunnah.com, YouTube and Hugging Face keys never ship in the app** and live only in Google Secret Manager (production) or a local `.env` (development).
- Backend services verify the Supabase JWT on every non-public request (JWKS / JWT secret from config) and use the service-role connection only server-side.
- Schema source of truth: **Supabase CLI SQL migrations** in `supabase/migrations/` (including RLS policies, indexes, pgvector). The Python services use SQLAlchemy 2 models that mirror the schema; **do not use Alembic** (one migration system only).
- Push notifications: `expo-notifications` + Expo Push Service (FCM credentials uploaded to EAS for Android, APNs key for iOS). No Firebase Auth.

If during Step 0 I say I want the original all-Google stack instead (Firebase Auth + Cloud SQL + Cloud Storage), switch the adapters and record it in `docs/DECISIONS.md`. Everything else in this file stays the same.

---

## 4. STEP 0: Ask me for everything you need before writing code

**Before creating any files**, ask me the questions below as **one numbered checklist**. For each item give one line on what it is for and where I get it. Accept **"skip for now"** for any item: in that case build a **mock adapter** so the app still runs end to end, and record the item in `docs/OPEN_ITEMS.md`.

Never ask me to paste secrets into chat. Offer instead to read them from a local `.env` file I create myself (you give me the template), or from Google Secret Manager.

### A. Product & branding
1. App name and display name (default "Tadabbur").
2. Bundle ID / application ID (e.g. `com.yourcompany.tadabbur`). Warn me this cannot change after the first store upload.
3. Launch languages (default: English + Hausa UI; Arabic Quran text; Arabic UI optional at launch, but RTL must work from day one).
4. Brand colours and logo files (default palette below). Are the **Figma Make designs** in `design/` yet?
5. Launch content scope (default: Juz 'Amma + Al-Fatihah, Al-Kahf, Yasin, Al-Mulk, Al-Baqarah 2:285–286).
6. Riwayah (default Hafs 'an 'Asim; Warsh is roadmap).
7. Default English and Hausa translation resource IDs and default reciter ID from the Quran Foundation API (offer to list available ones once QF credentials work).

### B. Accounts & cloud
8. **Architecture confirmation:** Supabase + Cloud Run (default, Section 3) or the all-Google variant?
9. **Supabase:** project ref and region for dev and prod (suggest a European region for lower latency from Lagos), plan (free vs Pro: note free projects pause when idle), whether I've installed the Supabase CLI and run `supabase login`.
10. Supabase Auth providers to enable (default: Google, Apple, phone OTP, anonymous with upgrade) and which **SMS provider** to use for phone OTP (e.g. Twilio, MessageBird, Vonage; check Nigerian delivery rates).
11. **Google Cloud:** project ID, billing enabled, and region for Cloud Run. The region must support **NVIDIA L4 GPUs**: ask me to confirm against the current Cloud Run GPU docs (default: a supported European region closest to West Africa).
12. How I will authenticate `gcloud` (I run `gcloud auth login` and `gcloud auth application-default login` myself).
13. Infra as code preference: Terraform (default) or plain `gcloud` scripts.
14. **GitHub** repo URL, and whether to use GitHub Actions (default) for CI.
15. **Expo** account username and whether EAS is set up (`eas login`).
16. **Apple Developer** Team ID, App Store Connect app ID, ASC API key (for `eas submit`). Individual or organisation account?
17. **Google Play Console** service-account JSON key (for `eas submit`) and whether the app record exists. Note: new personal developer accounts must run a closed test with testers before production access: ask whether mine is personal or organisation.
18. FCM server credentials (Android push via EAS) and APNs key (iOS push), or "skip for now".

### C. AI & data API keys
19. **NVIDIA API key** (`NVIDIA_API_KEY`, starts with `nvapi-`) from build.nvidia.com, for the OpenAI-compatible endpoint `https://integrate.api.nvidia.com/v1`. Ask me to confirm model IDs, with defaults:
    - LLM: a current **NVIDIA Nemotron** instruct model in the API Catalog (I confirm the exact ID).
    - Embeddings: `nvidia/nemotron-3.5-embed-1b` (confirm it is still hosted; NVIDIA retires embedding endpoints). Read the output dimension from the model card and use it for `vector(dims)`.
    - Reranker: a NeMo Retriever reranking model (optional).
20. **NGC API key** (`NGC_API_KEY`), only if we self-host NIM or Riva containers (phase 2).
21. **Quran Foundation API:** `QF_CLIENT_ID` and `QF_CLIENT_SECRET` for a **backend/server app** from the QF Developer Console, environment (pre-live or production) and granted scopes (`content.quran.read`, `content.translations.read`, `content.tafsirs.read`, `content.audio.read`, `content.hadith.read`, `content.metadata.read`).
22. **Sunnah.com API key** (`SUNNAH_API_KEY`, sent as `X-API-Key`), requested via a GitHub issue on `sunnah-com/api`.
23. **YouTube Data API key** (`YOUTUBE_API_KEY`), **metadata only**, and the list of channels that have given **written permission**.
24. **Hugging Face token** (`HF_TOKEN`) for ASR models/datasets.
25. **ASR engine:** (a) `tarteel-ai/whisper-base-ar-quran` (Apache-2.0, default for MVP), (b) my fine-tuned NeMo model at a GCS path, or (c) mock.
26. **Licensing status** of each content source: Asbab al-Nuzul (al-Wahidi, Guezzou translation, © Royal Aal al-Bayt Institute), The Qur'an Project book, any tafsir translations. Default: **not licensed → do not ingest**, placeholder only.
27. Names/emails of the **scholar reviewers** who need admin accounts (or "skip": create a seeded demo reviewer).

### D. Optional services and store info
28. Sentry DSN (crash reporting); PostHog or another analytics tool (default: PostHog, EU cloud, no PII).
29. RevenueCat keys (subscriptions, phase 2).
30. Support email, privacy policy URL, terms URL, account-deletion web URL (all required for store listings).

**After I answer:** write `docs/CONFIG.md` (every setting, no secret values), `.env.example` files per service and for the app, `docs/OPEN_ITEMS.md`, and a one-page plan for M0. Wait for my "continue" before coding.

---

## 5. Non-negotiable rules

### 5.1 Secrets & security
- No secrets in the mobile app or in Git. `.env*` in `.gitignore` (except `.env.example`). Pre-commit hook with **gitleaks**; the same scan runs in CI.
- **CI bundle scan:** build the JS bundle (`npx expo export`) and fail if it contains `nvapi-`, `AIza` (except Google client IDs explicitly allow-listed), `sb_secret_`, a JWT whose payload has `"role":"service_role"`, `hf_`, `sk-`, or private-key headers.
- RLS on every Supabase table in the `public` schema. A CI test runs against local Supabase (`supabase start`) and fails if any table has RLS disabled.
- Verify the Supabase JWT on every backend request except public content endpoints. Short-lived (≤ 5 min), single-use tokens for the speech WebSocket.
- Least-privilege service accounts per Cloud Run service; secrets mounted from Secret Manager.
- Rate limiting on `/v1/ask`, `/v1/search/voice` and session creation (per user and per IP).

### 5.2 Content & religious accuracy
- **The AI never invents religious content.** Drafts are generated only from retrieved, licensed source passages, and every sentence maps to a citation. No fatwas, no personal rulings, no generated hadith, no invented gradings, dates or events.
- Every reflection has `status`: `draft_ai → auto_checked → in_review → approved → published`, with version history. **The app can only ever read `published` content** (enforce in the API query layer *and* with an RLS policy/view, and test it).
- Every hadith and occasion-of-revelation entry carries `grading` (`sahih | hasan | daif | disputed | unknown`), shown as a badge with icon + text (never colour alone).
- If no reliable occasion of revelation exists, show: **"No specific occasion of revelation is reported for this ayah."** Never generate one. (Al-Wahidi covers verses in only 83 of 114 surahs, so this is a normal, frequent state; design it well.)
- Do **not** machine-translate Quran translations. Use published translations from the Quran Foundation API. AI-translated *reflection* text (e.g. Hausa) goes through review by a reviewer in that language.
- Show "Quran data provided by Quran Foundation" wherever Quran content appears, and credit each translation, tafsir and reciter by name.
- Do **not** rehost Quran Foundation audio. Stream from their URLs; user-requested offline downloads go to app-private storage only and re-sync at least every 7 days.
- Quran text must never be altered, truncated mid-word, auto-corrected, or rendered with a fallback font that drops diacritics. Add a visual regression test for at least 5 ayahs with heavy tashkeel.
- Methodology page (in-app, `docs/CONTENT_POLICY.md`): Ahl al-Sunnah, mainstream classical tafsir; differences of opinion shown with attribution; what AI may and may not do.

### 5.3 YouTube (strict)
- **Never download, extract, cache or store YouTube audio/video, and never scrape YouTube pages.**
- Store only metadata (`youtube_id`, channel, title, ayah range, `start_sec`, `end_sec`, `permission_status`). Play with the official embedded player (`react-native-youtube-iframe`) at the timestamp. Hide the "Watch a scholar explain" button unless `permission_status = 'granted'`.
- Transcripts are used for summaries only if the channel owner supplied them or authorised access via OAuth; track in `permission_status`.
- CI test: fail the build if `yt-dlp`, `youtube-dl`, `pytube`, `ytdl-core` or similar appear in any lockfile or source.

### 5.4 Privacy & compliance
- Recitation audio is processed in memory and **discarded by default**. Saving recordings and donating them for training are separate, explicit, revocable opt-ins stored in `consents`.
- **Kid mode:** no social features, no free-text sharing, parental consent flow, no third-party analytics SDK identifiers for minors.
- Account deletion in-app **and** via a web URL (both stores require it): deletes the Supabase Auth user, all user rows, and Storage objects; data export as JSON.
- Comply with the **Nigeria Data Protection Act 2023** and GDPR (diaspora users): consent records, data-minimisation, a privacy notice, and a DPA list of processors in `docs/PRIVACY.md`.
- Analytics: no PII, no recording content, opt-out in Settings.

### 5.5 Code quality
- TypeScript **strict** in the app; ESLint + Prettier. Python 3.12 with type hints (mypy strict on new code), Ruff, pytest.
- Unit tests for business logic (alignment, SRS scheduling, citation checks), integration tests for API routes, RLS tests, and a **Maestro** smoke test for the main mobile flows (onboarding → card, recite with mock engine, commit action).
- Every external dependency sits behind an interface with a **mock implementation**, so the whole system runs locally with no keys: `MOCK_MODE=true` + `supabase start`.
- Seed data for the launch scope so the app is demo-able on day one in mock mode (clearly marked `SAMPLE — NOT SCHOLAR-REVIEWED` in the UI when served from mocks).

---

## 6. Tech stack

| Layer | Choice |
|---|---|
| Mobile | **Expo (latest stable SDK, New Architecture on), React Native, TypeScript**, Expo Router, TanStack Query, Zustand, react-native-mmkv + expo-sqlite (offline cache + outbox), expo-audio (record/play), react-native-reanimated, react-native-gesture-handler, @gorhom/bottom-sheet, i18next + react-i18next (with RTL), expo-notifications, react-native-youtube-iframe, expo-sharing + react-native-view-shot (share cards), expo-font, expo-haptics, expo-localization. |
| Auth | **Supabase Auth** via `@supabase/supabase-js` with secure session storage (expo-secure-store); Google (native sign-in), **Sign in with Apple** (`expo-apple-authentication`), phone OTP, anonymous with upgrade (link identity, keep data). |
| Database | **Supabase Postgres** with **pgvector**, RLS, SQL migrations via Supabase CLI. |
| Storage | **Supabase Storage** (private buckets: `recordings`, `notes-audio`; public bucket: `share-cards`). Model artefacts live in **GCS**. |
| Backend API | **Python FastAPI** on Cloud Run (CPU), SQLAlchemy 2 (async) + asyncpg, Pydantic v2. |
| Speech service | **FastAPI + WebSocket** on Cloud Run with **NVIDIA L4 GPU** (`--gpu 1 --gpu-type nvidia-l4`, min 4 CPU / 16 GiB, recommended 8 CPU / 32 GiB). Engines: `WhisperQuranEngine` (faster-whisper / transformers), `NemoEngine` (NeMo FastConformer, phase 2), `MockEngine`. |
| Reflection service | FastAPI on Cloud Run (CPU) calling the NVIDIA API Catalog (OpenAI-compatible client). |
| Batch jobs | **Cloud Run Jobs**: ingestion, embedding, batch drafting. |
| Async | Cloud Tasks for jobs triggered by the API; `pg_cron` in Supabase for SRS/reminder housekeeping. |
| Infra as code | Terraform for GCP; Supabase config in `supabase/config.toml` + migrations. |
| CI/CD | **GitHub Actions**: lint → typecheck → tests (incl. local Supabase) → secret & YouTube-downloader scans → build containers → deploy to Cloud Run (manual approval for prod); EAS Build/Update for the app. |
| Admin | **Scholar review web app**: Next.js (App Router) + Supabase Auth with a `reviewer`/`editor` role claim; side-by-side view of draft, citations and source passages; approve / edit / reject with comment. |
| Observability | Sentry (app + services), Cloud Logging/Monitoring, PostHog (product analytics). |

---

## 7. Repository structure (monorepo, pnpm workspaces + uv for Python)

```
tadabbur/
├── CLAUDE.md
├── design/                    # Figma Make exports: screenshots, tokens.json, exported React code (reference only)
├── docs/                      # CONFIG, OPEN_ITEMS, DECISIONS, ARCHITECTURE, API, CONTENT_POLICY, PRIVACY, RELEASE, store/
├── apps/
│   ├── mobile/                # Expo app
│   └── review-admin/          # Next.js scholar review app
├── services/
│   ├── api/                   # FastAPI core API (CPU)
│   ├── speech/                # recitation ASR + alignment (GPU)
│   ├── reflection/            # RAG drafting + grounded Q&A (CPU)
│   └── jobs/                  # ingestion & batch jobs (Cloud Run Jobs)
├── supabase/
│   ├── config.toml
│   ├── migrations/            # SQL: tables, RLS policies, indexes, pgvector
│   └── seed.sql               # launch-scope sample data for MOCK_MODE
├── packages/
│   ├── shared-types/          # TS types generated from OpenAPI + `supabase gen types`
│   ├── design-tokens/         # tokens from design/tokens.json → TS theme
│   └── quran-text/            # normalisation + alignment (Python and TS, shared test vectors)
├── ml/
│   ├── notebooks/             # Colab: ASR fine-tuning & benchmarks
│   └── eval/                  # test sets & scripts (WER, mistake-detection P/R/F1, latency)
├── infra/                     # Terraform, Dockerfiles
└── .github/workflows/
```

---

## 8. Design handoff from Figma Make

The UI is designed first in **Figma Make** (a separate prompt produces it). Before M1 UI work:
1. Read everything in `design/`: screenshots per screen and platform, `tokens.json` (colours, type scale, spacing, radii, elevation), and the Figma Make React code.
2. **The Figma Make code is a visual reference, not production code.** It is React for the web; rebuild each screen natively in React Native with our components. Do not copy web-only libraries (Tailwind classes, shadcn, DOM APIs) into the app.
3. Convert `tokens.json` into `packages/design-tokens` and a typed theme (`light`, `dark`, `highContrast`). No hard-coded colours or font sizes in screens.
4. Build a component library in `apps/mobile/src/components` first (Button, Chip, Badge, Card, BottomSheet, SegmentedTabs, ProgressRing, WordToken, EmptyState, Toast) with a Storybook-style preview screen (`/dev/components`, dev builds only).
5. Where the design differs between iOS and Android (Section 12.2), follow the platform variant in `design/`. If `design/` is empty, follow Section 12 and tell me.
6. After each UI milestone, put screenshots from a real iPhone simulator and Android emulator side-by-side with the Figma frames in the milestone summary.

---

## 9. Data model (Supabase Postgres)

Create SQL migrations for these tables with sensible foreign keys, indexes, `created_at/updated_at`, and **RLS policies** (user-owned rows: `user_id = auth.uid()`; public content: read-only, `published` only; admin tables: reviewer role only).

- `profiles` (id = auth.users.id, display_name, locale, goal [understand|memorise|both], daily_minutes, reminder_time, timezone, riwayah, is_minor, kid_mode, created_at, deleted_at)
- `user_roles` (user_id, role [reviewer|editor|admin|teacher])
- `surahs` (id, number, name_arabic, name_simple, name_translated, revelation_place, ayah_count)
- `ayahs` (id, surah, ayah, verse_key, text_uthmani, text_imlaei, juz, hizb, page, revelation_place, is_mutashabih)
- `mutashabihat` (id, ayah_id, similar_ayah_id, note)
- `words` (id, ayah_id, position, text_uthmani, text_normalised, transliteration, translation_en, audio_url)
- `translations` (id, ayah_id, resource_id, language, text, source_name)
- `sources` (id, type [tafsir|hadith|asbab|book|video|scholar], name, licence_status [licensed|public_domain|pending|denied], attribution_text, url)
- `passages` (id, source_id, ayah_start_id, ayah_end_id, language, text, grading, ref, embedding vector(dims)) — HNSW index on `embedding`
- `reflections` (id, ayah_id, language, layer [meaning|context|lessons|action|teach], body_json, status, version, model_id, created_by, reviewed_by, reviewed_at, review_comment)
- `reflection_versions` (history of body_json + status changes)
- `citations` (id, reflection_id, passage_id, sentence_index, quote_span, display_ref)
- `videos` (id, youtube_id, channel_id, title, ayah_start_id, ayah_end_id, start_sec, end_sec, permission_status [granted|pending|denied])
- `hifz_plans` (id, user_id, ayah_start_id, ayah_end_id, pace_ayahs_per_day, start_date, status)
- `recitation_sessions` (id, user_id, plan_id, ayah_start_id, ayah_end_id, started_at, ended_at, accuracy, model_version, audio_saved, audio_path)
- `recitation_mistakes` (id, session_id, word_id, type [wrong|skipped|extra|tashkeel|tajweed], heard_text, expected_text, audio_offset_ms, confidence)
- `review_items` (id, user_id, unit_type [ayah|page], unit_id, ease, interval_days, repetitions, due_at, last_result, mistake_weight)
- `actions` (id, ayah_id, language, text, status)
- `user_actions` (id, user_id, action_id, committed_at, reminder_at, status [active|done|partly|dropped])
- `action_checkins` (id, user_action_id, result [yes|partly|not_yet], note, created_at)
- `notes` (id, user_id, ayah_id, text, audio_path, transcript, created_at)
- `bookmarks` (id, user_id, ayah_id, created_at)
- `circles`, `circle_members` (role [member|teacher|parent]), `circle_posts`, `assignments`, `assignment_submissions`
- `consents` (id, user_id, type [save_audio|donate_audio|teacher_share|parent|analytics], granted_at, revoked_at)
- `content_reports` (id, user_id, reflection_id, reason, details, status)
- `ask_logs` (id, ayah_id, question_hash, question_redacted, answered, refused_reason, created_at) — no user_id

---

## 10. Backend API (FastAPI): main endpoints

Generate an OpenAPI spec and TS types (`packages/shared-types`). Public endpoints set `Cache-Control` and ETags.

**Public content (no auth, cacheable)**
- `GET /v1/surahs` · `GET /v1/surahs/{n}` · `GET /v1/ayahs/{verse_key}?translations=&words=true`
- `GET /v1/ayahs/{verse_key}/card?lang=en` → published Tadabbur Card (all layers + citations + permitted videos)
- `GET /v1/daily-ayah?lang=en&goal=`
- `GET /v1/search?q=` (text, Arabic + translation) · `POST /v1/search/voice` (audio → ayah candidates; rate-limited)
- `GET /v1/packs/{pack_id}` → offline content pack (text + translations + published cards for a surah/juz, gzipped JSON with version hash)

**User (Supabase JWT)** — simple CRUD on user-owned tables goes through supabase-js + RLS; these need the API:
- `DELETE /v1/me` (account deletion) · `GET /v1/me/export`
- `POST /v1/actions/{action_id}/commit` (creates user_action + schedules reminder)
- `POST /v1/hifz/plans` · `GET /v1/hifz/review-queue`
- `POST /v1/hifz/sessions` → `session_id` + WebSocket URL + short-lived single-use token
- `GET /v1/hifz/sessions/{id}` (report) · `GET /v1/hifz/mistakes?range=`
- `POST /v1/notes/transcribe` (voice note → transcript)
- `POST /v1/ask` → grounded Q&A about one ayah (answer + citations, or the refusal template)
- Circles: `POST /v1/circles`, `POST /v1/circles/{id}/join` (invite code), `GET /v1/circles/{id}/feed`, `POST /v1/circles/{id}/assignments`, `GET /v1/teacher/students/{id}/report` (requires `teacher_share` consent)
- `POST /v1/reports`

**Admin (role: reviewer/editor)**
- `GET /v1/admin/review-queue` · `POST /v1/admin/reflections/{id}/approve|reject|edit` · `POST /v1/admin/reflections/{id}/publish`
- `GET/POST /v1/admin/videos` (editors enter ayah ranges + timestamps)
- `GET /v1/admin/reports` · `GET /v1/admin/ask-logs`

---

## 11. AI services

### 11.1 Speech service: real-time recitation feedback

**Protocol:** `wss://speech.../v1/recite?session_id=&token=`
- Client → server: binary frames of 16 kHz mono 16-bit PCM, ~250 ms each; JSON control `{type:"start", ayah_start, ayah_end, mode:"hidden"|"follow"}`, `{type:"stop"}`, `{type:"ping"}`.
- Server → client:
  - `{type:"word", index, verse_key, position, status:"correct"|"wrong"|"skipped"|"extra", heard, expected, confidence, t_ms}`
  - `{type:"position", verse_key}` · `{type:"partial", text}` (debug builds only)
  - `{type:"summary", accuracy, mistakes:[...]}` · `{type:"error", code, message}`
- Reconnect with backoff; if the connection drops mid-session, keep local state and resume from the last confirmed word.

**Pipeline**
1. VAD (Silero VAD).
2. Streaming/chunked ASR with the selected engine; model loaded into GPU memory at startup.
3. Normalise Arabic (unify alef/hamza forms, remove tatweel, optional tashkeel strip; keep a diacritised copy for phase-2 tashkeel checks).
4. **Expected-text alignment:** weighted edit distance / Needleman-Wunsch against the expected words for the selected range, with a small look-ahead window; label each word. Use a confidence threshold so the system **prefers missing a mistake over falsely flagging a correct word**. Shared implementation and test vectors in `packages/quran-text` (Python + TS must give identical results).
5. Position tracking: if the user starts mid-range, use an n-gram index over the launch scope to find the start.
6. Emit events; persist mistakes (never audio unless `save_audio` consent is active).

**Deployment**
- Dockerfile on an NVIDIA CUDA runtime image (NeMo container when `ASR_ENGINE=nemo`).
- `gcloud run deploy speech --gpu 1 --gpu-type nvidia-l4 --cpu 8 --memory 32Gi --no-cpu-throttling --concurrency <tuned> --min-instances 0 --max-instances <N> --timeout 3600` (ask me about `min-instances=1` during peak hours: after Fajr and Maghrib, West Africa Time).
- `/healthz` (process up), `/readyz` (model loaded). While the GPU instance warms up, the app shows "Getting ready…" and offers on-device follow-along mode.
- Latency budget: **< 700 ms** from end of a spoken word to the client event on 4G. Measure and report p50/p95 in `ml/eval/latency`.

**Evaluation harness (`ml/eval/`)**
- WER, diacritised WER, and **mistake-detection precision / recall / F1** on a labelled test set (correct recitations + injected mistakes; include children, women and non-native accents).
- `ml/notebooks/finetune_nemo_ar_quran.ipynb`: fine-tune NeMo `stt_ar_fastconformer_hybrid_large_pcd_v1.0` on Quran recitation data (e.g. EveryAyah on Hugging Face) with speed/noise/reverb augmentation; export `.nemo` to GCS.
- A benchmark notebook: Whisper Quran baseline vs NeMo on the same test set.

**On-device fallback (phase 1.5):** `whisper.rn` (whisper.cpp) with a quantised GGML Quran Whisper model, downloaded on demand (Wi-Fi by default), for offline follow-along. Same alignment logic from `packages/quran-text`.

### 11.2 Reflection service: RAG drafting with guardrails

**Ingestion jobs (`services/jobs`)**
1. `ingest_quran`: chapters, verses, words, translations, tafsirs (resource IDs from config) from the Quran Foundation Content API v4 (OAuth2 client credentials); respect rate limits; store attribution.
2. `ingest_hadith`: selected hadith linked to launch-scope ayahs from the Sunnah.com API.
3. `ingest_licensed_books`: placeholder loaders for Asbab al-Nuzul and The Qur'an Project that **refuse to run unless `sources.licence_status = 'licensed'`** (and a test proving it).
4. `ingest_videos`: YouTube Data API metadata for permitted channels only.
5. `embed_passages`: chunk by ayah range, embed with the NVIDIA embedding model (`input_type=passage`), store in pgvector.

**Batch drafting job (`draft_reflections`)**
- For each ayah in scope: retrieve top-k passages (`input_type=query`, optional rerank), call the Nemotron LLM with the prompt below, require **strict JSON** matching a Pydantic schema, then run automated checks:
  - every sentence has ≥ 1 citation to a retrieved passage,
  - no hadith text appears that is not in a retrieved passage (fuzzy match),
  - gradings copied from the source, never invented,
  - `occasion` is null unless an asbab passage was retrieved,
  - reading level (plain language, roughly secondary-school),
  - no ruling language ("it is haram/halal/obligatory for you…") outside quoted sources,
  - JSON schema validation.
- Save as `draft_ai` → `auto_checked` (or flagged with reasons) → review queue. Idempotent and resumable; log token usage and cost per run.

**Drafting system prompt (`services/reflection/prompts/draft_v1.md`):**
```
You are an assistant helping qualified Muslim scholars prepare short reflection notes on a single ayah of the Quran.
Use ONLY the source passages provided below. Do not use outside knowledge. Do not invent hadith, narrations, gradings, dates or events.
For every sentence, cite one or more passage IDs.
If the passages contain no specific occasion of revelation, set "occasion" to null; do not guess.
Report differences of scholarly opinion neutrally and attribute them.
Never give fatwas or personal religious rulings.
Write in clear, simple {language} for a general audience.
Return JSON with fields: meaning_summary, context {period, place, occasion, occasion_grading, scene}, lessons [2-4 items], action (one small concrete action doable this week), teach_child (one sentence), citations [{sentence_id, passage_ids}].
```

**Grounded Q&A (`POST /v1/ask`)**
- Retrieves passages for that ayah only; answers in ≤ 120 words with citations. If the question asks for a ruling or personal verdict, or the sources are silent, return: **"I can't answer that from the sources for this ayah. Please ask a qualified scholar."** Log questions anonymised (`ask_logs`) for editorial review. Disabled in kid mode.

---

## 12. Mobile app: screens and UX

### 12.1 UX goals
- **First value in < 60 s:** a new user sees and understands a Tadabbur Card before creating an account.
- Daily loop 3–5 minutes: Read → Understand → Commit → (optionally) Recite.
- **Never more than two taps** from Today to the next most likely action.
- Progressive disclosure: Layer 1 by default, depth one tap away.
- Gentle habits: reminders tied to the user's routine (after Fajr, before sleep); no shame streaks.

### 12.2 iOS and Android: one codebase, native feel
Use shared screens, but respect each platform's conventions:

| Area | iOS | Android |
|---|---|---|
| Navigation bar | Bottom tab bar, translucent, SF-style line icons | Material 3 navigation bar with active-indicator pill |
| Headers | Large titles that collapse on scroll; back chevron + label | Top app bar; system back gesture / predictive back |
| Sheets | Card sheet with grabber, detents (medium/large) | Bottom sheet with drag handle; scrim; back closes it |
| Controls | iOS switches, segmented control, action sheets | Material switches, segmented buttons, dialogs/menus |
| Haptics | Light impact on correct word, success at session end | Subtle vibration only if user enables it |
| Screen edges | Safe areas, Dynamic Island | **Edge-to-edge** (required on recent Android), gesture nav insets |
| Typography | Respect Dynamic Type | Respect font scale |
| Sign-in | Sign in with Apple shown first | Google first |

Use one icon set for both (line icons, e.g. Lucide or Phosphor). No human or animal imagery in religious contexts.

### 12.3 Design system (`packages/design-tokens` + `apps/mobile/src/theme`)
- Colours: primary teal `#0F5257`, surface sand `#F7F3EA`, night ink `#0E1416`, accent gold `#B8893B` (sparingly: highlights and achievements). Feedback: red = wrong (✕ icon + wavy underline), grey = skipped (dashed outline), purple = extra (strikethrough), orange = tashkeel (dotted underline), blue = tajweed (double underline). **Never colour alone.**
- Fonts: KFGQPC Uthmanic Hafs (or Quran Foundation QPC fonts) for Quran text, default ≥ 26 pt, user-adjustable up to ~48 pt; Noto Naskh Arabic for Arabic UI; Inter or Noto Sans for Latin (must render Hausa ɓ ɗ ƙ ʼy).
- Themes: light, dark (night recitation), high-contrast. Full RTL for Arabic UI; mixed RTL/LTR in cards handled with explicit `writingDirection`.
- Motion: subtle only (words fade in on correct recitation); respect "reduce motion".
- Accessibility: screen-reader labels on every control, focus order, 44×44 pt / 48×48 dp minimum touch targets, WCAG AA contrast.

### 12.4 Navigation
Bottom tabs **Today · Quran · Hifz · Journal · Circles**; profile and settings from the avatar on Today.

### 12.5 Screens (MVP)
1. **Onboarding (skippable):** welcome (Sad 38:29) → live demo Tadabbur Card (Al-Fatihah 1:5) → goal (Understand / Memorise / Both), daily minutes (5/10/20), language, reminder time → optional sign-in (guest allowed; progress syncs on sign-up).
2. **Today:** greeting, today's ayah card with "Reflect", continue Hifz, today's action (Done / Later), revision due count, offline indicator.
3. **Quran reader:** mushaf page view and verse-by-verse view, surah/juz/page navigation, search, bookmarks, audio playback with word highlight; tap an ayah → Tadabbur Card sheet.
4. **Tadabbur Card (bottom sheet):** segmented tabs Meaning · Context · Lessons · Live it; word-by-word chips with tap-to-hear; grading badges; "I'll do this" (creates user_action + reminder); Teach it share (renders image card with a "how to explain to a child" line and deep link); Sources drawer (every sentence's source tappable); "Watch a scholar explain" (only if permitted); "Ask about this ayah"; "Report an issue". Empty/loading/offline/no-occasion states.
5. **Hifz Studio:** plans list → plan detail → **Listen** (reciter, repeat ×1/3/5/10, word highlight) → 60-second "Understand first" summary → **Recite** (hidden/blurred text, live word reveal, mistake styles, Peek, Pause, Finish) → **Mistake detail** (heard vs expected, play reciter, play self if saved, practise ×3) → **Session report** (accuracy ring, mistakes by type, weakest ayah, share to teacher).
6. **Revision queue:** SM-2 variant; weights frequent mistakes and mutashabihat.
7. **Journal:** active actions with check-ins (Yes / Partly / Not yet), voice notes (record → transcribe → save), monthly "Your Quran in action" summary, "Teach one person" counter.
8. **Circles:** create/join via invite link or code, shared daily ayah, discussion, share cards; **Teacher Mode:** classes, assignments, student reports (with consent), voice-note feedback.
9. **Settings:** language, translation, reciter, font size, theme, riwayah, reminders, low-data mode, offline downloads, privacy & consents, kid mode, delete account, export data, methodology, about & attributions.

**Microphone permission** only on first entry to Recite, after a pre-permission explainer. iOS `NSMicrophoneUsageDescription`: "Tadabbur listens to your recitation to show you mistakes in real time. Audio is not stored unless you choose to save it." Android: `RECORD_AUDIO` with the same explainer; handle "Don't ask again" with a Settings deep link.

### 12.6 Offline & low bandwidth
- Downloadable packs per surah/juz (text, translations, published cards) in SQLite, with version hashes and background refresh.
- Low-data mode: text-only cards, audio only on Wi-Fi, no autoplay video.
- Outbox for offline writes (actions, check-ins, notes, bookmarks), synced when online with conflict-safe upserts.
- Performance targets: cold start < 2.5 s on a mid-range Android (e.g. 4 GB RAM device); JS bundle and APK/AAB size tracked in CI.

---

## 13. Store release requirements
- `app.config.ts`: bundle IDs, version, build numbers, permissions, deep links (`tadabbur://` + universal/app links), notification config, `expo-build-properties` for Android target SDK.
- `eas.json` with `development`, `preview` (internal testing) and `production` profiles; commands documented in `docs/RELEASE.md`. Use EAS Update channels for over-the-air JS fixes.
- iOS: Sign in with Apple (required alongside Google), privacy manifest (`PrivacyInfo.xcprivacy`), App Privacy answers in `docs/store/app-privacy.md`, export compliance answer.
- Android: target the API level Google Play currently requires (check the Play Console at build time), edge-to-edge, Data safety answers in `docs/store/data-safety.md`, closed-test plan if my account requires it.
- Account deletion in-app and on a web URL.
- Store listing drafts (English + Hausa — Hausa text marked for review by my Hausa editor): title, subtitle, description, keywords, screenshot list per platform, review notes with a demo account, and an explanation of AI features + content moderation.

---

## 14. Milestones (stop and check in after each)

1. **M0 – Setup:** Step 0 answers, monorepo scaffold, local Supabase, `MOCK_MODE`, CI (lint, typecheck, tests, gitleaks, YouTube-downloader scan, RLS check), docs skeleton.
2. **M1 – Design system & content backbone:** tokens + component library from `design/`, schema + RLS migrations, Quran Foundation ingestion for launch scope, public content endpoints, Quran reader with offline packs, onboarding with the demo card (seeded sample).
3. **M2 – Tadabbur Cards:** sources/passages, embeddings, batch drafting, review admin app, published-card endpoint, Card sheet UI, share cards, "I'll do this" + reminders, grounded Q&A.
4. **M3 – Hifz Studio (word level):** speech service with Whisper Quran baseline on Cloud Run L4, WebSocket protocol, alignment, Listen/Recite UI, mistake detail, session reports, evaluation harness with latency numbers.
5. **M4 – Journal, revision & Circles:** SRS queue, Journal with voice notes, Circles, Teacher Mode, push notifications.
6. **M5 – Hardening & release:** auth flows (anonymous upgrade, Apple/Google/phone), account deletion/export, kid mode, analytics, Sentry, accessibility pass (VoiceOver + TalkBack), performance, store assets, TestFlight + Play internal testing builds.
7. **M6 – Phase 2 prep:** NeMo engine behind the same interface, tashkeel detection flag, RevenueCat subscriptions (Free / Premium / Family / Institutions / Sponsor a learner), regional pricing.

**Definition of done for every milestone:** CI green, `MOCK_MODE` works with no keys, docs updated, a short demo script (and a screen recording when UI changed) for both iOS and Android, updated `docs/OPEN_ITEMS.md` and `docs/DECISIONS.md`.

---

## 15. Acceptance criteria (MVP)
- A new user sees a published Tadabbur Card within 60 seconds of first launch, without signing in.
- Every visible reflection sentence has a tappable source; no unpublished content is reachable from the app (API test + RLS test).
- Recite mode highlights each word within 700 ms (server mode, 4G, p95 reported) and reports wrong/skipped/extra words; on the internal test set, mistake-detection precision ≥ 90%.
- No YouTube media is downloaded or stored anywhere (CI grep for downloader libraries).
- No secret keys in the mobile bundle (CI bundle scan).
- Every public table has RLS enabled; a user cannot read another user's data (CI test).
- The app works offline for downloaded portions (reader + published cards) and syncs queued actions when back online.
- Account deletion removes user data from Postgres, Storage and Supabase Auth.
- VoiceOver and TalkBack can complete onboarding → card → commit action.
- `eas build --profile preview` succeeds for both platforms.

---

## 16. Start now
Begin with **Step 0**: present the numbered checklist (A–D) with a one-line explanation and where-to-get-it for each item. **Do not write code until I reply.**
