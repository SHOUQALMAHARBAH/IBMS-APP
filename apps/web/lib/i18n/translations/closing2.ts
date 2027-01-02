/**
 * THE CLOSING STAGE, SECOND PART — the rows of the ledger of her requests that were not done yet (owner
 * decision 253).
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md`.
 */
export const CLOSING_2 = {
  AR: {
    c2DraftOffer:
      'كتبت في هذا النموذج ({when}) وانتهت جلستك قبل أن تحفظ. هل تريد ما كتبته؟',
    c2DraftWithheld:
      'كلمات السر والرموز وأرقام الهوية لا تُحفظ، فاكتبها من جديد.',
    c2DraftRestore: 'أعِد ما كتبته',
    c2DraftDiscard: 'لا أحتاجه',
    c2DraftElsewhere:
      'انتهت جلستك وأنت تكتب في «{screen}»، وما كتبته محفوظ لك على هذا الجهاز ليوم واحد.',
    c2DraftGo: 'ارجع إليه',
    c2DraftOpenForm: 'ما كتبته في «{form}» محفوظ لك. افتح النموذج نفسه لتعيده.',
    // ط٢١٦ — the money of one customer, by insurance.
    c2MoneyTab: 'الحساب حسب التأمين',
    c2MoneyAsOf:
      'الأرقام حتى {التاريخ}، من الحركات نفسها التي يُبنى منها كشف الحساب.',
    c2MoneyAll: 'كل تأميناته',
    c2MoneyAsked: 'المطلوب',
    c2MoneyPaid: 'المدفوع',
    c2MoneyLeft: 'الباقي',
    c2MoneyLate: 'المتأخر منه',
    c2MoneyOther: 'ما ليس على وثيقة: أرصدة من قبل النظام',
    c2MoneyNoInvoice: 'لم تصدر لها فاتورة بعد.',
    c2MoneyClaims: 'المطالبات',
    c2MoneyClaimsNone: 'لا مطالبة عليها.',
    c2MoneyClaimsNotYours:
      'أرقام المطالبات يراها من يملك الاطلاع على المطالبات.',
    c2MoneyOpen: 'المفتوحة',
    c2MoneyFinished: 'المنتهية',
    c2MoneyDecided: 'ما وافقت عليه الشركات',
    c2MoneyReached: 'وصل إلى العميل',
    c2MoneyHeld: 'عند المكتب الآن',
    c2MoneyStill: 'لم يصل بعد',
    c2MoneyKept: 'محفوظ له عند المكتب',
    c2MoneyBack: 'مرتجع يُدفَع له',
    c2MoneyNone: 'لا تأمين لهذا العميل بعد',
    c2MoneyNoneNext: 'يظهر حسابه هنا بعد إصدار أول وثيقة له.',
    c2MoneyFailed: 'لم يُفتح حساب العميل. أعد المحاولة.',
    c2MoneyStatement: 'جهّز كشف حساب',
    // ط٢٣٥ — money of a claim above the insurer's decision.
    c2AboveKind: 'مال مطالبة زاد على قرار الشركة',
    c2AbovePair: 'مال مطالبة زاد على قرار الشركة: من أدخله ومن قرّر فيه',
    c2AboveNotif: 'مال مطالبات زاد على قرار الشركة ينتظر قرارك',
    c2AboveHome: 'انظر في المال الزائد على قرار الشركة',
    c2AboveTab: 'زاد على القرار',
    c2AboveNone: 'لا مال مطالبة ينتظر قراراً',
    c2AboveNoneNext:
      'إن وصل أكثر مما قرّرت الشركة توقّف التسجيل وظهر هنا لشخص ثانٍ.',
    c2AboveWarn:
      'قرّرت الشركة {المقرر}، ووصل مع هذا المبلغ {المجموع}، أي أكثر منه بـ{الزيادة}. لن يُسجَّل شيء حتى يقرّر شخص ثانٍ.',
    c2AboveStopped:
      'المبلغ أكثر من قرار الشركة، فتوقّف التسجيل وأُرسل إلى شخص ثانٍ.',
    c2AboveAskedOffice:
      'أدخل {الموظف} أن {المبلغ} دخل إلى المكتب في {التاريخ}.',
    c2AboveAskedDirect:
      'أدخل {الموظف} أن الشركة دفعت للعميل {المبلغ} مباشرة في {التاريخ}.',
    c2AboveDecided: 'قرار الشركة',
    c2AboveBefore: 'وصل قبله',
    c2AboveNow: 'هذا المبلغ',
    c2AboveMore: 'الزيادة',
    c2AboveWaits: 'لم يُسجَّل شيء منه، وينتظر قرار شخص ثانٍ.',
    c2AboveApprove: 'وافق على تسجيله',
    c2AboveAnswerHeading: 'مال زاد على قرار الشركة',
    c2AboveApproveNote:
      'يُسجَّل المبلغ كله بتاريخه. ما كان داخل القرار للعميل، وتبقى الزيادة باسم الشركة فرقاً مفتوحاً حتى يُسوّى.',
    c2AboveRefuseNote: 'لا يُسجَّل شيء، ويستطيع من أدخله أن يكتبه صحيحاً.',
    c2AboveSecondPerson: 'أنت من أدخل هذا المبلغ، فيقرّر فيه شخص آخر.',
    c2AboveWhy: 'لماذا؟ اكتب ما عرفته عن الزيادة',
    c2AboveApprovedDone: 'سُجِّل المبلغ، والزيادة فرق مفتوح باسم الشركة.',
    c2AboveRefusedDone: 'رُفض تسجيل المبلغ، ولم يتغيّر شيء.',
    c2AboveDrWaits:
      'على هذه المطالبة مال زاد على قرار الشركة وينتظر شخصاً ثانياً. لا يُسجَّل عليها غيره حتى يُجاب.',
    c2AboveDrAnswered: 'أُجيب عن هذا المبلغ من قبل.',
  },
  EN: {
    c2DraftOffer:
      'You were writing in this form ({when}) when your session ended, before you saved. Do you want what you wrote?',
    c2DraftWithheld:
      'Passwords, codes and identity numbers are not kept, so type them again.',
    c2DraftRestore: 'Bring back what I wrote',
    c2DraftDiscard: 'I do not need it',
    c2DraftElsewhere:
      'Your session ended while you were writing in “{screen}”. What you wrote is kept for you on this computer for one day.',
    c2DraftGo: 'Go back to it',
    c2DraftOpenForm:
      'What you wrote in “{form}” is kept for you. Open the same form to bring it back.',
    c2MoneyTab: 'Account by insurance',
    c2MoneyAsOf:
      'The figures up to {التاريخ}, from the same movements the statement of account is built from.',
    c2MoneyAll: 'All his insurance',
    c2MoneyAsked: 'Asked',
    c2MoneyPaid: 'Paid',
    c2MoneyLeft: 'Left',
    c2MoneyLate: 'Of it, late',
    c2MoneyOther: 'On no policy: balances from before the system',
    c2MoneyNoInvoice: 'No invoice was issued for it yet.',
    c2MoneyClaims: 'Claims',
    c2MoneyClaimsNone: 'No claim on it.',
    c2MoneyClaimsNotYours:
      'The figures of claims are shown to whoever may read claims.',
    c2MoneyOpen: 'Open',
    c2MoneyFinished: 'Finished',
    c2MoneyDecided: 'Approved by the insurers',
    c2MoneyReached: 'Reached the customer',
    c2MoneyHeld: 'With the office now',
    c2MoneyStill: 'Not arrived yet',
    c2MoneyKept: 'Kept for him at the office',
    c2MoneyBack: 'A refund to be paid to him',
    c2MoneyNone: 'This customer has no insurance yet',
    c2MoneyNoneNext:
      'His account appears here once his first policy is issued.',
    c2MoneyFailed: 'The customer’s account did not open. Try again.',
    c2MoneyStatement: 'Prepare a statement of account',
    c2AboveKind: 'Claim money above the insurer’s decision',
    c2AbovePair:
      'Claim money above the decision: who entered it and who answered',
    c2AboveNotif: 'Claim money above the insurer’s decision awaits your answer',
    c2AboveHome: 'Look at the money above the insurer’s decision',
    c2AboveTab: 'Above the decision',
    c2AboveNone: 'No claim money awaits an answer',
    c2AboveNoneNext:
      'When more comes than the insurer decided, the recording stops and appears here for a second person.',
    c2AboveWarn:
      'The insurer decided {المقرر}. With this amount {المجموع} will have come, which is {الزيادة} more. Nothing is recorded until a second person answers.',
    c2AboveStopped:
      'The amount is above the insurer’s decision: the recording stopped and went to a second person.',
    c2AboveAskedOffice:
      '{الموظف} entered that {المبلغ} came to the office on {التاريخ}.',
    c2AboveAskedDirect:
      '{الموظف} entered that the insurer paid the customer {المبلغ} directly on {التاريخ}.',
    c2AboveDecided: 'The insurer’s decision',
    c2AboveBefore: 'Came before it',
    c2AboveNow: 'This amount',
    c2AboveMore: 'Above it',
    c2AboveWaits: 'Nothing of it is recorded. It awaits a second person.',
    c2AboveApprove: 'Approve recording it',
    c2AboveAnswerHeading: 'Money above the insurer’s decision',
    c2AboveApproveNote:
      'The whole amount is recorded with its day. What is inside the decision is the customer’s, and the rest stays an open difference under the insurer’s name.',
    c2AboveRefuseNote:
      'Nothing is recorded, and whoever entered it may write it correctly.',
    c2AboveSecondPerson:
      'You entered this amount, so another person answers it.',
    c2AboveWhy: 'Why? Write what you learned about the excess',
    c2AboveApprovedDone:
      'The amount is recorded, and the excess is an open difference under the insurer’s name.',
    c2AboveRefusedDone:
      'Recording the amount was refused, and nothing changed.',
    c2AboveDrWaits:
      'Money above the insurer’s decision on this claim awaits a second person. Nothing else is recorded on it until then.',
    c2AboveDrAnswered: 'This amount was answered already.',
  },
} as const;
