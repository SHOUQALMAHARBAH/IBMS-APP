import type { ImportSheet } from '@ibms/db';

/**
 * 🔴 THE CUSTOMER IMPORT TEMPLATE, AS DATA — owner decisions 208 and 213 («القالب نصمّمه نحن»).
 *
 * ONE list of columns, five readers, so they cannot disagree about a file:
 *
 *   1. the Excel file an office downloads (`import-workbook.writer.ts`), its headings, its pick-lists,
 *      its example row and its instructions sheet;
 *   2. the reader of the file that comes back (`import-workbook.reader.ts`);
 *   3. the rules a row is checked against (`import-row.config.ts`);
 *   4. the form that corrects a refused row on screen;
 *   5. the file that carries the refused rows alone.
 *
 * ⛔ A NEW FIELD ON THE CUSTOMER FILE IS ADDED HERE OR THE BUILD FAILS — `import-template.guard.spec.ts`
 * compares this list with the schema's own columns, in both directions.
 *
 * ⛔ DISABILITY AND CONSENT ARE ABSENT ON PURPOSE (208-ب, 208-ج) and the guard names both.
 *
 * The Arabic headings are the owner's own words where decisions 208 and 213 wrote them.
 */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 5_000;

/** A row whose first cell opens with this is the template's own example and is never imported. */
export const EXAMPLE_PREFIX = 'مثال:';

export type ImportListName =
  | 'countries'
  | 'legalForms'
  | 'entityKinds'
  | 'languages'
  | 'channels'
  | 'yesNo'
  | 'employees'
  | 'insurers'
  | 'lines';

export type ImportColumnKind =
  | 'text'
  | 'date'
  | 'list'
  | 'amount'
  | 'percent'
  /** Several names in one cell, separated by «،» or a new line. */
  | 'names';

/**
 * How much a cell matters.
 *   ROW  — without it there is no customer (or owner) to write: the row is refused.
 *   FILE — the row lands and is marked «ملفه ناقص»; asked for before «اعرف عميلك» is approved.
 *   NO   — optional.
 */
export type ImportNeed = 'ROW' | 'FILE' | 'NO';

export interface ImportColumn {
  field: string;
  ar: string;
  en: string;
  kind: ImportColumnKind;
  list?: ImportListName;
  need: ImportNeed;
  /** The star in the heading: what the screen asks for too when a customer is entered by hand. */
  star?: boolean;
  /** A number: Arabic digits are read as 0-9. */
  digits?: boolean;
  /** Shortest and longest value the column takes — the same limits the screens' own forms hold. */
  min?: number;
  max?: number;
  /** Added after offices had filled the template: a file without the column is read as it was. */
  addedLater?: boolean;
  /** What it is, for the instructions sheet. */
  help: string;
  example: string;
}

export interface ImportSheetDefinition {
  sheet: ImportSheet;
  ar: string;
  en: string;
  columns: readonly ImportColumn[];
}

const OFFICIAL = 'كما في الوثيقة الرسمية.';
const DATE_HELP = 'سنة-شهر-يوم.';
const FROM_LIST = 'تُختار من القائمة.';

function personName(
  given: string,
  father: string,
  grandfather: string,
  family: string,
): ImportColumn[] {
  return [
    {
      field: 'givenName',
      ar: 'الاسم الأول',
      en: 'First name',
      kind: 'text',
      need: 'ROW',
      star: true,
      max: 150,
      help: OFFICIAL,
      example: given,
    },
    {
      field: 'fatherName',
      ar: 'اسم الأب',
      en: "Father's name",
      kind: 'text',
      need: 'NO',
      max: 150,
      help: OFFICIAL,
      example: father,
    },
    {
      field: 'grandfatherName',
      ar: 'اسم الجد',
      en: "Grandfather's name",
      kind: 'text',
      need: 'NO',
      max: 150,
      help: OFFICIAL,
      example: grandfather,
    },
    {
      field: 'familyName',
      ar: 'اسم العائلة',
      en: 'Family name',
      kind: 'text',
      need: 'ROW',
      star: true,
      max: 150,
      help: OFFICIAL,
      example: family,
    },
  ];
}

