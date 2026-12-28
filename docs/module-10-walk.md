# Module 10 — claims in the light form: what the coordinator walks (2026-12-25)

**Built 2026-12-25** under «قرارات ٩ تشرين الأول» رقم ٤١ ورقم ٤٣ and owner decisions 188, 211, 212,
223 and 226. Every row below is `ready for the walk` or `open` (decision 206); nothing closes in
this repository.

**The owner's sentence the module is built from:** «المطالبات مش شغل الوسيط. الوسيط إله بس يعرف إنه
لهذا العميل مطالبة ويتبع إيش صار فيها».

## Who signs in — 2026-12-25

The demo office, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).
Password: the one `DEMO_PASSWORD` was given; never written here.

| account | role | what it holds for this module |
|---|---|---|
| `demo.claims` | claims officer | reads, reports, sends, papers, decision, tells the customer, adjuster, closes, medical papers, the «راكد» limit |
| `demo.sales` | sales | reads his own customers' claims, reports, tells the customer |
| `demo.manager` | branch manager | reads all, passes a claim to another employee, writes the list of required papers |
| `demo.finance` | finance | **no claim code at all** — the «without» account |
| `demo.officeAdmin` | office administrator | the role screen only |

**The six new permission codes are held in the two demo offices only** — `claim.decision.record` ·
`claim.customer.inform` · `claim.reassign` · `claim.medical-document.read` ·
`claim.required-papers.manage` · `claim.adjuster.record`. No role in a real office holds one and
none is in the new-office administrator's list. The three retired codes (`claim.assess`,
`claim.settle.approve`, `claim.settle.second-approve`) stay on the roles that held them and read
«لا يفعل شيئاً اليوم».

## The completion table (decision 226 item 1) — 2026-12-25

One row per numbered item of the brief. «clicks» start at the home page. The live tests are in
`apps/web/e2e/live/module-10-claims-full-act.live.spec.ts` (**F** — one claim from its report to
its closure) and `apps/web/e2e/live/module-10-claims-items.live.spec.ts` (**I** — one act per
item). Neither uses `page.route`.

