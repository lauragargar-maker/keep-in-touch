import { normalizeEmail, normalizeLinkedinUrl } from "@/lib/domain/matching";
import type { Relevance } from "@/lib/domain/types";
import type { DB } from "@/lib/db/client";
import { addSnapshot, addUpdate, createPerson, latestSnapshots, listPeople, updatePerson, ValidationError } from "@/lib/db/repo";
import { parseConnectionsCsv, type LinkedinConnection } from "@/lib/integrations/linkedin/csv";
import { planLinkedinImport, type ExistingPerson, type ImportPlan } from "@/lib/integrations/linkedin/plan-import";

export async function previewLinkedinImport(db: DB, csvText: string): Promise<{ rows: LinkedinConnection[]; plan: ImportPlan }> {
  const rows = parseConnectionsCsv(csvText);
  const [peopleRows, snaps] = await Promise.all([listPeople(db), latestSnapshots(db)]);
  const existing: ExistingPerson[] = peopleRows.map((p) => ({
    id: p.id,
    name: p.name,
    linkedinUrl: p.linkedinUrl,
    emails: p.emails,
    company: p.company,
    position: p.position,
    lastSnapshot: snaps.get(p.id) ?? null,
  }));
  return { rows, plan: planLinkedinImport(rows, existing) };
}

export interface ImportDecisions {
  /** Índices de filas con cambios que la usuaria confirma. */
  acceptChanges: number[];
  /** Índices de contactos nuevos a crear. */
  createNew: number[];
  newRelevance: Relevance;
  newTag?: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  newsCreated: number;
  skipped: string[];
}

/**
 * Aplica el import. Se vuelve a calcular el plan (no se confía en datos del cliente salvo los índices elegidos).
 * - Coincidencias sin cambios: se guarda snapshot y se rellenan datos vacíos.
 * - Cambios aceptados: se actualiza empresa/puesto, snapshot y novedad activa.
 * - Cambios no aceptados: no se toca nada (se volverán a proponer).
 * - Nuevos elegidos: se crean con la relevancia/etiqueta indicadas.
 */
export async function applyLinkedinImport(db: DB, csvText: string, decisions: ImportDecisions, now = new Date()): Promise<ImportResult> {
  const { plan } = await previewLinkedinImport(db, csvText);
  const peopleRows = await listPeople(db);
  const byId = new Map(peopleRows.map((p) => [p.id, p]));
  const accept = new Set(decisions.acceptChanges);
  const create = new Set(decisions.createNew);
  const result: ImportResult = { created: 0, updated: 0, newsCreated: 0, skipped: [] };

  const fillBlanks = async (personId: string, row: LinkedinConnection) => {
    const p = byId.get(personId);
    if (!p) return;
    const patch: Record<string, unknown> = {};
    if (!p.company && row.company) patch.company = row.company;
    if (!p.position && row.position) patch.position = row.position;
    if (!p.linkedinUrl && row.url) patch.linkedinUrl = row.url;
    if (!p.linkedinConnectedOn && row.connectedOn) patch.linkedinConnectedOn = row.connectedOn;
    if (Object.keys(patch).length) {
      try {
        await updatePerson(db, personId, patch);
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
      }
    }
  };

  for (const m of plan.unchanged) {
    await fillBlanks(m.personId, m.row);
    await addSnapshot(db, m.personId, m.row.company, m.row.position, now);
  }

  for (const m of plan.changes) {
    if (!accept.has(m.index) || !m.change) continue;
    await updatePerson(db, m.personId, { company: m.row.company || undefined, position: m.row.position || undefined });
    await fillBlanks(m.personId, m.row);
    await addSnapshot(db, m.personId, m.row.company, m.row.position, now);
    const created = await addUpdate(db, {
      personId: m.personId,
      date: now,
      type: m.change.type,
      title: m.change.title,
      detail: m.change.detail,
      importance: m.change.importance,
      source: "linkedin_csv",
      status: "activa",
      dedupeKey: `li:${m.personId}:${m.row.company.toLowerCase()}:${m.row.position.toLowerCase()}`,
    });
    result.updated++;
    if (created) result.newsCreated++;
  }

  for (const n of plan.newContacts) {
    if (!create.has(n.index)) continue;
    const { row } = n;
    try {
      const p = await createPerson(db, {
        name: row.fullName,
        linkedinUrl: row.url ? normalizeLinkedinUrl(row.url) : null,
        emails: row.email ? [normalizeEmail(row.email)] : [],
        company: row.company || null,
        position: row.position || null,
        relevance: decisions.newRelevance,
        tags: decisions.newTag ? [decisions.newTag] : [],
        linkedinConnectedOn: row.connectedOn,
      });
      await addSnapshot(db, p.id, row.company, row.position, now);
      result.created++;
    } catch (e) {
      if (e instanceof ValidationError) result.skipped.push(`${row.fullName}: ${e.message}`);
      else throw e;
    }
  }
  return result;
}
