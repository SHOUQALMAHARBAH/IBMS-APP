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

# 🔴 ONE RUN AT A TIME — MEASURED, 23 December, AND THE MISTAKE WAS MINE.
#
# Run 18 was started while run 17's specs were still going. It DROPPED AND RECREATED `ibms_walk`
# underneath them, so thirteen specs then failed with «already enrolled with a secret this run
# cannot recover» — they were meeting accounts a different run had just seeded. ⚠️ Every one of
# those thirteen failures was about the overlap and none was about the product, which is the worst
# kind of red: it reads as a finding.
#
# ⛔ THE LOCK IS A DIRECTORY, because `mkdir` is atomic and a lock file written with `>` is not:
# two runs a second apart would both see no file and both create one.
LOCK="${TMPDIR:-/tmp}/ibms-live-e2e.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "REFUSED: another live run holds $LOCK." >&2
  echo "   A second run rebuilds the walk database under the first, and its specs then fail" >&2
  echo "   for a reason that has nothing to do with the product. Wait for it, or remove the" >&2
  echo "   directory if you are certain nothing is running." >&2
  exit 1
fi
# ⚠️ RELEASED ON EVERY EXIT, including a kill: a lock that outlives its run is a lock that
# refuses the next honest one.
trap 'rmdir "$LOCK" 2>/dev/null || true' EXIT

echo "== building the api"
npm run build -w api > "$API_LOG" 2>&1 || { tail -20 "$API_LOG"; exit 1; }

# 🔴 AND THE WEB, WHICH THIS SCRIPT DID NOT BUILD — MEASURED, 23 December.
#
# Playwright's `webServer` runs `next start`, which serves whatever `.next` was last built. The
# config's own comment says «turbo's task graph already built web before this runs — just start
# it», and that is true of `npm run e2e`; this script is not that path. ⚠️ So every live act in
# this session ran against a build that predated the day's web changes, and a screen could be
# fixed, committed and still photographed broken.
#
# ⛔ A LIVE ACT AGAINST A STALE BUILD IS A PHOTOGRAPH OF YESTERDAY'S PRODUCT, filed as evidence
# about today's. That is decision 206's own subject wearing a different coat.
WEB_LOG="${TMPDIR:-/tmp}/ibms-live-web.log"
# 🔴 AND THE RUNNER SERVES THAT BUILD ITSELF, ON ITS OWN PORT — MEASURED, 23 December.
#
# `playwright.config.ts` sets `reuseExistingServer: !process.env.CI`, so a `next start` already
# listening on 3000 is REUSED. Measured: one was, from an earlier run, serving chunk names from an
# OLDER build — so every page load answered **500 Internal Server Error** for its own JavaScript,
# React never hydrated, and the sign-in form stayed the plain HTML one. Four runs read that as
# «the one-time-code box never appeared».
#
# ⛔ AND THE STALE SERVER IS NOT KILLED. Port 3000 may be the owner's own `npm run dev`, and a
# test harness that kills a developer's server to make its own run tidy is worse than the
# flake it is fixing.
#
# ⟶ Its own port, its own process, and `PLAYWRIGHT_BASE_URL` — which the config already honours
#   by leaving `webServer` undefined. Nothing is reused and nothing of anybody else's is touched.
# 🔴 ITS OWN API PORT, AND THIS IS THE ROOT CAUSE OF A WHOLE AFTERNOON — MEASURED, 23 December.
#
# `main.ts` listens on `process.env.PORT ?? 4000`, and the runner started its api with no PORT —
# so it tried to bind 4000. Measured with `Get-NetTCPConnection`: **a process had held 4000 since
# 00:50 that morning**, hours before this session began. The runner's own api could not bind, the
# health check passed anyway (something WAS answering), and every live act of the day talked to a
# pre-existing api — pointed at a database nobody here chose, and with `WEB_ORIGIN` unset for it.
#
# ⚠️ THAT IS WHY THE CORS REFUSAL SURVIVED THE CORS FIX: the fix exported `WEB_ORIGIN` for an api
# this script never managed to start.
#
# ⛔ AND THE OTHER PROCESS IS NOT KILLED. Port 4000 is where this product's own `npm run dev`
# listens; a harness that kills a developer's api to make its own run tidy is worse than the flake
# it is fixing — the same reason port 3000 is left alone above.
LIVE_API_PORT="${LIVE_API_PORT:-4100}"
export PORT="$LIVE_API_PORT"
export LIVE_API_URL="http://localhost:${LIVE_API_PORT}"

