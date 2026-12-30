# Module 18 — the renewal of policies: what the coordinator walks (2026-12-30)

**Built 2026-12-30** under CBJ Instructions 9/2026 art. 15/د، ن, 16/م and 19/أ/٦, Law 11 of 2026
art. 29, and owner decisions 225, 238 and 242. Every row below is `open` or `ready for the walk`
(decision 206); nothing closes in this repository.

**The rule of the module:** the system counts the dates, shows them with their articles and records
what a person did. It issues nothing, accuses no insurer and ends no renewal by itself — except one
whose new policy was already issued through its own opportunity.

## ⚠️ What this walk cannot show, said first

- **The thirty days before a contract's end that fall before 4 August 2026.** Art. 29/ج is not judged
  on a contract from before the law; the screen says so and shows the day.
- **Group medical in its third exempt year.** The demo has no chain of three recorded renewals, and
  one cannot be made in a day. The count is proved by `module-18-renewal.e2e-spec.ts`.
- **A copy of the office's data whose file was deleted.** A copy lives one day at the least and the
  night's work deletes it, so a database built today holds none; the act of L2 says so and is skipped
  until the second night. The deletion is proved by `module-18-left-a.e2e-spec.ts`, and the card by
  `module-11-export.spec.ts`.
- **A renewal recorded as «renewed» in demo office B.** Its licence awaits a declaration on purpose,
  so it issues nothing until the presenter declares.
- **A lead really erased.** The seven days after an approval cannot be shortened, as in module 11.
  The offer, the request and the refusals show; the erasure is proved by
  `module-18-left-a.e2e-spec.ts`.

## Who signs in — 2026-12-30

Demo office A, on a database built by `scripts/rebuild-walk.sh`.

| who | what this module gives him |
|---|---|
| `demo.sales` | the work list, one renewal, every notice and request, its outcome |
| `demo.manager` | all of that, the sweep, the period per line, the renewal rate, the retention screen |
| `demo.compliance` | the late and missing notices offered to the register of insurers' violations |
| `demo.dpo` | the leftovers of data protection |
| `demo.claims` | none of it — he meets no door and, by address, a refusal in words |

## What existed before this module — measured on `main` = `f08978c5`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 1 | renewal opportunity | `Opportunity.isRenewal` with three readers (the sales board) | any writer: only the demo seed by hand, and module 13's held policy without the flag's meaning |
| 2 | the office's window | `leadTimeDays` 90 and thirty idle days, both in the code | a setting, and one per line |
| 3 | the law's dates | `RENEWAL_INTENT_NOTICE_TO_CUSTOMER` in the register, read by nothing | both dates computed from the end date |
| 4 | the insurer's notice | module 12's register, filled by hand | the notice, its day, and the link |
| 5 | the customer's end date | — | everything |
| 6 | art. 29/ج | — | everything |
| 7 | what changed | two boxes a person ticks | the terms side by side; the consecutive years |
| 8 | outcomes | three end states reached by «move the stage», with no reason | the outcome, its reason, the policy it was renewed by |
| 9 | a policy with another broker | module 13's record and its reminder | its place beside the work list |
| 10 | list and rate | a flat list of 214 lines, no order, no next step | the next step, the working days, the home row, the rate |
| 11 | two meanings of «renewal» | one word for both in two places | a word for each |

**The backfill of `isRenewal`, on a copy of the demo data (`main`):** 0 opportunities set from a
renewal case and 0 from a held policy, because no stored link proves one; 3 were linked already
(module 13); 10 were marked by hand with nothing behind them and are left as they are; 11 open
renewal cases had no opportunity and get one at the next sweep. 0 policies had no end date.

## The completion table (decision 226 item 1) — 2026-12-30

An empty cell means not done. «clicks» are counted from the day home through the menu. `N` is
`module-18-renewal.live.spec.ts`, `S` is `module-18-standing-checks.live.spec.ts`, `A`, `B` and `C`
are `module-18-left-a`, `-b` and `-c.live.spec.ts`.

