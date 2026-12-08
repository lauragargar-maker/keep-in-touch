/** Typed access to environment variables, with clear errors when a required one is missing. */

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name} (see README → Local development)`);
  return v;
}

export const env = {
  ownerEmail: () => required("OWNER_EMAIL").trim().toLowerCase(),
  sessionSecret: () => required("SESSION_SECRET"),
  encryptionKey: () => required("ENCRYPTION_KEY"),
  /** APP_URL, else the production domain Vercel provides, else localhost. */
  appUrl: () =>
    (
      process.env.APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
      "http://localhost:3000"
    ).replace(/\/$/, ""),
  googleClientId: () => required("GOOGLE_CLIENT_ID"),
  googleClientSecret: () => required("GOOGLE_CLIENT_SECRET"),
  googleConfigured: () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  cronSecret: () => process.env.CRON_SECRET ?? "",
  aiModel: () => process.env.AI_MODEL || "claude-opus-5-5",
  isProduction: () => process.env.NODE_ENV === "production",
};
