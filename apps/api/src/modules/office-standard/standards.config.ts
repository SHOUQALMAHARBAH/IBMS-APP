/**
 * THE OFFICE'S FOUR STANDARDS AND TEN PROCEDURES, and where the system works otherwise than they say.
 *
 * ⛔ The words of a paper are never changed (the owner's papers, decision 249). Where the law or a later
 * decision of hers differs, the reader is told above the text, in these sentences, on the screen and on
 * the printed cover. Each names the decision or the article behind it.
 */
export interface StandardDefinition {
  title: string;
  kind: 'STANDARD' | 'PROCEDURE';
  differs: readonly string[];
}

/** Decision 252/6: the top grade has one name in the system. */
const TOP_GRADE = 'ما يسمّيه النص «سري للغاية» اسمه في النظام «سرّي جداً».';
/** Decision 189/2. */
const SPOKEN_CONSENT =
  'الموافقة الشفهية: يسجّل النظام أنها أُخذت بالهاتف، ولا يسجّل المكالمة.';
/** Decision 167/14. */
const EVERY_VENDOR =
  'اتفاقية معالجة البيانات واعتماد مسؤول حماية البيانات مطلوبان من كل طرف ثالث قبل مشاركة البيانات، مهما كانت فئة مخاطره.';
/** Decision 240/6. */
const SEVEN_DAYS =
  'كل دفعة إتلاف يعتمدها شخصان، ثم تنتظر سبعة أيام قبل التنفيذ يمكن إيقافها فيها، مهما كانت درجة سرّيتها.';
/** Decisions 224/5 and 240. */
const IDENTITY_IS_ERASED =
  'الإتلاف في النظام يمحو هوية العميل وأوراقه وتبقى الأرقام المالية بلا اسم. وإن استُرجعت نسخة احتياطية مُحيت الهوية منها من جديد.';
const WHAT_IS_ENCRYPTED =
  'يشفّر النظام الأوراق والأرقام الوطنية والهواتف والعناوين والحسابات البنكية والمعلومات الصحية. أسماء العملاء وأرقام الوثائق لا تُشفَّر، وتحميها صلاحيات الموظفين.';
/** CBJ instructions 9/2026 and decision 242: the law's floor, and the office's own figure above it. */
const KEEPING_PERIODS =
  'المدد المكتوبة بين قوسين مربّعين يحدّدها مكتبك في شاشة الاحتفاظ والإتلاف، والمعمول به هو ما في تلك الشاشة.';

