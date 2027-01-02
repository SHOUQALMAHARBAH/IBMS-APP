#!/usr/bin/env bash
#
# FROM-EMPTY CHECK — every migration from nothing, then the seed, then drop.
#
# ## Why this exists as a script rather than as a routine somebody remembers
#
# `CLAUDE.md` has recorded "run the from-empty check" as the rule for any migration that reads
# existing rows, and it has been done by hand each time. A hand routine is one that gets skipped
# under time pressure, and the thing it catches cannot be caught any other way: both local databases
# are already populated, so a migration that only works on a database that already has rows —
# a backfill that compares against what it FOUND rather than what it was OWED, an assertion that
# needs a row to exist before it can fire — passes on dev and on db-test and fails on a deploy.
#
# It is also what proves the SEED still works from nothing. The seed's create path and its update
# path are different code, and an upsert against rows a migration already created exercises only the
# second — which is exactly how a broken seed once reached CI looking locally green.
#
# ## What it does NOT do
#
# It does not touch the dev or db-test DATABASES. It creates a throwaway database on whichever
# SERVER `FROM_EMPTY_ADMIN_URL` names (the local db-test service by default, CI's postgres service
# when CI sets it), uses it, and drops it — in a trap, so an interrupted run does not leave it behind to
# confuse the next one. It never runs `prisma migrate reset`, which refuses to run unattended and
# needs the user's explicit consent for that run.
#
# The one thing that outlives the run is the `ibms_app` ROLE, and only on a cluster where it does not
# already exist — see the note at the CREATE ROLE below. "Does not touch db-test" is therefore a claim
# about its DATABASE, not about its cluster, and is worded that way on purpose.
#
# Usage:  bash scripts/from-empty.sh
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

SCRATCH="ibms_fromempty_$$"

# WHERE THE SERVER IS, resolved rather than hard-coded. The local db-test compose service publishes
# 5434; CI's postgres SERVICE container answers on 5432 and has no container name to `docker exec`
# into. `FROM_EMPTY_ADMIN_URL` lets CI say so without this script knowing anything about CI.
ADMIN_URL="${FROM_EMPTY_ADMIN_URL:-postgresql://ibms:ibms@localhost:5434/ibms_test?schema=public}"
SCRATCH_URL="${ADMIN_URL%%/ibms_test*}/${SCRATCH}?schema=public"

say() { printf '\n== %s\n' "$*"; }

# ACCESS GOES THROUGH PRISMA, NOT psql — measured: `psql` is on PATH on neither the development
# machine (which is why this script used `docker exec`) nor in any CI step, while `PrismaClient`
# plus a URL is what CI's three existing database gates already use. `scratch-sql.mjs` reproduces
# `psql -tA`'s output shape exactly, because nineteen assertions below compare against it.
sql() { node packages/db/scripts/scratch-sql.mjs "$1" "$2"; }
psql_scratch() { sql "$SCRATCH_URL" "$1"; }
psql_admin() { sql "$ADMIN_URL" "$1"; }

cleanup() {
  sql "$ADMIN_URL" "DROP DATABASE IF EXISTS \"${SCRATCH}\" WITH (FORCE)" >/dev/null 2>&1
}
trap cleanup EXIT

# SKIPS ON A LAPTOP, REFUSES IN CI — and both halves are load-bearing.
#
# On a development machine a missing database server is not a tree with a defect, and a gate that
# goes red for an environmental reason is one everybody learns to ignore, which is how a real failure
# gets dismissed later. Same shape as `check-ci.sh`, which passes quietly when HEAD is unpushed.
#
# IN CI THAT REASONING INVERTS, and this is the half that was missing. The server is a guaranteed
# service container, so an unreachable one is a real failure — and dropping this script into a CI step
# while it could still skip would have produced a green step printing "SKIPPED" on every run forever:
# a gate that never runs, which is exactly the defect that CI step was added to fix.
#
# The skip above is right on a laptop and a LIE in CI. Dropping this script into a CI step while it
# could still skip would have produced a green step printing "SKIPPED" on every run forever: a gate
# that never runs, which is exactly the defect that CI step was added to fix. In CI the server is a
# guaranteed service container, so an unreachable one is a real failure.
if ! psql_admin 'SELECT 1' >/dev/null 2>&1; then
  if [ -n "${CI:-}" ]; then
    echo "FROM-EMPTY: the database server at ADMIN_URL is unreachable, and this is CI."
    echo "FROM-EMPTY: a skip here would be a green step that never runs the gate — the defect this"
    echo "FROM-EMPTY: step exists to fix. Check the postgres service and FROM_EMPTY_ADMIN_URL."
    exit 1
  fi
  echo "from-empty: SKIPPED — no reachable database server at ADMIN_URL."
  echo "from-empty: this is a skip, NOT a pass. Run \`docker compose up -d db-test\` and re-run"
  echo "from-empty: before claiming every migration applies from nothing."
  trap - EXIT
  exit 0
fi

say "creating the throwaway database ${SCRATCH}"
psql_admin "CREATE DATABASE \"${SCRATCH}\"" \
  || { echo "FROM-EMPTY: could not create the throwaway database"; exit 1; }

# `ibms_app` is the runtime role the privileges gate checks; the migrations grant to it by name, so
# it has to exist or the GRANT statements fail on a database built from nothing.
#
# THE ONE CLUSTER-LEVEL EFFECT, STATED BECAUSE THE TRAP CANNOT UNDO IT. `CREATE ROLE` is cluster-wide,
# not per-database, so this is the only thing here that outlives the throwaway database. Measured on
# this machine: the role already exists on the db-test cluster (`rolcanlogin = t`), so the guard is a
# no-op and nothing is created. On a cluster where it is genuinely absent it IS created and is left in
# place deliberately — dropping a role every migration grants to would break the next run, and a
# cleanup that breaks what it cleans up after is worse than the residue.
# Two plain statements instead of a `DO $$ … $$` block, deliberately: dollar-quoting would have to
# survive bash, a shell argument and whatever the Prisma client does with `$`-prefixed tokens, and
# betting on all three for a two-line conditional is a bet with no upside. A count and an `if` say
# the same thing and cannot be mangled.
if [ "$(psql_scratch "SELECT count(*) FROM pg_roles WHERE rolname = 'ibms_app'")" = "0" ]; then
  psql_scratch "CREATE ROLE ibms_app LOGIN PASSWORD 'ibms_app'" >/dev/null
fi

say "applying every migration from nothing"
DATABASE_URL="$SCRATCH_URL" npx prisma migrate deploy --schema packages/db/prisma/schema.prisma \
  || { echo "FROM-EMPTY: migrate deploy FAILED on an empty database"; exit 1; }

