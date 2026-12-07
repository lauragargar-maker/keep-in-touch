import { upcomingBirthdays } from "@/lib/domain/birthdays";
import { DEFAULT_TIMEZONE } from "@/lib/domain/dates";
import {
  evaluatePerson,
  isVisibleSuggestion,
  networkHealth,
  selectRecommendations,
  UPDATE_WINDOW_DAYS,
  type Evaluation,
  type ScoringPerson,
  type ScoringUpdate,
} from "@/lib/domain/scoring";
import { daysBetween } from "@/lib/domain/dates";
import { isRelevance, type Importance, type Relevance } from "@/lib/domain/types";
import type { DB } from "@/lib/db/client";
import { getSettings, listOpenUpdates, listPeople, type PersonRow } from "@/lib/db/repo";
import type { Update } from "@/lib/db/schema";

export function timeZone() {
  return process.env.APP_TIMEZONE || DEFAULT_TIMEZONE;
}

export function toScoringPerson(p: PersonRow): ScoringPerson {
  return {
    id: p.id,
    name: p.name,
    relevance: (isRelevance(p.relevance) ? p.relevance : 2) as Relevance,
    cadenceDays: p.cadenceDays,
    approxLastContact: p.approxLastContact,
    createdAt: p.createdAt,
    snoozedUntil: p.snoozedUntil,
    archived: p.archived,
    lastInteractionAt: p.lastInteractionAt,
  };
}

export function toScoringUpdate(u: Update): ScoringUpdate {
  return { id: u.id, personId: u.personId, date: u.date, type: u.type, title: u.title, importance: u.importance as Importance, status: u.status };
}

export interface EvaluatedPerson {
  person: PersonRow;
  evaluation: Evaluation;
}

/** Evaluates everyone (for the people list and the dashboard). */
export async function evaluateAll(db: DB, now: Date) {
  const [peopleRows, openUpdates, s] = await Promise.all([listPeople(db), listOpenUpdates(db), getSettings(db)]);
  const scoringUpdates = openUpdates.map(toScoringUpdate);
  const tz = timeZone();
  const evaluated: EvaluatedPerson[] = peopleRows.map((p) => ({
    person: p,
    evaluation: evaluatePerson(toScoringPerson(p), scoringUpdates, { now, cadences: s.cadences, timeZone: tz }),
  }));
  return { evaluated, openUpdates, settings: s };
}

export interface FeedItem {
  update: Update;
  person: PersonRow;
  ageDays: number;
}

export async function buildDashboard(db: DB, now: Date) {
  const tz = timeZone();
  const { evaluated, openUpdates, settings } = await evaluateAll(db, now);
  const byId = new Map(evaluated.map((e) => [e.person.id, e]));

  const selected = selectRecommendations(evaluated.map((e) => e.evaluation));
  const recommendations = selected.map((ev) => byId.get(ev.personId)!);

  const feed: FeedItem[] = openUpdates
    .filter((u) => {
      const p = byId.get(u.personId);
      if (!p || p.person.archived) return false;
      const age = daysBetween(u.date, now, tz);
      return u.status === "sugerida" ? isVisibleSuggestion(toScoringUpdate(u), now, tz) : age <= UPDATE_WINDOW_DAYS;
    })
    .map((u) => ({ update: u, person: byId.get(u.personId)!.person, ageDays: daysBetween(u.date, now, tz) }));

  const archivedIds = new Set(evaluated.filter((e) => e.person.archived).map((e) => e.person.id));
  const health = networkHealth(
    evaluated.map((e) => e.evaluation),
    archivedIds,
  );
  const birthdays = upcomingBirthdays(
    evaluated.map((e) => e.person),
    now,
    14,
    tz,
  );

  return {
    recommendations,
    feed,
    health,
    birthdays,
    totalPeople: evaluated.filter((e) => !e.person.archived).length,
    gmail: { connected: !!settings.gmailTokens, error: settings.gmailLastError, lastSyncedAt: settings.gmailLastSyncedAt },
    aiEnabled: aiAvailable(settings.aiEnabled),
  };
}

export function aiAvailable(aiEnabledSetting: boolean) {
  return aiEnabledSetting && !!process.env.ANTHROPIC_API_KEY;
}
