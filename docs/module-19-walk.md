# Module 19, part 1 — what is ready for the coordinator's walk

**24 December 2026 · owner decisions 191, 212, 215, 218, 221 and 222, with «قرارات ٩ تشرين الأول» رقم ٣٣ · written to decision 206.**

A row here has two states and no third: `open`, and `ready for the walk`. **Nothing in this
file is closed.** A row closes when the coordinator has walked it on the owner's database, and
that is recorded by her, not here.

Every `ready for the walk` row names the **act** that proved it — a Playwright spec under
`apps/web/e2e/live/` that runs against the real api on a walk database rebuilt from nothing,
signs in through the product's own sign-in as the person the row names, and contains no
`page.route`. Run them all with `bash scripts/walk-and-live.sh`.

## The accounts

| who | address | where |
|---|---|---|
| the office's placement officer | `demo.placement@office-a.ibms.internal` | the demo office |
| the office's administrator | `demo.officeAdmin@office-a.ibms.internal` | the demo office |
| the office's compliance officer | `demo.compliance@office-a.ibms.internal` | the demo office |
| company ONE's administrator | `demo.admin@demo-insurer-one.ibms.internal` | «شركة التأمين التجريبية الأولى (وهمية)» |
| company ONE's underwriter — prepares a price | `demo.underwriter@demo-insurer-one.ibms.internal` | the same |
| company ONE's approver — approves it | `demo.approver@demo-insurer-one.ibms.internal` | the same |
| company TWO's underwriter — handles the request | `demo.underwriter@demo-insurer-two.ibms.internal` | «شركة التأمين التجريبية الثانية (وهمية)» |
| company TWO's approver — prices AND approves, alone | `demo.approver@demo-insurer-two.ibms.internal` | the same |
| company THREE's underwriter — a registered company no office is linked to | `demo.underwriter@demo-insurer-three.ibms.internal` | «شركة التأمين التجريبية الثالثة (وهمية)», registration number «تجريبي-0003» |

All under the password the owner chose when she ran the demo seed (`DEMO_PASSWORD`); the
companies are written by that same seed — two linked to the demo offices, and a THIRD linked to
no office, which is the company a real office links to itself (row L-1). Each company signs in at its own address — the
company's slug is the first label of the host. **Company ONE prices with two persons and company
TWO with one**, which is decision 221/4's two choices side by side.

**The seven new permission codes are held in the two demo companies only** —
`gate.request.read` · `gate.request.handle` · `gate.quotation.prepare` ·
`gate.quotation.approve` · `gate.application.handle` · `gate.figures.read` ·
`gate.pricing-mode.declare`. No role in a real company or office holds them, they are in no
new-organization template, and the demo companies' own administrator holds none of them: he
builds the roles that do («قرارات ٩ تشرين الأول» رقم ٣٣).

The full act is ONE request for quotes walked in twelve steps by
`module-19-portal-full-act.live.spec.ts`. The items its one straight path does not reach each
have a step of `module-19-portal-items.live.spec.ts`. Both are serial — a later step reads what
an earlier one wrote.

## The rows

