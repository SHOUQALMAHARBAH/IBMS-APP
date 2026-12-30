# Module 11 — records, retention and data protection: what the coordinator walks (2026-12-28)

**Built 2026-12-28** under CBJ Instructions 9/2026 art. 17, AML Instructions 2/2016 art. 17, the
Personal Data Protection Law 24/2023 and owner decisions 224, 233, 234, 237, 239 and 240. Every row
below is `open` or `ready for the walk` (decision 206); nothing closes in this repository.

**The rule of the module:** nothing is erased by itself. A person names a customer, another approves,
seven days pass, and one database function checks everything again before it writes over his identity.

## ⚠️ What this walk cannot show, said first

- **No erased customer on a database built today.** The seven days after an approval cannot be shortened,
  by a setting or by hand: the database protects the day of the approval. The demo offices show a
  request waiting, one cancelled and one approved; the erasure itself is proved by
  `module-11-erasure.e2e-spec.ts`, and shows in a demo office on the eighth day after the seed.
- **The list of erased customers has no place outside the database** until hosting is decided. The
  command exists and is tested; `docs/go-live-list.md` rows 2 and 3 say what is left.

## Who signs in — 2026-12-28

Demo office A, on a database built by `scripts/rebuild-walk.sh`.

| who | what this module gives him |
|---|---|
| `demo.manager` | names a customer for erasure, reads the retention table and the office's records, attaches a loose paper, approves deleting a backup, hands over a leaver's work |
| `demo.dpo` | approves an erasure, opens a blocked file for a day, places a court hold, answers a data-subject request, signs an impact assessment, asks for a backup to be deleted |
| `demo.compliance` | opens a blocked file, corrects the retention table, records a breach's notices; alone reads the suspicion reports |
| `demo.sales` | the customer search with number, birth year and last four; the disability report; the refused import rows |
| `demo.finance` | none of it — he meets no door and, by address, a refusal in words |

## What existed before this module — measured on `main` = `dfc4be10`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 1 | the nine records | the retention table, by category | the nine of art. 17/أ as a list, their rows, what each lacks, life apart from general |
| 2 | when the clock starts | a clock per category; none for a customer's file | the end of the relationship or of the last policy |
| 3 | AML retention | — | everything |
| 4 | three stages | «blocked» for five categories, as a word on a list | the file really leaving the lists, search and daily work |
| 5 | the disposal batch | a batch by category, with two approvals and a certificate | names of customers, and any erasure at all |
| 6 | erasing the identity | — | everything; and the audit trail carried names, addresses and free text |
| 7 | certificates | stored files | following their policy |
| 8 | kept longer · ownerless papers · backups | the extension | the list, the guard, the request |
| 9 | the impact assessment | the short screening | the official form |
| 10 | breach clocks | the incident register, with the containment period | the discovery time, the two clocks, the notices; the text named the Council |
| 11 | consent questions of decision 154 | the consent per office (decision 189) | reading what is still open |
| 12 | data-subject requests | the request and its days | the copy, the real act for each kind, its outcome |
| 13 | the office's own copy | the encrypted store | everything else |
| 14 | two corrections | `updateRopaEntry`, `updateBcpDrPlan`, two functions without a caller (measured 2026-12-28) | the buttons |

## The completion table (decision 226 item 1) — 2026-12-28

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are
named by their first words. `L` is `module-11-record-life.live.spec.ts`, `D` is
`module-11-dpia.live.spec.ts`, `R` is `module-11-rights.live.spec.ts`, `A` is
`module-11-audit.live.spec.ts`, `K` is `module-11-left-from-16.live.spec.ts`, `S` is
`module-11-standing-checks.live.spec.ts`.

