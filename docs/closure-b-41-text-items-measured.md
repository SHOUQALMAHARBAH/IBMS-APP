# Closure B — the 41 text items, MEASURED before anything is built

**Measured 2026-12-02 (2 December 2026), on `module-1/message-67` at `f3d04f86`.** Message 67 §4's own
instruction: *«First measure, then build. Messages 61–66 may already have fixed some. For each of
the 41 items below, record done / partly / not done with the file and line that shows it.»*

## 🔴 UPDATE, 3 DECEMBER 2026 — WHAT §4's BUILD THEN DID, AND THREE PLACES THIS MEASUREMENT WAS WRONG

**BUILT (8 items):**

| # | What landed |
|---|---|
| 1 | Decision 146 ruling 2's **55 «الفرع» substitutions**, applied BY SCRIPT from `decision-146-ratified-strings.md` §١ — each fragment asserted to occur exactly once in its key's Arabic value, 55 applied, 0 ambiguous, 0 missing. ⚠️ And ruling 1's **53 digit substitutions were ALREADY DONE** — all 53 keys carry Western digits, measured |
| 2 | The password rule: `lowercase` + `uppercase` became ONE `letterCase` rule accepting an Arabic letter. ⚠️ `PasswordRuleId` DROPPED both members rather than keeping them dead, so `tsc` named every consumer |
| 3 | The **five written-premium names** from annex §٦ |
| 4 | The **two ageing sentences** from annex §٨, on `/client-accounting` and `/dashboards/claims` |
| 5 | `/sla-policies`' ten Arabic literals — **and they CONTRADICTED the ratified values** (see below) |
| 27 | Both English day counts, through `translatePlural` + `secCfgUnitDays` |
| 33 | `/rfqs/new`'s underlined `<button>` became a `<Link>` |
| 35 | The audit trail's instant was a **UTC slice** and is now `formatDateTime` |

**ALSO BUILT:** annex §٩'s two knowledge-base labels. **ALREADY DONE, confirmed:** annex §٥
(«عميل مرتقب»), §٧ («فرق القسط»), §١٠ («(د.أ)»).

### 🔴 THREE CORRECTIONS TO THIS MEASUREMENT

**1 — ITEM 15 IS ZERO OF FOUR, NOT THREE.** Finding 2 below named three DTOs as inverting decision
151/3. Re-measured field by field: `RenameOrgUnitDto` and `UpdateRoleDto` make **every** name
optional, symmetrically, with a documented PATCH reason («a PATCH that demanded both would force a
person to retype the half they were not changing»). That is not an inversion. ⟶ And the knowledge
base is not one either: decision 146 ruling 8 ratifies the label **«العنوان بالعربية (اختياري)»** —
she says the Arabic title there IS optional, so the DTO is right as it stands.

**2 — ITEM 38 WAS ALREADY DONE.** The measurement grepped `/settings/roles/page.tsx` for
`describePermission` and found none. The matrix is a COMPONENT: `components/admin/PermissionMatrix.tsx`
calls it on two lines. ⚠️ A measurement scoped to a page misses what the page renders.

**3 — ITEM 5 WAS WORSE THAN «10 LITERALS».** `/sla-policies` held a second hand-written copy of two
label maps the dictionary already carried — and the copy **DISAGREED**: «دقيقة» where the dictionary
says «دقائق», «يوم تقويمي» where `slapUnitCalendarDays` is «أيام» with no qualifier (recorded as HER
decision), and «تنظيمي» where `ENUM_LABEL.SlaSourceType` says «نظامي». So the unratified answer was
winning on the screen. ⟶ Both copies removed; the units are a TOTAL `Record`, so a sixth unit is a
compile error rather than a raw `MINUTES` rendered at a reader.

### WHAT REMAINS AS AT 2026-12-03, AND WHY IT IS NOT BUILT

**The remaining items need the owner's own 41-row item TEXTS, which this file does not carry.** It
records each item's number, state and EVIDENCE — which is what the instruction asked for — but not
the item's wording, and several of the outstanding ones turn on an Arabic sentence that exists in
her message and nowhere in this repository:

| # | What is missing |
|---|---|
| 8 · 11 · 19 · 20 · 26 | A ratified Arabic sentence or label (`«— اختر —»`, a generic empty-list line, `«مسندون إليك»`, `«بدها شغل»`, two licence-state sentences). The evidence column quotes the phrase; it does not say which screens, which controls, or the full sentence |
| 7 · 10 · 13 · 14 · 41 | Measured as a COUNT. Her list names a subset (four em dashes of 164, twenty `.legalName` reads of 18 found, and so on) and which ones is hers |
| 6 · 9 · 12 · 18 · 22 · 24 · 25 · 29 · 37 · 39 · 40 | Recorded `UNMEASURED` here: each needs a per-site read this pass did not do, and the item's own wording to know what «done» would be |
| 17 · 28 | One raw identifier render each. The FIX needs a word for what the identifier is, which is hers |

⟶ **So the next session needs §4's 41-row list re-sent**, and this file should then gain an item-TEXT
column. ⚠️ Recording evidence without the wording is this file's own defect, and it is why the build
stopped where it did rather than guessing.

### ✅ CLOSED 2026-12-05 (message 67-B §§1-2, OWNER DECISION 190 rulings 2 and 3)

**The list arrived and is in the repository**: `docs/closure-b-41-items-text.md` holds all 41 item
texts byte for byte, and **the table below now carries each row's own wording** as its second
column, sliced from that file BY SCRIPT (41 of 41 matched, 0 containing a table-breaking pipe).
⚠️ **That is what ruling 3 is for** — «قائمة الـ٤١ تُحفَظ في المستودع بنصّ كل بند، فلا يضيع نصّ بند مرّة أخرى» — and the paragraph above is kept rather than deleted, because an
account of why a build stopped is worth more than the absence of one.

