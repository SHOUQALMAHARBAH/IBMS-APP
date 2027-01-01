import type { DataClassification } from '@ibms/db';

/**
 * OWNER DECISION 252/6 — EVERY FIELD OF EVERY FORM HAS A GRADE, ONE OF FOUR.
 *
 * The system proposes it from what the field is; the office may make it stricter, and never looser
 * than what the system fixes for health data and for a national number. The names of the grades are
 * decision 252's; what belongs to each is the office's own standard (PRIV-STD-02, 6.1 and 6.2).
 */
export const GRADES: readonly DataClassification[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];

const rank = (grade: DataClassification): number => GRADES.indexOf(grade);

export const stricter = (
  a: DataClassification,
  b: DataClassification,
): DataClassification => (rank(a) >= rank(b) ? a : b);

export const isLooser = (
  grade: DataClassification,
  than: DataClassification,
): boolean => rank(grade) < rank(than);

/** Kept encrypted at rest. The top grade is also opened by its own code with a written reason. */
export const isKeptEncrypted = (grade: DataClassification): boolean =>
  rank(grade) >= rank('CONFIDENTIAL');

export const needsReasonToOpen = (grade: DataClassification): boolean =>
  grade === 'HIGHLY_CONFIDENTIAL';

/** Whole words: «تصحيح» holds the letters of «صحي», and «الحملة» those of «الحمل». */
const HEALTH_WORDS =
  'صحي|صحّي|صحية|الصحة|طبي|طبية|طبيب|مرض|مرضية|أمراض|امراض|مريض|جراحية|جراحة|أدوية|ادوية|دواء|إعاقة|اعاقة|مدخن|مدخّن|تدخّن|تدخن|تدخين|الكحول|الطول|الوزن|التشخيص|تشخيص|وراثية|حامل|الحمل|فصيلة الدم|فحوصات';
/** Letters and their marks; «؟» and «،» stand in the same block and end a word. */
const LETTER = '[\\u0620-\\u065F\\u066E-\\u06D3]';
const HEALTH = new RegExp(
  `(?<!${LETTER})(?:[وبلف]?(?:ال|لل)?)(?:${HEALTH_WORDS})(?!${LETTER})` +
    '|\\b(health|medical|disease|surger(y|ies)|medication|disability|smok(er|ing)|height|weight|diagnosis|pregnan(t|cy))\\b',
  'iu',
);
/**
 * «تأمين صحي» is a product and «شركة تأمين صحي» a company, and «بيانات حساسة (صحية، مالية)» names kinds of
 * data: none of them says how anybody is.
 */
const NOT_ABOUT_HEALTH =
  /(التأمين|تأمين|التأميني|التغطية|تغطية)\s+(ال)?(صحية|صحي|طبي)|بيانات[^()]*\([^)]*\)|health insurance|medical insurance/giu;
const NATIONAL_NUMBER =
  /الرقم الوطني|رقم الهوية|رقم جواز|الرقم الشخصي|national (id|number)|passport (no|number)/iu;
const IDENTITY_PAPER = /الهوية|جواز السفر|\bid card\b|passport/iu;
const MONEY_OF_A_PERSON =
  /الدخل|الراتب|راتب|مصدر الأموال|كشف حساب|رقم الحساب|آيبان|IBAN|بطاقة الدفع|income|salary|source of funds|bank account/iu;
const OFFICE_FACT =
  /اسم الوسيط المعتمد|ترخيص الوسيط|اسم المكتب|رقم ترخيص المكتب|broker('s)? (name|licen)/iu;
const PERSONAL =
  /الاسم|اسم|عنوان|هاتف|جوال|البريد|الميلاد|الجنسية|الجنس|المهنة|رخصة|رخص|اللوحة|الشاصي|القرابة|المستفيد|الاستحقاق|السجل التجاري|الضريبي|توقيع|\bname\b|address|phone|mobile|e-?mail|birth|nationality|gender|occupation|licen[cs]e|plate|chassis|vin\b|beneficiar|signature/iu;

export interface GradedThing {
  label: string;
  hint?: string | null;
  /** The title of the section it stands in: «الإقرار الصحي» makes its plain questions health ones. */
  section?: string | null;
  kind: string;
  dataType?: string | null;
}

export interface ProposedGrade {
  grade: DataClassification;
  /** The least the system allows, whatever the office chooses. */
  floor: DataClassification | null;
}

const speaksOfHealth = (words: string): boolean =>
  HEALTH.test(words.replace(NOT_ABOUT_HEALTH, ' '));

export function proposeGrade(thing: GradedThing): ProposedGrade {
  const own = `${thing.label} ${thing.hint ?? ''}`;
  const section = thing.section ?? '';
  if (
    speaksOfHealth(own) ||
    (speaksOfHealth(section) && thing.kind === 'FIELD')
  ) {
    return { grade: 'HIGHLY_CONFIDENTIAL', floor: 'HIGHLY_CONFIDENTIAL' };
  }
  // PRIV-STD-02, the quick reference: the number is confidential and a scan of the card is above it.
  if (thing.kind === 'ATTACHMENT' && IDENTITY_PAPER.test(own)) {
    return { grade: 'HIGHLY_CONFIDENTIAL', floor: 'CONFIDENTIAL' };
  }
  if (NATIONAL_NUMBER.test(own)) {
    return { grade: 'CONFIDENTIAL', floor: 'CONFIDENTIAL' };
  }
  if (MONEY_OF_A_PERSON.test(own)) {
    return { grade: 'HIGHLY_CONFIDENTIAL', floor: null };
  }
  if (OFFICE_FACT.test(own)) return { grade: 'PUBLIC', floor: null };
  // What a person writes freely may hold anything about anybody.
  if (
    PERSONAL.test(own) ||
    thing.kind !== 'FIELD' ||
    thing.dataType === 'LONG_TEXT'
  ) {
    return { grade: 'CONFIDENTIAL', floor: null };
  }
  return { grade: 'INTERNAL', floor: null };
}
