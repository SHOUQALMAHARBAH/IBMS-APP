# Closing stage 1, part 3 — every step, exception, indicator and «يجب», one row each (2027-01-02)

The ten procedures, the four standards and the workbook of registers in `docs/standards/`, 425 rows. «كان» was
measured on `73ccb967` before anything was built; «الآن» is this branch, with the screen, the routes and the test.
Where a paper and a decision differ, the law and the later decision win: `docs/closing-1-differences.md`.

| الحال | كان | الآن |
|---|---|---|
| منفَّذ | 141 | 315 |
| منفَّذ بطريقة أخرى | 108 | 67 |
| منفَّذ جزئياً | 0 | 13 |
| غير منفَّذ | 150 | 5 |
| تجاوزه قرار أو قانون | 5 | 5 |
| خارج نطاق أيّ نظام | 20 | 20 |
| سؤال لصاحبة النظام | 1 | 0 |

## PRIV-SOP-01

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تحديد الحد الأدنى من حقول البيانات اللازمة للمنتج المطلوب بالرجوع لقائمة الحقول المعتمدة لكل منتج. | غير منفَّذ | منفَّذ | /settings/forms (tab «أين يُستعمل») and /settings/forms/[id]/versions/[versionId]; GET/PUT /office-forms/uses, PUT /office-forms/versions/:versionId · the fields asked for an insurance are the boxes of the office form chosen for it: /insurance-applications, «+ طلب تأمين» (GET /application-forms/choices); setting them per product is /settings/forms (task S) — apps/api/test/closing-1-office-forms.e2e-spec.ts; apps/web/e2e/closing-1-office-forms.spec.ts · closing-1-forms.e2e-spec.ts; closing-1-applications.spec.ts |
| step 2 | تقديم إشعار الخصوصية للعميل | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /privacy-notices; POST /privacy-notices, GET /privacy-notices/current; api/test/privacy-notice.e2e-spec.ts; components/pdpl/PrivacyNoticeDisplay.tsx |
| step 3 | تحديد الأساس القانوني المطبّق (ضرورة تعاقدية أو موافقة) | غير منفَّذ | منفَّذ | /ropa-entries: each activity carries its basis, and the contract and the consent are two of them; the officer reviews it — apps/api/test/closing-1-registers.e2e-spec.ts |
| step 4 | عرض مربع اختيار منفصل غير محدد مسبقاً مع نص واضح. | منفَّذ | منفَّذ | /leads, /customers/[id], /consent; POST /consent-records; web/e2e/consent.spec.ts, api/test/consent-record.e2e-spec.ts |
| step 5 | استلام النموذج والتحقق من اكتمال الحقول الإلزامية فقط | منفَّذ | منفَّذ | /insurance-applications/forms/[id]: saving is always allowed, finishing is refused while a required box is empty and «الناقص» names each by section (POST /application-forms/:id/complete) — closing-1-forms.e2e-spec.ts; closing-1-applications.spec.ts |
| step 6 | إدخال البيانات في نظام إدارة العملاء (CRM) خلال نفس يوم العمل. | غير منفَّذ | منفَّذ بطريقة أخرى | What is typed is in the system at once; the day and the hour stand on the trail. A paper filled earlier is uploaded with its own signing day — apps/api/test/closing-1-forms.e2e-spec.ts |
| step 7 | تسجيل واقعة الموافقة (إن وُجدت) في سجل الموافقات خلال يومي عمل | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| step 8 | مراجعة عيّنة أسبوعية من النماذج (لا تقل عن 5 نماذج) | غير منفَّذ | منفَّذ | /privacy-rounds?tab=samples; GET/POST /privacy-rounds/samples, POST /privacy-rounds/samples/items/:id/check — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 9a | التحقق الدوري من أن قنوات الجمع الرقمية مشفّرة (TLS 1.2 فأعلى) | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | common/security-headers.middleware.ts (refuses plain HTTP in production, HSTS); main.ts:50-60 (database TLS); security-headers.middleware.spec.ts |
| step 9b | النماذج الإلكترونية تُنشئ قيود الموافقة تلقائياً | منفَّذ | منفَّذ | /leads; POST /leads; api/test/lead.e2e-spec.ts |
| step 10 | أرشفة النموذج الورقي الأصلي (إن وُجد) في خزانة مقفلة | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| exception 1 | عند الشك في كفاية أو ضرورة أحد الحقول لمنتج جديد لم تُعتمد له قائمة حقول بعد، يُصعَّد الأمر لمسؤول حماية البيانات | غير منفَّذ | منفَّذ بطريقة أخرى | A line of the office’s own takes the general form until it is tied, and the short impact assessment is where the officer is asked — apps/api/test/closing-1-office-forms.e2e-spec.ts |
| exception 2 | يُستكمل الطلب بالحقول الإلزامية فقط دون الضغط على العميل أو تأخير الخدمة. | منفَّذ | منفَّذ | /leads, /consent; POST /leads; api/test/lead.e2e-spec.ts |
| exception 3 | يُطبَّق البند 6.3 من معيار تصنيف البيانات فور الاستلام، وليس لاحقاً. | منفَّذ | منفَّذ | /customers/[id] (disability), /claims/[id]; POST /papers; modules/security/encrypted-fields.inventory.spec.ts, api/test/module-3-disability.e2e-spec.ts, papers.e2e-spec.ts |
| indicator 1 | نسبة النماذج المكتملة المتضمنة إشعار خصوصية | غير منفَّذ | منفَّذ | /privacy-rounds?tab=samples, share of checked forms without a fault over 12 months; a missing notice and excess data are one figure · /privacy-report — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة حالات جمع بيانات زائدة المكتشفة في المراجعة العيّنية | غير منفَّذ | منفَّذ | /privacy-rounds?tab=samples, number of forms with a fault over 12 months; the fault is written in words, not by kind · /privacy-report — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-02

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تحديد تصنيف مجموعة البيانات الجديدة | منفَّذ | منفَّذ | /information-assets; POST/PATCH /information-assets; api/test/information-asset.e2e-spec.ts |
| step 2 | تفعيل التشفير أثناء التخزين (Encryption at Rest) لأي مجموعة بيانات سرية أو أعلى | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | modules/security/encrypted-fields.ts, encryption.service.ts; /settings/security (keys); encrypted-fields.inventory.spec.ts, encryption.service.spec.ts |
| step 3 | إنشاء أدوار وصول مبنية على الوظيفة (RBAC) بدلاً من منح صلاحيات فردية مباشرة. | منفَّذ | منفَّذ | /settings/roles; POST /rbac/roles; api/test/role-crud.e2e-spec.ts, rbac.e2e-spec.ts |
| step 4 | تزويد تقنية المعلومات بقائمة الموظفين الذين يحتاجون فعلياً للوصول، مع تحديد مستوى الصلاحية | غير منفَّذ | منفَّذ | /access-requests; POST /access-requests — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 5 | منح الصلاحيات وفق الطلب، مع تسجيل تاريخ المنح والمانح. | منفَّذ | منفَّذ | /settings/users; POST /admin/users, POST /admin/users/:id/roles, /roles/revoke; api/test/user-admin.e2e-spec.ts |
| step 6a | مراجعة صلاحيات الوصول لكل نظام يحتوي بيانات سرية أو أعلى كل ثلاثة أشهر | منفَّذ | منفَّذ | /access-recertification; POST /access-recertification/cycles, GET items, POST items/:id/decision; modules/rbac/services/access-recertification.service.spec.ts |
| step 6b | وإلغاء الصلاحيات غير المستخدمة. | غير منفَّذ | منفَّذ | /access-recertification: when each person last signed in stands beside what he holds, so what is not used is seen and taken away there — apps/api/test/closing-1-access.e2e-spec.ts |
| step 7 | تطبيق إخفاء البيانات أو استخدام بيانات اصطناعية بدلاً من نسخ البيانات الحية. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | apps/api/scripts (demo seed, invented people); modules/security/synthetic-data.util.ts + its spec |
| step 8a | التحقق دورياً (شهرياً) من أن خزانات الملفات السرية والسرية للغاية مقفلة | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind CABINET_INSPECTION, per office branch — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 8b | وأن الوصول مقتصر على الموظفين المخوّلين. | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| step 9 | تحديث سجل جرد البيانات عند إضافة أي نظام أو موقع تخزين جديد. | غير منفَّذ | منفَّذ | /data-inventory; POST /data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| exception 1 | يجب اعتماده من مسؤول حماية البيانات قبل التنفيذ. | غير منفَّذ | منفَّذ جزئياً | /access-requests; POST /access-requests/:id/grant; answered by whoever manages the users, not by the DPO — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| exception 2 | يُوثَّق ذلك كمخاطرة مقبولة مؤقتاً مع خطة معالجة زمنية | غير منفَّذ | منفَّذ | /operational-pi-risk: a risk accepted until a day with its reason and its mitigation action; when the day passes it stands first and asks for a decision; POST /risk-register/:id/accept, /accept/withdraw. The paper gives the approval to the data-protection officer, who does not hold risk-register.manage · /operational-pi-risk: a risk is accepted until a day, with its plan — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts · apps/api/test/closing-1-consents.e2e-spec.ts |
| indicator 1 | نسبة أنظمة التخزين السرية/السرية للغاية المطبَّق عليها التشفير المطلوب | غير منفَّذ | منفَّذ بطريقة أخرى | /privacy-report — «لا يُحسب من النظام» with its reason — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة الصلاحيات غير المستخدمة الملغاة خلال المراجعة الدورية | غير منفَّذ | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-03

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | إبلاغ تقنية المعلومات ومدير الدائرة المعنية فور تأكيد تاريخ بدء عمل موظف جديد. | غير منفَّذ | منفَّذ | /access-requests; GET /access-requests/staff-changes; bell staff_access_to_set (the department manager is told nothing by himself) · The bell of the head of the department and /access-requests?tab=staff: who joined his department, and whether their access was asked for; whoever manages the users sees who waits — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts · apps/api/test/closing-1-access.e2e-spec.ts |
| step 2 | تحديد الأنظمة ومستوى الصلاحية (قراءة/تعديل) اللازمة فعلياً لدور الموظف الجديد. | غير منفَّذ | منفَّذ | /access-requests; POST /access-requests — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 3 | منح الصلاحيات المطلوبة فقط، دون نسخ صلاحيات موظف آخر تلقائياً دون تحقق. | منفَّذ | منفَّذ | /settings/users; POST /admin/users, POST /admin/users/:id/roles, /roles/revoke; api/test/user-admin.e2e-spec.ts |
| step 4 | إبلاغ تقنية المعلومات فوراً عند نقل موظف لدور مختلف | غير منفَّذ | منفَّذ | /access-requests; GET /access-requests/staff-changes, moved — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 5 | تعديل الصلاحيات لتعكس الدور الجديد فقط، وإلغاء أي صلاحية لم تعد لازمة للدور السابق. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /settings/users; POST /admin/users, POST /admin/users/:id/roles, /roles/revoke; api/test/user-admin.e2e-spec.ts |
| step 6 | إبلاغ تقنية المعلومات فوراً (في نفس يوم الإخطار) عند انتهاء خدمة أي موظف. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /employees; POST /employees/:id/terminate, PATCH /employees/:id/deprovisioning-checklist; api/test/employee.e2e-spec.ts, module-16.e2e-spec.ts; home row employee_awaiting_deprovisioning |
| step 7 | إلغاء جميع صلاحيات الموظف المغادر خلال ساعات العمل نفسها | منفَّذ | منفَّذ | /employees; POST /employees/:id/terminate, PATCH /employees/:id/deprovisioning-checklist; api/test/employee.e2e-spec.ts, module-16.e2e-spec.ts; POST /employees/:id/leaving/hand-over |
| step 8 | إجراء مراجعة ربع سنوية شاملة لصلاحيات الوصول | منفَّذ | منفَّذ | /access-recertification; POST /access-recertification/cycles, GET items, POST items/:id/decision; modules/rbac/services/access-recertification.service.spec.ts |
| step 9 | تأكيد استمرار الحاجة لكل صلاحية ضمن دائرته أثناء المراجعة ربع السنوية. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /access-recertification; POST /access-recertification/cycles, GET items, POST items/:id/decision; modules/rbac/services/access-recertification.service.spec.ts |
| step 10 | مراجعة ملخص نتائج المراجعة ربع السنوية والتحقق من إغلاق أي ملاحظات. | غير منفَّذ | منفَّذ | /access-recertification?tab=cycles; POST /access-recertification/cycles/:id/close — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| exception 1 | تُلغى الصلاحيات فوراً وقبل إبلاغ الموظف بالقرار | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /settings/users; POST /admin/users/:id/deactivate; api/test/user-admin.e2e-spec.ts |
| exception 2 | يجب أن يتضمن تاريخ انتهاء صلاحية تلقائي لا يتجاوز 90 يوماً. | غير منفَّذ | منفَّذ | /access-requests; POST /temporary-permissions (limit 90 days in code and the office row, whichever is shorter) — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts |
| indicator 1 | نسبة إلغاء صلاحيات الموظفين المغادرين في نفس يوم انتهاء الخدمة | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | عدد الصلاحيات الزائدة المكتشفة خلال المراجعة ربع السنوية | غير منفَّذ | منفَّذ | /access-recertification?tab=cycles; GET /access-recertification/cycles takenFrom and changedFor · /privacy-report — closing-1-access.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-04

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تحديد ما إذا كانت الموافقة هي الأساس القانوني المطبّق لنشاط المعالجة المعني. | غير منفَّذ | منفَّذ | /ropa-entries: the basis of each activity — apps/api/test/closing-1-registers.e2e-spec.ts |
| step 2 | عرض نص الموافقة المعتمد (غير مجمَّع مع بنود أخرى) | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts; /consent-text; GET/POST /consent-text; api/test/consent-text.e2e-spec.ts |
| step 3 | التقاط الموافقة من خلال إجراء إيجابي (توقيع، مربع اختيار غير محدد مسبقاً، أو تأكيد شفهي مسجَّل). | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| step 3, recorded call | أو تأكيد شفهي مسجَّل | تجاوزه قرار أو قانون | تجاوزه قرار أو قانون | decision 189 ruling 2; /consent (channel PHONE) |
| step 4 | تسجيل واقعة الموافقة في سجل الموافقات خلال يومي عمل، مبيّناً التاريخ والقناة والغرض ونص الإصدار المعروض. | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| step 5 | التحقق من سجل الموافقات قبل إدراج أي عميل في حملة تواصل تسويقي جديدة. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /communications; POST /communications, GET /communications/consent-status; api/test/communication.e2e-spec.ts |
| step 6 | استقبال طلب سحب الموافقة عبر أي قناة (هاتف، بريد إلكتروني، فرع) وتسجيله فوراً. | منفَّذ | منفَّذ | /consent; POST /consent-records/:id/request-withdrawal + /confirm-withdrawal; api/test/consent-record.e2e-spec.ts; /dsr type CONSENT_WITHDRAWAL |
| step 7 | تحديد نطاق السحب (كلي أو لغرض محدد كالتسويق فقط). | منفَّذ بطريقة أخرى | منفَّذ | /consent and /customers/[id]?pane=consents: one purpose, or everything the contract does not need — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| step 8 | تحديث سجل الموافقات لتعكس حالة السحب خلال يومي عمل من استلام الطلب. | منفَّذ | منفَّذ | /consent; POST /consent-records/:id/request-withdrawal + /confirm-withdrawal; api/test/consent-record.e2e-spec.ts |
| step 9 | تعطيل العميل تلقائياً من أي قائمة تواصل تسويقي مرتبطة بالغرض المسحوب. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /communications; POST /communications, GET /communications/consent-status; api/test/communication.e2e-spec.ts |
| step 10 | إبلاغ العميل بتأكيد تنفيذ السحب، وتوضيح أن ذلك لا يؤثر على وثيقته التأمينية السارية. | غير منفَّذ | منفَّذ | /consent and /customers/[id]?pane=consents «سجّل إبلاغ العميل», or ticked at the withdrawal itself; POST /consent-records/:id/withdrawal-told; who has not been told yet is marked on the list — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| exception 1 | يُفترض السحب الكامل لكل الموافقات غير التعاقدية إلى حين توضيح العميل خلاف ذلك. | غير منفَّذ | منفَّذ | /customers/[id]?pane=consents and /consent filtered to one customer: «سحب كل ما لا يحتاجه العقد», naming what goes and what stays before the press; POST /consent-records/withdraw-not-for-contract — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| exception 2 | آلية إلغاء الاشتراك في رسالة تسويقية إلكترونية تُعالَج آلياً | غير منفَّذ | غير منفَّذ | the system sends no marketing message by e-mail, so there is no unsubscribe link to answer — |
| indicator 1 | نسبة وقائع الموافقة المسجَّلة في سجل الموافقات خلال المهلة المحددة (يومي عمل) | غير منفَّذ | منفَّذ بطريقة أخرى | /privacy-report — «لا يُحسب من النظام» with its reason — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة طلبات سحب الموافقة المنفَّذة خلال يومي عمل | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 3 | عدد حملات التسويق المُطلقة دون التحقق المسبق من سجل الموافقات | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-05

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تسجيل الطلب في سجل طلبات أصحاب البيانات في نفس يوم استلامه، بصرف النظر عن القناة. | منفَّذ | منفَّذ | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts |
| scope | العملاء، حاملو الوثائق، المستفيدون، الموظفون الحاليون والسابقون. | غير منفَّذ | منفَّذ | /dsr «طلب جديد»: a beneficiary, an employee, a former employee or another person, by name; POST /dsr — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| step 2 | إحالة الطلب لمسؤول حماية البيانات فوراً (في نفس يوم العمل). | منفَّذ بطريقة أخرى | منفَّذ | /dsr (the list’s «refer») and the create form; POST /dsr/:id/refer, referredToDpoAt — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| step 3 | التحقق من هوية مقدّم الطلب بوسيلة تتناسب مع حساسية البيانات المطلوبة. | منفَّذ بطريقة أخرى | منفَّذ | /dsr/[id]; POST /dsr/:id/verify-identity asks the means and keeps who verified — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| step 4 | تصنيف نوع الطلب (اطلاع/تصحيح/حذف/اعتراض) وتحديد المهلة الزمنية المطبّقة | منفَّذ | منفَّذ | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts |
| step 5 | التحقق من جدول الاحتفاظ بالبيانات وأي تجميد قانوني قبل المتابعة. | منفَّذ | منفَّذ | /dsr/[id], /retention-disposal; GET /dsr/:id/handling, POST /dsr/:id/fulfil; api/test/module-11-rights.e2e-spec.ts, module-11-erasure.e2e-spec.ts |
| step 6 | تزويد مسؤول حماية البيانات بالبيانات أو تنفيذ التصحيح/الحذف المطلوب ضمن نظامه خلال 5 أيام عمل من الطلب. | غير منفَّذ | غير منفَّذ | no request with five working days is sent to a department: the system is one database and the officer does the act himself; a question — |
| step 7 | التحقق من تنفيذ الطلب في جميع الأنظمة ذات العلاقة (وليس نظاماً واحداً فقط). | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr/[id]; GET /dsr/:id/handling; api/test/module-11-rights.e2e-spec.ts |
| step 8 | إعداد الرد على صاحب البيانات، موضحاً ما تم تنفيذه أو أسباب أي تقييد أو رفض جزئي. | غير منفَّذ | منفَّذ | /dsr/[id]?tab=reply: the letter to whoever asked, GET /dsr/:id/reply (PDF) — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| step 9a | إرسال الرد لصاحب البيانات | غير منفَّذ | منفَّذ | /dsr/[id]?tab=reply: the day and the way he was answered, POST /dsr/:id/answer; no close without them (DSR_CLOSE_NEEDS_THE_ANSWER) — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| step 9b | ضمن المهلة الزمنية المعتمدة (15 يوم عمل للاطلاع/الحذف، 10 أيام للتصحيح/الاعتراض). | منفَّذ | منفَّذ | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts; /sla-policies |
| step 10 | إغلاق القيد في سجل طلبات أصحاب البيانات مع توثيق تاريخ الإغلاق ونتيجة الطلب. | منفَّذ | منفَّذ | /dsr/[id]; POST /dsr/:id/close; api/test/dsr.e2e-spec.ts |
| exception 1a | يمكن تمديد مهلتها مرة واحدة لمدة 15 يوماً إضافية | منفَّذ | منفَّذ | /dsr/[id]; POST /dsr/:id/apply-extension; api/test/dsr.e2e-spec.ts |
| exception 1b | شريطة إبلاغ صاحب البيانات كتابياً بالتمديد وسببه قبل انتهاء المهلة الأصلية. | غير منفَّذ | منفَّذ | /dsr/[id]?tab=who: the extension is taken only with the day and way he was told in writing — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| exception 2 | يُستشار المستشار القانوني قبل الرد النهائي على صاحب البيانات. | غير منفَّذ | منفَّذ | /dsr/[id]?tab=who: what the legal adviser answered, POST /dsr/:id/legal-advice — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| exception 3 | تتطلب إثبات تفويض رسمي موثّق قبل المتابعة. | غير منفَّذ | منفَّذ | /dsr «طلب جديد»: guardian, agent or heir gives his name and the paper that lets him; GET /dsr/:id/authority-paper — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| indicator 1 | نسبة الطلبات المنجزة ضمن المهلة الزمنية المعيارية | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | متوسط زمن الاستجابة من تاريخ الاستلام حتى الإحالة لمسؤول حماية البيانات | غير منفَّذ | منفَّذ | /dpo-workspace, tab of the requests: the average wait before the officer has it, how many were referred, how many wait · /privacy-report — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-STD-01

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| 5 DPO a | يعتمد تحديد الأساس القانوني لأي نشاط معالجة جديد | غير منفَّذ | منفَّذ | /ropa-entries: the officer reviews an activity and its basis — apps/api/test/closing-1-registers.e2e-spec.ts |
| 5 DPO b | يحتفظ بسجل الموافقات وسجل طلبات أصحاب البيانات. | منفَّذ | منفَّذ | /consent, /dsr; GET /consent-records, GET /dsr; consent-record.e2e-spec.ts, dsr.e2e-spec.ts |
| 5 managers | يصعّدون طلبات أصحاب البيانات ومخاوف الخصوصية إلى مسؤول حماية البيانات دون تأخير. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dpo-workspace; GET /dpo-workspace/summary; dpo-workspace.e2e-spec.ts |
| 5 employees | إحالته إلى مسؤول حماية البيانات خلال يوم عمل واحد | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr, /dpo-workspace; POST /dsr; dsr.e2e-spec.ts |
| 6.1 lead | يجب على الدائرة المعنية تأكيد وتوثيق الأساس القانوني المطبّق. | غير منفَّذ | منفَّذ | /ropa-entries: the basis and the owner department of each activity — apps/api/test/closing-1-registers.e2e-spec.ts |
| 6.1 contract | المعالجة اللازمة لتسعير أو إصدار أو خدمة وثيقة تأمين أو تسوية مطالبة بموجبها. | غير منفَّذ | منفَّذ | /ropa-entries: «contract» is one of the bases — apps/api/test/closing-1-registers.e2e-spec.ts |
| 6.1 consent | المعالجة لأغراض غير لازمة بشكل مباشر للعقد | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| 6.1 legal | المعالجة اللازمة للامتثال لمتطلبات التأمين ومكافحة غسل الأموال والضرائب والاحتفاظ بالسجلات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal; GET /retention-schedule (legalBasis per category); api/test/retention-disposal.e2e-spec.ts |
| 6.2 minimisation | جمع حقول البيانات اللازمة فعلياً فقط للمنتج التأميني المحدد قيد التنفيذ | غير منفَّذ | منفَّذ | the office hides or adds a field of each form, and chooses the form of each kind of insurance: /settings/forms; filling asks only those (task T) · same as SOP-01 step 1: only the boxes of the form chosen for that insurance and kind are asked — apps/api/test/closing-1-office-forms.e2e-spec.ts; apps/web/e2e/closing-1-office-forms.spec.ts · closing-1-forms.e2e-spec.ts; closing-1-applications.spec.ts |
| 6.2 purpose | الحصول على موافقة جديدة قبل إعادة استخدامها لغرض آخر. | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| 6.2 accuracy | تصحيح فوري للبيانات غير الدقيقة عند الطلب أو عند اكتشافها أثناء الخدمة الاعتيادية. | منفَّذ | منفَّذ | /customers/[id]; PATCH /customers/:id, PATCH /customers/:id/identifiers; api/test/customer-identifier-correction.e2e-spec.ts |
| 6.2 retention | تطبيق فترات الاحتفاظ المحددة في معيار الحفظ والإتلاف الآمن | منفَّذ | منفَّذ | /retention-disposal; GET /retention-schedule, /disposal-batches; retention-disposal.e2e-spec.ts, module-11-erasure.e2e-spec.ts |
| 6.2 security | تطبيق ضوابط التعامل المحددة في معيار تصنيف البيانات والتعامل معها | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | see the STD2 §6.3 rows |
| 6.3 a | يجب التقاط الموافقة من خلال إجراء إيجابي واضح | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| 6.3 b | يجب أن يوضح نص الموافقة، بلغة واضحة، الغرض من المعالجة، وفئات البيانات المعنية، وأي طرف ثالث | منفَّذ | منفَّذ | /consent-text; GET/POST /consent-text; api/test/consent-text.e2e-spec.ts |
| 6.3 c | يجب تسجيل كل واقعة موافقة في سجل الموافقات (انظر البند 9) مع بيان التاريخ والقناة والغرض وإصدار الإشعار المعروض. | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| 6.3 d | يجب أن يكون سحب الموافقة بنفس سهولة إعطائها | منفَّذ | منفَّذ | /consent; POST /consent-records/:id/request-withdrawal + /confirm-withdrawal; api/test/consent-record.e2e-spec.ts |
| 6.3 e | لا يُسمح بتجميع الموافقات | منفَّذ | منفَّذ | /consent, /customers/[id]; POST /consent-records; api/test/consent-record.e2e-spec.ts, web/e2e/consent.spec.ts |
| 6.4 a | تُسجَّل جميع الطلبات في سجل طلبات أصحاب البيانات بصرف النظر عن القناة (الفرع، الهاتف، البريد الإلكتروني، أو الخطاب المكتوب). | منفَّذ | منفَّذ | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts |
| 6.4 b | يجب التحقق من الهوية بوسيلة تتناسب مع حساسية البيانات المطلوبة قبل تنفيذ أي طلب. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr/[id]; POST /dsr/:id/verify-identity; dsr.e2e-spec.ts |
| 6.4 c | يجب تصعيدها إلى مسؤول حماية البيانات في نفس يوم العمل. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dpo-workspace; dpo-workspace.e2e-spec.ts |
| 6.4 access | خلال 15 يوم عمل من التحقق من الهوية | منفَّذ | منفَّذ | /dsr/[id]; GET /dsr/:id/copy, POST /dsr/:id/apply-extension; module-11-rights.e2e-spec.ts |
| 6.4 access notice | مع إبلاغ صاحب البيانات بالسبب. | غير منفَّذ | منفَّذ | as SOP-05 exception 1b — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| 6.4 correction a | خلال 10 أيام عمل | منفَّذ | منفَّذ | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts; PATCH /customers/:id/identifiers |
| 6.4 correction b | تحديث الأنظمة المصدرية وإبلاغ أي معالج يحتفظ بنفس السجل. | غير منفَّذ | غير منفَّذ | no record says which processor holds the same data, so nobody is told by the system; outside task F — |
| 6.4 erasure a | خلال 15 يوم عمل، مع مراعاة استثناءات الاحتفاظ القانونية | منفَّذ | منفَّذ | /dsr/[id]; POST /dsr/:id/fulfil; module-11-rights.e2e-spec.ts, module-11-erasure.e2e-spec.ts |
| 6.4 erasure b | يُبلَّغ صاحب البيانات بالمدة المتبقية وأساسها القانوني. | سؤال لصاحبة النظام | غير منفَّذ | the day a deferred erasure falls due is never told, on purpose (module 11: it could tell of a suspicion report); the letter carries the officer’s own reason — |
| 6.4 objection | يُقيّم من قبل مسؤول حماية البيانات؛ يُؤخذ به ما لم يوجد مسوّغ مشروع أو قانوني راجح لاستمرار المعالجة. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts |
| 6.4 withdrawal | لا يؤثر على مشروعية المعالجة التي تمت قبل السحب. | منفَّذ | منفَّذ | /consent; POST /consent-records/:id/request-withdrawal + /confirm-withdrawal; api/test/consent-record.e2e-spec.ts |
| 6.5 lead | يجب أن تتضمن كل نقطة جمع بيانات (نموذج طلب ورقي، نموذج رقمي، نص مكالمة هاتفية) إشعار خصوصية أو إشارة إليه | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /privacy-notices; POST /privacy-notices, GET /privacy-notices/current; api/test/privacy-notice.e2e-spec.ts |
| 6.5 identity | هوية الشركة وكيفية التواصل مع مسؤول حماية البيانات. | غير منفَّذ | منفَّذ | /privacy-notices «نشر إصدار جديد»: one tick of five (WHO_WE_ARE); what is not ticked is declared on the confirmation, the list and the trail, and it is published all the same; POST /privacy-notices {contents} — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| 6.5 purposes | الغرض (الأغراض) من المعالجة والأساس القانوني المعتمد. | غير منفَّذ | منفَّذ | /privacy-notices «نشر إصدار جديد»: one tick of five (PURPOSES); what is not ticked is declared on the confirmation, the list and the trail, and it is published all the same; POST /privacy-notices {contents} — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| 6.5 recipients | فئات الجهات المستلمة التي قد تُشارَك معها البيانات | غير منفَّذ | منفَّذ | /privacy-notices «نشر إصدار جديد»: one tick of five (RECIPIENTS); what is not ticked is declared on the confirmation, the list and the trail, and it is published all the same; POST /privacy-notices {contents} — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| 6.5 retention | فترة الاحتفاظ المطبّقة أو المعايير المستخدمة لتحديدها. | غير منفَّذ | منفَّذ | /privacy-notices «نشر إصدار جديد»: one tick of five (RETENTION); what is not ticked is declared on the confirmation, the list and the trail, and it is published all the same; POST /privacy-notices {contents} — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| 6.5 rights | كيفية ممارسة صاحب البيانات لحقوقه بموجب البند 6.4 من هذا المعيار. | غير منفَّذ | منفَّذ | /privacy-notices «نشر إصدار جديد»: one tick of five (RIGHTS); what is not ticked is declared on the confirmation, the list and the trail, and it is published all the same; POST /privacy-notices {contents} — apps/api/test/closing-1-consents.e2e-spec.ts; apps/web/e2e/closing-1-consents.spec.ts |
| 6.6 lead | يجب على الدائرة الراعية تعبئة نموذج تقييم أثر حماية البيانات المبسّط (الحزمة 4) وتقديمه لمسؤول حماية البيانات للاعتماد. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dpia-screenings; POST /dpia-screenings, /:id/review, /:id/escalate; api/test/dpia-screening.e2e-spec.ts |
| 6.6 full | لا يُشترط إجراء تقييم أثر كامل إلا في حال أشار الفرز | منفَّذ | منفَّذ | /dpia-screenings; POST /dpia-screenings, /:id/review, /:id/escalate; api/test/dpia-screening.e2e-spec.ts; /dpia-assessments; module-11-dpia.e2e-spec.ts |
| 6.6 a | يراجع مسؤول حماية البيانات النموذج المبسّط خلال 5 أيام عمل ويقرر إما الاعتماد أو طلب تعديلات أو التصعيد لتقييم أثر كامل. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dpia-screenings; POST /dpia-screenings, /:id/review, /:id/escalate; api/test/dpia-screening.e2e-spec.ts |
| 6.6 b | لا يجوز إطلاق أي نشاط معالجة جديد يتضمن بيانات شخصية حساسة دون اعتماد مسؤول حماية البيانات. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dpia-screenings; POST /dpia-screenings, /:id/review, /:id/escalate; api/test/dpia-screening.e2e-spec.ts |
| 6.7 a | شريطة عدم وجود تعارض مصالح جوهري مع أمن المعلومات أو عمليات تقنية المعلومات. | منفَّذ | منفَّذ | /office-staff, /regulatory-compliance; POST /data-protection-officers; api/test/module-16.e2e-spec.ts |
| 6.7 b | يرفع مسؤول حماية البيانات تقرير حالة الامتثال للخصوصية إلى المدير العام / مجلس الإدارة مرتين سنوياً على الأقل | غير منفَّذ | منفَّذ | /privacy-report; due day from the durations row privacy_status_report; bell privacy_report_due — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 6.7 c | أي اشتباه بخرق للبيانات الشخصية يجب تصعيده فوراً وفق إجراء الاستجابة للحوادث | منفَّذ | منفَّذ | /incidents; POST /incidents; api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| 6.8 joint | كل حامل وثيقة مسمّى يُعد صاحب بيانات مستقلاً له حقوق مستقلة. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr, /dsr/[id]; POST /dsr; api/test/dsr.e2e-spec.ts |
| 6.8 minors | يمارس الوالد أو الوصي القانوني حقوق صاحب البيانات نيابة عن القاصر حتى بلوغه سن الرشد. | غير منفَّذ | منفَّذ | /dsr «طلب جديد»: the guardian asks, with his name and his paper — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| 6.8 deceased | يجب استشارة مسؤول حماية البيانات عند تقديم مستفيد أو ممثل تركة لطلب متعلق بالبيانات. | غير منفَّذ | منفَّذ جزئياً | /dsr «طلب جديد»: an heir asks, with his name and his paper, and it goes to the officer; no mark on a customer that he has died — apps/api/test/closing-1-rights.e2e-spec.ts; apps/web/e2e/closing-1-requests.spec.ts |
| 6.8 beneficiary | تخضع لنفس قواعد التصنيف والتعامل المطبقة على بيانات حامل الوثيقة | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /policies/[id]; api/test/policy-issuance-rules.e2e-spec.ts; schema.prisma:14573 PolicyParty |
| summary: unsure of the basis | استشارة مسؤول حماية البيانات لما عدا ذلك. | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| summary: marketing stops | إيقاف التواصل التسويقي فوراً | منفَّذ | منفَّذ | /communications; POST /communications, GET /communications/consent-status; api/test/communication.e2e-spec.ts |
| 10 indicator 1 | نسبة طلبات أصحاب البيانات المنجزة ضمن المهلة المعيارية | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 10 indicator 2 | عدد إشعارات الخصوصية المراجعة والمحدّثة | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind NOTICES_REVIEW (the yearly review and its result; not one row per notice) · /privacy-report — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 10 indicator 3 | عدد أنشطة المعالجة الجديدة التي أُطلقت دون تعبئة نموذج تقييم الأثر المبسّط | غير منفَّذ | منفَّذ بطريقة أخرى | /privacy-report — «لا يُحسب من النظام» with its reason — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 11 a | يجب مراجعة هذا المعيار سنوياً على الأقل من قبل مسؤول حماية البيانات واعتماده من المدير العام / مجلس الإدارة | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind STANDARDS_REVIEW (the review is recorded; the approval of the general manager or the board is not) · /office-standards: a paper carries its day, its version and its approvers; /privacy-rounds holds the yearly review with its next day — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · apps/api/test/closing-1-standards.e2e-spec.ts; apps/api/test/closing-1-rounds.e2e-spec.ts |
| 11 b | يجب على جميع الموظفين المتعاملين مع بيانات شخصية الإقرار بهذا المعيار عند التعيين وبعد كل مراجعة جوهرية له. | غير منفَّذ | منفَّذ | /office-standards: each employee says once, for each version, that he read it; POST /office-standards/:key/acknowledgements — apps/api/test/closing-1-standards.e2e-spec.ts |
| 11 c | تُعالج المخالفات بموجب البند 16 من السياسة (المخالفات والجزاءات). | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |

