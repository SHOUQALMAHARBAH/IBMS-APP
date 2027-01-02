# Closing stage 1 — the office's forms, the standards and the procedures: what the coordinator walks (2027-01-02)

**Built 2027-01-02** under owner decisions 131, 154, 189, 206, 226, 237, 245, 249 and 252, from the papers in
`docs/forms/office/` and `docs/standards/`. Every row below is `open` or `ready for the walk` (decision 206); nothing
closes in this repository.

## Who signs in — 2027-01-02

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up).

| who | what this stage gives him |
|---|---|
| `demo.manager` | the office's forms, every application, the table of grades, the standards, temporary permissions, asking for an access |
| `demo.sales` | fills applications; what is of the top grade is open to whoever holds module 3's code |
| `demo.placement` | fills beside sales; the top grade is closed to him, and the screen says so |
| `demo.dpo` | the ten privacy forms, the rounds and the samples, the privacy report, the registers |
| `demo.compliance` | incidents |
| `demo.admin` | answers requests for access |
| `demo.claims` | holds none of the forms' codes: no door in the menu, and the page names the one it needs |
| `demo.manager` of office C | the office of combined duties |

## What existed before — measured 2027-01-01 on `main` = `73ccb967`

| item | what was there | what was missing |
|---|---|---|
| the four insurance forms | nothing; no field for a chassis number, a driving licence or a health declaration | all of it |
| an office's own forms | module 6 reads and fills a COMPANY's Word form, tied to the company and the line | an office's own, its review, its versions, and a kind of application |
| a grade on a field | module 11's four words on some records | a grade on every field, and a screen that shows it |
| the ten privacy forms | the records of nine of them, with most of their facts | the paper itself, and the facts listed in `closing-1-privacy-forms.md` |
| the standards and procedures | most of their steps, built by modules 11, 12, 15 and 16 | see the table of steps: 150 rows of 425 were not done |

## The completion table (decision 226 item 1) — 2027-01-02

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are named by their
first words, in `apps/web/e2e/live/`: **A** `closing-1-applications` · **F** `closing-1-office-forms` · **P**
`closing-1-papers` · **R** `closing-1-rounds` · **T** `closing-1-tools` · **C** `closing-1-forms-standing-checks` · **Q**
`closing-1-requests` · **I** `closing-1-incidents` · **N** `closing-1-consents` · **V** `closing-1-vendors` · **H**
`closing-1-sharing` · **D** `closing-1-retention` · **G** `closing-1-registers`.

### Part 1 — the four insurance application forms

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | one form per kind of insurance, and the tie on one screen; a line of the office’s own takes the general form | `GET`/`PUT /office-forms/uses` | `/settings/forms`, «where each is used» | 2 | `office-form.manage` | F «it is offered beside the original»; A «items 1 · 2 —» | `ready for the walk` |
| 2 | every office has the fourteen from its first day; a field hidden or reworded makes a new version; an application keeps its own | `POST /office-forms/:id/versions` · `PUT /office-forms/versions/:id` · `POST …/activate` | `/settings/forms/[id]`, `/versions/[versionId]` | 3 | `office-form.manage` | F «a form that came with the system is reworded»; C «an office registered today» | `ready for the walk` |
| 3 | what the file holds stands in the boxes; only the rest is asked; a value corrected there offers to correct the file | `POST /application-forms` · `GET /application-forms/:id` · `POST …/file-corrections` | `/insurance-applications/forms/[id]` | 3 | `office-application.fill`; the correction also asks for the file’s own code | A «item 3 — what his file says» | `ready for the walk` |
| 4 | its answers go on to the needs assessment, the quotation request and the company’s own form; a company with none receives the office’s | `POST /rfq-insurers/:id/package` · `POST /application-forms/:id/share` | `/rfqs/[id]`; the application | 3 | the quotation request’s own; `office-application.fill` | A «item 3 — a company he did not agree to»; `closing-1-forms.e2e-spec.ts` | `ready for the walk` |
| 5 | a draft is kept, says what is missing by section and who filled what; required stops the sending, not the saving | `PUT /application-forms/:id/answers` · `POST …/complete` · `…/reopen` | `/insurance-applications/forms/[id]` | 3 | `office-application.fill` | A «item 3 — a colleague saves in between», «item 3 — finishing stops» | `ready for the walk` |
| 6 | it prints as the paper with the office’s name; the signed copy is uploaded onto it | `POST /application-forms/:id/print` · `…/signed` · `…/signed/open` | the same | 3 | `office-application.fill` | A «item 3 — finishing stops», «item 3 — his signed copy closes it» | `ready for the walk` |
| 7 | health and life answers of the top grade: encrypted, opened by module 3’s code and a reason, in no list, search, notification or audit row, and erased with the customer | `POST /application-forms/:id/open` | the same | 4 | `customer.disability.manage` | A «item 3 — a health form», «item 3 — placement fills beside sales»; `closing-1-forms.e2e-spec.ts` | `ready for the walk` |
| 8 | the consent block prints as it is; the signature counts as no consent; each is taken in its own place | `POST /consent-records` | the card of consents on the application | 3 | `consent.manage` | A «item 3 — his signed copy closes it» | `ready for the walk` |

