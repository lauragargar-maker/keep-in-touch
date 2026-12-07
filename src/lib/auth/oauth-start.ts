import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { buildAuthUrl, createOAuthClient, type OAuthPurpose } from "./google";
import { OAUTH_COOKIE } from "./session";

/** Starts the OAuth flow (state + PKCE stored in a 10-minute httpOnly cookie). */
export async function startOAuth(purpose: OAuthPurpose): Promise<NextResponse> {
  if (!env.googleConfigured()) return NextResponse.redirect(new URL("/login?error=Google+OAuth+no+configurado", env.appUrl()));
  const client = createOAuthClient();
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(buildAuthUrl(client, purpose, state, codeChallenge!));
  res.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, codeVerifier, purpose }), {
    httpOnly: true,
    secure: env.isProduction(),
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
  return res;
}