# 🔴 ANY YEAR, NOT `^2026` — AND THE ANCHOR WAS A TIME BOMB THIS BATCH SET OFF.
#
# This read `grep -c '^2026'`, which was true of every migration on disk the day it was written and
# silently stopped being true the moment the sequence rolled over. Message 67's three migrations are
# the first dated `2027…`, so the counter read **189 on disk against 192 applied** and this gate
# refused a correct tree with «applied count does not match the files».
#
# ⚠️ AND THE FAILURE POINTED AT THE WRONG THING, which is why it is worth the comment: the message
# says the FILES and the DATABASE disagree, so a reader's first move is to go looking for an
# unapplied migration or a stale `_prisma_migrations` row. There was neither — the gate simply
# could not see three of its own inputs.
#
# ⟶ The lesson is the same one `check:raw-controls`' and `new-permission-mark.config.spec.ts`'s
#   matchers have both taught here: **a matcher anchored on what happens to be true today reports a
#   hole as full coverage.** A year literal is the narrowest possible version of that.
#
# ⚠️ AND THE SEQUENCE'S DATES ARE NOT THE CALENDAR'S. The migration before these three is dated
# `20261231130000` while the day this ran was 2026-12-02, so these timestamps are a MONOTONIC
# SEQUENCE rather than real dates — which means the rollover was always going to arrive early and
# from a direction nobody was watching.
ON_DISK=$(ls packages/db/prisma/migrations | grep -cE '^[0-9]{14}_')
APPLIED=$(psql_scratch "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL")
say "migrations: ${APPLIED} applied / ${ON_DISK} on disk"
[ "$APPLIED" = "$ON_DISK" ] || { echo "FROM-EMPTY: applied count does not match the files"; exit 1; }

say "seeding"
# TEE'D, because one assertion below is DERIVED from what the seed itself announces rather than
# from a literal. The output still reaches the terminal unchanged.
SEED_LOG="$(mktemp)"
DATABASE_URL="$SCRATCH_URL" NODE_ENV=development npx tsx packages/db/prisma/seed.ts 2>&1 \
  | tee "$SEED_LOG" \
  || { echo "FROM-EMPTY: the SEED failed on a freshly migrated database"; exit 1; }
# `pipefail` is not assumed: with a pipe the `||` above sees tee's status, so the seed's own exit is
# checked separately through PIPESTATUS.
[ "${PIPESTATUS[0]:-0}" = "0" ] \
  || { echo "FROM-EMPTY: the SEED failed on a freshly migrated database"; exit 1; }

# THE PROVIDER'S GRANT COUNT, DERIVED FROM THE SEED'S OWN ANNOUNCEMENT.
#
# This assertion used to be a literal 11. `PROVIDER_CODES` went 11 -> 13 with the authorised
# email-integration widening, the pin never moved, and this check has been FAILING since — reported
# as green in that batch's own row, which was false. Nothing was red because this script is gated by
# `verify.sh` and by no CI step: the same way `combined-duty-projection.py` sat dead on a literal.
#
# Bumping the number would restore the script and keep the defect. So the expected figure is read
# from the line the seed already prints — `(13 permissions: …)` — and the database is asserted to
# AGREE WITH WHAT THE SEED SAID IT DID. A fourteenth provider code moves both sides together.
PROVIDER_GRANTS_ANNOUNCED="$(sed -n 's/.*PLATFORM_OPERATOR role (\([0-9]\{1,\}\) permissions:.*/\1/p' "$SEED_LOG" | head -1)"
if [ -z "$PROVIDER_GRANTS_ANNOUNCED" ]; then
  echo "FROM-EMPTY: could not read the provider role's grant count out of the seed's own output."
  echo "  The seed's wording changed, or it stopped printing that line. Do NOT replace this with a"
  echo "  literal — that is the defect this derivation replaced. Re-point the pattern at the new line."
  exit 1
fi

# ---------------------------------------------------------------------------
# The structural facts this module put in, asserted on a database built from
# nothing rather than on one that grew into the right shape.
# ---------------------------------------------------------------------------
fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then printf '  ok    %-56s %s\n' "$1" "$3"
  else
    printf '  FAIL  %-56s expected %s, got %s\n' "$1" "$2" "$3"
    # THE FIGURE MOVED, AND MOVING THE PIN IS A RECORDED DECISION — NOT A NUMBER TO BUMP.
    #
    # Eight of these assertions are pinned to figures that grow with ordinary work, and that is
    # deliberate: `PROVIDER_CODES` pinned at thirteen so a fourteenth fails until somebody records
    # it is the same instrument. The message used to read "expected 227, got 228", which invites
    # exactly the edit it exists to prevent, so it now says what a mismatch MEANS.
    printf '        ^ the figure MOVED. If that was a decision, come to scripts/from-empty.sh and\n'
    printf '          move the pin WITH THE REASON beside it. If it was not, something changed the\n'
    printf '          shape a database reaches from nothing and the pin is the only thing that saw it.\n'
    fail=1
  fi
}

