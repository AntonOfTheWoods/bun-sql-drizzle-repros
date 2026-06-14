import { integer, json, jsonb, pgTable, timestamp } from "drizzle-orm/pg-core";

// One table exercising the three column kinds under test.
export const probe = pgTable("probe", {
  id: integer("id").primaryKey(),
  doc: jsonb("doc"), // scalar jsonb  -> FAILS on bun-sql (no scalar normalizeParam)
  body: json("body"), // scalar json   -> FAILS on bun-sql (same root cause)
  docArr: jsonb("doc_arr").array(), // jsonb[]      -> WORKS on bun-sql (normalizeParamArray exists)
  ts: timestamp("ts", { withTimezone: true, mode: "date" }), // timestamptz -> WORKS on bun-sql (mapToDriverValue -> toISOString)
});
