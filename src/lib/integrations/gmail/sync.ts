import { classifyByRules, type Classification } from "@/lib/domain/classifier";
import { countsAsContact } from "@/lib/domain/contact-rules";
import { addDays } from "@/lib/domain/dates";
import { normalizeEmail } from "@/lib/domain/matching";
import type { DB } from "@/lib/db/client";
import { addInteraction, addUpdate, getSettings, saveSettings } from "@/lib/db/repo";
import { personEmails } from "@/lib/db/schema";
import type { GmailCursor } from "@/lib/db/schema";
import type { GmailApi, GmailMessageMeta } from "./types";

export const INITIAL_LOOKBACK_DAYS = 365;
export const DEFAULT_BATCH_SIZE = 20;

export interface SyncOptions {
  ownerEmail: string;
  now?: Date;
  /** Presupuesto de tiempo de esta invocación (ms). */
  timeBudgetMs?: number;
  batchSize?: number;
  classify?: (text: string) => Promise<Classification | null> | Classification | null;
  /** Reloj inyectable (tests). */
  clock?: () => number;
}

export interface SyncResult {
  done: boolean;
  messagesProcessed: number;
  interactionsCreated: number;
  suggestionsCreated: number;
  progress: { batch: number; totalBatches: number };
}

function gmailDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}/${m}/${day}`;
}

/** Query de Gmail para un lote de direcciones. */
export function buildBatchQuery(emails: string[], after: Date): string {
  const terms = emails.flatMap((e) => [`from:${e}`, `to:${e}`, `cc:${e}`]).join(" ");
  return `{${terms}} after:${gmailDate(after)}`;
}

/**
 * Sincronización reanudable por lotes. Cada invocación avanza hasta agotar el presupuesto de tiempo
 * y guarda el cursor en BD; la siguiente continúa donde se quedó. Idempotente (persona + id de mensaje).
 */
export async function runGmailSync(db: DB, api: GmailApi, opts: SyncOptions): Promise<SyncResult> {
  const now = opts.now ?? new Date();
  const clock = opts.clock ?? Date.now;
  const deadline = clock() + (opts.timeBudgetMs ?? 40_000);
  const batchSize = opts.batchSize ?? DEFAULT_BATCH_SIZE;
  const owner = normalizeEmail(opts.ownerEmail);
  const classify = opts.classify ?? classifyByRules;

  const s = await getSettings(db);
  const emailRows = await db.select().from(personEmails);
  const emailToPerson = new Map(emailRows.map((r) => [r.email, r.personId]));
  const allEmails = [...emailToPerson.keys()].filter((e) => e !== owner).sort();
  const batches: string[][] = [];
  for (let i = 0; i < allEmails.length; i += batchSize) batches.push(allEmails.slice(i, i + batchSize));

  const cursor: GmailCursor = s.gmailCursor ?? {
    startedAt: now.toISOString(),
    afterDate: (s.gmailLastSyncedAt ? addDays(s.gmailLastSyncedAt, -1) : addDays(now, -INITIAL_LOOKBACK_DAYS)).toISOString(),
    batchIndex: 0,
    pageToken: null,
  };

  const result: SyncResult = { done: false, messagesProcessed: 0, interactionsCreated: 0, suggestionsCreated: 0, progress: { batch: 0, totalBatches: batches.length } };

  const processMessage = async (m: GmailMessageMeta) => {
    const from = normalizeEmail(m.from);
    const recipients = [...m.to, ...m.cc].map(normalizeEmail);
    const recipientCount = recipients.length;
    if (from === owner) {
      for (const r of new Set(recipients)) {
        const personId = emailToPerson.get(r);
        if (!personId) continue;
        const ok = await addInteraction(
          db,
          { personId, date: m.date, channel: "email", direction: "enviado", summary: m.subject, source: "gmail", externalId: m.id, recipients: recipientCount },
          { recipientThreshold: s.recipientThreshold },
        );
        if (ok) result.interactionsCreated++;
      }
    } else {
      const personId = emailToPerson.get(from);
      if (!personId) return;
      const ok = await addInteraction(
        db,
        { personId, date: m.date, channel: "email", direction: "recibido", summary: m.subject, source: "gmail", externalId: m.id, recipients: recipientCount },
        { recipientThreshold: s.recipientThreshold },
      );
      if (ok) result.interactionsCreated++;
      const direct = countsAsContact({ source: "gmail", direction: "recibido", recipients: recipientCount, threshold: s.recipientThreshold });
      if (ok && direct) {
        const c = await classify(`${m.subject}\n${m.snippet}`);
        if (c) {
          const created = await addUpdate(db, {
            personId,
            date: m.date,
            type: c.type,
            title: c.title,
            detail: `Detectado en email: "${m.subject}"`,
            importance: c.importance,
            source: "gmail",
            status: "sugerida",
            dedupeKey: `gmail:${m.id}:${personId}`,
          });
          if (created) result.suggestionsCreated++;
        }
      }
    }
  };

  try {
    while (cursor.batchIndex < batches.length && clock() < deadline) {
      const query = buildBatchQuery(batches[cursor.batchIndex], new Date(cursor.afterDate));
      const page = await api.listMessageIds(query, cursor.pageToken);
      for (const id of page.ids) {
        await processMessage(await api.getMessage(id));
        result.messagesProcessed++;
      }
      if (page.nextPageToken) cursor.pageToken = page.nextPageToken;
      else {
        cursor.batchIndex++;
        cursor.pageToken = null;
      }
      await saveSettings(db, { gmailCursor: { ...cursor } });
    }
  } catch (e) {
    await saveSettings(db, { gmailCursor: { ...cursor }, gmailLastError: e instanceof Error ? e.message : String(e) });
    throw e;
  }

  result.progress = { batch: Math.min(cursor.batchIndex, batches.length), totalBatches: batches.length };
  if (cursor.batchIndex >= batches.length) {
    result.done = true;
    await saveSettings(db, { gmailCursor: null, gmailLastSyncedAt: new Date(cursor.startedAt), gmailLastError: null });
  }
  return result;
}
