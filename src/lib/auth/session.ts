import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "kit_session";
export const OAUTH_COOKIE = "kit_oauth";
export const SESSION_DAYS = 30;

const enc = (secret: string) => new TextEncoder().encode(secret);

export async function createSessionToken(email: string, secret: string, now = new Date()): Promise<string> {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(now.getTime() / 1000) + SESSION_DAYS * 86_400)
    .setAudience("keep-in-touch")
    .sign(enc(secret));
}

/** Returns the email if the token is valid and belongs to the owner; null otherwise. */
export async function verifySessionToken(token: string | undefined, secret: string, ownerEmail: string): Promise<string | null> {
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, enc(secret), { algorithms: ["HS256"], audience: "keep-in-touch" });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : null;
    return email && email === ownerEmail.toLowerCase() ? email : null;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86_400 };
}

/** The development/e2e login only exists outside production and behind an explicit flag. */
export function devLoginAllowed(e: Record<string, string | undefined> = process.env): boolean {
  return e.NODE_ENV !== "production" && e.DEV_LOGIN === "1";
}

/** Public routes (no session required). */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/privacidad" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg"
  );
}