LIVE_WEB_PORT="${LIVE_WEB_PORT:-3100}"
export PLAYWRIGHT_BASE_URL="http://localhost:${LIVE_WEB_PORT}"
# 🔴 AND THE API IS TOLD WHICH ORIGIN THAT IS — MEASURED, 23 December.
#
# `main.ts` reads `WEB_ORIGIN ?? 'http://localhost:3000'`, so serving the acts on their own port
# made the api refuse every request the BROWSER made: `/auth/refresh` blocked by CORS, the auth
# bootstrap unable to finish, and the sign-in's own `login()` fetch blocked with it.
#
# ⚠️ IT LOOKED LIKE A HYDRATION FAILURE FOR TWO RUNS. The page was serving, the markup was
# right, and `Form`'s disabled fieldset stayed disabled — so a `fill` waited 120 seconds for a
# box that would never be enabled. Proved otherwise by loading the built page directly: the
# attribute read `data-form-interactive = true` and the console named the CORS refusal.
#
# ⛔ THIS IS THE RUN'S OWN ENVIRONMENT, not a widening of the product's: the api process started
# below is this script's, on the walk database, and nothing outside it is told anything.
export WEB_ORIGIN="http://localhost:${LIVE_WEB_PORT}"
# The links the api writes for a customer (module 4) open on the web server started below.
export APP_BASE_URL="$WEB_ORIGIN"

# 🔴 AND THE BUILD IS TOLD WHICH API THE BROWSER MUST CALL.
#
# `api-client.ts` reads `process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'`, and a
# `NEXT_PUBLIC_*` value is BAKED IN AT BUILD TIME — so a build made without it sends every
# browser request to 4000 whatever port this script's api is on. ⚠️ On this machine 4000 has been
# held since 00:50 by something else, so the acts would have been driving a stranger's api through
# the product's own screens.
#
# ⛔ IT MUST BE EXPORTED BEFORE THE BUILD, not before the run: a value set afterwards reaches the
# server process and never the bundle the browser runs.
export NEXT_PUBLIC_API_URL="$LIVE_API_URL"
echo "== building the web (so the acts photograph THIS commit)"
npm run build -w web > "$WEB_LOG" 2>&1 || { tail -25 "$WEB_LOG"; exit 1; }


# 🔴 REFUSED IF THE PORT IS ALREADY HELD, and this guard is the whole lesson of the day: a health
# check answers «something is listening», never «the thing I started is listening». Without this,
# a pre-existing api passes the check and the whole run measures somebody else's process.
if curl -fsS "${LIVE_API_URL}/health" > /dev/null 2>&1; then
  echo "REFUSED: something is already listening on ${LIVE_API_URL}." >&2
  echo "   This script starts its own api on the walk database, and a health check cannot tell" >&2
  echo "   that from a process somebody else started. Stop it, or set LIVE_API_PORT." >&2
  exit 1
fi