### Part 1 — the life of a record

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the nine records of art. 17/أ, their rows, what each lacks; life apart from general | `GET /office-records/nine` · `/nine/rows` | `/office-records` | 2 | `retention-schedule.read` | «items 1 and 3 —» in `L` | `ready for the walk` |
| 2 | the clock starts at the end of the relationship or of the last policy; no end, no clock | `GET /disposal-batches/due` · the nightly refresh | `/retention-disposal` › «طلبات المحو»; the customer file › the relationship card | 3 | `retention-schedule.read` | «items 2 and 4 —» in `L` | `ready for the walk` |
| 3 | four kinds of the anti-laundering record, each from its own start | `GET /office-records/aml` | `/office-records` › its own tab | 3 | `retention-schedule.read` | «items 1 and 3 —» in `L` | `ready for the walk` |
| 4 | in use · blocked · erased; opened for a day with a reason; comes back when he returns | `GET /blocked-records` · `POST /blocked-records/:id/open` · `/return` | `/retention-disposal` › «الملفات المحجوبة» | 3 | `retention.archive.retrieve` | «items 2 and 4 —» in `L` | `ready for the walk` |
| 5 | the request names its customers; two people; seven days; cancelled with a reason; the certificate only after | `POST /disposal-batches` · `/:id/manager-approve` · `/:id/dpo-approve` · `/:id/items/:itemId/cancel` · `/:id/certificate` · `/:id/close` · `GET /disposal-batches/erased-list` | `/retention-disposal` › «طلبات المحو»; the bell | 3 | `retention.dispose.nominate` · `.approve` | «item 5 —» in `L`; the erasure itself: `module-11-erasure.e2e-spec.ts` | `ready for the walk` |
| 6 | the identity is erased whole; the trail keeps ids and the names of fields | one database function, `erase_under_rule`; `GET /audit-trail/entries/:id` | `/audit-trail` | 2 | `audit-log.read` | «a corrected address —» in `A`; the planted search: `module-11-erasure.e2e-spec.ts`, `module-11-audit-without-identity.e2e-spec.ts` | `ready for the walk` |
| 6-ب | a serial number per office | given by the database at creation | the file, the list, the search, every picker, the audit screen | 2 | the screen's own | «two customers of one name —» in `K` · «a corrected address —» in `A` | `ready for the walk` |
| 7 | a certificate follows its policy | no route of its own | `/office-records` › record 5, `/documents` | 2 | `retention-schedule.read` | no act of its own: `module-11-erasure.e2e-spec.ts` › «erases on the eighth day» | `ready for the walk` |
| 8 | kept longer, with the reason · a document that belongs to nothing · deleting a backup | `GET /office-records/kept-longer` · `/documents-without-an-owner` · `GET` · `POST /backup-deletions` · `POST /backup-deletions/:id/decision` | `/office-records` › three tabs | 3 | `retention-schedule.read` · `backup-deletion.request` · `.approve` | «item 8 —» in `L` | `ready for the walk` |

### Part 2 — data protection

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 9 | the official form word for word, its closed lists, four signatures, printed as the form | `GET` · `POST /dpia-assessments` · `GET …/official-form` · `GET` · `PATCH …/:id` · `POST …/:id/complete` · `/signatures` · `GET …/:id/sheet` | `/dpia-assessments` | 2 | `dpia-assessment.read` · `.manage` · `.sign` | the three «item 9 —» in `D` | `ready for the walk` |
| 10 | the hour of discovery, 24 and 72 hours, the notices; the body told is the Unit | `POST /incidents` · `/:id/discovery` · `/:id/serious-harm` · `/:id/notices` | `/incidents`; the clocks on `/dpo-workspace` | 2 | `incident.report` · `incident.notify-regulator` | «item 10 —» in `D` | `ready for the walk` |
| 11 | the consent questions of decision 154 | no route: a reading | `docs/questions-for-owner-module-11.md` | — | — | «longer keeping —» in `R` drives the one that needed building | `ready for the walk` |
| 12 | see · correct · erase · hide · object · withdraw, each with its outcome and reason | `GET /dsr/:id/handling` · `/:id/copy` · `POST /dsr/:id/consents/:consentId/withdraw` · `/fulfil` · `/partially-fulfil` · `/reject` · `/close` | `/dsr/:id` | 3 | `dsr.handle` and the closing code | the three «item 12 —» in `R` | `ready for the walk` |
| 5 · consent | keeping longer: a purpose and a last day on his consent | `POST /consent-records` · `GET /retention-notices/keeping-consents` · `POST /retention-notices/extend` | `/consent`; `/retention-disposal` › «التنبيهات» | 3 | `retention.extend` | «longer keeping —» in `R` | `ready for the walk` |
| 13 | the office's own copy: its format, its days, sealed, downloaded in parts | `GET` · `POST /office-data-exports` · `PATCH …/settings` · `GET …/:id/parts/:partId` | `/settings/office-copy` | 3 | `office-data.export` | «item 13 —» in `R` | `ready for the walk` |
| 14 | two corrections had no button | `PATCH /ropa-entries/:id` · `PATCH /bcp-dr-plans/:id` | `/ropa-entries` · `/bcp-dr-plans` | 2 | each screen's own | the two «item 14 —» in `D` | `ready for the walk` |

