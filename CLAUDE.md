@AGENTS.md

# Keep in touch ("En contacto") — project context

Personal CRM for staying in touch with former coworkers. Single user (the owner). Each person has a profile with
relevance 1–5, contact history and life/career updates (LinkedIn, Gmail, manual); the **Hoy** (Today) screen recommends
who to contact and why.

Read these before larger changes:
- `docs/PLAN.md` — approved v1 plan: data model, scoring rules, ingestion, security (validated in 3 critic rounds, `docs/PLAN_REVIEW_LOG.md`).
- `docs/UI_DESIGN.md` — UI principles (P1–P7) with rationale, screens, rejected alternatives, deviations log.
- `docs/ROADMAP.md` — current status, known limitations and backlog of possible improvements.

## Conventions (owner's preferences)

- **Language**: the app UI is in **Spanish** (labels, messages, reasons, errors shown to the user). Everything else is in
  **English**: README, docs, code comments, commit messages, test names, developer-facing errors.
- Talk to the owner in the language they use (usually Spanish). Ask clarifying questions when information is missing.
- Keep docs in sync: when behaviour or UI changes, update `README.md`, the relevant `docs/` file (add a row to
  `docs/UI_DESIGN.md` §8 "Deviations" for UI changes) and `docs/ROADMAP.md`. Regenerate screenshots if the UI changed visibly.
- Every change ships with tests. Run `npm run lint && npm test && npm run test:e2e` before committing.
- Never commit secrets (`.env.local`, real emails, keys). The repository is **public**.
- Pushing to `main` deploys to production automatically (Vercel).

## Stack

Next.js 16 (App Router, Turbopack) + TypeScript · Tailwind CSS v4 · Drizzle ORM on Postgres (Neon in production,
PGlite locally/tests) · Google OAuth + Gmail API (`google-auth-library`, `googleapis`) · `jose` sessions ·
optional Claude via `@anthropic-ai/sdk` · Vitest + Playwright.

## Commands

```bash
npm run dev          # http://localhost:3000 (PGlite in .data/pglite when DATABASE_URL is unset)
npm run db:seed      # 6 sample people (local)
npm run lint         # tsc --noEmit
npm test             # unit + integration (Vitest, in-memory PGlite)
npm run test:e2e     # Playwright; starts its own server on :3100 with NEXT_DIST_DIR=.next-e2e and DEV_LOGIN=1
npm run db:generate  # after editing src/lib/db/schema.ts → new SQL in drizzle/ (commit it)
npm run db:migrate   # applies drizzle/ to DATABASE_URL_UNPOOLED || DATABASE_URL (runs on every Vercel build)
npm run docs:screenshots  # regenerate docs/screenshots (see scripts/screenshots.cjs for prerequisites)
```

Local `.env.local` needs `OWNER_EMAIL`, `SESSION_SECRET`, `ENCRYPTION_KEY` and, to skip Google, `DEV_LOGIN=1`
(adds "Entrar (modo desarrollo)"; never works in production).

## Code map

```
src/proxy.ts                    first auth layer (Next 16 "middleware"); public paths in lib/auth/session.ts isPublicPath()
src/app/actions.ts              ALL server actions; each one calls requireOwner() first
src/app/page.tsx                Hoy (dashboard)          src/app/personas/...   list, new, [id] profile, [id]/editar
src/app/importar/page.tsx       LinkedIn CSV + Gmail     src/app/ajustes/       settings
src/app/login, privacidad       public pages (privacidad = privacy policy required by Google OAuth)
src/app/api/auth/*              Google OAuth (login, gmail, callback, logout, dev-login)
src/app/api/cron/sync           daily Gmail sync (Vercel Cron, Bearer CRON_SECRET)
src/app/api/export              JSON export of everything
src/components/                 client/server UI pieces (ui.tsx = shared primitives)
src/lib/domain/                 PURE logic, fully unit-tested: scoring.ts, dates.ts, classifier.ts, matching.ts,
                                contact-rules.ts, birthdays.ts, types.ts (enums, labels, DEFAULT_CADENCES)
src/lib/db/                     schema.ts, client.ts (getDb: Postgres or PGlite), repo.ts (all queries + validation)
src/lib/services/               dashboard.ts (evaluateAll/buildDashboard), linkedin-import.ts, drafts.ts
src/lib/integrations/           linkedin/ (csv, plan-import), gmail/ (sync, google-client, types), ai/provider.ts
src/lib/auth/                   session.ts, google.ts, require-owner.ts, oauth-start.ts
src/lib/env.ts, crypto.ts       env access; AES-256-GCM for Gmail tokens
tests/unit, tests/integration   Vitest (integration uses in-memory PGlite via tests/integration/helpers.ts)
tests/e2e/flujo.spec.ts         Playwright smoke flows
```

