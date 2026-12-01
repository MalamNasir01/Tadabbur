# Open items

Everything that is skipped, mocked or waiting on someone. Updated after every milestone.

## 🔴 Urgent

| # | Item | Owner | Notes |
|---|---|---|---|
| 1 | **Revoke the exposed NVIDIA API key** and create a new one | You | The key was pasted into chat on 2026-12-01, so treat it as compromised. Revoke it at build.nvidia.com → API Keys. Put the new key only in `services/reflection/.env` |
| 2 | Create a **separate Google Cloud project for Tadabbur** | You | The screenshots showed `propabridge-prod`, which belongs to another product. Tadabbur needs its own project, billing link and budget alert |

## ⏳ Waiting on you (needed for M0/M1)

| # | Item | Needed by | Mock in place? |
|---|---|---|---|
| 3 | Bundle ID (needs a domain you own) | M5 (store); placeholder `com.example.tadabbur` until then | Yes |
| 4 | Supabase dev/prod project refs; Supabase CLI installed + logged in | M1 hosted dev. Local `supabase start` works without them | Yes (local) |
| 5 | Tadabbur GCP project ID, billing on, budget alert, gcloud auth done | M3 (first Cloud Run deploy) | Yes |
| 6 | Expo username + `eas login` | M1 (dev builds) | — |
| 7 | Confirm the NVIDIA model IDs with your **new** key: `curl https://integrate.api.nvidia.com/v1/models -H "Authorization: Bearer $NVIDIA_API_KEY"`. The public (no-key) list does **not** show `nemotron-3-super-120b-a12b` or `nemotron-3-embed-1b` | M2 | Yes |
| 8 | Hugging Face token | M3 | Yes |

## 🧪 Mocked / skipped (system runs without them)

| # | Item | Phase | Mock |
|---|---|---|---|
| 9 | Quran Foundation credentials (applied) → then pick EN/HA translations and reciter | M1 | Seeded sample text + translations for the launch scope |
| 10 | Sunnah.com API key | M2 | Sample hadith marked SAMPLE |
| 11 | SMS provider for phone OTP (compare Twilio vs Termii for Nigerian delivery) | M5 | Supabase test OTP |
| 12 | YouTube channel written permissions + API key | M2+ | Video button hidden |
| 13 | Licences: Asbab al-Nuzul (al-Wahidi/Guezzou), The Qur'an Project, tafsir translations | M2 | Placeholders; ingest jobs refuse to run |
| 14 | Scholar reviewers (names/emails) | M2 | Seeded demo reviewer |
| 15 | Logo files | M1/M5 | Text wordmark |
| 16 | Figma Make exports in `design/` | M1 | Tokens from the Zaitun palette |
| 17 | Apple Developer account, App Store Connect, Sign in with Apple setup | M5 | — |
| 18 | Google Play Console + account type (personal accounts need a 12-tester, 14-day closed test) | M5 | — |
| 19 | FCM + APNs push credentials | M4 | Local notifications only |
| 20 | Sentry, PostHog EU | M5 | Disabled |
| 21 | RevenueCat | M6 | — |
| 22 | Support email, privacy policy, terms, account-deletion web page (Claude drafts; you host) | M5 | Drafts in `docs/` |
| 23 | NGC key (self-hosted NIM/Riva) | Phase 2 | — |

## 📋 Before production traffic

| # | Item |
|---|---|
| 24 | **NVIDIA production licensing / self-hosted NIM.** The build.nvidia.com free endpoints are under NVIDIA's API trial terms (the key page says "API testing use only", and keys expire after 6 months) |
| 25 | Apply to NVIDIA Inception and Google for Startups Cloud credits |
| 26 | Decide whether to list in Apple Kids / Google Families categories (affects kid mode and SDK rules) |
| 27 | Hausa reviewer for AI-translated reflection text and the Hausa store listing |
