import { logContactAction, snoozeAction } from "@/app/actions";
import { CHANNELS, CHANNEL_LABELS } from "@/lib/domain/types";
import { toLocalDay } from "@/lib/domain/dates";

/** "Ya hablé" (I talked to them): collapsible form without JS (<details>). */
export function LogContact({ personId, label = "Ya hablé", primary = true }: { personId: string; label?: string; primary?: boolean }) {
  const today = toLocalDay(new Date(), process.env.APP_TIMEZONE || "Europe/Madrid");
  return (
    <details className="group relative">
      <summary className={primary ? "btn-primary" : "btn-secondary"}>✓ {label}</summary>
      <form action={logContactAction} className="card absolute left-0 z-20 mt-2 w-72 space-y-3 p-4 shadow-lg">
        <input type="hidden" name="personId" value={personId} />
        <div>
          <label className="label" htmlFor={`ch-${personId}`}>
            Canal
          </label>
          <select id={`ch-${personId}`} name="channel" className="input" defaultValue="mensaje">
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`dir-${personId}`}>
            ¿Quién inició?
          </label>
          <select id={`dir-${personId}`} name="direction" className="input" defaultValue="enviado">
            <option value="enviado">Yo</option>
            <option value="recibido">La otra persona</option>
            <option value="mutuo">Ambos / quedamos</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`d-${personId}`}>
            Fecha
          </label>
          <input id={`d-${personId}`} type="date" name="date" defaultValue={today} max={today} className="input" />
        </div>
        <div>
          <label className="label" htmlFor={`s-${personId}`}>
            Nota (opcional)
          </label>
          <input id={`s-${personId}`} name="summary" className="input" placeholder="De qué hablasteis" />
        </div>
        <button type="submit" className="btn-primary w-full">
          Guardar contacto
        </button>
      </form>
    </details>
  );
}

export function Snooze({ personId }: { personId: string }) {
  return (
    <details className="relative">
      <summary className="btn-secondary">⏸ Posponer</summary>
      <div className="card absolute left-0 z-20 mt-2 w-44 p-1 shadow-lg">
        {[
          [7, "1 semana"],
          [30, "1 mes"],
          [90, "3 meses"],
        ].map(([days, text]) => (
          <form key={days} action={snoozeAction}>
            <input type="hidden" name="id" value={personId} />
            <input type="hidden" name="days" value={days} />
            <button type="submit" className="btn-ghost w-full justify-start">
              {text}
            </button>
          </form>
        ))}
      </div>
    </details>
  );
}
