# Module 12 — complaints and what the Central Bank is given: what the coordinator walks (2026-12-27)

**Built 2026-12-27** under CBJ Instructions 9/2026 art. 13, 15/ل، م، س، ص, 17/أ, 18, 19/أ/6 and
21/أ/10, and owner decisions 20, 126, 131, 226, 234 and 235. Every row below is `open` or
`ready for the walk` (decision 206); nothing closes in this repository.

## Who signs in — 2026-12-27

Demo office A, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.compliance` (compliance officer) | `/regulator-returns` with every act on it, `/regulator-correspondence` (records and reads), `/training` (reads), the complaints register, the level moves and the office's complaints contact |
| `demo.manager` (branch manager) | reads `/regulator-returns` and `/regulator-correspondence`, records and reads training, moves a complaint up, writes the complaints contact, hands a customer request over, and reads `/daily-activity-report` |
| `demo.sales` (sales officer) | logs a complaint and a customer request and hands a request over; holds none of the eleven new codes, so the four new screens are not in his menu and each refuses him by the permission's name |
| `demo.officeAdmin` | records training (`training.record`, which he held before); holds none of the new codes |

## What existed before this module — measured 2026-12-27 on `main` = `aec4254d`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 1 | complaints register | `Complaint` with customer, subject, state, responsible employee, actions | a serial number, the channel, a complainant who is not the customer, the level reached; the acknowledgement printed the row's id |
| 2 | three levels | `POST /complaints/:id/escalate` — a state inside the office | the insurer and the Central Bank as levels, the day and the paper of each move |
| 3 | the mechanism shown to the customer | the acknowledgement text | the three levels on it, a printable page, the office's own contact |
| 4 | five years | the retention table, with no category for complaints | the row |
| 5 | a request's responsible employee | `POST /service-requests/:id/assign`, called by nothing on the web | the panel, a reason, a kept history |
| 6 | training | `SecurityAwarenessTraining` under `training.record`, shown on an employee's page | one register with provider, hours, content, certificate and kind |
| 7 | fifteen hours | — | the figure as a legal-values row, the counter, the alert |
| 8 | yearly submissions | `ComplianceCalendarItem`, free text | the five submissions, their due date, what was sent, by whom |
| 9 | yearly statement | `GET /portfolio-analysis` and `GET /financial-report/summary`, whole book, no period | a statement for a chosen year by insurer, line and type, with its files |
| 10 | three insurers, concentration | — | everything |
| 11 | idle licensed line | the licence's scope lines | the last contract per line, the alert |
| 12 | an insurer's violation | — | everything |
| 13 | correspondence with the Central Bank | — | everything |
| 14 | next-day report | the audit trail and its ordinary view | the grouping by employee and record |

## The completion table (decision 226 item 1) — 2026-12-27

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts
are named by their first words; the file is in the column.

### Part 1 — complaints

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | serial number, channel, complainant, level | `POST /complaints` · `GET /complaints` · `GET /complaints/:id` | `/complaints` | 2 | `complaint.log` | «item 1 —» in `module-12.live.spec.ts` | `ready for the walk` |
| 2 | three levels, each move with its day and paper | `POST /complaints/:id/level-moves` · `GET /complaints/:id/level-moves/:moveId/paper` | `/complaints` › the complaint | 3 | `complaint.escalate` | «item 2 —» same file | `ready for the walk` |
| 3 | the mechanism on the acknowledgement and as a page | `GET /complaint-mechanism` · `PUT /complaint-mechanism/contact` · `GET /complaint-mechanism/page` · `GET /complaints/:id/acknowledgement` | `/complaints` › «الإجراء المعطى للعميل» | 2 | `complaint.mechanism.manage` (write) · `complaint.log` (read) | «item 3 —» same file | `ready for the walk` |
| 4 | kept five years | the retention table's row «الشكاوى» (migration `20270129111000_module_12_complaint_retention`) | `/complaints` › «الإجراء المعطى للعميل» (the period, read from the table) | 2 | `complaint.log` | «item 4 —» same file | `ready for the walk` |
| 5 | a request's responsible employee | `POST /service-requests/:id/assign` · `GET /service-requests/assignable-users` | `/service-requests` › the request | 3 | `service-request.manage` | «item 5 —» same file | `ready for the walk` |

### Part 2 — training

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 6 | one register | `GET /training` · `POST /training/courses` · `POST /training/courses/:id/withdrawal` · `GET /training/courses/:id/certificate` | `/training` | 2 | `training.read` · `training.record` | «item 6 —» in `module-12-training-letters-daily.live.spec.ts` | `ready for the walk` |
| 7 | fifteen hours a calendar year | `GET /training?year=` (the figure is the legal-values row `ANNUAL_TRAINING_HOURS_MIN`) | `/training` · the day home's row | 2 | `training.read` | «item 7 —» same file | `ready for the walk` |

### Part 3 — what the regulator receives

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 8 | yearly submissions | `GET /regulator-submissions` · `POST /regulator-submissions` · `PUT /regulator-submissions/year-end` · `GET /regulator-submissions/:id/paper` | `/regulator-returns` › «ما يُسلَّم سنوياً» | 2 | `regulator-submission.read` · `.manage` | «item 8 —» in `module-12-regulator-returns.live.spec.ts` | `ready for the walk` |
| 9 | yearly statement | `GET /brokerage-statement` · `/records` · `/file` | `/regulator-returns?tab=statement` | 3 | `brokerage-statement.read` | «item 9 —» same file | `ready for the walk` |
| 10 | fewer than three insurers, concentration | `GET /brokerage-statement/concentration` · `POST /brokerage-statement/concentration-reasons` · `PUT /brokerage-statement/concentration-threshold` | `/regulator-returns?tab=concentration` | 3 | `brokerage-statement.read` · `.manage` | «item 10 —» same file | `ready for the walk` |
| 11 | a licensed line with no business | `GET /regulator-submissions/idle-lines` | `/regulator-returns?tab=idle-lines` | 3 | `regulator-submission.read` | «item 11 —» same file | `ready for the walk` |
| 12 | an insurer's violation | `GET /insurer-violations` · `GET /insurer-violations/insurers` · `POST /insurer-violations` · `POST /insurer-violations/:id/report` · `GET /insurer-violations/:id/paper` | `/regulator-returns?tab=violations` | 3 | `insurer-violation.read` · `.manage` | «item 12 —» same file | `ready for the walk` |
| 13 | correspondence, two codes | `POST /regulator-correspondence` · `GET /regulator-correspondence` · `GET /regulator-correspondence/:id/paper` | `/regulator-correspondence` | 2 | `regulator-correspondence.record` · `.read` | «item 13 —» in `module-12-training-letters-daily.live.spec.ts` | `ready for the walk` |
| 14 | the next-day report | `GET /daily-activity-report` | `/daily-activity-report` | 2 | `audit.daily-report.read` | «item 14 —» same file | `ready for the walk` |

### Left from module 15 (decision 235) and module 3 (decision 234)

Live acts are in `module-12-leftovers.live.spec.ts`; the api test of each is in
`apps/api/test/module-12-leftovers.e2e-spec.ts` unless another file is named.

| item | what | where | live act (`module-12-leftovers.live.spec.ts`) | state |
|---|---|---|---|---|
| L1 | the issuer sees the screening warning and writes a reason | the confirm step of issuing, of an endorsement and of a refund; the reason is on the `ScreeningOperationWarning` row; never blocks | «item 1 —» | `ready for the walk` |
| L2 | a check that could not run reads «غير محدَّدة» | the customer file and the KYC queue (`levelDetermined: false`); the approval hold is unchanged | «items 2 and 3 —» | `ready for the walk` |
| L3 | the three «Automatic: …» sentences in Arabic | drawn from `reasonKind`; no stored row rewritten | «items 2 and 3 —» | `ready for the walk` |
| L4 | every export and printable file tested for tipping off, by name | `module-15-no-tipping-off.e2e-spec.ts` — 35 routes (module 4's signed paper among them), the two step-up exports included | «item 4 —» | `ready for the walk` |
| L5 | clearing an optional box clears it | the co-brokerage form and the broker-move forms | «item 5 —» | `ready for the walk` |
| L6 | a list is named with its date | the screening result and the coverage screen | «item 6 —» | `ready for the walk` |
| L7 | the KYC queue's two boxes are side panels | `/customers/kyc-queue` | «items 7 and 8 —» | `ready for the walk` |
| L8 | answers 13, 22, 23, 24; initials; the warnings tab links endorsements and refunds | `POST /kyc-records/:id/schedule-review` removed; `/screening-coverage` | «items 7 and 8 —» | `ready for the walk` |
| L9 | a rejected KYC file has a way back (234) | the customer's file › «اعرف عميلك»: the responsible employee opens a new file; the rejection keeps who, when, why | «item 9 —» | `ready for the walk` |
| L10 | a company with no recorded owner is not approved (234) | `KYC_COMPANY_NEEDS_OWNER_OR_REASON` — an owner or a written reason | «item 10 —» | `ready for the walk` |
| L11 | one term (234) | «شخص سياسي ممثل للمخاطر» in the import template and every screen | «item 11 —» | `ready for the walk` |

## What the live acts and the pictures found — 2026-12-27

Each of these passed every earlier test; each is repaired and has a test.

| found | where | repaired |
|---|---|---|
| the list of employees a request may pass to was a list of BLANK choices: the api sent `fullName`, the screen read `name`, and the fixture had been typed by hand | `/service-requests` | the api sends `name`; the api test refuses a person without one |
| a list an office imported by hand was still drawn `JO_NATIONAL@…-00000000`: its label carries the office's first characters | `/watchlist-national`, the customer file | the pattern knows the suffix; the fixture carries the real shape |
| between midnight and three in the morning in Jordan, a complaint moved up «today» was refused as a future day (the day was read in UTC) | `POST /complaints/:id/level-moves` | `registerDay` reads the office's own day; the boundary is pinned on both sides |
| at 390 the figures of three tables read backwards («5 :عدد العقود»), and at 1440 their headings did not stand over them | `/regulator-returns` | each figure is isolated inside an ordinary cell |
| «سجّله … في» drew a scrambled date and time | `/regulator-returns`, three tabs | the time is drawn in the sentence's own direction, to the minute |
| a panel's button touched the card above it, the hand-over's history touched its button, and the queue's two buttons were stretched across the cell | `/complaints`, `/service-requests`, `/customers/kyc-queue` | spaced and sized |

## The full live walk — 2026-12-28

Database built from nothing, one worker, after the last rebase (`main` = `8211c405`, module 4
included), on commit `774e26f9`: **306 acts · 299 finished · 3 failed · 7 not run**.

⚠️ **The run did not end by itself.** The machine's limit on a background run stopped it while act
300 was open, so the list reporter never printed its closing count. The 299 are the acts that ended
before that; 3 of them are reported as failures and no other. How many were skipped by their own
stated reason is printed only in the closing count, so it is NOT known for this run.

| failure | what it was |
|---|---|
| `arabic-ui` › «M14 — /sla-dashboard prints no Latin name» | 🔴 **a defect in the product, already on `main` since module 4.** `isolateDates` took the digits `3738-83` inside a record's reference (`b80a3738-83ca-…`) for a year and a month and put two invisible marks INSIDE the reference, so whoever copied it copied a broken one. It shows only when a random reference happens to hold that shape. Digits touching a letter are left alone now; the unit test fails on the old code |
| `module-12-training-letters-daily` › item 6 and item 7 | the test: its shared helper typed in the employee list without opening it, and every drop-down is closed until pressed since module 4 |

The three failures and the seven acts that had not run, with the rest of their files, on a second
database built from nothing with both repairs: **26 of 26**.

An earlier full walk, on 2026-12-27 before the rebase onto module 4 (commit `7b877b61`): 291 acts,
289 passed, 2 failed — one picture act at its two widths, because the seed dated a complaint's move
by the UTC day. The seed writes Jordan's day now.

## Routes and buttons (decision 226 item 2) — 2026-12-27

Every route this module adds is reached by a control on a screen; `unreachable-routes` names none
of them. The differences between the two sets, each with its reason:

| route | why it has no button of its own |
|---|---|
| `GET /complaint-mechanism/page`, the four `…/paper` routes, `GET /training/courses/:id/certificate`, `GET /brokerage-statement/file` | each is a download — its control is a link drawn by `RecordPaperLink` or a download button, not a form |
| `POST /kyc-records/:id/schedule-review` | removed (answer 23): the review writes the next date. `kyc.review.schedule` stays in the catalogue and its description says it opens nothing today |

Routes that existed before this module and still have no caller (measured 2026-12-27, unchanged by
it): ten routes on six controllers and four client helpers nothing calls
(`/pi-policy/current`, `/employee-performance/*/latest`, `/insurer-performance/*/latest`,
`/screening/providers/config`); `unreachable-routes` holds both budgets, and both FELL in this
module (5 → 4 by path, 12 → 11 by verb).

## What was NOT built, and why — 2026-12-27

| what | why |
|---|---|
| the capital tier | owner decision 20 — out of this module by the brief's own words |
| a leaver's open customer requests handed over automatically | the brief asks for a responsible employee and a hand-over panel; the leaver's sweep is question 9 |
| a violation tied to a policy | the article names the insurer and the event; a link to a contract is question 21 |
| the Central Bank's own form for the yearly statement | no such form is held in `docs/legal/`; the layout is ours and the page says so |
| a second training register | AML and security-awareness courses are kinds in the one register; the old table is read, never written |

## Screens and states — 2026-12-27

Loading, empty with its next step, error in Arabic, refused with the permission's name, a very
long name and two hundred rows, at 1440 and 390: `apps/web/e2e/module-12-a.spec.ts` (complaints
and customer requests), `module-12-b.spec.ts` (training, correspondence, the daily report),
`module-12-c.spec.ts` (`/regulator-returns`) and `module-12-leftovers.spec.ts`. Pictures at both
widths are in `docs/screens/module-12/`, written only under `MODULE_12_PICTURES=1`.

## Questions

`docs/questions-for-owner-module-12.md` — thirty-one, each with the default that is built.