echo "== starting the api on the walk database"
# 🔴 A SERVER IS STOPPED BY ITS TREE, NOT BY ITS WRAPPER — AND THIS COST A WHOLE RUN.
#
# `node dist/src/main.js` and `next start` are started through `npx`/`dotenv`, so `$!` is the
# WRAPPER's pid. `kill` on it takes the wrapper down and leaves the real server holding the port:
# measured 23 December, when run 25's api and web were still listening on 4100 and 3100 after the
# script had exited, and run 26 refused to start — correctly, which is how it was noticed.
#
# ⚠️ `taskkill //T` is what kills a tree on this host; `kill` is kept as the fallback so the
# script still behaves on a POSIX machine. ⛔ Both are quiet: a server that has already stopped is
# not an error, and a noisy trap hides the run's own last words.
#
# 🔴 AND ON A POSIX HOST THE FALLBACK WAS THE SAME DEFECT — MEASURED 24 December, on the first
# Linux machine to run this script (module 5's cloud session). `kill "$pid"` takes the `npx`
# wrapper down and leaves `node dist/src/main.js` and `next-server` alive: after a run that failed
# in eleven seconds both were still listening, re-parented to pid 1, and the next two runs were
# refused. ⟶ The DESCENDANTS are collected first — `pgrep -P`, walked to the leaves BEFORE
# anything is killed, because a child whose parent has died is re-parented and can no longer be
# found from the pid this script holds. ⛔ Only this script's own tree: nothing is matched by name.
descendants_of() {
  command -v pgrep > /dev/null 2>&1 || return 0
  local child
  for child in $(pgrep -P "$1" 2> /dev/null); do
    descendants_of "$child"
    echo "$child"
  done
}

stop_tree() {
  for pid in "$@"; do
    [ -n "$pid" ] || continue
    if command -v taskkill > /dev/null 2>&1; then
      taskkill //PID "$pid" //T //F > /dev/null 2>&1 || true
    fi
    local tree
    tree="$(descendants_of "$pid")"
    kill "$pid" > /dev/null 2>&1 || true
    # shellcheck disable=SC2086
    [ -z "$tree" ] || kill $tree > /dev/null 2>&1 || true
  done
  stop_ports
}