### Part 1b — an office brings its own forms

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1b | a Word file becomes a form with every section its paper has, on module 6’s own reader | `POST /office-forms/upload` | `/settings/forms` | 2 | `office-form.manage` | F «a badly formatted Word form» | `ready for the walk` |
| 1b | the review: the paper’s page beside the form, what the reader was not sure of marked, and no switching on while a mark waits | `GET /office-forms/versions/:id` · `…/page` · `PUT …` · `POST …/activate` | `/settings/forms/[id]/versions/[versionId]` | 3 | `office-form.manage` | F «every mark is answered» | `ready for the walk` |
| 1b | instead of the default or beside it; the default can always be brought back | `PUT /office-forms/uses` | `/settings/forms` | 2 | `office-form.manage` | F «it is offered beside the original» | `ready for the walk` |
| 1b | it prints on the office’s own paper, filled | `POST /application-forms/:id/print` · `GET /office-forms/versions/:id/blank` | the application; the form’s page | 3 | `office-application.read` · `office-form.manage` | A «item 3 — finishing stops»; `closing-1-office-forms.e2e-spec.ts` | `ready for the walk` |
| 1b | a PDF or a scan is said before the press, kept as a paper, and the same form may be built by hand; macros are refused with the reason | `POST /office-forms/upload` · `POST /office-forms/built` | `/settings/forms` | 2 | `office-form.manage` | F «a scan is told apart» | `ready for the walk` |

### Part 1c — the kinds, the list, the grades, «الأدوات»

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1c | a form per kind of application: new, renewal, change, cancellation; renewal and endorsement open their own | `GET /application-forms/choices` · `POST /application-forms` | `/insurance-applications`; `/renewal-cases/[id]`; `/policies/[id]` | 2 · 3 · 3 | `office-application.fill` | A «items 1 · 2 —», «item 2 — from his renewal», «item 2 — from his policy» | `ready for the walk` |
| 1c | the list shows the insurance, the kind, the form and its version, filters by them, and marks what was shared; opening it says with whom, when, why and by whom | `GET /application-forms` | `/insurance-applications` | 2 | `office-application.read` | A «item 3 — a company he did not agree to», «item 3 — one opened by mistake» | `ready for the walk` |
| 1c | one of four grades on every field of every form, proposed, stricter but never looser; none saved without one; obeyed in export, sharing and the audit row | `GET /office-forms/grade` · `PUT /office-forms/versions/:id` | `/settings/forms/[id]/versions/[versionId]` | 3 | `office-form.manage` | F «every mark is answered»; `closing-1-office-forms.e2e-spec.ts` | `ready for the walk` |
| 1c | «الأدوات»: every field against the four grades, searchable, and as Excel; a guard fails when a field has none | `GET /field-grades` · `GET /field-grades/file` | `/field-grades` | 2 | `field-grade.read` | T «1 and 4 —» | `ready for the walk` |

