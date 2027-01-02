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
    c2ApIntro:
      'الطلبات التي تنتظر شخصاً ثانياً في مكتبك: أين وصل كل طلب، ومن ينتظر.',
    c2ApMine: 'تنتظرك أنت',
    c2ApAll: 'كل الطلبات المنتظرة',
    c2ApNoneMine: 'لا طلب ينتظرك',
    c2ApNoneMineNext: 'حين يصل دورك في طلب يظهر هنا، وفي الجرس.',
    c2ApNone: 'لا طلب ينتظر موافقة',
    c2ApNoneNext: 'كل ما طُلب أُجيب عنه.',
    c2ApLoadError: 'تعذّر تحميل الطلبات المنتظرة. حاول مرة أخرى.',
    c2ApActionError: 'تعذّر حفظ ما فعلته. حاول مرة أخرى.',
    c2ApRefused: 'هذه الصفحة لمن يطلب موافقة أو يعطيها.',
    c2ApRoleGone: 'دور بلا اسم',
    c2ApKindGone: 'طلب موافقة',
    c2ApStageOf: 'المرحلة {المرحلة} من {المراحل}',
    c2ApStandsAt: 'وصل إلى المرحلة {المرحلة} من {المراحل}.',
    c2ApApproved: 'وافق',
    c2ApWaitingNow: 'ينتظر الآن',
    c2ApNotYet: 'لم يصل بعد',
    c2ApBy: '{الموظف}، {التاريخ}',
    c2ApInPlace: 'وافق مكان صاحب الدور:',
    c2ApWaitsRole: 'ينتظر {الدور}: {الأسماء}.',
    c2ApWaitsAny: 'ينتظر أحد هؤلاء: {الأسماء}.',
    c2ApNobodyInRole:
      'ينتظر {الدور}، ولا أحد غير صاحب الطلب يحمل هذا الدور اليوم.',
    c2ApNobody:
      'لا أحد غير صاحب الطلب يستطيع أن يوافق اليوم. يعطي مدير المكتب الصلاحية لشخص ثانٍ.',
    c2ApSince: 'ينتظر منذ {التاريخ}.',
    c2ApPlaceFrom: 'إن بقي بلا جواب يستطيع غيره أن يوافق مكانه من {التاريخ}.',
    c2ApApproveStage: 'وافق على هذه المرحلة',
    c2ApStandIn: 'وافق مكان الغائب',
    c2ApStandInNote:
      'هذه المرحلة على {الدور} ولم يُجَب عنها. يُسجَّل اسمك وسببك على الطلب، ويراهما كل من يفتحه.',
    c2ApStandInWhy: 'لماذا توافق أنت؟',
    c2ApStandInHint: 'مثلاً: المدير في إجازة حتى الأحد. عشرة أحرف على الأقل.',
    c2ApTakenDecide: 'سُجّل. بقي القرار نفسه: افتح الطلب وقرّر.',
    c2ApStageApproved: 'وافقت على هذه المرحلة، وانتقل الطلب إلى التي بعدها.',
    c2ApMyTurn: 'دورك',
    c2ApAskedByMe: 'طلبته أنت في {التاريخ}',
    c2ApAskedBy: 'طلبه {الموظف} في {التاريخ}',
    c2ApOpenToDecide: 'افتح الطلب وقرّر',
    c2ApOpen: 'افتح الطلب',
    c2ApNotif: 'موافقات تنتظر مرحلتك',
    c2ApHome: 'وافق على مرحلتك',
    c2ApAuditChain: 'سلسلة الموافقات',
    c2ApAuditStage: 'موافقة على مرحلة',
    c2ChIntro:
      'من يوافق على كل نوع من الطلبات، وبعد من: من مرحلة إلى أربع، وكل مرحلة لدور. لا تعطي السلسلة أحداً صلاحية ليست معه.',
    c2ChRefused: 'هذه الصفحة لمدير المكتب ولمن يراجع ضوابطه.',
    c2ChLoadError: 'تعذّر تحميل سلاسل الموافقات. حاول مرة أخرى.',
    c2ChCombined:
      'أعلن مكتبك أن شخصاً واحداً يقوم بالدورين، فلا سلسلة موافقات فيه. إن عاد إلى شخصين اختر السلسلة هنا.',
    c2ChOneSecond: 'يوافق شخص ثانٍ واحد، أيّ من يحمل الصلاحية.',
    c2ChPlaceAfter:
      'إن لم يُجَب عن المرحلة خلال {الأيام} يوم، يستطيع غيره أن يوافق مكانه بسبب مكتوب.',
    c2ChChangedBy: 'آخر تغيير: {الموظف}، {التاريخ}.',
    c2ChChange: 'غيّر مراحل الموافقة',
    c2ChRule:
      'المرحلة الأخيرة هي القرار نفسه. من طلب لا يوافق على طلبه، ومن وافق على مرحلة لا يوافق على غيرها.',
    c2ChNoRole:
      'لا دور في مكتبك يحمل صلاحية هذه الموافقة. أعطها لدور أولاً من صفحة الأدوار.',
    c2ChStage: 'دور المرحلة {المرحلة}',
    c2ChRoleWithPeople: '{الدور} (عدد من يحمله: {العدد})',
    c2ChChooseRole: 'اختر الدور',
    c2ChRemove: 'احذف المرحلة',
    c2ChAdd: 'أضف مرحلة',
    c2ChDays: 'بعد كم يوم يستطيع غيره أن يوافق مكانه؟',
    c2ChDaysHint: 'كي لا يقف الطلب إن غاب صاحب المرحلة. من يوم إلى ثلاثين.',
    c2ChFromNow:
      'يسري على ما يُطلب من الآن. الطلبات الجارية تبقى على ما بدأت به.',
    c2ChSaved: 'حُفظت مراحل الموافقة. تسري على ما يُطلب من الآن.',
    c2ApDrEarlier:
      'هذا الطلب ينتظر المرحلة {المرحلة} من {المراحل} أولاً، وهي على {الدور}.',
    c2ApDrOneEach:
      'وافقت أنت على المرحلة {المرحلة}، فالمرحلة التي بعدها لشخص آخر.',
    c2ApDrRole:
      'المرحلة الأخيرة في هذا الطلب على {الدور}. يقرّر من يحمل هذا الدور.',
    c2ApDrOwn: 'هذا طلبك أنت، فلا توافق على مرحلة منه.',
    c2ApDrLast: 'المرحلة الأخيرة هي القرار نفسه. افتح الطلب وقرّر من صفحته.',
    c2ApDrEarly:
      'هذه المرحلة على {الدور}. يستطيع غيره أن يوافق مكانه بعد {الأيام} يوم من وصولها إليه.',
    c2ApDrReason: 'اكتب لماذا توافق مكان غيرك، بـ{الأدنى} أحرف على الأقل.',
    c2ApDrMeanwhile:
      'وافق غيرك على هذه المرحلة قبل لحظة. حدّث الصفحة لترى أين وصل الطلب.',
    c2ApDrCombined:
      'أعلن مكتبك أن شخصاً واحداً يقوم بالدورين، فلا تُوضَع فيه سلسلة موافقات.',
    c2ApDrRoleMayNot:
      'أحد الأدوار المختارة لا يحمل صلاحية هذه الموافقة. اختر دوراً يحملها، أو أعطه الصلاحية من صفحة الأدوار.',
    c2ApDrMorePeople:
      'كل مرحلة يوافق عليها شخص مختلف، ولا يوجد في مكتبك من يكفي لـ{المراحل} مراحل بهذه الأدوار. قلّل المراحل أو اختر أدواراً أخرى.',
    c2HoIntro:
      'سلّم عملك لزميل مدّة غيابك، من يوم إلى يوم، ثم يعود إليك وحده. زميلك يعمل باسمه وبصلاحياته هو.',
    c2HoNew: 'سلّم عملاً لزميل',
    c2HoHeading: 'تسليم العمل لزميل مدّة غياب',
    c2HoGiven: 'سلّمتها لزميل',
    c2HoReceived: 'استلمتها من زميل',
    c2HoOthers: 'في المكتب كله',
    c2HoNoneGiven: 'لم تسلّم عملك لأحد',
    c2HoNoneGivenNext: 'قبل أن تغيب، سلّم عملك لزميل كي لا يقف عند أحد عملائك.',
    c2HoNoneReceived: 'لا عمل بيدك من زميل',
    c2HoNoneReceivedNext: 'حين يسلّمك زميل عمله يظهر هنا، وفي الجرس.',
    c2HoNoneOthers: 'لم يسلّم أحد غيرك عملاً',
    c2HoNoneOthersNext:
      'إن غاب موظف ولم يسلّم عمله، تسلّمه أنت عنه من الزر أعلاه.',
    c2HoLoadError: 'تعذّر تحميل ما سُلّم من عمل. حاول مرة أخرى.',
    c2HoActionError: 'تعذّر حفظ التسليم. حاول مرة أخرى.',
    c2HoToCome: 'لم يبدأ بعد',
    c2HoRunning: 'جارٍ',
    c2HoEnded: 'انتهى',
    c2HoFrom: 'عمل {من}',
    c2HoTo: 'عملك عند {إلى}',
    c2HoFromTo: 'عمل {من} عند {إلى}',
    c2HoDays: 'من {البداية} إلى {النهاية}',
    c2HoEverything: 'كل العمل المفتوح',
    c2HoWrittenBy: 'سلّمه {الموظف}.',
    c2HoEndedBy: 'أنهاه {الموظف} في {التاريخ}.',
    c2HoShow: 'اعرض السجلات',
    c2HoHide: 'أخفِ السجلات',
    c2HoEnd: 'أعد العمل إلى صاحبه الآن',
    c2HoEndBody:
      'يعود كل العمل إلى صاحبه من هذه اللحظة، ولا يعود زميله يراه إلا إن كانت صلاحياته تفتحه له. ما كتبه زميله يبقى باسمه.',
    c2HoEndedDone: 'عاد العمل إلى صاحبه.',
    c2HoSaved:
      'حُفظ التسليم. يرى زميلك العمل من يوم البداية، ويعود وحده بعد آخر يوم.',
    c2HoNothingOpen: 'لا عمل مفتوح فيه الآن.',
    c2HoOpenList: 'افتح القائمة',
    c2HoWhose: 'عمل من؟',
    c2HoMine: 'عملي أنا',
    c2HoColleague: 'الزميل الذي يستلم',
    c2HoChooseColleague: 'اختر الزميل',
    c2HoNoColleague: 'لا زميل في مكتبك يعمل حسابه اليوم، فلا أحد يستلم العمل.',
    c2HoStart: 'أول يوم',
    c2HoEndDay: 'آخر يوم',
    c2HoEndHint: 'يعود العمل إليك وحده بعد هذا اليوم.',
    c2HoWhich: 'ماذا تسلّم؟',
    c2HoAll: 'كل عملي المفتوح، وما يُسنَد إليّ في المدّة',
    c2HoSome: 'سجلات أختارها',
    c2HoCustomerComes:
      'مع كل عميل تسلّمه يأتي ملفه وفرصه ووثائقه. ومع المطالبة أو الشكوى أو الطلب يأتي ملف عميله.',
    c2HoChooseOne: 'اختر سجلاً واحداً على الأقل، أو سلّم كل العمل.',
    c2HoNote: 'ملاحظة لزميلك',
    c2HoNoteHint:
      'مثلاً: عميل ينتظر اتصالاً يوم الأحد. لا تكتب فيها معلومات صحية.',
    c2HoNoPermission:
      'التسليم لا يعطي زميلك صلاحية ليست معه، ولا يوافق أحدكما بسببه على ما طلبه هو.',
    c2HoSave: 'سلّم العمل',
    c2HoNotif: 'عمل زميل بيدك الآن',
    c2HoHome: 'انظر في عمل زميلك',
    c2HoAudit: 'تسليم عمل مدّة غياب',
    c2HoDrBefore: 'آخر يوم يسبق أول يوم. صحّح أحدهما.',
    c2HoDrOver: 'آخر يوم مضى. اختر يوماً من اليوم فصاعداً.',
    c2HoDrLong:
      'أطول غياب يُسلَّم له العمل سنة. من يترك المكتب يُنقَل عمله نهائياً من ملفه في الموظفين.',
    c2HoDrColleague: 'اختر زميلاً يعمل حسابه اليوم.',
    c2HoDrAway:
      'هذا الزميل سلّم كل عمله هو لغيره في بعض هذه الأيام. اختر زميلاً آخر أو أياماً أخرى.',
    c2HoDrOwner: 'يعيد العمل صاحبه، أو من يسلّم عن الموظفين في مكتبك.',
    c2HoDrEnded: 'انتهى هذا التسليم من قبل، والعمل عند صاحبه.',
    c2HoDrNotHis:
      'أحد السجلات المختارة لم يعد مفتوحاً باسم صاحب العمل. أعد فتح النموذج واختر من جديد.',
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
    c2ApIntro:
      'The requests in your office that await a second person: where each stands, and whom it waits for.',
    c2ApMine: 'Awaiting you',
    c2ApAll: 'Every waiting request',
    c2ApNoneMine: 'No request awaits you',
    c2ApNoneMineNext:
      'When your turn comes on a request, it appears here and on the bell.',
    c2ApNone: 'No request awaits an approval',
    c2ApNoneNext: 'Everything asked has been answered.',
    c2ApLoadError: 'The waiting requests could not be loaded. Try again.',
    c2ApActionError: 'What you did could not be saved. Try again.',
    c2ApRefused: 'This page is for whoever asks for an approval or gives one.',
    c2ApRoleGone: 'An unnamed role',
    c2ApKindGone: 'A request for approval',
    c2ApStageOf: 'Stage {المرحلة} of {المراحل}',
    c2ApStandsAt: 'It stands at stage {المرحلة} of {المراحل}.',
    c2ApApproved: 'Approved',
    c2ApWaitingNow: 'Waiting now',
    c2ApNotYet: 'Not reached yet',
    c2ApBy: '{الموظف}, {التاريخ}',
    c2ApInPlace: 'Approved in place of the role’s holder:',
    c2ApWaitsRole: 'It waits for {الدور}: {الأسماء}.',
    c2ApWaitsAny: 'It waits for one of: {الأسماء}.',
    c2ApNobodyInRole:
      'It waits for {الدور}, and nobody but whoever asked holds this role today.',
    c2ApNobody:
      'Nobody but whoever asked may approve today. The office administrator gives a second person the permission.',
    c2ApSince: 'Waiting since {التاريخ}.',
    c2ApPlaceFrom:
      'If it stays unanswered, another person may approve in the same place from {التاريخ}.',
    c2ApApproveStage: 'Approve this stage',
    c2ApStandIn: 'Approve in the absent person’s place',
    c2ApStandInNote:
      'This stage is for {الدور} and was not answered. Your name and reason are recorded on the request, and whoever opens it sees them.',
    c2ApStandInWhy: 'Why do you approve it?',
    c2ApStandInHint:
      'For example: the manager is on leave until Sunday. Ten characters at least.',
    c2ApTakenDecide:
      'Recorded. The decision itself is left: open the request and decide.',
    c2ApStageApproved:
      'You approved this stage, and the request moved to the next.',
    c2ApMyTurn: 'Your turn',
    c2ApAskedByMe: 'You asked on {التاريخ}',
    c2ApAskedBy: '{الموظف} asked on {التاريخ}',
    c2ApOpenToDecide: 'Open the request and decide',
    c2ApOpen: 'Open the request',
    c2ApNotif: 'Approvals waiting at your stage',
    c2ApHome: 'Approve your stage',
    c2ApAuditChain: 'Chain of approvals',
    c2ApAuditStage: 'Approval of a stage',
    c2ChIntro:
      'Who approves each kind of request, and after whom: one to four stages, each for a role. A chain gives nobody a permission he does not hold.',
    c2ChRefused:
      'This page is for the office administrator and whoever reviews its controls.',
    c2ChLoadError: 'The chains of approvals could not be loaded. Try again.',
    c2ChCombined:
      'Your office declared that one person does both halves, so it has no chain of approvals. If it returns to two people, choose the chain here.',
    c2ChOneSecond:
      'One second person approves: anyone who holds the permission.',
    c2ChPlaceAfter:
      'If a stage is not answered within {الأيام} days, another may approve in its place with a written reason.',
    c2ChChangedBy: 'Last changed by {الموظف}, {التاريخ}.',
    c2ChChange: 'Change the stages of approval',
    c2ChRule:
      'The last stage is the decision itself. Whoever asked approves no stage of his own request, and whoever approved one stage approves no other.',
    c2ChNoRole:
      'No role in your office holds the permission of this approval. Give it to a role first, on the roles page.',
    c2ChStage: 'The role of stage {المرحلة}',
    c2ChRoleWithPeople: '{الدور} (held by {العدد})',
    c2ChChooseRole: 'Choose the role',
    c2ChRemove: 'Remove the stage',
    c2ChAdd: 'Add a stage',
    c2ChDays: 'After how many days may another approve in the same place?',
    c2ChDaysHint:
      'So that a request does not stop when the stage’s holder is absent. One to thirty days.',
    c2ChFromNow:
      'It applies to what is asked from now on. Requests in progress keep what they began with.',
    c2ChSaved: 'The stages are saved. They apply to what is asked from now on.',
    c2ApDrEarlier:
      'This request waits for stage {المرحلة} of {المراحل} first, which is for {الدور}.',
    c2ApDrOneEach:
      'You approved stage {المرحلة}, so the next one is for another person.',
    c2ApDrRole:
      'The last stage of this request is for {الدور}. Whoever holds that role decides.',
    c2ApDrOwn: 'This is your own request, so you approve no stage of it.',
    c2ApDrLast:
      'The last stage is the decision itself. Open the request and decide on its page.',
    c2ApDrEarly:
      'This stage is for {الدور}. Another may approve in its place {الأيام} days after it was reached.',
    c2ApDrReason:
      'Write why you approve in another’s place, in at least {الأدنى} characters.',
    c2ApDrMeanwhile:
      'Somebody else approved this stage a moment ago. Refresh to see where the request stands.',
    c2ApDrCombined:
      'Your office declared that one person does both halves, so it takes no chain of approvals.',
    c2ApDrRoleMayNot:
      'One of the chosen roles does not hold the permission of this approval. Choose one that does, or give it the permission on the roles page.',
    c2ApDrMorePeople:
      'Each stage is approved by a different person, and your office has too few for {المراحل} stages with these roles. Use fewer stages or other roles.',
    c2HoIntro:
      'Hand your work to a colleague while you are away, from one day to another, and it returns to you by itself. Your colleague works in his own name and with his own permissions.',
    c2HoNew: 'Hand work to a colleague',
    c2HoHeading: 'Handing work to a colleague for an absence',
    c2HoGiven: 'Handed by you',
    c2HoReceived: 'Handed to you',
    c2HoOthers: 'The whole office',
    c2HoNoneGiven: 'You have handed your work to nobody',
    c2HoNoneGivenNext:
      'Before you are away, hand your work to a colleague so that nothing stops for your customers.',
    c2HoNoneReceived: 'No colleague’s work is in your hand',
    c2HoNoneReceivedNext:
      'When a colleague hands you his work it appears here and on the bell.',
    c2HoNoneOthers: 'Nobody else has handed work over',
    c2HoNoneOthersNext:
      'If an employee is away and has not handed his work over, you hand it over for him with the button above.',
    c2HoLoadError: 'The handed-over work could not be loaded. Try again.',
    c2HoActionError: 'The hand-over could not be saved. Try again.',
    c2HoToCome: 'Not begun yet',
    c2HoRunning: 'Running',
    c2HoEnded: 'Ended',
    c2HoFrom: 'The work of {من}',
    c2HoTo: 'Your work, with {إلى}',
    c2HoFromTo: 'The work of {من}, with {إلى}',
    c2HoDays: 'From {البداية} to {النهاية}',
    c2HoEverything: 'All open work',
    c2HoWrittenBy: 'Handed over by {الموظف}.',
    c2HoEndedBy: 'Ended by {الموظف} on {التاريخ}.',
    c2HoShow: 'Show the records',
    c2HoHide: 'Hide the records',
    c2HoEnd: 'Return the work to its owner now',
    c2HoEndBody:
      'All the work returns to its owner from this moment, and his colleague no longer sees it unless his own permissions open it. What the colleague wrote stays in his name.',
    c2HoEndedDone: 'The work returned to its owner.',
    c2HoSaved:
      'The hand-over is saved. Your colleague sees the work from its first day, and it returns by itself after its last.',
    c2HoNothingOpen: 'No open work stands in it now.',
    c2HoOpenList: 'Open the list',
    c2HoWhose: 'Whose work?',
    c2HoMine: 'My own',
    c2HoColleague: 'The colleague who takes it',
    c2HoChooseColleague: 'Choose the colleague',
    c2HoNoColleague:
      'No colleague in your office has a working account today, so nobody can take the work.',
    c2HoStart: 'First day',
    c2HoEndDay: 'Last day',
    c2HoEndHint: 'The work returns to you by itself after this day.',
    c2HoWhich: 'What do you hand over?',
    c2HoAll: 'All my open work, and what is assigned to me meanwhile',
    c2HoSome: 'Records I choose',
    c2HoCustomerComes:
      'With each customer come his file, opportunities and policies. With a claim, a complaint or a request comes its customer’s file.',
    c2HoChooseOne: 'Choose one record at least, or hand over all the work.',
    c2HoNote: 'A note to your colleague',
    c2HoNoteHint:
      'For example: a customer expects a call on Sunday. Write no health information in it.',
    c2HoNoPermission:
      'A hand-over gives your colleague no permission he lacks, and neither of you approves his own request through it.',
    c2HoSave: 'Hand the work over',
    c2HoNotif: 'A colleague’s work is in your hand now',
    c2HoHome: 'Look at your colleague’s work',
    c2HoAudit: 'Work handed over for an absence',
    c2HoDrBefore: 'The last day comes before the first. Correct one of them.',
    c2HoDrOver: 'The last day has passed. Choose today or a later day.',
    c2HoDrLong:
      'Work is handed over for a year at the most. Whoever leaves the office has his work moved for good, from his file among the employees.',
    c2HoDrColleague: 'Choose a colleague whose account works today.',
    c2HoDrAway:
      'This colleague handed all his own work over for some of these days. Choose another colleague or other days.',
    c2HoDrOwner:
      'The work is taken back by its owner, or by whoever hands work over for employees in your office.',
    c2HoDrEnded:
      'This hand-over has ended already, and the work is with its owner.',
    c2HoDrNotHis:
      'One of the chosen records is no longer open in the owner’s name. Open the form again and choose anew.',
  },
} as const;
