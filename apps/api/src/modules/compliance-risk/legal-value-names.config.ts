/**
 * 🔴 WHAT A LEGAL VALUE IS CALLED IN ARABIC — AND THE MEASURED GAP, DECLARED RATHER THAN FILLED.
 *
 * OWNER DECISION 173 answered decision 135's item 1 — «جملة الإشعار وتسميات الشاشة بالعربية» — with
 * six rows: the screen's title, its five column headings, its two buttons, the correction mark and
 * the two notification sentences. ⛔ IT DID NOT NAME THE THIRTEEN FIGURES THEMSELVES, and this file
 * is where that is written down instead of guessed at.
 *
 * ## THE MEASUREMENT, 2 DECEMBER 2026
 *
 * `LegalValue.name` is ENGLISH ONLY and the model says why in its own words: *«No screen ships in
 * this batch and no Arabic is invented: every string a person will read goes to the owner as a
 * table first.»* That table is still owed. Searching every ratified source for an Arabic name per
 * figure gives:
 *
 *   * decision 123's own reading table names FIVE articles in Arabic — م(١) «تاريخُ النفاذ» ·
 *     م(٤/أ) «رأسُ المال» · م(١٥/د/٤) «سقفُ القسطِ السنويّ» · م(٢١/أ/١٢) «انخفاضُ صافي حقوقِ
 *     الملكية» · م(٢٢/م) «حظرُ وكيلِ التأمينِ السابق»;
 *   * م(٤/أ)'s one name covers FIVE of our codes (three floors and two branch ceilings), so using
 *     it per code would put five different figures under one label — decision 153 ruling 1's
 *     defect with the multiplicity reversed;
 *   * and FOUR codes have no Arabic anywhere: م(١١)'s renewal window, م(١٣/ب/٢)'s floor above five
 *     physical branches, م(١٤/ج)'s two-year suspension limit, and م(١٥/د)'s three insurers.
 *
 * ## ⟶ SO THE SCREEN IDENTIFIES A ROW BY ITS ARTICLE, WHICH IS HER OWN FRAMING
 *
 * Decision 173 row 2's columns are «الرقم» · «المادة» · «الصفحة» · «تاريخ العمل به» · «انتهى العمل
 * به في» — the FIGURE and its ARTICLE, with no name column at all. And row 1's own source line
 * quotes `legal-value.read`'s shipped description: «يقرأ الأرقام القانونية التي يحسب بها النظام،
 * **ومع كل رقم مادته** وتاريخ العمل به». A legal value's identity, in her model, IS its article.
 *
 * ⚠️ THE ONE PLACE THIS STILL BITES is notification rows 5 and 6, whose `{اسم الرقم}` slot wants a
 * name. Where this map has one it is used; where it does not, the ARTICLE REFERENCE fills the slot
 * — transcribed legal text, which decision 180 ruling 3 leaves outside the engineer's amendment,
 * rather than invented Arabic. **REPORTED, not papered over:** in that fallback the sentence names
 * the article twice, once in the slot and once in her parenthetical, and ⛔ her sentence is not
 * edited to remove the second. Four codes, listed in `ARTICLE_IS_THE_NAME` below.
 *
 * ## THE THREE OFFICE CODES ARE DIFFERENT, AND THEY ARE COMPLETE
 *
 * Decision 173 row 9 is explicit: «أسماء الأرقام الثلاثة **تُؤخَذ بحرفها من ورقة القرار ١٢٣**
 * (العمولة · المسؤولية المهنية · قائمة العقود محدَّدة المنافع)، **ولا يُركَّب اسم جديد**». So all
 * three are hers, sliced from that paper's own sentence, and `legal-value-names.config.spec.ts`
 * re-slices them from `docs/decision-123-*.md` at test time rather than trusting this file.
 */

/**
 * Her Arabic, per code. ⛔ NOTHING HERE IS COMPOSED — every value is a span of a ratified paper,
 * asserted against the paper on disk by the spec beside this file.
 */