## PRIV-STD-02

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| 5 managers | يصنّفون البيانات المُنشأة ضمن دائرتهم؛ يضمنون وسم الموظفين للملفات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /information-assets; POST/PATCH /information-assets; api/test/information-asset.e2e-spec.ts; /documents |
| 6.1 levels | تُصنَّف جميع بيانات الشركة ضمن أحد المستويات الأربعة التالية. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /settings/forms/[id]/versions/[versionId]: every field of every form of the office has one of the four grades, proposed from its words, never under its floor; GET /office-forms/grade. The fields of the system itself are the grades table of another task — apps/api/test/closing-1-office-forms.e2e-spec.ts; apps/web/e2e/closing-1-office-forms.spec.ts |
| 6.1 recognise | يجب أن يكون كل موظف قادراً على التعرف على المستوى المطبّق على البيانات التي يتعامل معها. | غير منفَّذ | منفَّذ | /field-grades; the grade on every file — closing-1-tools.e2e-spec.ts; closing-1-tools.spec.ts |
| 6.2 unlisted | تصنيف أي نوع بيانات غير مدرج هنا باستخدام التعريفات الواردة في البند 6.1 وتأكيد التصنيف مع مسؤول حماية البيانات. | غير منفَّذ | منفَّذ بطريقة أخرى | No field exists without a grade: the guard of «الأدوات» fails, and the form’s own review asks for one — apps/api/test/closing-1-tools.e2e-spec.ts |
| 6.2 application | نموذج طلب وثيقة تأمين (الاسم، رقم الهوية، بيانات التواصل، بيانات المركبة/العقار) / سري | غير منفَّذ | منفَّذ | /insurance-applications (list) · /insurance-applications/forms/[id]; GET/POST /application-forms, PUT /application-forms/:id/answers; each box carries its level, a number shows its last digits, an answer of the top level opens with a code and a reason — closing-1-forms.e2e-spec.ts; closing-1-applications.spec.ts |
| 6.2 medical | تقرير طبي أو تفاصيل سريرية داعمة لمطالبة صحية/حياة / سري للغاية / حساس | منفَّذ | منفَّذ | /claims/[id]; POST /claims/:id/papers; claim-follow.repository.ts:419; api/test/module-10.e2e-spec.ts |
| 6.2 bank | بيانات الحساب البنكي / بطاقة الدفع / سري للغاية / حساس | منفَّذ | منفَّذ | /settings/money, /trust-account; encrypted-fields.ts; encrypted-fields.inventory.spec.ts |
| 6.2 correspondence | مراسلات المطالبات مع شركة التأمين / سري | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /claims/[id]; api/test/module-10.e2e-spec.ts |
| 6.2 HR | ملف الموارد البشرية للموظف / سري (سري للغاية للبيانات الصحية/الرواتب ضمنه) | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /employees; POST /employees/:id/reveal-field; web/e2e/employee-reveal.spec.ts |
| 6.2 public | الكتيبات العامة للمنتجات وجداول الأسعار / عام | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /information-assets; enum DataClassification PUBLIC; information-asset.e2e-spec.ts |
| 6.2 sales reports | تقارير أداء المبيعات الداخلية (دون بيانات عملاء) / داخلي | غير منفَّذ | منفَّذ | Every PDF and every sheet says its grade in its margin (paper-grades.config.ts) — apps/api/src/modules/document-generation/paper-grades.spec.ts |
| 6.3 paper collection | التخزين في خزانة مقفلة بوصول مقتصر على موظفين محددين بالاسم؛ تسجيل الوصول | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.3 digital confidential | قناة إرسال مشفّرة بـTLS | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | common/security-headers.middleware.ts + spec |
| 6.3 digital highly | قناة إرسال مشفّرة بـTLS إضافة إلى تشفير على مستوى الحقل عند الالتقاط | منفَّذ | منفَّذ | encrypted-fields.ts, encryption.service.ts; encrypted-fields.inventory.spec.ts |
| 6.3 system confidential | وصول مبني على الأدوار؛ مصادقة نظام معيارية | منفَّذ | منفَّذ | /settings/roles; PermissionsGuard; api/test/rbac.e2e-spec.ts, auth-mfa-session.e2e-spec.ts |
| 6.3 system highly | وصول مبني على الأدوار مقتصر على قائمة محددة بالاسم؛ تشفير أثناء التخزين؛ تسجيل الوصول | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /audit-trail; sensitive-field-reveal.service.ts; sensitive-field-reveal.service.spec.ts, national-id-reveal-split.e2e-spec.ts |
| 6.3 paper storage | خزانة ملفات مقفلة بوصول مقيّد لحائزي مفاتيح/صلاحيات محددين؛ الاحتفاظ بسجل وصول | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.3 internal e-mail | مرفق مشفّر أو رابط مشاركة ملفات آمن؛ لا يُرسل كمرفق عادي مطلقاً | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | modules/email/email-provider.types.ts:45 (a message carries text only); email-templates.spec.ts:148 |
| 6.3 external confidential | بوابة آمنة أو قناة مشفّرة حيثما توفرت | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve; api/test/data-sharing-approval.e2e-spec.ts; the insurer’s portal /rfq-gate-replies |
| 6.3 external highly | قناة مشفّرة إلزامية (بوابة آمنة، SFTP، أو بريد إلكتروني مشفّر)؛ لا مرفقات بريد إلكتروني عادية | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve; api/test/data-sharing-approval.e2e-spec.ts; secure-channel.util.spec.ts |
| 6.3 devices confidential | غير مستحسن؛ إن تعذر تجنبه، يجب حمايته بكلمة مرور | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.3 devices highly | محظور إلا بموافقة مسؤول حماية البيانات وتشفير كامل للقرص | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve; api/test/data-sharing-approval.e2e-spec.ts (channel IN_PERSON_ENCRYPTED_MEDIA) |
| 6.4 a | يجب أن تتضمن المستندات الإلكترونية المحتوية على بيانات سرية أو سرية للغاية مستوى التصنيف في تذييل المستند أو في تسمية الملف | غير منفَّذ | منفَّذ | paper-grades.config.ts: PdfRendererService, buildPlainWorkbook, import workbook, CSV pack — paper-grades.spec.ts; customer-papers-accessibility.e2e-spec.ts; closing-1-tools.e2e-spec.ts |
| 6.4 b | يجب وسم الملفات الورقية المحتوية على بيانات سرية للغاية بشكل واضح على غلاف الملف. | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.4 c | تقارير الأنظمة المستخرجة للاستخدام دون اتصال ترث تصنيف البيانات الأصلية ويجب وسمها والتعامل معها وفقاً لذلك. | غير منفَّذ | منفَّذ | paper-grades.config.ts: PdfRendererService, buildPlainWorkbook, import workbook, CSV pack — paper-grades.spec.ts; customer-papers-accessibility.e2e-spec.ts; closing-1-tools.e2e-spec.ts |
| 6.5 a | يُمنع نسخ البيانات السرية أو السرية للغاية إلى بيئات الاختبار أو التدريب بصيغتها الأصلية. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | apps/api/scripts demo seed (invented people) |
| 6.5 b | يجب استخدام إخفاء البيانات أو بيانات اصطناعية بدلاً من سجلات العملاء الحية. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | security/synthetic-data.util.ts:14 + spec; demo seed |
| 6.6 register | لكل مجموعة بيانات مهمة: تصنيفها، وموقع تخزينها، ومالك البيانات، وحجمها التقريبي. | غير منفَّذ | منفَّذ | /data-inventory; GET/POST /data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| 6.6 yearly | يراجع مسؤول حماية البيانات سجل جرد البيانات ويحدّثه سنوياً على الأقل | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind DATA_INVENTORY_REVIEW — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| 6.7 a | يجب التصنيف بناءً على أعلى عنصر حساسية، وليس المتوسط. | منفَّذ | منفَّذ | /documents; GET /documents/classification-summary; document.config.ts:52; api/test/document.e2e-spec.ts |
| 6.7 b | النقل الداخلي للبيانات السرية للغاية يتطلب أيضاً الضوابط الواردة في البند 6.3. | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | email-provider.types.ts:45; papers are opened in the system, never mailed |
| 6.7 c | المطبوعات ترث تصنيف المستند المصدر. | غير منفَّذ | منفَّذ | the line is printed in the margin of every page and sheet — paper-grades.spec.ts; customer-papers-accessibility.e2e-spec.ts; closing-1-tools.e2e-spec.ts |
| 6.7 d | نسخ بيانات العملاء الإنتاجية إلى جدول بيانات لتحليل عابر دون تطبيق إخفاء البيانات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /planning-export, /settings/office-copy; audit-anomaly-detection.service.ts:8 (20 exports in 60 minutes alert); api/test/planning-export.e2e-spec.ts, module-11-export.e2e-spec.ts |
| 10 indicator 1 | نسبة مجموعات البيانات المهمة ذات التصنيف المؤكد في سجل جرد البيانات | غير منفَّذ | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 10 indicator 2 | عدد السجلات السرية للغاية التي وُجدت دون التشفير المطلوب خلال التدقيق الداخلي | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /privacy-report — «لا يُحسب من النظام» with its reason — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 10 indicator 3 | عدد الاستثناءات المعتمدة لاستخدام الوسائط القابلة للإزالة (بيانات حساسة) | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| 11 a | يجب مراجعة هذا المعيار سنوياً على الأقل من قبل مسؤول حماية البيانات | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind STANDARDS_REVIEW — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| 11 b | مديرو الأقسام مسؤولون عن دقة تصنيف البيانات المُنشأة ضمن نطاق دائرتهم. | منفَّذ بطريقة أخرى | منفَّذ | /data-inventory; POST /data-inventory/:id/review (the owner is a department) — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| 11 c | تُعالج المخالفات بموجب البند 16 من السياسة (المخالفات والجزاءات). | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| annex A | بطاقة مرجعية سريعة للتصنيف (قابلة للطباعة) | غير منفَّذ | منفَّذ بطريقة أخرى | /field-grades: the table of fields by grade, on the screen and as Excel (decision 252); the standard itself prints with its annex — apps/api/test/closing-1-tools.e2e-spec.ts |
| annex B | تاريخ آخر تأكيد لدقة الإدخال من قبل مالك البيانات. | غير منفَّذ | منفَّذ | /data-inventory; the six fields — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## PRIV-SOP-06

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تحديد تصنيف البيانات المطلوب مشاركتها | منفَّذ بطريقة أخرى | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| step 2 | التحقق من أن الجهة المستقبلة مسجَّلة في سجل الأطراف الثالثة ولديها اتفاقية معالجة بيانات سارية | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /data-sharing-approvals; POST /data-sharing-approvals (one-off shares; a send to an insurer is not stopped) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| step 3 | تعبئة نموذج موافقة مشاركة البيانات والحصول على اعتماد مسؤول حماية البيانات | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve, /:id/decline; apps/api/test/data-sharing-approval.e2e-spec.ts |
| step 4 | إذا كانت الجهة المستقبلة خارج الأردن: التأكد من توفر الأساس القانوني للنقل العابر للحدود | منفَّذ بطريقة أخرى | منفَّذ جزئياً | /data-sharing-approvals; POST /data-sharing-approvals (the form asks inside or outside Jordan and the legal basis; the register of transfers abroad is still written by hand) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| step 5 | لا يُستخدم بريد إلكتروني عادي للبيانات السرية للغاية | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve, /:id/decline; apps/api/test/data-sharing-approval.e2e-spec.ts; secure-channel.util.spec.ts |
| step 6 | إرسال الحد الأدنى من البيانات اللازمة فقط لغرض المشاركة المحدد | منفَّذ بطريقة أخرى | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals (the kinds of data are a box of their own) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| step 7 | تسجيل واقعة المشاركة (التاريخ، الجهة، الغرض، نوع البيانات) | منفَّذ | منفَّذ | /data-transfers; GET /data-transfers (row written by POST of the send, rfq.service.ts); apps/api/test/module-6.e2e-spec.ts / /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve, /:id/decline; apps/api/test/data-sharing-approval.e2e-spec.ts |
| step 8 | مراجعة عيّنة دورية من عمليات المشاركة | غير منفَّذ | منفَّذ | /privacy-rounds?tab=shares; GET/POST /privacy-rounds/samples — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| exception 1 | يجب التصعيد لمسؤول حماية البيانات لتحديد بديل آمن قبل أي مشاركة | غير منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals with no secure channel and a reason; POST /data-sharing-approvals/:id/approve names the safe way — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| exception 2 | يجب التحقق من صحتها عبر القنوات الرسمية والتنسيق مع المستشار القانوني | غير منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals (regulatorVerifiedHow; the adviser for an official request) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| exception 3 | معفى من خطوتي التحقق من سجل الأطراف الثالثة (2) واتفاقية معالجة البيانات (3) | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve, /:id/decline; apps/api/test/data-sharing-approval.e2e-spec.ts |
| indicator 1 | نسبة عمليات المشاركة عبر قنوات آمنة معتمدة | غير منفَّذ | منفَّذ | /privacy-rounds?tab=shares, share without a fault in what was sampled, not of every share · /privacy-report — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | عدد حالات مشاركة بيانات سرية للغاية عبر بريد إلكتروني غير مشفّر | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-07

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| trigger | مراجعة سنوية للأرشيف الورقي، ومراجعة ربع سنوية للسجلات الإلكترونية | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal; GET /retention-notices, GET /disposal-batches/due; apps/api/test/retention-disposal.e2e-spec.ts |
| step 1 | مراجعة سجلات دائرته دورياً ومطابقتها مع محفّزات الاحتفاظ | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kinds ELECTRONIC_RECORDS_REVIEW and PAPER_RECORDS_REVIEW, per department — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| step 2 | التحقق من عدم خضوع أي سجل مرشَّح لتجميد قانوني مفتوح | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| step 3 | إعداد قائمة بالسجلات المؤهلة للإتلاف وتقديمها لمسؤول حماية البيانات | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches/due, POST /disposal-batches; apps/api/test/module-11-erasure.e2e-spec.ts |
| step 4 | مراجعة واعتماد قائمة الترشيح، أو إعادتها مع ملاحظات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal?tab=batches; POST /disposal-batches/:id/items/:itemId/cancel (a line is taken out with a reason; the list as a whole is not sent back) — retention-disposal.e2e-spec.ts |
| step 5 | تسجيل الدفعة المعتمدة في سجل الاحتفاظ بالبيانات | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| step 6 | ضبط أو تحديث مؤشرات الاحتفاظ الآلية | منفَّذ | منفَّذ | /retention-disposal; PATCH /retention-schedule/:id, POST /:id/confirm; apps/api/test/retention-disposal.e2e-spec.ts |
| step 7 | إصدار إشعار تجميد قانوني يحدد السجلات المتأثرة | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds; apps/api/test/retention-disposal.e2e-spec.ts |
| step 8 | مراجعة قائمة التجميدات القانونية المفتوحة كل ستة أشهر | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds/:id/review; apps/api/test/retention-disposal.e2e-spec.ts |
| exception 1 | لا يجوز ترشيح تلك الفئة للإتلاف حتى يُستكمل التأكيد مع المستشار القانوني | منفَّذ | منفَّذ | /retention-disposal; POST /retention-schedule/:id/confirm; apps/api/test/retention-disposal.e2e-spec.ts |
| exception 2 | أي طلب استثنائي لتمديد الاحتفاظ بسجل تجاوز فترته لغرض تشغيلي (وليس قانونياً) | تجاوزه قرار أو قانون | تجاوزه قرار أو قانون | /retention-disposal; POST /retention-notices/extend; apps/api/test/retention-disposal.e2e-spec.ts |
| indicator 1 | نسبة الدوائر التي أنجزت المراجعة الدورية للسجلات في موعدها | غير منفَّذ | منفَّذ | /privacy-rounds, late / today / on time of every place, and each department on its card · /privacy-report — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts · closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | عدد السجلات المكتشفة متجاوِزة لفترة احتفاظها خارج دورة المراجعة المجدولة | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-08

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | استلام قائمة الدفعة المعتمدة من سجل الاحتفاظ بالبيانات وتحديد تصنيفها | منفَّذ بطريقة أخرى | منفَّذ | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate (the grade is a box of the certificate) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| step 2 | مراجعة قائمة الدفعة والتوقيع عليها قبل الشروع في الإتلاف الفعلي | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/manager-approve; apps/api/test/retention-disposal.e2e-spec.ts |
| step 3 | مصادقة الاعتماد النهائي للدفعة (ازدواجية الرقابة) | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/dpo-approve; apps/api/test/retention-disposal.e2e-spec.ts |
| step 4 | تنفيذ التمزيق الدقيق في الموقع، أو تسليم الدفعة لمزود تمزيق معتمد | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| step 5 | تنفيذ مسح آمن معتمد، أو إتلاف مادي للوسيط إذا تعذر المسح | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate (the method is ticked; wiping a disk is outside the system) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| step 6 | التأكد من إزالة السجل من أي نسخة احتياطية ذات صلة | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal; POST /backup-deletions, GET /disposal-batches/erased-list; npm run db:erasures:reapply; apps/api/test/module-11-erasure.e2e-spec.ts |
| step 7 | إصدار شهادة إتلاف بيانات توضح التاريخ والكمية والطريقة والجهة المنفِّذة | منفَّذ بطريقة أخرى | منفَّذ | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate; POST /disposal-batches/:id/certificate/sign; GET /disposal-batches/:id/vendor-certificate — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| step 8 | حفظ شهادة الإتلاف وربطها بقيد الدفعة | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/certificate, /:id/close; apps/api/test/retention-disposal.e2e-spec.ts |
| exception 1 | لا يجوز لأي موظف منفرد تنفيذ إتلاف دفعة سرية للغاية دون توقيع مزدوج | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/execute; apps/api/test/retention-disposal.e2e-spec.ts |
| exception 2 | عند تعذر الحصول على شهادة إتلاف من مورد خارجي، يُوقَف الاعتماد النهائي للدفعة | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/close; apps/api/test/retention-disposal.e2e-spec.ts |
| indicator 1 | نسبة دفعات الإتلاف المصحوبة بشهادة إتلاف موثَّقة | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | متوسط الفترة الزمنية بين اعتماد الدفعة وإتمام الإتلاف الفعلي | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-09

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | الإبلاغ الفوري عن أي نشاط مشبوه أو حادث مكتشف | منفَّذ | منفَّذ | /incidents; POST /incidents; apps/api/test/incident.e2e-spec.ts |
| step 2 | تسجيل الحادث في سجل خرق البيانات فور استلام البلاغ، وتقييم أولي لنطاقه وخطورته | منفَّذ | منفَّذ | /incidents; POST /incidents; apps/api/test/incident.e2e-spec.ts |
| step 3 | عزل الأنظمة أو الحسابات المتأثرة فوراً لمنع اتساع الضرر (الاحتواء) | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/contain; apps/api/test/incident.e2e-spec.ts |
| step 4 | تقييم ما إذا كان الحادث يمس بيانات شخصية، وتحديد فئات البيانات وعدد أصحاب البيانات | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/assess-impact; apps/api/test/incident.e2e-spec.ts |
| step 5 | تحديد السبب الجذري ومعالجة الثغرة أو نقطة الاختراق (الاستئصال) | غير منفَّذ | منفَّذ | /incidents, the incident’s own detail: what was done about the cause; POST /incidents/:id/eradication; refused before the containment and after the close, and it never blocks — apps/api/test/closing-1-incidents.e2e-spec.ts; apps/web/e2e/closing-1-incidents.spec.ts |
| step 6 | تحديد ما إذا كان الحادث "جوهرياً" | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/classify, /:id/co-sign, /:id/notify-senior-management; apps/api/test/incident.e2e-spec.ts |
| step 7 | إبلاغ الجهات الرقابية المعنية (البنك المركزي، المركز الوطني للأمن السيبراني، مجلس حماية البيانات الشخصية حسب الحالة) | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/notices, /:id/notify-regulators; apps/api/test/module-11-breach.e2e-spec.ts |
| step 8 | إبلاغ أصحاب البيانات المتضررين مباشرة حيثما يقتضي القانون ذلك | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/notices, /:id/notify-affected-subjects; apps/api/test/module-11-breach.e2e-spec.ts |
| step 9 | استعادة الأنظمة والبيانات المتأثرة والتحقق من عودة العمليات لوضعها الطبيعي | منفَّذ | منفَّذ | /incidents; POST /incidents/:id/recover; apps/api/test/incident.e2e-spec.ts |
| step 10 | إجراء تحليل أسباب جذرية (RCA) بعد إغلاق الحادث، وتوثيق إجراءات تصحيحية ووقائية | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /incidents; POST /incidents/:id/close; apps/api/test/incident.e2e-spec.ts |
| exception 1 | لا تستوجب إبلاغاً رقابياً، لكن يجب تسجيلها في سجل خرق البيانات وتحليلها | غير منفَّذ | منفَّذ | /incidents: a NON_MATERIAL incident is recovered and closed with no notice to any body; where serious harm is likely the Unit is told first; corrective actions are asked at the close — apps/api/test/closing-1-incidents.e2e-spec.ts; apps/web/e2e/closing-1-incidents.spec.ts |
| exception 2 | عند الشك في تصنيف الحادث (جوهري أم لا)، يُفترض التصنيف الأكثر تحفظاً | غير منفَّذ | منفَّذ | /incidents: «in doubt» is a choice of the classification and stands as material; it may be settled once, before management co-signs — apps/api/test/closing-1-incidents.e2e-spec.ts; apps/web/e2e/closing-1-incidents.spec.ts |
| indicator 1 | متوسط الزمن من الاكتشاف حتى الاحتواء الأولي | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة الحوادث الجوهرية المُبلَّغة ضمن المهلة النظامية | غير منفَّذ | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 3 | نسبة الحوادث المصحوبة بتحليل أسباب جذرية موثَّق | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-SOP-10

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| step 1 | تعبئة نموذج تقييم الطرف الثالث، محدداً فئات وحجم البيانات | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| step 2 | إجراء فحص أمني تقني أساسي للمورد | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| step 3 | تحديد فئة المخاطر (منخفضة/متوسطة/مرتفعة) | منفَّذ | منفَّذ | /vendors/[id]; PATCH /vendors/:id/risk-tier; apps/api/test/vendor.e2e-spec.ts |
| step 4 | صياغة أو مراجعة اتفاقية معالجة البيانات وفق قائمة التحقق المعتمدة | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| step 5 | اعتماد بدء التعامل مع الطرف الثالث (إلزامي للفئة مرتفعة المخاطر)، وتسجيله في سجل الأطراف الثالثة | منفَّذ | منفَّذ | /vendors/[id]; POST /vendors/:vendorId/data-processing-agreements, /data-processing-agreements/:id/sign, /:id/dpo-approve; apps/api/test/vendor.e2e-spec.ts |
| step 6 | إجراء مراجعة سنوية لكل طرف ثالث متوسط أو مرتفع المخاطر | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=reviews; POST /vendors/:id/annual-review — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| step 7 | تصعيد أي إشعار خرق بيانات يصل من المورد فوراً لمسؤول حماية البيانات ودائرة تقنية المعلومات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /incidents; POST /incidents; apps/api/test/incident.e2e-spec.ts |
| step 8 | طلب تأكيد كتابي من المورد بإعادة أو إتلاف جميع بيانات الشركة، وشهادة إتلاف حيثما ينطبق | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; POST /vendors/:id/terminate; POST /vendors/:id/return-proof (the paper may come later and the file says it is missing) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| step 9 | إلغاء جميع صلاحيات وصول المورد للأنظمة خلال يومي عمل من انتهاء العلاقة | منفَّذ | منفَّذ | /vendors/[id]; POST /vendors/:id/revoke-access; apps/api/test/vendor.e2e-spec.ts |
| step 10 | تحديث سجل الأطراف الثالثة لتعكس حالة "مغلقة" للعلاقة | منفَّذ بطريقة أخرى | منفَّذ | /vendors, the column «التعامل» and its filter — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| exception 1 | لا يجوز البدء بمشاركة أي بيانات فعلية مع مورد جديد قبل اكتمال الخطوات 1 إلى 5 | منفَّذ بطريقة أخرى | منفَّذ جزئياً | GET /vendors/:id/data-share-readiness (a refused assessment stops the contract and every share; one not written yet is a standing warning) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| exception 2 | عند رفض مورد قائم توقيع اتفاقية معالجة بيانات محدَّثة عند مراجعتها السنوية | غير منفَّذ | منفَّذ | /vendors/[id]?tab=reviews; POST /vendors/:id/annual-review (refusedUpdatedAgreement with its note) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| indicator 1 | نسبة الأطراف الثالثة متوسطة/مرتفعة المخاطر بلا اتفاقية معالجة بيانات موقَّعة | غير منفَّذ | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة الموردين الذين خضعوا لمراجعتهم السنوية في موعدها | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |

## PRIV-STD-03

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| 6.1 rule | تحتفظ الشركة بالبيانات الشخصية فقط للمدة اللازمة للغرض الذي جُمعت من أجله | منفَّذ | منفَّذ | /retention-disposal; GET /retention-schedule, /retention-notices; POST /disposal-batches; apps/api/test/module-11-erasure.e2e-spec.ts |
| 6.1 confirm first | يجب تأكيدها واستكمالها قبل الاعتماد الرسمي لهذا المعيار | منفَّذ | منفَّذ | /retention-disposal; POST /retention-schedule/:id/confirm; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.1 table: policy in force | يُحفظ طوال مدة سريان الوثيقة | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches/due; apps/api/test/module-11-erasure.e2e-spec.ts |
| 6.1 table: ended policy | ملف وثيقة منتهية / ملغاة (دون مطالبات) | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.1 table: settled claim | ملف مطالبة (مُسوّاة) | غير منفَّذ | منفَّذ جزئياً | /retention-disposal?tab=schedule; retention-template.ts (the category with no period; nothing counts from the closing of a claim) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.1 table: identity and AML records | سجلات التحقق من الهوية / مكافحة غسل الأموال | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.1 table: consents | تُحفظ طوال مدة المعالجة ذات العلاقة إضافة إلى [مدة تُحدَّد] لإثبات الامتثال | غير منفَّذ | منفَّذ جزئياً | /retention-disposal?tab=schedule; retention-template.ts (the category with no period) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.1 table: marketing consent | حتى السحب، أو [مدة تُحدَّد] من عدم النشاط | غير منفَّذ | غير منفَّذ |  |
| 6.1 table: employee file | ملف الموارد البشرية للموظف | غير منفَّذ | منفَّذ جزئياً | /retention-disposal?tab=schedule; retention-template.ts (the category with no period; nothing counts from the day of leaving) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.1 table: cameras | تسجيلات كاميرات المراقبة (إن وجدت) | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.2 owner | لكل فئة سجل مالك بيانات معيّن | غير منفَّذ | منفَّذ | /retention-disposal?tab=schedule; PATCH /retention-schedule/:id/owner — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.2 automatic markers | حيثما يدعم النظام المستخدم لتخزين السجل مؤشرات احتفاظ آلية، يجب ضبطها | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.2 yearly look at the boxes | يجري مديرو الأقسام مراجعة لصناديق الأرشيف سنوياً على الأقل | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.2 registered first | تُسجَّل السجلات المرشّحة للإتلاف في سجل الاحتفاظ بالبيانات | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.3 paper | مزود تمزيق معتمد مع اشتراط شهادة إتلاف | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.3 electronic | طريقة مسح آمن معتمدة (كالمتوافقة مع NIST 800-88) أو إتلاف مادي للوسيط | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate (the method is stated on the certificate) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.3 backups | مع توثيق تأكيد عدم بقاء أي نسخ منعزلة | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal; POST /backup-deletions; npm run db:erasures:reapply; apps/api/test/module-11-erasure.e2e-spec.ts |
| 6.3 old devices | الأجهزة منتهية العمر (أقراص، حواسيب محمولة قديمة) | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.4 suspension | يُعلَّق الإتلاف الاعتيادي عندما تكون السجلات، أو يُتوقع بشكل معقول أن تكون، ذات صلة | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.4 issue | يُصدر المستشار القانوني أو مسؤول حماية البيانات إشعار تجميد قانوني يحدد السجلات المتأثرة وسبب التجميد | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.4 left out until lifted | تُستثنى السجلات الخاضعة لتجميد قانوني من قائمة الإتلاف الاعتيادية | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds/:id/release; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.4 six months | يراجع مسؤول حماية البيانات حالات التجميد القانوني المفتوحة كل ستة أشهر على الأقل | منفَّذ | منفَّذ | /retention-disposal; POST /legal-holds/:id/review; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.5 two approvals | لا يجوز إتلاف أي دفعة من السجلات السرية أو السرية للغاية دون اعتماد من مدير الدائرة المعنية ومسؤول حماية البيانات | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/manager-approve, /:id/dpo-approve; apps/api/test/retention-disposal.e2e-spec.ts |
| 6.5 outside vendor | يجب الحصول على شهادة إتلاف بيانات (الحزمة 4) وحفظها مع قيد سجل الاحتفاظ | غير منفَّذ | منفَّذ | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate with vendorId and paperId — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.5 inside | ويوقّع عليها موظف آخر مصادقةً (فصل المهام) | غير منفَّذ | منفَّذ | /retention-disposal?tab=batches; POST /disposal-batches/:id/certificate/sign (the database refuses the same person) — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| 6.6 check first | يتحقق مسؤول حماية البيانات من جدول الاحتفاظ وأي تجميد قانوني مفتوح قبل الرد | منفَّذ | منفَّذ | /dsr; GET /dsr/:id, POST /dsr/:id/fulfil; apps/api/test/module-11-rights.e2e-spec.ts |
| 6.6 period over | يُنفَّذ الطلب كإتلاف فوري غير مجدول | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr, /retention-disposal; POST /dsr/:id/fulfil, POST /disposal-batches; apps/api/test/module-11-rights.e2e-spec.ts |
| 6.6 period not over | يُبلَّغ صاحب البيانات بالمدة المتبقية المحددة وأساسها القانوني | تجاوزه قرار أو قانون | تجاوزه قرار أو قانون | /dsr; GET /dsr/:id; apps/api/test/module-11-rights.e2e-spec.ts |
| quick reference: archive | تحقق من عدم وجود تجميد قانوني مفتوح، ثم سجّل الدفعة | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| quick reference: erasure request | احذف فوراً إذا انتهت المدة، وإلا اشرح المدة المتبقية | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /dsr; POST /dsr/:id/fulfil; apps/api/test/module-11-rights.e2e-spec.ts |
| quick reference: dispute | أبلغ المستشار القانوني / مسؤول حماية البيانات فوراً لإصدار تجميد قانوني | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /retention-disposal; POST /legal-holds; apps/api/test/retention-disposal.e2e-spec.ts |
| quick reference: top grade | استخدم طريقة معتمدة؛ احصل على شهادة إتلاف بيانات واحفظها قبل إغلاق قيد السجل | منفَّذ | منفَّذ | /retention-disposal; POST /disposal-batches/:id/close; apps/api/test/retention-disposal.e2e-spec.ts |
| quick reference: not sure | لا تُتلف؛ صعّد الأمر لمسؤول حماية البيانات / المستشار القانوني | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| indicator 1 | نسبة دفعات الإتلاف المجدولة المنفَّذة خلال 30 يوماً من تاريخ الأهلية | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | عدد دفعات الإتلاف التي تفتقر لشهادة إتلاف | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 3 | عدد حالات التجميد القانوني المفتوحة التي رُوجعت في موعدها | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| compliance 1 | ومراجعته سنوياً على الأقل بعد ذلك | غير منفَّذ | منفَّذ | /privacy-rounds; GET/POST /privacy-rounds kind RETENTION_SCHEDULE_REVIEW — closing-1-rounds.e2e-spec.ts; closing-1-rounds.spec.ts |
| compliance 2 | يجب مراجعة هذا المعيار كلما تغيّرت قوانين الاحتفاظ المطبّقة | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| compliance 3 | تُعالج المخالفات بموجب البند 16 من السياسة | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| annex A | تُستكمل بشكل مشترك من قبل مسؤول حماية البيانات والمستشار القانوني | منفَّذ | منفَّذ | /retention-disposal; POST /retention-schedule/:id/confirm; apps/api/test/retention-disposal.e2e-spec.ts |
| annex A row 1 | ملفات الوثائق المنتهية / الملغاة | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| annex A row 2 | ملفات المطالبات المُسوّاة | غير منفَّذ | منفَّذ جزئياً | retention-template.ts SettledClaimFile, no period — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| annex A row 3 | سجلات التحقق من الهوية / مكافحة غسل الأموال / [يُحدَّد] / [المستشار القانوني] | منفَّذ | منفَّذ | /retention-disposal; GET/PATCH /retention-schedule; apps/api/test/retention-disposal.e2e-spec.ts |
| annex A row 4 | ملفات الموارد البشرية للموظفين | غير منفَّذ | منفَّذ جزئياً | retention-template.ts EmployeeFile, no period — closing-1-retention.e2e-spec.ts; closing-1-retention.spec.ts |
| annex B | يتأكد مسؤول حماية البيانات من قدرة المورد على تلبية المعايير الدنيا التالية | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; PATCH /vendors/:id/disposal-checks — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B 1 | إصدار شهادة إتلاف لكل دفعة إتلاف، تشير إلى الكمية والطريقة والتاريخ | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; PATCH /vendors/:id/disposal-checks — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B 2 | استخدام طريقة إتلاف تتناسب مع مستوى التصنيف الجاري إتلافه | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; PATCH /vendors/:id/disposal-checks — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B 3 | الاحتفاظ بسجلات سلسلة العهدة (Chain of Custody) بين الاستلام والإتلاف | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; PATCH /vendors/:id/disposal-checks — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B 4 | الاستعداد لتوقيع تعهد سرية أو اتفاقية معالجة بيانات تغطي مهمة الإتلاف | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=termination; PATCH /vendors/:id/disposal-checks — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |

## PRIV-STD-04

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| 6.1 rule | يجب اتباع هذا المعيار قبل مشاركة الشركة لبيانات شخصية مع، أو منح صلاحية وصول لأنظمتها | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | one-off shares and the start of a contract; an insurer is warned about and worked with — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.1 table of kinds | فئة الطرف الثالث / البيانات المشترَكة عادةً | منفَّذ | منفَّذ | /vendors/[id]; POST /vendors; apps/api/test/vendor.e2e-spec.ts |
| 6.2 exemption | يبقى خاضعاً لضوابط التعامل الآمن نفسها المطبّقة على أي نقل بيانات سري أو سري للغاية | منفَّذ | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals, /:id/approve, /:id/decline; apps/api/test/data-sharing-approval.e2e-spec.ts |
| 6.2 only channel | ولا يجوز استبدالها بقناة أخرى غير معتمدة | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /data-sharing-approvals; POST /data-sharing-approvals (CBJ_REGULATORY_PORTAL needs no other proof; another channel says how the request was verified) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| 6.2 readiness | تتحمل دائرة تقنية المعلومات مسؤولية التأكد من الجاهزية التقنية للاتصال بالمنصة | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.2 limited access | تُمنح صلاحية الوصول لأداة iFile والمنصة لعدد محدود من الموظفين المخوَّلين فقط | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| 6.2 grade and minimum | كالتحقق من تصنيف البيانات المُرسَلة والاقتصار على الحد الأدنى | منفَّذ بطريقة أخرى | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| 6.3 assessment before contract | قبل التعاقد مع أي طرف ثالث جديد، يُكمل صاحب العلاقة نموذج تقييم الطرف الثالث | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 a | فئات وحجم البيانات الشخصية التي سيصل إليها الطرف الثالث | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 b | ما إذا كان الطرف الثالث سيعالج بيانات خارج الأردن | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 c | فحصاً أساسياً للوضع الأمني | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 d | ما إذا كان الطرف الثالث سيستعين بمعالجين فرعيين خاصين به | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 table: low | عقد تجاري معياري؛ لا حاجة لاتفاقية معالجة بيانات | تجاوزه قرار أو قانون | تجاوزه قرار أو قانون | /vendors/[id]; POST /vendors/:vendorId/data-processing-agreements, /data-processing-agreements/:id/sign, /:id/dpo-approve; apps/api/test/vendor.e2e-spec.ts |
| 6.3 table: medium | اتفاقية معالجة بيانات مطلوبة؛ استبيان أمني أساسي مكتمل | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments/:assessmentId/decision — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.3 table: high | اتفاقية معالجة بيانات مطلوبة؛ نموذج تقييم الطرف الثالث الكامل؛ اعتماد مسؤول حماية البيانات قبل التشغيل | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments/:assessmentId/decision — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 obligatory | إلزامية لجميع الأطراف الثالثة من الفئتين المتوسطة والمرتفعة المخاطر | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | every tier at a one-off share; an insurer without one is warned about — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 1 | الغرض ونطاق المعالجة المسموح بها | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 2 | التزام الطرف الثالث بتطبيق تدابير أمنية تتناسب مع تصنيف البيانات | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 3 | التزام الطرف الثالث بإبلاغ الشركة دون تأخير لا مبرر له عن أي خرق | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 4 | حظر الاستعانة بمعالجين فرعيين دون علم الشركة المسبق | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 5 | حق للشركة (أو المدقق الذي تعيّنه) بطلب دليل على الامتثال | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.4 clause 6 | التزام بإعادة أو إتلاف بيانات الشركة بأمان عند إنهاء العلاقة | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (one tick per clause; a missing one is declared with a reason) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.5 yearly | يراجع صاحب العلاقة كل طرف ثالث من الفئتين المتوسطة والمرتفعة المخاطر سنوياً على الأقل | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=reviews; POST /vendors/:id/annual-review — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.5 breach notice | أي إشعار بخرق بيانات يُستلم من طرف ثالث يُصعَّد فوراً لمسؤول حماية البيانات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /incidents; POST /incidents; apps/api/test/incident.e2e-spec.ts |
| 6.5 register kept | يُحدَّث سجل الأطراف الثالثة (الحزمة 3) كلما بدأت علاقة أو تغيّرت جوهرياً أو انتهت | منفَّذ | منفَّذ | /vendors/[id]; POST /vendors, PATCH /vendors/:id, POST /vendors/:id/terminate; apps/api/test/vendor.e2e-spec.ts |
| 6.6 rule | لا يُسمح بنقل البيانات الشخصية خارج الأردن | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| 6.6 law's exception | يقع النقل ضمن استثناء معترف به بموجب قانون حماية البيانات الشخصية | منفَّذ | منفَّذ | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| 6.6 adequate protection | تخضع لمستوى حماية كافٍ من خلال آلية قانونية ملزمة | منفَّذ | منفَّذ | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| 6.6 consent | تم الحصول على موافقة صريحة لهذا النقل العابر للحدود تحديداً وتسجيلها في سجل الموافقات | غير منفَّذ | منفَّذ جزئياً | /data-sharing-approvals; POST /data-sharing-approvals (the date and number of the consent are asked; the register of transfers abroad does not name it) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| 6.6 example: reinsurer abroad | الضرورة التعاقدية، مدعومة باتفاقية معالجة بيانات / بنود تعاقدية معيارية | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| 6.6 example: cloud abroad | اعتماد مسؤول حماية البيانات والمستشار القانوني قبل التشغيل | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| 6.6 example: one-off medical | موافقة صريحة من العميل، مسجّلة في سجل الموافقات، إضافة لاتفاقية معالجة بيانات | غير منفَّذ | منفَّذ جزئياً | /data-sharing-approvals; POST /data-sharing-approvals (the consent, and a named vendor must have its agreement; a receiver who is not registered has none) — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| 6.7 written confirmation | يؤكد صاحب العلاقة كتابياً أن الطرف الثالث قد أعاد أو أتلف بأمان جميع بيانات الشركة الشخصية، ويطلب شهادة إتلاف | غير منفَّذ | منفَّذ | /vendors/[id]?tab=termination; POST /vendors/:id/terminate — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.7 two days | تُلغى صلاحيات الوصول الممنوحة للطرف الثالث خلال يومي عمل | منفَّذ | منفَّذ | /vendors/[id]; POST /vendors/:id/revoke-access; apps/api/test/vendor.e2e-spec.ts |
| 6.7 closed | يُحدَّث سجل الأطراف الثالثة لتعكس الحالة "مغلقة" للعلاقة | منفَّذ بطريقة أخرى | منفَّذ | /vendors, «انتهى» in the column and the filter — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.8 disclosure | يجب أن تُلزم اتفاقية معالجة البيانات مع طرف ثالث متوسط أو مرتفع المخاطر ذلك الطرف بالإفصاح عن أي معالج فرعي | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign clause SUB_PROCESSORS; /vendors/[id]?tab=subs; POST /vendors/:id/sub-processors — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.8 objection | تحتفظ الشركة بحق الاعتراض على معالج فرعي مقترح خلال مهلة معقولة | غير منفَّذ | منفَّذ | /vendors/[id]?tab=subs; POST /vendors/:id/sub-processors/:subId/object — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| 6.8 register | يسجّل سجل الأطراف الثالثة المعالجين الفرعيين المعروفين لكل علاقة مرتفعة المخاطر | غير منفَّذ | منفَّذ | /vendors/[id]?tab=subs; POST /vendors/:id/sub-processors — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| quick reference: new vendor | أكمل نموذج تقييم الطرف الثالث قبل مشاركة أي بيانات أو منح صلاحية وصول للأنظمة | غير منفَّذ | منفَّذ | /vendors/[id]?tab=assessment; POST /vendors/:id/assessments — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| quick reference: confidential or above | اتفاقية معالجة بيانات موقّعة إلزامية قبل التشغيل | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| quick reference: outside Jordan | تأكد من الأساس القانوني للنقل العابر للحدود مع مسؤول حماية البيانات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | /cross-border-transfers; POST /cross-border-transfers; apps/api/test/cross-border-transfer.e2e-spec.ts |
| quick reference: one-off | استخدم نموذج موافقة مشاركة البيانات؛ احصل على موافقة صريحة إذا كانت الموافقة هي الأساس المطبّق | منفَّذ بطريقة أخرى | منفَّذ | /data-sharing-approvals; POST /data-sharing-approvals — closing-1-sharing.e2e-spec.ts; closing-1-sharing.spec.ts |
| quick reference: end of a relationship | احصل على تأكيد كتابي (وشهادة إتلاف حيثما ينطبق) قبل إلغاء صلاحية الوصول | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]?tab=termination; POST /vendors/:id/terminate — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| indicator 1 | نسبة الأطراف الثالثة متوسطة/مرتفعة المخاطر التي لديها اتفاقية معالجة بيانات موقّعة | غير منفَّذ | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 2 | نسبة الأطراف الثالثة الفعّالة التي أُنجزت مراجعتها السنوية في موعدها | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| indicator 3 | عدد عمليات النقل العابرة للحدود دون أساس قانوني موثّق | منفَّذ بطريقة أخرى | منفَّذ | /privacy-report — closing-1-privacy-report.e2e-spec.ts; privacy-indicators.spec.ts; closing-1-standards.spec.ts |
| compliance 1 | لا يجوز بدء أي علاقة مع طرف ثالث متوسط أو مرتفع المخاطر، ولا إجراء أي نقل عابر للحدود، دون اعتماد مسؤول حماية البيانات | منفَّذ بطريقة أخرى | منفَّذ جزئياً | a refusal stops the contract; a contract with no decision yet is warned about — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| compliance 2 | يجب مراجعة هذا المعيار سنوياً على الأقل | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| compliance 3 | تُعالج المخالفات بموجب البند 16 من السياسة | خارج نطاق أيّ نظام | خارج نطاق أيّ نظام |  |
| annex A check 1 | يحدد الغرض والنطاق المحدد للمعالجة المسموح بها | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 2 | يشترط تدابير أمنية تتناسب مع تصنيف البيانات المعنية | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 3 | يشترط الإبلاغ للشركة دون تأخير لا مبرر له | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 4 | يحظر الاستعانة بمعالجين فرعيين دون إفصاح مسبق | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 5 | يمنح الشركة (أو المدقق الذي تعيّنه) حق طلب دليل على الامتثال | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 6 | يشترط إعادة أو إتلاف بيانات الشركة بأمان عند الإنهاء | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex A check 7 | بالنسبة للترتيبات العابرة للحدود، يتضمن بنوداً تعاقدية معيارية أو آلية نقل معترف بها أخرى | غير منفَّذ | منفَّذ | /vendors/[id]?tab=dpa; POST /data-processing-agreements/:id/sign (the check list) — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: insurers | شركات التأمين (المكتتبون) / متوسطة–مرتفعة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: reinsurers | معيدو التأمين / مرتفعة (غالباً عابرة للحدود) | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: cloud and IT | موردو الاستضافة السحابية / تقنية المعلومات / مرتفعة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: printing and archive | موردو الطباعة / الأرشفة المادية / متوسطة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: marketing and call centres | موردو التسويق / مراكز الاتصال / متوسطة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: medical assessors and loss adjusters | المقيّمون الطبيون / خبراء تقدير الأضرار / مرتفعة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |
| annex B: no data | موردو اللوازم المكتبية / غير المتعلقين بالبيانات / منخفضة | غير منفَّذ | منفَّذ | vendor.config.ts VENDOR_SUGGESTED_TIERS, offered in the assessment — closing-1-vendors.e2e-spec.ts; closing-1-vendors.spec.ts |