say "asserting the structure"
# 227 -> 228, batch 5 group 7b: ONE code minted, `retention.extend`, granted to the template default
# the owner measured (COMPLIANCE_OFFICER and DATA_PROTECTION_OFFICER — the pair that already holds
# both retention-period codes). Moved here deliberately rather than derived, because a catalogue that
# grows without anybody recording it is how a capability arrives unnoticed.
#
# 228 -> 229, batch 5 group 7c: ONE more, `retention.archive.retrieve`, to the same pair — measured
# rather than preferred, and the argument is that the two retrieval bases map to the two roles: a CBJ
# audit is Compliance's domain (`license.manage` and `internal-audit.record` are COMPLIANCE alone)
# and a judicial request is the DPO's (`legal-hold.manage` is DPO alone). The owner reserved this
# grant set as her own decision when the code was deferred out of 7b; this is the measured template
# awaiting it, and changing it costs one seed line plus a revoking migration.
#
# 229 -> 230, module 0-ب decision 36: ONE code minted, `conflict-of-interest.register.read`, to
# BRANCH_DEPARTMENT_MANAGER — the manager role in this product, since MEASURED against the seeded
# grid there is no role named OFFICE_MANAGER. It is a TEMPLATE DEFAULT and not a lock (decision 80).
# Nothing was minted for DECLARING a conflict: the discloser is the subject, so no permission exists
# for it or can, which is why this moves by one rather than two.
# 232 -> 233 on 2026-11-14, module 1 message 38 section 3: ONE code minted,
# `declared-act.article-15-d.declare`, held by NO ROLE anywhere -- OWNER DECISION 131, which
# inverted the default: we expose every permission and grant none.
#
# 🔴 AND IT IS THE FIRST CODE IN THIS PRODUCT'S LIFE THAT CLOSES A PATH. Measured 2026-11-12,
# every permission-adding migration before it -- 8 of 8 -- backfilled its grant, so no code has
# ever shut a door that was open. From the moment this one ships, a quote request to fewer than
# three insurers with NO exemption cannot be declared until an office administrator grants it.
# That is the decision working as intended, and it is safe only because the notification is live
# and names what the code guards. `npm run check:permission-migrations` now refuses a migration
# that backfills.
#
# ⛔ THIS PIN IS THE FIFTH PLACE THE TOTAL IS FIXED AND THE ONLY ONE THE OTHERS CANNOT SEE: it
# counts what a database reaches FROM NOTHING. `db:divergence` cannot answer that question by
# construction, and the four in-repo pins all read the catalogue source rather than a seeded
# database. It is also the one that caught this change.
#
# 🔴 AND 234 -> 237 ON 2026-11-30, BY THREE OWNER RULINGS MINTING ONE CODE EACH — AND THIS PIN'S
# OWN SENTENCE ABOVE IS WHY IT IS THE ONE THAT CAUGHT IT: it counts what a database reaches FROM
# NOTHING, which no in-repo pin can answer.
#
#   `commission-rate.read`               167/7 — «الالتزام يرى النسب ولا يغيّرها» was
#                                        unexpressible while ONE code gated the POST and both
#                                        GETs of `/commission/agreements`. ⛔ Granted to NO role.
#   `retention-schedule.read`            167/9 — the manager's ready-made role reads the schedule.
#                                        ⚠️ The ONE code this batch grants, and the owner's
#                                        explicit single exception: «لهذه الحالة وحدها، ولا يُقاس
#                                        عليه».
#   `provider.organization.deactivate`   168 + 180 ruling 7 — «تعطيل» / «إعادة تفعيل» for an
#                                        office or an insurance company, held by the
#                                        PLATFORM-OPERATOR role and by no office role.
#
# ⚠️ AND 237 -> 238 ON 2026-12-02, BY ONE RULING MINTING ONE CODE — and this pin caught it a
# SECOND time after its in-repo sibling had already been moved, which is the property worth
# naming: `provider-self-administration.e2e-spec.ts` reads the SEEDED database and this reads what
# one reaches FROM NOTHING, so moving the first does not move the second. Two pins, two questions.
#
#   `customer.owner.transfer`            185 + 187 — «نقل العميل لموظف آخر», one code for the
#                                        customer, the lead and the prospect (her ruling 2).
#                                        ⛔ NO role in any real office (131); it reaches
#                                        BRANCH_DEPARTMENT_MANAGER in the DEMO seed alone, which
#                                        is why the PLATFORM-scoped count below does NOT move.
# ⚠️ AND 238 -> 239 ON 2026-12-02, IN THE SAME DAY'S SECOND BATCH — one ruling, one code, and
# this pin caught it for the THIRD time in the way its own paragraph above describes.
#
#   `provider.legal-value.declare`       135 — «صلاحية منصّة خاصة بالإضافة، مخفية عن مصفوفة
#                                        المكاتب كبقية `provider.*`», her own words. The platform
#                                        operator enters a figure the Instructions STATE, once for
#                                        every office, and corrects one entered in error.
#                                        ⛔ NO role in any brokerage office; it reaches
#                                        PLATFORM_OPERATOR in the provider organization alone,
#                                        which is why the PLATFORM-scoped count below DOES move
#                                        this time — the opposite of `customer.owner.transfer`
#                                        above, and the reason these two pins are separate.
# ⚠️ AND 239 -> 240 ON 2026-12-03 — owner decision 189 ruling 4's `consent-text.publish`, the code
#   that lets an office write its own consent text. ⛔ `scope: 'OFFICE'` and no roles, so the
#   PLATFORM pin below stays at 7 while this one moves: the two figures answer different questions,
#   and a batch that moved both would be adding a platform code rather than an office one.
#
#   ⚠️ THIRD TIME THIS PIN HAS CAUGHT A BATCH in the way its own paragraph above describes — and
#   note what it caught that `permissions.spec.ts` could not: that pin reads the seed's INPUT,
#   this one reads what a database reaches FROM NOTHING.
#   ⚠️ 240 → 241 ON 2026-12-15 (message 73 row 9): `calendar.working-week.declare`, the code an
#   office needs to state its own weekly rest days. Decision 131 — it is granted to NO role, so
#   this figure moves and the grant pins below do not.
#   ⚠️ 241 → 242 ON 2026-12-22 (message 77 row 7, walk finding S7): `user.mfa.reset`, the code that
#   clears another person's paired authenticator. Decision 131 and the owner's own answer — «كل
#   مكتب يقرّر … أخضر، بلا دور» — so again this figure moves and the GRANT pins below do not.
#   🔴 FOURTH TIME THIS PIN HAS CAUGHT A BATCH, and this time the batch was mine: I ran the api
#   typecheck, the unit suite and five local gates, and not this script. Its own paragraph has
#   warned about exactly that since message 74.
#   ⚠️ 242 → 244 ON 2026-12-24 (MODULE 5, OWNER DECISION 211): `insurer-agreement.read` and
#   `insurer-agreement.manage`. Her answer 6 — «the two new codes land green with no role in any
#   real office and none in the new-office template» — so the registration list is untouched and
#   only the demo office's seeded roles hold them (manager: both; placement, finance, compliance:
#   read). This time the script WAS run before the push, which is the paragraph above working.
#   ⚠️ 244 → 249 ON 2026-12-24 (MODULE 6): `data-transfer.read`, `insurance-application.read`
#   and `.manage`, `cover-note.read` and `.manage`. The brief — «new permission codes land green
#   with no role in any real office and none in the new-office template; the two demo offices
#   only» — so the registration list is untouched and only the demo office's seeded roles hold
#   them.
#   ⚠️ 249 → 256 ON 2026-12-24 (MODULE 19 PART 1): the seven codes of an INSURANCE COMPANY —
#   `gate.request.read` and `.handle`, `gate.quotation.prepare` and `.approve`,
#   `gate.application.handle`, `gate.figures.read`, `gate.pricing-mode.declare`. They are the
#   first codes scoped `INSURANCE_COMPANY`: no brokerage office's matrix offers them, no role in
#   any real company holds them and no new-organization template names them — only the two
#   fictional demo companies' seeded roles do, and those are written by the DEMO seeder, so on
#   this database (the base seed alone) nobody holds one.
#   ⚠️ 256 → 262 ON 2026-12-25 (MODULE 10): six codes for following a claim, demo offices only.
#   ⚠️ 262 → 268 ON 2026-12-27 (MODULE 13): six codes — broker-move, co-brokerage and
#      license.wind-down, read and manage — demo offices only.
#   ⚠️ 268 → 269 ON 2026-12-27 (MODULE 3): `customer.disability.manage`, demo offices only.
#   ⚠️ 269 → 270 THE SAME DAY: `customer-import.correct`, demo offices only.
#   ⚠️ 270 → 278 ON 2026-12-28 (MODULE 15): eight codes of know-your-customer and anti-money-
#   laundering. Two older codes were RENAMED in place and add nothing to the count.
#   ⚠️ 278 → 283 ON 2026-12-27 (MODULE 4): four mandate codes and `privacy-notice.notify`, demo
#      offices only.
#   ⚠️ 283 → 294 ON 2026-12-28 (MODULE 12): eleven codes for complaints and what the Central
#   Bank is given — demo offices only.
#   ⚠️ 294 → 293 ON 2026-12-28 (MODULE 16): `kyc.review.schedule` opened nothing and is removed.
#   ⚠️ 293 → 303 THE SAME DAY (MODULE 16): ten codes for the staff module, demo offices only.
#   ⚠️ 303 → 305 THE SAME DAY (MODULE 7): `invoice.cancel` and `opening-balance.record`, demo offices only.
#   ⚠️ 305 → 311 THE SAME DAY (MODULE 11): six codes, demo offices only.
#   ⚠️ 311 → 314 ON 2026-12-29 (MODULE 18): three renewal codes, demo offices only.
#   ⚠️ 314 → 323 ON 2026-12-30 (MODULE 8): nine codes for the trust account, cheques, claim money, a
#   debt closed uncollected and the two declared acts, demo offices only.
#   ⚠️ 323 → 328 ON 2026-12-30 (MODULE 19 PART 2): five codes of an INSURANCE COMPANY, demo companies only.
#   ⚠️ 328 → 329 ON 2026-12-31 (MODULE 9): `customer-fee.record`, demo offices only.
#   ⚠️ 329 → 332 ON 2026-12-31 (MODULE 17): the statement of account and the list of messages.
#   ⚠️ 332 → 340 ON 2027-01-01 (MODULE 14): two codes for cancelling a voucher and the six `ledger.*`, demo offices only.
#   ⚠️ 340 → 342 ON 2027-01-01 (MODULE 13 part 2): `partner-share.read` and `partner-share.pay`, demo offices only.
#   ⚠️ 342 → 343 (CLOSING 1): `needs-questionnaire.manage`, demo offices only.
#   ⚠️ 343 → 345 (owner decision 252/8): `carried-premium.pay.request` and `carried-premium.pay.approve`, demo offices only.
#   ⚠️ 345 → 346 (owner decision 253, ط٢٣٥): `claim-money.excess.approve`, demo offices only.
check "permission codes seeded" 346 \
  "$(psql_scratch 'SELECT count(*) FROM "Permission"')"
