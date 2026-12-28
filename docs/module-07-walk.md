# Module 7 — issuance and the invoice: what the coordinator walks (2026-12-28)

**Built 2026-12-28** under the insurance contracts law 11/2026 art. 2, 6, 7 and 8, the owner's
rulings «قرارات ٩ تشرين الأول» 1–7 and 11, and owner decisions 126, 175, 198, 205, 219, 221, 225,
226, 236 and 237, with the owner's two lists of the third walk. Every row below is `open` or
`ready for the walk` (decision 206); nothing closes in this repository.

## Who signs in — 2026-12-28

Demo office A, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.placement` | issues a policy with the contract's content, its three persons and what is missing; enters an endorsement with the new terms |
| `demo.finance` | issues an invoice in parts, records receipts, matches, sends to the insurer, cancels an invoice, enters old debts |
| `demo.manager` | reads the policies and their gaps, the invoices and the boards; cancels an invoice |
| `demo.compliance` | the mandate texts, the durations table, the deadlines board and the self-approval report |
| `demo.dpo` | records that a customer was told of a changed notice another way |
| `demo.sales` | the onboarding wizard, a customer's papers, his disability, his grouped tabs. He holds none of the money codes: `/invoices` refuses him by the permission's name |
| `demo.manager@office-c…` | one person in an office with combined duties: the old-session act |

## What existed before this module — measured 2026-12-28 on `main` = `d9565840`

| # | item | what was there | what was missing |
|---|---|---|---|
| 1 | the invoice's total | premium + tax + fees − commission, and the remittance less the commission | 🔴 gross, in four places: invoice, remittance, insurer accounts, bank reconciliation |
| 2 | invoice number | none — an invoice was known by its id | the series per office, type and year |
| 3 | cancelling an invoice | none | the state, the reason, the code, the page |
| 4 | an invoice's own page | none | `/invoices/[id]` |
| 5 | instalments | one receipt and one remittance record for the whole invoice | the line with its three dates |
| 6 | two-sided movements | none | the table, its refusal of a one-sided row |
| 7 | foreign currency | none on a receipt | currency, rate, day, source |
| 8 | the contract's content | number, dates, premium, a schedule and four free texts | art. 7 as fields, what is missing, the declared reason |
| 9 | the three persons | the customer only | the table and the rules |
| 10 | the terms in force today | the newest schedule, whatever its endorsement's date | today's first, before and after beside them |
| 11 | zero premium, duplicates, end date | accepted, accepted, optional | the three refusals and the similar policy's reason |
| 12 | old debts | none | the act and its place beside new business |
| 13 | a customer's papers | «لا يوجد تخزين لرفع الملفات بعد» and a typed reference | the file itself |

## The completion table (decision 226 item 1) — 2026-12-28

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts
are named by their first words. **M** = `module-7-policy-and-money.live.spec.ts`, **W** =
`module-7-leftovers-and-walk-3.live.spec.ts`.

### Left from module 4 (decision 236)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | the two mandate texts are defaults and the office's to change; the collection text's three working days | `GET /mandate-text` · `POST /mandate-text/versions` | `/consent-text` › «نصّ التفويض» | 3 | `mandate-text.publish` | W «left 1 —» | `ready for the walk` |
| L2 | «يقترب من الانتهاء» is a duration of the office's table | `GET /sla/policies` · `PATCH /sla/policies/:id` | `/sla-policies` | 2 | `sla.policy.read` · `sla.policy.update` | W «left 2 —» | `ready for the walk` |
| L3 | a customer told another way: how, when, by whom | `POST /privacy-notice-deliveries/:noticeId/customers/:customerId/told` | `/privacy-notices` › «إبلاغ العملاء» | 4 | `privacy-notice.notify` | W «left 3 · 4 —» | `ready for the walk` |
| L4 | a notice reaches a customer once | `POST /privacy-notice-deliveries/:noticeId/send` | the same tab | 3 | `privacy-notice.notify` | W «left 3 · 4 —»; two employees at the same moment in `apps/api/test/module-4-mandates.e2e-spec.ts` (no mailbox is connected to a demo office) | `ready for the walk` |
| L5 | a duration for each kind of disability | `PUT /customers/:id/disability` | the customer's file › «الإعاقة» | 4 | `customer.disability.manage` | W «left 5 —» | `ready for the walk` |
| L6 | the full walk of module 4 after its repairs | — | — | — | — | this module's full walk | `ready for the walk` |

### Part 1 — the invoice

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | gross, never net | `POST /invoices` · `POST /invoices/:id/remittance` · `GET /insurer-accounting/payables` · `GET /reconciliation-exceptions` | `/invoices` › «+ فاتورة جديدة» (finance), the opportunity's page › «المالية» for whoever opens it, `/insurer-accounting`, `/bank-reconciliation` | 3 | `invoice.create` · `remittance.record` | M «items 1 · 3 · 4 · 5 · 6 —», «items 5 · 7 · 8 —» | `ready for the walk` |
| 2 | old invoices recomputed, their old figures kept, those with money listed | the migration; `GET /invoices?correctedWithMoney=` | `/invoices` › the note and its filter | 2 | `client-accounting.read` | the api test: a database built from nothing has no old invoice | `ready for the walk` |
| 3 | the commission prints only where the switch is on, and is never deducted | `GET /invoices/:id/document` | `/invoices/[id]` › download | 4 | `client-accounting.read` | M «items 1 · 3 · 4 · 5 · 6 —» | `ready for the walk` |
| 4 | the invoice's number; cancelling keeps it | `POST /invoices` · `POST /invoices/:id/cancellation` | `/invoices` › «+ فاتورة جديدة»; `/invoices/[id]` | 4 | `invoice.create` · `invoice.cancel` | M «item 4 —» | `ready for the walk` |

### Part 2 — instalments

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 5 | the line is the instalment, with its three dates | `POST /invoices/:id/receipt` · `…/reconcile` · `…/remittance` | `/invoices`, `/invoices/[id]` | 3 | `receipt.record` · `remittance.record` | M «items 5 · 7 · 8 —» | `ready for the walk` |
| 6 | the parts come to the invoice to the fils; compulsory motor in parts takes a reason | `POST /invoices` · `GET /invoices/policies-to-invoice` | `/invoices` › «+ فاتورة جديدة» | 3 | `invoice.create` | M «items 1 · 3 · 4 · 5 · 6 —» | `ready for the walk` |
| 7 | every movement has two sides | `GET /invoices/:id` | `/invoices/[id]` › the movements | 4 | `client-accounting.read` | M «items 5 · 7 · 8 —»; the database's refusal in the api test | `ready for the walk` |
| 8 | a payment in another currency | `POST /invoices/:id/receipt` | the receipt panel | 4 | `receipt.record` | M «items 5 · 7 · 8 —» | `ready for the walk` |

### Part 3 — the policy

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 9 | art. 7 as fields; what is missing is listed and declared; the end date is required | `POST /policies/:id/issuance/check` · `POST /policies/:id/issuance` | the policy's page › «تسجيل الإصدار» | 4 | `policy.issue` | M «items 9 · 10 · 14 —» | `ready for the walk` |
| 10 | three persons, none filled from another; a life beneficiary by an endorsement with the notice | `POST /policies/:id/issuance` · `POST /policies/:id/endorsements` | the same panel; the policy's page › «الملحقات» › the endorsement panel | 4 | `policy.issue` · `endorsement.create` | M «items 9 · 10 · 14 —»; the life notice in the api test | `ready for the walk` |
| 11 | the terms in force today and what they were | `GET /policies/:id` · `POST /endorsements/:id/apply` | the policy's page › «المعلومات الأساسية» | 4 | `policy.read` · `endorsement.apply` | M «item 11 —» | `ready for the walk` |
| 12 | zero premium refused | `POST /policies/:id/issuance` · `POST /quotations` | the issuance panel; the quotation panel | 4 | `policy.issue` · `quotation.capture` | M «item 12 —» | `ready for the walk` |
| 13 | an exact copy refused, a similar one with a reason | `POST /policies/:id/issuance/check` | the issuance panel | 4 | `policy.issue` | M «item 13 —» | `ready for the walk` |
| 14 | the issued side is chosen from the quotation's lists; the cover note linked | `GET /policies/:id/issuance-lists` | the issuance panel; the policy's page › «محتوى العقد وأشخاصه» | 4 | `policy.issue` | M «items 9 · 10 · 14 —» | `ready for the walk` |
| 15 | who placed the policy is required; old rows listed | `GET /policies?gap=` | `/policies` | 2 | `policy.read` | M «item 15 —» | `ready for the walk` |
| 16 | opening balance | `POST /opening-balances` | `/invoices` › «رصيد افتتاحي»; `/client-accounting` | 3 | `opening-balance.record` | M «item 16 —» | `ready for the walk` |
| 17 | no raw identifier on a screen | `GET /sla-dashboard/timers` · `GET /internal-controls/self-approval-audit` | `/sla-dashboard`, `/internal-controls` | 2 | `sla.policy.read` · `internal-controls.view` | M «item 17 —» | `ready for the walk` |

### The third walk, both lists

| row | what was done | live act | state |
|---|---|---|---|
| 1-1 🔴 | one shared panel asks for the password (and the code) and the act goes on; a missing permission is read from the answer's CODE in every place that read 403 | W «walk 3 row 1 · decision 237 —» | `ready for the walk` |
| 1-2 🔴 | the system account is on no list, picker or count, and the api and the database refuse the acts on it | W «walk 3 rows 2 · 3 —» | `ready for the walk` |
| 1-3 🔴 | every brokerage office has one, a re-run gives it; the provider and an insurance company raise no error | the same act | `ready for the walk` |
| 1-4 | the decision asks how the money goes, and for a mandate only through the office | W «walk 3 row 4 —» | `ready for the walk` |
| 1-5, 1-8 | no React warning from `PickList` or from folding the side menu | `test/react-warnings.test.tsx` (a development build; a live run is a production build and prints none) | `ready for the walk` |
| 1-6 | `/planning-export` says what to do before the button is pressed | W «walk 3 row 1 · decision 237 —» | `ready for the walk` |
| 1-7 | nineteen tabs in five groups; the identity first | W «walk 3 row 7 —» | `ready for the walk` |
| 2-1 🔴 | papers are uploaded, everywhere a storage reference was asked for | W «walk 3-2 row 1 —» | `ready for the walk` |
| 2-2 🔴 | the query leaves the address before it is logged, on every route | W «walk 3-2 row 2 · decision 237 —» | `ready for the walk` |
| 2-3 to 2-6 | the wizard's step is checked, an empty box says so, the sentence leaves, two cards | W «walk 3-2 rows 3 · 4 · 5 · 6 —» | `ready for the walk` |
| 2-7 | a refusal in a long panel comes into view and takes the focus | `walk-3-part-2.spec.ts` «row 7 —» | `ready for the walk` |

### The four situations (decision 237)

| situation | live act | state |
|---|---|---|
| an old session | W «walk 3 row 1 · decision 237 —» waits past the limit | `ready for the walk` |
| an office registered today | W «decision 237 — an office registered today —» | `ready for the walk` |
| combined duties, one person | the old-session act is office C's one person; `office-c-one-account.live.spec.ts` | `ready for the walk` |
| the api's log | W «walk 3-2 row 2 · decision 237 —» | `ready for the walk` |

## Routes and buttons (decision 226 item 2) — 2026-12-28

Every route this module adds is reached by a control on a screen; `unreachable-routes` names none of
them and both its budgets are unchanged. The differences between the two sets, each with its reason:

| route | why it has no button of its own |
|---|---|
| `POST /papers` | the file box of every form that takes a paper sends it the moment a file is chosen; the act then names it |
| `DELETE /papers/:id` | choosing another file, or removing its row, removes the one that was not saved |
| `POST /policies/:id/issuance/check` | the first press of the issuance panel's own button; the second press issues |
| `GET /policies/:id/issuance-lists` | read when the issuance or the endorsement panel opens |
| `GET /customers/:id/documents/:documentId/content` | the open button on each paper of the customer's file |
| `GET /invoices/:id/document` | the download on `/invoices/[id]` |
| `GET /invoices/policies-to-invoice` | read when `/invoices` opens for a holder of `invoice.create`; the list inside «+ فاتورة جديدة» |

Routes that existed before this module and still have no caller (measured 2026-12-28, unchanged by
it): ten routes on six controllers and four client helpers nothing calls (`/pi-policy/current`,
`/employee-performance/*/latest`, `/insurer-performance/*/latest`, `/screening/providers/config`).

## What the live acts and the pictures found — 2026-12-28

Every api test and every fixture was green when these were met. Each is repaired, with a test.

| found by | what | what was done |
|---|---|---|
| live act, items 1–6 | 🔴 the finance role is the only one that issues invoices, and no screen let it: the form stood in the opportunity's page, which it may not open. The same on `main` before this module | the act begins in `/invoices` |
| live act, items 9–14 | 🔴 a placed policy opened from the policies list could not be issued from its page, and where the button existed it was shown by `policy.create` while the route asks `policy.issue` | the button is on the policy's page, by the route's own code |
| live act, item 11 | the policy's page showed the terms and led nowhere to change them | a link to its endorsements |
| live act, item 16 | an old debt that names no insurer offered to send its money to one | not offered |
| picture, 390 | the issuance form was wider than a phone: its coverage row did not narrow, and every form section in a side panel asked for twelve columns of a form that has one | both; the second is in the shared form, so every panel is mended |
| picture, 390 | the live acts' own «no sideways scroll» looked at the page and not inside the panel | the picture step now measures the panel |
| picture, 1440 | a money column's heading stood at the other edge from its figures, on eleven tables | the shared table |
| picture | an old debt read «صدرت الفاتورة», though no invoice was issued for it | «لم يُقبَض بعد» |
| picture | the act of the invoice and receipt forms was a quiet button; limits were written 80000.000 | the main button; 80,000.000 |
| test | a list of waiting policies that failed to load would have said that none waits | it says it could not be loaded, with a way to ask again |

## What two independent reviews of the finished code found — 2026-12-28

Every run was green when these were found. Each is repaired, with a test that fails without it.

| what | what was done |
|---|---|
| 🔴 an old invoice corrected to 1,000 with 880 received could be sent to the insurer as the whole 1,000 | refused until the instalment is collected in full; a migration opens such an invoice for the 120 left |
| 🔴 a customer's identity card, once filed, was served by the general document register to anyone with `document.read` | a category of its own, served by the customer's file only |
| 🔴 an act waiting for the password was still waiting after its owner signed out, and would have been sent as the next person | it is dropped at sign-out |
| 🔴 an increase of the cover was undone by a later-dated endorsement that said nothing of the cover | the new terms are carried into the ones after it, up to the first that states its own |
| the performance page counted a part-paid invoice as wholly unpaid | it reads what is left on each instalment, and equals the receivables report |
| the insurer's statement was not compared with an old debt that names him | compared |
| an invoice in fourteen monthly parts or more was refused, though twenty-four are allowed | a year is counted from the part before |
| a large premium raised one monitoring alert for each part paid | one for the invoice |
| a form could be saved while its file was still being uploaded, and the file was left out without a word | the form waits and says so; after a failure the employee chooses the file again or goes on without it |
| a paper chosen in the second row could land in the first | each row keeps its own |
| the company's approval could be recorded without saying how the money reaches the customer | refused |

**Found and left, because it belongs to module 8:** only the finance role holds
`refund.disburse`, and the button that pays a refund is on the opportunity's page, which finance may
not open. So with the seeded roles nobody can pay a refund on a screen; the branch manager can
approve one. The same on `main` before this module, and recorded for module 8.

## The full live walk — 2026-12-28

Two databases built from nothing, half the acts on each, one worker each, on the branch with
module 16 merged into it (`51200e3c`):

| acts | passed | failed | skipped | not run |
|---|---|---|---|---|
| 359 | 359 | 0 | 0 | 0 |

After it only the tests and one line of the api's log changed. The two files that read that log were
run again on the api with that line: 15 of 15.

**The walk before it**, on the same work without module 16 (`9dcff2cf`): 328 acts, 322 passed,
4 failed, 0 skipped, 2 not run. The four:

| act | what it was |
|---|---|
| 🔴 an empty office registration returned to the step of the licence paper, not to the first empty box | a defect of this module: a paper marks itself and overruled the browser. Repaired in `FormWizard`, with a test that fails without it |
| the drop-downs at 390 | the act did not open the customer file's new group of tabs |
| the mandates list | the act looked for the button by its old words |
| the claims employee's mandate | two customers have the same name, and the act chose by name |

The first try of one half did not start: an older web server of my own still held its port. It was
stopped and the half was built again from nothing.

**What GitHub's checks found after the merge with module 16, and no local run had:**

- 🔴 A customer's name reached the api's log when the database refused a row and quoted it. The log's
  cut counted the arguments of the line, and Nest passes an empty one beside the error. The same on
  `main`. Repaired; `no-personal-data-in-the-log.e2e-spec.ts` is what refused it.
- Four of module 16's screen tests did not follow two rules of this module: a list box left empty
  says «اختر … من القائمة.», and a refusal is known by its code. The tests were corrected.
- Two tests passed or failed by the clock: one read a box before its refusal had arrived, and
  «two employees at once» shared a test server that the first request to end closed on the others
  (174 of 3,600 requests measured; none now).

## What was NOT built, and why — 2026-12-28

| what | why |
|---|---|
| the certificate in the shape of the compulsory one | the owner is waiting for its form |
| any computation of the commission | locked until module 9 (decision 225); this module only stops subtracting it |
| editing the commission rates table | decision 205 ruling 3: read only, its editing recorded in the module's paper |
| a payment to the insurer or a refund in another currency | question 9: the brief names the movement's currency, and only the customer's payment has one today |
| a share for each beneficiary | question 17 |
| settling the difference of an old net invoice that has money on it | the brief: listed, not closed by itself |
| a nightly removal of papers uploaded and never saved | question 29 |

## Screens and states — 2026-12-28

Loading, empty with its next step, error in Arabic, refused with the permission's name, a very long
name and two hundred rows, at 1440 and 390: `apps/web/e2e/module-7-invoice.spec.ts`,
`module-7-instalments.spec.ts`, `module-7-policy.spec.ts`, `papers.spec.ts`, `step-up.spec.ts`,
`walk-3-part-1.spec.ts` and `walk-3-part-2.spec.ts`. Pictures at both widths are in
`docs/screens/module-07/`, written only under `MODULE_07_PICTURES=1`.

## Questions

`docs/questions-for-owner-module-07.md` — thirty-nine, each with the default that is built.
