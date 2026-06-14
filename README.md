# drizzle-orm `bun-sql` repros (vs `postgres-js` control)

Minimal, self-contained reproductions of the issues we hit migrating an app from
`drizzle-orm/postgres-js` to `drizzle-orm/bun-sql`. Each repro runs the **same drizzle
code** against the **same Postgres**, once via `bun-sql` and once via `postgres-js`
(control), so the delta is purely the driver/adapter.

Pinned to `drizzle-orm@1.0.0-rc.2`, `bun 1.3.14`, Postgres 18.

## Run

```bash
bun install
# either: point at any Postgres yourself
DATABASE_URL='postgres://user:pass@host:5432/db' bun 01-jsonb-scalar.ts
# or: boot a throwaway podman Postgres, run all, tear down
bash run.sh
```

`run.sh` writes a full transcript to `RESULTS.txt`.

## Summary of findings (rc.2)

| # | Repro | Layer | bun-sql | postgres-js | Verdict |
|---|---|---|---|---|---|
| 1 | `01-jsonb-scalar.ts` — insert object into scalar `jsonb`/`json` | **drizzle** | ❌ `22P02 invalid input syntax for type json` (`[object Object]`) | ✅ | **drizzle bug** |
| 1d | `02-jsonb-array.ts` — insert into `jsonb[]` (discriminator) | drizzle | ✅ | ✅ | proves the bug is the *scalar* path only |
| C | `03-timestamptz.ts` — insert `Date` into `timestamptz` | drizzle | ✅ | ✅ | control — drizzle date path is **fine** |
| 2 | `04-raw-bun-date.ts` — raw `` sql`...${date/obj}` `` | **bun** | ❌ Date→`toString()`, obj→`[object Object]` | ✅ | bun gap; breaks drizzle's raw `sql` escape hatch |
| 3 | `05-migrate.ts` — `bun-sql/migrator` `migrate()` | drizzle | ✅ | ✅ | **already works in rc.2** (PRs #4467/#4109 look redundant) |

## Issue 1 — scalar `json`/`jsonb` insert is not encoded (drizzle bug)

`db.insert(t).values({ doc: { ... } })` into a scalar `jsonb` column passes the **raw JS
object** to the driver. `postgres-js` masks this (it JSON-encodes objects itself); Bun SQL
coerces with `String()` → `"[object Object]"` → `22P02`.

**Root cause** — `drizzle-orm/pg-core/codecs.js`, `genericPgCodecs`:

```js
json:  { normalizeParamArray: arrayCompatNormalizeInput((v) => JSON.stringify(v), true) },
jsonb: { normalizeParamArray: arrayCompatNormalizeInput((v) => JSON.stringify(v), true) },
```

Only `normalizeParamArray` is defined — the **array-column** encoder. There is no scalar
`normalizeParam`. For a scalar column (`dimensions = 0`), `CodecsCollection.get/apply`
(`codecs.js`) resolves `normalizeParam` → `undefined`, so nothing encodes the value. The
param path in `sql/sql.js` (~L162) does `mapToDriverValue` (noop for `PgJsonb`) then the
(missing) codec, so the object passes through untouched.

**Discriminator (repro 2):** `jsonb[]` works on bun-sql because array columns resolve
`normalizeParam → normalizeParamArray`, which *is* defined. So this is specifically the
missing **scalar** `normalizeParam`, not "bun-sql can't do jsonb."

**Suggested fix:** add a scalar `normalizeParam` to the `json`/`jsonb` codecs, e.g.
`normalizeParam: (v) => JSON.stringify(v)` (don't rely on driver-side object encoding).
This also makes it correct on any driver that doesn't auto-encode objects.

## Issue 2 — Bun SQL doesn't auto-encode `Date`/objects in tagged templates (bun bug, but it breaks drizzle's raw escape hatch)

Bun SQL binds `${new Date()}` via `Date.prototype.toString()` (→ `time zone "gmt+0800" not
recognized`) and `${ {a:1} }` via `String()` (→ `22P02`). `postgres-js` auto-encodes both.

This is a Bun-layer gap, **but it still breaks drizzle**: any `db.execute(sql\`… ${date}\`)`
or `` sql`…${obj}::jsonb` `` forwards params to the driver untouched, so they hit the same
failure. Until Bun fixes this, the `bun-sql` adapter can't rely on the driver for
`Date`/object encoding. (Typed-column inserts are unaffected for `Date` because
`PgTimestamp.mapToDriverValue` already emits ISO — see control, repro 3 — which is why only
the raw escape hatch and the scalar-jsonb codec gap bite.)

## Issue 3 — `bun-sql` migrate() — works in rc.2

`drizzle-orm/bun-sql/migrator`'s `migrate()` runs end-to-end against Postgres in rc.2 (it
delegates to the postgres migrator). Note rc.2 uses the **new** migrations folder format —
`<migrationsFolder>/<timestamp>_<name>/migration.sql` with **no** `meta/_journal.json`
(its presence now throws "old drizzle-kit migration folders"). With that format both
`bun-sql` and `postgres-js` pass, so PRs #4467 / #4109 appear already covered.

## Net for migrating an app to `bun-sql`

Only **Issue 1** is a true `bun-sql`-adapter blocker for normal typed inserts/updates, and
it's a one-line-ish codec addition. **Issue 2** is Bun's, but warrants a drizzle-side
workaround (or a documented caveat) for the raw `sql` escape hatch. **Issue 3** is already
fine. Versions: see the banner each repro prints (`drizzle-orm@… | bun …`).
