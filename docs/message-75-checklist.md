# message 75 — the plan

Owner decisions **199** (done means a picture), **201** (what blocks, you build — nothing comes
back unfinished) and **204** (four walk answers). Sixty-five rows, worked in order.

## 🔴 why this message exists, in one paragraph

Message 74 closed twenty-six rows against a gate that held its table well. **Row 9d was one of
them, and fifty-seven of its sentences were not built on 2026-12-16** (the coordinator's own
measurement against `origin/main`) — because row 9d's deliverable was *a
document listing them*, and the document existed. The row was true and the work was not done.

⟶ So `check:message-75` reads the **state counts of what the rows produce**, never the existence
  of a file: it refuses while `walk-acceptance.py` reports any row «in progress», while any line
  of any module-closure document is not «built», and while any sub-row lacks its capture.

## ⛔ the states are TWO, and «in progress» is refused by name

Module 3 opens on **Sunday 20 December** and this is the last message before it. A row has two
possible ends:

- **`done`** — with a commit, a capture under `docs/message-75-shots/` and a proof; or
- **`owner`** — a product choice only she can make, recorded as one answerable sentence in
  `docs/questions-for-owner-after-75.md`.

⚠️ **`owner` is not a second way to say «not done».** It is for a product choice — never a
difficulty, never a size, never a lack of time. The gate holds the half it can read (the question
must exist, in her file, naming this row); the half it cannot is written here so nobody can claim
it was never asked for.

`open` is where a row starts. A row still `open` when the report is written is a refused report.

## the captures

One per row under `docs/message-75-shots/` — light theme, 1400x900, Arabic, signed in.
**A capture showing a load error is refused**, and so is one capture doing duty for two rows.

### 🔴 AND THEY ARE DRAWN ON FIXTURE PAYLOADS, NOT ON THE SEEDED DATABASE — SAY SO FIRST

Every picture in `docs/message-75-shots/` is taken by Playwright against **routed fixtures**:
`shotAuth` answers `/auth/me` from the generated role grid, and each row's spec answers that
screen's own reads with a payload written in `apps/web/e2e/fixtures/`. ⛔ No capture here opened
a browser onto a running api with the demo database behind it.

⟶ **SO A CAPTURE PROVES SHAPE AND NEVER DATA.** It is evidence that the board is drawn, that the
columns, the labels, the empty state and the Arabic are right, and that nothing threw. It is NOT
evidence that an office's own rows exist, that the seed reaches both offices, or that a figure a
reader sees is the figure the database holds.

⚠️ **AND THE DATA PROOF IS A DIFFERENT ACT, BY A DIFFERENT PERSON.** It is the coordinator's walk
on the owner's own database, with `docs/owner-steps-after-75.md` in hand. ⛔ Nothing in this file
can stand in for it, and no row here claims to.

🔴 **AND FOUR SCREENS CARRY NO FIXTURE AT ALL**, deliberately: `/claims`, `/service-requests`,
`/feedback` and `/insurance-programs` had one written and it was **dropped**, because the invented
row shapes did not match the real nested types and a fixture that merely happens to render is
worse than an empty capture (message 74 row 7i's own finding, repeated here with `INACTIVE` —
a status that is not a `CustomerStatus` — rendering a blank cell that looked like a product
defect). ⟶ Those four are proven the other way instead: **on a database built from nothing**,
counted per office. See the «from-empty» row at the foot of this table.