# 🔴 AND THE PID IS NOT ENOUGH ON THIS HOST, MEASURED 24 DECEMBER AFTER A CLEAN RUN.
#
# In Git Bash `$!` is an MSYS pid, and `taskkill //PID` speaks WINDOWS pids — so the paragraph
# above is right about the tree and still addressed the wrong process table. ⚠️ Measured after a
# run that exited **rc=0**: five node processes alive and BOTH ports still listening. The next run
# then refuses to start, correctly, which is the only reason anybody notices.
#
# ⟶ So the two ports this script DECLARES AS ITS OWN are released by port. ⛔ Nothing else is
#   touched: not 3000, not 4000, not the owner's dev stack — only the two the runner refuses to
#   share in the first place, which is what makes killing by port safe here rather than rude.
#
# 🔴 AND THE SAME ON LINUX, MEASURED 24 DECEMBER (MODULE 6) AFTER A RUN THAT EXITED rc=0.
# `descendants_of` walks from the pid this script holds, and that is the SUBSHELL around `npx`.
# After a twelve-act run that passed, `node …/dotenv -e … -- node dist/src/main.js` and its child
# were both alive with ppid 1: the wrapper between them and the subshell had already gone, so
# `pgrep -P` found no child to follow and the api kept port 4100. The next run was refused,
# correctly — nine minutes into rebuilding its database. ⚠️ The two runs before it had FAILED and
# were cleaned up properly, so «it works on Linux» was true of the failing path only.
# ⟶ The same remedy as Windows, by the same argument: whatever still LISTENS on the two ports
#   this script refused to share was started by this script.
stop_ports() {
  # ⚠️ `ss` IS NOT ON EVERY LINUX — MEASURED 24 DECEMBER (MODULE 19). The cloud container this was
  # run in has `lsof` and no `ss`, so the branch below was skipped in silence and the api kept
  # port 4100 after every run, passed or failed; three runs in a row were refused nine minutes
  # into rebuilding their database. Whichever of the two tools exists is used, and BOTH name only
  # what LISTENS on the two ports this script refused to share.
  local port pid
  for port in "${LIVE_API_PORT:-4100}" "${LIVE_WEB_PORT:-3100}"; do
    if command -v ss > /dev/null 2>&1; then
      for pid in $(ss -Hltnp "sport = :$port" 2> /dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
        kill "$pid" > /dev/null 2>&1 || true
      done
    elif command -v lsof > /dev/null 2>&1; then
      for pid in $(lsof -nP -t -iTCP:"$port" -sTCP:LISTEN 2> /dev/null | sort -u); do
        kill "$pid" > /dev/null 2>&1 || true
      done
    fi
  done
  command -v powershell > /dev/null 2>&1 || return 0
  powershell -NoProfile -Command "
    Get-NetTCPConnection -State Listen -LocalPort ${LIVE_API_PORT:-4100},${LIVE_WEB_PORT:-3100} \
      -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique |
      ForEach-Object { Stop-Process -Id \$_ -Force -ErrorAction SilentlyContinue }
  " > /dev/null 2>&1 || true
}

( cd apps/api && npx dotenv -e "$WALK_ENV" -- node dist/src/main.js >> "$API_LOG" 2>&1 ) &
API_PID=$!
# shellcheck disable=SC2064
# ⚠️ THE LOCK IS RELEASED HERE TOO, because a later `trap` REPLACES an earlier one for the
# same signal — the EXIT trap set with the lock above is gone the moment this line runs, and a
# lock that outlives its run refuses the next honest one.
trap "stop_tree $API_PID; rmdir \"$LOCK\" 2>/dev/null; exit" INT TERM EXIT

for _ in $(seq 1 60); do
  if curl -fsS "${LIVE_API_URL}/health" > /dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS "${LIVE_API_URL}/health" > /dev/null 2>&1; then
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

# 🔴 AND THE SECOND FACTOR IS RELEASED — MEASURED THREE TIMES, 23 December.
#
# `seed:demo` enrols every demo account with a secret it never shows anyone (`mfaEnabled = true`,
# one `MfaCredential` row — measured on the rebuilt database). `ensureEnrolled` can only enrol an
# account whose `/auth/login` returns an access token, so on a freshly seeded database it cannot
# recover or replace that secret and throws «already enrolled with a secret this run cannot
# recover» for every actor.
#
# ⚠️ THE EARLIER RUN THAT PASSED 32 SPECS WAS PASSING ON A CACHE FILE FROM A PREVIOUS DATABASE,
# which is the opposite of proof. Deleting the cache (above) is right and makes the real state
# visible; the release is what then lets the harness enrol one it knows.
#
# ⛔ IT TOUCHES THE WALK DATABASE ONLY — the refusal at the top of this script has already proved
# which database that is — and runs the release's own vitest config through the WALK env, never
# `npm run demo:release`, which hard-codes `dotenv -e ../../.env` and would release accounts on
# the owner's database.
echo "== releasing the demo accounts' second factor, so the harness can enrol one it knows"
( cd apps/api && npx dotenv -e "$WALK_ENV" --     npx vitest run --config ./scripts/release-demo-logins.vitest.config.ts 2>&1 | tail -4 )   || echo "   (the release reported nothing to release, which is also a valid state)"

# ⚠️ AND THE PROVIDER OPERATOR'S, FOR THE SAME REASON — MEASURED 24 December (module 5).
#
# The cache cleared above holds the operator's secret too, and the release above matches the
# `demo.` prefix only. So on a walk database that was NOT rebuilt since the last run, every act
# that signs in as the operator stopped at «already enrolled with a secret this run cannot
# recover» — the error names this very command. `walk-and-live.sh` never met it, because it
# rebuilds first; a second `live-e2e.sh` on the same database did, on its first provider act.
# ⛔ Through the release's own vitest config on the WALK env, never `npm run operator:release`,
# which hard-codes `dotenv -e ../../.env` — the demo release's rule, one paragraph above.
echo "== releasing the provider operator's second factor, for the same reason"
( cd apps/api && npx dotenv -e "$WALK_ENV" -- npx vitest run --config ./scripts/release-operator-login.vitest.config.ts 2>&1 | tail -4 ) || echo "   (nothing to release, which is also fine)"

# 🔴 PRE-FLIGHT: CAN THE HARNESS SIGN IN AT ALL?
#
# Measured 23 December, three runs: every live spec failed waiting fifteen seconds for the
# one-time-code box, and the saved page showed the SIGN-IN FORM still on screen — so the password
# step had not completed and no code box was ever going to appear. Fifty specs each spent fifteen
# seconds proving the same one thing, and the failure they reported named the code box, which is
# the step AFTER the one that was actually wrong.
#
# ⟶ One request, before any spec runs. It reports only the HTTP STATUS and the refusal CODE.
#   ⛔ It never prints the password, the email's password, a token or a body.
echo "== serving that build on port $LIVE_WEB_PORT (never reusing somebody else's server)"
( cd apps/web && npx next start -p "$LIVE_WEB_PORT" >> "$WEB_LOG" 2>&1 ) &
WEB_PID=$!
# ⚠️ THE TRAP NAMES BOTH, and it is set HERE rather than beside the build: the first
# version put this block before the api started, so `$API_PID` was UNBOUND and the run
# died at `set -u` with the whole database already rebuilt — twenty-five minutes for a
# variable that did not exist yet.
trap "stop_tree $API_PID $WEB_PID; rmdir \"$LOCK\" 2>/dev/null; exit" INT TERM EXIT
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:${LIVE_WEB_PORT}/login" > /dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS "http://localhost:${LIVE_WEB_PORT}/login" > /dev/null 2>&1; then
  echo "   🔴 REFUSED: the web did not come up on port $LIVE_WEB_PORT." >&2
  tail -20 "$WEB_LOG" >&2
  exit 1
fi

echo "== pre-flight: one sign-in against the real api"
pf_status="$(node -e '
const email = process.argv[1], password = process.argv[2], api = process.argv[3];
fetch(api + "/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
})
  .then(async (r) => {
    const body = await r.json().catch(() => ({}));
    /* The CODE only — never the message, which can carry an address. */
    const code = typeof body.code === "string" ? body.code : "";
    const mfa = body.mfaRequired === true ? "mfaRequired" : body.accessToken ? "token" : "neither";
    process.stdout.write(r.status + " " + mfa + " " + code);
  })
  .catch((e) => process.stdout.write("0 unreachable " + (e.code || "")));