export const LEGAL_VALUE_NAME_AR: Readonly<Record<string, string>> = {
  /*
   * ── THE THREE THE OFFICE SUPPLIES (decision 173 row 9) ──────────────────────────────────────
   *
   * Sliced from decision 123's own line: «أسسُ احتسابِ العمولةِ وسقوفُها م(٢٢/ز) · شروطُ عقدِ
   * المسؤوليةِ المهنية م(١٠/أ/٤) · قائمةُ العقودِ محدَّدةِ المنافعِ والتغطيات م(٢/أ)». The
   * article reference is left OFF each name, because the screen renders it in its own column —
   * carrying it inside the name too is the one-fact-two-homes defect in a single cell.
   */
  COMMISSION_BASIS_AND_CEILING: 'أسسُ احتسابِ العمولةِ وسقوفُها',
  PROFESSIONAL_INDEMNITY_CONDITIONS: 'شروطُ عقدِ المسؤوليةِ المهنية',
  DEFINED_BENEFIT_CONTRACT_LIST: 'قائمةُ العقودِ محدَّدةِ المنافعِ والتغطيات',
  /*
   * ✍️ WRITTEN BY THE ENGINEER — owner decision 138, register §٤٠. ⛔ Not sliced from decision
   * 123's line, which names the three above and not this one: that line is a reading of the
   * INSTRUMENT, and this entry is on the list for the opposite reason.
   *
   * ⚠️ «مُدَدُ الخدمة» AND NOT «المُهَل»: a «مهلة» is the window a particular record has, which is
   * what the deadline screens show per row; what an office SETS is the DURATION the window is cut
   * from. Naming the row after the window would make it read as a list of live deadlines.
   */
  SERVICE_DEADLINE_DURATIONS: 'مُدَدُ الخدمةِ التي يضعها مكتبك',

  /*
   * ── THE INSTRUMENT'S OWN, WHERE DECISION 123's READING TABLE NAMES ONE UNAMBIGUOUSLY ────────
   *
   * Three of the five. ⛔ م(٤/أ)'s «رأسُ المال» is deliberately ABSENT: it is one name over five
   * codes, and five figures under one label is worse on this screen than no label at all, because
   * the screen's whole job is to let an operator pick the row they mean.
   */
  INSTRUMENT_EFFECTIVE_DATE: 'تاريخُ النفاذ',
  SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD: 'سقفُ القسطِ السنويّ',
  NET_EQUITY_FALL_SANCTION_PERCENT: 'انخفاضُ صافي حقوقِ الملكية',
  FORMER_AGENT_BAR_DAYS: 'حظرُ وكيلِ التأمينِ السابق',

  /*
   * ── 🔴 THE NINE THAT HAD NO NAME, NAMED — OWNER INSTRUCTION, MESSAGE 77 (WALK FINDING O4) ────
   *
   * Her words: *«The table gains an Arabic name column for every row»*. The coordinator's reading
   * of what stood before it: *«الجدول بلا عمود اسم — «2» · «6» · «12» · «30» بلا ما يقول ما هي»*.
   * Four bare figures in a column, and the only thing telling them apart was an article reference
   * printed in English.
   *
   * ⚠️ AND THE م(٤/أ) ARGUMENT IS ANSWERED RATHER THAN OVERRULED. The note above records why those
   * five were left unnamed — «one name over five codes, and five figures under one label is worse
   * than no label at all, because the screen's whole job is to let an operator pick the row they
   * mean». That reasoning stands, and what it rules out is **sharing م(٤/أ)'s single name across
   * five rows**. It does not rule out naming each row for WHAT IT IS: a minimum capital or a
   * branch ceiling, and which band. ⟶ Five distinct names, which is what the objection asked for.
   *
   * ⛔ AND THE ARTICLE IS STILL NOT INSIDE THE NAME. The screen renders it in its own column, and
   * carrying it in both is the one-fact-two-homes defect in a single cell — the same rule the
   * three above already follow.
   *
   * ✍️ Engineer's Arabic, registered in `docs/arabic-written-by-engineer.md` §٥١.
   */
  CAPITAL_MIN_JOD_BAND_1: 'الحدُّ الأدنى لرأسِ المال — الشريحةُ الأولى',
  CAPITAL_MAX_BRANCHES_BAND_1: 'أقصى عددِ الفروع — الشريحةُ الأولى',
  CAPITAL_MIN_JOD_BAND_2: 'الحدُّ الأدنى لرأسِ المال — الشريحةُ الثانية',
  CAPITAL_MAX_BRANCHES_BAND_2: 'أقصى عددِ الفروع — الشريحةُ الثانية',
  CAPITAL_MIN_JOD_BAND_3: 'الحدُّ الأدنى لرأسِ المال — الشريحةُ الثالثة',
  MIN_CAPITAL_JOD_ABOVE_FIVE_PHYSICAL_BRANCHES:
    'الحدُّ الأدنى لرأسِ المالِ فوقَ خمسةِ فروعٍ فعليّة',
  RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY:
    'مهلةُ تقديمِ طلبِ تجديدِ ترخيصِ الوسيط',
  ARTICLE_14C_SUSPENSION_LIMIT_YEARS: 'حدُّ مدّةِ وقفِ الترخيص',
  MIN_INSURERS_PER_REQUEST: 'أقلُّ عددِ شركاتٍ لكلِّ طلبِ عرض',
  // Module 19 part 0 item 4 — the engineer's name (decision 191), registered in
  // `docs/arabic-written-by-engineer.md`. Art. 4/ب of the Insurance Contracts Law.
  INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS:
    'مهلةُ ردِّ الشركةِ على طلبِ التأمينِ قبل اعتبارِه مقبولاً',
  // Module 10 item 10 — the engineer's names (decision 191), registered in
  // `docs/arabic-written-by-engineer.md` §٦٠. The vehicle-claim periods, shown as reference.
  // Module 13 item 6 — the engineer's name (decision 191), registered in §٦٣.
  LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS:
    'أقصى مدّةٍ لخدمةِ العقودِ القائمةِ بعد وقفِ الترخيصِ أو إلغائه',
  // Module 12 — the engineer's names (decision 191), registered in §٦٧.
  ANNUAL_TRAINING_HOURS_MIN: 'أقلُّ ساعاتِ التدريبِ في السنة',
  FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END:
    'مهلةُ تقديمِ الحساباتِ الختاميةِ بعد نهايةِ السنةِ المالية',
  INSURER_RENEWAL_NOTICE_MIN_DAYS:
    'أقلُّ مدّةٍ تُعلِم فيها الشركةُ الوسيطَ بإشعارِ التجديدِ قبل انتهاءِ العقد',
  LICENSED_LINE_IDLE_MONTHS: 'المدّةُ التي لا يُمارَس فيها فرعُ تأمينٍ مرخَّص',
  MIN_INSURERS_PER_YEAR:
    'أقلُّ عددٍ من شركاتِ التأمينِ يتعامل معها الوسيطُ في السنةِ بلا بيانِ أسباب',
  // Module 18 — the engineer's names (decision 191), registered in §٧١. The month of art. 15/ن
  // carries the SAME name its statutory place has had since message 74 (§٥٠), so one figure has
  // one name on both screens.
  RENEWAL_INTENT_NOTICE_TO_CUSTOMER:
    'مهلةُ إعلامِ العميلِ برغبةِ الشركةِ في تجديدِ العقد',
  GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS:
    'أقصى سنواتٍ متتاليةٍ يُعفى فيها تجديدُ التأمينِ الطبيِّ الجماعيِّ من ثلاثةِ عروض',
  RENEWAL_REQUEST_MIN_DAYS_BEFORE_END:
    'أقلُّ مدّةٍ قبل انتهاءِ العقدِ يُقدَّم فيها طلبُ التجديد',
  RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS:
    // The law's own word for art. 29/ج (owner decision 243/1).
    'المدّةُ التي يُعتبر بعدها طلبُ التجديدِ مقبولاً حكماً إن لم ترفضه الشركة',
  // Module 16 — the engineer's names (decision 191), registered in §٦٨.
  VACANCY_CBJ_NOTICE_MAX_DAYS:
    'أقصى مدّةٍ لإعلامِ البنكِ المركزيِّ بشغورِ مركز',
  VACANCY_FILL_MAX_DAYS:
    'أقصى مدّةٍ لملءِ مركزِ المديرِ أو القائمِ بأعمالِ الوساطة',
  VACANCY_EXTENSION_MAX_DAYS: 'أقصى تمديدٍ لمهلةِ ملءِ المركزِ الشاغر',
  FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من المديرِ أو الوسيطِ الطبيعيِّ مع بكالوريوس أو شهادةٍ مهنيّة',
  FITNESS_MANAGER_DEPUTY_YEARS_DEGREE:
    'سنواتُ منصبِ نائبِ المديرِ العامِّ أو مديرِ الدائرةِ الفنّيةِ المطلوبةُ من المديرِ مع بكالوريوس أو شهادةٍ مهنيّة',
  FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من المديرِ أو الوسيطِ الطبيعيِّ مع ماجستير أو دكتوراه',
  FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من المديرِ أو الوسيطِ الطبيعيِّ مع الثانويةِ العامّة',
  FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY:
    'سنواتُ منصبِ نائبِ المديرِ العامِّ أو مديرِ الدائرةِ الفنّيةِ المطلوبةُ من المديرِ مع الثانويةِ العامّة',
  FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من القائمِ بأعمالِ الوساطةِ مع بكالوريوس أو شهادةٍ مهنيّة',
  FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من القائمِ بأعمالِ الوساطةِ مع ماجستير أو دكتوراه',
  FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY:
    'سنواتُ العملِ الفنّيِّ المطلوبةُ من القائمِ بأعمالِ الوساطةِ مع الثانويةِ العامّة',
  FITNESS_INTERRUPTION_YEARS:
    'مدّةُ الانقطاعِ عن أعمالِ التأمينِ التي تُطلَب بعدها دوراتٌ متخصّصة',
  FITNESS_RETRAINING_HOURS_MIN: 'أقلُّ ساعاتِ الدوراتِ المتخصّصةِ بعد الانقطاع',
  EXAM_RETAKES_MAX: 'عددُ مرّاتِ إعادةِ الامتحانِ المسموحة',
  EXAM_RETAKE_WINDOW_MONTHS: 'مهلةُ إعادةِ الامتحانِ من تاريخِ تقديمِ الطلب',
  EXAM_REAPPLY_WAIT_MONTHS:
    'مدّةُ الانتظارِ قبل طلبٍ جديدٍ بعد عدمِ اجتيازِ الامتحان',
  EXAM_REAPPLY_COURSE_HOURS_MIN:
    'أقلُّ ساعاتِ الدوراتِ المطلوبةِ مع الطلبِ الجديد',
  // Module 15 item 9 — the engineer's names (decision 191), registered in §٦٥.
  AML_CDD_TRIGGER_CASES_COUNT:
    'عددُ الحالاتِ التي تُتَّخذ فيها إجراءاتُ العنايةِ الواجبةِ بشأنِ العميل',
  AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD:
    'أعلى قسطٍ سنويٍّ لوثيقةِ تأمينٍ على الحياةِ تجوز معه العنايةُ المبسَّطة',
  AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD:
    'أعلى قسطٍ واحدٍ لوثيقةِ تأمينٍ على الحياةِ تجوز معه العنايةُ المبسَّطة',
  AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD:
    'أعلى قسطٍ لوثيقةِ تأميناتٍ عامّةٍ تجوز معه العنايةُ المبسَّطة',
  AML_RISK_RATING_REVIEW_MAX_YEARS:
    'أقصى مدّةٍ بين مراجعتَين لتصنيفِ درجةِ المخاطر',
  BREACH_NOTICE_PEOPLE_HOURS:
    'مهلة إبلاغ الأشخاص المعنيين بالإخلال من لحظة اكتشافه',
  BREACH_NOTICE_UNIT_HOURS: 'مهلة إبلاغ الوحدة بالإخلال من لحظة اكتشافه',
  MOTOR_CLAIM_INSPECTION_WORKING_DAYS: 'مهلةُ الكشفِ الحسّي على المركبة',
  MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS:
    'مهلةُ إعلامِ المتضرّرِ بالأوراقِ الناقصة',
  MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS:
    'مهلةُ ردِّ الشركةِ على المطالبةِ من استلامِها مكتملةَ الأوراق',
  MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD:
    'مهلةُ تسديدِ المبلغِ الذي لا يزيد عن الحدّ',
  MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD:
    'مهلةُ تسديدِ المبلغِ الذي يزيد عن الحدّ',
  MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD: 'الحدُّ الفاصلُ بين مهلتَي التسديد',
};

