import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { currentOwner } from "@/lib/auth/require-owner";
import { NavLinks } from "@/components/nav-links";
import "./globals.css";

export const metadata: Metadata = {
  title: "En contacto",
  description: "Mantén el contacto con tus ex-compañeros de trabajo",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const owner = await currentOwner().catch(() => null);
  return (
    <html lang="es">
      <body className="min-h-screen">
        {owner && (
          <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
              <Link href="/" className="text-base font-semibold">
                🤝 En contacto
              </Link>
              <div className="order-last w-full sm:order-none sm:w-auto">
                <NavLinks />
              </div>
              <form action="/api/auth/logout" method="post" className="ml-auto">
                <button className="btn-ghost text-xs" type="submit">
                  Salir
                </button>
              </form>
            </div>
          </header>
        )}
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
