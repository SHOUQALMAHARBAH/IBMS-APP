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

echo "== building the web (so the acts photograph THIS commit)"
npm run build -w web > "$WEB_LOG" 2>&1 || { tail -25 "$WEB_LOG"; exit 1; }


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
trap "kill $API_PID $WEB_PID 2>/dev/null; exit" INT TERM EXIT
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
  ( cd apps/web && npx playwright test --project=chromium e2e/live )
fi
rc=$?

echo "== done (rc=$rc)"
exit "$rc"
