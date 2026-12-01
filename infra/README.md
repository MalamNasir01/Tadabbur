# Infrastructure

Target: shared project `propabridge-prod` (`studio-6084005125-75144`), region `europe-west1`. Every resource is prefixed `tadabbur-` and labelled `app=tadabbur` (DECISIONS #7).

**Nothing here is applied without the product owner's explicit OK.** A GPU instance costs money while it runs; with `min_instances = 0` it costs nothing while idle.

## Speech service (Cloud Run + NVIDIA L4)
- `speech.Dockerfile`: the image, with the safetensors Whisper weights baked in (run `ml/models/convert_whisper.sh` first).
- `terraform/`:
  - Artifact Registry repository;
  - a least-privilege service account;
  - two secrets (speech token secret, database URL);
  - the Cloud Run service (1 × L4, 8 CPU / 32 GiB, no CPU throttling, 3600 s timeout, scale 0–2).

Before the first deploy:
1. The Tadabbur budget alert exists (OPEN_ITEMS #2).
2. The L4 quota in `europe-west1` is confirmed (`gcloud run regions describe` / Quotas page).
3. The secret values are added in Secret Manager. Claude never sees or handles them.
4. The product owner says yes to the exact commands: `docker build`, `docker push`, `terraform plan`, then `terraform apply`.
