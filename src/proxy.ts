import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/**
 * Primera capa (optimista): redirige a /login si no hay sesión válida.
 * Cada página, server action y route handler vuelve a comprobarlo con requireOwner()/currentOwner().
 */
export async function proxy(req: NextRequest) {
  if (isPublicPath(req.nextUrl.pathname)) return NextResponse.next();
  const email = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET ?? "", process.env.OWNER_EMAIL ?? "");
  if (email) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
