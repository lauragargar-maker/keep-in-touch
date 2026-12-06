export interface GmailMessageMeta {
  id: string;
  /** Email (normalizado) del remitente. */
  from: string;
  to: string[];
  cc: string[];
  date: Date;
  subject: string;
  snippet: string;
}

/** Subconjunto de la API de Gmail que usamos (permite un cliente falso en tests). */
export interface GmailApi {
  listMessageIds(query: string, pageToken: string | null): Promise<{ ids: string[]; nextPageToken: string | null }>;
  getMessage(id: string): Promise<GmailMessageMeta>;
}

/**
 * Parsea una cabecera de direcciones: `"García, Ana" <ana@x.com>, bob@y.com` → ["ana@x.com", "bob@y.com"].
 * Respeta comas dentro de comillas y ignora grupos vacíos.
 */
export function parseAddressList(header: string | null | undefined): string[] {
  if (!header) return [];
  const parts: string[] = [];
  let current = "";
  let inQuotes = false;
  let depth = 0;
  for (const ch of header) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === "<") depth++;
    else if (!inQuotes && ch === ">") depth = Math.max(0, depth - 1);
    if (ch === "," && !inQuotes && depth === 0) {
      parts.push(current);
      current = "";
    } else current += ch;
  }
  parts.push(current);
  const out: string[] = [];
  for (const part of parts) {
    const angle = /<([^>]+)>/.exec(part);
    const candidate = (angle ? angle[1] : part).trim().replace(/^mailto:/i, "");
    if (/^[^\s@"<>]+@[^\s@"<>]+$/.test(candidate)) out.push(candidate.toLowerCase());
  }
  return out;
}
