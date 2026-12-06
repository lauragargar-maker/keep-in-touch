import { and, asc, desc, eq, inArray, lte, max, sql } from "drizzle-orm";
import { attendsUpdates, countsAsContact } from "@/lib/domain/contact-rules";
import { isValidEmail, normalizeEmail, normalizeLinkedinUrl } from "@/lib/domain/matching";
import { DEFAULT_CADENCES, type Cadences, type Channel, type Direction, type Importance, type Relevance, type UpdateSource, type UpdateStatus, type UpdateType } from "@/lib/domain/types";
import type { DB } from "./client";
import { interactions, linkedinSnapshots, people, personEmails, settings, updates, type Person, type Settings } from "./schema";

export class ValidationError extends Error {}

// ───────────────────────────── Personas ─────────────────────────────

export interface PersonInput {
  name: string;
  emails?: string[];
  linkedinUrl?: string | null;
  company?: string | null;
  position?: string | null;
  city?: string | null;
  relevance?: Relevance;
  tags?: string[];
  notes?: string;
  birthdayDay?: number | null;
  birthdayMonth?: number | null;
  birthdayYear?: number | null;
  cadenceDays?: number | null;
  approxLastContact?: Date | null;
  linkedinConnectedOn?: Date | null;
}

export interface PersonWithEmails extends Person {
  emails: string[];
}

export interface PersonRow extends PersonWithEmails {
  lastInteractionAt: Date | null;
}

function cleanEmails(emails: string[] | undefined): string[] {
  const out = new Set<string>();
  for (const e of emails ?? []) {
    if (!e.trim()) continue;
    if (!isValidEmail(e)) throw new ValidationError(`Email no válido: ${e}`);
    out.add(normalizeEmail(e));
  }
  return [...out];
}

function cleanTags(tags: string[] | undefined): string[] | undefined {
  if (!tags) return undefined;
  return [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
}

function personValues(input: Partial<PersonInput>) {
  const v: Partial<typeof people.$inferInsert> = {};
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new ValidationError("El nombre es obligatorio");
    v.name = input.name.trim();
  }
  if (input.linkedinUrl !== undefined) v.linkedinUrl = input.linkedinUrl ? normalizeLinkedinUrl(input.linkedinUrl) || null : null;
  for (const k of ["company", "position", "city"] as const) {
    if (input[k] !== undefined) v[k] = input[k]?.trim() || null;
  }
  if (input.relevance !== undefined) v.relevance = input.relevance;
  if (input.tags !== undefined) v.tags = cleanTags(input.tags);
  if (input.notes !== undefined) v.notes = input.notes;
  if (input.birthdayDay !== undefined) v.birthdayDay = input.birthdayDay;
  if (input.birthdayMonth !== undefined) v.birthdayMonth = input.birthdayMonth;
  if (input.birthdayYear !== undefined) v.birthdayYear = input.birthdayYear;
  if (input.cadenceDays !== undefined) v.cadenceDays = input.cadenceDays && input.cadenceDays > 0 ? input.cadenceDays : null;
  if (input.approxLastContact !== undefined) v.approxLastContact = input.approxLastContact;
  if (input.linkedinConnectedOn !== undefined) v.linkedinConnectedOn = input.linkedinConnectedOn;
  return v;
}

async function assertEmailsFree(db: DB, emails: string[], exceptPersonId?: string) {
  if (!emails.length) return;
  const taken = await db.select().from(personEmails).where(inArray(personEmails.email, emails));
  const conflict = taken.find((t) => t.personId !== exceptPersonId);
  if (conflict) throw new ValidationError(`El email ${conflict.email} ya pertenece a otra persona`);
}

async function assertLinkedinFree(db: DB, url: string | null | undefined, exceptPersonId?: string) {
  if (!url) return;
  const [taken] = await db.select({ id: people.id, name: people.name }).from(people).where(eq(people.linkedinUrl, url));
  if (taken && taken.id !== exceptPersonId) throw new ValidationError(`Ese perfil de LinkedIn ya pertenece a ${taken.name}`);
}

export async function createPerson(db: DB, input: PersonInput): Promise<PersonWithEmails> {
  const values = personValues(input);
  const emails = cleanEmails(input.emails);
  await assertEmailsFree(db, emails);
  await assertLinkedinFree(db, values.linkedinUrl);
  const [p] = await db
    .insert(people)
    .values({ ...values, name: values.name! })
    .returning();
  if (emails.length) await db.insert(personEmails).values(emails.map((email) => ({ personId: p.id, email })));
  return { ...p, emails };
}

