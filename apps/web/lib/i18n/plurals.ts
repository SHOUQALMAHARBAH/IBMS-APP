import type { Language } from './translations';
import { formatNumber, LOCALE_BY_LANGUAGE } from './format';

// Plural-aware copy.
//
// `translate()` resolves a key to ONE string. That is correct for every
// string whose wording does not change with a number, which is almost all of
// them — and wrong for the handful that do. Those were written as
// `count === 1 ? '' : 's'` in the component, a shape that cannot express
// Arabic at all: `Intl.PluralRules('ar')` selects between SIX categories
// (zero / one / two / few / many / other), where English selects between two.
// Hard-coding a ternary is not a shortcut for Arabic, it is a wrong answer
// for four of its six cases.
//
// So plural copy lives here, in its own namespace with its own key union,
// rather than inside the flat `TranslationKey` dictionary:
//
//   - a dictionary value is a `string`; a plural value is an object of forms.
//     Widening `translations` to `string | PluralForms` would make every
//     existing `t()` call site's return type a union, and would break the
//     merged-dictionary tests that assume `Record<string, string>`.
//   - `PluralKey` and `TranslationKey` stay separate unions, so `t()` cannot
//     silently resolve a plural key to "[object Object]" and `tPlural()`
//     cannot be handed a key that has no forms. Both are compile errors.
//
// The category comes from the platform, never from hand-rolled arithmetic:
// CLDR's rules are data, they differ per locale, and they change. Asking
// `Intl` is the only way to stay correct without shipping our own copy of
// that data.

export type PluralCategory =
  | 'zero'
  | 'one'
  | 'two'
  | 'few'
  | 'many'
  | 'other';

/** `other` is mandatory because CLDR guarantees it for every locale and every
 *  count — it is the fallback the resolver can always reach. Every other
 *  category is optional: English genuinely only needs `one`/`other`, and an
 *  Arabic string whose wording happens not to change between `many` and
 *  `other` should not be forced to repeat itself. */
export type PluralForms = { other: string } & Partial<
  Record<Exclude<PluralCategory, 'other'>, string>
>;

type PluralDictionary = Record<string, PluralForms>;

// Arabic noun-after-number agreement, which is what these forms encode:
//   0            لا + plural        (zero)
//   1            the bare noun      (one)
//   2            the dual           (two)
//   3-10         the broken plural  (few)
//   11-99        singular accusative(many)
//   100+         the bare singular  (other)
// English needs only `one` and `other`; anything else would be noise.

