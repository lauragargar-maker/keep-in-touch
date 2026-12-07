import { daysBetween, formatRelativeDays } from "@/lib/domain/dates";
import type { DraftContext } from "@/lib/integrations/ai/provider";
import type { EvaluatedPerson } from "./dashboard";

/**
 * Context for the message draft. Private notes are only included if the AI writes the draft
 * and the user has explicitly allowed it in Settings.
 */
export function buildDraftContext(item: EvaluatedPerson, opts: { now: Date; timeZone: string; includeNotes: boolean }): DraftContext {
  const { person, evaluation } = item;
  const days = daysBetween(evaluation.lastContact, opts.now, opts.timeZone);
  return {
    name: person.name,
    company: person.company,
    position: person.position,
    reasons: evaluation.reasons.map((r) => r.text),
    lastContactText: evaluation.neverContacted ? "sin registrar" : formatRelativeDays(days),
    ...(opts.includeNotes && person.notes.trim() ? { notes: person.notes } : {}),
  };
}
