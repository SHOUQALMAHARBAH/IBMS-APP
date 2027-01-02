import { BadRequestException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * Process 5 — the structured "what risks do you face" questionnaire and the
 * deterministic mapping from its answers to a recommended coverage list.
 *
 * These are the SYSTEM's questions. Since owner decision 252 item 1 an office rewords them, orders them and
 * adds its own beside them (`questionnaire.config.ts`); it never removes one, because the mapping below
 * reads them. The mapping is
 * intentionally pure and rule-based so `deriveRecommendedCoverageLines()`
 * gives the same output for the same answers every time, and so a reviewer
 * (Process 5's approval gate) can reason about why a line was recommended.
 *
 * Coverage-line strings are canonical free text (the schema keeps
 * `NeedsAssessment.recommendedCoverageLines` as `String[]`, not an enum —
 * see the model comment listing the same example lines).
 *
 * ## DO NOT RENAME THESE TO MATCH `INSURANCE_LINES`. CANCELLED 2026-10-28 BY THE OWNER.
 *
 * A brief asked for seven of the thirteen to be renamed so the two vocabularies would read
 * alike — `Motor Fleet` -> `Motor Comprehensive` among them. The owner CANCELLED it on
 * measurement, and the reason is written here rather than only in a register, because the next
 * person to put these thirteen strings beside `INSURANCE_LINES`' thirty-two will reach for
 * exactly that change:
 *
 *   1. THE UNIFICATION ALREADY EXISTS, one module over. `COVERAGE_LINE_MAPPINGS` in
 *      `insurance-program.config.ts` maps all thirteen of these strings to a catalogue
 *      `lineCode`, including every one of the seven targets, and its own comment records that
 *      the two vocabularies differ DELIBERATELY. A rename would not unify anything; it would
 *      replace a working bridge with a coincidence of spelling.
 *
 *   2. IT DESTROYS STORED DATA. `assembleProgramLines` matches the EXACT string, so every
 *      renamed value drops into the `unknown` branch at `lineCode: null`. Measured on the day
 *      it was cancelled: **90 of 90 `NeedsAssessment` rows on dev hold one of the seven, and
 *      all 90 are APPROVED** (db-test: 34 of 51, 27 approved). Rewriting a signed-off
 *      assessment's recommended cover is not a rename.
 *
 *   3. `Motor Fleet` -> `Motor Comprehensive` additionally destroys a distinction the mapping's
 *      own comment records as load-bearing: a fleet is not a comprehensive private motor policy,
 *      and collapsing the two changes which cover a client is recommended.
 *
 * The guard the brief asked for — every `COVERAGE_LINES` entry existing as an `INSURANCE_LINES`
 * `nameEn` — would fail on 7 of 13 BY DESIGN. The one that checks the right thing already
 * exists and is green: `managed-line-writers.e2e-spec.ts`.
 */

export const COVERAGE_LINES = [
  'Property All Risks (Fire)',
  'Business Interruption',
  'Machinery Breakdown',
  'Burglary',
  'Workers Compensation',
  'Public Liability',
  'Product Liability',
  'Professional Indemnity',
  'Motor Fleet',
  'Marine Cargo / Goods in Transit',
  'Cyber',
  'Group Medical',
  'Group Life',
  // Module 3 item 0 — what an INDIVIDUAL may be recommended (owner decision 214 row 13). A home is
  // not here because it is the «Property All Risks (Fire)» already in the list.
  'Motor Comprehensive',
  'Individual Medical',
  'Individual Life',
  'Travel',
  'Personal Accident',
  // Owner decision 252 item 10 — life annuities, which no question led to.
  'Pension / Annuity',
] as const;

export type CoverageLine = (typeof COVERAGE_LINES)[number];

/**
 * `choice` is one of the options and `choices` is any number of them; `date` is `YYYY-MM-DD`; `money`
 * is a decimal STRING in dinars (`meta/lex/money-decimal-jod.md` — never a float).
 */
export type QuestionType =
  'boolean' | 'number' | 'choice' | 'choices' | 'text' | 'date' | 'money';

export type CustomerKind = 'INDIVIDUAL' | 'CORPORATE';

export interface QuestionOption {
  value: string;
  label: string;
  labelAr: string;
}

export interface NeedsAssessmentQuestion {
  id: string;
  /**
   * 🔴 WHICH KIND OF CUSTOMER THIS QUESTION IS ABOUT — WALK FINDING L15.
   *
   * Her sentence: «an individual gets an individual's questionnaire». Every one of the thirteen
   * questions below asks about a BUSINESS — «هل يملك النشاطُ مقرّاً تجارياً», «كم عددُ العاملين
   * لديه», «هل يشغّل آلاتٍ متخصّصة» — and an INDIVIDUAL customer was handed all thirteen. An
   * officer sitting with a salaried person was reading them a commercial survey, and whatever
   * they answered became the input the recommendation is built from.
   *
   * ⛔ REQUIRED, for the same reason `promptAr` is: a fourteenth question is a COMPILE ERROR
   * until somebody decides who it is for, rather than one more business question an individual
   * silently inherits.
   */
  appliesTo: readonly CustomerKind[];
  /** Client-facing prompt — the web form renders these verbatim. */
  prompt: string;
  /**
   * The same question in Arabic — THE OWNER'S OWN WORDS, verbatim.
   *
   * REQUIRED, which is the whole point: the form rendered `{q.prompt}` unconditionally, so an
   * Arabic officer read ENGLISH questions aloud to a Jordanian client on the screen that
   * decides which cover to recommend. No gate caught it — these strings arrive from the API at
   * runtime and `hardcoded-ui-english.py` reads SOURCE, so it cannot see any server-supplied
   * display string. Making this required means a fourteenth question is a COMPILE ERROR until
   * somebody decides its Arabic, rather than one more English question in an Arabic interview.
   *
   * A PAIR ON THE WIRE, not thirteen i18n keys. That is the established shape for bilingual
   * reference DATA here (`InsuranceLineSeed.nameEn`/`nameAr`, `Role`, `Branch`,
   * `DocumentTemplate`), and it leaves nothing to keep in parity — where keys would need a
   * cross-package guard over two lists and would render NOTHING through `t(undefined)` if one
   * were missed. Decision 45 moved `meaning` OFF the wire for the opposite case: an enum whose
   * vocabulary already lived in the i18n tree, where a second copy could drift.
   *
   * PINNED BY HASH in `needs-assessment.config.spec.ts` — her prose, so a reword fails by name.
   */
  promptAr: string;
  type: QuestionType;
  /** For `choice` and `choices` only. */
  options?: readonly QuestionOption[];
  /**
   * Asked only when the named question was answered with this value (or, for `choices`, includes it).
   * An answer sent for a question that is not asked is dropped, never stored.
   */
  showWhen?: { questionId: string; answer: string | boolean };
  /** A box that belongs to the question above it — «ومتى ينتهي؟» — drawn under it, not as its own. */
  partOf?: string;
  /**
   * Written after assessments existed that were asked nothing of it: one that names no version of the office's
   * questionnaire is read without it (owner decision 252 item 1).
   */
  later?: boolean;
  /** May be left empty: a customer who does not know the figure is not made to invent one. */
  optional?: boolean;
}

/**
 * TWO SETS, AND THEY SHARE NO QUESTION — walk finding L15 and owner decision 214 row 13.
 *
 * The thirteen are about a BUSINESS: premises, stock, staff, machinery, a fleet. The eight are the
 * owner's own words for an individual, in her order; ⛔ none asks about health, which is her rule.
 */
const CORPORATE_ONLY = ['CORPORATE'] as const;
const INDIVIDUAL_ONLY = ['INDIVIDUAL'] as const;

/** The questionnaire. `id`s are the keys of `NeedsAssessment.questionnaireAnswers`. */
export const NEEDS_ASSESSMENT_QUESTIONS: readonly NeedsAssessmentQuestion[] = [
  {
    id: 'ownsOrLeasesPremises',
    prompt: 'Does the business own or lease commercial premises?',
    promptAr: 'هل يملك النشاطُ مقرّاً تجارياً أو يستأجره؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'holdsPhysicalStock',
    prompt: 'Does it hold physical stock, inventory or contents of value?',
    promptAr: 'هل يحتفظ بمخزونٍ أو بضاعةٍ أو محتوياتٍ ذاتِ قيمة؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'revenueDependsOnPremises',
    prompt:
      'Would physical damage to the premises interrupt revenue for a meaningful period?',
    promptAr: 'لو أصاب المقرَّ ضررٌ مادّيّ، هل يتوقّف الدخلُ مدّةً مؤثِّرة؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'operatesSpecialisedMachinery',
    prompt: 'Does it operate specialised plant or machinery?',
    promptAr: 'هل يشغّل آلاتٍ أو معدّاتٍ متخصّصة؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'employeeCount',
    prompt: 'How many people does it employ?',
    promptAr: 'كم عددُ العاملين لديه؟',
    type: 'number',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'publicVisitsPremises',
    prompt: 'Do members of the public or visitors attend its premises?',
    promptAr: 'هل يزور الجمهورُ أو الزوّارُ مقرَّه؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'manufacturesOrSuppliesProducts',
    prompt: 'Does it manufacture, import, or supply physical products?',
    promptAr: 'هل يصنع أو يستورد أو يورّد منتجاتٍ ماديّة؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'providesProfessionalAdvice',
    prompt: 'Does it provide professional advice or services for a fee?',
    promptAr: 'هل يقدّم استشاراتٍ أو خدماتٍ مهنيّةً بأجر؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'operatesVehicleFleet',
    prompt: 'Does it operate a fleet of vehicles?',
    promptAr: 'هل يشغّل أسطولَ مركبات؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'movesGoodsByTransport',
    prompt: 'Does it move goods by road, sea or air?',
    promptAr: 'هل ينقل بضائعَ برّاً أو بحراً أو جوّاً؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'handlesPersonalOrPaymentData',
    prompt:
      'Does it hold personal or payment-card data, or depend on IT systems to operate?',
    promptAr:
      'هل يحتفظ ببياناتٍ شخصيةٍ أو بياناتِ بطاقاتِ دفع، أو يعتمد على أنظمةٍ معلوماتيةٍ في عمله؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'wantsStaffMedicalCover',
    prompt: 'Does it want to provide group medical cover for staff?',
    promptAr: 'هل يرغب بتأمينٍ صحيٍّ جماعيٍّ لموظَّفيه؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },
  {
    id: 'wantsStaffLifeCover',
    prompt: 'Does it want to provide group life cover for staff?',
    promptAr: 'هل يرغب بتأمينِ حياةٍ جماعيٍّ لموظَّفيه؟',
    type: 'boolean',
    appliesTo: CORPORATE_ONLY,
  },

  // ── the eight for an individual ──────────────────────────────────────────────────────────────
  {
    id: 'wantsToInsure',
    prompt: 'What do you want to insure?',
    promptAr: 'ما الذي تريد تأمينه؟',
    type: 'choices',
    options: [
      { value: 'vehicle', label: 'Vehicle', labelAr: 'مركبة' },
      { value: 'health', label: 'Health', labelAr: 'صحي' },
      { value: 'life', label: 'Life', labelAr: 'حياة' },
      { value: 'home', label: 'Home', labelAr: 'منزل' },
      { value: 'travel', label: 'Travel', labelAr: 'سفر' },
      {
        value: 'personal_accident',
        label: 'Personal accident',
        labelAr: 'حوادث شخصية',
      },
      { value: 'other', label: 'Something else', labelAr: 'غير ذلك' },
    ],
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'whoIsCovered',
    prompt: 'Who will the insurance cover?',
    promptAr: 'من الذي سيشمله التأمين؟',
    type: 'choices',
    options: [
      { value: 'customer', label: 'The customer', labelAr: 'العميل' },
      { value: 'spouse', label: 'Spouse', labelAr: 'الزوج أو الزوجة' },
      { value: 'children', label: 'Children', labelAr: 'الأبناء' },
      { value: 'parents', label: 'Parents', labelAr: 'الوالدان' },
    ],
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'vehicleTypeAndYear',
    prompt: 'What type of vehicle is it, and what year was it made?',
    promptAr: 'ما نوع المركبة وسنة صنعها؟',
    type: 'text',
    showWhen: { questionId: 'wantsToInsure', answer: 'vehicle' },
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'homeOwnership',
    prompt: 'Is the home owned or rented, and what is its approximate value?',
    promptAr: 'هل المنزل ملك أم إيجار؟ وما قيمته التقريبية؟',
    type: 'choice',
    options: [
      { value: 'owned', label: 'Owned', labelAr: 'ملك' },
      { value: 'rented', label: 'Rented', labelAr: 'إيجار' },
    ],
    showWhen: { questionId: 'wantsToInsure', answer: 'home' },
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'homeApproximateValue',
    prompt: 'Approximate value (JOD)',
    promptAr: 'القيمة التقريبية (دينار)',
    type: 'money',
    partOf: 'homeOwnership',
    optional: true,
    showWhen: { questionId: 'wantsToInsure', answer: 'home' },
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'hasCurrentInsurance',
    prompt:
      'Do you have insurance in force now? With which company, and when does it end?',
    promptAr: 'هل لديك تأمين سارٍ حالياً؟ مع أي شركة، ومتى ينتهي؟',
    type: 'boolean',
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'currentInsurerName',
    prompt: 'Company',
    promptAr: 'الشركة',
    type: 'text',
    partOf: 'hasCurrentInsurance',
    optional: true,
    showWhen: { questionId: 'hasCurrentInsurance', answer: true },
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'currentInsuranceEndsOn',
    prompt: 'End date',
    promptAr: 'تاريخ الانتهاء',
    type: 'date',
    partOf: 'hasCurrentInsurance',
    optional: true,
    showWhen: { questionId: 'hasCurrentInsurance', answer: true },
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'claimedInLastThreeYears',
    prompt: 'Have you made a claim in the last three years?',
    promptAr: 'هل قدّمت مطالبة خلال السنوات الثلاث الماضية؟',
    type: 'boolean',
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'travelsRegularly',
    prompt: 'Do you travel outside Jordan regularly?',
    promptAr: 'هل تسافر خارج الأردن بانتظام؟',
    type: 'boolean',
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'wantsRegularIncome',
    prompt:
      'Do you want a regular income of your own later, such as in retirement, in return for what you pay now?',
    promptAr:
      'هل تريد دخلاً منتظماً لك في المستقبل، عند التقاعد مثلاً، مقابل ما تدفعه الآن؟',
    type: 'boolean',
    later: true,
    appliesTo: INDIVIDUAL_ONLY,
  },
  {
    id: 'annualBudget',
    prompt: 'What is your approximate yearly budget for insurance?',
    promptAr: 'ما الميزانية السنوية التقريبية للتأمين؟',
    type: 'money',
    optional: true,
    appliesTo: INDIVIDUAL_ONLY,
  },
] as const;

/** Upper bound on the employee-count answer — a generous ceiling that still
 * catches a fat-fingered value that would otherwise sail through as a valid
 * number. */
const MAX_EMPLOYEE_COUNT = 1_000_000;

/** The longest free-text answer kept. */
const MAX_TEXT_ANSWER = 200;

export type QuestionnaireAnswer = boolean | number | string | string[];
export type QuestionnaireAnswers = Record<string, QuestionnaireAnswer>;

/** Is this question asked, given what has been answered so far? */
export function isAsked(
  question: NeedsAssessmentQuestion,
  answers: Record<string, unknown>,
): boolean {
  if (!question.showWhen) return true;
  const given = answers[question.showWhen.questionId];
  return Array.isArray(given)
    ? given.includes(question.showWhen.answer)
    : given === question.showWhen.answer;
}

/** Nothing was said: absent, null, an empty box or no ticked option. */
function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

function parseAnswer(
  question: NeedsAssessmentQuestion,
  value: unknown,
): QuestionnaireAnswer {
  const at = `questionnaireAnswers["${question.id}"]`;
  switch (question.type) {
    case 'boolean':
      if (typeof value === 'boolean') return value;
      throw new BadRequestException(
        refusal('ANSWER_MUST_BE_YES_OR_NO', `${at} must be a boolean.`),
      );
    case 'number':
      if (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= MAX_EMPLOYEE_COUNT
      )
        return value;
      throw new BadRequestException(
        refusal(
          'ANSWER_MUST_BE_A_WHOLE_NUMBER',
          `${at} must be a whole number between 0 and ${MAX_EMPLOYEE_COUNT}.`,
          { الأعلى: MAX_EMPLOYEE_COUNT },
        ),
      );
    case 'choice':
    case 'choices': {
      const allowed = (question.options ?? []).map((o) => o.value);
      const sent: unknown[] =
        question.type === 'choice'
          ? [value]
          : Array.isArray(value)
            ? value
            : [undefined];
      const wrong = sent.some(
        (v) => typeof v !== 'string' || !allowed.includes(v),
      );
      if (wrong) {
        throw new BadRequestException(
          refusal(
            'ANSWER_NOT_ONE_OF_THE_OPTIONS',
            `${at} must be from: ${allowed.join(', ')}.`,
          ),
        );
      }
      // In the question's own order and once each, whatever order the ticks arrived in.
      return question.type === 'choice'
        ? (value as string)
        : allowed.filter((o) => sent.includes(o));
    }
    case 'text': {
      const text = typeof value === 'string' ? value.trim() : '';
      if (text !== '' && text.length <= MAX_TEXT_ANSWER) return text;
      throw new BadRequestException(
        refusal(
          'ANSWER_TEXT_TOO_LONG',
          `${at} must be text of at most ${MAX_TEXT_ANSWER} characters.`,
          { الأعلى: MAX_TEXT_ANSWER },
        ),
      );
    }
    case 'date':
      if (typeof value === 'string' && isRealDate(value)) return value;
      throw new BadRequestException(
        refusal(
          'ANSWER_DATE_NOT_READABLE',
          `${at} must be a real date written YYYY-MM-DD.`,
        ),
      );
    case 'money':
      if (typeof value === 'string' && /^\d{1,12}(\.\d{1,3})?$/.test(value))
        return value;
      throw new BadRequestException(
        refusal(
          'ANSWER_AMOUNT_NOT_READABLE',
          `${at} must be an amount in dinars with at most three decimals.`,
        ),
      );
  }
}

/** `2027-02-30` parses and becomes 2 March; the round trip is what refuses it. */
function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/**
 * Validates a raw `questionnaireAnswers` payload against ONE customer kind's
 * question set: every question that is asked must be answered (unless it is
 * optional), every answer must match its question's type, and there must be
 * no unknown keys — a question of the other kind is unknown here. Throws
 * `BadRequestException` with a specific message on the first problem — this
 * runs in the service, not as a class-validator decorator, because the shape
 * is driven by `NEEDS_ASSESSMENT_QUESTIONS` rather than a fixed DTO.
 */
export function parseQuestionnaireAnswers(
  raw: unknown,
  /** The questions that were asked, or the kind of customer whose system questions were. */
  asked: CustomerKind | readonly NeedsAssessmentQuestion[] = 'CORPORATE',
): QuestionnaireAnswers {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new BadRequestException(
      refusal(
        'ANSWERS_MUST_BE_KEYED_BY_QUESTION',
        'questionnaireAnswers must be an object keyed by question id.',
      ),
    );
  }
  const input = raw as Record<string, unknown>;
  const questions = typeof asked === 'string' ? questionsFor(asked) : asked;

  const known = new Set(questions.map((q) => q.id));
  const unknownKeys = Object.keys(input).filter((k) => !known.has(k));
  if (unknownKeys.length > 0) {
    throw new BadRequestException(
      refusal(
        'ANSWERS_HAVE_UNKNOWN_QUESTIONS',
        `questionnaireAnswers has unknown question id(s): ${unknownKeys.join(', ')}`,
      ),
    );
  }

  const answers: QuestionnaireAnswers = {};
  for (const question of questions) {
    if (!isAsked(question, answers)) continue;
    const value = input[question.id];
    if (isBlank(value)) {
      if (question.optional) continue;
      throw new BadRequestException(
        refusal(
          'ANSWER_IS_MISSING',
          `questionnaireAnswers is missing an answer for "${question.id}".`,
        ),
      );
    }
    answers[question.id] = parseAnswer(question, value);
  }
  return answers;
}

/** One mapping rule: given the validated answers, does this coverage line apply? */
interface CoverageRule {
  line: CoverageLine;
  applies: (a: QuestionnaireAnswers) => boolean;
}

const isYes = (v: QuestionnaireAnswer | undefined): boolean => v === true;
const wants = (a: QuestionnaireAnswers, what: string): boolean =>
  Array.isArray(a.wantsToInsure) && a.wantsToInsure.includes(what);

const COVERAGE_RULES: readonly CoverageRule[] = [
  {
    line: 'Property All Risks (Fire)',
    applies: (a) =>
      isYes(a.ownsOrLeasesPremises) ||
      isYes(a.holdsPhysicalStock) ||
      wants(a, 'home'),
  },
  {
    line: 'Business Interruption',
    applies: (a) => isYes(a.revenueDependsOnPremises),
  },
  {
    line: 'Machinery Breakdown',
    applies: (a) => isYes(a.operatesSpecialisedMachinery),
  },
  { line: 'Burglary', applies: (a) => isYes(a.holdsPhysicalStock) },
  {
    line: 'Workers Compensation',
    applies: (a) => typeof a.employeeCount === 'number' && a.employeeCount > 0,
  },
  { line: 'Public Liability', applies: (a) => isYes(a.publicVisitsPremises) },
  {
    line: 'Product Liability',
    applies: (a) => isYes(a.manufacturesOrSuppliesProducts),
  },
  {
    line: 'Professional Indemnity',
    applies: (a) => isYes(a.providesProfessionalAdvice),
  },
  { line: 'Motor Fleet', applies: (a) => isYes(a.operatesVehicleFleet) },
  {
    line: 'Marine Cargo / Goods in Transit',
    applies: (a) => isYes(a.movesGoodsByTransport),
  },
  { line: 'Cyber', applies: (a) => isYes(a.handlesPersonalOrPaymentData) },
  { line: 'Group Medical', applies: (a) => isYes(a.wantsStaffMedicalCover) },
  { line: 'Group Life', applies: (a) => isYes(a.wantsStaffLifeCover) },
  { line: 'Motor Comprehensive', applies: (a) => wants(a, 'vehicle') },
  { line: 'Individual Medical', applies: (a) => wants(a, 'health') },
  { line: 'Individual Life', applies: (a) => wants(a, 'life') },
  {
    line: 'Travel',
    applies: (a) => wants(a, 'travel') || isYes(a.travelsRegularly),
  },
  { line: 'Personal Accident', applies: (a) => wants(a, 'personal_accident') },
  { line: 'Pension / Annuity', applies: (a) => isYes(a.wantsRegularIncome) },
];

/**
 * Turns validated questionnaire answers into the recommended coverage list.
 * Deterministic and order-stable: lines come out in `COVERAGE_LINES`
 * declaration order regardless of rule evaluation order.
 */
export function deriveRecommendedCoverageLines(
  answers: QuestionnaireAnswers,
): string[] {
  const recommended = new Set(
    COVERAGE_RULES.filter((rule) => rule.applies(answers)).map((r) => r.line),
  );
  return COVERAGE_LINES.filter((line) => recommended.has(line));
}

/**
 * The questions that apply to one kind of customer — walk finding L15.
 *
 * ⚠️ A FUNCTION AND NOT TWO EXPORTED LISTS: two lists are two things to keep in step, and the
 * first question added to one and not the other is a customer asked a question meant for the
 * other kind. The tag lives on the question, where it cannot drift from it.
 */
export function questionsFor(
  customerType: CustomerKind,
): readonly NeedsAssessmentQuestion[] {
  return NEEDS_ASSESSMENT_QUESTIONS.filter((q) =>
    q.appliesTo.includes(customerType),
  );
}

/** The set an assessment that names no version was asked: the system's questions of its day. */
export const questionsOfItsDay = (kind: CustomerKind) =>
  questionsFor(kind).filter((q) => !q.later);

/**
 * Which set a STORED assessment answers. A draft captured before the individual's questions existed
 * holds a business survey for a person; it is read back with the questions it was asked, and never
 * with eight that nobody put to the customer.
 */
export function kindOfAnswers(answers: unknown): CustomerKind | null {
  if (typeof answers !== 'object' || answers === null) return null;
  const first = Object.keys(answers)[0];
  return (
    NEEDS_ASSESSMENT_QUESTIONS.find((q) => q.id === first)?.appliesTo[0] ?? null
  );
}
