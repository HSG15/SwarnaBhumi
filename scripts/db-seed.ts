import { getLocalPg } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

async function main() {
  const pg = await getLocalPg();
  await seedDatabase(pg);
  console.log("Development seed data loaded successfully (Talcher, Angul, Bhubaneswar pilot).");
  await pg.close();
}

main().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
