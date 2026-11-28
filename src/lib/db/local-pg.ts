import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

export type BackendMode = "supabase" | "local-pg";

export function getBackendMode(): BackendMode {
  const configured = (process.env.SWARNABHUMI_BACKEND_MODE || "auto").toLowerCase();
  if (configured === "local-pg") return "local-pg";
  const hasSupabase =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (configured === "supabase") {
    if (!hasSupabase) {
      throw new Error(
        "SWARNABHUMI_BACKEND_MODE=supabase requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY"
      );
    }
    return "supabase";
  }
  return hasSupabase ? "supabase" : "local-pg";
}

const globalForPg = globalThis as unknown as {
  __swarnabhumiPg?: PGlite;
  __swarnabhumiPgInitPromise?: Promise<PGlite>;
  __swarnabhumiPgDataDir?: string;
};

function resolveMigrationsDir(): string {
  return path.join(process.cwd(), "supabase");
}

export async function initializeSchemaOnPglite(pg: PGlite): Promise<void> {
  const supabaseDir = resolveMigrationsDir();
  const shimPath = path.join(supabaseDir, "local_auth_shim.sql");
  const migrationsDir = path.join(supabaseDir, "migrations");

  await pg.exec(`
    CREATE TABLE IF NOT EXISTS public._swarnabhumi_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const appliedRes = await pg.query<{ filename: string }>(
    `SELECT filename FROM public._swarnabhumi_migrations`
  );
  const applied = new Set(appliedRes.rows.map((r) => r.filename));

  if (!applied.has("local_auth_shim.sql") && fs.existsSync(shimPath)) {
    const shimSql = fs.readFileSync(shimPath, "utf8");
    await pg.exec(shimSql);
    await pg.query(
      `INSERT INTO public._swarnabhumi_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING`,
      ["local_auth_shim.sql"]
    );
  }

  if (fs.existsSync(migrationsDir)) {
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await pg.exec(sql);
      await pg.query(
        `INSERT INTO public._swarnabhumi_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING`,
        [file]
      );
    }
  }
}

export async function getLocalPg(overrideDataDir?: string): Promise<PGlite> {
  const defaultDir = process.env.VERCEL ? "/tmp/swarnabhumi-pgdata" : ".data/pgdata";
  const targetDir =
    overrideDataDir ?? process.env.SWARNABHUMI_PGDATA_DIR ?? defaultDir;

  if (globalForPg.__swarnabhumiPgDataDir === targetDir) {
    if (globalForPg.__swarnabhumiPg) {
      return globalForPg.__swarnabhumiPg;
    }
    if (globalForPg.__swarnabhumiPgInitPromise) {
      return globalForPg.__swarnabhumiPgInitPromise;
    }
  }

  globalForPg.__swarnabhumiPgDataDir = targetDir;
  globalForPg.__swarnabhumiPg = undefined;

  const initPromise = (async () => {
    try {
      let pg: PGlite;
      if (targetDir === "memory://") {
        pg = new PGlite();
      } else {
        const absDir = path.isAbsolute(targetDir)
          ? targetDir
          : path.join(process.cwd(), targetDir);
        fs.mkdirSync(absDir, { recursive: true });
        pg = new PGlite(absDir);
      }
      await pg.waitReady;
      await initializeSchemaOnPglite(pg);
      globalForPg.__swarnabhumiPg = pg;
      return pg;
    } catch (err) {
      globalForPg.__swarnabhumiPgInitPromise = undefined;
      globalForPg.__swarnabhumiPg = undefined;
      throw err;
    }
  })();

  globalForPg.__swarnabhumiPgInitPromise = initPromise;
  return initPromise;
}

export async function queryRows<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pg = await getLocalPg();
  const res = await pg.query<T>(sql, params);
  return res.rows;
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await queryRows<T>(sql, params);
  return rows[0] ?? null;
}

export async function executeSql(sql: string, params: unknown[] = []): Promise<void> {
  const pg = await getLocalPg();
  await pg.query(sql, params);
}

/**
 * Executes a callback inside a transaction under PostgreSQL `authenticated` role
 * with Supabase-compatible JWT claims so RLS policies are enforced at DB level.
 */
export async function runWithRlsUser<T>(
  pg: PGlite,
  userId: string | null,
  fn: (tx: PGlite) => Promise<T>
): Promise<T> {
  await pg.exec("BEGIN");
  try {
    if (userId) {
      await pg.exec(`SET LOCAL ROLE authenticated;`);
      await pg.query(
        `SELECT set_config('request.jwt.claims', $1, true)`,
        [JSON.stringify({ sub: userId, role: "authenticated" })]
      );
    } else {
      await pg.exec(`SET LOCAL ROLE anon;`);
      await pg.query(`SELECT set_config('request.jwt.claims', '{}', true)`);
    }
    const result = await fn(pg);
    await pg.exec("COMMIT");
    return result;
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }
}