## REGISTERS: سجل أنشطة المعالجة (ROPA)

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | نشاط المعالجة | منفَّذ | منفَّذ | /ropa-entries; GET/POST /ropa-entries; apps/api/test/ropa-entry.e2e-spec.ts |
| column C | الدائرة المالكة | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column D | فئات البيانات | منفَّذ | منفَّذ | /ropa-entries; GET/POST /ropa-entries; apps/api/test/ropa-entry.e2e-spec.ts |
| column E | فئات أصحاب البيانات | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column F | الأساس القانوني | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column G | الجهات المستلمة | منفَّذ | منفَّذ | /ropa-entries; GET/POST /ropa-entries; apps/api/test/ropa-entry.e2e-spec.ts |
| column H | نقل عابر للحدود؟ | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column I | فترة الاحتفاظ | منفَّذ | منفَّذ | /ropa-entries; GET/POST /ropa-entries; apps/api/test/ropa-entry.e2e-spec.ts |
| column J | الضوابط الأمنية المطبّقة | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column K | تاريخ آخر مراجعة | غير منفَّذ | منفَّذ | /ropa-entries; /privacy-registers/processing — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## REGISTERS: سجل جرد البيانات

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | /data-inventory; /privacy-registers/data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | اسم مجموعة البيانات | منفَّذ | منفَّذ | /information-assets; GET/POST /information-assets; apps/api/test/information-asset.e2e-spec.ts |
| column C | مالك البيانات | منفَّذ بطريقة أخرى | منفَّذ | /data-inventory; /privacy-registers/data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column D | التصنيف | منفَّذ | منفَّذ | /information-assets; GET/POST /information-assets; apps/api/test/information-asset.e2e-spec.ts |
| column E | موقع التخزين | غير منفَّذ | منفَّذ | /data-inventory; /privacy-registers/data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column F | الحجم التقريبي | غير منفَّذ | منفَّذ | /data-inventory; /privacy-registers/data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column G | تاريخ آخر مراجعة | غير منفَّذ | منفَّذ | /data-inventory; /privacy-registers/data-inventory — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## REGISTERS: سجل الموافقات

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | the file; /privacy-registers/consents — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | اسم/معرّف العميل | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column C | تاريخ الموافقة | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column D | القناة | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column E | الغرض | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column F | إصدار نص الإشعار المعروض | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column G | الحالة | منفَّذ بطريقة أخرى | منفَّذ | the file; /privacy-registers/consents — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column H | تاريخ السحب (إن وجد) | منفَّذ | منفَّذ | /consent; GET/POST /consent-records; apps/api/test/consent-record.e2e-spec.ts |
| column I | ملاحظات | غير منفَّذ | منفَّذ جزئياً | the file: what the record says of itself; no free notes box; /privacy-registers/consents — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## REGISTERS: سجل طلبات أصحاب البيانات

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | the file; /privacy-registers/requests — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | تاريخ الاستلام | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column C | نوع الطلب | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column D | القناة | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | the file: the four channels of the system; /privacy-registers/requests — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column E | مقدّم الطلب | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column F | تاريخ التحقق من الهوية | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column G | تاريخ الإحالة لمسؤول حماية البيانات | غير منفَّذ | منفَّذ | the file; /privacy-registers/requests — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column H | الموعد النهائي المستحق | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column I | الحالة | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column J | تاريخ الإغلاق | منفَّذ | منفَّذ | /dsr; GET/POST /dsr; apps/api/test/dsr.e2e-spec.ts |
| column K | ملاحظات | منفَّذ بطريقة أخرى | منفَّذ بطريقة أخرى | the file: the reason of the outcome; /privacy-registers/requests — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## REGISTERS: سجل خرق البيانات

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | the file; /privacy-registers/breaches — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | تاريخ الاكتشاف | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column C | تاريخ الوقوع (إن عُرف) | غير منفَّذ | منفَّذ | /incidents: «when it happened» is a box of the report — apps/api/test/closing-1-incidents.e2e-spec.ts |
| column D | وصف موجز | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column E | فئات البيانات المتأثرة | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column F | عدد أصحاب البيانات المتأثرين تقريباً | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column G | مستوى الخطورة | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column H | تاريخ الاحتواء | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column I | إبلاغ البنك المركزي؟ | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column J | إبلاغ المركز الوطني للأمن السيبراني؟ | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column K | إبلاغ مجلس حماية البيانات؟ | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column L | إبلاغ أصحاب البيانات؟ | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column M | الحالة | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |
| column N | تاريخ الإغلاق | منفَّذ | منفَّذ | /incidents; GET/POST /incidents; apps/api/test/incident.e2e-spec.ts, module-11-breach.e2e-spec.ts |

