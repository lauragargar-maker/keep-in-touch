import { NextResponse } from "next/server";
import { currentOwner } from "@/lib/auth/require-owner";
import { startOAuth } from "@/lib/auth/oauth-start";
import { env } from "@/lib/env";

export async function GET() {
  if (!(await currentOwner())) return NextResponse.redirect(new URL("/login", env.appUrl()));
  return startOAuth("gmail");
}
