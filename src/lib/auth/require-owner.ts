import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** Email of the current session if it belongs to the owner; null otherwise. */
export async function currentOwner(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, process.env.SESSION_SECRET ?? "", env.ownerEmail());
}

/** For pages and server actions: redirects to /login if there is no valid session. */
export async function requireOwner(): Promise<string> {
  const email = await currentOwner();
  if (!email) redirect("/login");
  return email;
}