## REGISTERS: سجل الأطراف الثالثة

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | /vendors/[id]; /privacy-registers/vendors — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | اسم الطرف الثالث | منفَّذ | منفَّذ | /vendors; GET/POST /vendors; apps/api/test/vendor.e2e-spec.ts |
| column C | فئة الخدمة | منفَّذ | منفَّذ | /vendors; GET/POST /vendors; apps/api/test/vendor.e2e-spec.ts |
| column D | فئة المخاطر | منفَّذ | منفَّذ | /vendors; GET/POST /vendors; apps/api/test/vendor.e2e-spec.ts |
| column E | تاريخ بدء التعاقد | غير منفَّذ | منفَّذ | /vendors/[id]; /privacy-registers/vendors — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column F | اتفاقية معالجة بيانات موقّعة؟ | منفَّذ | منفَّذ | /vendors; GET/POST /vendors; apps/api/test/vendor.e2e-spec.ts |
| column G | نقل عابر للحدود؟ | غير منفَّذ | منفَّذ | /vendors/[id]; /privacy-registers/vendors — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column H | تاريخ آخر مراجعة سنوية | غير منفَّذ | منفَّذ | /vendors/[id]; /privacy-registers/vendors — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column I | الحالة | منفَّذ بطريقة أخرى | منفَّذ | /vendors/[id]; /privacy-registers/vendors — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column J | تاريخ الإنهاء (إن وجد) | منفَّذ | منفَّذ | /vendors; GET/POST /vendors; apps/api/test/vendor.e2e-spec.ts |

