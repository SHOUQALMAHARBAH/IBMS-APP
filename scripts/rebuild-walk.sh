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

# 🔴 THE WALK ENV MAY NOT CARRY THIS RUN'S OWN SECRET — MEASURED, 23 December, AND IT WAS THE
# ORIGINAL DEFECT.
#
# `walk.env` held a 20-character `DEMO_PASSWORD`, and `dotenv -e <file>` OVERRIDES the environment
# it is given. So `rebuild-walk.sh` seeded the demo accounts with the FILE's value while
# `live-e2e.sh` signed in with the one generated for the run — two different secrets, and every
# sign-in refused. ⚠️ Eight runs were spent downstream of that, each finding a real but smaller
# fault on the way.
#
# ⛔ AND THE BRIEF FORBIDS IT OUTRIGHT: the throwaway is exported for one run and «never written
# to a file». A guard is how that stops being a thing somebody remembers.
#
# ⚠️ `PORT`, `WEB_ORIGIN` and `NEXT_PUBLIC_API_URL` are refused for the same mechanical reason:
# the runner exports them so the api, the browser bundle and CORS agree, and a value in the file
# silently wins over all three.
for _forbidden in DEMO_PASSWORD LIVE_PASSWORD PORT WEB_ORIGIN NEXT_PUBLIC_API_URL; do
  if grep -qE "^[[:space:]]*${_forbidden}=" "$WALK_ENV"; then
    echo "REFUSED: $WALK_ENV declares ${_forbidden}." >&2
    echo "   \`dotenv -e\` overrides the environment, so a value there wins over the one this" >&2
    echo "   run exports. Remove the line." >&2
    exit 1
  fi
done

# 🔴 AND A VARIABLE THE WALK ENV DOES *NOT* DECLARE IS THE OTHER HALF OF THE SAME FAULT —
# MEASURED, 25 December, AND IT REACHED THE OWNER'S DEV DATABASE.
#
# The block above refuses five variables because `dotenv -e` OVERRIDES the environment. This one
# refuses an ABSENCE, for the opposite mechanism and the same consequence: `AppModule` imports
# `ConfigModule.forRoot({ envFilePath: ['../../.env', '.env'] })`, and `@nestjs/config` fills in
# every key that is not already set. ⟶ So a walk env that omits `APP_DATABASE_URL` does not leave
# the api without one — it hands it `.env`'s, **which names `ibms` on 5433**.
#
# ⚠️ WHAT THAT LOOKED LIKE, because it did not look like a wrong database. `seed:demo` created 41
# users in `ibms_walk` and every actor login then answered **500**: the user LOOKUP runs inside
# `runUnscoped('auth-bootstrap')`, which routes to the OWNER client and found the row, and the
# refresh-token write that follows runs on the APP client — in the dev database, where that user
# does not exist. ⟶ `Foreign key constraint violated: RefreshToken_userId_fkey`, 22 times, read
# for twenty minutes as a seeding defect. ⛔ NOTHING PERSISTED (every one of the 22 aborted on the
# constraint, and `pg_stat_user_tables` on the dev database shows no other table written at all)
# — but the api was READING her data, and the next write that did not happen to violate an FK
# would have landed in it.
#
# ⛔ THE FIX IS NOT «SET IT IN THE RUNNER». The runner cannot know the non-owner role's password,
# and exporting a guess would be the same defect wearing the other hat. The walk env DECLARES it,
# naming `ibms_walk`, and this refuses anything else.
if ! grep -qE '^[[:space:]]*APP_DATABASE_URL=' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV declares no APP_DATABASE_URL." >&2
  echo "   Nest loads ../../.env for every key the walk env leaves unset, and THAT file's" >&2
  echo "   APP_DATABASE_URL names the owner's dev database. An absent line is not 'no app" >&2
  echo "   connection' — it is 'the owner's dev database'. Declare it, naming ibms_walk." >&2
  exit 1
fi
if ! grep -qE '^[[:space:]]*APP_DATABASE_URL=.*ibms_walk' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV's APP_DATABASE_URL does not name ibms_walk." >&2
  echo "   The api would read and write through it on another database while DATABASE_URL" >&2
  echo "   pointed here, which is the 25 December fault exactly." >&2
  exit 1
fi

# 🔴 ENOUGH MEMORY TO FINISH — MEASURED, 23 December, AFTER TWO RUNS DIED FOR THIS.
#
# `seed:demo` drives the real api through vitest for ~18 minutes and is the heaviest thing this
# repository runs. Runs 18 and 19 both produced a 57-byte step log — the vitest banner and nothing
# else — because the host was down to **226 MB free of 8 GB**, with eighteen node processes alive
# and ~1.5 GB of them orphaned by earlier runs.
#
# ⚠️ THAT IS THE RECORDED OOM SIGNATURE WEARING ANOTHER COSTUME: no error, no stack, just a
# process that stops. A run that starts here spends twenty-five minutes rebuilding a database
# before it finds out.
#
# ⛔ NOTHING IS KILLED. Which processes may be stopped is not this script's judgement — port 4000
# on this machine has been somebody's since 00:50 — so it REFUSES and says what to look at.
if command -v powershell > /dev/null 2>&1; then
  free_mb="$(powershell -NoProfile -Command     '[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)' 2>/dev/null     | tr -d '
