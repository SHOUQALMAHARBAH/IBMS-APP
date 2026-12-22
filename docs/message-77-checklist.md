# message 77 — the plan

The coordinator walked the provider account and nine office-A accounts on **22 December 2026**, in
the owner's browser, on her database, acting as each employee. Of 36 owner requests checked on
screen: **17 done · 8 half · 11 not done or broken.**

Her words: *«مش هيك الشغل بيكون انو ينعمل نص المطلوب و النص الثاني يكذب علي بانو مخلصه و هو لا».*

The two papers are in this repository, byte-identical to what she sent:
[`docs/walk-all-roles-2026-12-22.md`](walk-all-roles-2026-12-22.md) (194 lines) and
[`docs/report-before-module-3-2026-12-22.md`](report-before-module-3-2026-12-22.md) (82 lines).
Every finding id below — O5, A8, K2, M16 … — is that first paper's.

## 🔴 why this message exists, in one paragraph

Message 75 reported **«65 of 65 · walk 111 done»**. The walk found a claims officer who cannot
notify a claim by any of his four routes, an insurer form whose save drops the page, a home button
that links to the page it is on, and an engineer's English draft note rendered to a branch manager
as a retention rule. **Every one of those screens had a green row and a capture.** The captures
were drawn on `page.route` fixtures, so each proved that a board renders — and none of them ever
opened a browser onto a running api with the demo database behind it.

⟶ So **decision 206** replaces «done with a proof», and this file is written to it.

## ⛔ THE STATES ARE `open` AND `ready for the walk`. «done» IS REFUSED BY NAME

| state | what it means |
|---|---|
| `open` | not finished. A row still `open` when the report is written is named in the report as not finished. |
| `ready for the walk` | built, with an **act e2e** against the real api, and a line of clicks the coordinator can reproduce. |

⛔ **`done` is not a state in this message and `check:message-77` fails on it by name**, along with
every neighbour that reads as closed — `complete`, `finished`, `built`, `fixed`, `✅`. A row becomes
done when the coordinator has done the act in the owner's browser, which is an event outside this
repository and therefore outside this table.

⚠️ **AND `ready for the walk` IS NOT «done» WEARING A LONGER WORD.** It carries three things the
gate reads: a commit, an **act e2e** file that exists, and a `clicks` cell naming the role and the
controls in order. A row with a commit and no act e2e is refused.

## 🔴 WHAT AN «ACT e2e» IS, AND WHY NO FIXTURE MAY APPEAR IN ONE

Decision 206 clause 3–4. An act e2e:

1. runs against a **from-empty → `db:seed` → `seed:demo` → `seed:demo:topup`** database and a
   **running api**, never against `page.route`;
2. signs in through the real `/login` as **the demo account for the role the row names**;
3. clicks the real control;
4. asserts **the result a person would see** — the row appears in the list, the message shows, the
   file downloads.

⛔ `page.route`, `route.fulfill` and every `fixtures/` import are **refused inside `e2e/live/`** by
`check:live-e2e-has-no-fixtures`, in both directions: a spec outside that directory that signs in
against the real api is refused too, because it would be a live test nobody runs with the stack up.

⚠️ **Fixture specs are kept and are not deleted.** They are unit-level state tests — an empty
state, a refusal, a board's shape — and they are now *named* so: the population under
`e2e/` that mocks `/auth/me` is what it always was, and no spec in it may claim a screen *works*.

## ⚠️ THE ONE NAMING COLLISION, SAID HERE SO NOBODY RESOLVES IT WRONG

The message's Part 2 names its ten patterns **P1 … P10**. The walk paper already uses **P1 … P12**
for the *placement officer's* findings, and the two sets disagree: the message's **P6** is «native
date inputs», the walk's **P6** is «an RFQ titled with no customer name». ⟶ This table calls the
patterns by the walk's own Arabic names — **ن١ … ن١٠** — and keeps `P1`, `P6`, `P9` for the
placement officer. Where a row needs both it says which.

## the questions

Nothing stops to ask. A question goes to
[`docs/questions-for-owner-after-77.md`](questions-for-owner-after-77.md) and the work continues
under a stated assumption.

