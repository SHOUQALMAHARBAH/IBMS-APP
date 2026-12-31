# Module 9 — commission, its ledger and its statements: what the coordinator walks (2026-12-31)

**Built 2026-12-31** under CBJ Instructions 9/2026 art. 16/ي/٧, 17/د and 19/أ/٢–٤, the life-annuity
instructions of 2011, the owner's rulings «قرارات ٩ تشرين الأول» 1–3, 5, 9 and 12, and owner decisions 126,
205, 211, 225, 226, 237, 241 and 244. Every row below is `open` or `ready for the walk` (decision 206);
nothing closes in this repository.

## Who signs in — 2026-12-31

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.finance` | «عمولات المكتب»: the statement, the settlements, the two ledgers; the invoice's own commission, a manual override asked for, a fee from the customer declared |
| `demo.manager` | writes the rates, sees which policies wait for one, approves an override that finance asked for; the statement as a reader |
| `demo.compliance` | reads the rates and nothing else of it |
| `demo.sales` | holds none of the codes: the screen names the permission it needs |
| `demo.manager@office-c…` | one person in an office with combined duties, and the old-session act |

⚠️ **One figure is entered first.** The seven working days of art. 19/أ/٢ are a row of the legal-values
register, and nobody has entered it. The provider enters it on `/legal-values`; until then the statement says so,
shows no due day and calls nothing late. The live acts enter it on the walk database only.

## What existed before this module — measured on `main` = `0657fb7c`

| # | item | what was there | what was missing |
|---|---|---|---|
| L1 | the eleven kinds and their lines | the default office had the kinds, tied to nothing | 🔴 the kinds were written while the table of lines was still empty |
| L2 | medical cover of a company for its people | nothing said it is a barred kind | the rule module 18 already had, in one place |
| L3 | a printed receipt or payment voucher | none | the paper, the amount in figures and in words |
| L4 | claim money | one payment per claim | parts, each with its own three days and voucher |
| L5 | a cheque the office wrote that comes back | the payment stood; a difference by hand | what it paid is owed again, on its first clock |
| L6 | a premium paid straight to the insurer | the whole instalment or nothing | the amount, and the rest still owed |
| L7 | the two legal periods | on no list | rows of `docs/go-live-list.md` |
| 1 | the insurer's debt | one row per policy with a status, no due date | movements, each with its day |
| 2 | the rate | the window in force **on the day it was computed**, else the quotation's percentage | the day of issue decides |
| 3 | its day | none | the end of the month + working days |
| 4 | by instalment | the whole at once | earned instalment by instalment |
| 5, 7 | settlements and a statement | a button «settle» on one row | both |
| 6 | two ledgers | one list | two, each with its numbers |
| 8 | a reducing endorsement | reversed at **the quotation's** rate, on a row with no link | at the rate it was earned at, naming its original |
| 9 | set-off | the declared window of module 8, whose money reached no commission | it comes off the settlement |
| 10 | a fee from the customer too | nothing | declared with a reason |
| 11 | rates | the table and its form | the policy keeps the rate of its day; a late rate for days before the first window |
| 12 | «العمولة» | one word, five meanings | [`commission-word-meanings.md`](commission-word-meanings.md) |
| 13 | no rate recorded | the customer's invoice was refused | it goes out |
| 14 | the tax invoice | nothing | its number, day and file |

## The completion table (decision 226 item 1) — 2026-12-31

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are
named by their first words. **C** = `module-9-commission.live.spec.ts`, **S** =
`module-9-left-and-standing.live.spec.ts`.

### Left from module 8 (decision 244)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | the kinds of art. 16/ي/٨ stand with their lines, in every office | `GET /money-settings/barred-kinds` | `/settings/money` | 2 | `money-settings.manage` | S «left 1 —» | `ready for the walk` |
| L2 | the medical policy of a company for its people asks the declaration | `POST /invoices/:id/receipt` | `/invoices/[id]` | 3 | `receipt.record` | S «left 2 —» | `ready for the walk` |
| L3 | a receipt and a payment voucher, printed | `GET /vouchers/:id/paper` · `GET /cheques/:id/paper` | `/invoices/[id]`; `/trust-account`; `/refunds`; `/cheques` | 3 | the reader's own | S «left 3 · 6 —» | `ready for the walk` |
| L4 | claim money in parts, each with its voucher and its three days | `POST /claim-money/:claimId/receipt` · `…/hand-over` | `/refunds` › «مال المطالبات» | 2 | `claim-money.record` | S «left 4 —» | `ready for the walk` |
| L5 | a returned cheque of the office reopens what it paid | `POST /cheques/:id/steps` | `/cheques` | 2 | `cheque.record` | S «left 5 —» | `ready for the walk` |
| L6 | part of an instalment paid straight to the insurer | `POST /unpaid-premiums/:instalmentId/direct-payment` | `/invoices/[id]`; `/unpaid-premiums` | 3 | `receipt.record` | S «left 3 · 6 —» | `ready for the walk` |
| L7 | the legal periods go on the go-live list | — | `docs/go-live-list.md` row 6 | — | — | — | `ready for the walk` |
| L8 | `main`'s checks after module 8's merge | — | the table below | — | — | — | `ready for the walk` |

### The module

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the commission is the insurer's debt; nothing comes off the premium | `GET /commission/movements` | `/commission` | 1 | `commission.reconcile` or `financial-report.view` | C «items 1 · 3 · 7 —» | `ready for the walk` |
| 2 | the rate of the day of issue | `POST /commission/entries` | the invoice; the policy | 2 | `commission.calculate` | C «items 2 · 11 —» | `ready for the walk` |
| 3 | its day: end of the month, free look, working days, a shorter agreed period | `GET /commission/statement/:insurerId` | `/commission/insurers/[id]` | 2 | as item 1 | C «items 1 · 3 · 7 —»; the free look and the agreed period in `apps/api/test/module-9-commission-ledger.e2e-spec.ts` | `ready for the walk` |
| 4 | whole on the first instalment, or in proportion | `POST /insurers/:id/agreement` | the insurer's file › «الاتفاقية» | 3 | `insurer-agreement.manage` | C «item 4 —» | `ready for the walk` |
| 5 | the settlement: cycle, policies by name, means, reference, the difference | `POST /commission/settlements` · `…/receipts` · `…/close` | `/commission` › «التسويات»; `/commission/settlements/[id]` | 2 | `commission.reconcile` | C «items 5 · 9 —» | `ready for the walk` |
| 6 | two ledgers, two series of numbers | `GET /commission/movements?series=` | `/commission` › «دفتر العمولة» | 2 | as item 1 | C «item 6 —» | `ready for the walk` |
| 7 | the statement, Excel and PDF | `GET /commission/statement/:insurerId/file` | `/commission/insurers/[id]` | 2 | as item 1 | C «items 1 · 3 · 7 —» | `ready for the walk` |
| 8 | a reducing endorsement gives its share back; an override keeps two persons | `POST /commission/entries/:id/override` · `…/override/approve` | the policy; the invoice | 2 | `commission-override.raise` · `commission-override.approve` | C «items 8 · 14 —», «item 8 —» | `ready for the walk` |
| 9 | set-off against a premium; commission after the licence stopped | `POST /unpaid-premiums/:instalmentId/carrying` | `/unpaid-premiums`; the settlement | 2 | `declared-act.unpaid-premium.declare` | C «items 5 · 9 —» (⚠️ the carrying itself through the api: an instalment is on that list from the day after its own); the licence in the api test | `ready for the walk` |
| 10 | a fee from the customer beside the commission | `POST /commission/customer-fees` | the policy; the invoice | 2 | `customer-fee.record` | C «item 10 —» | `ready for the walk` |
| 11 | a rate is changed by a new dated window | `POST /commission/agreements` | `/commission` › «جدول النسب» | 2 | `commission-rate.manage` | C «items 2 · 11 —» | `ready for the walk` |
| 12 | which «العمولة» | — | thirteen places | — | — | C «item 12 —» | `ready for the walk` |
| 13 | an invoice without a rate, and the list that waits | `POST /invoices` · `GET /commission/awaiting-rate` | `/invoices`; `/commission` › «وثائق بلا نسبة» | 2 | `invoice.create` · `commission-rate.manage` | C «items 11 · 13 —» | `ready for the walk` |
| 14 | the tax invoice and the credit note | `POST /commission/settlements/:id/tax-documents` · `PUT /commission/insurers/:id/tax-number` | `/commission/settlements/[id]` › «فاتورتها» | 3 | `commission.reconcile` | C «item 14 —», «items 8 · 14 —» | `ready for the walk` |

### The four situations (decision 237)

| situation | live act | state |
|---|---|---|
| an old session | S «decision 237 — an office registered today —» and «— an office of combined duties —»: both go on past the minute | `ready for the walk` |
| an office registered today | S «decision 237 — an office registered today —» | `ready for the walk` |
| combined duties, one person | S «decision 237 — an office of combined duties —»: he asks for an override and approves it with his reason, and both are kept | `ready for the walk` |
| the api's log | S «decision 237 — the api’s log —» | `ready for the walk` |

## Routes and buttons (decision 226 item 2) — 2026-12-31

Every route this module adds is reached by a control on a screen, and every button of its screens calls one;
`unreachable-routes` names three routes of module 19 and none of this module. The ones with no button of
their own:

| route | why |
|---|---|
| `POST /commission/settlements/draft` | sent when the company and the day are chosen, before the settlement is made |
| `GET /commission/entries` · `GET /commission/customer-fees` | read when a policy or an invoice opens |
| `GET /commission/insurers` | the list inside the form of a rate |
| `GET /money-settings/declarations/fee-and-commission` | read when the declared window opens |

`POST /commission/entries/:id/settle` is **removed**, with its button: one press wrote a whole commission as
paid, with no amount, no day and no bank reference. A settlement does all of it.

## `main`'s checks after the merge of module 8 (left 8)

`main` = `96df900b`: docker (web) · frontend · docker (api) · backend · analyze (javascript-typescript), all
successful, none passed on a second try. «CodeQL», the sixth, is reported on the pull request only, and was
green there.

## Every figure that changed, and why

Frozen before the change in `apps/api/src/modules/commission/commission-figures-before-module-9.spec.ts`: 33 commissions of the demo data,
62,342.940 dinars, tax 9,974.870, given back 62.064.

| what | before | after | why |
|---|---|---|---|
| nine commissions given back by a reducing endorsement | 62.064 | 74.140 | they were taken back at the quotation's rate and are now at the rate they were earned at |
| the commission written on fourteen invoices | the quotation's 12.5% | the rate of the table | an invoice and its commission said two figures for one policy |
| the commission of four invoiced policies | none | computed | the rate stood in the table and nobody had pressed «احسب» |
| three invoiced policies | the quotation's percentage | «غير مسجّلة» | no rate is written for their company and line |
| what the insurers owe today | all 62,342.940 | 30,583.971 | a commission is owed when the customer has paid; the rest waits for his instalments |

The nine and the fourteen are named one by one in `commission-figures-now.spec.ts` beside it.

⚠️ The demo data holds two policies of life insurance and no commission on them, so the life ledger is empty
there until a rate is recorded; the live act fills it.

## What the live acts and the pictures found — 2026-12-31

| what | what was done |
|---|---|
| 🔴 a rate recorded under its line's name could not be changed from the screen: the screen sends the line's code, the two were read as two lines, and the employee was told to try again | the pair is found by the line itself, with a test |
| 🔴 finance alone holds the override and the calculation, and their only form stood on the opportunity's page, which finance may not open | both are on the invoice and on the policy |
| 🔴 an old balance with no policy could be set against the commission and would have reached no settlement | refused by name |
| the statement folded a reversal into its line and did not say so | the line says «بعد تصحيح مقداره … بملحق أو تعديل» |
| the settlement's lines were cut inside the side panel; the insurer's English name stood in the Arabic rate form; the main acts looked secondary | repaired |
| 🔴 on a phone the performance board cut its four figures to their last digits («390» for 32,138.890), and the financial report cut the receivables: the same grid serves six screens | one card under the other below 720 pixels, with a test that reads every text inside its card; and at 1440 a figure is drawn at the size its tile can hold, up to hundreds of millions |
| the invoice ran two sentences about one instalment into one another («…780.000دفع العميل…»), and the board's line of opening balances touched its card's edge | each on its own line, inside the card |

## The full live walk — 2026-12-31

One database built from nothing, one tree (`eb624cae`), five parts: **485 acts · 467 passed · 4 failed ·
1 skipped · 13 not run** (they follow a failed act in the same file). Every one of the seventeen has passed since,
on the same database.

| what failed | why | after |
|---|---|---|
| module 12, item 1 | the act chose a policy the company had issued through the portal; a change to it is answered there | it chooses one the office issued: the whole file, 9 of 9 |
| module 7, items 1 · 3 · 4 · 5 · 6 | the act took any company, and some have no rate, so the invoice says «غير مسجّلة» as decision 241/2 asks | it chooses a company with a rate for the line: the whole file, 10 of 10 |
| module 18, combined duties | the menu slides open, and the press 60 milliseconds into it began on one line and ended on the next (2 of 45) | the acts wait until it has stopped: 90 of 90 |
| success messages, F3 | the first invoice is group medical, which the broker may not collect since «left 1»: the declared window opened | it goes on to one he may collect: 5 of 5 |

**Skipped, by name:** `module-18-left-a.live.spec.ts` › «a copy of the office's data whose period ended says that its
file was deleted»: no copy has passed its last day on a database built today.

What changed in the product after `eb624cae` is how the boards are drawn, two lines on an invoice and an unused
function. The module's own acts and module 18's four situations ran again on `e31e070e`: 24 of 24.

## What the independent review found — 2026-12-31

A second reader went through the money paths after every run was green, and found eight. Seven are repaired,
each with a test; the last is question 28.

| what | what was done |
|---|---|
| 🔴 an invoice whose premium had been set against the commission could be cancelled and raised again: the commission would have been earned twice | refused, as for any invoice with money on it; and a line of an instalment that is no longer there comes to zero |
| 🔴 a policy the company corrected, with another day of issue or premium, kept the commission of the old one | the commission follows what the policy says now |
| 🔴 a commission paid before this ledger lost its payment when the policy was cancelled later, and nothing asked the money back | the payment stays, and what is given back is a line of its own that the next settlement takes off |
| 🔴 a customer whose money came back with a returned cheque read as a former one while the office still held it | that money keeps his file open |
| a debt closed with a part of it paid earned nothing where the agreement gives the whole on the first instalment | it earns the share of what he paid |
| one line of the bank that is a returned cheque and a receipt together marked both as returned | each keeps what it is |
| a premium set against the commission, and then paid by the customer, was listed for the insurer with no word that he had it | the row says so (question 17) |
| a settlement the insurer never pays can be neither closed nor taken back | question 28 |

## What was NOT built, and why — 2026-12-31

| what | why |
|---|---|
| commission on an endorsement that increases the premium | question 12: it has no invoice of its own yet, so nothing says when the customer paid it |
| any connection to the national invoicing system | ordered so (244/6): the office issues the invoice itself and records its number, its day and its file |
| a rate of tax or an exemption on the screen | ordered so: no instrument is held |
| taking back a settlement the insurer never pays | question 28 |
| turning a premium that was set against the commission, and paid by the customer after, into the office's own money | question 17: the row says it and a person decides |
| cancelling a voucher | question 26: a returned one has its opposite, and nothing cancels a number |
| sharing the commission between two brokers | module 13 part 2; the split percentages still compute nothing |
| the suspended licence, the life annuity's free look and an agreed shorter period in a live act | each needs a state that would hold up every other act of the walk; they are proved on a real database in `module-9-commission-ledger.e2e-spec.ts` |

## Screens and states — 2026-12-31

Loading, empty with its next step, error in Arabic, refused with the permission's name, and two hundred rows, at
1440 and 390: `apps/web/e2e/module-9-commission.spec.ts` and `module-9-left-from-module-8.spec.ts`. The pictures
of the live system at both widths are in `docs/screens/module-09/`, written only under `MODULE_09_PICTURES=1`.

## Questions

[`questions-for-owner-module-09.md`](questions-for-owner-module-09.md) — thirty, each with the default that is built.
