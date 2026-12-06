import Papa from "papaparse";

/** Fila del export oficial "Connections.csv" de LinkedIn. */
export interface LinkedinConnection {
  firstName: string;
  lastName: string;
  fullName: string;
  url: string;
  email: string;
  company: string;
  position: string;
  connectedOn: Date | null;
}

export class LinkedinCsvError extends Error {}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  ene: 0, abr: 3, ago: 7, dic: 11,
};

/** "05 Dec 2026" (formato LinkedIn) o ISO "2026-12-05". */
export function parseConnectedOn(value: string): Date | null {
  const v = value.trim();
  if (!v) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (iso) return new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3], 12));
  const m = /^(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*\.?[\s-]+(\d{4})$/.exec(v);
  if (!m) return null;
  const month = MONTHS[m[2].toLowerCase()];
  if (month === undefined) return null;
  return new Date(Date.UTC(+m[3], month, +m[1], 12));
}

const REQUIRED = ["First Name", "Last Name"];

/**
 * Parser tolerante: BOM, líneas de "Notes:" antes de la cabecera, comillas y comas dentro de campos.
 * Las columnas se localizan por nombre, no por posición.
 */
export function parseConnectionsCsv(text: string): LinkedinConnection[] {
  const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const lines = clean.split("\n");
  const headerIdx = lines.findIndex((l) => REQUIRED.every((h) => l.includes(h)));
  if (headerIdx === -1) {
    throw new LinkedinCsvError("No encuentro la cabecera del CSV (se esperaba 'First Name, Last Name, …'). ¿Es el archivo Connections.csv?");
  }
  const body = lines.slice(headerIdx).join("\n");
  const parsed = Papa.parse<Record<string, string>>(body, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  const get = (row: Record<string, string>, key: string) => (row[key] ?? "").trim();
  return parsed.data
    .map((row) => {
      const firstName = get(row, "First Name");
      const lastName = get(row, "Last Name");
      return {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`.trim(),
        url: get(row, "URL"),
        email: get(row, "Email Address"),
        company: get(row, "Company"),
        position: get(row, "Position"),
        connectedOn: parseConnectedOn(get(row, "Connected On")),
      };
    })
    .filter((r) => r.fullName.length > 0);
}