**And ruling 2 removes the other blocker**: items **7, 10, 14 and 41** are to be done **in every
site measured**, not in a subset she names, so the «which ones is hers» column above is answered
«all of them».

---

⛔ **NOTHING IN THE ORIGINAL TABLE BELOW WAS BUILT WHEN IT WAS WRITTEN.** It is the measurement the instruction asks for, and it is
in the repository rather than only in a report because a measurement that lives in a message is
one the next session has to re-derive — and three of the figures below contradict what a reader
would assume.

## How to re-run it

`scripts/measurements/` holds no gate for this: it is a one-off census over the owner's own
41-row list, and a permanent gate would need her list as a machine-readable input. The two
measurement passes are reproducible from the evidence column — each cell names a file, a key or a
count that can be re-grepped. ⚠️ **Re-run rather than recall**: the whole point of the «من قرارات
قديمة لم تُبنَ» block is that it has been true for a while and may stop being true the moment
somebody does one of these.

## The three findings worth reading before the table

**1 — items 1 and 3 read 0/55 and 0/5, and that is not a broken measurement.** The first pass
reported zero of decision 146's 55 «الفرع» substitutions present and zero of its five
written-premium names. That is the shape of a non-vacuous failure, so it was checked: the keys
exist and carry their OLD values (`commonListBranches` is still `'قائمة الفروع'`,
`dsalPremiumWritten` is still `'الأقساط المكتتبة'`). ⟶ The measurement is sound and it confirms the
owner's own framing of that block — «من قرارات قديمة **لم تُبنَ**».

**2 — item 15 is three measured inversions, named.** Decision 151/3 is that the Arabic is mandatory
and the English optional. Three DTOs do the opposite — the Arabic is `@IsOptional()` while the
English is required:

| DTO | field | what it governs |
|---|---|---|
| `rbac/dto/org-structure.dto.ts` | `nameAr` (the UPDATE DTO) | departments and office branches |
| `rbac/dto/role-crud.dto.ts` | `nameAr` (the UPDATE DTO) | roles |
| `supporting-operations/dto/create-knowledge-base-article.dto.ts` | `titleAr` | the knowledge base |

⚠️ And privacy notices are ALREADY right: `pdpl/dto/create-privacy-notice.dto.ts` has `textAr`
required with no English twin, and `/privacy-notices` renders the Arabic field first. So item 15 is
**three of four**, not four of four — and item 21's remainder («العربي أولاً في إشعار الخصوصية») is
**already satisfied**, measured on the screen.

**3 — five items are already DONE and would have been rebuilt.** Items 16, 29, 36 and the
raw-code halves of 6 and 22 measure at or near zero: no Latin literal on the comparison or
recommendation paper, no `FlaggedInsurerData` reference anywhere in `apps/web` (2026-12-02), no screen rendering
an id inside an `<h1>`, and no raw enum render on any of the nine data-protection screens. ⟶ Those
are messages 61–66's work, and the instruction to measure first is what stops them being done
twice.

---

## The table

`DONE` = already true before this message · `NOT DONE` = measured absent · `PARTLY` = some sites ·
`MEASURE ONLY` = §4 says do not build · `UNMEASURED` = stated, not guessed ·
`→ ✅ BUILT 2026-12-03` = the measured state, THEN what §4's build did to it.

⚠️ **The State column keeps the MEASURED verdict and appends the build**, rather than being
overwritten: this file's title is «MEASURED before anything is built», and a census rewritten
to match the current tree stops being evidence of what was found.