export async function updatePerson(db: DB, id: string, input: Partial<PersonInput>): Promise<void> {
  const values = personValues(input);
  await assertLinkedinFree(db, values.linkedinUrl, id);
  if (input.emails !== undefined) {
    const emails = cleanEmails(input.emails);
    await assertEmailsFree(db, emails, id);
    await db.delete(personEmails).where(eq(personEmails.personId, id));
    if (emails.length) await db.insert(personEmails).values(emails.map((email) => ({ personId: id, email })));
  }
  await db
    .update(people)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(people.id, id));
}

export async function deletePerson(db: DB, id: string) {
  await db.delete(people).where(eq(people.id, id));
}

export async function setSnooze(db: DB, id: string, until: Date | null) {
  await db.update(people).set({ snoozedUntil: until, updatedAt: new Date() }).where(eq(people.id, id));
}

export async function setArchived(db: DB, id: string, archived: boolean) {
  await db.update(people).set({ archived, updatedAt: new Date() }).where(eq(people.id, id));
}

export async function bulkUpdatePeople(db: DB, ids: string[], change: { relevance?: Relevance; addTag?: string }) {
  if (!ids.length) return;
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (change.relevance) set.relevance = change.relevance;
  const tag = change.addTag?.trim();
  if (tag) set.tags = sql`CASE WHEN ${tag} = ANY(${people.tags}) THEN ${people.tags} ELSE array_append(${people.tags}, ${tag}) END`;
  await db.update(people).set(set).where(inArray(people.id, ids));
}

async function emailsByPerson(db: DB, ids?: string[]): Promise<Map<string, string[]>> {
  const rows = ids
    ? ids.length
      ? await db.select().from(personEmails).where(inArray(personEmails.personId, ids))
      : []
    : await db.select().from(personEmails);
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.personId, [...(map.get(r.personId) ?? []), r.email]);
  return map;
}

/** Todas las personas con emails y fecha del último contacto que cuenta. */
export async function listPeople(db: DB): Promise<PersonRow[]> {
  const [rows, emails, lasts] = await Promise.all([
    db.select().from(people).orderBy(asc(people.name)),
    emailsByPerson(db),
    db
      .select({ personId: interactions.personId, last: max(interactions.date) })
      .from(interactions)
      .where(eq(interactions.countsAsContact, true))
      .groupBy(interactions.personId),
  ]);
  const lastMap = new Map(lasts.map((l) => [l.personId, l.last ? new Date(l.last) : null]));
  return rows.map((p) => ({ ...p, emails: emails.get(p.id) ?? [], lastInteractionAt: lastMap.get(p.id) ?? null }));
}

export async function getPerson(db: DB, id: string) {
  const [p] = await db.select().from(people).where(eq(people.id, id));
  if (!p) return null;
  const [emails, ints, ups] = await Promise.all([
    emailsByPerson(db, [id]),
    db.select().from(interactions).where(eq(interactions.personId, id)).orderBy(desc(interactions.date)),
    db.select().from(updates).where(eq(updates.personId, id)).orderBy(desc(updates.date)),
  ]);
  const lastInteractionAt = ints.find((i) => i.countsAsContact)?.date ?? null;
  return { person: { ...p, emails: emails.get(id) ?? [], lastInteractionAt } as PersonRow, interactions: ints, updates: ups };
}

// ─────────────────────────── Interacciones ──────────────────────────

export interface InteractionInput {
  personId: string;
  date: Date;
  channel: Channel;
  direction: Direction;
  summary?: string;
  source: "manual" | "gmail";
  externalId?: string | null;
  recipients?: number | null;
}

/**
 * Registra una interacción (idempotente por persona + external_id).
 * Si la interacción "atiende" novedades, marca como atendidas las activas anteriores o del mismo día.
 * Devuelve true si se insertó.
 */
