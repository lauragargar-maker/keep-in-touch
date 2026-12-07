import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { classifyByRules, type Classification } from "@/lib/domain/classifier";
import { UPDATE_TYPES } from "@/lib/domain/types";

export interface DraftContext {
  name: string;
  company: string | null;
  position: string | null;
  reasons: string[];
  lastContactText: string;
  /** Notas privadas de la usuaria; solo se rellenan si ha dado permiso en Ajustes. */
  notes?: string;
}

export interface AiProvider {
  readonly kind: "reglas" | "claude";
  classify(text: string): Promise<Classification | null>;
  draftMessage(ctx: DraftContext): Promise<string>;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Siempre disponible, sin coste ni envío de datos a terceros. */
export class RuleBasedProvider implements AiProvider {
  readonly kind = "reglas" as const;
  async classify(text: string) {
    return classifyByRules(text);
  }
  async draftMessage(ctx: DraftContext) {
    const n = firstName(ctx.name);
    const novedad = ctx.reasons.find((r) => r.startsWith("Novedad:"));
    if (novedad) {
      const what = novedad.replace(/^Novedad:\s*/, "").replace(/\s*\(.*\)$/, "");
      return `¡Hola ${n}! Me he enterado de lo de "${what}" y me he acordado de ti. ¡Enhorabuena! ¿Cómo lo estás viviendo? A ver si nos tomamos un café pronto y me cuentas.`;
    }
    return `¡Hola ${n}! Hace tiempo que no hablamos y me he acordado de ti. ¿Qué tal todo${ctx.company ? ` por ${ctx.company}` : ""}? Me encantaría ponernos al día, ¿te apetece un café o una llamada en las próximas semanas?`;
  }
}

const ClassificationSchema = z.object({
  relevant: z.boolean().describe("true si el texto describe una novedad personal o profesional relevante de la persona"),
  type: z.enum(UPDATE_TYPES),
  title: z.string().describe("Título breve en español, máx. 60 caracteres"),
  importance: z.number().int().min(1).max(3).describe("3 = vital (trabajo nuevo, hijo, boda); 2 = notable; 1 = menor"),
});

const CLASSIFY_SYSTEM = `Clasificas novedades sobre ex-compañeros de trabajo de la usuaria, a partir de posts de LinkedIn o fragmentos de email.
Tipos: cambio_trabajo (nueva empresa), cambio_puesto (nuevo rol/ascenso en la misma empresa), hijo, boda, mudanza, logro, otro.
Si el texto no contiene una novedad sobre la vida o carrera de la persona (p. ej. un email de trabajo rutinario, publicidad), devuelve relevant=false.
No infieras información de salud ni otros datos sensibles: si aparecen, ignóralos.`;

const DRAFT_SYSTEM = `Redactas borradores breves (2–4 frases) para que la usuaria retome el contacto con un ex-compañero de trabajo.
Tono cercano, natural y en español de España, sin sonar a plantilla comercial. No inventes datos que no estén en el contexto.
Si recibes notas privadas de la usuaria sobre la persona, úsalas para personalizar el mensaje solo cuando encajen con naturalidad
(p. ej. preguntar por sus hijos o por una afición). Nunca menciones temas delicados (salud, duelos, problemas familiares,
económicos o laborales) aunque aparezcan en las notas, y no des a entender que la usuaria lleva notas sobre la persona.
Devuelve solo el texto del mensaje, sin saludo de firma ni comillas.`;

/** Límite de caracteres de notas enviadas a la IA. */
export const MAX_NOTES_CHARS = 2000;

export class ClaudeProvider implements AiProvider {
  readonly kind = "claude" as const;
  private client: Anthropic;
  constructor(
    private model: string,
    private fallback: AiProvider = new RuleBasedProvider(),
    client?: Anthropic,
  ) {
    this.client = client ?? new Anthropic();
  }

  async classify(text: string): Promise<Classification | null> {
    const trimmed = text.trim().slice(0, 4000);
    if (!trimmed) return null;
    try {
      const res = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(ClassificationSchema) },
        system: CLASSIFY_SYSTEM,
        messages: [{ role: "user", content: trimmed }],
      });
      if (res.stop_reason === "refusal" || !res.parsed_output) return this.fallback.classify(text);
      const out = res.parsed_output;
      if (!out.relevant) return null;
      return { type: out.type, title: out.title.slice(0, 80), importance: out.importance as 1 | 2 | 3 };
    } catch (e) {
      console.error("Clasificación con Claude falló; uso reglas", e);
      return this.fallback.classify(text);
    }
  }

  async draftMessage(ctx: DraftContext): Promise<string> {
    const context = [
      `Persona: ${ctx.name}`,
      ctx.position || ctx.company ? `Ahora: ${[ctx.position, ctx.company].filter(Boolean).join(" en ")}` : "",
      `Último contacto: ${ctx.lastContactText}`,
      `Motivos para escribir:\n- ${ctx.reasons.join("\n- ")}`,
      ctx.notes?.trim() ? `Notas privadas de la usuaria sobre esta persona:\n${ctx.notes.trim().slice(0, MAX_NOTES_CHARS)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const res = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: DRAFT_SYSTEM,
        messages: [{ role: "user", content: context }],
      });
      if (res.stop_reason === "refusal") return this.fallback.draftMessage(ctx);
      const text = res.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("")
        .trim();
      return text || this.fallback.draftMessage(ctx);
    } catch (e) {
      console.error("Borrador con Claude falló; uso plantilla", e);
      return this.fallback.draftMessage(ctx);
    }
  }
}

/** IA solo con doble llave: API key en el entorno + interruptor activado en Ajustes. */
export function getAiProvider(aiEnabled: boolean): AiProvider {
  if (aiEnabled && process.env.ANTHROPIC_API_KEY) return new ClaudeProvider(process.env.AI_MODEL || "claude-opus-5-5");
  return new RuleBasedProvider();
}