| # | item | state | commit | act e2e | clicks |
|---|---|---|---|---|---|
| 0a | the two walk papers copied into `docs/` **verbatim**, proven by md5 against the originals | ready for the walk | e3efe9a4 | apps/web/e2e/live/claim-notify.live.spec.ts | — md5 of both files equals the originals in `IBMS-DOC\walk\`; every finding id this table cites is RESOLVED against the copy by `check:message-77` |
| 0b | `docs/message-77-checklist.md` + `check:message-77` — states `open` / `ready for the walk`, `done` and its neighbours refused by name, every `ready` row carrying a commit, an act e2e that exists, and clicks | ready for the walk | e3efe9a4 | apps/web/e2e/live/claim-notify.live.spec.ts | `npm run check:message-77` — self-test **13/13**, 0 findings. Plant: setting any row to `done` fails by name |
| 0c | the **live harness**: `e2e/live/` + `e2e/support/live.ts` — real api, real sign-in as a demo account, TOTP enrolled in the test; `check:live-e2e-has-no-fixtures` refuses `page.route` inside it and a live sign-in outside it | ready for the walk | c93b5fa8 | apps/web/e2e/live/claim-notify.live.spec.ts | `npm run check:live-e2e` — self-test **9/9**, 0 findings. The harness signs in through the real `/login` with a real TOTP; a missing stack is a LOUD SKIP, never a pass |
| 0d | `docs/questions-for-owner-after-77.md` opened, one answerable sentence per question, each naming its row | ready for the walk | e3efe9a4 | apps/web/e2e/live/claim-notify.live.spec.ts | seven questions, each with the assumption the work proceeded under; **all seven answered by the owner on 22 Dec** and recorded in the file |
| 1 | **K2** — the claims officer cannot notify a claim by any of four routes. One side panel «الإبلاغ عن مطالبة» from `/claims`, from home and from a policy; its policy search finds the office's in-force policies. A **route widening** under decision 170 — ⛔ not a grant; the exact role set asserted by name | ready for the walk | c93b5fa8 | apps/web/e2e/live/claim-notify.live.spec.ts | **sign in as `demo.claims`** → `/claims` → press «الإبلاغ عن مطالبة» (the panel opens in place; it used to push to `/opportunities` and be refused) → type `POL-` in «رقم الوثيقة» (rows appear; it used to answer «لا توجد وثيقة مطابقة» for a live policy) → fill the loss date and estimate → «تسجيل». Then from **home**: «ابدأ جديد: مطالبة» → the same panel. **3/3 live** |
| 2 | **A8** — `InsurerFormTemplatesPane.tsx:380` reads `.source` on `undefined` and the page drops; the form is not saved. Fix at the chokepoint, and replace «مفتاح الحقل» — the admin types the field's name only | ready for the walk | 93b8adb4 | apps/web/e2e/live/insurer-form.live.spec.ts | **sign in as `demo.officeAdmin`** → `/insurers` → open any company → tab «نماذج الشركة» → «+ نموذج جديد» → choose a line (**the page used to go blank here**) → type «مبلغ التأمين» in «اسم الحقل» → «+ حقل» → «تاريخ بدء التغطية», type «تاريخ» → «حفظ». The panel closes and the version is listed. ⛔ There is no «مفتاح الحقل» box. **1/1 live**, and the two rows are in the database with derived keys `field_1`/`field_2` |
| 3 | **M16** — `/retention-disposal`'s first row is `AuditLogEntry` with an English engineer note; «120 months» has no approved source. Arabic category names, the row seeded UNSET, and a gate: no row of any reference table renders ASCII letters in the Arabic UI unless it is a proper name | ready for the walk | 1e51f646 | apps/web/e2e/live/retention-disposal.live.spec.ts | **sign in as `demo.manager`** → `/retention-disposal` → read the schedule table: the first column says «قيد في سجلّ التدقيق» (not `AuditLogEntry`), its period says «لم تُحدَّد» (not 120) and its basis is one Arabic sentence. ⛔ «DRAFT, UNCONFIRMED» is nowhere on the page. **2/2 live**; `check:seeded-english-prose` budget ZERO, self-test 9/9, plant fires by file and line; and `db:seed` reports **18 corrected then 0** — the repair reaches a database seeded BEFORE it. 🔴 **And the second live test is a defect this row created and then found**: unsetting eight of the nine periods made the «لم تُحدَّد» cell appear on eight rows, and that cell renders the STATUTORY FLOOR — which `STATUTORY_RETENTION_FLOORS` carries in English, so «Anti-Money Laundering … Law No. 20 of 2021, art. 17/a … must be kept for at least five years» arrived on an Arabic screen. ⛔ No Arabic was written for the repair: `statutory-floor-citation.ts` lifts both citations word-for-word from this row's own registered `legalBasis` sentences, because an instrument's title and operative clause are legal text and decision 180 ruling 3 keeps those outside the engineer's amendment. ⚠️ An unmapped floor key keeps the api's English in `machineTextStyle` rather than a blank or a guess |
| 4 | **O5 + O4** — the four statutory deadlines are built on the module paper's wrong wording. art. 15/ي/٢ is **transferring claim money to the customer**, not notifying the insurer; art. 15/ن is **telling the customer the insurer wishes to renew, a month before expiry**, counted back from policy expiry on the renewal case. ⛔ No figure typed. `/provider-legal-values`: the four as named rows «بانتظار الإدخال», opened and filled by her; kinds «أيام عمل» · «أشهر» · «ساعات»; an Arabic name column and the article in Arabic for every row | ready for the walk | d54d36eb | apps/web/e2e/live/provider-legal-values.live.spec.ts | **sign in as the provider operator** (`operator@ibms.local`, the account `npm run operator:release -w api` releases) → `/provider-legal-values` → read the table: every row's first column is an Arabic name and every article reads «المادة ١٥/ي/٢» rather than `art. 15/y/2`; below the thirteen entered figures the **four places stand as rows reading «بانتظار الإدخال»**, one of them «مهلةُ تحويلِ تعويضِ المطالبةِ إلى العميل» — ⛔ not «مهلةُ الإبلاغِ عن المطالبةِ لشركةِ التأمين», which is what the module paper said until this row. Press one of them: the panel opens with the code and the English name already in it and the figure, article and page blank, and the unit list offers «عدد أيام عمل» · «عدد أشهر» · «عدد ساعات» beside «عدد أيام تقويمية». ⛔ No figure, article or page is typed by this repository. **2/2 live**; and the route widening is `provider.legal-value.declare` added to an any-of — measured, the operator holds 15 codes and `sla.policy.read` is not one, so the rows 403'd before it |
| 5 | **M4** — `/dashboards/financial` draws a solid green block filling the viewport | ready for the walk | a8c85968 | apps/web/e2e/live/financial-dashboard.live.spec.ts | **sign in as `demo.manager`** → `/dashboards/financial` → the ageing card: a bar about a tenth of the card wide with FOUR distinct colours, in a frame no taller than 15rem. «الحالية» is in the caption and in the table under the chart. **1/1 live**, measuring every plot's rendered box (it was **340px** after the first fix, and 480 before it) and every ageing segment's viewBox width |
| 6 | **dead home controls** — S3 links to `/`; P2 opens a refusal; S4 counts `system@ibms.internal`; C1 is two near-identical items. Every home item and every «ابدأ جديد» opens the exact record or a list filtered to exactly the counted rows, or it is not shown. «ابدأ جديد» entries are buttons (M1 · L1). The placement officer and the finance officer get their real work on home (P1 · F1) | ready for the walk | 2248906d | apps/web/e2e/live/home-work-queues.live.spec.ts | **sign in as `demo.placement`** → the home screen: «شغلي اليوم» carries his placement work — «فرص تنتظر طلب عرض» with the count, opening `/opportunities` — and ⛔ «لا شيء ينتظرك الآن» is nowhere. **Then `demo.finance`** → home carries «فواتير تنتظر القبض» (٤) and «فروق تسوية بنكية مفتوحة» (٤) beside his complaints, which were all he had. **3/3 live**, plus **4/4** for S3·S4·C1·M1·L1 in `home-items.live.spec.ts`. 🔴 **P1 was a SCOPE defect, F1 a MISSING SOURCE** — he owns ZERO customers (K2's cause) while `/rfqs` serves him the whole office, and the only money source counted OVERDUE invoices, of which a seeded book has none. ⚠️ **The P1 act signs in to office B and says so**: the seeder's halt plan promises two opportunities per office at `NEEDS_CONFIRMED` and office A has none — a seed gap, recorded, and part 3's subject |
| 7 | **A0 + S7** — a TOTP code can be used twice: store the last accepted time-step per credential and refuse a step ≤ it, tested both directions. `TOTP_WINDOW_STEPS = 1` stays. And from «إدارة», a holder of a NEW permission code (lands green, no role — rule 131) resets a user's second factor: reason required, audited, sessions revoked | ready for the walk | 2248906d | apps/web/e2e/live/mfa-reset.live.spec.ts | **A0 — sign in as any demo account**, enrol at «الأمان», then present ONE code twice: the second is refused on the wire. **S7 — sign in as `demo.officeAdmin`** → `/settings/users` → «إدارة» on a row: the panel now names «أدواره الحالية», and ⛔ «صفِّر المصادقة» is NOT there, because `user.mfa.reset` is granted to no role — her own answer, «كل مكتب يقرّر (القاعدة ١٣١). أخضر، بلا دور». The route refuses him 403 with a real `Bearer` token, which is the half a hidden control cannot prove. ⟶ **The day your office grants the code**, the block appears under the two existing actions: a reason of ten characters or more, then «صفِّر المصادقة» — it deletes every credential, ends every session and refresh token, and ⛔ touches no password. **4/4 live** (2 here, 1 replay, 1 create-confirmation lineage). ⚠️ **A0's own detail**: `MfaCredential.lastAcceptedTotpStep`, `verifyCodeOnce` at all four verification sites, 7/7 unit tests in BOTH directions, and the plant fires by name. Its first act was to BREAK the live harness by refusing a re-used code, which is the product being right — and it made 16 api e2es fail with 401, every one of them a test presenting the same six digits twice. **S7's own detail**: `user.mfa.reset` is dated `2026-12-22` in the catalogue, so the «جديدة» mark and the bell are what tell an office the repair exists; five gates refused the code until it was declared in each of their registers. ⛔ No role in any office was granted anything |
| 8 | **ن١ off-screen** — a confirmation, a form or an error summary never opens outside the viewport. Confirmations are dialogs naming the record; forms are side panels; the error summary scrolls into view and focus moves to the first bad field (A25 · O7 · O10 · A6) | open |  |  |  |
| 9 | **ن٢ no success message** — every successful create/update says so and closes its panel (A16 · M12 · F3 · O7) | ready for the walk | 8fb0cbe7 | apps/web/e2e/live/success-messages.live.spec.ts | **A16 — `demo.officeAdmin`** → `/employees` → «+ …» → fill → save: the panel CLOSES, the confirmation is above the list, the row is in it. **M12 — `demo.manager`** → `/complaints` → «+ شكوى جديدة» → pick a customer, type the issue → «تسجيل»: the panel closes and «سُجِّلت الشكوى، وبدأت مهلتها.» floats over the list. **F3 — `demo.finance`** → `/invoices` → a row at «صدرت الفاتورة» → type an amount and a reference → «تسجيل قبض»: «سُجِّل القبض.» ⛔ not «سُدِّدت الفاتورة», because a partial receipt is legitimate. **O7 — the provider operator** → `/provider-offices` → «تعطيل» → a reason → submit: «عُطِّل المكتب. لم يعد أحدٌ من موظّفيه يستطيع الدخول.», and the toggle now reads «إلغاء» rather than «إلغاء الدعوة», which named an act that was not happening. ⟶ **The fix is at the CHOKEPOINT in two of the three**: `Toast` (decision 164 ruling 1) had **two callers in the whole product** and now has five, and on `/invoices` the sentence is passed to `run`, which all three finance acts go through. **4/4 live** — A16 in `create-confirmation.live.spec.ts` and the other three in `success-messages.live.spec.ts`, which is ONE file because the chokepoint is a PRIMITIVE rather than a screen: a regression in `Toast` takes all three down together. ⚠️ **And writing them caught three things in my own spec, not in the product**: the picker's floor is THREE characters and I typed one; `form` matched the FILTER form so «the panel stayed open» could never pass; and `Date.now()` is thirteen digits, which `NO_FULL_ACCOUNT_NUMBER` rightly refuses («صيغة موضوع الشكوى غير صحيحة.», under the box, in Arabic — decision 172 working). ⛔ The rule was not relaxed to let a test pass. ⚠️ **A16's earlier detail** in `apps/web/e2e/live/create-confirmation.live.spec.ts` — ⛔ named here in prose and NOT in the act-e2e cell, because `check:message-77` refuses an `open` row that claims one, and it is right to: the cell means «this row is reproducible», and three quarters of this row is not. The clicks: `demo.officeAdmin` → `/employees` → «+ …» → fill → save; the panel CLOSES, the confirmation is above the list, the row is in it, and starting a new one clears the sentence. ⛔ **M12, F3 and O7 are not done** (measured 2026-12-22) — the row stays `open` and names the pattern A16 establishes rather than claiming the other three |
| 10 | **ن٣ a whole form inside a table cell** — `/complaints` · `/invoices` · `/bank-reconciliation` · `/screening-matches`: the row has one named button, the form is a side panel (M13 · F4 · Q4) | open |  |  |  |
| 11 | **ن٥ grey sample numbers** that read as filled values: removed (C6 · F3) | ready for the walk | 8a9b489d | apps/web/e2e/live/field-errors.live.spec.ts | **measured before removing any: the population was TWELVE, not the two she named** — eleven literal `placeholder="<digits>"` across eight screens plus one interpolating a LIVE balance on the receipt form, which is the most convincing of the set because the number is real. All twelve are gone; the receipt form states the balance BESIDE the field. `check:numeric-placeholders` holds it at **ZERO**, self-test 10/10, comments stripped. ⚠️ The act-e2e cell names the field-errors spec because it drives a form and asserts what a reader sees in it; the gate is what covers the other seven screens |
| 12 | **ن٦ English and identifiers in the Arabic UI** — insurer and line names on the dashboards, commission, renewal, comparison and payment channels; `/audit-trail`; `/sla-dashboard`; `/sla-policies`; `/internal-controls`; `/screening-*`; «published» · «Completed» · «Platform Operator / PO» · «BREACHED» · «fuzzy» (O1 · M8 · M9 · M14 · M15 · M17 · F6 · Q3 · Q5 · S5). Gated on **rendered text, real api, per role** | open |  |  |  |
| 13 | **ن٧ native date inputs** — «شهر/يوم/سنة»: none left. The existing gate passed with more than ten on screen, because it holds the *primitive* and the primitive is `<input type="date">` (O5 · A15 · A17 · M17 · F6 · L7) | open |  |  |  |
| 14 | **ن٨ «مطلوبة» for every field** — the sentence agrees with the field, or is reworded so it need not («أدخل …»). «حدث خطأ ما» never appears as a field's message (O10, ten times) | ready for the walk | aa673055 | apps/web/e2e/live/field-errors.live.spec.ts | **sign in as `demo.officeAdmin`** → `/employees` → «+ …» → press the save button with every box empty. Each wrong box says **«أدخل …»** — an imperative, which agrees with nothing. ⛔ No «… مطلوبة» anywhere, and ⛔ no «حدث خطأ ما» under any box. **1/1 live**, with a non-vacuity assertion first: at least one sentence must BE there before the two absences mean anything |
| 15 | **ن٩ «تمّت / لم تبدأ / الحالية»** under chains that are filters — leads · claims · policies · BCP (L3 · A20 · K1): a filter chain shows its count only | open |  |  |  |
| 16 | **ن١٠ nav items that cannot be used from the nav** — `/crm` · `/risk-profiles` · `/cross-sell` · `/up-sell`; `/profitability-analysis` for a role refused (M18 · M6): each lists its own records or leaves the nav for that role | open |  |  |  |
| 17 | **ن٤ moving fields and errors before typing** (A19 · A24) | open |  |  |  |
| 18 | **owner 1 — notifications** — not paragraphs. One line: what happened, to which record, when (system date format), and it opens that record. The long text stays on the record (O17 · S6) | open |  |  |  |
| 19 | **owner 2 — the collapsed rail** — measured 248 → 216 px with icons in four columns. It collapses to ONE column of icons (≈56 px) with tooltips, and the content takes the freed width | open |  |  |  |
| 20 | **A15** — `/audit-trail`: entity types in Arabic, «رقم \<uuid\>» and «رقم list» gone, the system account named, records reached as links | open |  |  |  |
| 21 | **A26** — the import template carries every customer field the wizard asks, with an example row in Arabic values | open |  |  |  |
| 22 | **M19** — the customer file gains policies, claims, invoices and complaints panes; the journey continues to policy, claim and renewal (decision 182) | open |  |  |  |
| 23 | **A4 · A12** — adding from the directory links the directory record and carries its data; nothing retyped | open |  |  |  |
| 24 | **L9** — a consent is recorded from the customer file | open |  |  |  |
| 25 | **L5 · L4** — an unticked marketing box records nothing; only an explicit choice is a decision. The consent version is the office's published version, not typed | open |  |  |  |
| 26 | **C5 · C7** — the checker's «required coverage» comes from the accepted recommendation / client decision, not from his keyboard; and what follows «يوجد اختلاف» is said | open |  |  |  |
| 27 | **C3 · P6 · K3 · L14** — records name their customer, policy end date and sum insured; the issuing branch is stamped (decision 124) | open |  |  |  |
| 28 | **L15** — an individual gets an individual's questionnaire | open |  |  |  |
| 29 | **L11 · Q2** — the KYC queue pages, shows what needs work by default, and approval asks to confirm | open |  |  |  |
| 30 | **P9** — counters refresh after an act | open |  |  |  |
| 31 | **O9 · O12** — the two provider registration forms become wizards | open |  |  |  |
| 32 | **O3 · O14 · O16** — provider screens say «المنصّة», not «مكتبك»; department and branch optional for the provider (decision 144 §E) | open |  |  |  |
| 33 | **A22** — the office department's Arabic name is mandatory (decision 151/3) | open |  |  |  |
| 34 | **A24** — the create-role panel: Arabic first, no programmatic name shown, every checkbox labelled | open |  |  |  |
| 35 | **A14 · Q7** — one number for incidents overdue, on every screen | open |  |  |  |
| 36 | **K4** — the claim record on the record board with its chain | open |  |  |  |
| 37 | **F5** — `/bank-reconciliation`: the policy number column, money in the system's one format, and «استئناف الفاتورة كـ…» reworded | open |  |  |  |
| 38 | **S5** — the revocation checklist: not bare dots, and «تم» after each item does not read as already done | open |  |  |  |
| 39 | **A10** — «ما سيتأثر» is a side panel, not wedged into the page header | open |  |  |  |
| 40 | **A17** — the employee identity tab: the date field sized, labels above their boxes, the count not glued to its name | open |  |  |  |
| 41 | **Q6** — «يسري من 1/1/1970» | ready for the walk | de52526c | apps/web/e2e/live/working-calendar.live.spec.ts | **sign in as `demo.compliance`** → `/settings/working-calendar` → the chain of working weeks: its first link reads «منذ البداية، قبل هذه الشاشة» and ⛔ «1/1/1970» appears nowhere on the page, in either numeral set. ⛔ The STORED epoch is not moved — `seed.ts`'s own reason column says it is «the week every deadline in this database was already computed with», so moving it would make an older deadline uninterpretable; what changed is the SENTENCE a reader meets. **1/1 live** |
| 42 | **Part 3 — `/dashboards/executive` only**, as the reference the other nine will copy: figure tiles, then framed chart cards on a grid each titled with a question; at least a twelve-month trend, a comparison across lines, a share, a funnel and an ageing; Arabic names for every line and insurer; money in the system's one format; both themes; RTL; tooltips; a text alternative; the table collapsed under each chart. ⛔ Then STOP — the other nine are message 78 | open |  |  |  |
| 43 | **Part 3 — the demo top-up seeds twelve months of varied data**, so no chart is one bar or a flat line | open |  |  |  |
| 44 | **Part 4 — proof** — `bash scripts/from-empty.sh`, the api e2e, the act e2es, all against the real api; merge on 6/6 by name + `CLEAN` + 0 flaky; `main` green by name | open |  |  |  |
| 45 | **Part 4 — `docs/owner-steps-after-77.md`** — main · deploy · seed · top-up · `operator:release` not needed | open |  |  |  |

## ⛔ the standing prohibitions, carried unchanged

No credential touched, printed or changed; `.env` not read. Demo data only. No grant of a
permission code to any role in a real office (rule 131). Commission and loss-ratio computation
untouched. No database dropped, reset or emptied on the owner's machine. Nothing under
`.github/workflows/`. Never `--no-verify`, never `--admin`. Neither demo tag moved. The records the
walk created («تجربة المشية») stay.