# 🔴 AND 5 -> 6 WITH THE THIRD OF THOSE THREE. `provider.organization.deactivate` is
# PLATFORM-scoped because its effect LEAVES the granting office — it takes another tenant off the
# platform, which is as far outside as the two registration codes beside it. ⛔ So the office role
# builder never offers it, and the `roles: []` narrowing in the seed grid applies to it exactly as
# to its five siblings.
# ⚠️ AND 6 -> 7 ON 2026-12-02 with owner decision 135's `provider.legal-value.declare`. Its effect
# LEAVES the granting office in the strongest sense yet: the row it writes carries
# `organizationId IS NULL` and EVERY office reads it, so a figure entered once becomes the law for
# all of them. ⛔ What keeps that safe is not this scope but
# `LegalValue_provider_rows_writable_by_the_provider`, which joins `app.current_org_id` to
# `Organization.type` in the DATABASE — proven by attempting the write as `ibms_app` inside
# migration `20270102110000`.
check "PLATFORM-scoped codes" 7 \
  "$(psql_scratch $'SELECT count(*) FROM "Permission" WHERE scope = \'PLATFORM\'')"
check "exactly one PROVIDER organization" 1 \
  "$(psql_scratch $'SELECT count(*) FROM "Organization" WHERE type = \'PROVIDER\'')"
check "the provider role's grants (derived from the seed's own output)" "$PROVIDER_GRANTS_ANNOUNCED" \
  "$(psql_scratch 'SELECT count(*) FROM "RolePermission" rp JOIN "Organization" o ON o.id = rp."organizationId" WHERE o.type = '"'"'PROVIDER'"'"'')"
check "registration-pack columns are NULLABLE" 0 \
  "$(psql_scratch 'SELECT count(*) FROM pg_attribute WHERE attrelid = '"'"'"Organization"'"'"'::regclass AND attnotnull AND attname IN ('"'"'premisesTenureDocumentId'"'"','"'"'associationMembershipDocumentId'"'"')')"
check "NO completeness column on Organization" 0 \
  "$(psql_scratch 'SELECT count(*) FROM pg_attribute WHERE attrelid = '"'"'"Organization"'"'"'::regclass AND attnum > 0 AND NOT attisdropped AND (attname ILIKE '"'"'%complete%'"'"' OR attname ILIKE '"'"'%registrationpack%'"'"')')"
# `psql -tA` renders a boolean as `true`, not `t`. The first version of this line expected `t|t` and
# failed on a database that was entirely correct — a gate that goes red on a clean tree is the one
# way it loses its reader, so it is recorded here rather than quietly amended.
check "RegulatoryAction RLS is ENABLEd and FORCEd" "true|true" \
  "$(psql_scratch 'SELECT relrowsecurity || '"'"'|'"'"' || relforcerowsecurity FROM pg_class WHERE oid = '"'"'"RegulatoryAction"'"'"'::regclass')"