### Part 2 — the ten privacy forms

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 9 | the ten privacy forms against the screens, field by field | — | — | — | — | [`closing-1-privacy-forms.md`](closing-1-privacy-forms.md) | `ready for the walk` |
| 10 | each of the ten prints from its record, filled; what the record does not say is written on the paper; the signed copy closes it | `GET`/`PUT /operation-papers/:operation/:recordId` · `POST …/print` · `POST …/signed` · `…/signed/open` | `/dsr/[id]` · `/consent` · `/incidents` · `/vendors/[id]` · `/dpia-screenings` · `/data-sharing-approvals` · `/retention-disposal` | 3 | each record’s own | P «item 10 —» (twelve acts) | `ready for the walk` |

### Part 3 — the standards and the procedures

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 11 | one row for every step, exception, indicator and «يجب» | — | — | — | — | [`closing-1-standards-steps.md`](closing-1-standards-steps.md) | `ready for the walk` |
| 12 | the weekly sample of five applications, drawn by the system, with its result; a sample of shares each quarter | `GET`/`POST /privacy-rounds/samples` · `POST …/items/:id/check` | `/privacy-rounds` | 2 | `privacy-round.record` | R «item 2 —» | `ready for the walk` |
| 12 | the cabinet inspection and seven other rounds, as dated entries with the day of the next | `GET`/`POST /privacy-rounds` · `GET …/history` | `/privacy-rounds` | 2 | `privacy-round.record` | R «item 1 —» | `ready for the walk` |
| 12 | a temporary permission, ninety days at most, that ends by itself | `GET`/`POST /temporary-permissions` · `POST …/:id/end` | `/access-requests` | 2 | `access.temporary.grant` | R «item 3 —» | `ready for the walk` |
| 12 | a request for access; an employee recorded or moved waits until somebody looks; the quarterly review closed by a person | `GET`/`POST /access-requests` · `…/grant` · `…/refuse` · `…/staff-changes` · `POST /access-recertification/cycles/:id/close` | `/access-requests`; `/access-recertification` | 2 | `access.request` · `user.manage` · `access-recertification.review` | R «item 4 —» (two acts), «item 5 —» | `ready for the walk` |
| 12 | proof of authority when somebody else asks | `POST /dsr` · `GET /dsr/:id/authority-paper` · `POST …/refer` · `…/legal-advice` · `…/answer` · `GET …/reply` | `/dsr`, `/dsr/[id]` | 3 | `dsr.log` · `dsr.handle` · `dsr.close` | Q (five acts) | `ready for the walk` |
| 12 | the inventory of data under its own name | `GET`/`POST /data-inventory` · `PATCH …/:id` · `POST …/:id/review` | `/data-inventory` | 2 | `ropa.manage` or `information-asset.manage` | G «item 5 —» | `ready for the walk` |
| 12 | the privacy status report twice a year, from thirty-four indicators | `GET`/`POST /privacy-report` · `GET …/:id` · `…/file` | `/privacy-report` | 2 | `privacy-report.issue` | T «3 —» | `ready for the walk` |
| 12 | an incident in doubt is material; one that is not material is closed with no notice; who was told inside; how the cause was dealt with | `POST /incidents/:id/told-inside` · `…/eradication` · `…/classify` | `/incidents` | 3 | the incident’s own | I (five acts) | `ready for the walk` |
| 12 | a withdrawal «of everything»; the day he was told; the five things of a privacy notice; a risk accepted until a day | `POST /consent-records/not-for-contract/withdrawal` · `…/withdrawal-told` · `POST /risk-register/:id/accept` | `/consent` · `/consent-text` · `/operational-pi-risk` | 2 · 2 · 2 | `consent.manage` · `consent-text.publish` · `risk-register.manage` | N (four acts) | `ready for the walk` |
| 12 | a vendor examined, decided on, signed with, reviewed each year, with his sub-processors and what he returned | `/vendors/:id/…` (fifteen routes below) | `/vendors/[id]`, five tabs | 3 | `vendor.update` · `dpa.approve` · `vendor.deactivate` | V (five acts) | `ready for the walk` |
| 12 | a share asked for on the office’s own form; no secure channel goes to the officer | `/data-sharing-approvals/…` | `/data-sharing-approvals` | 2 | `data-sharing.request` · `data-sharing.approve` | H (three acts) | `ready for the walk` |
| 12 | the certificate of destruction with two signatures; an owner for each category | `/disposal-batches/…` · `PATCH /retention-schedule/:id/owner` | `/retention-disposal` | 2 | `retention.dispose.approve` · `retention-schedule.update` | D (two acts); `closing-1-retention.e2e-spec.ts` | `ready for the walk` |
| 12 | the seven registers of the workbook as Excel | `GET /privacy-registers/…` | the seven screens, one button each | 3 | `ropa.manage` or the register’s own | G «items 4 and 6 —»; `closing-1-registers.e2e-spec.ts` for the seven | `ready for the walk` |
| 13 | every difference between a paper and a decision, listed; durations marked as an internal standard | `GET /sla-policies` | `/sla-policies`; the note above each paper | 2 | the durations’ own | [`closing-1-differences.md`](closing-1-differences.md); `closing-1-standards.e2e-spec.ts` | `ready for the walk` |
| 14 | any procedure or standard printed in the office’s name, with its own date and approvers; each employee says he read it | `GET /office-standards` · `POST …/versions` · `GET …/:key/file` · `…/acknowledgements` | `/office-standards` | 2 | `office-standard.read` · `office-standard.manage` | T «2 —» (two acts) | `ready for the walk` |

