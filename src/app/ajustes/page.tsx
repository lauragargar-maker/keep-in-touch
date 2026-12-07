import { disconnectGmailAction } from "@/app/actions";
import { SettingsForm } from "@/components/settings-form";
import { requireOwner } from "@/lib/auth/require-owner";
import { getDb } from "@/lib/db/client";
import { getSettings } from "@/lib/db/repo";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AjustesPage() {
  await requireOwner();
  const s = await getSettings(await getDb());
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Ajustes</h1>
      <SettingsForm cadences={s.cadences} recipientThreshold={s.recipientThreshold} aiEnabled={s.aiEnabled} aiUseNotes={s.aiUseNotes} aiKeyPresent={!!process.env.ANTHROPIC_API_KEY} aiModel={env.aiModel()} />

      <section className="card max-w-2xl space-y-3 p-5" aria-labelledby="gmail">
        <h2 id="gmail" className="font-semibold">
          Gmail
        </h2>
        {s.gmailTokens ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Conectado como <strong>{s.gmailAccount}</strong>
            </span>
            <a href="/api/auth/gmail" className="btn-secondary">
              Reconectar
            </a>
            <form action={disconnectGmailAction}>
              <button className="btn-danger">Desconectar</button>
            </form>
          </div>
        ) : env.googleConfigured() ? (
          <a href="/api/auth/gmail" className="btn-primary">
            Conectar Gmail
          </a>
        ) : (
          <p className="text-sm text-stone-600">No configurado en este despliegue.</p>
        )}
      </section>

      <section className="card max-w-2xl space-y-2 p-5" aria-labelledby="data">
        <h2 id="data" className="font-semibold">
          Tus datos
        </h2>
        <p className="text-sm text-stone-600">Descarga una copia completa (personas, contactos, novedades) en JSON.</p>
        <a href="/api/export" className="btn-secondary">
          ⬇ Exportar todo (JSON)
        </a>
      </section>
    </div>
  );
}
