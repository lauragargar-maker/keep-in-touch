# UI design — Keep in touch (En contacto) v1

Interface design document, with the **why** behind each decision. Complements `PLAN.md`.
The UI itself is in Spanish; on-screen labels are quoted in Spanish with an English translation.

## 1. Principles

| # | Principle | Why |
|---|---|---|
| P1 | **Action first**: the home screen answers "who do I write to today?" before anything else | The tool's goal isn't storing contacts but prompting follow-ups. A CRM that opens with a table invites "managing", not acting |
| P2 | **Always explain the why** behind each recommendation ("Hace 74 días… objetivo cada 30" — 74 days… target every 30) | A recommendation without a reason breeds distrust and gets ignored; the reason also gives you a conversation topic |
| P3 | **Log a contact in 1 click** ("Ya hablé" — I talked to them) | If logging is costly, people stop doing it and the system recommends badly. It's the most important data loop |
| P4 | **Warm tone, no guilt** | It's a tool for friendships: no glaring red "OVERDUE!". We use "Hace tiempo que no habláis" (it's been a while since you talked) and soft colors |
| P5 | **Mobile-friendly** | The natural moment to write to someone is usually with your phone in hand |
| P6 | **Minimal client-side JavaScript**: Server Components + Server Actions with HTML forms | Faster, easier to test, works even if JS fails, smaller error surface |
| P7 | **Accessible**: status is never conveyed by color alone (always text + color), AA contrast, visible focus, labelled form fields | Basic quality requirement |

## 2. Information architecture

