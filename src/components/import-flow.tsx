"use client";

import { useActionState, useState } from "react";
import { applyImportAction, previewImportAction, type PreviewState } from "@/app/actions";

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Subir", "Revisar", "Hecho"];
  return (
    <ol className="flex gap-2 text-sm" aria-label="Pasos">
      {steps.map((s, i) => (
        <li key={s} aria-current={current === i + 1 ? "step" : undefined} className={`rounded-full px-3 py-1 ${current === i + 1 ? "bg-indigo-600 text-white" : current > i + 1 ? "bg-indigo-100 text-indigo-800" : "bg-stone-100 text-stone-500"}`}>
          {i + 1} {s}
        </li>
      ))}
    </ol>
  );
}

export function LinkedinImport() {
  const [preview, previewAction, previewing] = useActionState<PreviewState, FormData>(previewImportAction, undefined);
  const [applied, applyAction, applying] = useActionState<PreviewState, FormData>(applyImportAction, undefined);
  const [selectedNew, setSelectedNew] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");

  if (applied?.result) {
    const r = applied.result;
    return (
      <div className="space-y-4">
        <Steps current={3} />
        <div className="card space-y-2 p-5" role="status">
          <p className="text-lg font-medium">✓ Importación completada</p>
          <ul className="text-sm text-stone-700">
            <li>{r.created} personas nuevas</li>
            <li>{r.updated} personas actualizadas</li>
            <li>{r.newsCreated} novedades creadas</li>
          </ul>
          {r.skipped.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-amber-800">{r.skipped.length} omitidas</summary>
              <ul className="mt-1 list-disc pl-5">
                {r.skipped.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex gap-2 pt-2">
            <a href="/" className="btn-primary">
              Ir a Hoy
            </a>
            <a href="/personas" className="btn-secondary">
              Ver personas
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (preview?.plan && preview.csv) {
    const { plan } = preview;
    const visibleNew = plan.newContacts.filter((n) => !filter || `${n.row.fullName} ${n.row.company}`.toLowerCase().includes(filter.toLowerCase()));
    const toggle = (i: number) =>
      setSelectedNew((s) => {
        const n = new Set(s);
        if (n.has(i)) n.delete(i);
        else n.add(i);
        return n;
      });
    return (
      <form action={applyAction} className="space-y-4">
        <Steps current={2} />
        <input type="hidden" name="csv" value={preview.csv} />

        <section className="card p-4">
          <h3 className="font-medium">💼 Cambios detectados ({plan.changes.length})</h3>
          <p className="mb-2 text-sm text-stone-600">Se actualizará su empresa/puesto y se creará una novedad.</p>
          {plan.changes.length === 0 ? (
            <p className="text-sm text-stone-500">Ninguno. (En el primer import solo se guarda la foto actual; los cambios se detectan en los siguientes.)</p>
          ) : (
            <ul className="space-y-1">
              {plan.changes.map((c) => (
                <li key={c.index}>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="accept" value={c.index} defaultChecked className="mt-1" />
                    <span>
                      <span className="font-medium">{c.personName}</span>: {c.change?.title}
                      <span className="block text-xs text-stone-500">{c.change?.detail}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        <details className="card p-4">
          <summary className="cursor-pointer font-medium">✓ Ya en tu lista, sin cambios ({plan.unchanged.length})</summary>
          <ul className="mt-2 columns-2 text-sm text-stone-600">
            {plan.unchanged.map((m) => (
              <li key={m.index}>{m.personName}</li>
            ))}
          </ul>
        </details>

        {plan.ambiguous.length > 0 && (
          <details className="card p-4">
            <summary className="cursor-pointer font-medium text-amber-800">⚠ Ambiguos ({plan.ambiguous.length}) — se omiten</summary>
            <p className="mt-1 text-sm text-stone-600">Hay varias personas con ese nombre. Añade su perfil de LinkedIn en la ficha correcta y vuelve a importar.</p>
            <ul className="mt-2 text-sm">
              {plan.ambiguous.map((a) => (
                <li key={a.index}>{a.row.fullName}</li>
              ))}
            </ul>
          </details>
        )}

        <section className="card space-y-3 p-4">
          <div>
            <h3 className="font-medium">➕ Contactos nuevos ({plan.newContacts.length})</h3>
            <p className="text-sm text-stone-600">Desmarcados por defecto: elige solo a tus ex-compañeros. Seleccionadas: {selectedNew.size}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-48 flex-1">
              <label className="label" htmlFor="filter">
                Filtrar
              </label>
              <input id="filter" className="input" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Nombre o empresa (p. ej. tu antigua empresa)" />
            </div>
            <button type="button" className="btn-secondary" onClick={() => setSelectedNew((s) => new Set([...s, ...visibleNew.map((n) => n.index)]))}>
              Marcar visibles
            </button>
            <button type="button" className="btn-ghost" onClick={() => setSelectedNew(new Set())}>
              Desmarcar todo
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto rounded-lg border border-stone-100">
            {visibleNew.map((n) => (
              <li key={n.index} className="border-b border-stone-100 px-3 py-1.5 last:border-0">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedNew.has(n.index)} onChange={() => toggle(n.index)} />
                  <span className="font-medium">{n.row.fullName}</span>
                  <span className="truncate text-stone-500">{[n.row.position, n.row.company].filter(Boolean).join(" · ")}</span>
                </label>
              </li>
            ))}
          </ul>
          {[...selectedNew].map((i) => (
            <input key={i} type="hidden" name="create" value={i} />
          ))}
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="label" htmlFor="newRelevance">
                Relevancia para las nuevas
              </label>
              <select id="newRelevance" name="newRelevance" defaultValue="2" className="input">
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="newTag">
                Etiqueta (opcional)
              </label>
              <input id="newTag" name="newTag" className="input" placeholder="Ex-Acme" />
            </div>
          </div>
        </section>

        <div className="flex gap-2">
          <button className="btn-primary" disabled={applying}>
            {applying ? "Importando…" : "Confirmar importación"}
          </button>
          <a href="/importar" className="btn-ghost">
            Cancelar
          </a>
        </div>
      </form>
    );
  }

  return (
    <form action={previewAction} className="space-y-4">
      <Steps current={1} />
      {preview?.error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {preview.error}
        </p>
      )}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
        <li>
          En LinkedIn: <strong>Yo → Configuración → Privacidad de datos → Obtener una copia de tus datos</strong> (
          <a className="text-indigo-700 underline" href="https://www.linkedin.com/mypreferences/d/download-my-data" target="_blank" rel="noreferrer noopener">
            enlace directo
          </a>
          ).
        </li>
        <li>Elige solo «Contactos» (Connections). LinkedIn te avisa por email en unos minutos.</li>
        <li>
          Descomprime el archivo y sube aquí <code>Connections.csv</code>.
        </li>
      </ol>
      <div>
        <label className="label" htmlFor="file">
          Archivo Connections.csv
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" required className="block text-sm" />
      </div>
      <button className="btn-primary" disabled={previewing}>
        {previewing ? "Analizando…" : "Analizar archivo"}
      </button>
    </form>
  );
}
