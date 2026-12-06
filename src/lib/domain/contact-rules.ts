import type { Direction } from "./types";

export const DEFAULT_RECIPIENT_THRESHOLD = 5;

export interface ContactSignal {
  source: "manual" | "gmail";
  direction: Direction;
  /** Nº total de destinatarios (To + Cc) del email. */
  recipients?: number;
  threshold?: number;
}

/**
 * ¿Esta interacción cuenta como "contacto" para reiniciar la cadencia?
 * - Manual: siempre.
 * - Gmail enviado: sí si nº de destinatarios ≤ umbral (no newsletters ni correos masivos).
 * - Gmail recibido: sí si es directo (≤ umbral). Los CC masivos no cuentan.
 */
export function countsAsContact(s: ContactSignal): boolean {
  if (s.source === "manual") return true;
  const threshold = s.threshold ?? DEFAULT_RECIPIENT_THRESHOLD;
  const recipients = s.recipients ?? 1;
  return recipients >= 1 && recipients <= threshold;
}

/** ¿Esta interacción "atiende" (cierra) las novedades activas anteriores? Solo si la iniciaste tú o es manual. */
export function attendsUpdates(s: Pick<ContactSignal, "source" | "direction">): boolean {
  if (s.source === "manual") return true;
  return s.direction === "enviado";
}
