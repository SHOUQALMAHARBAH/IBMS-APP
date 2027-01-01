# Module 14 — the full double-entry ledger: what the coordinator walks (2026-12-31)

**Built 2026-12-31** under CBJ Instructions 9/2026 art. 4/أ, 17/أ/٧, 17/د, 18/أ/١ and 21/أ/١٢, the owner's rulings
«قرارات ٩ تشرين الأول» 3, 4, 6 and 10, and owner decisions 20, 205, 225, 237, 240, 241, 242 and 250. Every row
is `open` or `ready for the walk` (decision 206); nothing closes in this repository.

## Who signs in — 2026-12-31

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up). ⛔ No office, the demo
ones included, has a chart of accounts: the example file to bring in is
[`walkthrough/chart-of-accounts-example.xlsx`](walkthrough/chart-of-accounts-example.xlsx).

| who | what this module gives him |
|---|---|
| `demo.finance` | «دفتر الأستاذ» whole: the chart, the rules, the financial year, entries by hand, the closing of a month and a year, the statements; the invoice of an endorsement, a premium moved to the office's money, a voucher's cancellation asked for |
| `demo.manager` | reads the ledger, approves an entry or a cancellation that finance asked for, opens the last closed month again |
| `demo.sales` | holds none of the codes: the screen names the permission it needs |
| `demo.manager@office-c…` | one person in an office with combined duties, and the old-session act |

## What existed before this module — measured on `main` = `a4d8836c`

| # | item | what was there | what was missing |
|---|---|---|---|
| L1 | an endorsement that raises the premium | the policy carried the higher premium | 🔴 no invoice, no debt to the insurer, no commission |
| L2 | a premium taken from the commission, then paid | a word on the list of transfers | the money could still go to the insurer a second time |
| L3 | a settlement nothing was paid of | could be closed with a reason, its commissions with it | a way back |
| L4 | cancelling a voucher | only a returned cheque reversed anything | the act, its second person and its opposite movement |
| L5 | the words | three old sentences, «تصفية», two names of the licence number | one name each |
| L6 | the legal periods | row 6 of the go-live list held them | the demo database had none, so nothing was ever late |
| L7 | suspended licence, ten days, a shorter agreed period | proven on the api | live acts |
| 1 | the chart of accounts | none: no table | all of it |
| 2 | posting rules | none | all of it |
| 3 | journal entries | none; every movement of module 8 already has two sides, without account names | all of it |
| 4 | manual entries | none | all of it |
| 5 | periods | none; the office's financial year end is recorded since module 12 | all of it |
| 6 | trial balance and statements | none | all of it |
| 7 | the final accounts | module 12 records that they were sent, with a file | preparing them |
| 8 | net equity | the article's figure (50%) is in the register, read by nobody | the screen |
| 9 | a statement for each insurer | the commission's own | the premiums beside it, and one total |
| 10 | foreign currency | a receipt keeps its rate, its day and its source | the ledger reading it |

## Every kind of movement the system writes — measured 2026-12-31

`MoneyMovement` (18 kinds) is money that moved. The rest are debts and decisions that move no money and still
belong in the books.

| what happens | where it is kept | since |
|---|---|---|
| a premium received | `MoneyMovement` `RECEIPT` | module 7 |
| a receipt cancelled | `RECEIPT_CANCELLED` | module 14 |
| a premium sent to the insurer · sent back by a returned cheque | `REMITTANCE` · `REMITTANCE_RETURNED` | 7 · 9 |
| a refund paid to the customer · returned | `REFUND` · `REFUND_RETURNED` | 7 · 9 |
| the insurer's credit for a customer · cancelled | `REFUND_FROM_INSURER` · `REFUND_FROM_INSURER_CANCELLED` | 8 · 14 |
| claim money in · cancelled · out · returned | `CLAIM_MONEY_IN` · `CLAIM_MONEY_IN_CANCELLED` · `CLAIM_MONEY_OUT` · `CLAIM_MONEY_OUT_RETURNED` | 8 · 14 · 8 · 9 |
| an insurer's surplus in · out | `INSURER_SURPLUS_IN` · `INSURER_SURPLUS_OUT` | 8 |
| the trust account used for another purpose, in · out | `OTHER_PURPOSE_IN` · `OTHER_PURPOSE_OUT` | 8 |
| a premium moved to the office's money · cancelled | `PREMIUM_TAKEN_TO_OFFICE` · `PREMIUM_TAKEN_TO_OFFICE_CANCELLED` | 14 |
| an invoice issued · cancelled | `Invoice` | 7 |
| an opening balance | `Invoice.isOpeningBalance` | 7 |
| a premium paid straight to the insurer | `DirectPremiumPayment` | 8 |
| a premium the office carried · set against its commission | `UnpaidPremiumCarriedByOffice` | 8 · 9 |
| a debt closed uncollected · money that came after it | `UncollectedDebtClosure` · the receipt or the direct payment itself | 8 |
| a difference with the bank, or an insurer's shortfall on a refund, closed with a reason | `MoneyDifference` | 8 |
| a refund owed to a customer · withdrawn with its endorsement | `Refund` · `Endorsement.discardedAt` | 7 |
| a commission earned · reversed · adjusted | `CommissionMovement` | 9 |
| a commission received · a settlement's difference closed | `CommissionReceipt` · `CommissionSettlement` | 9 |
| a fee from the customer | `CustomerFee` | 9 |

