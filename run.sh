#!/usr/bin/env bash
# Boots a throwaway Postgres (podman), installs deps, runs every repro, tears down.
# Maintainer alternative: `bun install` then `DATABASE_URL=... bun 01-jsonb-scalar.ts` etc.
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PROBE_PG_PORT:-55610}"
CONTAINER="bun-sql-drizzle-repro-pg"
IMAGE="${PROBE_PG_IMAGE:-docker.io/library/postgres:18}"
export DATABASE_URL="postgres://postgres:probe@127.0.0.1:${PORT}/probe?sslmode=disable"

cleanup() { podman rm -f "$CONTAINER" >/dev/null 2>&1 || true; }
trap cleanup EXIT

cleanup
echo "[run] starting $IMAGE on :$PORT"
podman run -d --name "$CONTAINER" -e POSTGRES_PASSWORD=probe -e POSTGRES_DB=probe -p "${PORT}:5432" "$IMAGE" >/dev/null
until podman exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
echo "[run] postgres ready"

[ -d node_modules ] || bun install

: > RESULTS.txt
for f in 01-jsonb-scalar.ts 02-jsonb-array.ts 03-timestamptz.ts 04-raw-bun-date.ts 05-migrate.ts; do
  bun "$f" 2>&1 | tee -a RESULTS.txt || true
done

echo ""
echo "[run] done — transcript in RESULTS.txt"