# ════════════════════════════════════════════════════════════════════════════════════════════════
# 🔴 EVERY TENANT-SCOPED TABLE CARRIES RLS AND A POLICY — DERIVED, NOT LISTED.
#
# OWNER DECISION 193 RULING 2 (6 December 2026) ordered this check built here, after message 67-D
# reported the gap and did not decide it: *«عمى `from-empty` عن ترحيل يصطدم بعزل المكاتب»* — this
# script's blindness to a migration that collides with office isolation.
#
# ## THE BLINDNESS, IN ONE SENTENCE
#
# The line below this block checks RLS on `RegulatoryAction` BY NAME. It is the only RLS assertion
# in the file. So a migration that creates a table with an `organizationId` column and forgets to
# enable row-level security on it builds cleanly from empty, every pin passes, and the table is
# readable across offices by any connection that is not the owner. ⚠️ `docs/multi-tenancy-rls.md`
# calls RLS «layer 2» and says in as many words that layer 1 — Prisma's `where`-injection — is the
# one a forgotten `SET LOCAL` defeats. A table with no policy has only layer 1.
#
# ## ⛔ WHY A DERIVED PAIR AND NOT A LIST OF TABLE NAMES
#
# A list is a thing somebody has to remember to add to, which is the failure this closes. Measured
# on dev, 2026-12-06: **150 tables carry `organizationId`, 150 have RLS enabled, and 150 have at
# least one policy.** So the invariant is already true and the gate is a RATCHET rather than a
# repair — which is exactly when to write it, because the next table is the one at risk.
#
# ⚠️ AND IT IS `relrowsecurity` PLUS A POLICY, NOT `relforcerowsecurity`. Measured: only 24 of the
# 150 are FORCED. That is correct and is not a gap — Postgres exempts a table's OWNER from its own
# policies, the api connects as `ibms_app` which owns nothing, and the doc's own § layer 2 row says
# the owner connection is the exemption. Pinning FORCE would fail 126 tables that are right.
#
# ⚠️ AND THE SECOND CHECK IS THE NON-VACUITY HALF. A matcher that stopped finding the column would
# make the first check read `0 = 0` and pass — the clean-nothing shape this repository has paid for
# repeatedly. The floor is pinned as an exact figure so it moves with a decision, not with drift.
# ════════════════════════════════════════════════════════════════════════════════════════════════
TENANT_TABLES_SQL='SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = '"'"'public'"'"' JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = '"'"'organizationId'"'"' AND a.attnum > 0 AND NOT a.attisdropped WHERE c.relkind = '"'"'r'"'"''
check "tenant-scoped tables WITHOUT RLS and a policy" 0   "$(psql_scratch 'SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = '"'"'public'"'"' JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = '"'"'organizationId'"'"' AND a.attnum > 0 AND NOT a.attisdropped WHERE c.relkind = '"'"'r'"'"' AND (NOT c.relrowsecurity OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid))')"
# ⚠️ 150 → 151 ON 2026-12-15 (message 73 row 9): `OrganizationWorkingWeek`, the dated chain an
# office declares its week through. ⛔ AND THE FLOOR ABOVE STAYS AT 0 rather than moving with it —
# that table shipped with NO row-level security at all and `ibms_app` already held full DML on it,
# so one office could read and write another's working week, and every BUSINESS_DAYS deadline in
# the system is computed from that row. Migration `20270107120000` is the fix. **The pin is what
# found it**: a spec runs as one office, where a missing tenant filter is invisible.
# 151 -> 153 ON 2026-12-16 (MESSAGE 74): two tenant-scoped tables were ADDED, so this figure is
# following its members rather than a budget being raised. `DeclineReason` (row 7h) and
# `RegulatoryActionScopeBranch` (row 9b) each carry `organizationId`, which is what makes a model
# tenant-scoped at all — `tenantScopeExtension` decides whether to set `app.current_org_id` from
# exactly that column, so a policy on any other table matches nothing, forever.
# ⚠️ `LossCause`, `FinancialRating` and the rating-agency rows are NOT here, and that is the point
# of checking rather than assuming: they are PROVIDER-maintained registers with no office column.
# 153 -> 161 ON 2026-12-24 (MODULE 6): eight tenant-scoped tables, each with RLS and a policy in
# the migration that creates it — InsurerProductReference, OrganizationCapitalSplit,
# OfficeCounter, DataTransferRecord, QuotationValidityConfirmation, InsuranceApplication,
# InsuranceApplicationResponse, QuotationLetter. The floor beside this («WITHOUT RLS» = 0) held.
# 161 -> 164 ON 2026-12-24 (MODULE 19 PART 1): `CompanyQuotationDraft` and `CompanyRequestNote`
# (an insurance company's unapproved price and its internal notes — tenant tables of the COMPANY,
# which is what keeps them from the office) and `InsuranceApplicationCorrection` (Part 0 item 5).
# ⚠️ THE SIX GATE TABLES ARE NOT IN THIS COUNT, ON PURPOSE: they carry TWO organization columns
# and no `organizationId`, so this matcher cannot see them. They have their own check directly
# below — a table this floor cannot see must not be a table nothing checks.
# 164 -> 169 ON 2026-12-25 (MODULE 10): `ClaimCompanyDecision`, `ClaimCustomerNotice`,
# `ClaimResponsibleChange`, `ClaimPapersEvent` and `ClaimRequiredPaper` — the company's decision
# as it arrived, the stamp of telling the customer, each change of the responsible employee, each
# papers event, and the office's own list of required papers. Each is created with RLS ENABLEd and
# FORCEd and its policy in the migration that creates it; the floor beside this (0) held.
# 169 -> 170 ON 2026-12-27 (MODULE 13 PART 0): `ClaimReopening` — owner decision 231, the
# reopening of a closed claim with the closure it undid; RLS ENABLEd and FORCEd in its migration.
# 170 -> 177 ON 2026-12-27 (MODULE 13): `BrokerArrival`, `PolicyHeldThroughAnotherBroker`,
# `CustomerDeparture`, `SoleBrokerAppointment`, `BrokerRelationLine`, `CoBrokerageAgreement` and
# `LicenseWindDownArrangement` — a customer arriving from or leaving to another broker, the
# appointment letter, co-brokerage, and the contracts served after the licence stops. Each is
# created with RLS ENABLEd and FORCEd and its one policy in the migration that creates it.
# 177 -> 178 ON 2026-12-27 (MODULE 3): `CustomerDisability`, RLS ENABLEd and FORCEd with its policy.
# 178 -> 186 ON 2026-12-28 (MODULE 15): eight tenant tables of screening coverage, the
# customer's answer about public positions, risk reviews and the anti-money-laundering programme.
# 186 -> 193 ON 2026-12-27 (MODULE 4): `MandateTextVersion`, `Mandate`, `MandateLine`, `MandateEvent`,
# `MandateLink`, `MandateWarning` and `PrivacyNoticeDelivery`, each ENABLEd and FORCEd with one policy.
# 193 -> 201 ON 2026-12-28 (MODULE 12): eight tenant tables — a complaint's level moves, a
# service request's hand-overs, the office's regulatory settings, the training register, what
# was sent to the Central Bank, concentration reasons, insurer violations, correspondence.
# 201 -> 211 ON 2026-12-28 (MODULE 16): ten tenant tables — job titles, four of an employee's file
# (qualifications, experience, exams, yearly declarations), vacancies and their lines, the
# data-protection officer and his conditions, and the hand-over record.
# 211 -> 214 ON 2026-12-28 (MODULE 7): `InvoiceNumberCounter`, `InvoiceInstalment` and
# `MoneyMovement`, each ENABLEd and FORCEd with one policy.
# 214 -> 218 the same day, part 3: `PolicyContractContent`, `PolicyParty`,
# `PolicyIssuanceDeclaration` and `OpeningBalance`.
# 218 -> 234 the same day (MODULE 11): sixteen tenant tables — the encrypted texts of the history, a
# customer who came back, the records a disposal batch names, deletion notices, loose co-brokerage
# papers, replaced medical reports, erased ids, backup deletions, the impact assessment with its
# risks, measures and signatures, breach notices, the office's own export and its parts, and the
# outcome of a data-subject request.
# 234 -> 237 ON 2026-12-29 (MODULE 18): `RenewalWindowLine`, `RenewalInsurerNotice` and
# `PolicyEndNotice`, each ENABLEd and FORCEd with one policy.
# 237 -> 254 ON 2026-12-29 (MODULE 8): seventeen tenant tables of the money that is not the office's —
# the numbered papers and their counter, the trust account with its statements, their lines and what
# each was matched with, differences, cheques and their events, means of payment switched off, a
# premium the customer paid to the insurer directly, an unpaid premium the office carried, notices to
# an insurer that a customer did not pay, the kinds of art. 16/ي/٨ and their lines, claim money, and
# a debt closed without being collected.
# 254 -> 255 THE NEXT DAY (MODULE 8): `UnsavedPaper`, a paper uploaded for a form and not saved with it.
# 255 -> 256 (LEFT FROM MODULE 18, OWNER DECISION 243/3): `RenewalStatement`.
# 256 -> 258 (MODULE 19 PART 2): `CompanyPolicyDraft` and `CompanyReceipt`, an insurance company's own.
# 258 -> 265 (MODULE 9): the commission ledger and its counter, settlements with their lines, payments and
# tax documents, and a fee from the customer.
# 265 -> 271 (MODULE 17): `CompanyChangeDraft`, a change waiting for the company's second person, and
# `CustomerMessage`, a message to a customer written before it leaves (owner decision 247).
# 271 -> 282 (MODULE 14): `VoucherCancellation` and the ten tables of the ledger.
# 282 -> 286 (MODULE 13 part 2): the partner, the signed split, what he is owed, and a payment to him.
# 286 -> 287 (CLOSING 1): the versions of the office's needs questionnaire.
# 287 -> 288 (owner decision 252/8): `CarriedPremiumPayment`.
# 288 -> 289 (owner decision 253, ط٢٣٥): `ClaimMoneyAboveDecision`.
# 289 -> 294 (ط١٢١ and ط١٧٨): a chain's version, its stages and the acts on them; work handed over, and its records.
# 294 -> 296 (decision 213/2): a policy read from the import file, and what was asked of the second person about it.
check "tenant-scoped tables found at all (the floor above is otherwise vacuous)" 296   "$(psql_scratch "$TENANT_TABLES_SQL")"
# 🔴 MODULE 19 ITEM 7 — THE TWO-PARTY TABLES OF THE INSURER'S PORTAL. Each row carries the
# office AND the company and is readable by either; nothing else in this database is. So each
# must have row-level security ENABLEd and FORCEd and at least one policy, exactly like a tenant
# table — and the count is pinned, so another cannot arrive without this line moving.
# 6 -> 11 (PART 2): `GatePolicy`, `GateDelivery`, `GateDocument`, `GateChange`, `GateRenewalNotice`.
# 11 -> 15 (MODULE 17, OWNER DECISION 247): `GateTransfer`, `GateTransferLine`, `GateTransferAnswer`
# and `GateCompanyNotice`. 15 -> 16: `GateTransferReturn`, the cheque that paid a transfer came back.
check "two-party gate tables with RLS ENABLEd, FORCEd and a policy" 16 \
  "$(psql_scratch 'SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = '"'"'public'"'"' WHERE c.relkind = '"'"'r'"'"' AND c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid) AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = '"'"'officeOrganizationId'"'"' AND NOT a.attisdropped) AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = '"'"'companyOrganizationId'"'"' AND NOT a.attisdropped)')"
