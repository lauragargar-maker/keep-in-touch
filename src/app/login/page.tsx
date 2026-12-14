import { redirect } from "next/navigation";
import { currentOwner } from "@/lib/auth/require-owner";
import { devLoginAllowed } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentOwner().catch(() => null)) redirect("/");
  const { error } = await searchParams;
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-6 text-center">
      <div>
        <p className="text-4xl">🤝</p>
        <h1 className="mt-2 text-2xl font-semibold">En contacto</h1>
        <p className="mt-1 text-stone-600">Mantén el contacto con tus ex-compañeros.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      )}
      {env.googleConfigured() ? (
        <a href="/api/auth/login" className="btn-primary w-full py-2.5">
          Entrar con Google
        </a>
      ) : (
        <p className="text-sm text-stone-600">Falta configurar Google OAuth (ver README).</p>
      )}
      {devLoginAllowed() && (
        <form action="/api/auth/dev-login" method="post">
          <button className="btn-secondary w-full" data-testid="dev-login">
            Entrar (modo desarrollo)
          </button>
        </form>
      )}
      <p className="text-xs text-stone-500">
        <a href="/privacidad" className="underline">
          Política de privacidad
        </a>
      </p>
    </div>
  );
}
