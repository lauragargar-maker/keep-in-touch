import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "amigos_session";
export const OAUTH_COOKIE = "amigos_oauth";
export const SESSION_DAYS = 30;

const enc = (secret: string) => new TextEncoder().encode(secret);

export async function createSessionToken(email: string, secret: string, now = new Date()): Promise<string> {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(now.getTime() / 1000) + SESSION_DAYS * 86_400)
    .setAudience("amigos-crm")
    .sign(enc(secret));
}

/** Devuelve el email si el token es válido y pertenece a la propietaria; si no, null. */
export async function verifySessionToken(token: string | undefined, secret: string, ownerEmail: string): Promise<string | null> {
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, enc(secret), { algorithms: ["HS256"], audience: "amigos-crm" });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : null;
    return email && email === ownerEmail.toLowerCase() ? email : null;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86_400 };
}

/** El login de desarrollo/e2e solo existe fuera de producción y con un flag explícito. */
export function devLoginAllowed(e: Record<string, string | undefined> = process.env): boolean {
  return e.NODE_ENV !== "production" && e.DEV_LOGIN === "1";
}

/** Rutas públicas (no requieren sesión). */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg"
  );
}