check "two-party gate tables found at all" 16 \
  "$(psql_scratch 'SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = '"'"'public'"'"' WHERE c.relkind = '"'"'r'"'"' AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = '"'"'officeOrganizationId'"'"' AND NOT a.attisdropped) AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = '"'"'companyOrganizationId'"'"' AND NOT a.attisdropped)')"
check "the one-provider partial unique still carries its WHERE" 1 \
  "$(psql_scratch 'SELECT count(*) FROM pg_indexes WHERE indexname = '"'"'Organization_one_provider'"'"' AND indexdef ILIKE '"'"'%WHERE%'"'"'')"
# 13 -> 14, batch 5 group 7b: `RetentionExtension_legalHold_same_org_fkey`, so an extension cannot
# cite a legal hold belonging to a different office — which would make the retention of one office
# depend on a fact it cannot see. Prisma cannot express the pair, so it is also a named entry in the
# divergence gate's expected set.
#
# 14 -> 15, owner decision 56: `IncidentContainmentAction_incident_same_org_fkey`, so a containment
# action cannot be filed against another office's incident — which would put one office's breach
# response inside another office's register, on a record a regulator reads. Same shape and same
# reason as the entry above, and Prisma cannot express it either, so it is a named entry in the
# divergence gate's expected set too.
#
# AND THIS PIN IS WHY THE FIGURE IS HERE AT ALL: it fired in CI on the commit that added the FK,
# because I ran the six database gates and NOT this script. `db:divergence` sees the FK as a
# DECLARED expected statement and says nothing about the count; only this pin notices that the
# shape a database reaches from NOTHING has moved.
#
# 15 -> 16, art. 21/b/5: `RegulatoryActionScopeLine_office_line_same_org_fkey`, so a scope line
# limiting an office's licence to some insurance branches cannot name ANOTHER office's private line
# — which would make one office's suspension turn on another office's catalogue, on the record a
# regulator reads. Same shape and same reason as the two entries above, and Prisma cannot express it
# either, so it is a named entry in the divergence gate's expected set too.
#
# AND IT FIRED IN CI AGAIN, FOR THE IDENTICAL REASON THE PARAGRAPH ABOVE GIVES: I ran
# `db:validate`, `db:divergence`, the three unit suites and six targeted e2e specs, and NOT this
# script. The paragraph was written by somebody who had just made the mistake and it did not stop
# the next person making it. **Run `bash scripts/from-empty.sh` before pushing any migration** —
# `db:divergence` cannot answer this question, by construction.
# 16 -> 17 ON 2026-12-16 (MESSAGE 74 ROW 9b): `RegulatoryActionScopeBranch` carries a same-org FK
# to `Branch`, so this figure follows its members. That row is also where `Branch` GAINED
# `@@unique([id, organizationId])` — the migration failed with «there is no unique constraint
# matching given keys for referenced table "Branch"» until it did — and without the FK one office's
# regulatory act could name ANOTHER office's branch, with RLS blind to it because both rows pass
# their own policy.
# ⚠️ AND THIS PARAGRAPH'S WARNING ABOVE FIRED A THIRD TIME. Row 9b ran `db:validate`,
# `db:divergence` 28/28, the db unit suite and two targeted e2e specs, and NOT this script.
# 17 -> 19 ON 2026-12-24 (MODULE 5): `InsurerAgreement_insurer_same_org_fkey` — an office's
# agreement row may name only an insurer record of the SAME office — and
# `Vendor_insurer_same_org_fkey`, the same guarantee for the vendor row through which an insurer's
# data-processing agreement is recorded. Both are in `check-schema-divergence.mjs`'s EXPECTED list
# by name. ⚠️ The tenant-scoped TABLE count above did not move, and that is arithmetic rather than
# nothing happening: `InsurerAgreement` arrived and `InsurerSlaAgreement` left in the same module.
check "composite tenant FKs" 19 \
  "$(psql_scratch $'SELECT count(*) FROM pg_constraint WHERE contype = \'f\' AND conname LIKE \'%\\_same\\_org\\_fkey\'')"
