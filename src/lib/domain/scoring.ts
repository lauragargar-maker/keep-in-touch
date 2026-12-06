import { daysBetween, formatRelativeDays, DEFAULT_TIMEZONE } from "./dates";
import {
  type Cadences,
  type ContactStatus,
  type Importance,
  type Relevance,
  type UpdateStatus,
  type UpdateType,
  DEFAULT_CADENCES,
} from "./types";

/** Peso de cada nivel de relevancia en la puntuación. */
export const RELEVANCE_WEIGHT: Record<Relevance, number> = { 1: 1, 2: 1.5, 3: 2, 4: 3, 5: 4 };

/** Tope del ratio días/cadencia: alguien olvidado durante años no debe dominar a todos los demás. */
export const MAX_RATIO = 3;
/** A partir de este ratio la persona empieza a puntuar por tiempo ("pronto"). */
export const SOON_RATIO = 0.8;
/** Ventana (días) en la que una novedad suma puntuación y en la que se muestran las sugeridas. */
export const UPDATE_WINDOW_DAYS = 45;
/** Tamaño del top de recomendaciones (además de las obligatorias). */
export const DEFAULT_TOP_N = 7;

export interface ScoringPerson {
  id: string;
  name: string;
  relevance: Relevance;
  cadenceDays: number | null;
  approxLastContact: Date | null;
  createdAt: Date;
  snoozedUntil: Date | null;
  archived: boolean;
  /** Fecha de la interacción más reciente que cuenta como contacto. */
  lastInteractionAt: Date | null;
}

export interface ScoringUpdate {
  id: string;
  personId: string;
  date: Date;
  type: UpdateType;
  title: string;
  importance: Importance;
  status: UpdateStatus;
}

export type Reason =
  | { kind: "tiempo"; text: string; days: number; cadence: number }
  | { kind: "nunca"; text: string }
  | { kind: "novedad"; text: string; updateId: string; importance: Importance };

export interface Evaluation {
  personId: string;
  relevance: Relevance;
  excluded: boolean;
  lastContact: Date;
  /** true si nunca se ha registrado contacto ni fecha aproximada. */
  neverContacted: boolean;
  daysSince: number;
  cadence: number;
  ratio: number;
  status: ContactStatus;
  timeScore: number;
  updateScore: number;
  score: number;
  reasons: Reason[];
  /** Debe aparecer en el dashboard aunque no entre en el top (regla dura). */
  mustShow: boolean;
}

export interface ScoringOptions {
  now: Date;
  cadences?: Cadences;
  timeZone?: string;
}

export function cadenceFor(person: Pick<ScoringPerson, "relevance" | "cadenceDays">, cadences: Cadences = DEFAULT_CADENCES): number {
  const c = person.cadenceDays ?? cadences[person.relevance];
  return Math.max(1, c);
}

/** Último contacto = max(interacciones que cuentan, fecha aproximada); si no hay ninguna, la fecha de alta. */
export function computeLastContact(person: Pick<ScoringPerson, "lastInteractionAt" | "approxLastContact" | "createdAt">): {
  date: Date;
  never: boolean;
} {
  const candidates = [person.lastInteractionAt, person.approxLastContact].filter((d): d is Date => d != null);
  if (candidates.length === 0) return { date: person.createdAt, never: true };
  return { date: new Date(Math.max(...candidates.map((d) => d.getTime()))), never: false };
}

export function statusForRatio(ratio: number): ContactStatus {
  if (ratio < SOON_RATIO) return "al_dia";
  if (ratio < 1) return "pronto";
  if (ratio < 2) return "vencido";
  return "muy_vencido";
}

/** Novedad que cuenta para la puntuación: activa y dentro de la ventana. */
export function isScoringUpdate(u: ScoringUpdate, now: Date, timeZone = DEFAULT_TIMEZONE): boolean {
  const age = daysBetween(u.date, now, timeZone);
  return u.status === "activa" && age >= 0 && age <= UPDATE_WINDOW_DAYS;
}

