import type { DeclaredActSite } from '@ibms/db';
import { ARTICLE_15_D } from './declared-act.config';

/**
 * MODULE 8 item 10 — THE TWO DECLARED ACTS OF THE MONEY (owner decision 126, places 2 and 3).
 *
 * The legal adviser's own words, letter by letter: `declared-money-acts.config.spec.ts` cuts them out of
 * `docs/answers/legal-counsel-five-items-verbatim.md` and compares. ⛔ Never retyped, never corrected.
 *
 * His acknowledgements for these two do not release the developing company, so `DEVELOPER_RELEASE_LINE`
 * stands beneath each (owner decision 132/1), and what the record keeps is both together.
 *
 * ⚠️ The floor he writes beside the reason is not the office's: ten characters is, everywhere, so his
 * bracketed hint alone is shown.
 */
export interface MoneyDeclaration {
  site: DeclaredActSite;
  articleRef: string;
  windowTitle: string;
  reasonHint: string;
  articleText: string;
  acknowledgementText: string;
  responsibilitySentence: string;
  permissionCode: string;
}

/** Art. 19/أ/٣ — an unpaid premium written as the broker's own debt, or set against his commission. */
export const ARTICLE_19_A_3: MoneyDeclaration = {
  site: 'ARTICLE_19_A_3_UNPAID_PREMIUM_AS_DEBT',
  articleRef: '19/a/3',
  windowTitle:
    'تحذير قانوني عالي الخطورة: قيد قسط غير مسدد كدين أو إجراء مقاصة ممنوعة.',
  reasonHint: 'الرجاء كتابة المبرر التشغيلي لتجاوز الحظر المحاسبي...',
  articleText:
    'تنبيه: يحظر القانون قيد الأقساط غير المسددة كدين على الوسيط أو إجراء مقاصة بينها وبين عمولته. المتابعة في هذا الإجراء تُعد خرقاً صريحاً لأحكام المادة (19/أ/3) من تعليمات البنك المركزي الأردني رقم (9) لسنة 2026، وتعرّض المكتب والمسؤولين فيه للمساءلة القانونية وغرامات الملاءة المالية.',
  acknowledgementText:
    'أقر وأوافق بصفتي مخولاً بالنظام بأن المكتب يدرك تماماً المخالفة المحاسبية والتنظيمية المترتبة على هذا القيد المالي، ويتحمل وحده وبشكل منفرد كامل المسؤولية المدنية والجزائية الناتجة عنه أمام البنك المركزي والجهات القضائية.',
  responsibilitySentence: ARTICLE_15_D.responsibilitySentence,
  permissionCode: 'declared-act.unpaid-premium.declare',
};

/** Art. 16/ي/٨ — a premium of one of the eleven kinds received by the broker. */
export const ARTICLE_16_Y_8: MoneyDeclaration = {
  site: 'ARTICLE_16_Y_8_PROHIBITED_PREMIUM_COLLECTION',
  articleRef: '16/y/8',
  windowTitle:
    'تحذير أمني وتنظيمي حاسم: محاولة قبض مالي محظور (تأمين طبي جماعي).',
  reasonHint: 'الرجاء كتابة سبب ومسوغ عملية القبض المالي المباشر...',
  articleText:
    'يُحظر على وسيط التأمين قبض أو تحصيل أقساط التأمين في إحدى عشرة حالة حددها القانون، وفي مقدمتها التأمين الطبي الجماعي. إن إتمام عملية القبض المالي هذه يُشكل مخالفة جسيمة لأحكام المادة (16/ي/8) من تعليمات البنك المركزي الأردني رقم (9) لسنة 2026، وينقل عبء ومخاطر حيازة الأموال المحظورة إلى ذمة المكتب مباشرة.',
  acknowledgementText:
    'أقر بصفتي مستخدماً مخولاً بأن المكتب يتحمل بشكل مطلق ومستقل كافة المسؤوليات المالية والتنظيمية والجزائية (بما فيها شبهات خرق قوانين التعامل المالي ومكافحة غسل الأموال) المترتبة على تحصيل هذا القيد المالي، دون أدنى مسؤولية تضامنية على مالكي النظام.',
  responsibilitySentence: ARTICLE_15_D.responsibilitySentence,
  permissionCode: 'declared-act.barred-premium.declare',
};

/**
 * MODULE 9 item 10 — art. 16/ي/٧: a fee from the customer beside the insurer's commission for the same
 * insurance. The article is the instrument's own text, compared with it byte for byte; the title, the hint and
 * the acknowledgement are the engineer's, registered in `docs/arabic-written-by-engineer.md` §٧٤.
 */
export const ARTICLE_16_Y_7: MoneyDeclaration = {
  site: 'ARTICLE_16_Y_7_FEE_AND_COMMISSION',
  articleRef: '16/y/7',
  windowTitle: 'أجر من العميل إلى جانب عمولة شركة التأمين عن التأمين نفسه',
  reasonHint: 'اكتب لماذا يأخذ المكتب أجراً من العميل عن هذا التأمين...',
  articleText:
    'يُحظر على وسيط التأمين القيام بأي مما يلي: الحصول على أي عمولة أو أتعاب أو أي بدل مادي من شركة التأمين أو شركة إعادة التأمين ومن العميل معاً عن ذات محل التأمين أو الخطر التأميني لقاء قيامه بمهامه كوسيط تأمين و/أو وسيط إعادة تأمين وكاستشاري تأمين.',
  acknowledgementText:
    'أقرّ بأنّني قرأت نصّ المادة (16/ي/7) من تعليمات البنك المركزي الأردني رقم (9) لسنة 2026، وبأنّ المكتب يتحمّل وحده المسؤولية عن أخذ أجر من العميل إلى جانب عمولة شركة التأمين عن التأمين نفسه.',
  responsibilitySentence: ARTICLE_15_D.responsibilitySentence,
  permissionCode: 'customer-fee.record',
};
