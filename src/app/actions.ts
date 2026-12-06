"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth/require-owner";
import { addDays, daysBetween, formatRelativeDays, parseDay } from "@/lib/domain/dates";
import { CHANNELS, DIRECTIONS, UPDATE_TYPES, isRelevance, type Channel, type Direction, type Importance, type Relevance, type UpdateStatus, type UpdateType } from "@/lib/domain/types";
import { getDb } from "@/lib/db/client";
import {
  addInteraction,
  addUpdate,
  bulkUpdatePeople,
  createPerson,
  deleteInteraction,
  deletePerson,
  getSettings,
  saveSettings,
  setArchived,
  setSnooze,
  setUpdateStatus,
  updatePerson,
  ValidationError,
  type PersonInput,
} from "@/lib/db/repo";
import { getAiProvider } from "@/lib/integrations/ai/provider";
import { createGmailApi } from "@/lib/integrations/gmail/google-client";
import { runGmailSync } from "@/lib/integrations/gmail/sync";
import { LinkedinCsvError } from "@/lib/integrations/linkedin/csv";
import { evaluateAll, timeZone } from "@/lib/services/dashboard";
import { applyLinkedinImport, previewLinkedinImport, type ImportResult } from "@/lib/services/linkedin-import";
import { env } from "@/lib/env";
import type { ImportPlan } from "@/lib/integrations/linkedin/plan-import";
import type { Classification } from "@/lib/domain/classifier";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optInt = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
};

function refreshAll(personId?: string) {
  revalidatePath("/");
  revalidatePath("/personas");
  if (personId) revalidatePath(`/personas/${personId}`);
}

function parsePersonForm(fd: FormData): PersonInput {
  const relevance = Number(str(fd, "relevance") || 2);
  if (!isRelevance(relevance)) throw new ValidationError("Relevancia no válida");
  const birthday = str(fd, "birthday"); // "MM-DD" o "YYYY-MM-DD"
  let birthdayDay: number | null = null;
  let birthdayMonth: number | null = null;
  let birthdayYear: number | null = null;
  if (birthday) {
    const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(birthday);
    if (!m) throw new ValidationError("Cumpleaños con formato AAAA-MM-DD o MM-DD");
    birthdayYear = m[1] ? Number(m[1]) : null;
    birthdayMonth = Number(m[2]);
    birthdayDay = Number(m[3]);
    if (birthdayMonth < 1 || birthdayMonth > 12 || birthdayDay < 1 || birthdayDay > 31) throw new ValidationError("Fecha de cumpleaños no válida");
  }
  const approx = str(fd, "approxLastContact");
  return {
    name: str(fd, "name"),
    emails: str(fd, "emails").split(/[\s,;]+/).filter(Boolean),
    linkedinUrl: str(fd, "linkedinUrl") || null,
    company: str(fd, "company") || null,
    position: str(fd, "position") || null,
    city: str(fd, "city") || null,
    relevance,
    tags: str(fd, "tags").split(",").map((t) => t.trim()).filter(Boolean),
    notes: String(fd.get("notes") ?? ""),
    birthdayDay,
    birthdayMonth,
    birthdayYear,
    cadenceDays: optInt(fd, "cadenceDays"),
    approxLastContact: approx ? parseDay(approx) : null,
  };
}

// ───────────────────────────── Personas ─────────────────────────────

export async function createPersonAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  let id: string;
  try {
    const p = await createPerson(await getDb(), parsePersonForm(fd));
    id = p.id;
  } catch (e) {
    if (e instanceof ValidationError) return { error: e.message };
    throw e;
  }
  refreshAll();
  redirect(`/personas/${id}`);
}

export async function updatePersonAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const id = str(fd, "id");
  try {
    await updatePerson(await getDb(), id, parsePersonForm(fd));
  } catch (e) {
    if (e instanceof ValidationError) return { error: e.message };
    throw e;
  }
  refreshAll(id);
  redirect(`/personas/${id}`);
}

export async function saveNotesAction(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  await updatePerson(await getDb(), id, { notes: String(fd.get("notes") ?? "") });
  refreshAll(id);
}

