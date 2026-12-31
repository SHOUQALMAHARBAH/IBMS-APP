# Module 14 — the full double-entry ledger: what the coordinator walks (2026-12-31)

**In work.** Built under CBJ Instructions 9/2026 art. 4/أ, 17/أ/٧, 17/د, 18/أ/١ and 21/أ/١٢, the owner's rulings
«قرارات ٩ تشرين الأول» 3, 4, 6 and 10, and owner decisions 20, 205, 225, 237, 240, 241, 242 and 250. Every row
is `open` or `ready for the walk` (decision 206); nothing closes in this repository.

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

## `main`'s checks after the merge of module 9 (left 8)

`main` = `a4d8836c`: analyze (javascript-typescript) · docker (web) · docker (api) · frontend, successful.
«CodeQL», the sixth, is reported on the pull request only, and was green there.

⚠️ **backend failed once, and not for the code.** Its first attempt passed every test (410 files of unit tests, 200
of e2e) and stopped at «DAST — OWASP ZAP baseline scan»: `ghcr.io` answered «not found» for the scanner's
image. That job alone was run a second time and ended successfully (run 52991583284, attempt 2).