check "the eight reference tables are seeded" 8 \
  "$(psql_scratch 'SELECT count(*) FROM (SELECT 1 FROM "LegalForm" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "LicensingAuthority" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "Country" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "City" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "Bank" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "Currency" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "BusinessModel" HAVING count(*) > 0 UNION ALL SELECT 1 FROM "RatingAgency" HAVING count(*) > 0) t')"
check "insurance lines" 32 \
  "$(psql_scratch 'SELECT count(*) FROM "InsuranceLine"')"

# BATCH 1 ITEM 1 HALF B — EVERY ORGANIZATION HAS A DEFAULT BRANCH AND DEPARTMENT.
#
# This is the assertion the defect needed. The code was built and WIRED and the data was still
# missing, because the default office's `ensureDefaultOrgUnits` call sat inside a function that
# returns EARLY when the organization already exists — unreachable on any database that had ever
# been seeded, and nothing failed. A call in an unreachable place is what a count assertion catches
# and a reading does not.
#
# Expressed as "organizations with NO branch" = 0 rather than as a total, so it stays true when a
# fourth organization is seeded. The provisioning form makes both mandatory, so an organization with
# neither cannot provision its first user at all — which is the failure this closes.
check "every organization has a default branch" 0 \
  "$(psql_scratch 'SELECT count(*) FROM "Organization" o WHERE NOT EXISTS (SELECT 1 FROM "Branch" b WHERE b."organizationId" = o.id)')"
check "every organization has a default department" 0 \
  "$(psql_scratch 'SELECT count(*) FROM "Organization" o WHERE NOT EXISTS (SELECT 1 FROM "Department" d WHERE d."organizationId" = o.id)')"

# BATCH 1 ITEM 4 — the provider's own name, owner's ruling of 19 October. Both capital Gs.
# Pinned because it is the organization's identity AND because the seed now UPSERTS it: a
# create-only literal named it correctly on a database built from nothing and left every existing
# database reading the old name forever.
check "the provider English name" "GO Global" \
  "$(psql_scratch $'SELECT "legalName" FROM "Organization" WHERE type = \'PROVIDER\'')"
check "the provider Arabic name" "جو جلوبال" \
  "$(psql_scratch $'SELECT "legalNameAr" FROM "Organization" WHERE type = \'PROVIDER\'')"
# THE SEVENTEENTH MAKER/CHECKER PAIR. Pinned here because a pair is a DATABASE fact: the registry,
# the readiness signal and the schema guard all derive from it, and a migration that silently
# failed to add the constraint would leave two split codes enforcing nothing — separation in
# appearance only.
#
# 16 -> 17 ON 2026-11-30, BY OWNER DECISION 167/6, AND THE PIN IS WHAT ASKED FOR THIS REASON.
# «مطابقة خاطئة» follows the office's duty-segregation setting, so clearing a sanctions match as a
# false positive takes two people — `ScreeningMatch_maker_checker_distinct`, migration
# `20261229100000`.
#
# 🔴 AND THE MAKER HAD TO BE BUILT, WHICH IS WHY THE PAIR WAS MISSING RATHER THAN BROKEN: a match
# is raised by the `watchlist-sync` BATCH, so `reviewedByUserId` was the row's only actor. The
# migration adds the PROPOSAL — actor, date and the proposer's own basis, SEPARATE from
# `reviewReason`, because one justification serving both halves is a four-eyes control satisfied by
# copying the cell beside you.
#
# ⛔ THE CLEARANCE ALONE, which is her wording. A CONFIRMED match is the conservative outcome, and
# requiring two people for it would leave a one-officer office unable to record a REAL hit.
#
# 17 -> 18 ON 2026-12-06, BY OWNER DECISION 193 RULING 1, AND THE PIN ASKED FOR THIS REASON TOO.
# The needs assessment's REVIEWER and its APPROVER — `NeedsAssessment_reviewer_approver_maker_
# checker_distinct`, migration `20270105100000`. ⚠️ The two pairs that table already carried both
# name `createdByUserId` as their maker, so the officer who captured it could sign neither half and
# NOTHING separated the two MANAGER halves from each other: one manager could record a review and
# then approve their own review, leaving a record that reads as two signatures.
#
# ⚠️ AND IT IS THE FIRST PAIR IN THIS LIST ADDED `NOT VALID`, which is why the pin is still the
# right observer. Measured when it landed: **96 dev rows** already had one person as both, every
# one written by a `demo.` account, and **0 on db-test**. A plain CHECK could not be added to a
# populated database at all. `NOT VALID` binds every new write and leaves history unscanned — so
# from EMPTY, which is what this script measures, the constraint is exactly as strong as the other
# seventeen, and this pin is what proves the migration ran rather than silently skipped.
#
# 18 -> 19 ON 2026-12-28 (MODULE 11): `BackupDeletionRequest_maker_checker_distinct` — whoever asks for a
# backup to be deleted is not the office manager who approves it, except where the office declared
# combined duties.
# 19 -> 20 ON 2026-12-30 (MODULE 8): `UncollectedDebtClosure_maker_checker_distinct` — whoever asks for a
# debt to be closed uncollected is not the one who approves it (owner decision 242/2).
# 20 -> 21 ON 2026-12-31 (MODULE 14): `VoucherCancellation_maker_checker_distinct` — a paper of money is
# cancelled by two people (owner decision 250).
# 21 -> 22 THE SAME DAY: `JournalRequest_maker_checker_distinct` — an entry a person writes is approved by another.
# 22 -> 23 ON 2027-01-01 (owner decision 252/8): `CarriedPremiumPayment_maker_checker_distinct` — the office pays
# the insurer a premium it carried only after a second person approved it.
check "maker/checker CHECK constraints" 23 \
  "$(psql_scratch "SELECT count(*) FROM pg_constraint WHERE conname LIKE '%maker%checker%'")"
check "zero RegulatoryAction rows — no migration invents a regulator's act" 0 \
  "$(psql_scratch 'SELECT count(*) FROM "RegulatoryAction"')"

# THE ELEVEN ENUM DESCRIPTIONS (module 0-ب close, the owner's decision of 2026-10-15 — a description
# TABLE beside each enum rather than i18n keys, because "keys nothing renders is the shape the
# enforcement inventory exists to reject"). Pinned here because the migration INSERTs them and the
# seed upserts them: entry 33 established that data arriving only through the seed never reaches a
# database nobody reseeds, so a from-empty run is the only place both halves are observed together.
# A count, not a set — the SET is pinned against the GENERATED Prisma enums by
# `enum-descriptions.spec.ts`, which is the only place that can see a member added without a line.
# 11 -> 13 ON 2026-11-16: OWNER DECISION 128 adds `DEFICIENCY_NOTICE` and `RENEWAL_REFUSAL`
# to `RegulatoryActionKind`, and OWNER DECISION 147 ratified a description for each. The
# ENUM count stays FOUR; only the member count moves, which is this figure following its
# members rather than a budget being raised.
check "enum member descriptions across the four new enums" 13 \
  "$(psql_scratch 'SELECT (SELECT count(*) FROM "BrokerageKindDescription") + (SELECT count(*) FROM "RegulatoryActionKindDescription") + (SELECT count(*) FROM "RegulatoryActionBasisDescription") + (SELECT count(*) FROM "IntegrationMethodDescription")')"
