import type { JournalEntryKind, LedgerEventKind } from '@ibms/db';

/**
 * What a movement and its parts are called on the office's papers. The screens say the same words from the
 * dictionary; `ledger-words.test.ts` compares the two.
 */
export const EVENT_WORD: Record<LedgerEventKind, string> = {
  INVOICE_ISSUED: 'إصدار فاتورة',
  INVOICE_CANCELLED: 'إلغاء فاتورة',
  OPENING_BALANCE: 'رصيد افتتاحي',
  PREMIUM_RECEIVED: 'قبض دفعة من عميل',
  PREMIUM_RECEIVED_CANCELLED: 'إلغاء قبض دفعة من عميل',
  PREMIUM_PAID_DIRECT: 'دفعة دفعها العميل لشركة التأمين مباشرة',
  PREMIUM_SENT: 'توريد لشركة التأمين',
  PREMIUM_SENT_RETURNED: 'رجوع توريد لشركة التأمين',
  PREMIUM_CARRIED_AS_DEBT: 'قسط تحمّله المكتب ديناً على العميل',
  PREMIUM_CARRIED_CORRECTED: 'دفع عميل من دين حمله المكتب',
  PREMIUM_SET_OFF: 'قسط خصمته شركة التأمين من العمولة',
  PREMIUM_SET_OFF_RELEASED: 'إلغاء خصم قسط من العمولة',
  PREMIUM_TAKEN_TO_OFFICE: 'قسط صار من مال المكتب',
  PREMIUM_TAKEN_TO_OFFICE_CANCELLED: 'إلغاء نقل قسط إلى مال المكتب',
  DEBT_CLOSED_UNCOLLECTED: 'دين أُقفل بلا تحصيل',
  DEBT_CLOSED_CORRECTED: 'تصحيح دين أُقفل بلا تحصيل',
  REFUND_OWED: 'مرتجع مستحق لعميل',
  REFUND_OWED_WITHDRAWN: 'مرتجع سقط بإلغاء ملحقه',
  REFUND_CREDITED: 'مرتجع وصل من شركة التأمين',
  REFUND_CREDIT_CANCELLED: 'إلغاء وصول مرتجع من شركة التأمين',
  REFUND_PAID: 'دفع مرتجع لعميل',
  REFUND_PAID_RETURNED: 'رجوع مرتجع دُفع لعميل',
  CLAIM_MONEY_RECEIVED: 'وصول مال مطالبة',
  CLAIM_MONEY_RECEIVED_CANCELLED: 'إلغاء وصول مال مطالبة',
  CLAIM_MONEY_HANDED_OVER: 'تسليم مال مطالبة',
  CLAIM_MONEY_HANDED_OVER_RETURNED: 'رجوع مال مطالبة سُلِّم',
  INSURER_SURPLUS_RECEIVED: 'مبلغ زائد وصل من شركة التأمين',
  INSURER_SURPLUS_RECEIVED_CANCELLED: 'إلغاء وصول مبلغ زائد من شركة التأمين',
  INSURER_SURPLUS_SENT: 'ردّ مبلغ زائد لشركة التأمين',
  INSURER_SURPLUS_SENT_CANCELLED: 'إلغاء ردّ مبلغ زائد لشركة التأمين',
  OTHER_PURPOSE_IN: 'دخول مال لغرض آخر',
  OTHER_PURPOSE_IN_CANCELLED: 'إلغاء دخول مال لغرض آخر',
  OTHER_PURPOSE_OUT: 'خروج مال لغرض آخر',
  OTHER_PURPOSE_OUT_CANCELLED: 'إلغاء خروج مال لغرض آخر',
  INSURER_DIFFERENCE_CLOSED: 'نقص في مرتجع شركة التأمين أُقفل بسبب',
  BANK_DIFFERENCE_CLOSED: 'فرق مع البنك أُقفل بسبب',
  BANK_DIFFERENCE_EXPLAINED: 'فرق مع البنك تبيّن سنده',
  COMMISSION_EARNED: 'عمولة مستحقة',
  COMMISSION_CORRECTED: 'تصحيح عمولة مستحقة',
  COMMISSION_RECEIVED: 'قبض عمولة',
  COMMISSION_BEFORE_LEDGER: 'عمولة قُبضت قبل دفتر العمولة',
  COMMISSION_DIFFERENCE_CLOSED: 'فرق تسوية عمولة أُقفل بسبب',
  CUSTOMER_FEE: 'أجر من عميل',
  PARTNER_SHARE_OWED: 'حصة وسيط شريك من عمولة مقبوضة',
  PARTNER_SHARE_CORRECTED: 'تصحيح حصة وسيط شريك',
  PARTNER_SHARE_PAID: 'دفع حصة وسيط شريك',
  PARTNER_SHARE_PAID_RETURNED: 'رجوع حصة دُفعت لوسيط شريك',
  PARTNER_SHARE_GIVEN_BACK: 'حصة أعادها وسيط شريك',
  PARTNER_SHARE_GIVEN_BACK_CANCELLED: 'إلغاء إعادة حصة من وسيط شريك',
};

export const PART_WORD: Record<string, string> = {
  PREMIUM: 'القسط',
  TAX: 'الضريبة',
  FEES: 'الرسوم',
  OWED_TO_INSURER: 'ما هو لشركة تأمين',
  OWED_TO_OFFICE: 'ما هو للمكتب',
  TO_TRUST: 'إلى حساب الأمانة',
  TO_OFFICE: 'إلى حساب المكتب',
  FROM_TRUST: 'من حساب الأمانة',
  FROM_OFFICE: 'من حساب المكتب',
  OF_DEBT: 'ما كان مستحقاً على شركة التأمين',
  OF_INCOME: 'ما يُعدّ إيراداً عند قبضه',
  OF_TAX: 'ضريبة ما يُعدّ إيراداً عند قبضه',
  AMOUNT: 'المبلغ',
  NET: 'العمولة قبل الضريبة',
  DIFFERENCE: 'الفرق عمّا حُسب',
  LOSS_BACK: 'نقص أُقفل ثم زال',
  OF_OFFICE_DEBT: 'ما حمله المكتب ديناً على العميل',
  OF_SET_OFF: 'ما خصمته شركة التأمين من العمولة',
};

const ENTRY_WORD: Record<Exclude<JournalEntryKind, 'EVENT'>, string> = {
  MANUAL: 'قيد يدوي',
  REVERSAL: 'قيد عكسي',
  YEAR_CLOSE: 'إقفال السنة المالية',
};

export const eventWords = (
  event: LedgerEventKind | null,
  entry: JournalEntryKind,
): string => (event ? EVENT_WORD[event] : ENTRY_WORD[entry as 'MANUAL']);
