# API

The OpenAPI spec is served at `/docs` (local: http://127.0.0.1:8000/docs). App types are generated from it into `packages/shared-types` with `pnpm types:gen`.

All public content endpoints set `Cache-Control` and a strong `ETag` (send `If-None-Match` and get `304`). Responses over 1 KB are gzipped. Reflections are served **only** when `status = 'published'`, both in the query layer and in RLS.

## Implemented (M1)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/healthz` | public | all services |
| GET | `/readyz` | public | speech: 503 until the model is loaded |
| GET | `/v1/meta` | public | mock-mode flag, sample label, attribution |
| GET | `/v1/surahs` | public | all 114, with `available_ayahs` (launch scope) |
| GET | `/v1/surahs/{n}?translations=en,ha` | public | surah + its available ayahs |
| GET | `/v1/ayahs/{verse_key}?translations=en,ha&words=true` | public | exact Uthmani text, credited translations, word-by-word |
| GET | `/v1/ayahs/{verse_key}/card?lang=en` | public | published Tadabbur Card; every sentence carries citations; `no_occasion_message` when no occasion is reported; 404 if none |
| GET | `/v1/daily-ayah?lang=en` | public | same ayah for everyone that day; prefers ayahs with a card |
| GET | `/v1/search?q=` | public | Arabic (normalised, tashkeel-insensitive) or translation text |
| GET | `/v1/packs/{surah-N\|juz-N}` | public | offline pack: text, EN+HA, words, published cards, `version` hash |

## User (Supabase JWT; guests are anonymous Supabase users) — M2

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/actions/{action_id}/commit` | `{reminder_at}`; idempotent per active action; the phone schedules the reminder |
| POST | `/v1/ask` | `{verse_key, question}` → answer with sources, or the fixed refusal. Rate-limited (20/user/h, 60/IP/h), off in kid mode, logged anonymously in `ask_logs` |
| POST | `/v1/assistant/ask` | `{question, lang}` → the Quran assistant: an answer from tafsir anywhere in the Quran (≤150 words, English), its sources, and the ayahs it relied on (name, Arabic, translation in `lang`) to open. Same rules, limits and anonymous log as `/v1/ask` (`ayah_id` empty); off in kid mode |
| POST | `/v1/assistant/transcribe?language=en\|ha\|ar` | Audio body (≤2 MB) → `{text, status}`: a spoken question as text the user can edit. Audio passes to the speech service in memory, never stored. 40/user/h; off in kid mode |
| POST | `/v1/search/voice?lang=` | Audio body (≤2 MB, a few seconds of recitation) → `{status, matches}`: up to 3 ayahs, best first, each with name, Arabic, translation, `end` (recitation can run into the next ayah) and `score`. Works in kid mode. 40/user/h |

Bookmarks, reports (`content_reports`) and reading your own actions go straight through supabase-js under RLS.

## Admin (role reviewer/editor) — M2

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/admin/review-queue?status=` | one row per ayah + version, with the number of check issues |
| GET | `/v1/admin/drafts/{verse_key}/{version}` | layers, each sentence's passage ids, full passages with licence/grading, check results, history |
| POST | `/v1/admin/reflections/{id}/approve\|reject\|edit\|publish` | per layer; reject and flagged-approve need a comment; publish needs `editor` |
| POST | `/v1/admin/cards/{verse_key}/{version}/approve\|reject\|publish` | the same decision for every layer of a card |
| GET | `/v1/admin/reports` · `/v1/admin/ask-logs` | content reports and anonymised questions |

## Reflection service (internal, `X-Internal-Token`)

| Method | Path | Notes |
|---|---|---|
| POST | `/internal/ask` | grounded Q&A; only the API calls it |

Jobs: `python -m tadabbur_jobs embed_passages [--verse-keys …]` and `python -m tadabbur_jobs draft_reflections --surah N | --verse-keys … [--force] [--bulk]`.

## Hifz (Supabase JWT) — M3

| Method | Path | Notes |
|---|---|---|
| POST/GET | `/v1/hifz/plans` | `{ayah_start, ayah_end, pace_ayahs_per_day}`; list includes sessions and best accuracy |
| POST | `/v1/hifz/sessions` | `{ayah_start, ayah_end, plan_id?, mode}` → `session_id`, single-use 5-minute `token`, `ws_url` (deployed) |
| GET | `/v1/hifz/sessions/{id}` | report: accuracy, mistakes (with word audio), counts by type, weakest ayah. Owner only |
| GET | `/v1/hifz/mistakes?days=30` | most frequent mistaken words |

## Speech service

`wss://…/v1/recite?session_id=…&token=…`: binary 16 kHz mono PCM16 frames (~250 ms) and `{type: start|stop|ping}` → `{type: ready|word|position|summary|error|pong}`. `/healthz`; `/readyz` (503 while loading, with the error if loading failed).

## Revision, Circles, Teacher Mode, notes (Supabase JWT) — M4

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/hifz/review-queue` | due ayahs first (SM-2), with the number due now |
| POST | `/v1/circles` | `{name}` → circle with an 8-character invite code; the creator is the teacher. Not in kid mode |
| POST | `/v1/circles/join` | `{invite_code}`; idempotent; rate-limited |
| GET | `/v1/circles` | my circles with role and member count |
| GET | `/v1/circles/{id}/feed` | daily ayah, posts, assignments (with my submission state), members. Members only |
| POST | `/v1/circles/{id}/assignments` | teacher only; `{title, ayah_start, ayah_end, due_at?}` |
| POST | `/v1/assignments/{id}/submit` | `{session_id}`: a finished session of mine that covers the range |
| GET | `/v1/teacher/students/{id}/report?circle_id=` | teacher of that circle, and **only while the student has `teacher_share` consent** |
| POST | `/v1/notes/transcribe` | `{path}` in my own folder → transcript (mock: `pending_provider`) |

Check-ins, teach logs, notes, consents and circle posts go through supabase-js under RLS.

Remaining endpoints (account deletion/export, kid mode): CLAUDE.md §10, from M5.