const AR: PluralDictionary = {
  /* Module 17 — how many customers an automatic statement would go to. Register §٧٥. */
  m17ScAgreed: {
    zero: 'لم يوافق أيّ عميل على البريد الإلكتروني بعد.',
    one: 'وافق عميل واحد على البريد الإلكتروني.',
    two: 'وافق عميلان على البريد الإلكتروني.',
    few: 'وافق {count} عملاء على البريد الإلكتروني.',
    many: 'وافق {count} عميلاً على البريد الإلكتروني.',
    other: 'وافق {count} عميل على البريد الإلكتروني.',
  },
  brDetectLines: {
    zero: 'لا توجد أسطر',
    one: 'سطر واحد',
    two: 'سطران',
    few: '{count} أسطر',
    many: '{count} سطراً',
    other: '{count} سطر',
  },
  brDetectExceptions: {
    zero: 'لم تُثَر أي استثناءات',
    one: 'أُثير استثناء واحد',
    two: 'أُثير استثناءان',
    few: 'أُثيرت {count} استثناءات',
    many: 'أُثير {count} استثناءً',
    other: 'أُثير {count} استثناء',
  },
  /*
   * OWNER ANSWER 4 — the ring caption on `/dashboards/claims`, by her example
   * «١٤ مطالبة مفتوحة من ٦٦».
   *
   * `other` is her own run with the two numerals replaced by placeholders, so `many`
   * (11–99, where her own example falls) renders exactly what she wrote. `few` takes
   * «مطالبات مفتوحة» from `execOpenClaims` verbatim — a contiguous shipping run, a slice
   * rather than a construction.
   *
   * `zero`, `one` and `two` ARE STILL ABSENT and fall back to `other`, and the reason has
   * CHANGED — corrected 2026-11-25 rather than deleted, because the sentence it used to give
   * is no longer true and that is worth reading.
   *
   * It said «مطالبتان» ships nowhere and constructing a dual is refused morphology. 🔴 OWNER
   * DECISION 163 RULING 3 AUTHORISED EXACTLY THAT DUAL — «مطالبة واحدة / مطالبتان / N
   * مطالبات» — so «مطالبتان» ships in this file now, in `claimsQueueCount` above.
   *
   * ⟶ What is still owed here is NOT the noun. This caption is «{count} مطالبة مفتوحة من
   *   {total}», so its dual needs «مطالبتان مفتوحتان» — a dual ADJECTIVE, which her ruling
   *   does not give and which composing would invent. ⛔ So the three forms stay absent and
   *   stay in `docs/design-pass-register.md`: a ruling on a noun is not a ruling on what
   *   agrees with it.
   */
  dclmOpenClaimsOfTotal: {
    few: '{count} مطالبات مفتوحة من {total}',
    many: '{count} مطالبة مفتوحة من {total}',
    other: '{count} مطالبة مفتوحة من {total}',
  },
  /*
   * 🔴 OWNER DECISION 163 RULING 3 — «الإدارة أذنت بالتصريف», and these two nouns are what she
   * ruled: «مطالبة واحدة / مطالبتان / N مطالبات» and «مؤمِّن واحد / مؤمِّنان / N مؤمِّنين».
   *
   * The screens read «6 مطالبة» (`/claims`) and «2 مؤمِّن» / «4 مؤمِّن» (`/rfqs`,
   * `/opportunities/[id]`) — flat dictionary keys with no forms at all, which is the shape this
   * file's own header calls «a wrong answer for four of its six cases».
   *
   * ⚠️ AND `few`, `many` AND `other` ALL TAKE HER PLURAL, WHICH DEPARTS FROM EVERY OTHER ENTRY
   * HERE. The house pattern puts the accusative singular in `many` (11–99: «{count} مطالبةً»),
   * and her ruling says «مع 3–10 وما فوق» — the broken plural from three upward, which is 11–99
   * and 100+ as well. ⛔ Her words win over the pattern; the pattern is not a rule she made.
   *
   * ⚠️ `zero` IS ABSENT IN BOTH AND FALLS BACK TO `other`, which she did not rule. `/claims`
   * cannot reach it (the empty branch renders a sentence instead of a count) and an RFQ with no
   * shortlist renders «0 مؤمِّنين», which is the genitive plural Arabic takes after zero anyway.
   */
  claimsQueueCount: {
    one: 'مطالبة واحدة',
    two: 'مطالبتان',
    few: '{count} مطالبات',
    many: '{count} مطالبات',
    other: '{count} مطالبات',
  },
  rfqInsurerCount: {
    one: 'مؤمِّن واحد',
    two: 'مؤمِّنان',
    few: '{count} مؤمِّنين',
    many: '{count} مؤمِّنين',
    other: '{count} مؤمِّنين',
  },
  dcmpBreachesOpen: {
    zero: 'لا شيء مفتوح',
    one: 'واحدة مفتوحة',
    two: 'اثنتان مفتوحتان',
    few: '{count} مفتوحة',
    many: '{count} مفتوحة',
    other: '{count} مفتوحة',
  },
  dpolRenewalWindowDays: {
    one: 'نافذة التجديد: يوم واحد.',
    two: 'نافذة التجديد: يومان.',
    few: 'نافذة التجديد: {count} أيام.',
    many: 'نافذة التجديد: {count} يوماً.',
    other: 'نافذة التجديد: {count} يوم.',
  },
  docsDocumentCount: {
    zero: 'لا توجد مستندات',
    one: 'مستند واحد',
    two: 'مستندان',
    few: '{count} مستندات',
    many: '{count} مستنداً',
    other: '{count} مستند',
  },
  m7PeriodHours: {
    one: 'ساعة واحدة',
    two: 'ساعتان',
    few: '{count} ساعات',
    many: '{count} ساعة',
    other: '{count} ساعة',
  },
  m7PeriodDays: {
    one: 'يوم واحد',
    two: 'يومان',
    few: '{count} أيام',
    many: '{count} يوماً',
    other: '{count} يوم',
  },
  m7PeriodWorkingDays: {
    one: 'يوم عمل واحد',
    two: 'يوما عمل',
    few: '{count} أيام عمل',
    many: '{count} يوم عمل',
    other: '{count} يوم عمل',
  },
  frInvoiceCount: {
    zero: 'لا توجد فواتير',
    one: 'فاتورة واحدة',
    two: 'فاتورتان',
    few: '{count} فواتير',
    many: '{count} فاتورة',
    other: '{count} فاتورة',
  },
  frCustomerCount: {
    zero: 'لا يوجد عملاء',
    one: 'عميل واحد',
    two: 'عميلان',
    few: '{count} عملاء',
    many: '{count} عميلاً',
    other: '{count} عميل',
  },
  frInsurerCount: {
    zero: 'لا توجد شركات تأمين',
    one: 'شركة تأمين واحدة',
    two: 'شركتا تأمين',
    few: '{count} شركات تأمين',
    many: '{count} شركة تأمين',
    other: '{count} شركة تأمين',
  },
  iprogLineCount: {
    zero: 'لا توجد فروع',
    one: 'فرع واحد',
    two: 'فرعان',
    few: '{count} فروع',
    many: '{count} فرعاً',
    other: '{count} فرع',
  },
  naCoverageLinesRecommended: {
    zero: 'لم يُوصَ بأي فرع تأمين',
    one: 'أُوصي بفرع تأمين واحد',
    two: 'أُوصي بفرعَي تأمين',
    few: 'أُوصي بـ{count} فروع تأمين',
    many: 'أُوصي بـ{count} فرع تأمين',
    other: 'أُوصي بـ{count} فرع تأمين',
  },
  rpSiteCount: {
    zero: 'بلا مواقع',
    one: 'موقع واحد',
    two: 'موقعان',
    few: '{count} مواقع',
    many: '{count} موقعاً',
    other: '{count} موقع',
  },
  ropaExportedEntries: {
    zero: 'لم تُصدَّر أي سجلات.',
    one: 'صُدِّر سجل واحد.',
    two: 'صُدِّر سجلان.',
    few: 'صُدِّرت {count} سجلات.',
    many: 'صُدِّر {count} سجلاً.',
    other: 'صُدِّر {count} سجل.',
  },
  secIdleTimeoutMinutes: {
    one: 'مدّة الخمول: دقيقة واحدة',
    two: 'مدّة الخمول: دقيقتان',
    few: 'مدّة الخمول: {count} دقائق',
    many: 'مدّة الخمول: {count} دقيقة',
    other: 'مدّة الخمول: {count} دقيقة',
  },
  secHardLogoutMinutes: {
    one: 'تسجيل الخروج التلقائي بعد: دقيقة واحدة من الخمول',
    two: 'تسجيل الخروج التلقائي بعد: دقيقتين من الخمول',
    few: 'تسجيل الخروج التلقائي بعد: {count} دقائق من الخمول',
    many: 'تسجيل الخروج التلقائي بعد: {count} دقيقة من الخمول',
    other: 'تسجيل الخروج التلقائي بعد: {count} دقيقة من الخمول',
  },
  wlsRecordsSynced: {
    zero: 'لم تُزامَن أي سجلات',
    one: 'سجل واحد',
    two: 'سجلان',
    few: '{count} سجلات',
    many: '{count} سجلاً',
    other: '{count} سجل',
  },
  claimFilesOnRecord: {
    zero: 'لا توجد ملفات مسجّلة.',
    one: 'ملف واحد مسجّل.',
    two: 'ملفان مسجّلان.',
    few: '{count} ملفات مسجّلة.',
    many: '{count} ملفاً مسجّلاً.',
    other: '{count} ملف مسجّل.',
  },
  secOtherSessionsRevoked: {
    zero: 'لم تكن هناك جلسات أخرى.',
    one: 'أُنهيت جلسة واحدة أخرى.',
    two: 'أُنهيت جلستان أخريان.',
    few: 'أُنهيت {count} جلسات أخرى.',
    many: 'أُنهيت {count} جلسة أخرى.',
    other: 'أُنهيت {count} جلسة أخرى.',
  },
  navSearchMatches: {
    zero: 'لا توجد نتائج',
    one: 'نتيجة واحدة',
    two: 'نتيجتان',
    few: '{count} نتائج',
    many: '{count} نتيجة',
    other: '{count} نتيجة',
  },
  claimFollowUpBusinessDays: {
    one: 'لا استجابة من المؤمِّن بعد يوم عمل واحد من التسجيل',
    two: 'لا استجابة من المؤمِّن بعد يومَي عمل من التسجيل',
    few: 'لا استجابة من المؤمِّن بعد {count} أيام عمل من التسجيل',
    many: 'لا استجابة من المؤمِّن بعد {count} يوم عمل من التسجيل',
    other: 'لا استجابة من المؤمِّن بعد {count} يوم عمل من التسجيل',
  },
  secCfgUnitMinutes: {
    one: 'دقيقة واحدة',
    two: 'دقيقتان',
    few: '{count} دقائق',
    many: '{count} دقيقة',
    other: '{count} دقيقة',
  },
  secCfgUnitDays: {
    one: 'يوم واحد',
    two: 'يومان',
    few: '{count} أيام',
    many: '{count} يوماً',
    other: '{count} يوم',
  },
  secCfgUnitAttempts: {
    one: 'محاولة واحدة',
    few: '{count} محاولات',
    many: '{count} محاولة',
    other: '{count} محاولة',
  },
  /*
   * 🔴 HOW LONG THE OLDEST ONE HAS WAITED — message 73 row 3, §0b.
   *
   * ⚠️ THE FIGURE WAS ALREADY ON THE WIRE AND THE SCREEN THREW IT AWAY. `HomeWorkItem.elapsed` is
   * documented as «the oldest one's age in working days», and `QueueRow.ageLabel` has existed since
   * the primitive was written — and NOT ONE caller ever passed it. So the age reached a sighted
   * reader only as a 5rem bar, and the number only through a visually-hidden sentence.
   *
   * ⛔ «يوم عمل» AND NOT «يوم». Every limit in this system is counted in WORKING days (module 2's
   * whole subject), and a queue row that said «منذ ٦ أيام» beside a bar measured in working days
   * would be two different units in one row.
   */
  homeQueueOldest: {
    zero: 'أقدمها اليوم',
    one: 'أقدمها منذ يوم عمل واحد',
    two: 'أقدمها منذ يومَي عمل',
    few: 'أقدمها منذ {count} أيام عمل',
    many: 'أقدمها منذ {count} يوم عمل',
    other: 'أقدمها منذ {count} يوم عمل',
  },
  /*
   * 🔴 WALK 2 ROW 26 — «أقدمها منذ ٤٢٤ يوم عمل والحد ٤», AND THE FIGURE WAS IN HOURS.
   *
   * The set above states its unit in the sentence — «يوم عمل», which the note on it argues for at
   * length — and TWO of the three sources that fill it send HOURS: the incident containment clock
   * (`{ value: 4, unit: 'hours' }`) and the de-provisioning one. So 424 hours were drawn as 424
   * working days beside a limit of 4, and the fraction on the bar was the only correct thing in
   * the row.
   *
   * ⟶ `HomeWorkItem.elapsedUnit` says which, and this is the hours sentence. ⛔ NOT a conversion
   *   to days: `oldestUncontainedIncidentAgeHours` already records why — every incident inside a
   *   four-hour target would read «0» against a limit of «0».
   *
   * ⚠️ THE UNIT WORD IS THE SHIPPED ONE. «ساعة» / «ساعات» is what `slapUnitHours` and
   * `shHealthFresh` («آخر تحديث للقائمة قبل {n} ساعة») already print, so no vocabulary is
   * invented here — only the plural forms Arabic requires, in the shape the set above uses.
   */
  homeQueueOldestHours: {
    zero: 'أقدمها هذه الساعة',
    one: 'أقدمها منذ ساعة واحدة',
    two: 'أقدمها منذ ساعتين',
    few: 'أقدمها منذ {count} ساعات',
    many: 'أقدمها منذ {count} ساعة',
    other: 'أقدمها منذ {count} ساعة',
  },
  /* Owner decision 252/12 — a legal figure with what it is counted in: «4 أشهر», never «4». */
  /* After «كانت», so in the accusative (owner decision 137). */
  c2WasMINUTES: {
    one: 'دقيقة واحدة',
    two: 'دقيقتين',
    few: '{count} دقائق',
    many: '{count} دقيقة',
    other: '{count} دقيقة',
  },
  c2WasHOURS: {
    one: 'ساعة واحدة',
    two: 'ساعتين',
    few: '{count} ساعات',
    many: '{count} ساعة',
    other: '{count} ساعة',
  },
  c2WasBUSINESS_DAYS: {
    one: 'يوم عمل واحداً',
    two: 'يومي عمل',
    few: '{count} أيام عمل',
    many: '{count} يوم عمل',
    other: '{count} يوم عمل',
  },
  c2WasCALENDAR_DAYS: {
    one: 'يوماً واحداً',
    two: 'يومين',
    few: '{count} أيام',
    many: '{count} يوماً',
    other: '{count} يوم',
  },
  c2WasMONTHS: {
    one: 'شهراً واحداً',
    two: 'شهرين',
    few: '{count} أشهر',
    many: '{count} شهراً',
    other: '{count} شهر',
  },
  legalUnitMonths: {
    one: 'شهر واحد',
    two: 'شهران',
    few: '{count} أشهر',
    many: '{count} شهراً',
    other: '{count} شهر',
  },
  legalUnitYears: {
    one: 'سنة واحدة',
    two: 'سنتان',
    few: '{count} سنوات',
    many: '{count} سنة',
    other: '{count} سنة',
  },
};

