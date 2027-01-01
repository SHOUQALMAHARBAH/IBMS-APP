# Module 13, part 2 — sharing a commission: what the coordinator walks (2027-01-01)

**Built 2027-01-01** under CBJ Instructions 9/2026 art. 16/ط and 17/د, and owner decisions 126, 131, 206, 224, 225,
226, 237, 250 and 251. Every row below is `open` or `ready for the walk` (decision 206); nothing closes in this
repository. Part 1 is [`module-13-walk.md`](module-13-walk.md).

## Who signs in — 2027-01-01

Demo office A, on a database built by `scripts/rebuild-walk.sh` (from-empty + seed + top-up).

| who | what this part gives him |
|---|---|
| `demo.manager` | records the signed agreement and its split, chooses the policies it shares, reads each partner's account |
| `demo.finance` | reads each partner's account, pays him, records what he gives back, his invoice and his tax number; the two files |
| `demo.claims` | holds none of the codes: no door in the menu, and the page names the one it needs |
| `demo.manager` of office B | another office on the platform: sees nothing of it |
| `demo.manager` of office C | the office of combined duties: one person does all of it |

Every partner in the demo is marked «(وهمي)».

## What existed before — measured 2026-12-31 on `main` = `324b6de6`

| # | item | what was there | what was missing |
|---|---|---|---|
| L1 | the statement's link | opened once, like the mandate's | three days from its first opening, as a row of the durations table |
| L2 | numbers that carry a year | the quotation request took the year of the universal clock | the office's own year, and a test of every such number on both sides of midnight |
| L3 | refusals built from a label | «أدخل يسري من» | a noun for each label that is a verb, a particle or a question |
| L4 | two acts that use up a demo row | modules 9 and 15 | each makes its own |
| L5 | one act of module 11 that failed once | no cause known | run twenty times alone and under load |
| 1 | a split on the agreement | two percentages stored, and nothing read them; they could come to less than a hundred | the policy it shares, and the partner as a record with one account |
| 2 | the partner's share | nothing | a debt of the office, from what is received, with a payment on a voucher |
| 3 | another office on the platform | part 1's isolation of its own tables | the same proof over the four new tables |
| 4 | changing a split | free at any time | fixed once a policy is issued; only a later signed agreement |
| 5 | a statement per partner | nothing | the page, Excel and PDF, from the movements |

## The completion table (decision 226 item 1) — 2027-01-01

An empty cell means not done. «clicks» are counted from the day home through the menu. Live acts are named by their
first words. **S** = `module-13-partner-shares.live.spec.ts`, **K** = `module-13-shares-standing-checks.live.spec.ts`.

