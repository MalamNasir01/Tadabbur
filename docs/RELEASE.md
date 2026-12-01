# Release

Filled in during M5. EAS profiles: `development`, `preview` (internal testing), `production`.
**Every `eas build` / `eas submit` / `gcloud run deploy` / `terraform apply` needs the product owner's OK first** (CLAUDE.md §1).

## M5: builds and submission (nothing here runs without the product owner's OK)

1. `cd apps/mobile && npx eas login`, then `npx eas init`. Links the Expo project; needs your account.
2. **Development build** (unlocks live Recite on phones, Sentry, remote push): `npx eas build --profile development --platform all`.
3. **Internal testing:** `npx eas build --profile preview --platform all`. Android gives an APK; iOS needs Apple credentials.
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
