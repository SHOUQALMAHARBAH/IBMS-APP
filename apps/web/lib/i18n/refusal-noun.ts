/**
 * LEFT FROM MODULE 17 — «أدخل يسري من.» is no sentence. A refusal names its box inside a sentence of its
 * own, so the name has to be a noun; a label beside a box need not be one.
 *
 * A label that is not a noun has its noun here, or the refusal is said without a name: the box is marked and
 * holds the focus, so «أكمل هذه الخانة.» points at one box only.
 */
const NOUN_OF: Readonly<Record<string, string>> = {
  'يسري من': 'يوم السريان',
  'ساري من': 'يوم السريان',
  'يسري حتى': 'يوم انتهاء السريان',
  'ينتهي الدخول يوم': 'يوم انتهاء الدخول',
  'صالح حتى': 'يوم انتهاء الصلاحية',
  'من يوم': 'يوم البداية',
  'من تاريخ': 'يوم البداية',
  'إلى يوم': 'يوم النهاية',
  'إلى تاريخ': 'يوم النهاية',
  'كما في تاريخ': 'التاريخ',
  'تبدأ التغطية في': 'يوم بدء التغطية',
  'تنتهي التغطية في': 'يوم انتهاء التغطية',
  'تبدأ (التاريخ والساعة)': 'يوم البداية وساعتها',
  'تنتهي (التاريخ والساعة)': 'يوم النهاية وساعتها',
  'تستحق في': 'يوم الاستحقاق',
  'وصل في': 'يوم الوصول',
  'فُتح في': 'يوم الفتح',
  'أُغلق في': 'يوم الإغلاق',
  'متى تُرسَل': 'موعد الإرسال',
  'متى أُخطِرت الوحدة': 'يوم إخطار الوحدة',
  'كيف أُبلِغ': 'طريقة الإبلاغ',
  'كيف وافق': 'طريقة الموافقة',
  'كيف وصل الطلب': 'طريقة وصول الطلب',
  'كيف وصلت الشكوى': 'طريقة وصول الشكوى',
  'من اعتمده': 'اسم من اعتمده',
  'من يشغل المنصب أو شغله': 'اسم من يشغل المنصب أو شغله',
  'مَن أكّد من الشركة': 'اسم من أكّد من الشركة',
  'اختر العميل': 'العميل',
  'اختر السجل': 'السجل',
  'ابحث باسم العميل': 'العميل',
  'ابحث برقم العميل أو باسمه': 'العميل',
  'ابحث باسم الشركة': 'الشركة',
};

const MARKS = /[\u064B-\u0652\u0640]/g;
/** First words that no noun phrase begins with: particles, questions, orders and the verbs our labels use. */
const NOT_A_NOUN = new Set(
  `من إلى حتى متى كيف ما ماذا لماذا لمن على عن هل كم كما أي بأي أين بعد قبل
   اختر ابحث اعرض اكتب أدخل
   يسري ساري صالح يخدم تبدأ تنتهي تتوقف تستحق تربط ترفع اتفق أغلق فتح وصل`.split(
    /\s+/,
  ),
);

const ARABIC = /[\u0600-\u06FF]/;

/** The label as a refusal may say it, or null where the refusal is said without a name. */
export function nounOfLabel(label: string): string | null {
  const plain = label.trim();
  if (/[؟?]$/.test(plain)) return null;
  if (!ARABIC.test(plain)) return plain;
  if (Object.hasOwn(NOUN_OF, plain)) return NOUN_OF[plain];
  if (/ أم /.test(plain)) return null;
  const first = plain.replace(MARKS, '').split(/[\s:،(]/)[0];
  return NOT_A_NOUN.has(first) ? null : plain;
}
