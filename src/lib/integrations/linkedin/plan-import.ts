import { createMatcher, type MatchablePerson } from "@/lib/domain/matching";
import type { Importance, UpdateType } from "@/lib/domain/types";
import type { LinkedinConnection } from "./csv";

export interface ExistingPerson extends MatchablePerson {
  company: string | null;
  position: string | null;
  /** Last imported LinkedIn snapshot (null = never imported). */
  lastSnapshot: { company: string; position: string } | null;
}

export interface DetectedChange {
  type: Extract<UpdateType, "cambio_trabajo" | "cambio_puesto">;
  importance: Importance;
  title: string;
  detail: string;
}

export interface MatchedRow {
  index: number;
  row: LinkedinConnection;
  personId: string;
  personName: string;
  matchedBy: "linkedin" | "email" | "nombre";
  change: DetectedChange | null;
}

export interface ImportPlan {
  changes: MatchedRow[];
  unchanged: MatchedRow[];
  newContacts: { index: number; row: LinkedinConnection }[];
  ambiguous: { index: number; row: LinkedinConnection; candidates: { id: string; name: string }[] }[];
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/**
 * Detects changes compared to the previous snapshot.
 * Without a previous snapshot (first import) no updates are generated.
 */
export function detectChange(snapshot: ExistingPerson["lastSnapshot"], row: LinkedinConnection): DetectedChange | null {
  if (!snapshot) return null;
  if (!row.company && !row.position) return null;
  if (row.company && norm(snapshot.company) !== norm(row.company)) {
    return {
      type: "cambio_trabajo",
      importance: 3,
      title: `Nuevo trabajo en ${row.company}`,
      detail: `Antes: ${[snapshot.position, snapshot.company].filter(Boolean).join(" en ") || "—"}. Ahora: ${[row.position, row.company].filter(Boolean).join(" en ")}.`,
    };
  }
  if (row.position && norm(snapshot.position) !== norm(row.position)) {
    return {
      type: "cambio_puesto",
      importance: 2,
      title: `Nuevo puesto: ${row.position}`,
      detail: `Antes: ${snapshot.position || "—"}. Ahora: ${row.position} (${row.company || snapshot.company}).`,
    };
  }
  return null;
}

export function planLinkedinImport(rows: LinkedinConnection[], people: ExistingPerson[]): ImportPlan {
  const match = createMatcher(people);
  const plan: ImportPlan = { changes: [], unchanged: [], newContacts: [], ambiguous: [] };
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const r = match({ name: row.fullName, linkedinUrl: row.url, email: row.email });
    if (r.kind === "nuevo") {
      plan.newContacts.push({ index, row });
    } else if (r.kind === "ambiguo") {
      plan.ambiguous.push({ index, row, candidates: r.candidates.map((c) => ({ id: c.id, name: c.name })) });
    } else {
      if (seen.has(r.person.id)) return; // duplicate rows in the CSV
      seen.add(r.person.id);
      const matched: MatchedRow = {
        index,
        row,
        personId: r.person.id,
        personName: r.person.name,
        matchedBy: r.by,
        change: detectChange(r.person.lastSnapshot, row),
      };
      (matched.change ? plan.changes : plan.unchanged).push(matched);
    }
  });
  return plan;
}
