import { BadRequestException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * Process 5 — the structured "what risks do you face" questionnaire and the
 * deterministic mapping from its answers to a recommended coverage list.
 *
 * The question set is a fixed config, not an admin-editable form builder —
 * making the questionnaire itself configurable at runtime is out of scope
 * for this backlog item (see README § Known gaps, Part C #5). The mapping is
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
] as const;

export type CoverageLine = (typeof COVERAGE_LINES)[number];

export type QuestionType = 'boolean' | 'number';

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
  appliesTo: readonly ('INDIVIDUAL' | 'CORPORATE')[];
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
}

/**
 * 🔴 EVERY QUESTION IN THIS FILE IS ABOUT A BUSINESS — MEASURED, WALK FINDING L15.
 *
 * All thirteen are phrased about «it»: premises, stock, staff, machinery, a vehicle fleet, goods
 * in transit, professional advice, group medical and life cover. Not one of them can be asked of
 * a salaried individual, and the form asked an individual all thirteen.
 *
 * ⛔ AND THE INDIVIDUAL'S QUESTIONS ARE NOT WRITTEN HERE. A question a client is read aloud is a
 * sentence the OWNER words — decision 180 ruling 1 gives the engineer refusals and errors, not
 * prompts — and `promptAr`'s own docblock already says a new question is a compile error until
 * somebody decides its Arabic. ⟶ So the set for an individual is EMPTY, the api REFUSES rather
 * than handing over a business survey, and the questions themselves are a reported empty cell in
 * `docs/questions-for-owner-after-77.md`.
 */
const CORPORATE_ONLY = ['CORPORATE'] as const;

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
] as const;

const QUESTIONS_BY_ID = new Map(
  NEEDS_ASSESSMENT_QUESTIONS.map((q) => [q.id, q]),
);

/** Upper bound on the employee-count answer — a generous ceiling that still
 * catches a fat-fingered value that would otherwise sail through as a valid
 * number. */
const MAX_EMPLOYEE_COUNT = 1_000_000;

export type QuestionnaireAnswers = Record<string, boolean | number>;

/**
 * Validates a raw `questionnaireAnswers` payload against the question set:
 * every question must be answered, every answer must match its question's
 * type, and there must be no unknown keys. Throws `BadRequestException` with
 * a specific message on the first problem — this runs in the service, not as
 * a class-validator decorator, because the shape is driven by
 * `NEEDS_ASSESSMENT_QUESTIONS` rather than a fixed DTO.
 */
export function parseQuestionnaireAnswers(raw: unknown): QuestionnaireAnswers {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new BadRequestException(
      refusal(
        'ANSWERS_MUST_BE_KEYED_BY_QUESTION',
        'questionnaireAnswers must be an object keyed by question id.',
      ),
    );
  }
  const input = raw as Record<string, unknown>;

  const unknownKeys = Object.keys(input).filter((k) => !QUESTIONS_BY_ID.has(k));
  if (unknownKeys.length > 0) {
    throw new BadRequestException(
      refusal(
        'ANSWERS_HAVE_UNKNOWN_QUESTIONS',
        `questionnaireAnswers has unknown question id(s): ${unknownKeys.join(', ')}`,
      ),
    );
  }

  const answers: QuestionnaireAnswers = {};
  for (const question of NEEDS_ASSESSMENT_QUESTIONS) {
    const value = input[question.id];
    if (value === undefined || value === null) {
      throw new BadRequestException(
        refusal(
          'ANSWER_IS_MISSING',
          `questionnaireAnswers is missing an answer for "${question.id}".`,
        ),
      );
    }
    if (question.type === 'boolean') {
      if (typeof value !== 'boolean') {
        throw new BadRequestException(
          refusal(
            'ANSWER_MUST_BE_YES_OR_NO',
            `questionnaireAnswers["${question.id}"] must be a boolean.`,
          ),
        );
      }
      answers[question.id] = value;
    } else {
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > MAX_EMPLOYEE_COUNT
      ) {
        throw new BadRequestException(
          refusal(
            'ANSWER_MUST_BE_A_WHOLE_NUMBER',
            `questionnaireAnswers["${question.id}"] must be a whole number between 0 and ${MAX_EMPLOYEE_COUNT}.`,
            { الأعلى: MAX_EMPLOYEE_COUNT },
          ),
        );
      }
      answers[question.id] = value;
    }
  }
  return answers;
}

/** One mapping rule: given the validated answers, does this coverage line apply? */
interface CoverageRule {
  line: CoverageLine;
  applies: (a: QuestionnaireAnswers) => boolean;
}

const isYes = (v: boolean | number | undefined): boolean => v === true;

const COVERAGE_RULES: readonly CoverageRule[] = [
  {
    line: 'Property All Risks (Fire)',
    applies: (a) =>
      isYes(a.ownsOrLeasesPremises) || isYes(a.holdsPhysicalStock),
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
  customerType: 'INDIVIDUAL' | 'CORPORATE',
): readonly NeedsAssessmentQuestion[] {
  return NEEDS_ASSESSMENT_QUESTIONS.filter((q) =>
    q.appliesTo.includes(customerType),
  );
}
