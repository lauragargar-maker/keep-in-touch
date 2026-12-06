import { beforeEach, describe, expect, it } from "vitest";
import { createPerson, getSettings, listPeople } from "@/lib/db/repo";
import { interactions, updates } from "@/lib/db/schema";
import { buildBatchQuery, runGmailSync } from "@/lib/integrations/gmail/sync";
import { parseAddressList, type GmailApi, type GmailMessageMeta } from "@/lib/integrations/gmail/types";
import type { DB } from "@/lib/db/client";
import { daysAgo, freshDb, NOW } from "./helpers";

const OWNER = "yo@gmail.com";

/** Cliente Gmail falso: filtra por las direcciones del query y pagina de 2 en 2. */
function fakeGmail(messages: GmailMessageMeta[], opts: { pageSize?: number; failOn?: string } = {}) {
  const calls: string[] = [];
  const api: GmailApi = {
    async listMessageIds(query, pageToken) {
      calls.push(query);
      const emails = [...query.matchAll(/from:(\S+)/g)].map((m) => m[1]);
      const matching = messages.filter((m) => [m.from, ...m.to, ...m.cc].some((a) => emails.includes(a)));
      const start = pageToken ? Number(pageToken) : 0;
      const size = opts.pageSize ?? 2;
      const ids = matching.slice(start, start + size).map((m) => m.id);
      return { ids, nextPageToken: start + size < matching.length ? String(start + size) : null };
    },
    async getMessage(id) {
      if (id === opts.failOn) throw new Error("Gmail 500");
      return messages.find((m) => m.id === id)!;
    },
  };
  return { api, calls };
}

const msg = (id: string, from: string, to: string[], over: Partial<GmailMessageMeta> = {}): GmailMessageMeta => ({
  id,
  from,
  to,
  cc: [],
  date: daysAgo(5),
  subject: "Hola",
  snippet: "",
  ...over,
});

let db: DB;
beforeEach(async () => {
  db = await freshDb();
});

describe("parseAddressList", () => {
  it("maneja nombres con comas, ángulos y mayúsculas", () => {
    expect(parseAddressList('"García, Ana" <Ana@X.com>, bob@y.com, Grupo:;')).toEqual(["ana@x.com", "bob@y.com"]);
    expect(parseAddressList("")).toEqual([]);
  });
});

describe("buildBatchQuery", () => {
  it("combina direcciones y fecha", () => {
    expect(buildBatchQuery(["a@x.com"], new Date("2026-01-05T00:00:00Z"))).toBe("{from:a@x.com to:a@x.com cc:a@x.com} after:2026/01/05");
  });
});

describe("runGmailSync", () => {
  it("crea interacciones enviadas/recibidas, ignora CC masivos y sugiere novedades", async () => {
    const ana = await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    const luis = await createPerson(db, { name: "Luis", emails: ["luis@x.com"] });
    const many = Array.from({ length: 20 }, (_, i) => `p${i}@corp.com`);
    const { api } = fakeGmail([
      msg("m1", OWNER, ["ana@x.com", "luis@x.com"], { subject: "Café?" }),
      msg("m2", "ana@x.com", [OWNER], { subject: "¡Nuevo trabajo!", snippet: "Me incorporo a Google el lunes", date: daysAgo(2) }),
      msg("m3", "luis@x.com", many, { subject: "Newsletter", date: daysAgo(1) }),
    ]);
    const r = await runGmailSync(db, api, { ownerEmail: OWNER, now: NOW });
    expect(r.done).toBe(true);
    expect(r.interactionsCreated).toBe(4); // m1×2, m2, m3
    const rows = await db.select().from(interactions);
    expect(rows.find((i) => i.externalId === "m3")!.countsAsContact).toBe(false);
    const people = await listPeople(db);
    expect(people.find((p) => p.id === luis.id)!.lastInteractionAt).toEqual(daysAgo(5)); // m3 no cuenta
    const ups = await db.select().from(updates);
    expect(ups).toHaveLength(1);
    expect(ups[0]).toMatchObject({ personId: ana.id, status: "sugerida", type: "cambio_trabajo", source: "gmail" });

    const s = await getSettings(db);
    expect(s.gmailCursor).toBeNull();
    expect(s.gmailLastSyncedAt).toEqual(NOW);
  });

  it("es idempotente: dos sincronizaciones no duplican", async () => {
    await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    const { api } = fakeGmail([msg("m1", "ana@x.com", [OWNER], { snippet: "nos casamos en mayo" })]);
    await runGmailSync(db, api, { ownerEmail: OWNER, now: NOW });
    await runGmailSync(db, api, { ownerEmail: OWNER, now: NOW });
    expect(await db.select().from(interactions)).toHaveLength(1);
    expect(await db.select().from(updates)).toHaveLength(1);
  });

  it("usa la última sincronización (−1 día) como fecha de inicio en las siguientes", async () => {
    await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    const { api, calls } = fakeGmail([]);
    await runGmailSync(db, api, { ownerEmail: OWNER, now: daysAgo(10) });
    await runGmailSync(db, api, { ownerEmail: OWNER, now: NOW });
    expect(calls[0]).toContain(`after:${daysAgo(10 + 365).toISOString().slice(0, 10).replace(/-/g, "/")}`);
    expect(calls[1]).toContain(`after:${daysAgo(11).toISOString().slice(0, 10).replace(/-/g, "/")}`);
  });

  it("se reanuda por lotes y páginas cuando se agota el presupuesto de tiempo", async () => {
    for (let i = 0; i < 5; i++) await createPerson(db, { name: `P${i}`, emails: [`p${i}@x.com`] });
    const messages = Array.from({ length: 5 }, (_, i) => msg(`m${i}`, `p${i}@x.com`, [OWNER]));
    const { api } = fakeGmail(messages, { pageSize: 1 });
    let t = 0;
    const clock = () => t++; // cada comprobación del reloj consume 1 ms
    const results = [];
    for (let i = 0; i < 20; i++) {
      const r = await runGmailSync(db, api, { ownerEmail: OWNER, now: NOW, batchSize: 2, timeBudgetMs: 2, clock });
      results.push(r);
      if (r.done) break;
    }
    expect(results.length).toBeGreaterThan(1);
    expect(results.at(-1)!.done).toBe(true);
    expect(await db.select().from(interactions)).toHaveLength(5);
  });

  it("guarda el error y conserva el cursor si Gmail falla", async () => {
    await createPerson(db, { name: "Ana", emails: ["ana@x.com"] });
    const { api } = fakeGmail([msg("bad", "ana@x.com", [OWNER])], { failOn: "bad" });
    await expect(runGmailSync(db, api, { ownerEmail: OWNER, now: NOW })).rejects.toThrow("Gmail 500");
    const s = await getSettings(db);
    expect(s.gmailLastError).toBe("Gmail 500");
    expect(s.gmailCursor).not.toBeNull();
  });
});