## The completion table (decision 226 item 1) — 2026-12-31

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are named by their
first words. **G** = `module-14-ledger.live.spec.ts`, **L** = `module-14-left-from-module-9.live.spec.ts`, **S** =
`module-14-standing-checks.live.spec.ts`. The accounts, the rules and the year are on `/ledger/setup`; the entries on
`/ledger`; the statements on `/ledger/reports`.

### Left from module 9 (decision 250)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | an endorsement that raises the premium has an invoice of its own | `POST /invoices` with `endorsementId` · `GET /invoices/endorsements-to-invoice` | `/invoices`; `/policies/[id]` | 2 | `invoice.create` | L «left 1 —» | `ready for the walk` |
| L2 | a premium the insurer took off the commission and the customer paid afterwards goes to the office's own money | `GET /insurer-transfers/premiums-for-office` · `POST …/:instalmentId` | `/insurer-transfers` | 2 | `remittance.record` | L «left 2 —» | `ready for the walk` |
| L3 | a settlement nothing was paid of is withdrawn | `POST /commission/settlements/:id/withdraw` | `/commission/settlements/[id]` | 3 | `commission.reconcile` | L «left 3 —» | `ready for the walk` |
| L4 | a voucher is cancelled by two people | `POST /trust-account/vouchers/:id/cancellation` · `POST /trust-account/voucher-cancellations/:id/decision` | `/trust-account` › «السندات» | 2 | `voucher.cancel.request` · `voucher.cancel.approve` | L «left 4 —» | `ready for the walk` |
| L5 | one name for one thing | — | every screen and paper | — | — | `apps/web/lib/i18n/one-name.test.ts` reads the whole dictionary | `ready for the walk` |
| L6 | the legal periods: the go-live list, and the demo's by the provider's own act | `POST /legal-values` | `/legal-values`; `docs/go-live-list.md` row 6 | 2 | the provider's own | the walk database is built through it | `ready for the walk` |
| L7 | a suspended licence, the ten free-look days, a shorter agreed period | `GET /commission/statement/:insurerId` | `/commission/insurers/[id]` | 2 | `commission.reconcile` | L three acts «left 7 —» | `ready for the walk` |
| L8 | `main`'s checks after module 9's merge | — | the table below | — | — | — | `ready for the walk` |

