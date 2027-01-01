/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — the endorsement's invoice, a premium that is the office's
 * own, a withdrawn settlement and a cancelled voucher.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٦.
 */
export const MODULE14_LEFT = {
  AR: {
    m14cDrPaid: 'دُفع شيء من هذه التسوية، فلا تُسحب. سجّل الفرق على صفحتها.',
    m14cDrTaxDocument: 'سُجّلت فاتورة ضريبية على هذه التسوية، فلا تُسحب.',
    m14cDrWithdrawn: 'هذه التسوية مسحوبة. عمولاتها تدخل تسوية أخرى.',
    m14iDrNoPremium: 'هذا الملحق لم يزد المبلغ، فلا فاتورة له.',
    m14oDrRemittance:
      'أخذت شركة التأمين هذا القسط من عمولة المكتب. ما دفعه العميل مال المكتب، فلا يُورَّد للشركة.',
    m14oDrDay: 'يوم التحويل لم يأتِ بعد. اكتب اليوم الذي خرج فيه المال.',
    m14oDrNothing: 'لم يبقَ في حساب الأمانة شيء للمكتب من هذه الدفعة.',
    m14oDrMatching:
      'طابِق هذه الدفعة أولاً على صفحة فاتورتها، ثم انقلها إلى مال المكتب.',
    m14oDrBefore: 'دفع العميل بعد هذا اليوم. اكتب يوم التحويل بعد يوم القبض.',
    m14vDrCancelled: 'هذا السند ملغى.',
    m14vDrAsked: 'طُلب إلغاء هذا السند من قبل، وينتظر الردّ.',
    m14vDrAnswered: 'رُدّ على هذا الطلب من قبل.',
    m14vDrReason: 'اكتب سبب الرفض ليعرف من طلب الإلغاء ما يفعل.',
    m14vDrBank: 'هذا المال ظاهر في كشف البنك، فالسند قائم ولا يُلغى.',
    m14vDrCheque:
      'هذا السند على شيك. سجّل خطوة الشيك على شاشة الشيكات بدل إلغاء السند.',
    m14vDrBalance:
      'دُفع هذا السند من رصيد العميل المحفوظ، ولم يتحرّك مال في البنك. لا يُلغى من هنا.',
    m14vDrTransfer: 'خرج هذا القسط من حساب الأمانة. ألغِ سند خروجه أولاً.',
    m14vDrSettlement:
      'عمولة هذا القسط على تسوية مع شركة التأمين. اسحب التسوية أولاً، إن لم يُدفع منها شيء.',
    m14vDrDifference: 'على هذه الدفعة فرق مفتوح. أقفله أولاً.',
    m14vTransferCancelled: 'أُلغي',
    m14vTransferBackTab: 'رجع أو أُلغي',
    m14vTransferCancelledOn:
      'ألغى المكتب هذا التحويل يوم {اليوم}، والمبلغ ما زال مستحقاً لشركة التأمين.',
    m14vDrTransferCancelled:
      'ألغى المكتب هذا التحويل، فلا جواب عليه. يحوّل المكتب المبلغ من جديد.',
    m14vInsurerConfirmed:
      'أكّدت شركة التأمين على بوابتها أن هذا التحويل وصلها يوم {اليوم}. إن أُلغي السند يُطلب من المكتب أن يدفع المبلغ مرة أخرى.',
    m14vOfEndorsement: 'لملحق زاد المبلغ',
    m14vOfEndorsementNumber: 'للملحق رقم {الرقم}',
    m14vDrDebt:
      'أُقفل باقي هذا الدين بلا تحصيل على أساس ما قُبض بهذا السند، فلا يُلغى.',
    m14vDrCarried:
      'حمل المكتب باقي هذه الدفعة، أو خصمته شركة التأمين من العمولة، على أساس ما قُبض بهذا السند، فلا يُلغى.',
    m14vDrWentOn:
      'المال الذي دخل بهذا السند دُفع أو حُفظ للعميل. ألغِ سند خروجه أولاً.',
    m14vKind: 'طلب إلغاء سند',
    m14vPair: 'من طلب إلغاء السند / من أجاب على طلبه',
    m14vNotifWaiting: 'طلبات إلغاء سندات تنتظر قرارك',
    m14vMovToOffice: 'قسط أخذته الشركة من العمولة، نُقل إلى مال المكتب',
    m14vMovToOfficeBack: 'إلغاء نقل القسط إلى مال المكتب',
    m14vMovReceiptBack: 'إلغاء قبض من العميل',
    m14vMovRefundInBack: 'إلغاء مردود وصل من شركة التأمين',
    m14vMovClaimInBack: 'إلغاء قبض مال مطالبة',
    m14cWithdraw: 'اسحب التسوية',
    m14cWithdrawIntro:
      'لم تدفع شركة التأمين من هذه التسوية شيئاً. إذا سحبتها عادت عمولاتها لتدخل تسوية أخرى، وتبقى هذه برقمها.',
    m14cWithdrawReason: 'سبب السحب',
    m14cWithdrawDone: 'سُحبت التسوية.',
    m14cWithdrawnLine: 'سحبها {الاسم} في {التاريخ}. السبب: {السبب}',
    m14cSWithdrawn: 'مسحوبة',
    m14iWaiting: 'ملاحق زادت المبلغ ولا فاتورة لها: {العدد}',
    m14iFailed: 'تعذّر تحميل الملاحق التي زادت المبلغ.',
    m14iChoose: 'الوثيقة أو الملحق',
    m14iOption: 'ملحق: {التغيير} · زاد القسط {المبلغ}',
    m14iOptionWhole: 'ملحق: {التغيير} · زاد المبلغ {المبلغ}',
    m14iPremium: 'زاد القسط في هذا الملحق: {المبلغ}',
    m14iOf: 'فاتورة ملحق زاد المبلغ',
    m14iOfDay: 'فاتورة ملحق زاد المبلغ، ساري من {التاريخ}',
    m14oTitle: 'أقساط دفعها العملاء بعد أن أخذتها الشركة من عمولتك',
    m14oIntro:
      'أخذت الشركة هذه الأقساط من عمولة المكتب، ثم دفعها العميل. هذا المال للمكتب. حوّله من حساب الأمانة إلى حساب المكتب، ثم سجّل التحويل هنا.',
    m14oTakenOn: 'أخذتها الشركة في {التاريخ}',
    m14oTake: 'سجّل نقله إلى مال المكتب',
    m14oDay: 'يوم التحويل',
    m14oReference: 'رقم التحويل من البنك',
    m14oDone: 'سُجّل النقل بالسند {الرقم}.',
    m14oFailed: 'لم يُسجَّل النقل. حاول مرة أخرى.',
    m14oLoadError: 'لم نستطع قراءة هذه الأقساط. حاول مرة أخرى.',
    m14oTookLine: 'نُقل إلى مال المكتب: {المبلغ}',
    m14oOwedLine: 'للمكتب في حساب الأمانة: {المبلغ}',
    m14vTab: 'إلغاء السندات',
    m14vAsk: 'اطلب إلغاء السند',
    m14vAskIntro:
      'يبقى السند {الرقم} برقمه ويُطبع عليه «ملغى»، وتُكتب حركة معاكسة تعيد المال كما كان. لا يُلغى قبل أن يوافق شخص آخر.',
    m14vReason: 'سبب الإلغاء',
    m14vAskDone: 'أُرسل الطلب. ينتظر موافقة شخص آخر.',
    m14vFailed: 'لم يتم. حاول مرة أخرى.',
    m14vWaits: 'طُلب إلغاؤه وينتظر الردّ',
    m14vCancelledMark: 'ملغى',
    m14vCancelledLine: 'أُلغي في {التاريخ}. السبب: {السبب}',
    m14vLoadError: 'لم نستطع قراءة الطلبات. حاول مرة أخرى.',
    m14vShow: 'الطلبات',
    m14vStateWaiting: 'تنتظر الردّ',
    m14vStateAnswered: 'رُدّ عليها',
    m14vNone: 'لا طلب ينتظر الردّ.',
    m14vNoneNext: 'يُطلب إلغاء السند من لسان «السندات».',
    m14vNoneAnswered: 'لم يُردّ على طلب بعد.',
    m14vAskedBy: 'طلبه {الاسم} في {التاريخ}',
    m14vAnsweredBy: 'ردّ عليه {الاسم} في {التاريخ}',
    m14vApproved: 'أُلغي',
    m14vRefused: 'رُفض',
    m14vApprove: 'وافق على الإلغاء',
    m14vRefuse: 'ارفض الإلغاء',
    m14vApproveNote:
      'عند الموافقة تُكتب حركة معاكسة اليوم، ويعود ما سدّده السند مستحقاً.',
    m14vRefuseNote: 'يبقى السند كما هو، ويرى من طلب الإلغاء السبب.',
    m14vSecond: 'أنت طلبت إلغاء هذا السند، فيردّ عليه شخص آخر.',
    m14vApprovedDone: 'أُلغي السند.',
    m14vRefusedDone: 'رُفض الطلب وبقي السند.',
  },
  EN: {
    m14cDrPaid:
      'The insurer paid part of this settlement, so it is not withdrawn. Record the difference on its page.',
    m14cDrTaxDocument:
      'A tax invoice is recorded on this settlement, so it is not withdrawn.',
    m14cDrWithdrawn:
      'This settlement was withdrawn. Its commissions go on another settlement.',
    m14iDrNoPremium:
      'This endorsement did not raise the amount, so it has no invoice.',
    m14oDrRemittance:
      'The insurer took this premium off the office’s commission. What the customer paid is the office’s own, so it is not sent on.',
    m14oDrDay:
      'The day of the transfer has not come. Write the day the money moved.',
    m14oDrNothing:
      'Nothing of this instalment is the office’s own in the trust account.',
    m14oDrMatching:
      'Match this instalment on its invoice first, then move it to the office’s money.',
    m14oDrBefore:
      'The customer paid after this day. Write a day after the money came in.',
    m14vDrCancelled: 'This voucher is cancelled.',
    m14vDrAsked:
      'Cancelling this voucher was asked for already and waits for an answer.',
    m14vDrAnswered: 'This request was answered already.',
    m14vDrReason:
      'Write why you refuse, so whoever asked knows what to do next.',
    m14vDrBank: 'The bank’s statement shows this money, so the voucher stands.',
    m14vDrCheque:
      'This voucher is on a cheque. Record the cheque’s step on the cheques screen instead.',
    m14vDrBalance:
      'This voucher used the customer’s kept balance and no money moved at the bank. It is not cancelled here.',
    m14vDrTransfer:
      'This premium left the trust account. Cancel the voucher it left by first.',
    m14vDrSettlement:
      'The commission of this premium is on a settlement. Withdraw the settlement first, if nothing of it was paid.',
    m14vDrDifference:
      'A difference about this instalment is open. Close it first.',
    m14vTransferCancelled: 'Cancelled',
    m14vTransferBackTab: 'Came back or cancelled',
    m14vTransferCancelledOn:
      'The office cancelled this transfer on {اليوم}, and the amount is still owed to the insurance company.',
    m14vDrTransferCancelled:
      'The office cancelled this transfer, so there is nothing to answer. The office transfers the amount again.',
    m14vInsurerConfirmed:
      'The insurance company confirmed in its portal that this transfer arrived on {اليوم}. If the paper is cancelled, the office owes the amount again.',
    m14vOfEndorsement: 'For a change that raised the amount',
    m14vOfEndorsementNumber: 'For change number {الرقم}',
    m14vDrDebt:
      'The rest of this debt was closed uncollected on what this voucher received, so it is not cancelled.',
    m14vDrCarried:
      'The office carried the rest of this instalment, or the insurer took it off the commission, on what this voucher received, so it is not cancelled.',
    m14vDrWentOn:
      'What came in on this voucher was paid out or kept for the customer. Cancel the voucher it left by first.',
    m14vKind: 'Request to cancel a voucher',
    m14vPair: 'Who asked for the voucher to be cancelled / who answered',
    m14vNotifWaiting: 'Requests to cancel vouchers, waiting for your decision',
    m14vMovToOffice:
      'Premium the insurer took from the commission, moved to the office’s money',
    m14vMovToOfficeBack: 'Move to the office’s money cancelled',
    m14vMovReceiptBack: 'Receipt from the customer cancelled',
    m14vMovRefundInBack: 'Refund received from the insurer cancelled',
    m14vMovClaimInBack: 'Claim money received cancelled',
    m14cWithdraw: 'Withdraw the settlement',
    m14cWithdrawIntro:
      'The insurer paid nothing of this settlement. Withdraw it and its commissions are free for another settlement; this one keeps its number.',
    m14cWithdrawReason: 'Reason for withdrawing',
    m14cWithdrawDone: 'The settlement was withdrawn.',
    m14cWithdrawnLine: 'Withdrawn by {الاسم} on {التاريخ}. Reason: {السبب}',
    m14cSWithdrawn: 'Withdrawn',
    m14iWaiting:
      'Endorsements that raised a premium and have no invoice: {العدد}',
    m14iFailed: 'The endorsements that raised a premium could not be loaded.',
    m14iChoose: 'Policy or endorsement',
    m14iOption: 'Endorsement: {التغيير} · added {المبلغ}',
    m14iOptionWhole: 'Endorsement: {التغيير} · raised the amount by {المبلغ}',
    m14iPremium: 'Added to the premium by this endorsement: {المبلغ}',
    m14iOf: 'Invoice of an endorsement that raised the amount',
    m14iOfDay:
      'Invoice of an endorsement that raised the amount, in force from {التاريخ}',
    m14oTitle:
      'Premiums customers paid after the insurer took them from your commission',
    m14oIntro:
      'The insurer took these premiums off the office’s commission, and the customer paid afterwards. This money is the office’s. Transfer it from the trust account to the office’s account, then record the transfer here.',
    m14oTakenOn: 'Taken by the insurer on {التاريخ}',
    m14oTake: 'Record the move to the office’s money',
    m14oDay: 'Day of the transfer',
    m14oReference: 'The bank’s transfer number',
    m14oDone: 'Recorded on voucher {الرقم}.',
    m14oFailed: 'The move was not recorded. Try again.',
    m14oLoadError: 'These premiums could not be read. Try again.',
    m14oTookLine: 'Moved to the office’s money: {المبلغ}',
    m14oOwedLine: 'The office’s own in the trust account: {المبلغ}',
    m14vTab: 'Cancelled vouchers',
    m14vAsk: 'Ask to cancel this voucher',
    m14vAskIntro:
      'Voucher {الرقم} keeps its number and prints «Cancelled», and an opposite movement puts the money back as it was. It is not cancelled before another person approves.',
    m14vReason: 'Reason for cancelling',
    m14vAskDone:
      'The request was sent. It waits for another person’s approval.',
    m14vFailed: 'It was not done. Try again.',
    m14vWaits: 'Asked to be cancelled, waiting for an answer',
    m14vCancelledMark: 'Cancelled',
    m14vCancelledLine: 'Cancelled on {التاريخ}. Reason: {السبب}',
    m14vLoadError: 'The requests could not be read. Try again.',
    m14vShow: 'Requests',
    m14vStateWaiting: 'Waiting for an answer',
    m14vStateAnswered: 'Answered',
    m14vNone: 'No request waits for an answer.',
    m14vNoneNext:
      'A voucher’s cancellation is asked for from the «Vouchers» tab.',
    m14vNoneAnswered: 'No request was answered yet.',
    m14vAskedBy: 'Asked by {الاسم} on {التاريخ}',
    m14vAnsweredBy: 'Answered by {الاسم} on {التاريخ}',
    m14vApproved: 'Cancelled',
    m14vRefused: 'Refused',
    m14vApprove: 'Approve the cancellation',
    m14vRefuse: 'Refuse the cancellation',
    m14vApproveNote:
      'On approval an opposite movement is written today, and what the voucher had settled is owed again.',
    m14vRefuseNote:
      'The voucher stays as it is, and whoever asked sees the reason.',
    m14vSecond:
      'You asked for this voucher to be cancelled, so another person answers.',
    m14vApprovedDone: 'The voucher was cancelled.',
    m14vRefusedDone: 'The request was refused and the voucher stands.',
  },
} as const;