### Left from module 13 part 2

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L | a press on a menu row is not lost while the group is still opening | — | the menu | 1 | — | T «5 —» | `ready for the walk` |

### The four standing checks (decision 237)

| check | live act | state |
|---|---|---|
| an old session past the step-up limit | C «an office registered today», «an office of combined duties» | `ready for the walk` |
| an office registered today, from the provider’s own screen | C «an office registered today has the fourteen forms and none of the codes» | `ready for the walk` |
| an office of combined duties | C «an office of combined duties, in an old session» | `ready for the walk` |
| the api’s log without customer data | C «the api’s log names no customer» | `ready for the walk` |

## The fourteen papers, paper against screen — 2027-01-02

Counted by `default-forms.config.spec.ts`, which reads the paper's own file on one side and the electronic form on the
other, and fails when they differ or when a word of the paper is on no part of the form. «paper / screen» for the tick
boxes, the empty cells and the answer lines; the other columns are the electronic form's own.

| form | sections | fields | tables | papers asked for | signatures | long texts | tick boxes | empty cells | answer lines |
|---|---|---|---|---|---|---|---|---|---|
| MOTOR motor | 7 | 46 | 1 | 4 | 2 | 5 | 19 / 19 | 53 / 53 | 0 / 0 |
| GENERAL general | 7 | 34 | 0 | 4 | 2 | 5 | 22 / 22 | 29 / 29 | 0 / 0 |
| HEALTH health | 7 | 37 | 1 | 4 | 2 | 7 | 26 / 26 | 45 / 45 | 0 / 0 |
| LIFE life | 7 | 39 | 1 | 4 | 2 | 7 | 24 / 24 | 48 / 48 | 0 / 0 |
| PRIV-FRM-01 access | 5 | 20 | 0 | 0 | 2 | 2 | 8 / 8 | 14 / 14 | 6 / 6 |
| PRIV-FRM-02 correction | 5 | 19 | 0 | 0 | 2 | 2 | 0 / 0 | 15 / 15 | 6 / 6 |
| PRIV-FRM-03 erasure | 6 | 20 | 0 | 0 | 2 | 2 | 7 / 7 | 13 / 13 | 6 / 6 |
| PRIV-FRM-04 consent | 4 | 14 | 0 | 0 | 2 | 4 | 2 / 2 | 8 / 8 | 6 / 6 |
| PRIV-FRM-05 withdrawal | 4 | 17 | 0 | 0 | 2 | 3 | 2 / 2 | 12 / 12 | 6 / 6 |
| PRIV-FRM-06 incident | 5 | 18 | 0 | 0 | 2 | 2 | 5 / 5 | 12 / 12 | 6 / 6 |
| PRIV-FRM-07 third party | 6 | 19 | 0 | 0 | 2 | 2 | 17 / 17 | 8 / 8 | 6 / 6 |
| PRIV-FRM-08 short impact assessment | 4 | 15 | 0 | 0 | 2 | 3 | 12 / 12 | 5 / 5 | 6 / 6 |
| PRIV-FRM-09 sharing | 5 | 14 | 0 | 0 | 2 | 2 | 12 / 12 | 6 / 6 | 6 / 6 |
| PRIV-FRM-10 destruction | 5 | 15 | 0 | 0 | 3 | 3 | 4 / 4 | 8 / 8 | 9 / 9 |

