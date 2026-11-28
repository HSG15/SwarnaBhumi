import { getLocalPg } from "@/lib/db/local-pg";

async function main() {
  const pg = await getLocalPg();
  const res = await pg.query<{ filename: string; applied_at: string }>(
    `SELECT filename, applied_at FROM public._swarnabhumi_migrations ORDER BY filename`
  );
  console.log("Applied migrations on local PostgreSQL (PGlite):");
  for (const row of res.rows) {
    console.log(` - ${row.filename} (${row.applied_at})`);
  }
  await pg.close();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
