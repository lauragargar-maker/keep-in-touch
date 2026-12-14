import { describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { ClaudeProvider, getAiProvider, RuleBasedProvider } from "@/lib/integrations/ai/provider";
import { createSessionToken, devLoginAllowed, isPublicPath, verifySessionToken } from "@/lib/auth/session";
import { checkIdentity } from "@/lib/auth/google";

function fakeClient(impl: { parse?: () => unknown; create?: () => unknown }) {
  return {
    beta: {
      messages: {
        parse: vi.fn(async () => (impl.parse ? impl.parse() : undefined)),
        create: vi.fn(async () => (impl.create ? impl.create() : undefined)),
      },
    },
  } as unknown as Anthropic;
}

describe("AI", () => {
  const ctx = { name: "Ana García", company: "Google", position: "PM", reasons: ["Hace 70 días que no habláis (objetivo: cada 30)"], lastContactText: "hace 2 meses" };

  it("without both keys it uses rules", () => {
    const prev = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    expect(getAiProvider(true).kind).toBe("reglas");
    process.env.ANTHROPIC_API_KEY = "test";
    expect(getAiProvider(false).kind).toBe("reglas");
    expect(getAiProvider(true).kind).toBe("claude");
    if (prev === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = prev;
  });

  it("rule-based draft uses the first name and the update", async () => {
    const r = new RuleBasedProvider();
    expect(await r.draftMessage(ctx)).toMatch(/^¡Hola Ana!.*Google/);
    expect(await r.draftMessage({ ...ctx, reasons: ["Novedad: Nuevo trabajo en Meta (hace 2 días)"] })).toContain('"Nuevo trabajo en Meta"');
  });

  it("Claude: uses structured output; relevant=false → null", async () => {
    const client = fakeClient({ parse: () => ({ stop_reason: "end_turn", parsed_output: { relevant: true, type: "hijo", title: "Ha sido madre", importance: 3 } }) });
    const p = new ClaudeProvider("claude-opus-5-5", new RuleBasedProvider(), client);
    expect(await p.classify("Os presento a Lucía")).toEqual({ type: "hijo", title: "Ha sido madre", importance: 3 });
    const call = (client.beta.messages.parse as ReturnType<typeof vi.fn>).mock.calls[0] as unknown as [Record<string, unknown>];
    expect(call[0]).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default" });

    const none = new ClaudeProvider("m", new RuleBasedProvider(), fakeClient({ parse: () => ({ stop_reason: "end_turn", parsed_output: { relevant: false, type: "otro", title: "", importance: 1 } }) }));
    expect(await none.classify("Te paso el informe")).toBeNull();
  });

  it("Claude: falls back to rules if the API fails or refuses", async () => {
    const failing = new ClaudeProvider("m", new RuleBasedProvider(), fakeClient({ parse: () => { throw new Error("boom"); }, create: () => { throw new Error("boom"); } }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await failing.classify("Nos casamos en junio"))?.type).toBe("boda");
    expect(await failing.draftMessage(ctx)).toMatch(/^¡Hola Ana!/);
    const refused = new ClaudeProvider("m", new RuleBasedProvider(), fakeClient({ create: () => ({ stop_reason: "refusal", content: [] }) }));
    expect(await refused.draftMessage(ctx)).toMatch(/^¡Hola Ana!/);
  });

  it("Claude: includes notes in the context only when they are passed", async () => {
    const client = fakeClient({ create: () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "¡Hola!" }] }) });
    const p = new ClaudeProvider("m", new RuleBasedProvider(), client);
    const create = client.beta.messages.create as unknown as ReturnType<typeof vi.fn>;
    const userContent = (i: number) => ((create.mock.calls[i] as unknown as [{ messages: { content: string }[] }])[0].messages[0].content);

    await p.draftMessage(ctx);
    expect(userContent(0)).not.toContain("Notas privadas");

    await p.draftMessage({ ...ctx, notes: "Dos hijos, Leo y Vera. Corre maratones." });
    expect(userContent(1)).toContain("Notas privadas de la usuaria sobre esta persona:\nDos hijos, Leo y Vera. Corre maratones.");

    await p.draftMessage({ ...ctx, notes: "x".repeat(5000) });
    expect(userContent(2)).toContain("x".repeat(2000));
    expect(userContent(2)).not.toContain("x".repeat(2001));
  });

  it("non-AI templates never use notes", async () => {
    const r = new RuleBasedProvider();
    expect(await r.draftMessage({ ...ctx, notes: "SECRETO" })).not.toContain("SECRETO");
  });

  it("Claude: returns the draft text", async () => {
    const p = new ClaudeProvider("m", new RuleBasedProvider(), fakeClient({ create: () => ({ stop_reason: "end_turn", content: [{ type: "text", text: " ¡Hola Ana! ¿Café? " }] }) }));
    expect(await p.draftMessage(ctx)).toBe("¡Hola Ana! ¿Café?");
  });
});

describe("session and access", () => {
  const secret = "s".repeat(32);
  it("token valid only for the owner", async () => {
    const t = await createSessionToken("yo@gmail.com", secret);
    expect(await verifySessionToken(t, secret, "YO@gmail.com")).toBe("yo@gmail.com");
    expect(await verifySessionToken(t, secret, "otra@gmail.com")).toBeNull();
    expect(await verifySessionToken(t, "otro-secreto".repeat(3), "yo@gmail.com")).toBeNull();
    expect(await verifySessionToken(undefined, secret, "yo@gmail.com")).toBeNull();
    expect(await verifySessionToken("basura", secret, "yo@gmail.com")).toBeNull();
  });
  it("expired token is rejected", async () => {
    const t = await createSessionToken("yo@gmail.com", secret, new Date("2020-01-01"));
    expect(await verifySessionToken(t, secret, "yo@gmail.com")).toBeNull();
  });
  it("development login impossible in production", () => {
    expect(devLoginAllowed({ NODE_ENV: "production", DEV_LOGIN: "1" })).toBe(false);
    expect(devLoginAllowed({ NODE_ENV: "development" })).toBe(false);
    expect(devLoginAllowed({ NODE_ENV: "development", DEV_LOGIN: "1" })).toBe(true);
  });
  it("Google identity: verified and on the allowlist", () => {
    expect(checkIdentity({ email: "Yo@gmail.com", email_verified: true }, "yo@gmail.com")).toEqual({ ok: true, email: "yo@gmail.com" });
    expect(checkIdentity({ email: "yo@gmail.com", email_verified: false }, "yo@gmail.com").ok).toBe(false);
    expect(checkIdentity({ email: "otra@gmail.com", email_verified: true }, "yo@gmail.com").ok).toBe(false);
    expect(checkIdentity(undefined, "yo@gmail.com").ok).toBe(false);
  });
  it("public routes", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/privacidad")).toBe(true);
    expect(isPublicPath("/api/cron/sync")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/personas/1")).toBe(false);
    expect(isPublicPath("/api/export")).toBe(false);
  });
});