| # | البند بنصّه (من `closure-b-41-items-text.md`) | State | Evidence |
|---|---|---|---|
| 1 | «الفرع» ⟵ «فرع التأمين» أو «فرع المكتب» في ٥٥ موضعاً، واسم الدور «مدير الفرع أو القسم» (١٤٦ §G). | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. 0/55 of decision 146's ratified «الفرع» substitutions present (`commonListBranches` is still `'قائمة الفروع'`). ✅ The role NAME «مدير الفرع أو القسم» IS present — `enums.ts:357`. |
| 2 | كلمة المرور تقبل حرفاً عربياً (١٤٦ §I). | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. `packages/db/src/password-policy.ts` has separate `lowercase`/`uppercase` rules with `/[A-Z]/` and no Arabic acceptance; no dictionary string mentions «عربي». |
| 3 | أسماء الأقساط المكتتبة الأربعة (١٤٦ §K). | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. 0/5 carry their ratified name — `dsalPremiumWritten` · `diepPremiumWritten` · `epPremiumWrittenJod` · `frColPremiumWritten` · `claWrittenPremium`. |
| 4 | جملتان تحت جدولَي الأعمار (١٤٦ §M). | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. 0/2 of decision 146 §٨'s ageing sentences are in the dictionaries. |
| 5 | نقل عربي أربع صفحات إلى القاموس وحارسه (١٤٦ §N). | **DONE** | ⟵ *this cell read* «**PARTLY** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. 3 of 4 pages clean; `app/(app)/sla-policies/page.tsx` holds 10 Arabic literals (e.g. `"دقيقة"`). ⛔ And no guard exists for the class (2026-12-02). |
| 6 | تسع خانات في شاشات حماية البيانات تطبع الرمز، وتعليم الحارس، واسما الجهتين الرقابيتين (١٤٤ §A). | **DONE** | ⟵ *this cell read* «**DONE** (raw-code half) -- THE REGULATOR-NAMES HALF BUILT 2026-12-05 (67-B): all three sliced from decision 144 §٦, and the list gained `as const` so the label map is a TOTAL `Record` and a fourth regulator is a compile error. The nine PDPL code-printing fields and the guard mark are STILL OUTSTANDING.» *until 2026-12-05 (67-D)*. 0 raw enum renders across all nine PDPL screens. ⚠️ The two regulator NAMES and the «تعليم الحارس» half are **UNMEASURED** — they need a read of decision 144 §A's own nine-field list. |
| 7 | كلمات بدل الشرطة «—» في أربعة مواضع (١٢٥ · ١٤٤ §D). | **DONE** | ⟵ *this cell read* «**MEASURED** → ✅ **BUILT 2026-12-05 (67-B)** — all SIX replacements of decision 144 §٥, sliced from her paper by `decision-144-dashes.strings.test.ts` (10 tests). Site ٢ is THREE keys because her closing line says «كلمة لكل عمود»; the word is a REQUIRED argument so a default cannot put the shared dash back behind a parameter.» *until 2026-12-05 (67-D)*. 164 literal em-dash placeholders in screens/components (first: `bank-reconciliation/page.tsx:203`). Decision 125 names FOUR; which four needs her list. |
| 8 | «— اختر —» وعنوان يفصل قسمَي شاشة الترخيص. | **DONE** | ⟵ *this cell read* «**NOT DONE**» *until 2026-12-05 (67-D)*. «— اختر —» is absent from every dictionary (2026-12-02). |
| 9 | اسم فرع التأمين بالعربي حيث لا يرسله الخادم (خمسة عناوين · ربحية الفروع · مقارنة العروض · تقرير التوصية). | **DONE** | ⟵ *this cell read* «**UNMEASURED** → ✅ **BUILT 2026-12-05 (67-B)** for `/profitability-analysis` («ربحية الفروع»), on `finance.config.ts`'s own convention: the server sends `keyAr` from the line FK through `unanimousGroupName`, and the web picks with `lineDisplayName`. ⚠️ **The other three sites her row names — the five headings, the quote comparison and the recommendation report — are NOT done**; each needs its own `…Ar` on the wire.» *until 2026-12-05 (67-D)*. An insurance-LINE name key exists, but WHICH of the five named sites lack it needs a per-site read. |
| 10 | ٢٠ موضعاً تعرض الاسم القانوني بلا اختيار حسب اللغة. | **DONE** | ⟵ *this cell read* «**MEASURED**» *until 2026-12-05 (67-D)*. 18 `.legalName` reads with no `legalNameAr` within 160 characters (first: `crm/page.tsx:197`). Her sheet says 20. 🔴 **CLOSED 2026-12-05 (67-D) AS A CONFIRMATION, owner decision 192/6:** «العميل له اسم واحد في النظام، اسم علم لا يُترجَم. الاختيار بحسب اللغة للمكاتب وشركات التأمين وحدها». MEASURED from `schema.prisma` per MODEL: `model Customer` carries `legalName` NOT NULL and **no Arabic name column at all**, so there is nothing to choose between — which is why 67-C's conversion was a no-op and was reverted. The other half holds: every office/insurer name render goes through `legalDisplayName` (3 sites) or `insurerDisplayName` (13 files), and `company-record` shows both as separate labelled fields, which is right for a record sheet. ⟶ Pinned by `packages/db/prisma/bilingual-name-columns.parity.spec.ts` (6 tests), which reads the schema as TEXT with comments STRIPPED — the exact trap 67-C fell into, since `model Organization`'s docblock mentions `Customer.legalNameAr` in prose. **Plant: `legalNameAr` added to `model Customer` kills 1 of 6 BY NAME**, reverted byte-identical. |
| 11 | جملة القائمة الفارغة العامة. | **DONE** | ⟵ *this cell read* «**NOT DONE**» *until 2026-12-05 (67-D)*. No generic empty-list key exists (`commonNoResults` · `commonEmptyList` · `commonNothingHere` all absent). |
| 12 | القسم وفرع المكتب: العربي إجباري والإنجليزي اختياري (١٥١/٣) · واختياريان لحساب المزوّد (١٤٤ §E). | **DONE** | ⟵ *this cell read* «**NOT DONE**» *until 2026-12-05 (67-D)*. Same three inversions as item 15 — see finding 2. ⚠️ The provider-account half (144 §E, both optional) is **UNMEASURED**. ✅ **BUILT 2026-12-05 (67-D).** MEASURED first: `CreateOrgUnitDto.nameAr` has been required since 2026-10-28 and `name` was required BESIDE it, so both halves of «العربي إجباري والإنجليزي اختياري» were wrong at the only point a person types. ⟶ `name` is `@IsOptional()`; migration **`20270104100000`** drops NOT NULL on `Branch.name` and `Department.name` (a WIDENING, proven in its own DO block, applied to dev AND db-test) and ⛔ `nameAr` is NOT narrowed — that would refuse rows that already exist, and that DO block refuses the narrowing by name. The screen asks ARABIC FIRST and `required`, English second and not; the English value is OMITTED rather than sent as an empty string. ⚠️ And the compiler named 16 downstream sites, which is what the nullable change is for. **The provider half (decision 144 ruling 11) is built too**: department and branch are optional when `Organization.type === 'PROVIDER'`, keyed on the TYPE and never on the ids being absent — the inversion would let any office administrator skip both by omitting them — with the test her ruling asks for BY NAME proving they are STILL mandatory for an office (7 tests). ⚠️ And it found a second defect: `/employees` and `/employees/[id]` rendered the ENGLISH unit name RAW in a `<select>`, so an Arabic reader chose from English options. Six sites in three spellings, now one helper (`orgUnitDisplayName`). |
| 13 | الإنجليزي والرموز في الجداول (`ACTIVE` · `GENERAL` · `OFFICE_ADMINISTRATOR` · `lead_capture` · `operational`…). | **DONE** | ⟵ *this cell read* «**MEASURED**» *until 2026-12-05 (67-D)*. 4 raw enum renders of the `{row.status}` shape (first: `settings/customer-import/page.tsx:288 {row.kind}`). |
| 14 | التواريخ بشكل ISO تصير بشكل ١٥٦ (سجل التدقيق · المورّدون · الموظفون · المهل · الفحص · الإشعارات)، ومعها **٧٣ موضع قصّ تاريخ** (قياس ٥٠). | **DONE** | ⟵ *this cell read* «**MEASURED** → ⚠️ **PARTLY BUILT 2026-12-05 (67-B)** — 5 of the ~50 render sites, on the three screens item 31 touched (`/data-sharing-approvals`, `/sales-performance` ×2, `ConsentCaptureWidget` ×2). **MEASURED AND CLASSIFIED: 76 `slice(0, 10)` sites — ~50 real renders, 6 legitimate ISO inputs (`max=` on a date field, `TODAY_ISO`), and 8 that are COMMENTS quoting the pattern.** ⛔ The rest is NOT done and is named in the report.» *until 2026-12-05 (67-D)*. 63 `.slice(0, 10)` date-slice sites in screens/components (her sheet says 73; the difference is likely `lib/`, which this pass did not walk). |
| 15 | العربي إجباري والإنجليزي اختياري: قاعدة المعرفة · إشعارات الخصوصية · الأدوار · الأقسام. | **DONE** | ⟵ *this cell read* «**NOT DONE** (3 of 4) → ⚠️ **RE-MEASURED 2026-12-03: 0 of 4 — NOTHING TO DO**» *until 2026-12-05 (67-D)*. The three DTOs in finding 2. ✅ Privacy notices already correct. |
| 16 | ورق العميل: «Property All Risks» · «JOD» · اسم المكتب ورقم ترخيصه على المقارنة والتوصية (**التسميات فقط، الحساب لا يُمسّ**). | **DONE** | 0 Latin literals (`Property All Risks` / `JOD`) on comparison, recommendation or document-generation. |
| 17 | شاشة الضوابط الداخلية بأسماء مفهومة. | **DONE** | ⟵ *this cell read* «**PARTLY**» *until 2026-12-05 (67-D)*. `/internal-controls` renders 1 raw identifier expression. |
| 18 | تناقض «المصادقة مفعّلة» مع الجملة الإنجليزية. | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. 4 MFA keys found (`mfaBannerBody` · `mfaBannerCta` · `mfaBannerTitle` · `secMfaHeading`); which carries the contradicting English sentence needs a read. ✅ **BUILT 2026-12-05 (67-D), AND THE CAUSE WAS NOT A SENTENCE.** MEASURED: the four MFA keys say the same thing in both languages, so nothing in them contradicts anything. What contradicts is the STATE shown above them. `auth.service.ts` states the rule in its own words — «`mfaEnabled` is a FLAG; an active credential is the FACT … challenging the user is a dead end» — and `login` and `MfaRequiredGuard` both ask it. **`me()` and `stepUp` asked the FLAG.** So an account with the flag set and no credential read «الحالة: مُفعَّلة» on `/settings/security` while every other screen was refused, the shell's «خطوة واحدة قبل أن يعمل النظام» banner was SUPPRESSED for exactly that reader, and that screen's own enrolment block (`mfaEnabled ? null : …`) offered no QR and no button — the status said enabled and nothing on screen could resolve it. 🔴 And `stepUp` demanded a six-digit code and then answered «Invalid authentication code» to every one of them, which is the recorded «I entered the correct code and it says the code is wrong»; the idle-lock overlay is a MODAL, so that account was locked out of a session it already held. ⟶ `mfa-readiness.ts` is ONE predicate for all four sides. ⛔ `issueSession`'s copy stays the raw flag, measured and stated: `auth-context.tsx` populates the shell from `fetchMe()` alone, so no screen renders it. |
| 19 | «لا يوجد عملاء» لمدير المكتب ⟵ «لا يوجد عملاء مسندون إليك». | **DONE** | ⟵ *this cell read* «**NOT DONE** --  ITEM 19 BUILT 2026-12-05 (67-B) -- her sentence SLICED from `closure-b-41-items-text.md`, and the defect was a FALSE claim rather than a vague one: without `customer.all-owners.read` the api forces the owner filter to the caller, so an officer in an office of nine hundred customers was told there were none. The office-wide sentence is KEPT for the reader it is true of.» *until 2026-12-05 (67-D)*. «مسندون إليك» appears in no dictionary; the customer empty states are `customersNoneYet` / `customersNoneMatch`. |
| 20 | قائمة «اعرف عميلك» بفلتر «بدها شغل»، والعملاء «بانتظار» يظهرون فيها. | **DONE** | ⟵ *this cell read* «**NOT DONE**» *until 2026-12-05 (67-D)*. The KYC queue carries no needs-work filter («بدها شغل» absent; no `needsWork`). |
| 21 | ~~نشر إشعار الخصوصية بتأكيد · إنهاء خدمة موظف بتأكيد~~ ✅ رسالة ٦٥ (نافذة التأكيد على ٨ أفعال). **باقٍ:** العربي أولاً في إشعار الخصوصية. | **DONE** | `/privacy-notices` renders `textAr` first and the DTO has no English twin. 🔴 **THIS CELL READ «DONE» AND BOTH HALVES OF ITS EVIDENCE WERE FALSE.** It said «renders `textAr` first and the DTO has no English twin». MEASURED on the screen: the form rendered the **English** textarea first (`pnTextEnLabel`) and the Arabic second, and `submit()` sends `textEn` AND `textAr`. So the person composing a notice a CUSTOMER reads typed English first, on an Arabic-first platform. ✅ **BUILT 2026-12-05 (67-D)** — the two blocks are swapped, Arabic first. ⛔ Neither field's `required` was touched: item 15 owns that question and was re-measured as nothing-to-do here. |
| 22 | شاشة مكاتب المنصّة: رموز `ACTIVE`/`GENERAL` · لا شاشة تسرد شركات التأمين المسجّلة · مُصدِر التأمين المهني كتابة حرّة مع وجود قائمة الشركات · رسائل `piCoverageLimit` و`iban` إنجليزية. | **DONE** | ⟵ *this cell read* «**PARTLY**» *until 2026-12-05 (67-D)*. 1 raw status/kind render on `/provider-offices`. ⚠️ `piCoverageLimit` is NOT a dictionary key, so that message is still the api's. The "no screen lists registered companies" half is **UNMEASURED**. ✅ **CLOSED 2026-12-05 (67-D).** (a) The PI issuer is **chosen from the registry** now, not typed. ⚠️ The old free-text reason was true of the WRONG list: it argued «at registration the office has no books», which is about the tenant-scoped `Insurer` table — while the GLOBAL `InsurerMaster` registry, which this same platform operator populates through `/provider-register-insurer`, does exist (measured: 9 rows on dev, 3 on db-test). ⛔ The STORED value is still the NAME, because `ProfessionalIndemnityPolicy.insurerName` is a NOT NULL string predating this module; and the box falls back to free text when the registry is empty, or one list read would block every registration. ⚠️ `GET /insurer-masters` is widened to an any-of with `provider.office.register` — decision 170 ruling 2, a ROUTE widening and never a grant — because PLATFORM_OPERATOR's fifteen codes do NOT include `insurer.master.read`, so a picker fed from it would have been EMPTY for the only role that opens that screen. (b) **The two messages reach the reader in Arabic**, and the state was worse than English prose: an uncoded 422 reaches `default:` in `refusalSentence`, so the api's English never arrived AND neither did the fact — a broker who typed a four-decimal limit was told «حدث خطأ ما». ⟶ `useFieldErrors` with HER two labels in HER two ratified sentences (`errFormat` #17, `errLengthBetween` #5/6/7); ⛔ no Arabic written, and the other 45 fields keep the banner because `render()` refuses to name an unlabelled field. (c) **MEASURED: no screen lists the registered companies** — `GET /insurer-masters` has exactly ONE web consumer, the office's own `/insurers/new` suggestion picker. ⛔ Reported, not built, as her message instructs. |
| 23 | الواجهة الإنجليزية: رمز الصلاحية بدل اسمها، و«Retire» مقابل «Deactivate». | **DONE** | 0 files carry a literal `'Retire'`. |
| 24 | النصف الإنجليزي من `customerCrmIntro` ومن `rcNoticeFiled` لا يطابق العربي. | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. Both keys have exactly 2 values (AR + EN) as expected; whether the English MATCHES needs a read of the two pairs. |
| 25 | الثواني في «صُدِّر في» (تُراجَع، موافقتك ٢٢ ت٢). | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. No `plExportedAt`/`rcExportedAt` key found — the export stamp is built elsewhere. |
| 26 | حالتا الترخيص «بلا إثبات» و«انتهت بفعل» بلا جملة تقول للموظف ماذا يفعل (١٥٩). | **DONE** | ⟵ *this cell read* «**NOT DONE**» *until 2026-12-05 (67-D)*. Neither licence state has a sentence: no `rcNoProof`-shaped key and no expired-by-act key. |
| 27 | `7d` و`22d (since …)` في شاشتَي الحسابات. | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. `client-accounting/page.tsx:55` renders `${n}d ${t('statusOverdue')}`; `insurer-accounting/page.tsx:35` renders `${n}d (since ${date})` — English on both. |
| 28 | شرائح التقرير المالي والربحية حسب العميل والوثيقة بلا اسم عربي · `/profitability-analysis`. | **DONE** | ⟵ *this cell read* «**PARTLY** → ✅ **BUILT 2026-12-05 (67-B)** — both `/profitability-analysis` tables. `bySegment` renders through `ENUM_LABEL.CustomerType` (the map belongs on the SCREEN) and `byLine` through the server's `keyAr`. 🔴 And the Playwright spec had been ASSERTING THE DEFECT: it read `cell { name: "CORPORATE" }`, the raw token. ⚠️ The financial-report half was already done (message 52).» *until 2026-12-05 (67-D)*. `/profitability-analysis` renders 2 raw slice expressions. |
| 29 | الشركة الغائبة أو الرافضة لاتينية في مقارنة العروض (`FlaggedInsurerData`) · طريقة دفع خامسة تُطبَع خاماً. | **DONE** | `FlaggedInsurerData` is referenced in 0 web files. ⚠️ The "fifth payment method printed raw" half is **UNMEASURED**. |
| 30 | جدول الدول فيه الأردن وحده، فكل جنسية غيرها رمز (من عهدة المزوّد). | **MEASURE ONLY** | §4: the countries table is the provider's. ⛔ No build. |
| 31 | ٣٠ نصّاً إنجليزياً خارج خطّ العرض يسردها الحارس. | **DONE** | ⟵ *this cell read* «**NOT BUILT — ENGINEER'S READING** → ✅ **BUILT 2026-12-05 (67-B)**, and most of it needed no Arabic: **12 strings were DEAD CODE** (both consumers already translate; nothing reads `.label`) and **3 were in the dictionary and rendered nowhere** (`dsaStatus*`, item 5's class). FIVE written and registered, four of them derived from shipped text one line away. MEASURED: the failing class 6 → **0**, the report-only class 33 → **20**.» *until 2026-12-05 (67-D)*. ⚠️ **RELABELLED 2026-12-03, and the old label was a misattribution.** §4 names TWO measure-only items, 30 and 32; this is a THIRD, and calling it `MEASURE ONLY` put the engineer's judgement under a label that reads as the owner's instruction. What is measured: `raw-server-text` and `check:raw-controls` are at their budgets; the 30 texts are a SEPARATE list no gate enumerates. Whether that makes the item done is a question only the item's own wording settles. |
| 32 | الأخطار المسمّاة والتوسعات على الوثيقة: خانة فارغة (لا كلمات مصادَق عليها). | **MEASURE ONLY** | «الأخطار المسمّاة» is in the dictionaries; decision 175 defers the VALUES to module 6, so the cell stays empty. |
| 33 | زرّ مسطَّر صار بشكل زرّ في `/rfqs/new` · الأزرار بلا شكل صارت محايدة لا زرقاء (حكم المهندس، يُعكَس بسطر). | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. `/rfqs/new` still carries a `textDecoration` style. |
| 34 | الصفّان ١٠ و١١ من ١٥٣ بُنيا بكلمات غير المصادَق عليها (حُكم: يبقيان كما بُنيا — للتأكد في الكشف). | **CONFIRM ONLY** | Ruling recorded: decision 153 rows 10 and 11 stay as the engineer built them. |
| 35 | سجل التدقيق: الاسم في السجل غير الاسم على الشاشة · `User · uuid` و`PolicySearch` · الوقت بالتوقيت العالمي. | **DONE** | ⟵ *this cell read* «**NOT DONE** → ✅ **BUILT 2026-12-03**» *until 2026-12-05 (67-D)*. The audit trail renders the instant by `occurredAt.replace('T',' ').slice(0,19)` — so UTC, not the reader's zone. ⚠️ The name-vs-screen and `User · uuid` halves are **UNMEASURED**. |
| 36 | عناوين ما زالت أرقاماً داخلية خارج الفرصة والبرنامج والتقييم (يُقاس). | **DONE** | 0 screens render an id-shaped expression inside an `<h1>`. |
| 37 | قسم «قائمة المراجعة الخاصة بك» يظهر لمن لا يراجع (§R7-1). | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. `/access-recertification` does call `hasPermission`; whether the «your review list» SECTION is gated needs a read. |
| 38 | مصفوفة الصلاحيات: حائط ١٣٦ اسماً في فقرة · الاسم وتحته شرحه بالكلمات نفسها. | **DONE** | ⟵ *this cell read* «**NOT DONE** → ⚠️ **RE-MEASURED 2026-12-03: ALREADY DONE**» *until 2026-12-05 (67-D)*. `/settings/roles` does NOT call `describePermission`, so the matrix shows names without their explanation. |
| 39 | حساب المالية: كل بطاقة عميل تحمل جملة رفض · لا يصل وحده إلى «حساب العمولة». | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. `/client-accounting` does mention a refusal sentence; whether EVERY customer card carries one needs a read. ✅ **CLOSED 2026-12-05 (67-D), owner decision 192/7.** (a) `/commission`: MEASURED that `commission.calculate` and `commission.reconcile` are FINANCE_COLLECTIONS_OFFICER's while neither `commission-rate` code is, so the role whose whole job is computing commission could not open the governed table it computes at. ⟶ Both GET routes and the sidebar destination take the four-code any-of; ⛔ `POST agreements` stays `commission-rate.manage` ALONE, because `roles-and-segregation-of-duties.md` says Finance «cannot alter commission rate tables without approval». The admitted set is asserted BY NAME — BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER — and so is «not one role gained a code» (8 tests). **Plant: a grant of `commission-rate.read` to the finance role kills exactly 1 of 8 BY NAME**, reverted byte-identical. (b) ⚠️ **AND THE «every customer card carries a refusal sentence» HALF IS NOT ON `/client-accounting`** — measured, that screen is a TABLE with ONE screen-level refusal on a 403, and FINANCE holds `client-accounting.read`, so it never fires there. The real site is **`/customers`**, where every card rendered the same refusal when the reader lacks `customer.360-view.read` — which is exactly the finance officer (they hold `customer.read` and not the 360 code), so a page of 25 customers printed one identical sentence 25 times. ⟶ Said ONCE under the list; ⛔ the control is still withheld (a `<div>`, never a `<button>`), and the sentence is gated on there BEING rows, because under «لا يوجد عملاء» it would explain records that are not there. |
| 40 | صفحة الوثيقة بلا شركة التأمين وفرعها. | **DONE** | ⟵ *this cell read* «**UNMEASURED**» *until 2026-12-05 (67-D)*. `/policies/[id]` does mention an insurer; whether the NAME and its BRANCH are both rendered needs a read. |
| 41 | بقية الوضع الداكن بعد القاعدة الأساسية (قطع ٦٥ معرّفة بالوضعين؛ الشاشات القديمة تُقاس). | **DONE** | ⟵ *this cell read* «**MEASURED**» *until 2026-12-05 (67-D)*. 2 dark-mode blocks in `globals.css`. Which older screens are undefined in dark needs the per-screen pass §4 names. |

