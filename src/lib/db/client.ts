import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/** In-memory DB (tests) or on-disk DB (local development without Postgres). */
export async function createPgliteDb(dataDir?: string): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) (await import("node:fs")).mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

async function createPostgresDb(url: string): Promise<DB> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString: url, max: 3 });
  return drizzle(pool, { schema }) as unknown as DB;
}

const globalForDb = globalThis as unknown as { __keepInTouchDb?: Promise<DB> };

/**
 * Production: `DATABASE_URL` (Neon/Postgres). Migrations are applied with `npm run db:migrate` on deploy.
 * Development without `DATABASE_URL`: PGlite persisted in `.data/` and migrated automatically.
 */
export function getDb(): Promise<DB> {
  if (!globalForDb.__keepInTouchDb) {
    const url = process.env.DATABASE_URL;
    globalForDb.__keepInTouchDb = url ? createPostgresDb(url) : createPgliteDb(process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite"));
  }
  return globalForDb.__keepInTouchDb;
}

/** Tests only: inject a DB. */
export function setDbForTests(db: DB) {
  globalForDb.__keepInTouchDb = Promise.resolve(db);
}
