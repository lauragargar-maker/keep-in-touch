import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { getSettings } from "@/lib/db/repo";
import { env } from "@/lib/env";
import { getAiProvider } from "@/lib/integrations/ai/provider";
import { createGmailApi } from "@/lib/integrations/gmail/google-client";
import { runGmailSync } from "@/lib/integrations/gmail/sync";

export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = env.cronSecret();
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Vercel Cron (diario). Avanza la sincronización de Gmail hasta el presupuesto de tiempo. */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return new NextResponse("Unauthorized", { status: 401 });
  const db = await getDb();
  const api = await createGmailApi(db);
  if (!api) return NextResponse.json({ skipped: "gmail no conectado" });
  const s = await getSettings(db);
  try {
    const r = await runGmailSync(db, api, { ownerEmail: s.gmailAccount ?? env.ownerEmail(), timeBudgetMs: 45_000, classify: (t) => getAiProvider(s.aiEnabled).classify(t) });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "error" }, { status: 500 });
  }
}
