import type { Importance, UpdateType } from "./types";

export interface Classification {
  type: UpdateType;
  title: string;
  importance: Importance;
}

/** Whole word(s) with Unicode boundaries (JS \b doesn't recognize accented letters). */
function w(alternatives: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "iu");
}

interface Rule {
  type: UpdateType;
  importance: Importance;
  title: string;
  patterns: RegExp[];
}

/** Spanish/English rules. Order matters: the first match wins. */
const RULES: Rule[] = [
  {
    type: "hijo",
    importance: 3,
    title: "Ha tenido un bebé",
    patterns: [
      w(String.raw`beb[eé]|reci[eé]n nacid[oa]|ha nacido|naci[oó] (nuestr|mi)|nuestr[oa] hij[oa]|baja de (maternidad|paternidad)`),
      w(String.raw`baby (boy|girl)?|newborn|welcomed? (our|a) (son|daughter|baby)|parental leave|maternity leave|paternity leave`),
    ],
  },
  {
    type: "boda",
    importance: 3,
    title: "Se ha casado",
    patterns: [w(String.raw`me caso|nos casamos|nos hemos casado|boda|reci[eé]n casad[oa]s?`), w(String.raw`got married|just married|our wedding|engaged`)],
  },
  {
    type: "cambio_trabajo",
    importance: 3,
    title: "Nuevo trabajo",
    patterns: [
      w(String.raw`nuevo (trabajo|reto|empleo)|me incorporo|me uno a|empiezo (en|a trabajar)|nueva etapa profesional|[uú]ltimo d[ií]a en`),
      w(String.raw`new (job|role|position|chapter)|i'?m (happy|excited|thrilled) to (share|announce) (that )?i'?m starting|starting a new position|joined|joining|last day at`),
    ],
  },
  {
    type: "cambio_puesto",
    importance: 2,
    title: "Nuevo puesto / ascenso",
    patterns: [w(String.raw`ascen(so|dido|dida)|promocionad[oa]|nuevo puesto|nuevo rol`), w(String.raw`promoted|promotion`)],
  },
  {
    type: "mudanza",
    importance: 2,
    title: "Se ha mudado",
    patterns: [w(String.raw`nos mudamos|me mudo|me he mudado|nueva ciudad|nueva casa`), w(String.raw`moved to|moving to|relocat(ed|ing) to`)],
  },
  {
    type: "logro",
    importance: 1,
    title: "Logro / reconocimiento",
    patterns: [
      w(String.raw`premio|galard[oó]n|certificaci[oó]n|he publicado|mi libro|charla|ponencia|graduad[oa]`),
      w(String.raw`award|certified|certification|published|my book|keynote|graduated|launched`),
    ],
  },
];

/** Rule-based classifier. Returns null if nothing relevant is detected. */
export function classifyByRules(text: string): Classification | null {
  const t = text.trim();
  if (!t) return null;
  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(t))) {
      return { type: rule.type, importance: rule.importance, title: rule.title };
    }
  }
  return null;
}