### Renewal of policies

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | a renewal opens with its opportunity, which is what marks it a renewal | the nightly sweep · `POST /renewal-cases/detect` | `/renewal-cases` › the button that runs the sweep now; `/dashboards/sales` | 2 | `renewal.manage` · `dashboard.sales.view` | «the full act —» and «item 1 —» in `N` | `ready for the walk` |
| 2 | the office's period, and one per line; the idle days | `GET /renewal-settings` · `PUT` · `DELETE …/lines/:id`; the office-wide figure and the idle days: `PATCH /sla/policies/:id` | `/settings/renewal`; `/sla-policies` | 2 | `renewal.window.manage` · the durations' own | «item 2 —» in `N`; two offices with two periods: `module-18-renewal.e2e-spec.ts` | `ready for the walk` |
| 3 | the law's two dates, from the register, moved by nothing | `GET /renewal-cases/:id` | `/renewal-cases/:id` › «المواعيد والإبلاغ» | 3 | `renewal.read` or `renewal.notice.record` | «the full act —» and «item 2 —» in `N` | `ready for the walk` |
| 4 | the insurer's notice with its day; late or never came; offered to the violations register | `POST /renewal-cases/:id/insurer-notices` · `GET` · `POST /insurer-violations` | the same tab; `/regulator-returns` › violations | 4 | `renewal.notice.record` · `insurer-violation.manage` | «item 4 —» in `N` | `ready for the walk` |
| 5 | the customer knows his end date, by which channel and when | `GET` · `POST /policies/:id/end-notices` | the renewal, and `/policies/:id` with no renewal | 3 | `renewal.notice.record` | «item 5 —» in `N` | `ready for the walk` |
| 6 | art. 29/ج: requested, not refused in time, deemed accepted; issues nothing | `PATCH /renewal-cases/:id/renewal-request` | `/renewal-cases/:id` › the request tab | 4 | `renewal.manage` | «item 6 —» in `N` | `ready for the walk` |
| 7 | the terms in force on the last day beside the offered ones; new quotations and why; the consecutive years | `GET /renewal-cases/:id` · `PATCH …/flags`; the exemption: the quotes screen | the terms tab; `/rfqs` | 4 | `renewal.manage` | «the full act —» in `N` | `ready for the walk` |
| 8 | renewed with the same insurer or another, lost with its reason, not wanted | `POST /renewal-cases/:id/outcome` | the outcome tab; `/retention-cases` | 4 | `renewal.manage` · `retention-case.manage` | «the full act —» and «item 8 —» in `N` | `ready for the walk` |
| 9 | a policy held through another broker: a date, never edited, in no figure | `GET /renewal-cases/work` | `/renewal-cases`, below the list | 1 | `renewal.read` | «items 9 and 10 —» in `N` | `ready for the walk` |
| 10 | the list on the home; nearest end first, working days, the next step; the rate opening its cases | `GET /home/…` · `GET /renewal-cases/work` · `GET /renewal-cases/rate` | the day home; `/renewal-cases`; `/renewal-rate` | 0 · 1 · 1 | `renewal.read` or `renewal.notice.record` · `renewal.rate.read` | «items 9 and 10 —» and «item 10 —» in `N` | `ready for the walk` |
| 11 | the office's own licence keeps its own words | no route | the three renewal screens, against `/licences` | 1 | — | «item 11 —» in `N` | `ready for the walk` |

### Left from module 11 (decision 242)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | a lead who never became a customer is offered for erasure | `GET /disposal-batches/due-leads` · `POST /disposal-batches` · `POST /blocked-records/refresh` | `/retention-disposal` › erasure | 3 | `retention.dispose.nominate` · `.approve` · `retention.archive.retrieve` | the first act of `A`; the erasure: `module-18-left-a.e2e-spec.ts` | `ready for the walk` |
| L2 | the office's own copy is deleted the night its period ends; its row stays | the nightly work | `/settings/office-copy` | 2 | `office-data.export` | the second act of `A` | `ready for the walk` |
| L3 | the signed consent paper | `POST /consent-records` with a paper · `GET /consent-records/:id/signed-paper` | `/consent` | 2 | `consent.manage` | «item 3 —» in `B` | `ready for the walk` |
| L4 | the officer's row: himself, or his signed paper | `POST …/signatures` · `POST` · `GET /dpia-assessments/:id/officer-paper` | `/dpia-assessments/:id` | 3 | `dpia-assessment.sign` | «the officer’s row —» in `B`; both kinds of officer: `module-18-left-b.e2e-spec.ts` | `ready for the walk` |
| L5 | «تقييم جديد من هذا»; leaving with unsaved text asks | `POST /dpia-assessments/:id/copy` | `/dpia-assessments/:id` | 3 | `dpia-assessment.manage` | «item 5 —» in `B` | `ready for the walk` |
| L6 | «done» only after the copy was handed over | `POST /dsr/:id/fulfil` | `/dsr` › the request | 3 | `dsr.handle` and the closing code | «item 6 —» in `B` | `ready for the walk` |
| L7 | three small faults | — | `/settings/duty-segregation` and the declared acts; an insurer's branch list; every long text | 2 | each screen's own | «7a», «7b», «7c» in `C` | `ready for the walk` |
| L8 | the plan's document and the proof of licence renewal | `GET` · `PATCH /bcp-dr-plans` · `GET /bcp-dr-plans/:id/document` · `POST /broker-license/renewal-proof` · `GET …/terms/:id/renewal-proof` | `/bcp-dr-plans`; the licence screen | 2 | each screen's own · `license.manage` | «8a», «8b» in `C` | `ready for the walk` |
| L9 | the act «items 2 and 4» makes its own blocked customer | — | — | — | — | `module-11-record-life.live.spec.ts` | `ready for the walk` |
| L10 | decision 237 is one decision | — | the section below | — | — | — | `ready for the walk` |

