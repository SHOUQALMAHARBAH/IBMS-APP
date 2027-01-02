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

/**
 * One way of writing for every word: with or without its marks, its hamza, its ta marbuta and the alef of
 * «علاجاً». Without it «أدويةً» was not «أدوية», and the question about them was graded as an ordinary one.
 */
const plainWords = (text: string): string =>
  text
    .normalize('NFKC')
    .replace(
      /[\u0610-\u061A\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/gu,
      '',
    )
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/[ىئی]/gu, 'ي')
    .replace(/ؤ/gu, 'و')
    .replace(/ک/gu, 'ك')
    .replace(/ة/gu, 'ه')
    .replace(/\s+/gu, ' ');

/** Words and expressions of a list, as `plainWords` leaves them. */
const any = (...words: string[]): string => plainWords(words.join('|'));

/** Letters and their marks; «؟» and «،» stand in the same block and end a word. */
const LETTER = '[\\u0620-\\u065F\\u066E-\\u06D3]';
const BEFORE = `(?<!${LETTER})[وف]?[بلك]?(?:ال|لل)?`;
const OWNER = '(?:ا|ه|ها|هم|ك|كم|ي|نا)?';
const SOME = `(?:${LETTER}+ ){0,3}`;

/** Whole words: «تصحيح» holds the letters of «صحي», «الحملة» those of «الحمل» and «انقلاب» those of «قلب». */
const HEALTH_WORDS = any(
  'صحية?|طبية?|طبيب|طبيبة|أطباء|مرض|أمراض|مريض|مريضة|مرضية?|جراحات?|جراحة|جراحية?|أدوية|أدويت|دواء|دوائية?',
  'إعاقات?|إعاقة|إعاقت|معاق|معاقة|مدخن|مدخنة|مدخنين|[تي]دخن|[تي]دخنون|تدخين|كحولية|تشخيص|وراثية?',
  'فحوصات|فحوص|تحاليل|سكري|مزمن|مزمنة|سرطان|سرطانية|ورم|أورام|جلطة|جلطات|صرع|كبد|قلب|قلبية?|شلل',
  'علاج|علاجية?|علاجات|مستشفى|مستشفيات|مشفى|عيادة|عقلية?|نفسية|عقاقير|مخدرات|[تي]?تعاطى|لقاح|لقاحات|تطعيم',
  'حساسية|إجهاض|عقم|دم|حامل|حوامل|[تي]عاني|[تي]عانون|عانى|عانيت|عانيتم|أصبت|أصبتم',
);
/** What is about his health only in these words: «ضغط الإطارات» and «عملية التحويل» are not. */
const HEALTH_PHRASES = any(
  'الصحة(?! والسلامة)|صحت(ه|ها|هم|ك|كم|ي|نا)|الكحول|النفسي|الطول|الوزن|طول(ه|ها|ك)|وزن(ه|ها|ك)|الحمل',
  'ضغط (ال)?دم|(مرض|ارتفاع|انخفاض|مشاكل) (في |ب)?(ال)?ضغط|(ال)?ضغط (،|و|أو|/|و/أو) ?(ال)?سكر',
  '(سكر|سكري) (في |ب)?(ال)?دم|(مرض|ارتفاع|مشاكل) (في |ب)?(ال)?سكر',
  '(فشل|غسيل|زراعة|زراعه|التهاب|قصور|حصى|مشاكل) (في |ب)?(ال)?(كلى|كلوي|كلية)',
  'ضعف (في |ب)?(ال)?(نظر|بصر|سمع)|ولادة (قيصرية|سابقة)|سبب (ال)?وفاة|نقص (ال)?مناعة|(ال)?ربو|ذبحة صدرية|سكتة دماغية',
);
const NOT_AN_OPERATION = any(
  'نقل|تحويل|شراء|بيع|دفع|تدقيق|صيانة|إصلاح|ترميم|فحص|تحميل|تفريغ|إنتاج|استيراد|تصدير|بنكية|مالية|تجارية|تشغيل|تقييم|إتلاف',
);
const HEALTH = new RegExp(
  `${BEFORE}(?:${HEALTH_WORDS})${OWNER}(?!${LETTER})` +
    `|${BEFORE}(?:${HEALTH_PHRASES})(?!${LETTER})` +
    // «هل أُجريت لك عملية؟», «هل خضعت لعملية؟»
    `|(?<!${LETTER})(?:${any('أجري|أجريت|أجريتم|إجراء|خضع|خضعت|خضعتم|يخضع|تخضع|خضوع')})${OWNER} ${SOME}[بل]?(?:ال|لل)?(?:${any('عملية|عمليات')})(?!${LETTER})(?! ?(?:ال)?(?:${NOT_AN_OPERATION}))` +
    `|(?:${any('تتناول|يتناول|تناول|تأخذ|يأخذ')}) ${SOME}(?:${any('حبوب|مسكنات')})${OWNER}(?!${LETTER})` +
    `|(?:${any('عدد|كم')}) ${SOME}(?:ال)?(?:${any('سجائر|سيجارة')})(?!${LETTER})` +
    `|(?:${any('تعاني|يعاني|لديك|لديه|نسبة|درجة')}) ${SOME}(?:ال)?${any('عجز')}(?!${LETTER})(?! (?:ال)?${any('مالي')})` +
    `|${BEFORE}${any('مصاب|مصابة')} ب` +
    '|\\b(health|medical|medicines?|disease|illness|sick(ness)?|surger(y|ies)|surgical|medication|disab(ility|led)|smok(e|ed|er|ing)|height|weight|diagnos(is|ed)|pregnan(t|cy)|diabet(es|ic)|blood|hypertension|cancer|tumou?r|hospitali[sz](ed|ation)|admitted to (a |the )?hospital|chronic|heart|asthma|epilepsy|mental|alcohol|doctor|physician|under(gone|went) [a-z ]{0,20}operation|(receiv|under|medical )[a-z ]{0,20}treatment)\\b',
  'iu',
);
/**
 * «تأمين صحي» is a product and «شركة تأمين صحي» a company, and «بيانات حساسة (صحية، مالية)» names kinds of
 * data: none of them says how anybody is. Nor does who holds a policy, or what a building is used for.
 */
