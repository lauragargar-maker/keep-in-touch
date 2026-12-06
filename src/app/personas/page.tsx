import Link from "next/link";
import { bulkEditAction } from "@/app/actions";
import { Avatar, EmptyState, RelativeDate, RelevanceDots, StatusChip, Tag } from "@/components/ui";
import { requireOwner } from "@/lib/auth/require-owner";
import { daysBetween } from "@/lib/domain/dates";
import { normalizeName } from "@/lib/domain/matching";
import { STATUS_LABELS, type ContactStatus } from "@/lib/domain/types";
import { getDb } from "@/lib/db/client";
import { evaluateAll, timeZone } from "@/lib/services/dashboard";

export const dynamic = "force-dynamic";

const STATUS_ORDER: Record<ContactStatus, number> = { muy_vencido: 0, vencido: 1, pronto: 2, al_dia: 3 };

export default async function PersonasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const q = normalizeName(sp.q ?? "");
  const rel = Number(sp.rel) || 0;
  const status = (sp.estado ?? "") as ContactStatus | "";
  const tag = sp.tag ?? "";
  const showArchived = sp.archivadas === "1";

  const now = new Date();
  const { evaluated } = await evaluateAll(await getDb(), now);
  const allTags = [...new Set(evaluated.flatMap((e) => e.person.tags))].sort();

  const rows = evaluated
    .filter(({ person: p, evaluation: e }) => {
      if (p.archived !== showArchived) return false;
      if (rel && p.relevance !== rel) return false;
      if (status && e.status !== status) return false;
      if (tag && !p.tags.includes(tag)) return false;
      if (q) {
        const hay = normalizeName([p.name, p.company, p.position, p.city, ...p.tags, ...p.emails].filter(Boolean).join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => STATUS_ORDER[a.evaluation.status] - STATUS_ORDER[b.evaluation.status] || b.person.relevance - a.person.relevance || a.person.name.localeCompare(b.person.name));

  const tz = timeZone();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Personas</h1>
        <div className="flex gap-2">
          <a href="/api/export" className="btn-secondary">
            ⬇ Exportar
          </a>
          <Link href="/personas/nueva" className="btn-primary">
            + Nueva persona
          </Link>
        </div>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-3 p-3" role="search">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="q">
            Buscar
          </label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Nombre, empresa, etiqueta…" />
        </div>
        <div>
          <label className="label" htmlFor="rel">
            Relevancia
          </label>
          <select id="rel" name="rel" defaultValue={sp.rel ?? ""} className="input">
            <option value="">Todas</option>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="estado">
            Estado
          </label>
          <select id="estado" name="estado" defaultValue={status} className="input">
            <option value="">Todos</option>
            {(Object.keys(STATUS_LABELS) as ContactStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {allTags.length > 0 && (
          <div>
            <label className="label" htmlFor="tag">
              Etiqueta
            </label>
            <select id="tag" name="tag" defaultValue={tag} className="input">
              <option value="">Todas</option>
              {allTags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        )}
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="archivadas" value="1" defaultChecked={showArchived} /> Archivadas
        </label>
        <button className="btn-secondary">Filtrar</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={evaluated.length ? "Nadie coincide con los filtros" : "Aún no tienes a nadie"}>
          {!evaluated.length && (
            <p>
              <Link className="text-indigo-700 underline" href="/personas/nueva">Añade a alguien</Link> o{" "}
              <Link className="text-indigo-700 underline" href="/importar">importa desde LinkedIn</Link>.
            </p>
          )}
        </EmptyState>
      ) : (
        <form action={bulkEditAction} className="space-y-3">
          <div className="card flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
            <span className="text-stone-600">Con las seleccionadas:</span>
            <label className="sr-only" htmlFor="bulk-rel">
              Relevancia
            </label>
            <select id="bulk-rel" name="relevance" className="input w-auto" defaultValue="">
              <option value="">Relevancia…</option>
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  Relevancia {r}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="bulk-tag">
              Añadir etiqueta
            </label>
            <input id="bulk-tag" name="tag" className="input w-44" placeholder="Añadir etiqueta" />
            <button className="btn-secondary">Aplicar</button>
            <span className="ml-auto text-stone-500">{rows.length} personas</span>
          </div>
          <ul className="card divide-y divide-stone-100">
            {rows.map(({ person: p, evaluation: e }) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2.5" data-testid="person-row">
                <input type="checkbox" name="ids" value={p.id} aria-label={`Seleccionar a ${p.name}`} />
                <Avatar name={p.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link href={`/personas/${p.id}`} className="font-medium hover:underline">
                    {p.name}
                  </Link>
                  <p className="truncate text-sm text-stone-600">{[p.position, p.company].filter(Boolean).join(" · ") || "—"}</p>
                  {p.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {p.tags.map((t) => (
                        <Tag key={t}>{t}</Tag>
                      ))}
                    </div>
                  )}
                </div>
                <div className="hidden w-24 sm:block">
                  <RelevanceDots value={p.relevance} />
                </div>
                <div className="hidden w-32 text-sm text-stone-600 md:block">
                  {e.neverContacted ? "Sin contacto" : <RelativeDate date={e.lastContact} days={daysBetween(e.lastContact, now, tz)} />}
                </div>
                <div className="w-28 text-right">{p.snoozedUntil && e.excluded && !p.archived ? <span className="text-xs text-stone-500">⏸ Pospuesta</span> : <StatusChip status={e.status} />}</div>
              </li>
            ))}
          </ul>
        </form>
      )}
    </div>
  );
}
