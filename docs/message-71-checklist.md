# Message 71 — the plan, one row per item

Decision 197 orders message 71 as a **plan** rather than a list of requests: seventeen items in a
fixed order, worked top to bottom, with no item left half-built and no report written until every
row below reads `done`.

**This file is the plan, and it lives in the repository rather than in a session's memory.** The
owner's instruction is explicit about why — «لو ما عملها هالمرة و ترك نص الشغل فاضي لازعل» — so a
session that ends mid-way is survivable only if the next one can read where it stopped. A session
starting here reads this table and continues at **the first row that is not `done`**.

`npm run check:message-71` fails while any row is open and prints the open rows by number and
name. **The report in item 17 may not be written while that gate fails** — which is the whole
mechanism: the closing claim «لا شيء مفتوح» is true by measurement rather than by assertion.

## How a row is filled

`state` is `open`, `in progress` or `done` — nothing else, and the gate refuses a fourth word.
A row reaching `done` carries **the commit that did the work** and the proof that it is finished.
A row whose state says `done` with an empty commit or an empty proof is refused: those two cells
are what make the state checkable by somebody who did not do the work, where the state column on
its own is only an assertion.

⚠️ **The row update is the commit AFTER the work it names, not the same one** — a hash cannot
name the commit it is written in. So an item is its work commit (or commits), then a small commit
flipping the row to `done` with that hash. The alternative is a row naming no commit, which is
the one shape this gate exists to refuse.