The three invented forms (all tables, many choices, badly formatted) are in `apps/api/test/fixtures/invented-forms/`
and are read, reviewed, switched on, filled and printed in `closing-1-office-forms.e2e-spec.ts`.

## The steps of the papers — 2027-01-02

| الحال | كان | الآن |
|---|---|---|
| منفَّذ | 141 | 315 |
| منفَّذ بطريقة أخرى | 108 | 67 |
| منفَّذ جزئياً | 0 | 13 |
| غير منفَّذ | 150 | 5 |
| تجاوزه قرار أو قانون | 5 | 5 |
| خارج نطاق أيّ نظام | 20 | 20 |
| سؤال لصاحبة النظام | 1 | 0 |

Row by row, with what was left out and why: [`closing-1-standards-steps.md`](closing-1-standards-steps.md).

## What two independent reviews found before the merge — 2027-01-02

Forty faults that every green run had passed. Each is repaired with a test; the file named is under `apps/api/test/`
unless it says otherwise.

| # | what was wrong | its test |
|---|---|---|
| 1 | an office's own question about health was kept in clear when its words were not in the list; a question the system does not know is asked about before its form goes to a medical or a life line | `closing-1-office-forms` · `health-marks.spec.ts` |
| 2 | making a field stricter showed more of it on an operation's paper | `closing-1-operation-papers` |
| 3 | a signed copy that may carry health answers opened with no code | `closing-1-forms` · `signed-copy.spec.ts` |
| 4 | the consent papers of an erased lead stayed | `closing-1-operation-papers` · `module-11-audit-without-identity` |
| 5 | an erased customer's papers could be written again | `closing-1-operation-papers` |
| 6 | the names of health papers stood among the customer's documents | `closing-1-forms` |
| 7 | a Word file could run its own script in the page beside the form | `closing-1-office-forms` · `word-paper-shapes.spec.ts` |
| 8 | the office's own copy carried papers of the top grade | `module-11-export` |
| 9 | a request for a price took an application for a change | `closing-1-forms` |
| 10 | a form filled by hand was handed over blank; its signed copy goes now | `closing-1-forms` |
| 11 | an application already sent could be reopened and changed | `closing-1-forms` |
| 12 | the answers of an unfinished application went onto a company's form | `closing-1-forms` |
| 13 | a form could be finished over what a colleague had just emptied | `closing-1-forms` |
| 14 | a draft could be signed | `closing-1-forms` |
| 15 | a version went live as somebody else had left it | `closing-1-office-forms` |
| 16 | two people at once met a fault of ours and no sentence | `closing-1-forms` · `closing-1-operation-papers` |
| 17 | the second person's words replaced the first's on an operation's paper | `closing-1-operation-papers` |
| 18 | a table whose empty cell stands before its label lost its answers | `word-paper-shapes.spec.ts` |
| 19 | the line beside «أخرى (حدّد)» was dropped | `word-paper-shapes.spec.ts` |
| 20 | a table the office added was never printed | `form-paper-tables.spec.ts` |
| 21 | an operation used another form than the one its screen named first, and took a scan that has no boxes | `closing-1-operation-papers` · `closing-1-office-forms` |
| 22 | a masked number was put in the box as its text | `apps/web/e2e/closing-1-papers.spec.ts` |
| 23 | a paper being written was printed as it was last saved | `apps/web/e2e/closing-1-papers.spec.ts` |
| 24 | a blocked customer's application was refused to whoever had opened his file today | `closing-1-forms` · `blocked-record.inventory.spec.ts` |
| 25 | «correct the file» could change half of it | `closing-1-forms` |
| 26 | whoever wrote a vendor's assessment could end it alone | `closing-1-vendors` |
| 27 | a permission given until a day could be made a lasting one | `closing-1-access` |
| 28 | the privacy report missed the rounds of the day it is issued | `closing-1-privacy-report` |
| 29 | the retention register said «no court hold» where one stood | `closing-1-registers` |
| 30 | an incident could close with the harm question unanswered, or with the people concerned never told | `closing-1-incidents` |
| 31 | saving a vendor's assessment could write over a decision | `closing-1-vendors` |
| 32 | an agreement was approved before it was signed, and a missing clause was never seen by the officer | `closing-1-vendors` |
| 33 | a blocked customer's name stood in the samples | `closing-1-rounds` |
| 34 | the day a person was answered could come before the decision | `closing-1-rights` |
| 35 | two screens did not know a temporary permission | `closing-1-access` |
| 36 | closing an account left its temporary permissions running | `closing-1-access` |
| 37 | a temporary permission somebody ended was not counted among the access faults | `closing-1-privacy-report` |
| 38 | the register of breaches named the council where the law names the unit | `closing-1-registers` |
| 39 | a link to a share was shown to whoever may not open it | `apps/web/e2e/closing-1-rounds.spec.ts` |
| 40 | the same paper's first save by two people | `closing-1-operation-papers` |