| # | what was asked | state | API route | screen | the clicks from home | code | live test |
|---|---|---|---|---|---|---|---|
| 1 | The office no longer assesses, approves or settles; the buttons are gone and the write routes answer a named refusal; old settlements stay readable | ready for the walk | the six closed routes: `POST /claims/:id/registration` · `…/assessment/submit` · `…/assessment/adjuster-progress` · `…/assessment/decision` · `…/settlement` · `…/settlement/second-approve`; the old settlement is read by `GET /claims/:id/file` | `/claims/[id]` | المطالبات → a claim → «المتابعة»: no assessment or settlement button; on a claim settled before the change, the block «تسوية سُجِّلت قبل هذا التغيير» | `claim.read` to see; the closed routes keep their old codes | **I** «item 1 — the record offers no assessment and no settlement, and the six closed routes answer their named refusal» |
| 2 | Six light states; every old row mapped by migration, counted, none lost; the history keeps the old words | ready for the walk | `GET /claims` (`stage=`), `GET /claims/:id/file` | `/claims`, `/claims/[id]` | المطالبات → the state strip → a state; a claim → «السجلّ» | `claim.read` | **I** «item 2 — the list is the six light states, and a state chosen from it filters the list»; **F** (the history's words) |
| 3 | The figures read the amount the company approved, falling back to the old settlement; the same before and after | ready for the walk | `GET /dashboards/claims`, loss ratio, profitability, executive, insurer performance | `/dashboards/claims` | لوحات المعلومات → المطالبات | `dashboard.claims.read` | **I** «item 3 — the claims dashboard still answers, from the amount the company approved». The equality itself is the api suite's: `module-10.e2e-spec.ts` |
| 4 | The retired codes stay on old roles and are marked as no longer used; nothing granted | ready for the walk | `GET /admin/permissions` | `/settings/roles` | الإعدادات → الأدوار → «+ دور جديد» → «المطالبات» | `role.read` | **I** «item 4 — the three retired codes are still in the matrix, each saying it does nothing today» |
| 5 | The company's decision as it arrived: decision, date, amount, reason, paper; a refusal or part approval needs the reason; a correction is a new row | ready for the walk | `POST /claims/:id/company-decisions` · `GET …/company-decisions/:decisionId/paper` | `/claims/[id]` | المطالبات → a claim → «سجّل قرار الشركة»; then «صحّح قرار الشركة» | `claim.decision.record` | **I** «item 5 — a refusal needs the company’s reason under its box; a corrected decision is a new row and the first stays»; **F** |
| 6 | Telling the customer is stamped: who, when, channel, what; no stamp, no «بُلِّغ العميل»; the day home shows decided claims not yet told | ready for the walk | `POST /claims/:id/customer-notices` · `GET /home` | `/claims/[id]`, the home page | الرئيسية → «مطالبات قرّرت فيها الشركة ولم يُبلَّغ العميل» → «بلِّغ العملاء» → a claim → «سجّل تبليغ العميل» | `claim.customer.inform` | **I** «item 6 — the day home shows the decided claim whose customer was not told, and leads to it»; **F**. The refusal without a stamp is the api suite's and the database's own trigger |
| 7 | A responsible employee on every claim: the reporter, until a holder of the code passes it on with a reason; on the list, the record and his day home; a leaver's open claims pass on; old claims say they have none | ready for the walk | `POST /claims/:id/responsible` · `GET /claim-settings/assignable-users` · `GET /claim-settings/open-claim-holders` · `POST /claim-settings/hand-over` | `/claims`, `/claims/[id]`, `/settings/claims` | المطالبات → a claim → «انقل إلى موظف آخر»; الإعدادات → إعدادات المطالبات → «نقل المطالبات» | `claim.reassign` | **I** «item 7 — the manager passes the claim on with a reason; he cannot decide or tell, and each button says which permission it needs» |
| 8 | Each company's own period for answering a claim, a dated change on its agreement, in its working days; else the office's figure; an open claim keeps its number; «لم يتم الرد في الوقت المحدد» is an alert; «راكد» is the office's own limit | ready for the walk | `POST /insurers/:id/agreement` (`claimResponseDays`) · `GET /claims?late=true` · `GET`/`PUT /claim-settings/stale-limit` | the insurer file's agreement tab, `/claims`, `/claims/[id]`, `/settings/claims` | شركات التأمين → a company → «الاتفاقية» → «تعديل»; المطالبات → «التي لم يتم الرد عليها في وقتها فقط»; الإعدادات → إعدادات المطالبات → «حدّ الركود» | `insurer-agreement.manage` · `claim.read` · `claim.followup.manage` | **I** «item 8 — the record names the company’s period and where the number came from; the agreement holds it as its own dated field» and «the office’s «راكد» limit is saved, and is still there after leaving and coming back»; **F** (late). Three companies with three periods: the api suite |
| 9 | The 14 days start on the day the company holds the papers complete, recorded as its own field; without it the count does not start and the screen says what is missing; calendar days | ready for the walk | `POST /claims/:id/papers-complete` · `GET /claims/:id/file` | `/claims/[id]` | المطالبات → a motor claim → «سجّل اكتمال الأوراق عند الشركة» | `claim.document` | **I** «items 9 and 10 — …»; **F** (not started, then passed) |
| 10 | The six vehicle-claim periods beside a motor claim, rows of the legal-values register, shown and not editable, the source named and the article and page empty | ready for the walk | `GET /claims/:id/file` (`motorReference`) · `GET /legal-values` | `/claims/[id]`, `/legal-values` | المطالبات → a motor claim → «الأوراق» → «مهل مطالبات المركبات (للعلم)» | `claim.read` | **I** «items 9 and 10 — a motor claim shows the six reference periods, read-only, each saying its text is not held; another line shows none» |
| 11 | Required papers per line that the office edits, with what is missing; files in the existing encrypted store; a medical report only for its code | ready for the walk | `GET`/`POST /claim-settings/required-papers` · `DELETE /claim-settings/required-papers/:id` · `POST /claims/:id/papers` · `GET /claims/:id/papers/:paperId/file` | `/settings/claims`, `/claims/[id]` → «الأوراق» | الإعدادات → إعدادات المطالبات → «الأوراق المطلوبة»; المطالبات → a claim → «الأوراق» → «أرفق ورقة» | `claim.required-papers.manage` · `claim.document` · `claim.medical-document.read` | **I** «item 11 — the manager writes a required paper; the claim shows it missing; a paper uploaded against it is no longer missing; a medical paper stays shut to a reader without its code» |
| 12 | The loss adjuster as a light record: name, licence number, expiry; an expired licence declared, never blocked | ready for the walk | `PUT /claims/:id/adjuster` | `/claims/[id]` | المطالبات → a claim → «سجّل مسوّي الخسائر» | `claim.adjuster.record` | **I** «item 12 — a loss adjuster with an expired licence is recorded, and the record declares it without blocking anything» |
| 13 | The claims-collection mandate warning — connected by module 4, walked there (`docs/module-04-walk.md`, item 5); money through the office (module 8) | open | — | — | — | — | — |
| P3 | The claims list, the record on one page with its next step, the customer's claims on his file, the reporting form; the claims employee always notified | ready for the walk | `GET /claims` · `GET /claims/:id/file` · `POST /claims` | `/claims`, `/claims/[id]`, `/customers/[id]`, the reporting panel | المطالبات; العملاء → a customer → «المطالبات»; a policy → «إشعار بمطالبة» | `claim.read` · `claim.notify` | **F**; **I** «the customer’s file lists his claim with its company, its state and who is responsible» and «an employee with no claim code is refused the list, and told why» |

**The mandate half of row 13 was connected by module 4 on 2026-12-27; the money half is still `open`.** What was written before that: row 13 is not built, by the brief's own words. The mandate is module 4, which is
not on `main`; whoever merges second connects the warning (the place is named in
`docs/modules/module-10-claims.md`). Money passing through the office and its three working days
are module 8.

**The reporting form itself was not edited.** `NotifyClaimForm` is being edited in the first
engineer's pull request 121; the report still goes through it as it stands, and the claim it
creates lands in «بُلِّغ عنها» with its reporter as the responsible employee.

## Routes and buttons (decision 226 item 2) — 2026-12-25

Every route of this module has a button, and every button a route, **except these eight**, each
declared by name in `scripts/measurements/unreachable-routes.py` (`CLOSED_BY_A_RULING`) and
checked there in both directions:

| route | why it has no button |
|---|---|
| `POST /claims/:id/registration` | closed: answers `CLAIM_REGISTRATION_REPLACED_BY_SEND`. Sending is `POST /claims/:id/sent` |
| `POST /claims/:id/assessment/submit` · `…/adjuster-progress` · `…/decision` | closed: answer `CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK` |
| `POST /claims/:id/settlement` · `…/settlement/second-approve` | closed: answer `CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK` |
| `POST /claims/:id/documents` | closed since decision 229 answer 9: answers `CLAIM_DOCUMENT_ROUTE_REPLACED`, its body unread. A paper is uploaded through `POST /claims/:id/papers`. (Until that answer this row read «live, with no button … question 9; default built: left as it is».) |
| `POST /claims/:id/follow-up-alerts/:alertId/resolve` | **live, with no button**, by decision 229 answer 12: the old alert and «حلّ» left the screens and the rows stay as history. A button that comes back fails the measurement by name |

## The migration, on a copy of the demo data — 2026-12-25

`20270124100000_module_10_light_claim_states`, run on a copy of the demo database
(`m10_copy`), rows counted before and after:

| old state | rows | became |
|---|---|---|
| `REGISTERED` | 3 | `SENT_TO_COMPANY` |
| `SETTLED` | 6 | `COMPANY_DECIDED` |
| every other old state | 0 on the demo data | mapped by the same migration; the mapping is printed by the migration itself |
| **total** | **9 before · 9 after** | none lost; 6 settlement rows before · 6 after; the status history untouched |

**Decision 229's own migration** (`20270124130000_module_10_closed_without_telling`) adds one
column with a default (`false`) and one CHECK. It holds no `UPDATE`, `DELETE` or `DROP`, so the
per-state counts above are not touched by it. ⚠️ It was NOT re-run on the `m10_copy` copy: what
ran it is `from-empty.sh` (225 migrations from nothing) and the test and walk databases.

**The figures:** the input every figure reads — per claim, the amount that counts — was taken on
that copy before and after the migration and is identical row for row. The api suite asserts the
same equality on its own data (`module-10.e2e-spec.ts`). ⚠️ What was compared is the figures'
INPUT and the suite's equality test, not a run of the old code's five endpoints beside the new.

## Pictures, at 1440 and at 390 (decision 226 items 4 and 6) — 2026-12-25

`docs/screens/module-10/` — fifteen screens, 29 JPEG files (the menu is photographed at 390
only: at a desk it has no button), the largest 94 KB. **All of them were taken again on
2026-12-25 after decision 229**, on the rebased branch, and every one at 390 is exactly 390 wide
(the set the coordinator read was 537). Demo data only, taken on the real api by
`apps/web/e2e/live/module-10-claims-pictures.live.spec.ts`. That spec asserts on EVERY run that
no screen is wider than its window and that no piece of the shell is outside it; it writes the
files only when `MODULE_10_PICTURES=1`, so an ordinary live run does not rewrite what is in the
repository.

| File | Screen | Signed in as |
|---|---|---|
| `01-day-home` | the day home, with the claims lines | claims employee |
| `02-claims-list` | the claims list | claims employee |
| `03-record-follow` · `04-record-papers` · `05-record-history` | the claim record, its three tabs | claims employee |
| `06-record-decision-panel` | recording the company's decision | claims employee |
| `07-settings-required-papers` · `08-settings-stale-limit` · `09-settings-hand-over` | the claims settings | manager |
| `10-customer-claims` | a customer's claims on his file | manager |
| `11-refused` | the list, refused, with its reason | finance employee (holds no claim code) |
| `12-upload-panel-file-control` | attaching a paper: the Arabic file control | claims employee |
| `13-menu-open` (390 only) | the shared menu, opened from its button | manager |
| `14-form-template-file-control` | an insurer's form panel: the Word file control | office administrator |
| `15-agreement-pane` | an insurer's agreement, with its signed-copy control | manager |

**What the pictures found, and what was changed because of them:**

- The record said «غير مسجَّل» for the responsible employee on claims that all had one: a single
  claim was presented with no name lookup. Fixed in the api (`toViewNamed`), asserted in
  `module-10.e2e-spec.ts` and on the live record.
- The decision panel was photographed half off the screen: the picture was taken while the
  panel was still sliding in. The spec waits until it has stopped inside the window.
- One of the list's three filters carried a sentence under its box and stood taller than its
  neighbours. The sentence is in the page's description now.

**Seen and NOT changed, because it is the shared shell and not this module:** at 390 the side
menu is drawn open above the page, so a reader scrolls past it to reach any screen; and the
date box clips the first characters of a typed date at that width.

**✅ Changed since, by decision 229's reading of these pictures (2026-12-25).** The menu is closed
behind one button below 64rem, in its own commit, checked on five other screens; the date box
is the first engineer's repair, photographed again after the rebase. The sentence above is kept
as it was written.

## Decision 229 — the twelve answers, and what the pictures showed — 2026-12-25

`docs/decision-229-the-twelve-answers-for-module-10.md` holds the ruling verbatim. Nine answers
are «as built». What follows is every answer and every picture finding that changed the product,
each `ready for the walk` and none closed. **A** is `apps/api/test/module-10.e2e-spec.ts`
(«decision 229 — the answers that changed what was built»), **X** is
`apps/web/e2e/module-10-decision-229.spec.ts` (routed fixtures), **I** and **P** are the live
items and pictures specs — neither uses `page.route`.

| # | what was asked | state | API route | screen | the clicks from home | code | test |
|---|---|---|---|---|---|---|---|
| A2 | A claim settled before the change does not enter the day home as «لم يُبلَّغ العميل» and keeps its old word in the list | ready for the walk | `GET /home` · `GET /claims` | the home page, `/claims` | المطالبات → «قرّرت الشركة» | `claim.read` | **A** «answer 2 — a claim settled before the change» · **X** «answer 2 — a claim settled before module 10 keeps its old word…» |
| A5 | A decided claim whose customer cannot be reached closes with a written reason and reads «أُغلقت بلا تبليغ العميل» on the record and in the list; never a silent close, never «بُلِّغ العميل» without its stamp | ready for the walk | `POST /claims/:id/closure` with `customerNotReached: true` and `reason` | `/claims/[id]`, `/claims` | المطالبات → a decided claim → «أغلِق بلا تبليغ العميل» → the reason → the same button | `claim.close` | **A** «answer 5 — closing when the customer cannot be reached» (four tests) · **X** two tests · **I** «decision 229 answer 5 — …» |
| A9 | The old document route is closed with a named refusal | ready for the walk | `POST /claims/:id/documents` → `CLAIM_DOCUMENT_ROUTE_REPLACED`, its body unread | none, on purpose (`CLOSED_BY_A_RULING`) | — | `claim.document` still gates it | **A** «every closed route…» (seven routes now) · `claim.e2e-spec.ts` «#25 — the old document route is closed…» |
| A10 | While the «راكد» limit is empty, the claims settings and the office's own values (decision 138) say so | ready for the walk | `GET /claim-settings/stale-limit` | `/settings/claims`, `/office-legal-values` | الإعدادات → قيم المكتب (the note, with its link) | `claim.read` or `claim.followup.manage` to be asked | **P** (the five-screens pass opens `/office-legal-values`) |
| A11 | The employee who tells the customer sees his phone and e-mail on the claim, read from the customer's file and never copied; no customer file, no grant | ready for the walk | `GET /claims/:id/file` → `customerContact`, `null` without the code | `/claims/[id]`: the customer block and the telling panel | المطالبات → a decided claim → «بلِّغ العميل» | `claim.customer.inform` | **A** «answer 11 — …» (both sides, the audit row, the value re-read after the file changes) · **X** two tests · **I** «decision 229 answer 11 — …» |
| A12 | One line on the day home; the old follow-up alert and «حلّ» are off the screens, its rows stay | ready for the walk | `GET /notifications` no longer carries `claim_followup`; `POST /claims/:id/follow-up-alerts/:alertId/resolve` has no button (`CLOSED_BY_A_RULING`) | `/claims/[id]`, the bell | — | — | **X** «answer 12 — an open follow-up alert on the wire draws nothing…» · `notification.service.spec.ts` |
| B1 | A corrected decision opens with the reason EMPTY | ready for the walk | `POST /claims/:id/company-decisions` | `/claims/[id]` | a decided claim → «صحِّح القرار» | `claim.decision.record` | **X** «picture 1 — …» · **I** «item 5 — …» (the decision in force no longer carries the refusal's reason) |
| B2 | One function names a claim, everywhere | ready for the walk | `GET /claims/search` · `GET /home` | the list, the record, the customer's file, the policy's claim section, the picker, the day home | — | — | `claim-name.test.ts` · **A** «picture 2 — one name for a claim» |
| B3 | At 390 the menu is closed behind one button, nothing overflows, a claim is a card | ready for the walk | — | the shared shell; `/claims` | on a phone: «القائمة» | — | **X** «picture 3 — on a phone» (two tests) and its desk-width control · **P** (menu, and five other screens inside their window) |
| B4 | The Arabic file control, here and in the agreement and form-template panes | ready for the walk | — | the paper-upload panel, the cover-note panel | a claim → «الأوراق» → «ارفع ورقة» | — | **X** «picture 4 — …» · **P** pictures 12, 14, 15 |
| B5–B7 | «كل المفتوحة» · the filter «ردّ الشركة» with «الكل» and «لم يتم الرد في الوقت المحدد» · «أزِلها من القائمة» | ready for the walk | — | `/claims`, `/settings/claims` | — | — | **X** «pictures 5 and 6 — …» · **I** «decision 229 — the list’s wording…» |
| B8 | Among the late claims the longest wait goes first | ready for the walk | `GET /claims` (and the day home's late list) | `/claims?late=1` | الرئيسية → «مطالبات لم يتم الرد عليها في الوقت المحدد» | `claim.read` | **A** «picture 8 — …» · **I** «decision 229 — the list’s wording, the longest wait first…» |
| B9 | The date box, photographed again on the rebased branch | ready for the walk | — | the decision panel | — | — | **P** picture 06 at both widths |
| B10 | «كل العملاء» at the start of its line | ready for the walk | — | `/customers/[id]` | — | — | **P** picture 10 |

**The agreement and form-template panes already used the Arabic control** (a hidden native input
behind the product's own button, since modules 5 and 6); they are photographed and were not
changed. The claims panel and the cover-note panel were the two that drew the browser's own, and
both use one shared `FileChoice` now.

**Three things this ruling did NOT make the sweep do.** The nightly sweep still writes its own
follow-up alert rows — they are its record of what it noticed and are shown on no screen. The
«run the sweep» button on a policy's claim section stayed. And a claim settled before the change
keeps the state `COMPANY_DECIDED` in the database: only its WORD is the old one.

## Where the first engineer's repairs went — 2026-12-25

`main` changed `ClaimCard.tsx` and `claims/[id]/page.tsx` (message 78, pull request 121) while
this module deleted the card. Each repair, and where it is now:

| His repair | Where it is after this module |
|---|---|
| Walk 2 row 15 — the claim record names the customer and the policy number | The record's facts row in `claims/[id]/page.tsx`: the customer and the policy, each a link to its own file. His two attributes (`data-claim-customer`, `data-claim-policy-number`) are kept on them. This module adds the company, the loss date and the responsible employee beside them. |
| Walk 2 row 14 — a button is not a validator: the sentence under its own box (`ActForm`) on registration, the adjuster stamps, the assessment and the settlement | Those four acts no longer exist on any screen («قرارات ٩ تشرين الأول» رقم ٤٣); their routes answer a named refusal. The acts that replaced them (send, ask for papers, papers complete, decision, tell the customer, reassign, close, correct) are `Form`/`Field` panels with `required` on the control, so each empty box says so under itself. `check:silent-disabled-buttons` reads 0 on the merged tree. |
| Walk 2 row 14 — a button disabled for a finished state says why (`disabledReason`) | Every act on the record that is not available says why beside it (`data-claim-act-reason`): «tell the customer» before a decision, «close» before the customer is told, and so on. Asserted in `claims-queue.spec.ts` and `module-10-claims.spec.ts`. |
| The claim's files had no empty state («لا توجد ملفات مسجّلة.») | The «papers» tab says what is required and missing per line of insurance, and reads its own empty sentence when nothing is filed. `check:four-states` holds. |
| The reporting form (`NotifyClaimForm`): `ActForm`, `ClaimedBox`, the loss-date sentence under its own box | Taken whole, unchanged. It is this module's from now on; the full live act reports its claim through it. |
| `home.repository.ts` — a work row opens the records it counted | The three claim rows this module adds (decided and not told, mine, late) list their claims too, each from the same filter as its count; `home-work-records.spec.ts` holds both directions. |
| Ratchets | `check:raw-controls` SCREEN 160 → 156 and `check:inline-styles` SCREEN 564 → 525: his figures after his repair, less the card. |

## What is not built, by name — 2026-12-25

No reserve · no assessment · no approval path · no settlement · the mandate warning (module 4) ·
money through the office and its 3 working days (module 8) · the 14 days on any line but motor
(question 1) · the reporting form's own redesign (after pull request 121).

## Questions — 2026-12-25

`docs/questions-for-owner-module-10.md` — each with the default that is built.