const NATIONALITY: ImportColumn = {
  field: 'nationality',
  ar: 'الجنسية',
  en: 'Nationality',
  kind: 'list',
  list: 'countries',
  need: 'FILE',
  star: true,
  help: `اسم البلد. ${FROM_LIST}`,
  example: 'الأردن',
};
const NATIONAL_NUMBER: ImportColumn = {
  field: 'nationalId',
  ar: 'الرقم الوطني',
  en: 'National number',
  kind: 'text',
  need: 'FILE',
  star: true,
  digits: true,
  min: 5,
  max: 40,
  help: 'للأردني: 10 أرقام. لغير الأردني اتركه فارغاً واكتب رقم جواز السفر.',
  example: '9901012345',
};
const PASSPORT_NUMBER: ImportColumn = {
  field: 'passportNumber',
  ar: 'رقم جواز السفر',
  en: 'Passport number',
  kind: 'text',
  need: 'FILE',
  digits: true,
  min: 5,
  max: 40,
  help: 'لغير الأردني بدل الرقم الوطني.',
  example: '',
};
const COUNTRY: ImportColumn = {
  field: 'country',
  ar: 'البلد',
  en: 'Country',
  kind: 'list',
  list: 'countries',
  need: 'FILE',
  help: `بلد الإقامة أو المقر. ${FROM_LIST}`,
  example: 'الأردن',
};
const PURPOSE: ImportColumn = {
  field: 'relationshipPurpose',
  ar: 'الغرض من علاقة العمل',
  en: 'Purpose of the relationship',
  kind: 'text',
  need: 'FILE',
  min: 3,
  max: 500,
  help: 'لماذا يتعامل العميل مع المكتب.',
  example: 'تأمين مركبات الشركة',
};
/** The columns that close both customer sheets. */
const CONTACT: readonly ImportColumn[] = [
  {
    field: 'contactPhone',
    ar: 'الهاتف',
    en: 'Phone',
    kind: 'text',
    need: 'FILE',
    star: true,
    digits: true,
    min: 4,
    max: 40,
    help: 'مع رمز البلد أو بدونه.',
    example: '0790000000',
  },
  {
    field: 'contactEmail',
    ar: 'البريد الإلكتروني',
    en: 'Email',
    kind: 'text',
    need: 'FILE',
    star: true,
    max: 254,
    help: 'بريد واحد.',
    example: 'name@example.com',
  },
];
const PREFERENCES: readonly ImportColumn[] = [
  {
    field: 'taxRegistrationNumber',
    ar: 'الرقم الضريبي',
    en: 'Tax number',
    kind: 'text',
    need: 'NO',
    digits: true,
    max: 100,
    help: 'إن وُجد.',
    example: '12345678',
  },
  {
    field: 'languagePreference',
    ar: 'لغة التواصل',
    en: 'Preferred language',
    kind: 'list',
    list: 'languages',
    need: 'NO',
    star: true,
    help: 'إن تُركت فارغة سُجّلت العربية.',
    example: 'العربية',
  },
  {
    field: 'preferredContactChannel',
    ar: 'وسيلة التواصل المفضّلة',
    en: 'Preferred contact channel',
    kind: 'list',
    list: 'channels',
    need: 'NO',
    help: FROM_LIST,
    example: 'مكالمة',
  },
  {
    field: 'responsibleEmployee',
    ar: 'الموظف المسؤول',
    en: 'Responsible employee',
    kind: 'list',
    list: 'employees',
    need: 'NO',
    max: 254,
    help: 'اسم الموظف كما في النظام، أو بريده. إن لم يُعرَف صار العميل مع من استورد الملف.',
    example: '',
  },
];

