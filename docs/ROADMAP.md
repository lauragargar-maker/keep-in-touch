# Status and roadmap

## Current status (v1, in production)

- v1 implemented as specified in `PLAN.md` and `UI_DESIGN.md`, with unit, integration and e2e tests.
- Deployed on Vercel (`lets-keep-in-touch.vercel.app`) with Neon Postgres; Google sign-in works.
- Production database starts empty: the owner will add people / import LinkedIn and connect Gmail later.

### History
| Date | Change |
|---|---|
| 2026-12 | Plan validated (3 critic rounds), UI designed, v1 built ("Amigos CRM" working name) |
| 2026-12 | Optional AI access to private notes (`ai_use_notes`), custom select arrow |
| 2026-12 | Moved from the `MyStuff` repo to `keep-in-touch`; renamed to "En contacto" / "Keep in touch" |
| 2026-12 | Docs and code comments translated to English (UI stays Spanish) |
| 2026-12 | Production deployment: Vercel + Neon integration, `APP_URL` defaults to the Vercel domain, public `/privacidad` page |

## Known limitations

- **Google brand verification not done.** Sign-in shows "Google hasn't verified this app" (click *Advanced → Go to En contacto*).
  Google's brand check reported: (1) homepage domain not verified in Search Console, (2) homepage behind a login page,
  (3) homepage doesn't explain the app's purpose. Optional for personal use.
- First Gmail sync covers the last 12 months; the daily cron has a ~45 s budget, so a large backlog may need several
  "Sincronizar ahora" runs or days.
- LinkedIn data only arrives via the manual CSV export or pasted text (no API/scraping, by design).
- Single user only (`OWNER_EMAIL`).

## Backlog (ideas, not committed)

Pick from here when evolving the app; update this file as items are done or discarded.

- **Google brand verification**: public landing page on `/` for signed-out visitors explaining the app (links to
  `/privacidad`), plus Google Search Console verification via a `google-site-verification` meta tag driven by an env var.
- **Custom domain**: add it in Vercel, set `APP_URL`, add the new redirect URI in Google Cloud.
- **Import existing local data**: a JSON import matching `/api/export`, to move data between environments.
- **Reminders**: weekly email/push digest with the "Contacta esta semana" list (out of v1 scope).
- **More sources**: calendar (meetings count as contact), WhatsApp export, Google Contacts birthdays.
- **Duplicate merging** of people (manual merge UI).
- **PWA / mobile**: installable app, share-sheet target to paste LinkedIn posts.
- **Bilingual UI** (Spanish/English).

Out of scope by decision (see `PLAN.md` §1): LinkedIn scraping, multi-user, native app.
