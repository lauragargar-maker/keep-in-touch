import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Cadences, Channel, Direction, UpdateSource, UpdateStatus, UpdateType } from "@/lib/domain/types";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const people = pgTable(
  "person",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    linkedinUrl: text("linkedin_url"),
    company: text("company"),
    position: text("position"),
    city: text("city"),
    relevance: smallint("relevance").notNull().default(2),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    notes: text("notes").notNull().default(""),
    birthdayDay: smallint("birthday_day"),
    birthdayMonth: smallint("birthday_month"),
    birthdayYear: smallint("birthday_year"),
    cadenceDays: integer("cadence_days"),
    approxLastContact: ts("approx_last_contact"),
    linkedinConnectedOn: ts("linkedin_connected_on"),
    snoozedUntil: ts("snoozed_until"),
    archived: boolean("archived").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("person_linkedin_url_uq").on(t.linkedinUrl)],
);

export const personEmails = pgTable(
  "person_email",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    /** Siempre normalizado en minúsculas; único global. */
    email: text("email").notNull(),
  },
  (t) => [uniqueIndex("person_email_email_uq").on(t.email), index("person_email_person_idx").on(t.personId)],
);

export const interactions = pgTable(
  "interaction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    date: ts("date").notNull(),
    channel: text("channel").$type<Channel>().notNull(),
    direction: text("direction").$type<Direction>().notNull(),
    summary: text("summary").notNull().default(""),
    source: text("source").$type<"manual" | "gmail">().notNull(),
    externalId: text("external_id"),
    recipients: integer("recipients"),
    countsAsContact: boolean("counts_as_contact").notNull().default(true),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("interaction_person_external_uq").on(t.personId, t.externalId),
    index("interaction_person_date_idx").on(t.personId, t.date),
  ],
);

export const updates = pgTable(
  "update",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    date: ts("date").notNull(),
    type: text("type").$type<UpdateType>().notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    importance: smallint("importance").notNull().default(2),
    source: text("source").$type<UpdateSource>().notNull(),
    dedupeKey: text("dedupe_key"),
    status: text("status").$type<UpdateStatus>().notNull().default("activa"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("update_dedupe_uq").on(t.dedupeKey), index("update_person_idx").on(t.personId)],
);

export const linkedinSnapshots = pgTable(
  "linkedin_snapshot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    company: text("company").notNull().default(""),
    position: text("position").notNull().default(""),
    importedAt: ts("imported_at").notNull().defaultNow(),
  },
  (t) => [index("linkedin_snapshot_person_idx").on(t.personId, t.importedAt)],
);

export interface GmailCursor {
  /** Momento de inicio de la sincronización en curso (se convierte en lastSyncedAt al terminar). */
  startedAt: string;
  /** Fecha desde la que se busca (`after:`). */
  afterDate: string;
  batchIndex: number;
  pageToken: string | null;
}

/** Fila única (id = 1). */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  cadences: jsonb("cadences").$type<Cadences>(),
  aiEnabled: boolean("ai_enabled").notNull().default(false),
  /** La IA puede leer las notas privadas al redactar borradores (opt-in). */
  aiUseNotes: boolean("ai_use_notes").notNull().default(false),
  recipientThreshold: integer("recipient_threshold").notNull().default(5),
  gmailTokens: text("gmail_tokens"),
  gmailAccount: text("gmail_account"),
  gmailLastSyncedAt: ts("gmail_last_synced_at"),
  gmailCursor: jsonb("gmail_cursor").$type<GmailCursor | null>(),
  gmailLastError: text("gmail_last_error"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
export type Interaction = typeof interactions.$inferSelect;
export type Update = typeof updates.$inferSelect;
export type Settings = typeof settings.$inferSelect;
