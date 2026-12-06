import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseConnectedOn, parseConnectionsCsv, LinkedinCsvError } from "@/lib/integrations/linkedin/csv";
import { planLinkedinImport, detectChange, type ExistingPerson } from "@/lib/integrations/linkedin/plan-import";

const fixture = readFileSync(path.join(import.meta.dirname, "../fixtures/Connections.csv"), "utf8");

describe("parseConnectionsCsv", () => {
  it("salta BOM y notas, respeta comillas y descarta filas vacías", () => {
    const rows = parseConnectionsCsv(fixture);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ fullName: "Ana García", company: "Google", position: "Product Lead", email: "" });
    expect(rows[1].email).toBe("luis@example.com");
    expect(rows[2]).toMatchObject({ company: "Startup, S.L.", position: "Head of Design, EMEA" });
    expect(rows[0].connectedOn?.toISOString().slice(0, 10)).toBe("2019-12-05");
  });

  it("localiza columnas por nombre, no por posición", () => {
    const csv = "Company,Last Name,First Name,Position\r\nAcme,Doe,Jane,CEO\r\n";
    expect(parseConnectionsCsv(csv)[0]).toMatchObject({ fullName: "Jane Doe", company: "Acme", position: "CEO", url: "" });
  });

  it("lanza un error claro si no es el CSV correcto", () => {
    expect(() => parseConnectionsCsv("a,b,c\n1,2,3")).toThrow(LinkedinCsvError);
  });

  it("parseConnectedOn", () => {
    expect(parseConnectedOn("05 Dec 2026")?.toISOString().slice(0, 10)).toBe("2026-12-05");
    expect(parseConnectedOn("5 dic 2026")?.toISOString().slice(0, 10)).toBe("2026-12-05");
    expect(parseConnectedOn("2026-01-02")?.toISOString().slice(0, 10)).toBe("2026-01-02");
    expect(parseConnectedOn("")).toBeNull();
    expect(parseConnectedOn("ayer")).toBeNull();
  });
});

describe("detectChange", () => {
  const row = (company: string, position: string) => ({ firstName: "A", lastName: "B", fullName: "A B", url: "", email: "", company, position, connectedOn: null });
  it("primer import (sin snapshot) no genera novedad", () => {
    expect(detectChange(null, row("Google", "PM"))).toBeNull();
  });
  it("empresa distinta → cambio_trabajo importancia 3", () => {
    expect(detectChange({ company: "Acme", position: "PM" }, row("Google", "PM"))).toMatchObject({ type: "cambio_trabajo", importance: 3, title: "Nuevo trabajo en Google" });
  });
  it("misma empresa, puesto distinto → cambio_puesto importancia 2", () => {
    expect(detectChange({ company: "Acme", position: "PM" }, row("acme", "Senior PM"))).toMatchObject({ type: "cambio_puesto", importance: 2 });
  });
  it("sin cambios o fila vacía → null", () => {
    expect(detectChange({ company: "Acme", position: "PM" }, row("ACME ", "pm"))).toBeNull();
    expect(detectChange({ company: "Acme", position: "PM" }, row("", ""))).toBeNull();
  });
});

describe("planLinkedinImport", () => {
  it("separa cambios, sin cambios, nuevos y ambiguos", () => {
    const rows = parseConnectionsCsv(fixture);
    const people: ExistingPerson[] = [
      { id: "ana", name: "Ana García", linkedinUrl: "linkedin.com/in/ana-garcia", emails: [], company: "Acme", position: "PM", lastSnapshot: { company: "Acme", position: "PM" } },
      { id: "luis", name: "Luis P.", linkedinUrl: null, emails: ["luis@example.com"], company: "Acme", position: "Senior Engineer", lastSnapshot: { company: "Acme", position: "Senior Engineer" } },
      { id: "m1", name: "Marta Ruiz", linkedinUrl: null, emails: [], company: null, position: null, lastSnapshot: null },
      { id: "m2", name: "Marta Ruiz", linkedinUrl: null, emails: [], company: null, position: null, lastSnapshot: null },
    ];
    const plan = planLinkedinImport(rows, people);
    expect(plan.changes.map((c) => c.personId)).toEqual(["ana"]);
    expect(plan.changes[0].change?.type).toBe("cambio_trabajo");
    expect(plan.unchanged.map((c) => [c.personId, c.matchedBy])).toEqual([["luis", "email"]]);
    expect(plan.ambiguous.map((a) => a.row.fullName)).toEqual(["Marta Ruiz"]);
    expect(plan.newContacts.map((n) => n.row.fullName)).toEqual(["Pedro Sánchez Gil"]);
  });
});
