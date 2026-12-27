# Module 13, part 1 — customers moving between brokers, and co-brokerage: what the coordinator walks (2026-12-27)

**Built 2026-12-27** under CBJ Instructions 9/2026 art. 15/هـ, 16/ط and 22/ي and owner decisions
126, 185, 187, 224, 226 and 231. Every row below is `open` or `ready for the walk` (decision 206);
nothing closes in this repository.

⛔ **Part 2 (sharing the commission) is not built.** It waits for module 9. The two split
percentages on a co-brokerage agreement are stored and compute nothing.

## Who signs in — 2026-12-27

The demo office, on a database built by `scripts/walk-and-live.sh` (from-empty + seed + top-up).

| who | what this module gives him |
|---|---|
| `demo.manager` (branch manager) | reads and records on `/broker-moves` and `/co-brokerage`; reads `/license-wind-down` |
| `demo.sales` (sales officer) | reads and records on `/broker-moves` only |
| `demo.compliance` (compliance officer) | reads `/broker-moves` and `/co-brokerage`; reads and records on `/license-wind-down` |
| `demo.placement` (placement officer) | reads `/co-brokerage` only — no create button, no «أكمِل الاتفاقية» |
| `demo.claims` (claims officer) | holds none of the six codes: none of the three screens is in his menu, and each answers him with a refusal that names the permission |

## What existed before this module — measured 2026-12-27

| what the brief asks for | what the code held |
|---|---|
| a customer arriving from another broker | nothing: no model, route or screen |
| a policy held through another broker | nothing. `Policy` is always this office's own |
| a customer leaving | nothing. A customer could be discarded, which is a different act |
| the sole-broker appointment letter | nothing |
| a co-brokerage agreement | nothing |
| a broker registration number on a policy schedule | **no column at all** on `Policy` or `PolicySchedule` |
| the contracts served after the licence stops | nothing. The licence's standing is DERIVED (`LicenseGateService.standing()`), and a suspension past art. 14/ج reads as cancelled while citing the suspension act |
| the retention clock for a customer | the retention configuration says the customer clock is not computable |
| `CrossBorderTransferRecord` | data leaving the Kingdom — not this module, and nothing here is built on it |
| moving a customer between two employees of one office | built (decisions 185 and 187) — not this module |

## The completion table (decision 226 item 1) — 2026-12-27

An empty cell means not done. «api test» is a test in `apps/api/test/module-13.e2e-spec.ts`.

| # | what was asked | state | API route | screen | the clicks from home | code | api test | live test |
|---|---|---|---|---|---|---|---|---|
| 1 | the customer's own signed authorization; ⛔ an office letter never accepted | `ready for the walk` | `POST /broker-moves/arrivals` · `PATCH /broker-moves/arrivals/:id/company` | `/broker-moves`, tab «قادمون من وسيط آخر» | menu → «تنقّل العملاء بين الوسطاء» → «+ عميل قادم من وسيط آخر» (2) | `broker-move.manage` | «item 1» (anti-poaching, the plant, dates, file) | `module-13-broker-relations.live.spec.ts` «item 1 — an arrival is recorded with the customer’s own signed authorization, the form offers no office letter, and the api refuses that kind by name» |
| 2 | a policy held through another broker: recorded, never in the figures, raises a renewal opportunity | `ready for the walk` | `POST /broker-moves/held-policies` | `/broker-moves`, tab «وثائق عند وسيط آخر» | menu → the screen → the tab → «+ وثيقة عند وسيط آخر» (3) | `broker-move.manage` | «item 2» (figures unchanged, day 90 not 91, never twice) | same file, «item 2 — a policy held through another broker is recorded with its end date and says when its renewal opportunity opens» |
| 3 | no data moves between two offices; B learns nothing of A | `ready for the walk` | every route above | — | — | — | «item 3» (api, database as the non-owner role, planted breakage) | same file, «item 3 — office B is shown nothing of office A’s customer, and is answered as for a customer that does not exist» |
| 4 | a customer with two brokers on different lines | `ready for the walk` | `GET /broker-moves?customerId=` | `/broker-moves?customerId=`, the «أين وثائق هذا العميل» card | customer file → tab «إدارة علاقات العملاء» → «افتح سجلّات هذا العميل» → tab «وثائق عند وسيط آخر» (3) | `broker-move.read` | «item 4» | same file, «item 4 — a customer with this office on one line and another broker on another is shown with both sides» |
| 5 | a customer leaves: policies stay served, reminders stop, nothing deleted, the retention clock starts at the relationship's end | `ready for the walk` | `POST /broker-moves/departures` | `/broker-moves`, tab «غادروا إلى وسيط آخر» | menu → the screen → the tab → «+ عميل غادر» (3) | `broker-move.manage` | «item 5» | same file, «item 5 — a departure is recorded, deletes nothing, and says where the relationship stands» |
| 6 | suspended or cancelled licence: contracts served until their end or six months, the arrangement, consent, the date the company was told; warns, blocks nothing | `ready for the walk` | `GET /license-wind-down` · `POST /license-wind-down/:policyId/arrangements` | `/license-wind-down` | menu → «العقود بعد وقف الترخيص» → «سجّل الترتيب» (2) | `license.wind-down.read` / `.manage` | «item 6» | same file, «item 6 — the wind-down screen, for an office whose licence is not stopped, says so and lists no contract; a reader without the code is refused by name» ⚠️ the STOPPED list has no live act: no demo office has a stopped licence (question 14); it is proved by the api test on a real database and drawn in `module-13-screens.spec.ts` from made-up rows |
| 7 | the sole-broker appointment letter: stored, not generated | `ready for the walk` | `POST /broker-moves/appointments` · `GET /broker-moves/papers/:documentId` | `/broker-moves`, tab «كتب التعيين» | menu → the screen → the tab → «+ كتاب تعيين» (3) | `broker-move.manage` | «item 7» | same file, «item 7 — the signed appointment letter is uploaded, kept on the customer’s record and opens again» |
| 8 | one co-brokerage agreement per case, four conditions each with evidence or a written reason; the split stored | `ready for the walk` | `POST /co-brokerage-agreements/papers` · `POST /co-brokerage-agreements` · `PATCH /co-brokerage-agreements/:id` · `GET /co-brokerage-agreements/papers/:documentId` | `/co-brokerage` | menu → «الوساطة المشتركة» → «+ اتفاقية وساطة مشتركة» (2) | `co-brokerage.manage` | «item 8» | same file, «items 8 and 9 — a co-brokerage agreement is recorded with one condition met and three declared missing, completed later, its split stored; a second broker number is refused by name» |
| 9 | one broker registration number on a schedule; a second refused | `ready for the walk` | `POST /co-brokerage-agreements` answers `CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED` | no box exists for it | — | — | «item 9» | same file, «items 8 and 9 — …» (no box on the form; the api refuses the field by name) |