### The module

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the office's own chart, typed or from Excel, all or none; a used account is retired | `GET, POST /ledger/accounts` · `PUT, DELETE …/:id` · `…/template` · `…/import` · `…/:id/retire` · `…/:id/restore` | `/ledger/setup?tab=accounts` | 2 | `ledger.accounts.manage` | G «item 1 —», «a used account —» | `ready for the walk` |
| 2 | a rule per part of a movement; «بلا حساب» and its count | `GET /ledger/rules` · `PUT …/:eventKind/:part` · `GET /ledger/waiting` | `/ledger/setup?tab=rules`; `/ledger?tab=waiting` | 2 | `ledger.accounts.manage` · `ledger.read` | G «item 2 —» | `ready for the walk` |
| 3 | entries that balance, are never edited and have no gap; the two states of payment, each with its entry | `GET /ledger/entries` · `…/:id` · `POST …/:id/reversal` | `/ledger`, the entry in its side panel | 1 | `ledger.read` · `ledger.entry.prepare` | G «item 3 —» | `ready for the walk` |
| 4 | an entry by hand, with a second person | `GET, POST /ledger/requests` · `POST …/:id/decision` | `/ledger?tab=requests` | 2 | `ledger.entry.prepare` · `ledger.entry.approve` | G «item 4 —» | `ready for the walk` |
| 5 | months closed in order; the last one opened again with a reason | `GET /ledger/periods` · `POST …/close` · `…/reopen` · `POST /ledger/years` · `DELETE …/:id` | `/ledger/setup?tab=periods` | 2 | `ledger.period.close` · `ledger.period.reopen` · `ledger.accounts.manage` | G «items 5 · 7 —», «items 2 · 5 —» | `ready for the walk` |
| 6 | trial balance, income, balance sheet, one account: each figure opens its entries | `GET /ledger/reports/…` · `…/file` · `GET /ledger/accounts/:id/lines` · `…/file` | `/ledger/reports` | 2 | `ledger.read` | G «item 6 —» | `ready for the walk` |
| 7 | the year's closing, and the final accounts to the Central Bank with their signed copy | `POST /ledger/years/:id/close` · module 12's own submission route | `/ledger/setup?tab=periods`; `/regulator-returns` | 2 | `ledger.period.close` · module 12's code | G «items 5 · 7 —», «item 7 —» | `ready for the walk` |
| 8 | net equity beside art. 21/أ/١٢, no verdict | `GET /ledger/net-equity` · `POST /ledger/required-capital` | `/ledger/reports?tab=equity` | 3 | `ledger.read` · `ledger.period.close` | G «item 8 —» | `ready for the walk` |
| 9 | an insurer's statement whose totals are the trust account's and the commission ledger's | `GET /ledger/insurers` · `…/:id/statement` · `…/file` | `/ledger/reports?tab=insurer` | 3 | `ledger.read` | G «item 9 —» | `ready for the walk` |
| 9 | the customer's statement, a cancelled receipt on it included | module 17's `POST /customer-statements` | `/customer-statements`, one press from the insurer's tab | 3 | `customer-statement.prepare` | L «left 4 and item 9 —» | `ready for the walk` |
| 10 | another currency at the rate kept with it; none is fetched | `GET /ledger/entries/:id` | `/ledger`, the entry in its side panel | 2 | `ledger.read` | G «item 10 —» | `ready for the walk` |

✅ **The other half of item 9 is module 17's paper**, as ordered: `/customer-statements`, opened by one press from the insurer's
tab by who may prepare it. It reads the same movements this ledger posts, a cancelled receipt included.

### The four situations (decision 237)

| situation | live act | state |
|---|---|---|
| an old session | S «an office registered today —» brings a chart in and «combined duties —» approves an entry: both after the password is asked again, with nothing typed twice | `ready for the walk` |
| an office registered today | S «decision 237 — an office registered today —» | `ready for the walk` |
| combined duties, one person | S «decision 237 — an office of combined duties —» | `ready for the walk` |
| the api's log | S «decision 237 — the api’s log —» | `ready for the walk` |

## Routes and buttons (decision 226 item 2) — 2026-12-31

Every route this module adds is reached from a screen and every button of its screens calls one. The ones with no
button of their own:

| route | why |
|---|---|
| `GET /ledger/rules` · `GET /ledger/periods` · `GET /ledger/insurers` | read when their tab opens |
| `GET /invoices/endorsements-to-invoice` · `GET /insurer-transfers/premiums-for-office` · `GET /trust-account/voucher-cancellations` | lists drawn on the page of the act they lead to |

## `main`'s checks after the merge of module 9 (left 8)

`main` = `a4d8836c`: analyze (javascript-typescript) · docker (web) · docker (api) · frontend, successful.
«CodeQL», the sixth, is reported on the pull request only, and was green there.

⚠️ **backend failed once, and not for the code.** Its first attempt passed every test (410 files of unit tests, 200
of e2e) and stopped at «DAST — OWASP ZAP baseline scan»: `ghcr.io` answered «not found» for the scanner's
image. That job alone was run a second time and ended successfully (run 52991583284, attempt 2).

## What the live acts and the pictures found — 2026-12-31