| # | item | state | commit | capture | proof |
|---|---|---|---|---|---|
| 0a | merge PR #114 on 6/6 by name + `CLEAN` + 0 flaky; read `main`'s own run by name | done | 315a7576 |  | PR #114 merged on **6/6 by name** — CodeQL, analyze, backend, frontend, docker (api), docker (web) — `CLEAN` + `MERGEABLE`, and **0 flaky** (run `50002085131`: 1314 passed / 19 skipped, zero occurrences of «flaky» in the whole log). ⚠️ The FIRST run had 1 flaky — `message-73-items.spec.ts:460`, whose guard `not.toHaveCount(0)` was vacuous because the `<option value="">` placeholder is written by the SCREEN and is on the page from the first paint; fixed in `10227498` to wait on the fixture-derived count |
| 0b | `docs/walk-acceptance.md` regenerated, and `check:walk-acceptance --check` FAILS when the committed file differs from what the script would write — planted | done | b908da8d |  | `doc_findings()` compares the committed `docs/walk-acceptance.md` to what `--write` would produce and names the first differing line. **rc was 1 before `--write` and 0 after**, naming line 6 («done **58**» against «done **66**»). Planted three ways — equal passes, edited refuses, missing refuses. Self-test **10/10** |
| 0c | `docs/owner-steps-after-75.md` written from `main`: the seven migrations named, the branch corrected to `main`, the `db:seed` step measured in, and every command message 74 ran against her database said plainly | done | b908da8d |  | `docs/owner-steps-after-75.md`, written from `main` after measuring it. The SEVEN migrations since `300ceacc` named one by one; the branch corrected to `main`; and `db:seed` added as a REQUIRED step because **not one of the seven carries an `INSERT`** — the tables arrive by migration and the 248 countries and three registers arrive by seed. Measured safe: every reference write is an `upsert`, and a sample user's password is written on `create` only. And it says what message 74 ran against her database — `demo:release` deleted the `MfaCredential` rows and set `mfaEnabled = false`, touching no password — against 74's own closing «nothing was touched» |
| 0d | the five `page.tsx` the worklist does not count are named with a reason in the worklist's own output, refusing in both directions | done | b908da8d |  | The repository holds **116** `page.tsx`, the worklist counts **111**, and the five are the `(auth)` screens — named with a reason in `check:section-5-worklist`'s own output. ⚠️ «Not a route» would be wrong: all five ARE routes; what they are not is routes of the SIGNED-IN SHELL, whose four boards each draw a rail for somebody who has not proved who they are. Refuses both ways — a page with no reason, and a reason with no page (both planted) |
| 1 | decision 204/1 — `/settings/insurance-lines`: a standard line stays locked and the screen says so in «هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب»; an office's own line is corrected from the actions column. ⛔ No «tell the provider» button (measured 2026-12-17: zero such control in `apps/web`) | done | d8c1519f | docs/message-75-shots/row-01-standard-line-names-its-owner.png | The MECHANISM was already built to her ruling and was re-measured rather than rebuilt: the standard row's action cell is empty, the note is said once above the table, an office's own line is corrected from the actions column, and **no «tell the provider» control exists anywhere in `apps/web`**. What differed is the SENTENCE — the shipped one named no owner, so a reader learned the row was locked and still had nowhere to go, which is why walk 27 asks at all. ⚠️ It reverses a decision 146 ratified fragment that NO gate reads, so the supersession is recorded in decision 146 itself. ⚠️ And the first draft asserted the Arabic in a spec that renders ENGLISH and failed against a correct screen; each language is now pinned where it renders. `insurance-lines` **8/8**, `message-75-items` row 1 **1/1** |
| 2 | decision 204/2 — per-line forms: the form belongs to the insurer for a line and the office enters it once from the insurer's record in the office; surface `office-insurer-form` completely (add, see fields, new version). Where an insurer has none, an office-wide form for that line is the fallback. ⛔ Filling during an RFQ is module 6 — written into module 6's paper, not half-built | done | 186ba79d | docs/message-75-shots/row-02-insurer-form-fields.png | 🔴 **MEASURED FIRST, AND THE CAPABILITY WAS ALREADY BUILT AND HIDDEN** (decision 170): `insurers/:insurerId/form-templates` has carried list, resolve and map since the Q9 work, `OfficeInsurerFormTemplate` carries `version`, `sourceDocumentRef` and its fields, `insurer.office-form.map` is granted to the office administrator — and **`apps/web` referenced none of it outside the permission fixtures**. ⟶ A third tab «نماذج الشركة» on the insurer's record, which is where her ruling puts it: add · see the fields · a new version. ⛔ «نسخة جديدة» and not «تعديل», because there is no `PATCH` — correcting a mapping in place would change what an already-submitted form meant. ⚠️ The line picker offers `insurer.linesOffered` rather than the catalogue, so a reader cannot pick a line this company does not write (a 422 they could not have avoided). ⛔ And filling the form is NOT here — her ruling defers it to module 6, written into module 6's paper through the register (15 sections · 34 lines · 0 lost). `message-75-items` **4/4** |
| 3 | decision 204/3 — dashboards are charts: the seven `/dashboards/*` plus `/portfolio-analysis`, `/profitability-analysis`, `/sales-performance`; tiles then at least three distinct charts each; one chart kit under `components/charts/`; a gate refuses a dashboard route with no chart. ⛔ Presentation only — no commission or loss-ratio computation change | done | 53dbbf71 | docs/message-75-shots/row-03-portfolio-analysis.png | `check:dashboards-are-charts` reads **11 routes · 10 drawing · 1 declared tables**, self-test 12/12. A GATE and not a checklist: the population is the filesystem, so an eleventh dashboard is covered the day it lands. ⛔ A `KpiTile` is a figure in a box, not a drawing. 🔴 AND THE GATE HAD A BLIND SPOT ITS OWN FIRST RUN EXPOSED — `/dashboards/compliance` factors seven breakdowns into one local component, which an opening count read as ONE chart; a chart drawn through the screen's own component counts per CALL SITE now, or the best-factored screen is refused and seven copy-pasted blocks rewarded. 🔴 AND READING THE TEN CAPTURES FOUND FOUR DEFECTS NO TEST COULD: the funnel had no labels at all; the labels then rendered CLIPPED («عملاء محتملون جدد» → «علون جدد», because an Arabic string's START edge is its right one); the client-segment legend printed «INDIVIDUAL»/«CORPORATE» at an Arabic reader while the table beside it was correct; and a long category name ran off the canvas, which an SVG gives no sign of. ⚠️ And the `metricScope` guard fired correctly when the fixtures moved out of the spec — widened to follow a spec's fixture imports, planted. ⛔ Presentation only: no commission or loss-ratio computation changed |
| 4 | decision 204/4 — the journey chain starts at «عميل محتمل» (amends 182/4): lead → customer → the rest unchanged; a customer added directly shows that first stage greyed with «أُضيف مباشرة». `JOURNEY_STAGES`, its spec, the customer file and walk row 36 | done | 26a4cc26 | docs/message-75-shots/row-04-journey-starts-at-the-lead.png | Owner decision 204 ruling 4, amending 182/4. 🔴 A FOURTH STATE and not a shade of `todo`: `todo` promises a future, and a customer entered straight into the book was never a lead and never will be — with `lead` FIRST, `todo` would make «find the lead» the next step of every directly added customer. ⚠️ The skipped set is PASSED IN rather than inferred, because «no lead row» and «a lead this reader cannot read» are different facts and only the caller knows which. 🔴 AND READING THE CAPTURE CAUGHT WHAT NO TEST COULD: the ordinal was `i + 1`, so with the skipped lead at index 0 the rest read **2, 4, 5, 6, 7** — every string correct and the sequence nonsense. It counts the PATH now. ⚠️ `stateLabels.skipped` is OPTIONAL while the other three stay required: a pipeline stage is reachable by definition, and requiring it everywhere would make ~30 list screens declare a state their bar can never show. The total `Record`s made seven call sites in four files fail to compile rather than go silently empty. Plant fires by name on all three new journey tests, reverted byte-identical. `message-75-items` 9/9 · `record-file` 20/20 · api `customer` 406 tests |
| 5-003 | walk 3 — «في حساب operator: الأرقام القانونية في عندك عمود الرقم و المادة مش واضحين أبدا لازم نوضحهم لشو هاي الارقام و المادة بالعربي و لشو هذا اصلا يعني نعرف ا» ⟶ each screen carries one sentence saying what it is for, and `/settings/email` says how a mailbox is connected | open |  |  |  |
| 5-016 | walk 16 — «و كمان كلو ماخذ الايمنت ع الجنب و باقي الصفحة فاضية فش فيها معلومات.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-017 | walk 17 — «شاشة الموردون مصيبة كبرى التصميم تاعها بخز و ما بتسجل غير الاسم و نوع المورد و لما تضغط ع زر ادارة في الجدول بيطلعلك التسجيل ناقص و تحت في أقسام و انا» ⟶ `/vendors/[id]` says what is missing from a registration and where to fill it | open |  |  |  |
| 5-018 | walk 18 — «شاشة الاصول المعلوماتية لشو شو فايدتها لاني مش عارفة استعملها الاسم لمين و شو هاي و لما حاولت اسجل اصل طلعلي " حدث خطأ ما- حاول مرة أخرى"» ⟶ reproduce «حدث خطأ ما» on recording an information asset, fix the cause, test it | open |  |  |  |
| 5-020 | walk 20 — «إعادة اعتماد الصلاحيات هي واضحة كفكرة تمام بس تصميمها بيخزي و مش مفهوم من وين تبلش ولا في معلومات يعني فش امثلة كيف رح تطلع البيانات لما نعملها شاشة ف» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-022 | walk 22 — «بدنا نعمل تصميم ثاني الها و ندمج المستخدمين مع شاشة الادوار و الصلاحيات يعني نصير نعمل هالشغلتين بنفس الصفحة فاهم كيف انه روابط بأزرار و هيك مش كل واح» ⟶ create a role from the users pane without leaving it (side panel), then assign it | open |  |  |  |
| 5-034 | walk 34 — «شاشة إدارة علاقات العملاء بدي فيها بيانات ما بدي اياها فاضية معلش بدنا نشتغل كلشي ع هذول الحسابين لانهم مش حقيقيين و للتطوير و عشان نشوف كيف رح تطلع ا» | open |  |  |  |
| 5-035 | walk 35 — «نفس الشي البيع المتبادل و البيع الاضافي و مسوحات المخاطر.» | open |  |  |  |
| 5-036 | walk 36 — «هسا في العميل ليك بدنا نعملها جد سلسلة يعني اول شي عميل محتمل بيمش بكل مراحله و البيانات الي بتتعبى فيه بعده بينتقل للمرحلة الثانية مع البيانات السابق» | open |  |  |  |
| 5-037 | walk 37 — «و لسا بتطلع رسالة please fill out this field.» ⟶ the browser's refusal is worded in Arabic on EVERY form: gate it over the census | open |  |  |  |
| 5-039 | walk 39 — «برامج التأمين الوانها في الوضع الداكن مش واضحة نهائيا يعني لون الديف رمادي و اللون الخط ابيض و كل ديف ماخذ سطر مش حلو التصميم معبي الشاشة ع الفاضي بدن» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-040 | walk 40 — «و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين و الفرص/ السوق هذول بدهم تصميم ثاني لانهم نفس الشكل تقريلا و نفس المشكلة و لما تضغط ع وحدة منهم » ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-041 | walk 41 — «في عندك شاشة الوثائق بتحسها بيسك فش فيها تصميم واضح و اشعار بمطالبة لي ما نخليه مثل العملاء هيك زر و تنفتح شاشة من ع الجنب أو بوسط الشاشة بس ع الجنب ب» ⟶ the «notify a claim» side panel from `/documents` | open |  |  |  |
| 5-042 | walk 42 — «المطالبات منيحة بس لسا تصميمها بده تعديل مش حاسيته متقن مثل ما انا بدي بالزبط.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-043 | walk 43 — «حالات التجديد حطلي فيها بيانات عشان اعرف كيف شكلها رح يكون حطلي بالنظام يوز كيسيز مختلفة نشوف شكلها مش كلشي منتهي و خالص بمرحلته النهائية بدي بيانات ل» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-044 | walk 44 — «طلبات العملاء بدها شوية الشغل بس ماشي حالها تصميمها مش ولابد بس بده تعديلات.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-047 | walk 47 — «آراء العملاء برضو بدها شغل بالتصميم لازمها تصميم جديد ما عندي فكرة عنو كيف رح يكون و نفس الشي بالاحتفاظ بالعملاء تصميمها بده شغل.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-048 | walk 48 — «لوحة المبيعات كارثة بس معلومات مبعثرة فيها وما فيها تصميم موحد بس رامي هالمعلومات بالصفحة بدون شكل ولا اشي و بس بنزل لتحت عشان اشوف شو في بهاي الصفحة » | open |  |  |  |
| 5-052 | walk 52 — «و نفس الشي طلبات اصحاب البيانات بحس الشكل بيخزي و بده اشي ثاني بحس موقعها مش هان مش صفحة ع الجنب بحس لو محلها موقع ثاني بيكون الاشي متقن اكثر بس مش عا» | open |  |  |  |
| 5-053 | walk 53 — «مشاركة البيانات بدها بيانات تتعبى عشان اشوف شكلها و تصميمها بيخزي من الاخر بدها تصميم جديد.» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-058 | walk 58 — «و تحتها فيها القوائم تعون العملاء كمان الشكل زي ما احكيت بده تعديل.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-062 | walk 62 — «قاعدة المعرفة بدها تصميم ثاني كامل مع بيانات فيها حتى اشوف شكلها.» ⟶ `/knowledge-base` on its board with the redesign | open |  |  |  |
| 5-063 | walk 63 — «الموافقات بحس موقعها مش هان مش عارفة توقعت موقعها بمحل ثاني بس مش عارفة وين بس برضو تصميمها نفس باقي الشاشات ع جنب الفورم و باقي الشاشة فاضية و تحت جد» | open |  |  |  |
| 5-084 | walk 84 — «الفواتير منيحة وبدها تعديلات بسيطة للجدول اقترحها علي بس عمود الحالة الازرار الي فيه ملزقة في بعض و ضيف داتا ع عمود تم تحويله الى المؤمن.» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-085 | walk 85 — «حسابات العملاء و شركات التأمين بدهم ارقام العمويد بتطلع أصفار فيهم.» ⟶ `/client-accounting` overdue buckets reachable through the api (decision 198 stands) | open |  |  |  |
| 5-086 | walk 86 — «معدلات العمولة كل الجدول بالانجليزي و مش مفهموم هو هذا للعرض ولا بيقدر الشخص يعدل عليه؟.» | open |  |  |  |
| 5-087 | walk 87 — «قنوات الدفع شاشتهم مش مفهومة بدها تصميم أوضح من هيك ما فهمتها و الجدول لشو ما فهمت فهمني اكثر عنها ما اعرفت افهمها.» ⟶ each screen carries one sentence saying what it is for | open |  |  |  |
| 5-088 | walk 88 — «التسوية البنكية بدي فيها بيانات عشان اعرف شكلها ولشو هاي اصلا.» ⟶ each screen carries one sentence saying what it is for | open |  |  |  |
| 5-095 | walk 95 — «و بتطلع انجليزي كمان بدنا تصميم ثاني للجداول الي فيها مش هيك شكل بيخزي.» ⟶ English VALUES in tables: sweep, Arabic by the existing dictionaries, gate | open |  |  |  |
| 5-099 | walk 99 — «مطابقات العقوبات للمراجعة هاي الجدول تاعها بخزي و عمود حالة الملف فيه الف زر و ملزقين ببعض مش عارف شو نعمل فيهم و لسا بطلع في عواميد انجليزي.» ⟶ English VALUES in tables: sweep, Arabic by the existing dictionaries, gate | open |  |  |  |
| 5-103 | walk 103 — «المخاطر التشغيلية ومخاطر المسؤولية المهنية و هاي الشاشة كمان نفس المشكلة طويلة بشكل مش حلو.» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-105 | walk 105 — «دفتر الإقرارات بده بيانات عشان اشوف شكله و الازرار الي فيه بدهم يكونوا ع قريد وحدة مع الحقول الي جنبهم ع نفس المستوى يعني.» | open |  |  |  |
| 5-124 | walk 124 — «شوف شكلها رسمي بيخزي فش مجال بدها تتعدل و يصير فيها بيانات كاملة تخيل و هو ما فيها بيانات لازم انزل لتحت هذا لو فيها بيانات بدي اقعد سنة و انا بنزل عش» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-127 | walk 127 — «تعذّر تحميل بعض القوائم، وما ظهر منها صالحٌ للاستخدام.» ⟶ reproduce why the two lists on `/retention-disposal` failed to load, and fix the read | open |  |  |  |
| 5-130 | walk 130 — «يا الله قديش فيها بيانات و معلومات بس حكي فيها لما دخلت عليها خفت من شكلها والله كمية البيانات و المعلومات فيها رهيبة بدنا نصممها تكون اهون من هيك تصم» | open |  |  |  |
| 5-134 | walk 134 — «الشاشات الي بالمالية بدهم تصميم و تعديل بسيط اقترحلي كيف نعملهم.» | open |  |  |  |
| 5-138 | walk 138 — «مش بس هذول كل اللوحات بهذا السوء بدهم تصميم كامل تغيرر كله هي بس شوي منيحة و مقبولة لوحة الإدارة التنفيذية مقبولة نوعا ما بس برضو بدها كمان تعديل بسيط» | open |  |  |  |
| 5-153 | walk 153 — «اقترحلي تصميم الها و بدها بيانات مش تضل فاضية هيك.» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-156 | walk 156 — «الي استنتجته اغلب الشاشات فيهم نفس المشاكل انه في اقسام و بيانات كثيرة في الشاشة الوحدة مش منطق الاشكال و التصاميم الي شفتها كلها بدها تتصلح ولا اشي ر» ⟶ judgement row — capture, read the picture against its board, fix what the reading finds, and put the capture in front of her as a question | open |  |  |  |
| 5-160 | walk 160 — «الثالث الشاشات بتستنى انا اعمل اشي عشان تتعبى و انا ما بعرف كثير كيف اعبيهم لانهم صعبين وما بفهمهم لهيك بدنا المهندس يعبي النظام ببيانات ع حسب الكيسيز» ⟶ data row — prove on a from-empty + seed + top-up database that the screen fills in BOTH offices, with the count per office | open |  |  |  |
| 5-161 | walk 161 — «اعتبر حالك سينيور عندك خبرة 10 سنين في ال UI/UX و اعملي تصميم كاممل سهل التنقل سهل الاستخدام للموظفين و الي بتحسه بده تشبيك شبكه يعني انها بتنفع تصير » | open |  |  |  |
| 5-167 | walk 167 — «بدي تصميم فيه اكشنز و حركات بدي انيميشين بالنظام جد مش اشي هبل و بدي اغير تصميم تسجيل الدخول مش عاجبيتني بيسيك جدا بدي فيها حركات و تصميم أحلى من هذا » ⟶ the sign-in and rail animations, respecting `prefers-reduced-motion` | open |  |  |  |
| 6a | deferred — the warned-act mechanism and the issuance gate on it: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6b | deferred — the legal-values table: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6c | deferred — the remittance period READ from the legal-values table: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6d | deferred — «تفضية الخانة = امسح»: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6e | deferred — `@nestjs/cli` 12: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6f | deferred — the date-range picker: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6g | deferred — global search: built with proof, or its blocker named and re-dated | open |  |  |  |
| 6h | deferred — the four professional items: built with proof, or each blocker named and re-dated | open |  |  |  |
| 7a | `docs/closure-module-1.md` generated from the module-1 paper and its closure doc, every line a row sliced at run time with a state and a proof; the two «half» (geographic) shown built; every «split»/«moved» line names the module paper it now sits in and the gate checks it is there | open |  |  |  |
| 7b | `docs/closure-module-2.md` from the module-2 paper and decisions 137, 198, 200: every line built, including the four statutory deadlines' places and clocks, the holiday extension, each organisation's rest days, and criterion 5 gated at zero. The paper corrected where it calls the 3 working days «claims» — it is the transfer of claim money to the customer (art. 15/ي/2) | open |  |  |  |
| 7c | `docs/closure-module-b.md` from the census: every field «pick-list» or «free text, and why», 0 undecided, 0 owed; the one field 74 left owed is decided and built | open |  |  |  |
| 7d | the walk — `walk-acceptance.py` reports **in progress = 0** (row 5) | open |  |  |  |
| 7e | messages 70–74 re-read line by line against `main`; any sentence of hers or of a message with no proof is a row here and is built. The count read and the count found unproven are stated; «0 found» names what was read | open |  |  |  |
| 7f | `docs/before-module-3.md` — one page in Arabic: what is closed, the questions that are hers, what waits on hosting, and nothing else | open |  |  |  |
| 8 | full local run INCLUDING `bash scripts/from-empty.sh` and the api e2e; merge on 6/6 + `CLEAN` + 0 flaky, `main` green by name; the report names the checklist table, the walk counts (in progress = 0), the questions file, and what could not be done | open |  |  |  |