## Routes and buttons (decision 226 item 2) — 2026-12-27

| route | where it is called from |
|---|---|
| `GET /broker-moves` | `/broker-moves` on load, and after every save |
| `POST /broker-moves/arrivals` | «سجّل العميل القادم» |
| `PATCH /broker-moves/arrivals/:id/company` | «سجّل ردّ الشركة» on an arrival's card |
| `POST /broker-moves/held-policies` | «سجّل الوثيقة» |
| `POST /broker-moves/departures` | «سجّل المغادرة» |
| `POST /broker-moves/appointments` | «احفظ كتاب التعيين» |
| `GET /broker-moves/papers/:documentId` | «افتح التفويض الموقَّع» · «افتح الورقة» · «افتح الكتاب» |
| `GET /co-brokerage-agreements` | `/co-brokerage` on load, and after every save |
| `POST /co-brokerage-agreements/papers` | the save of an agreement, once per chosen file, before the JSON that names them |
| `POST /co-brokerage-agreements` | «سجّل الاتفاقية» |
| `PATCH /co-brokerage-agreements/:id` | «أكمِل الاتفاقية» → «حفظ» |
| `GET /co-brokerage-agreements/papers/:documentId` | «افتح الورقة» beside a met condition |
| `GET /license-wind-down` | `/license-wind-down` on load |
| `POST /license-wind-down/:policyId/arrangements` | «سجّل الترتيب» / «عدّل الترتيب» → «حفظ» |
| `GET /license-wind-down/papers/:documentId` | «افتح موافقة العميل» |

**A route with no button:** none. **A button with no route:** none. `npm run check:unreachable-routes`
agrees (its budgets did not move).

**One thing that runs with no button, on purpose:** the nightly held-policy renewal sweep
(`HeldPolicyRenewalScheduler`, 05:20). It has no route at all.

## The states of the three screens (decision 226 item 4) — 2026-12-27

`apps/web/e2e/module-13-screens.spec.ts`, fourteen tests at 1440 and the same fourteen at 390
(28 of 28). For each of `/broker-moves`, `/co-brokerage` and `/license-wind-down`: loading says
so and claims nothing; an empty tab says what belongs there and names the next step, which is a
button on the same screen; a failed load is one sentence in plain Arabic; a reader without the
code is refused with the permission's Arabic name and the api is not asked on his behalf; a name
of two hundred characters wraps inside its card; two hundred rows are drawn twenty-five at a
time with the count on the tab; a refusal while saving is drawn inside the panel and the panel
stays open. No sideways scroll is measured on the document and on the content column.

## How it was used on the running system (decision 226 item 3) — 2026-12-27

