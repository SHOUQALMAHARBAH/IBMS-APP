# Module 19, part 2 — the insurer's portal, issuing: what the coordinator walks (2026-12-30)

**Built 2026-12-30** under `docs/forms/brokerage-gate-ins-brk-pr-001.md` (tasks 9 to 13, sections 16 to 19) and owner
decisions 212, 218, 221, 222, 225, 241 and 243. Part 1 (pricing) is `docs/module-19-walk.md`. Every row below is `open` or
`ready for the walk` (decision 206); nothing closes in this repository.

**The rule of the module:** the company states, the office accepts or sends back. No figure the company stated is edited in
the office, no policy leaves before the customer chose its price, and every amount is gross.

## ⚠️ What this walk cannot show, said first

- **A delivery that failed.** The policy is written and marked delivered by one act, so nothing on a screen can make it
  fail. The retry is proved by `module-19-issuing.e2e-spec.ts`, which breaks the delivery on purpose, and its screen by
  `module-19-company-issuing.spec.ts`, on made-up data.
- **«أرسل له بالبريد» reaching a mailbox.** No demo office has a mailbox connected, and connecting one needs a credential.
  The walk shows the text, its editing, and why the button is off. The sending, its failure and the record written only after
  it are proved by `module-18-left-d.e2e-spec.ts` against a test mail server.
- **The money of a returned policy whose invoice holds a payment.** The refusal and its words are proved by the api test.
- **The remittance to the insurer.** It is module 8's, built by the first engineer. This module only hands it the three
  figures, through the one computation both share (`finance/insurer-share.ts`).

## Who signs in — 2026-12-30

On a database built by `scripts/rebuild-walk.sh`. Each company signs in at its own address.

| who | what this module gives them |
|---|---|
| `demo.underwriter@demo-insurer-one…` | prices, fills the policy, answers papers, sends the renewal notice |
| `demo.approver@demo-insurer-one…` | issues, answers a change or a cancellation, opens a medical report, writes receipts, edits the company's card |
| `demo.approver@demo-insurer-two…` | the same alone: that company declared one person |
| `demo.placement@office-a…` | sends, uploads the paper asked for, receives the policy, asks for a change |
| `demo.sales@office-a…` | records that the customer agreed to an amended price |
| `demo.policyIssuance@office-a…` | receives the policy or sends it back; the office's own check |
| `demo.finance@office-a…` | the invoice of three figures |
| `demo.manager@office-c…` | all the office's steps in an office of combined duties |

**Five new permission codes, all the company's own, in the demo companies only:** `gate.policy.issue` ·
`gate.medical-document.read` · `gate.renewal-notice.send` · `gate.receivable.record` · `gate.company-profile.manage`.
No role in a real company or office holds them and no new-organization template names them. The office got no new code.

## What existed before — measured on `main` = `a166a9b7`

| # | Item | What was there | What was missing |
|---|---|---|---|
| 1 | the rest of the states | eleven states, ending at «selected», «not selected», «declined», «expired», «cancelled» | issuance pending, policy issued, sent to the broker, completed |
| 2 | checks before issuing | the amendment after the choice, with its reason and a new approval | the eight checks; the customer's own agreement to an amended price |
| 3 | no policy without a request, a valid quotation and the choice | nothing to guard, because no policy existed in the portal | the refusal, on the route and in the database |
| 4 | the company issues | — | everything |
| 5 | it lands in the office | module 7's policy, its content of art. 7, its persons, its file, its instalments and its invoice, all typed by an employee | the landing, the mark, the return |
| 6 | number and delivery | the office's own refusal of an exact duplicate | the company's number across its offices; delivery and its retry |
| 7 | endorsements and cancellations | module 7's, typed from the company's paper | the company's answer |
| 8 | the financial notice | — | everything |
| 9 | papers | the information request of part 1, answered in text and boxes | naming a paper, uploading it, the medical code |
| 10 | the company's rest days and details | the rest days on the OFFICE's record of the insurer | the company's own card |
| 11 | figures that need a policy | four figures of part 1 | these four |
| 12 | the renewal notice | module 18's notice, recorded by hand | the company sending it |

