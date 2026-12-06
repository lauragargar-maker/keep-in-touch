"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { syncGmailAction } from "@/app/actions";

/** Repite la sincronización por lotes hasta terminar, mostrando el progreso. */
export function GmailSyncButton() {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setStatus("Sincronizando…");
    let created = 0;
    for (let i = 0; i < 100; i++) {
      const r = await syncGmailAction();
      created += r.created;
      if (r.error) {
        setStatus(`Error: ${r.error}`);
        break;
      }
      setStatus(`Sincronizando… lote ${r.batch}/${r.totalBatches} · ${created} interacciones nuevas`);
      if (r.done) {
        setStatus(`✓ Sincronizado: ${created} interacciones nuevas`);
        break;
      }
    }
    setRunning(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn-primary" onClick={run} disabled={running}>
        ↻ Sincronizar ahora
      </button>
      {status && (
        <span role="status" className="text-sm text-stone-600">
          {status}
        </span>
      )}
    </div>
  );
}