## Key domain rules (details in docs/PLAN.md §3–4)

- Cadence per relevance {5:30, 4:60, 3:90, 2:180, 1:365} days (editable in settings and per person).
  Score = weight × min(days/cadence, 3) when ratio ≥ 0.8, plus active updates (≤ 45 days) with linear decay.
  Relevance ≥ 4 overdue (or with an importance-3 update) is always shown; otherwise top 7. Snoozed/archived excluded.
- Last contact = max(counting interactions, approximate date) or creation date.
- Update statuses: `sugerida` (auto-detected, needs confirmation, hidden after 45 days) → `activa` → `atendida`/`descartada`.
  Only manual or sent interactions handle updates. Emails with > threshold recipients (default 5) don't count as contact.
- Enum values and status names are Spanish identifiers in code (`al_dia`, `vencido`, `cambio_trabajo`…) — keep them.
- All day calculations use `APP_TIMEZONE` (default Europe/Madrid) with an injected `now`.
- AI requires both `ANTHROPIC_API_KEY` and the settings toggle; notes go to the AI only with the extra `ai_use_notes`
  opt-in. Always falls back to rules/templates. Default model `AI_MODEL` = `claude-opus-5-5`.

## Gotchas

- Next.js 16 differs from older versions: `proxy.ts` instead of middleware, async `params`/`searchParams`. Check
  `node_modules/next/dist/docs/` before using unfamiliar APIs. `next dev` rewrites `AGENTS.md` — commit it as is.
- Tailwind v4: custom classes (`btn`, `card`, `input`…) are defined with `@utility` in `src/app/globals.css`;
  `@apply` of custom classes inside `@layer components` fails.
- Use the Unicode-aware `w()` helper in `classifier.ts` for word boundaries (`\b` breaks on accented letters).
- Two dev servers at once need different `NEXT_DIST_DIR` (e2e already uses `.next-e2e`). `next dev` with a custom
  dist dir may touch `tsconfig.json` — revert that change.
- Server action body limit is 6 MB (`next.config.ts`); LinkedIn CSV uploads are capped at 4 MB (Vercel's limit is 4.5 MB).
- Schema changes: edit `schema.ts`, run `npm run db:generate`, commit the SQL; production migrates on the next deploy.
- Session cookie `kit_session` (JWT audience `keep-in-touch`); OAuth state cookie `kit_oauth`.

## Production

- Vercel project deployed from `main` (auto-deploy on push); production domain `lets-keep-in-touch.vercel.app`.
- Neon Postgres added through the Vercel integration (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`).
- Env vars set in Vercel: `OWNER_EMAIL`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` (optional `ANTHROPIC_API_KEY`, `AI_MODEL`, `APP_URL` for a custom domain).
  Changing `ENCRYPTION_KEY` invalidates stored Gmail tokens (reconnect Gmail).
- Google Cloud project `keep-in-touch`: OAuth app **published "In production" but unverified** (personal use; the
  "unverified app" warning is accepted). Redirect URIs: `https://lets-keep-in-touch.vercel.app/api/auth/callback` and
  `http://localhost:3000/api/auth/callback`. Brand verification is pending/optional (see docs/ROADMAP.md).
- Daily cron `17 5 * * *` UTC on `/api/cron/sync` (`vercel.json`).