| # | what was asked | state | sign in as | the clicks | the act |
|---|---|---|---|---|---|
| 0-1 | The package download is refused on the same consent check as the send, in the same sentence; viewing and filling the form stay open | ready for the walk | `demo.placement` | طلبات عروض الأسعار → a request → «شركات التأمين» → «تنزيل الحزمة» on a company the customer has not agreed to | `module-19-portal-full-act.live.spec.ts` step 1 |
| 0-2 | The transfer record carries the LABELS of the boxes that left, never their values, on the inspector's screen | ready for the walk | `demo.compliance` | «سجلّ نقل البيانات» → the request's rows → «الخانات المرسَلة» | `module-19-portal-full-act.live.spec.ts` step 2 |
| 0-3 | The law is named «قانون عقود التأمين رقم (11) لسنة 2026» wherever the deemed acceptance is cited | ready for the walk | `demo.placement` | an opportunity → «قرار العميل» → the application's standing «مقبول حكماً» | `module-6-request-to-cover-note.live.spec.ts` step «items 12 · 13» |
| 0-4 | The 14 working days are a row of the legal-values register with the Gazette's number, date and the law's first page; the page of article 4 is empty and says so | ready for the walk | the platform operator | «القيم القانونية» → the row under the law's name | `module-19-portal-items.live.spec.ts` step 1 |
| 0-5 | A mistyped receipt date is corrected with a written reason; the earlier date and who changed it stay; the last day is recomputed | ready for the walk | `demo.placement` | an opportunity → «قرار العميل» → the application → «تصحيح تاريخ الاستلام» | `module-19-portal-items.live.spec.ts` step 10 |
| 221-1 · 221-2 | The commission on the customer's paper starts off; the cover-note alert is the office's own number, 48 hours until it says otherwise | ready for the walk | `demo.officeAdmin` | الإعدادات → «فصل المهام» → the card of decision 221 | `module-19-portal-items.live.spec.ts` step 2 |
| 6 | Company A sees only what was sent to it — never company B's name, price or existence, never the comparison; the office sees no unapproved price | ready for the walk | `demo.underwriter` at company ONE, `demo.approver` at company TWO | «الطلبات الواردة» → the request, every tab | `module-19-portal-full-act.live.spec.ts` steps 3, 5, 7 and 10 — and at the database, `apps/api/test/module-19-isolation.e2e-spec.ts` |
| 8 | The office sees each company's route before sending; a company it registered itself keeps the download | ready for the walk | `demo.placement` | a request → «شركات التأمين» → «بوابة شركة التأمين» | `module-19-portal-full-act.live.spec.ts` step 1 |
| 9 | A company's role screen offers the company's codes only and its screens say «شركتك». ⚠️ The green «جديدة» mark is decision 131's rule — a code that ARRIVED AFTER the organization was created — so no company on a database built from nothing shows it; that rule is pinned in `new-permission-mark.config.spec.ts` | ready for the walk | `demo.admin` at company ONE | الإعدادات → «الأدوار» → «إنشاء دور» | `module-19-portal-items.live.spec.ts` step 3 |
| 10 | Sending through the portal is the send of module 6: the same consent check, a transfer row, the company told, and the sender told when something returns | ready for the walk | `demo.placement`, then `demo.underwriter` at company ONE | «إرسال عبر بوابة الشركة»; at the company «الطلبات الواردة»; back at the office «ردود شركات التأمين» | `module-19-portal-full-act.live.spec.ts` steps 1 to 4 |
| 11 | The states are in Arabic on every surface; each move records who and when; a decline needs its reason | ready for the walk | `demo.underwriter` at company TWO | the request → «الاعتذار عن الطلب» with no reason, then with one → «السجلّ» | `module-19-portal-items.live.spec.ts` step 6 |
| 12 | «Information required» names the missing boxes, goes back to the office, and the answer returns to the same request; consent withdrawn stops any new data | ready for the walk | `demo.underwriter` at company ONE, then `demo.placement` | «الاستفسارات» → «طلب معلومات»; at the office, the answer on the company's line | `module-19-portal-full-act.live.spec.ts` steps 3 to 5 · `module-19-portal-items.live.spec.ts` step 5 |
| 13 | The quotation lands in the office as an ordinary quotation, marked as the company's, enters the comparison with no retyping, and the office cannot edit it | ready for the walk | `demo.placement` | the request → «عروض الأسعار» → «المقارنة» | `module-19-portal-full-act.live.spec.ts` step 8 |
| 14 | Each company chooses two persons or one; the office sees nothing until approval; after sending a change is a new version; after selection, an amendment with its reason and a new approval | ready for the walk | company ONE's underwriter then approver; company TWO's approver | «التسعير» → «سعر جديد» → «إرسال السعر للاعتماد» → «اعتماد السعر وإرساله إلى المكتب» | `module-19-portal-full-act.live.spec.ts` steps 5 to 7 · `module-19-portal-items.live.spec.ts` steps 7 and 8 |
| 15 | The company extends a price; the extension is a new version and counts as its confirmation | ready for the walk | company ONE's underwriter then approver | «التسعير» → «تمديد الصلاحية» | `module-19-portal-items.live.spec.ts` step 7 |
| 16 | After the CUSTOMER agrees, the chosen company receives the acceptance text and the others the apology, byte for byte; «not selected» names no winner and no price | ready for the walk | `demo.placement`, then `demo.approver` at company TWO | the opportunity → «قرار العميل»; at the company → «السجلّ» | `module-19-portal-full-act.live.spec.ts` steps 9 and 10 |
| 17 | The formal application reaches the chosen company through the portal; opening it there is the date of receipt; a written refusal in the portal is a written refusal | ready for the walk | `demo.placement`, then `demo.underwriter` at company ONE | «إرسال طلب التأمين عبر البوابة»; at the company → «طلب التأمين» → «فتح الطلب» | `module-19-portal-full-act.live.spec.ts` step 11 · `module-19-portal-items.live.spec.ts` step 9 |
| 18 | The company's figures — response time, response rate, information-request rate, decline rate — count its own rows only | ready for the walk | `demo.approver` at company ONE | «الطلبات الواردة» → «المؤشرات» | `module-19-portal-full-act.live.spec.ts` step 12 |
| 221-3 | The company's form is also filled with the national or establishment number, the phone, the email and the address — only where the box's label is unmistakable | ready for the walk | the office's placement officer | Open a request that includes company ONE on one of its three lines → «شركات التأمين» → «تعبئة النموذج» on company ONE's line. The form's first box says it is a fictional sample. The customer's name, his national number (a person) or establishment number (a company), phone, e-mail and address arrive filled where his file holds them; «الرقم الوطني للسائق» stays empty. | `apps/web/e2e/live/module-19-what-was-left.live.spec.ts` |
| L-1 | A real office links one of its own insurer records to a registered company: chosen by its Arabic name, the registration number shown to confirm, what changes said before linking; then the request goes through the portal and the company receives it | ready for the walk | the office's administrator, then the placement officer, then company THREE's underwriter | Insurers → open a company the office registered itself → «ربط بشركة مسجَّلة» → read what changes → choose «شركة التأمين التجريبية الثالثة (وهمية)» → its number «تجريبي-0003» appears → «تأكيد الربط». As the placement officer: a request with that company → its route reads «بوابة الشركة» → send. As company THREE's underwriter: the request is in the list. | `apps/web/e2e/live/module-19-what-was-left.live.spec.ts` |
| L-2 | Unlinking needs a written reason, and an open request keeps the route it was sent by | ready for the walk | the office's administrator, then the placement officer | On the same insurer file → «فكّ الربط» → a reason shorter than ten characters is refused → write a reason → «تأكيد فكّ الربط». The request sent in L-1 still reads «بوابة الشركة», and the company still holds it. | `apps/web/e2e/live/module-19-what-was-left.live.spec.ts` |
| 222-1 | The office never sees «العرض جاهز»: while a price waits for the company's approval the office reads «قيد الاكتتاب» | ready for the walk | company ONE's underwriter, then its approver, then the office's placement officer | As the underwriter: open a request, move it to underwriting, prepare a price and send it for approval. As the approver: the request reads «العرض جاهز». As the office's placement officer: the same request reads «قيد الاكتتاب», and «العرض جاهز» is nowhere on it. | `apps/web/e2e/live/module-19-what-was-left.live.spec.ts` |
| 222-2 | A company that sent no quotation when the customer chose another receives no message; its request reads «أُلغي الطلب» | ready for the walk | — | Proved at the api: `apps/api/test/module-19-portal.e2e-spec.ts` (a fifth company that received the request and never priced). On screen: after the customer agrees to another company's price, sign in as a company that had not yet priced — the request reads «أُلغي الطلب» and carries no text. | api: `apps/api/test/module-19-portal.e2e-spec.ts` — no live act of its own |
| L-3 | The law's start is 4/8/2026 (ninety days after publication), recorded as a correction; an application received before it reads «قبل سريان القانون», counts no period, is never deemed accepted and is not refused — on the application AND in the list | ready for the walk | `module-19-portal-items.live.spec.ts` › «item 3 — a receipt before the law applies (4/8/2026) is recorded, counts no period and is never deemed accepted: on the application and in the list» | Drawn in two places: `ApplicationStanding` and the «last day» and state columns of `/insurance-applications`. The web type is nullable now, so the compiler finds any third reader; it found none. Sign in as the placement officer → الفرص → the opportunity → «القرار» → correct the receipt date to a day before 4/8/2026 → the application reads «قبل سريان القانون» with the date the law begins; then الوثائق → طلبات التأمين, the same row. | — |

## What is not in this part, by name

Issuing the policy from the portal, and every company figure that needs a policy, are part 2,
after module 7. The mandate warning waits for module 4. Sending through the office's mailbox
waits for hosting. Documents asked for under «information required» are answered by a note — no
file is uploaded through the portal in this part.
