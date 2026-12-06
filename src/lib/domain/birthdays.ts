import { DEFAULT_TIMEZONE, toLocalDay } from "./dates";

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Días hasta el próximo cumpleaños (0 = hoy). El 29-feb se celebra el 28-feb en años no bisiestos. */
export function daysUntilBirthday(month: number, day: number, now: Date, timeZone = DEFAULT_TIMEZONE): number {
  const [y, m, d] = toLocalDay(now, timeZone).split("-").map(Number);
  const today = Date.UTC(y, m - 1, d);
  const target = (year: number) => {
    const dd = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
    return Date.UTC(year, month - 1, dd);
  };
  let t = target(y);
  if (t < today) t = target(y + 1);
  return Math.round((t - today) / 86_400_000);
}

export interface BirthdayPerson {
  id: string;
  name: string;
  birthdayMonth: number | null;
  birthdayDay: number | null;
  archived: boolean;
}

export function upcomingBirthdays<T extends BirthdayPerson>(people: T[], now: Date, withinDays = 14, timeZone = DEFAULT_TIMEZONE) {
  return people
    .filter((p) => !p.archived && p.birthdayMonth && p.birthdayDay)
    .map((p) => ({ person: p, inDays: daysUntilBirthday(p.birthdayMonth!, p.birthdayDay!, now, timeZone) }))
    .filter((x) => x.inDays <= withinDays)
    .sort((a, b) => a.inDays - b.inDays);
}
