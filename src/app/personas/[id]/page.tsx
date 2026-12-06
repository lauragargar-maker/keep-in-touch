import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveAction, deleteInteractionAction, deletePersonAction, saveNotesAction, setUpdateStatusAction, snoozeAction } from "@/app/actions";
import { LogContact, Snooze } from "@/components/contact-actions";
import { DraftButton } from "@/components/draft-button";
import { ConfirmButton } from "@/components/confirm-button";
import { Avatar, RelativeDate, RelevanceDots, StatusChip, Tag } from "@/components/ui";
import { AddUpdateForm, PasteLinkedinForm } from "@/components/update-forms";
import { requireOwner } from "@/lib/auth/require-owner";
import { daysBetween, toLocalDay } from "@/lib/domain/dates";
import { evaluatePerson } from "@/lib/domain/scoring";
import { CHANNEL_LABELS, UPDATE_TYPE_ICONS, UPDATE_TYPE_LABELS } from "@/lib/domain/types";
import { getDb } from "@/lib/db/client";
import { getPerson, getSettings } from "@/lib/db/repo";
import type { Interaction, Update } from "@/lib/db/schema";
import { timeZone, toScoringPerson, toScoringUpdate } from "@/lib/services/dashboard";

export const dynamic = "force-dynamic";

const CHANNEL_ICONS: Record<string, string> = { mensaje: "💬", email: "✉️", linkedin: "🔗", llamada: "📞", videollamada: "🎥", en_persona: "☕", otro: "•" };
const DIRECTION_TEXT = { enviado: "Tú →", recibido: "→ Tú", mutuo: "↔" } as const;

