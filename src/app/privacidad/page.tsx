import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidad · En contacto" };

/** Public privacy policy page (required by Google to publish the OAuth app). */
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 py-8 text-stone-700">
      <h1 className="text-2xl font-semibold text-stone-900">Política de privacidad</h1>
      <p>
        «En contacto» es una aplicación personal y privada: solo puede usarla su propietaria. Sirve para recordar a qué
        ex-compañeros de trabajo escribir y registrar cuándo se habló con ellos.
      </p>

      <h2 className="pt-2 text-lg font-semibold text-stone-900">Qué datos usa</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>De tu cuenta de Google: tu email y nombre, solo para identificarte al iniciar sesión.</li>
        <li>
          De Gmail (permiso de solo lectura): remitente, destinatarios, fecha, asunto y un fragmento breve de los correos
          intercambiados con las personas que tú has añadido. Nunca se guarda el cuerpo completo de los correos.
        </li>
        <li>Los datos que introduces a mano o importas desde tu export de LinkedIn.</li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold text-stone-900">Cómo se usan y con quién se comparten</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Solo para mostrarte recomendaciones de contacto y el historial de cada persona dentro de la app.</li>
        <li>No se venden, no se usan para publicidad y no se comparten con terceros.</li>
        <li>
          Si activas la IA opcional, el texto necesario para clasificar una novedad o redactar un borrador se envía a la API
          de Anthropic (Claude) para procesarlo.
        </li>
        <li>Los tokens de acceso a Gmail se guardan cifrados (AES-256-GCM).</li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold text-stone-900">Uso de datos de Google</h2>
      <p>
        El uso y la transferencia de la información recibida de las API de Google se ajustan a la{" "}
        <a className="text-indigo-700 underline" href="https://developers.google.com/terms/api-services-user-data-policy">
          Política de datos de usuario de los servicios de API de Google
        </a>
        , incluidos los requisitos de uso limitado.
      </p>

      <h2 className="pt-2 text-lg font-semibold text-stone-900">Borrado de datos</h2>
      <p>
        Puedes borrar cualquier persona y todo su historial desde la app, exportar todos tus datos en JSON desde Ajustes, y
        revocar el acceso a Gmail en cualquier momento desde{" "}
        <a className="text-indigo-700 underline" href="https://myaccount.google.com/permissions">
          myaccount.google.com/permissions
        </a>
        .
      </p>
    </article>
  );
}
