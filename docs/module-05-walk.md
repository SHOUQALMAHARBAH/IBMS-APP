# Module 5 — what is ready for the coordinator's walk

**24 December 2026 · owner decision 211 · written to decision 206.**

A row here has two states and no third: `open`, and `ready for the walk`. **Nothing in this
file is closed.** A row closes when the coordinator has walked it on the owner's database, and
that is recorded by her, not here.

Every `ready for the walk` row names the **act** that proved it — a Playwright spec under
`apps/web/e2e/live/` that runs against the real api on a walk database rebuilt from nothing,
signs in through the product's own sign-in as the role the row names, and contains no
`page.route`. Run them all with `bash scripts/walk-and-live.sh`.

The accounts are the demo office's (`demo.<name>@office-a.ibms.internal`), with the password the
owner chose when she ran the demo seed. **The two new permission codes are held in the two demo
offices only** (decision 211 answer 6): no role in a real office holds them, and they are not in
the new-office template.

## The rows

| # | what was asked | state | sign in as | the clicks | the act |
|---|---|---|---|---|---|
| 1 | One agreement record per insurer, in one tab (answer 1) | ready for the walk | `demo.manager` — BRANCH_DEPARTMENT_MANAGER | شركات التأمين → open a company → tab «الاتفاقية» → «+ تسجيل الاتفاقية» → fill → save. Repeat on two more companies with different figures; reopen each and read its own figures back. | `insurer-agreement.live.spec.ts` — «three insurers hold three different sets of durations, and each is read back as its own» |
| 2 | A change adds a dated row and never erases the old one (answer 1) | ready for the walk | `demo.manager` | Same tab → «تعديل الاتفاقية» → change one figure, write a note → save. The new figure is in force; «سجلّ التغييرات» shows the earlier row with the earlier figure. | same file — «a change adds a dated row and never erases the old one» |
| 3 | Credit ceiling in days only (answer 3) | ready for the walk | `demo.manager` | The form has one box for it, in days. There is no amount box. | same file, act 1 (the box is filled and read back in days) |
| 4 | Settlement cycle is a list of four, with commission payment days beside it (answer 4) | ready for the walk | `demo.manager` | The form's «دورة تصفية العمولة» offers شهرية · كل ثلاثة أشهر · كل ستة أشهر · سنوية, and «مدّة سداد العمولة (أيام)» sits beside it. | same file, act 1 (three of the four values are chosen and read back) |
| 5 | The 9 working days are editable by the office, never called legal, and live in the durations table (answer 5) | ready for the walk | `demo.manager` | الالتزام والمخاطر → مُدَد الخدمة → the row «ردّ شركة التأمين على طلب السعر»: 9, أيام عمل, source «داخلي», «ليست إلزاماً قانونياً», in an editable box. | `insurer-record-and-closures.live.spec.ts` — «the nine working days are a row on the durations screen…» |
| 6 | The two codes: manage for the manager; read for manager, placement, finance, compliance — demo offices only (answer 6) | ready for the walk | each of the four, then `demo.officeAdmin` | Manager: the tab and its button. Placement, finance, compliance: the tab with no button. Office administrator: **no fourth tab at all**. Finance reaches the list from the rail. | `insurer-agreement.live.spec.ts` — the placement, compliance, finance and office-administrator acts |
| 7 | A reader does not see the commission rate unless he already holds the permission to read it; the api omits it (answer 7) | ready for the walk | `demo.placement` then `demo.compliance` | Placement: the tab shows the agreement and **no «نسب العمولة» section**. Compliance: the same tab shows it. | same file — «PLACEMENT_TECHNICAL_OFFICER reads the agreement and is sent no commission rate» · «COMPLIANCE_OFFICER … is shown the rates» |
| 8 | The company's rest days (Part 1) | ready for the walk | `demo.officeAdmin` — OFFICE_ADMINISTRATOR | Open a company → «تعديل» → tick the rest days → save → reload: the days are on the file. | `insurer-record-and-closures.live.spec.ts` — «OFFICE_ADMINISTRATOR records the company’s rest days and its broker-relations contact…» |
| 9 | The three broker-relations fields (Part 1) | ready for the walk | `demo.officeAdmin` | Same panel: name, e-mail, phone of the company's broker-relations officer → save → tab «شروط مكتبك وجهات الاتصال»: all three are shown. | same act |
| 10 | Sign in as an insurance company and walk its users and roles screens (Part 1) | ready for the walk | a company administrator — see the note below | Rail → المستخدمون: create a user; the panel closes and says «تم إنشاء المستخدم بنجاح». Rail → الأدوار والصلاحيات: the company's one role is listed, and the brokerage's two-person operations list is **not** shown. | `insurance-company-admin.live.spec.ts` |
| 11 | The deductible, with no minimum imposed (Part 2) | ready for the walk | `demo.compliance` — COMPLIANCE_OFFICER | المخاطر التشغيلية ومخاطر المسؤولية المهنية → tab «وثيقة المسؤولية المهنية» → «تسجيل وثيقة مسؤولية مهنية» → «مبلغ التحمّل» 0.500 → save: the row shows 0.500. A second policy with the box left empty shows «لم يُسجَّل». | `insurer-record-and-closures.live.spec.ts` — the two deductible acts |
| 12 | The data-processing agreement: its absence warns, is recorded, and never blocks (Part 2) | ready for the walk | `demo.compliance` | Open a company → «الاتفاقية»: the warning is shown; «تسجيل الشركة في سجلّ المورّدين» registers it and the warning stays, saying no agreement is in force and that it blocks nothing. The agreement on the same tab was saved under that warning. | `insurer-agreement.live.spec.ts` — «a missing data-processing agreement warns, is recorded, and blocks nothing» |
| 13 | A new form for the same insurer and line becomes the active one; the old one is kept (answer 2, Part 2) | ready for the walk | `demo.officeAdmin` | Open a company → tab «نماذج الشركة» → add a form for a line that already has one: it is accepted, and the list keeps the earlier one. | api: `apps/api/test/office-insurer-forms.e2e-spec.ts` — «makes the NEW form for the same insurer and line the active one, and keeps the old»; the screen's save is `insurer-form.live.spec.ts` |
| 14 | An insurer's Word form laid out as a TABLE goes in through the screen, is reviewed, and is saved as an ordinary version (decision 215 rulings 1, 2, 4) | ready for the walk | `demo.officeAdmin` | Open a company → tab «نماذج الشركة» → «+ نموذج جديد» → choose a line → «اختيار ملف Word» → `docs/samples/word-forms/sample-1-table.docx`. The builder fills with the proposed fields and a note says how many were found. Correct one name, delete one field, add one, move one up → save. The list shows the new version; open it: the original file is named and «تنزيل الملف الأصلي» hands back the file exactly as uploaded. | `apps/web/e2e/live/word-form.live.spec.ts` — «a table of labels and empty cells» |
| 15 | The same, for a form of UNDERLINED BLANKS (decision 215) | ready for the walk | `demo.officeAdmin` | As row 14 with `docs/samples/word-forms/sample-2-underlined-blanks.docx`. | `apps/web/e2e/live/word-form.live.spec.ts` — «labels followed by underlined blanks» |
| 16 | The same, for a form of CHECKBOXES — the choices arrive as a pick-list's options (decision 215) | ready for the walk | `demo.officeAdmin` | As row 14 with `docs/samples/word-forms/sample-3-checkboxes.docx`. A «قائمة اختيار» field shows its choices in the «الخيارات» box, where they can be corrected. | `apps/web/e2e/live/word-form.live.spec.ts` — «checkbox groups» |
| 17 | What was not recognised is said on screen; a document with no recognisable field opens the EMPTY builder under one Arabic sentence, never an error (decision 215 ruling 3) | ready for the walk | `demo.officeAdmin` | As row 14 with `docs/samples/word-forms/sample-1-table.docx`: under the note, «ما لم يُتعرَّف عليه» lists what was not read, with its text. Then `docs/samples/word-forms/sample-4-no-fields.docx`: the builder is empty and one sentence says no field was recognised and to add them by hand. No error is drawn. | `apps/web/e2e/live/word-form.live.spec.ts` — «a document with no recognisable field opens the EMPTY builder under one Arabic sentence — never an error» |
| 18 | A hostile or wrong file is refused with its own Arabic reason, and nothing is proposed (decision 215 ruling 5) | ready for the walk | `demo.officeAdmin` | As row 14 with each file under `docs/samples/word-forms/hostile/`: a renamed non-Word file, a file with a macro, a file that links to an outside picture, an over-packed archive, an archive of too many parts. Each shows its own sentence and the builder stays as it was. A file over 2 MB is refused before it is uploaded. | `apps/web/e2e/live/word-form.live.spec.ts` — the five «refused — …» acts and «a file over 2 MB»; all eight hostile files, on both routes, in `apps/api/test/module-5-word-forms-and-suspension.e2e-spec.ts` |
| 19 | Whoever holds the manage code suspends the agreement with a written reason; «موقوفة» shows on the tab and in the insurers list; it is a new dated row; it warns and blocks nothing (decision 217) | ready for the walk | `demo.manager` — BRANCH_DEPARTMENT_MANAGER | Open a company that has an agreement → «الاتفاقية» → «إيقاف الاتفاقية». Saving with no reason is refused under the box. Write a reason → save: «موقوفة» and the reason show above the terms, «سجلّ التغييرات» has one more row saying «أُوقفت الاتفاقية», and شركات التأمين shows «الاتفاقية موقوفة» beside the company. Then change a term and save: it is accepted, and the agreement is still suspended. | `apps/web/e2e/live/agreement-suspension-and-copy.live.spec.ts` — «suspended with a written reason…» |
| 20 | A reader of the agreement sees «موقوفة» and its reason and has no button to lift it; the manager lifts it the same way, with a reason, as a new dated row (decision 217) | ready for the walk | `demo.finance` — FINANCE_COLLECTIONS_OFFICER, then `demo.manager` | As finance: شركات التأمين shows the mark; the tab shows «موقوفة» and the reason and neither «إيقاف الاتفاقية» nor «رفع الإيقاف». As the manager: «رفع الإيقاف» → reason → save: the mark is gone from the tab and the list, and the history keeps both rows with their reasons. | `apps/web/e2e/live/agreement-suspension-and-copy.live.spec.ts` — «a reader of the agreement sees «موقوفة»…» and «lifted the same way…» |
| 21 | The signed agreement copy is the FILE itself — PDF or an image, checked by content — and whoever may read the agreement downloads it; the text line stays, optional (decision 215 ruling 6) | ready for the walk | `demo.manager`, then `demo.finance` | As the manager: «الاتفاقية» → the row «ملف العقد الموقّع» → «رفع ملف العقد الموقّع». A Word file renamed `.pdf` is refused with its reason. A real PDF is accepted and its name shows. As finance: «تنزيل» hands back the same file. The form's «مرجع نسخة العقد الموقّعة» line is still there and may be left empty. | `apps/web/e2e/live/agreement-suspension-and-copy.live.spec.ts` — «the signed copy is the FILE…» |
| 22 | A newly registered office starts on every default duration, sees the notice that they are defaults it may change, and logs a complaint and a data-subject request without a refusal; none of its rows is marked legal (decision 137 §9) | ready for the walk | the administrator of an office registered for the walk — see the note below; then `demo.manager` | As the new office's administrator, with a role that may read the durations: المُدد shows the notice «هذه المُدد قيم افتراضية وضعها النظام…» above 21 rows, none of them marked «قانوني». Log a complaint, then a data-subject request: both are accepted. As `demo.manager`: the same notice is on the demo office's screen. | `apps/web/e2e/live/new-office-default-durations.live.spec.ts` — both acts; the rows by name in `apps/api/test/brokerage-office-registration.e2e-spec.ts` «decision 137 §9» |

