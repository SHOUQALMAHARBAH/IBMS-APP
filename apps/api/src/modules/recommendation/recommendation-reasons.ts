/**
 * 🔴 OWNER DECISION 167 RULING 12 — «مبرّرات التوصية الستة: قائمة جاهزة لكل عامل وملاحظة اختيارية».
 *
 * A READY LIST FOR EACH FACTOR, and an optional note. Message 74 row 7k.
 *
 * ## WHAT THIS REPLACES, AND WHAT IT DOES NOT
 *
 * The six factors were six required free-text boxes, three characters minimum each. Ruling 12
 * does not remove the obligation to address all six — `normalizeRecommendationRationale` still
 * refuses a draft that leaves one unanswered, which is Part 3.3's «never price alone» control —
 * it changes HOW each is answered: a reason picked from a list, plus a note where the reason
 * alone does not carry it.
 *
 * ⛔ AND THE SUMMARY `rationale` IS UNTOUCHED. Ruling 12 names the six FACTORS; the written
 * summary a client reads is a different field and nobody ruled on it.
 *
 * ## ⚠️ WHY THESE WORDS LIVE HERE AND NOT IN THE WEB DICTIONARY
 *
 * Because the api renders them too. `recommendation-report.template.ts` already holds
 * `FACTOR_LABELS` with its own `en`/`ar` pair per factor, for the document a client is SENT —
 * so the api is already a home for this screen's bilingual words, and putting the reasons in the
 * web dictionary would make the document and the screen two homes for one sentence. ⟶ One home
 * here, served to the screen by `GET /recommendations/rationale-reasons`.
 *
 * ## ⚠️ AND A LIST IN CODE RATHER THAN A REFERENCE TABLE, WHICH IS A JUDGEMENT WITH A REASON
 *
 * The eleven provider tables exist because their values MOVE — a bank merges, a currency is
 * withdrawn, a legal form is retired by a law. These do not: «the cover is wider than the
 * alternatives» is a reason a broker gives, not a register anybody maintains. The same argument
 * `isic-sections.ts` makes for the ISIC sections, and the same one row 7a records.
 *
 * ⛔ AND NO ROW CITES AN ARTICLE. Nothing in `docs/legal/` enumerates why a broker prefers one
 * quotation to another (measured 2026-12-16, the reading rows 7g and 7h made); these are the
 * office's own professional reasons, and an invented citation would be the over-claim message 73
 * recorded on the durations screen.
 *
 * The Arabic is the engineer's under decision 195 ruling 5 and is registered in
 * `docs/arabic-written-by-engineer.md` §٤٥.
 */

export interface RationaleReason {
  /** Stable across a rewording of either language — it is what is STORED. */
  code: string;
  en: string;
  ar: string;
}

/**
 * ⚠️ EVERY FACTOR CARRIES A «SOMETHING ELSE» ROW, AND IT IS NOT A PLACEHOLDER.
 *
 * `reference-tables.spec.ts` forbids an `OTHER` row in a provider vocabulary, and the argument
 * there is that a placeholder is always available and always wrong — an administrator who cannot
 * find their bank picks OTHER and the record then says nothing. **That argument does not reach
 * here**, because this list is not a register of things that exist: it is a list of REASONS, and
 * a broker's reason genuinely may not be on it. ⟶ `OTHER` is paired with the NOTE, which is
 * where the real reason goes — so the record says something either way.
 */
