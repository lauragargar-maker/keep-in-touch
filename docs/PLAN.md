# Plan v1 — "Keep in touch / En contacto" (personal CRM for former coworkers; working name during design: "Amigos CRM")

> Status: **APPROVED** in round 3 of validation with the critical reviewer (see `PLAN_REVIEW_LOG.md`).

## 1. Goal

Help a single person (the owner) keep in touch with their former coworkers.

1. **Profile per person** (details, relevance 1–5, history of interactions and updates).
2. **Updates** from three sources: LinkedIn (official CSV export + pasted text), Gmail (API, read-only) and manual entry.
3. **Dashboard** that recommends who to contact and why (it's been a while since you talked / important update).

### v1 success criteria
- When I open the dashboard I know in < 10 s who to write to and why.
- Every relevance 4–5 person whose contact is overdue **always** shows up on the dashboard (unless I snoozed them on purpose).
- Importing the LinkedIn CSV and syncing Gmail requires no code changes.
- The app works fully **without** configuring Gmail or AI (both are optional).

### Out of scope (v2+)
LinkedIn scraping (violates ToS), calendar, WhatsApp, multi-user, native app, push/email notifications, automatic duplicate merging.

## 2. Architecture decisions

| Topic | Decision | Reason |
|---|---|---|
| Platform | Cloud web app, responsive | User's request |
| Framework | **Next.js 16 (App Router) + TypeScript** | UI + API + cron in one project; trivial deployment on Vercel |
| Styling | Tailwind CSS v4 | Fast and consistent |
| DB | **PostgreSQL on Neon** (free, serverless driver) via **Drizzle ORM** | Relational; Neon scales to zero with cold starts of seconds, no manual pausing or special pooler |
| Tests | **Vitest** (unit + integration with **PGlite**, in-process Postgres) + **Playwright** (e2e smoke) | Real SQL without an external server |
| Auth | Custom Google OAuth (`googleapis` + `jose`), flow with `state` + PKCE, signed session cookie (`httpOnly`, `Secure`, `SameSite=Lax`, 30 days), `OWNER_EMAIL` **allowlist** and `email_verified` | Single user; the same OAuth serves Gmail |
| Protection | `proxy.ts` (new name for middleware in Next 16) to redirect **plus** `requireOwner()` in every route handler / server action / page | Defense in depth (precedent: CVE-2025-29927) |
| Gmail | Scope `gmail.readonly`, `access_type=offline`, `prompt=consent`. Google app published "In production" without verification (personal use; the "unverified app" warning is accepted) so the refresh token doesn't expire after 7 days | Reliable daily sync |
| AI | **Optional, two keys**: requires `ANTHROPIC_API_KEY` **and** enabling the toggle in Settings. Configurable model `AI_MODEL` (default `claude-opus-5-5`). Without AI → rule-based classifier | Privacy + cost under control |
| Deployment | Vercel (app + daily Vercel Cron) + Neon | HTTPS, serverless |
| Time | The domain receives an injected `now`; days computed in the `APP_TIMEZONE` zone (default `Europe/Madrid`) | Deterministic tests; Vercel Cron runs in UTC |

### Structure
```
keep-in-touch/
  src/app/              # pages and API routes
  src/lib/domain/       # pure logic: scoring, statuses, reasons, matching, CSV parser, classifier
  src/lib/db/           # Drizzle schema, client, repositories
  src/lib/integrations/ # gmail/, linkedin/, ai/
  src/lib/auth/         # OAuth + session + requireOwner
  tests/                # unit, integration (PGlite), e2e (Playwright)
  docs/                 # PLAN.md, PLAN_REVIEW_LOG.md, UI_DESIGN.md
```

## 3. Data model

- **person**: id, name, emails (`person_email` table, email normalized to lowercase and **globally unique**), linkedin_url (unique),
  company, position, city, relevance (1–5, **default 2**), tags (text[]), notes, birthday (day/month, optional year),
  cadence_days (nullable = use the one for their relevance), approx_last_contact (optional date), snoozed_until, archived, created_at, updated_at.
- **interaction**: id, person_id, date, channel (`email|linkedin|llamada|videollamada|en_persona|mensaje|otro` — email, LinkedIn, call, video call, in person, message, other),
  direction (`enviado|recibido|mutuo` — sent, received, mutual; `mutuo` only for manual entries: call, in person…), summary, source (`manual|gmail`),
  external_id (Gmail message id; **unique per `(person_id, external_id)`** → one email to 3 former coworkers creates 3 interactions, idempotent),
  recipient_count (for emails), counts_as_contact (bool computed at ingestion).
- **update**: id, person_id, date, type (`cambio_trabajo|cambio_puesto|hijo|boda|mudanza|logro|otro` — job change, role change, child, wedding, move, achievement, other),
  title, detail, importance (1–3), source (`linkedin_csv|linkedin_paste|gmail|manual`), dedupe_key (unique),
  **status** (`sugerida|activa|atendida|descartada` — suggested, active, handled, dismissed), created_at.
  - Manual and CSV import → `activa`. Detected in email or pasted text → `sugerida` (needs confirmation).
  - There is no `health` type (sensitive data; if the user wants to record it, it goes in notes/`otro` and is not sent to the AI).
- **linkedin_snapshot**: person_id, company, position, imported_at.
- **gmail_sync_state** (single row): AES-256-GCM encrypted tokens (`ENCRYPTION_KEY`), connected account, `last_synced_at`,
  cursor of the work in progress (batch of people + pageToken), last error.
- **settings** (single row): cadences per relevance, ai_enabled, recipient threshold (default 5).

### Interaction rules
- **Last contact** = max(interactions with `counts_as_contact = true`, `approx_last_contact`); if neither exists, `created_at`
  (so a newly created person gets a full cadence of grace and doesn't flood the dashboard).
- `counts_as_contact`: manual → always; gmail `enviado` → yes if recipient_count ≤ threshold; gmail `recibido` → yes only if
  it's direct (the person is the sender and ≤ threshold recipients). Mass CCs don't count.
- **Handling updates**: a manual or `enviado` interaction after an `activa` update marks it `atendida`.
  A `recibido` doesn't. "Felicitar" (congratulate) on the dashboard = log a `enviado` interaction (chosen channel) → handles it.

## 4. Recommendation logic (core, 100% tested)

### 4.1 Target cadence (editable in Settings and per person)
| Relevance | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|
| Contact every | 30 d | 60 d | 90 d | 180 d | 365 d |

### 4.2 Score
```
days  = days_between(last_contact, today)             # in APP_TIMEZONE
ratio = min(days / cadence, 3)                        # cap: someone forgotten for years doesn't dominate everyone
weight = {1:1, 2:1.5, 3:2, 4:3, 5:4}[relevance]
time_score   = ratio >= 0.8 ? weight * ratio : 0
update_score = Σ_{active updates, age ≤ 45 d} importance * 2 * weight * (1 − age/45)
score = time_score + update_score
```
- Excluded: archived and `snoozed_until > today` (snoozing also suspends the hard rule, on purpose).
- Status: `al_dia` (up to date, ratio < 0.8), `pronto` (soon, 0.8–1), `vencido` (overdue, 1–2), `muy_vencido` (very overdue, ≥ 2).
- Human-readable reasons per person (shown in Spanish): "Hace 74 días que no habláis (objetivo: cada 30)" (74 days since you talked, target every 30),
  "Novedad: nuevo trabajo en Google (hace 3 días)" (update: new job at Google, 3 days ago), "Nunca has registrado contacto" (you've never logged contact).

### 4.3 Dashboard selection
1. **"Contacta esta semana"** (reach out this week) = (every relevance ≥ 4 person with status vencido/muy_vencido or with an active importance-3 update)
   ∪ (top N=7 by score of the rest with score > 0), sorted by score. If the list is long it is shown with "see more".
2. **"Novedades"** (updates): `sugerida` updates (confirm/dismiss; hidden after 45 days) and `activa` ones (congratulate/dismiss).
3. **Network health**: % up to date per relevance.
4. **Birthdays** in the next 14 days (annual recurrence computed from the person's field).

## 5. Ingestion

### 5.1 Manual
Create/edit a person (with an optional "approximate last contact"), log an interaction in 1 click, add an update, snooze 7/30/90 days,
archive, delete. List with **search**, filters (relevance, status, tag) and **bulk editing** of relevance/tags.

### 5.2 LinkedIn
- **"Connections" CSV**: parser by column name, tolerates BOM, leading "Notes" lines, quotes and commas; `Email Address` is usually empty;
  `Connected On` format `05 Dec 2026` → stored as informational data.
- **Matching**: linkedin_url → email → normalized name (no accents, lowercase, collapsed whitespace). Ambiguous → "review".
- **Review screen** before confirming: (a) matches with detected changes, (b) new contacts **unchecked by default**,
  with multi-select and bulk relevance/tag when importing.
- **Detection**: only if a previous snapshot exists. Different company → `cambio_trabajo` (importance 3); same company and different position → `cambio_puesto` (2).
  First import → generates no updates (only the snapshot, and fills in empty company/position).
- **Pasted text** in the profile → classifier (rules or AI) proposes type/title/importance → saved as `activa` after confirming in the same form.

### 5.3 Gmail (optional)
- "Conectar Gmail" (Connect Gmail) button in Settings (incremental OAuth, `gmail.readonly`).
- **Resumable batched sync**: people with an email grouped in batches of ~20 addresses →
  query `{from:a to:a cc:a from:b …} after:<last_synced_at − 1 day>` (initial: last 12 months), paginated.
  Each invocation processes up to a time budget (~40 s) and stores a cursor; daily Cron + "Sincronizar ahora" (Sync now) button (which repeats
  calls until done, showing progress).
- Per message: `messages.get format=metadata` (From, To, Cc, Date, Subject) + snippet → interaction idempotent by message id,
  direction depending on whether the sender is the owner. The body is never stored.
- Updates: classifier over subject+snippet of direct received messages → `sugerida` `update`.
- Cron: `/api/cron/sync` excluded from the session, requires `Authorization: Bearer ${CRON_SECRET}`.
- If the token fails → visible error state on the dashboard with a "Reconnect" button.

### 5.4 AI (optional)
- Interface `AiProvider { classify(text), draftMessage(ctx) }` with `RuleBasedProvider` (always available) and `ClaudeProvider` (official SDK,
  structured output). If the call fails → fallback to rules.
- The minimum is sent: the text to classify; for drafts, name, company/position, reasons and last contact date.
  Private notes are only added if the user enables the optional `ai_use_notes` setting (added after v1, off by default).
- Drafts: never sent automatically; shown to copy.

## 6. Security and privacy
- `requireOwner()` in every handler; proxy as the first layer; `email_verified` + allowlist.
- Test auth for e2e **only** if `NODE_ENV !== 'production'` and `E2E_TEST_AUTH=1` (implemented as `DEV_LOGIN=1`); a test checks it returns 404 in production.
- Encrypted tokens; secrets only in environment variables; no email bodies.
- Export all data to JSON; deleting a person cascades to `person_email`, `interaction`, `update` and `linkedin_snapshot`.

## 7. Phases and definition of "done"
| # | Phase | Done when |
|---|---|---|
| 1 | Next + Drizzle + PGlite + Vitest skeleton | `npm test` and `npm run build` green |
| 2 | Domain (scoring, statuses, reasons, selection) TDD | Unit tests for every case in §4 |
| 3 | CRUD for people/interactions/updates, list, profile | Repository tests + pages work in dev |
| 4 | Dashboard | Shows sections 1–2 with real data |
| 5 | LinkedIn CSV + review + pasted text + rule classifier | Tests with CSV fixtures |
| 6 | Google auth + requireOwner + e2e auth | Session/allowlist tests |
| 7 | Gmail sync with a fake client in tests | Idempotency and resumption tested |
| 8 | AI (Claude) with mock | Fallback tested |
| 9 | Export, network health, birthdays, Playwright e2e, deployment README | e2e smoke green |

**Cut order** if time runs short: AI → export → network health → birthdays. Gmail and LinkedIn are not cut.

## 8. Test plan
- **Unit**: scoring (each relevance, ratio cap, never contacted with/without approx, snooze, decay, hard rule), statuses, reasons,
  dashboard selection (incl. suggestions hidden > 45 days), CSV parser (BOM, notes, quotes, date), matching, change detection (first import without updates),
  Spanish/English rule classifier, encryption, `counts_as_contact`.
- **Integration (PGlite)**: repositories, full LinkedIn import, Gmail sync with a fake client (pagination, cursor, idempotency,
  mass CCs, one email to two known people → two interactions), handling updates, email uniqueness.
- **E2E (Playwright)**: create person → shows up on dashboard → log contact → disappears; import sample CSV.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Google shows "unverified app" / revokes the token | Documented in README; error state + reconnect |
| LinkedIn CSV format changes | Parser by column name + fixtures |
| False positives in automatic updates | They stay `sugerida` until confirmed |
| Serverless timeout on initial sync | Batches with a time budget + cursor |
| AI cost | Two keys + configurable model + fallback to rules |
