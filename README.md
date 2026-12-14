# 🤝 Keep in touch (En contacto)

A personal CRM to **stay in touch with your former coworkers**.
Every person has a profile with a relevance level (1–5), a contact history and life/career updates (from LinkedIn, Gmail or added by hand),
and the **Hoy** ("Today") screen tells you who to reach out to and why.

The app's user interface is in Spanish ("En contacto"); UI labels are quoted below as they appear on screen.

- 📄 Validated plan: [`docs/PLAN.md`](docs/PLAN.md) · review log: [`docs/PLAN_REVIEW_LOG.md`](docs/PLAN_REVIEW_LOG.md)
- 🎨 UI design and rationale: [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md)
- 🗺️ Status, known limitations and backlog: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- 🤖 Context for AI coding sessions (conventions, code map, production setup): [`CLAUDE.md`](CLAUDE.md)

![Today screen](docs/screenshots/hoy.png)

## How recommendations work

| Relevance | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|
| Talk every (editable) | 30 d | 60 d | 90 d | 180 d | 365 d |

- Score = time since last contact (relative to the person's cadence, capped) × relevance weight + recent unattended updates.
- Overdue people with relevance **4–5 always show up**; from the rest, the 7 with the highest score.
- Every recommendation explains why ("Hace 74 días que no habláis (objetivo: cada 30)" — 74 days since you last talked, target every 30; "Novedad: nuevo trabajo en Google" — update: new job at Google).
- Logging a contact ("Ya hablé" — "I talked to them") resets the counter and marks their updates as handled. "Posponer" (snooze) hides the person for 1 week / 1 month / 3 months.

## Local development (no external setup needed)

Requirements: Node 22+.

```bash
git clone https://github.com/lauragargar-maker/keep-in-touch.git
cd keep-in-touch
npm install
cp .env.example .env.local      # then fill in OWNER_EMAIL, SESSION_SECRET, ENCRYPTION_KEY (openssl rand -base64 32)
echo "DEV_LOGIN=1" >> .env.local # adds a "Entrar (modo desarrollo)" button to log in without Google
npm run db:seed                  # sample data (optional)
npm run dev                      # http://localhost:3000
```

Without `DATABASE_URL` the app uses **PGlite** (embedded Postgres) stored in `.data/`.

## Tests

```bash
npm test           # unit + integration (Vitest + PGlite, ~20 s)
npm run test:e2e   # end-to-end (Playwright; starts its own server)
npm run lint       # type checking
```

To refresh the screenshots in `docs/screenshots/`, see the instructions at the top of `scripts/screenshots.cjs` and run `npm run docs:screenshots`.

## Cloud deployment (Vercel + Neon)

1. **Vercel project**: on [vercel.com/new](https://vercel.com/new), import the `keep-in-touch` repository (the app is at the root).
   The first build will fail because there is no database yet — that's expected.
2. **Database**: in the Vercel project → *Storage* → *Create Database* → **Neon** (free plan) → connect it to the project.
   This sets `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used for migrations) automatically.
3. **Google OAuth** (login + Gmail), in [Google Cloud Console](https://console.cloud.google.com/):
   1. Create a project → *APIs & Services* → enable the **Gmail API**.
   2. *OAuth consent screen*: type **External**, add your email as a test user and the scopes `openid`, `email`, `profile`, `gmail.readonly`.
   3. **Publish the app** ("Publish app" → *In production*). Verification is not needed for personal use: Google will show the
      "Google hasn't verified this app" warning → *Advanced* → *Go to …*. If you leave it in *Testing* mode, the Gmail permission
      expires every 7 days and you would have to reconnect.
   4. *Credentials* → **OAuth client ID** (Web application). Redirect URI: `https://YOUR-APP.vercel.app/api/auth/callback`
      (use the production domain shown in Vercel; add `http://localhost:3000/api/auth/callback` too for local use).
      Copy `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. **Environment variables** (Vercel → *Settings* → *Environment Variables*): `OWNER_EMAIL`, `SESSION_SECRET`, `ENCRYPTION_KEY`,
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CRON_SECRET` (generate each secret with `openssl rand -base64 32`);
   optional: `ANTHROPIC_API_KEY`, `AI_MODEL`, `APP_URL` (only needed for a custom domain; by default the Vercel production domain is used).
   Do **not** set `DEV_LOGIN` in production (it is ignored there anyway).
5. **Redeploy** (*Deployments* → ⋯ → *Redeploy*). The build runs the migrations (`vercel.json`) and schedules the daily Gmail sync
   (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
6. Sign in with your Google account → *Importar* (Import) → *Conectar Gmail* (Connect Gmail) → *Sincronizar ahora* (Sync now). The first sync fetches the last 12 months.

> ⚠️ Keep `ENCRYPTION_KEY` safe: if it changes, the stored Gmail tokens can't be decrypted and you'll need to reconnect Gmail.

## Data sources

- **LinkedIn**: LinkedIn has no API for this and scraping violates its terms, so the app uses the **official export**
  (*Settings → Data privacy → Get a copy of your data → Connections*). Import it every 1–2 months: company/title changes since the
  previous import become updates. New connections come **unchecked** so you only pick your former coworkers.
  You can also **paste the text of a post** into a person's profile and it gets classified automatically.
- **Gmail** (read-only): records when you emailed each other. Emails with more than N recipients (5 by default) don't count.
  Received emails are scanned for updates ("me incorporo a…" / "I'm joining…", "ha nacido…" / "was born…"), which stay as *suggested* until you confirm them.
  Only sender, recipients, date, subject and a snippet are stored.
- **Manual**: "Ya hablé", updates and notes.

## AI (optional)

With `ANTHROPIC_API_KEY` **and** the toggle enabled in *Ajustes* (Settings), Claude (`AI_MODEL`, default `claude-opus-5-5`) classifies updates
and drafts messages. Without it, rules (Spanish/English) and templates are used instead.
Your private notes about each person are only sent to Claude if you also enable "Permitir que use mis notas…" (allow it to use my notes) in *Ajustes*
(only when asking for a message idea, max. 2,000 characters; Claude is told not to mention sensitive topics).

## Privacy and security

- Only `OWNER_EMAIL` (with a Google-verified email) can sign in. Every page, action and API route checks the session (not just the proxy).
- Gmail tokens are encrypted (AES-256-GCM). Session cookie is `httpOnly` + `Secure` + `SameSite=Lax`, valid for 30 days.
- *Ajustes → Exportar todo (JSON)* (Export everything) for backups. Deleting a person removes their whole history.

## Structure

```
src/lib/domain/        pure logic (scoring, dates, classifier, matching)
src/lib/db/            Drizzle schema, client (Postgres/PGlite), repository
src/lib/integrations/  linkedin/, gmail/, ai/
src/lib/services/      dashboard, LinkedIn import
src/lib/auth/          Google OAuth, session
src/app/               pages, server actions, API routes
tests/                 unit/, integration/, e2e/, fixtures/
```