| # | item | state | commit | proof |
|---|---|---|---|---|
| 1 | merge #105 | done | ee05bbff | 6/6 check-runs SUCCESS by name, `CLEAN`, 0 flaky (94 a11y + 1151 Playwright passed) |
| 2 | checklist file + `check:message-71` | done | a041b44b | self-test 7/7 both directions; `npm run check:message-71` rc=1 listing items 3-17 by number and name |
| 3 | counted tab strip works on 4 record screens | done | 7e10e60e | `record-tabs-live.spec.ts` 12/12 on a fresh build, pressing every tab on all four screens; plant (dead strip restored) kills 7 of 12 by name, reverted byte-identical |
| 4 | `/opportunities/[id]` panes + 4 empty-state sentences | done | cb164a03 | `opportunity-panes.spec.ts` 8/8 (early-stage says why, issued does NOT); all 6 specs reaching the screen 67/67 unchanged; inline-styles 764->752, opacity 63->61 |
| 5 | `/internal-controls` new design | done | 973993af | three tabs -> ONE register of controls with a STATE per row and its violations in the side panel; owner + last-test columns measured ABSENT in the data and reported; orphan-violation guard; 32/32 across five specs |
| 6 | `/audit-trail` no id fields (170) - finding 9 | done | 973993af | `workflow-history.read` added to POLICY_/CLAIM_SEARCH_CODES (route widening, no grant); each gains exactly EXTERNAL_AUDITOR, pinned by name in `route-role-reach` 27/27; new `policy-search-narrowness` 2/2; chooser follows the type; 15 of 18 types keep a typed field (no searchable column) and that is reported |
| 7 | `/operational-pi-risk` no id field (170) | done | c21b3f8e | the uuid box is a `PickList` over the list the page ALREADY loads -- `GET /pi-policy` exists on `pi-policy.manage`, the tab's own code, so no route and no widening was needed; my recorded reason was wrong about what exists |
| 8 | `/payment-channels` bank picker (170) | done | c21b3f8e | new `GET /reference-data/banks` on the screen's own three codes (any-of), admitting EXACTLY `FINANCE_COLLECTIONS_OFFICER`, pinned by name in `route-role-reach` 29/29; a narrow second route, not an any-of on the eight-list one (170/3); `check:known-domain-fields` blocked **0** |
| 9 | primary hover colour + `openFill` | done | c21b3f8e | the fill is `var(--btn-fill)` inline and the stylesheet moves the property -- no `!important`, no caller changed, the three look words still inline so `expectBaseShapedPrimitive` holds (96/96); `panel-motion` 11/11 with a plant that kills it by name. `openFill` is NOT a defect: superseding a declared legal value is a register decision, and `correctInstrumentLegalValue` records the owner refusing the same hazard |
| 10 | accounting zeros - ageing spread, receipts, remittances | done | 6261a8b0 | `Remittance` held ZERO rows on her database, which is why `/insurer-accounting`'s two columns read zero and why re-seeding had not fixed it: 11 are seeded now through the real route, against the 7 invoices already at `RECONCILED`. Measured on the probe after the run: invoices 11 REMITTED + 10 INVOICED, receipts 11, remittances 11. The OVERDUE ageing buckets are unreachable through the api, measured 2026-12-12, and the run prints a `NOTE:` saying so with its own count - every invoice is `dueDate: +30`, the create route refuses a past due date BY NAME and nothing corrects one. Not written round in SQL: a guard is the api's boundary. |
| 11 | data for every walk note that asked for it | done | 6261a8b0 + 6c8ea860 | Read off the probe after the run (SQL census, not typed): `/renewal-cases` 8 IN_PROGRESS + 2 RENEWAL_DUE - `/dsr` 8 RECEIVED - `/data-sharing-approvals` 6 awaiting approval - `/operational-pi-risk` 8 open + 2 closed risks, 4 PI policies, 2 PI events - `/service-requests` 2 open + 2 in_progress + 2 fulfilled - `/consent` 50 given + 2 withdrawn, 2 text versions - `/privacy-notices` 14 published - `/bank-reconciliation` 6 open exceptions - `/internal-audit-findings` 6 open + 2 closed - `/payment-channels` 20 active - `/client-accounting` 21 invoices + 11 receipts - `/insurer-accounting` 11 remittances - `/documents` 27 stored (needed nothing; 18 existed already). `/dsr` stays at RECEIVED because `dsr.handle` is the DPO's alone and no seeded actor is one; `sample.dpo` from the base seed works that queue. |
| 12 | additive seed safe to re-run, no reset | done | 6261a8b0 + 6c8ea860 | SIX runs on a probe copy seeded from nothing (`ibms_topup_probe`, port 5434): run 1 wrote, runs 2, 3 and 4 each wrote nothing and failed nothing - 17 tables, identical counts, ONE sha256 across both census files; then the two advance steps landed and runs 5 and 6 repeated it per-state. The global refusal is gone: `seedPaymentChannels` guarded the WHOLE script on a count of `PaymentChannel` rows and threw unless `DEMO_TOPUP_AGAIN` was set, so everything added after 7 December reached her database never. Her database took no writes at any point, verified four ways (no Part C row, no user updated that day, no refresh token issued that day, latest customer still 6 December). |
| 13 | `docs/owner-steps-after-71.md` | done | 394bc3b0 | Seven commands, copied as they stand, with the expected output measured from her own database rather than guessed (7 invoices at `RECONCILED`, 3 at `INVOICED`, 5 of 16 policies expiring inside 90 days). Names the two things that have bitten her: `git submodule update` after a pull, and `db:generate` after a schema change. The password step is `Read-Host` so no credential reaches the shell history. |
| 14 | closure doc + report true | done | 394bc3b0 | `grep "13 of 76" docs/` in Arabic-Indic digits returns NOTHING - item 14's own acceptance test - and `check:section-5-worklist` measures 76 rows / 76 on their template / 0 outstanding. The §٥ table is regenerated by `section-5-worklist.py --markdown`, never hand-edited, and the old figure is kept IN WORDS one line above. Message 70's report keeps its measurements and gains a block at the top naming every item message 71 closed, including the three whose stated reasons turned out to be wrong. |
| 15 | Arabic register | done | 02e7cdf2 + 6c8ea860 | 11 of 11 new dictionary keys had rows; the demo content was registered BY GROUP and a per-sentence sweep found 16 of 24 with NO row. §٢٦ is generated from the seeder now, 25 rows one per sentence, and the sweep is a gate: `check:demo-arabic` inside `check:error-sentences`, budget zero, both directions. It caught a sentence of mine written minutes after it. Two plants, each naming the exact sentence, reverted byte-identical. |
| 16 | full proof + last merge + `main` green | done | 05151676 (+ merge 182b570b) | whole Playwright suite **1266 passed / 0 failed / 0 flaky** locally against a build proven by `.next/BUILD_ID`, and 1173 + 94 axe on the runner - `test:a11y` 94/94 - api unit 336 files / 4408 tests - web unit 82 / 891 - db unit 19 / 197 - tsc web, api and db all 0 - api EMITTING build rc=0 - **all 54 `check:*` gates rc=0**, the list taken from package.json rather than chosen - eslint rc=0 on every touched file, the five web warnings proven pre-existing at ee05bbff - **6/6 check-runs success by name on 05151676, CLEAN, 0 flaky** - merged as 182b570b - **main's own run 5/5 success read by name** (five not six: the recorded push-to-main CodeQL behaviour). Three CI refusals on the way, all mine and all named in the report. |
| 17 | the report | done | `module-1/message-71-report` - a commit cannot name itself | `docs/message-71-report.md`, whose top line is «لا شيء مفتوح». ⚠️ That claim is true BY THIS GATE and by nothing else: the report may not be written while a row is open, so the file and this row are one commit. `npm run check:message-71` rc=0 with all seventeen rows `done`, self-test 7/7. |