type TimelineItem = { kind: "interaction"; date: Date; item: Interaction } | { kind: "update"; date: Date; item: Update };

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const db = await getDb();
  const data = await getPerson(db, id).catch(() => null);
  if (!data) notFound();
  const { person: p } = data;
  const settings = await getSettings(db);
  const now = new Date();
  const tz = timeZone();
  const ev = evaluatePerson(toScoringPerson(p), data.updates.map(toScoringUpdate), { now, cadences: settings.cadences, timeZone: tz });

  const timeline: TimelineItem[] = [
    ...data.interactions.map((i) => ({ kind: "interaction" as const, date: i.date, item: i })),
    ...data.updates.filter((u) => u.status !== "descartada").map((u) => ({ kind: "update" as const, date: u.date, item: u })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const snoozed = p.snoozedUntil && p.snoozedUntil > now;

  return (
    <div className="space-y-6">
      <Link href="/personas" className="text-sm text-stone-600 hover:underline">
        ← Personas
      </Link>

      <header className="card flex flex-wrap items-start gap-4 p-5">
        <Avatar name={p.name} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">{p.name}</h1>
            <RelevanceDots value={p.relevance} />
            {p.archived ? <Tag>Archivada</Tag> : snoozed ? <Tag>⏸ Pospuesta hasta {toLocalDay(p.snoozedUntil!, tz)}</Tag> : <StatusChip status={ev.status} />}
          </div>
          <p className="text-stone-700">{[p.position, p.company, p.city].filter(Boolean).join(" · ") || "Sin datos de empresa"}</p>
          <p className="flex flex-wrap gap-x-3 text-sm text-stone-600">
            {p.linkedinUrl && (
              <a className="text-indigo-700 hover:underline" href={`https://${p.linkedinUrl}`} target="_blank" rel="noreferrer noopener">
                LinkedIn ↗
              </a>
            )}
            {p.emails.map((e) => (
              <a key={e} className="hover:underline" href={`mailto:${e}`}>
                {e}
              </a>
            ))}
          </p>
          <p className="text-sm text-stone-600">
            Último contacto: {ev.neverContacted ? "sin registrar" : <RelativeDate date={ev.lastContact} days={daysBetween(ev.lastContact, now, tz)} />} · objetivo cada {ev.cadence} días
          </p>
          {p.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {p.tags.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
            </div>
          )}
        </div>
        <Link href={`/personas/${p.id}/editar`} className="btn-secondary">
          ✎ Editar
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="hist">
          <h2 id="hist" className="section-title">
            Historial
          </h2>
          {timeline.length === 0 ? (
            <p className="card p-4 text-sm text-stone-500">Todavía no hay nada. Registra un contacto o añade una novedad.</p>
          ) : (
            <ol className="card divide-y divide-stone-100">
              {timeline.map((t) => (t.kind === "interaction" ? <InteractionRow key={t.item.id} i={t.item} now={now} tz={tz} /> : <UpdateRow key={t.item.id} u={t.item} now={now} tz={tz} />))}
            </ol>
          )}
        </section>

        <aside className="space-y-3">
          <h2 className="section-title">Acciones</h2>
          <div className="flex flex-wrap gap-2">
            <LogContact personId={p.id} label="Registrar contacto" />
            {!p.archived && (snoozed ? <UnSnooze id={p.id} /> : <Snooze personId={p.id} />)}
          </div>
          <div className="card p-3">
            <DraftButton personId={p.id} />
          </div>
          <AddUpdateForm personId={p.id} />
          <PasteLinkedinForm personId={p.id} />

          <form action={saveNotesAction} className="card space-y-2 p-3">
            <input type="hidden" name="id" value={p.id} />
            <label htmlFor="notes" className="text-sm font-medium">
              📝 Notas
            </label>
            <textarea id="notes" name="notes" defaultValue={p.notes} className="input min-h-28" placeholder="Hijos, aficiones, temas pendientes…" />
            <button className="btn-secondary">Guardar notas</button>
          </form>

          <div className="flex flex-wrap gap-2 pt-2">
            <form action={archiveAction}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="archived" value={p.archived ? "0" : "1"} />
              <button className="btn-ghost">{p.archived ? "Desarchivar" : "Archivar"}</button>
            </form>
            <form action={deletePersonAction}>
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton className="btn-danger" message={`¿Borrar a ${p.name} y todo su historial? No se puede deshacer.`}>
                Borrar
              </ConfirmButton>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}

function UnSnooze({ id }: { id: string }) {
  return (
    <form action={snoozeAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="days" value="0" />
      <button className="btn-secondary">▶ Reactivar</button>
    </form>
  );
}

function InteractionRow({ i, now, tz }: { i: Interaction; now: Date; tz: string }) {
  return (
    <li className="flex gap-3 px-4 py-3 text-sm">
      <span aria-hidden className="w-6 text-center">
        {CHANNEL_ICONS[i.channel] ?? "•"}
      </span>
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-medium">{CHANNEL_LABELS[i.channel]}</span> <span className="text-stone-500">{DIRECTION_TEXT[i.direction]}</span>
          {i.summary && <span className="text-stone-700"> — {i.summary}</span>}
        </p>
        <p className="text-xs text-stone-500">
          <RelativeDate date={i.date} days={daysBetween(i.date, now, tz)} />
          {i.source === "gmail" && " · desde Gmail"}
          {!i.countsAsContact && " · no cuenta (email masivo)"}
        </p>
      </div>
      {i.source === "manual" && (
        <form action={deleteInteractionAction}>
          <input type="hidden" name="id" value={i.id} />
          <input type="hidden" name="personId" value={i.personId} />
          <button className="btn-ghost text-xs" aria-label="Borrar este contacto">
            ✕
          </button>
        </form>
      )}
    </li>
  );
}

function UpdateRow({ u, now, tz }: { u: Update; now: Date; tz: string }) {
  const suggested = u.status === "sugerida";
  return (
    <li className={`flex gap-3 px-4 py-3 text-sm ${suggested ? "bg-indigo-50/60" : ""}`}>
      <span aria-hidden className="w-6 text-center">
        {UPDATE_TYPE_ICONS[u.type]}
      </span>
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-medium">{u.title}</span> <span className="text-stone-500">· {UPDATE_TYPE_LABELS[u.type]}</span>
        </p>
        {u.detail && <p className="text-stone-600">{u.detail}</p>}
        <p className="text-xs text-stone-500">
          {suggested && <span className="font-medium text-indigo-700">Sugerida · </span>}
          {u.status === "atendida" && "✓ Atendida · "}
          <RelativeDate date={u.date} days={daysBetween(u.date, now, tz)} />
        </p>
        {suggested && (
          <div className="mt-2 flex gap-2">
            {(["activa", "descartada"] as const).map((s) => (
              <form key={s} action={setUpdateStatusAction}>
                <input type="hidden" name="id" value={u.id} />
                <input type="hidden" name="personId" value={u.personId} />
                <input type="hidden" name="status" value={s} />
                <button className={s === "activa" ? "btn-secondary text-xs" : "btn-ghost text-xs"}>{s === "activa" ? "Confirmar" : "Descartar"}</button>
              </form>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
