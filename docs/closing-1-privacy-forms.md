# Closing stage 1, part 2 — the ten privacy forms, field by field (2027-01-02)

Every field printed on PRIV-FRM-01 to 10, in the order of the paper: where it lived on `main` = `73ccb967`, and where it
is now. Each form prints filled from its record by the button «النموذج الورقي» on the screen named above its table
(`/operation-papers/:operation/:recordId`, one engine for the ten).

- **record** — read from the record when it prints; nobody types it again.
- **paper** — no record holds it; it is written on the form itself from the same button, kept with its grade, and printed.
- **its screen** — the record's own screen asks for it, in the words of the office's form.
- **by hand** — a signature: the line stays blank for ink, and the signed copy is filed on the record.


| now | fields |
|---|---|
| record | 176 |
| its screen | 23 |
| by hand | 21 |
| paper | 13 |
| the words of the form, printed as they are | 4 |

## PRIV-FRM-01 — نموذج طلب الاطلاع على البيانات

Screen: /dsr/[id]

| field on the paper | before | now |
|---|---|---|
| الاسم الكامل | Customer.legalName / InsuredPerson.fullName | record |
| رقم الهوية الوطنية | Customer.nationalIdEnc / InsuredPerson.nationalIdEnc | record |
| رقم الوثيقة / العميل (إن وجد) | Customer.customerNumber / Policy.policyNumber | record |
| رقم الهاتف | Customer.contactPhoneEnc; insured person: MISSING | record |
| البريد الإلكتروني | Customer.contactEmailEnc; insured person: MISSING | record |
| صفة مقدّم الطلب: ☐ عميل حالي | derivable, shown nowhere | record |
| صفة مقدّم الطلب: ☐ عميل سابق | derivable, shown nowhere | record |
| صفة مقدّم الطلب: ☐ موظف حالي | not kept | record |
| صفة مقدّم الطلب: ☐ موظف سابق | not kept | record |
| صفة مقدّم الطلب: ☐ أخرى (يُذكر أدناه) | derivable, shown nowhere | record |
| في حال "أخرى", يُرجى التوضيح | not kept | paper |
| وصف البيانات المطلوب الاطلاع عليها | DataSubjectRequest.requestText | record |
| الفترة الزمنية المعنية (إن وُجدت) | not kept | paper |
| وسيلة التحقق المستخدمة | not kept | record |
| تاريخ التحقق | DataSubjectRequest.identityVerifiedAt | record |
| اسم الموظف المتحقق | not kept | record |
| ☐ مُنفَّذ بالكامل | DataSubjectRequestOutcome.outcome = DONE | record |
| ☐ مُنفَّذ جزئياً | DataSubjectRequestOutcome.outcome = PARTLY_DONE | record |
| ☐ مرفوض | DataSubjectRequestOutcome.outcome = REFUSED | record |
| في حال التنفيذ الجزئي أو الرفض — السبب | DataSubjectRequestOutcome.reason (also DataSubjectRequest.partialFulfilmentJustification / .rejectionReason) | record |
| تاريخ الرد على مقدّم الطلب | UNSURE (no column of its own) | record |
| هل تم التمديد؟ (نعم/لا وتاريخه) | DataSubjectRequest.accessExtensionAppliedAt (+ extensionReason, new slaDueAt) | record |
| مسؤول حماية البيانات — الاسم | DataSubjectRequest.processedByUserId (who decided) or .closedByUserId (who closed) → UserRepository.displayNam | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | DataSubjectRequestOutcome.recordedAt or DataSubjectRequest.closedAt | record |
| مقدّم الطلب (عند الاستلام الشخصي، اختياري) — الاسم | Customer.legalName / InsuredPerson.fullName | record |
| مقدّم الطلب (عند الاستلام الشخصي، اختياري) — التوقيع | not kept | by hand |
| مقدّم الطلب (عند الاستلام الشخصي، اختياري) — التاريخ | not kept | record |

