import { NextResponse, type NextRequest } from "next/server";
import { encrypt } from "@/lib/crypto";
import { getDb } from "@/lib/db/client";
import { saveSettings } from "@/lib/db/repo";
import { env } from "@/lib/env";
import { checkIdentity, createOAuthClient, type OAuthPurpose } from "@/lib/auth/google";
import { createSessionToken, OAUTH_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";

function fail(reason: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, env.appUrl()));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  return res;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  if (url.searchParams.get("error")) return fail("Has cancelado el acceso con Google");
  const raw = req.cookies.get(OAUTH_COOKIE)?.value;
  let saved: { state: string; codeVerifier: string; purpose: OAuthPurpose } | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const code = url.searchParams.get("code");
  if (!saved || !code || url.searchParams.get("state") !== saved.state) return fail("La sesión de login caducó; inténtalo de nuevo");

  const client = createOAuthClient();
  let tokens;
  try {
    ({ tokens } = await client.getToken({ code, codeVerifier: saved.codeVerifier }));
  } catch {
    return fail("Google rechazó el código de acceso");
  }
  if (!tokens.id_token) return fail("Google no devolvió identidad");
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.googleClientId() });
  const identity = checkIdentity(ticket.getPayload(), env.ownerEmail());
  if (!identity.ok) return fail(identity.reason);

  let dest = "/";
  if (saved.purpose === "gmail") {
    if (!tokens.refresh_token) return fail("Google no devolvió permiso permanente. Quita el acceso de la app en tu cuenta de Google y vuelve a conectar.");
    await saveSettings(await getDb(), {
      gmailTokens: encrypt(JSON.stringify(tokens), env.encryptionKey()),
      gmailAccount: identity.email,
      gmailLastError: null,
      gmailCursor: null,
    });
    dest = "/importar";
  }
  const res = NextResponse.redirect(new URL(dest, env.appUrl()));
  res.cookies.set(SESSION_COOKIE, await createSessionToken(identity.email, env.sessionSecret()), sessionCookieOptions(env.isProduction()));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  return res;
}
