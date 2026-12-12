# Message 71 — the report

# لا شيء مفتوح

**Owner decision 197.** Seventeen items, one plan, worked top to bottom.
`npm run check:message-71` reads `docs/message-71-checklist.md` and refuses a report while any
row is not `done`. That gate is rc=0, which is the only reason the line above may stand: the
claim is a measurement rather than an assertion, and the gate prints the open rows by number and
name when it is not.

Every figure in this file is read off a command named beside it. Nothing is counted by hand.

---

## The plan, and why it is a file

Her instruction was «بدنا نعمله بلان بالرسالة نرتب افكاره عشان يعملهم وحدة وحدة و ما ينسى شي
ابدا» — and «لو ما عملها هالمرة و ترك نص الشغل فاضي لازعل».

So the plan is `docs/message-71-checklist.md`, in the repository rather than in a session's
memory, with a gate over it. A session that ends mid-way is survivable only if the next one can
read where it stopped: it reads that table and continues at the first row that is not `done`.
This message used that: the work crossed a context boundary and continued at row 10.

| | |
|---|---|
| rows | **17** |
| `done` | **17** |
| open | **0** |
| the gate | `npm run check:message-71` rc=0, self-test 7/7 |

⚠️ **AND THE GATE REFUSES A ROW THAT CANNOT BE CHECKED BY SOMEBODY WHO DID NOT DO THE WORK.** A
`done` row must name the commit that did it and the proof that it is finished; a `done` row with
an empty commit or an empty proof is refused, and so is a fourth state word and a deleted row.
The state column on its own is only a claim.

---

## What each item did

### 1 — PR #105 merged

6/6 check-runs `success` read BY NAME on its head, `mergeStateStatus: CLEAN`, **0 flaky**, 94
axe tests and 1,151 Playwright tests passed. Merge commit `ee05bbff`.

### 2 — the checklist and its gate

`scripts/measurements/message-71-checklist.py`, self-test 7/7 in both directions. It refuses a
fourth state word, a `done` row with no commit, a `done` row with no proof, and a row deleted
from the table.

### 3 — the counted tab strip does something when you press it

🔴 **AND THE REPAIR MESSAGE 70 PREDICTED WAS HALF OF IT.** That report said the strip was dead;
measured, **five of the api's own `href`s named the page the reader was already on** while
counting records that live elsewhere. So a tab could not have worked by being made pressable —
it had to be told where it points.

⟶ `FileTabSpec.href` takes the related record's id now, so a needs-assessment tab points at the
customer and an opportunity's quotations tab at `/rfqs?opportunityId=`. A tab naming another
route NAVIGATES as a link and keeps its count; a tab naming this page SHOWS that pane; a tab
nobody can open is not in the strip at all. ⛔ No new permission code and no grant.

`record-tabs-live.spec.ts` presses every tab on all four record screens, 12/12 on a fresh build.
**Plant: the dead strip restored kills 7 of 12 by name.**

### 4 — `/opportunities/[id]` stops scrolling

Eight sections became eight panes. 🔴 **And four of them returned `null` from a policy they read
themselves** — so the screen had sections that could never show anything, which is why her
scrolling note survived the template conversion. Fixed first; the panes followed. Four empty
states say why a pane is empty and what fills it; ⛔ the issued-policy pane does NOT, because a
policy that exists needs no explanation.

### 5 — `/internal-controls` is one register of controls

Three tabs became ONE: every control with its STATE, and its violations inside its own panel.
⚠️ Measured, two of the three tabs were the same subject split in half. `controlState()` tests
`dormant` FIRST, because a control that has never run has no violations to count and a scan that
found none is a different fact.

### 6 — `/audit-trail` has no identifier fields

🔴 **MESSAGE 70 CITED THE WRONG RULE.** It said a picker would 403 and that granting a code is
forbidden — and decision 170 ruling 1 is that **the screen's own permission opens the search it
needs**: a ROUTE widening, never a grant. `POLICY_SEARCH_CODES` and `CLAIM_SEARCH_CODES` gained
`workflow-history.read`, each admitting exactly `EXTERNAL_AUDITOR` more, pinned BY NAME in
`route-role-reach.spec.ts` in the seeded grid and in a real new office. The route returns the id
and the label and nothing else, pinned by `policy-search-narrowness.inventory.spec.ts`.

