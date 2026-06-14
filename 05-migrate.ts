// ISSUE 3: drizzle-orm/bun-sql migrate() support (PRs #4467 / #4109).
//
// rc.2 ships `drizzle-orm/bun-sql/migrator` (it delegates to the postgres migrator).
// This runs the migrator end-to-end against a real DB to confirm whether it actually
// works in rc.2 (the linked PRs may already be redundant). Control: same migration via
// drizzle-orm/postgres-js migrator.
//
// Expected (to verify): PASS on bun-sql if migrate support is functional.
import { migrate as migrateBun } from "drizzle-orm/bun-sql/migrator";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import { banner, makeBunDb, makePgDb, requireDatabaseUrl, shortError } from "./helpers";

const url = requireDatabaseUrl();
const migrationsFolder = new URL("./migrations", import.meta.url).pathname;
banner("ISSUE 3 — bun-sql migrate() support");

async function clean(): Promise<void> {
  const { db, close } = makePgDb(url);
  await db.execute(sql`drop table if exists migrate_probe`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await close();
}

async function runMigrate(label: "bun-sql" | "postgres-js"): Promise<void> {
  await clean();
  const { db, close } = label === "bun-sql" ? makeBunDb(url) : makePgDb(url);
  try {
    if (label === "bun-sql") {
      await migrateBun(db as Parameters<typeof migrateBun>[0], { migrationsFolder });
    } else {
      await migratePg(db as Parameters<typeof migratePg>[0], { migrationsFolder });
    }
    const rows = await db.execute(sql`select id, label from migrate_probe order by id`);
    console.log(`  ${label.padEnd(11)} -> PASS  ${JSON.stringify(rows[0])}`);
  } catch (error) {
    console.log(`  ${label.padEnd(11)} -> FAIL  ${shortError(error)}`);
  } finally {
    await close();
  }
}

await runMigrate("postgres-js");
await runMigrate("bun-sql");
await clean();
