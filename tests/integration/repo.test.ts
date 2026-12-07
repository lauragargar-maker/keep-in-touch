import { beforeEach, describe, expect, it } from "vitest";
import {
  addInteraction,
  addUpdate,
  bulkUpdatePeople,
  createPerson,
  deletePerson,
  exportAll,
  getPerson,
  getSettings,
  listPeople,
  saveSettings,
  setSnooze,
  updatePerson,
  ValidationError,
  addSnapshot,
  latestSnapshots,
} from "@/lib/db/repo";
import { interactions, linkedinSnapshots, personEmails, updates } from "@/lib/db/schema";
import { buildDashboard } from "@/lib/services/dashboard";
import type { DB } from "@/lib/db/client";
import { daysAgo, freshDb, NOW } from "./helpers";

let db: DB;
beforeEach(async () => {
  db = await freshDb();
});

describe("personas", () => {
  it("crea con valores por defecto y normaliza emails y URL", async () => {
    const p = await createPerson(db, { name: "  Ana García ", emails: ["Ana@X.com", "ana@x.com"], linkedinUrl: "https://www.linkedin.com/in/Ana/" });
    expect(p.name).toBe("Ana García");
    expect(p.relevance).toBe(2);
    expect(p.emails).toEqual(["ana@x.com"]);
    expect(p.linkedinUrl).toBe("linkedin.com/in/ana");
  });

  it("rechaza nombre vacío, email inválido y emails/LinkedIn ya usados", async () => {
    await expect(createPerson(db, { name: " " })).rejects.toThrow(ValidationError);
    await expect(createPerson(db, { name: "X", emails: ["no-es-email"] })).rejects.toThrow(/no válido/);
    await createPerson(db, { name: "Ana", emails: ["ana@x.com"], linkedinUrl: "linkedin.com/in/ana" });
    await expect(createPerson(db, { name: "Otra", emails: ["ANA@x.com"] })).rejects.toThrow(/ya pertenece/);
    await expect(createPerson(db, { name: "Otra", linkedinUrl: "https://linkedin.com/in/ana" })).rejects.toThrow(/ya pertenece a Ana/);
  });

  it("actualiza emails sin chocar consigo misma", async () => {
    const p = await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    await updatePerson(db, p.id, { emails: ["ana@x.com", "ana@y.com"], relevance: 5, tags: ["Acme", " Acme ", ""] });
    const got = await getPerson(db, p.id);
    expect(got!.person.emails.sort()).toEqual(["ana@x.com", "ana@y.com"]);
    expect(got!.person.relevance).toBe(5);
    expect(got!.person.tags).toEqual(["Acme"]);
  });

  it("edición en bloque: relevancia y etiqueta sin duplicar", async () => {
    const a = await createPerson(db, { name: "A", tags: ["Acme"] });
    const b = await createPerson(db, { name: "B" });
    await bulkUpdatePeople(db, [a.id, b.id], { relevance: 4, addTag: "Acme" });
    const rows = await listPeople(db);
    expect(rows.map((r) => [r.name, r.relevance, r.tags])).toEqual([
      ["A", 4, ["Acme"]],
      ["B", 4, ["Acme"]],
    ]);
  });

  it("borrar persona elimina en cascada emails, interacciones, novedades y snapshots", async () => {
    const p = await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    await addInteraction(db, { personId: p.id, date: NOW, channel: "llamada", direction: "mutuo", source: "manual" });
    await addUpdate(db, { personId: p.id, date: NOW, type: "boda", title: "Boda", importance: 3, source: "manual" });
    await addSnapshot(db, p.id, "Acme", "PM");
    await deletePerson(db, p.id);
    for (const t of [personEmails, interactions, updates, linkedinSnapshots]) {
      expect(await db.select().from(t)).toHaveLength(0);
    }
  });
});