## REGISTERS: سجل الاحتفاظ بالبيانات

| البند | نصّ الورقة | كان على `73ccb967` | الآن | أين واختباره |
|---|---|---|---|---|
| column A | الرقم | غير منفَّذ | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column B | فئة السجل | منفَّذ بطريقة أخرى | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column C | محفّز الاحتفاظ | منفَّذ بطريقة أخرى | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column D | تاريخ الاستحقاق للإتلاف | تجاوزه قرار أو قانون | تجاوزه قرار أو قانون | left empty with a note: the day would give a suspicion report away; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column E | خاضع لتجميد قانوني؟ | منفَّذ بطريقة أخرى | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column F | تاريخ الترشيح للإتلاف | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| column G | تاريخ اعتماد مسؤول حماية البيانات | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| column H | تاريخ الإتلاف الفعلي | منفَّذ | منفَّذ | /retention-disposal; GET /disposal-batches; apps/api/test/retention-disposal.e2e-spec.ts |
| column I | رقم/مرجع شهادة الإتلاف | غير منفَّذ | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |
| column J | الحالة | منفَّذ بطريقة أخرى | منفَّذ | the file; /privacy-registers/retention — closing-1-registers.e2e-spec.ts; closing-1-registers.spec.ts |

## What is still not done, or done in part, and why

