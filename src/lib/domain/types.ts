export type Relevance = 1 | 2 | 3 | 4 | 5;
export const RELEVANCES: Relevance[] = [5, 4, 3, 2, 1];

export type ContactStatus = "al_dia" | "pronto" | "vencido" | "muy_vencido";

export const CHANNELS = ["mensaje", "email", "linkedin", "llamada", "videollamada", "en_persona", "otro"] as const;
export type Channel = (typeof CHANNELS)[number];

export const DIRECTIONS = ["enviado", "recibido", "mutuo"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const UPDATE_TYPES = ["cambio_trabajo", "cambio_puesto", "hijo", "boda", "mudanza", "logro", "otro"] as const;
export type UpdateType = (typeof UPDATE_TYPES)[number];

export const UPDATE_STATUSES = ["sugerida", "activa", "atendida", "descartada"] as const;
export type UpdateStatus = (typeof UPDATE_STATUSES)[number];

export const UPDATE_SOURCES = ["linkedin_csv", "linkedin_paste", "gmail", "manual"] as const;
export type UpdateSource = (typeof UPDATE_SOURCES)[number];

export type Importance = 1 | 2 | 3;

export type Cadences = Record<Relevance, number>;

export const DEFAULT_CADENCES: Cadences = { 5: 30, 4: 60, 3: 90, 2: 180, 1: 365 };

export const CHANNEL_LABELS: Record<Channel, string> = {
  mensaje: "Mensaje",
  email: "Email",
  linkedin: "LinkedIn",
  llamada: "Llamada",
  videollamada: "Videollamada",
  en_persona: "En persona",
  otro: "Otro",
};

export const UPDATE_TYPE_LABELS: Record<UpdateType, string> = {
  cambio_trabajo: "Cambio de trabajo",
  cambio_puesto: "Cambio de puesto",
  hijo: "Hijo/a",
  boda: "Boda",
  mudanza: "Mudanza",
  logro: "Logro",
  otro: "Otro",
};

export const UPDATE_TYPE_ICONS: Record<UpdateType, string> = {
  cambio_trabajo: "💼",
  cambio_puesto: "📈",
  hijo: "👶",
  boda: "💍",
  mudanza: "🏠",
  logro: "🏆",
  otro: "✨",
};

export const STATUS_LABELS: Record<ContactStatus, string> = {
  al_dia: "Al día",
  pronto: "Pronto",
  vencido: "Toca escribir",
  muy_vencido: "Hace mucho",
};

export function isRelevance(n: number): n is Relevance {
  return Number.isInteger(n) && n >= 1 && n <= 5;
}