## The completion table (decision 226 item 1)

An empty cell means not done. «clicks» are counted from the first screen through the menu. `F` is
`module-19-issuing-full-act.live.spec.ts`, `I` is `module-19-issuing-items.live.spec.ts`, `C` is
`module-19-issuing-standing-checks.live.spec.ts`, `L` is `module-18-left-d.live.spec.ts`.

### Issuing

| item | what | api route | screen | clicks | permission code | live act | state |
|---|---|---|---|---|---|---|---|
| 1 | four more states, each with who and when | `POST /company-gate/requests/:id/issuance/start` · `…/issue` · `POST /rfq-gate/policies/:id/receive` | company: «الطلبات الواردة» › the request › «إصدار الوثيقة» and «السجلّ»; office: the request › the company's line | 3 · 3 | `gate.policy.issue` · `policy.issue` | «items 1 · 4 —» and «items 1 · 5 —» in `F` | `ready for the walk` |
| 2 | eight checks against the chosen quotation; a difference stops the issue until an amendment the customer agreed to | `GET …/issuance` · `POST …/issue` · `POST /rfq-gate/quotations/:id/customer-agreed` | company: «إصدار الوثيقة»; office: the company's line | 3 · 3 | `gate.policy.issue` · `client-decision.capture` | «item 2 —» in `F` and in `I` | `ready for the walk` |
| 3 | no policy without a request, a valid quotation and the choice | the same, and the database's own trigger | «إصدار الوثيقة» says what is missing | 3 | `gate.policy.issue` | «item 3 —» in `I` | `ready for the walk` |
| 4 | the company writes the policy and its file; one prices, another issues, unless one person was declared | `PUT …/issuance/draft` · `POST …/issue` | «إصدار الوثيقة» › the policy's form | 4 | `gate.policy.issue` | «items 3 · 4 · 6 —» in `F`, «item 4 —» in `I` | `ready for the walk` |
| 5 | it lands as an ordinary policy with its file, instalments and invoice; the office edits nothing the company stated and sends a mistake back with its reason | `GET /rfq-gate/rfq-insurers/:id/issuance` · `POST …/policies/:id/receive` · `…/return` · `GET …/office-policies/:id` | the request › the company's line; `/policies/:id` › what the company stated | 3 · 2 | `policy.issue` · the return: `policy.issue` or `policy.check` | the four acts of «item 5» in `F` | `ready for the walk` |
| 6 | a number already used is refused; delivery and its retry | `POST …/issue` · `POST /company-gate/policies/:id/send-again` | «إصدار الوثيقة» | 3 | `gate.policy.issue` | «item 6 —» in `I`; the failed delivery: `module-19-issuing.e2e-spec.ts` | `ready for the walk` |
| 7 | a change and a cancellation, asked in the office, answered by the company | `POST /rfq-gate/endorsements/:id/send` · `POST /company-gate/changes/:id/answer` | `/policies/:id` › the changes; company: «تغييرات بانتظار الردّ» | 3 · 2 | `endorsement.create` · `gate.policy.issue` | «item 7 —» in `F` and in `I` | `ready for the walk` |
| 8 | each side its own amount, gross | `GET /company-gate/policies` · `POST …/receipts` · `POST /company-gate/receipts/:id/withdrawal` | company: «الوثائق الصادرة»; office: `/policies/:id` | 2 · 2 | `gate.request.read` · `gate.receivable.record` | «item 8 —» in `F` | `ready for the walk` |
| 9 | the paper is named, uploaded, opened; a medical one by its code | `POST …/information-requests` · `POST /rfq-gate/information-requests/:id/answer` · `GET /company-gate/documents/:id/file` · `GET /rfq-gate/documents/:id/file` | company: «طلبات المعلومات»; office: the company's line | 3 · 3 | `gate.medical-document.read` · `claim.medical-document.read` for a medical one | «item 9 —» in `I` | `ready for the walk` |
| 10 | the company's own details and rest days, read by its offices | `GET` · `PUT /company-gate/card` | company: «بيانات الشركة وأيام العطلة»; office: `/insurers/:id` | 2 · 2 | `gate.company-profile.manage` | «item 10 —» in `I` | `ready for the walk` |
| 11 | four figures of the company's own rows | `GET /company-gate/policy-figures` | company: «المؤشرات» | 2 | `gate.figures.read` | «item 11 —» in `I` | `ready for the walk` |
| 12 | the renewal notice from the portal; judged by the day it was sent | `POST /company-gate/policies/:id/renewal-notices` | company: «الوثائق الصادرة»; office: `/renewal-cases/:id` › «المواعيد والإبلاغ» | 3 · 3 | `gate.renewal-notice.send` | «item 12 —» in `I` | `ready for the walk` |