export async function deletePersonAction(fd: FormData) {
  await requireOwner();
  await deletePerson(await getDb(), str(fd, "id"));
  refreshAll();
  redirect("/personas");
}

export async function snoozeAction(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const days = Number(str(fd, "days"));
  await setSnooze(await getDb(), id, days > 0 ? addDays(new Date(), days) : null);
  refreshAll(id);
}

export async function archiveAction(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  await setArchived(await getDb(), id, str(fd, "archived") === "1");
  refreshAll(id);
}

export async function bulkEditAction(fd: FormData) {
  await requireOwner();
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  const rel = Number(str(fd, "relevance"));
  await bulkUpdatePeople(await getDb(), ids, { relevance: isRelevance(rel) ? (rel as Relevance) : undefined, addTag: str(fd, "tag") || undefined });
  refreshAll();
}

// ─────────────────────────── Interacciones ──────────────────────────

export async function logContactAction(fd: FormData) {
  await requireOwner();
  const personId = str(fd, "personId");
  const channel = (CHANNELS as readonly string[]).includes(str(fd, "channel")) ? (str(fd, "channel") as Channel) : "mensaje";
  const direction = (DIRECTIONS as readonly string[]).includes(str(fd, "direction")) ? (str(fd, "direction") as Direction) : "enviado";
  const day = str(fd, "date");
  const date = (day && parseDay(day)) || new Date();
  const db = await getDb();
  const s = await getSettings(db);
  await addInteraction(db, { personId, date, channel, direction, summary: str(fd, "summary"), source: "manual" }, { recipientThreshold: s.recipientThreshold });
  refreshAll(personId);
}

export async function deleteInteractionAction(fd: FormData) {
  await requireOwner();
  await deleteInteraction(await getDb(), str(fd, "id"));
  refreshAll(str(fd, "personId"));
}

// ───────────────────────────── Novedades ────────────────────────────

export async function addUpdateAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const personId = str(fd, "personId");
  const type = (UPDATE_TYPES as readonly string[]).includes(str(fd, "type")) ? (str(fd, "type") as UpdateType) : "otro";
  const importance = Math.min(3, Math.max(1, Number(str(fd, "importance") || 2))) as Importance;
  const day = str(fd, "date");
  try {
    await addUpdate(await getDb(), {
      personId,
      date: (day && parseDay(day)) || new Date(),
      type,
      title: str(fd, "title"),
      detail: str(fd, "detail"),
      importance,
      source: str(fd, "source") === "linkedin_paste" ? "linkedin_paste" : "manual",
      status: "activa",
    });
  } catch (e) {
    if (e instanceof ValidationError) return { error: e.message };
    throw e;
  }
  refreshAll(personId);
  return { ok: "Novedad guardada" };
}

export async function setUpdateStatusAction(fd: FormData) {
  await requireOwner();
  const status = str(fd, "status") as UpdateStatus;
  if (!["activa", "descartada", "atendida"].includes(status)) return;
  await setUpdateStatus(await getDb(), str(fd, "id"), status);
  refreshAll(str(fd, "personId") || undefined);
}

/** Felicitar = registrar un mensaje enviado (atiende la novedad). */
export async function congratulateAction(fd: FormData) {
  await requireOwner();
  const personId = str(fd, "personId");
  const db = await getDb();
  await addInteraction(db, { personId, date: new Date(), channel: (CHANNELS as readonly string[]).includes(str(fd, "channel")) ? (str(fd, "channel") as Channel) : "mensaje", direction: "enviado", summary: `Felicitación: ${str(fd, "title")}`, source: "manual" });
  await setUpdateStatus(db, str(fd, "id"), "atendida");
  refreshAll(personId);
}

export async function classifyTextAction(text: string): Promise<{ result: Classification | null; engine: string }> {
  await requireOwner();
  const s = await getSettings(await getDb());
  const ai = getAiProvider(s.aiEnabled);
  return { result: await ai.classify(text.slice(0, 8000)), engine: ai.kind };
}

