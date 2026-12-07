import { daysBetween, formatRelativeDays } from "@/lib/domain/dates";
import type { DraftContext } from "@/lib/integrations/ai/provider";
import type { EvaluatedPerson } from "./dashboard";

/**
 * Contexto para el borrador de mensaje. Las notas privadas solo se incluyen si el borrador lo redacta la IA
 * y la usuaria lo ha permitido expresamente en Ajustes.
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
