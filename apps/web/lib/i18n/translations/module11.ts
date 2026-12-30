// MODULE 11 — the life of a record: blocked files, the disposal list, erasure, loose papers and the history.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٧٠, except
// what a comment names as quoted.
export const MODULE11 = {
  AR: {
    m11NotifErasureWaiting: 'عملاء ستُمحى بياناتهم قريباً، ويمكن الإلغاء',
    m11HomeActErasureWaiting: 'راجع قبل المحو',
    m11NotifPaperDeletion: 'أوراق وساطة مشتركة غير مربوطة ستُحذَف قريباً',
    m11HomeActPaperDeletion: 'اربط الورقة',
    m11NotifImportRowsDeletion: 'صفوف مرفوضة من ملف استيراد ستُحذَف قريباً',
    m11HomeActImportRowsDeletion: 'صحّح الصفوف',
    m11Choose: 'اختر',
    m11CustomerLine: 'العميل رقم {الرقم} · {الاسم}',
    m11CustomerErased: 'عميل مُحيت بياناته',
    m11ErasedList: 'قائمة من مُحيت بياناتهم',
    m11ErasedListNotKept:
      'قائمة من مُحيت بياناتهم لا تُحفَظ خارج قاعدة البيانات بعد. لو أُعيدت نسخة احتياطية قديمة لرجعت أسماؤهم معها. اطلب من مزوّد النظام ضبط مكان القائمة قبل أول محو.',
    m11DueHeading: 'عملاء انتهت مدّة حفظ ملفاتهم',
    m11DueIntro:
      'تُحسَب المدّة من نهاية العلاقة أو من انتهاء آخر وثيقة، أيّهما أبعد. لا يُمحى أحد من تلقاء نفسه: تختار أنت، ويوافق المدير ثم مسؤول حماية البيانات.',
    m11DueNone: 'لا عميل انتهت مدّة حفظ ملفه اليوم.',
    m11DueNoneNext: 'تتجدّد هذه القائمة كل يوم.',
    m11ColChoose: 'الاختيار',
    m11ColCustomer: 'العميل',
    m11ColEnded: 'انتهت العلاقة في',
    m11HoldsOnEveryone:
      'في المكتب حجز قانوني يشمل كل العملاء، فلا يُمحى أحد ما دام سارياً. راجعه في «الحجوزات القانونية».',
    m11HoldNamesNobody:
      'إن لم تختر فئة ولا شخصاً، شمل الحجز كل العملاء، ولا يُمحى أحد ما دام سارياً.',
    m11ColBlockedOn: 'حُجب في',
    m11ColAction: 'الإجراء',
    m11ChooseCustomer: 'اختر العميل رقم {الرقم}',
    m11NominateNone: 'رشّح للمحو',
    m11Nominate: 'رشّح {العدد} للمحو',
    m11NominateChooseFirst: 'اختر عميلاً واحداً على الأقل.',
    m11NominateConfirm: 'ترشيح للمحو',
    m11NominateBody:
      'لا يُمحى شيء الآن. تذهب القائمة إلى المدير، ثم إلى مسؤول حماية البيانات، ثم تبقى أيام يمكن فيها الإلغاء.',
    m11NominateYes: 'رشّح',
    m11BatchesHeading: 'طلبات المحو',
    m11NoBatchesNext: 'اختر عملاء من القائمة أعلاه ورشّحهم.',
    m11NoBatchesWait: 'يظهر الطلب هنا حين يرشّح المدير عملاء انتهت مدّتهم.',
    m11BatchTitle: 'طلب محو في {التاريخ} · عدد العملاء {العدد}',
    m11BatchNominatedBy: 'رشّحه {الاسم}',
    m11BatchManagerBy: 'اعتمده المدير {الاسم}',
    m11BatchDpoBy: 'اعتمده لحماية البيانات {الاسم}',
    m11BatchNamesNobody:
      'طلب قديم من قبل هذا التغيير لا يسمّي أحداً. يُقرأ ولا يُكمَل.',
    m11BatchWaiting:
      'لا يُمحى أحد قبل {الوقت}. إلى ذلك الحين يمكن إخراج أيّ عميل بسبب مكتوب.',
    m11BatchDaysPassed:
      'انتهت أيام التراجع. من بقي يُمحى هذه الليلة، ومن لم تنتهِ مدّته بعد يبقى مكانه.',
    m11BatchSomeWait:
      'بقي عملاء لم تنتهِ مدّتهم بعد. يُعاد النظر فيهم كل ليلة.',
    m11DisposalItemOpen: 'بانتظار المحو',
    m11DisposalItemCancelled: 'أُخرج من الطلب',
    m11DisposalItemErased: 'مُحيت بياناته',
    m11ItemCancelledBy: 'أخرجه {الاسم} في {التاريخ}. السبب: {السبب}',
    m11ItemErasedOn: 'مُحي اسمه وبياناته في {التاريخ}، وبقيت الأرقام بلا اسم.',
    m11ItemOldRows:
      'في سجلّ التدقيق صفوف قديمة كُتبت قبل هذا التغيير ولم تُمَسّ، وعددها {العدد}.',
    m11CancelErasure: 'أخرجه من المحو',
    m11CancelHeading: 'إخراج عميل من طلب المحو',
    m11CancelIntro: 'يبقى ملفه كما هو، ويبقى السبب مع الطلب.',
    m11ReasonLabel: 'السبب',
    m11ReasonHint: 'عشرة أحرف على الأقل.',
    m11WriteReasonFirst: 'اكتب سبب جمع المهمتين أولاً.',
    m11ShowAll: 'اعرض الكل ({العدد})',
    m11ShowFewer: 'اعرض أقل',
    m11ApproveConfirm: 'اعتماد المحو',
    m11ApproveBody:
      'بعد أيام التراجع تُمحى أسماء من في الطلب وأرقامهم وملفاتهم، وتبقى الأرقام المالية بلا اسم.',
    m11ApproveYes: 'أعتمد',
    m11EraseNow: 'امحُ الآن',
    m11EraseConfirm: 'محو بيانات العملاء',
    m11EraseBody:
      'عدد من بقي في الطلب: {العدد}. تُمحى أسماؤهم وأرقامهم وملفاتهم.',
    m11EraseYes: 'امحُ',
    m11CloseBatch: 'أغلق الطلب',
    m11CertificateIssued: 'صدرت شهادة الإتلاف',
    m11BlockedHeading: 'ملفات العملاء المحجوبة',
    m11BlockedIntro:
      'انتهت علاقة هؤلاء العملاء بالمكتب، فخرجت ملفاتهم من القوائم والبحث والعمل اليومي. يُفتَح الملف ليوم واحد بسبب مكتوب.',
    m11BlockedSearch: 'ابحث برقم العميل أو باسمه',
    m11BlockedLoadError: 'تعذّر تحميل الملفات المحجوبة. حاول مرة أخرى.',
    m11BlockedNone: 'لا ملف محجوب.',
    m11BlockedNoneNext:
      'يدخل الملف هنا من تلقاء نفسه بعد أن تنتهي علاقة العميل ولا يبقى له عمل مفتوح.',
    m11BlockedNoMatch: 'لا ملف محجوب بهذا الرقم أو الاسم.',
    m11BlockedNoMatchNext: 'تأكّد من الرقم، أو ابحث بجزء من الاسم.',
    m11BlockedCount: 'عدد الملفات المحجوبة: {العدد}',
    m11ErasedOn: 'مُحيت بياناته في {التاريخ}',
    m11OpenFile: 'افتح الملف',
    m11GoToFile: 'اذهب إلى الملف',
    m11OpenedToday: 'مفتوح لك اليوم',
    m11CameBack: 'عاد إلينا',
    m11OpenHeading: 'فتح ملف محجوب',
    m11OpenIntro: 'يُفتَح لك وحدك حتى نهاية اليوم. السبب يُحفَظ ولا يُعدَّل.',
    m11OpenBasis: 'لماذا يُفتَح',
    m11OpenedDone: 'فُتح ملف العميل رقم {الرقم} لك حتى نهاية اليوم.',
    m11CameBackHeading: 'عميل عاد إلى المكتب',
    m11CameBackIntro:
      'يرجع ملفه إلى القوائم والعمل اليومي فوراً، وتبدأ مدّته من جديد حين تنتهي علاقته مرة أخرى.',
    m11CameBackDone: 'رجع ملف العميل رقم {الرقم} إلى العمل اليومي.',
    m11PapersTab: 'أوراق غير مربوطة',
    m11PapersIntro:
      'أوراق رُفعت ولم تُربط باتفاقية. ما لا يُربط خلال {الأيام} أيام يُحذَف، ويُنبَّه من رفعه قبل الحذف.',
    m11PapersNone: 'لا أوراق غير مربوطة.',
    m11PapersNoneNext: 'تظهر هنا كل ورقة رُفعت ولم تُحفَظ اتفاقيتها بعد.',
    m11PapersLoadError: 'تعذّر تحميل الأوراق غير المربوطة. حاول مرة أخرى.',
    m11PaperGone:
      'الورقة التي نبّهناك إليها لم تعد هنا: رُبطت باتفاقية أو حُذفت.',
    m11PaperDaysLeft: 'الأيام الباقية: {الأيام}',
    m11PaperUploaded: 'رفعها {الاسم} في {التاريخ}.',
    m11PaperDeletedOn: 'تُحذَف بعد {التاريخ} إن لم تُربط.',
    m11AttachPaper: 'اربط الورقة',
    m11PaperKind: 'ما هذه الورقة',
    m11PaperTarget: 'تُربط بـ',
    m11PaperNewAgreement: 'اتفاقية جديدة لهذا العميل',
    m11PaperContinue: 'تابع إلى الاتفاقية الجديدة',
    m11PaperAttached: 'رُبطت الورقة بالاتفاقية.',
    m11PaperStored: 'الورقة المرفوعة:',
    m11PaperChooseOther: 'اختر ملفاً آخر',
    m11PaperWaits:
      'إن لم تُحفَظ الاتفاقية خلال {الأيام} أيام من رفع الورقة تُحذَف الورقة.',
    navOfficeRecords: 'سجلات المكتب',
    m11rHeading: 'سجلات المكتب',
    m11rIntro:
      'السجلات التي يلزم المكتب أن يحفظها، وأين هي، وما الذي يُحفظ أطول من مدته ولماذا.',
    m11rRefusalAct: 'فتح سجلات المكتب',
    m11rTabNine: 'السجلات التسعة',
    m11rTabKept: 'عقود محفوظة أطول',
    m11rTabOwnerless: 'مستندات بلا سجل',
    m11rTabBackups: 'حذف نسخة احتياطية',
    m11rNineIntro:
      'نصّ كل سجل من المادة 17/أ من التعليمات. اضغط أي رقم لترى ما عدّه.',
    m11rClause1: 'الاتفاقيات الموقعة مع شركات التأمين — ان وجدت.',
    m11rClause2:
      'اسم وعنوان العميل الذي يمارس أعمال وساطة التأمين لصالحه وتاريخ اصدار عقد التأمين وأقساط التأمين المستوفاة.',
    m11rClause3: 'التفويض او الاتفاق المبرم ما بين العميل ووسيط التأمين.',
    m11rClause4: 'المذكرات والمراسلات الخاصة بأعماله.',
    m11rClause5: 'طلبات التأمين والمستندات التي يستلمها من العميل.',
    m11rClause6:
      'صورة عن عقود التأمين والملاحق التي يبرمها العميل مع شركة التأمين.',
    m11rClause7:
      'مستندات ذات أرقام متسلسلة تتعلق بالقبض والصرف والقيد والتسويات وغير ذلك من المعاملات المالية الخاصة بأعماله.',
    m11rClause8: 'كشوفات الحسابات البنكية الخاصة بأعماله.',
    m11rClause9: 'سجل الشكاوى.',
    m11rPartAgreement: 'اتفاقيات الشركات',
    m11rPartCustomer: 'ملفات العملاء',
    m11rPartMandate: 'تفويضات العملاء',
    m11rPartContactNote: 'محاضر التواصل',
    m11rPartMessage: 'رسائل أُرسلت من النظام',
    m11rPartApplication: 'طلبات التأمين',
    m11rPartReceivedDocument: 'مستندات استُلمت من العميل',
    m11rPartPolicy: 'عقود التأمين',
    m11rPartEndorsement: 'الملاحق',
    m11rPartCertificate: 'شهادات التأمين',
    m11rPartInvoice: 'الفواتير',
    m11rPartReceipt: 'سندات القبض',
    m11rPartRemittance: 'ما حُوّل إلى الشركات',
    m11rPartCommission: 'قيود العمولة',
    m11rPartRefund: 'المبالغ المستردة',
    m11rPartComplaint: 'الشكاوى',
    m11rGapAgreementLine:
      'الاتفاقية مع الشركة لا مع نوع تأمين، فتُصنَّف بالفروع التي تعرضها الشركة.',
    m11rGapLetters:
      'كتاب أُرسل أو استُلم خارج النظام لا يظهر هنا إلا إذا سُجِّل في ملف العميل.',
    m11rGapSerials:
      'للفاتورة رقم متسلسل. سندات القبض والتوريد والعمولات والمبالغ المستردة ليس لها أرقام متسلسلة في النظام بعد.',
    m11rGapBank: 'لا مكان لكشوفات البنك في النظام. يحفظها المكتب عنده.',
    m11rLife: 'حياة {العدد}',
    m11rGeneral: 'عامة {العدد}',
    m11rUnsorted: 'بلا نوع {العدد}',
    m11rPeriod: '{السجل}: تُحفظ {الأشهر} شهراً.',
    m11rPeriodUnconfirmed:
      '{السجل}: {الأشهر} شهراً، ولم تؤكَّد المدة بعد فلا تُحسب.',
    m11rPeriodNone: '{السجل}: لم تُحدَّد مدة حفظه بعد.',
    m11rNineLoadError: 'تعذّر تحميل السجلات التسعة. حاول مرة ثانية.',
    m11rRowsLoadError: 'تعذّر تحميل ما عدّه هذا الرقم. حاول مرة ثانية.',
    m11rRowsNone: 'لا شيء هنا بعد.',
    m11rRowsNoneNext: 'يظهر هنا كل سجل فور حفظه في مكانه من النظام.',
    m11rColReference: 'المرجع',
    m11rColDate: 'التاريخ',
    m11rColInsurer: 'شركة التأمين',
    m11rColType: 'النوع',
    m11rTypeLife: 'حياة',
    m11rTypeGeneral: 'عامة',
    m11rTypeNone: 'بلا نوع',
    m11rCustomerBlocked: 'العميل رقم {الرقم} · ملفه محجوب',
    m11rKeptIntro:
      'عقود عملاء مُدّد حفظ ملفاتهم بعد المدة التي حدّدها المكتب، أو عليها حفظ بأمر قضائي.',
    m11rKeptNone: 'لا عقد محفوظ أطول من مدته.',
    m11rKeptNoneNext:
      'يظهر هنا كل تمديد أو حفظ بأمر قضائي فور تسجيله في «الاحتفاظ والإتلاف».',
    m11rKeptLoadError: 'تعذّر تحميل العقود المحفوظة أطول. حاول مرة ثانية.',
    m11rColContract: 'العقد',
    m11rColWhy: 'السبب',
    m11rColUntil: 'تُحفظ حتى',
    m11rColBy: 'من قرّر',
    m11rNoContract: 'لا عقد له، والملف وحده محفوظ',
    m11rCourtHold: 'حفظ بأمر قضائي',
    m11rUntilReleased: 'حتى يُرفع الحفظ',
    m11rOwnerlessIntro:
      'مستندات في النظام لا تخصّ وثيقة ولا عميلاً ولا أي سجل. النظام لا يقبل مستنداً جديداً كهذا، إلا ورقة رُفعت ولم يُحفظ سجلها بعد.',
    m11rOwnerlessNext: 'اسأل من رفع المستند أين مكانه، واحفظه هناك.',
    m11rOwnerlessNone: 'كل مستند في النظام يخصّ سجلاً.',
    m11rOwnerlessNoneNext: 'لا شيء عليك هنا.',
    m11rOwnerlessLoadError:
      'تعذّر تحميل المستندات التي بلا سجل. حاول مرة ثانية.',
    m11rColDocument: 'المستند',
    m11rColKind: 'نوعه',
    m11rColUploadedBy: 'من رفعه',
    m11rBackupIntro:
      'النسخة الاحتياطية تحمل بيانات كل العملاء، فلا تُحذف إلا بطلب مكتوب يوافق عليه مدير المكتب. النظام لا يحذف النسخة بنفسه: الموافقة إذن لمن يستضيف النظام.',
    m11rBackupNew: '+ طلب حذف نسخة احتياطية',
    m11rBackupNone: 'لا طلبات بعد.',
    m11rBackupNoneNext:
      'حين يُطلب حذف نسخة يظهر الطلب هنا مع من طلبه وجواب المدير.',
    m11rBackupLoadError: 'تعذّر تحميل الطلبات. حاول مرة ثانية.',
    m11rBackupActError: 'لم يُحفظ. حاول مرة ثانية.',
    m11rBackupWhich: 'اسم النسخة أو رقمها',
    m11rBackupWhichHint: 'كما هو مكتوب عند من يستضيف النظام.',
    m11rBackupTakenOn: 'تاريخ النسخة',
    m11rBackupWhy: 'سبب الحذف',
    m11rBackupSend: 'أرسل الطلب للمدير',
    m11rBackupSent: 'أُرسل الطلب. ينتظر جواب مدير المكتب.',
    m11rBackupWaiting: 'ينتظر جواب المدير',
    m11rBackupApproved: 'وافق المدير',
    m11rBackupRefused: 'رفض المدير',
    m11rBackupTitle: 'نسخة {التاريخ}: {النسخة}',
    m11rBackupAskedBy: 'طلبه {الاسم} في {التاريخ}',
    m11rBackupAnsweredBy: 'أجاب {الاسم} في {التاريخ}',
    m11rBackupAnswer: 'أجب على الطلب',
    m11rBackupDecision: 'الجواب',
    m11rBackupApprove: 'أوافق على حذفها',
    m11rBackupRefuse: 'أرفض حذفها',
    m11rBackupDecisionWhy: 'سبب الرفض',
    m11rBackupDecisionNote: 'ملاحظة للطالب',
    m11rBackupSaveAnswer: 'احفظ الجواب',
    m11rBackupOwnRequest: 'أنت من طلب الحذف، فيجيب عليه شخص غيرك.',
    icPairBackupDeletion: 'من طلب حذف نسخة احتياطية / من أجاب على طلبه',
    icPairDebtClosure: 'من طلب إقفال دين لن يُحصَّل / من أجاب على طلبه',
    m11SrTabKeeping: 'بلاغات تُبقي ملفًا',
    m11SrKeepingEmpty: 'لا بلاغ يُبقي ملف عميل بعد انتهاء مدّته.',
    m11SrKeepingEmptyNext:
      'يظهر هنا البلاغ حين تمضي خمس سنوات على انتهاء علاقة العميل ويبقى ملفه بسبب البلاغ وحده.',
    m11SrKeepsUntil:
      'مضت خمس سنوات على انتهاء علاقة هذا العميل، ويبقى ملفه بسبب هذا البلاغ حتى {التاريخ}. لا يظهر هذا السبب لأحد خارج هذه الشاشة: يقرأ غيرك أن مدّة الملف لم تنتهِ.',
    m11SrKeepsUndecided:
      'مضت خمس سنوات على انتهاء علاقة هذا العميل، ويبقى ملفه ما دام هذا البلاغ مفتوحًا. لا يظهر هذا السبب لأحد خارج هذه الشاشة: يقرأ غيرك أن مدّة الملف لم تنتهِ.',
    drRecordIsBlocked:
      'هذا الملف محجوب لأن علاقة العميل انتهت. يفتحه من يحمل صلاحية فتح المحفوظات، بسبب مكتوب، من «ملفات العملاء المحجوبة».',
    drBlockedRecordNotChanged:
      'هذا الملف محجوب ومفتوح للقراءة فقط. إن عاد العميل، سجّل عودته أولًا.',
    drCustomerIdentityErased:
      'مُحيت بيانات هذا العميل، فلا شيء يُفتح أو يُغيَّر فيه. بقي رقمه والأرقام المالية وحدها.',
    drCustomerIsNotBlocked:
      'هذا الملف ليس محجوبًا. افتحه من ملفات العملاء مباشرة.',
    drCustomerNotDueForErasure:
      'لم تنتهِ مدّة حفظ أحد الملفات المختارة بعد. حدّث القائمة واختر منها.',
    drDisposalNamesNoRecord:
      'اختر عميلًا واحدًا على الأقل من قائمة من انتهت مدّتهم.',
    drDisposalRecordAlreadyNamed:
      'أحد العملاء المختارين مذكور في طلب محو قائم. راجع الطلب القائم أو أزل العميل من اختيارك.',
    drDisposalItemAlreadySettled:
      'هذا السطر انتهى أمره: مُحيت البيانات أو أُلغي. حدّث الصفحة.',
    drDisposalIsWaiting:
      'لم تنتهِ أيام التراجع بعد. يمكن المحو ابتداءً من {from}، ويمكن الإلغاء حتى ذلك اليوم.',
    drDisposalIsNotApproved:
      'هذا الطلب لم يُوافَق عليه بعد، فلا يُنفَّذ. ينتظر موافقة من يحمل صلاحيتها.',
    drBackupDateInTheFuture:
      'تاريخ النسخة الاحتياطية بعد اليوم. اختر اليوم الذي أُخذت فيه.',
    drBackupRequestAlreadyDecided:
      'سبق أن بُتّ في هذا الطلب. حدّث الصفحة لترى القرار.',
    drBackupRefusalNeedsAReason:
      'اكتب سبب الرفض، عشرة أحرف على الأقل، ليعرفه من طلب.',
    m11ReportReplacedDeleted:
      'يُحفظ التقرير الجديد مكان الحالي، ويُحذف التقرير الحالي نهائيًا بعد {الأيام} أيام من استبداله. يبقى في السجلّ أنه استُبدل وحُذف، دون محتواه.',
    m11ImpRowDeleted: 'حُذفت بياناته في {التاريخ}',
    m11ImpDeletesFrom:
      'الصف المرفوض الذي لا يُصحَّح تُحذف بياناته، لا قبل {التاريخ}. يصل إشعار قبل الحذف إلى من استورد الملف ومن يصحّح الصفوف، ويبقى عدده في هذا التقرير.',
    m11ImpDeleted: 'صفوف مرفوضة حُذفت بياناتها لأن أحدًا لم يصحّحها: {العدد}',
    m11rTabAml: 'مكافحة غسل الأموال',
    m11rAmlIntro:
      'سجلات تُحفظ خمس سنوات على الأقل، ولكل نوع يوم يبدأ منه. ما لم يُسجَّل له انتهاء لا تُحسب له مدّة.',
    m11rAmlDueDiligence: 'ملفات «اعرف عميلك»',
    m11rAmlOperations: 'سجلات العمليات',
    m11rAmlUnitReports: 'الإخطارات المرسلة إلى الوحدة',
    m11rAmlTraining: 'دورات مكافحة غسل الأموال',
    m11rAmlFromRelationship:
      'تبدأ المدّة من انتهاء العلاقة أو آخر وثيقة، أيهما أبعد.',
    m11rAmlFromSending: 'تبدأ المدّة من يوم الإرسال.',
    m11rAmlFromProgramme: 'تبدأ المدّة من انتهاء البرنامج التدريبي.',
    m11rAmlNoClock: 'لم تبدأ المدّة: {العدد}',
    m11rAmlKeeping: 'داخل المدّة: {العدد}',
    m11rAmlPast: 'انتهت المدّة: {العدد}',
    m11rAmlPeriodOwn: 'المدّة: {الأشهر} شهرًا، أكّدها المكتب.',
    m11rAmlPeriodLeast:
      'المدّة: {الأشهر} شهرًا، وهي الحدّ الأدنى. لم يؤكّد المكتب مدّة له بعد.',
    m11rAmlUnitReportsWhere: 'يراها مدير الإخطار وحده في «بلاغات الاشتباه».',
    m11rAmlLoadError: 'تعذّر تحميل سجلات مكافحة غسل الأموال. حاول مرة أخرى.',
  },
  EN: {
    m11NotifErasureWaiting:
      'Customers about to be erased; it can still be cancelled',
    m11HomeActErasureWaiting: 'Review before the erasure',
    m11NotifPaperDeletion:
      'Co-brokerage papers attached to nothing, soon to be deleted',
    m11HomeActPaperDeletion: 'Attach the paper',
    m11NotifImportRowsDeletion: 'Refused import rows, soon to be deleted',
    m11HomeActImportRowsDeletion: 'Correct the rows',
    m11Choose: 'Choose',
    m11CustomerLine: 'Customer no. {الرقم} · {الاسم}',
    m11CustomerErased: 'Customer whose data was erased',
    m11ErasedList: 'The list of erased customers',
    m11ErasedListNotKept:
      'The list of erased customers is not kept outside the database yet. An older backup would bring their names back. Ask the system provider to set its place before the first erasure.',
    m11DueHeading: 'Customers whose keeping period ended',
    m11DueIntro:
      'The period counts from the end of the relationship or of the last policy, whichever is later. Nobody is erased by itself: you choose, then the manager and the data-protection officer approve.',
    m11DueNone: "No customer's keeping period has ended today.",
    m11DueNoneNext: 'This list is renewed every day.',
    m11ColChoose: 'Choose',
    m11ColCustomer: 'Customer',
    m11ColEnded: 'Relationship ended',
    m11HoldsOnEveryone:
      'A court hold covers every customer of the office, so nobody is erased while it stands. See the legal holds tab.',
    m11HoldNamesNobody:
      'With no category and no person chosen, the hold covers every customer, and nobody is erased while it stands.',
    m11ColBlockedOn: 'Blocked on',
    m11ColAction: 'Action',
    m11ChooseCustomer: 'Choose customer no. {الرقم}',
    m11NominateNone: 'Nominate for erasure',
    m11Nominate: 'Nominate {العدد} for erasure',
    m11NominateChooseFirst: 'Choose at least one customer.',
    m11NominateConfirm: 'Nominate for erasure',
    m11NominateBody:
      'Nothing is erased now. The list goes to the manager, then to the data-protection officer, then some days are left in which it can be cancelled.',
    m11NominateYes: 'Nominate',
    m11BatchesHeading: 'Erasure requests',
    m11NoBatchesNext: 'Choose customers from the list above and nominate them.',
    m11NoBatchesWait:
      'A request appears here when the manager nominates customers whose period ended.',
    m11BatchTitle: 'Erasure request of {التاريخ} · {العدد} customers',
    m11BatchNominatedBy: 'Nominated by {الاسم}',
    m11BatchManagerBy: 'Approved by manager {الاسم}',
    m11BatchDpoBy: 'Approved for data protection by {الاسم}',
    m11BatchNamesNobody:
      'An old request from before this change that names nobody. It is read and goes no further.',
    m11BatchWaiting:
      'Nobody is erased before {الوقت}. Until then any customer can be taken out with a written reason.',
    m11BatchDaysPassed:
      "The days to change one's mind have passed. Whoever is left is erased tonight, and one who is not due yet stays where he is.",
    m11BatchSomeWait:
      'Some customers are not due yet. They are looked at again every night.',
    m11DisposalItemOpen: 'Waiting',
    m11DisposalItemCancelled: 'Taken out',
    m11DisposalItemErased: 'Erased',
    m11ItemCancelledBy: 'Taken out by {الاسم} on {التاريخ}. Reason: {السبب}',
    m11ItemErasedOn:
      'His name and data were erased on {التاريخ}; the figures stay without a name.',
    m11ItemOldRows:
      'The audit trail holds {العدد} old rows written before this change, untouched.',
    m11CancelErasure: 'Take out',
    m11CancelHeading: 'Take a customer out of the request',
    m11CancelIntro:
      'His file stays as it is, and the reason stays with the request.',
    m11ReasonLabel: 'Reason',
    m11ReasonHint: 'Ten characters at least.',
    m11WriteReasonFirst: 'Write first why one person holds both duties.',
    m11ShowAll: 'Show all ({العدد})',
    m11ShowFewer: 'Show fewer',
    m11ApproveConfirm: 'Approve the erasure',
    m11ApproveBody:
      "After the days to change one's mind, the names, numbers and files of everybody in the request are erased; the figures stay without a name.",
    m11ApproveYes: 'Approve',
    m11EraseNow: 'Erase now',
    m11EraseConfirm: "Erase customers' data",
    m11EraseBody:
      'Left in the request: {العدد}. Their names, numbers and files are erased.',
    m11EraseYes: 'Erase',
    m11CloseBatch: 'Close the request',
    m11CertificateIssued: 'Certificate of destruction issued',
    m11BlockedHeading: 'Blocked customer files',
    m11BlockedIntro:
      "The office's relationship with these customers ended, so their files left the lists, the search and daily work. A file is opened for one day with a written reason.",
    m11BlockedSearch: 'Search by customer number or name',
    m11BlockedLoadError: 'The blocked files could not be loaded. Try again.',
    m11BlockedNone: 'No blocked file.',
    m11BlockedNoneNext:
      "A file comes here by itself once the customer's relationship ended and nothing of his is open.",
    m11BlockedNoMatch: 'No blocked file with this number or name.',
    m11BlockedNoMatchNext: 'Check the number, or search by part of the name.',
    m11BlockedCount: 'Blocked files: {العدد}',
    m11ErasedOn: 'Erased on {التاريخ}',
    m11OpenFile: 'Open the file',
    m11GoToFile: 'Go to the file',
    m11OpenedToday: 'Open to you today',
    m11CameBack: 'He came back',
    m11OpenHeading: 'Open a blocked file',
    m11OpenIntro:
      'It opens for you alone until the end of the day. The reason is kept and never edited.',
    m11OpenBasis: 'Why it is opened',
    m11OpenedDone:
      'The file of customer no. {الرقم} is open to you until the end of the day.',
    m11CameBackHeading: 'A customer who came back',
    m11CameBackIntro:
      'His file returns to the lists and daily work at once, and his period starts again when the relationship ends again.',
    m11CameBackDone: 'The file of customer no. {الرقم} is back in daily work.',
    m11PapersTab: 'Unattached papers',
    m11PapersIntro:
      'Papers uploaded and attached to no agreement. What is not attached within {الأيام} days is deleted, and whoever uploaded it is told first.',
    m11PapersNone: 'No unattached papers.',
    m11PapersNoneNext:
      'A paper appears here when it was uploaded and its agreement was not saved.',
    m11PapersLoadError: 'The unattached papers could not be loaded. Try again.',
    m11PaperGone:
      'The paper you were told about is no longer here: it was attached or deleted.',
    m11PaperDaysLeft: 'Days left: {الأيام}',
    m11PaperUploaded: 'Uploaded by {الاسم} on {التاريخ}.',
    m11PaperDeletedOn: 'Deleted after {التاريخ} unless attached.',
    m11AttachPaper: 'Attach the paper',
    m11PaperKind: 'What this paper is',
    m11PaperTarget: 'Attach it to',
    m11PaperNewAgreement: 'A new agreement for this customer',
    m11PaperContinue: 'Continue to the new agreement',
    m11PaperAttached: 'The paper is attached to the agreement.',
    m11PaperStored: 'The uploaded paper:',
    m11PaperChooseOther: 'Choose another file',
    m11PaperWaits:
      'If the agreement is not saved within {الأيام} days of the upload, the paper is deleted.',
    navOfficeRecords: 'Office records',
    m11rHeading: 'Office records',
    m11rIntro:
      'The records the office must keep, where they are, and what is kept longer than its period and why.',
    m11rRefusalAct: "open the office's records",
    m11rTabNine: 'The nine records',
    m11rTabKept: 'Contracts kept longer',
    m11rTabOwnerless: 'Documents with no record',
    m11rTabBackups: 'Deleting a backup',
    m11rNineIntro:
      'Each record in the words of article 17/أ of the Instructions. Press a figure to see what it counted.',
    m11rClause1: 'Agreements signed with insurance companies, if any.',
    m11rClause2:
      'The name and address of the customer the brokerage is done for, the issue date of the insurance contract and the premiums collected.',
    m11rClause3:
      'The mandate or agreement between the customer and the broker.',
    m11rClause4: 'Notes and correspondence about its business.',
    m11rClause5:
      'Insurance applications and the documents received from the customer.',
    m11rClause6:
      'A copy of the insurance contracts and endorsements the customer concludes with the insurer.',
    m11rClause7:
      'Serially numbered documents of receipts, payments, entries, settlements and other financial dealings of its business.',
    m11rClause8: 'The bank statements of its business.',
    m11rClause9: 'The complaints register.',
    m11rPartAgreement: 'Company agreements',
    m11rPartCustomer: 'Customer files',
    m11rPartMandate: 'Customer mandates',
    m11rPartContactNote: 'Contact notes',
    m11rPartMessage: 'Messages sent from the system',
    m11rPartApplication: 'Insurance applications',
    m11rPartReceivedDocument: 'Documents received from the customer',
    m11rPartPolicy: 'Insurance contracts',
    m11rPartEndorsement: 'Endorsements',
    m11rPartCertificate: 'Insurance certificates',
    m11rPartInvoice: 'Invoices',
    m11rPartReceipt: 'Receipts',
    m11rPartRemittance: 'Remittances to insurers',
    m11rPartCommission: 'Commission entries',
    m11rPartRefund: 'Refunds',
    m11rPartComplaint: 'Complaints',
    m11rGapAgreementLine:
      'An agreement is with a company and not for one insurance type, so it is sorted by the lines the company offers.',
    m11rGapLetters:
      "A letter sent or received outside the system appears here only if it was recorded on the customer's file.",
    m11rGapSerials:
      'An invoice has its serial number. Receipts, remittances, commissions and refunds have none in the system yet.',
    m11rGapBank:
      'The system has no place for bank statements. The office keeps them itself.',
    m11rLife: 'Life {العدد}',
    m11rGeneral: 'General {العدد}',
    m11rUnsorted: 'No type {العدد}',
    m11rPeriod: '{السجل}: kept for {الأشهر} months.',
    m11rPeriodUnconfirmed:
      '{السجل}: {الأشهر} months, not confirmed yet, so nothing is counted.',
    m11rPeriodNone: '{السجل}: no keeping period set yet.',
    m11rNineLoadError: 'The nine records could not be loaded. Try again.',
    m11rRowsLoadError:
      'What this figure counted could not be loaded. Try again.',
    m11rRowsNone: 'Nothing here yet.',
    m11rRowsNoneNext:
      'A record appears here as soon as it is saved in its own place.',
    m11rColReference: 'Reference',
    m11rColDate: 'Date',
    m11rColInsurer: 'Insurer',
    m11rColType: 'Type',
    m11rTypeLife: 'Life',
    m11rTypeGeneral: 'General',
    m11rTypeNone: 'No type',
    m11rCustomerBlocked: 'Customer no. {الرقم} · file blocked',
    m11rKeptIntro:
      'Contracts of customers whose files are kept past the period the office set, or are under a court hold.',
    m11rKeptNone: 'No contract is kept longer than its period.',
    m11rKeptNoneNext:
      'An extension or a court hold appears here as soon as it is recorded under «Retention & Disposal».',
    m11rKeptLoadError:
      'The contracts kept longer could not be loaded. Try again.',
    m11rColContract: 'Contract',
    m11rColWhy: 'Reason',
    m11rColUntil: 'Kept until',
    m11rColBy: 'Decided by',
    m11rNoContract: 'No contract; the file alone is kept',
    m11rCourtHold: 'Court hold',
    m11rUntilReleased: 'Until the hold is released',
    m11rOwnerlessIntro:
      'Documents in the system that belong to no policy, no customer and no record. The system accepts no new one, except a paper whose record is not saved yet.',
    m11rOwnerlessNext:
      'Ask whoever uploaded it where it belongs, and save it there.',
    m11rOwnerlessNone: 'Every document in the system belongs to a record.',
    m11rOwnerlessNoneNext: 'There is nothing for you to do here.',
    m11rOwnerlessLoadError:
      'The documents with no record could not be loaded. Try again.',
    m11rColDocument: 'Document',
    m11rColKind: 'Kind',
    m11rColUploadedBy: 'Uploaded by',
    m11rBackupIntro:
      "A backup holds every customer's data, so it is deleted only on a written request the office manager approves. The system does not delete the copy itself: the approval is the permission for whoever hosts the system.",
    m11rBackupNew: '+ Request a backup deletion',
    m11rBackupNone: 'No requests yet.',
    m11rBackupNoneNext:
      "A request appears here with who asked and the manager's answer.",
    m11rBackupLoadError: 'The requests could not be loaded. Try again.',
    m11rBackupActError: 'Not saved. Try again.',
    m11rBackupWhich: 'Which copy',
    m11rBackupWhichHint: 'Its name or number with whoever hosts the system.',
    m11rBackupTakenOn: 'Date of the copy',
    m11rBackupWhy: 'Reason for deleting it',
    m11rBackupSend: 'Send the request to the manager',
    m11rBackupSent:
      "The request is sent. It waits for the office manager's answer.",
    m11rBackupWaiting: 'Waiting for the manager',
    m11rBackupApproved: 'Approved',
    m11rBackupRefused: 'Refused',
    m11rBackupTitle: 'Copy of {التاريخ}: {النسخة}',
    m11rBackupAskedBy: 'Asked by {الاسم} on {التاريخ}',
    m11rBackupAnsweredBy: 'Answered by {الاسم} on {التاريخ}',
    m11rBackupAnswer: 'Answer the request',
    m11rBackupDecision: 'Answer',
    m11rBackupApprove: 'I approve deleting it',
    m11rBackupRefuse: 'I refuse',
    m11rBackupDecisionWhy: 'Reason for refusing',
    m11rBackupDecisionNote: 'Note to whoever asked',
    m11rBackupSaveAnswer: 'Save the answer',
    m11rBackupOwnRequest: 'You asked for this, so somebody else answers it.',
    icPairBackupDeletion: 'Who asked for a backup deletion / who answered',
    icPairDebtClosure:
      'Who asked for a debt to be closed uncollected / who answered',
    m11SrTabKeeping: 'Reports that keep a file',
    m11SrKeepingEmpty: "No report keeps a customer's file past its period.",
    m11SrKeepingEmptyNext:
      "A report appears here once five years have passed since the customer's relationship ended and his file is kept because of the report.",
    m11SrKeepsUntil:
      "Five years have passed since this customer's relationship ended, and his file is kept because of this report until {التاريخ}. Nobody outside this screen sees the reason: others read that the file's period is not over.",
    m11SrKeepsUndecided:
      "Five years have passed since this customer's relationship ended, and his file is kept while this report is open. Nobody outside this screen sees the reason: others read that the file's period is not over.",
    drRecordIsBlocked:
      "This file is blocked because the customer's relationship ended. A holder of the archive permission opens it, with a written reason, from the blocked customer files.",
    drBlockedRecordNotChanged:
      'This file is blocked and open for reading only. If the customer came back, record his return first.',
    drCustomerIdentityErased:
      "This customer's data was erased, so there is nothing to open or change. Only his number and the figures remain.",
    drCustomerIsNotBlocked:
      'This file is not blocked. Open it from the customer files.',
    drCustomerNotDueForErasure:
      'The period of one of the chosen files is not over yet. Refresh the list and choose from it.',
    drDisposalNamesNoRecord:
      'Choose at least one customer from the list of those whose period is over.',
    drDisposalRecordAlreadyNamed:
      'One of the chosen customers is already named in an open erasure request. Look at that request or take him out of your choice.',
    drDisposalItemAlreadySettled:
      'This line is already settled: erased or cancelled. Refresh the page.',
    drDisposalIsWaiting:
      'The days to change your mind are not over. The erasure can run from {from}, and can be cancelled until then.',
    drDisposalIsNotApproved:
      'This request has not been approved, so it is not carried out. It waits for a holder of the approval permission.',
    drBackupDateInTheFuture:
      "The backup's date is after today. Choose the day it was taken.",
    drBackupRequestAlreadyDecided:
      'This request was already decided. Refresh the page to see the decision.',
    drBackupRefusalNeedsAReason:
      'Write why you refuse, in ten characters at least, so that whoever asked knows.',
    m11ReportReplacedDeleted:
      'The new report takes the place of the current one, and the current one is deleted for good {الأيام} days after it is replaced. The trail keeps that it was replaced and deleted, without its content.',
    m11ImpRowDeleted: 'Its data was deleted on {التاريخ}',
    m11ImpDeletesFrom:
      'The data of a refused row that nobody corrects is deleted, not before {التاريخ}. A notice reaches whoever imported the file and whoever corrects rows before that, and its count stays in this report.',
    m11ImpDeleted:
      'Refused rows whose data was deleted because nobody corrected them: {العدد}',
    m11rTabAml: 'Anti-money-laundering',
    m11rAmlIntro:
      'Records kept five years at least, each kind from its own first day. What has no recorded end has no clock.',
    m11rAmlDueDiligence: 'Know-your-customer files',
    m11rAmlOperations: 'Records of operations',
    m11rAmlUnitReports: 'Notifications sent to the Unit',
    m11rAmlTraining: 'Anti-money-laundering courses',
    m11rAmlFromRelationship:
      'Counted from the end of the relationship or of the last policy, whichever is later.',
    m11rAmlFromSending: 'Counted from the day it was sent.',
    m11rAmlFromProgramme: 'Counted from the end of the programme.',
    m11rAmlNoClock: 'Not started: {العدد}',
    m11rAmlKeeping: 'Inside the period: {العدد}',
    m11rAmlPast: 'Past the period: {العدد}',
    m11rAmlPeriodOwn: 'The period: {الأشهر} months, confirmed by the office.',
    m11rAmlPeriodLeast:
      'The period: {الأشهر} months, which is the least. The office has not confirmed one of its own.',
    m11rAmlUnitReportsWhere:
      'Only the notification officer sees them, in the suspicion reports.',
    m11rAmlLoadError:
      'The anti-money-laundering records could not be loaded. Try again.',
  },
} as const;
