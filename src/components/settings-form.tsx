"use client";

import { useActionState } from "react";
import { saveSettingsAction } from "@/app/actions";
import type { Cadences } from "@/lib/domain/types";

export function SettingsForm(props: { cadences: Cadences; recipientThreshold: number; aiEnabled: boolean; aiUseNotes: boolean; aiKeyPresent: boolean; aiModel: string }) {
  const [state, action, pending] = useActionState(saveSettingsAction, undefined);
  return (
    <form action={action} className="card max-w-2xl space-y-5 p-5">
      {state?.error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ {state.ok}</p>}
      <fieldset>
        <legend className="font-semibold">Cada cuántos días quieres hablar con alguien</legend>
        <p className="mb-3 text-sm text-stone-600">Según su relevancia. Puedes ajustar personas concretas en su ficha.</p>
        <div className="grid grid-cols-5 gap-2">
          {([5, 4, 3, 2, 1] as const).map((r) => (
            <div key={r}>
              <label className="label" htmlFor={`cadence${r}`}>Relevancia {r}</label>
              <input id={`cadence${r}`} name={`cadence${r}`} type="number" min={1} max={3650} defaultValue={props.cadences[r]} className="input" required />
            </div>
          ))}
        </div>
      </fieldset>
      <div className="max-w-xs">
        <label className="label" htmlFor="recipientThreshold">Máx. destinatarios para que un email cuente como contacto</label>
        <input id="recipientThreshold" name="recipientThreshold" type="number" min={1} max={100} defaultValue={props.recipientThreshold} className="input" />
        <p className="mt-1 text-xs text-stone-500">Así los correos masivos o con muchos en copia no cuentan.</p>
      </div>
      <fieldset className="space-y-2">
        <legend className="font-semibold">Inteligencia artificial (opcional)</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="aiEnabled" defaultChecked={props.aiEnabled} disabled={!props.aiKeyPresent} />
          Usar Claude para detectar novedades y sugerir mensajes
        </label>
        <label className="flex items-center gap-2 pl-6 text-sm">
          <input type="checkbox" name="aiUseNotes" defaultChecked={props.aiUseNotes} disabled={!props.aiKeyPresent} />
          Permitir que use mis notas de cada persona al redactar borradores
        </label>
        {props.aiKeyPresent ? (
          <p className="text-xs text-stone-500">
            Modelo: <code>{props.aiModel}</code>. Se envían a Anthropic solo: el texto que pegas o el asunto+fragmento de emails recibidos (para clasificar), y nombre, empresa, puesto y motivos (para borradores). Tus notas solo se envían si marcas la segunda casilla, y solo al pedir una idea de mensaje (máx. 2.000 caracteres); se le indica que no mencione temas delicados.
          </p>
        ) : (
          <p className="text-xs text-stone-500">Para activarla, añade ANTHROPIC_API_KEY a las variables de entorno. Sin ella se usan reglas y plantillas.</p>
        )}
      </fieldset>
      <button className="btn-primary" disabled={pending}>{pending ? "Guardando…" : "Guardar ajustes"}</button>
    </form>
  );
}