### Carried from modules 13, 3 and 15

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| C1 | a co-brokerage paper attached to nothing: said in the box, listed, told of, deleted, recorded | `POST /co-brokerage-agreements/papers` · `GET …/papers/unattached` · `POST` · `PATCH /co-brokerage-agreements` | `/co-brokerage` › «أوراق غير مربوطة»; the bell | 3 | the uploader, or `co-brokerage.manage` | «from module 13 —» in `L`; both sides of both waits: `module-11-deletions.e2e-spec.ts` | `ready for the walk` |
| C2 | the clock of a customer who left | as item 2 | as item 2 | 3 | `retention-schedule.read` | «items 2 and 4 —» in `L` | `ready for the walk` |
| C3 | a replaced medical report goes after seven days | the upload route of module 3; the nightly work | the customer file › «الإعاقة» | 3 | `customer.disability.manage` | `module-3-disability.live.spec.ts`; the deletion: `module-11-deletions.e2e-spec.ts` | `ready for the walk` |
| C4 | a refused import row goes after thirty days, told of two days before | the nightly work; the correction routes of module 3 | `/settings/customer-import/:id`; the bell | 3 | `customer-import.correct` | `module-3-import.live.spec.ts`; the deletion: `module-11-deletions.e2e-spec.ts` | `ready for the walk` |
| C5 | 🔴 an erasure does not reveal a suspicion report | no route: the answer is «not due yet», word for word | `/suspicion-reports` tells its officer alone | 2 | `suspicion.manage` | no act of its own, by design: `module-11-erasure.e2e-spec.ts` › «its customer is answered exactly as one whose five years are not over» | `ready for the walk` |

### Left from module 16 (decision 239)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | the four kinds that stay with a leaver | `GET /employees/:id/leaving` · `POST …/hand-over` | `/employees/:id` › «ترك العمل» | 4 | `employee.hand-over` | «leaving —» in `K` | `ready for the walk` |
| L2 | two customers of one name | `GET /customers/search` · `GET /customers` | every picker that chooses a customer; `/customers` | 2 | the masked last four: `customer.360-view.read` | «two customers of one name —» in `K` | `ready for the walk` |
| L3 | the sixty days are a duration the office edits | `PATCH /sla/policies/:id` | `/sla-policies` | 2 | the durations' own | «durations —» in `K` | `ready for the walk` |
| L4 | the claims pair leaves the duty-segregation screen | `GET /rbac/duty-segregation-readiness` | `/settings/roles` · `/settings/duty-segregation` | 3 | the screen's own | «operations that need two people —» in `K` | `ready for the walk` |
| L5 | a title can be emptied; a paper added to a saved entry | `PATCH /employees/:id` · `POST …/fitness/entry-papers` | `/employees/:id` | 4 | `employee.fitness.manage` | «the employee’s file —» in `K` | `ready for the walk` |
| L6 | western digits in article references | no route | every screen of module 16 | — | — | `module-16-digits.test.ts` | `ready for the walk` |
| L7 | a demo step that fails, fails aloud | no route | a command: `seed:demo` ends with an error naming the step | — | — | `demo-seed-steps.ts`; the rebuild before the walk | `ready for the walk` |
| L8 | the full walk on one tree and one database | — | — | — | — | below | `ready for the walk` |

### The four checks asked of every module (decision 237)

