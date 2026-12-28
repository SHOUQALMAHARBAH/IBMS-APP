# Module 15 — know your customer and anti-money-laundering: what the coordinator walks (2026-12-27)

**Built 2026-12-27** under the anti-money-laundering instructions for insurance activities
(No. 2 of 2016, as amended 2018) and owner decisions 144 ruling 12, 157 ruling 12, 167 ruling 6,
224, 226 and 233. Every row below is `open` or `ready for the walk` (decision 206); nothing closes
in this repository.

⛔ **The system claims ONE check: «فحص العقوبات».** It checks no list of politically exposed
persons and runs no money-laundering analysis; where a record or a screen said otherwise it now
says what was done.

## Who signs in — 2026-12-27

Demo office A, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.compliance` (compliance officer) | everything here: `/screening-coverage`, `/watchlist-national`, `/aml-program`, the register on `/suspicion-reports`, the risk review and the re-screen button on a customer's file |
| `demo.manager` (branch manager) | reads `/aml-program` (the officer, the assessment, the figures); reports a suspicion; holds no register code |
| `demo.sales` (sales officer) | records the customer's answer about public positions; reports a suspicion and is shown nothing of the register |
| `demo.claims` (claims officer) | holds none of the new codes: reports a suspicion like every employee; the other three screens are not in his menu and each refuses him by the permission's name |
| `demo.manager@office-d` (office D, suspended licence) | the one account of «مكتب بيان للوساطة (تجريبي)»; walks `/license-wind-down` with three real rows |

## What existed before this module — measured 2026-12-27 on `main` = `dab9154f`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 0.1 | what a screening record claims | `ScreeningService.run` wrote THREE rows per check — `SANCTIONS`, `PEP`, `AML` — with the same outcome, from one sanctions comparison. ⚠️ No web screen was ever sent a screening row (nothing under `apps/web` read `screeningType`), and `/screening-health` already said the politically-exposed list is not operational | the rows themselves claimed two checks that never ran |
| 0.2 | the two code names | `sanctions-pep.screen` (17 routes) and `aml.monitor` (5 routes: log, sweep, list, read AND close) | a name that promised a check of politically exposed persons; closing an alert not separable from reading one |
| 0.3 | every customer screened or says why | the four-hourly batch over ACTIVE customers; a file is screened when compliance presses «تشغيل الفحص» after it is submitted (corrected 28 December 2026: this said «when submitted») | no list of the customers never screened, and nowhere to write why |
| 1.4 | the Jordanian national list | the list's SOURCE existed as an enum value and a generation life cycle (validated → published → superseded, roll back) used by the automatic lists | no way to bring the national list in: no file route, no preview, no screen |
| 1.5 | list age | the generation's date was stored | no limit an office sets, nothing on a result saying the list was old |
| 1.6 | re-screening | `rerunScreening` on the api, called by NOTHING on the web; a correction of birth date or nationality already re-screened | no button; no re-screen on a new list; the result did not say why it ran |
| 1.7 | before an operation | a CONFIRMED match blocks KYC approval only (`KYC_SCREENING_HOLD_STANDS`); issuing, an endorsement and a refund asked nothing | no check and no record at the three operations |
| 2.8 | politically exposed persons | a self-declared tick box in the customer wizard and on a beneficial owner (`isPep`) | no question with who / where / when, no «unanswered», no history, no definitions |
| 2.9 | art. 4 and the thresholds | — | no legal-values row for any of them |
| 2.10 | risk rating review | one `RiskRating` row per file, overwritten; `scheduleReview` on the api, called by nothing | no history, no «next review», no who and why |
| 2.11 | the eleven hold reasons | English sentences composed on the server | Arabic |
| 3.12 | notification officer and deputy | — | everything |
| 3.13 | suspicion report | `aml.escalate` on a monitoring alert (a status, no report) | a report any employee sends, the officer's decision, the Unit's form |
| 3.14 | no tipping off | — | nothing to hide yet; nothing proved |
| 3.15 | yearly risk assessment · AML training | module 12's training register exists | the assessment record and its alert |

⚠️ **What a confirmed match does today, measured and unchanged (item 7):** a CONFIRMED screening
match blocks the approval of the KYC file (`KYC_SCREENING_HOLD_STANDS`) and nothing else. Issuing a
policy, a material change to one and a payment out were not stopped by it before this module and
are not stopped by it now; what is new is that each of the three asks whether the customer's
screening is valid and, when it is not, goes ahead and leaves a recorded warning.

## The completion table (decision 226 item 1) — 2026-12-27

An empty cell means not done. Live acts are in `apps/web/e2e/live/module-15.live.spec.ts` unless
another file is named; «clicks» are counted from the day home through the menu group
«الالتزام والمخاطر».

| item | what | api route | screen | clicks | permission code | live act (by its first words) | state |
|---|---|---|---|---|---|---|---|
| 1 | one sanctions check is one row | `POST /kyc-records/:id/rerun-screening` · `GET /kyc-records/:id/screening-results` | customer file › «اعرف عميلك» | 3 | `screening.run` · `kyc.capture` or `kyc.approve` | «item 1 — one sanctions check is written and read as ONE» | ready for the walk |
| 2 | the two codes renamed, one split | migration `20270128110000_module_15_kyc_aml` | `/settings/roles` (the matrix) | 2 | `sanctions.screen` · `aml.alert.open` · `aml.alert.close` | «item 2 — the two codes carry the names of what they do» | ready for the walk |
| 3 | screened, or a written reason | `GET /screening-coverage` · `POST /screening-coverage/:customerId/reason` · `POST /screening-coverage/:customerId/screen` | `/screening-coverage` | 2 | `sanctions.screen` · `screening.run` | «item 3 — every customer is screened or says why not» | ready for the walk |
| 4 | the national list, by hand | `GET`/`POST /watchlist-national/imports` · `GET …/:id` · `POST …/:id/publish` · `POST …/:id/reject` | `/watchlist-national` | 2 | `watchlist.national.import` (read also on `sanctions.screen`) | «item 4 — the national list is a dated file imported by hand» | ready for the walk |
| 5 | how old a list may be | `GET`/`PATCH /screening-list-age` | `/watchlist-national` › «عمر القوائم»; the result on the customer file | 3 | `screening.list-age.manage` | «item 5 — the office sets how old a list may be» | ready for the walk |
| 6 | re-screening | `POST /kyc-records/:id/rerun-screening`; automatic on a change of name, birth date or nationality and on a published list | customer file › «اعرف عميلك» › «أعِد الفحص» | 4 | `screening.run` | «item 6 — a customer is screened again from his file» | ready for the walk |
| 7 | before an operation | inside issuing, an endorsement and a refund; `GET /screening-coverage/operation-warnings` | `/screening-coverage` › «تحذيرات العمليات» | 3 | `sanctions.screen` | «item 7 — an operation on a customer with no valid screening» | ready for the walk |
| 8 | public positions: the customer is asked | `GET`/`POST /pep-declarations` | customer file › «اعرف عميلك» | 4 | `customer.pep.declare` (read also on `customer.360-view.read`) | «item 8 — the system claims no check for public positions» | ready for the walk |
| 9 | art. 4 and the thresholds, read only | `GET /aml-program/instruction-figures` | `/aml-program` › «أرقام التعليمات» | 3 | `aml.program.read` or `.manage` | «item 9 — the figures the instructions state» | ready for the walk |
| 10 | the risk rating is a history | `GET`/`POST /risk-rating-reviews` | customer file › «اعرف عميلك» | 4 | `risk-rating.review` (read also on `kyc.capture`, `kyc.approve`) | «item 10 — the risk rating is a history» | ready for the walk |
| 11 | the hold reasons in Arabic | `GET /kyc-records/:id/screening-hold` (unchanged) | `/customers/kyc-queue` | 2 | `kyc.approve` | «item 11 — the reasons a KYC file is held» | ready for the walk |
| 12 | the notification officer and deputy | `GET`/`POST /aml-program/officers` · `PATCH …/:id` · `GET …/:id/paper` · `GET /aml-program/assignable-users` | `/aml-program` | 2 | `aml.program.read` · `aml.program.manage` | «item 12 — the notification officer and his deputy» | ready for the walk |
| 13 | the suspicion report | `POST /suspicion-reports` (every employee) · `GET /suspicion-reports` · `GET …/:id` · `POST …/:id/decision` · `POST …/:id/unit-notice` · `GET …/:id/unit-form` | `/suspicion-reports` | 2 | none to report; `suspicion.manage` for the register | «item 13 — any employee reports to the officer» | ready for the walk |
| 14 | no tipping off | — (an absence) | the customer file, his timeline, search | 3 | — | «item 14 — no tipping off»; and by surface in `apps/api/test/module-15-no-tipping-off.e2e-spec.ts` | ready for the walk |
| 15 | the yearly risk assessment | `GET`/`POST /aml-program/assessments` · `PATCH …/:id` · `GET …/:id/paper` | `/aml-program` › «تقييم المخاطر السنوي» | 3 | `aml.program.read` · `aml.program.manage` | «item 15 — the yearly risk assessment is on record» | ready for the walk |

### Left from module 13 — 2026-12-27

| # | what | where it is proved | state |
|---|---|---|---|
| L1 | a claim closed twice reports its LAST closing date, and none while open | `apps/api/test/module-13.e2e-spec.ts` | ready for the walk |
| L2 | a searchable list of check boxes instead of the Ctrl multiple select | `apps/web/e2e/module-13-screens.spec.ts`; live `module-13-broker-relations` (`tickLines`) | ready for the walk |
| L3 | a complete agreement reads «عدّل الاتفاقية» | `module-13-screens.spec.ts` | ready for the walk |
| L4 | search by customer name on the server, with server paging, on the three lists | `module-13.e2e-spec.ts`; `module-13-screens.spec.ts` | ready for the walk |
| L5 | the form details (narrower customer box, no star, the hint on a phone, no «+» in a panel's title, the alert touching its card) | `module-13-screens.spec.ts` (geometry at 390) | ready for the walk |
| L6 | left to right everywhere, with a guard | `npm run check:ltr-identifiers` | ready for the walk |
| L7 | a session that ends during a save; two people saving one agreement | `module-13.e2e-spec.ts` (`CO_BROKERAGE_CHANGED_SINCE_OPENED`); `module-13-screens.spec.ts` | ready for the walk |
| L8 | office D, suspended licence, three policies; the wind-down list live | live `module-13-wind-down.live.spec.ts`; pictures 13 and 15 of `docs/screens/module-13/` | ready for the walk |
| L9 | the two acts skipped in every walk | `forms-out-of-cells` «/screening-matches» now has the pending match the demo seeds; `walk-2-repairs` «row 30» points at a screen with a date box | ready for the walk |

## The full live walk, run once — 2026-12-27

One worker, on a walk database rebuilt from nothing with this branch's seed, the real api and
no `page.route`.

| | |
|---|---|
| acts | **234** |
| passed | **224** |
| failed | **2** |
| skipped | **1** |
| did not run | **7** |

**The two failures, and both were the ACT, not the product:**

| Act | What it asserted | What is true | State after the fix |
|---|---|---|---|
| `module-13-broker-relations` › «item 1» | two pick-lists in the arrival panel | one pick-list (the company) and the lines as check boxes — leftover 2 of this module | ready for the walk |
| `walk-2-repairs` › «row 30» | the «as of» date box on `/financial-report` already holds a date | the box is empty on a real screen; only a fixture had a value in it | ready for the walk |

The seven that did not run are items 2 to 9 of the same file as the first failure: its acts run
in order and stop at the first that fails.

**After the fix, only those two files were run again: 19 acts, 19 passed.** The full walk was
not run a second time.

**The one skip, by name** (read out of the HTML report's own data): `module-10-claims-items` ›
«decision 229 — the list's wording, the longest wait first, and one name for a claim on the list
and on the customer's file» — its own stated reason: «the demo holds fewer than two late
claims».

**After the rebase onto module 3** (the other engineer's work, merged while this walk ran), the
walk database was rebuilt from nothing again and the acts of both modules were run together —
module 15's fifteen, the suspended-licence act, and module 3's customer-file, disability,
find-by-name and import acts: **31 acts, 31 passed.** The full walk was not run again.

The two acts skipped in every earlier walk both ran: `forms-out-of-cells` › «/screening-matches»
passed, and «row 30» is the second failure above.

## Routes and buttons (decision 226 item 2) — 2026-12-27

**Every route this module adds has a screen**, with one exception named here:

| route | why it has no button |
|---|---|
| `POST /kyc-records/:id/schedule-review` | it existed before this module and nothing called it. Item 10 asked whether it is needed: **it is not** — the next review date is written by the review itself (`POST /risk-rating-reviews`), so a second route that sets only a date would be a second way to do one thing. It stays in the dead-route budget and is not removed, because removing a route is not this module's brief. |

**Every button has a route.** No client function added by this module is uncalled
(`npm run check:dead-helpers`).

## What was NOT built, and why — 2026-12-27

| what | why |
|---|---|
| a check of politically exposed persons against any list | decision 224/2: the system claims none. The customer is asked instead. |
| scraping the national list, or a commercial provider | the brief forbids both. The list is a file an authorised person brings. |
| art. 8/و (the ten per cent) and art. 12/ج/2 as legal-values rows | the first's text in our paper does not state the figure as a threshold of its own; the second cites items that are not in the instructions as we hold them. Left out and asked (questions paper). |
| an alert for the yearly assessment on the day home | the alert is on `/aml-program` only. The day home's sources are sixteen typed cases; a seventeenth is a small piece of work that was left for a ruling on who should see it. |
| a typed reason on an operation's screening warning | the warning is recorded with its conditions, who and when. The brief says «a recorded warning with a reason»: the reason recorded is the CONDITION (not screened / list older / pending match). A reason the employee types would stop the operation behind a form; asked. |
| a second training register | the brief forbids it. Anti-money-laundering training is a course in module 12's register. |
| the wizard's old «شخص معرّض سياسياً» tick on a beneficial owner | left as it is: it is a self-declared fact about an OWNER, not the customer's answer. Asked. |

## Screens and states — 2026-12-27

Pictures at 1440 and 390 are in `docs/screens/module-15/` (demo data, written only under
`MODULE_15_PICTURES=1`); the states each screen is held to — loading, empty with its next step,
an error in plain Arabic, a refusal that names the permission, a very long name, two hundred
rows — are asserted in `apps/web/e2e/module-15-screens.spec.ts` and
`apps/web/e2e/module-15-program.spec.ts` at both widths.