' "demo.admin@office-a.ibms.internal" "$LIVE_PASSWORD" "${LIVE_API_URL:-http://localhost:4000}")"
echo "   -> $pf_status"

# 🔴 AND A 401 IS RECOVERABLE NOW, WHICH IT WAS NOT WHEN THIS CHECK WAS WRITTEN.
#
# ⚠️ MEASURED, 24 December: the walk database can OUTLIVE the password it was seeded with.
# `walk-and-live.sh` generates the throwaway inside one process and lets it die there — exactly
# what the brief asks of it — so a database seeded by an earlier run holds a password nothing can
# recover. `ibms_walk` was found holding 35 users, 512 customers and 32 policies with every
# sign-in refused.
#
# ⟶ `live.ts` recovers such an account through the product's OWN reset flow (forgot-password, the
#   dev reset token, reset-password) — the same path `signInProviderLive` has always used for the
#   operator, and its own paragraph calls that «more faithful than a seeded password, not less».
#   So «the harness cannot sign in» stopped being true before this check did.
#
# ⛔ THE REFUSAL BELOW STAYS. Its value is that 36 specs do not fail at one step and blame the
# next; what moves is WHEN it gives up — after the recovery the harness itself would attempt.
# ⚠️ And a recovery SPENDS NOTHING: unlike the enrolment probe further down, which is why that one
# deliberately uses office B's sales account.
case "$pf_status" in
  2*) : ;;
  *)
    echo "== pre-flight: the seeded password is refused — recovering through the product's own reset flow"
    node -e '