⛔ **AND THE TYPED BOX STAYS, WHICH IS A DATA FACT.** The chooser FILLS the field rather than
replacing it — that is what keeps an arriving `?entityType=&entityId=` link working — and
**fifteen of the eighteen workflow entity types carry no human-readable column at all**, so a
chooser over them would search nothing. Those keep the field and the hint that says where the
identifier comes from.

### 7 — `/operational-pi-risk` has no identifier field

🔴 **MESSAGE 70 WAS WRONG ABOUT WHAT EXISTS.** It said a picker would need a route with its own
codes; `GET /pi-policy` exists on `pi-policy.manage`, that tab's own code, **and the page was
already calling it**. The box is a `PickList` over the list the page already loads — no route, no
grant. `TYPED_IDENTIFIER_BUDGET` fell 10 → 9 and the gate demanded it.

### 8 — `/payment-channels` picks a bank

A new `GET /reference-data/banks` on the screen's own three codes (any-of), admitting EXACTLY
`FINANCE_COLLECTIONS_OFFICER`, pinned by name. ⛔ Not a wider gate on the eight-list route, which
would have handed a broker a provider's register.

### 9 — the primary button darkens on hover

🔴 **AND MESSAGE 70 WAS HALF WRONG ABOUT WHY IT WAS HARD.** It said an inline declaration beats a
stylesheet rule so the fix needed `!important` and a change to every caller. The inline
declaration still wins the cascade — and its VALUE does not: `Button`'s fill is
`var(--btn-fill, …)` and the stylesheet moves the property. No `!important`, no caller changed,
and the three look words stay inline or it is not the primitive.

⚠️ **AND `globals.css` CARRIED A FALSE CLAIM FOR A YEAR**: a `:hover` rule with `!important`
applies only WHILE HOVERED and can never win over a resting value. Corrected in place.

### 10 — the accounting zeros

🔴 **RE-SEEDING WOULD HAVE GIVEN THE SAME ZEROS, WHICH IS WHY «§4's SEED WORK» WAS NOT AN
ANSWER.** Two causes wore one symptom:

- `/insurer-accounting`'s two remittance columns were zero because **`Remittance` held ZERO rows
  at all** — measured on her database — while seven invoices sat at exactly `RECONCILED`, the
  status the remit act needs. **Eleven remittances** are seeded now, pressed through the real
  route.
- ⛔ **`/client-accounting`'s OVERDUE buckets are unreachable through the api (2026-12-12)**,
  measured rather than assumed:
  every invoice is raised `dueDate: +30`, the create route REFUSES a past due date by name («an
  invoice is due today or later»), there is no correction path and no endorsement or adjustment
  route sets it. So the buckets are correct arithmetic on a book whose invoices were all raised
  recently, **and the run prints a `NOTE:` saying so with the count it measured**.

⛔ **Writing round the guard in raw SQL was available and is refused.** A guard is the api's
boundary, and a demo row that could not exist through the product demonstrates something the
product does not do. Her instruction said to take the honest route the api allows and say which;
the api allows none here, and the run says so.

### 11 — data for every screen her walk named

Read off the probe after the run by SQL census, not typed:

| screen | what is on it |
|---|---|
| `/renewal-cases` | 8 IN_PROGRESS + 2 RENEWAL_DUE |
| `/dsr` | 8 RECEIVED |
| `/data-sharing-approvals` | 6 awaiting approval |
| `/operational-pi-risk` | 8 open + 2 closed risks · 4 PI policies · 2 PI events |
| `/service-requests` | 2 open + 2 in_progress + 2 fulfilled |
| `/consent` | 50 given + 2 withdrawn · 2 text versions |
| `/privacy-notices` | 14 published |
| `/bank-reconciliation` | 6 open exceptions |
| `/internal-audit-findings` | 6 open + 2 closed |
| `/payment-channels` | 20 active |
| `/client-accounting` | 21 invoices · 11 receipts |
| `/insurer-accounting` | 11 remittances |
| `/documents` | 27 stored on the probe — ⚠️ **this screen needed nothing and Part C writes no document at all**: her own database already held 18 when it was measured, and the rows come from the chains the main seeder runs |