| what | what was done |
|---|---|
| 🔴 the button that refuses an entry read «ارفض الإلغاء», the words of the voucher beside it | it says what it refuses |
| 🔴 the Central Bank's submissions still said that the final accounts are not prepared in the system, above the file it prepares | the sentence is gone |
| the half of art. 21/أ/١٢ was a bare «50» | «50%» |
| the statements opened on «أيام أخرى» though the running year was chosen | they open on the year they show |
| a trial balance on a phone named every empty side | an empty side is not drawn |

## What the independent review found — 2026-12-31

A second reader went through the ledger after every run was green. Each row is repaired and has a test in
`apps/api/test/module-14-reviewed.e2e-spec.ts`.

| what | what was done |
|---|---|
| 🔴 a customer who paid after his debt was closed uncollected was counted twice | the closing is corrected by what came, and what came is owed to the insurer |
| 🔴 the refund of an endorsement withdrawn before it was applied stayed owed, and the commission it had taken back never returned | both go back |
| 🔴 a cancelled paper of an insurer's surplus, or of money for another purpose, was posted as new money | it takes its own entry back, under its own name |
| 🔴 an insurer that gave back less than the customer was already paid made the customer a debtor | the rest is due from the insurer until a person closes it with a reason; then it is the office's loss |
| 🔴 a financial year that ends inside a month could lock the ledger | it ends with a month, on the screen and in the database |
| an account with a balance and no movement in the days asked for said nothing of its balance | it says it |
| a bank line without a paper in an account of life insurance was posted under general insurance | the account decides |
| a cancelled part was taken back from an account it had never reached | nothing is taken back where nothing was posted |
| the total of a book of papers counted the cancelled ones | they keep their numbers and are in no total |
| the basis of a year could be changed after money of the next year was counted by it | refused |
| an entry reversed left the answer to its answer standing | the whole chain is reversed |
| a paper cancelled while its commission was being settled left the settlement asking for it | one of the two is refused |

A second reading went through these repairs, and found six more, three of them in the repairs themselves:

| what | what was done |
|---|---|
| 🔴 the commission of a policy paid before the ledger could not be given back when an endorsement was withdrawn, and was never counted again | the database takes the correcting line |
| 🔴 a late payment that changed no commission, then cancelled, would have refused every later settlement of its insurer | a settlement is refused only when a paper is cancelled while it is being made |
| 🔴 a commission two people approved grew when an increase was cancelled and billed again (90 became 120) | it is counted from the approved figure each time |
| 🔴 a debt the office had taken on itself, or the insurer had taken off the commission, was taken from the insurer when it was closed | it has two parts of its own, and is the office's loss |
| a cancellation and the count of the same policy's commission could wait for each other | the lock is a lighter one |
| a receipt dated before the closing of its debt was half posted in the first statement | posting goes on until nothing is left |

And a third, on those six alone, found three rarer ones:

| what | what was done |
|---|---|
| a receipt cancelled after the rest of its instalment was carried made the later closing too large a loss | refused by name (`VOUCHER_REST_WAS_CARRIED`) |
| an increase billed after an approved commission was taken for one cancelled before it | the approval keeps which endorsements it was over |
| what a customer paid of a debt the office had taken on itself came off another account | it comes off that debt |

### Where this module meets module 17 (joined on 1 January 2027)

Module 17 reached `main` while this module was being walked. Both had repaired «today» in the hours after midnight; one
rule is kept, module 17's (`reportDay`). Reading the two together found three defects that neither had alone.

| what | what was done | test |
|---|---|---|
| 🔴 a receipt the office cancelled was still counted as paid on the customer's statement of account | the cancellation is its own row on its own day, the amount is owed again, and the summary has a line for it | `module-17-statement.e2e-spec.ts`, «a receipt the office cancelled is owed again» |
| 🔴 an insurer whose transfer was cancelled was told «رجع شيكه», and no cheque had come back | it is told that the office cancelled it, and what it had confirmed is taken back with that reason | `module-17-transfer-to-insurer.e2e-spec.ts`, «the company is told that it was cancelled» |
| a transfer cancelled before its insurer was shown it could be sent to it afterwards | it is never sent | the same file, «never reaches it» |

🔴 And the demo built from nothing stopped on the first of January, on `main` too: the fourth demo office's licence began on
the first of the year and its suspension thirty days ago, so the suspension was not of that term. The term begins in the year
its contracts do (`seed-demo-office-d.ts`).

