/** Acceso tipado a variables de entorno, con errores claros si falta algo obligatorio. */

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name} (ver README → Configuración)`);
  return v;
}

export const env = {
  ownerEmail: () => required("OWNER_EMAIL").trim().toLowerCase(),
  sessionSecret: () => required("SESSION_SECRET"),
  encryptionKey: () => required("ENCRYPTION_KEY"),
  appUrl: () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  googleClientId: () => required("GOOGLE_CLIENT_ID"),
  googleClientSecret: () => required("GOOGLE_CLIENT_SECRET"),
  googleConfigured: () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  cronSecret: () => process.env.CRON_SECRET ?? "",
  aiModel: () => process.env.AI_MODEL || "claude-opus-5-5",
  isProduction: () => process.env.NODE_ENV === "production",
};