And one met on the way: an Escape pressed the moment a side panel opens was lost, on every screen.

## The full live walk — 2027-01-02

One version, one database built from nothing, one run from beginning to end (4.1 hours), pictures on:
**617 acts · 615 passed · 1 failed · 1 skipped · 0 not run.** The skipped act is module 18's known one. The one that failed
was the act and not the system: it approved the first person's file of office C's queue, and this draw of
the demo had put a file left incomplete on purpose there, which the system rightly refused. The act prepares
its own file now, and its whole spec passed on the same database, 6 of 6.
The pictures of this stage are in `docs/screens/module-closing-1/`, each screen at 1440 and 390.

It was begun three times, since a repair begins it again. What the earlier runs found:

| what was wrong | where it was repaired |
|---|---|
| the demo's offices B, C and D had none of the fourteen forms on a database built from nothing (an office registered from its own screen had them) | `seed-demo-core.ts` |
| three steps of the demo failed: a scan has no boxes to review, a decision in the office of one person needs its reason, and office C has two vendors only | `seed-demo-closing-1-forms.ts` |
| where the draw gave all of office C's policies to one insurer, its partner was owed nothing | `seed-demo-module-9.ts` |
| a review of access said «راجعها» of people who had not decided on anybody yet | `access-recertification.service.ts`, with its test |
| the retention schedule and the data-protection officer's five tables were cut on a phone; each row is a card there now | the two screens |
| four older acts had not followed this stage: the tabs inside a tab, a button named by a word a record begins with, forty-six default durations and not thirty-four, and one that asked for a new code at every call | the acts |

## Routes and buttons, compared