export async function addInteraction(db: DB, input: InteractionInput, opts: { recipientThreshold?: number } = {}): Promise<boolean> {
  const counts = countsAsContact({
    source: input.source,
    direction: input.direction,
    recipients: input.recipients ?? undefined,
    threshold: opts.recipientThreshold,
  });
  const inserted = await db
    .insert(interactions)
    .values({
      personId: input.personId,
      date: input.date,
      channel: input.channel,
      direction: input.direction,
      summary: input.summary?.trim() ?? "",
      source: input.source,
      externalId: input.externalId ?? null,
      recipients: input.recipients ?? null,
      countsAsContact: counts,
    })
    .onConflictDoNothing()
    .returning({ id: interactions.id });
  if (!inserted.length) return false;
  if (counts && attendsUpdates(input)) {
    const endOfDay = new Date(input.date.getTime() + 86_400_000);
    await db
      .update(updates)
      .set({ status: "atendida" })
      .where(and(eq(updates.personId, input.personId), eq(updates.status, "activa"), lte(updates.date, endOfDay)));
  }
  if (input.source === "manual") {
    // Registrar contacto a mano también cancela una posposición.
    await db.update(people).set({ snoozedUntil: null }).where(eq(people.id, input.personId));
  }
  return true;
}

export async function deleteInteraction(db: DB, id: string) {
  await db.delete(interactions).where(eq(interactions.id, id));
}

// ───────────────────────────── Novedades ────────────────────────────

export interface UpdateInput {
  personId: string;
  date: Date;
  type: UpdateType;
  title: string;
  detail?: string;
  importance: Importance;
  source: UpdateSource;
  status?: UpdateStatus;
  dedupeKey?: string | null;
}

export async function addUpdate(db: DB, input: UpdateInput): Promise<boolean> {
  if (!input.title.trim()) throw new ValidationError("La novedad necesita un título");
  const rows = await db
    .insert(updates)
    .values({
      personId: input.personId,
      date: input.date,
      type: input.type,
      title: input.title.trim(),
      detail: input.detail?.trim() ?? "",
      importance: input.importance,
      source: input.source,
      status: input.status ?? "activa",
      dedupeKey: input.dedupeKey ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: updates.id });
  return rows.length > 0;
}

export async function setUpdateStatus(db: DB, id: string, status: UpdateStatus) {
  await db.update(updates).set({ status }).where(eq(updates.id, id));
}

export async function getUpdate(db: DB, id: string) {
  const [u] = await db.select().from(updates).where(eq(updates.id, id));
  return u ?? null;
}

export async function listOpenUpdates(db: DB) {
  return db
    .select()
    .from(updates)
    .where(inArray(updates.status, ["sugerida", "activa"]))
    .orderBy(desc(updates.date));
}

// ───────────────────────── Snapshots LinkedIn ────────────────────────

export async function addSnapshot(db: DB, personId: string, company: string, position: string, at = new Date()) {
  await db.insert(linkedinSnapshots).values({ personId, company, position, importedAt: at });
}

export async function latestSnapshots(db: DB): Promise<Map<string, { company: string; position: string }>> {
  const rows = await db
    .selectDistinctOn([linkedinSnapshots.personId])
    .from(linkedinSnapshots)
    .orderBy(linkedinSnapshots.personId, desc(linkedinSnapshots.importedAt));
  return new Map(rows.map((r) => [r.personId, { company: r.company, position: r.position }]));
}

// ───────────────────────────── Ajustes ──────────────────────────────

export async function getSettings(db: DB): Promise<Settings & { cadences: Cadences }> {
  let [s] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!s) {
    [s] = await db.insert(settings).values({ id: 1 }).onConflictDoNothing().returning();
    if (!s) [s] = await db.select().from(settings).where(eq(settings.id, 1));
  }
  return { ...s, cadences: { ...DEFAULT_CADENCES, ...(s.cadences ?? {}) } };
}

export async function saveSettings(db: DB, patch: Partial<Omit<Settings, "id">>) {
  await getSettings(db);
  await db
    .update(settings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(settings.id, 1));
}

// ───────────────────────────── Export ───────────────────────────────

export async function exportAll(db: DB) {
  const [p, e, i, u, s] = await Promise.all([
    db.select().from(people),
    db.select().from(personEmails),
    db.select().from(interactions),
    db.select().from(updates),
    db.select().from(linkedinSnapshots),
  ]);
  return { exportedAt: new Date().toISOString(), version: 1, people: p, personEmails: e, interactions: i, updates: u, linkedinSnapshots: s };
}