## PRIV-FRM-02 — نموذج طلب تصحيح البيانات

Screen: /dsr/[id]

| field on the paper | before | now |
|---|---|---|
| الاسم الكامل | Customer.legalName / InsuredPerson.fullName | record |
| رقم الهوية الوطنية | Customer.nationalIdEnc / InsuredPerson.nationalIdEnc | record |
| رقم الوثيقة / العميل (إن وجد) | Customer.customerNumber / Policy.policyNumber | record |
| رقم الهاتف | Customer.contactPhoneEnc; insured person: MISSING | record |
| البريد الإلكتروني | Customer.contactEmailEnc; insured person: MISSING | record |
| الحقل / البيانات المطلوب تصحيحها | CustomerIdentifierCorrection.field (rows by dsrId) | record |
| القيمة الحالية (غير الصحيحة) | CustomerIdentifierCorrection.beforeValueEnc | record |
| القيمة الصحيحة المطلوب تحديثها إليها | CustomerIdentifierCorrection.afterValueEnc | record |
| سبب طلب التصحيح (اختياري) | CustomerIdentifierCorrection.reason | record |
| وسيلة التحقق المستخدمة | not kept | record |
| تاريخ التحقق | DataSubjectRequest.identityVerifiedAt | record |
| اسم الموظف المتحقق | not kept | record |
| الأنظمة التي جرى تحديثها | not kept | paper |
| تاريخ التنفيذ | CustomerIdentifierCorrection.correctedAt | record |
| تاريخ الرد على مقدّم الطلب | UNSURE (no column of its own) | record |
| مسؤول حماية البيانات — الاسم | DataSubjectRequest.processedByUserId (who decided) or .closedByUserId (who closed) → UserRepository.displayNam | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | DataSubjectRequestOutcome.recordedAt or DataSubjectRequest.closedAt | record |
| الموظف المنفِّذ للتصحيح — الاسم | CustomerIdentifierCorrection.correctedByUserId → displayNamesForUserIds | record |
| الموظف المنفِّذ للتصحيح — التوقيع | not kept | by hand |
| الموظف المنفِّذ للتصحيح — التاريخ | CustomerIdentifierCorrection.correctedAt | record |

## PRIV-FRM-03 — نموذج طلب حذف البيانات

Screen: /dsr/[id]

