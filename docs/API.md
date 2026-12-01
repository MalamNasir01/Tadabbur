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

Remaining endpoints (Hifz, circles, teacher, account): CLAUDE.md §10, from M3.
