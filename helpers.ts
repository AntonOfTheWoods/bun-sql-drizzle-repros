import { createRequire } from "node:module";
import { SQL } from "bun";
import { drizzle as drizzleBun } from "drizzle-orm/bun-sql";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const require = createRequire(import.meta.url);

export function versions(): { drizzle: string; bun: string } {
  return {
    drizzle: (require("drizzle-orm/package.json") as { version: string }).version,
    bun: Bun.version,
  };
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("Set DATABASE_URL (e.g. postgres://postgres:probe@127.0.0.1:55610/probe?sslmode=disable)");
  }
  return url;
}

const PG_OPTS = { max: 1, prepare: false, onnotice: () => {} } as const;

export function makeBunDb(url: string) {
  const client = new SQL(url, { max: 1, prepare: false });
  return { db: drizzleBun({ client }), close: () => client.end() };
}

export function makePgDb(url: string) {
  const client = postgres(url, PG_OPTS);
  return { db: drizzlePg({ client }), close: () => client.end({ timeout: 1 }) };
}

// Raw clients (no drizzle) for the Bun-layer probes.
export function makeBunRaw(url: string) {
  const client = new SQL(url, { max: 1, prepare: false });
  return { sql: client, close: () => client.end() };
}
export function makePgRaw(url: string) {
  const client = postgres(url, PG_OPTS);
  return { sql: client, close: () => client.end({ timeout: 1 }) };
}

export function shortError(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { message?: string; cause?: { message?: string; code?: string }; code?: string };
    const code = e.cause?.code ?? e.code;
    const msg = e.cause?.message ?? e.message ?? String(error);
    return code ? `[${code}] ${msg}` : msg;
  }
  return String(error);
}

export function banner(title: string): void {
  const v = versions();
  console.log(`\n=== ${title} ===`);
  console.log(`drizzle-orm@${v.drizzle} | bun ${v.bun}`);
}