| route | where it is pressed |
|---|---|
| `GET /application-forms` | the list `/insurance-applications` |
| `GET /application-forms/choices` | the three choices of a new application |
| `POST /application-forms` | «begin» after the three choices; the renewal; the policy |
| `GET /application-forms/:id` | the application’s page |
| `PUT /application-forms/:id/answers` | save, in each section |
| `POST /application-forms/:id/attachments` | a paper the form asks for |
| `DELETE /application-forms/:id/attachments/:answerId` | take the paper off |
| `POST /application-forms/:id/attachments/:answerId/open` | open the paper |
| `POST /application-forms/:id/open` | open what is of the top grade, with a reason |
| `POST /application-forms/:id/complete` | finish |
| `POST /application-forms/:id/reopen` | go back to filling |
| `POST /application-forms/:id/print` | print, as PDF and as Word |
| `POST /application-forms/:id/signed` | upload the signed copy |
| `POST /application-forms/:id/signed/open` | open the signed copy; a sample’s line |
| `POST /application-forms/:id/share` | hand over to a company |
| `POST /application-forms/:id/file-corrections` | correct the customer’s file |
| `POST /application-forms/:id/cancel` | cancel, with a reason |
| `GET /office-forms` | the list `/settings/forms` |
| `GET /office-forms/uses` | its tab of uses |
| `PUT /office-forms/uses` | save a tie; bring the default back |
| `GET /office-forms/grade` | the proposed grade, while a label is typed |
| `POST /office-forms/upload` | upload a form |
| `POST /office-forms/built` | build one by hand |
| `GET /office-forms/:id` | the form’s page |
| `PATCH /office-forms/:id` | rename it; hide it |
| `POST /office-forms/:id/versions` | change it as a new version |
| `GET /office-forms/versions/:versionId` | the review |
| `PUT /office-forms/versions/:versionId` | save the review |
| `DELETE /office-forms/versions/:versionId` | discard a version that was never used |
| `POST /office-forms/versions/:versionId/activate` | switch it on |
| `GET /office-forms/versions/:versionId/page` | the paper’s page beside the form |
| `GET /office-forms/versions/:versionId/file` | download the original |
| `GET /office-forms/versions/:versionId/blank` | print it empty |
| `GET /privacy-rounds` | the rounds |
| `GET /privacy-rounds/history` | the history of one |
| `POST /privacy-rounds` | record a round |
| `GET /privacy-rounds/samples` | the tab of samples |
| `POST /privacy-rounds/samples` | draw a sample |
| `POST /privacy-rounds/samples/items/:id/check` | check a line |
| `GET /temporary-permissions` | the tab of temporary permissions |
| `GET /temporary-permissions/choices` | the people of the panel |
| `GET /temporary-permissions/choices/:userId` | what that person lacks |
| `POST /temporary-permissions` | give it |
| `POST /temporary-permissions/:id/end` | end it now |
| `GET /access-requests` | the tab of requests |
| `GET /access-requests/choices` | the people and the roles of the panel |
| `POST /access-requests` | ask for an access, also from `/employees/[id]` |
| `POST /access-requests/:id/grant` | give what was asked |
| `POST /access-requests/:id/refuse` | refuse, with a reason |
| `GET /access-requests/staff-changes` | the tab of who joined or moved |
| `POST /access-requests/staff-changes/:employeeId/looked-at` | «looked at» |
| `GET /office-standards` | the list |
| `GET /office-standards/:key` | one paper |
| `POST /office-standards/versions` | issue it in the office’s name |
| `GET /office-standards/:key/file` | print it |
| `POST /office-standards/:key/acknowledgements` | «I read it» |
| `GET /office-standards/:key/acknowledgements` | who read it |
| `GET /privacy-report` | the figures and the list |
| `POST /privacy-report` | issue the report |
| `GET /privacy-report/:id` | one report |
| `GET /privacy-report/:id/file` | print it |
| `GET /operation-papers/:operation/:recordId` | «the paper» on each of the seven screens |
| `PUT /operation-papers/:operation/:recordId` | write what the record does not say |
| `POST /operation-papers/:operation/:recordId/print` | print, as PDF and as Word |
| `POST /operation-papers/:operation/:recordId/signed` | upload the signed copy |
| `POST /operation-papers/:operation/:recordId/signed/open` | open it |
| `GET /field-grades` | the table |
| `GET /field-grades/file` | the table as Excel |
| `GET /privacy-registers/processing` | the Excel button of `/ropa-entries` |
| `GET /privacy-registers/data-inventory` | the Excel button of `/data-inventory` |
| `GET /privacy-registers/consents` | the Excel button of `/consent` |
| `GET /privacy-registers/requests` | the Excel button of `/dsr` |
| `GET /privacy-registers/breaches` | the Excel button of `/incidents` |
| `GET /privacy-registers/vendors` | the Excel button of `/vendors` |
| `GET /privacy-registers/retention` | the Excel button of `/retention-disposal` |
| `GET /data-inventory` | the list |
| `POST /data-inventory` | record a set of data |
| `PATCH /data-inventory/:id` | change it |
| `POST /data-inventory/:id/review` | reviewed today |
| `GET /vendors/agreement-coverage` | the warning above the list |
| `GET /vendors/:id/relationship` | the record’s five tabs |
| `POST /vendors/:id/assessments` | fill the assessment |
| `POST /vendors/:id/assessments/:assessmentId/decision` | decide on it |
| `PATCH /vendors/:id/contract` | the days of the contract and where the data goes |
| `PATCH /vendors/:id/disposal-checks` | may he destroy for the office |
| `POST /vendors/:id/sub-processors` | name a sub-processor |
| `POST /vendors/:id/sub-processors/:subId/approve` | approve him |
| `POST /vendors/:id/sub-processors/:subId/object` | object, with a reason |
| `POST /vendors/:id/sub-processors/:subId/end` | he works no more |
| `POST /vendors/:id/return-proof` | what he returned |
| `GET /vendors/:id/return-proof` | open that paper |
| `GET /data-processing-agreements/:id/paper` | open the signed agreement |
| `GET /data-sharing-approvals/form` | the form of the request |
| `GET /data-sharing-approvals/channels` | the channels it offers |
| `PATCH /data-sharing-approvals/:id` | answer what was asked |
| `POST /data-sharing-approvals/:id/ask` | ask for more |
| `GET /disposal-batches/certificate-form` | the certificate’s form |
| `POST /disposal-batches/:id/certificate/sign` | the second signature |
| `GET /disposal-batches/:id/vendor-certificate` | the outside party’s own certificate |
| `PATCH /retention-schedule/:id/owner` | the owner of a category |
| `POST /ropa-entries/:id/review` | reviewed today |
| `GET /dsr/:id/authority-paper` | open the proof of authority |
| `POST /dsr/:id/refer` | refer it to the officer |
| `POST /dsr/:id/legal-advice` | what the legal adviser said |
| `POST /dsr/:id/answer` | the day he was answered |
| `GET /dsr/:id/reply` | print the reply |
| `POST /incidents/:id/told-inside` | who was told inside |
| `POST /incidents/:id/eradication` | how the cause was dealt with |
| `POST /consent-records/:id/withdrawal-told` | the day he was told |
| `POST /consent-records/not-for-contract/withdrawal` | «he does not say which one» |
| `POST /risk-register/:id/accept` | accept it until a day |
| `POST /risk-register/:id/accept/withdraw` | take the acceptance back |
| `POST /rfq-insurers/:id/package` | download the request with its application, with a reason |
| `POST /access-recertification/cycles/:id/close` | close the review |

The two sets are equal. Two routes were taken away, since nothing calls them: `GET /ropa-entries/:id` and
`GET /ropa-entries/export` (the register's own Excel file took its place).

## What was not built — 2027-01-02

| what | why |
|---|---|
| a default form for cancelling a policy | none of the owner's papers is one; the kind exists and an office brings its own (question 1) |
| a period for settled claims, consents and employees' files | the paper leaves the figure blank (questions 11 and 26) |
| a request to a department for what it keeps on paper, with five days | question 30 |
| a live act for a certificate of destruction from beginning to end | the seven days before an erasure are counted by the database; `closing-1-retention.e2e-spec.ts` drives the whole of it |
| a notice to a processor when a record is corrected; a mark that a customer died | see the table of steps |