### Left from module 18 (decision 243)

| item | what | api route | screen | clicks | permission code | proof | state |
|---|---|---|---|---|---|---|---|
| L1 | «يُعتبر مقبولاً حكماً», the law's own word | — | the renewal's request tab | 3 | — | `renewal-words.test.ts`, against the law's own line | `ready for the walk` |
| L2 | «أرسل له بالبريد» | `GET /policies/:id/end-notices/message` · `POST …/send` | the renewal; `/policies/:id` | 3 | `renewal.notice.record` | «items 2 and 3 —» in `L`; the sending: `module-18-left-d.e2e-spec.ts` | `ready for the walk` |
| L3 | a mistaken statement is withdrawn; both rows stay | `POST /renewal-cases/:id/statements/withdrawals` | the renewal's terms tab | 3 | `renewal.manage` | «items 2 and 3 —» in `L` | `ready for the walk` |
| L4 | a notice carries a limit, an amount or a peril that was not there | `POST /renewal-cases/:id/insurer-notices` | the renewal's dates tab | 4 | `renewal.notice.record` | «items 4 and 7 —» in `L` | `ready for the walk` |
| L5 | the repairs whose tests were weak | — | — | — | — | below | `ready for the walk` |
| L6 | `GET /renewal-cases`, `listRenewalCases` and «90 يوماً افتراضياً» are gone | — | — | — | — | `module-18-left-d.e2e-spec.ts` | `ready for the walk` |
| L7 | the late notice opens the violations of that policy | `GET /insurer-violations` | the renewal → `/regulator-returns` › violations | 4 | `insurer-violation.manage` or its reading code | «items 4 and 7 —» in `L` | `ready for the walk` |
| L8 | «مُحيت الورقة» after an erasure | `GET /consent-records` | `/consent` | 2 | `consent.manage` | `module-11-erasure.e2e-spec.ts`; the screen: `consent.spec.ts` | `ready for the walk` |
| L9 | a lead stays erased after a restore | the command `db:erasures:reapply` | — | — | — | `module-11-erasure.e2e-spec.ts` | `ready for the walk` |
| L10 | `main`'s checks after module 18 | — | — | — | — | below | `ready for the walk` |

**L5, measured.** The old code was put back under each test and the test was run. F10, F11 and F12: their tests fail on the
code before the repair, for the reason they name. F16, F17 and F18 have a test each now, and each fails without its repair.

**L10, measured on `a166a9b7`.** `docker (web)` success · `frontend` success · `backend` success · `docker (api)` success ·
`analyze (javascript-typescript)` success. The sixth name on a pull request, `CodeQL`, is no separate check on `main`: it
shows there as a workflow run, `completed` · `success`, beside `CI`, `completed` · `success`.

### The four checks asked of every module (decision 237)

