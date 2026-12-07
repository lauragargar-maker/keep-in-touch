import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createSessionToken, devLoginAllowed, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";

/** Development/e2e only: NODE_ENV != production and DEV_LOGIN=1. Responds 404 in production. */
export async function POST() {
  if (!devLoginAllowed()) return new NextResponse("Not found", { status: 404 });
  const res = NextResponse.redirect(new URL("/", env.appUrl()), 303);
  res.cookies.set(SESSION_COOKIE, await createSessionToken(env.ownerEmail(), env.sessionSecret()), sessionCookieOptions(false));
  return res;
}
