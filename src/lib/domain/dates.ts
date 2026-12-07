/** Date utilities. The whole domain works with "local days" in a specific time zone. */

export const DEFAULT_TIMEZONE = "Europe/Madrid";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Returns the local day `YYYY-MM-DD` of an instant in the given time zone. */
export function toLocalDay(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return formatterFor(timeZone).format(date);
}

function dayNumber(localDay: string): number {
  const [y, m, d] = localDay.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Calendar days (in the given time zone) between `from` and `to`. Positive if `to` is later. */
export function daysBetween(from: Date, to: Date, timeZone: string = DEFAULT_TIMEZONE): number {
  return dayNumber(toLocalDay(to, timeZone)) - dayNumber(toLocalDay(from, timeZone));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Parses `YYYY-MM-DD` as noon UTC (avoids day shifts caused by time zones). */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Spanish relative text: "hace 3 semanas", "hoy", "ayer", "en 5 días"… */
export function formatRelativeDays(days: number): string {
  if (days === 0) return "hoy";
  if (days === 1) return "ayer";
  if (days === -1) return "mañana";
  if (days < 0) return `en ${-days} días`;
  if (days < 14) return `hace ${days} días`;
  if (days < 60) return `hace ${Math.round(days / 7)} semanas`;
  if (days < 365) return `hace ${Math.round(days / 30)} meses`;
  const years = Math.round(days / 365);
  return years === 1 ? "hace 1 año" : `hace ${years} años`;
}
