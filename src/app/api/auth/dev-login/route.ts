import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createSessionToken, devLoginAllowed, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";

/** Solo desarrollo/e2e: NODE_ENV != production y DEV_LOGIN=1. En producción responde 404. */
export async function POST() {
  if (!devLoginAllowed()) return new NextResponse("Not found", { status: 404 });
  const res = NextResponse.redirect(new URL("/", env.appUrl()), 303);
  res.cookies.set(SESSION_COOKIE, await createSessionToken(env.ownerEmail(), env.sessionSecret()), sessionCookieOptions(false));
  return res;
}