| الورقة | البند | الحال | السبب |
|---|---|---|---|
| PRIV-SOP-02 | exception 1 | منفَّذ جزئياً | Whoever manages the users gives an access, and the data-protection officer reads it and may ask for its review; making him approve would change who gives roles in every office: question to the owner |
| PRIV-SOP-04 | exception 2 | غير منفَّذ | The system sends no marketing e-mail, so there is no message to unsubscribe from. The withdrawal itself is one act on /consent |
| PRIV-SOP-05 | step 6 | غير منفَّذ | What the office holds is in one database and is gathered at once. A request to a department for what it keeps on paper, with five days, is not built |
| PRIV-STD-01 | 6.4 correction b | غير منفَّذ | The record is corrected and the day is kept; telling a processor outside the office is written by hand in the outcome |
| PRIV-STD-01 | 6.4 erasure b | غير منفَّذ | Kept as module 11 built it: the answer says that the file is held and not until when, because a date would tell of a hold that must not be told |
| PRIV-STD-01 | 6.8 deceased | منفَّذ جزئياً | A beneficiary may ask, and brings his paper; a mark on the customer that he died is not built |
| PRIV-SOP-06 | step 4 | منفَّذ جزئياً | The request says whether the recipient is outside Jordan and the officer decides; the register of transfers abroad stays its own record and is not opened by itself |
| PRIV-SOP-10 | exception 1 | منفَّذ جزئياً | A share with a vendor is refused until he was examined, signed and approved; a quotation request to an insurer is not a share with a vendor and does not read them |
| PRIV-STD-03 | 6.1 table: settled claim | منفَّذ جزئياً | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-03 | 6.1 table: consents | منفَّذ جزئياً | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-03 | 6.1 table: marketing consent | غير منفَّذ | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-03 | 6.1 table: employee file | منفَّذ جزئياً | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-03 | annex A row 2 | منفَّذ جزئياً | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-03 | annex A row 4 | منفَّذ جزئياً | the paper itself leaves the period blank («[مدة تُحدَّد]»), so there is no number to count by: question to the owner |
| PRIV-STD-04 | 6.6 consent | منفَّذ جزئياً | The transfer names its basis and its evidence; a consent of its own kind for a transfer abroad is not built |
| PRIV-STD-04 | 6.6 example: one-off medical | منفَّذ جزئياً | As 6.6: the consent and the agreement are two registers, read by the officer before he approves |
| PRIV-STD-04 | compliance 1 | منفَّذ جزئياً | The officer approves a transfer and every share. Recording a vendor is not refused, because the harm begins with the share |
| REGISTERS: سجل الموافقات | column I | منفَّذ جزئياً | No box for a note on a consent; the column of the file is empty |
