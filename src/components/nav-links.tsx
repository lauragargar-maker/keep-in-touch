"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Hoy" },
  { href: "/personas", label: "Personas" },
  { href: "/importar", label: "Importar" },
  { href: "/ajustes", label: "Ajustes" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Principal" className="flex gap-1 text-sm">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 font-medium ${active ? "bg-indigo-50 text-indigo-700" : "text-stone-600 hover:bg-stone-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
