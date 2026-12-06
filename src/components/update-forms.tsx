"use client";

import { useActionState, useState, useTransition } from "react";
import { addUpdateAction, classifyTextAction } from "@/app/actions";
import { UPDATE_TYPES, UPDATE_TYPE_LABELS, type UpdateType } from "@/lib/domain/types";

interface Prefill {
  type: UpdateType;
  title: string;
  importance: number;
  detail: string;
}

function UpdateFields({ personId, prefill, source, onDone }: { personId: string; prefill?: Prefill; source: "manual" | "linkedin_paste"; onDone?: () => void }) {
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof addUpdateAction>>, fd: FormData) => {
    const r = await addUpdateAction(prev, fd);
    if (r?.ok) onDone?.();
    return r;
  }, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="source" value={source} />
      {state?.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-emerald-700">✓ {state.ok}</p>}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor={`type-${source}`}>
            Tipo
          </label>
          <select id={`type-${source}`} name="type" defaultValue={prefill?.type ?? "otro"} className="input" key={prefill?.type}>
            {UPDATE_TYPES.map((t) => (
              <option key={t} value={t}>
                {UPDATE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`imp-${source}`}>
            Importancia
          </label>
          <select id={`imp-${source}`} name="importance" defaultValue={prefill?.importance ?? 2} className="input" key={`i${prefill?.importance}`}>
            <option value={3}>Alta</option>
            <option value={2}>Media</option>
            <option value={1}>Baja</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`title-${source}`}>
          Título
        </label>
        <input id={`title-${source}`} name="title" required defaultValue={prefill?.title} key={prefill?.title} className="input" placeholder="Ej.: Nuevo trabajo en Google" />
      </div>
      <div>
        <label className="label" htmlFor={`detail-${source}`}>
          Detalle
        </label>
        <textarea id={`detail-${source}`} name="detail" defaultValue={prefill?.detail} key={prefill?.detail} className="input min-h-16" />
      </div>
      <div>
        <label className="label" htmlFor={`date-${source}`}>
          Fecha
        </label>
        <input id={`date-${source}`} type="date" name="date" className="input" />
      </div>
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Guardando…" : "Guardar novedad"}
      </button>
    </form>
  );
}

export function AddUpdateForm({ personId }: { personId: string }) {
  return (
    <details className="card p-3">
      <summary className="cursor-pointer text-sm font-medium">✨ Añadir novedad</summary>
      <div className="mt-3">
        <UpdateFields personId={personId} source="manual" />
      </div>
    </details>
  );
}

/** Pegar un post/notificación de LinkedIn → clasificador (reglas o IA) → formulario prellenado que se confirma. */
export function PasteLinkedinForm({ personId }: { personId: string }) {
  const [text, setText] = useState("");
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <details className="card p-3">
      <summary className="cursor-pointer text-sm font-medium">📋 Pegar texto de LinkedIn</summary>
      <div className="mt-3 space-y-3">
        <label className="label" htmlFor="paste">
          Pega aquí un post o notificación
        </label>
        <textarea id="paste" className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="«Estoy encantada de anunciar que empiezo un nuevo puesto como…»" />
        <button
          type="button"
          className="btn-secondary"
          disabled={pending || !text.trim()}
          onClick={() =>
            start(async () => {
              const r = await classifyTextAction(text);
              const detail = text.trim().slice(0, 500);
              if (r.result) {
                setPrefill({ ...r.result, detail });
                setMessage(`Detectado (${r.engine === "claude" ? "IA" : "reglas"}). Revisa y guarda:`);
              } else {
                setPrefill({ type: "otro", title: "", importance: 1, detail });
                setMessage("No he detectado una novedad clara. Complétala tú si quieres guardarla:");
              }
            })
          }
        >
          {pending ? "Analizando…" : "Analizar"}
        </button>
        {prefill && (
          <div className="space-y-2 border-t border-stone-100 pt-3">
            <p className="text-sm text-stone-600">{message}</p>
            <UpdateFields
              personId={personId}
              prefill={prefill}
              source="linkedin_paste"
              onDone={() => {
                setText("");
              }}
            />
          </div>
        )}
      </div>
    </details>
  );
}
