#!/usr/bin/env bash
#
# THE LIVE ACT e2es — the real api, the walk database, signed in as the role the row names.
#
# ## 🔴 WHY THIS IS A SCRIPT AND NOT A ROUTINE SOMEBODY REMEMBERS
#
# Decision 206 says every capture and every act e2e runs against the REAL api on a from-empty +
# seed + top-up database. `check:live-e2e` holds the shape of that — no `page.route` inside
# `e2e/live/`, no live sign-in outside it — and it cannot see the one thing that went wrong:
# **which database the api on port 4000 was talking to.**
#
# The api reads its OWN `.env` unless something overrides it. `set -a; . walk.env` does not win
# over it; only `npx dotenv -e <env> -- node dist/src/main.js` does. A live run started the wrong
# way signs in, finds the demo accounts (they exist in both databases), passes every assertion —
# and has been writing «تجربة المشية» rows into the owner's dev database the whole time.
#
# ⟶ So the check is here, before anything starts, and `check:live-e2e-database` asserts that it
#   stays here.
#
# ## ⛔ WHAT IT NEVER DOES
#
#   · It never prints, writes or reads a password. `LIVE_PASSWORD` is read from the environment
#     and passed through; nothing echoes it and nothing persists it.
#   · It never reads `.env`. The api is given an env file the CALLER names.
#   · It never touches the owner's `ibms` or `ibms_test` databases — it refuses to start if the
#     URL names one.
#
# Usage:
#   DATABASE_URL=…ibms_walk  WALK_ENV=/path/to/walk.env  LIVE_PASSWORD=…  bash scripts/live-e2e.sh [spec …]
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# ── 1. THE DATABASE, BEFORE ANYTHING STARTS ───────────────────────────────────────────────────
#
# ⚠️ ONLY THE DATABASE NAME IS READ — the path segment of the URL. The user, host and password
# are never parsed, never compared and never printed.
: "${DATABASE_URL:?DATABASE_URL is not set. The live acts need the WALK database; this script will not guess.}"

db="$(printf '%s' "$DATABASE_URL" | sed -E 's#^[^/]*//[^/]*/##; s#\?.*$##')"

if [ "$db" != "ibms_walk" ]; then
  echo "REFUSED: the live act e2es run against ibms_walk and this URL names '$db'." >&2
  echo "" >&2
  echo "  ibms       is the owner's DEV database — a live run against it writes walk records" >&2
  echo "             into her own data, which is what happened once and is why this exists." >&2
  echo "  ibms_test  is the api e2e database, which is cumulative and not seeded for a walk." >&2
  echo "" >&2
  echo "Rebuild the walk database first:  bash scripts/rebuild-walk.sh" >&2
  exit 1
fi

# ── 2. THE PASSWORD, WITHOUT EVER NAMING IT ───────────────────────────────────────────────────
#
# ⛔ The test is for PRESENCE. The value is never echoed, never written and never compared to
# anything; `liveStackReason()` is what reports its absence to a reader.
if [ -z "${LIVE_PASSWORD:-}" ]; then
  echo "REFUSED: LIVE_PASSWORD is not set, so every live spec would report 'skipped'." >&2
  echo "A skip proves nothing, which is the move message 77 was written about." >&2
  exit 1
fi

: "${WALK_ENV:?WALK_ENV must name the env file the api is started with (never .env).}"
if [ ! -r "$WALK_ENV" ]; then
  echo "REFUSED: WALK_ENV='$WALK_ENV' is not readable." >&2
  exit 1
fi

# ⛔ AND THE ENV FILE MUST NAME THE WALK DATABASE TOO. `DATABASE_URL` above is what this shell
# sees; the api is started from the FILE, and the two disagreeing is exactly the fault.
if ! grep -q 'ibms_walk' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV does not name ibms_walk, so the api would start on another database" >&2
  echo "even though this shell's DATABASE_URL is correct. That disagreement IS the recorded fault." >&2
  exit 1
fi

# ── 3. THE API, STARTED THE ONLY WAY THAT WINS ────────────────────────────────────────────────
API_LOG="${TMPDIR:-/tmp}/ibms-live-api.log"
echo "== building the api"
npm run build -w api > "$API_LOG" 2>&1 || { tail -20 "$API_LOG"; exit 1; }

echo "== starting the api on the walk database"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- node dist/src/main.js >> "$API_LOG" 2>&1 ) &
API_PID=$!
# shellcheck disable=SC2064
trap "kill $API_PID 2>/dev/null; exit" INT TERM EXIT

for _ in $(seq 1 60); do
  if curl -fsS http://localhost:4000/health > /dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS http://localhost:4000/health > /dev/null 2>&1; then
  echo "REFUSED: the api did not come up. Last lines:" >&2
  tail -20 "$API_LOG" >&2
  exit 1
fi

# ── 4. THE STATE A REBUILD LEAVES BEHIND ──────────────────────────────────────────────────────
#
# 🔴 TWO THINGS OUTLIVE A REBUILT DATABASE AND BOTH BREAK THE SIGN-IN, measured 23 December:
#
#   1. `test-results/live-secrets.json` caches the TOTP secret this harness enrolled, PER ACTOR.
#      A rebuilt database has new credentials, so a cached secret authenticates nothing — and the
#      harness refuses to re-enrol an account the api reports as already enrolled. Five specs
#      failed with «already enrolled with a secret this run cannot recover», which is the harness
#      telling the truth about a file nobody cleared.
#   2. The demo accounts are seeded with `mfaEnabled` and a secret the seed never shows anyone.
#      `demo:release` is the documented repair — the error message above names it by name.
#
# ⟶ Both are done HERE rather than remembered, because a stale cache reads as a broken product.
#
# ⛔ `demo:release` TOUCHES THE WALK DATABASE ONLY. The refusal at the top of this script has
# already proved which database that is; the command is run through the same env file.
echo "== clearing the harness's secret cache (a rebuild invalidates every cached secret)"
rm -f apps/web/test-results/live-secrets.json

# ⛔ AND `demo:release` IS DELIBERATELY NOT RUN HERE — MEASURED, 23 December.
#
# The first draft ran it, reasoning that the demo accounts are seeded with `mfaEnabled` and a
# secret nobody can recover. ⟶ **It made things worse: 50 failed against the previous run's 32
# PASSED.** Releasing the second factor means the sign-in no longer asks for a code at all, and
# `signInLive` waits 15s for a one-time-code box that will never appear — on every single spec.
#
# ⚠️ THE STALE FILE WAS THE WHOLE FAULT. `ensureEnrolled` enrols the account itself and caches the
# secret; what broke the earlier run was a cache written against a DIFFERENT database, which the
# `rm` above removes. A freshly seeded database needs nothing else.
#
# ⛔ The release stays available for the state its own message names — «already enrolled with a
# secret this run cannot recover» on a database nobody has just rebuilt — and is run by hand then.

# ── 5. THE SPECS ──────────────────────────────────────────────────────────────────────────────
echo "== running the live acts"
if [ "$#" -gt 0 ]; then
  ( cd apps/web && npx playwright test --project=chromium "$@" )
else
  ( cd apps/web && npx playwright test --project=chromium e2e/live )
fi
rc=$?

echo "== done (rc=$rc)"
exit "$rc"
