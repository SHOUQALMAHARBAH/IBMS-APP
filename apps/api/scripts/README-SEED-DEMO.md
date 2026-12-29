# Demo data seed script

Adds realistic demo data to the **DEV** database (never `.env.test`) through
the real HTTP API — the same path the frontend and the e2e suite use. Nothing
here is a shortcut around business validation: every row it creates passed
the same DTO checks, permission checks and workflow rules a real user's click
would trigger.

## Two scripts, and where the code lives — message 69

|                           |                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run seed:demo`       | Seeds a database **from nothing**. Refuses a second run on one it has already seeded.         |
| `npm run seed:demo:topup` | **Additive.** Runs once on a database `seed:demo` has already seeded, to add what is missing. |

🔴 **And the seeder's body is `seed-demo-core.ts`, not `seed-demo.script.ts`.** The latter is the
vitest harness and nothing else — boot the app, preflight, seed both offices, write the report,
release the logins. Everything it drives moved into the core, because **a vitest file cannot be
imported without running it**, and the top-up had to reuse this machinery rather than keep a
second hand-maintained copy of a 650-line chain carrying art. 15/d, the maker/checker pairs and
five deliberate halt stages. The move was mechanical, and proven so by rebuilding the original
from the two halves to a byte-identical sha256.

⚠️ **Both scripts re-hash every demo password.** `ensureActor` resets each actor to
`DEMO_PASSWORD` and deletes its MFA credential on every run, so running either with a different
value silently changes all 20 demo logins. Use the password the office already uses.

### Why the top-up exists

The owner reset and reseeded on 2026-12-06, after decision 193 ruling 1 shipped. Measured on her
database afterwards:

```
Customer 512 · Lead 40 · KYC approved 358 · Vendor 12 · Complaint 12 · Insurer 19   OK
InsuranceProgram 0 · Opportunity 0 · RFQ 0 · Quotation 0 · Policy 0 · Claim 0 · Invoice 0
```

All 48 needs assessments sat at `REVIEWED`, and the run's own report named the cause **48 times**:
`SECOND_PERSON_REQUIRED`. The eighteenth maker/checker pair forbids one manager recording a review
and then approving it, and this script passed `actors.manager.token` to **both** `/review` and
`/approve`. Every chain died at that one call, and the whole commercial half of the demo was
missing.

⟶ The seeder now approves as `actors.managerApprover`, a second account on the **same role** — not
a grant (`needs-assessment.approve` is `roles: [MANAGER]`) and not a declared merger of duties.
The top-up carries the 48 stalled chains forward **from exactly where they stopped**, rather than
starting a second chain on the same customer and leaving an orphan `REVIEWED` row behind each one.

⚠️ **The lesson worth keeping:** message 68 swept this rule _by route_ across `apps/api/test` and
`apps/web`. `apps/api/scripts/` was a third population that sweep never opened — and a sweep is
only as wide as the directories it reads.

## What it creates

- A second Organization ("Office B") alongside the default one.
- 8 login accounts per Organization (one per RBAC role needed below).
- A shared pool of insurers, with a commercial relationship per office.
- Employee HR records.
- Leads at every funnel stage (some fully converted to customers, some
  stopped partway — a real pipeline never converts 100%).
- Customers (individual + corporate).
- For a subset of customers, the FULL sales-to-active-policy chain: risk
  profile, needs assessment, insurance program, opportunity, RFQ, quotation,
  comparison, recommendation, client decision, and a policy taken all the way
  to ACTIVE (placed, issued, checked by a different officer, delivered,
  acknowledged) — then an invoice and/or a claim on top of it.
- A handful of complaints, incidents and vendors.

## Before running it — once

The DEV database needs its base seed and RBAC data already in place, and the
`ibms_app` Postgres role's password needs to match `.env`'s
`APP_DATABASE_URL`. Both are almost certainly already true if you've been
running the app locally, but if the script's preflight check stops with
"Default organization not found" or "No RBAC permissions found", run:

```
npm run db:seed
```

from the repo root first (this is the ordinary reference-data seed, safe and
idempotent — it will not touch or duplicate anything if already run).

## Running it

From `apps/api/`:

```
npm run seed:demo
```

**It has now been run end-to-end** against the dev database: a full-scale run
completed in ~3.5 minutes with **1,292 rows and zero failed attempts**, and all
30 pipeline policies reached `ACTIVE`. Five defects found on the way are fixed
(see _Fixed after first execution_ at the end).

**Still smoke-test small first** whenever you change the script or the DTOs it
calls — it is much faster to read 200 rows of output than 1,300:

```
DEMO_EMPLOYEES_PER_ORG=2 DEMO_CUSTOMERS_PER_ORG=5 DEMO_LEADS_PER_ORG=4 DEMO_FULL_PIPELINE_PER_ORG=2 DEMO_COMPLAINTS_PER_ORG=1 DEMO_INCIDENTS_PER_ORG=1 DEMO_VENDORS_PER_ORG=1 npm run seed:demo
```

(PowerShell doesn't support that inline `VAR=value cmd` syntax — set them
first instead:)

```powershell
$env:DEMO_EMPLOYEES_PER_ORG="2"
$env:DEMO_CUSTOMERS_PER_ORG="5"
$env:DEMO_LEADS_PER_ORG="4"
$env:DEMO_FULL_PIPELINE_PER_ORG="2"
$env:DEMO_COMPLAINTS_PER_ORG="1"
$env:DEMO_INCIDENTS_PER_ORG="1"
$env:DEMO_VENDORS_PER_ORG="1"
npm run seed:demo
```

Watch the console output. It prints progress per stage and, at the end, a
summary with the count of rows created vs. failed attempts, plus the first 20
error messages if anything failed. A full JSON report (every login the
script created, exact counts, every error) is written to
`apps/api/scripts/seed-demo-report.json`.

**A step that failed makes the run end with an error that names it** (module 11). The rest of the
data is in place and the logins are released first. A refusal the product is right to give is
declared where the step is written, by its code, and is counted under `expected` in the report: a
screening hold nobody accepted, a high-risk file waiting at enhanced due diligence, a policy whose
line has no commission agreement, and an office where nobody is due for erasure. Any other refusal
fails the run. The same holds for the top-up.

**If the smoke test looks clean**, clear the env vars (`Remove-Item Env:DEMO_*`
in PowerShell, or just open a fresh terminal) and run `npm run seed:demo`
again for the full default scale (~500 customers, 20 employees, 30 full
policies, across both offices — expect this to take several minutes, it is
several hundred real HTTP + Postgres round trips, not a bulk insert).

**If something fails partway**, it is safe to just run `npm run seed:demo`
again — every unique field (emails, national IDs, policy numbers, ...) is
randomized per run, so a re-run adds more data rather than colliding with
what's already there. The 8 actor accounts per office are the one exception:
they're looked up by a fixed email and reused, so credentials stay stable
across runs.

## Logging in to see it

**MFA on first sign-in.** The script leaves every demo account with MFA
switched OFF, so you sign in with the password alone. The app will then refuse
every screen until you enrol an authenticator — that is Part II §4.3.2's forced
enrolment working as designed, not a fault. Go to **Settings → Security**,
scan the QR with any TOTP app, and enter one code; after that the account works
normally. (`/auth/me` and the two enrolment endpoints are the only routes
reachable before you do, which is what makes this possible.)

Do NOT leave an account with MFA enabled but no authenticator paired — it
locks the account out permanently, because the TOTP secret the script
generated for its own API calls is never shown to anyone.

**This went wrong once, and the guardrails below exist because of it.** The
first full run finished about an hour before `releaseActorsForHumanLogin` was
written, so all sixteen accounts were handed back enrolled and unusable while
the report read `0 failures`. Three things now make that hard to repeat:

- The release runs **after the whole seed**, not at the end of each office's
  happy path. An actor is locked from the moment its enrolment returns, so
  every line between there and the release is a window in which one throw
  strands eight real accounts — and an office-level failure is caught and
  logged as a single line, which would never read "and nobody can sign in".
- It finds the accounts **by email**, not from the in-memory actor map. That
  map holds only actors whose whole create-login-enrol attempt succeeded, and
  enrolment is two HTTP calls: an actor that enrolled and then failed to
  verify owns a credential the map never recorded.
- The run **ends by re-reading the database** and fails, naming names, if any
  demo account is still `mfaEnabled` or still owns a credential. Without that
  the damage is silent, which is exactly how it shipped.

The report (and the console output) lists one login per RBAC role per
office, all sharing **the password you set in `DEMO_PASSWORD` for that run**.
The script has no default and refuses to start without one; the report does
not record it, because a gitignored file is still a file. For example
`demo.sales@office-a.ibms.internal` / `demo.placement@office-a.ibms.internal`
/ `demo.manager@office-b.ibms.internal`, etc. Log in as whichever role's
screens you want to demo; a Sales officer's login will show the leads,
prospects and customers it created, a Placement officer's the
opportunities/RFQs/policies, and so on.

### The two demo insurance companies — module 19, 2026-12-24

The run ends by writing **two fictional insurance companies**, so the insurer's portal has
somebody on the other side of it. Their names say what they are: «شركة التأمين التجريبية الأولى
(وهمية)» and «شركة التأمين التجريبية الثانية (وهمية)». The code is its own file,
`seed-demo-insurer-companies.ts`, and `seed-demo.script.ts` calls it in one line after both
offices are done — it writes with Prisma rather than through the api, because registering an
insurance company is the platform operator's act and the demo seed holds no operator session.

| Company | Slug               | Prices with                                      | Sign in as                                                                |
| ------- | ------------------ | ------------------------------------------------ | ------------------------------------------------------------------------- |
| الأولى  | `demo-insurer-one` | **two persons** — one prepares, another approves | `demo.underwriter@…` prepares · `demo.approver@…` approves                |
| الثانية | `demo-insurer-two` | **one person** — the same person may approve     | `demo.approver@…` — that role holds both the prepare and the approve code |

Each has three accounts, `demo.admin@`, `demo.underwriter@` and `demo.approver@<slug>.ibms.internal`,
under the **same `DEMO_PASSWORD`** as the offices'. Each is linked to one insurer record in each
demo office, with the lines it offers, which is what makes «بوابة الشركة» appear as its route on
a request for quotes.

- ⛔ **The seven portal codes are held by the two demo working roles only** — «مكتتب (تجريبي)» and
  «معتمِد التسعير (تجريبي)». The company's administrator holds none of them, exactly as a real
  company's would on day one: sign in as `demo.admin` and the seven are in the matrix, marked new.
- The run is idempotent: a second run finds the companies and changes nothing.
- `demo:release` matches the `demo.` prefix, so it releases these six accounts' second factor
  with the offices'.
- It also sets «اطبع نسبة العمولة على ورق العميل» **off** in both demo offices (decision 221/1).

#### A third company, and a sample form — module 19 «what is left», 2026-12-25

- **«شركة التأمين التجريبية الثالثة (وهمية)»**, slug `demo-insurer-three`, with the same three
  accounts — and **linked to NO office**. A real office meets a registered company exactly so:
  it links one of its own insurer records to it on the insurer's file («ربط بشركة مسجَّلة»), and
  from then on a request to that record goes through the portal. The live act
  `module-19-what-was-left.live.spec.ts` does that with a record it registers itself.
- Each company now carries a **registration number that says what it is** — «تجريبي-0001»,
  «تجريبي-0002», «تجريبي-0003» — because the link screen shows that number to confirm the choice.
- Company ONE's insurer record in each demo office gets a **clearly fictional sample form**, one
  version per line it offers. Its first box reads «ملاحظة: نموذج تجريبي (وهمي) — ليس نموذج أي
  شركة مرخَّصة», and it carries boxes for the national number, the establishment number, the
  phone, the e-mail and the address (decision 221/3 fills those from the customer's file) plus
  «الرقم الوطني للسائق», which must stay empty: somebody else's number is not the customer's.
  Idempotent — a line that already has a form is left alone.
- `demo:release` reaches the third company's accounts too (the `demo.` prefix).

### The demo's claims, in the light form — module 10, 2026-12-25

`apps/api/scripts/seed-demo-claims.ts` — its own file, with one import and three calls in
`seed-demo-core.ts`.

The demo used to register a claim, attach documents, submit it for assessment, decide the
assessment, record a settlement and second-approve it. **Every one of those routes answers a named
refusal now** («قرارات ٩ تشرين الأول» رقم ٤٣: the office follows a claim, it does not
assess or settle it), so `settleClaim` is gone and a seed that still called it would report dozens
of failures.

What it writes instead, through the real routes as the claims actor:

- **every claim is sent to its company** (`POST /claims/:id/sent`), a few days after the loss;
- a fifth stay there with nothing recorded — the old ones are the claims that read
  «لم يتم الرد في الوقت المحدد»;
- some stop at «طلبت الشركة أوراقاً», the rest have their papers recorded complete;
- the company's decision is recorded as it arrived — approved, partly approved or refused, the
  last two with the company's reason;
- three in ten of the decided stay **not told**, which is the row the day home shows;
- the rest are told, with time, channel and wording, and some of those are closed.

And once per office, **before any claim** (a claim reads its company's period when it is
reported): eight required papers across three lines, one of them medical; the office's «راكد»
limit, 30 days; and **three companies with three different claim response periods (5, 7 and 12
working days)** on their agreements, the rest with none so they use the office's figure.

⚠️ `claimsSettled` in `seed-demo-report.json` keeps its name and now counts claims **the company
decided**.

⛔ No settlement row is written by the seed any more. An old settlement can be seen only on a
database seeded before this change and migrated.

**A floor of one motor policy per office.** A chain's line is a draw, and a database built from
nothing on 2026-12-25 gave office A no motor policy at all — so the vehicle-claim periods and the
company's fourteen days, which are counted on a motor claim only, had nothing to be shown beside.
The first full chain of each office whose programme and insurers allow it takes `Motor Fleet`;
every chain after it is the same draw as before.

## Verifying tenant isolation

Log in as an Office A actor and an Office B actor (two different browser
profiles / incognito windows, since sessions are cookie/token based) and
confirm neither can see the other's customers, policies, etc. — this is the
same check `apps/api/test/tenant-isolation.e2e-spec.ts` already automates,
just eyeballed through the UI this time.

## Scope note

This intentionally does not touch every one of the ~185 database models —
KYC document capture/UBOs, uploaded claim papers and the loss adjuster's
record, and several back-office modules (BCP/DR plans, information
assets, internal audit findings, DSR/consent records, and others) are not
seeded. What's here covers the primary sales → policy → claims/finance
journey plus HR, leads and back-office basics, which is what most of the
frontend's dashboards and list screens read from.

## Fixed after first execution

Found by actually running it; recorded so the same mistakes are recognisable
if the script is extended:

1. **Every call 403'd `MFA_REQUIRED`.** `MfaRequiredGuard` is a global
   `APP_GUARD` that rejects any request whose user has `mfaEnabled = false` —
   for _every_ role, not just the three always-MFA ones. But login returns an
   MFA _challenge_ instead of a session when `mfaEnabled = true`. There is
   therefore no single value that works: the account must log in without MFA
   and enrol over that session, which is what every e2e spec's `makeUser` does.
2. **Demo accounts were left locked out.** Consequence of the fix above: the
   enrolment secret is generated in-process and discarded, so MFA is now
   switched back off at the end of the run. The first version of that release
   was written after the full run had already happened and was never applied
   to it — see "MFA on first sign-in" above for what that cost and what now
   prevents it.
3. **~1 pipeline in 3 died at the RFQ.** The line was picked from the
   _insurer's_ list, but an RFQ's `insuranceLine` is validated against the
   lines the Opportunity's Insurance Programme designed — which come from the
   randomised needs assessment. Now picked from the intersection.
4. **`'Property All Risks (Fire)'` is not a coverage line.** The canonical set
   is `COVERAGE_LINES` in `insurance-program.config.ts`; a near-miss name is a
   line that does not exist, and every RFQ naming it 422s.
5. **Every claim 422'd.** Policies incepted in the _future_ while losses were
   dated in the _past_, so no loss could fall inside cover. Inception is now
   back-dated and the loss date derived from it.
6. **Re-runs 409'd on employees.** The actor→Employee link is one-to-one, so
   the second run tried to re-link accounts that were already linked. Now it
   only links actors that are not linked yet.

`SCHEDULED_JOBS=disabled` is also set by the script itself before the app
boots: `.env` (unlike `.env.test`) does not carry it, so all 19 cron jobs would
otherwise register and fire mid-run — including a real multi-megabyte sanctions
download and the 4-hourly re-screen batch running over customers the script is
still creating.

### What the Central Bank is given, the training register and complaints — module 12, 2026-12-27

`apps/api/scripts/seed-demo-module-12.ts` — its own file. It writes, through the real routes and
once per office (an office that already holds a professional course is left alone): a complaint that went up a level, the office's complaints contact,
a request handed to another employee, training courses, last year's submissions, the office's own concentration percentage, an
insurer's violation, and letters exchanged with the Central Bank. Every text says «تجريبي».
