import type { Direction } from "./types";

export const DEFAULT_RECIPIENT_THRESHOLD = 5;

export interface ContactSignal {
  source: "manual" | "gmail";
  direction: Direction;
  /** Total number of recipients (To + Cc) of the email. */
  recipients?: number;
  threshold?: number;
}

/**
 * Does this interaction count as "contact" that resets the cadence?
 * - Manual: always.
 * - Gmail sent: yes if the number of recipients ≤ threshold (no newsletters or mass emails).
 * - Gmail received: yes if it's direct (≤ threshold). Mass CCs don't count.
 */
export function countsAsContact(s: ContactSignal): boolean {
  if (s.source === "manual") return true;
  const threshold = s.threshold ?? DEFAULT_RECIPIENT_THRESHOLD;
  const recipients = s.recipients ?? 1;
  return recipients >= 1 && recipients <= threshold;
}

/** Does this interaction "handle" (close) earlier active updates? Only if you initiated it or it's manual. */
export function attendsUpdates(s: Pick<ContactSignal, "source" | "direction">): boolean {
  if (s.source === "manual") return true;
  return s.direction === "enviado";
}