**Row 10's account.** No seeder writes an insurance company with a usable sign-in. To walk it by
hand: as the provider operator, register an insurance company (شركات التأمين on the provider's
side) and invite its administrator; that person sets a password from the invitation, is made to
change it on first sign-in, pairs an authenticator, and signs in. The act does exactly this,
through the same routes.

**Row 22's account.** A new office is born with ONE role, its administrator, which holds
administration only (decision 131). To walk it by hand: as the provider operator, register a
brokerage office and invite its administrator; that person signs in, builds a role from the
matrix holding «يقرأ المُدد», the customer, complaint and data-subject-request codes, and gives it
to themself. The act does exactly this — **inside the throwaway office it registered, and
nowhere else**: no role in the demo offices or in any real office was given a code.

**Rows 14–21 store files.** Both kinds of file go into the store insurance certificates already
use, whose own limit is 2 MB a file. That limit was not raised.

## What is NOT in this module, and is not a row

- **Part 3** — the per-insurer response time replacing the 9 when a request for quotes is
  created. Recorded in `docs/modules/module-06-request-for-quotes.md`; not built here, by the
  brief.
- **The insurer portal (module 19).** Decision 212 lifted its legal hold; it is built after
  module 6. Recorded in `docs/modules/module-19-insurer-gate.md`; nothing of it is built.
- ~~**The Word form generator** waits on hosting.~~ **Corrected 24 December 2026 — decision 215:
  it does not wait on hosting.** Uploading an insurer's Word form, reading it, reviewing the
  proposed fields and saving them as an ordinary version is BUILT (rows 14–18 above), in the
  store insurance certificates already use. Filling the form and writing
  the answers back into the Word file is module 6's (decision 215 ruling 7), recorded in its paper. **The product
  reference number** stays reserved.
- **Nothing computes a remittance or a commission deadline from the agreement's fields.** They
  are stored and read. No invoice, receipt, remittance or commission code was touched.

## What the walk should know before it starts

1. **Finance opens the insurers list now.** That is a route widening this module needed
   (finance was given the read code and had no door to the tab) and the owner did not ask for
   it. It is question أ in `docs/questions-for-owner-module-05.md`.
2. **«موقوفة» is not a state the screen can show.** The agreement is «سارية» or «منتهية», from
   its end date. Question ب in the same paper.
3. **An insurance company's screens still say «مكتبك».** Recorded for module 19, not changed.