describe("interacciones y novedades", () => {
  it("idempotencia por (persona, external_id): un email a dos personas crea dos interacciones", async () => {
    const a = await createPerson(db, { name: "A" });
    const b = await createPerson(db, { name: "B" });
    const base = { date: NOW, channel: "email" as const, direction: "enviado" as const, source: "gmail" as const, externalId: "msg-1", recipients: 2 };
    expect(await addInteraction(db, { ...base, personId: a.id })).toBe(true);
    expect(await addInteraction(db, { ...base, personId: b.id })).toBe(true);
    expect(await addInteraction(db, { ...base, personId: a.id })).toBe(false);
    expect(await db.select().from(interactions)).toHaveLength(2);
  });

  it("las interacciones manuales sin external_id no chocan entre sí", async () => {
    const a = await createPerson(db, { name: "A" });
    await addInteraction(db, { personId: a.id, date: NOW, channel: "llamada", direction: "mutuo", source: "manual" });
    await addInteraction(db, { personId: a.id, date: NOW, channel: "llamada", direction: "mutuo", source: "manual" });
    expect(await db.select().from(interactions)).toHaveLength(2);
  });

  it("CC masivo no cuenta como contacto", async () => {
    const a = await createPerson(db, { name: "A" });
    await addInteraction(db, { personId: a.id, date: NOW, channel: "email", direction: "recibido", source: "gmail", externalId: "m", recipients: 40 });
    const [row] = await listPeople(db);
    expect(row.lastInteractionAt).toBeNull();
  });

  it("contacto manual o enviado atiende novedades activas previas; recibido no", async () => {
    const a = await createPerson(db, { name: "A" });
    await addUpdate(db, { personId: a.id, date: daysAgo(3), type: "cambio_trabajo", title: "Nuevo trabajo", importance: 3, source: "manual" });
    await addUpdate(db, { personId: a.id, date: daysAgo(3), type: "logro", title: "Sugerida", importance: 1, source: "gmail", status: "sugerida" });
    await addInteraction(db, { personId: a.id, date: daysAgo(1), channel: "email", direction: "recibido", source: "gmail", externalId: "r1", recipients: 1 });
    let ups = await db.select().from(updates);
    expect(ups.find((u) => u.title === "Nuevo trabajo")!.status).toBe("activa");
    await addInteraction(db, { personId: a.id, date: daysAgo(0), channel: "mensaje", direction: "enviado", source: "manual" });
    ups = await db.select().from(updates);
    expect(ups.find((u) => u.title === "Nuevo trabajo")!.status).toBe("atendida");
    expect(ups.find((u) => u.title === "Sugerida")!.status).toBe("sugerida");
  });

  it("registrar contacto manual cancela la posposición", async () => {
    const a = await createPerson(db, { name: "A" });
    await setSnooze(db, a.id, daysAgo(-10));
    await addInteraction(db, { personId: a.id, date: NOW, channel: "llamada", direction: "mutuo", source: "manual" });
    expect((await getPerson(db, a.id))!.person.snoozedUntil).toBeNull();
  });

  it("dedupe de novedades por clave", async () => {
    const a = await createPerson(db, { name: "A" });
    const u = { personId: a.id, date: NOW, type: "logro" as const, title: "X", importance: 1 as const, source: "gmail" as const, dedupeKey: "k" };
    expect(await addUpdate(db, u)).toBe(true);
    expect(await addUpdate(db, u)).toBe(false);
  });
});

describe("ajustes, snapshots y export", () => {
  it("ajustes por defecto y guardado", async () => {
    const s = await getSettings(db);
    expect(s.cadences[5]).toBe(30);
    expect(s.aiEnabled).toBe(false);
    expect(s.aiUseNotes).toBe(false);
    await saveSettings(db, { cadences: { 1: 400, 2: 200, 3: 100, 4: 50, 5: 20 }, aiEnabled: true });
    const s2 = await getSettings(db);
    expect(s2.cadences[5]).toBe(20);
    expect(s2.aiEnabled).toBe(true);
    await saveSettings(db, { aiUseNotes: true });
    expect((await getSettings(db)).aiUseNotes).toBe(true);
  });

  it("latestSnapshots devuelve el más reciente por persona", async () => {
    const a = await createPerson(db, { name: "A" });
    await addSnapshot(db, a.id, "Acme", "PM", daysAgo(100));
    await addSnapshot(db, a.id, "Google", "PM", daysAgo(1));
    expect((await latestSnapshots(db)).get(a.id)).toEqual({ company: "Google", position: "PM" });
  });

  it("exportAll incluye todas las tablas", async () => {
    await createPerson(db, { name: "A", emails: ["a@x.com"] });
    const out = await exportAll(db);
    expect(out.people).toHaveLength(1);
    expect(out.personEmails).toHaveLength(1);
    expect(out).toHaveProperty("interactions");
  });
});

describe("dashboard", () => {
  it("recomienda vencidos, muestra novedades y oculta sugeridas caducadas", async () => {
    const ana = await createPerson(db, { name: "Ana", relevance: 5, approxLastContact: daysAgo(40) });
    const luis = await createPerson(db, { name: "Luis", relevance: 3, approxLastContact: daysAgo(5) });
    const old = await createPerson(db, { name: "Vieja", relevance: 1, approxLastContact: daysAgo(2) });
    await addUpdate(db, { personId: luis.id, date: daysAgo(2), type: "hijo", title: "Ha tenido un bebé", importance: 3, source: "manual" });
    await addUpdate(db, { personId: old.id, date: daysAgo(60), type: "logro", title: "Caducada", importance: 1, source: "gmail", status: "sugerida" });
    await addUpdate(db, { personId: old.id, date: daysAgo(10), type: "logro", title: "Visible", importance: 1, source: "gmail", status: "sugerida" });

    const d = await buildDashboard(db, NOW);
    expect(d.recommendations.map((r) => r.person.name)).toEqual(expect.arrayContaining(["Ana", "Luis"]));
    expect(d.recommendations.map((r) => r.person.name)).not.toContain("Vieja");
    expect(d.feed.map((f) => f.update.title).sort()).toEqual(["Ha tenido un bebé", "Visible"]);
    expect(d.totalPeople).toBe(3);
    expect(d.health.find((h) => h.relevance === 5)!.percent).toBe(0);

    // Registrar contacto con Ana la saca del dashboard
    await addInteraction(db, { personId: ana.id, date: NOW, channel: "mensaje", direction: "enviado", source: "manual" });
    const d2 = await buildDashboard(db, NOW);
    expect(d2.recommendations.map((r) => r.person.name)).not.toContain("Ana");
  });
});