### Left from module 17 (decision 251)

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| L1 | the statement's link opens again for three days from its first opening; the page says until when; the mandate's stays once | `POST /customer-page/statement/…` · `GET`/`PUT` of the durations | `/customer-page/statement` (the customer's own); `/customer-statements`; `/sla-policies` | 0 · 2 · 2 | none for the customer · `customer-statement.*` · the durations' own | `module-17-customer.live.spec.ts`, the link's act; the hours in `module-17-statement.e2e-spec.ts` | `ready for the walk` |
| L2 | every number that carries a year takes the year of Jordan | each record's own | each record's own | — | each record's own | `apps/api/test/module-13-numbers-of-the-year.e2e-spec.ts` (both sides of midnight; no live act can move the clock) | `ready for the walk` |
| L3 | a refusal asks for a noun | — | every form | — | — | `apps/web/lib/i18n/` unit tests read every label of every form | `ready for the walk` |
| L4 | the two acts make their own row | — | — | — | — | `module-9-left-and-standing.live.spec.ts`, `module-15-*.live.spec.ts` | `ready for the walk` |
| L5 | the act that failed once | — | — | — | — | see «The act of module 11» below | `ready for the walk` |

### Part 2

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | the agreement splits this office's commission on a policy; the insurer still owes the office all of it | `POST`/`PATCH /co-brokerage-agreements` · `GET`/`POST /co-brokerage-agreements/:id/policies` · `GET /partner-shares/policies/:id` | `/co-brokerage`; the card on `/policies/[id]`, `/invoices/[id]` and the opportunity | 2 | `co-brokerage.manage` (read: also `co-brokerage.read`, `partner-share.read`, `partner-share.pay`) | S «items 1 · 4 —», «items 1 · 2 —» | `ready for the walk` |
| 2 | his share is owed when the commission is received, in proportion; a payment has a voucher and his invoice; a reversal reverses both | `GET /partner-shares` · `GET /partner-shares/partners/:id` · `POST …/payments` · `POST …/given-back` · `POST /partner-shares/payments/:id/invoice` · `GET …/invoice/file` · `PUT …/tax-number` | `/partner-shares`, `/partner-shares/[id]`; `/cheques` (a cheque to a partner); the bell and the day home | 2 · 3 | `partner-share.read` · `partner-share.pay` | S «item 2 —» (three acts) | `ready for the walk` |
| 3 | nothing crosses to another office | every route above answers another office 404 | another office's `/partner-shares` | 2 | the same codes in the other office | S «item 3 —» | `ready for the walk` |
| 4 | not a hundred: refused; fixed after issuing; changed only by a later signed agreement | `PATCH /co-brokerage-agreements/:id` · `POST …/policies` · `POST …/policies/:splitId/withdraw` | `/co-brokerage` | 2 | `co-brokerage.manage` | S «items 1 · 4 —», «item 4 —» (two acts) | `ready for the walk` |
| 5 | the statement per partner, Excel and PDF; a policy held through another broker is not on it | `GET /partner-shares/partners/:id` · `…/file?format=xlsx` · `…/file?format=pdf` | `/partner-shares/[id]` | 3 | `partner-share.read` | S «item 5 —» | `ready for the walk` |

### The four standing checks (decision 237)

| check | live act | state |
|---|---|---|
| an old session past the step-up limit | K «an office of combined duties, in an old session» | `ready for the walk` |
| an office registered today, from the provider's own screen | K «an office registered today» | `ready for the walk` |
| an office of combined duties | K «an office of combined duties, in an old session» | `ready for the walk` |
| the api's log without customer data | K «the api's log names no customer and no partner» | `ready for the walk` |

## Routes and buttons, compared

| route | where it is pressed |
|---|---|
| `GET /partner-shares` | the list `/partner-shares`; the partner box of a written cheque |
| `GET /partner-shares/partners/:id` | the statement `/partner-shares/[id]` |
| `GET /partner-shares/partners/:id/file` | «نزّل الكشف إكسل» and «نزّل الكشف PDF» on the statement |
| `PUT /partner-shares/partners/:id/tax-number` | «سجّل رقمه الضريبي» |
| `POST /partner-shares/partners/:id/payments` | «سجّل دفعة له» |
| `POST /partner-shares/partners/:id/given-back` | «سجّل ما أعاده», shown only when he owes the office |
| `POST /partner-shares/payments/:id/invoice` | «سجّل فاتورته», on a payment that has none |
| `GET /partner-shares/payments/:id/invoice/file` | «افتح الملف», beside an invoice with a file |
| `GET /partner-shares/policies/:id` | the card «عمولة مشتركة مع وسيط آخر» |
| `GET /co-brokerage-agreements/:id/policies` | the list in «اقسم عمولة وثيقة» |
| `POST /co-brokerage-agreements/:id/policies` | «اقسم عمولة وثيقة» |
| `POST /co-brokerage-agreements/:id/policies/:splitId/withdraw` | «أزِلها», before the policy is issued |

The two sets are equal. Cancelling a payment's voucher has no button here: it is asked for and approved on the trust
account's papers, as for every voucher (`/trust-account`).

## What the first engineer posts from

| movement (`MoneyMovementKind`) | from | to |
|---|---|---|
| `PARTNER_SHARE_PAID` | the office | the partner |
| `PARTNER_SHARE_PAID_RETURNED` | the partner | the office |
| `PARTNER_SHARE_GIVEN_BACK` | the partner | the office |
| `PARTNER_SHARE_GIVEN_BACK_CANCELLED` | the office | the partner |

In the ledger's list (`LedgerEventKind`): `PARTNER_SHARE_OWED`, `PARTNER_SHARE_CORRECTED` and the four above. The debt
itself is no movement of money: it is `PartnerShareMovement`, posted by `ledger_parts()` as owed and corrected.

## The act of module 11 (Left 5) — 2027-01-01

`module-11-rights.live.spec.ts`, «item 13», failed once in module 17's full walk: a line of the menu was pressed after a
reload, and the page opened was not its page. No cause was written then.

| how it was run | result |
|---|---|
| twenty times, with the api's and the web's unit tests running beside it the whole time | 20 passed |
| twenty times, alone | 20 passed |

**What is most likely, and not proved for that one run.** A menu group slides open, and the act pressed a line while it
was still moving. Measured apart from the act, 2 presses of 45 made 60 ms into the slide landed on the next line. The
acts now wait for the slide to end (`openMenuGroup`). ⚠️ A person who presses a line while the group slides can land on
its neighbour too; nothing is written by it, and one press brings the right page.

## What the runs, the pictures and two independent readings found — 2027-01-01

Every row was green before it was found. Each has its test now.

| # | what was wrong | where its test is |
|---|---|---|
| F1 | a commission taken back inside a settlement was read as money received, so the partner was owed before the insurer paid | `partner-share.config.spec.ts` · `module-13-partner-share.e2e-spec.ts` |
| F2 | one transfer recorded twice paid him twice; and a cheque he gives back could be recorded twice | the same e2e file; the database refuses it too |
| F3 | a reduction of a commission paid before the ledger, withdrawn later, never returned to him; a whole cancellation left him his part of what was earned since | both files |
| F4 | the licence number of another partner answered a fault of ours instead of a sentence | the e2e file |
| F5 | a share taken back today carried the day of an older correction | `partner-share.config.spec.ts` |
| F6 | a life policy opened his general account | the e2e file and the fixtures |
| F7 | a split taken off before issuing was shown as replaced | the live act «item 4» |
| F8 | found in the repair of F1: a payment in part went to the wrong commission once a line was made smaller | `partner-share.config.spec.ts` |
| F9 | a credit for a line the insurer had not paid yet was read as money for another line of the policy | `partner-share.config.spec.ts` |
| F10 | the page of a partner this office does not have offered two files | the live act «item 3», its picture |
| F11 | the notice of a new permission did not name every route it opens | `new-permission-mark.config.spec.ts` |
| F12 | the example chart of accounts of module 14 had no account for a partner's share, so its rule could not be set from the example | the live act of module 14 «item 2», with two accounts more (2600, 5500) |
| F13 | the live act of module 14 that compares the ledger with the commission's statement forgot what an insurer is owed back; both figures were right | that act, which takes both now |

⚠️ **Known and left:** question 11. A commission of one policy taken back against another policy's, in a settlement paid
before the first policy's own, is received for the second one; the commission's ledger says the same.

## The full live walk — 2027-01-01

One version (`18570d40`), one database built from nothing, one run from beginning to end, and no change to the code
while it ran: **545 acts · 543 passed · 0 failed · 2 skipped · 0 not run** (3.8 hours). What was committed after it is
this paper and one row of `CLAUDE.md`.

| skipped | why | then |
|---|---|---|
| module 18, «a copy of the office's data whose period ended says that its file was deleted» | a copy is deleted the night after its last day, and no route runs that night's work; skipped in the earlier walks too | proved by the api's own test only |
| module 10, «items 9 and 10», its last part: a claim on another line shows no reference periods | the act reads the FIRST PAGE of the claims only, and on this database that page held motor claims alone. The demo held claims on other lines. A fault of the act, not of the system | its file was run again on the same version and the same database: 17 of 17, this act with them. ⚠️ The act itself is NOT repaired here, because a change would have begun the walk again: it can be skipped again on another database |

An earlier run, on `95368652`, was not counted: 545 acts · 533 passed · 1 failed · 1 skipped · 10 not run. The one was
module 14's «item 2»: the example chart of accounts had no account for a partner broker's share, and the ten follow it
in its file. Both files of module 14 were repaired and the walk began again from nothing.

## What was not built, and why — 2027-01-01

- **A share fixed as a sum of money** (question 9): the brief asks for percentages that come to a hundred.
- **A share beside the commission in the commission reports** (question 8): they show what the insurer owes and paid.
- **Any message to the partner**, and any way for him to see his statement: the office hands him the file.
- **Anything that joins him to an office on this platform** (224/1).

