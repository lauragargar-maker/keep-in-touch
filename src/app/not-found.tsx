import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 max-w-sm text-center">
      <p className="text-lg font-medium">No encontrado</p>
      <Link href="/" className="mt-3 inline-block text-indigo-700 underline">
        Volver a Hoy
      </Link>
    </div>
  );
}
