// DISCRIMINATOR for ISSUE 1: jsonb[] (array) insert via drizzle-orm/bun-sql.
//
// The `jsonb` codec DOES define `normalizeParamArray` (JSON.stringify per element +
// makePgArray). An array column (dimensions >= 1) resolves `normalizeParam` ->
// `normalizeParamArray`, so the value IS encoded and this WORKS on bun-sql — while the
// scalar case in 01 fails. This localizes the bug precisely to the missing scalar
// `normalizeParam` for json/jsonb (not a general "bun-sql can't do jsonb" problem).
//
// Expected: PASS on BOTH bun-sql and postgres-js.
import { sql } from "drizzle-orm";
import { banner, makeBunDb, makePgDb, requireDatabaseUrl, shortError } from "./helpers";
import { probe } from "./schema";

const url = requireDatabaseUrl();
banner("ISSUE 1 discriminator — jsonb[] array insert (drizzle)");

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
    await db.insert(probe).values({ id, docArr: [{ a: 1 }, { b: 2 }] });
    const row = await db.execute(sql`select doc_arr from probe where id = ${id}`);
    console.log(`  ${label.padEnd(11)} -> PASS  ${JSON.stringify(row[0])}`);
  } catch (error) {
    console.log(`  ${label.padEnd(11)} -> FAIL  ${shortError(error)}`);
  } finally {
    await close();
  }
}

await resetTable();
await tryInsert("postgres-js");
await tryInsert("bun-sql");
