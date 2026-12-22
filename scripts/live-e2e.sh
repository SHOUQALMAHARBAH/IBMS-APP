#!/usr/bin/env bash
#
# THE LIVE ACT e2e RUN — OWNER DECISION 206 CLAUSES 3 AND 4.
#
# ## What it is
#
# Playwright, against a RUNNING api and a RUNNING web, on a database built from nothing and
# seeded + topped up. ⛔ No `page.route` anywhere in it; `npm run check:live-e2e` refuses one.
#
# ## 🔴 WHY IT RELEASES THE DEMO LOGINS FIRST, AND WHY THAT IS NOT OPTIONAL
#
# `seed:demo` leaves every demo account with `mfaEnabled = false` and NO credential — the only
# state `POST /auth/login` issues a session for. The harness then pairs an authenticator and keeps
# the secret FOR THAT PROCESS. On the next run the account is already enrolled, login answers
# `mfaRequired` instead of a session, and the secret cannot be recovered: it is encrypted at rest
# with a key the test does not hold.
#
# ⟶ So the run starts by clearing every demo account's second factor, which is exactly what
#   `demo:release` was built for («the repair for "I entered the correct code and it says the code
#   is wrong"»). ⛔ Passwords are untouched by it, and so is every non-demo account.
#
# ⚠️ AND IT IS A STEP OF THE RUN RATHER THAN A NOTE IN A README, because the failure it prevents
# reads as a product defect: «sign-in failed» on every live spec at once.
#
# ## Usage
#
#   WALK_ENV=/path/to/walk.env bash scripts/live-e2e.sh [playwright args]
#
# `WALK_ENV` names the env file the walk database and the api were started with — it is what
# carries `DATABASE_URL` and `DEMO_PASSWORD`. ⛔ It is never `.env`: these specs create and delete
# records, and the owner's development database is not a test fixture.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

: "${WALK_ENV:?WALK_ENV must name the env file the walk database was built with (never .env).}"
API_URL="${LIVE_API_URL:-http://localhost:4000}"
WEB_URL="${PLAYWRIGHT_BASE_URL:-http://localhost:3000}"

say() { printf '\n== %s\n' "$*"; }

if grep -qE '^DATABASE_URL=.*/(ibms)(\?|$)' "$WALK_ENV"; then
  echo "REFUSED: $WALK_ENV points at the DEV database (…/ibms). The live specs create and delete" >&2
  echo "records; build a throwaway database instead — see docs/owner-steps-after-77.md." >&2
  exit 2
fi

say "the api must be answering at $API_URL"
curl -fsS -m 5 "$API_URL/health" >/dev/null || {
  echo "REFUSED: no api at $API_URL." >&2
  exit 2
}

say "the web must be answering at $WEB_URL"
curl -fsS -m 5 -o /dev/null "$WEB_URL/login" || {
  echo "REFUSED: no web at $WEB_URL." >&2
  exit 2
}

say "releasing every demo account's second factor (passwords untouched)"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- npx vitest run \
    --config ./scripts/release-demo-logins.vitest.config.ts 2>&1 | tail -4 )

# 🔴 AND THE PROVIDER OPERATOR, WHICH `demo:release` CANNOT REACH — it matches the `demo.` prefix
# and `operator@ibms.local` is not one. That is the whole reason `operator:release` exists
# (message 76), and this run met it on its SECOND pass: the first enrolled the operator, the
# second found an account whose secret is encrypted at rest and threw the harness's own error
# message telling me to run exactly this.
#
# ⛔ Passwords are untouched by it, and it refuses NODE_ENV=production before it reads anything.
say "releasing the provider operator's second factor (demo:release cannot reach it)"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- npx vitest run \
    --config ./scripts/release-operator-login.vitest.config.ts 2>&1 | tail -4 )

# 🔴 THE BELL CLEARS WHEN IT IS READ, AND THAT MAKES ITS ACT e2e A ONE-SHOT — walk findings O17
# and S6. `notification.service.ts` says so in its own words: «nothing the reader DOES removes it.
# It clears when they see it», and `OfficeLegalValueNotice` is the row that records the seeing.
#
# ⟶ MEASURED: the office administrator's bell read «13 بحاجة إلى انتباه» on the first run of this
#   harness and «لا شيء يحتاج إلى انتباه» on every run after it, because the first run had opened
#   the panel. A spec asserting the SHAPE of a notice would then pass once and fail for ever.
#
# ⛔ THIS IS A FIXTURE RESET ON THE WALK DATABASE, NOT A PRODUCT CHANGE. It is the same thing
# `demo:release` does for a second factor nobody can answer: put the database back in the state a
# person would meet. ⚠️ And it is bounded to this script's own `WALK_ENV`, which the top of this
# file has already refused to run against the dev database.
say "un-reading the bell, so its notices can be observed again"
docker exec ibms-app-db-test-1 psql -U ibms -d ibms_walk -c \
  'DELETE FROM "OfficeLegalValueNotice";' >/dev/null 2>&1 \
  && echo "  the office legal-value notices are unacknowledged again" \
  || echo "  (could not reach the walk database to un-read the bell — the bell specs will say so)"

# ⚠️ READ FROM THE ENV FILE rather than asked for again: the password the harness signs in with
# MUST be the one that database was seeded with, and a second source for it is a second chance to
# be wrong about it. ⛔ It is not echoed.
LIVE_PASSWORD="$(grep -E '^DEMO_PASSWORD=' "$WALK_ENV" | head -1 | cut -d= -f2-)"
if [ -z "$LIVE_PASSWORD" ]; then
  echo "REFUSED: $WALK_ENV carries no DEMO_PASSWORD, so no live spec can sign in." >&2
  exit 2
fi

say "playwright — apps/web/e2e/live"
cd apps/web
LIVE_PASSWORD="$LIVE_PASSWORD" \
PLAYWRIGHT_BASE_URL="$WEB_URL" \
LIVE_API_URL="$API_URL" \
  npx playwright test e2e/live --reporter=list --workers=1 "$@"
