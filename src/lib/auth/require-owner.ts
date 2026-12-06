import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "./session";

/** Email de la sesión actual si es la propietaria; null si no. */
export async function currentOwner(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, process.env.SESSION_SECRET ?? "", env.ownerEmail());
}

/** Para páginas y server actions: redirige a /login si no hay sesión válida. */
export async function requireOwner(): Promise<string> {
  const email = await currentOwner();
  if (!email) redirect("/login");
  return email;
}