| # | Check | How it is proved | What it found | State |
|---|---|---|---|---|
| S1 | an old session | «an office registered today —» in `S` and «item 13 —» in `R` act past the step-up limit | 🔴 approving an erasure and approving a refund answered a refusal with no way on. One window asks for the proof now and the same request goes on | `ready for the walk` |
| S2 | an office registered today | the same act registers one on the provider's own screen | the act itself, below | `ready for the walk` |
| S3 | combined duties, one person | the same office, and «the demo office of combined duties —» in `S` | nothing | `ready for the walk` |
| S4 | the api's log | «the api’s log names no customer —» in `S` | nothing | `ready for the walk` |

## Every append-only table that carries an identity — read from the database, 2026-12-28

⚠️ Corrected 2026-12-30 (module 19, part 2): this list held five tables of the insurer's portal
(`GateRequest`, `GateRequestEvent`, `GateInformationRequest`, `GateApplicationResponse`, `GateQuotation`). They are the
COMPANY's own copy, and what a company received is its own record: the function no longer writes over them.

25 tables whose own trigger refuses an update or a deletion, and the columns the function writes
over. The function is the only way past; as the api's role a direct `UPDATE` or `DELETE` is refused.

| table | columns erased |
|---|---|
| `ClaimCompanyDecision` | `companyReason`, `correctionReason` |
| `ClaimCustomerNotice` | `whatWasTold` |
| `ClaimPapersEvent` | `note` |
| `ClaimReopening` | `closedReason`, `reason` |
| `ClaimResponsibleChange` | `reason` |
| `ComplaintLevelMove` | `note` |
| `CustomerDeparture` | `note` |
| `CustomerPepDeclaration` | `position` |
| `CustomerReturn` | `reason` |
| `CustomerScreeningNotDoneReason` | `reason` |
| `DataSubjectRequestOutcome` | `reason` |
| `DeclaredAct` | `reason`, `transactionRef` |
| `InsuranceApplicationCorrection` | `reason` |
| `InsuranceApplicationResponse` | `note` |
| `LicenseWindDownArrangement` | `note` |
| `Mandate` | `customerNameShown`, `textShown` |
| `MandateEvent` | `note` |
| `OwnerTransfer` | `reason` |
| `QuotationLetter` | `bodyText` |
| `QuotationValidityConfirmation` | `confirmedByName`, `note` |
| `RecordHistoryText` | `textEnc` |
| `RetentionArchiveRetrieval` | `note` |
| `RiskRatingReview` | `reason` |
| `ScreeningOperationWarning` | `reason` |
| `ServiceRequestResponsibleChange` | `reason` |

The old audit rows are not in this list: decision 240/1 leaves them, and `docs/go-live-list.md` row 1
says the first real office starts on a clean database.

## What left the audit trail, and where it went

A row keeps codes, ids, numbers and dates, and the names of the fields that changed. A text it would have
kept goes to `RecordHistoryText`, encrypted, tied to that audit row, and is erased with the customer.
Measured by acting through every write route with planted texts: 64 texts on 34 kinds of record.

| Kind of text | Where it stands now |
|---|---|
| the address before and after, and the reason of a correction | `RecordHistoryText`, in the customer's own history |
| a reason written on his record (assessment, discard, cancellation) | on its record where the record has a column; the earlier wording in `RecordHistoryText` |
| complaints, requests, claims, interactions, leads | on their own record, as before; the trail says which field changed |
| the office's own records (risk register, processing register, incidents, licences, liability cover) | on their own record; an earlier wording in `RecordHistoryText`, which names no customer |
| the e-mail address a message went to | a message to a customer: nowhere, the row names him by id. Any other recipient: `RecordHistoryText` |

Every text by its place: `docs/module-11-audit-texts-moved.md`. Every append-only table, column by column:
`docs/module-11-append-only-identity.md`.

## What was found on the way, and repaired — 2026-12-28

By an independent review, by using the running system, by its pictures and by CI. Each has a test.

