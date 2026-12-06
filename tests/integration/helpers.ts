import { createPgliteDb, type DB } from "@/lib/db/client";

export async function freshDb(): Promise<DB> {
  return createPgliteDb();
}

export const NOW = new Date("2026-12-06T10:00:00Z");
export const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
