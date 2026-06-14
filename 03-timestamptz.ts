// CONTROL: Date -> timestamptz insert via drizzle-orm/bun-sql.
//
// PgTimestamp has a real `mapToDriverValue = (v) => v.toISOString()`, applied before any
// codec (sql.js:162). So drizzle hands Bun an ISO string and this WORKS. This proves the
// Date/timestamptz failure we saw at the app level was NOT in drizzle — it was raw Bun SQL
// `sql`...${date}...`` (see 04-raw-bun-date.ts).
//
// Expected: PASS on BOTH bun-sql and postgres-js.
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { banner, makeBunDb, makePgDb, requireDatabaseUrl, shortError } from "./helpers";
import { probe } from "./schema";

const url = requireDatabaseUrl();
banner("CONTROL — Date -> timestamptz insert (drizzle)");

async function resetTable(): Promise<void> {
  const { db, close } = makePgDb(url);
  await db.execute(sql`drop table if exists probe`);
  await db.execute(sql`
    create table probe (
      id integer primary key,
      doc jsonb,
      body json,
      doc_arr jsonb[],
      ts timestamptz
    )
  `);
  await close();
}

async function tryInsert(label: "bun-sql" | "postgres-js"): Promise<void> {
  const { db, close } = label === "bun-sql" ? makeBunDb(url) : makePgDb(url);
  const id = label === "bun-sql" ? 1 : 2;
  try {
    await db.insert(probe).values({ id, ts: new Date("2026-05-20T00:00:00.000Z") });
    const row = await db.select({ ts: probe.ts }).from(probe).where(eq(probe.id, id));
    console.log(`  ${label.padEnd(11)} -> PASS  ts=${row[0]?.ts?.toISOString()}`);
  } catch (error) {
    console.log(`  ${label.padEnd(11)} -> FAIL  ${shortError(error)}`);
  } finally {
    await close();
  }
}

await resetTable();
await tryInsert("postgres-js");
await tryInsert("bun-sql");
