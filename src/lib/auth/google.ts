import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";
import { env } from "@/lib/env";

export type OAuthPurpose = "login" | "gmail";

export const LOGIN_SCOPES = ["openid", "email", "profile"];
export const GMAIL_SCOPES = [...LOGIN_SCOPES, "https://www.googleapis.com/auth/gmail.readonly"];

export function createOAuthClient(): OAuth2Client {
  return new OAuth2Client({
    clientId: env.googleClientId(),
    clientSecret: env.googleClientSecret(),
    redirectUri: `${env.appUrl()}/api/auth/callback`,
  });
}

/** URL de autorización con state + PKCE. Gmail pide refresh token (offline + consent). */
export function buildAuthUrl(client: OAuth2Client, purpose: OAuthPurpose, state: string, codeChallenge: string): string {
  return client.generateAuthUrl({
    scope: purpose === "gmail" ? GMAIL_SCOPES : LOGIN_SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
    login_hint: process.env.OWNER_EMAIL,
    include_granted_scopes: true,
    ...(purpose === "gmail" ? { access_type: "offline", prompt: "consent" } : { prompt: "select_account" }),
  });
}

/** Comprueba identidad: email verificado y coincide con OWNER_EMAIL. */
export function checkIdentity(payload: { email?: string; email_verified?: boolean } | undefined, ownerEmail: string): { ok: true; email: string } | { ok: false; reason: string } {
  if (!payload?.email) return { ok: false, reason: "Google no devolvió un email" };
  if (!payload.email_verified) return { ok: false, reason: "El email de Google no está verificado" };
  if (payload.email.toLowerCase() !== ownerEmail.toLowerCase()) return { ok: false, reason: "Esta cuenta no tiene acceso a la aplicación" };
  return { ok: true, email: payload.email.toLowerCase() };
}
