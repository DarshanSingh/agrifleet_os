#!/usr/bin/env bash
# Run packages/db integration tests against the running LOCAL Supabase.
#
#   pnpm db:start
#   pnpm db:test:integration
#
# Reads only the API URL and the publishable (anon) key from `supabase status`.
# The service-role/secret key is never read or exported.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if ! STATUS="$(pnpm exec supabase status -o env 2>/dev/null)"; then
  echo "Local Supabase is not running. Start it with: pnpm db:start" >&2
  exit 1
fi

get() {
  printf '%s\n' "$STATUS" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}\$/\1/p" | head -1
}

URL="$(get API_URL)"
KEY="$(get PUBLISHABLE_KEY)"
[ -n "$KEY" ] || KEY="$(get ANON_KEY)"

if [ -z "$URL" ] || [ -z "$KEY" ]; then
  echo "Could not read API_URL and PUBLISHABLE_KEY/ANON_KEY from 'supabase status -o env'." >&2
  echo "Variable names found:" >&2
  printf '%s\n' "$STATUS" | sed -n 's/^\([A-Z_]*\)=.*/  \1/p' >&2
  exit 1
fi

case "$URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "Refusing to run: API_URL is not local ($URL)." >&2; exit 1 ;;
esac

SUPABASE_URL="$URL" SUPABASE_PUBLISHABLE_KEY="$KEY" pnpm --filter @agrifleet/db test:integration