A fourth independent review, of the two modules together, found six more:

| what | what was done | test |
|---|---|---|
| 🔴 a change that added tax or fees and no premium could never be billed, though the company's own book said it was owed | where the company stated the figures they decide, in the list, the act and the database | `module-19-after-issue.e2e-spec.ts`, «adds fees and no premium» |
| a payment for a change read «instalment 1» like the policy's own, on the customer's statement and on the insurer's screen | each says that it is of a change, with the company's own number for it on the insurer's side | `module-17-statement.e2e-spec.ts`, «told apart» · `module-17-transfer-to-insurer.e2e-spec.ts`, «a payment for a change says so» |
| whoever approved the cancelling of a transfer was not told that its insurer had confirmed it | he reads it, with its day, above the two answers | the same test |
| an answer of an insurer that landed after the paper was cancelled opened a difference with nothing to compare | it is recorded and opens none | the same file, «lands after the paper was cancelled» |
| one thing that could not be received from a company's portal held up all that came after it | each is received on its own | `gate-landing.service.spec.ts` |
| the refund of a change that was withdrawn kept its customer's file open for good | it is owed to nobody, so it does not count | `module-14-reviewed.e2e-spec.ts`, «his file is not kept open» |

⚠️ Left as it is, and it is on `main` too: the boards that count by month begin a new month at three in the morning.

## The full live walk — 2027-01-01

Commit `f3ddb608`, after module 17 was joined: one tree, one database built from nothing, five parts one after the other.

| acts | passed | failed | skipped | not run |
|---|---|---|---|---|
| 531 | 529 | 1 | 1 | 0 |

- **Failed:** «the SAME code is accepted once and refused the second time» (`totp-replay.live.spec.ts`). The act and not the
  system: it signed in with the password the database was seeded with, and this stack had been started again on that
  database, where the accounts' passwords had been recovered by reset. It reads the account's own password now, and passes.
- **Skipped, by name:** «a copy of the office's data whose period ended» (`module-18-left-a.live.spec.ts`). A copy is deleted
  the night after its last day, and no copy has passed that day on a database built the same morning.

After it one screen was changed, in its drawing only: on a phone the two tables of the invoice's page slid sideways inside
their cards and cut the amounts, and each row is a card there now (`module-7-instalments.spec.ts`, «on a phone each
movement»). The nine files of acts that open that page, and the repaired act, were run again on that commit
(`ba929921`), on the same database: 83 acts, 82 passed. The one that did not is «an old session pays a refund»: the walk
had already paid the demo's only refund that waited in that office, so there was none left to pay. It passed in the walk.

An earlier full walk, on the tree before module 17 was joined, had 508 acts: 462 passed, 8 failed, 1 skipped, 37 not run;
all of those pass since.

## What was NOT built, and why — 2026-12-31

| what | why |
|---|---|
| a chart of accounts for anybody, the demo offices included | ordered so: no chart is ever planted |
| a second statement of account for the customer | module 17 built it; the ledger's reports open it |
| fetching exchange rates | ordered so |
| computing the required capital, or a verdict on it | the office writes the figure and the system shows the two |
| recording that the office paid the insurer a premium it had taken on itself | question 20 |
| importing opening balances of accounts | question 2: an entry by hand on the first day |
| one entry shared by life and general insurance | question 4: each entry belongs to one of the two |
| entries for a tax invoice, a cheque not collected, or claim money that never touched the office | question 15 |

## Screens and states — 2026-12-31

Loading, empty with its next step, error in Arabic, refused with the permission's name, and two hundred rows with
long names, at 1440 and 390: `apps/web/e2e/module-14-ledger.spec.ts` and `module-14-left-from-module-9.spec.ts`.
The pictures of the live system at both widths are in `docs/screens/module-14/`, written only under
`MODULE_14_PICTURES=1`.

## How long a statement takes — 2026-12-31

Asking for a statement first posts what waits and has its rules. On the demo office's data (259 parts of movements)
reading them all takes 20 milliseconds. ⚠️ It was **not measured on an office with years of movements**; a nightly job
posts what waits, so a statement in the morning has little left to post.

## Questions

[`questions-for-owner-module-14.md`](questions-for-owner-module-14.md) — twenty-three, each with the default that is built.
