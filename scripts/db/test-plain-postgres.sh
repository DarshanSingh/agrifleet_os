#!/usr/bin/env bash
# Run AgriFleet OS migrations + pgTAP database tests against plain PostgreSQL.
#
# Use this in CI or on machines without Docker. With Docker, prefer:
#   pnpm exec supabase start && pnpm exec supabase test db
#
# Requirements: psql, pg_prove, and a PostgreSQL 15+ server with the pgtap
# extension available. Connection comes from standard libpq env vars
# (PGHOST, PGPORT, PGUSER, PGPASSWORD). The user must be able to CREATE DATABASE.
#
# A throwaway database is created and dropped on every run. Nothing else is touched.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB="agrifleet_test_$(date +%s)_$$"

cleanup() { dropdb --if-exists "$DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT

createdb "$DB"
export PGDATABASE="$DB"

psql -q -v ON_ERROR_STOP=1 -c "alter database \"$DB\" set search_path = \"\$user\", public, extensions;"
psql -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/db/supabase-shim.sql"

shopt -s nullglob
migrations=("$ROOT"/supabase/migrations/*.sql)
if [ ${#migrations[@]} -eq 0 ]; then
  echo "No migrations found." >&2
  exit 1
fi
for f in "${migrations[@]}"; do
  echo "migrate: $(basename "$f")"
  psql -q -v ON_ERROR_STOP=1 -f "$f"
done

tests=("$ROOT"/supabase/tests/database/*.test.sql)
if [ ${#tests[@]} -eq 0 ]; then
  echo "No database tests found." >&2
  exit 1
fi
pg_prove --failures "${tests[@]}"