export async function draftMessageAction(personId: string): Promise<{ text: string; engine: string }> {
  await requireOwner();
  const db = await getDb();
  const now = new Date();
  const { evaluated, settings } = await evaluateAll(db, now);
  const item = evaluated.find((e) => e.person.id === personId);
  if (!item) return { text: "", engine: "reglas" };
  const ai = getAiProvider(settings.aiEnabled);
  const days = daysBetween(item.evaluation.lastContact, now, timeZone());
  const text = await ai.draftMessage({
    name: item.person.name,
    company: item.person.company,
    position: item.person.position,
    reasons: item.evaluation.reasons.map((r) => r.text),
    lastContactText: item.evaluation.neverContacted ? "sin registrar" : formatRelativeDays(days),
  });
  return { text, engine: ai.kind };
}

// ───────────────────────────── LinkedIn ─────────────────────────────

export type PreviewState = { error?: string; csv?: string; plan?: ImportPlan; result?: ImportResult } | undefined;

export async function previewImportAction(_prev: PreviewState, fd: FormData): Promise<PreviewState> {
  await requireOwner();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elige el archivo Connections.csv" };
  if (file.size > 4_000_000) return { error: "El archivo es demasiado grande (máx. 4 MB)" };
  const csv = await file.text();
  try {
    const { plan } = await previewLinkedinImport(await getDb(), csv);
    return { csv, plan };
  } catch (e) {
    if (e instanceof LinkedinCsvError) return { error: e.message };
    throw e;
  }
}

export async function applyImportAction(_prev: PreviewState, fd: FormData): Promise<PreviewState> {
  await requireOwner();
  const csv = String(fd.get("csv") ?? "");
  const rel = Number(str(fd, "newRelevance") || 2);
  const result = await applyLinkedinImport(await getDb(), csv, {
    acceptChanges: fd.getAll("accept").map(Number),
    createNew: fd.getAll("create").map(Number),
    newRelevance: isRelevance(rel) ? rel : 2,
    newTag: str(fd, "newTag") || undefined,
  });
  refreshAll();
  return { result };
}

// ───────────────────────────── Ajustes ──────────────────────────────

export async function saveSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner();
  const cadences = {} as Record<Relevance, number>;
  for (const r of [1, 2, 3, 4, 5] as Relevance[]) {
    const v = Number(str(fd, `cadence${r}`));
    if (!Number.isInteger(v) || v < 1 || v > 3650) return { error: `Cadencia de relevancia ${r} no válida (1–3650 días)` };
    cadences[r] = v;
  }
  const threshold = Number(str(fd, "recipientThreshold"));
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) return { error: "Umbral de destinatarios no válido (1–100)" };
  await saveSettings(await getDb(), { cadences, recipientThreshold: threshold, aiEnabled: fd.get("aiEnabled") === "on" });
  refreshAll();
  revalidatePath("/ajustes");
  return { ok: "Ajustes guardados" };
}

export async function disconnectGmailAction() {
  await requireOwner();
  await saveSettings(await getDb(), { gmailTokens: null, gmailAccount: null, gmailCursor: null, gmailLastError: null });
  revalidatePath("/ajustes");
  revalidatePath("/");
}

export async function syncGmailAction(): Promise<{ done: boolean; error?: string; batch: number; totalBatches: number; created: number }> {
  await requireOwner();
  const db = await getDb();
  const api = await createGmailApi(db);
  if (!api) return { done: true, error: "Gmail no está conectado", batch: 0, totalBatches: 0, created: 0 };
  const s = await getSettings(db);
  try {
    const r = await runGmailSync(db, api, {
      ownerEmail: s.gmailAccount ?? env.ownerEmail(),
      timeBudgetMs: 20_000,
      classify: (t) => getAiProvider(s.aiEnabled).classify(t),
    });
    if (r.done) refreshAll();
    return { done: r.done, batch: r.progress.batch, totalBatches: r.progress.totalBatches, created: r.interactionsCreated };
  } catch (e) {
    return { done: true, error: e instanceof Error ? e.message : "Error desconocido", batch: 0, totalBatches: 0, created: 0 };
  }
}
