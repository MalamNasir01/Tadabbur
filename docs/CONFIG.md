# Tadabbur configuration

Every setting the system uses, and where each value lives. **No secret values appear in this file.**
Secrets live in local `.env` files (development, git-ignored) or Google Secret Manager (production).

Status key: ✅ decided · ⏳ waiting on you · 🧪 mocked for now (see `OPEN_ITEMS.md`)

## A. Product & branding

| Setting | Value | Status |
|---|---|---|
| App name / display name | Tadabbur / "Tadabbur" | ✅ |
| Bundle ID (iOS) / application ID (Android) | `com.<yourdomain>.tadabbur`. **Cannot change after first store upload.** | ⏳ |
| UI languages | English, Hausa. Arabic UI optional at launch; RTL supported from day one | ✅ |
| Quran text language | Arabic (Uthmani script) | ✅ |
| Logo | Text wordmark placeholder until logo files arrive | 🧪 |
| Quran font | Amiri Quran (OFL) bundled; KFGQPC/QPC once licensed (DECISIONS #18) | 🧪 |
| Figma Make exports | Not yet in `design/`. Tokens built from the Zaitun palette below, swapped for Figma tokens later | 🧪 |
| Launch content scope | Juz 'Amma (78–114), Al-Fatihah (1), Al-Kahf (18), Yasin (36), Al-Mulk (67), Al-Baqarah 2:285–286 | ✅ |
| Riwayah | Hafs 'an 'Asim | ✅ |
| Default translations (EN, HA) and reciter | Dev defaults: EN Saheeh International (id 20), HA Abubakar Mahmud Gumi (id 32). Reciter chosen in M3 | ⏳ confirm |

### Zaitun palette (replaces the CLAUDE.md defaults)

| Role | Light | Dark |
|---|---|---|
| Background | `#FFFFFF` | `#0F1A14` |
| Surface (cards, lists) | `#F7F9F4` | `#16241C` |
| Primary (brand, main buttons, active tab) | `#1E5631` | `#7FB08F` |
| Secondary: olive (highlights, active ayah, achievements) | `#556B2F` | `#A8B865` |
| Decorative olive (large shapes and icons only, **never text**) | `#708238` | — |
| Olive-tint container (selected chips, current-word highlight) | `#E8EDDC` | `#26331F` |
| Text | `#1A2420` | `#E6ECE6` |
| Muted text | `#5F6B66` | `#9AA8A0` |

Feedback colours are unchanged from CLAUDE.md §12.3. Each one is always paired with its own icon or underline. Contrast ratios get checked automatically in M1. A high-contrast theme is derived in M1.

## B. Accounts & cloud

| Setting | Value | Status |
|---|---|---|
| Architecture | Supabase + Cloud Run (CLAUDE.md §3) | ✅ |
| Supabase dev project | `tadabbur-dev`, Frankfurt `eu-central-1`, Free plan, ref `<dev-ref>` | ⏳ |
| Supabase prod project | `tadabbur-prod`, Frankfurt `eu-central-1`, Pro plan later, ref `<prod-ref>` | ⏳ |
| Supabase CLI installed + `supabase login` | `<yes/no>` | ⏳ |
| Local development database | `supabase start` (Docker), needs no hosted project | ✅ |
| Auth providers | Google, Apple, phone OTP, anonymous (upgradeable) | ✅ |
| SMS provider for phone OTP | Mock OTP in dev. Twilio and Termii to be compared | 🧪 |
| Google Cloud project | `propabridge-prod`, ID `studio-6084005125-75144`, shared with Propabridge (DECISIONS #7). Resources prefixed `tadabbur-`, labelled `app=tadabbur` | ✅ |
| Billing + budget alert | Billing on (shared account). Tadabbur budget alert filtered on label `app=tadabbur`, set up before any GPU deploy | ⏳ |
| Cloud Run region | `europe-west1` (Belgium; L4 GPUs). Backup `europe-west4` | ✅ |
| gcloud authentication | Done (CLI signed in, project set) | ✅ |
| Infrastructure as code | Terraform (`infra/`) | ✅ |
| GitHub repo | `https://github.com/MalamNasir01/Tadabbur` (empty at Step 0) | ✅ |
| CI | GitHub Actions | ✅ |
| Expo account / `eas login` | `<username>` / `<done?>` | ⏳ |
| Apple Developer / App Store Connect | Needed from M5 | 🧪 |
| Google Play Console + account type | Needed from M5; `<personal/organisation>` | 🧪 |
| Push notifications (FCM, APNs) | Needed from M4 | 🧪 |

## C. AI & data services

| Setting | Env var | Value | Status |
|---|---|---|---|
| NVIDIA API base URL | `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | ✅ |
| NVIDIA API key | `NVIDIA_API_KEY` | Secret, in `services/reflection/.env` only. Working (used for the M2 test) | ✅ |
| Google Gemini API key | `GEMINI_API_KEY` (+ `GEMINI_MODEL_ID`, default `gemini-4-hydrogen`) | Secret, in `services/reflection/.env` locally and Secret Manager `tadabbur-gemini-api-key` in the cloud. Questions use Gemini first, NVIDIA second; drafting the reverse (DECISIONS #84). Must be on the **paid tier** (billing on): the free tier lets Google use the data | ✅ |
| LLM (drafting) | `LLM_MODEL_ID` | `nvidia/nemotron-3.5-super-vl-120b-a12b` (verified with your key; DECISIONS #23) | ✅ |
| LLM (bulk, Q&A) | `LLM_MODEL_ID_BULK` | `nvidia/nemotron-3.5-lightning-30b-a3b` | ✅ |
| Model reasoning | `LLM_THINKING` | `false` for strict-JSON drafting (DECISIONS #24) | ✅ |
| Embedding model | `EMBED_MODEL_ID` | `nvidia/nemotron-3.5-embed-1b` (verified) | ✅ |
| Embedding vector size | `EMBED_DIMS` | `2048` (confirmed by a real call) | ✅ |
| Reranker | `RERANK_MODEL_ID` | none for MVP | ✅ |
| NGC key | `NGC_API_KEY` | skip (phase 2) | 🧪 |
| Quran Foundation | `QF_CLIENT_ID`, `QF_CLIENT_SECRET`, `QF_ENV` | applied for / mocked | 🧪 |
| Sunnah.com | `SUNNAH_API_KEY` | mocked | 🧪 |
| YouTube Data API | `YOUTUBE_API_KEY` | skip; no channel permissions, so the video button stays hidden | 🧪 |
| Hugging Face | `HF_TOKEN` | `<created/skip>` | ⏳ |
| ASR engine | `ASR_ENGINE` | `whisper` → `tarteel-ai/whisper-base-ar-quran`; `mock` in MOCK_MODE | ✅ |
| Licensed books (Asbab al-Nuzul, Qur'an Project, tafsir translations) | — | none licensed: no ingestion, placeholders only | ✅ |
| Scholar reviewers | — | seeded demo reviewer | 🧪 |

## D. Optional & store

| Setting | Value | Status |
|---|---|---|
| Sentry | skip (`SENTRY_DSN` empty = disabled) | 🧪 |
| PostHog (EU) | skip (`POSTHOG_KEY` empty = disabled) | 🧪 |
| RevenueCat | skip (phase 2) | 🧪 |
| Support email, privacy URL, terms URL, deletion URL | Claude drafts the documents; you choose where they're hosted | 🧪 |

## Global switches

| Env var | Meaning |
|---|---|
| `MOCK_MODE=true` | Every external service uses its mock. The whole system runs with no keys. Content is labelled `SAMPLE — NOT SCHOLAR-REVIEWED` |
| `APP_ENV` | `local` · `dev` · `prod` |