export const RATIONALE_REASONS: Record<string, readonly RationaleReason[]> = {
  coverage: [
    {
      code: 'WIDER_COVER',
      en: 'Wider cover than the alternatives',
      ar: 'التغطية أوسع من البدائل المعروضة',
    },
    {
      code: 'MATCHES_SURVEY',
      en: 'Matches what the risk survey found',
      ar: 'تطابق ما أظهره مسح المخاطر',
    },
    {
      code: 'FEWER_EXCLUSIONS',
      en: 'Fewer exclusions on the cover the customer needs',
      ar: 'استثناءات أقل على ما يحتاجه العميل فعلاً',
    },
    {
      code: 'EXTENSIONS_INCLUDED',
      en: 'Needed extensions are included rather than priced separately',
      ar: 'الملاحق المطلوبة مشمولة لا مسعَّرة على حدة',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
  price: [
    {
      code: 'LOWEST_COMPARABLE',
      en: 'Lowest premium among comparable offers',
      ar: 'أقل قسط بين العروض المتكافئة',
    },
    {
      code: 'BEST_VALUE_NOT_LOWEST',
      en: 'Not the lowest, and the best value for the cover given',
      ar: 'ليس الأقل، وهو الأجدى مقابل التغطية المعطاة',
    },
    {
      code: 'WITHIN_BUDGET',
      en: 'Within the budget the customer stated',
      ar: 'ضمن الميزانية التي ذكرها العميل',
    },
    {
      code: 'PAYMENT_TERMS',
      en: 'Payment terms suit the customer',
      ar: 'شروط السداد تناسب العميل',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
  financialStrength: [
    {
      code: 'RATED_STRONGEST',
      en: 'The strongest published rating among the offers',
      ar: 'أقوى تصنيف منشور بين العروض',
    },
    {
      code: 'RATED_ADEQUATE',
      en: 'Rated adequately for a risk of this size',
      ar: 'تصنيفها كافٍ لخطر بهذا الحجم',
    },
    {
      code: 'NO_RATING_LOCAL_STANDING',
      en: 'No published rating; judged on its standing in the local market',
      ar: 'لا تصنيف منشور، والحكم على مركزها في السوق المحلي',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
  claimsService: [
    {
      code: 'SETTLES_PROMPTLY',
      en: 'Settles promptly on our own past claims',
      ar: 'تسوّي بسرعة بحسب مطالباتنا السابقة معها',
    },
    {
      code: 'LOCAL_ADJUSTERS',
      en: 'Local adjusters for this class of risk',
      ar: 'خبراء كشف محليون لهذا النوع من الخطر',
    },
    {
      code: 'DEDICATED_CONTACT',
      en: 'A named claims contact for this office',
      ar: 'جهة اتصال مخصَّصة لمطالبات هذا المكتب',
    },
    {
      code: 'NO_HISTORY_YET',
      en: 'No claims history with this company yet',
      ar: 'لا سجلّ مطالبات مع هذه الشركة بعد',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
  deductible: [
    {
      code: 'LOWEST_OFFERED',
      en: 'The lowest deductible offered',
      ar: 'أقل تحمُّل معروض',
    },
    {
      code: 'TRADED_FOR_PREMIUM',
      en: 'Higher deductible, traded knowingly for a lower premium',
      ar: 'تحمُّل أعلى مقابل قسط أقل، باختيار معلوم',
    },
    {
      code: 'MATCHES_CAPACITY',
      en: 'Matches what the customer can carry',
      ar: 'يوافق ما يستطيع العميل تحمُّله',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
  policyConditions: [
    {
      code: 'FEWER_WARRANTIES',
      en: 'Fewer warranties the customer would have to keep',
      ar: 'ضمانات أقل يلتزم العميل بالمحافظة عليها',
    },
    {
      code: 'REPORTING_WORKABLE',
      en: 'Notification and reporting conditions the customer can meet',
      ar: 'شروط الإبلاغ والتبليغ في متناول العميل',
    },
    {
      code: 'NO_ONEROUS_CLAUSE',
      en: 'No clause that would be onerous for this customer',
      ar: 'لا شرط مُرهِق على هذا العميل بعينه',
    },
    {
      code: 'OTHER',
      en: 'Another reason — see the note',
      ar: 'سبب آخر — انظر الملاحظة',
    },
  ],
};

/** The codes one factor accepts. */
export function reasonCodesFor(factor: string): readonly string[] {
  return (RATIONALE_REASONS[factor] ?? []).map((r) => r.code);
}

/** The reason row behind a stored code, or `undefined` if the list no longer carries it. */
export function reasonFor(
  factor: string,
  code: string,
): RationaleReason | undefined {
  return RATIONALE_REASONS[factor]?.find((r) => r.code === code);
}
