/**
 * MODULE 4 — mandates, the customer's own page, and what was left from module 3 (owner decision 234).
 *
 * Written by the engineer under decisions 180 and 191, registered in
 * `docs/arabic-written-by-engineer.md`. ⛔ No sentence here calls a mandate «حصري» or «وحيد».
 */
export const MODULE4 = {
  AR: {
    m4DisabilityRecorded: 'لديه إعاقة',
    m4DisabilityKinds: 'نوع الإعاقة، واحد أو أكثر',
    m4CorrectionRequest: 'طلب التصحيح الذي يردّ عليه هذا التعديل',
    m4CorrectionRequestHint: 'طلب التصحيح لا يُغلَق قبل تسجيل تعديل مرتبط به.',
    m4CorrectionRequestNo: 'ليس رداً على طلب',
    m4CorrectionRequestRow: 'طلب وارد في {date} ({status})',
    m4CorrectionRequestsNone: 'لا يوجد طلب تصحيح مفتوح لهذا العميل.',
    m4CorrectionRequestsFailed: 'لم تُحمَّل طلبات التصحيح. يمكنك الحفظ بلا ربط، أو أعد تحميل الصفحة.',
    m4Mandates: 'التفويضات',
    slaProcMandateLinkExpiry: 'بقاء رابط التفويض مفتوحاً للعميل',
    docCategorySignedMandate: 'تفويض موقّع من العميل',
    // AR-END
  },
  EN: {
    m4DisabilityRecorded: 'Has a disability',
    m4DisabilityKinds: 'Kind of disability, one or more',
    m4CorrectionRequest: 'The correction request this answers',
    m4CorrectionRequestHint: 'A correction request cannot be closed before a correction is recorded against it.',
    m4CorrectionRequestNo: 'Not an answer to a request',
    m4CorrectionRequestRow: 'Request received on {date} ({status})',
    m4CorrectionRequestsNone: 'This customer has no open correction request.',
    m4CorrectionRequestsFailed: 'The correction requests did not load. You may save without linking one, or reload the page.',
    m4Mandates: 'Mandates',
    slaProcMandateLinkExpiry: 'How long the customer\'s mandate link stays open',
    docCategorySignedMandate: 'Mandate signed by the customer',
    // EN-END
  },
} as const;
