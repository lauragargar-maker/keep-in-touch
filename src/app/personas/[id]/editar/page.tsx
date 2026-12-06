import Link from "next/link";
import { notFound } from "next/navigation";
import { updatePersonAction } from "@/app/actions";
import { PersonForm } from "@/components/person-form";
import { requireOwner } from "@/lib/auth/require-owner";
import { toLocalDay } from "@/lib/domain/dates";
import { getDb } from "@/lib/db/client";
import { getPerson } from "@/lib/db/repo";

const pad = (n: number) => String(n).padStart(2, "0");

export default async function EditarPersonaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const data = await getPerson(await getDb(), id).catch(() => null);
  if (!data) notFound();
  const p = data.person;
  const birthday = p.birthdayMonth && p.birthdayDay ? `${p.birthdayYear ? `${p.birthdayYear}-` : ""}${pad(p.birthdayMonth)}-${pad(p.birthdayDay)}` : "";
  return (
    <div className="space-y-4">
      <Link href={`/personas/${id}`} className="text-sm text-stone-600 hover:underline">
        ← {p.name}
      </Link>
      <h1 className="text-2xl font-semibold">Editar a {p.name}</h1>
      <PersonForm
        action={updatePersonAction}
        submitLabel="Guardar cambios"
        values={{
          id: p.id,
          name: p.name,
          emails: p.emails.join(", "),
          linkedinUrl: p.linkedinUrl ?? "",
          company: p.company ?? "",
          position: p.position ?? "",
          city: p.city ?? "",
          relevance: p.relevance,
          tags: p.tags.join(", "),
          notes: p.notes,
          birthday,
          cadenceDays: p.cadenceDays,
          approxLastContact: p.approxLastContact ? toLocalDay(p.approxLastContact) : "",
        }}
      />
    </div>
  );
}
