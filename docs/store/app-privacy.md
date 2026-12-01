# App Store: App Privacy answers (draft)

**Tracking:** No. Tadabbur does not track users across apps or websites, and contains no advertising or attribution SDKs.

| Data type | Collected? | Linked to the user? | Purpose | Notes |
|---|---|---|---|---|
| Email address | Only if the user saves their progress with email | Yes | App functionality (account) | Guests use the app with no email at all |
| Name (display name) | Optional | Yes | App functionality (shown in circles) | |
| Audio data | Recitation audio is processed live and **discarded**. Saved only with the separate "save recordings" consent; voice notes are stored privately | Yes (saved recordings, voice notes) | App functionality | Donating recordings for research is a separate, revocable opt-in. Never offered in kid mode |
| Other user content | Journal check-ins, notes, circle posts, bookmarks | Yes | App functionality | |
| Product interaction | Only if the user turns on "Help improve Tadabbur" | **No** (random install id, no account id) | Analytics | Off by default; always off in kid mode |
| Crash data | When crash reporting ships (Sentry) | No | App functionality | No PII in reports |

Not collected: location, contacts, browsing history, financial info, health data, identifiers for advertising.

Account deletion: in-app (Settings → Delete my account) and on the web (`/delete-account`).
