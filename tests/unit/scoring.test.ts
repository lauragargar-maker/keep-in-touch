import { describe, expect, it } from "vitest";
import {
  computeLastContact,
  evaluatePerson,
  isVisibleSuggestion,
  networkHealth,
  selectRecommendations,
  statusForRatio,
  MAX_RATIO,
  type ScoringPerson,
  type ScoringUpdate,
} from "@/lib/domain/scoring";
import { DEFAULT_CADENCES, type Relevance } from "@/lib/domain/types";

const NOW = new Date("2026-12-06T10:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

let seq = 0;
function person(over: Partial<ScoringPerson> = {}): ScoringPerson {
  seq++;
  return {
    id: over.id ?? `p${seq}`,
    name: `Persona ${seq}`,
    relevance: 3,
    cadenceDays: null,
    approxLastContact: null,
    createdAt: daysAgo(1000),
    snoozedUntil: null,
    archived: false,
    lastInteractionAt: null,
    ...over,
  };
}

function update(personId: string, over: Partial<ScoringUpdate> = {}): ScoringUpdate {
  seq++;
  return { id: `u${seq}`, personId, date: daysAgo(2), type: "cambio_trabajo", title: "Nuevo trabajo en Google", importance: 3, status: "activa", ...over };
}

describe("computeLastContact", () => {
  it("uses the creation date if there are no interactions or approximate date", () => {
    const p = person({ createdAt: daysAgo(3) });
    expect(computeLastContact(p)).toEqual({ date: p.createdAt, never: true });
  });
  it("uses the max of interaction and approximate date", () => {
    const p = person({ lastInteractionAt: daysAgo(200), approxLastContact: daysAgo(20) });
    expect(computeLastContact(p).date).toEqual(daysAgo(20));
    const q = person({ lastInteractionAt: daysAgo(5), approxLastContact: daysAgo(20) });
    expect(computeLastContact(q)).toEqual({ date: daysAgo(5), never: false });
  });
});

describe("statusForRatio", () => {
  it.each([
    [0, "al_dia"],
    [0.79, "al_dia"],
    [0.8, "pronto"],
    [0.99, "pronto"],
    [1, "vencido"],
    [1.99, "vencido"],
    [2, "muy_vencido"],
    [10, "muy_vencido"],
  ])("ratio %s → %s", (ratio, status) => {
    expect(statusForRatio(ratio)).toBe(status);
  });
});

describe("evaluatePerson", () => {
  it.each([5, 4, 3, 2, 1] as Relevance[])("relevancia %s usa su cadencia por defecto", (relevance) => {
    const cadence = DEFAULT_CADENCES[relevance];
    const e = evaluatePerson(person({ relevance, lastInteractionAt: daysAgo(cadence) }), [], { now: NOW });
    expect(e.cadence).toBe(cadence);
    expect(e.ratio).toBe(1);
    expect(e.status).toBe("vencido");
  });

  it("a newly created person without contact isn't overdue (one-cadence grace period)", () => {
    const e = evaluatePerson(person({ relevance: 5, createdAt: daysAgo(1) }), [], { now: NOW });
    expect(e.status).toBe("al_dia");
    expect(e.score).toBe(0);
    expect(e.neverContacted).toBe(true);
  });

  it("explains 'nunca has registrado contacto' (never logged contact) when overdue without interactions", () => {
    const e = evaluatePerson(person({ relevance: 5, createdAt: daysAgo(40) }), [], { now: NOW });
    expect(e.reasons.map((r) => r.kind)).toContain("nunca");
  });

  it("doesn't score for time below 0.8 and does from there on", () => {
    const below = evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(23) }), [], { now: NOW });
    expect(below.timeScore).toBe(0);
    const above = evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(24) }), [], { now: NOW });
    expect(above.timeScore).toBeCloseTo(4 * 0.8);
    expect(above.status).toBe("pronto");
  });

  it("caps the ratio", () => {
    const e = evaluatePerson(person({ relevance: 1, lastInteractionAt: daysAgo(365 * 4) }), [], { now: NOW });
    expect(e.ratio).toBe(MAX_RATIO);
    expect(e.timeScore).toBe(1 * MAX_RATIO);
    expect(e.status).toBe("muy_vencido");
  });

  it("a just-overdue relevance 5 scores higher than a relevance 1 forgotten for years", () => {
    const r5 = evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(30) }), [], { now: NOW });
    const r1 = evaluatePerson(person({ relevance: 1, lastInteractionAt: daysAgo(365 * 4) }), [], { now: NOW });
    expect(r5.score).toBeGreaterThan(r1.score);
  });

  it("respects a custom cadence", () => {
    const e = evaluatePerson(person({ relevance: 1, cadenceDays: 10, lastInteractionAt: daysAgo(10) }), [], { now: NOW });
    expect(e.cadence).toBe(10);
    expect(e.status).toBe("vencido");
  });

  it("respects cadences from settings", () => {
    const cadences = { ...DEFAULT_CADENCES, 3: 10 };
    const e = evaluatePerson(person({ relevance: 3, lastInteractionAt: daysAgo(10) }), [], { now: NOW, cadences });
    expect(e.cadence).toBe(10);
  });

  it("active updates add score with decay and produce a reason", () => {
    const p = person({ relevance: 2, lastInteractionAt: daysAgo(1) });
    const fresh = evaluatePerson(p, [update(p.id, { date: daysAgo(0), importance: 3 })], { now: NOW });
    expect(fresh.updateScore).toBeCloseTo(3 * 2 * 1.5);
    expect(fresh.reasons[0]).toMatchObject({ kind: "novedad" });
    expect(fresh.reasons[0].text).toContain("Nuevo trabajo en Google");
    const old = evaluatePerson(p, [update(p.id, { date: daysAgo(30), importance: 3 })], { now: NOW });
    expect(old.updateScore).toBeLessThan(fresh.updateScore);
    expect(old.updateScore).toBeGreaterThan(0);
  });

  it("ignores updates outside the window, suggested, handled, dismissed or belonging to someone else", () => {
    const p = person({ lastInteractionAt: daysAgo(1) });
    const updates = [
      update(p.id, { date: daysAgo(46) }),
      update(p.id, { status: "sugerida" }),
      update(p.id, { status: "atendida" }),
      update(p.id, { status: "descartada" }),
      update("otra", {}),
    ];
    const e = evaluatePerson(p, updates, { now: NOW });
    expect(e.updateScore).toBe(0);
    expect(e.reasons).toHaveLength(0);
  });

  it("excludes archived and snoozed people; snoozes expire", () => {
    const archived = evaluatePerson(person({ archived: true, lastInteractionAt: daysAgo(500) }), [], { now: NOW });
    expect(archived.excluded).toBe(true);
    const snoozed = evaluatePerson(person({ relevance: 5, snoozedUntil: daysAgo(-3), lastInteractionAt: daysAgo(500) }), [], { now: NOW });
    expect(snoozed.excluded).toBe(true);
    expect(snoozed.mustShow).toBe(false);
    const expired = evaluatePerson(person({ snoozedUntil: daysAgo(1), lastInteractionAt: daysAgo(500) }), [], { now: NOW });
    expect(expired.excluded).toBe(false);
  });

  it("computes days in the user's time zone", () => {
    // 23:30 UTC on Dec 5 = 00:30 on Dec 6 in Madrid → 1 day after Dec 5 10:00 Madrid
    const now = new Date("2026-12-05T23:30:00Z");
    const p = person({ lastInteractionAt: new Date("2026-12-05T09:00:00Z") });
    expect(evaluatePerson(p, [], { now, timeZone: "Europe/Madrid" }).daysSince).toBe(1);
    expect(evaluatePerson(p, [], { now, timeZone: "UTC" }).daysSince).toBe(0);
  });
});

