/**
 * MODULE 9, LEFT FROM MODULE 8 — claim money in parts, a returned cheque, part of an instalment paid directly.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٤.
 */
export const MODULE9_MONEY = {
  AR: {
    m9mClaimCame: 'وصل منه حتى الآن',
    m9mClaimLeft: 'الباقي من قرار الشركة',
    m9mClaimOver: 'زيادة على قرار الشركة',
    m9mClaimPart: 'الجزء {الرقم}',
    m9mClaimRestIntro:
      'تدفع الشركة أحياناً على أجزاء. سجِّل كل جزء يوم يصل، وله سنده ومدته وحده.',
    m9mDirectAmount: 'المبلغ الذي دفعه للشركة',
    m9mDirectIntro:
      'بقي من هذه الدفعة {المبلغ}. اكتب ما دفعه العميل لشركة التأمين بنفسه: لا يدخل دفاتر المكتب مال، وما لم يدفعه يبقى ديناً عليه.',
    m9mPaidDirect: 'دفع العميل {المبلغ} لشركة التأمين مباشرة في {التاريخ}',
    m9mChequeOutBack:
      'يعود المال إلى حساب الأمانة، ويعود ما دفعه هذا الشيك ديناً: التوريد أو المرتجع أو مال المطالبة. ويبقى موعده محسوباً من يومه الأول.',
    m9mMovRemittanceBack: 'عودة مال التوريد بعد رجوع شيكه',
    m9mMovRefundBack: 'عودة مال المرتجع بعد رجوع شيكه',
    m9mMovClaimBack: 'عودة مال المطالبة بعد رجوع شيكه',
    m9mRemittanceBack:
      'رجع شيك سند الصرف {الرقم} في {التاريخ}، فعاد المبلغ ديناً لشركة التأمين.',
    m9mPaperBack: 'رجع شيكه في {التاريخ}',
    m9mBankBack: 'عودة المال بعد رجوع الشيك',
    m9mDrDirectMore:
      'الباقي من هذه الدفعة {المتبقي}، والمبلغ المكتوب أكثر منه. راجع المبلغ.',
    m9mDrDirectRepeated:
      'سُجِّل هذا الدفع من قبل بالمبلغ واليوم والمرجع أنفسها.',
    m9mDrDirectCheque:
      'يوجد شيك لهذه الدفعة لم يحصّله البنك بعد، ومبلغه يغطّي ما بقي منها. انتظر نتيجته أولاً.',
    m9mDrWhichPart:
      'عند المكتب أكثر من جزء من مال هذه المطالبة. افتح التسليم من الجزء الذي سلَّمته.',
    m9mDrPartRecorded:
      'سُجِّل هذا الجزء من مال المطالبة من قبل بالمبلغ واليوم أنفسهما. حدّث الصفحة.',
  },
  EN: {
    m9mClaimCame: 'Arrived so far',
    m9mClaimLeft: "Left of the insurer's decision",
    m9mClaimOver: "More than the insurer's decision",
    m9mClaimPart: 'Part {الرقم}',
    m9mClaimRestIntro:
      'An insurer may pay in parts. Record each part the day it arrives; each has its own voucher and its own days.',
    m9mDirectAmount: 'Amount he paid the insurer',
    m9mDirectIntro:
      "{المبلغ} is left of this instalment. Write what the customer paid the insurer himself: no money enters the office's books, and what he did not pay stays owed.",
    m9mPaidDirect:
      'The customer paid {المبلغ} to the insurer directly on {التاريخ}',
    m9mChequeOutBack:
      'The money is back in the trust account, and what this cheque paid is owed again: the remittance, the refund or the claim money. Its date still counts from the first day.',
    m9mMovRemittanceBack: 'Remittance money back, its cheque was returned',
    m9mMovRefundBack: 'Refund money back, its cheque was returned',
    m9mMovClaimBack: 'Claim money back, its cheque was returned',
    m9mRemittanceBack:
      'The cheque of payment voucher {الرقم} was returned on {التاريخ}, so the amount is owed to the insurer again.',
    m9mPaperBack: 'Its cheque was returned on {التاريخ}',
    m9mBankBack: 'The money back after the cheque was returned',
    m9mDrDirectMore:
      '{المتبقي} is left of this instalment, and the amount written is more. Check the amount.',
    m9mDrDirectRepeated:
      'This payment is recorded already, with the same amount, day and reference.',
    m9mDrDirectCheque:
      'A cheque for this instalment is not collected yet, and it covers what is left. Wait for its result first.',
    m9mDrWhichPart:
      'The office holds more than one part of the money of this claim. Open the hand-over from the part you handed over.',
    m9mDrPartRecorded:
      'This part of the claim money is recorded already, with the same amount and day. Refresh the page.',
  },
} as const;
