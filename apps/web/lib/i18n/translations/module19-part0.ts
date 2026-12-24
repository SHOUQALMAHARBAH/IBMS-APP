// MODULE 19, PART 0 — the corrections to module 6 and owner decision 221's three answers: what a
// send carried, the correction of a mistyped receipt date or company answer, and the office's two
// new settings.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (decisions 180/1 and 191) and is
// registered in `docs/arabic-written-by-engineer.md` §٥٧ for the owner to read and change. The
// four refusal sentences are in the errors file, keyed by their codes.
export const MODULE19_PART0 = {
  AR: {
    m19DtWhatLeft: 'ما أُرسل',
    m19DtBoxes: 'الخانات المرسَلة ({العدد}): {الخانات}',

    m19AppFirstRecorded: 'سُجّل أولاً {التاريخ}، ثم صُحِّح.',
    m19AppCorrectDate: 'تصحيح تاريخ الاستلام',
    m19AppCorrectedDate: 'تاريخ الاستلام الصحيح',
    m19AppReason: 'سبب التصحيح',
    m19AppReasonHint: 'عشرة أحرف على الأقل. القيمة السابقة تبقى في السجل.',
    m19AppSave: 'حفظ التصحيح',
    m19AppCorrections: 'سجلّ التصحيحات',
    m19AppCorrectionDate:
      'صُحِّح تاريخ الاستلام من {السابق} إلى {الجديد} — {الاسم}، {الوقت}. السبب: {السبب}',
    m19AppCorrectionWithdrawn:
      'سُحب ردّ الشركة — {الاسم}، {الوقت}. السبب: {السبب}',
    m19AppResponses: 'ردود الشركة',
    m19AppResponseLine: '{النوع} — {التاريخ}',
    m19AppResponseWithdrawn: 'مسحوب',
    m19AppWithdraw: 'سحب الردّ',
    m19AppWithdrawHint:
      'يبقى الردّ في السجل مشطوباً، وتُحسب حالة الطلب بدونه. سجّل بعد ذلك ردّ الشركة الصحيح إن وُجد.',
    m19AppCorrectionError: 'تعذّر حفظ التصحيح.',

    m19SetTitle: 'ورق العميل ومذكرات التغطية',
    m19SetCommission: 'إظهار نسبة عمولة المكتب على ورق العميل',
    m19SetCommissionHint: 'يغيّر ما يُطبَع فقط، ولا يغيّر حساب العمولة.',
    m19SetHours: 'التنبيه قبل انتهاء مذكرة التغطية (بالساعات، من 1 إلى 720)',
    m19SetSaved: 'حُفظ الإعداد.',
    m19SetError: 'تعذّر حفظ الإعداد.',
  },
  EN: {
    m19DtWhatLeft: 'What was sent',
    m19DtBoxes: 'Boxes sent ({العدد}): {الخانات}',

    m19AppFirstRecorded: 'First recorded as {التاريخ}, then corrected.',
    m19AppCorrectDate: 'Correct the receipt date',
    m19AppCorrectedDate: 'The correct receipt date',
    m19AppReason: 'Reason for the correction',
    m19AppReasonHint:
      'At least ten characters. The earlier value stays on the record.',
    m19AppSave: 'Save the correction',
    m19AppCorrections: 'Corrections',
    m19AppCorrectionDate:
      'Receipt date corrected from {السابق} to {الجديد} — {الاسم}, {الوقت}. Reason: {السبب}',
    m19AppCorrectionWithdrawn:
      "The company's answer was withdrawn — {الاسم}, {الوقت}. Reason: {السبب}",
    m19AppResponses: "The company's answers",
    m19AppResponseLine: '{النوع} — {التاريخ}',
    m19AppResponseWithdrawn: 'Withdrawn',
    m19AppWithdraw: 'Withdraw the answer',
    m19AppWithdrawHint:
      "The answer stays on the record, struck, and the application's standing is derived without it. Then record the company's correct answer, if there is one.",
    m19AppCorrectionError: 'The correction could not be saved.',

    m19SetTitle: "The customer's paper and cover notes",
    m19SetCommission: "Show the office's commission rate on the customer's paper",
    m19SetCommissionHint:
      'It changes only what is printed, never how the commission is calculated.',
    m19SetHours: 'Alert before a cover note ends (hours, 1 to 720)',
    m19SetSaved: 'Setting saved.',
    m19SetError: 'The setting could not be saved.',
  },
} as const;
