# Module 16 — staff: what the coordinator walks (2026-12-28)

**Built 2026-12-28** under CBJ Instructions 9/2026 art. 3/أ, 4/و، ز, 6, 7, 9, 13/أ/2 and 22, and
owner decisions 126, 130/4, 141/3, 167/2, 179, 224 and 236. Every row below is `open` or
`ready for the walk` (decision 206); nothing closes in this repository.

**The rule of the module:** the system declares and records; it does not close an office. No act
here is refused because somebody is missing — it is shown, given a reason and recorded.

## Who signs in — 2026-12-28

Demo office A, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.manager` (branch manager) | all ten codes: job titles, the employee's file, approvals, the vacant posts, the officer, the hand-over, and both declarations |
| `demo.admin` (security administrator) | job titles, the employee's file, the hand-over and the two-types declaration; not the vacancies and not the officer |
| `demo.compliance` (compliance officer) | the vacancies and the officer (reads and records), the declared-acts register; not an employee's file |
| `demo.sales`, `demo.placement`, `demo.policyChecking` | only the declaration of art. 22/د while a post is vacant: they meet the window and nothing else of this module |
| `demo.claims` (claims officer) | none of the ten — an act that asks the declaration refuses him by the permission's name |
| `demo.officeAdmin` | none of the ten; his bell counts the acts declared after the ninety days |

## Walk 3, first findings (28 December 2026)

| Row | What was wrong | What was done | The test that fails without it |
|---|---|---|---|
| 1 🔴 | A registration wrote no retention rows at all, not only the complaints one: `db:seed` was the only writer of the whole table. | The shipped table moved to `packages/db/src/retention-template.ts` and `office-registration.service.ts` writes it in the registration's own transaction. Demo offices A, B, C and D get it from their seeders. A migration (`20270201102000`) gives the complaints row to any office registered in between. | `brokerage-office-registration.e2e-spec.ts` › «walk 3, row 1» |
| 2 | A claim opened again said «بلّغ العميل». | A step of its own, `RECORD_NEW_DECISION`: «فُتحت المطالبة من جديد. سجّل قرار الشركة الجديد كما وصل، ثم بلّغ العميل به.», with the correction as the main button. Once the new decision is in, the step is to tell the customer. | `claim-follow.config.spec.ts` · `module-10.e2e-spec.ts` · `walk-3.spec.ts` › row 2 |
| 3 | `JO_NATIONAL` was drawn, and so was `OFAC_SDN (SDGT)` — a list with a programme after it was never matched to its name. | Both are worded, the programme kept. The introduction is the owner's own sentence (decision 151), so it stays letter for letter and a second sentence after it names the third list. | `walk-3.spec.ts` › row 3 |
| 4 | `uncategorized` was drawn. | «بلا تصنيف». The sweep of the other six dashboards found no second fallback key; it found the policy dashboard drawing the stored English insurance line in a chart and a table, and that is fixed too. | `walk-3.spec.ts` › row 4, twice |
| 5 | The browser squeezed the wrong columns of `/claims`. | A list says which columns hold a name and which a number: a number keeps one line, a name two. | `walk-3.spec.ts` › row 5, at 1440 and 1280 |

## Walk 3, part 2 (28 December 2026)

| Row | What was wrong | What was done | The test that fails without it |
|---|---|---|---|
| 1 🔴 | The self-approval check compared two ids and read nothing else, so every act an office had declared with its reason was counted as a breach, and each run wrote the same rows again. | A row whose own declared act, for that same pair, carries a reason is not a violation; it is counted by the declared-acts report. A violation already written down is not written again. ⛔ The rows already written stay. | `internal-controls.e2e-spec.ts` › both kinds in one office, and the second run writes nothing · `internal-controls.config.spec.ts` · `module-16-standing-checks.live.spec.ts` on the demo office of combined duties |
| 2 | «يُجرى فحص العقوبات حين يُرسَل الملف إلى المراجعة» was false: sending a file changes its state and nothing else. | The brief of module 15 does not ask for a check on sending — it asks for one before an operation, on a changed identity and on a new list — so the sentence was corrected and not the behaviour. A sent file says it waits for «تشغيل الفحص» in «قائمة فحص اعرف عميلك»; a draft says it was not sent yet. The same false claim in `docs/module-15-walk.md` is corrected. | `module-15-screens.spec.ts` › «customer file — loading, no file, no results…» |

### Every row a migration gave to the offices that existed that day

Read from the 251 migrations: each `INSERT` that takes its offices from the database. Rows of the
catalogue itself, history copied from an older table and self-tests inside a migration are left out.

| Migration | What it gave | Does an office registered today get it? |
|---|---|---|
| `20261008100000_office_administrator_role` | the administrator role with its permissions | Yes — `createAdministratorRole`, in the registration |
| `20270107100000_module_2_organisation_calendars` | the first working week (rest on Friday and Saturday) | **No row.** The reader falls back to the same Friday and Saturday, so no deadline differs; what is missing is the first line of the week's history until `db:seed` runs. Left as it is. |
| `20270120130000_module_5_rfq_default_leaves_the_schema` | the period for a quote's answer | Yes — `officeDefaultDurationRows` |
| `20270121100000_module_5_word_forms_suspension_and_default_durations` | the default durations and their escalations | Yes — the same |
| `20270129100000_module_4_mandates` | the life of a mandate link | Yes — the same |
| `20270129110000_every_office_has_a_system_account` | the system account the nightly work runs as | Yes — in the registration |
| `20270129111000_module_12_complaint_retention` | the complaints retention row | **It did not. It does now**, with the eight other categories |
| `20261122100000_regulatory_action_basis` · `20270201100000_module_16_staff` (`DeclaredAct`) | history of what those offices had already done | Not wanted: a new office has no such history |
| `20261129100000_insurance_company_administrator_invite` | a permission of the platform operator's role | Not an office's |
| `20261003…`, `20261026…` to `20261213…`, `20270128110000` (`RolePermission`) | permissions carried from an old code to a new one for roles that held the old | Not wanted: a new office's administrator role is written from today's catalogue |

Official holidays are one shared table since module 2, so every office reads them.

## What existed before this module — measured 2026-12-28 on `main` = `d9565840`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 1 | job titles | `Employee.jobTitle`, free text | the office's own list; the regulated capacity as a separate field |
| 2 | fitness (art. 6, 7) | — | everything |
| 3 | the lines with the extra condition | the standard lines catalogue | the condition, and its place on the file |
| 4 | the exam (art. 9) | — | everything |
| 5 | approval per type and line | `EmployeeCbjApproval` and its branches, by insurance type | the line inside the type, the expiry of each, the alert |
| 6 | one person in life and general | refused | the declaration and its row in the register |
| 7 | art. 22/و and 22/هـ | — | everything |
| 8–9 | a vacant post and its clocks | — | everything |
| 10 | the acts while a post is vacant | the licence gate on six acts, and a written request that never had a caller (`docs/module-1-declared-act-callers.md` row 5) | the window, the declaration, the ninety days, the bell |
| 11 | minimum staff | — | the count and what is asked |
| 12–13 | the data-protection officer | a NAME on the duty-segregation screen | the person outside the office, his papers, his five conditions |
| 14 | the officer who is also the manager | the yellow warning and its written reason | its row in the declared-acts register (decision 130/4) |
| 15 | leaving | the access checklist; claims handed over by module 10 | the other six kinds of open work, and the last administrator |

## The completion table (decision 226 item 1) — 2026-12-28

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts
are named by their first words; the file is in the column. `E` is
`module-16-employee.live.spec.ts`, `O` is `module-16-office.live.spec.ts`.

### Part 1 — the employee's file

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the office's own job titles; the regulated capacity apart | `GET` · `POST /job-titles` · `PATCH /job-titles/:id` · `POST /job-titles/:id/retirement` · `/return` | `/settings/job-titles`; the title is chosen on `/employees` | 3 | `job-title.manage` | «item 1 —» in `E` | `ready for the walk` |
| 2 | the ladder of art. 6 and 7 in its own words, what is recorded, what is missing | `GET /employees/:id/fitness` · `PATCH …/standing` · `POST …/qualifications` · `POST …/experiences` · `POST …/papers` · `GET …/papers/:documentId` · `POST …/withdrawals` | `/employees/:id` › «المؤهل والخبرة» | 4 | `employee.fitness.read` · `.manage` | «item 2 —» in `E` | `ready for the walk` |
| 3 | the lines with the extra condition | the same read | the same tab | 4 | `employee.fitness.read` | «item 3 —» in `E` | `ready for the walk` |
| 4 | the exam, the exemption, the attempts and their waiting periods | `POST /employees/:id/fitness/exams` | the same tab | 4 | `employee.fitness.manage` | «item 4 —» in `E` | `ready for the walk` |
| 5 | approval per type and line, each with its expiry, and the alert | the approval routes of module 0 · `GET /office-staff` (the alerts) | `/employees/:id` › the approval tab; `/office-staff` › «ما يوشك أن ينتهي»; the day home | 4 | `employee.cbj-approval.manage` · `office-vacancy.read` | «item 5 —» in `E` | `ready for the walk` |
| 6 | the same person in life and in general | the branch route, with the declaration in it | the approval tab | 4 | `declared-act.two-types.declare` | «item 6 —» in `E` | `ready for the walk` |
| 7 | the yearly declaration (22/و), residence and full time (22/هـ) | `POST /employees/:id/fitness/declarations` · `PATCH …/standing` | the fitness tab | 4 | `employee.fitness.manage` | «item 7 —» in `E` | `ready for the walk` |

### Part 2 — vacancies

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 8 | which post, since when, why, who covers; a substitute who lacks one line does not cover | `GET /office-staff` · `POST /office-vacancies` · `POST /office-vacancies/:id/substitute` · `/withdrawal` | `/office-staff` › «المراكز الشاغرة» | 3 | `office-vacancy.read` · `.manage` | «item 8 —» in `O` | `ready for the walk` |
| 9 | fourteen days, sixty, thirty more; each with its paper | `POST /office-vacancies/:id/central-bank-notice` · `/extension` · `/filling` · `POST /office-vacancies/papers` · `GET /office-vacancies/:id/papers/:documentId` | the same tab | 3 | `office-vacancy.manage` | the two «item 9 —» in `O` | `ready for the walk` |
| 10 | the window of art. 22/د on six acts, the register, and after ninety days the bell | `GET /office-vacancies/declarations/window` · `POST /office-vacancies/declarations` | the window opens over the act itself; `/declared-acts` | on the act | `declared-act.staff-vacancy.declare` | «item 10 —» in `O` | `ready for the walk` |
| 11 | minimum staff, approved employees against branches | `GET /office-staff` | `/office-staff` › «الكادر»; `/regulatory-compliance` | 2 | `office-vacancy.read` | «item 11 —» in `O` | `ready for the walk` |

### Part 3 — the data-protection officer, and part 4 — leaving

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 12 | inside or outside; contacts, contract, the notice to the Unit; what is missing | `GET` · `POST /data-protection-officers` · `PATCH /data-protection-officers/:id` · `POST /data-protection-officers/:id/ending` · `POST /data-protection-officers/papers` · `GET /data-protection-officers/:id/papers/:documentId` | `/office-staff` › «مسؤول حماية البيانات»; `/regulatory-compliance` | 3 | `dpo-officer.read` · `.manage` | «items 12 and 13 —» in `O` | `ready for the walk` |
| 13 | the five conditions, each with its evidence | `POST /data-protection-officers/:id/conditions` | the same tab | 3 | `dpo-officer.manage` | the same act | `ready for the walk` |
| 14 | the officer who is also the manager keeps the yellow warning and its written reason | `PATCH /duty-segregation/dpo-designation`, unchanged; it now writes a register row too | `/settings/duty-segregation` · `/declared-acts` | 3 | `duty-segregation.mode.declare` | «item 14 —» in `O`; the row in the register: `conflict-of-interest.e2e-spec.ts` | `ready for the walk` |
| 15 | a leaver's open work, one act, one record; an administrator always remains | `GET /employees/:id/leaving` · `POST /employees/:id/leaving/hand-over` | `/employees/:id` › «ترك العمل» | 4 | `employee.hand-over` | «item 15 —» in `E`; the last administrator: `module-16.e2e-spec.ts` | `ready for the walk` |

### Left from module 12 (decision 236)

| item | what | where | test | state |
|---|---|---|---|---|
| L1 | numbers read in their order in every table with a phone shape | the shared rule in `globals.css`; `check:phone-tables` is the guard | `module-16-left-from-12.spec.ts` (measures where each character is drawn) | `ready for the walk` |
| L2 | the Central Bank's complaints contact | the provider's `/provider-legal-values`; ⛔ EMPTY — nobody filled it, and nothing is printed | `module-16-central-bank-contact.spec.ts` | `ready for the walk` |
| L3 | a leaver's customer requests go over with his claims | `/settings/claims` › the hand-over | «left 3 —» in `O` | `ready for the walk` |
| L4 | `training.record` renamed | the role screen, `/training` | «left 4 and 5 —» in `O` | `ready for the walk` |
| L5 | `kyc.review.schedule` removed with its grants | migration `20270130100000_module_16_left_review_schedule_code_removed` | the same act | `ready for the walk` |
| L6 | the main act is the main button | `/complaints`, `/service-requests` | «left 6 —» in `O` | `ready for the walk` |
| L7 | the full walk | below | — | `ready for the walk` |

### The four checks asked of every module from 28 December 2026

| # | Check | How it is proved | What it found | State |
|---|---|---|---|---|
| S1 | an old session | none of this module's routes asks for a fresh sign-in; the acts are done more than the office's step-up limit after signing in — `module-16-standing-checks.live.spec.ts` | nothing in this module. ⚠️ Outside it: five routes ask for a fresh sign-in and only the roles screen offers a way to give one | `ready for the walk` |
| S2 | an office registered today | the same act registers one through the provider's route and records a title, a vacancy and the officer in it | the retention table (walk 3, row 1) | `ready for the walk` |
| S3 | combined duties, one person | the same office declares them with its one person; and the demo office of combined duties, whose declared acts are no violation | walk 3, part 2, row 1 | `ready for the walk` |
| S4 | the api's log | the third act of the same file searches by a name, a number, a telephone and an e-mail, then reads the whole log of the run; `logger.options.spec.ts` | 🔴 the address of every request was logged whole, and a search is an address: the name or the number typed into it stood in a file kept for weeks. Only the names of the filters are kept now, and an e-mail, a telephone or a national number inside a sentence is cut out | `ready for the walk` |

### What using it found, beside the tests — 2026-12-28

| Where | What was wrong | What was done |
|---|---|---|
| `/employees`, a person created together with his account | the chosen job title was refused by the api: the field was on one of the two ways a person is recorded | on both; `paired-person-account.e2e-spec.ts` |
| the vacancy window | pressing Tab while it was still loading left it for the page behind | the focus stays inside; `module-16-office.spec.ts` |
| `/settings/job-titles` in the demo offices | every title said nobody holds it: the demo employees carried the words and not the link | the demo seed links them |
| a vacancy's former holder | whoever had already left the office could not be chosen | those who left in the past year are offered; `module-16.e2e-spec.ts` |
| the api's log, an error nobody caught | the error's own sentence was written a second time, uncut, as the line's text; and what a mail provider attached to it was copied whole | the sentence is cut before pino writes it, and only the error's type, code, message and stack are kept; `logger.options.spec.ts` |
| the hand-over with «close the account» | the work moved in one step and the account closed in another; a large file could outlast the lock on the last administrator and answer an error over work already moved | one transaction, and the lock outlives it; `module-16.e2e-spec.ts` plants the failure |
| the record of a hand-over | it said how many moved and not which, and never that the account was closed | the ids, the closing, and a line in the trail for each complaint and quote request |
| the leaving tab | screening cases, data-subject requests, calendar items and access reviews in his name were not mentioned | counted and named; they pass from their own screens (question 19) |
| reading that tab | customers' names were read with no line in the audit trail | written each time, with counts and no name |
| a vacancy saved by two presses at once | both were stored | one lock; the second is refused by name |
| one person in both insurance types | the declared route also took a line that needed no declaration, and two lines added at once were both silent | refused by name; one lock |
| the demo data | the leaver had an account and no work in his name, and offices A and B had received no training course since module 12: three seeding steps failed and only `seed-demo-report.json` said so | the right route, the right token, and a branch and a department for an office without them |
| the demo leaver's account | his random password had no symbol in it now and then, and the office's policy asks for one: the account was sometimes not made | a fixed ending; the seed's report names no failed step but the KYC approvals, which wait for the lists |
| `/regulatory-compliance`, seen on its picture | eight boxes were drawn as the browser draws them, thin and square beside the product's own | the shared `TextInput`; the whole of the screen's fixture files pass |
| the hand-over form, sent empty | it named the missing reason and said nothing of the missing colleague until the next press | both are said on one press; `module-16-employee.spec.ts` |
| every form with a required date | the date was the one box whose star was missing | `DateField` draws it |
| `/employees/:id` | two shapes of date on one page | one shape |

## The full live walk — 2026-12-28

One worker, four parts, 337 acts. `main` did not move while it ran, so nothing was rebased after it.

| Part | Acts | Passed | Failed | Skipped | Not run |
|---|---|---|---|---|---|
| 1 | 69 | 69 | 0 | 0 | 0 |
| 2 | 138 | 133 | 2 | 1 | 2 |
| 3 | 79 | 78 | 1 | 0 | 0 |
| 4 | 51 | 51 | 0 | 0 | 0 |
| **all** | **337** | **331** | **3** | **1** | **2** |

The six that did not pass, and each one run again after its repair. All six pass.

| Act | Why it did not pass | Run again |
|---|---|---|
| `module-10-claims-items` › «item 4 — the three retired codes …» | failed: it asserted that the codes are shown; since decision 236 no office is shown a permission that does nothing | passed, second database |
| `module-16-employee` › «item 15 — what is open in a leaver's name …» | failed twice: first the seed had given the leaver no work; then the form, sent empty, named one of its two empty boxes | passed, third database |
| `module-4-mandates` › «a claims employee may not open the customer's file …» | failed: the act took the first of two customers of one name, both made by the same file | passed, third database |
| `module-10-claims-items` › «items 9 and 10 — a motor claim …» | skipped: «the demo holds no claim on another line» | passed, second database |
| `module-10-claims-items` › «an employee with no claim code …» | not run: it follows item 4 in its file | passed, second database |
| `module-16-employee` › «without the codes …» | not run: it follows item 15 in its file | passed, third database |

⚠️ The walk did not stand on one database. Parts 1 and 2 ran on the first; the seed then left out
demo data that two acts needed, so a second was built for parts 3 and 4 and for the acts of modules
10, 12 and 16 again; a third was built for the last three acts. Part 3 was begun twice: the engineer
stopped it by mistake at its twentieth act, and it was started again from its first. Between the
parts these changed: the hand-over form, the boxes of `/regulatory-compliance`, the demo seed and
two live acts.

## Routes and buttons (decision 226 item 2) — 2026-12-28

| Route | The button or place that calls it |
|---|---|
| `GET` · `POST /job-titles`, `PATCH /job-titles/:id` | the list, «+ مسمّى وظيفي», «عدّل» |
| `POST /job-titles/:id/retirement` · `/return` | retire, bring back |
| `GET /employees/:id/fitness` | the fitness tab |
| `PATCH …/fitness/standing`, `POST …/qualifications` · `/experiences` · `/exams` · `/declarations` · `/withdrawals` | the save of each panel |
| `POST …/fitness/papers`, `GET …/papers/:documentId` | the file boxes, «open» beside a paper |
| `POST …/cbj-approval/branches` · `/declared`, `PATCH` · `DELETE …/branches/:id` | «+ فرع معتمد», declare and add, edit the dates, remove |
| `GET /employees/:id/leaving`, `POST …/leaving/hand-over` | the «ترك العمل» tab |
| `GET /office-staff` | the staff, vacancies and expiry tabs; the compliance screen |
| `POST /office-vacancies` · `/:id/substitute` · `/:id/central-bank-notice` · `/:id/extension` · `/:id/filling` · `/:id/withdrawal` | «+ سجّل مركزاً شاغراً» and the acts on each vacancy's card |
| `POST /office-vacancies/papers`, `GET …/:id/papers/:documentId` | the file boxes, the paper buttons |
| `GET` · `POST /office-vacancies/declarations…` | the window over the act itself |
| `GET` · `POST /data-protection-officers`, `PATCH …/:id`, `POST …/:id/conditions` · `/:id/ending`, and its papers | the officer tab |
| `GET /claim-settings/open-claim-holders`, `POST …/hand-over` | the hand-over tab of `/settings/claims` |

Every route of this module has a screen, and every button above has its route. One older route,
`GET /employees/:id/cbj-approval`, is called by no screen: the approval arrives with the employee.

## What was NOT built, and why — 2026-12-28

| what | why |
|---|---|
| group pension-fund management as a line | the catalogue of lines has no such line; adding one is a decision (question 2) |
| a verdict of «fit» | the brief: the Central Bank approves, the system shows |
| an account for an outside officer | the brief: a name and papers |
| stopping the urgent «close account» button while work is open | a stolen account must be closed at once (question 18); the leaver's checklist is what waits for the hand-over |
| an e-mail after the ninety days | the bell tells the administrator (question 14) |
| hiding the six other codes that open nothing from old roles | they are hidden from the role screen and left on the roles that hold them (question 22) |
