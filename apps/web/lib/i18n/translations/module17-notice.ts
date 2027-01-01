// MODULE 17 — what an insurance company begins itself (a cancellation or a change), its second person
// where it chose one, and the office's answer.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER and is registered in
// `docs/arabic-written-by-engineer.md` for the owner to read and change.
export const MODULE17_NOTICE = {
  AR: {
    m17CnBegin: 'إشعار إلغاء أو تعديل',
    m17CnBeginHint:
      'يصل إلى المكتب إشعاراً يقرؤه الموظف ويسجّله، ولا تتغيّر الوثيقة عنده قبل ذلك.',
    m17CnHeading: 'إشعارات أرسلتها شركتك',
    m17CnKind: 'المطلوب',
    m17CnChoose: 'اختر',
    m17CnMoney: 'أثره على المبلغ',
    m17CnMoneyAdds: 'يُضاف مبلغ إلى المستحق',
    m17CnMoneyBack: 'يُعاد مبلغ من شركتك',
    m17CnMoneyNone: 'لا يتغيّر المبلغ',
    m17CnReason: 'السبب',
    m17CnReasonHint: 'يقرؤه موظف المكتب. اكتب عشرة أحرف على الأقل.',
    m17CnNumber: 'رقم الملحق عند شركتك (إن وُجد)',
    m17CnPaper: 'ورقة الإشعار',
    m17CnCoverChanges: 'تتغيّر التغطية نفسها',
    m17CnCoverHint:
      'اكتب التغطية كاملة كما تصبح بعد التغيير. بدأنا من تغطية الوثيقة.',
    m17CnSend: 'إرسال الإشعار إلى المكتب',
    m17CnSendError: 'تعذّر إرسال الإشعار.',
    m17CnSent: 'أُرسل الإشعار إلى المكتب.',
    m17CnAnswerSent: 'أُرسل الردّ إلى المكتب.',
    m17CnWaitsSecond:
      'حُفظ، وينتظر تأكيد زميل آخر في شركتك قبل أن يصل إلى المكتب.',
    m17CnStateSent: 'بانتظار جواب المكتب',
    m17CnStateRecorded: 'سجّله المكتب',
    m17CnStateDeclined: 'ردّه المكتب',
    m17CnDeclinedWhy: 'سبب الردّ: {السبب}',
    m17CnSentBy: '{الموظف}، {الوقت}',

    m17CnBasisPro: 'بالنسبة إلى المدة الباقية',

    m17CnNewCover: 'التغطية بعد التغيير',
    m17CnEvSent: 'أرسلت شركتك إشعار إلغاء أو تعديل.',
    m17CnEvRecorded: 'سجّل المكتب إشعار شركتك على الوثيقة.',
    m17CnEvDeclined: 'ردّ المكتب إشعار شركتك بسبب.',
    m17SpHeading: 'بانتظار شخص ثانٍ',
    m17SpIntro: 'كتبها زميل، ولا تصل إلى المكتب قبل أن يؤكّدها شخص غيره.',
    m17SpMine: 'كتبتَه أنت، وينتظر زميلاً يؤكّده.',
    m17SpWroteBy: 'كتبه {الموظف}، {الوقت}',
    m17SpAnswers: 'تأكيد تغيير طلبه المكتب',
    m17SpBegins: 'إشعار تبدؤه شركتك',
    m17SpConfirm: 'تأكيد وإرسال إلى المكتب',
    m17SpReturn: 'إعادته إلى كاتبه',
    m17SpTakeBack: 'سحبه',
    m17SpReturnReason: 'السبب',
    m17SpReturned: 'أعاده {الموظف}: {السبب}',
    m17SpSeen: 'فهمت',
    m17SpError: 'تعذّر الحفظ.',
    m17SpLoadError: 'تعذّر تحميل ما ينتظر شخصاً ثانياً — حاول مرة أخرى.',
    m17SpHasPaper: 'معه ورقة',
    m17SpConfirmed: 'أُرسل إلى المكتب.',
    m17SpGaveBack: 'أُعيد إلى كاتبه.',
    m17KindCompanyNotice: 'إشعار من شركة التأمين',
    m17KindChangeDraft: 'تعديل ينتظر التأكيد عند الشركة',
    m17CmHeading: 'تأكيد التعديل والإلغاء',
    m17CmIntro:
      'هل يحتاج تأكيد تعديل أو إلغاء إلى شخصين؟ الرفض لا يحتاج إلى شخص ثانٍ في الحالتين.',
    m17CmField: 'من يؤكّد التعديل والإلغاء',
    m17CmCombined: 'شخص واحد يكتبه ويرسله',
    m17CmSegregated: 'شخص يكتبه، وآخر يؤكّده',
    m17CmNever: 'لم تغيّره شركتك، فالمعمول به شخص واحد.',
    m17CmTabHeading: 'التسعير والاعتماد',
    m17OnTab: 'إشعارات من الشركات',
    m17OnTabReplies: 'ردود على طلباتك',
    m17OnDescription:
      'إلغاء أو تعديل بدأته شركة التأمين. لا يغيّر الوثيقة ولا المال قبل أن تسجّله.',
    m17OnHeading: 'ما أرسلته الشركة من نفسها',
    m17OnShow: 'أي الإشعارات تظهر',
    m17OnAll: 'الكل',
    m17OnWaiting: 'بانتظار جوابك',
    m17OnRecorded: 'سُجّل',
    m17OnDeclined: 'رُدّ بسبب',
    m17OnNone: 'لا إشعارات',
    m17OnNoneNext:
      'يظهر هنا ما ترسله شركة تأمين من بوابتها عن وثيقة تتابعها أنت.',
    m17OnNoneInState: 'لا إشعارات في هذه الحالة',
    m17OnLoadError: 'تعذّر تحميل إشعارات الشركات — حاول مرة أخرى.',
    m17OnPolicy: 'الوثيقة',
    m17OnPolicyNoNumber: 'وثيقة بلا رقم بعد',
    m17OnArrived: 'وصل',
    m17OnReason: 'سبب الشركة: {السبب}',
    m17OnRecord: 'تسجيله على الوثيقة',
    m17OnRecordCancel: 'تسجيل الإلغاء',
    m17OnDecline: 'ردّه بسبب',
    m17OnRecordHint:
      'يُسجَّل بأرقام الشركة كما هي، ولا تكتب شيئاً منها ثانية. ثم يكمل في «الملاحق» بالخطوات المعتادة.',
    m17OnDeclineHint: 'تقرؤه شركة التأمين. اكتب عشرة أحرف على الأقل.',
    m17OnDeclineSend: 'إرسال الردّ إلى الشركة',
    m17OnRecordError: 'تعذّر تسجيل الإشعار.',
    m17OnDeclineError: 'تعذّر إرسال الردّ.',
    m17OnRecordedDone: 'سُجّل على الوثيقة.',
    m17OnDeclinedDone: 'أُرسل الردّ إلى الشركة.',
    m17OnOpenPolicy: 'فتح الوثيقة',
    m17OnAnswered: '{الموظف}، {الوقت}',
    m17OnAdds: '{المبلغ} تُضاف إلى المستحق للشركة',
    m17OnBack: '{المبلغ} تُعيدها الشركة',
    m17OnNoMoney: 'لا يتغيّر المبلغ',
    m17OnNeedsCode: 'يجيب عنه من يسجّل هذا النوع في مكتبك.',
    m17CnRecordedLine: 'بدأته الشركة بإشعار، وسُجّل كما هو. يسري من {التاريخ}.',
    notifCompanyNoticeNew: 'إشعارات من شركات التأمين تنتظر جوابك',
    notifGateChangeToConfirm: 'تعديلات تنتظر تأكيدك',
    homeActCompanyNoticeNew: 'أجب عن إشعارات شركات التأمين',
    homeActGateChangeToConfirm: 'أكّد التعديلات التي كتبها زميلك',
    drGateCompanyNoticeBeforeReceipt:
      'لم يستلم المكتب هذه الوثيقة بعد، فلا يُرسَل عنها إشعار.',
    drGateCompanyNoticeOutsideThePeriod:
      'يوم السريان يجب أن يكون ضمن مدة الوثيقة.',
    drGateCancellationAlreadyAsked:
      'طلب المكتب إلغاء هذه الوثيقة من قبل. أجب عن طلبه من «تغييرات بانتظار الردّ».',
    drGateCompanyNoticeCoverInvalid:
      'اكتب التغطية بعد التغيير كاملة: مبالغ التأمين والحدود، من قوائم هذا الفرع.',
    drGateCompanyNoticeCancellationWaits:
      'أرسلت شركتك إشعار إلغاء لهذه الوثيقة، وما زال ينتظر جواب المكتب.',
    drGateCompanyNoticeNeedsItsCode:
      'ليست لديك صلاحية تسجيل هذا النوع. يجيب عنه من يسجّل الملاحق أو الإلغاء في مكتبك.',
    drGateCompanyNoticeAlreadyAnswered:
      'أُجيب عن إشعار الشركة من قبل. حدّث الصفحة لترى الجواب.',
    drGateCompanyNoticeCancellationUnderWay:
      'على هذه الوثيقة إلغاء مسجّل من قبل. اسحبه أولاً، أو أجب الشركة بسبب.',
    drGateCompanyNoticeHalfRecorded:
      'كُتب هذا الإشعار على الوثيقة وانقطع قبل آخر خطوة. اضغط التسجيل مرة أخرى ليكتمل.',
    drGateChangeWaitsForSecondPerson:
      'كُتب جواب لهذا التغيير، وينتظر تأكيد زميل آخر في شركتك.',
    drGateChangeDraftAlreadyDecided:
      'أكّده زميلك أو أعاده من قبل. حدّث الصفحة.',
    drGateChangeNeedsAnotherPerson: 'اختارت شركتك أن يؤكّده شخص غير الذي كتبه.',
  },
  EN: {
    m17CnBegin: 'Notice of cancellation or change',
    m17CnBeginHint:
      'It reaches the office as a notice its employee reads and records. The policy does not change there before that.',
    m17CnHeading: 'Notices your company sent',
    m17CnKind: 'What it asks for',
    m17CnChoose: 'Choose',
    m17CnMoney: 'Its effect on the amount',
    m17CnMoneyAdds: 'An amount is added to what is due',
    m17CnMoneyBack: 'Your company gives an amount back',
    m17CnMoneyNone: 'The amount does not change',
    m17CnReason: 'Reason',
    m17CnReasonHint: 'The office’s employee reads it. At least ten characters.',
    m17CnNumber: 'Your endorsement number (if any)',
    m17CnPaper: 'Notice paper',
    m17CnCoverChanges: 'The cover itself changes',
    m17CnCoverHint:
      'State the whole cover as it becomes. It starts from the policy’s cover.',
    m17CnSend: 'Send the notice to the office',
    m17CnSendError: 'Could not send the notice.',
    m17CnSent: 'The notice was sent to the office.',
    m17CnAnswerSent: 'The answer was sent to the office.',
    m17CnWaitsSecond:
      'Saved. It waits for another colleague to confirm it before it reaches the office.',
    m17CnStateSent: 'Waiting for the office',
    m17CnStateRecorded: 'Recorded by the office',
    m17CnStateDeclined: 'Declined by the office',
    m17CnDeclinedWhy: 'Reason: {السبب}',
    m17CnSentBy: '{الموظف}, {الوقت}',

    m17CnBasisPro: 'In proportion to the time left',

    m17CnNewCover: 'Cover after the change',
    m17CnEvSent: 'Your company sent a notice of cancellation or change.',
    m17CnEvRecorded: 'The office recorded your company’s notice on the policy.',
    m17CnEvDeclined: 'The office declined your company’s notice with a reason.',
    m17SpHeading: 'Waiting for a second person',
    m17SpIntro:
      'Written by a colleague. They do not reach the office until somebody else confirms them.',
    m17SpMine: 'You wrote it. It waits for a colleague.',
    m17SpWroteBy: 'Written by {الموظف}, {الوقت}',
    m17SpAnswers: 'Confirming a change the office asked for',
    m17SpBegins: 'A notice your company begins',
    m17SpConfirm: 'Confirm and send to the office',
    m17SpReturn: 'Send back to its writer',
    m17SpTakeBack: 'Take it back',
    m17SpReturnReason: 'Reason',
    m17SpReturned: '{الموظف} sent it back: {السبب}',
    m17SpSeen: 'Understood',
    m17SpError: 'Could not save.',
    m17SpLoadError:
      'Could not load what waits for a second person — try again.',
    m17SpHasPaper: 'With a paper',
    m17SpConfirmed: 'Sent to the office.',
    m17SpGaveBack: 'Sent back to its writer.',
    m17KindCompanyNotice: 'Notice from the insurer',
    m17KindChangeDraft: 'Change awaiting confirmation at the company',
    m17CmHeading: 'Confirming a change or a cancellation',
    m17CmIntro:
      'Does confirming a change or a cancellation need two people? A refusal needs no second person either way.',
    m17CmField: 'Who confirms a change or a cancellation',
    m17CmCombined: 'One person writes and sends it',
    m17CmSegregated: 'One person writes it, another confirms it',
    m17CmNever: 'Your company has not changed it, so one person is enough.',
    m17CmTabHeading: 'Pricing and approval',
    m17OnTab: 'Notices from companies',
    m17OnTabReplies: 'Replies to your requests',
    m17OnDescription:
      'A cancellation or change the insurance company began. It changes neither the policy nor the money until you record it.',
    m17OnHeading: 'What the company sent on its own',
    m17OnShow: 'Which notices to show',
    m17OnAll: 'All',
    m17OnWaiting: 'Waiting for your answer',
    m17OnRecorded: 'Recorded',
    m17OnDeclined: 'Declined with a reason',
    m17OnNone: 'No notices',
    m17OnNoneNext:
      'What an insurance company sends from its portal about a policy you follow appears here.',
    m17OnNoneInState: 'No notices in this state',
    m17OnLoadError: 'Could not load the companies’ notices — try again.',
    m17OnPolicy: 'Policy',
    m17OnPolicyNoNumber: 'A policy with no number yet',
    m17OnArrived: 'Arrived',
    m17OnReason: 'The company’s reason: {السبب}',
    m17OnRecord: 'Record it on the policy',
    m17OnRecordCancel: 'Record the cancellation',
    m17OnDecline: 'Decline with a reason',
    m17OnRecordHint:
      'It is recorded with the company’s own figures; you type none of them again. It then goes on under “Endorsements” by the usual steps.',
    m17OnDeclineHint:
      'The insurance company reads it. At least ten characters.',
    m17OnDeclineSend: 'Send the answer to the company',
    m17OnRecordError: 'Could not record the notice.',
    m17OnDeclineError: 'Could not send the answer.',
    m17OnRecordedDone: 'Recorded on the policy.',
    m17OnDeclinedDone: 'The answer was sent to the company.',
    m17OnOpenPolicy: 'Open the policy',
    m17OnAnswered: '{الموظف}, {الوقت}',
    m17OnAdds: '{المبلغ} added to what is due to the company',
    m17OnBack: '{المبلغ} given back by the company',
    m17OnNoMoney: 'The amount does not change',
    m17OnNeedsCode: 'Whoever records this kind in your office answers it.',
    m17CnRecordedLine:
      'The company began it with a notice, recorded as it is. From {التاريخ}.',
    notifCompanyNoticeNew: 'Insurance company notices waiting for your answer',
    notifGateChangeToConfirm: 'Changes waiting for your confirmation',
    homeActCompanyNoticeNew: 'Answer the insurance companies’ notices',
    homeActGateChangeToConfirm: 'Confirm the changes your colleague wrote',
    drGateCompanyNoticeBeforeReceipt:
      'The office has not received this policy yet, so no notice about it can be sent.',
    drGateCompanyNoticeOutsideThePeriod:
      'The day it takes effect must be within the policy period.',
    drGateCancellationAlreadyAsked:
      'The office already asked to cancel this policy. Answer its request under “Changes waiting for an answer”.',
    drGateCompanyNoticeCoverInvalid:
      'State the whole cover after the change: its sums insured and limits, from the lists of this line.',
    drGateCompanyNoticeCancellationWaits:
      'Your company already sent a notice to cancel this policy, and it still waits for the office.',
    drGateCompanyNoticeNeedsItsCode:
      'You may not record this kind. Whoever records endorsements or cancellations in your office answers it.',
    drGateCompanyNoticeAlreadyAnswered:
      'The company’s notice was already answered. Refresh to see the answer.',
    drGateCompanyNoticeCancellationUnderWay:
      'A cancellation is already recorded on this policy. Withdraw it first, or answer the company with a reason.',
    drGateCompanyNoticeHalfRecorded:
      'This notice was written on the policy and cut before the last step. Press record again to finish it.',
    drGateChangeWaitsForSecondPerson:
      'An answer to this change was written and waits for a second colleague to confirm it.',
    drGateChangeDraftAlreadyDecided:
      'A colleague already confirmed it or sent it back. Refresh the page.',
    drGateChangeNeedsAnotherPerson:
      'Your company chose that somebody other than its writer confirms it.',
  },
} as const;