| # | what was wrong | how it was found |
|---|---|---|
| F1 | a court hold on a category stopped nobody's erasure | the review |
| F2 | a temporary table of a session could have stood for the approval the function reads | the review |
| F3 | the day a file fell due, and a count by table, would have told of a suspicion report | the review |
| F4 | a former customer who still owed a premium was blocked, and his payment could not be recorded | the review |
| F5 | half a line in the list of erased ids stopped every other erasure after a restore | the review |
| F6 | whoever signed in a while ago could not approve an erasure or a refund | a live act |
| F7 | eight side panels stayed open and empty after a save | a live act |
| F8 | fourteen steps of the demo seed had failed in silence | item L7 itself |
| F9 | on the blocked files the whole list arrived after the search and covered its result; the same shape stood on the impact assessments and on the rows of the nine records | a picture |
| F10 | the audit screen named a customer's row by the system's identifier; it says his number now | a picture |
| F11 | a restored copy of a database gave back the right to make temporary tables; the command that applies the erasures again takes it back | the merge with module 7 |
| F12 | a title typed before the office's list had arrived was lost | a live act |
| F13 | a paper sent by itself (module 7) and never filed was refused by the guard of ownerless documents | the merge with module 7 |
| F14 | each duration's box on the durations screen was announced to a screen reader by its English name | a live act |
| F15 | on a phone a tab opened from a link stood outside its strip, so the page showed no open tab: every tab strip brings the open one into sight now | the pictures at 390 |
| F16 | two panels' save button touched the box above it (a request of a data subject, an edited plan) | the pictures at 390 |
| F17 | the list of data subjects' requests wrote «طلبات عروض الأسعار لهذا العميل» on every row where the customer belongs (it stood so on `main`): each row says who asked, with his number, and opens his request; the way to his quote requests is among the row's acts | a picture |
| F18 | a box whose label is a question was refused with «أدخل لماذا يُحفظ مدّة أطول؟.», on every screen: it says «أكمل هذه الخانة.» now | a live act |
| F19 | the retention screen still said that separating the identity from the figures is not available in this system: it says what an erasure does | a live act's own page |
| F20 | the name of a backup typed in Arabic was drawn with its words turned round; and a phone that is turned lost the open tab again (F15) | the pictures of the last run |
| F21 | between midnight and three in the morning in Jordan, an act declared on the first day after the ninety was not counted on the administrator's bell (module 16, on `main`): the day began at UTC's midnight | the checks of the pull request, which happened to run across that midnight |

## The full live walk — one database, 2026-12-28

A database built from nothing (266 migrations, both seeds, the demo), and every live file on it, in five
parts, one after another. Parts 1 and 2 ran on `164df1dd`, parts 3 to 5 on `b77adc3c`: between them the
wording of a refused box changed (F18) and nothing else.

| part | acts | passed | failed | skipped | not run |
|---|---|---|---|---|---|
| 1 — module 11 | 31 | 28 | 1 | 0 | 2 |
| 2 — modules 10, 12, 13 | 80 | 80 | 0 | 0 | 0 |
| 3 — modules 15, 16, 19 | 86 | 86 | 0 | 0 | 0 |
| 4 — modules 3, 4, 6, 7 | 68 | 68 | 0 | 0 | 0 |
| 5 — all the others | 125 | 122 | 3 | 0 | 0 |
| **all** | **390** | **384** | **4** | **0** | **2** |

| what failed | why | what was done |
|---|---|---|
| «item 8 — a backup is deleted only…», and the two after it in its file did not run | the act expected «مطلوب»; the screen says which box is empty. Reading it showed F18 | the sentence is repaired, and the act reads it |
| «/service-requests prints no Latin name» | another act typed a base-36 stamp, and that minute's held «qayfs» | the stamps that reach a list are digits; the word already typed in this database was written over by hand |
| «choosing a line does not take the page down» | the first company of the list was one another act had registered, with no line of insurance | the act opens a demo company that has lines |
| «a NEW office: the notice, every default row» | it counted twenty-three durations; this module adds six | twenty-nine |

