# Plan review log

Iterative validation with a critical reviewer subagent (max. 10 rounds, until agreement).

## Round 1 — CHANGES REQUIRED
Blockers: (1) relevance 5 could fall outside the top N and the ratio had no cap; (2) "never contacted" flooded the dashboard;
(3) update statuses were missing (suggested/active…).
Important: Gmail in Testing mode expires after 7 days; per-person sync didn't scale and couldn't resume; received emails/mass
CCs marked updates as handled; auth only in middleware; test auth as a backdoor; privacy with AI and the `health` data type;
missing bulk editing and default relevance; scope too large with no cut order.
Minor: first import without updates, `cambio_puesto` (role change) vs promotion, date format, time zone, Neon vs Supabase, duplicated birthday,
undefined "congratulate", email uniqueness.

**Changes applied**: all of them (see PLAN.md revision 1): ratio cap = 3 + hard rule for relevance ≥ 4; default last contact = creation date or
"approx."; update `status`; Google app "In production"; batched sync with cursor and time budget; `counts_as_contact` and
only sent/mutual/manual interactions handle updates; `requireOwner()` + `proxy.ts`; protected e2e auth; two-key AI without `health`; default
relevance 2 + bulk editing + search; phases with "done" criteria and cut order; the remaining minor points.

## Round 2 — CHANGES REQUIRED
Confirms the 17 points from round 1 are resolved and accepts a configurable `claude-opus-5-5` as the default model.
New: [IMPORTANT] a globally unique `external_id` broke emails sent to several people; [MINOR] a more recent approx. date was ignored;
`mutuo` (mutual) was never assigned by Gmail; suggested updates never expired; wording of the Neon rationale; incomplete cascade.

**Changes applied**: uniqueness on `(person_id, external_id)` + test; last contact = max(interactions, approx.); `mutuo` manual only;
suggestions hidden after 45 days; Neon wording; explicit cascade to the 4 child tables.

## Round 3 — APPROVED
Confirms the 6 points from round 2 are resolved; no blockers or important issues. Minor suggestion applied: a test for hiding
suggested updates older than 45 days.

**Result**: agreement reached in 3 of 10 possible rounds.