/**
 * The codes whose only available identity is their ARTICLE — the empty cell, declared with its
 * reason so it is visible in the one place somebody would look for it.
 *
 * ⚠️ ASSERTED IN BOTH DIRECTIONS by the spec: a code listed here must NOT also be in the map
 * above, and a code in neither is a new figure somebody shipped without deciding which it is.
 * That is what stops this list becoming the place a missing name goes to be forgotten.
 *
 * ⟶ THIS LIST SHRINKS WHEN SHE NAMES ONE. It is not a ratchet in either direction: a new
 *   instrument figure legitimately arrives unnamed, and the list is where it waits.
 */
export const ARTICLE_IS_THE_NAME: readonly string[] = [
  /*
   * 🔴 EMPTY SINCE 22 DECEMBER 2026 — AND IT IS KEPT, NOT DELETED.
   *
   * The owner's instruction in message 77 («The table gains an Arabic name column for every row»)
   * emptied it: all nine codes that waited here are named above. ⛔ Removing the list with them
   * would remove the SLOT a new instrument figure legitimately arrives into — and the spec's
   * «every code is in exactly one list» assertion is what then forces somebody to decide, instead
   * of the new figure falling back to its article and looking fine.
   *
   * ⚠️ IT IS NOT A RATCHET IN EITHER DIRECTION. A fourteenth figure arrives unnamed and waits
   * here; she names it and it leaves. Empty is the state, not the goal.
   */
];