export const IMPORT_SHEETS: readonly ImportSheetDefinition[] = [
  {
    sheet: 'INDIVIDUALS',
    ar: 'الأفراد',
    en: 'Individuals',
    columns: [
      ...personName('ليلى', 'أحمد', 'سالم', 'الخطيب'),
      NATIONALITY,
      NATIONAL_NUMBER,
      PASSPORT_NUMBER,
      {
        field: 'dateOfBirth',
        ar: 'تاريخ الميلاد',
        en: 'Date of birth',
        kind: 'date',
        need: 'FILE',
        star: true,
        help: DATE_HELP,
        example: '1990-05-17',
      },
      {
        field: 'placeOfBirth',
        ar: 'مكان الولادة',
        en: 'Place of birth',
        kind: 'text',
        need: 'FILE',
        min: 2,
        max: 150,
        help: 'المدينة.',
        example: 'عمّان',
      },
      ...CONTACT,
      {
        field: 'currentAddress',
        ar: 'العنوان الحالي',
        en: 'Current address',
        kind: 'text',
        need: 'FILE',
        min: 3,
        max: 500,
        help: 'حيث يسكن اليوم.',
        example: 'عمّان، شارع مكة، بناية 10',
      },
      {
        field: 'permanentAddress',
        ar: 'العنوان الدائم',
        en: 'Permanent address',
        kind: 'text',
        need: 'FILE',
        min: 3,
        max: 500,
        help: 'اكتبه حتى لو كان مثل الحالي.',
        example: 'عمّان، شارع مكة، بناية 10',
      },
      COUNTRY,
      { ...PURPOSE, example: 'تأمين مركبة' },
      ...PREFERENCES,
    ],
  },
  {
    sheet: 'COMPANIES',
    ar: 'الشركات',
    en: 'Companies',
    columns: [
      {
        field: 'legalName',
        ar: 'الاسم القانوني',
        en: 'Legal name',
        kind: 'text',
        need: 'ROW',
        star: true,
        max: 300,
        help: 'كما في السجل التجاري.',
        example: 'شركة النور للتجارة',
      },
      {
        field: 'entityKind',
        ar: 'نوع الجهة',
        en: 'Kind of entity',
        kind: 'list',
        list: 'entityKinds',
        need: 'NO',
        addedLater: true,
        help: 'إن تُركت فارغة سُجّلت شركة.',
        example: '',
      },
      {
        field: 'registrationNumber',
        ar: 'رقم السجل التجاري',
        en: 'Commercial registration number',
        kind: 'text',
        need: 'FILE',
        star: true,
        digits: true,
        max: 100,
        help: 'به يُربَط مالكو الشركة في ورقتهم.',
        example: '100200',
      },
      {
        field: 'establishmentNationalNumber',
        ar: 'الرقم الوطني للمنشأة',
        en: 'Establishment national number',
        kind: 'text',
        need: 'FILE',
        digits: true,
        min: 3,
        max: 40,
        help: 'كما في السجل.',
        example: '200100300',
      },
      {
        field: 'legalForm',
        ar: 'الشكل القانوني',
        en: 'Legal form',
        kind: 'list',
        list: 'legalForms',
        need: 'FILE',
        help: FROM_LIST,
        example: '',
      },
      {
        field: 'capitalAmount',
        ar: 'رأس المال',
        en: 'Capital (JOD)',
        kind: 'amount',
        need: 'FILE',
        digits: true,
        help: 'بالدينار الأردني، رقم فقط.',
        example: '50000',
      },
      {
        field: 'registrationDate',
        ar: 'تاريخ التسجيل',
        en: 'Registration date',
        kind: 'date',
        need: 'FILE',
        help: DATE_HELP,
        example: '2010-03-01',
      },
      NATIONALITY,
      {
        field: 'registeredAddress',
        ar: 'العنوان المسجَّل',
        en: 'Registered address',
        kind: 'text',
        need: 'FILE',
        star: true,
        max: 300,
        help: 'كما في السجل.',
        example: 'عمّان، شارع الجامعة',
      },
      {
        field: 'natureOfBusiness',
        ar: 'طبيعة النشاط',
        en: 'Nature of business',
        kind: 'text',
        need: 'FILE',
        star: true,
        max: 200,
        help: 'ماذا تعمل الشركة.',
        example: 'تجارة مواد بناء',
      },
      {
        field: 'seniorManagementNames',
        ar: 'أسماء الإدارة العليا',
        en: 'Senior management',
        kind: 'names',
        need: 'FILE',
        help: 'افصل بين الأسماء بفاصلة.',
        example: 'أحمد سالم الخطيب، ريم خالد النجار',
      },
      COUNTRY,
      PURPOSE,
      ...CONTACT,
      ...PREFERENCES,
    ],
  },
  {
    sheet: 'OWNERS',
    ar: 'مالكو الشركات',
    en: 'Company owners',
    columns: [
      {
        field: 'companyRegistrationNumber',
        ar: 'رقم السجل التجاري للشركة',
        en: "Company's registration number",
        kind: 'text',
        need: 'ROW',
        star: true,
        digits: true,
        max: 100,
        help: 'رقم شركة في ورقة الشركات، أو مسجَّلة عندكم من قبل.',
        example: '100200',
      },
      ...personName('أحمد', 'سالم', 'خليل', 'الخطيب'),
      { ...NATIONALITY, star: false },
      NATIONAL_NUMBER,
      PASSPORT_NUMBER,
      {
        field: 'dateOfBirth',
        ar: 'تاريخ الميلاد',
        en: 'Date of birth',
        kind: 'date',
        need: 'NO',
        help: DATE_HELP,
        example: '1975-11-02',
      },
      {
        field: 'address',
        ar: 'عنوان المالك',
        en: "Owner's address",
        kind: 'text',
        need: 'FILE',
        min: 3,
        max: 500,
        help: 'حيث يسكن اليوم.',
        example: 'عمّان، الدوار الرابع',
      },
      {
        field: 'ownershipPercent',
        ar: 'نسبة الملكية',
        en: 'Ownership %',
        kind: 'percent',
        need: 'NO',
        digits: true,
        help: 'رقم من 0 إلى 100، بلا إشارة %.',
        example: '60',
      },
      {
        field: 'isAuthorizedSignatory',
        ar: 'مفوَّض بالتوقيع',
        en: 'Authorised signatory',
        kind: 'list',
        list: 'yesNo',
        need: 'NO',
        help: 'نعم أو لا. الفارغ يُسجَّل لا.',
        example: 'نعم',
      },
      {
        field: 'isPep',
        // Decision 234/22: the instrument's own word («الأشخاص السياسيون ممثلو المخاطر», AML
        // instructions 2/2016 art. 2), in the singular and written as the instrument writes it.
        ar: 'شخص سياسي ممثل للمخاطر',
        en: 'Politically exposed person',
        kind: 'list',
        list: 'yesNo',
        // ⛔ Never defaulted: «لا» written for a cell nobody answered is a false compliance statement.
        need: 'ROW',
        star: true,
        help: 'نعم أو لا. لا يُترَك فارغاً.',
        example: 'لا',
      },
    ],
  },
  {
    // Each becomes a policy after a second person saw them all (decision 213/2).
    sheet: 'POLICIES',
    ar: 'الوثائق السارية',
    en: 'Active policies',
    columns: [
      {
        field: 'policyNumber',
        ar: 'رقم الوثيقة',
        en: 'Policy number',
        kind: 'text',
        need: 'ROW',
        star: true,
        max: 80,
        help: 'كما طبعته شركة التأمين.',
        example: 'MTR-2026-1',
      },
      {
        field: 'customer',
        ar: 'العميل',
        en: 'Customer',
        kind: 'text',
        need: 'ROW',
        star: true,
        max: 200,
        help: 'اسم العميل كما في ورقته، أو رقمه الوطني، أو رقم سجل المنشأة.',
        example: 'شركة النور للتجارة',
      },
      {
        field: 'insurer',
        ar: 'الشركة',
        en: 'Insurer',
        kind: 'list',
        list: 'insurers',
        need: 'ROW',
        star: true,
        help: `شركة التأمين. ${FROM_LIST}`,
        example: '',
      },
      {
        field: 'line',
        ar: 'الفرع',
        en: 'Line',
        kind: 'list',
        list: 'lines',
        need: 'ROW',
        star: true,
        help: `فرع التأمين. ${FROM_LIST}`,
        example: '',
      },
      {
        field: 'startDate',
        ar: 'البداية',
        en: 'Start',
        kind: 'date',
        need: 'ROW',
        star: true,
        help: DATE_HELP,
        example: '2026-01-01',
      },
      {
        field: 'endDate',
        ar: 'النهاية',
        en: 'End',
        kind: 'date',
        need: 'ROW',
        star: true,
        help: DATE_HELP,
        example: '2026-12-31',
      },
      {
        field: 'premium',
        ar: 'القسط',
        en: 'Premium (JOD)',
        kind: 'amount',
        need: 'ROW',
        star: true,
        digits: true,
        help: 'بالدينار الأردني، رقم فقط.',
        example: '350',
      },
    ],
  },
];

