// ISSUE 2 (BUN, but it breaks drizzle's raw `sql` escape hatch).
//
// Bun SQL's tagged-template parameter binding does NOT auto-encode JS Date or plain
// objects: a Date is bound via Date.prototype.toString() and an object via String() ->
// "[object Object]". postgres.js auto-encodes both. This is a Bun-layer gap, but it breaks
// any drizzle code that drops to the raw escape hatch, e.g. `db.execute(sql`... ${aDate}`)`
// or `sql`...${anObject}::jsonb``, because drizzle forwards those params to the driver
// untouched. Impact for drizzle: until Bun fixes this, the bun-sql adapter cannot rely on
// the driver for Date/object encoding and should encode params itself (it already does for
// typed columns via mapToDriverValue/codecs — see ISSUE 1 for the scalar-jsonb gap).
//
// Expected on bun-sql: rawDate FAIL, rawObject FAIL, stringifyCast PASS, isoString PASS.
// Expected on postgres-js: all PASS.
import { banner, makeBunRaw, makePgRaw, requireDatabaseUrl, shortError } from "./helpers";

const url = requireDatabaseUrl();
banner("ISSUE 2 — raw Bun SQL Date/object binding");

async function probeDriver(label: "bun-sql" | "postgres-js"): Promise<void> {
  const { sql, close } = label === "bun-sql" ? makeBunRaw(url) : makePgRaw(url);
  console.log(`  -- ${label} --`);
  try {
    await sql`drop table if exists raw_probe`;
    await sql`create table raw_probe (id int, ts timestamptz, doc jsonb)`;

    const cases: Array<[string, () => Promise<unknown>]> = [
      ["rawDate    ", () => sql`insert into raw_probe (id, ts) values (1, ${new Date("2026-05-20T00:00:00Z")})`],
      ["rawObject  ", () => sql`insert into raw_probe (id, doc) values (2, ${{ a: 1 }})`],
      ["stringifyCast", () => sql`insert into raw_probe (id, doc) values (3, ${JSON.stringify({ a: 1 })}::jsonb)`],
      ["isoString  ", () => sql`insert into raw_probe (id, ts) values (4, ${new Date("2026-05-20T00:00:00Z").toISOString()})`],
    ];

    for (const [name, run] of cases) {
      try {
        await run();
        console.log(`    ${name} -> PASS`);
      } catch (error) {
        console.log(`    ${name} -> FAIL  ${shortError(error)}`);
      }
    }
  } finally {
    await close();
  }
}

await probeDriver("postgres-js");
await probeDriver("bun-sql");
