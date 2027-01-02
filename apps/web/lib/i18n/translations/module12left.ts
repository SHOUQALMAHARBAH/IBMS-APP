// MODULE 12 — what was left from modules 15 and 3 (owner decisions 235 and 234): the screening
// warning shown BEFORE an operation with its written reason, a risk level nobody assessed, the
// automatic rating's three stored reasons in Arabic, the KYC queue's two acts in a side panel,
// a rejected file's way back, and the reason a company has no beneficial owner.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER and is listed for the owner to read
// and change in `docs/module-12-leftovers-arabic.md`. No quoted legal text is in this file.
export const MODULE12_LEFT = {
  AR: {
    m12lRefKycCompanyNeedsOwner:
      'لا يُعتمَد ملف هذا العميل: لم يُسجَّل له مالك مستفيد، ولم يُكتَب سبب عدم وجوده. سجِّل مالكاً أو اكتب السبب في ملف العميل أولاً.',
    m12lRefCustomerHasOwner:
      'لهذا العميل مالك مستفيد مسجَّل، فلا يُكتَب سبب لعدم وجوده.',
    m12lOpWarnHeading: 'فحص هذا العميل غير صالح',
    m12lOpWarnIntro:
      'قبل أن تكمل: فحص العقوبات لهذا العميل ليس صالحاً، للأسباب الآتية.',
    m12lOpWarnNotBlocked:
      'هذا تحذير لا يمنع العملية. اكتب سبب الإكمال ثم أكمل، ويُسجَّل السبب مع التحذير.',
    m12lOpWarnReasonLabel: 'سبب الإكمال مع هذا التحذير',
    m12lOpWarnReasonHint: 'عشرة أحرف على الأقل.',
    m12lOpWarnContinue: 'أكمل العملية',
    m12lWarnReason: 'السبب المكتوب: {السبب}',
    m12lWarnNoReason: 'لم يُكتَب سبب.',
    m12lListVersion: '{القائمة}، نسخة {التاريخ}',
    m12lListVersionLocal: 'القوائم الآلية، آخر مزامنة {التاريخ}',
    m12lListVersionSeparator: '، و',
    m12lRiskLevelUndetermined: 'غير محدَّدة',
    m12lRiskNoCheckRan:
      'لم يُجرَ فحص فعلي: الفحص لم يتمكّن من مراجعة أيّ قائمة. تبقى الدرجة غير محدَّدة حتى يُجرى فحص فعلي أو يقرّره مراجِع.',
    m12lRiskAutoHit:
      'تلقائي: أظهر الفحص تطابقاً واحداً على الأقل يحتاج إلى مراجعة.',
    m12lRiskAutoClear: 'تلقائي: لم يُظهر الفحص أيّ تطابق.',
    m12lRiskAutoNotScreenable:
      'تلقائي: لم يتمكّن الفحص من مراجعة أيّ قائمة، فلم تُقيَّم الدرجة.',
    m12lHomeWorkAmlAssessmentDue:
      'تقرير تقييم المخاطر السنوي مستحقّ أو يقترب موعده',
    m12lHomeActAmlAssessmentDue: 'سجّل تقرير التقييم',
    m12lKycRejectionsHeading: 'سجلّ رفض ملف «اعرف عميلك»',
    m12lKycRejectedLine: 'رفضه {الاسم} في {التاريخ}.',
    m12lKycRejectedLineNoName: 'رُفض في {التاريخ}، ولم يُسجَّل من رفضه.',
    m12lKycRejectedLineNothing: 'رُفض هذا الملف، ولم يُسجَّل من رفضه ولا متى.',
    m12lKycRejectedReason: 'سبب الرفض: {السبب}',
    m12lKycRejectedNoReason: 'لم يُسجَّل سبب الرفض.',
    m12lKycResendHint:
      'صحّح بيانات الملف أولاً، ثم أعد إرساله إلى الامتثال. يبقى الرفض وسببه في السجلّ.',
    m12lKycResend: 'أعد إرسال الملف بعد تصحيحه',
    m12lKycResendOnlyResponsible:
      'يصحّح الملفَ ويعيد إرسالَه الموظفُ المسؤول عن العميل.',
    m12lNoOwnerNeeded:
      'لا مالك مسجَّل لهذا العميل. لا يُعتمَد ملف «اعرف عميلك» حتى يُسجَّل مالك، أو يُكتَب سبب عدم وجوده.',
    m12lNoOwnerReasonButton: 'اكتب سبب عدم وجود مالك',
    m12lNoOwnerReasonLabel: 'سبب عدم وجود مالك مسجَّل',
    m12lNoOwnerReasonOnRecord: 'سبب عدم وجود مالك مسجَّل: {السبب}',
    m12lNoOwnerReasonBy: 'كتبه {الاسم} في {التاريخ}.',
    m12lNoOwnerReasonByNoName: 'كُتب في {التاريخ}.',
    m12lNoOwnerReasonSaveError: 'لم يُحفَظ السبب. جرّب مرة أخرى.',
    m12lCbContactHeading: 'جهة شكاوى البنك المركزي',
    m12lCbContactEmpty: 'لم تُكتَب بعد، فلا يُطبَع في آلية الشكاوى شيء عن طريق الوصول إلى البنك المركزي.',
    m12lCbContactSourceLine: 'المصدر: {المصدر}، بتاريخ {التاريخ}.',
    m12lCbContactWrite: 'اكتب جهة شكاوى البنك المركزي',
    m12lCbContactEdit: 'عدّل جهة شكاوى البنك المركزي',
    m12lCbContactHint: 'يُطبَع هذا النص كما تكتبه في آلية الشكاوى لكل المكاتب. اتركه فارغاً فلا يُطبَع شيء. وما كُتب قبله يبقى محفوظاً.',
    m12lCbContactText: 'النص الذي يُطبَع للعميل',
    m12lCbContactSource: 'المصدر',
    m12lCbContactSourceDate: 'تاريخ المصدر',
    m12lCbContactSave: 'احفظ جهة الشكاوى',
    m12lCbContactSaved: 'حُفظت جهة شكاوى البنك المركزي.',
    m12lCbContactHistory: 'ما كُتب من قبل',
    m12lCbContactHistoryLine: '{النص} — المصدر: {المصدر}. كتبه {الاسم} بتاريخ {التاريخ}.',
    m12lCbContactNothingPrinted: 'لا شيء يُطبَع',
    m12lCbContactLoadError: 'تعذّر تحميل جهة شكاوى البنك المركزي. حدّث الصفحة وحاول مرة أخرى.',
    m12lCbContactSaveError: 'لم تُحفَظ جهة الشكاوى. حاول مرة أخرى.',
    // m12l-ar-end
  },
  EN: {
    m12lRefKycCompanyNeedsOwner:
      "This customer's file cannot be approved: no beneficial owner is recorded and no reason says why there is none. Record an owner, or write the reason, on the customer's file first.",
    m12lRefCustomerHasOwner:
      'This customer has a recorded beneficial owner, so there is no absence to explain.',
    m12lOpWarnHeading: "This customer's screening is not valid",
    m12lOpWarnIntro:
      "Before you go on: this customer's sanctions screening is not valid, for the following reasons.",
    m12lOpWarnNotBlocked:
      'This is a warning and does not stop the operation. Write why you are going on, then go on; the reason is recorded with the warning.',
    m12lOpWarnReasonLabel: 'Reason for going on despite this warning',
    m12lOpWarnReasonHint: 'At least ten characters.',
    m12lOpWarnContinue: 'Go on with the operation',
    m12lWarnReason: 'Written reason: {السبب}',
    m12lWarnNoReason: 'No reason was written.',
    m12lListVersion: '{القائمة}, generation of {التاريخ}',
    m12lListVersionLocal: 'Automatic lists, last synchronised {التاريخ}',
    m12lListVersionSeparator: ', and ',
    m12lRiskLevelUndetermined: 'Not determined',
    m12lRiskNoCheckRan:
      'No real check ran: the screening could consult no list. The level stays undetermined until a real check runs or a reviewer decides.',
    m12lRiskAutoHit:
      'Automatic: the screening returned at least one match that needs review.',
    m12lRiskAutoClear: 'Automatic: the screening returned no match.',
    m12lRiskAutoNotScreenable:
      'Automatic: the screening could consult no list, so the level was not assessed.',
    m12lHomeWorkAmlAssessmentDue:
      'The yearly risk assessment report is due or nearly due',
    m12lHomeActAmlAssessmentDue: 'Record the assessment report',
    m12lKycRejectionsHeading: 'Refusals of the KYC file',
    m12lKycRejectedLine: 'Refused by {الاسم} on {التاريخ}.',
    m12lKycRejectedLineNoName:
      'Refused on {التاريخ}; who refused it was not recorded.',
    m12lKycRejectedLineNothing:
      'This file was refused; who refused it and when were not recorded.',
    m12lKycRejectedReason: 'Reason for refusal: {السبب}',
    m12lKycRejectedNoReason: 'No reason for the refusal was recorded.',
    m12lKycResendHint:
      'Correct the file first, then send it to compliance again. The refusal and its reason stay on record.',
    m12lKycResend: 'Send the corrected file again',
    m12lKycResendOnlyResponsible:
      'The employee responsible for the customer corrects the file and sends it again.',
    m12lNoOwnerNeeded:
      'No owner is recorded for this customer. The KYC file is not approved until an owner is recorded, or the reason there is none is written.',
    m12lNoOwnerReasonButton: 'Write why there is no owner',
    m12lNoOwnerReasonLabel: 'Why no owner is recorded',
    m12lNoOwnerReasonOnRecord: 'Why no owner is recorded: {السبب}',
    m12lNoOwnerReasonBy: 'Written by {الاسم} on {التاريخ}.',
    m12lNoOwnerReasonByNoName: 'Written on {التاريخ}.',
    m12lNoOwnerReasonSaveError: 'The reason was not saved. Try again.',
    m12lCbContactHeading: "The Central Bank's complaints contact",
    m12lCbContactEmpty: 'Not written yet, so the complaints procedure prints nothing about how to reach the Central Bank.',
    m12lCbContactSourceLine: 'Source: {المصدر}, dated {التاريخ}.',
    m12lCbContactWrite: "Write the Central Bank's complaints contact",
    m12lCbContactEdit: "Edit the Central Bank's complaints contact",
    m12lCbContactHint: 'This text is printed as you write it on the complaints procedure of every office. Leave it empty and nothing is printed. What was written before is kept.',
    m12lCbContactText: 'The text printed for the customer',
    m12lCbContactSource: 'Source',
    m12lCbContactSourceDate: 'Date of the source',
    m12lCbContactSave: 'Save the contact',
    m12lCbContactSaved: "The Central Bank's complaints contact was saved.",
    m12lCbContactHistory: 'Written before',
    m12lCbContactHistoryLine: '{النص} — source: {المصدر}. Written by {الاسم} on {التاريخ}.',
    m12lCbContactNothingPrinted: 'Nothing is printed',
    m12lCbContactLoadError: "Could not load the Central Bank's complaints contact. Refresh and try again.",
    m12lCbContactSaveError: 'The contact was not saved. Try again.',
    // m12l-en-end
  },
} as const;
