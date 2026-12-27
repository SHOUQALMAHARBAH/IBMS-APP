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
| 1 | the customer's own signed authorization; ⛔ an office letter never accepted | `open` | `POST /broker-moves/arrivals` · `PATCH /broker-moves/arrivals/:id/company` | `/broker-moves`, tab «قادمون من وسيط آخر» | menu → «تنقّل العملاء بين الوسطاء» → «+ عميل قادم من وسيط آخر» (2) | `broker-move.manage` | «item 1» (anti-poaching, the plant, dates, file) | |
| 2 | a policy held through another broker: recorded, never in the figures, raises a renewal opportunity | `open` | `POST /broker-moves/held-policies` | `/broker-moves`, tab «وثائق عند وسيط آخر» | menu → the screen → the tab → «+ وثيقة عند وسيط آخر» (3) | `broker-move.manage` | «item 2» (figures unchanged, day 90 not 91, never twice) | |
| 3 | no data moves between two offices; B learns nothing of A | `open` | every route above | — | — | — | «item 3» (api, database as the non-owner role, planted breakage) | |
| 4 | a customer with two brokers on different lines | `open` | `GET /broker-moves?customerId=` | `/broker-moves?customerId=`, the «أين وثائق هذا العميل» card | customer file → tab «إدارة علاقات العملاء» → «افتح سجلّات هذا العميل» → tab «وثائق عند وسيط آخر» (3) | `broker-move.read` | «item 4» | |
| 5 | a customer leaves: policies stay served, reminders stop, nothing deleted, the retention clock starts at the relationship's end | `open` | `POST /broker-moves/departures` | `/broker-moves`, tab «غادروا إلى وسيط آخر» | menu → the screen → the tab → «+ عميل غادر» (3) | `broker-move.manage` | «item 5» | |
| 6 | suspended or cancelled licence: contracts served until their end or six months, the arrangement, consent, the date the company was told; warns, blocks nothing | `open` | `GET /license-wind-down` · `POST /license-wind-down/:policyId/arrangements` | `/license-wind-down` | menu → «العقود بعد وقف الترخيص» → «سجّل الترتيب» (2) | `license.wind-down.read` / `.manage` | «item 6» | |
| 7 | the sole-broker appointment letter: stored, not generated | `open` | `POST /broker-moves/appointments` · `GET /broker-moves/papers/:documentId` | `/broker-moves`, tab «كتب التعيين» | menu → the screen → the tab → «+ كتاب تعيين» (3) | `broker-move.manage` | «item 7» | |
| 8 | one co-brokerage agreement per case, four conditions each with evidence or a written reason; the split stored | `open` | `POST /co-brokerage-agreements/papers` · `POST /co-brokerage-agreements` · `PATCH /co-brokerage-agreements/:id` · `GET /co-brokerage-agreements/papers/:documentId` | `/co-brokerage` | menu → «الوساطة المشتركة» → «+ اتفاقية وساطة مشتركة» (2) | `co-brokerage.manage` | «item 8» | |
| 9 | one broker registration number on a schedule; a second refused | `open` | `POST /co-brokerage-agreements` answers `CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED` | no box exists for it | — | — | «item 9» | |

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
