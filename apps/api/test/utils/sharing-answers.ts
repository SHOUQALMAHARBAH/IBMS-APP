/** The boxes a person fills of PRIV-FRM-09 as every office is given it. */
export const sharingAnswers = (over: Record<string, string> = {}) =>
  Object.entries({
    f002: 'مكتب تسوية الخسائر (وهمي)',
    f003: 'تقدير خسارة مطالبة حريق',
    f004: 'تقرير الحادث وصوره',
    f005: 'الجهة المستقبِلة داخل الأردن',
    f007: 'ضرورة تعاقدية',
    ...over,
  }).map(([key, value]) => ({ key, value }));

/** The register names the recipient where the recipient is one of its parties. */
export const sharingAnswersToVendor = (over: Record<string, string> = {}) =>
  sharingAnswers(over).filter(({ key }) => key !== 'f002');