### The four checks asked of every module (decision 237)

| # | Check | How it is proved | What it found | State |
|---|---|---|---|---|
| S1 | an old session | «an office registered today —» in `S` saves after the limit has passed | nothing: no act of renewal asks for the second proof, and none reads as a missing permission | `ready for the walk` |
| S2 | an office registered today | the same act registers one on the provider's own screen | 🔴 the demo rebuilt from nothing showed it first: the period was read at midnight, so an office had none until the next day | `ready for the walk` |
| S3 | combined duties, one person | «an office of combined duties —» in `S`, and «7a» in `C` | raw codes on the declared-acts screen (L7) | `ready for the walk` |
| S4 | the api's log | «the api’s log names no customer —» in `S` | nothing | `ready for the walk` |

## What breaks a chain of consecutive years (item 7)

A year is tied to the next only by a renewal RECORDED in this office with the same insurer. The count
stops at the first of: no renewal record before it · another insurer · a gap in cover of more than one
day · a date not recorded. For the exemption of art. 15/د/2 the count begins again at a renewal for
which quotations were gathered, or which rested on another exemption.

## What art. 29 covers (item 6)

It is derived for every line but compulsory motor, whose terms have their own regulation, and only for
a contract concluded on or after 4 August 2026. The two figures are rows of the legal-values register,
in calendar days: thirty back from the end date, fifteen from the day the request reached the insurer.

## What was found and repaired

Each has a test. ✅ Completed 2026-12-30 with module 19 part 2 (decision 243): the tests of F10 to F12, written with the
repair, were run against the code before it and fail there; F16 to F18, repaired by eye, have one each. F15 is asserted
by the live acts at both widths; F14 and F21 are the demo's own report.

| # | What was wrong | Found by |
|---|---|---|
| F1 | 🔴 an office registered today opened no renewal until the next day: its period was read at midnight | the demo rebuilt from nothing |
| F2 | 🔴 a policy only PLACED on the renewal opportunity was read as «renewed» | an independent review |
| F3 | 🔴 a renewal whose new policy was issued could be recorded as lost | the review |
| F4 | an outcome written without its last move left the renewal open for good; the night's sweep finishes it | the review |
| F5 | a second notice with revised terms made a punctual insurer late: the day is the first notice's, the terms are the last's | the review |
| F6 | a past year's rate moved when a customer's file was blocked; he is counted, and the screen says how many are not listed | the review |
| F7 | the terms of a notice were stored unread: a number where an amount belongs, twelve digits in a name | the review |
| F8 | two people recording one renewal request at once lost one of the two days | the review |
| F9 | a lost renewal left its opportunity open, so its customer could never read as a former one | the test of item 8 |
| F10 | 🔴 an erased lead stayed inside the office's own copies, and the old trail about him was reported as nothing without being counted | the review |
| F11 | 🔴 a customer, a prospect file or a consent could be written about a lead at the moment he was erased, and stay | the review and its repair |
| F12 | the last day of an office's copy could be moved by the api's own role | the review |
| F13 | raw role codes beside «one person did both» on every record | item 7 of decision 242 |
| F14 | the demo's third office had two renewals for ten states, and one state was sent under a word the api does not know | the demo rebuilt from nothing |
| F15 | the sales board's four rows of figures ran past a phone's window (518 wide at 390) | the pictures |
| F16 | the card about telling the customer cut the policy's facts in two; it stands after them now, and a link inside a sentence is told apart from its words | the pictures |
| F17 | the renewal's «what changed» said «the insurer's terms got worse» twice, side by side | the pictures |
| F18 | the insurer's form panel cut its two order buttons off at the panel's edge (older than this module) | the pictures |
| F19 | every renewal, a motor one too, said how many years of the group-medical exemption are left; the medical line alone says it now | pressing every button of the running system |
| F20 | the retention screen showed three raw permission codes and an empty card to who holds none of it (older than this module) | walking each screen as an employee without its codes |
| F21 | the demo's top-up ended in an error by chance: the seed stops one insurer on purpose, and a line it wrote could be left with two companies where art. 15/د asks three (older than this module) | the demo rebuilt from nothing |
| F22 | on the durations screen a figure typed while the one before it was being saved was lost (older than this module) | the full live walk |

## The full live walk — one database, 2026-12-30