const EN: PluralDictionary = {
  m17ScAgreed: {
    zero: 'No customer has agreed to e-mail yet.',
    one: '{count} customer has agreed to e-mail.',
    other: '{count} customers have agreed to e-mail.',
  },
  brDetectLines: { one: '{count} line', other: '{count} lines' },
  brDetectExceptions: {
    one: '{count} exception raised',
    other: '{count} exceptions raised',
  },
  dclmOpenClaimsOfTotal: {
    one: '{count} open claim of {total}',
    other: '{count} open claims of {total}',
  },
  /* Decision 163 ruling 3 covers the Arabic morphology. The English halves are the two forms
     the flat keys they replace already carried — «{count} insurer» / «{count} insurers» — with
     the singular now actually reachable, which a flat `{count} claims` never was. */
  claimsQueueCount: { one: '{count} claim', other: '{count} claims' },
  rfqInsurerCount: { one: '{count} insurer', other: '{count} insurers' },
  dcmpBreachesOpen: { other: '{count} open' },
  dpolRenewalWindowDays: {
    one: 'Renewal window: {count} day.',
    other: 'Renewal window: {count} days.',
  },
  docsDocumentCount: { one: '{count} document', other: '{count} documents' },
  m7PeriodHours: { one: '{count} hour', other: '{count} hours' },
  m7PeriodDays: { one: '{count} day', other: '{count} days' },
  m7PeriodWorkingDays: {
    one: '{count} working day',
    other: '{count} working days',
  },
  frInvoiceCount: { one: '{count} invoice', other: '{count} invoices' },
  frCustomerCount: { one: '{count} customer', other: '{count} customers' },
  frInsurerCount: { one: '{count} insurer', other: '{count} insurers' },
  iprogLineCount: { one: '{count} line', other: '{count} lines' },
  naCoverageLinesRecommended: {
    one: '{count} coverage line recommended',
    other: '{count} coverage lines recommended',
  },
  rpSiteCount: { one: '{count} site', other: '{count} sites' },
  ropaExportedEntries: {
    one: 'Exported {count} entry.',
    other: 'Exported {count} entries.',
  },
  secIdleTimeoutMinutes: {
    one: 'Idle timeout: {count} minute',
    other: 'Idle timeout: {count} minutes',
  },
  secHardLogoutMinutes: {
    one: 'Automatic sign-out after: {count} minute idle',
    other: 'Automatic sign-out after: {count} minutes idle',
  },
  wlsRecordsSynced: {
    one: '{count} record',
    other: '{count} records',
  },
  claimFilesOnRecord: {
    one: '{count} file on record.',
    other: '{count} files on record.',
  },
  secOtherSessionsRevoked: {
    one: '{count} other session was signed out.',
    other: '{count} other sessions were signed out.',
  },
  navSearchMatches: {
    one: '{count} match',
    other: '{count} matches',
  },
  claimFollowUpBusinessDays: {
    one: 'No insurer response {count} business day after registration',
    other: 'No insurer response {count} business days after registration',
  },
  secCfgUnitMinutes: {
    one: '{count} minute',
    other: '{count} minutes',
  },
  secCfgUnitDays: {
    one: '{count} day',
    other: '{count} days',
  },
  secCfgUnitAttempts: {
    one: '{count} attempt',
    other: '{count} attempts',
  },
  homeQueueOldest: {
    zero: 'oldest is from today',
    one: 'oldest is {count} working day old',
    other: 'oldest is {count} working days old',
  },
  homeQueueOldestHours: {
    zero: 'oldest is from this hour',
    one: 'oldest is {count} hour old',
    other: 'oldest is {count} hours old',
  },
  c2WasMINUTES: { one: '{count} minute', other: '{count} minutes' },
  c2WasHOURS: { one: '{count} hour', other: '{count} hours' },
  c2WasBUSINESS_DAYS: {
    one: '{count} working day',
    other: '{count} working days',
  },
  c2WasCALENDAR_DAYS: { one: '{count} day', other: '{count} days' },
  c2WasMONTHS: { one: '{count} month', other: '{count} months' },
  legalUnitMonths: { one: '{count} month', other: '{count} months' },
  legalUnitYears: { one: '{count} year', other: '{count} years' },
};

