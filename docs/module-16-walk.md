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
| 1 | the office's own job titles; the regulated capacity apart | `GET` · `POST /job-titles` · `PATCH /job-titles/:id` · `POST /job-titles/:id/retirement` · `/return` | `/settings/job-titles`; the title is chosen on `/employees` | 3 | `job-title.manage` | «item 1 —» in `E` | `@@` |
| 2 | the ladder of art. 6 and 7 in its own words, what is recorded, what is missing | `GET /employees/:id/fitness` · `PATCH …/standing` · `POST …/qualifications` · `POST …/experiences` · `POST …/papers` · `GET …/papers/:documentId` · `POST …/withdrawals` | `/employees/:id` › «المؤهل والخبرة» | 4 | `employee.fitness.read` · `.manage` | «item 2 —» in `E` | `@@` |
| 3 | the lines with the extra condition | the same read | the same tab | 4 | `employee.fitness.read` | «item 3 —» in `E` | `@@` |
| 4 | the exam, the exemption, the attempts and their waiting periods | `POST /employees/:id/fitness/exams` | the same tab | 4 | `employee.fitness.manage` | «item 4 —» in `E` | `@@` |
| 5 | approval per type and line, each with its expiry, and the alert | the approval routes of module 0 · `GET /office-staff` (the alerts) | `/employees/:id` › the approval tab; `/office-staff` › «ما يوشك أن ينتهي»; the day home | 4 | `employee.cbj-approval.manage` · `office-vacancy.read` | «item 5 —» in `E` | `@@` |
| 6 | the same person in life and in general | the branch route, with the declaration in it | the approval tab | 4 | `declared-act.two-types.declare` | «item 6 —» in `E` | `@@` |
| 7 | the yearly declaration (22/و), residence and full time (22/هـ) | `POST /employees/:id/fitness/declarations` · `PATCH …/standing` | the fitness tab | 4 | `employee.fitness.manage` | «item 7 —» in `E` | `@@` |

### Part 2 — vacancies

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 8 | which post, since when, why, who covers; a substitute who lacks one line does not cover | `GET /office-staff` · `POST /office-vacancies` · `POST /office-vacancies/:id/substitute` · `/withdrawal` | `/office-staff` › «المراكز الشاغرة» | 3 | `office-vacancy.read` · `.manage` | «item 8 —» in `O` | `@@` |
| 9 | fourteen days, sixty, thirty more; each with its paper | `POST /office-vacancies/:id/central-bank-notice` · `/extension` · `/filling` · `POST /office-vacancies/papers` · `GET /office-vacancies/:id/papers/:documentId` | the same tab | 3 | `office-vacancy.manage` | the two «item 9 —» in `O` | `@@` |
| 10 | the window of art. 22/د on six acts, the register, and after ninety days the bell | `GET /office-vacancies/declarations/window` · `POST /office-vacancies/declarations` | the window opens over the act itself; `/declared-acts` | on the act | `declared-act.staff-vacancy.declare` | «item 10 —» in `O` | `@@` |
| 11 | minimum staff, approved employees against branches | `GET /office-staff` | `/office-staff` › «الكادر»; `/regulatory-compliance` | 2 | `office-vacancy.read` | «item 11 —» in `O` | `@@` |

### Part 3 — the data-protection officer, and part 4 — leaving

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 12 | inside or outside; contacts, contract, the notice to the Unit; what is missing | `GET` · `POST /data-protection-officers` · `PATCH /data-protection-officers/:id` · `POST /data-protection-officers/:id/ending` · `POST /data-protection-officers/papers` · `GET /data-protection-officers/:id/papers/:documentId` | `/office-staff` › «مسؤول حماية البيانات»; `/regulatory-compliance` | 3 | `dpo-officer.read` · `.manage` | «items 12 and 13 —» in `O` | `@@` |
| 13 | the five conditions, each with its evidence | `POST /data-protection-officers/:id/conditions` | the same tab | 3 | `dpo-officer.manage` | the same act | `@@` |
| 14 | the officer who is also the manager keeps the yellow warning and its written reason | `PATCH /duty-segregation/dpo-designation`, unchanged; it now writes a register row too | `/settings/duty-segregation` · `/declared-acts` | 3 | `duty-segregation.mode.declare` | «item 14 —» in `O`; the row in the register: `conflict-of-interest.e2e-spec.ts` | `@@` |
| 15 | a leaver's open work, one act, one record; an administrator always remains | `GET /employees/:id/leaving` · `POST /employees/:id/leaving/hand-over` | `/employees/:id` › «ترك العمل» | 4 | `employee.hand-over` | «item 15 —» in `E`; the last administrator: `module-16.e2e-spec.ts` | `@@` |

### Left from module 12 (decision 236)

| item | what | where | test | state |
|---|---|---|---|---|
| L1 | numbers read in their order in every table with a phone shape | the shared rule in `globals.css`; `check:phone-tables` is the guard | `module-16-left-from-12.spec.ts` (measures where each character is drawn) | `@@` |
| L2 | the Central Bank's complaints contact | the provider's `/provider-legal-values`; ⛔ EMPTY — nobody filled it, and nothing is printed | `module-16-central-bank-contact.spec.ts` | `@@` |
| L3 | a leaver's customer requests go over with his claims | `/settings/claims` › the hand-over | «left 3 —» in `O` | `@@` |
| L4 | `training.record` renamed | the role screen, `/training` | «left 4 and 5 —» in `O` | `@@` |
| L5 | `kyc.review.schedule` removed with its grants | migration `20270130100000_module_16_left_review_schedule_code_removed` | the same act | `@@` |
| L6 | the main act is the main button | `/complaints`, `/service-requests` | «left 6 —» in `O` | `@@` |
| L7 | the full walk | below | — | `@@` |

@@FOUND@@

@@WALK@@

## Routes and buttons (decision 226 item 2) — 2026-12-28

@@ROUTES@@

## What was NOT built, and why — 2026-12-28

| what | why |
|---|---|
| group pension-fund management as a line | the catalogue of lines has no such line; adding one is a decision (question 2) |
| a verdict of «fit» | the brief: the Central Bank approves, the system shows |
| an account for an outside officer | the brief: a name and papers |
| stopping the urgent «close account» button while work is open | a stolen account must be closed at once (question 18); the leaver's checklist is what waits for the hand-over |
| an e-mail after the ninety days | the bell tells the administrator (question 14) |
| hiding the six other codes that open nothing from old roles | they are hidden from the role screen and left on the roles that hold them (question 22) |