Then the files that had failed were run again on the same database, with the other files this touched, until
each act passed. Running a file a second time on one database found six acts that could pass only once, each
repaired in the act: two cancellations of one customer · a customer with an invoice stands under the demo
tax audit's hold, so the answer about him is «hold» and not «not due» · a customer whose file is already
kept longer has no button · the paper of module 13 was sent without its customer · the choice was read before
its list had come · a stamp of thirteen digits is refused in a free text. **Every act of the 390 has passed**,
the last of them on the tree of this branch's head but for F20, which the fixture suite proves. ⚠️ «items 2 and
4 — whoever left» uses up one blocked customer a run and the demo leaves three: it passed in part 1 and twice after, and a
fourth run on one database says «no blocked customer in the demo».

## Every new route and the screen that reaches it — 2026-12-28

Measured from the source: thirty-six routes stand on this branch that `main` does not have, no route of
`main` is gone, and each of the thirty-six is called by one client function that one screen uses. **Neither
list has a member the other lacks.** `check:unreachable-routes` and `check:unreachable-routes-by-verb` hold it.

| routes | screen | the control |
|---|---|---|
| `GET /office-records/nine` · `/nine/rows` | `/office-records` › «السجلات التسعة» | the tab; a record's row opens its list |
| `GET /office-records/aml` | `/office-records` › the «مكافحة غسل الأموال» | the tab |
| `GET /office-records/kept-longer` | `/office-records` › «عقود محفوظة أطول» | the tab |
| `GET /office-records/documents-without-an-owner` | `/office-records` › «مستندات بلا سجل» | the tab |
| `GET /blocked-records` · `POST …/:customerId/open` · `POST …/:customerId/return` | `/retention-disposal` › blocked files | open with a reason · he came back |
| `GET /backup-deletions` · `POST` · `POST …/:id/decision` | `/office-records` › «حذف نسخة احتياطية» | ask for a deletion · approve or refuse |
| `GET /disposal-batches/due` · `GET …/erased-list` · `POST …/items/:itemId/cancel` | `/retention-disposal` › erasure | name the customers · the list outside the database · cancel within seven days |
| `GET /retention-notices/keeping-consents` | `/retention-disposal` › notices | «extend» lists the consents that allow it |
| `GET /co-brokerage-agreements/papers/unattached` | `/co-brokerage` › «أوراق غير مربوطة» | the list and its attach button |
| `GET /dpia-assessments` · `POST` · `GET …/:id` · `PATCH …/:id` · `GET …/official-form` · `POST …/complete` · `POST …/signatures` · `GET …/sheet` | `/dpia-assessments` and `/dpia-assessments/:id` | new · save a section · close for signature · sign · print |
| `POST /incidents/:id/discovery` · `/serious-harm` · `/notices` | `/incidents` | the hour of discovery · the harm · each notice |
| `GET /dsr/:id/handling` · `GET …/copy` · `POST …/consents/:consentId/withdraw` | `/dsr` › «افتح الطلب» | prepare and download the copy · withdraw a consent |
| `GET /office-data-exports` · `POST` · `GET …/parts/:partId` · `PATCH …/settings` | `/settings/office-copy` | ask · download a part · format and period |
| `POST /employees/:id/fitness/entry-papers` | `/employees/:id` › fitness | add a paper to a saved record |
| `GET /audit-trail/entries/:id` | `/audit-trail` | a row's details |

Routes that changed and kept their address: `POST /disposal-batches` and its approvals, `POST …/certificate`
(only after the erasure), `POST /dsr/:id/fulfil` and `/reject` (a reason), `POST /leads` (no typed consent
version), `PATCH /ropa-entries/:id` and `PATCH /bcp-dr-plans/:id` (they had no button and have one now).

## What was NOT built, and why — 2026-12-28

- **A place for the list of erased customers outside the database** — waits for the hosting decision.
- **Bank account statements (record 8) and a serial number for receipts, remittances, commissions and refunds (record 7; the invoice has one since module 7)** — neither
  is in the system (measured 2026-12-28); the screen says so beside the record.
- **Sending the notices of a breach** — the system records that they were given, how and in what words.
- **An outside data-protection officer signing an impact assessment** — he has no account (module 16).
- **Correcting a closed impact assessment** — its text is what was signed; a new one is written.
- **Deleting a backup** — the office manager's approval is recorded; the deletion happens where the backups are.