⚠️ **AND TWO QUEUES CAME OUT IN ONE STATE AND WERE ADVANCED**, because a register where every row
reads the same shows one shape and her note asks for data «كأن موظفين حقيقيين يعملون». One risk
is closed (that register's statuses are exactly `open` and `closed`, so there is no middle) and
two service requests are worked.

⛔ **AND `/dsr` STAYS AT `RECEIVED`, MEASURED**: `dsr.handle` and `dsr.close` are
DATA_PROTECTION_OFFICER's alone and there is no DPO among the seeder's ten actors. It needs none
— `sample.dpo` exists from the base seed and `docs/first-run.md` records it opening Privacy 9 of
9 — and `RECEIVED` is the right state for a request that has just arrived with its statutory
clock running.

⛔ **AND NOTHING IS CANCELLED.** A cancellation is a decision not to serve a customer, and
inventing one puts a judgement in the demo that nobody made.

### 12 — the seed is safe to run again

🔴 **AND THE REASON SHE HAD RECEIVED NOTHING SINCE 7 DECEMBER IS IN THIS ITEM.**
`seedPaymentChannels` guarded the WHOLE script on a count of `PaymentChannel` rows anywhere in
the database and threw unless `DEMO_TOPUP_AGAIN` was set — an environment variable that was
undocumented and reached her nowhere. **So the one command she runs to receive new demo data
could run once in its lifetime.** It is a reporting line now, and every step is idempotent BY
READ rather than by one flag over all of them.

**Proven on a copy, six runs.** A probe database seeded from nothing, then the top-up four times:
run 1 wrote, runs 2, 3 and 4 each wrote nothing and failed nothing — 17 tables, identical counts,
one sha256 across both census files. The two advance steps then landed and runs 5 and 6 repeated
it per state.

⚠️ **AND THE PROBE'S FIRST ATTEMPT PROVED LESS THAN IT LOOKED LIKE.** The application has TWO
pools — `DATABASE_URL` (the owner role: identity, migrations, seed) and `APP_DATABASE_URL`
(`ibms_app`: every ordinary request) — and setting only the first sent identity to the probe
while ordinary requests still went to the dev database. Every actor login died with a
`RefreshToken_userId_fkey` 500.

✅ **Her database took no writes at any point, verified four ways**: no Part C row, no user
updated that day, no refresh token issued that day, latest customer still 6 December. ⛔ No
database was dropped, reset or emptied.

⚠️ **AND THE PROBE CAUGHT WHAT NO STATIC CHECK COULD.** The service-request step opened with
`if (already >= n) return 0` — correct while creating was all it did, and it skipped the new acts
on every database that already had the rows, which is **every database the top-up exists for**.
The guard spec cannot see it: the routes it names are real and declared. That is why the double
run is a measurement and not a formality.

### 13 — `docs/owner-steps-after-71.md`

Seven commands, copied as they stand, in order, with nothing to decide. The expected output is
measured from her own database rather than guessed. It names the two things that have bitten her
before — `git submodule update` after a pull, and `db:generate` after a schema change — and the
password step is `Read-Host`, so no credential reaches the shell history.

### 14 — the closure doc and the report say what is true

`grep "١٣ من ٧٦" docs/` returns **nothing**, which was this item's own acceptance test, and
`check:section-5-worklist` measures **76 rows / 76 on their template / 0 outstanding**. The §٥
table is regenerated by its own script, never hand-edited, and the old figure is kept IN WORDS
one line above the new one — a document that silently acquires a better number destroys the
record of what it used to claim.

⚠️ **AND MESSAGE 70's REPORT KEEPS ITS MEASUREMENTS RATHER THAN LOSING THEM.** Each one records
WHY something was left, and **three of those reasons turned out to be wrong** — items 6, 7 and 9
above. A report with its findings cut out cannot show that. It gains a block at the top naming
every item message 71 closed.

### 15 — the Arabic register

Every Arabic sentence this message wrote is the engineer's, written per site, and registered
(decisions 180 ruling 4 and 191). 11 of 11 new dictionary keys had rows.

🔴 **AND THE DEMO CONTENT WAS REGISTERED BY GROUP, WHICH A MEASUREMENT OF ITS OWN CLAIM
DEMOLISHED**: «`DSR_REQUESTS` ×٤» with one member quoted and «and four others» after it — **16 of
24 sentences had no row**. A group heading proves nothing about the fifth member, and the
register's own paragraph says what it is for: «لأنَّ السِجلَّ هو ما يُبقي الكلماتِ للإدارةِ
تُغيِّرُها».

⟶ §٢٦ is **generated from the seeder**, 25 rows one per sentence, and the sweep is a gate:
`check:demo-arabic`, budget zero, both directions — a sentence with no row, and a row quoting a
sentence no seeder carries any more. **It caught a sentence of mine written minutes after it.**

### 16 — the proof

Below. And it took THREE CI REFUSALS to get there, every one of them mine, so they are in this
report rather than smoothed out of it.

**(a) THE DECISION PANE RENDERED AN EMPTY BOX.** `ClientDecisionSection`'s catch sets
`decision = null` AND `loadError`, and the render tested the STAGE condition first — so a failed
read returned `null` and the pane was an empty `<div>`. ⚠️ **And my first fix made it worse in the
honest direction**: an empty state there tells an office whose read FAILED that no recommendation
has been sent yet, which is decision 170's defect exactly. The order is loading, then the error,
then the stage, then the content.

🔴 **AND THE PLANT PROVED IT BY FAILING TO FIRE.** The fixture never routed `/client-decisions`
at all, so the pane's state was a RACE: every run exercised the error path and the two hosts
differed only in how fast the failure arrived — slow enough here that the assertion caught the
LOADING paragraph and passed. The shipped defect restored passed **8 of 8** on this host until the
route was added. **A plant that cannot fire is not a plant**, and «the plant passed» is the signal
that a test is pointed at something other than its claim.

**(b) `picker-search-gates.e2e-spec.ts` WAS A SECOND HOME FOR ITEM 6's FACT**, and its refusal
witness on both widened routes is the very role the widening admits. Inverted with its reason;
`DATA_PROTECTION_OFFICER` carries the refusal now, chosen by measuring which roles are still
refused. ⚠️ I had pinned the widening in `route-role-reach.spec.ts` and swept only that one.
⛔ **And it cannot be run on this host**: that suite needs the `ibms_app` credential on db-test
and the provisioning script ALTERs a role's password — one of the three things the standing rules
stop for, with no test-database exemption. CI's own step 20 is that provisioning, which is why CI
is its venue. **Step 31 Integration tests: success.**

**(c) THE INLINE-STYLES RATCHET, WHICH IS A SEQUENCING MISTAKE.** 751 → 750, because repairing
that pane's intro took one inline declaration out of the population. I had run the 54-gate sweep
BEFORE the component change and pushed after it, so the sweep was stale for exactly the file I had
just edited. ⟶ **A gate sweep is the last thing before a push**, not an earlier checkpoint: two of
these three refusals would have been caught here rather than there.

### 17 — this file

⚠️ **AND IT COULD NOT BE WRITTEN EARLIER, WHICH IS THE WHOLE MECHANISM.** `npm run check:message-71` refuses while any row is open, and §0 of the message forbids the report while that gate fails. So the line at the top of this file is not a summary of intent — it is the state of a table the gate reads, and it became writable only when the seventeenth row did.

---

## Verified

Every figure below is read off the command named beside it, and every exit code is read from the
command itself rather than through a pipe — the first full-suite run of this message reported
«exit code 0» from a trailing `grep` while the suite said **1 failed**, which is the one way a
green claim can be wrong without anybody lying.

| what | result |
|---|---|
| whole Playwright suite | **1266 passed**, rc=0, **0 failed, 0 flaky** (15.4m) |
| against a build proven by | `.next/BUILD_ID` = `TnbxUvsaIAxX6APmEAoRL`, removed before the build and present after |
| `npm run test:a11y` | **94/94**, rc=0 |
| api unit | **336 files / 4408 tests**, rc=0 |
| web unit | **82 files / 891 tests**, rc=0 |
| db unit | **19 files / 197 tests**, rc=0 |
| `tsc` web / api / db | **0 / 0 / 0**, zero output lines each |
| api EMITTING build | rc=0 — the check `--noEmit` is structurally blind to |
| every `check:*` gate | **54 of 54 rc=0** |
| eslint | rc=0 over all 46 touched source files, prettier included |
| CI on the branch head | **6/6** check-runs `success` on `05151676`, read BY NAME, `CLEAN`, **0 flaky** (1173 Playwright + 94 axe + 891 web unit on the runner, and the word «flaky» appears nowhere in the run log) |
| the merge | PR #106, merge commit **`182b570b`** |
| `main`'s OWN run | **5/5** `success`, read BY NAME on `182b570b` — ⚠️ FIVE not six, which is the recorded push-to-`main` CodeQL behaviour and not a missing check |

⚠️ **AND THE GATE LIST IS TAKEN FROM `package.json` RATHER THAN CHOSEN**, so a gate added after
this sweep was written is run by it. `check:message-71` is held out and run separately, because
that one is MEANT to be red until the last row flips and folding it in would make the sweep's own
result say nothing.

⚠️ **AND THE FIRST FULL-SUITE RUN HAD ONE FAILURE, WHICH WAS MINE AND NOT THE PRODUCT'S.**
`screening-matches.spec.ts:492` died with «Target page, context or browser has been closed» beside
GPU `SharedImageManager::ProduceMemory` errors — the recorded host-pressure signature. It passes
**16/16 in isolation**, and the clean re-run with nothing competing is 1266/1266. The cause is
that I ran python gates DURING that run, which is the one thing the recorded rule says not to do.

### The ratchets, each lowered in the commit that earned it

| gate | before | after |
|---|---|---|
| `check:typed-identifiers` | 10 | **9** |
| `check:inline-styles` SCREEN | 764 | **751** |
| `check:inline-styles` UI | 129 | 129 (unchanged - measured, not assumed) |
| `check:opacity-muting` | 63 | **61** |
| `check:undated-absence-claims` | 166 | 166 (a new claim DATED rather than the budget raised) |

⚠️ **AND THE TYPED-IDENTIFIER FALL IS MEASURED RATHER THAN ASSERTED.** At `ee05bbff` that gate
listed audit-trail 3, consent 2, operational-pi-risk 1, retention-disposal 4; it now lists the
same but one, and the one is item 7's. The audit trail's three are **kept on purpose**.

### Plants, each killing only what it names, each reverted and proven byte-identical by sha256

| plant | kills |
|---|---|
| the shipped dead tab strip restored | **7 of 12** in `record-tabs-live.spec.ts`, by name |
| the hover rule removed | the hover test, by name |
| the `scaleX` growth restored | 2 of 8, the ABSENCE assertion included |
| one register row deleted | `check:demo-arabic` names the sentence |
| a stale quotation added to §٢٦ | `check:demo-arabic` names it in the other direction |
| a real one-word label added to `/audit-trail` | `check:hardcoded-english` names it by file and line, so the object-key narrowing hides nothing |

---

## What is NOT built, and why — measured 2026-12-12

⚠️ **Exactly one thing, and it is a property of the api rather than a decision to leave work
undone**: `/client-accounting`'s OVERDUE ageing buckets. The create route refuses a past due
date by name, nothing corrects one, and the run prints a `NOTE:` carrying the measured count. The
alternative was raw SQL round a guard, which is refused for the reason item 10 gives.

⚠️ **And one question is the owner's rather than the engineer's**, reported in item 9 and left
there: `openFill` on `/office-legal-values` has one caller, so once a legal figure is declared
there is no way back into the panel, and an office whose figure CHANGES cannot record the new
one. Superseding a declared legal value is a register decision — `correctInstrumentLegalValue`'s
own header records the owner refusing the same hazard, because «a field for it would let somebody
‹correct› a figure into a different period».

⛔ Nothing else. No item ended as «reported rather than built».

---

## The standing rules, each one kept

| rule | what happened |
|---|---|
| never print a secret | no credential printed; the probe's password was generated and discarded, and the owner's steps use `Read-Host` |
| never read `.env` | not read |
| no bypass | no `--no-verify`, no `--admin`, no skipped test added |
| nothing under `.github/workflows/` | untouched |
| commission and loss-ratio computation | untouched |
| no database dropped, reset or emptied | her database took NO writes, verified four ways; the probe is a separate database on a separate port |
| neither demo tag moved | untouched |
| no permission code added to a role in a real office (131) | two ROUTE widenings, each admitting one named role, pinned by name; **zero grants** |
| every Arabic sentence written and registered (180/191) | 11 keys + 25 demo sentences, and `check:demo-arabic` now counts them |
| fix what you meet (195/6) | a false `!important` claim in `globals.css`, a report whose own output contradicted itself, a gate reading object keys as copy, a gate crashing on its first finding, and sixteen files whose every line had been rewritten |