export const OFFICE_STANDARDS = {
  'PRIV-STD-01': {
    title: 'معيار الخصوصية',
    kind: 'STANDARD',
    differs: [
      SPOKEN_CONSENT,
      'مهلة طلب الاطلاع تُحسب من يوم استلام الطلب، لا من يوم التحقق من الهوية.',
      'نموذج تقييم الأثر المبسّط الذي أجوبته كلها «لا» يُعتمد مباشرة، وما فيه «نعم» ينتظر مسؤول حماية البيانات.',
      'نصوص الإشعارات في الملحق أمثلة. الإشعار المعمول به هو المنشور في شاشة إشعارات الخصوصية.',
    ],
  },
  'PRIV-STD-02': {
    title: 'معيار تصنيف البيانات والتعامل معها',
    kind: 'STANDARD',
    differs: [
      TOP_GRADE,
      WHAT_IS_ENCRYPTED,
      'الوصول إلى السرّي جداً يكون بصلاحية في دور الموظف، لا بقائمة أسماء.',
      'سبب الحادث وما يُكتب في المطالبة عن صاحبها درجته «سرّي جداً» في النظام، لا «سري».',
    ],
  },
  'PRIV-STD-03': {
    title: 'معيار الحفظ والإتلاف الآمن للبيانات',
    kind: 'STANDARD',
    differs: [
      TOP_GRADE,
      KEEPING_PERIODS,
      'ملف المطالبة يُحفظ مع ملف العميل، وتُحسب مدته من نهاية العلاقة معه.',
      SEVEN_DAYS,
      IDENTITY_IS_ERASED,
      'من يطلب حذف بياناته قبل انتهاء مدتها يُقال له كم سنة تُحفظ ملفات مثل ملفه وبموجب أي قانون، بلا يوم محدّد.',
    ],
  },
  'PRIV-STD-04': {
    title: 'معيار معالجة بيانات ومشاركتها مع الأطراف الثالثة',
    kind: 'STANDARD',
    differs: [TOP_GRADE, EVERY_VENDOR],
  },
  'PRIV-SOP-01': {
    title: 'إجراء جمع البيانات',
    kind: 'PROCEDURE',
    differs: [
      TOP_GRADE,
      'الموافقة تُسجَّل لحظة إعطائها، فلا يبقى منها ما ينتظر يومي عمل.',
    ],
  },
  'PRIV-SOP-02': {
    title: 'إجراء تخزين البيانات',
    kind: 'PROCEDURE',
    differs: [TOP_GRADE, WHAT_IS_ENCRYPTED],
  },
  'PRIV-SOP-03': {
    title: 'إجراء الوصول للبيانات',
    kind: 'PROCEDURE',
    differs: [
      TOP_GRADE,
      'المراجعة ربع السنوية للصلاحيات يقوم بها من يحمل صلاحية المراجعة، ولا يراجع أحد صلاحياته بنفسه.',
    ],
  },
  'PRIV-SOP-04': {
    title: 'إجراء إدارة الموافقة',
    kind: 'PROCEDURE',
    differs: [
      SPOKEN_CONSENT,
      'الموافقة تُسجَّل لحظة إعطائها، فلا يبقى منها ما ينتظر يومي عمل.',
    ],
  },
  'PRIV-SOP-05': {
    title: 'إجراء طلبات أصحاب البيانات',
    kind: 'PROCEDURE',
    differs: [
      'الطلب يغلقه شخص غير الذي عالجه، إلا في مكتب أعلن جمع المهام.',
      'التمديد مرة واحدة، لخمسة عشر يوم عمل، ولطلب الاطلاع وحده، وبسبب مكتوب.',
    ],
  },
  'PRIV-SOP-06': {
    title: 'إجراء مشاركة البيانات',
    kind: 'PROCEDURE',
    differs: [
      TOP_GRADE,
      'البريد الإلكتروني العادي ممنوع للبيانات السرّية أيضاً، لا للسرّية جداً وحدها.',
    ],
  },
  'PRIV-SOP-07': {
    title: 'إجراء الاحتفاظ بالبيانات',
    kind: 'PROCEDURE',
    differs: [
      'السجل الذي انتهت مدته لا يُمدَّد لحاجة في العمل. يُمدَّد لنص قانوني، أو لتجميد قانوني أو نزاع، أو بموافقة صريحة من العميل.',
      'التجميد القانوني يسجّله مسؤول حماية البيانات.',
    ],
  },
  'PRIV-SOP-08': {
    title: 'إجراء الإتلاف الآمن',
    kind: 'PROCEDURE',
    differs: [TOP_GRADE, SEVEN_DAYS, IDENTITY_IS_ERASED],
  },
  'PRIV-SOP-09': {
    title: 'إجراء الاستجابة للحوادث',
    kind: 'PROCEDURE',
    differs: [
      // Decision 245; the periods are Law 24/2023's and stand in the register of legal figures.
      'الجهة التي يُبلَّغ إليها خرق البيانات هي «وحدة حماية البيانات الشخصية»، لا «مجلس حماية البيانات الشخصية». ومهلها في شاشة الحوادث.',
      'تحليل السبب الجذري يُكتب قبل إغلاق الحادث، ولا يُغلق الحادث بدونه.',
    ],
  },
  'PRIV-SOP-10': {
    title: 'إجراء إدارة الأطراف الثالثة',
    kind: 'PROCEDURE',
    differs: [TOP_GRADE, EVERY_VENDOR],
  },
} as const satisfies Record<string, StandardDefinition>;

export type StandardKey = keyof typeof OFFICE_STANDARDS;
export const STANDARD_KEYS = Object.keys(OFFICE_STANDARDS) as StandardKey[];

/** Who signs a paper, in the order of its own table: prepared, reviewed, approved. */
export const APPROVER_LINES = 3;