import { STATUTORY_DEADLINE_PLACES } from '../sla/statutory-deadline-places.config';

/**
 * 🔴 THE CODES DECISION 123 GIVES TO THE OFFICE — declared here because `packages/db` is
 * unreachable from the api, and CHECKED against it rather than trusted.
 *
 * `legal-value.repository.ts`'s own header states the constraint: *«that is the catalogue's
 * knowledge, and `packages/db` cannot be imported from here»*. The catalogue is
 * `packages/db/prisma/seed-data/legal-values.ts`, whose `OFFICE_SUPPLIED_LEGAL_VALUES` is the one
 * home for this split.
 *
 * ⟶ So this is a MIRROR, and `legal-value-names.config.spec.ts` reads that file as TEXT and
 *   asserts the two sets are equal IN BOTH DIRECTIONS — the `email-gap-code.test.ts` and
 *   `domain-refusal-codes.test.ts` pattern, for the same reason: a workspace boundary that cannot
 *   be crossed by an import can still be crossed by a test.
 *
 * ## WHY THE API NEEDS IT AT ALL
 *
 * `POST /legal-values/instrument` is the PROVIDER's route and decision 123 criterion 7 is that an
 * office may never enter a figure the instrument states. The database enforces that direction. The
 * OTHER direction has no enforcement anywhere: nothing stops the platform operator entering
 * `COMMISSION_BASIS_AND_CEILING` — a figure the instrument DEFERS to a decision nobody has issued
 * — as though the instrument stated it. That would put a provider row where every office expects
 * its own declaration, and `pickOneOwner` would then REFUSE every read of that code the moment one
 * office declared its own value.
 *
 * ⚠️ AND THE OFFICE-OWNED CODES HAVE NO ROWS AT ALL, which is why the check cannot be derived from
 * the data: measured on dev, 13 of 13 `LegalValue` rows are `INSTRUMENT` and all three office codes
 * are catalogue entries with no row. So "does this code already have an office row" answers *no*
 * for a code that is unambiguously the office's.
 */
