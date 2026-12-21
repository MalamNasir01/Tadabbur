# Privacy (working notes, not the public policy)

Frameworks: Nigeria Data Protection Act 2023 and GDPR (diaspora users).

## Principles in the code
- Recitation audio is processed in memory and discarded by default. Saving and donating recordings are separate, revocable opt-ins (`consents`).
- Kid mode: no social features, no free-text sharing, parental consent, no third-party analytics identifiers.
- Account deletion in-app and on the web; data export as JSON.
- Analytics: no personal data, no recording content, opt-out in Settings.

## Processors (DPA list; to complete before launch)

| Processor | Purpose | Region | Status |
|---|---|---|---|
| Supabase | database, auth, storage | EU (Frankfurt) | planned |
| Google Cloud | API, speech, AI services | EU (europe-west1) | planned |
| NVIDIA API Catalog | AI drafting (no user data sent) | US | planned; production licence pending |
| Google (Gemini API, paid tier) | Answers to "Ask" questions; backup for drafting. Receives the question text (no user ID or account details) and source passages. Paid-tier terms: not used to train Google models | US / global | active (DECISIONS #84) |
| Expo (EAS) | builds, push notifications | US | planned |
| SMS provider (Twilio/Termii) | phone sign-in codes | TBD | not chosen |
| Sentry, PostHog EU | crash reports, analytics | EU | skipped for now |

The public privacy policy, terms and account-deletion page are drafted in M5 (OPEN_ITEMS #22).
