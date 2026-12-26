# Open items

Everything that is skipped, mocked or waiting on someone. Updated after every milestone.

## 🔴 Urgent

| # | Item | Owner | Notes |
|---|---|---|---|
| 1 | **Revoke the exposed NVIDIA API key** and create a new one | You | The key was pasted into chat on 2026-12-01, so treat it as compromised. Revoke it at build.nvidia.com → API Keys. Put the new key only in `services/reflection/.env` |
| 2 | Set a **Tadabbur budget alert** (label `app=tadabbur`) on the shared `propabridge-prod` billing account. Separately, check why that project's cost rose 2,187% in 7 days | You | Must exist before the first GPU deploy (M3) |

## ⏳ Waiting on you (needed for M0/M1)

| # | Item | Needed by | Mock in place? |
|---|---|---|---|
| 3 | Bundle ID (needs a domain you own) | M5 (store); placeholder `com.example.tadabbur` until then | Yes |
| 4 | Supabase dev/prod project refs; Supabase CLI installed + logged in | M1 hosted dev. Local `supabase start` works without them | Yes (local) |
| 5 | Enable `cloudtasks.googleapis.com` on the shared project (needs your OK) | M2 | Yes |
| 6 | Expo username + `eas login` | M1 (dev builds) | — |
| 7 | ~~Confirm the NVIDIA model IDs~~ **Done 2026-12-01**: switched to available models (DECISIONS #23). Optional: tell me if you prefer `nemotron-3-ultra-550b-a55b` for drafting (slower, costlier) | M2 | — |
| 8 | Hugging Face token | M3 | Yes |

## 🧪 Mocked / skipped (system runs without them)

| # | Item | Phase | Mock |
|---|---|---|---|
| 9 | Quran Foundation credentials (applied) → then pick EN/HA translations and reciter | M1 | Launch scope fetched from the open Quran.com API into a git-ignored seed (DECISIONS #15) |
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

## 🆕 Added in M1

| # | Item | Owner | Notes |
|---|---|---|---|
| 28 | **The Qur'an Project book licence** (the 9th-edition PDF you shared). Its copyright page allows reproduction "as long as no changes are made to the material and notification is sent to the Publisher"; page 2 offers organisations the full files free under a memorandum of understanding. Verbatim quotes with credit look allowed after notification. AI-summarised reflections built from it arguably count as "changes", so we need their written OK. Registered in `sources` as `pending`; ingestion stays blocked. Draft email: `docs/licensing/quran-project-request.md` | You (send the email) | The PDF is not in the repo (public repo) |
| 29 | KFGQPC Uthmanic Hafs / QPC font licence for in-app use. Until confirmed, Quran text uses Amiri Quran (DECISIONS #18) | You | M5 |
| 30 | ~~Hausa UI strings review~~ **Done:** the product owner, a professional Hausa speaker, checked the app texts and store listing and approved them (DECISIONS #76) | — | Done |
| 79 | New Hausa texts for the Quran assistant (`assistant.*` in `ha.json`, 44 texts) are drafts: please read them in the app (Hausa → round button) and send corrections | You | Before store release |
| 31 | Confirm default translations: English **Saheeh International (QF id 20)**, Hausa **Abubakar Mahmud Gumi (QF id 32)**. Alternatives: Abdel Haleem (85), Abubakar Mahmood Jummi (115) | You | Dev defaults in use |
| 32 | **iOS Simulator not possible on this Mac** (current Xcode needs macOS 26.6; 11 GB free). Options: Expo Go on your phone (works now), Android Studio emulator (~10 GB), or EAS cloud builds (needs your OK, uses build credits) | You | M1 screenshots are from the web preview |
| 33 | Visual regression test for 5 heavy-tashkeel ayahs (§5.2) and the Maestro smoke flow (§5.5) need a simulator or emulator. Carried to the first dev build | Claude | Blocked by #32 |
| 34 | Mushaf page view and audio playback with word highlight (§12.5.3). Verse-by-verse reader, search, bookmarks and offline packs are done | Claude | M2/M3 |
| 35 | Bookmarks and preferences are stored on the device only; they sync to Supabase (tables + RLS ready) once sign-in lands | Claude | M5 |

## 🆕 Added in M2

| # | Item | Owner | Notes |
|---|---|---|---|
| 36 | ~~A licensed source for drafting~~ **In progress (DECISIONS #53):** al-Baghawi loaded (955 passages, all 797 launch ayahs); QF Ibn Kathir (EN) loads once the rotated QF secret is in `services/jobs/.env` (Production credentials needed beyond surahs 1–2). Previously: The pipeline works end to end (real Nemotron run on 10 ayahs: 5 passed the checks, 5 flagged correctly), but with only translation passages the drafts can do little more than restate the ayah. Needs: The Qur'an Project reply (#28), a tafsir licence, or QF confirming their tafsir terms cover AI-assisted drafting | You | Blocks real cards |
| 37 | Move rate limits to Postgres or Redis before running more than one API instance | Claude | M5 |
| 38 | Scholar reviewers' real accounts and roles (demo reviewer only, local) | You | Before any real review |
| 39 | Share-card image and local reminders need a phone to test (Expo Go); the web preview shows the rest of the flow | You | Try via Expo Go |
| 40 | Admin video entry (`/v1/admin/videos`) not built: no channel has given permission yet, so the "Watch a scholar explain" button stays hidden | Claude | When a channel agrees |

## 🆕 Added in M3

| # | Item | Owner | Notes |
|---|---|---|---|
| 41 | ~~Development build for live Recite on phones~~ Done in code (DECISIONS #64): needs a new EAS build (your OK) and, for iPhone, the Apple Developer account | You | Code ready |
| 42 | **Better evaluation data:** word-level injected mistakes (needs word timestamps), plus children, women and non-native reciters (recordings with consent) | You + Claude | v1 harness uses 2 professional reciters |
| 43 | **GPU deploy of the speech service** (Cloud Run L4, europe-west1): needs your yes, the Tadabbur budget alert (#2) and the L4 quota checked | You | Asked at the end of M3 |
| 44 | Revision queue (SM-2) built on recitation mistakes | Claude | M4 |
| 46 | **Recitation precision 72.4% vs ≥ 90% target** (ml/eval Results v1). Errors are concentrated in very short repetitive ayahs (An-Nas). Next: word-level timestamps, beam search / larger Quran model (NeMo, M6), GPU 1 s step, richer eval set (#42). The UI already errs on the side of not flagging | Claude | Before launch (acceptance criterion §15) |
| 45 | Saving recordings (opt-in `save_audio`) and "Play my recitation" in mistake detail | Claude | M5, with consents |

## 🆕 Added in M4

| # | Item | Owner | Notes |
|---|---|---|---|
| 47 | ~~Speech-to-text provider for voice notes~~ Our own multilingual Whisper (DECISIONS #65); deploy needs your OK. Hausa accuracy to be checked by a Hausa speaker | You | Code ready |
| 48 | Display names: guests show as "Member" in circles until sign-up and profile names arrive (M5) | Claude | M5 |
| 49 | Voice-note recording and the daily reminder need a phone (Expo Go) or a normal browser to test; the in-app browser pane blocks the microphone | You | Try on your phone |
| 50 | Circle moderation (report or remove a post, leave a circle, teacher removes a member) | Claude | M5 |

## 🆕 Added in M5

| # | Item | Owner | Notes |
|---|---|---|---|
| 51 | **Confirm analytics are opt-in** (CLAUDE.md says opt-out; DECISIONS #46 chose opt-in for GDPR/NDPA safety) | You | One-line change if you prefer opt-out |
| 52 | Legal review of `docs/store/privacy-policy.md` and `terms.md`; host them, plus `/delete-account`, on your domain | You + counsel | Required for store listings |
| 53 | **Test builds:** `eas build --profile preview` (iOS + Android) needs your Expo login (#6) and uses EAS build credits: your OK first. Then the dev build unlocks live Recite on phones (#41), Sentry and remote push | You | Commands in `docs/RELEASE.md` |
| 54 | Manual VoiceOver and TalkBack pass on a real device (onboarding → card → commit). The static check passes: every control has a role, and every input a label | You / tester | Needs a phone |
| 55 | Verified parental consent (beyond the grown-up check) if listing in Apple Kids or Google Families (#26) | You | Decide before submission |

## 🆕 Added in M6

| # | Item | Owner | Notes |
|---|---|---|---|
| 56 | **Decide what (if anything) is paid, and the prices.** Proposal in `docs/pricing.md`; nothing is gated today | You | Before enabling purchases |
| 57 | Run the NeMo fine-tuning notebook (GPU cost: your OK), after confirming the training-data licence | You + Claude | Then the benchmark decides the default engine |
| 58 | Turn on tashkeel checks only once an engine passes the benchmark (DECISIONS #50) | Claude | Phase 2 |

## 🆕 Content & go-live

| # | Item | Owner | Notes |
|---|---|---|---|
| 59 | **Rotate the Quran Foundation client secret** (it was visible in a screenshot) and paste the new one into `services/jobs/.env`. Request **Production** credentials too: Pre-live only has surahs 1–2 | You | Then: `python -m tadabbur_jobs ingest_tafsir qf --resource-id 169` |
| 60 | Send the Qur'an Project notification/MoU email (`docs/licensing/quran-project-request.md`) | You | Then their introductions can be loaded |
| 61 | Approve the real drafting run for the launch scope (NVIDIA API, ~800 ayahs) | You | Small trial-credit cost |

## 📋 Before production traffic

| # | Item |
|---|---|
| 24 | **NVIDIA production licensing / self-hosted NIM.** The build.nvidia.com free endpoints are under NVIDIA's API trial terms (the key page says "API testing use only", and keys expire after 6 months) |
| 25 | Apply to NVIDIA Inception and Google for Startups Cloud credits |
| 26 | Decide whether to list in Apple Kids / Google Families categories (affects kid mode and SDK rules) |
| 27 | Hausa reviewer for AI-translated reflection text (Hausa Tadabbur Cards). The Hausa store listing is approved (DECISIONS #76) |
| 62 | **Custom SMTP for Supabase Auth emails** before inviting testers: the built-in sender only reaches team members and is rate-limited (docs/RELEASE.md) |
| 80 | **Expo SDK 58 patch updates (14 packages, incl. React Native 0.88.2, expo-router 58.1, react-native-screens 4.31).** Held back with `expo.install.exclude` in `apps/mobile/package.json` (DECISIONS #82) because they change native code: phones that already have the app share a runtime version with new builds, so mixing them could crash the app after an update. Install them with `npx expo install --fix`, remove the exclude list, and bump the runtime version in the same change as the next APK/IPA build. |
| 81 | **Ihya: the 12 books missing from Wikisource** (Arabic), and **English Vols. II–IV** (the owner has Vol. I). Add the text to `data/sources/` and re-run `ingest_ihya` (docs/licensing/ihya.md) |
| 82 | **Keep the Darul-Ishaat permission email** and check it covers use in a paid app, and which credit line they want (docs/licensing/ihya.md) |
| 83 | ✅ Done 2026-12-24 (release `android-4`). **New Android build** for the download page (the old one expired 2026-12-17) and for the new app icon and splash. Needs the owner's OK (uses an Expo build credit), then `gh release create` (docs/RELEASE.md) |
| 84 | **Hausa wording of the mushaf and Hifz screens** needs the Hausa editor's review (`mushaf.*`, `shelf.*`, `hifz.emptyBody`, `common.clear` in `ha.json`) |
| 85 | **Google sign-in for reviewers:** create the Google OAuth client, enter it in Supabase (Authentication → Sign In / Providers → Google), then redeploy the review site (needs the owner's OK) |
