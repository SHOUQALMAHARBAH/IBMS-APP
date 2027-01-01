# Module 17 — what the customer receives: what the coordinator walks (2026-12-31)

**Built 2026-12-31** under CBJ Instructions 9/2026, Instructions 12/2018 art. 7, the owner's rulings of 9 October
(nos. 40 and 44), and owner decisions 104, 125, 156, 237, 238, 240, 241, 242, 244 and 247. Every row below is `open`
or `ready for the walk` (decision 206); nothing closes in this repository.

## Who signs in — 2026-12-31

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.finance` | prepares, sends and hands over statements; records the customer's consent to e-mail; the transfers to companies and what each answered; the list of differences |
| `demo.sales` | prepares and sends statements of his own customers; what they were sent |
| `demo.manager` | the automatic sending (`/customer-statements` is that choice for him); everything customers were sent |
| `demo.placement` | the notices a company began, and his two answers |
| `demo.compliance` | what customers were sent |
| `demo.claims` | holds none of the codes: each screen names the one it needs |
| `demo.approver@demo-insurer-one…` | the company: its transfers, its notices, its second-person setting |
| `demo.underwriter@demo-insurer-one…` | the company's employee without those codes |
| the customer | nobody signs in: the link in his message, and the last four of his own number |

⚠️ **No demo office has a mailbox, so nothing leaves.** The screen says it was not sent and shows the link the message
would have carried, on a demo only (`ENABLE_DEV_RESET_TOKEN`, refused in production). Open it on a phone or in a
private window: whoever is signed in to the office cannot use it up.

## What existed before this module — measured 2026-12-30 on `main` = `0657fb7c`

| # | item | what was there | what was missing |
|---|---|---|---|
| L1 | a company's own notice | it could only answer what the office asked, and send a renewal notice | beginning a cancellation or a change itself |
| L2 | the transfer at the company | the company typed its receipts by hand and saw no transfer | the transfer made to it, its confirmation and its difference |
| L3 | a message cut while leaving | only the privacy notice wrote a row before it left | the mandate, the policy's end and the claim decision wrote theirs after: a cut lost it, and a second press sent it again |
| L4 | a company's unsaved paper | the seven days ran for offices | 🔴 no nightly job ran for an insurance company at all: it had no system account |
| L5 | a second person at the company | for pricing | for a change or a cancellation |
| 1 | a customer account | none | a test that keeps it so |
| 2 | a statement of account | none; «كشف حساب» in the system was the BANK's | the statement |
| 3 | language of the papers | Arabic or English per paper | the customer's own language on this one, and no Latin word in the Arabic one |
| 4 | sending | the office's own mailbox, module 4's link and page | the statement's message, handing over by hand, the automatic one with consent |
| 5 | the link | once, expiring, four digits — written inside the mandate's code | one gate both pages use |
| 6 | accessibility | the page was checked by hand; every PDF was untagged | the automatic check, tags, language, title, headings, large type |
| 7 | what was sent | five separate tables, no screen | one list |
| 8 | the other papers | no paper had a title or a language, and column heads were plain cells | repaired, and checked on every run |

## The completion table (decision 226 item 1) — 2026-12-31

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are named by their
first words. **C** = `module-17-customer.live.spec.ts`, **P** = `module-17-company.live.spec.ts`,
**S** = `module-17-standing-checks.live.spec.ts`.

### Left from module 19 (decision 247)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | the company's notice of cancellation or change, and the office's two answers | `POST /company-gate/policies/:id/change-notices` · `GET /rfq-gate/company-notices` · `POST /rfq-gate/company-notices/:id/recording` · `…/decline` | the company: `/company-gate` › «الوثائق» › the policy; the office: `/rfq-gate-replies` › «إشعارات من الشركات», and the policy's page | 3 · 2 | `gate.policy.issue` · `endorsement.create` / `cancellation.create` | P «left 1 —» | `ready for the walk` |
| L2 | the transfer made to the company, confirmed or differing | `GET /company-gate/transfers` · `POST /company-gate/transfers/:id/answer` · `GET /rfq-gate/transfers` | the company: `/company-gate` › «التحويلات»; the office: `/insurer-transfers` › «ما أُرسل إلى الشركات», `/trust-account` › «الفروق» | 2 · 2 | `gate.receivable.record` · `remittance.record` | P «left 2 —»; isolation at the database in `apps/api/test/module-17-transfer-to-insurer.e2e-spec.ts` | `ready for the walk` |
| L3 | a message is never sent twice in silence | every sending to a customer | the question on the statement, the mandate, the policy's end and the claim; `/customer-messages` › «ربما وصلت» | 2 | each sending's own | C «item 7 —»; the cut at both points in `apps/api/test/module-17-statement.e2e-spec.ts` | `ready for the walk` |
| L4 | a company's unsaved paper: the reminder, the bell two days before, the seven days | the nightly sweep; `GET /papers/unsaved` | every form of the company with a file; its bell | 3 | each form's own | P «left 4 —»; the days in `apps/api/test/module-17-company-unsaved-paper.e2e-spec.ts` | `ready for the walk` |
| L5 | a second person for a change or a cancellation, off by default | `GET`/`POST /company-gate/change-mode` · `GET /company-gate/change-drafts` · `POST …/:id/confirmation` · `…/return` · `…/seen` | `/company-gate` › «التسعير والاعتماد» and «تغييرات بانتظار الردّ» | 2 | `gate.pricing-mode.declare` · `gate.policy.issue` | P «left 5 —» | `ready for the walk` |
| L6 | the two acts that used up their only demo row | — | — | — | — | `office-c-one-account.live.spec.ts`: «one person approves a recommendation alone», «one person closes a complaint alone»; each makes its own row | `ready for the walk` |
| L7 | the whole walk, one tree and one database | — | — | — | — | the table at the end | `ready for the walk` |
| L8 | `main`'s checks after part 2's merge | — | the table below | — | — | — | `ready for the walk` |

### Module 17

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | no customer account and no portal | — | — | — | — | C «item 1 —»; every address open without a session, by name, in `apps/api/test/module-17-statement.e2e-spec.ts` | `ready for the walk` |
| 2 | the statement, from the movements, equal to their sum | `POST /customer-statements` · `GET /customer-statements/:id` | `/customer-statements` › «+ كشف حساب جديد»; the customer's file › «كشف حساب» | 2 | `customer-statement.prepare` | C «the full act —», both «item 2 —»; the sums against the ledger in `apps/api/test/module-17-statement.e2e-spec.ts` | `ready for the walk` |
| 3 | in Arabic, in the office's name, with its registration, contacts and complaints path; English by the customer's file | the same | the statement's page and paper | 2 | the same | C «item 3 —» | `ready for the walk` |
| 4 | from the office's own mailbox; by hand until it is connected; the automatic one by choice and consent | `POST /customer-statements/:id/send` · `…/hand-overs` · `GET`/`PUT /customer-statements/schedule` · `POST /customer-statements/customers/:customerId/email-consent` · `…/withdrawal` | the statement's page; `/customer-statements` › «الإرسال التلقائي» | 3 | `customer-statement.prepare` · `customer-statement.schedule.manage` | C both «item 4 —» | `ready for the walk` |
| 5 | the link: once, expiring, four digits, nothing about him before | `POST /customer-page/statement/open` · `…/view` | `/customer-page/statement` | from his message | none: the link and his digits | C «item 5 —» | `ready for the walk` |
| 6 | accessible: the page, the paper, the keyboard, 200%, large type | `GET /customer-statements/:id/file?large=` | the page and both papers | 3 | the same | C «item 6 —»; the machine's check in `apps/api/test/customer-papers-accessibility.e2e-spec.ts` | `ready for the walk` |
| 7 | who was sent what, when, how, and what failed | `GET /customer-messages` | `/customer-messages` | 1 | `customer-message.read` | C «item 7 —» | `ready for the walk` |
| 8 | every other paper passes the same check | each paper's own download | the comparison, the recommendation, the policy, the invoice, the complaint | each screen's own | each paper's own | C «item 8 —»; the machine's check in `apps/api/test/customer-papers-accessibility.e2e-spec.ts`, and the table below | `ready for the walk` |

### The four situations (decision 237)

| situation | live act | state |
|---|---|---|
| an old session | S «an office registered today —»: the limit is one minute and the act begins after it; nobody is told he lacks a permission | `ready for the walk` |
| an office registered today, on the provider's screen | the same act: born with none of these codes, given them by its own administrator | `ready for the walk` |
| combined duties, one person | S «an office of combined duties —» | `ready for the walk` |
| the api's log | S «the api’s log —»: no name, number, address, nor the key of the link | `ready for the walk` |

## Every paper a customer receives (item 8) — 2026-12-31

Checked by a machine on every run: axe in three languages, the width of the page, 200%, the order of reading, the tags
in the PDF.

The papers, thirteen: the invoice · the comparison of quotations · the recommendation · the certificate of insurance · the
summary of the policy · the acknowledgement of a complaint · the page of the complaints path · the statement, and the
statement in large type · the receipt · the payment voucher · the notice of a cheque received, and the same notice when the
cheque came back.

| what failed | where | repaired |
|---|---|---|
| the PDF carried no tags, no language and no title | every paper | the renderer writes a tagged file; `documentPage()` is the one frame of all of them |
| the heads of rows and columns said nothing of what they head | the tables of every paper | `scope`, and the company's name heads its own row in the comparison |
| a phone number was printed with its groups turned round | the complaints path, and every paper that carries it | `ltrIsolate` |
| sizes were fixed, so the letters did not grow with the page | every paper | every size follows the page's own |
| in large type a table ran past its page | the statement | its rows are laid out one under another |
| «نسخة سابقة» was drawn too pale to read | the comparison | a darker colour |
| no tags, no language, no title, heads that head nothing, fixed sizes | the receipt, the payment voucher and the notice of a cheque, which came to `main` with module 9 on 31 December | they are drawn in the same frame, `documentPage()` |

⚠️ **Not a customer's paper, so not in the check:** letters asking for quotations and the RFQ package go to insurers; an
e-mail is plain text; a Word form is the insurer's own document, filled and unchanged.
⚠️ **One mark is left out of the machine's contrast rule by name:** the pale «مرتجع» printed across a voucher or a notice.
It is drawing, hidden from a screen reader, and the same check refuses the paper if the word is not also in a row of its
table.

## Routes and buttons (decision 226 item 2) — 2026-12-31

Every route this module adds is reached by a control on a screen; `unreachable-routes` names none of them. The ones
with no button of their own:

| route | why |
|---|---|
| `POST /customer-page/statement/open` | sent when the customer opens his link, before the digits |
| `GET /customer-statements/schedule` · `GET /company-gate/change-mode` | read when the choice is opened |
| `GET /company-gate/change-drafts` · `GET /rfq-gate/transfers` · `GET /rfq-gate/company-notices` | read when their tab is opened |
| `GET /rfq-gate/company-notices/:id/papers/:paperId/file` | the paper's own name, pressed |

No button of this module is without a route, and no client function is called by nothing (`check:screen-route-fit`,
`check:web-api-verbs` and `unreachable-routes`, all green).

## `main`'s checks after the merge of module 19, part 2 (left 8) — 2026-12-30

`main` = `0657fb7c`, all six successful: docker (web) · docker (api) · frontend · backend ·
analyze (javascript-typescript) · CodeQL.

## What was found and repaired

Found by using the running system, by the machine's checks and by the runs, and each repaired in this branch with a test:

| # | what was wrong | what it is now |
|---|---|---|
| R1 | 🔴 no nightly job ran for an insurance company: it had no system account, so its reminders, its bells and the seven days of an unsaved paper never happened | registration writes one, a migration gave one to the companies that lacked it |
| R2 | 🔴 three messages to a customer (his mandate, his policy's end, the decision on his claim) were written down only after they left: a cut lost the record and a second press sent it again | one way out for every message, `CustomerMessageService.deliver`; the row is written first |
| R3 | every PDF for a customer was untagged, with no language and no title | tagged, titled, in its language; the machine reads thirteen papers on every run |
| R4 | after the company confirmed a transfer, its own policy went on saying that nothing was received until the page was opened again | the policies are read again with the answer |
| R5 | the bell's link to a company's unsaved notice opened the page and not the form: the address was read before the policies were | the form opens when they are read |
| R6 | whoever holds neither code of «ردود شركات التأمين» saw a page that went on loading | he is told which permission is missing, as before this module |
| R7 | the office's page of a statement did not say that the customer had opened it when the e-mail itself had failed | an opened link is always said |
| R8 | the papers handed to a customer were saved under English names with an internal number | each has its Arabic name and its own number: «شهادة تأمين …», «فاتورة عام 2026-14» |
| R9 | a paper's title was made by one pass that removed tags, which can leave one behind (CodeQL, one high alert) | it is cut at every «<» |
| R10 | 🔴 the demo built from nothing failed one step since module 19: the seed expected a refusal by its old code | the code is the one the refusal has now |
| R11 | the two acts that make their own row in the office of one person had never been run: a name in a company's field, an e-mail and a birth date missing | both complete, and run live |
| R12 | 🔴 a statement promised a refund that a second person had not approved yet (an independent review) | nothing is said of a refund before its change is applied; `statement-facts.spec.ts` |
| R13 | a customer whose file is blocked stayed by name in the list of messages, for what was handed to him by hand (the review) | he leaves the list whole; `module-17-statement.e2e-spec.ts` |
| R14 | an opening balance stood in the statement from the day it was typed, as an invoice of this period (the review) | from the day it was owed; `statement-facts.spec.ts` |
| R15 | saving the automatic sending again, unchanged, lost the month that had just ended (the review) | the day it was chosen stays; `module-17-statement.e2e-spec.ts` |
| R16 | a statement prepared by the schedule and cut off before its message began to leave was never sent, with no sign of it (the review) | it goes at the next run, once; the same file |
| R17 | a second sending with no mailbox closed the link the customer already had (the review) | the link stays; and when a connected mailbox fails, the page says that the old link is closed and asks to send again |
| R18 | on the two new lists, a slower answer to an older search could cover the newer one (the review) | only the newest question answers; `module-17-statement.spec.ts` |
| R19 | of several cheques held for one instalment the statement named one (the review) | it names each |
| R20 | the pictures: a company's tab said «0» and «nothing waits» with three drafts under them that waited for a second person | the tab counts them, and the empty box leaves; `module-17-notices.spec.ts` |
| R21 | the pictures: a notice was recorded in a window that did not show its amount or its day | both stand in it; the same file |
| R22 | the pictures: what was told by telephone or handed over read «أُرسل», and an English statement's record carried two Latin letters on an Arabic screen | «أُبلغ», and Arabic letters; `module-17-statement.spec.ts` |
| R23 | the file itself, opened: a paper whose last page was full ended with an empty page, on every paper a customer receives | none does; `customer-papers-accessibility.e2e-spec.ts` |
| R24 | 🔴 the cheque that paid a transfer came back, and the company still read the transfer as made and its receipts as money (module 9's own act, met when it came to `main`) | the transfer says «رجع شيكه» with its day and asks for nothing, what the company had confirmed is withdrawn by itself, and the office's second payment is a new transfer; `module-17-transfer-to-insurer.e2e-spec.ts` |
| R25 | 🔴 the statement told the customer that a refund was paid to him after the cheque that paid it came back | both days are said, and the amount is owed to him again; `module-17-statement.e2e-spec.ts` |
| R26 | a premium he paid to the insurer in parts (244/4) stood on the statement as its first part alone | every part, with its day; the same file |
| R27 | the receipt, the voucher and the notice were saved as «voucher» and «cheque-notice-…» | «سند 2026-4» and «إشعار استلام شيك …» |
| R28 | 🔴 the live act of R24, on the demo: the transfer said «رجع شيكه» and the company's policy went on saying the money was received. The demo's companies had no system account (R1), and the taking back passed over that in silence | the seed and the top-up give them one, and the taking back is never passed over in silence; `gate-transfer.service.spec.ts` |
| R29 | 🔴 on `main` too: from midnight to three in the morning in Jordan the insurer accounts, the customers' balances, the financial report and the two dashboards read «today» in universal time, so a transfer just sent to an insurer was still shown as owed to it | they read the office's own day (`reportDay`); `report-day.spec.ts` |
| R30 | 🔴 on `main` too, in the same three hours: money received «today» was refused as a day still to come, and so was every other bare date of something that happened (a loss, a survey, a starting day) | a bare date is compared as a day of the office (`isStillToCome`), in the service and in the form's own rule; `the-office-day.spec.ts`, `is-not-future-date.spec.ts` |
| R31 | 🔴 the same day, read in universal time, in a customer's risk review, a company's registration date, a birth date, the day a customer answered about public positions, the day a national list was issued, the last day of a quotation, an invoice's due date, the default day of a commission rate, the day a customer was told of a claim, and the home page's two rows of invoices | the office's own day in each, and in three rules of the database (`20270215100000_the_day_is_the_offices_own`, looser by three hours and never stricter); `the-office-day.spec.ts`, `invoice.service.spec.ts`, `commission-agreement.service.spec.ts`. How commission is calculated is untouched |
| R32 | 🔴 made by R31 and found by running the whole integration suite: in those three hours a risk review set for two years to the day was accepted by the service and refused by the database, which answered with a server error | the database counts the two years from the office's day (`20270215110000_two_years_from_the_offices_day`); `module-15.e2e-spec.ts` |

## The full walk (left 7) — 2026-12-31 to 2027-01-01

With module 9 in the tree. One database built from nothing (every migration, both seeds, the demo and its top-up), and
every live file on it once, in six parts, one after another: 93 files, 507 acts.

| part | acts | passed | failed | skipped | not run |
|---|---|---|---|---|---|
| 1 — modules 11 and 18 | 58 | 57 | 0 | 1 | 0 |
| 2 — modules 10, 12, 13 | 80 | 80 | 0 | 0 | 0 |
| 3 — modules 15, 16, 19 | 108 | 108 | 0 | 0 | 0 |
| 4 — modules 3, 4, 6, 7, 8 | 93 | 78 | 1 | 0 | 14 |
| 5 — all the others | 125 | 125 | 0 | 0 | 0 |
| 6 — modules 9 and 17 | 43 | 42 | 1 | 0 | 0 |
| **all** | **507** | **490** | **2** | **1** | **14** |

⚠️ **The tree was not one from beginning to end.** Three repairs were made between the parts, on the same database: the
demo companies' system account (R28), the office's own day (R29 to R31), and the acts' own «today». What was run again
after each is below, and nothing else was.

**Failed, both repaired:**
- `module-17-company.live.spec.ts` › «left 2, again — the cheque that paid the transfer comes back»: a real fault (R28).
  It passed after the demo's top-up was run again.
- `module-8-money.live.spec.ts` › «left 1 · 2 · items 7 · 8 — three parts collected on three days…»: the act took «tomorrow»
  from the universal clock, half an hour after midnight in Jordan, and the system rightly accepted it as today. The
  fourteen not run follow it in its file. The whole file was run again: 16 of 16.

**Skipped, by name:** `module-18-left-a.live.spec.ts` › «a copy of the office’s data whose period ended…»: a copy lives
one day at the least, so a database built the same day holds none.

**Run again after midnight in Jordan, modules 8, 9 and 17 whole (59 acts):**
- before R30: 32 passed, 18 failed, 9 not run. Every one of the eighteen met the same refusal: money received «today»
  was called a day still to come.
- after it, on the same database: 58 passed, 1 failed. The one is module 9's «decision 237 — an office of combined
  duties, in an old session»: it takes a commission of the demo's office C that nobody has settled, each run uses one
  up, and this was its third run on one database. It had passed the two before. ⚠️ It is not repaired: it is module 9's,
  and a database built from nothing holds enough for it.

**An earlier walk, before module 9 came to `main`** (`c9bf3b1d`, another database): 485 acts, 483 passed, 1 skipped, 1
failed: `module-11-rights.live.spec.ts` › «item 13», where a menu entry was pressed after a reload and the home page was
still there. ⚠️ Its cause was not proved. Module 9's `openMenuGroup` waits for the group to finish opening, which is the
likely one, and the act has passed since.

## What was not built, and why — 2026-12-31

- **A text message as a second channel** (the rulings of 9 October, no. 44, name e-mail and text messages): no provider
  is connected on any installation, so only e-mail sends. A text message is a way of handing over that a person records.
- **A new link asked for by the customer himself**: he asks the office. His page says nothing about him before the
  digits, so it cannot take a request either.
- **Module 14's equality of its accounts with these movements**: module 14 proves it, as the brief says.

## Seen on the way and left — 2027-01-01

- **A request for quotes issued between midnight and three in the morning of 1 January takes the old year's number**
  (`RFQ` series, module 6's trigger reads the universal year). Every other numbered paper reads Jordan's year. Three hours
  a year; not repaired here.

The seventeen questions and the default built for each: `docs/questions-for-owner-module-17.md`.