export const INSTRUCTIONS_SHEET = 'التعليمات';
/** Hidden: the values behind the pick-lists. */
export const LISTS_SHEET = 'القوائم';
/** Only on the file of refused rows; ignored when that file is uploaded again. */
export const REASON_HEADING = 'سبب الرفض';
/** A hidden column of that same file: which refused row this one is, so its first refusal closes when
 * the row comes back in a later file. */
export const REFERENCE_HEADING = 'مرجع الصف';

export const NEED_WORDS: Readonly<Record<ImportNeed, string>> = {
  ROW: 'يلزم: بلا هذه الخانة لا يدخل الصف',
  FILE: 'يدخل الصف بدونها، وتُطلَب قبل اعتماد «اعرف عميلك»',
  NO: 'اختيارية',
};

export const INSTRUCTIONS: readonly string[] = [
  'املأ كل ورقة بما عندك، ثم ارفع الملف كما هو من شاشة «استيراد العملاء».',
  'النجمة * بعد اسم العمود تعني أنها مطلوبة أيضاً عند إدخال العميل من الشاشة.',
  `الصف الذي يبدأ بكلمة «${EXAMPLE_PREFIX}» مثال ولا يُستورَد. امسحه أو اتركه.`,
  `الحد ${IMPORT_MAX_ROWS} صف في الملف كله، وحجم الملف ${IMPORT_MAX_BYTES / 1024 / 1024} ميغابايت.`,
  'لا تكتب معادلات ولا تضف وحدات ماكرو: الملف الذي فيه أي منهما لا يُقرَأ. القيم الناتجة عن معادلة انسخها ثم الصقها قيماً.',
  'لا تغيّر أسماء الأوراق ولا الأعمدة.',
  'الصف الناقص يدخل ويُكتَب ما ينقصه. يُرفَض الصف لخطأ أو تكرار فقط، ويسمّيه التقرير.',
  'إعاقة العميل لا تُكتَب هنا: تُدخَل من ملف العميل وحده.',
  'موافقة العميل لا تُكتَب هنا: تؤخذ من العميل نفسه، ويبدأ المستورَد «لم يُسأل».',
  'ورقة «الوثائق السارية»: تُنشأ وثائقها بعد أن يراها شخص ثانٍ ويوافق، ولا تصدر لها فاتورة ولا تُحسب لها عمولة.',
];

