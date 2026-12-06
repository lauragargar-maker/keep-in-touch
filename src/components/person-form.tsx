"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

export interface PersonFormValues {
  id?: string;
  name?: string;
  emails?: string;
  linkedinUrl?: string;
  company?: string;
  position?: string;
  city?: string;
  relevance?: number;
  tags?: string;
  notes?: string;
  birthday?: string;
  cadenceDays?: number | null;
  approxLastContact?: string;
}

const RELEVANCE_HELP: Record<number, string> = {
  5: "Imprescindible · cada mes",
  4: "Muy importante · cada 2 meses",
  3: "Importante · cada 3 meses",
  2: "Conocida · cada 6 meses",
  1: "Ocasional · cada año",
};

export function PersonForm({
  action,
  values = {},
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values?: PersonFormValues;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const v = values;
  return (
    <form action={formAction} className="card max-w-2xl space-y-4 p-5">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      {state?.error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {state.error}
        </p>
      )}
      <div>
        <label className="label" htmlFor="name">
          Nombre *
        </label>
        <input id="name" name="name" required defaultValue={v.name} className="input" autoFocus={!v.id} />
      </div>
      <fieldset>
        <legend className="label">Relevancia</legend>
        <div className="grid gap-2 sm:grid-cols-5">
          {[5, 4, 3, 2, 1].map((r) => (
            <label key={r} className="flex cursor-pointer flex-col rounded-lg border border-stone-200 p-2 text-sm has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
              <span className="flex items-center gap-2">
                <input type="radio" name="relevance" value={r} defaultChecked={(v.relevance ?? 2) === r} />
                <span className="font-medium">{r}</span>
              </span>
              <span className="mt-1 text-xs text-stone-500">{RELEVANCE_HELP[r]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="company">
            Empresa
          </label>
          <input id="company" name="company" defaultValue={v.company} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="position">
            Puesto
          </label>
          <input id="position" name="position" defaultValue={v.position} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="emails">
            Email(s)
          </label>
          <input id="emails" name="emails" defaultValue={v.emails} className="input" placeholder="ana@empresa.com, ana@gmail.com" />
          <p className="mt-1 text-xs text-stone-500">Se usan para encontrar vuestros emails en Gmail.</p>
        </div>
        <div>
          <label className="label" htmlFor="linkedinUrl">
            Perfil de LinkedIn
          </label>
          <input id="linkedinUrl" name="linkedinUrl" defaultValue={v.linkedinUrl} className="input" placeholder="linkedin.com/in/…" />
        </div>
        <div>
          <label className="label" htmlFor="city">
            Ciudad
          </label>
          <input id="city" name="city" defaultValue={v.city} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="tags">
            Etiquetas
          </label>
          <input id="tags" name="tags" defaultValue={v.tags} className="input" placeholder="Ex-Acme, mentora" />
        </div>
        <div>
          <label className="label" htmlFor="birthday">
            Cumpleaños
          </label>
          <input id="birthday" name="birthday" defaultValue={v.birthday} className="input" placeholder="MM-DD o AAAA-MM-DD" pattern="(\d{4}-)?\d{2}-\d{2}" />
        </div>
        <div>
          <label className="label" htmlFor="approxLastContact">
            Último contacto (aprox.)
          </label>
          <input id="approxLastContact" name="approxLastContact" type="date" defaultValue={v.approxLastContact} className="input" />
          <p className="mt-1 text-xs text-stone-500">Si no lo indicas, contará desde hoy.</p>
        </div>
        <div>
          <label className="label" htmlFor="cadenceDays">
            Cadencia personalizada (días)
          </label>
          <input id="cadenceDays" name="cadenceDays" type="number" min={1} max={3650} defaultValue={v.cadenceDays ?? ""} className="input" placeholder="Según relevancia" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="notes">
          Notas
        </label>
        <textarea id="notes" name="notes" defaultValue={v.notes} className="input min-h-24" placeholder="Hijos, aficiones, temas pendientes…" />
      </div>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
