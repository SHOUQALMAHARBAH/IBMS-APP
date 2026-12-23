#!/usr/bin/env bash
#
# THE WALK DATABASE, FROM NOTHING — migrations, seed, demo seed, top-up.
#
# ## What this is for
#
# Decision 206: every capture and every act e2e runs against the REAL api on a from-empty + seed +
# top-up database, signed in as the role the row names. `scripts/from-empty.sh` proves the
# MIGRATIONS run from nothing and drops its database in a trap, which is the right shape for a
# migration check and the wrong one for a walk: the live acts sign in and have to find seeded rows.
#
# ⟶ So the walk needs a database that OUTLIVES the run, and this is the one place that builds it.
#
# ## ⛔ WHERE IT LIVES, AND WHY THAT IS NOT AN ACCIDENT
#
# `ibms_walk` sits on the **db-test cluster** (published on 5434), never on the dev cluster (5433)
# that holds the owner's `ibms`. Measured 2026-12-23: that cluster's databases are `ibms_test` and
# `ibms_walk` and nothing else, so a mistake here cannot reach her data even in principle. The
# separation is structural rather than careful.
#
# ⛔ AND IT DROPS `ibms_walk` AND NOTHING ELSE. The name is a literal below, not a variable, so no
# expansion can widen it.
#
# ## ⛔ THE PASSWORD
#
# `DEMO_PASSWORD` is read from the environment and passed through. ⛔ It is never printed, never
# written to a file, and never defaulted — `seed:demo` already refuses to start without one,
# because the password it used to carry was a literal in this repository. Generate a throwaway for
# the run and let it die with the shell:
#
#   export DEMO_PASSWORD="$(node -e 'process.stdout.write(require("crypto").randomBytes(18).toString("base64url"))')"
#   export LIVE_PASSWORD="$DEMO_PASSWORD"
#   bash scripts/rebuild-walk.sh && bash scripts/live-e2e.sh
#
# Usage:  WALK_ENV=/path/to/walk.env DEMO_PASSWORD=… bash scripts/rebuild-walk.sh
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

: "${WALK_ENV:?WALK_ENV must name the env file the walk database is described by (never .env).}"
if [ ! -r "$WALK_ENV" ]; then
  echo "REFUSED: WALK_ENV='$WALK_ENV' is not readable." >&2
  exit 1
fi

# ⚠️ ONLY THE DATABASE NAME IS READ from the file — never a user, host or password.
if ! grep -q 'ibms_walk' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV does not name ibms_walk." >&2
  exit 1
fi
if grep -qE '/(ibms|ibms_test)\?' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV names the owner's dev database or the api e2e database." >&2
  exit 1
fi

if [ -z "${DEMO_PASSWORD:-}" ]; then
  echo "REFUSED: DEMO_PASSWORD is not set. Generate a throwaway for this run — see the header." >&2
  exit 1
fi

# The ADMIN connection, on the db-test cluster's own maintenance database. ⛔ `ibms_walk` is a
# literal everywhere below.
ADMIN="${WALK_ADMIN_URL:-postgresql://ibms:ibms@localhost:5434/ibms_test?schema=public}"
admin_db="$(printf '%s' "$ADMIN" | sed -E 's#^[^/]*//[^/]*/##; s#\?.*$##')"
if [ "$admin_db" = "ibms" ]; then
  echo "REFUSED: the admin connection names the owner's dev database." >&2
  exit 1
fi

echo "== drop + create ibms_walk"
node packages/db/scripts/scratch-sql.mjs "$ADMIN" \
  "DROP DATABASE IF EXISTS ibms_walk WITH (FORCE)" > /dev/null || exit 1
node packages/db/scripts/scratch-sql.mjs "$ADMIN" \
  "CREATE DATABASE ibms_walk" > /dev/null || exit 1

echo "== migrate"
( cd packages/db && npx dotenv -e "$WALK_ENV" -- npx prisma migrate deploy 2>&1 | tail -2 ) || exit 1

echo "== seed (roles + the permission catalogue)"
( cd packages/db && npx dotenv -e "$WALK_ENV" -- npx prisma db seed 2>&1 | tail -3 ) || exit 1

echo "== seed:demo (two offices, through the real HTTP api's own service layer)"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- \
    npx vitest run --config ./scripts/seed-demo.vitest.config.ts 2>&1 | tail -6 ) || exit 1

echo "== top-up"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- \
    npx vitest run --config ./scripts/seed-demo-topup.vitest.config.ts 2>&1 | tail -6 ) || exit 1

echo "== DONE — ibms_walk is built from nothing, seeded and topped up."
