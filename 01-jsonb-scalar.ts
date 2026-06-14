// ISSUE 1 (DRIZZLE): scalar jsonb / json insert via drizzle-orm/bun-sql.
//
// Root cause (pg-core/codecs.js): the `json` and `jsonb` codecs define ONLY
// `normalizeParamArray` — there is no scalar `normalizeParam`. For a scalar column
// (dimensions = 0) drizzle looks up `normalizeParam`, finds undefined, and passes the
// raw JS object to the driver (sql.js:162-164: noop mapToDriverValue, then no codec).
// postgres.js / node-postgres mask this by JSON-encoding objects themselves; Bun SQL
// coerces the object with String() -> "[object Object]" -> 22P02.
//
// Expected: FAIL on bun-sql, PASS on postgres-js (same drizzle code, same DB).
import { sql } from "drizzle-orm";
import { banner, makeBunDb, makePgDb, requireDatabaseUrl, shortError } from "./helpers";
import { probe } from "./schema";

const url = requireDatabaseUrl();
banner("ISSUE 1 — scalar jsonb/json insert (drizzle)");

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

async function tryInsert(label: "bun-sql" | "postgres-js"): Promise<boolean> {
  const { db, close } = label === "bun-sql" ? makeBunDb(url) : makePgDb(url);
  try {
    await db.insert(probe).values({ id: label === "bun-sql" ? 1 : 2, doc: { a: 1, nested: { b: 2 } }, body: { c: 3 } });
    const row = await db.execute(sql`select doc, body from probe where id = ${label === "bun-sql" ? 1 : 2}`);
    console.log(`  ${label.padEnd(11)} -> PASS  ${JSON.stringify(row[0])}`);
    return true;
  } catch (error) {
    console.log(`  ${label.padEnd(11)} -> FAIL  ${shortError(error)}`);
    return false;
  } finally {
    await close();
  }
}

await resetTable();
await tryInsert("postgres-js");
await tryInsert("bun-sql");