')"
  # ⚠️ THE READING IS CLEANED AND THE COMPARISON IS NOT SILENCED.
  #
  # 🔴 The first version built the substitution across two lines, so `free_mb` came back carrying
  # a CR. `[ "936\r" -lt 1200 ]` then ERRORED, the `2>/dev/null` on the test hid the error, the
  # `&&` chain went false, and the guard printed the figure and let the run through at 936 MB.
  # ⛔ A guard that cannot run has checked nothing — this repository's own words, on its own hook.
  free_mb="$(printf '%s' "$free_mb" | tr -cd '0-9')"
  if [ -z "$free_mb" ]; then
    echo "REFUSED: could not read how much memory is free." >&2
    exit 1
  fi
  # ⚠️ THE FLOOR IS BRACKETED, NOT PRECISE, AND SAYS SO — AND THE BRACKET HAS NARROWED.
  #
  # This comment used to read «killed at 226 MB, completed at 1249 MB; there is no measurement
  # between». 🔴 There are nine now, all from message 77's own live runs, and every one of them
  # COMPLETED a full rebuild-and-run: **841 · 1000 · 1040 · 1044 · 1112 · 1167 · 1206 · 1262 ·
  # 1353 MB** (measured 2026-12-22 → 2026-12-24, on an 8 GB host where the agent itself holds a
  # gigabyte). ⚠️ And the one run that started at **936 MB** and died owes nothing to memory — it
  # died on `CACError: Unknown option --poolOptions`, which is why a figure printed beside a
  # failure is not its cause.
  #
  # ⛔ THE DEFAULT IS NOT LOWERED TO 841. A floor is cheap and an OOM kill is twenty minutes and a
  # 57-byte log, and the level at which the seed actually dies is still unmeasured between 226 and
  # 841. ⟶ So the default stays where it is KNOWN to work and the measured range is written down,
  # which is what a caller needs in order to override it honestly.
  #
  # ⛔ OVERRIDABLE, because the floor exists to catch a machine loaded with LEFTOVERS — and a
  # caller who has just proved there are none (no stray listener, one agent, nothing on the
  # runner's ports) knows something this script cannot measure. `WALK_MEMORY_FLOOR_MB=860`.
  # ⚠️ And the reading MOVES: 963 → 892 → 713 → 1113 MB inside ten minutes on an otherwise idle
  # host, so a refusal is worth re-reading before it is argued with.
  floor_mb="${WALK_MEMORY_FLOOR_MB:-1200}"
  if [ "$free_mb" -lt "$floor_mb" ]; then
    echo "REFUSED: only ${free_mb} MB of memory is free (floor ${floor_mb})." >&2
    echo "   The demo seed runs the real api under vitest for about eighteen minutes and is" >&2
    echo "   killed without a message when the host runs out — a 57-byte step log and nothing" >&2
    echo "   else. Close what you can, or look for node processes left by an earlier run." >&2
    exit 1
  fi
  echo "== memory: ${free_mb} MB free"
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

# 🔴 EVERY STEP RUNS THROUGH `step`, BECAUSE `cmd | tail -N` HIDES `cmd`'s EXIT CODE.
#
# This script first wrote each step as `( … 2>&1 | tail -6 ) || exit 1`, and `||` then tested
# `tail`, which succeeds whatever the seeder did. Measured 23 December: the demo seed FAILED and
# the run carried on to the live specs, whose own failures then read as a sign-in defect. That is
# this repository's own «never pipe a command whose exit code is the evidence», committed by the
# script written to make the walk database trustworthy.
#
# ⟶ The output goes to a FILE, the command's own status is what is tested, and the tail is
#   printed only on failure — where a long one is wanted — so a green run stays short.
STEP_LOG_DIR="${TMPDIR:-/tmp}/walk-steps.$$"
mkdir -p "$STEP_LOG_DIR"

step() {
  local name="$1"; shift
  local log="$STEP_LOG_DIR/$(printf '%s' "$name" | tr -cd 'a-z0-9')-step.log"
  echo "== $name"
  if ( "$@" > "$log" 2>&1 ); then
    tail -3 "$log"
    return 0
  fi
  echo "   🔴 FAILED — the last 40 lines:" >&2
  tail -40 "$log" >&2
  exit 1
}

in_db()  { ( cd packages/db && npx dotenv -e "$WALK_ENV" -- "$@" ); }
in_api() { ( cd apps/api   && npx dotenv -e "$WALK_ENV" -- "$@" ); }

step "migrate" in_db npx prisma migrate deploy

step "seed (roles + the permission catalogue)" in_db npx prisma db seed

step "seed:demo (two offices, through the real HTTP api's own service layer)"   in_api npx vitest run --config ./scripts/seed-demo.vitest.config.ts

step "top-up" in_api npx vitest run --config ./scripts/seed-demo-topup.vitest.config.ts

echo "== DONE — ibms_walk is built from nothing, seeded and topped up."