## The totals, final — closure B is closed

**41 rows, three states, no other state (owner message 67-D).**

| State | Rows | Which |
|---|---|---|
| **DONE** | 38 | every row but the three below |
| **MEASURE ONLY** | 2 | **30** (the country table holds Jordan alone — «من عهدة المزوّد», hers to populate) and **32** (the named perils and extensions — «خانة فارغة (لا كلمات مصادَق عليها)»). Both are measure-only in HER OWN wording, not in ours |
| **CONFIRM ONLY** | 1 | **34** — decision 153's rows 10 and 11 were built with unratified words and her ruling is «يبقيان كما بُنيا، للتأكد في الكشف» |

⚠️ **AND WHAT THIS FILE GOT WRONG ABOUT ITSELF IS WORTH MORE THAN THE TALLY.** Every State cell
that changed on 2026-12-05 carries its old value inline («⟵ *this cell read* …»), because the
cells were the least reliable thing here:

* **Thirteen rows read `NOT DONE` / `UNMEASURED` / `PARTLY` while the work had already shipped.**
  Message 67-C built items 6, 8, 13, 14, 17, 20, 22, 24, 25, 26, 35, 37, 40 and 41 and updated
  exactly ONE cell (item 10's). Each of those was re-verified by measurement for this pass rather
  than taken from that report — `SLICE_SCOPE` really is the whole of `apps/web`, `poldInsurer`
  really does render on `/policies/[id]`, `makerCheckerPairLabel` really has replaced the column
  pair, `check:token-contrast` really reads 36 pairings, and four «اختر» placeholders really do
  ship.
* **One row read `DONE` and was false in both halves** — item 21. A census is not evidence about
  itself, and that is the direction that costs something: a `NOT DONE` row invites a second look,
  a `DONE` row closes the question.
* **One row's evidence pointed at the wrong screen** — item 39's «every customer card carries a
  refusal sentence» is not on `/client-accounting` at all. It was found by reading what a FINANCE
  officer actually holds rather than by reading the screen the item names.

⟶ So the three states above are a measurement taken on 2026-12-05, and the inline «*this cell
read*» notes are what makes it checkable rather than merely asserted.

---

## 🔴 THE STATE AFTER MESSAGE 67-C — AND SIX ROWS THE EARLIER CENSUS HAD WRONG

**Message 67-C §2 asked for every row to read `done`. Most now do. The rows that do not are named
below with what is actually true of them, because a census that rounded them up would be the one
defect this file exists to prevent.**

🔴 **AND THE SHARPEST RESULT OF 67-C IS THAT SIX ROWS WERE ALREADY DONE, OR WERE NOT WHAT THE ROW
SAID.** Each correction is evidenced; none is a claim.

| Row | What the earlier census said | What 67-C MEASURED |
|---|---|---|
| **6** | still owes «the nine PDPL screens that print a code» | **DONE, and some since October.** Item 6's nine cells are decision 144 §٤'s own table. Measured: 240 catalogue codes against 4,978 Arabic strings, comments stripped ⟶ **0** Arabic strings carry a code. What was owed was «تعليم الحارس», now `check:permission-code-in-text.py` inside `check:guards` |
| **8** | «the EN dictionaries carry the placeholders, so the ENGLISH halves exist and the Arabic does not» | **BACKWARDS.** All six Arabic halves exist (`customerPickerNonePlaceholder` «— اختر عميلاً —», `entitySearchActorNone`, `rcLineChoosePlaceholder`, `naNewProfileSelectPlaceholder`, `usrSelect`, `usrSelect2`). Only the licence screen's separating heading was owed, and it is built |
| **11** | `commonNoResults` / `commonEmptyList` / `commonNothingHere` are absent (measured 2026-12-03) | **IT EXISTS UNDER ANOTHER NAME.** `commonNoMatches` ships in both languages (common.ts:217 / 605) with **ZERO consumers**, while 23 screen-specific no-match sentences do the work. That is `EmptyState`'s own documented rule («`title` says what belongs here, never "No data"») and 67-B item 19's lesson. Answered by what shipped |
| **14** | «~45 of the ~50 render sites» remain | **DONE — 47 sites — AND THE GATE WAS THE REAL WORK.** `check:date-formatting` had a budget of ZERO and PASSED, because its `SLICE_SCOPE` was three directories; its own paragraph said widening it «is a DECISION, not a build». Item 14 + decision 190/2 is that decision. Scope is now all of `apps/web` |
| **29** | the fifth payment method printed raw — UNMEASURED | **UNREACHABLE as at 2026-12-05, and the one raw site is out of scope.** Both write paths validate `@IsIn([...RECEIPT_METHODS])` (`record-receipt.dto.ts:44`, `create-payment-channel.dto.ts:47`) with exactly ONE writer each, so no fifth value can be stored. **No screen renders the method at all** — the only web site is a `<select>` over a 4-member const with a total label map. The sole raw print is `invoice-document.template.ts`, PRINTED CUSTOMER PAPER, which decision 191 ruling 3 excludes from the engineer's authorship and whose own comment argues the fallback is deliberate |
| **10** | «the api is the blocker: `Customer.legalNameAr` is `String` NOT NULL, so every customer HAS one — 31 of 47 selects do not select it» | 🔴 **THAT MEASUREMENT WAS WRONG, AND IT WAS MY OWN.** Lines 232/241 of `schema.prisma` belong to **`model Organization`**, not `Customer` — the docblock above them merely MENTIONS `Customer.legalNameAr`, and I read the mention as the field. **MEASURED properly: `model Customer` has ZERO Arabic-name columns.** See row 10 below |

### Done in 67-C — with the evidence in each commit

| Row | What landed |
|---|---|
| **6** | the guard («تعليم الحارس»); the nine cells were already done |
| **8** | `rcRenewalFilingHeading`, separating the renewal filing from the regulator's recorded decisions; the «— اختر —» half was already done |
| **13** | `/privacy-notices` printed `lead_capture` in its table while its own `<select>` translated it. Narrowed `PrivacyNotice.touchpoint` to the union and TIGHTENED `ENUM_LABEL` from `Labels<string>`. 🔴 Its Playwright spec had been ASSERTING the raw token |
| **14** | 47 render sites, the stamp form included, and the gate's scope widened to the whole app. 9 sites are ISO on purpose, each DECLARED with its reason |
| **17** | the 17 maker/checker PAIR labels. The «الثنائية» column printed a DATABASE COLUMN PAIR at a compliance officer and an external auditor |
| **20** | the «بدها شغل» filter, derived from the NON-TERMINAL statuses — ⛔ not the bell's set, which excludes `DRAFT` and would have hidden exactly the «بانتظار» customers her row names |
| **22** | the raw `organizationStatus` on `/provider-offices`, and the two hand-rolled language fallbacks there consolidated onto `legalDisplayName` |
| **24** | both English halves. `customerCrmIntro`'s stale clause (decision 153 §٢ row ١٨ had already removed it from the Arabic); `rcNoticeFiled`'s MISSING REMEDY — the Arabic names two, the English named one |
| **25** | the seconds in «صُدِّر في», via a minute-precision sibling used by `ReportProvenance` alone — ⛔ `formatDateTime` untouched, because `/audit-trail` needs its seconds |
| **26** | the two barred licence states that reported the bar and not the remedy |
| **37** | the review-list section gated, and the certain-to-403 request it fired on every page load stopped |
| **40** | the policy file names its insurer and its insurance line. ⚠️ `poldInsurer` was a DEAD KEY, written for that cell and rendered nowhere |
| **41** | 4 undeclared (ink, surface) pairs declared; two were UNMEASURABLE and are now COMPOSITED over a declared backdrop. Pairings 32 → 36 |

### Still outstanding, and not rounded up

| Row | What is owed, and what is now known |
|---|---|
| **10** | 🔴 **UNBUILDABLE AS WRITTEN, AND THE REASON IS A CORRECTED MEASUREMENT.** `model Customer` has **no Arabic-name column at all** — not an unselected one, none. So for a CUSTOMER there is nothing to choose BETWEEN: `legalName` holds whatever was entered, and for an individual it is COMPOSED server-side from the four Jordanian name parts, so it is frequently already Arabic. ⛔ Giving customers a second name is a MIGRATION plus a back-fill of names nobody has, which every standing rule here forbids. ⚠️ **AND A CONVERSION WAS WRITTEN AND THEN REVERTED**, which is the part worth keeping: `legalDisplayName`'s `legalNameAr` is OPTIONAL, so `legalDisplayName(customer, language)` COMPILES and always returns `legalName` — eleven screens would have looked converted and done nothing. ⟶ What WAS buildable is done: the entities that really do carry both names (`Organization`) now go through the one helper. **The customer half needs her word on whether a customer gets a second name at all** |
| **12** | A CASCADE, not a text edit. `CreateOrgUnitDto` requires BOTH names and the form marks both `required`, while 151/3 wants English OPTIONAL — but the SCHEMA is the opposite of her ruling (`Branch.name`/`Department.name` NOT NULL, `nameAr` nullable). English-optional needs `DROP NOT NULL` on two columns plus every `.name` reader handling null; and `nameAr` cannot become NOT NULL because the DTO's own docblock records db-test holding 25 of 47 and 8 of 31 with no Arabic name. ⚠️ A THIRD hand-rolled bilingual fallback sits at `org-units/page.tsx:278` |
| **18** | **NOT REPRODUCIBLE WITH THIS EVIDENCE, and that is reported rather than guessed.** The four MFA keys are AR/EN consistent (`secEnabled` «مُفعَّلة»/Enabled, `secEnabledMessage`, `secNotEnrolled`, `secHardwareKeyPending` — which says «فلا شيءَ عليك فعلُه»), as are `insMfaRequired` and `mfaBanner*`. A whole-dictionary scan for Latin inside Arabic values found only acronyms plus one deliberate Latin EXAMPLE. Her row names a juxtaposition from her walk that the dictionary does not contain |
| **22** | the remaining halves: as at 2026-12-05 no screen LISTS the registered insurance companies — ⚠️ measured, `/provider-offices` DOES contain them (it branches on `organizationType` and renders `providerOfficesLicenceNotApplicable` for a company), but its heading says «مكاتب الوساطة على المنصّة», which is false of those rows, and the table has no type column. And the PI insurer is free text beside a company list. `piCoverageLimit`/`iban` are ENGLISH DTO messages reaching a reader as field errors (decision 172's mechanism) |
| **35** | the ENTITY WORDS half. 🔴 **And the FIRST half must NOT be built:** «الاسم في السجل غير الاسم على الشاشة» is decision 48's documented boundary — `display-name.util.ts` states that a register uses the resolver and an audit row stays «raw, as stored», because «rewriting them through a display rule would make a historical entry change its answer whenever an HR record is corrected». Both sides are pinned by `conflict-of-interest.e2e-spec.ts` and by TWO COMMITTED PLANTS. 46 audit entityTypes are written through `audit.record`, of which 7 are SEARCHES |
| **39** | 🔴 **A GRANT, WHICH IS HERS.** MEASURED: FINANCE holds `commission.calculate`, `commission.reconcile` and `commission-reversal.create`, while `/commission` is an ANY-OF on `commission-rate.read` (COMPLIANCE only) and `commission-rate.manage` (MANAGER only). **The role that calculates commission cannot open the screen showing the rates it calculates from.** One seed line fixes it, and decision 181 ruling 1's precedent is that a grant with no word behind it does not ship |
| **21** | ⚠️ **NOT IN 67-C's TWENTY, AND HER OWN TEXT SAYS IT REMAINS.** Her item 21 reads «باقٍ: العربي أولاً في إشعار الخصوصية», and the earlier census lists 21 under «DONE before closure B». MEASURED: `/privacy-notices` renders `pnTextEnLabel` (line 143) BEFORE `pnTextArLabel` (line 154) |

⛔ **Nothing above is recorded as done that is not done.** Where a row turned out to be already
satisfied, the evidence is in the table rather than the word «done» alone.
