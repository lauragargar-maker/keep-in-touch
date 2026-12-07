import { describe, expect, it } from "vitest";
import { evaluatePerson } from "@/lib/domain/scoring";
import { buildDraftContext } from "@/lib/services/drafts";
import { toScoringPerson, type EvaluatedPerson } from "@/lib/services/dashboard";
import type { PersonRow } from "@/lib/db/repo";

const NOW = new Date("2026-12-07T10:00:00Z");

function item(notes: string): EvaluatedPerson {
  const person = {
    id: "p1", name: "Ana García", company: "Google", position: "PM", notes, relevance: 5, cadenceDays: null,
    approxLastContact: new Date("2026-10-01T12:00:00Z"), createdAt: new Date("2025-01-01"), snoozedUntil: null, archived: false,
    lastInteractionAt: null, emails: [], tags: [],
  } as unknown as PersonRow;
  return { person, evaluation: evaluatePerson(toScoringPerson(person), [], { now: NOW }) };
}

describe("buildDraftContext", () => {
  it("doesn't include notes without permission", () => {
    const c = buildDraftContext(item("Dos hijos"), { now: NOW, timeZone: "Europe/Madrid", includeNotes: false });
    expect(c.notes).toBeUndefined();
    expect(c).toMatchObject({ name: "Ana García", company: "Google", lastContactText: "hace 2 meses" });
    expect(c.reasons[0]).toContain("que no habláis");
  });
  it("includes notes with permission; omits empty notes", () => {
    expect(buildDraftContext(item("Dos hijos"), { now: NOW, timeZone: "Europe/Madrid", includeNotes: true }).notes).toBe("Dos hijos");
    expect(buildDraftContext(item("   "), { now: NOW, timeZone: "Europe/Madrid", includeNotes: true }).notes).toBeUndefined();
  });
});