describe("selectRecommendations", () => {
  it("always includes every overdue relevance ≥ 4 even beyond the top N", () => {
    const evals = Array.from({ length: 10 }, () =>
      evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(31) }), [], { now: NOW }),
    );
    const low = evaluatePerson(person({ relevance: 1, lastInteractionAt: daysAgo(400) }), [], { now: NOW });
    const selected = selectRecommendations([...evals, low], 3);
    expect(selected.filter((e) => e.relevance === 5)).toHaveLength(10);
    expect(selected).toContain(low); // the top 3 of the rest
  });

  it("relevance ≥ 4 with an important update is mandatory even when up to date", () => {
    const p = person({ relevance: 4, lastInteractionAt: daysAgo(1) });
    const e = evaluatePerson(p, [update(p.id, { importance: 3 })], { now: NOW });
    expect(e.mustShow).toBe(true);
    expect(selectRecommendations([e], 0)).toEqual([e]);
  });

  it("limits the rest to the top N by score and drops score 0 and excluded", () => {
    const evals = [1, 2, 3, 4, 5].map((i) =>
      evaluatePerson(person({ relevance: 2, lastInteractionAt: daysAgo(180 + i * 20) }), [], { now: NOW }),
    );
    const zero = evaluatePerson(person({ relevance: 3, lastInteractionAt: daysAgo(1) }), [], { now: NOW });
    const excluded = evaluatePerson(person({ archived: true, lastInteractionAt: daysAgo(900) }), [], { now: NOW });
    const selected = selectRecommendations([...evals, zero, excluded], 2);
    expect(selected).toHaveLength(2);
    expect(selected[0].score).toBeGreaterThanOrEqual(selected[1].score);
    expect(selected).not.toContain(zero);
    expect(selected).not.toContain(excluded);
  });
});

describe("isVisibleSuggestion", () => {
  it("hides suggestions older than 45 days", () => {
    expect(isVisibleSuggestion(update("x", { status: "sugerida", date: daysAgo(45) }), NOW)).toBe(true);
    expect(isVisibleSuggestion(update("x", { status: "sugerida", date: daysAgo(46) }), NOW)).toBe(false);
    expect(isVisibleSuggestion(update("x", { status: "activa", date: daysAgo(1) }), NOW)).toBe(false);
  });
});

describe("networkHealth", () => {
  it("computes % up to date per relevance", () => {
    const evals = [
      evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(1) }), [], { now: NOW }),
      evaluatePerson(person({ relevance: 5, lastInteractionAt: daysAgo(100) }), [], { now: NOW }),
    ];
    const rows = networkHealth(evals);
    expect(rows.find((r) => r.relevance === 5)).toEqual({ relevance: 5, total: 2, upToDate: 1, percent: 50 });
    expect(rows.find((r) => r.relevance === 1)).toEqual({ relevance: 1, total: 0, upToDate: 0, percent: 100 });
  });
});