| # | Check | How it is proved | What it found | State |
|---|---|---|---|---|
| S1 | an old session, the office's | «an office registered today —» in `C` receives the policy after the limit has passed | nothing | `ready for the walk` |
| S1-company | an old session, the company's | «an account of the company on a session past the limit —» in `C`: ten minutes are really waited, an act that asks for the proof says so, and the company's own acts go on | nothing | `ready for the walk` |
| S2 | an office registered today | the same act registers one on the provider's own screen and links it to a company | nothing | `ready for the walk` |
| S3 | combined duties, one person | the same office, and «an office of combined duties —» in `C` | 🔴 demo office C was linked to no company, so its one person had nothing to receive | `ready for the walk` |
| S4 | the api's log | «the api’s log names no customer —» in `C`, for an account of the office and one of the company | nothing | `ready for the walk` |

## Routes and screens, compared — 2026-12-30

Twenty-four new routes, and each has the client function that calls it and the control that presses that function. No new
route is without a screen and no new button is without a route. One route is gone: `GET /renewal-cases`, with its client
function.

| route | client function | where it is pressed |
|---|---|---|
| `GET /company-gate/requests/:id/issuance` | `companyGetIssuance` | «إصدار الوثيقة» of a request |
| `POST …/issuance/start` | `companyStartIssuance` | the same |
| `PUT …/issuance/draft` | `companySavePolicyDraft` | the policy's form |
| `POST …/issuance/issue` | `companyIssuePolicy` | the policy's form |
| `POST /company-gate/policies/:id/send-again` | `companySendPolicyAgain` | the versions below it, only when a delivery failed |
| `GET /company-gate/documents/:id/file` | `companySaveDocument` | «طلبات المعلومات» |
| `POST /company-gate/changes/:id/answer` | `companyAnswerChange` | «تغييرات بانتظار الردّ» |
| `GET /company-gate/policies` | `companyListPolicies` | «الوثائق الصادرة» |
| `POST …/policies/:id/renewal-notices` | `companySendRenewalNotice` | the policy's side panel |
| `POST …/policies/:id/receipts` | `companyRecordReceipt` | the same |
| `POST /company-gate/receipts/:id/withdrawal` | `companyWithdrawReceipt` | the same |
| `GET /company-gate/policy-figures` | `companyGetPolicyFigures` | «المؤشرات» |
| `GET /company-gate/card` | `companyGetCard` | «بيانات الشركة وأيام العطلة» |
| `PUT /company-gate/card` | `companySaveCard` | the same |
| `GET /rfq-gate/rfq-insurers/:id/issuance` | `officeIssuance` | the company's line in a request |
| `POST /rfq-gate/quotations/:id/customer-agreed` | `officeCustomerAgreed` | the same |
| `POST /rfq-gate/policies/:id/receive` | `officeReceivePolicy` | its receiving panel |
| `POST /rfq-gate/policies/:id/return` | `officeReturnPolicy` | its return panel, and the policy's own page |
| `GET /rfq-gate/office-policies/:id` | `officeStatedOnPolicy` | `/policies/:id` and its changes |
| `POST /rfq-gate/endorsements/:id/send` | `officeSendChange` | the policy's changes |
| `GET /rfq-gate/documents/:id/file` | `officeSaveDocument` | the papers on the company's line |
| `GET /policies/:id/end-notices/message` | `readPolicyEndMessage` | «أبلغ العميل» › by mail |
| `POST /policies/:id/end-notices/send` | `sendPolicyEndMessage` | the same |
| `POST /renewal-cases/:id/statements/withdrawals` | `withdrawRenewalStatement` | the renewal's terms tab |

Three routes of part 1 carry more than they did: `POST /rfq-gate/information-requests/:id/answer` takes papers,
`POST /rfq-gate/rfq-insurers/:id/application` takes the period, and `POST /company-gate/requests/:id/information-requests` names
papers.

## What the database itself refuses

A policy with no chosen, valid and approved quotation the customer agreed to · an accepted policy with no arrival · a number
the company used on another policy · a new price after the customer chose, unless it is an amendment · an office policy that
moves on while it is back with its company · a second renewal notice row for one sending · any change to a policy, a delivery,
an event or a paper already sent. The isolation proof of part 1 runs again over every new table:
`module-19-part-2-isolation.e2e-spec.ts` reads as the api's own role, plants a broken policy and is caught. **No existing
tenant policy was widened.**

