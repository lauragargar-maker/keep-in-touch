import Link from "next/link";
import { congratulateAction, setUpdateStatusAction } from "@/app/actions";
import { LogContact, Snooze } from "@/components/contact-actions";
import { DraftButton } from "@/components/draft-button";
import { Avatar, EmptyState, RelativeDate, RelevanceDots, StatusChip } from "@/components/ui";
import { requireOwner } from "@/lib/auth/require-owner";
import { UPDATE_TYPE_ICONS } from "@/lib/domain/types";
import { getDb } from "@/lib/db/client";
import { buildDashboard, type FeedItem } from "@/lib/services/dashboard";

export const dynamic = "force-dynamic";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export default async function HoyPage() {
  await requireOwner();
  const d = await buildDashboard(await getDb(), new Date());
  const suggestions = d.feed.filter((f) => f.update.status === "sugerida").length;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold">Hola 👋</h1>
        <p className="mt-1 text-stone-600">
          {d.recommendations.length > 0
            ? `${plural(d.recommendations.length, "persona te espera", "personas te esperan")} esta semana`
            : "Nadie te espera esta semana"}
          {d.feed.length > 0 && ` · ${plural(d.feed.length, "novedad", "novedades")}`}
          {suggestions > 0 && ` (${plural(suggestions, "por confirmar", "por confirmar")})`}
        </p>
      </section>

      {d.gmail.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>⚠️ La sincronización con Gmail falló: {d.gmail.error}</span>
          <a href="/api/auth/gmail" className="btn-secondary ml-auto">
            Reconectar Gmail
          </a>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="recs">
          <h2 id="recs" className="section-title">
            Contacta esta semana
          </h2>
          {d.totalPeople === 0 ? (
            <EmptyState title="Aún no tienes a nadie">
              <p>
                Empieza <Link className="text-indigo-700 underline" href="/personas/nueva">añadiendo a una persona</Link> o{" "}
                <Link className="text-indigo-700 underline" href="/importar">importando tus contactos de LinkedIn</Link>.
              </p>
            </EmptyState>
          ) : d.recommendations.length === 0 ? (
            <EmptyState title="¡Todo al día! 🎉">
              <p>No hay nadie con quien te toque hablar. Echa un vistazo a <Link className="text-indigo-700 underline" href="/personas">tus personas</Link> si te apetece.</p>
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {d.recommendations.map(({ person, evaluation }) => (
                <li key={person.id} className="card p-4" data-testid="recommendation">
                  <div className="flex items-start gap-3">
                    <Avatar name={person.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Link href={`/personas/${person.id}`} className="font-semibold hover:underline">
                          {person.name}
                        </Link>
                        <RelevanceDots value={person.relevance} />
                        <StatusChip status={evaluation.status} />
                      </div>
                      {(person.position || person.company) && (
                        <p className="text-sm text-stone-600">{[person.position, person.company].filter(Boolean).join(" · ")}</p>
                      )}
                      <ul className="mt-2 space-y-0.5 text-sm text-stone-700">
                        {evaluation.reasons.map((r, i) => (
                          <li key={i}>• {r.text}</li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap items-start gap-2">
                        <LogContact personId={person.id} />
                        <Snooze personId={person.id} />
                        <DraftButton personId={person.id} />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-6">
          <section aria-labelledby="news">
            <h2 id="news" className="section-title">
              Novedades
            </h2>
            {d.feed.length === 0 ? (
              <p className="card p-4 text-sm text-stone-500">Sin novedades recientes.</p>
            ) : (
              <ul className="card divide-y divide-stone-100">
                {d.feed.map((f) => (
                  <FeedRow key={f.update.id} item={f} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="health">
            <h2 id="health" className="section-title">
              Salud de tu red
            </h2>
            <div className="card space-y-2 p-4">
              {d.health
                .filter((h) => h.total > 0)
                .map((h) => (
                  <div key={h.relevance} className="flex items-center gap-3 text-sm">
                    <RelevanceDots value={h.relevance} />
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100" aria-hidden>
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${h.percent}%` }} />
                    </div>
                    <span className="w-24 text-right text-stone-600">
                      {h.upToDate}/{h.total} al día
                    </span>
                  </div>
                ))}
              {d.health.every((h) => h.total === 0) && <p className="text-sm text-stone-500">Sin datos todavía.</p>}
            </div>
          </section>

          {d.birthdays.length > 0 && (
            <section aria-labelledby="bdays">
              <h2 id="bdays" className="section-title">
                🎂 Cumpleaños
              </h2>
              <ul className="card divide-y divide-stone-100">
                {d.birthdays.map(({ person, inDays }) => (
                  <li key={person.id} className="flex items-center justify-between px-4 py-2 text-sm">
                    <Link href={`/personas/${person.id}`} className="hover:underline">
                      {person.name}
                    </Link>
                    <span className="text-stone-600">{inDays === 0 ? "¡hoy!" : inDays === 1 ? "mañana" : `en ${inDays} días`}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function FeedRow({ item }: { item: FeedItem }) {
  const { update: u, person } = item;
  const suggested = u.status === "sugerida";
  return (
    <li className={`px-4 py-3 text-sm ${suggested ? "bg-indigo-50/50" : ""}`} data-testid="feed-item">
      <p>
        <span aria-hidden>{UPDATE_TYPE_ICONS[u.type]} </span>
        <Link href={`/personas/${person.id}`} className="font-medium hover:underline">
          {person.name}
        </Link>
        : {u.title}
      </p>
      <p className="text-xs text-stone-500">
        {suggested && <span className="font-medium text-indigo-700">Sugerida · </span>}
        <RelativeDate date={u.date} days={item.ageDays} />
      </p>
      <div className="mt-2 flex gap-2">
        {suggested ? (
          <form action={setUpdateStatusAction}>
            <input type="hidden" name="id" value={u.id} />
            <input type="hidden" name="personId" value={person.id} />
            <input type="hidden" name="status" value="activa" />
            <button className="btn-secondary text-xs">Confirmar</button>
          </form>
        ) : (
          <form action={congratulateAction}>
            <input type="hidden" name="id" value={u.id} />
            <input type="hidden" name="personId" value={person.id} />
            <input type="hidden" name="title" value={u.title} />
            <button className="btn-secondary text-xs" title="Registra que le has escrito">
              🎉 Ya le felicité
            </button>
          </form>
        )}
        <form action={setUpdateStatusAction}>
          <input type="hidden" name="id" value={u.id} />
          <input type="hidden" name="personId" value={person.id} />
          <input type="hidden" name="status" value="descartada" />
          <button className="btn-ghost text-xs" aria-label={`Descartar novedad de ${person.name}`}>
            Descartar
          </button>
        </form>
      </div>
    </li>
  );
}
