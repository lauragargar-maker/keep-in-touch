/** Normalización y matching de personas (import LinkedIn, Gmail). */

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Sin tildes, minúsculas, espacios colapsados. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** `https://www.linkedin.com/in/Ana-Garcia/?x=1` → `linkedin.com/in/ana-garcia`. */
export function normalizeLinkedinUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^([a-z]{2,3}\.)?www\./, "")
    .replace(/^[a-z]{2}\.linkedin\.com/, "linkedin.com")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

export interface MatchablePerson {
  id: string;
  name: string;
  linkedinUrl: string | null;
  emails: string[];
}

export interface MatchQuery {
  name: string;
  linkedinUrl?: string | null;
  email?: string | null;
}

export type MatchResult<T> = { kind: "match"; person: T; by: "linkedin" | "email" | "nombre" } | { kind: "ambiguo"; candidates: T[] } | { kind: "nuevo" };

/** Prioridad: URL de LinkedIn → email → nombre normalizado (si único). */
export function createMatcher<T extends MatchablePerson>(people: T[]) {
  const byUrl = new Map<string, T>();
  const byEmail = new Map<string, T>();
  const byName = new Map<string, T[]>();
  for (const p of people) {
    if (p.linkedinUrl) byUrl.set(normalizeLinkedinUrl(p.linkedinUrl), p);
    for (const e of p.emails) byEmail.set(normalizeEmail(e), p);
    const n = normalizeName(p.name);
    byName.set(n, [...(byName.get(n) ?? []), p]);
  }
  return (q: MatchQuery): MatchResult<T> => {
    const url = q.linkedinUrl ? normalizeLinkedinUrl(q.linkedinUrl) : "";
    if (url && byUrl.has(url)) return { kind: "match", person: byUrl.get(url)!, by: "linkedin" };
    const email = q.email ? normalizeEmail(q.email) : "";
    if (email && byEmail.has(email)) return { kind: "match", person: byEmail.get(email)!, by: "email" };
    const named = byName.get(normalizeName(q.name)) ?? [];
    if (named.length === 1) {
      // Si ambos tienen URL de LinkedIn y difieren, no es la misma persona.
      const p = named[0];
      if (url && p.linkedinUrl && normalizeLinkedinUrl(p.linkedinUrl) !== url) return { kind: "nuevo" };
      return { kind: "match", person: p, by: "nombre" };
    }
    if (named.length > 1) return { kind: "ambiguo", candidates: named };
    return { kind: "nuevo" };
  };
}
