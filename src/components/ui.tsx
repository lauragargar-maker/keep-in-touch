import type { ContactStatus } from "@/lib/domain/types";
import { STATUS_LABELS } from "@/lib/domain/types";
import { formatRelativeDays, toLocalDay } from "@/lib/domain/dates";

const AVATAR_COLORS = [
  "bg-rose-100 text-rose-800",
  "bg-amber-100 text-amber-800",
  "bg-emerald-100 text-emerald-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-teal-100 text-teal-800",
  "bg-fuchsia-100 text-fuchsia-800",
  "bg-lime-100 text-lime-800",
];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const sz = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-14 w-14 text-lg" }[size];
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sz} ${AVATAR_COLORS[hash(name) % AVATAR_COLORS.length]}`}>
      {initials(name)}
    </span>
  );
}

export function RelevanceDots({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`Relevancia ${value} de 5`} title={`Relevancia ${value} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i <= value ? "bg-indigo-500" : "bg-stone-200"}`} />
      ))}
    </span>
  );
}

const STATUS_STYLES: Record<ContactStatus, string> = {
  al_dia: "bg-emerald-100 text-emerald-800",
  pronto: "bg-amber-100 text-amber-800",
  vencido: "bg-orange-100 text-orange-800",
  muy_vencido: "bg-rose-100 text-rose-800",
};

export function StatusChip({ status }: { status: ContactStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function RelativeDate({ date, days }: { date: Date; days: number }) {
  return (
    <time dateTime={date.toISOString()} title={toLocalDay(date)}>
      {formatRelativeDays(days)}
    </time>
  );
}

export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-md bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600">{children}</span>;
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card p-8 text-center">
      <p className="text-lg font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-stone-600">{children}</div>}
    </div>
  );
}