```
Hoy (Today / Dashboard)  ·  Personas (People)  ·  Importar (Import)  ·  Ajustes (Settings)
                              └─ Person profile (/personas/[id])
                              └─ New person
```
- **4 top-level sections**, fixed top bar. On mobile the bar could become a row of 4 icons+text (thumb reachability isn't critical in v1, so we keep a top bar for simplicity).
- **Why "Hoy" (Today) and not "Dashboard"**: it signals a to-do list for the day, not a metrics panel (P1).
- **Why Import is top-level**: LinkedIn and Gmail are the sources that keep the data fresh; hiding them in Settings reduces their use.

## 3. Visual system

- **Palette**: very light stone background (`stone-50`), white cards, `stone-900/600` text, **indigo accent** (`indigo-600`) only for primary actions. A single accent = the eye knows where to click.
- **Contact statuses** (chip with text + soft color):
  | Status | Text | Color |
  |---|---|---|
  | al_dia | "Al día" (up to date) | green (`emerald-100/800`) |
  | pronto | "Pronto" (soon) | amber (`amber-100/800`) |
  | vencido | "Toca escribir" (time to write) | orange (`orange-100/800`) |
  | muy_vencido | "Hace mucho" (it's been a long time) | rose (`rose-100/800`) |
  Why: human language instead of "overdue" (P4) and never color alone (P7).
- **Relevance**: 5 dots (`●●●○○`) + `aria-label="Relevancia 3 de 5"`. Why: readable at a glance, compact, and not confused with "quality" ratings the way stars would be.
- **Avatar**: initials over a color derived from the name (deterministic hash). Why: we have no photos (no scraping) and it helps recognize people in lists.
- **Typography**: system font (no downloads), sizes 14/16/20/24. Why: performance and native legibility.
- **Relative dates** ("hace 3 semanas" — 3 weeks ago) with the exact date in `title`/tooltip. Why: what matters is the time distance, not the exact day.
- **Updates** with an icon per type: 💼 job change, 📈 role change, 👶 child, 💍 wedding, 🏠 move, 🏆 achievement, ✨ other.

## 4. Screens

### 4.1 Hoy (Today / Dashboard)
```
┌──────────────────────────────────────────────────────────────┐
│ Hola 👋  3 personas te esperan esta semana · 2 novedades      │
├───────────────────────────────────────┬──────────────────────┤
│ CONTACTA ESTA SEMANA                  │ NOVEDADES            │
│ ┌───────────────────────────────────┐ │ 💼 Ana → Google      │
│ │ (AG) Ana García  ●●●●●  [Toca esc.]│ │   [Felicitar][×]     │
│ │ Product Lead · Google              │ │ ✨ Sugerida: Luis…   │
│ │ • Novedad: nuevo trabajo en Google │ │   [Confirmar][×]     │
│ │ • Hace 74 días (objetivo: cada 30) │ ├──────────────────────┤
│ │ [Ya hablé ▸] [Posponer ▾] [✉ Idea]│ │ SALUD DE TU RED      │
│ └───────────────────────────────────┘ │ ●●●●● 80% al día ▓▓▓░ │
│ …                                     │ …                    │
│                                       ├──────────────────────┤
│                                       │ 🎂 CUMPLEAÑOS        │
└───────────────────────────────────────┴──────────────────────┘
```
(Contacta esta semana = reach out this week; Novedades = updates; Salud de tu red = network health; Cumpleaños = birthdays.)
- **Main column = recommendations** (P1); sidebar = context. On mobile they stack: recommendations → updates → health → birthdays.
- **Recommendation card**: name, role, relevance, status, **bulleted reasons** (P2) and 3 actions:
  - **"Ya hablé"** (I talked to them; primary): expands in place (`<details>`, no JS) into a mini form with channel (default *mensaje* — message), date (today) and an optional note. On submit, the card disappears. Why `<details>`: 1 click, no modals, works without JS (P3, P6).
  - **"Posponer"** (snooze): 1 week / 1 month / 3 months. Why: sometimes you know it's not the right time; without this the list fills with noise and you stop looking at it.
  - **"Idea de mensaje"** (message idea): generates a draft to copy (with Claude if AI is enabled; otherwise with a template). Never sent automatically.
- **Empty state**: "¡Todo al día! 🎉" (all caught up) + link to People. Why: positive reinforcement (P4).
- **Notices** (discreet top banner): Gmail error with a "Reconnect" button.

### 4.2 Personas (People list)
- Search by name/company + filters (relevance, status, tag, archived) in one row. Filters as query params → shareable URLs and a working back button.
- Table on desktop (name, company·position, relevance, last contact, status); on mobile, a list of compact cards.
- **Bulk editing**: checkboxes + a "With selected: relevance [▾] tag [+] [Apply]" bar. Why: after importing dozens of contacts, setting relevance one by one is unworkable (validation round 1).
- Default order: status (most urgent first), then relevance.

### 4.3 Person profile
```
┌──────────────────────────────────────────────────────────────┐
│ (AG) Ana García   ●●●●●   [Toca escribir]        [Editar]    │
│ Product Lead · Google · Madrid · linkedin ↗ · ana@…          │
│ Último contacto: hace 74 días · objetivo cada 30 días         │
├──────────────────────────────────┬───────────────────────────┤
│ HISTORIAL (cronológico inverso)  │ ACCIONES RÁPIDAS          │
│ 💼 Nuevo trabajo en Google (nov) │ [Registrar contacto]      │
│ ✉️ Email enviado: "Re: café"     │ [Añadir novedad]          │
│ 📞 Llamada — "hablamos del bebé" │ [Pegar texto de LinkedIn] │
│ …                                │ [Posponer] [Archivar]     │
│                                  │ NOTAS                     │
│                                  │ Le gusta el running…      │
└──────────────────────────────────┴───────────────────────────┘
```
(Historial = history, reverse chronological; Acciones rápidas = quick actions: log contact, add update, paste LinkedIn text, snooze, archive; Notas = notes.)
- **Single history** that mixes interactions and updates. Why: before writing to someone you want "the story" at a glance, not to jump between tabs.
- *Suggested* updates appear highlighted with [Confirm]/[Dismiss].
- **Paste LinkedIn text**: textarea → "Analizar" (Analyze) → prefilled form (type, title, importance) that the user confirms. Why: automatic detection makes mistakes; the person decides (plan §5.2).
- Notes are edited on the profile itself (they are the memory of the relationship: kids, hobbies…).

### 4.4 Importar (Import)
Visible steps **1 Upload → 2 Review → 3 Done**.
- **LinkedIn**: short instructions on how to download the CSV (with a link) + file upload.
- **Review**: three collapsible groups: *Detected changes* (checked), *Matches without changes* (informational), *New contacts* (**unchecked by default**, with "select all", bulk relevance and tag). Why: a LinkedIn export has hundreds of contacts and most aren't close former coworkers; importing everything would clutter the dashboard.
- **Gmail**: connection status, last sync and "Sincronizar ahora" (Sync now) with progress.

### 4.5 Ajustes (Settings)
Cadences per relevance (5 numeric fields with defaults), email recipient threshold, Gmail (connect/disconnect), AI (toggle + privacy notice: what data is sent), **Export everything (JSON)**.

## 5. Microcopy (Spanish UI)
- Reasons: "Hace {n} días que no habláis (objetivo: cada {c})" ({n} days since you talked, target every {c}), "Nunca has registrado un contacto" (you've never logged a contact), "Novedad: {title} ({x ago})" (update), "Cumpleaños en {n} días" (birthday in {n} days).
- Buttons use the infinitive or a colloquial first person: "Ya hablé" (I talked to them), "Posponer" (snooze), "Felicitar" (congratulate).
- Destructive confirmations (deleting a person) use the native `confirm` + explicit text.

## 6. Rejected alternatives
| Alternative | Why it was rejected |
|---|---|
| Kanban by status | Visually appealing, but moving cards isn't the real action (writing to someone is) |
| Gamification (streaks, points) | Clashes with P4: turns friendships into metrics and creates guilt |
| Modals for logging contact | More clicks, worse on mobile and they require JS |
| Component library (shadcn/MUI) | For ~6 screens, plain Tailwind is lighter and has no dependencies to maintain |
| Charts on the dashboard | They don't help decide who to write to; simple bars are enough for "network health" |

## 7. Implementation: screenshots

| Screen | Screenshot |
|---|---|
| Today | ![Today](screenshots/hoy.png) |
| Today — "Ya hablé" expanded + message idea | ![Actions](screenshots/hoy-acciones.png) |
| Today on mobile | ![Mobile](screenshots/hoy-movil.png) |
| People (filters + bulk editing) | ![People](screenshots/personas.png) |
| Profile (unified history + analyzed LinkedIn text) | ![Profile](screenshots/ficha.png) |
| Import — step 2 Review | ![Import](screenshots/importar-revision.png) |
| Settings | ![Settings](screenshots/ajustes.png) |

## 8. Deviations from the initial design (and why)

| Design | Implemented | Reason |
|---|---|---|
| "Idea de mensaje" only with AI | Always visible; without AI it uses a template | A template with the name and the update already breaks the "what do I say?" block; hiding it removed value without AI |
| Same navigation bar on mobile | On mobile the navigation drops to a full-width second row | Keeps "Salir" (Log out) from dangling and puts the 4 sections one tap away |
| "Felicitar" (congratulate) | "🎉 Ya le felicité" (I already congratulated them) button | Makes it clear it records something you've already done (the app never sends messages) |
| Snoozed people in the list | Shown with "⏸ Pospuesta" (snoozed) instead of the status chip | The contact status is confusing if you silenced them on purpose |
| Native select arrow | Custom arrow (SVG) with right padding on every `<select>` | The native one sat flush against the border (user feedback while testing v1) |
| Drafts without notes | Optional checkbox in Settings "Permitir que use mis notas…" (allow it to use my notes) | User request: more personal messages, only with explicit consent |
