import { describe, expect, it } from "vitest";
import { daysUntilBirthday, upcomingBirthdays } from "@/lib/domain/birthdays";
import { classifyByRules } from "@/lib/domain/classifier";
import { attendsUpdates, countsAsContact } from "@/lib/domain/contact-rules";
import { daysBetween, formatRelativeDays, parseDay, toLocalDay } from "@/lib/domain/dates";
import { createMatcher, normalizeEmail, normalizeLinkedinUrl, normalizeName } from "@/lib/domain/matching";
import { decrypt, encrypt } from "@/lib/crypto";
import { randomBytes } from "node:crypto";

describe("dates", () => {
  it("toLocalDay y daysBetween", () => {
    expect(toLocalDay(new Date("2026-12-05T23:30:00Z"), "Europe/Madrid")).toBe("2026-12-06");
    expect(daysBetween(new Date("2026-01-01T12:00:00Z"), new Date("2026-03-01T12:00:00Z"), "UTC")).toBe(59);
  });
  it("parseDay validates the format", () => {
    expect(parseDay("2026-02-03")?.toISOString()).toBe("2026-02-03T12:00:00.000Z");
    expect(parseDay("03/02/2026")).toBeNull();
    expect(parseDay("")).toBeNull();
  });
  it.each([
    [0, "hoy"],
    [1, "ayer"],
    [5, "hace 5 días"],
    [21, "hace 3 semanas"],
    [90, "hace 3 meses"],
    [365, "hace 1 año"],
    [800, "hace 2 años"],
    [-3, "en 3 días"],
  ])("formatRelativeDays(%s) = %s", (d, s) => expect(formatRelativeDays(d)).toBe(s));
});

describe("birthdays", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  it("computes days until the next one, across years", () => {
    expect(daysUntilBirthday(12, 6, now)).toBe(0);
    expect(daysUntilBirthday(12, 10, now)).toBe(4);
    expect(daysUntilBirthday(1, 1, now)).toBe(26);
    expect(daysUntilBirthday(12, 5, now)).toBe(364);
  });
  it("Feb 29 is celebrated on Feb 28 in non-leap years", () => {
    expect(daysUntilBirthday(2, 29, new Date("2027-02-27T10:00:00Z"))).toBe(1);
    expect(daysUntilBirthday(2, 29, new Date("2028-02-27T10:00:00Z"))).toBe(2);
  });
  it("upcomingBirthdays filters by window, archived and missing date", () => {
    const people = [
      { id: "a", name: "A", birthdayMonth: 12, birthdayDay: 10, archived: false },
      { id: "b", name: "B", birthdayMonth: 12, birthdayDay: 8, archived: true },
      { id: "c", name: "C", birthdayMonth: null, birthdayDay: null, archived: false },
      { id: "d", name: "D", birthdayMonth: 3, birthdayDay: 1, archived: false },
      { id: "e", name: "E", birthdayMonth: 12, birthdayDay: 7, archived: false },
    ];
    expect(upcomingBirthdays(people, now).map((x) => x.person.id)).toEqual(["e", "a"]);
  });
});

describe("matching", () => {
  it("normalizes", () => {
    expect(normalizeName("  José  Ñúñez-García ")).toBe("jose nunez garcia");
    expect(normalizeEmail(" Ana@Example.COM ")).toBe("ana@example.com");
    expect(normalizeLinkedinUrl("https://www.linkedin.com/in/Ana-Garcia/?trk=x")).toBe("linkedin.com/in/ana-garcia");
    expect(normalizeLinkedinUrl("http://es.linkedin.com/in/ana")).toBe("linkedin.com/in/ana");
  });
  it("prioritizes URL → email → name and detects ambiguity", () => {
    const people = [
      { id: "1", name: "Ana García", linkedinUrl: "https://linkedin.com/in/ana", emails: [] },
      { id: "2", name: "Luis Pérez", linkedinUrl: null, emails: ["luis@x.com"] },
      { id: "3", name: "Marta Ruiz", linkedinUrl: null, emails: [] },
      { id: "4", name: "Marta Ruiz", linkedinUrl: null, emails: [] },
    ];
    const m = createMatcher(people);
    expect(m({ name: "Otro nombre", linkedinUrl: "linkedin.com/in/ana/" })).toMatchObject({ kind: "match", by: "linkedin" });
    expect(m({ name: "L. Pérez", email: "LUIS@x.com" })).toMatchObject({ kind: "match", by: "email" });
    expect(m({ name: "ana garcia" })).toMatchObject({ kind: "match", by: "nombre" });
    expect(m({ name: "Ana García", linkedinUrl: "linkedin.com/in/otra-ana" })).toEqual({ kind: "nuevo" });
    expect(m({ name: "Marta Ruiz" })).toMatchObject({ kind: "ambiguo" });
    expect(m({ name: "Nadie" })).toEqual({ kind: "nuevo" });
  });
});

describe("rule-based classifier", () => {
  it.each([
    ["¡Ya ha nacido nuestra hija Lucía! Estamos felices", "hijo"],
    ["We welcomed our baby girl last week", "hijo"],
    ["Nos casamos en junio 🎉", "boda"],
    ["Me incorporo a Google como Product Lead", "cambio_trabajo"],
    ["I'm happy to share that I'm starting a new position as CTO at Acme", "cambio_trabajo"],
    ["Hoy es mi último día en Telefónica", "cambio_trabajo"],
    ["Me han ascendido a directora", "cambio_puesto"],
    ["Excited to be promoted to Staff Engineer", "cambio_puesto"],
    ["Nos mudamos a Lisboa", "mudanza"],
    ["Hemos ganado el premio a la mejor startup", "logro"],
  ])("'%s' → %s", (text, type) => {
    expect(classifyByRules(text)?.type).toBe(type);
  });
  it("returns null if nothing is relevant", () => {
    expect(classifyByRules("Te paso el informe del trimestre")).toBeNull();
    expect(classifyByRules("   ")).toBeNull();
  });
});

describe("contact rules", () => {
  it("manual always counts and handles updates", () => {
    expect(countsAsContact({ source: "manual", direction: "recibido" })).toBe(true);
    expect(attendsUpdates({ source: "manual", direction: "recibido" })).toBe(true);
  });
  it("Gmail: mass CCs don't count", () => {
    expect(countsAsContact({ source: "gmail", direction: "enviado", recipients: 2 })).toBe(true);
    expect(countsAsContact({ source: "gmail", direction: "recibido", recipients: 5 })).toBe(true);
    expect(countsAsContact({ source: "gmail", direction: "recibido", recipients: 30 })).toBe(false);
    expect(countsAsContact({ source: "gmail", direction: "enviado", recipients: 8, threshold: 10 })).toBe(true);
  });
  it("Gmail: only sent email handles updates", () => {
    expect(attendsUpdates({ source: "gmail", direction: "enviado" })).toBe(true);
    expect(attendsUpdates({ source: "gmail", direction: "recibido" })).toBe(false);
  });
});

describe("encryption", () => {
  const key = randomBytes(32).toString("base64");
  it("encrypts and decrypts; detects tampering and wrong key", () => {
    const c = encrypt('{"refresh_token":"abc"}', key);
    expect(c).not.toContain("abc");
    expect(decrypt(c, key)).toBe('{"refresh_token":"abc"}');
    const parts = c.split(".");
    parts[3] = Buffer.from("xxxx").toString("base64url");
    expect(() => decrypt(parts.join("."), key)).toThrow();
    expect(() => decrypt(c, randomBytes(32).toString("base64"))).toThrow();
    expect(() => encrypt("x", "corta")).toThrow(/32 bytes/);
  });
});
