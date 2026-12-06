import Link from "next/link";
import { createPersonAction } from "@/app/actions";
import { PersonForm } from "@/components/person-form";
import { requireOwner } from "@/lib/auth/require-owner";

export default async function NuevaPersonaPage() {
  await requireOwner();
  return (
    <div className="space-y-4">
      <Link href="/personas" className="text-sm text-stone-600 hover:underline">
        ← Personas
      </Link>
      <h1 className="text-2xl font-semibold">Nueva persona</h1>
      <PersonForm action={createPersonAction} submitLabel="Crear persona" />
    </div>
  );
}
