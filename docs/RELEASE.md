# Release

Filled in during M5. EAS profiles: `development`, `preview` (internal testing), `production`.
**Every `eas build` / `eas submit` / `gcloud run deploy` / `terraform apply` needs the product owner's OK first** (CLAUDE.md §1).

## M5: builds and submission (nothing here runs without the product owner's OK)

1. `cd apps/mobile && npx eas login`, then `npx eas init`. Links the Expo project; needs your account.
2. **Development build** (unlocks live Recite on phones, Sentry, remote push): `npx eas build --profile development --platform all`.
3. **Internal testing:** `npx eas build --profile preview --platform all`. Android gives an APK; iOS needs Apple credentials.
   - **Download page:** Expo deletes test builds after 14 days, so never link to `expo.dev/artifacts`. Download the APK, then `gh release create android-<build> tadabbur.apk` (the file must be named `tadabbur.apk`). The page links to the newest release and never needs editing. Publish page changes by copying `web/download/` to the `gh-pages` branch.
4. **Store builds:** `npx eas build --profile production --platform all`, then `npx eas submit --profile production` (needs the ASC app ID, team ID and Play service-account JSON, all kept outside the repo).
5. **Over-the-air JS fixes:** `npx eas update --channel production --message "…"`.

**Checklist before submission:**
- real bundle ID (#3);
- privacy policy and terms hosted (#52);
- `/delete-account` hosted;
- demo account for review;
- App Privacy (`docs/store/app-privacy.md`) and Data safety (`docs/store/data-safety.md`) entered;
- screenshots per `docs/store/listing-en.md`;
- Hausa listing reviewed (#27);
- `MOCK_MODE=false` and **no SAMPLE content** in the production database.

## Cloud deployment: tadabbur-dev (first done 2026-12-01)

Everything is labelled `app=tadabbur`, in project `studio-6084005125-75144`, region `europe-west1`.
Each command below costs money or changes the live system, so run it only with the product owner's OK.

| Piece | Where |
|---|---|
| Database | Supabase `tadabbur-dev` (`giusjagvyesscwrylujo`, eu-central-1); services log in as `tadabbur_svc` via the pooler |
| API | `https://tadabbur-api-480235407496.europe-west1.run.app` |
| AI (reflection) | `https://tadabbur-reflection-480235407496.europe-west1.run.app` (called by the API with `X-Internal-Token`) |
| Scholar review site | `https://tadabbur-review-480235407496.europe-west1.run.app` (review queue, user reports, `/delete-account` for the stores); API allows it via `CORS_ORIGINS` |
| Speech | `wss://tadabbur-speech-480235407496.europe-west1.run.app/v1/recite` (Whisper on CPU, DECISIONS #54) |
| Images | Artifact Registry `europe-west1-docker.pkg.dev/studio-6084005125-75144/tadabbur/{api,reflection,speech-cpu}` |
| Secrets | `tadabbur-database-url`, `-internal-token`, `-speech-token-secret`, `-nvidia-api-key`, `-supabase-secret-key` (each service account reads only its own) |

```bash
# 1. Database: new migrations only (no seeds)
pnpm exec supabase db push --remote --yes
# 2. Build all images in Cloud Build
gcloud builds submit --config infra/cloudbuild.yaml --region europe-west1 .
# 3. Roll out a new image (env and secrets stay as they are)
gcloud run deploy tadabbur-api --region europe-west1 --image europe-west1-docker.pkg.dev/studio-6084005125-75144/tadabbur/api:manual
# 4. Android test build (APK) pointing at these services: profile "preview" in apps/mobile/eas.json
cd apps/mobile && npx eas-cli build -p android --profile preview
```

Content jobs run from a laptop against the hosted database (`DATABASE_URL` read from Secret Manager, never typed):
`embed_passages`, then `draft_reflections --surah N`. Drafts go to the review queue, and **nothing appears in the app until a reviewer approves and publishes it.**

### Supabase Auth settings for test builds (dashboard, done by the product owner)
1. **Authentication → Sign In / Providers:** turn on **Allow anonymous sign-ins** (guest mode, §12.1). **Email** stays on.
2. **Authentication → URL Configuration:** Site URL = the review site address above, and add it under Redirect URLs, so emailed sign-in links open the review site.
3. **Authentication → Emails → Magic Link** template (editable only after step 4's custom SMTP): make the body show the code, e.g. `Your Tadabbur sign-in code is {{ .Token }}. It expires in one hour.` The app signs in with this 6-digit code (DECISIONS #60).
4. Supabase's built-in mail sender only delivers to your own team's addresses and a few emails an hour. Before inviting testers, set up custom SMTP (Authentication → Emails → SMTP settings, e.g. Resend or Brevo); OPEN_ITEMS #62.
