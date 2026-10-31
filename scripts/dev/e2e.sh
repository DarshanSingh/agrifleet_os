#!/usr/bin/env bash
# Run Playwright end-to-end tests against the LOCAL Supabase.
#
#   pnpm db:start
#   pnpm e2e
#
# Writes apps/web/.env.local (pnpm web:env), builds the web app, and runs all
# projects. Tests create throwaway users/businesses in the LOCAL database only;
# `pnpm db:reset` clears them. Refuses to run against a non-local database.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if ! STATUS="$(pnpm exec supabase status -o env 2>/dev/null)"; then
  echo "Local Supabase is not running. Start it with: pnpm db:start" >&2
  exit 1
fi
DB_URL="$(printf '%s\n' "$STATUS" | sed -n 's/^DB_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' | head -1)"
case "$DB_URL" in
  postgresql://*@127.0.0.1:*|postgresql://*@localhost:*) ;;
  *) echo "Refusing to run: DB_URL is missing or not local." >&2; exit 1 ;;
esac

bash scripts/dev/web-env.sh >/dev/null

cd apps/web
pnpm exec playwright install chromium >/dev/null
NEXT_TELEMETRY_DISABLED=1 pnpm exec next build >/dev/null
E2E_DB_URL="$DB_URL" pnpm exec playwright test "$@"
