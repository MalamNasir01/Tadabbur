# Google Play: Data safety answers (draft)

- **Data shared with third parties:** None for advertising. Processors that act on our behalf are listed in `docs/PRIVACY.md` (Supabase, Google Cloud, NVIDIA, PostHog EU if enabled, Sentry if enabled).
- **Data collected:**
  - Email address (optional, account).
  - Name (optional, display name).
  - Voice or sound recordings: live recitation is processed and discarded. Saved recordings and voice notes only by the user's choice.
  - Other user-generated content (journal, notes, posts).
  - App interactions (optional, anonymous, opt-in analytics).
- **Is data encrypted in transit?** Yes (HTTPS/WSS only).
- **Can users request deletion?** Yes, in the app and on the web (`/delete-account`). It deletes the account, all rows and all files.
- **Data collection is optional?**
  - Email, name, analytics, saved recordings, research donation: optional.
  - The app works fully as a guest.
- **Families policy:** if listed in the Families program, kid mode applies. It turns off circles, AI questions, sharing, research donation and analytics; a parental gate guards changes, and no advertising IDs exist in the app.
