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

Remaining endpoints (user, Hifz, admin): CLAUDE.md §10, from M2.