# EIGHT, not two. `descriptionAr` was required on `LegalForm` and `BusinessModel` alone until the
# owner reversed that: where a value carries NO consequence the description must SAY so, because a
# person who believes his choice changes the system's behaviour and later finds it does not stops
# trusting every list after it. Each of the eight lists now carries its own CHECK, and a migration
# that silently dropped one would leave a list able to take an undescribed row through a screen.
# 8 -> 11 ON 2026-12-16 (MESSAGE 74 ROWS 7b, 7g AND 7h): three reference lists were ADDED, each
# with its own `_description_required` CHECK, so this figure is following its members rather than a
# budget being raised. `BusinessSize` (row 7b), `LossCause` (row 7g) and `DeclineReason` (row 7h),
# measured by name against the migrations that create them:
#   20270108110000_reference_tables_retireable_and_business_size
#   20270109100000_loss_cause_register
#   20270109110000_decline_reason_register
# AND THIS PIN IS WHAT SAW IT. Nothing else did: each of those rows ran its own suites green, and
# the shape a database reaches FROM NOTHING is checked in exactly one place.
check "every reference list requires an Arabic description" 11 \
  "$(psql_scratch "SELECT count(*) FROM pg_constraint WHERE conname LIKE '%_description_required'")"

# MODULE 0-ب, THE CATEGORIES BATCH — the shipped retention template. Decisions 32 and 33.
#
# Four assertions, and three of them are ZEROES on purpose: a zero survives a fourth office and a
# fourth template category, where a total goes stale the next time the template grows. The
# branch/department assertions above are phrased the same way and for the same reason.
check "brokerage offices with NO retention template at all" 0 \
  "$(psql_scratch "SELECT count(*) FROM \"Organization\" o WHERE o.\"type\" = 'BROKERAGE_OFFICE' AND NOT EXISTS (SELECT 1 FROM \"RetentionScheduleItem\" r WHERE r.\"organizationId\" = o.\"id\")")"

# THE DECISION ITSELF, as a zero in BOTH directions. A category governed by one of the two statutory
# floors must ship with NO period — a period beside an article number reads as a legal opinion we do
# not have — and a category with no floor must ship WITH one, or it would ship inert and never alert.
#
# The floor names are written out rather than read from the api config, which SQL cannot import. They
# are pinned against the config by `retention-template.config.spec.ts`, so a change to either side
# has two places to fail.
check "floored template categories shipped WITH a period (must be none)" 0 \
  "$(psql_scratch "SELECT count(*) FROM \"RetentionScheduleItem\" WHERE \"recordCategory\" IN ('KYCRecord','CustomerFile','Receipt','Remittance','CommissionLedgerEntry','Settlement','Invoice') AND \"retentionPeriodMonths\" IS NOT NULL")"
check "unfloored template categories shipped WITHOUT a period (must be none)" 0 \
  "$(psql_scratch "SELECT count(*) FROM \"RetentionScheduleItem\" WHERE \"recordCategory\" = 'Quotation' AND \"retentionPeriodMonths\" IS NULL")"

# And the quote category's own figure, which is the owner's default rather than a minimum. Pinned
# because it is the FIRST default this product ships and moving it is a decision about how long an
# office keeps a quote the customer refused.
check "the quote category ships at ONE month per office" 1 \
  "$(psql_scratch "SELECT DISTINCT \"retentionPeriodMonths\" FROM \"RetentionScheduleItem\" WHERE \"recordCategory\" = 'Quotation'")"

# NOTHING IS CONFIRMED BY A SEED. Every shipped row is a draft until a lawyer signs it off, so the
# template must reach a from-nothing database with zero confirmations — which is also what makes
# every row INERT on a fresh office: nothing measured, nothing proposed. A seed that confirmed its
# own periods would authorise destruction on figures nobody read.
check "retention periods a SEED confirmed (must be none)" 0 \
  "$(psql_scratch "SELECT count(*) FROM \"RetentionScheduleItem\" WHERE \"confirmedByLegalCounselAt\" IS NOT NULL")"

# AND THE PROVIDER VIEW'S ONE NEW FACT — register entry 97, closed. The column list IS the
# cross-office privacy boundary, so the assertion is that it carries the fact AND nothing behind it.
check "the provider view carries mayNotIssue" 1 \
  "$(psql_scratch "SELECT count(*) FROM information_schema.columns WHERE table_name = 'ProviderOfficeState' AND column_name = 'mayNotIssue'")"
check "regulatory DETAIL leaked into the provider view (must be none)" 0 \
  "$(psql_scratch "SELECT count(*) FROM information_schema.columns WHERE table_name = 'ProviderOfficeState' AND column_name IN ('decisionRef','basis','effectiveFrom','suspendedUntil','documentId','kind','standingActDecisionRef','licenseStatus')")"

if [ "$fail" != "0" ]; then
  echo
  echo "FROM-EMPTY: FAILED — the shape a database reaches from nothing is not the shape of dev."
  exit 1
fi

# ---------------------------------------------------------------------------------------------
# REPORTED, NOT CHECKED — the two figures `docs/first-run.md` quotes to the owner.
#
# They are MEASUREMENTS and not `check` rows on purpose. Both grow whenever a permission or a grant
# is added, so pinning them here would turn every ordinary catalogue change into a red gate, and
# pinning them in a DOCUMENT is how `first-run.md` came to tell the owner to expect 219 permissions
# and 502 grants when the real figures had moved — which, followed literally, has her re-run a seed
# that succeeded and conclude something is broken. That is the exact defect class this module's close
# was spent on, in the document she reads first.
#
# What IS pinned is the permission count, one `check` above, which is a different job: that assertion
# is about a database built from nothing matching dev, and it is maintained by whoever changes the
# catalogue. These two lines exist so the figures in the document can be re-measured rather than
# remembered.
say "MEASURED for first-run.md — permissions: $(psql_scratch 'SELECT count(*) FROM "Permission"')"
say "MEASURED for first-run.md — role-permission grants: $(psql_scratch 'SELECT count(*) FROM "RolePermission"')"
say "MEASURED for first-run.md — roles: $(psql_scratch 'SELECT count(*) FROM "Role"')"

say "FROM-EMPTY: ${APPLIED} migrations from nothing, then the seed, every assertion green"