export const OFFICE_OWNED_LEGAL_VALUE_CODES: readonly string[] = [
  'COMMISSION_BASIS_AND_CEILING',
  'PROFESSIONAL_INDEMNITY_CONDITIONS',
  'DEFINED_BENEFIT_CONTRACT_LIST',
  /*
   * ⚠️ A FOURTH, 2026-12-14 — owner decision 138. The first on this list that NO instrument
   * defers: the other three name the article that hands them to a Central Bank decision, and a
   * service deadline is the office's because no article states it at all (decision 137).
   */
  'SERVICE_DEADLINE_DURATIONS',
];

/**
 * What the screen and the notification call one figure.
 *
 * ⛔ THE FALLBACK IS THE ARTICLE AND NEVER THE CODE. `MIN_INSURERS_PER_REQUEST` on a broker's
 * screen is the defect decision 182's own rule names — «Never show an internal id or a permission
 * code» — and the design system repeats it. An article reference is what the instrument itself
 * calls the figure.
 *
 * ⚠️ AND NEVER THE ENGLISH `name` EITHER, which is the other tempting fallback: Latin text in an
 * Arabic column is decision 160 ruling 2's own defect, and `permissionNameAr` makes the same call
 * for the same reason.
 */
export function legalValueNameAr(
  code: string,
  sourceArticle: string | null,
): string {
  const own = LEGAL_VALUE_NAME_AR[code];
  if (own !== undefined) return own;
  /*
   * 🔴 THE STATUTORY PLACES CARRY A RATIFIED ARABIC NAME, AND THIS FUNCTION DID NOT ASK
   * THEM — WALK 2 ROW 54.
   *
   *   > «بعد إدخال القيمة القانونية يختفي اسمها العربي، ويظهر مكانه رقم المادة («المادة ١٥/ي/١»)»
   *
   * And that is exactly what happened, in two steps nothing connected:
   *
   *   · BEFORE entry, `/provider-legal-values` lists the four places from
   *     `STATUTORY_DEADLINE_PLACES`, each under its own `nameAr` — «مهلةُ توريدِ القسطِ إلى
   *     شركةِ التأمين», read from the printed page;
   *   · the moment a figure is entered the place becomes a `LegalValue` row, leaves that list,
   *     and is named by THIS function — which knew nothing about those four codes and fell
   *     through to the article.
   *
   * ⟶ So the name did not go missing: it was never asked for. The fallback below was doing what
   *   its own paragraph says, correctly, for a code that had a perfectly good name one module
   *   away.
   *
   * ⛔ AND THE NAMES ARE NOT COPIED INTO `LEGAL_VALUE_NAME_AR`. A second home for one Arabic
   * sentence is this repository's most repeated defect, and the places register is the authority:
   * it carries the name, the unit and the clock as one transcription of one article, and
   * `legal-value-names.config.spec.ts` would then have two maps to keep equal instead of one.
   *
   * ⚠️ A CROSS-MODULE IMPORT OF A PURE CONFIG, which is this codebase's established shape (a
   * share repository or a pure function, never a service — `coverage-line-names.repository.ts`
   * and six siblings do the same).
   */
  const place = STATUTORY_DEADLINE_PLACES.find((p) => p.code === code);
  if (place) return place.nameAr;
  // An article is present on every provider row EXCEPT the six vehicle-claim figures of module 10
  // (read from a presentation; the instrument is not held) — and each of those has its own name
  // in the map above, so it never reaches this line. It may also be absent on an
  // office row that cites only its own reference — in which case the code is the last answer
  // available, and a poor answer beats a blank cell on a screen an operator acts from.
  return sourceArticle ?? code;
}

/**
 * MODULE 10 item 10 — figures an office is SHOWN and may not write.
 *
 * The office's declare route accepts any code (see `LegalValueService.declare`), and for the
 * instrument's own figures a competing office row makes the read refuse loudly. These six are
 * read differently — as a reference list beside a motor claim — so a competing row would not be
 * loud, it would simply be what the next reader saw. The route refuses them by name.
 */
export const REFERENCE_ONLY_LEGAL_VALUE_CODES: readonly string[] = [
  'MOTOR_CLAIM_INSPECTION_WORKING_DAYS',
  'MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS',
  'MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS',
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD',
];
