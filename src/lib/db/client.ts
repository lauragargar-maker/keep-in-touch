import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/** BD en memoria (tests) o en disco (desarrollo local sin Postgres). */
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
 * Producción: `DATABASE_URL` (Neon/Postgres). Las migraciones se aplican con `npm run db:migrate` en el despliegue.
 * Desarrollo sin `DATABASE_URL`: PGlite persistido en `.data/` y migrado automáticamente.
 */
export function getDb(): Promise<DB> {
  if (!globalForDb.__keepInTouchDb) {
    const url = process.env.DATABASE_URL;
    globalForDb.__keepInTouchDb = url ? createPostgresDb(url) : createPgliteDb(process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite"));
  }
  return globalForDb.__keepInTouchDb;
}

/** Solo tests: inyectar una BD. */
export function setDbForTests(db: DB) {
  globalForDb.__keepInTouchDb = Promise.resolve(db);
}