| who | what was pressed | what was tried wrong |
|---|---|---|
| the office manager (holds all three `manage` codes but the wind-down one) | every create button on the four tabs and on co-brokerage, each save, «سجّل ردّ الشركة», «أكمِل الاتفاقية», every «افتح …» paper; saved, reloaded, came back | an empty arrival form (refused by the form, nothing sent) · a held policy whose end date has passed (refused inside the panel, in Arabic) · a leaving date in the future (refused by the box) · a co-brokerage condition with neither paper nor reason (the api's sentence, inside the panel) · an office letter sent to the api as the authorization (refused by name) · a second broker number (refused by name) |
| the placement officer (`co-brokerage.read` only) | opens the list and the papers | is offered neither «+ اتفاقية وساطة مشتركة» nor «أكمِل الاتفاقية» |
| the compliance officer (`broker-move.read`, both wind-down codes) | the wind-down screen; the moves list | recording an arrangement while the licence is not stopped (refused by name) |
| the claims officer (none of the six codes) | the three addresses typed by hand | each refuses with the permission's Arabic name; none of the three is in his menu |
| office B's manager | `/broker-moves?customerId=` of office A's customer | answered byte for byte as for a customer that does not exist |

⚠️ **Not tried, and said:** an expired session in the middle of a save, and two people saving the
same agreement at once. The api test covers the second for the papers (a paper already on an
agreement is refused); neither has a live act.

## Pictures (decision 226 item 6) — 2026-12-27

`docs/screens/module-13/`, twenty-eight files, each under 90 KB, at 1440 and at 390. Demo data
only. Written by `module-13-pictures.live.spec.ts` under `MODULE_13_PICTURES=1`, on the real api.

| file | what it shows |
|---|---|
| `01-arrivals` | customers who arrived from another broker, with the company's answer |
| `02-held-policies` | policies in force with another broker, and when each renewal opportunity opens |
| `03-departures` | customers who left, the policies still served, where the relationship stands |
| `04-appointment-letters` | the stored sole-broker appointment letters |
| `05-arrival-form` | the arrival form: the rule, one file box, no kind to choose |
| `06-customer-file-card` | the door on the customer's file |
| `07-one-customer-two-sides` | one customer: his policies here beside those with another broker |
| `08-co-brokerage-missing` · `09-co-brokerage-complete` | the agreements by whether a condition is missing |
| `10-co-brokerage-form` | the agreement form: licence, three papers or reasons, the split |
| `11-wind-down-not-stopped` | the wind-down screen in the demo office, whose licence is in force |
| `12-refused-with-its-reason` | a reader without the code |
| `13-wind-down-suspended` · `15-wind-down-arrange-form` | ✅ **REAL ROWS since module 15** («left from module 13», item 8): the fourth demo office, «مكتب بيان للوساطة (تجريبي)», whose licence is suspended, on the real api — and the live act `module-13-wind-down.live.spec.ts` reads the same three contracts |
| `14-…-made-up-rows` | ⚠️ the CANCELLED list, still drawn by the fixture spec from made-up rows: no demo office has a cancelled licence |

**What the pictures showed that no test had:** the line of a policy held with this office read
«Motor Fleet» on the Arabic screen — the stored word is English. The api sends the line's Arabic
name on the three lists now, and item 4's live act asserts it.

## The full live walk, run once (2026-12-27)

On a walk database rebuilt from nothing (from-empty, seed, the demo seeder with office C, top-up),
one worker, the head rebased onto `main` = `4fd03dc5`: **204 acts · 202 passed · 0 failed ·
2 skipped · 0 not run · 0 flaky**, 1.1 hours. This is also the full walk that was owed after
module 10.

**The two skipped acts, by name, each with the reason it states itself:**

| act | its stated reason |
|---|---|
| `forms-out-of-cells.live.spec.ts` › «/screening-matches — the cell is one named button, and the form is a panel» | «no actionable row on /screening-matches for this actor — nothing to measure» |
| `walk-2-repairs.live.spec.ts` › «row 30 — a date box shows its value from the first character» | «no date box on this screen» |

Neither is one of this module's acts: all fourteen of them (eight items, six picture checks) ran
and passed. ⚠️ Both skips are data-state skips of older acts and are recorded, not repaired, here.

## What is not built, by name — 2026-12-27

- **Sharing the commission** — part 2, waits for module 9.
- **Form (أ) of the module paper** (moving a customer's file between two offices on the system) —
  owner decision 224/1 replaces it: no data moves; the new office opens a file from the
  customer's papers.
- **The retention clock reading the end of the relationship** — the date is computed and shown;
  wiring it is module 11's (decision 224/5). Question 4.
- **A broker-number column on the policy schedule** — there is none to guard; the refusal stands
  by name. Question 8.
- **A demo office with a stopped licence** — question 14.

## Questions — 2026-12-27

`docs/questions-for-owner-module-13.md`, fourteen, each with the default that is built.
