import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createPerson, getPerson, listPeople } from "@/lib/db/repo";
import { linkedinSnapshots, updates } from "@/lib/db/schema";
import { applyLinkedinImport, previewLinkedinImport } from "@/lib/services/linkedin-import";
import type { DB } from "@/lib/db/client";
import { daysAgo, freshDb, NOW } from "./helpers";

const csv = readFileSync(path.join(import.meta.dirname, "../fixtures/Connections.csv"), "utf8");
const csvAnaMoved = csv.replace("Google,Product Lead", "Meta,Director of Product");

let db: DB;
beforeEach(async () => {
  db = await freshDb();
});

describe("import de LinkedIn de punta a punta", () => {
  it("primer import: crea los elegidos, sin novedades; segundo import detecta el cambio", async () => {
    const ana = await createPerson(db, { name: "Ana García", relevance: 5 });

    const first = await previewLinkedinImport(db, csv);
    expect(first.plan.changes).toHaveLength(0); // sin snapshot previo
    expect(first.plan.unchanged.map((m) => m.personId)).toEqual([ana.id]);
    const pedro = first.plan.newContacts.find((n) => n.row.fullName === "Pedro Sánchez Gil")!;

    const r1 = await applyLinkedinImport(db, csv, { acceptChanges: [], createNew: [pedro.index], newRelevance: 3, newTag: "Ex-Telefónica" }, daysAgo(30));
    expect(r1).toMatchObject({ created: 1, updated: 0, newsCreated: 0 });
    expect(await db.select().from(updates)).toHaveLength(0);

    const people = await listPeople(db);
    expect(people.map((p) => p.name).sort()).toEqual(["Ana García", "Pedro Sánchez Gil"]);
    const p = people.find((x) => x.name.startsWith("Pedro"))!;
    expect(p).toMatchObject({ relevance: 3, tags: ["Ex-Telefónica"], company: "Telefónica", linkedinUrl: "linkedin.com/in/pedrosg" });
    // Ana: se rellenan los datos vacíos con LinkedIn
    expect((await getPerson(db, ana.id))!.person).toMatchObject({ company: "Google", position: "Product Lead", linkedinUrl: "linkedin.com/in/ana-garcia" });

    // Segundo import: Ana ha cambiado de empresa
    const second = await previewLinkedinImport(db, csvAnaMoved);
    expect(second.plan.changes).toHaveLength(1);
    const change = second.plan.changes[0];
    expect(change.change).toMatchObject({ type: "cambio_trabajo", title: "Nuevo trabajo en Meta" });

    const r2 = await applyLinkedinImport(db, csvAnaMoved, { acceptChanges: [change.index], createNew: [], newRelevance: 2 }, NOW);
    expect(r2).toMatchObject({ updated: 1, newsCreated: 1 });
    const anaAfter = await getPerson(db, ana.id);
    expect(anaAfter!.person).toMatchObject({ company: "Meta", position: "Director of Product" });
    expect(anaAfter!.updates[0]).toMatchObject({ status: "activa", source: "linkedin_csv", importance: 3 });

    // Re-importar el mismo CSV no duplica nada
    const third = await previewLinkedinImport(db, csvAnaMoved);
    expect(third.plan.changes).toHaveLength(0);
  });

  it("un cambio no aceptado no se guarda y se vuelve a proponer", async () => {
    await createPerson(db, { name: "Ana García" });
    await applyLinkedinImport(db, csv, { acceptChanges: [], createNew: [], newRelevance: 2 }, daysAgo(30));
    const before = (await db.select().from(linkedinSnapshots)).length;
    const plan = await previewLinkedinImport(db, csvAnaMoved);
    await applyLinkedinImport(db, csvAnaMoved, { acceptChanges: [], createNew: [], newRelevance: 2 }, NOW);
    expect((await db.select().from(linkedinSnapshots)).length).toBe(before);
    expect((await previewLinkedinImport(db, csvAnaMoved)).plan.changes).toHaveLength(plan.plan.changes.length);
  });

  it("contactos nuevos con email ya usado se omiten con motivo", async () => {
    await createPerson(db, { name: "Otra persona", emails: ["luis@example.com"] });
    const { plan } = await previewLinkedinImport(db, csv);
    // Luis coincide por email con "Otra persona", así que no es nuevo
    expect(plan.newContacts.map((n) => n.row.fullName)).not.toContain("Luis Pérez");
  });
});