| field on the paper | before | now |
|---|---|---|
| الاسم الكامل | Customer.legalName / InsuredPerson.fullName | record |
| رقم الهوية الوطنية | Customer.nationalIdEnc / InsuredPerson.nationalIdEnc | record |
| رقم الوثيقة / العميل (إن وجد) | Customer.customerNumber / Policy.policyNumber | record |
| رقم الهاتف | Customer.contactPhoneEnc; insured person: MISSING | record |
| البريد الإلكتروني | Customer.contactEmailEnc; insured person: MISSING | record |
| ☐ حذف كامل لجميع البيانات | not kept | paper |
| ☐ حذف جزئي (يُحدَّد أدناه) | not kept | paper |
| في حال الحذف الجزئي — يُحدَّد نطاق البيانات | not kept | paper |
| وسيلة التحقق المستخدمة | not kept | record |
| تاريخ التحقق | DataSubjectRequest.identityVerifiedAt | record |
| اسم الموظف المتحقق | not kept | record |
| ☐ لا توجد فترة احتفاظ قانونية سارية — يمكن التنفيذ فوراً | computed: erasure.answer = DUE (stored trace: DataSubjectRequest.noOpenRetentionHoldConfirmedAt) | record |
| ☐ توجد فترة احتفاظ قانونية سارية (تُفصَّل أدناه) | computed: erasure.answer = NOT_DUE or COURT_HOLD | record |
| تفاصيل فترة الاحتفاظ السارية وأساسها القانوني (إن وُجدت) | DataSubjectRequest.retentionScheduleReference; RetentionScheduleItem.retentionPeriodMonths + .legalBasis (reco | record |
| ☐ تنفيذ الحذف بالكامل | DataSubjectRequestOutcome.outcome = DONE | record |
| ☐ تنفيذ جزئي فوري + تأجيل الباقي | DataSubjectRequestOutcome.outcome = PARTLY_DONE — UNSURE which of the two | record |
| ☐ تأجيل كامل لحين انتهاء فترة الاحتفاظ | DataSubjectRequestOutcome.outcome = PARTLY_DONE — UNSURE which of the two | record |
| تاريخ التنفيذ (الفوري إن وُجد) | Customer.identityErasedAt / DisposalBatchItem.executedAt | record |
| تاريخ الاستحقاق للجزء المؤجَّل (إن وُجد) | not kept | paper |
| تاريخ الرد على مقدّم الطلب | UNSURE (no column of its own) | record |
| مسؤول حماية البيانات — الاسم | DataSubjectRequest.processedByUserId (who decided) or .closedByUserId (who closed) → UserRepository.displayNam | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | DataSubjectRequestOutcome.recordedAt or DataSubjectRequest.closedAt | record |
| الموظف المنفِّذ للحذف — الاسم | not kept | record |
| الموظف المنفِّذ للحذف — التوقيع | not kept | by hand |
| الموظف المنفِّذ للحذف — التاريخ | DisposalBatchItem.executedAt | record |

## PRIV-FRM-04 — نموذج الموافقة

Screen: the consent in the customer’s file and /consent

| field on the paper | before | now |
|---|---|---|
| الاسم الكامل | Customer.legalName / InsuredPerson.fullName | record |
| رقم الهوية الوطنية | Customer.nationalIdEnc / InsuredPerson.nationalIdEnc | record |
| رقم الوثيقة / العميل (إن وجد) | Customer.customerNumber / Policy.policyNumber | record |
| رقم الهاتف | Customer.contactPhoneEnc; insured person: MISSING | record |
| البريد الإلكتروني | Customer.contactEmailEnc; insured person: MISSING | record |
| الغرض من المعالجة | ConsentRecord.purpose + ConsentTextVersion.purposeAr/En (+ ConsentRecord.statedPurpose) | record |
| فئات البيانات المشمولة | ConsentTextVersion.dataCategoriesAr/En | record |
| الجهات التي قد تُشارَك معها البيانات (إن وُجدت) | ConsentTextVersion.sharingPartiesAr/En; ConsentRecord.insurerId → Insurer | record |
| ☐ أوافق على قيام الشركة بمعالجة بياناتي الشخصية للغرض المحدد أعلاه | ConsentRecord.granted = true, isMarketing = false | record |
| (هذا المربع منفصل تماماً عن أي موافقة تسويقية، ولا يجوز دمجهما) | fixed text of the paper | the words of the form, printed as they are |
| ☐ أوافق (اختياري ومنفصل) على تلقي عروض وتحديثات تسويقية عبر الرسائل النصية/البريد الإلكتروني | a SECOND ConsentRecord: purpose = MARKETING, isMarketing = true, granted | record |
| يحق لصاحب البيانات سحب هذه الموافقة في أي وقت … باستخدام نموذج سحب الموافقة (PRIV-FRM-05) | fixed text of the paper | the words of the form, printed as they are |
| صاحب البيانات — الاسم | Customer.legalName / InsuredPerson.fullName / Lead.fullName | record |
| صاحب البيانات — التوقيع | ConsentRecord.signedPaperDocumentId (the scan of the signed paper, optional) | by hand |
| صاحب البيانات — التاريخ | ConsentRecord.grantedAt | record |
| الموظف الملتقِط للموافقة — الاسم | ConsentRecord.capturedByUserId → displayNamesForUserIds | record |
| الموظف الملتقِط للموافقة — التوقيع | not kept | by hand |
| الموظف الملتقِط للموافقة — التاريخ | ConsentRecord.createdAt | record |

## PRIV-FRM-05 — نموذج سحب الموافقة

Screen: the same, once it is withdrawn

| field on the paper | before | now |
|---|---|---|
| الاسم الكامل | Customer.legalName / InsuredPerson.fullName | record |
| رقم الهوية الوطنية | Customer.nationalIdEnc / InsuredPerson.nationalIdEnc | record |
| رقم الوثيقة / العميل (إن وجد) | Customer.customerNumber / Policy.policyNumber | record |
| رقم الهاتف | Customer.contactPhoneEnc; insured person: MISSING | record |
| البريد الإلكتروني | Customer.contactEmailEnc; insured person: MISSING | record |
| الغرض / الموافقة الأصلية (إن عُرفت) | ConsentRecord.purpose (+ ConsentTextVersion.purposeAr) | record |
| تاريخ الموافقة الأصلية (إن عُرف) | ConsentRecord.grantedAt | record |
| نطاق السحب: ☐ سحب كامل لكل الموافقات غير التعاقدية | not kept | record |
| نطاق السحب: ☐ سحب جزئي لغرض محدد (يُذكر أدناه) | not kept | record |
| في حال السحب الجزئي — الغرض المحدد | ConsentRecord.purpose of the withdrawn row | record |
| سبب السحب (اختياري) | not kept | record |
| تاريخ استلام الطلب | DataSubjectRequest.receivedAt if it came as a request; otherwise UNSURE (SlaTimer.createdAt, workflowName cons | record |
| تاريخ تنفيذ السحب في سجل الموافقات | ConsentRecord.withdrawnAt | record |
| اسم الموظف المنفِّذ | not kept | record |
| تنبيه: سحب الموافقة التسويقية لا يؤثر على أي وثيقة تأمينية سارية أو معالجة قائمة على أساس تعاقدي. | fixed text of the paper | the words of the form, printed as they are |
| صاحب البيانات (عند التوفر) — الاسم | Customer.legalName / InsuredPerson.fullName / Lead.fullName | record |
| صاحب البيانات (عند التوفر) — التوقيع | not kept | by hand |
| صاحب البيانات (عند التوفر) — التاريخ | not kept | record |
| الموظف المستلِم — الاسم | not kept | record |
| الموظف المستلِم — التوقيع | not kept | by hand |
| الموظف المستلِم — التاريخ | not kept | record |

## PRIV-FRM-06 — نموذج تقرير الحادث

Screen: /incidents

| field on the paper | before | now |
|---|---|---|
| الاسم | not kept | record |
| الدائرة | not kept | record |
| رقم الهاتف | not kept | record |
| تاريخ ووقت الإبلاغ | IncidentReport.reportedAt | record |
| تاريخ ووقت الاكتشاف | IncidentReport.discoveredAt | record |
| تاريخ ووقت الوقوع (إن عُرف) | not kept | record |
| وصف الحادث | IncidentReport.description (+ title) | record |
| الأنظمة / البيانات المتأثرة (وتصنيفها إن عُرف) | IncidentReport.dataCategoriesAffected | record |
| عدد أصحاب البيانات المتأثرين تقريباً (إن أمكن تقديره) | IncidentReport.subjectsAffectedEstimate | record |
| وصف أي إجراء احتواء فوري (كعزل نظام أو تعطيل حساب) | IncidentContainmentAction.description (+ takenAt, actionTakenByUserId) | record |
| مستوى الخطورة الأولي المقدَّر: ☐ منخفض | IncidentReport.severity = low | record |
| مستوى الخطورة الأولي المقدَّر: ☐ متوسط | IncidentReport.severity = medium | record |
| مستوى الخطورة الأولي المقدَّر: ☐ مرتفع | IncidentReport.severity = high | record |
| ☐ تم إبلاغ مسؤول حماية البيانات | not kept | paper |
| ☐ تم إبلاغ دائرة تقنية المعلومات | not kept | paper |
| تاريخ ووقت إبلاغ مسؤول حماية البيانات | not kept | record |
| تاريخ ووقت إبلاغ تقنية المعلومات | not kept | record |
| المُبلِّغ — الاسم | not kept | record |
| المُبلِّغ — التوقيع | not kept | by hand |
| المُبلِّغ — التاريخ | IncidentReport.reportedAt | record |
| مسؤول حماية البيانات (عند الاستلام) — الاسم | not kept | record |
| مسؤول حماية البيانات (عند الاستلام) — التوقيع | not kept | by hand |
| مسؤول حماية البيانات (عند الاستلام) — التاريخ | not kept | record |

## PRIV-FRM-07 — نموذج تقييم الطرف الثالث

Screen: /vendors/[id]

| field on the paper | before | now |
|---|---|---|
| اسم الطرف الثالث | Vendor.name | record |
| نوع الخدمة المقدَّمة | Vendor.vendorType | record |
| جهة الاتصال لدى المورد | not kept | its screen |
| فئات البيانات التي سيصل إليها الطرف الثالث | not kept | its screen |
| الحجم التقريبي للبيانات | not kept | its screen |
| ☐ سيُعالِج بيانات خارج الأردن (نقل عابر للحدود) | not kept | record |
| ☐ لن يُعالِج بيانات خارج الأردن | not kept | record |
| يُشفِّر البيانات أثناء التخزين والنقل: ☐ نعم | not kept | its screen |
| يُشفِّر البيانات أثناء التخزين والنقل: ☐ لا | not kept | its screen |
| يُشفِّر البيانات أثناء التخزين والنقل: ☐ غير معروف | not kept | its screen |
| لديه جهة اتصال أمنية معيَّنة: ☐ نعم | not kept | its screen |
| لديه جهة اتصال أمنية معيَّنة: ☐ لا | not kept | its screen |
| تعرَّض لحادث أمني معروف سابقاً: ☐ نعم (يُفصَّل أدناه) | not kept | its screen |
| تعرَّض لحادث أمني معروف سابقاً: ☐ لا | not kept | its screen |
| تفاصيل أي حادث أمني سابق (إن وُجد) | not kept | its screen |
| هل يستعين بمعالجين فرعيين؟ (نعم/لا والتفاصيل) | not kept | record |
| فئة المخاطر المحددة: ☐ منخفضة | Vendor.riskTier = low | record |
| فئة المخاطر المحددة: ☐ متوسطة | Vendor.riskTier = medium | record |
| فئة المخاطر المحددة: ☐ مرتفعة | Vendor.riskTier = high | record |
| اتفاقية معالجة بيانات مطلوبة: ☐ نعم | derived, not stored (computeDataShareReadiness) | its screen |
| اتفاقية معالجة بيانات مطلوبة: ☐ لا | derived, never true today | its screen |
| التوصية / ملاحظات إضافية | not kept | its screen |
| ☐ مُعتمَد للتعامل | DataProcessingAgreement.dpoApprovedByUserId is set | record |
| ☐ مرفوض | not kept | record |
| ☐ يتطلب معلومات إضافية | not kept | record |
| صاحب العلاقة — الاسم | DataProcessingAgreement.assessedByUserId → displayNamesForUserIds | record |
| صاحب العلاقة — التوقيع | not kept | by hand |
| صاحب العلاقة — التاريخ | not kept | its screen |
| مسؤول حماية البيانات — الاسم | DataProcessingAgreement.dpoApprovedByUserId → displayNamesForUserIds | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | not kept | record |

## PRIV-FRM-08 — نموذج تقييم أثر حماية البيانات (المبسّط)

Screen: /dpia-screenings

| field on the paper | before | now |
|---|---|---|
| اسم المنتج / النظام / الحملة | DpiaScreening.subjectDescription | record |
| وصف موجز للنشاط والغرض منه | not kept | paper |
| الدائرة الراعية | not kept | paper |
| ١. بيانات سرية للغاية / حساسة (صحية، مالية تفصيلية، جنائية): ☐ نعم | DpiaScreening.qSensitiveData = true | record |
| ١. بيانات سرية للغاية / حساسة (صحية، مالية تفصيلية، جنائية): ☐ لا | DpiaScreening.qSensitiveData = false | record |
| ٢. معالجة واسعة النطاق: ☐ نعم | DpiaScreening.qLargeScaleProcessing = true | record |
| ٢. معالجة واسعة النطاق: ☐ لا | DpiaScreening.qLargeScaleProcessing = false | record |
| ٣. نقل بيانات عابر للحدود: ☐ نعم | DpiaScreening.qCrossBorderTransfer = true | record |
| ٣. نقل بيانات عابر للحدود: ☐ لا | DpiaScreening.qCrossBorderTransfer = false | record |
| ٤. تقنية جديدة أو مراقبة منهجية للأفراد: ☐ نعم | DpiaScreening.qNewTechnologyMonitoring = true | record |
| ٤. تقنية جديدة أو مراقبة منهجية للأفراد: ☐ لا | DpiaScreening.qNewTechnologyMonitoring = false | record |
| ٥. قناة رقمية جديدة للتواصل مع العملاء: ☐ نعم | DpiaScreening.qNewDigitalChannel = true | record |
| ٥. قناة رقمية جديدة للتواصل مع العملاء: ☐ لا | DpiaScreening.qNewDigitalChannel = false | record |
| في حال الإجابة بـ(نعم) على أي سؤال — يُرجى التفصيل | not kept | paper |
| ☐ مخاطر منخفضة — يُعتمَد النشاط مباشرة | DpiaScreening.outcome = AUTO_APPROVED | record |
| ☐ مخاطر مرتفعة — يتطلب تقييم أثر كامل قبل الإطلاق | DpiaScreening.outcome = ESCALATED_FULL_DPIA (+ escalatedToFullDpiaAt) | record |
| ملاحظات وشروط الاعتماد (إن وُجدت) | not kept | paper |
| مسؤول الدائرة الراعية — الاسم | not kept | record |
| مسؤول الدائرة الراعية — التوقيع | not kept | by hand |
| مسؤول الدائرة الراعية — التاريخ | not kept | record |
| مسؤول حماية البيانات — الاسم | not kept | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | DpiaScreening.dpoReviewedAt / dpoSpotCheckedAt / escalatedToFullDpiaAt | record |

## PRIV-FRM-09 — نموذج موافقة مشاركة البيانات

Screen: /data-sharing-approvals

| field on the paper | before | now |
|---|---|---|
| الجهة المستقبِلة للبيانات | DataSharingApproval.vendorId → Vendor.name (optional) | record |
| الغرض من المشاركة | DataSharingApproval.description | record |
| فئات البيانات المطلوب مشاركتها | MISSING as its own field (inside description); DataSharingApproval.classification is the only structured fact | its screen |
| ☐ الجهة المستقبِلة داخل الأردن | not kept | record |
| ☐ الجهة المستقبِلة خارج الأردن (نقل عابر للحدود) | not kept | record |
| ☐ ضرورة تعاقدية | not kept | record |
| ☐ موافقة صريحة من صاحب البيانات | not kept | record |
| ☐ التزام قانوني | not kept | record |
| في حال الاعتماد على الموافقة — تاريخ الحصول عليها ورقم القيد في سجل الموافقات | not kept | its screen |
| ☐ بوابة آمنة | DataSharingApproval.channel = VENDOR_SECURE_PORTAL / CBJ_REGULATORY_PORTAL | record |
| ☐ بريد إلكتروني مشفّر | DataSharingApproval.channel = ENCRYPTED_EMAIL | record |
| ☐ SFTP | DataSharingApproval.channel = SECURE_SFTP | record |
| ☐ أخرى (تُذكر أدناه) | DataSharingApproval.channel = IN_PERSON_ENCRYPTED_MEDIA / UNENCRYPTED_EMAIL / POSTAL_MAIL / OTHER_UNSECURED | record |
| تفاصيل القناة (إن كانت "أخرى") | not kept | record |
| ☐ مُعتمَد | decidedAt set AND approvedByUserId set | record |
| ☐ مرفوض | decidedAt set AND approvedByUserId null | record |
| ☐ يتطلب معلومات إضافية | not kept | record |
| ملاحظات | not kept | its screen |
| مقدّم الطلب — الاسم | DataSharingApproval.requestedByUserId → displayNamesForUserIds | record |
| مقدّم الطلب — التوقيع | not kept | by hand |
| مقدّم الطلب — التاريخ | DataSharingApproval.createdAt | record |
| مسؤول حماية البيانات — الاسم | DataSharingApproval.approvedByUserId → displayNamesForUserIds; on a refusal MISSING | record |
| مسؤول حماية البيانات — التوقيع | not kept | by hand |
| مسؤول حماية البيانات — التاريخ | DataSharingApproval.decidedAt | record |

## PRIV-FRM-10 — شهادة إتلاف البيانات

Screen: /retention-disposal

| field on the paper | before | now |
|---|---|---|
| فئة السجلات المُتلَفة | DisposalBatch.retentionScheduleItemId → RetentionScheduleItem.recordCategory | record |
| الكمية التقريبية (عدد الملفات / السجلات) | count of DisposalBatchItem with executedAt set (+ executedSummary counts) | record |
| تصنيف البيانات | not kept | its screen |
| رقم القيد في سجل الاحتفاظ بالبيانات | not kept | its screen |
| ☐ تمزيق ورقي | DisposalBatch.method = certified_shredding | record |
| ☐ مسح إلكتروني آمن | DisposalBatch.method = certified_secure_wipe_nist_800_88; UNSURE for identity_erased_in_system | record |
| ☐ إتلاف مادي للوسيط | DisposalBatch.method = physical_destruction | record |
| ☐ أخرى (تُذكر أدناه) | UNSURE: DisposalBatch.method = identity_erased_in_system | record |
| تفاصيل إضافية عن الطريقة (إن لزم) | not kept | its screen |
| تاريخ الإتلاف | DisposalBatch.executedAt | record |
| موقع الإتلاف | not kept | its screen |
| الجهة المنفِّذة (داخلية أو اسم المورد الخارجي) | not kept | its screen |
| نُقِرّ نحن الموقّعون أدناه بأن الدفعة الموصوفة أعلاه قد أُتلِفت بأمان … وأنه يتعذر استرجاع أو إعادة بناء البيانات المُتلَفة. | fixed text of the paper; nobody declares it in the system = MISSING | the words of the form, printed as they are |
| الموظف / المورد المنفِّذ — الاسم | not kept | record |
| الموظف / المورد المنفِّذ — التوقيع | not kept | by hand |
| الموظف / المورد المنفِّذ — التاريخ | DisposalBatch.executedAt | record |
| مدير الدائرة (مُصادِق) — الاسم | DisposalBatch.managerApprovedByUserId (view: managerApprovedByName) | record |
| مدير الدائرة (مُصادِق) — التوقيع | not kept | by hand |
| مدير الدائرة (مُصادِق) — التاريخ | DisposalBatch.managerApprovedAt | record |
| مسؤول حماية البيانات (اعتماد نهائي) — الاسم | DisposalBatch.dpoApprovedByUserId (view: dpoApprovedByName) | record |
| مسؤول حماية البيانات (اعتماد نهائي) — التوقيع | not kept | by hand |
| مسؤول حماية البيانات (اعتماد نهائي) — التاريخ | DisposalBatch.dpoApprovedAt | record |