const NOT_ABOUT_HEALTH = new RegExp(
  [
    any('(التأمين|تأمين|التأميني|التغطية|تغطية) (ال)?(صحية|صحي|طبي)'),
    any('بيانات[^()]*\\([^)]*\\)'),
    any(
      '(حامل|حاملة) (ال)?(وثيقة|بوليصة|رخصة|بطاقة|هوية|جواز|سند|تفويض|شهادة|جنسية|أسهم|سهم|عقد)',
      '(ال)?حمل (ال)?(كهربائي|زائد|أقصى|إنشائي)',
      '(ال)?(وزن|طول) (ال)?(إجمالي|كلي|قائم|فارغ|مركبة|شاحنة|بضاعة|حمولة|مبنى|قارب|سفينة|يخت)',
      '(في |ب)?قلب (المدينة|العاصمة|عمان|البلد|السوق|المحرك)',
      'علاج (ال)?(خطر|مخاطر|مياه|خلل|أسباب|سبب|مشكلة|مشاكل|ثغرات|خشب|ملاحظات|شكوى)',
      'تشخيص (ال)?(عطل|أعطال|خلل|مشكلة)',
      '[تي]?عاني (ال)?(مبنى|عقار|مشروع|مؤسسة|مركبة|بناء|موقع|سقف|منشأة|شركة|نظام|سيارة|آلة|معدة)',
      '(درجة|مستوى|تصنيف) (ال)?حساسية|حساسية (ال)?(بيانات|معلومات|سجلات|وثائق|ملفات)',
      '(نوع|طبيعة|استخدام|استعمال) (ال)?(نشاط|عمل|مبنى|منشأة|مشروع|عقار|موقع)[^؟?]{0,30} (ال)?(مستشفى|مشفى|عيادة)',
      'أقرب (مستشفى|مشفى|عيادة)',
      '\\([^)]*(مدرسة|فندق|مصنع|مكتب|متجر|مستودع)[^)]*\\)',
    ),
    'health insurance|medical insurance|(gross|net|vehicle|total) weight|(building|vehicle|ceiling) height|heart of',
  ].join('|'),
  'giu',
);
const NATIONAL_NUMBER = new RegExp(
  `${any('رقم(ه|ها|ك|كم)? (ال)?(وطني|قومي|شخصي|مدني)|رقم (ال)?(هوية|جواز|إقامة|بطاقة (ال)?(شخصية|أحوال)|ضمان (ال)?اجتماعي)')}|national (id|number)|passport (no|number)|(?<!vehicle )\\bid (no|number)\\b|social security`,
  'iu',
);
const IDENTITY_PAPER = new RegExp(
  `${any('هوية(?! (ال)?(تجارية|بصرية|مركبة))|جواز (ال)?سفر|جوازات|(?<=صورة |صورة عن |نسخة |نسخة عن |صورة من |نسخة من )(ال)?جواز|بطاقة (ال)?شخصية')}|\\bid card\\b|passport`,
  'iu',
);
const MONEY_OF_A_PERSON = new RegExp(
  `${any('الدخل|دخل(ه|ها|ك|ي)? (ال)?(شهري|سنوي)|(مصدر|مصادر|متوسط|مقدار|قيمة|حجم|كشف) (ال)?(دخل|أموال|ثروة)|راتب|رواتب')}` +
    `|${any('رقم (ال)?حساب|رقم حساب(ه|ها|ك)|كشف (ال)?حساب|حساب(ه|ها|ك)? (ال)?(بنكي|مصرفي)|آيبان|بطاقة (ال)?(دفع|ائتمان)')}` +
    '|IBAN|income|salary|salaries|wages|source of funds|bank account|credit card',
  'iu',
);
const OFFICE_FACT = new RegExp(
  `${any('اسم الوسيط المعتمد|ترخيص الوسيط|اسم المكتب|رقم ترخيص المكتب')}|broker('s)? (name|licen)`,
  'iu',
);
const PERSONAL = new RegExp(
  `${any('الاسم|اسم|عنوان|هاتف|جوال|البريد|الميلاد|الجنسية|الجنس|المهنة|رخصة|رخص|اللوحة|الشاصي|القرابة|المستفيد|الاستحقاق|السجل التجاري|الضريبي|توقيع')}` +
    `|(?<!${LETTER})(?:${any('ميلاد|جنسية|جنسيته|جنسيتك|مهنة|مهنته|مهنتك|قرابة|مستفيد|مستفيدين')})(?!${LETTER})` +
    '|\\bname\\b|address|phone|mobile|e-?mail|birth|nationality|gender|occupation|licen[cs]e|plate|chassis|vin\\b|beneficiar|signature',
  'iu',
);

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

const LIFE = new RegExp(
  `${any('(تأمين|التأمين|وثيقة|وثائق) (على )?(ال)?حياة')}|life (insurance|assurance|policy)`,
  'iu',
);

/** The name of a form or of one of its sections: here «تأمين صحي» does say what it asks about. */
export const namesHealthOrLife = (title: string): boolean => {
  const words = plainWords(title);
  return HEALTH.test(words) || LIFE.test(words);
};

export function proposeGrade(thing: GradedThing): ProposedGrade {
  const own = plainWords(`${thing.label} ${thing.hint ?? ''}`);
  const section = plainWords(thing.section ?? '');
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
