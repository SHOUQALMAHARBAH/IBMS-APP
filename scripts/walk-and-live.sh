#!/usr/bin/env bash
#
# THE WHOLE LIVE PROOF IN ONE PROCESS — build the walk database, then run the act e2es against it.
#
# ## 🔴 WHY THE TWO HALVES ARE ONE SCRIPT
#
# `rebuild-walk.sh` seeds the demo accounts with `DEMO_PASSWORD`; `live-e2e.sh` signs in with
# `LIVE_PASSWORD`. **They must be the same value**, and nothing anywhere checks that they are — a
# run where they differ rebuilds a perfectly good database and then fails every sign-in, which
# reads like a broken product rather than a mismatched variable.
#
# ⟶ So the value is generated ONCE, here, and both halves inherit it from this process.
#
# ## ⛔ AND IT NEVER LEAVES THE PROCESS
#
#   · Generated from `crypto.randomBytes`, not typed and not stored.
#   · Never echoed. Never written to a file. Never passed as an argument (arguments are visible in
#     the process table); both halves read it from the environment.
#   · It dies with this shell. A later run generates a new one, which is why the two halves cannot
#     be run separately by hand without supplying one.
#
# ⛔ IT IS NOT THE OWNER'S PASSWORD AND CANNOT BE. It only ever reaches `ibms_walk`, a throwaway
# this script drops and rebuilds; her own accounts are on another cluster entirely.
#
# Usage:  WALK_ENV=/path/to/walk.env bash scripts/walk-and-live.sh [spec …]
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

: "${WALK_ENV:?WALK_ENV must name the env file the walk database is described by (never .env).}"

# ── THE THROWAWAY, GENERATED IN THIS PROCESS ──────────────────────────────────────────────────
#
# ⚠️ 18 random bytes as base64url: no shell metacharacters, no quoting hazard, and long enough
# that the seed's own strength check passes without anybody choosing anything.
_v="$(node -e 'process.stdout.write(require("crypto").randomBytes(18).toString("base64url"))')"
if [ -z "$_v" ]; then
  echo "REFUSED: could not generate a throwaway value." >&2
  exit 1
fi
export DEMO_PASSWORD="$_v"
export LIVE_PASSWORD="$_v"
unset _v
echo "== generated a throwaway for this run (${#DEMO_PASSWORD} characters; not printed, not stored)"

# ── THE DATABASE ──────────────────────────────────────────────────────────────────────────────
bash scripts/rebuild-walk.sh || exit 1

# ── THE ACTS ──────────────────────────────────────────────────────────────────────────────────
#
# ⚠️ `DATABASE_URL` is handed to the runner so its own refusal can read the database name. It is
# taken from the env FILE rather than from this shell, which is the pairing that matters: the api
# is started from that file, and the two disagreeing is the recorded fault.
DATABASE_URL="$(sed -nE 's/^DATABASE_URL=["'"'"']?([^"'"'"']*)["'"'"']?$/\1/p' "$WALK_ENV" | head -1)"
export DATABASE_URL
if [ -z "$DATABASE_URL" ]; then
  echo "REFUSED: $WALK_ENV declares no DATABASE_URL." >&2
  exit 1
fi

bash scripts/live-e2e.sh "$@"