export interface ImportListItem {
  value: string;
  ar: string;
  en?: string;
  /** Other ways the same choice is written. */
  also?: readonly string[];
  /** A line the office added to the standard ones. */
  officeOwn?: boolean;
}
export type ImportLists = Readonly<
  Record<ImportListName, readonly ImportListItem[]>
>;

export const LANGUAGE_WORDS: readonly ImportListItem[] = [
  { value: 'AR', ar: 'العربية', en: 'Arabic' },
  { value: 'EN', ar: 'الإنجليزية', en: 'English' },
];
/** The five ways to REACH somebody; the enum's other members are things that happen. */
export const CHANNEL_WORDS: readonly ImportListItem[] = [
  { value: 'CALL', ar: 'مكالمة', en: 'Call' },
  { value: 'EMAIL', ar: 'بريد إلكتروني', en: 'Email' },
  { value: 'WHATSAPP', ar: 'واتساب', en: 'WhatsApp' },
  { value: 'VISIT', ar: 'زيارة', en: 'Visit' },
  { value: 'PORTAL', ar: 'بوابة', en: 'Portal' },
];
export const YES_NO_WORDS: readonly ImportListItem[] = [
  { value: 'true', ar: 'نعم', en: 'Yes' },
  { value: 'false', ar: 'لا', en: 'No' },
];

export function sheetDefinition(sheet: ImportSheet): ImportSheetDefinition {
  const found = IMPORT_SHEETS.find((s) => s.sheet === sheet);
  if (!found) throw new Error(`No template sheet ${sheet}`);
  return found;
}

export function headingOf(column: ImportColumn): string {
  return column.star ? `${column.ar} *` : column.ar;
}

/** «أإآ» ≡ «ا», «ى» ≡ «ي», «ة» ≡ «ه», no diacritics, one space: how two typed words are compared. */
export function foldWord(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u064B-\u0652\u0670\u0640\u200E\u200F]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .split(/\s/)
    .filter((word) => word !== '')
    .join(' ')
    .toLowerCase();
}

/** Arabic-Indic and Persian digits as 0-9. */
export function latinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) =>
      String.fromCharCode(d.charCodeAt(0) - 0x0660 + 48),
    )
    .replace(/[\u06F0-\u06F9]/g, (d) =>
      String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 48),
    );
}
