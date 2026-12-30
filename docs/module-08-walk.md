# Module 8 — collection, remittance and the trust account: what the coordinator walks (2026-12-30)

**Built 2026-12-30** under CBJ Instructions 9/2026 art. 15/ح، ي، ك, 16/ي/٨, 17/أ/٧–٨ and 19/أ/٣، ج, the
owner's rulings «قرارات ٩ تشرين الأول» 4, 6, 7, 8, 11 and 12, and owner decisions 126, 211, 225, 226, 237,
240, 241 and 242 (its second point). Every row below is `open` or `ready for the walk` (decision 206);
nothing closes in this repository.

## Who signs in — 2026-12-30

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.finance` | the trust account and its papers, cheques, what is unpaid, what goes to the insurers, refunds, claim money, the means of payment and the eleven kinds; asks to close a debt |
| `demo.manager` | reads the trust account and the reports; approves the closing of a debt that finance asked for; the nine records |
| `demo.placement` | issues with the beneficiaries' shares; raises and applies the endorsement a refund comes from |
| `demo.claims` | records the company's decision, and that its money passes through the office |
| `demo.compliance` | opens the picture of an identity card, with a reason |
| `demo.sales` | holds none of the money codes: each of the five screens names the permission it needs |
| `demo.manager@office-c…` | one person in an office with combined duties, and the old-session act |

⚠️ **Two figures are entered first.** The seven working days to an insurer and the three to a customer
are rows of the legal-values register, and nobody has entered them. The provider enters them on
`/legal-values`; until then the screens say so and show no last day. The live acts enter them on the walk
database only.

## What existed before this module — measured 2026-12-28 on `main` = `ebed6f3c`

| # | item | what was there | what was missing |
|---|---|---|---|
| L1 | tax and fees | collected, and left in the trust account under nobody's name | 🔴 they go to the insurer, per instalment |
| L2 | the day of a transfer | the moment the button was pressed | the real day and the bank's reference |
| 1 | trust account | a word on the movements | the account, its ledger by customer and insurer, its balance |
| 2 | paid straight to the insurer | none | the fact, with its paper |
| 3 | means of payment | five words on a list | ten, each asking for what it needs, switched off by the office |
| 4 | serial numbers | the invoice's only | receipts and payments, per type |
| 5, 6 | cheques | a word on a receipt that counted as money | the cheque, its states, its alerts |
| 7 | the seven working days | a row of the register that nothing read | the last day of each instalment |
| 9 | telling the insurer of an unpaid premium | none | the record, its day and its paper |
| 10 | the two declared acts | their code names only | the windows and the table of eleven kinds |
| 11 | paying a refund | a button on a page finance may not open | finance's own screen; the insurer's credit; the kept balance |
| 12 | claim money | which way it goes, and nothing after | received, held, handed over in three working days with proof |
| 13, 14 | differences | the insurer's statement only | the bank's own statement, matched gross to gross; a closing with a reason |
| 15 | a debt nobody will collect | none | the reason, the second person, its own line in the reports |
| 16 | records 7 and 8 of `/office-records` | «waits for module 8» | the counts |

## The completion table (decision 226 item 1) — 2026-12-30

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are
named by their first words. **M** = `module-8-money.live.spec.ts`, **L** =
`module-8-leftovers.live.spec.ts`.

### Left from module 7 (decision 241)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | premium + tax + fees go to the insurer, to the fils | `POST /invoices` · `POST /insurer-transfers` | `/invoices` › «+ فاتورة جديدة»; `/insurer-transfers` | 3 | `invoice.create` · `remittance.record` | M «left 1 · items 3 · 4 —», «left 1 · 2 · items 7 · 8 —» | `ready for the walk` |
| L2 | the real day of the transfer and its reference | `POST /invoices/:id/remittance` · `POST /insurer-transfers` | the transfer's form | 3 | `remittance.record` | M «left 1 · 2 · items 7 · 8 —» | `ready for the walk` |
| L3 | a share for each beneficiary: all or none, a hundred in all | `POST /policies/:id/issuance` · `POST /policies/:id/endorsements` | the issuance panel; the endorsement panel; the policy's page | 4 | `policy.issue` · `endorsement.create` | L «left 3 —» | `ready for the walk` |
| L4 | a paper not saved yet: the mark, the question, the bell, the seven days | `POST /papers` · `GET /papers/unsaved` | every form with a file box; the bell | 2 | each form's own | L «left 4 —»; the seven days in `apps/api/test/module-8-unsaved-papers.e2e-spec.ts` | `ready for the walk` |
| L5 | the picture of an identity card asks what the full number asks | `POST /customers/:id/documents/:documentId/reveal` · `…/kind` | the customer's file › «المستندات» | 4 | `customer.national-id.reveal` | L «left 5 —» | `ready for the walk` |
| L6 | the choice above its description | — | `/customers/new`, and every card of that shape | 2 | `customer.create` | L «left 6 —» | `ready for the walk` |
| L7 | the ten routes and four helpers nothing called | the table below | — | — | — | L «left 7 —» for the one that got a screen | `ready for the walk` |
| L8 | `main`'s checks after module 7's merge | — | the table below | — | — | — | `ready for the walk` |

### Part 1 — the money that is not the office's

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the account, its IBAN's last four, the ledger by customer and insurer | `GET /trust-account` · `POST /trust-account/accounts` · `GET /trust-account/ledger` · `POST /trust-account/other-movements` | `/trust-account` | 1 | `trust-account.read` · `trust-account.manage` | M «item 1 —»; after every kind of movement in `apps/api/test/module-8-trust-account.e2e-spec.ts` | `ready for the walk` |
| 2 | paid straight to the insurer | `POST /unpaid-premiums/:instalmentId/direct-payment` | `/invoices/[id]`; `/unpaid-premiums` | 3 | `receipt.record` | M «item 2 —» | `ready for the walk` |
| 3 | ten means, each asking for what it needs; the office switches off | `GET /money-settings/payment-means` · `PUT …/:code` | `/settings/money`; every receipt | 2 | `money-settings.manage` | M «left 1 · items 3 · 4 —», «item 3 —» | `ready for the walk` |
| 4 | receipts and payments numbered with no gap, per type | `GET /trust-account/vouchers` | `/trust-account` › «السندات» | 2 | `trust-account.read` | M «left 1 · items 3 · 4 —», «item 1 —» | `ready for the walk` |

### Part 2 — cheques

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 5 | the cheque, its states, its picture; money only when collected | `POST /cheques` · `POST /cheques/:id/steps` | `/cheques` | 1 | `cheque.record` | M «items 5 · 6 —» | `ready for the walk` |
| 6 | cheques due; the alert before the day and on it | `GET /cheques?state=due` · `GET /notifications` | `/cheques` › «المستحقة»; the finance home | 1 | `cheque.record` | M «items 5 · 6 —», «the finance home —» | `ready for the walk` |

### Part 3 — remittance

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 7 | seven working days from collecting THAT instalment | `GET /insurer-transfers/instalments-to-remit` | `/insurer-transfers` | 1 | `remittance.record` | M «left 1 · 2 · items 7 · 8 —» | `ready for the walk` |
| 8 | one transfer, several instalments, named | `POST /insurer-transfers` | `/insurer-transfers` | 2 | `remittance.record` | the same | `ready for the walk` |
| 9 | the insurer is told of an unpaid premium | `POST /unpaid-premiums/:instalmentId/insurer-notices` | `/unpaid-premiums` | 2 | `receipt.record` | M «item 9 —» | `ready for the walk` |
| 10 | the two declared windows, the lawful way first; the eleven kinds | `POST /unpaid-premiums/:instalmentId/carrying` · `POST /invoices/:id/receipt` · `GET /money-settings/declarations/:kind` · `/money-settings/barred-kinds` | `/unpaid-premiums`; the receipt; `/settings/money` | 2 | the two declared-act codes · `money-settings.manage` | M both «item 10 —» | `ready for the walk` |

### Part 4 — going back out

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 11 | the insurer's credit, the payment, the balance kept | `POST /refunds/:id/insurer-credit` · `…/disburse` · `…/keeping` · `…/balance-uses` | `/refunds` | 1 | `refund.disburse` | M «item 11 —»; keeping and using in `apps/api/test/module-8-refunds-and-claims.e2e-spec.ts` | `ready for the walk` |
| 12 | claim money: which way, received, handed over with proof | `POST /claim-money/:claimId/{direct,receipt,hand-over}` | `/refunds` › «مال المطالبات» | 2 | `claim-money.record` | M «item 12 —» | `ready for the walk` |
| 13 | every difference shown and closed by a person with a reason | `GET /money-differences` · `POST /money-differences/:id/closing` | `/trust-account` › «الفروق» | 2 | `reconciliation-exception.resolve` | M «items 13 · 14 —» | `ready for the walk` |
| 14 | the bank's statement read and matched, gross to gross | `POST /trust-account/accounts/:id/statements` · `POST /trust-account/statements/:id/matching` · `…/statement-lines/:id/match` | `/trust-account` › «كشوف البنك»; `/trust-account/statements/[id]` | 3 | `trust-account.manage` | M «items 13 · 14 —» | `ready for the walk` |
| 15 | a debt closed uncollected, by two people | `POST /unpaid-premiums/:instalmentId/closures` · `POST /unpaid-premiums/closures/:id/decision` | `/unpaid-premiums`; `/financial-report` | 2 | `uncollected-debt.close.request` · `uncollected-debt.close.approve` | M «item 15 —»; the clock of the customer's file, both sides, in `apps/api/test/module-8-unpaid-premiums.e2e-spec.ts` | `ready for the walk` |
| 16 | records 7 and 8 of the nine | `GET /office-records/nine` | `/office-records` | 1 | `retention-schedule.read` | M «item 16 —» | `ready for the walk` |

### The four situations (decision 237)

| situation | live act | state |
|---|---|---|
| an old session | L «decision 237 — an old session pays a refund —»: the password is asked again at the APPROVAL of a refund, which is where the money is committed; paying what was approved goes on | `ready for the walk` |
| an office registered today | L «decision 237 — an office registered today —» | `ready for the walk` |
| combined duties, one person | the same act: its one person closes a debt alone, and the act is written down | `ready for the walk` |
| the api's log | L «decision 237 — the api’s log —» | `ready for the walk` |

## Routes and buttons (decision 226 item 2) — 2026-12-30

Every route this module adds is reached by a control on a screen; `unreachable-routes` names none of
them. The ones with no button of their own:

| route | why |
|---|---|
| `GET /papers/unsaved` | read when a form is opened from the bell |
| `POST /trust-account/statements/preview` | sent when the bank's file is chosen, before it is saved |
| `GET /trust-account/ledger/party` | read when a row of the ledger is pressed |
| `GET /cheques/instalments` · `GET /refunds/:id/instalments` | the lists inside the cheque's form and the balance's |
| `GET /money-settings/declarations/:kind` | read when a declared window opens |

**The old routes nothing called (left 7).** The budget of `unreachable-routes` fell to the three of
module 19.

| route | what was done | why |
|---|---|---|
| `GET /legal-values/:code/history` | 🟢 a screen: `/office-legal-values`, a press on the row | what a figure was before is what an inspector asks for |
| `GET /client-decisions/:id` · `GET /feedback/:id` · `GET /cross-border-transfers/:id` · `GET /insurer-masters/:id` | removed | the list on the screen already carries every field of the row |
| `GET /employee-performance/:employeeId/latest` · `GET /insurer-performance/:insurerId/latest`, with their two helpers | removed | the screen reads the whole list, the newest first |
| `GET /pi-policy/current`, with its helper | removed | the compliance page picks the one in force from the list it reads |
| `GET /screening/providers/config`, with its helper | removed | `/screening-health` says the same and more |
| `GET /sla/timers/:id/status` | removed | the board's row carries it |
| `POST /sla/holidays/occasion` | removed | its button had left the screen: it wrote an Eid under its English name. The office enters it with its own Arabic name and its days |
| `GET` and `POST /insurer-masters/:id/form-templates`, `…/current` | left | the insurance company's side, module 19 |

## `main`'s checks after the merge of module 7 (left 8) — 2026-12-28

`main` = `ebed6f3c`, all of them successful: docker (web) · frontend · docker (api) · backend · analyze
(javascript-typescript). «CodeQL», the sixth, is reported on the pull request only, and was green there.
One test of the frontend job passed on its second try: `e2e/every-route-both-themes.spec.ts` line 580,
light, `/portfolio-analysis`, which did not draw its frame in time.

## What the live acts and the pictures found — 2026-12-30

Every api test and every fixture was green when these were met. Each is repaired, with a test.

| found by | what | what was done |
|---|---|---|
| live act, items 5 · 6 | 🔴 the picture of a cheque could not be uploaded at all: the form's address held an upper-case word, the api refuses that shape, and the paper was refused with it | the address is `record=in`; `form-address-of-a-paper.test.ts` puts every form's address to the api's own rule |
| live act, items 13 · 14 | 🔴 the bank's file, once chosen, said «[object Object]» where the number of its lines belongs | the screen counts the lines the api sends; a test of the screen, and the act reads the sentence |
| the api's own answers put to the web's types | 🔴 the list of numbered papers had no word for what a paper is for: the web read it as a kind of movement, another list | each paper has its word, with the way a surplus went; `money-words.test.ts` compares the web's words with the schema |
| live act, decision 237 | 🔴 the reason of a refund stood on finance's screen as a stored code («premium_reduction») | the api's four reasons have their words, compared with its list by a test |
| live act over every list in every state | 🔴 where one person did both halves of an act, the role that allowed it was shown by its generated machine name when the office had made the role itself. ⚠️ Older than this module, on every record that shows such an act | the act keeps the name the office gave the role; acts written before it keep the old word |
| the whole suite of screens | the rows of the bell on the home page had lost the name the acts and tests know them by | the first row of a kind keeps it |

## What two independent reviews found — 2026-12-30

Two readers who had not written the code read it, one the api and one the screens. Every test was
green. Each finding is repaired and has a test (`apps/api/test/module-8-reviewed.e2e-spec.ts`,
`apps/web/e2e/module-8-reviewed.spec.ts`, `papers.spec.ts`), or is named below as not built.

| where | what | what was done |
|---|---|---|
| api, item 11 | 🔴 a refund paid on the office's figure, whose insurer then gave back more, stayed closed and the rest was owed to nobody | it opens again for the rest, and the rest waits for its approval |
| api, item 15 | 🔴 what a customer had paid of a debt that was then closed never went to the insurer, and the day home did not count it | it is listed, counted and sent, premium first, and no more than he paid |
| api, item 2 | 🔴 an invoice paid straight to the insurer, or with a cheque in hand, could be cancelled | refused |
| api, item 5 | a cheque the office wrote was «cashed» with no payment behind it | cashed only for a recorded payment, or voided with a reason |
| api, item 13 | the list of what is owed to insurers was cut before it was summed | counted before its limit |
| api, items 1 · 11 | the same statement, use of a balance or other movement could go in twice | kept once, or asked about |
| api, items 10 · 11 | a balance could pay a premium of an art. 16/ي/٨ kind with no declaration | it asks as a receipt does |
| screens, left 4 | 🔴 the bell opened the first page of a list, so a paper left on a record of another page had no form to go back to | the list is asked for that one record; one that no longer waits is said |
| screens, left 4 | 🔴 once the paper was used the form closed with it | the form stays |
| screens, left 4 | six more file boxes of older modules had no address, so their papers could not be offered back | each has one, and the box asks for it as a required part |
| screens, left 4 | after a save with a paper, «back» had to be pressed twice | one press, one screen |
| screens, left 5 | an identity card filed as «another paper» stayed open to everybody | its kind is corrected; taking a paper OUT of the identity kinds needs the code that shows the number |
| screens, items 7–12 | what was typed for one instalment or insurer stood on the next one opened | each form starts empty |
| screens, item 10 | the declaration of one receipt stayed on for the next | one declaration, one act |
| screens, items 3 · 12 | an insurer's post-dated cheque was offered as money received | not offered, and the day is the day of collection |
| screens, every tick box a form requires | a box left unticked was refused with a sentence above the form and no mark on it | the sentence is under the box, which takes the focus |

## What the pictures and the acts of the older modules found — 2026-12-30

Eighty-eight pictures were looked at one by one, and the older modules' live acts were run on this code.

| found by | what | what was done |
|---|---|---|
| a picture, item 14 | 🔴 a line of the bank's statement was drawn with its raw slot: «دخل {المبلغ} في …» | the sentence says the day and the figure stands beside it; `sentence-slots-are-filled.test.ts` reads every sentence of the whole system for a slot nobody fills |
| a picture, item 15 | 🔴 the total of the debts closed uncollected was the office's, and the number under it followed the search: «72.250، عددها 0» | the three figures above the list are the office's, whatever is searched |
| a picture, items 11 · 15 | the box for the reason of an act done by one person was drawn in another typeface, on every screen that has it | it is the shared box now |
| a picture, left 5 | the sentence about an identity picture ran on from the paper's kind | it stands on its own line |
| a picture, left 1 | on the invoices' list a figure was cut in two («JOD 0.0» over «00»). ⚠️ Older than this module | a figure keeps one line, and the list no longer slides sideways at 1440 or 1280 |
| module 11's live act on durations | 🔴 a duration typed while the list was being read again was lost when it was the figure of before. ⚠️ Older than this module | the box gives up what was typed only after the list was read |

## The full live walk — 2026-12-30

Four hundred and forty acts, each run once, on two databases built from nothing with the demo data. No
act uses a made-up answer (`page.route`).

| part | acts | passed | failed | skipped | not run |
|---|---|---|---|---|---|
| from the first file to module 16 | 238 | 227 | 2 | 0 | 9 |
| modules 18 and 19 | 53 | 51 | 1 | 1 | 0 |
| module 3 to the end of the list, module 8 among them | 149 | 148 | 1 | 0 | 0 |
| **the whole** | **440** | **426** | **4** | **1** | **9** |

| what failed | why | what was done |
|---|---|---|
| module 11 — a duration's minimum | 🔴 a defect of the screen: a figure typed while the list was read again was lost | repaired, with a test |
| module 12 — item 1, an amendment (the nine that did not run follow this one and the one above) | the act chose a policy that has not started yet | it chooses one in force |
| module 18 — «7a», the declared acts | the act took the office's own name of a role for a stored code | it follows module 8, which keeps that name |
| a registered office's durations | the act counted 31; module 8 added two | it counts 33 |

Then a third database was built from nothing on the repaired code, and those four files and all of module
8's acts were run on it: 45 passed and one failed. That one had not been reached before: the operations
that need two people were eighteen and are nineteen since module 8. Repaired, its file passed, 5 of 5. So
every act that failed or did not run in the full walk has passed since.

- **Skipped, one:** module 18, «a copy of the office's data whose period ended». A database built today
  holds no copy that old, and the act says so.
- ⚠️ The act «an old session pays a refund» pays the one refund the demo leaves in office C, so it passes
  once on a database and not a second time.

## What was NOT built, and why — 2026-12-30

| what | why |
|---|---|
| a printed receipt or payment voucher | question 10: each is numbered and listed; the paper waits for its form |
| reading a PDF statement of the bank | question 11: it is kept, and its lines are typed |
| any computation of the commission | locked until module 9 (decision 225); a test says its base is the premium alone |
| the declared window of art. 16/ي/٧ (pay from both sides) | the brief leaves it to module 9 |
| cheques in another currency | question 16 |
| the insurer's own forms | question 31: module 19 |
| a claim's money in two parts | question 32: one claim takes one payment |
| a cheque of the office that bounces after its payment was recorded | the payment stands as recorded; the office records the difference by hand (item 13) |

## Screens and states — 2026-12-30

Loading, empty with its next step, error in Arabic, refused with the permission's name, a very long name
and two hundred rows, at 1440 and 390: `apps/web/e2e/module-8-money.spec.ts`,
`module-8-insurer-transfers.spec.ts`, `module-8-unsaved-paper.spec.ts` and `module-8-reviewed.spec.ts`. Pictures at both widths are in
`docs/screens/module-08/`, written only under `MODULE_08_PICTURES=1`.

## Questions

`docs/questions-for-owner-module-08.md` — thirty-three, each with the default that is built.