export const PLURALS = { AR, EN } as const;

/** Deliberately keyed off EN: it is the language every key must exist in, and
 *  `plurals.test.ts` asserts AR carries the same set. */
export type PluralKey = keyof typeof EN;

/** One resolver, so the `Intl.PluralRules` instances are built once per locale
 *  rather than once per render. Constructing one is not free, and these run
 *  inside list rendering. */
const RULES = new Map<string, Intl.PluralRules>();
function rulesFor(language: Language): Intl.PluralRules {
  const locale = LOCALE_BY_LANGUAGE[language];
  let r = RULES.get(locale);
  if (!r) {
    r = new Intl.PluralRules(locale);
    RULES.set(locale, r);
  }
  return r;
}

/**
 * Resolves `key` to the form matching `count` in `language`, then substitutes
 * `{count}` plus anything in `params`.
 *
 * The category comes from `Intl.PluralRules`, so Arabic genuinely selects
 * between its six forms and English between its two. When the selected
 * category has no form, it falls back to `other` — the one CLDR guarantees
 * exists — rather than to the nearest neighbour: a missing `many` is a gap in
 * the copy, and silently borrowing `few` would hide it behind a form that is
 * grammatically wrong for that count anyway.
 *
 * `{count}` is inserted through `toLocaleString` for the same locale, so a
 * four-figure count is grouped the way every other number on the screen is.
 */
export function translatePlural(
  language: Language,
  key: PluralKey,
  count: number,
  params?: Record<string, string | number>,
): string {
  const forms = PLURALS[language][key] as PluralForms;
  const category = rulesFor(language).select(count);
  const raw = forms[category] ?? forms.other;

  const withCount = raw.replaceAll('{count}', formatNumber(count, language));
  if (!params) return withCount;
  return Object.entries(params).reduce(
    (acc, [name, value]) => acc.replaceAll(`{${name}}`, String(value)),
    withCount,
  );
}
