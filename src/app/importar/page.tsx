import Link from "next/link";
import { GmailSyncButton } from "@/components/gmail-sync";
import { LinkedinImport } from "@/components/import-flow";
import { requireOwner } from "@/lib/auth/require-owner";
import { getDb } from "@/lib/db/client";
import { getSettings } from "@/lib/db/repo";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function ImportarPage() {
  await requireOwner();
  const s = await getSettings(await getDb());
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Importar</h1>

      <section aria-labelledby="li" className="space-y-3">
        <h2 id="li" className="text-lg font-semibold">
          LinkedIn
        </h2>
        <p className="text-sm text-stone-600">
          Sube el export oficial de tus contactos. Detectamos cambios de empresa o puesto comparando con el import anterior; impórtalo cada mes o dos.
        </p>
        <div className="card p-5">
          <LinkedinImport />
        </div>
      </section>

      <section aria-labelledby="gm" className="space-y-3">
        <h2 id="gm" className="text-lg font-semibold">
          Gmail
        </h2>
        <div className="card space-y-3 p-5">
          {!env.googleConfigured() ? (
            <p className="text-sm text-stone-600">Gmail no está configurado en este despliegue (faltan GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). Ver README.</p>
          ) : s.gmailTokens ? (
            <>
              <p className="text-sm text-stone-700">
                Conectado como <strong>{s.gmailAccount}</strong>.{" "}
                {s.gmailLastSyncedAt ? `Última sincronización: ${s.gmailLastSyncedAt.toLocaleString("es-ES", { timeZone: process.env.APP_TIMEZONE || "Europe/Madrid" })}.` : "Aún no se ha sincronizado."}
              </p>
              {s.gmailLastError && <p className="text-sm text-amber-800">⚠ Último error: {s.gmailLastError}</p>}
              <GmailSyncButton />
              <p className="text-xs text-stone-500">Se sincroniza solo una vez al día. Solo se leen remitente, destinatarios, fecha, asunto y un fragmento; nunca el cuerpo completo.</p>
            </>
          ) : (
            <>
              <p className="text-sm text-stone-700">Conecta Gmail para registrar automáticamente cuándo os escribisteis por última vez. Acceso de solo lectura.</p>
              <a href="/api/auth/gmail" className="btn-primary">
                Conectar Gmail
              </a>
            </>
          )}
          <p className="text-xs text-stone-500">
            Gestiona la conexión en <Link className="underline" href="/ajustes">Ajustes</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