const [email, password, api] = process.argv.slice(1);
const post = async (path, body) => {
  const r = await fetch(api + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, body: j };
};
(async () => {
  const forgot = await post("/auth/forgot-password", { email });
  /* ⛔ THE TOKEN IS NEVER PRINTED — only whether one came back. */
  console.log("   forgot-password:", forgot.status, forgot.body.devResetToken ? "token issued" : "no token");
  if (!forgot.body.devResetToken) {
    console.log("   (the walk database must run with ENABLE_DEV_RESET_TOKEN=true)");
    process.exitCode = 1;
    return;
  }
  const reset = await post("/auth/reset-password", {
    token: forgot.body.devResetToken,
    newPassword: password,
  });
  console.log("   reset-password :", reset.status, reset.body.code || "");
  if (reset.status >= 300) process.exitCode = 1;
})().catch((e) => { console.log("   unreachable:", e.code || String(e).slice(0, 60)); process.exitCode = 1; });
' "demo.admin@office-a.ibms.internal" "$LIVE_PASSWORD" "${LIVE_API_URL:-http://localhost:4000}"
    pf_status="$(node -e '
const email = process.argv[1], password = process.argv[2], api = process.argv[3];
fetch(api + "/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
})
  .then(async (r) => {
    const body = await r.json().catch(() => ({}));
    const code = typeof body.code === "string" ? body.code : "";
    const mfa = body.mfaRequired === true ? "mfaRequired" : body.accessToken ? "token" : "neither";
    process.stdout.write(r.status + " " + mfa + " " + code);
  })
  .catch((e) => process.stdout.write("0 unreachable " + (e.code || "")));
' "demo.admin@office-a.ibms.internal" "$LIVE_PASSWORD" "${LIVE_API_URL:-http://localhost:4000}")"
    echo "   -> $pf_status (after the reset)"
    ;;
esac

# 🔴 AND THE WHOLE ENROLMENT DANCE, ONCE, BECAUSE THREE RUNS BLAMED THE WRONG STEP.
#
# `signInLive` enrols a second factor through the api and then expects the BROWSER sign-in to ask
# for a code. Every browser spec failed waiting fifteen seconds for that box while the database
# showed the account holding `mfaEnabled = true` and one credential — so the two halves disagreed
# and nothing said which was lying. This runs the same four calls the harness makes, in order, and
# prints what each answered. ⛔ Status and refusal code only; no password, no token, no secret.
echo "== pre-flight: does enrol + verify make the next sign-in ask for a code?"
node -e '
const [email, password, api] = process.argv.slice(1);
const { authenticator } = require("otplib");
const post = async (path, body, token) => {
  const r = await fetch(api + path, {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" },
      token ? { authorization: "Bearer " + token } : {}),
    body: JSON.stringify(body ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, body: j };
};
(async () => {
  const first = await post("/auth/login", { email, password });
  console.log("   login #1      :", first.status,
    first.body.mfaRequired ? "mfaRequired" : first.body.accessToken ? "token" : "neither",
    first.body.code || "");
  const token = first.body.accessToken;
  if (!token) { console.log("   (no token, so nothing to enrol with)"); return; }
  const enrol = await post("/auth/mfa/totp/enroll", null, token);
  console.log("   enroll        :", enrol.status, enrol.body.code || "");
  const uri = enrol.body.otpAuthUri || "";
  const secret = (uri.match(/[?&]secret=([^&]+)/) || [])[1];
  if (!secret) { console.log("   (no secret in the enrolment answer)"); return; }
  const verify = await post("/auth/mfa/totp/enroll/verify",
    { credentialId: enrol.body.credentialId, code: authenticator.generate(secret) }, token);
  console.log("   verify        :", verify.status, verify.body.code || "");
  const second = await post("/auth/login", { email, password });
  console.log("   login #2      :", second.status,
    second.body.mfaRequired ? "mfaRequired" : second.body.accessToken ? "token" : "neither",
    second.body.code || "");
})().catch((e) => console.log("   unreachable:", e.code || String(e).slice(0, 60)));
' "demo.sales@office-b.ibms.internal" "$LIVE_PASSWORD" "${LIVE_API_URL:-http://localhost:4000}"   2>&1 | tail -8
# ⚠️ OFFICE B's SALES ACCOUNT, AND THAT CHOICE IS LOAD-BEARING. This pre-flight SPENDS an
# enrolment, and `ensureEnrolled` cannot recover a secret it did not create — so running it
# against an account a spec later signs in as would make that spec fail with «already enrolled
# with a secret this run cannot recover», which is the totp-replay spec's own recorded warning.
# Measured: every actor in office A is used by some live spec and `dpo` is used by totp-replay.
# `User.email` is unique PER ORGANIZATION, so `demo.sales@office-b` is a different person.
case "$pf_status" in
  2*) : ;;
  *)
    echo "   🔴 REFUSED: the harness cannot sign in, so every spec would fail at the same" >&2
    echo "      step and blame the one after it. Nothing was run." >&2
    kill "$API_PID" 2>/dev/null || true
    exit 1
    ;;