A database built from nothing (every migration, both seeds, the demo and its top-up), and every live file
on it once, in five parts, one after another. Part 1 ran on `d39d2403` and parts 2 to 5 on `4dc6c67f`:
between them the durations screen changed (F22), the demo seed changed (F21, not run on this database) and
nothing else. `main` did not move, so no rebase came after it.

| part | acts | passed | failed | skipped | not run |
|---|---|---|---|---|---|
| 1 — modules 18 and 11 | 56 | 53 | 1 | 1 | 1 |
| 2 — modules 10, 12, 13 | 80 | 80 | 0 | 0 | 0 |
| 3 — modules 15, 16, 19 | 86 | 86 | 0 | 0 | 0 |
| 4 — modules 3, 4, 6, 7 | 68 | 60 | 2 | 0 | 6 |
| 5 — all the others | 125 | 124 | 1 | 0 | 0 |
| **all** | **415** | **403** | **4** | **1** | **7** |

| what failed | why | what was done |
|---|---|---|
| «durations — a minimum is said and kept…», and the one after it did not run | 🔴 the product: a figure typed while the last one was being saved was lost (F22) | the screen is repaired, with a fixture test |
| «items 1 · 2 — consent per company…» (module 6), and the six after it did not run | the act took a customer who had already agreed to one of its three companies, by another act | it takes a customer who has agreed to none |
| «(e) decision 219 — the product reference number…» (module 6) | it refused the word «إلزامي» anywhere on the pane, and a line of insurance is named with it | it reads the pane without the names of the lines |
| «/renewal-cases prints no Latin name» | the policies held through another broker stand on that screen now, and the demo numbered them `DEMO-OB-…` | the demo numbers them `OB-2026-…`; on this database the twelve numbers were rewritten by hand |

**Skipped, by name:** the second act of `module-18-left-a.live.spec.ts`, an office copy whose file was
deleted: a copy lives one day at the least, so a database built the same day holds none.

Then the four files that had failed were run again on the same database: 20 passed at once, and the
module 6 act stopped at its first step, because the run that had failed left a company's agreement
suspended. It lifts such a suspension first now, and its nine acts passed. So every act that failed or
did not run in the full walk has passed since, except the skipped one.

## Every new route and the screen that reaches it — 2026-12-30

| routes | screen | the control |
|---|---|---|
| `GET /renewal-cases/work` | `/renewal-cases`; the home row | the list itself |
| `GET /renewal-cases/rate` | `/renewal-rate` | the menu; each figure opens the list |
| `POST /renewal-cases/:id/insurer-notices` | `/renewal-cases/:id` › dates | «سجّل إشعار الشركة» |
| `PATCH /renewal-cases/:id/renewal-request` | the request tab | the record act |
| `POST /renewal-cases/:id/outcome` | the outcome tab | the outcome act |
| `GET` · `POST /policies/:policyId/end-notices` | `/policies/:id`; the dates tab | the list · its record act |
| `GET /renewal-settings` · `PUT` · `DELETE …/lines/:insuranceLineId` | `/settings/renewal` | a line's period: new, change, remove |
| `GET /disposal-batches/due-leads` | `/retention-disposal` › erasure | the leads list and its check boxes |
| `POST /blocked-records/refresh` | the same screen | the refresh button |
| `GET /consent-records/:id/signed-paper` | `/consent` | the row's paper |
| `POST /dpia-assessments/:id/copy` · `POST` · `GET …/officer-paper` | `/dpia-assessments/:id` | «تقييم جديد من هذا» · the officer's row |
| `GET /bcp-dr-plans/:id/document` | `/bcp-dr-plans` | the row's document |
| `POST /broker-license/renewal-proof` · `GET …/terms/:id/renewal-proof` | the licence screen | attach the proof · open it |

Routes that stood before and have a screen as before: `POST /renewal-cases/detect`,
`GET /renewal-cases/:id`, `POST …/transition` (in-between stages only, refused by name for an end) and
`PATCH …/flags`. The old flat list the work list replaced, its route and its client function `listRenewalCases`, had no
caller and were removed afterwards with module 19, together with the sentence that said «90 يوماً افتراضياً».

## What was NOT built, and why — 2026-12-30

- **A renewal quotation without a request for quotes** — a renewal goes the way of any other
  opportunity (module 6); no short road was asked for.
- **Any message to the customer** — the system records that he was told, how and when. It sends nothing.
- **A second insurer notice's NEW sum, limit or peril** — the panel compares what the policy has; a
  wholly new term is written in the exclusions box or on the paper.
- **The unsaved-paper sweep (decision 241/5) and closing a debt nobody will collect (242/2)** — module 8.
- **A menu entry for whoever only reads renewals to the office's period** — the screen answers him by
  its address, and the entry is for whoever may change it.
- **Paying, receiving or posting anything** — no ledger account is read here.
