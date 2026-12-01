# API

The OpenAPI spec is served by each service at `/docs` (local: http://127.0.0.1:8000/docs). TS types are generated into `packages/shared-types` from M1.

## Implemented (M0)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/healthz` | public | all services |
| GET | `/readyz` | public | speech: 503 until the model is loaded |
| GET | `/v1/meta` | public | mock-mode flag, sample label, attribution |
| GET | `/v1/surahs` | public | metadata only, cacheable (mock in M0) |

Planned endpoints: CLAUDE.md §10.