## What was found and repaired

| # | what was wrong | found by | its test |
|---|---|---|---|
| R1 | 🔴 module 11's erasure wrote over the COMPANY's own copy of a request; what a company received is its own record (decision 239) | reading | `module-19-part-2-isolation.e2e-spec.ts` |
| R2 | 🔴 an «extension» could carry a new price: the flag came from the browser (part 1) | reading | `module-19-review.e2e-spec.ts` |
| R3 | 🔴 whoever approved a price at the company was shown its premium and not its cover, and the price form had no box for limits (part 1) | reading | `module-19-company-issuing.spec.ts` |
| R4 | 🔴 a company's renewal notice sent before the office's renewal opened never appeared | reading | `module-19-after-issue.e2e-spec.ts` |
| R5 | 🔴 the company's rest days and details were saved and its offices did not see them | using it | «item 10 —» in `I` |
| R6 | 🔴 a price the company was writing while the customer chose could be approved after it, as an ordinary price: the policy was then compared with a price nobody chose | an independent review | `module-19-review.e2e-spec.ts` |
| R7 | 🔴 a price rewritten by a second person kept the first one's name, so whoever wrote the figures could approve or issue them | the review | the same |
| R8 | 🔴 a policy received whose invoice failed half way was left with no schedule and could not be received again | the review | the same |
| R9 | 🔴 the office could type another figure on a change of a company's policy | the review | `module-19-after-issue.e2e-spec.ts` |
| R10 | one renewal notice the office's record would not take held up every notice after it | the review | the same |
| R11 | a company could name an insured life on a line that has none, and the office's record refused the whole policy | the review | `module-19-review.e2e-spec.ts` |
| R12 | a new invoice could be raised on a policy that was back with its company | the review | the same |
| R13 | the office's own check could finish on a policy at the moment it was sent back | the review | the same, and the database refuses it |
| R14 | a change sent to the company and not marked in the office could not be sent again | the review | `module-19-after-issue.e2e-spec.ts` |
| R15 | a corrected policy lost the receipts and the renewal notice written on its earlier version | the review | `module-19-review.e2e-spec.ts` |
| R16 | «today» was read in universal time: refused for three hours after midnight in Jordan | the review | `gate-issue.config.spec.ts` |
| R17 | a colleague who may not see a customer could open the papers sent about him through the portal | the review | `module-19-review.e2e-spec.ts` |
| R18 | a request's page ran past a phone's window: three tables (the companies, the correspondence, the quotations) and a hidden file box stood 123 to 268 points outside it (older than this module) | the live acts | `module-19-office-issuing.spec.ts` |
| R19 | demo office C was linked to no company, so its one person had no company's policy to receive | the demo rebuilt from nothing | «an office of combined duties —» in `C` |
| R20 | a cancellation was headed by its stored code, «cancellation», in the changes of a policy (older than this module) | the pictures | `stored-value-words.test.ts`, and «item 7 —» in `I` |
| R21 | on a request's page the policy that had arrived stood below the companies nothing was sent to, and the price's total had no fils | the pictures | — (order and wording, seen in the pictures) |
| R22 | the line «the terms got worse», raised by a notice the company sent through its portal, named an employee of the office who had recorded nothing | the pictures | `module-19-after-issue.e2e-spec.ts`, `module-18-renewal-record.spec.ts` |
| R23 | part 1's own test planted a weaker database rule and put back an OLDER one than it had found, so every test after it ran without this module's rule | the checks on GitHub | `module-19-isolation.e2e-spec.ts` compares the rule word for word, before and after |
| R24 | on a change's card «سحب السجل» was drawn as the main act and touched the button beside it (older than this module) | the pictures | the budgets of `check:raw-controls` and `check:inline-styles` |
| R25 | the heading «بيانات العقد» stood over nothing when the company had written none of them; it says so now | the pictures | `module-19-office-issuing.spec.ts` |
| R26 | an employee who reported a claim with a loss date outside the cover read «هذا السجلّ مضى عن الحدّ الذي يُلغى قبله», a sentence about cancelling a record (older than this module). It names the date now: before the cover, after it, or not covered that day | the full live walk | `claim.e2e-spec.ts` reads the code of each |
| R27 | a test of this module returned an untyped answer, and the lint step of the checks refused it | the checks on GitHub | `npm run lint` |
| R28 | eight more refusals carried the same wrong sentence about cancelling a record: a password against the rules, an insurer with neither a catalogue entry nor both names, a retention period under the legal minimum, an erasure stopped by blocked records, a customer message by another channel or in another language, a recommendation sent or printed before its approval or its disclosure (all older than this module; done here on the owner's word). Each says its own reason now | reading every use of the code | one test per place asserts the code by name |

## The full live walk — one tree, one database

The branch after its last merge with `main` (module 8 in it), at `5ceb355a`. A database built from nothing (every
migration, both seeds, the demo and its top-up), and every live file on it once, in five parts, one after another.
`main` has not moved since, so no rebase came after it.

| part | acts | passed | failed | skipped | not run |
|---|---|---|---|---|---|
| 1 — modules 18 and 11 | 58 | 57 | 0 | 1 | 0 |
| 2 — modules 10, 12, 13 | 80 | 54 | 3 | 0 | 23 |
| 3 — modules 15, 16, 19 | 108 | 108 | 0 | 0 | 0 |
| 4 — modules 3, 4, 6, 7, 8 | 93 | 93 | 0 | 0 | 0 |
| 5 — all the others | 125 | 124 | 1 | 0 | 0 |
| **all** | **464** | **436** | **4** | **1** | **23** |

| what failed | why | what was done |
|---|---|---|
| module 10's full act, «reported · sent · papers asked…» | the act took a motor policy whose cover starts in 2027. 🔴 And the sentence the employee read was the wrong one (R26) | the act takes a policy already in cover; the sentence is repaired in the product |
| module 10's «item 1 — the record offers no assessment and no settlement…», and the 16 after it did not run | the same policy | the same |
| module 12's «items 2 and 3 — a check that could not run reads «غير محدَّدة»…», and the 7 after it did not run | the act took a file nobody had screened yet | it takes a file whose check ran and could not finish |
| «one person approves a KYC file alone…» (the one-account office) | the act took a company with no recorded owner, which the product refuses in words, as it should | it takes a person's file |

**Skipped, by name:** the second act of `module-18-left-a.live.spec.ts`, an office copy whose file was deleted: a copy
lives one day at the least, so a database built the same day holds none.

Then, on the same database and at `a2ea067a` (the repairs above and the eight sentences of R28 were written after the
walk), the four files that had failed were run again with this module's own acts and one file of module 18's: 53 acts, 51
passed. The four failed acts and the 23 that had not run are among the 51. ⚠️ Two failed, in the one-account office: «one
person approves a recommendation alone» and «one person closes a complaint alone». The demo leaves one of each to act on,
and both acts had passed in part 5 and used it up; a second run on the same database finds none.

## What was not built, and why — 2026-12-30

- **A change or a cancellation started by the company.** The message says «go through the same path», which starts in the
  office. A question (13).
- **A second person at the company for a change's answer.** A question (10).
- **A receipt of the company matched to the office's remittance.** Neither side reads the other's money (item 8); the
  remittance is module 8's.
- **The invoice without a commission rate.** Decision 241 gives it to module 9; until then it waits on the invoices screen
  and says why.
- **Automatic sending of anything.** Nothing leaves by itself, by decision 243/2.
- **The source's example of net recording** (150 · 170 · 20), by the message itself.

## The questions

`docs/questions-for-owner-module-19-part-2.md`: twenty-three, each with the default that is built.
