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

**Row 10's account.** No seeder writes an insurance company with a usable sign-in. To walk it by
hand: as the provider operator, register an insurance company (شركات التأمين on the provider's
side) and invite its administrator; that person sets a password from the invitation, is made to
change it on first sign-in, pairs an authenticator, and signs in. The act does exactly this,
through the same routes.

## What is NOT in this module, and is not a row

- **Part 3** — the per-insurer response time replacing the 9 when a request for quotes is
  created. Recorded in `docs/modules/module-06-request-for-quotes.md`; not built here, by the
  brief.
- **The insurer portal (module 19).** Decision 212 lifted its legal hold; it is built after
  module 6. Recorded in `docs/modules/module-19-insurer-gate.md`; nothing of it is built.
- **The Word form generator** waits on hosting. **The product reference number** stays
  reserved.
- **Nothing computes a remittance or a commission deadline from the agreement's fields.** They
  are stored and read. No invoice, receipt, remittance or commission code was touched.

## What the walk should know before it starts

1. **Finance opens the insurers list now.** That is a route widening this module needed
   (finance was given the read code and had no door to the tab) and the owner did not ask for
   it. It is question أ in `docs/questions-for-owner-module-05.md`.
2. **«موقوفة» is not a state the screen can show.** The agreement is «سارية» or «منتهية», from
   its end date. Question ب in the same paper.
3. **An insurance company's screens still say «مكتبك».** Recorded for module 19, not changed.