esac

# ── 5. THE SPECS ──────────────────────────────────────────────────────────────────────────────
echo "== running the live acts"
# 🔴 A UTF-8 LOCALE, OR CHROMIUM CANNOT NAME AN ARABIC DOWNLOAD — MEASURED, 24 December.
#
# A cloud container runs with LANG and LC_ALL both EMPTY. With no UTF-8 locale Chromium cannot
# write a non-ASCII file name, so a download the product named «الاتفاقية الموقّعة ….pdf»
# reached the test as the literal `download` — and «a b.pdf» from the same code arrived intact,
# which is what made it read as a product defect about Arabic names. It is not one: the same
# page with `LC_ALL=C.UTF-8` names the file exactly as the product asked.
#
# ⛔ SET ONLY WHEN NOTHING IS SET. A machine that already has a locale (the owner's, a
# developer's) keeps it; this fills an absence and overrides nothing.
if [ -z "${LC_ALL:-}" ] && [ -z "${LANG:-}" ]; then
  export LC_ALL=C.UTF-8
fi
if [ "$#" -gt 0 ]; then
  # 🔴 ONE WORKER — MEASURED, 23 December. Two workers each call `ensureEnrolled` for the
  # same account, so BOTH enrol: `demo.finance@office-a` was left holding TWO `MfaCredential`
  # rows, and the sign-in that followed never reached a code box at all. ⚠️ The browser was
  # returned to an EMPTY sign-in form with an empty error slot, which is why three runs read as
  # «the code box never appears» rather than as a race over one account's second factor.
  #
  # ⛔ THE PRODUCT IS NOT CHANGED TO ABSORB IT. Two concurrent enrolments of one account is
  # something the harness does and an office does not; serialising the live acts is what makes
  # the harness honest, and a live act is slow for its own reasons anyway.
  ( cd apps/web && npx playwright test --project=chromium --workers=1 "$@" )
else
  # 🔴 AND THE SAME FLAG, BECAUSE IT WAS MISSING FROM EXACTLY THIS BRANCH FOR A DAY.
  #
  # The paragraph above was measured on 23 December and written on the branch that takes spec
  # arguments — and `walk-and-live.sh` passes NONE, so the whole-suite run, which is the one that
  # closes a row, let Playwright choose. ⚠️ It chooses from the host's free memory, so the fault
  # appeared only when the machine was idle enough: one run read «1 worker · 73 passed / 1 failed»
  # and the next «2 workers · 70 passed / 6 failed», with five of the six failing INSIDE the
  # sign-in and the sixth a real product defect the sign-ins hid.
  #
  # ⛔ A FLAG THAT REACHES ONE BRANCH OF AN `if` IS NOT A FIX. The reason is identical in both:
  # two workers each enrol the same account, and this message's own TOTP replay guard then refuses
  # the second sign-in, which is the product being right.
  ( cd apps/web && npx playwright test --project=chromium --workers=1 e2e/live )
fi
rc=$?

echo "== done (rc=$rc)"
exit "$rc"