/** Novedad sugerida visible (no caducada). */
export function isVisibleSuggestion(u: ScoringUpdate, now: Date, timeZone = DEFAULT_TIMEZONE): boolean {
  return u.status === "sugerida" && daysBetween(u.date, now, timeZone) <= UPDATE_WINDOW_DAYS;
}

export function evaluatePerson(person: ScoringPerson, updates: ScoringUpdate[], opts: ScoringOptions): Evaluation {
  const tz = opts.timeZone ?? DEFAULT_TIMEZONE;
  const cadence = cadenceFor(person, opts.cadences);
  const last = computeLastContact(person);
  const daysSince = Math.max(0, daysBetween(last.date, opts.now, tz));
  const ratio = Math.min(daysSince / cadence, MAX_RATIO);
  const weight = RELEVANCE_WEIGHT[person.relevance];
  const status = statusForRatio(daysSince / cadence);

  const timeScore = ratio >= SOON_RATIO ? weight * ratio : 0;

  const reasons: Reason[] = [];
  let updateScore = 0;
  let hasMajorUpdate = false;
  const active = updates
    .filter((u) => u.personId === person.id && isScoringUpdate(u, opts.now, tz))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  for (const u of active) {
    const age = daysBetween(u.date, opts.now, tz);
    const decay = 1 - age / UPDATE_WINDOW_DAYS;
    updateScore += u.importance * 2 * weight * decay;
    if (u.importance === 3) hasMajorUpdate = true;
    reasons.push({
      kind: "novedad",
      text: `Novedad: ${u.title} (${formatRelativeDays(age)})`,
      updateId: u.id,
      importance: u.importance,
    });
  }

  if (ratio >= SOON_RATIO) {
    if (last.never) {
      reasons.push({ kind: "nunca", text: `Nunca has registrado un contacto (objetivo: cada ${cadence} días)` });
    } else {
      reasons.push({
        kind: "tiempo",
        text: `Hace ${daysSince} días que no habláis (objetivo: cada ${cadence})`,
        days: daysSince,
        cadence,
      });
    }
  }

  const excluded =
    person.archived || (person.snoozedUntil != null && daysBetween(opts.now, person.snoozedUntil, tz) > 0);

  const score = timeScore + updateScore;
  const mustShow =
    !excluded && person.relevance >= 4 && (status === "vencido" || status === "muy_vencido" || hasMajorUpdate);

  return {
    personId: person.id,
    relevance: person.relevance,
    excluded,
    lastContact: last.date,
    neverContacted: last.never,
    daysSince,
    cadence,
    ratio,
    status,
    timeScore,
    updateScore,
    score,
    reasons,
    mustShow,
  };
}

/**
 * Selección de "Contacta esta semana":
 * todas las obligatorias (relevancia ≥ 4 vencidas o con novedad importante) ∪ top N del resto con score > 0.
 */
export function selectRecommendations(evaluations: Evaluation[], topN = DEFAULT_TOP_N): Evaluation[] {
  const candidates = evaluations.filter((e) => !e.excluded && e.score > 0);
  const byScore = (a: Evaluation, b: Evaluation) => b.score - a.score || b.relevance - a.relevance;
  const mandatory = candidates.filter((e) => e.mustShow);
  const rest = candidates.filter((e) => !e.mustShow).sort(byScore).slice(0, topN);
  return [...mandatory, ...rest].sort(byScore);
}

export interface HealthRow {
  relevance: Relevance;
  total: number;
  upToDate: number;
  percent: number;
}

/** % de personas al día (estado al_dia o pronto) por relevancia. Excluye archivadas. */
export function networkHealth(evaluations: Evaluation[], archivedIds: Set<string> = new Set()): HealthRow[] {
  const rows: HealthRow[] = [];
  for (const r of [5, 4, 3, 2, 1] as Relevance[]) {
    const group = evaluations.filter((e) => e.relevance === r && !archivedIds.has(e.personId));
    const upToDate = group.filter((e) => e.status === "al_dia" || e.status === "pronto").length;
    rows.push({ relevance: r, total: group.length, upToDate, percent: group.length ? Math.round((upToDate / group.length) * 100) : 100 });
  }
  return rows;
}
