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
    c2AboveDrChanged:
      'غيّرت الشركة قرارها بعد إرسال هذا الطلب. ارفضه، ويُسجَّل المبلغ من جديد على القرار الأخير.',
    c2EndorsementNeedsCover:
      'لم تُكتب تغطية هذه الوثيقة بعد. اكتبها من صفحة الوثيقة أولاً، ثم سجّل التعديل.',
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
    c2ApAct: 'عرض الموافقات المنتظرة',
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
    c2ApNobodyLeft:
      'لم يبقَ أحد غير من طلب ومن وافق، فيقرّر من وافق على مرحلة سابقة.',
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
    c2ChAct: 'عرض مراحل الموافقة',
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
    c2HoOthersAct: 'عرض ما سلّمه غيرك من عمل',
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
    c2HoCannotOpen:
      'صلاحيات {الاسم} لا تفتح: {السجلات}. اختر زميلاً تفتحها صلاحياته، أو اطلب من مدير المكتب أن يعطيه الصلاحية.',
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
    // ط٢٠٢ — a package that leaves by hand is locked
    c2ZipHeading: 'كلمة سر الملف',
    c2ZipFileIs: 'نزل على جهازك ملف مقفل:',
    c2ZipSendApart:
      'أرسل الملف بالبريد، وأرسل كلمة السر بطريقة أخرى: بالهاتف أو برسالة على الجوال. لا تكتبها في البريد نفسه.',
    c2ZipOnce:
      'تظهر هذه الكلمة مرة واحدة، ولا يحفظها النظام. إن ضاعت نزّل الملف من جديد وخذ كلمة جديدة.',
    c2ZipOpensWith:
      'إن لم يفتح الملف عند الشركة فلتفتحه ببرنامج لفك الضغط، لأن بعض الأجهزة لا تفتح الملفات المقفلة وحدها.',
    c2ZipCopy: 'انسخ الكلمة',
    c2ZipCopied: 'نُسخت الكلمة.',
    c2ZipNotCopied: 'لم تُنسخ الكلمة. ظلّلها وانسخها بيدك.',
    c2ZipDone: 'أخذت الكلمة',
    c2ZipClaimOpen: 'تنزيل أوراق المطالبة للشركة',
    c2ZipClaimIntro:
      'تنزل الأوراق التي تختارها في ملف واحد مقفل بكلمة سر، وفيه قائمة بأسمائها.',
    c2ZipClaimGo: 'نزّل الملف المقفل',
    c2ZipClaimError: 'لم ينزل الملف. حاول مرة أخرى.',
    c2DrPackageNeedsPaper: 'اختر ورقة واحدة على الأقل لترسلها للشركة.',
    c2DrPackageTooLarge:
      'الأوراق التي اخترتها أكبر مما يحمله البريد. نزّلها على ملفين، بعضها في كل ملف.',
    c2MailOpen: 'أرسله من بريد المكتب',
    c2MailNoMailbox: 'لم يُربط بريد المكتب بعد. نزّل الحزمة وأرسلها بيدك.',
    c2MailNeedsConsent: 'سجّل موافقة العميل على هذه الشركة أولاً.',
    c2MailHeading: 'إرسال الطلب إلى {الشركة}',
    c2MailLoadError: 'لم تُفتح الرسالة. حاول مرة أخرى.',
    c2MailFrom: 'يخرج من بريد المكتب:',
    c2MailTo: 'البريد المرسَل إليه',
    c2MailOfQuotes: 'عروض الأسعار',
    c2MailOfCompany: 'بريد الشركة',
    c2MailOfRelations: 'علاقات الوسطاء',
    c2MailOfClaims: 'المطالبات',
    c2MailSubject: 'عنوان الرسالة',
    c2MailBody: 'نص الرسالة',
    c2MailFileHint:
      'يُرفق ملف الطلب مقفلاً بكلمة سر تظهر لك بعد الإرسال. لا تكتب في الرسالة اسم العميل ولا رقمه، فهما داخل الملف.',
    c2MailSend: 'أرسل الطلب',
    c2MailSendAgain: 'أرسله مرة أخرى',
    c2MailArrived: 'وصل الطلب',
    c2MailCutOff:
      'ربما وصل هذا الطلب إلى الشركة. بدأ إرساله {الموظف} في {الوقت} ولم نعرف نتيجته. اسأل الشركة أولاً: إن وصل فاضغط «وصل الطلب»، وإلا فأرسله مرة أخرى.',
    c2MailNoAddress:
      'لا بريد مسجّلاً لهذه الشركة. سجّله في سجلّها ثم ارجع إلى هنا.',
    c2MailOpenCompany: 'افتح سجلّ الشركة',
    c2MailNotSent:
      'لم يُرسل الطلب. حاول مرة أخرى، أو نزّل الحزمة وأرسلها بيدك.',
    c2MailRejected:
      'رفض بريد المكتب الإرسال. اطلب من مسؤول المكتب أن يربطه من جديد.',
    c2MailWindowSent: 'أُرسل الطلب إلى',
    c2MailWindowMayHave: 'ربما وصل الطلب، ولم نعرف نتيجة الإرسال. أُرسل إلى',
    c2MailSendApart:
      'هذه كلمة سر الملف المرفق. أرسلها للشركة بطريقة أخرى: بالهاتف أو برسالة على الجوال. لا ترسلها بالبريد.',
    c2MailOnce:
      'تظهر هذه الكلمة مرة واحدة، ولا يحفظها النظام. إن ضاعت فنزّل الحزمة وأرسلها بكلمة جديدة.',
    c2MailStateSent: 'أرسله {الموظف} من بريد المكتب في {الوقت} إلى',
    c2MailStateFailed:
      'لم يخرج الطلب من بريد المكتب. حاول {الموظف} في {الوقت} أن يرسله إلى',
    c2MailStateUnknown:
      'ربما وصل الطلب، ولم نعرف نتيجته. افتح الإرسال وقل ما حدث. أرسله {الموظف} في {الوقت} إلى',
    c2DrMailNeedsMailbox:
      'لم يُربط بريد المكتب بعد، فلا شيء يُرسل منه. نزّل الحزمة وأرسلها بيدك، أو اطلب من مسؤول المكتب أن يربط البريد.',
    c2DrMailAddress:
      'هذا البريد غير مسجّل في سجلّ الشركة. سجّله هناك أولاً، أو اختر بريداً من القائمة.',
    c2DrMailPortal:
      'هذه الشركة تستلم الطلبات من بوابتها. أرسل الطلب من بطاقة البوابة.',
    c2DrMailAlready: 'أُرسل هذا الطلب إلى هذه الشركة من قبل.',
    c2DrMailMayHaveArrived:
      'ربما وصل هذا الطلب إلى الشركة: بدأ إرساله ولم نعرف نتيجته. اسألها أولاً، ثم اختر «وصل الطلب» أو «أرسله مرة أخرى».',
    c2DrMailNothing:
      'لا رسالة تنتظر جواباً عن هذا الطلب. حدّث الصفحة لترى أين وصل.',
    c2DrMailTooLarge:
      'ملف الطلب أكبر مما يحمله البريد. نزّل الحزمة وأرسلها بطريقة أخرى.',
    c2KindGovernment: 'جهة حكومية',
    c2KindNonProfit: 'جهة غير ربحية',
    c2KindOther: 'جهة أخرى',
    c2KindGovernmentHint:
      'وزارة أو بلدية أو مؤسسة عامة. لا يُطلَب لها مالك ولا سجل تجاري.',
    c2KindNonProfitHint:
      'جمعية أو نقابة أو مؤسسة خيرية: من سجّلها ومن أسّسها ومن أين يأتي مالها.',
    c2KindOtherHint:
      'ليست فرداً ولا شركة ولا أياً مما سبق. تكتب ما هي وتُرفق ما يُثبتها.',
    c2KindProfileOfBody: 'بيانات الجهة',
    c2KindLabel: 'نوع الجهة',
    c2KindChangeHint:
      'عند الحفظ يُمحى من الملف ما لا يخصّ النوع الجديد. الأوراق تبقى.',
    c2KindWhatIsIt: 'ما هي هذه الجهة',
    c2KindWhatIsItHint:
      'بكلمات تفهمها الشركة التي ستؤمّنها، مثل: صندوق تكافل لموظفي مصنع.',
    c2KindRegistrationNumber: 'رقم التسجيل',
    c2KindRegistrationDate: 'تاريخ التسجيل',
    c2KindRegisteredBy: 'الجهة التي سجّلتها',
    c2KindWork: 'عمل الجهة',
    c2KindPurposes: 'غايات الجهة',
    c2KindFounders: 'المؤسّسون أو أعضاء الهيئة الإدارية',
    c2KindFunding: 'من أين يأتي مالها',
    c2KindFoundingLaw: 'القانون أو القرار الذي أنشأ الجهة',
    c2KindProof: 'الورقة التي تُثبت وجود الجهة',
    c2KindFoundingHint: 'اسمه ورقمه وسنته.',
    c2KindSignatory: 'المفوَّض بالتوقيع وصفته',
    c2KindSignatoryHint: 'اسمه الكامل ثم وظيفته في الجهة.',
    c2KindPaperLaw: 'صورة القانون أو القرار الذي أنشأ الجهة',
    c2KindPaperCertificate: 'شهادة تسجيل الجهة',
    c2KindPaperSignatory: 'كتاب تفويض بالتوقيع',
    c2KindPaperProof: 'ورقة تُثبت وجود الجهة',
    c2KindPapersNeeded:
      'قبل اعتماد «اعرف عميلك» يُطلَب من هذا العميل: {الأوراق}. يمكنك رفعها الآن أو لاحقاً من ملفه.',
    c2KindPapersIntroSuffix:
      '، ارفع الورقة نفسها. تُحفَظ مشفّرة وتُفتَح من ملف العميل.',
    c2KindPapersWhere:
      'الورقة الناقصة تُرفع من تبويب المستندات في هذا الملف، ويُختار نوعها عند رفعها.',
    c2KindOwnersMayBe:
      'لا يُشترط مالك لهذا النوع من العملاء. إن كان لأحد سيطرة على الجهة فسجّله، وإلا فانتقل إلى الخطوة التالية.',
    c2KindOwnersNotAsked: 'لا يُطلَب مالك لهذا النوع من العملاء.',
    c2FieldEntityKind: 'نوع الجهة',
    c2FieldPreviousKind: 'نوعها قبل التغيير',
    c2DrGovernmentNoOwners:
      'هذا العميل جهة حكومية، ولا يُسجَّل لها مالك مستفيد. إن كان النوع خطأ فصحّحه من «بيانات ملف العميل» أولاً.',
    c2DrKindHasOwners:
      'لا يصير هذا العميل جهة حكومية: سُجّل له مالك مستفيد هو {name}، والجهة الحكومية لا مالك لها. إن كان الملف فُتح خطأ فافتح للجهة ملفاً جديداً.',
    // Owner decision 137 — what a duration was, under it.
    c2DurWas: 'كانت {المدة} حتى {التاريخ}، غيّرها {الاسم}.',
    c2DurWasNoName: 'كانت {المدة} حتى {التاريخ}.',
    c2DurStopped: 'كانت {المدة} حتى {التاريخ}، أوقفها {الاسم}.',
    c2DurSince: 'تسري منذ {التاريخ}. ما بدأ قبله يبقى على مدته.',
    c2DurSinceBeginning: 'منذ البداية',
    c2DurOlder: 'كل ما سبق ({العدد})',
    c2DurChain: 'المدد السابقة: {المدة}',
    c2DurStopNote:
      'ما بدأ قبل الإيقاف يبقى على مدته، وما يبدأ بعده لا مدة له حتى تفعّلها.',
    c2DrDurationClosed: 'هذه مدة سابقة انتهت، ولا تُعدَّل. عدّل المدة السارية.',
    // Owner decision 200 ruling 5, her own words.
    c2ExtSentence: 'المهلة امتدّت بعطلة أعلنها المكتب',
    // Ledger ط١٧٥ — the provider stops a row of a list and starts it again.
    c2RefNav: 'قوائم الاختيار',
    c2RefHeading: 'قوائم الاختيار',
    c2RefIntro:
      'القوائم التي تختار منها كل المكاتب. ما توقفه هنا لا يُختار بعدها في أي مكتب، وما سُجّل به من قبل يبقى كما هو.',
    c2RefList: 'القائمة',
    c2RefSearch: 'ابحث بالاسم',
    c2RefState: 'الحالة',
    c2RefStateAll: 'الكل',
    c2RefInUse: 'يُختار',
    c2RefStopped: 'موقوف',
    c2RefStoppedRow: '{الاسم} (موقوف)',
    c2RefStoppedBy: 'أوقفه {الاسم} في {التاريخ}.',
    c2RefStop: 'أوقف',
    c2RefRestart: 'أعد التشغيل',
    c2RefStopNamed: 'أوقف «{الاسم}»',
    c2RefRestartNamed: 'أعد تشغيل «{الاسم}»',
    c2RefAction: 'الإجراء',
    c2RefName: 'الاسم',
    c2RefUnder: 'ضمن',
    c2RefStopHeading: 'إيقاف «{الاسم}»',
    c2RefStopBody:
      'لن يُختار بعد اليوم في أي مكتب. السجلات التي تحمله الآن: {العدد}، وتبقى كما هي.',
    c2RefStopBodyNone: 'لن يُختار بعد اليوم في أي مكتب. لا سجل يحمله الآن.',
    c2RefStopNote: 'تقدر أن تعيد تشغيله متى شئت.',
    c2RefRestartHeading: 'إعادة تشغيل «{الاسم}»',
    c2RefRestartBody: 'سيعود إلى القوائم التي تختار منها كل المكاتب.',
    c2RefCancel: 'تراجع',
    c2RefStoppedDone: 'أُوقف «{الاسم}».',
    c2RefRestartedDone: 'أُعيد تشغيل «{الاسم}».',
    c2RefNever: 'يعتمد عليه النظام، فلا يُوقف.',
    c2RefEmpty: 'لا صفوف في هذه القائمة.',
    c2RefEmptyFiltered: 'لا صف بهذا الاسم أو الحالة.',
    c2RefLoadError: 'تعذّر عرض القائمة. أعد المحاولة.',
    c2RefStopError: 'تعذّر الحفظ. لم يتغيّر شيء.',
    c2RefCounting: 'يُحسب عدد السجلات',
    c2RefRefusalAct: 'عرض قوائم الاختيار',
    c2RefListInsuranceLines: 'فروع التأمين',
    c2RefListCountries: 'الدول',
    c2RefListCities: 'المدن',
    c2RefListBanks: 'البنوك',
    c2RefListCurrencies: 'العملات',
    c2RefListLegalForms: 'الأشكال القانونية',
    c2RefListAuthorities: 'جهات الترخيص',
    c2RefListModels: 'نماذج العمل',
    c2RefListSizes: 'أحجام الشركات',
    c2RefListAgencies: 'وكالات التصنيف',
    c2RefListRatings: 'درجات التصنيف',
    c2RefListDecline: 'أسباب الاعتذار عن التسعير',
    c2RefListCauses: 'أسباب الخسارة',
    c2DrRefStopped:
      '«{الاسم}» أوقفه المزوّد، فلا يُختار. اختر غيره من القائمة.',
    c2DrRefAlreadyStopped: 'هذا الصف موقوف من قبل. حدّث الصفحة.',
    c2DrRefAlreadyInUse: 'هذا الصف يعمل من قبل. حدّث الصفحة.',
    c2DrRefNever: 'يعتمد النظام على هذا الصف، فلا يُوقف.',

    // رسالة الإقفال الثانية، البند ١٦ — نماذج الشركات العامة عند المزوّد (ط٣١٨).
    c2GfNav: 'نماذج الشركات العامة',
    c2GfIntro:
      'نموذج كل شركة تأمين لكل فرع، يقرؤه كل مكتب يتعامل معها. المكتب الذي أدخل نموذجه الخاص للفرع يبقى على نموذجه.',
    c2GfRefusalAct: 'عرض نماذج الشركات العامة',
    c2GfCompany: 'شركة التأمين',
    c2GfChooseCompany: 'اختر شركة التأمين',
    c2GfNew: '+ نموذج جديد',
    c2GfNewIntro:
      'نموذج جديد من {الشركة} لفرع لا نموذج له بعد. اكتب خاناته كما هي في ورقة الشركة وبترتيبها.',
    c2GfNewVersion: 'نسخة جديدة',
    c2GfNewVersionNamed: 'نسخة جديدة من نموذج «{الفرع}»',
    c2GfNewVersionHeading: 'نسخة جديدة من نموذج «{الفرع}»',
    c2GfVersionIntro:
      'خانات آخر نسخة من {الشركة} أمامك. غيّر ما تغيّر ثم احفظ. الطلبات التي أُعدّت على نسخة سابقة تبقى عليها.',
    c2GfVersionFacts:
      'النسخة {النسخة} · عدد الخانات {العدد} · أُدخلت في {التاريخ}',
    c2GfFields: 'الخانات',
    c2GfFieldsNamed: 'خانات نموذج «{الفرع}»',
    c2GfFieldsHeading: 'خانات نموذج «{الفرع}»',
    c2GfVersionInUse: 'النسخة {النسخة} — المستعملة اليوم',
    c2GfVersionBefore: 'النسخة {النسخة} — سابقة',
    c2GfVersionSource: 'أُدخلت في {التاريخ} · ورقة الشركة: {المرجع}',
    c2GfNoSource: 'غير مسجّلة',
    c2GfSourceRef: 'اسم ورقة الشركة أو رقمها (اختياري)',
    c2GfSourceRefHint: 'كما كُتب على الورقة التي نقلت الخانات منها.',
    c2GfRetire: 'أوقف النموذج',
    c2GfRetireHeading: 'إيقاف نموذج «{الفرع}»',
    c2GfRetireBody:
      'لن يأخذه طلب عروض جديد في أي مكتب بعد اليوم. الطلبات التي تحمله الآن تبقى عليه. ويعود بنسخة جديدة متى أردت.',
    c2GfRetired: 'موقوف',
    c2GfRetiredOn: 'أُوقف في {التاريخ}',
    c2GfRetiredDone: 'أُوقف نموذج «{الفرع}».',
    c2GfSaved: 'حُفظت النسخة {النسخة} من نموذج «{الفرع}».',
    c2GfInUseHeading: 'المستعملة',
    c2GfRetiredHeading: 'الموقوفة',
    c2GfEmpty: 'لا نموذج عاماً لهذه الشركة بعد.',
    c2GfEmptyNext:
      'أضف نموذجاً لفرع من الزر أعلاه. وإلى أن تضيفه يُرسَل الطلب على نموذج المكتب.',
    c2GfNoCompanies: 'لا شركة في السجلّ العام بعد.',
    c2GfNoCompaniesNext:
      'النموذج العام يُحفَظ لشركة موجودة في سجلّ الشركات العام. وشركة سجّلها مكتب لنفسه يُدخَل نموذجها من صفحتها عنده.',
    c2GfLoadError: 'تعذّر عرض النماذج. أعد المحاولة.',
    c2GfLinesError: 'تعذّر عرض فروع التأمين. أغلق النافذة وافتحها من جديد.',
    c2GfChangedMeanwhile:
      'غُيّر هذا النموذج وأنت تكتب. أغلق النافذة وحدّث الصفحة، ثم ابدأ من نسخته الحالية.',
    c2GfSaveError: 'تعذّر الحفظ. لم يتغيّر شيء.',
    c2DrGeneralFormNotInUse:
      'لا نموذج مستعملاً لهذا الفرع حتى يُوقَف. حدّث الصفحة لترى حاله.',
    // Decision 213/2 — the policies in force of the import file.
    c2BiAbout:
      'تُنشأ وثائق هذه الورقة سارية في ملفات عملائها بعد أن يوافق شخص ثانٍ. لا تصدر لها فاتورة ولا تُحسب لها عمولة، لأن المكتب حصّل قسطها قبل النظام.',
    c2BiNone: 'لا وثيقة صحيحة من هذه الورقة بعد.',
    c2BiReady: 'جاهزة',
    c2BiWaiting: 'تنتظر الموافقة',
    c2BiCreated: 'أُنشئت',
    c2BiLeftOut: 'لم تدخل',
    c2BiReadyLine: 'وثائق جاهزة: {العدد}، ومجموع أقساطها {المجموع}.',
    c2BiReadyNext:
      'انظر في القائمة، واترك ما لا تريده، ثم اطلب إنشاء الباقي معاً.',
    c2BiAskAfterAnswer: 'تطلب إنشاءها بعد الإجابة عن الطلب المفتوح.',
    c2BiAsk: 'اطلب إنشاء الوثائق',
    c2BiAskHeading: 'طلب إنشاء وثائق الملف',
    c2BiAskBody:
      'يُرسَل طلب واحد فيه {العدد} من الوثائق، ومجموع أقساطها {المجموع}. لا تُنشأ أي وثيقة قبل أن يوافق من يملك تدقيق الوثائق.',
    c2BiAskedDone: 'أُرسل الطلب، وينتظر شخصاً ثانياً.',
    c2BiAsked: 'طلب {الموظف} إنشاء {العدد} من الوثائق في {التاريخ}.',
    c2BiWaits: 'ينتظر قرار من يملك تدقيق الوثائق.',
    c2BiApprove: 'وافق على إنشائها',
    c2BiApproveNote:
      'تُنشأ {العدد} من الوثائق معاً، سارية بأرقامها وتواريخها وأقساطها. لا تصدر لها فاتورة ولا عمولة، وتُكتب تغطية كل وثيقة بعدها من صفحتها.',
    c2BiRefuseHeading: 'رفض إنشاء وثائق الملف',
    c2BiRefuseNote:
      'لا تُنشأ أي وثيقة من هذه {العدد}، وترجع جاهزة لمن طلبها ليترك منها ما يلزم ويطلب من جديد.',
    c2BiWhy: 'اكتب ما يحتاج إلى تصحيح.',
    c2BiSecondPerson: 'أنت من طلب إنشاء هذه الوثائق، فيجيب عنها شخص آخر.',
    c2BiApprovedDone: 'أُنشئت {العدد} من الوثائق.',
    c2BiRefusedDone: 'رُفض الطلب، ولم تُنشأ أي وثيقة.',
    c2BiActError: 'لم يتم ذلك. أعد المحاولة.',
    c2BiPeriod: 'من {البداية} إلى {النهاية} · القسط {القسط}',
    c2BiLine: 'الصف {الصف} في الملف',
    c2BiCustomerClosed: 'عميل أُغلق ملفه',
    c2BiLeaveOut: 'لا تُدخلها',
    c2BiLeaveOutHeading: 'ترك وثيقة من الملف',
    c2BiLeaveOutBody:
      'لا تُنشأ الوثيقة رقم {الرقم} من هذا الملف. إن احتجتها لاحقاً فارفعها في ملف جديد.',
    c2BiLeftOutDone: 'تُركت الوثيقة رقم {الرقم}.',
    c2BiErrors: 'صفوف فيها خطأ',
    c2BiNotif: 'وثائق من ملف استيراد تنتظر موافقتك',
    c2BiHome: 'انظر في الوثائق القادمة من الملف',
    c2BiKind: 'طلب إنشاء وثائق من ملف',
    c2BiRowKind: 'وثيقة من ملف الاستيراد',
    c2BiQualIssued: 'بعد إصدارها',
    c2BiQualFile: 'قبل إنشائها من ملف الاستيراد',
    c2BiPair: 'إنشاء وثائق من ملف: من طلبه ومن وافق عليه',
    c2BiCoverNote:
      'دخلت هذه الوثيقة من ملف الاستيراد، ولم يُكتب ما تغطّيه. اكتبه من ورقة الوثيقة مرة واحدة.',
    c2BiCoverOpen: 'اكتب التغطية',
    c2BiCoverTitle: 'تغطية وثيقة من قبل النظام',
    c2BiCoverHint:
      'اكتب الحدود ومبالغ التأمين والأخطار كما هي في ورقة الوثيقة.',
    c2BiCoverPapers: 'ورقة الوثيقة',
    c2BiSource: 'من قبل النظام',
    c2BiSourceNote:
      'كانت هذه الوثيقة سارية قبل النظام. حصّل المكتب قسطها وعمولتها قبله، فلا فاتورة لها هنا. يُسجَّل ما بقي على العميل منها رصيداً افتتاحياً.',
    c2BiDrReading: 'ما زال الملف يُقرأ. انتظر حتى ينتهي ثم اطلب.',
    c2BiDrNoneReady: 'لا وثيقة جاهزة في هذا الملف.',
    c2BiDrNotReady: 'طُلب إنشاء هذه الوثيقة أو أُجيب عنها من قبل.',
    c2BiDrEnded:
      'انتهت الوثيقة رقم {الرقم} أثناء انتظار الطلب. ارفض الطلب لتُترك ثم يُطلب الباقي.',
    c2BiDrTaken:
      'صار في المكتب وثيقة بالرقم {الرقم}. ارفض الطلب لتُترك ثم يُطلب الباقي.',
    c2BiDrClosed:
      'أُغلق ملف عميل الوثيقة رقم {الرقم} لأن علاقته بالمكتب انتهت. ارفض الطلب لتُترك ثم يُطلب الباقي.',
    c2BiDrAnswered: 'أُجيب عن هذا الطلب من قبل.',
    c2BiDrNoInvoice:
      'حُصّل قسط هذه الوثيقة قبل النظام، فلا تصدر له فاتورة. سجّل ما بقي على العميل منه رصيداً افتتاحياً.',
    c2HolidayDeclaredAlready:
      'لمكتبك عطلة تبدأ في هذا اليوم. إن تغيّرت مدتها فأنهِها ثم أعلنها من جديد.',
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
    c2AboveDrChanged:
      'The company changed its decision after this was asked. Refuse it, and the amount is entered again on the last decision.',
    c2EndorsementNeedsCover:
      'The cover of this policy is not written yet. Write it from the policy’s page first, then record the change.',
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
    c2ApAct: 'view the waiting approvals',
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
    c2ApNobodyLeft:
      'Nobody is left besides whoever asked and whoever approved, so one who approved an earlier stage decides.',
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
    c2ChAct: 'view the stages of approval',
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
    c2HoOthersAct: 'view work others handed over',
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
    c2HoCannotOpen:
      'The permissions of {الاسم} do not open: {السجلات}. Choose a colleague whose permissions do, or ask the office’s administrator to give him the permission.',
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
    c2ZipHeading: 'The password of the file',
    c2ZipFileIs: 'A locked file was saved on your computer:',
    c2ZipSendApart:
      'Send the file by e-mail, and the password by another way: by telephone or a text message. Do not write it in the same e-mail.',
    c2ZipOnce:
      'The password is shown once and the system does not keep it. If it is lost, download the file again and take a new one.',
    c2ZipOpensWith:
      'If the file does not open at the company, let them open it with an unzipping program: some computers do not open locked files by themselves.',
    c2ZipCopy: 'Copy the password',
    c2ZipCopied: 'The password was copied.',
    c2ZipNotCopied:
      'The password was not copied. Select it and copy it yourself.',
    c2ZipDone: 'I have the password',
    c2ZipClaimOpen: "Download the claim's papers for the company",
    c2ZipClaimIntro:
      'The papers you choose are saved in one file locked with a password, with a list of their names inside.',
    c2ZipClaimGo: 'Download the locked file',
    c2ZipClaimError: 'The file was not downloaded. Try again.',
    c2DrPackageNeedsPaper: 'Choose at least one paper to send to the company.',
    c2DrPackageTooLarge:
      'The papers you chose are larger than an e-mail carries. Download them as two files, some in each.',
    c2MailOpen: 'Send from the office mailbox',
    c2MailNoMailbox:
      'The office mailbox is not connected yet. Download the package and send it yourself.',
    c2MailNeedsConsent: 'Record the customer’s consent for this company first.',
    c2MailHeading: 'Send the request to {الشركة}',
    c2MailLoadError: 'The message did not open. Try again.',
    c2MailFrom: 'It leaves from the office mailbox:',
    c2MailTo: 'Send to',
    c2MailOfQuotes: 'Quotations',
    c2MailOfCompany: 'The company',
    c2MailOfRelations: 'Broker relations',
    c2MailOfClaims: 'Claims',
    c2MailSubject: 'Subject',
    c2MailBody: 'Text',
    c2MailFileHint:
      'The request is attached as a file locked with a password shown to you after sending. Do not write the customer’s name or number in the message: they are inside the file.',
    c2MailSend: 'Send the request',
    c2MailSendAgain: 'Send it again',
    c2MailArrived: 'It arrived',
    c2MailCutOff:
      'This request may have reached the company. {الموظف} began sending it at {الوقت} and its result is not known. Ask the company first: if it arrived press “It arrived”, otherwise send it again.',
    c2MailNoAddress:
      'No e-mail is recorded for this company. Record it on its page, then come back here.',
    c2MailOpenCompany: 'Open the company',
    c2MailNotSent:
      'The request was not sent. Try again, or download the package and send it yourself.',
    c2MailRejected:
      'The office mailbox refused to send. Ask the office administrator to connect it again.',
    c2MailWindowSent: 'The request was sent to',
    c2MailWindowMayHave:
      'The request may have arrived; the result of sending is not known. It was sent to',
    c2MailSendApart:
      'This is the password of the attached file. Send it to the company another way: by telephone or a text message. Do not send it by e-mail.',
    c2MailOnce:
      'The password is shown once and the system does not keep it. If it is lost, download the package and send it with a new one.',
    c2MailStateSent: 'Sent by {الموظف} from the office mailbox at {الوقت} to',
    c2MailStateFailed:
      'The request did not leave the office mailbox. {الموظف} tried at {الوقت} to send it to',
    c2MailStateUnknown:
      'The request may have arrived; its result is not known. Open the message and say what happened. Sent by {الموظف} at {الوقت} to',
    c2DrMailNeedsMailbox:
      'The office mailbox is not connected yet, so nothing can be sent from it. Download the package and send it yourself, or ask the office administrator to connect the mailbox.',
    c2DrMailAddress:
      'This e-mail is not on the company record. Record it there first, or choose one from the list.',
    c2DrMailPortal:
      'This company receives requests through its portal. Send the request from the portal card.',
    c2DrMailAlready: 'This request was already sent to this company.',
    c2DrMailMayHaveArrived:
      'This request may have reached the company: it began to leave and its result is not known. Ask the company first, then choose “It arrived” or “Send it again”.',
    c2DrMailNothing:
      'No message about this request is waiting for an answer. Refresh the page to see where it stands.',
    c2DrMailTooLarge:
      'The package is larger than e-mail can carry. Download it and send it another way.',
    c2KindGovernment: 'Government body',
    c2KindNonProfit: 'Non-profit',
    c2KindOther: 'Other entity',
    c2KindGovernmentHint:
      'A ministry, a municipality or a public institution. No owner and no commercial registration is asked for.',
    c2KindNonProfitHint:
      'A society, a union or a charity: who registered it, who founded it and where its money comes from.',
    c2KindOtherHint:
      'Not a person, a company or any of the above. You write what it is and attach what proves it.',
    c2KindProfileOfBody: 'Details of the entity',
    c2KindLabel: 'Kind of entity',
    c2KindChangeHint:
      'On saving, what the new kind has no place for is removed from the file. The papers stay.',
    c2KindWhatIsIt: 'What this entity is',
    c2KindWhatIsItHint:
      'In words the insurer will understand, such as: a mutual fund for the staff of a factory.',
    c2KindRegistrationNumber: 'Registration number',
    c2KindRegistrationDate: 'Registration date',
    c2KindRegisteredBy: 'Who registered it',
    c2KindWork: 'What the entity does',
    c2KindPurposes: 'Purposes of the entity',
    c2KindFounders: 'Founders or members of its board',
    c2KindFunding: 'Where its money comes from',
    c2KindFoundingLaw: 'The law or decision that created it',
    c2KindProof: 'The paper that proves it exists',
    c2KindFoundingHint: 'Its name, number and year.',
    c2KindSignatory: 'Who signs for it, and in what capacity',
    c2KindSignatoryHint: 'Full name, then the post held in the entity.',
    c2KindPaperLaw: 'Copy of the law or decision that created it',
    c2KindPaperCertificate: 'Registration certificate of the entity',
    c2KindPaperSignatory: 'Letter authorising the signatory',
    c2KindPaperProof: 'A paper that proves the entity exists',
    c2KindPapersNeeded:
      'Before KYC is approved this customer is asked for: {الأوراق}. Upload them now, or later from the file.',
    c2KindPapersIntroSuffix:
      "'s KYC file. Upload the paper itself. It is stored encrypted and opened from the customer's file.",
    c2KindPapersWhere:
      'A missing paper is uploaded from the documents tab of this file, and its kind is chosen there.',
    c2KindOwnersMayBe:
      'No owner is required for this kind of customer. If somebody controls the entity, record them; otherwise go on to the next step.',
    c2KindOwnersNotAsked: 'No owner is asked for from this kind of customer.',
    c2FieldEntityKind: 'Kind of entity',
    c2FieldPreviousKind: 'Its kind before the change',
    c2DrGovernmentNoOwners:
      'This customer is a government body, which has no beneficial owner. If the kind is wrong, correct it first under the details of the customer file.',
    c2DrKindHasOwners:
      'This customer cannot become a government body: {name} is recorded as a beneficial owner, and a government body has none. If the file was opened by mistake, open a new one for the body.',
    c2DurWas: 'It was {المدة} until {التاريخ}, changed by {الاسم}.',
    c2DurWasNoName: 'It was {المدة} until {التاريخ}.',
    c2DurStopped: 'It was {المدة} until {التاريخ}, stopped by {الاسم}.',
    c2DurSince:
      'In force since {التاريخ}. What began before keeps its own duration.',
    c2DurSinceBeginning: 'From the beginning',
    c2DurOlder: 'Everything before it ({العدد})',
    c2DurChain: 'Earlier durations: {المدة}',
    c2DurStopNote:
      'What began before it was stopped keeps its duration, and what begins after has none until you activate it.',
    c2DrDurationClosed:
      'This is an earlier duration that has ended, and it is not edited. Edit the one in force.',
    c2ExtSentence: 'The deadline was extended by a holiday the office declared',
    c2RefNav: 'Choice lists',
    c2RefHeading: 'Choice lists',
    c2RefIntro:
      'The lists every office chooses from. What you stop here is chosen in no office afterwards, and what was recorded with it stays as it is.',
    c2RefList: 'List',
    c2RefSearch: 'Search by name',
    c2RefState: 'State',
    c2RefStateAll: 'All',
    c2RefInUse: 'In use',
    c2RefStopped: 'Stopped',
    c2RefStoppedRow: '{الاسم} (stopped)',
    c2RefStoppedBy: 'Stopped by {الاسم} on {التاريخ}.',
    c2RefStop: 'Stop',
    c2RefRestart: 'Start again',
    c2RefStopNamed: 'Stop “{الاسم}”',
    c2RefRestartNamed: 'Start “{الاسم}” again',
    c2RefAction: 'Action',
    c2RefName: 'Name',
    c2RefUnder: 'Under',
    c2RefStopHeading: 'Stop “{الاسم}”',
    c2RefStopBody:
      'It will be chosen in no office from today. Records that carry it now: {العدد}. They stay as they are.',
    c2RefStopBodyNone:
      'It will be chosen in no office from today. No record carries it now.',
    c2RefStopNote: 'You can start it again at any time.',
    c2RefRestartHeading: 'Start “{الاسم}” again',
    c2RefRestartBody: 'It goes back to the lists every office chooses from.',
    c2RefCancel: 'Go back',
    c2RefStoppedDone: '“{الاسم}” was stopped.',
    c2RefRestartedDone: '“{الاسم}” is in use again.',
    c2RefNever: 'The system rests on it, so it is never stopped.',
    c2RefEmpty: 'This list has no rows.',
    c2RefEmptyFiltered: 'No row has this name or state.',
    c2RefLoadError: 'The list could not be shown. Try again.',
    c2RefStopError: 'It could not be saved. Nothing changed.',
    c2RefCounting: 'Counting the records',
    c2RefRefusalAct: 'view the choice lists',
    c2RefListInsuranceLines: 'Insurance lines',
    c2RefListCountries: 'Countries',
    c2RefListCities: 'Cities',
    c2RefListBanks: 'Banks',
    c2RefListCurrencies: 'Currencies',
    c2RefListLegalForms: 'Legal forms',
    c2RefListAuthorities: 'Licensing authorities',
    c2RefListModels: 'Business models',
    c2RefListSizes: 'Company sizes',
    c2RefListAgencies: 'Rating agencies',
    c2RefListRatings: 'Rating grades',
    c2RefListDecline: 'Reasons for declining to quote',
    c2RefListCauses: 'Causes of loss',
    c2DrRefStopped:
      '“{الاسم}” was stopped by the provider and cannot be chosen. Choose another from the list.',
    c2DrRefAlreadyStopped: 'This row is already stopped. Refresh the page.',
    c2DrRefAlreadyInUse: 'This row is already in use. Refresh the page.',
    c2DrRefNever: 'The system rests on this row, so it is never stopped.',

    c2GfNav: 'Insurers’ general forms',
    c2GfIntro:
      'Each insurance company’s form for each line, read by every office that deals with it. An office that entered its own form for the line stays on its own.',
    c2GfRefusalAct: 'view the insurers’ general forms',
    c2GfCompany: 'Insurance company',
    c2GfChooseCompany: 'Choose an insurance company',
    c2GfNew: '+ New form',
    c2GfNewIntro:
      'A new form of {الشركة} for a line that has none yet. Write its boxes as they stand on the company’s paper, in their order.',
    c2GfNewVersion: 'New version',
    c2GfNewVersionNamed: 'New version of the “{الفرع}” form',
    c2GfNewVersionHeading: 'New version of the “{الفرع}” form',
    c2GfVersionIntro:
      'The boxes of the last version from {الشركة} are in front of you. Change what changed, then save. Requests prepared on an earlier version stay on it.',
    c2GfVersionFacts: 'Version {النسخة} · {العدد} boxes · entered on {التاريخ}',
    c2GfFields: 'Boxes',
    c2GfFieldsNamed: 'Boxes of the “{الفرع}” form',
    c2GfFieldsHeading: 'Boxes of the “{الفرع}” form',
    c2GfVersionInUse: 'Version {النسخة} — in use today',
    c2GfVersionBefore: 'Version {النسخة} — earlier',
    c2GfVersionSource: 'Entered on {التاريخ} · the company’s paper: {المرجع}',
    c2GfNoSource: 'not recorded',
    c2GfSourceRef: 'Name or number of the company’s paper (optional)',
    c2GfSourceRefHint: 'As written on the paper the boxes were copied from.',
    c2GfRetire: 'Stop the form',
    c2GfRetireHeading: 'Stop the “{الفرع}” form',
    c2GfRetireBody:
      'No new quotation request takes it in any office from today. Requests that carry it now stay on it. A new version brings it back whenever you want.',
    c2GfRetired: 'Stopped',
    c2GfRetiredOn: 'Stopped on {التاريخ}',
    c2GfRetiredDone: 'The “{الفرع}” form was stopped.',
    c2GfSaved: 'Version {النسخة} of the “{الفرع}” form was saved.',
    c2GfInUseHeading: 'In use',
    c2GfRetiredHeading: 'Stopped',
    c2GfEmpty: 'This company has no general form yet.',
    c2GfEmptyNext:
      'Add a form for a line with the button above. Until then a request goes out on the office’s own form.',
    c2GfNoCompanies: 'No company is in the general register yet.',
    c2GfNoCompaniesNext:
      'A general form is kept for a company of the general register. The form of a company an office registered for itself is entered from its page there.',
    c2GfLoadError: 'The forms could not be shown. Try again.',
    c2GfLinesError:
      'The insurance lines could not be shown. Close this window and open it again.',
    c2GfChangedMeanwhile:
      'This form was changed while you were writing. Close this window and refresh the page, then begin from its present version.',
    c2GfSaveError: 'It could not be saved. Nothing changed.',
    c2DrGeneralFormNotInUse:
      'This line has no form in use to stop. Refresh the page to see its state.',
    // Decision 213/2 — the policies in force of the import file.
    c2BiAbout:
      'The policies of this sheet are created, in force, in their customers’ files once a second person agrees. No invoice is issued for them and no commission is computed, because the office collected their premium before the system.',
    c2BiNone: 'No correct policy from this sheet yet.',
    c2BiReady: 'Ready',
    c2BiWaiting: 'Awaiting approval',
    c2BiCreated: 'Created',
    c2BiLeftOut: 'Left out',
    c2BiReadyLine: 'Policies ready: {العدد}, with premiums of {المجموع}.',
    c2BiReadyNext:
      'Look through the list, leave out what you do not want, then ask for the rest together.',
    c2BiAskAfterAnswer: 'Ask for them once the open request is answered.',
    c2BiAsk: 'Ask to create the policies',
    c2BiAskHeading: 'Ask to create the policies of the file',
    c2BiAskBody:
      'One request goes with {العدد} policies and premiums of {المجموع}. No policy is created before someone who checks policies agrees.',
    c2BiAskedDone: 'The request was sent and awaits a second person.',
    c2BiAsked: '{الموظف} asked to create {العدد} policies on {التاريخ}.',
    c2BiWaits: 'It awaits the decision of someone who checks policies.',
    c2BiApprove: 'Approve creating them',
    c2BiApproveNote:
      '{العدد} policies are created together, in force, with their numbers, dates and premiums. They get no invoice and no commission. The cover of each is then written from its own page.',
    c2BiRefuseHeading: 'Refuse to create the policies of the file',
    c2BiRefuseNote:
      'None of these {العدد} policies is created. They return to whoever asked, to leave out what is needed and ask again.',
    c2BiWhy: 'Write what needs correcting.',
    c2BiSecondPerson:
      'You asked to create these policies, so another person answers.',
    c2BiApprovedDone: '{العدد} policies were created.',
    c2BiRefusedDone: 'The request was refused and no policy was created.',
    c2BiActError: 'That did not go through. Try again.',
    c2BiPeriod: 'From {البداية} to {النهاية} · premium {القسط}',
    c2BiLine: 'Row {الصف} of the file',
    c2BiCustomerClosed: 'A customer whose file is closed',
    c2BiLeaveOut: 'Leave it out',
    c2BiLeaveOutHeading: 'Leave a policy of the file out',
    c2BiLeaveOutBody:
      'Policy {الرقم} is not created from this file. If you need it later, upload it in a new file.',
    c2BiLeftOutDone: 'Policy {الرقم} was left out.',
    c2BiErrors: 'Rows with an error',
    c2BiNotif: 'Policies from an import file await your approval',
    c2BiHome: 'Look at the policies from the file',
    c2BiKind: 'Request to create policies from a file',
    c2BiRowKind: 'Policy from an import file',
    c2BiQualIssued: 'after it is issued',
    c2BiQualFile: 'before it is created from the import file',
    c2BiPair: 'Creating policies from a file: who asked and who approved',
    c2BiCoverNote:
      'This policy came from the import file and what it covers was not written. Write it once, from the policy paper.',
    c2BiCoverOpen: 'Write the cover',
    c2BiCoverTitle: 'The cover of a policy from before the system',
    c2BiCoverHint:
      'Write the limits, sums insured and perils as they stand on the policy paper.',
    c2BiCoverPapers: 'The policy paper',
    c2BiSource: 'From before the system',
    c2BiSourceNote:
      'This policy was in force before the system. The office collected its premium and commission before it, so it has no invoice here. What the customer still owes of it is recorded as an opening balance.',
    c2BiDrReading:
      'The file is still being read. Wait until it ends, then ask.',
    c2BiDrNoneReady: 'No policy of this file is ready.',
    c2BiDrNotReady: 'This policy was asked for or answered already.',
    c2BiDrEnded:
      'Policy {الرقم} ended while the request waited. Refuse the request so that it is left out and the rest asked for.',
    c2BiDrTaken:
      'The office now has a policy numbered {الرقم}. Refuse the request so that it is left out and the rest asked for.',
    c2BiDrClosed:
      'The file of the customer of policy {الرقم} was closed because the relationship ended. Refuse the request so that it is left out and the rest asked for.',
    c2BiDrAnswered: 'This request was answered already.',
    c2BiDrNoInvoice:
      'The premium of this policy was collected before the system, so no invoice is issued for it. Record what the customer still owes of it as an opening balance.',
    c2HolidayDeclaredAlready:
      'Your office already has a holiday that begins on this day. If its length changed, end it and declare it again.',
  },
} as const;
