# Plans & regional pricing (PROPOSAL: product owner decides)

Principle: **the core stays free.** Reading, Tadabbur Cards, Journal and basic Hifz never sit behind a paywall. Paid plans fund scholar review and the GPU recitation service, and let people sponsor learners who can't pay.

| Plan | Who | Ideas for what it adds (none gated yet) | Store product |
|---|---|---|---|
| **Free** | Everyone | All reading, cards, Journal, circles, Hifz with daily recitation sessions | — |
| **Premium** | Individuals | Unlimited live recitation, detailed mistake history, offline packs for every surah, more Ask questions | `premium_monthly`, `premium_yearly` |
| **Family** | Up to 6 people | Premium for everyone, plus a parent dashboard for kid-mode children | `family_yearly` |
| **Institutions** | Islamiyya schools, teachers with many students | Teacher Mode at scale, class reports, bulk invites | invoiced / `institution_yearly` |
| **Sponsor a learner** | Donors | Funds Premium for a learner in need; no personal data is shared with the sponsor | `sponsor_monthly` (non-renewing option) |

## Regional pricing (proposal)
- Use the stores' **local price tiers**: the App Store's NGN pricing and Google Play's local prices. Don't convert USD prices mechanically.
- **Nigeria:** Premium about ₦1,500/month or ₦12,000/year. Family about ₦25,000/year.
- **Other West African markets:** match purchasing power; the Play Console's suggested local prices are a good start.
- **Diaspora (UK/EU/US):** Premium about £3.99/month; Sponsor tiers £5, £10 and £25.
- **Scholarships:** every Sponsor purchase funds a Premium code given to learners through partner Islamiyyas.

## Technical status (M6)
- `entitlements` table (users read their own; only the API writes) and a RevenueCat webhook (`POST /v1/billing/revenuecat`, shared secret, idempotent per event).
- `GET /v1/me/entitlements` reports what a user has.
- The in-app purchase screen (`react-native-purchases`) needs the development build and RevenueCat keys (OPEN_ITEMS #21). **No feature is gated** until the product owner decides (OPEN_ITEMS #56).
