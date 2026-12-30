// Compliance & risk cluster — screening review, screening health and the
// SLA policy table.
//
// These three screens were ALREADY bilingual, via inline
// `isArabic ? "…" : "…"` ternaries rather than the dictionary. The Arabic
// below is that existing text, moved verbatim — not a retranslation — so
// whatever review it already had is preserved. Keys were generated from
// the English, which is why they read mechanically.
export const COMPLIANCE_SCREENING = {
  AR: {
    smLoading: 'جارٍ التحميل…',
    slapLoading: 'جارٍ التحميل…',
    smRefusalAct: 'عرض قائمة مراجعة العقوبات',
    smCouldNotLoadTheMatch: 'تعذّر تحميل قائمة المطابقات — حاول مرة أخرى.',
    smRecordingThatDecisionFailedTry: 'فشل تسجيل القرار — حاول مرة أخرى.',
    smSanctionsMatchReview: 'مطابقات العقوبات للمراجعة',
    smNamesAreCheckedAgainstThe:
      'تُقارن الأسماء مع قوائم OFAC والأمم المتحدة المحدَّثة تلقائياً، مع مطابقة تقريبية تشمل اختلافات كتابة الاسم بالحروف اللاتينية والأسماء الرباعية. المطابقة هنا سؤال وليست حكماً — لا يوقف النظام أي عميل تلقائياً؛ القرار قرار مسؤول الالتزام.',
    smThirdListToo:
      'والقائمة الثالثة هي القائمة الوطنية الأردنية، كما استوردها المكتب.',
    smTheLocalSanctionsListIs:
      'قائمة العقوبات المحلية فارغة — لم تُنفَّذ المزامنة بعد. لم يُفحص أي عميل فعلياً، والقائمة الفارغة هنا لا تعني عدم وجود تطابقات. شغّل المزامنة من شاشة «مزامنة القوائم الرقابية».',
    smNothingAwaitingReview: 'لا توجد مطابقات بانتظار المراجعة.',
    smNoRecords: 'لا توجد سجلات.',
    smCustomer: 'العميل',
    smMatchedName: 'الاسم المطابِق',
    smListEntry: 'سجل القائمة',
    smType: 'النوع',
    smDetected: 'رُصد في',
    smDecision: 'القرار',
    smReview: 'المراجعة',
    smEdd: 'عناية معززة',
    smViewCustomerRfqs: 'طلبات عروض الأسعار لهذا العميل',
    smNoLongerOnTheSource: 'رُفع من القائمة المصدر — القرار قائم',
    smReasonForTheDecisionMin: 'سبب القرار (10 أحرف على الأقل)',
    smClearFalsePositive: 'مطابقة خاطئة',
    smConfirmMatch: 'تأكيد المطابقة',
    smCaseColumn: 'حالة الملف',
    smCaseOpen: 'مفتوح — لم يُسنَد',
    smCaseAssigned: 'مُسنَد',
    smCaseUnderReview: 'قيد المراجعة',
    smCaseEscalated: 'مُصعَّد',
    smCaseClosed: 'مُغلق',
    smCaseAssignee: 'المراجع',
    smCaseUnknownReviewer: 'مُسنَد إلى شخص لم يبقَ مؤهلاً للمراجعة — أعِد الإسناد',
    smCaseReviewerLabel: 'اختر مراجعاً',
    smCaseAssign: 'إسناد',
    smCaseReassign: 'إعادة الإسناد',
    smCaseStartReview: 'بدء المراجعة',
    smCaseEscalate: 'تصعيد',
    smCaseEscalateReason: 'سبب التصعيد (10 أحرف على الأقل)',
    smCaseNotes: 'ملاحظات العمل',
    smCaseAddNote: 'إضافة ملاحظة',
    smCaseNotePlaceholder:
      'ما الذي تحقّقت منه، وبأي مُعرِّفات، وما النتيجة. هذا هو السجل الذي تطلبه ' +
      'الجهة الرقابية: «يجب على الجهة الاحتفاظ بآلية التحقق والإجراءات المتخذة ' +
      'بشأن الحالة في سجلاتها الداخلية».',
    smCaseShowNotes: 'عرض الملاحظات',
    smCaseHideNotes: 'إخفاء الملاحظات',
    smCaseNoNotes: 'لا ملاحظات بعد.',
    smCaseDecideAfterReview:
      'أسنِد الملف وابدأ المراجعة قبل تسجيل القرار — قرار على ملف لم يفتحه أحد ليس مراجعة.',
    smCaseActionFailed: 'تعذّر تنفيذ الإجراء على الملف — حاول مرة أخرى.',
    smCaseNoReviewers:
      'لا يوجد مستخدم نشط يملك صلاحية «فحص العقوبات» غيرك، فلا أحد يمكن الإسناد إليه.',
    smComplianceOfficerOnly: 'مسؤول الالتزام فقط',
    /*
     * OWNER DECISION 167/6 + 180 — THE TWO-PERSON FALSE-POSITIVE CLEARANCE.
     *
     * ⛔ `smClearFalsePositive` «مطابقة خاطئة» IS NOT TOUCHED. It is the officer's act either way:
     * what changes is whether theirs is the first half or the second, and the sentences below say
     * which. Changing a ratified word to carry a state would be the wrong repair twice over.
     *
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1, recorded in
     * `docs/arabic-written-by-engineer.md`. They say WHAT HAPPENED and WHAT THE BROKER DOES NEXT,
     * which is her own test for one.
     */
    smClearanceYoursRecorded:
      'سُجِّل رأيك بأنها مطابقة خاطئة، ومعه سببه. يعتمدها شخص ثانٍ من حَمَلة الصلاحية ' +
      'فيُغلق الملف.',
    smClearanceProposedByColleague:
      'سجّل زميل أنها مطابقة خاطئة. اقرأ سببه، فإن وافقته سجّلها أنت فيُغلق الملف.',
    smClearanceWaitingForASecondPerson:
      'بانتظار شخص ثانٍ. لا يعتمد المطابقة الخاطئة من سجّلها، لأن مكتبك فاصل بين المهام.',
    smClearanceProposalBasis: 'سبب من سجّلها',
    smClearanceWithdrawMine: 'سحب ما سجّلته',
    smReviewReasonAria: 'سبب المراجعة لـ {name}',
    slapRefusalAct: 'عرض سياسات مستويات الخدمة',
    slapCouldNotLoadSlaPolicies: 'تعذّر تحميل سياسات مستوى الخدمة — حاول مرة أخرى.',
    slapThatActionFailedTryAgain: 'فشل تنفيذ الإجراء — حاول مرة أخرى.',
    slapSlaPolicies: 'مُدَدُ الخدمةِ التي يضعها مكتبك',
    /* OWNER DECISION 137 §9 — the decision's ratified sentence, unchanged. */
    slapDefaultsNotice:
      'هذه المُدد قيم افتراضية وضعها النظام. يمكنك تعديلها بما يناسب عمل مكتبك، أو تركها كما هي إن كانت ملائمة.',
    slapEveryDeadlineInTheSystem:
      'كل مهلة زمنية في النظام قابلة للتهيئة من هنا دون تغيير في الشيفرة. ويوضّح هذا الجدول سند كل مهلة ومن يملك تغييرها: المهلة التي تنصّ عليها مادة قانونية تُقرأ ولا تُعدَّل ومعها رقم المادة، وما عداها معيار داخلي يضعه مكتبك ويغيّره.',
    slapDurationLocked: 'تنصّ عليها مادة — تُقرأ ولا تُعدَّل',
    slapDurationOffice: 'معيار داخلي — لمكتبك تغييره',
    slapNoPolicies: 'لا توجد سياسات.',
    calWeekHeading: 'تقويم العمل',
    calScreenIntro:
      'أيام عمل مكتبك والعطل التي تتخطّاها المُهَل المحسوبة بأيام العمل.',
    calWeekIntro:
      'أيام العطلة الأسبوعية لمكتبك. كل مهلة محسوبة بأيام العمل تتخطّى هذه الأيام.',
    calWeekTab: 'أسبوع العمل',
    calOfficialTab: 'العطل الرسمية',
    calOfficialIntro:
      'عُطل ثابتة التاريخ، مُدخَلة مرة واحدة لكل المكاتب. لا تُعدَّل من هنا.',
    calOfficialNone: 'لا عطل رسمية مسجّلة لهذه السنة.',
    calOfficeTab: 'عطل مكتبك',
    calBookTab: 'دفتر التفتيش',
    calBookIntro:
      'كل موعد امتدّ بعطلة أعلنها مكتبك: التاريخ كما هو، والتاريخ لو لم تكن العطلة، ' +
      'والمناسبة التي أخّرته. تسجيل لا حكم.',
    calBookNone: 'لم تمتدّ أي مهلة بعطلة أعلنها مكتبك.',
    calBookColRecord: 'السجل',
    calBookColDueAt: 'الموعد',
    calBookColWithout: 'لولا عطلة المكتب',
    calBookColOccasions: 'ما أخّره',
    calBookExtendedNote: 'المهلة امتدّت بعطلة أعلنها المكتب —',
    calBookWithoutUnknown: 'غير مسجَّل',
    calBookLoadError: 'تعذّر تحميل دفتر التفتيش — حاول مرة أخرى.',
    calOfficeIntro:
      'المناسبات المتحرّكة التي تُحدَّد بإعلان رسمي كل سنة، وإغلاقات مكتبك الخاصة. ' +
      'كل عطلة هنا تمدّ المُهَل المحسوبة بأيام العمل، ويُسجَّل ذلك بجانب كل موعد امتدّ بها.',
    calOfficeNone: 'لا عطل مسجّلة لمكتبك في هذه السنة.',
    calHolidayColFrom: 'من',
    calHolidayColTo: 'إلى',
    calHolidayColOccasion: 'المناسبة',
    calHolidayColDeclaredBy: 'أدخلها',
    calHolidayEndedBadge: 'مُنهاة',
    calHolidayAddButton: 'تسجيل عطلة لمكتبك',
    calHolidayStartsOnLabel: 'من',
    calHolidayEndsOnLabel: 'إلى (اتركها فارغة ليوم واحد)',
    calHolidayNameArLabel: 'المناسبة',
    calHolidayNameArHint:
      'بالعربية. يظهر هذا الاسم بجانب كل موعد امتدّ بهذه العطلة.',
    calHolidayNameEnLabel: 'المناسبة بالإنجليزية (اختياري)',
    calHolidaySubmit: 'سجّل العطلة',
    calHolidayAdded: 'سُجِّلت العطلة.',
    calHolidayEndButton: 'إنهاء',
    calHolidayEndHeading: 'إنهاء عطلة',
    calHolidayEndReasonLabel: 'سبب الإنهاء',
    calHolidayEndReasonHint:
      'لماذا لم تعد هذه عطلة. المُهَل التي حُسِبت قبل الإنهاء تبقى كما هي.',
    calHolidayEndSubmit: 'أنهِ العطلة',
    calHolidayEnded: 'أُنهيت العطلة، والمُهَل المحسوبة قبل ذلك لم تتغيّر.',
    calHolidayYearLabel: 'السنة',
    calHolidayLoadError: 'تعذّر تحميل تقويم العطل — حاول مرة أخرى.',
    calWeekInForceHeading: 'الأسبوع السارية أيامه الآن',
    calWeekRestDaysLabel: 'أيام العطلة الأسبوعية',
    calWeekRestDaysHint:
      'اختر أيام عطلة مكتبك. اترك يوم عمل واحداً على الأقل.',
    calWeekNoRestDays: 'لا يوجد يوم عطلة — المكتب يعمل كل أيام الأسبوع.',
    calWeekWorkingDaysLabel: 'أيام العمل',
    calWeekEffectiveFromLabel: 'يسري من',
    calWeekEffectiveFromHint:
      'اليوم الذي يبدأ فيه احتساب المهل على الأسبوع الجديد. اليوم أو بعده.',
    calWeekReasonLabel: 'السبب (اختياري)',
    calWeekDeclareButton: 'إعلان أسبوع عمل جديد',
    calWeekSubmit: 'أعلن الأسبوع',
    calWeekDeclared: 'سُجِّل الأسبوع الجديد.',
    calWeekChainHeading: 'سجلّ الإعلانات',
    calWeekChainIntro:
      'الإعلان لا يمحو ما قبله. كل مهلة حُسِبت سابقاً تبقى على الأسبوع الذي أنتجها، ' +
      'فيبقى تاريخها قابلاً للتفسير.',
    calWeekColRestDays: 'أيام العطلة',
    calWeekColEffectiveFrom: 'يسري من',
    calWeekColDeclaredBy: 'أعلنه',
    calWeekColDeclaredAt: 'تاريخ الإعلان',
    calWeekColReason: 'السبب',
    calWeekInForceBadge: 'سارٍ الآن',
    calWeekBySystem: 'النظام، عند التحديث',
    /**
     * 🔴 WALK FINDING Q6 — «في تقويم العمل «يسري من 1/1/1970».»
     *
     * The DATE is right and means nothing to a reader. The first link of every chain carries the
     * epoch deliberately: it is «the week every deadline in this database was already computed
     * with», and it has to cover every date that came before this screen existed. ⛔ Moving the
     * stored value would make an older deadline uninterpretable — the one thing the chain exists
     * to prevent.
     *
     * ⟶ So the RENDER says what the value means. 1 January 1970 is how «from the beginning» is
     *   stored; it is not what a reader should be shown.
     */
    calWeekFromTheBeginning: 'منذ البداية، قبل هذه الشاشة',
    calWeekSystemReason:
      'الأسبوع الذي كانت كل مهلة في النظام تُحسَب به قبل هذه الشاشة، مُسجَّلاً كما هو حتى لا يتغيّر أي تاريخ سابق إلى أن يختار مكتبك غيره.',
    calWeekNone: 'لا توجد إعلانات.',
    calWeekLoadError: 'تعذّر تحميل تقويم العمل — حاول مرة أخرى.',
    calDaySunday: 'الأحد',
    calDayMonday: 'الاثنين',
    calDayTuesday: 'الثلاثاء',
    calDayWednesday: 'الأربعاء',
    calDayThursday: 'الخميس',
    calDayFriday: 'الجمعة',
    calDaySaturday: 'السبت',
    slapHolidaysHeading: 'أيام العطل الرسمية',
    slapHolidaysIntro:
      'كل مهلة محسوبة بأيام العمل تُحتسب مقابل هذا التقويم. الأيام المدرجة هنا ' +
      'لا تُحتسب ضمن المدة.',
    slapHolidaysEmptyWarning:
      'التقويم فارغ. كل مهلة محسوبة بأيام العمل تُحسب حالياً كأن الجمعة هي يوم ' +
      'العمل المعطَّل الوحيد في السنة — فتأتي المواعيد أبكر من حقيقتها، ويُسجَّل ' +
      'التجاوز قبل وقوعه، ويُسجَّل الإنجاز الواقع داخل المدة الحقيقية متأخراً. ' +
      'أرقام الالتزام الحالية تُظهر تأخراً أكبر من الواقع — في غير مصلحة الشركة. ' +
      'أدخل الأيام المعتمدة رسمياً.',
    slapHolidayDate: 'التاريخ',
    slapHolidayDateHint: 'تاريخ يوم العطلة.',
    slapHolidayName: 'المناسبة',
    slapHolidayCalendar: 'التقويم',
    slapHolidayAllCalendars: 'كل التقاويم',
    slapHolidayAdd: 'إضافة يوم عطلة',
    slapHolidayAddError: 'تعذّر إضافة يوم العطلة — حاول مرة أخرى.',
    slapHolidayLoadError: 'تعذّر تحميل تقويم العطل — حاول مرة أخرى.',
    slapHolidayCanAct: 'الاطلاع على أيام العطل التي تُحسب المهل مقابلها',
    slapHolidayCannotAct: 'إدخال يوم عطلة',
    slapHolidayLoading: 'جارٍ تحميل التقويم…',
    slapHolidayYear: 'السنة',
    slapHolidayYearOwes: 'ما زالت هذه السنة تنقصها أيام',
    slapHolidayFixedMissing: 'العطل ثابتة التاريخ غير المُدخلة',
    slapHolidayAddFixed: 'أضِف العطل الثابتة لهذه السنة',
    slapHolidayFixedNote:
      'أربع عطل تتكرر في التاريخ نفسه كل سنة: رأس السنة الميلادية (1 كانون الثاني)، عيد العمال (1 أيار)، عيد الاستقلال (25 أيار)، عيد الميلاد المجيد (25 كانون الأول).',
    slapHolidayMovingHeading: 'المناسبات الإسلامية — تُدخل حسب الإعلان الرسمي',
    slapHolidayMovingNote:
      'تواريخ هذه المناسبات تُحدَّد بإعلان رسمي في الأردن وقد تختلف بيوم عن أي تحويل ' +
      'تقويمي، لذلك لا يحسبها النظام. أدخل تاريخ أول يوم من الإعلان، ويتولى النظام ' +
      'باقي الأيام بعدد أيام المناسبة.',
    slapHolidayOccasion: 'المناسبة',
    slapHolidayStartDate: 'تاريخ أول يوم',
    slapHolidayAddOccasion: 'إدخال المناسبة',
    slapHolidayDays: 'أيام',
    slapHolidayYearComplete: 'هذه السنة مكتملة — كل العطل المعروفة مُدخلة.',
    slapHolidayOccasionError: 'تعذّر إدخال المناسبة — حاول مرة أخرى.',
    slapProcess: 'العملية',
    /*
     * 🔴 §3 FINDING 12 — THE TWENTY SLA PROCESS NAMES.
     *
     * Her walk on `/sla-policies`: «عمود العملية بطلع انجليزي مش بالعربي». Measured, the whole
     * first column was English: every `processType` a `snake_case` identifier AND every
     * `policyName` an English sentence beside it.
     *
     * Engineer-written under decision 191 and registered in
     * `docs/arabic-written-by-engineer.md` §١٥. ⚠️ Every NOUN here was checked to ship already —
     * «اعرف عميلك», «طلبات أصحاب البيانات», «الإتلاف», «الحجز القانوني», «التجديد», «الشكاوى»,
     * «الموردون», «تقييم الأثر», «مشاركة البيانات», «العقوبات», «الحوادث», «المطالبات» — so a
     * reader meets the SAME word here as on the screen that owns each subject. ⛔ A second
     * vocabulary for the same twenty things is the defect this set would otherwise create.
     *
     * ⚠️ AND THE ENGLISH HALF IS `SlaPolicy.policyName`'S OWN WORDING, carried over rather than
     * re-phrased: that column already held a readable English sentence per process, so the two
     * languages now say the same thing and the English reader loses nothing.
     */
    slaProcClaimFollowupInsurer: 'متابعة المطالبة عند عدم ردّ شركة التأمين',
    slaProcComplaintResolution: 'معالجة شكوى العميل',
    slaProcConsentWithdrawal: 'تنفيذ سحب الموافقة في السجلّ',
    slaProcDataSharingDecision: 'البتّ في طلب مشاركة البيانات',
    slaProcDisposalBatch: 'تنفيذ دفعة الإتلاف',
    slaProcRfqQuoteResponse: 'ردّ شركة التأمين على طلب السعر',
    slaProcDpiaReview: 'مراجعة تقييم الأثر على حماية البيانات',
    slaProcDsrAccessDeletion: 'طلب صاحب البيانات — الوصول أو الحذف',
    slaProcDsrCorrectionObjection: 'طلب صاحب البيانات — التصحيح أو الاعتراض',
    slaProcIncidentContainment: 'احتواء حادث بالغ الخطورة',
    slaProcIncidentNotification: 'إبلاغ الإدارة العليا بحادث جوهري',
    slaProcKycEdd: 'مراجعة اعرف عميلك — العناية المعزّزة',
    slaProcKycStandard: 'مراجعة اعرف عميلك — العناية المعتادة',
    slaProcLegalHoldReview: 'مراجعة الحاجة إلى الحجز القانوني',
    slaProcQuarterlyAccessReview: 'مراجعة الصلاحيات الربعية',
    slaProcRenewalStart: 'بدء مسار التجديد',
    // MODULE 18 — register §٧١.
    slaProcRenewalIdle: 'تجديد وثيقة لم يحرّكه أحد',
    slaProcLeadErasureOffer: 'عرض محو بيانات عميل محتمل لم يصبح عميلاً',
    slaProcSanctionsMatchReview: 'البتّ في مطابقة قوائم العقوبات',
    slaProcServiceRequest: 'تلبية طلب العميل',
    slaProcTerminationRevocation: 'إلغاء صلاحيات الموظف عند انتهاء الخدمة',
    slaProcVendorAnnualReview: 'المراجعة السنوية للمورّد',
    slaProcVendorRevocation: 'إلغاء وصول المورّد عند انتهاء التعامل',
    /*
     * ⚠️ «المدة» AND NOT «المهلة» — message 73-b row 21, the distinction decision 138 already
     * drew in `legal-value-names.config.ts`: a «مهلة» is the window ONE record has, which the
     * deadline screens show row by row, and what an office SETS here is the duration that window
     * is cut from. The screen is named for the second, so its own column had to agree.
     */
    slapDuration: 'المدة',
    slapSource: 'المصدر',
    slapCalendar: 'التقويم',
    /*
     * MESSAGE 74 ROW 8 — module 2 §٤.٥'s four deadlines, above the office's own durations.
     *
     * ⛔ NO NEW WORD INVENTED: «مُهَل» against «مُدَد» is the distinction message 73 already made
     * on this very screen — «a «مهلة» is one record's own window … what an office SETS is the
     * duration the window is cut from» — and «يضعها مكتبك» is this screen's own subtitle, negated.
     */
    slapStatutoryIntro:
      'مُهَلٌ ينصّ عليها القانون، لا يضعها مكتبك. تُدخَل من شاشة المزوّد مع مادتها، وتظهر هنا للقراءة.',
    slapStatutoryNotEnteredYet: 'لم تُدخَل بعد',
    slapStatus: 'الحالة',
    slapAction: 'إجراء',
    slapNotALegalRequirement: 'ليست إلزاماً قانونياً',
    // Defining a new SLA policy. The REGULATORY wording is the load-bearing part: it must say
    // that the choice claims LEGAL force, because recording an internal target as a legal
    // requirement is the failure `sourceType` exists to prevent.
    slapCreateOpen: 'تعريف سياسة مدة جديدة',
    slapCreateLegend: 'سياسة مدة جديدة',
    slapCreateCode: 'رمز السياسة',
    slapCreateCodeHint:
      'من 3 إلى 64 خانة: أحرف إنجليزية كبيرة وأرقام وشرطات، مثل SLA-DSR-ACCESS. ' +
      'يُقتبس في مستندات الحوكمة، فلا يتغير عند تغيّر المدة.',
    slapCreateName: 'اسم السياسة',
    slapCreateProcess: 'العملية',
    slapCreateWorkflowState: 'حالة سير العمل (اتركها فارغة لتشمل العملية كاملة)',
    slapCreateDescription: 'الوصف',
    slapCreateDuration: 'المدة',
    slapCreateUnit: 'الوحدة',
    slapCreateCalendar: 'التقويم',
    slapCreateSourceType: 'مصدر الإلزام',
    // SLICED from `slaDashRegulatoryTitle` — «هذه المهلة مصدرها نظامي» — which
    // is this same enum member described on the SLA dashboard, so the word is already
    // the product's own for this concept. `statusNoRegulatorySource` uses «نظاميّ» for
    // the absence of one.
    //
    // ONE KEY, NOT AN `ENUM_LABEL` FAMILY, AND THAT IS DELIBERATE. `SlaSourceType` has
    // FIVE members and only this one is hardcoded in a text position; the other four
    // (INTERNAL_POLICY, CONTRACTUAL, OPERATIONAL, OTHER) have no Arabic anywhere and are
    // on the owner's list. A family naming one of five would render the member name for
    // the other four, which is the notification-bell defect this repository has already
    // paid for — so the family is created when her four words arrive, not before.
    /*
     * OWNER DECISION 59 — the two `<select>`s on the new-SLA-policy form rendered their
     * raw stored values, and the sharpest part is that one option in the SOURCE list was
     * ALREADY translated: `slapSourceRegulatory` = «نظامي» sat beside four English ones.
     * One Arabic option and four English in a single list, and the calendar `<select>`
     * immediately beside it was fully translated.
     *
     * EVERY WORD HERE IS A CONTIGUOUS SLICE of a string already shipping — verified by
     * substring check against the dictionary on disk, not by eye. Nine of the ten words
     * decision 59 needed were already in the product; the only one that was not is
     * «تقويمية», and the owner ruled it is not needed.
     *
     * `slapUnitCalendarDays` IS «أيام» WITH NO QUALIFIER, which is her decision: the two
     * options are adjacent in one list — «أيام عمل» then «أيام» — so the contrast carries
     * the distinction, and a word added to mark a difference the list already shows is
     * cost without gain.
     *
     * `slapSourceInternalPolicy` IS «داخلي», NOT a composed «سياسة داخلية». Both halves
     * ship separately, and joining them would have been a composition rather than a
     * slice — but it is not needed: `dataClassInternal` ships «داخلي» as a standalone
     * enum label, and this feature's own `slaDashRegulatoryTitle` already contrasts
     * «نظامي» with «داخلي» in exactly this sense. It also keeps the list a list of
     * ADJECTIVES instead of one noun phrase among four.
     */
    slapUnitMinutes: 'دقائق',
    slapUnitHours: 'ساعات',
    slapUnitBusinessDays: 'أيام عمل',
    slapUnitCalendarDays: 'أيام',
    slapUnitMonths: 'أشهر',
    slapSourceInternalPolicy: 'داخلي',
    slapSourceContractual: 'تعاقدي',
    slapSourceOperational: 'تشغيلي',
    slapSourceOther: 'أخرى',
    slapSourceRegulatory: 'نظامي',
    slapRegulatoryCanAct: 'إنشاء هذه السياسة',
    slapRegulatoryCannotAct: 'تسجيلها كمطلوبة بحكم التنظيم',
    slapCreateRegulatoryWarning:
      'تسجيل السياسة كإلزام قانوني يقتضي تسمية النص الذي يفرضها. المرجع والمستند مطلوبان.',
    slapCreateSourceReference: 'المرجع',
    slapCreateSourceDocument: 'المستند',
    slapCreateSourceSection: 'البند',
    slapCreateBornDraft:
      'تُنشأ السياسة كمسودة. التفعيل قرار منفصل ومسجَّل، فلا تسري المدة قبله.',
    slapCreateSave: 'حفظ السياسة',
    slapCreateCancel: 'إلغاء الإدخال',
    slapCreateFailed: 'تعذر إنشاء السياسة.',
    slap247: 'على مدار الساعة',
    slapCustom: 'مخصّص',
    slapJordanWorkingDays: 'أيام العمل (الأردن)',
    slapSave: 'حفظ',
    slapDeactivate: 'تعطيل',
    slapActivate: 'تفعيل',
    slapReadOnly: 'للاطلاع فقط',
    slapDurationAria: 'المدة لـ {name}',
    shRefusalAct: 'عرض تقرير سلامة الفحص',
    shCouldNotLoadScreeningHealth: 'تعذّر تحميل حالة الفحص — حاول مرة أخرى.',
    shListHealth: 'حالة مزوّد الفحص',
    shListOverview: 'إحصاءات الفحص لآخر 30 يوماً',
    /*
     * OWNER ANSWER 2 — the two capability words, hers verbatim.
     *
     * «الأشخاص السياسيون (PEP)» is the NOMINATIVE, which is what a column label takes. The
     * Arabic already on this screen reads «فحص الأشخاص السياسيين (PEP)» — genitive, inside a
     * sentence — and agreeing that run back to the nominative is morphology rather than a
     * slice. That difference is why this was her decision; do not "harmonise" the two.
     */
    shCapSanctions: 'العقوبات',
    shCapPep: 'الأشخاص السياسيون (PEP)',
    /*
     * AND THE OTHER SEVEN, also hers. `PROVIDER_CAPABILITY_LABEL_KEY` is TOTAL with no `null`
     * left, so the screen's fall-through to the raw token is DELETED rather than left
     * unreachable — the same treatment `AR_AGEING_BUCKET_FALLBACK` got.
     *
     * «التغطية الإعلامية السلبية» WAS DECIDED TWICE. She rejected «الأخبار السلبية» as not clear
     * enough to a clerk and chose this, which is the AML term. The rejected one is the one a
     * later reader would guess, which is why it is written down here and in the register.
     */
    shCapWatchlist: 'قوائم المراقبة',
    shCapAdverseMedia: 'التغطية الإعلامية السلبية',
    shCapIndividual: 'فحص الأفراد',
    shCapEntity: 'فحص الكيانات',
    shCapBatch: 'الفحص بالدفعات',
    shCapOngoingMonitoring: 'المراقبة المستمرة',
    shCapWebhooks: 'إشعارات فورية',
    /*
     * THE TWENTY-SEVEN CAPABILITY NOTES — the sentence under each capability name, which until
     * this batch was English prose the api sent and this screen rendered verbatim. An Arabic
     * compliance officer read an English token with an English sentence under it, on the screen
     * whose job is to say whether customers are actually being screened.
     *
     * `hardcoded-ui-english.py` reported 0 and was right to: it reads the WEB tree and these
     * strings did not exist here. That is the structural class the thirteen risk-questionnaire
     * prompts already recorded by name, met for the SECOND time.
     *
     * The api now names a `CapabilityNoteKey` and the web resolves it, so the FOUR keys that
     * interpolate carry their parameter rather than their sentence. Every value below is the
     * owner's own Arabic except `shNoteBuiltInSanctionsSynced`, which her table did not have
     * because the built-in SANCTIONS row is a TERNARY and she was given its false branch — it is
     * a contiguous run of `wsIntro` on `/watchlist-sync`, asserted as a substring rather than
     * asked for.
     */
    shNoteBuiltInSanctionsSynced: 'تُزامَن قائمتان عامّتان مجانيتان للعقوبات (OFAC SDN وقائمة الأمم المتحدة الموحّدة) محلياً.',
    shNoteBuiltInCacheEmpty: 'مهيّأ، لكن القوائم المحفوظة داخلياً فارغة — لم تكتمل أي مزامنة بعد.',
    shNoteBuiltInNoPepData: 'لا تتوفّر لدى هذا المزوّد أي بيانات عن الأشخاص السياسيين. فحصهم يحتاج مزوّداً تجارياً، أو محرّكاً مركَّباً لدى المكتب تتضمّن بياناته هذه الفئة.',
    shNoteBuiltInSanctionsOnly: 'تُزامَن قوائم العقوبات فقط.',
    shNoteBuiltInAdverseMediaUnavailable: 'غير متوفّرة.',
    shNoteBuiltInIndividualNames: 'تُطابَق أسماء الأشخاص.',
    shNoteBuiltInEntityLegalNames: 'تُطابَق الأسماء القانونية للشركات.',
    shNoteBuiltInBatchLocal: 'يجري الفحص داخلياً على دفعات، ولا يوجد حدّ خارجي لعدد الطلبات.',
    shNoteBuiltInMonitoringSchedule: 'إعادة فحص كل أربع ساعات، وإعادة فحص فور تحديث القوائم.',
    shNoteBuiltInWebhooksNotApplicable: 'لا تنطبق على قوائم محفوظة داخل النظام.',
    shNoteCommercialContractCoverage: 'التغطية الفعلية تعتمد على المنتج المتعاقَد عليه — راجع اتفاقية المزوّد قبل الاعتماد عليها.',
    shNoteCommercialIndividual: 'فحص أفراد.',
    shNoteCommercialEntity: 'فحص كيانات.',
    shNoteCommercialBatchFanOut: 'تُرسَل الأسماء واحداً تلو الآخر؛ يُستبدَل ذلك بواجهة دفعات لدى المزوّد إن توفّرت.',
    shNoteCommercialMonitoringEnrolment: 'تتطلّب اشتراك مراقبة لدى المزوّد، وهو قرار تعاقدي — لا يُفعَّل من النظام وحده.',
    shNoteCommercialWebhooksNotConfigured: 'تتطلّب عنوان استقبال مُوثَّقاً ومفتاحاً مشتركاً؛ غير مُهيّأة.',
    shNoteOnPremiseDataset: 'مجموعة البيانات «{name}».',
    shNoteOnPremisePepVerify: 'حسب ما إذا كانت مجموعة البيانات «{name}» تتضمّن بيانات الأشخاص السياسيين — راجع قائمة بيانات المحرّك قبل الاعتماد عليها.',
    shNoteOnPremisePepSanctionsOnly: 'مجموعة البيانات «{name}» مقتصرة على العقوبات؛ لا تُفحَص بيانات الأشخاص السياسيين.',
    shNoteOnPremiseAdverseMediaUnavailable: 'لا يوفّرها هذا المحرّك.',
    shNoteOnPremisePersonSchema: 'وفق نموذج بيانات الأشخاص.',
    shNoteOnPremiseOrganizationSchema: 'وفق نموذج بيانات المنشآت.',
    shNoteOnPremiseBatchFanOut: 'تُرسَل الأسماء واحداً تلو الآخر مراعاةً لطاقة المحرّك.',
    shNoteOnPremiseMonitoringScheduler: 'عبر مجدوِل إعادة الفحص، لا عبر إشعار من المزوّد.',
    shNoteOnPremiseWebhooksUnsupported: 'المحرّك لا يرسل إشعارات.',
    shNoteNotConfigured: 'غير مُهيّأ.',
    shNoteNotConfiguredMissing: 'غير مُهيّأ — ناقص: {list}.',
    shScreeningHealth: 'حالة فحص العقوبات',
    /*
     * 🔴 OWNER DECISION 214, ANSWER 18 — THE PROVIDER'S STATE, IN HER OWN SENTENCES.
     *
     * The api composed ten ENGLISH sentences in `detail` and this screen printed them verbatim:
     * «Sanctions cache refreshed 0h ago. Covers SANCTIONS only», read off the live screen by the
     * act. ⛔ Her ruling is «the server sends facts and the screen writes the sentence», and these
     * are the sentences; the facts arrive as `healthFacts`.
     *
     * ⚠️ THE SIXTH IS A CLAUSE, NOT A STATE — it is appended to any of the five.
     */
    shHealthFresh: 'آخر تحديث للقائمة قبل {n} ساعة.',
    shHealthStale:
      'القائمة قديمة: آخر تحديث قبل {n} ساعة، والحد {m} ساعة.',
    shHealthNeverRefreshed: 'لم تُحدَّث القائمة بعد.',
    shHealthNotConfigured: 'المزوّد غير مُعدّ.',
    shHealthUnreachable: 'تعذّر الاتصال بالمزوّد.',
    shHealthSanctionsOnly: 'تشمل قوائم العقوبات فقط.',
    /*
     * ⚠️ AND THE ONE HER FIVE DO NOT COVER, written in the same style and listed in the report,
     * which is what her own instruction asks for: a reachable on-premise engine answers with a
     * dataset NAME and nothing about when it was built, so «قبل {n} ساعة» cannot be written
     * from what it sends and a zero there would read as «refreshed this hour».
     */
    shHealthReachableNoDate:
      'المزوّد متصل، ولا يذكر متى حُدّثت القائمة.',
    shWhichProviderActuallyPerformsScreening:
      'يوضّح هذا الجدول أي مزوّد يُجري الفحص فعلياً، وما إذا كانت بياناته حديثة، وما الذي يغطيه. «غير مُهيّأ» أو «غير متاح» تعني أنّ الفحص لم يجرِ — وهي ليست نتيجة سلبية.',
    shLoading: 'جارٍ التحميل…',
    shProvider: 'المزوّد',
    shStatus: 'الحالة',
    shState: 'الحالة التفصيلية',
    shType: 'النوع',
    shAuthentication: 'المصادقة',
    shAccepted: 'مقبولة',
    shRejected: 'مرفوضة',
    shNotApplicable: 'لا تنطبق',
    shName: 'الاسم',
    shCapabilities: 'القدرات والتغطية',
    shSupportedMeansTheAdapterImplements:
      '«مدعوم» يعني أنّ المحوّل ينفّذها، و«مهيّأ» يعني أنّ هذا النشر وفّر ما تحتاجه، و«فعّال» يعني أنّها تعمل الآن. الخلط بين الثلاثة هو ما يجعل نظاماً يدّعي تغطية لا يملكها.',
    shCapability: 'القدرة',
    shSupported: 'مدعوم',
    shConfigured: 'مهيّأ',
    shOperational: 'فعّال',
    shPepScreeningIsNotOperational:
      'فحص الأشخاص السياسيين (PEP) غير فعّال. لا يجوز اعتبار أي عميل «خالياً» من هذه الناحية.',
    shDataset: 'البيانات',
    shVersion: 'الإصدار',
    shLastUpdated: 'آخر تحديث',
    shCheckedAt: 'وقت الفحص',
    shMatchingRules: 'قواعد المطابقة',
    shTheseThresholdsAreConfigurableAnd:
      'هذه العتبات قابلة للتهيئة وتمثّل قرار مخاطر يخصّ الشركة — وليست قاعدة تنظيمية.',
    shHigh: 'مرتفع',
    shReview: 'مراجعة',
    shDiscardBelow: 'تجاهل دون',
    shSendIdentifiersToProvider: 'إرسال أرقام الهوية للمزوّد',
    shYes: 'نعم',
    shNo: 'لا',
    shAHealthCheckAnswersWhether:
      'فحص الاتصال يجيب: هل المزوّد متاح الآن؟ هذه الأرقام تجيب: كم عميلاً تم فحصه فعلاً؟',
    shNoScreeningAttemptsRecordedIn: 'لا توجد عمليات فحص مسجّلة في هذه الفترة.',
    shTotal: 'الإجمالي',
    shDidNotProduceAUsable: 'لم تُنتج نتيجة قابلة للاستخدام',
    shTheseCustomersWereNotScreened:
      'لم يتم فحص هؤلاء العملاء — ولم يُعتبروا خالين من المطابقة. راجع الأسباب أدناه.',
    shMostRecentFailures: 'أحدث الإخفاقات',
    shOutcome: 'النتيجة',
    shProvider2: 'المزوّد',
    shReason: 'السبب',
    shHoldsAndCaseWorkload: 'الملفات الموقوفة وقائمة العمل',
    shDecidableFilesCurrentlyHeld: 'ملفات قابلة للقرار موقوفة حالياً',
    shPendingMatches: 'مطابقات قيد الانتظار',
    shCaseState: 'حالة الحالة',
    shCount: 'العدد',
    shNoOpenCases: 'لا توجد حالات مفتوحة.',
    shSanctionsListGenerations: 'إصدارات قوائم العقوبات',
    shAScreeningReadsOnlyThe:
      'يقرأ الفحص الإصدار المنشور فقط. الإصدار قيد التنزيل غير مرئي إطلاقاً.',
    shNoGenerationExistsNoSync:
      'لا يوجد أي إصدار — لم تكتمل أي مزامنة بعد، ولا يمكن اعتبار أي عميل خالياً من المطابقة.',
    shSource: 'المصدر',
    shStatus2: 'الحالة',
    shRecords: 'السجلات',
    shAdded: 'جديدة',
    shRolledBack: 'تراجع: ',
    shRecurringWork: 'المهام الدورية',
    shRecurringReScreen: 'إعادة الفحص الدورية',
    shUnknown: 'غير معروف',
    shListSync: 'مزامنة القوائم',
    shUnknown2: 'غير معروف',
    shLastSuccessfulSync: 'آخر مزامنة ناجحة',
    shNever: 'لا يوجد',
    shSyncHistory: 'سجل المزامنة',
    /*
     * WHAT HAPPENED, SAID BY THE SCREEN. Five places on `/screening-health` and one on
     * `/watchlist-sync` printed the api's own English («The local sanctions cache is empty …»,
     * «fetch failed»); decision 214 answer 18 is that the server sends facts and the screen
     * writes the sentence. The technical text stays on the cell's `title` for support.
     */
    shFailNameNotComparable: 'لا يحتوي الاسم حروفاً يمكن مقارنتها. صحّح الاسم ثم أعد الفحص.',
    shFailProvider: 'لم يُكمل المزوّد الفحص. أعد المحاولة، وإن تكرّر ذلك فأبلغ مسؤول النظام.',
    shSyncDidNotFinish: 'لم تكتمل المزامنة، ولم تتغيّر القائمة المعتمدة في الفحص.',
    shSyncAlreadyRunning: 'تجري مزامنة هذه القائمة الآن.',
    shGenerationRefused: 'رُفضت هذه النسخة لأن عدد سجلاتها أقل من المتوقع، ولم تُستعمل في الفحص.',
    shThresholdsInvalid: 'حدود المطابقة المضبوطة غير مرتّبة، فاستُعملت الحدود الافتراضية. أبلغ مسؤول النظام.',
    shHoldSettingsInvalid: 'في إعدادات حجز الملفات قيمة غير صالحة ولم تُستعمل. أبلغ مسؤول النظام.',
    shNoSyncHasRunYet: 'لم تُشغَّل أي مزامنة بعد.',
    shSource2: 'المصدر',
    shStatus3: 'الحالة',
    shRecords2: 'السجلات',
  },
  EN: {
    smLoading: 'Loading…',
    slapLoading: 'Loading…',
    smRefusalAct: 'view the sanctions review queue',
    smCouldNotLoadTheMatch: 'Could not load the match queue — try again.',
    smRecordingThatDecisionFailedTry: 'Recording that decision failed — try again.',
    smSanctionsMatchReview: 'Sanctions match review',
    smNamesAreCheckedAgainstThe:
      'Names are checked against the synced OFAC and UN sanctions lists using fuzzy matching, which covers romanisation variants (Mohammed / Muhammad) and Jordan’s four-part naming convention against shorter list entries. A match here is a QUESTION, not a verdict — nothing is blocked automatically; the decision is a Compliance Officer’s.',
    smThirdListToo:
      'The third list is the Jordanian national list, as the office imported it.',
    smTheLocalSanctionsListIs:
      'The local sanctions list is EMPTY — the sync has never run. No customer has actually been screened, and an empty queue here does NOT mean there are no matches. Run the sync from the “Watchlist sync” screen.',
    smNothingAwaitingReview: 'Nothing awaiting review.',
    smNoRecords: 'No records.',
    smCustomer: 'Customer',
    smMatchedName: 'Matched name',
    smListEntry: 'List entry',
    smType: 'Type',
    smDetected: 'Detected',
    smDecision: 'Decision',
    smReview: 'Review',
    smEdd: 'EDD',
    smViewCustomerRfqs: 'RFQs for this customer',
    smNoLongerOnTheSource: 'No longer on the source list — decision stands',
    smReasonForTheDecisionMin: 'Reason for the decision (min. 10 characters)',
    smClearFalsePositive: 'Clear (false positive)',
    smConfirmMatch: 'Confirm match',
    smCaseColumn: 'Case',
    smCaseOpen: 'Open — nobody assigned',
    smCaseAssigned: 'Assigned',
    smCaseUnderReview: 'Under review',
    smCaseEscalated: 'Escalated',
    smCaseClosed: 'Closed',
    smCaseAssignee: 'Reviewer',
    smCaseUnknownReviewer:
      'Assigned to somebody who is no longer an eligible reviewer — re-assign it',
    smCaseReviewerLabel: 'Choose a reviewer',
    smCaseAssign: 'Assign',
    smCaseReassign: 'Re-assign',
    smCaseStartReview: 'Start review',
    smCaseEscalate: 'Escalate',
    smCaseEscalateReason: 'Reason for escalating (min. 10 characters)',
    smCaseNotes: 'Working notes',
    smCaseAddNote: 'Add note',
    smCaseNotePlaceholder:
      'What you checked, against which identifiers, and what it showed. This is ' +
      'the record the regulator asks for: "the entity must keep the verification ' +
      'mechanism and actions taken regarding the case in internal records."',
    smCaseShowNotes: 'Show notes',
    smCaseHideNotes: 'Hide notes',
    smCaseNoNotes: 'No notes yet.',
    smCaseDecideAfterReview:
      'Assign the case and start the review before recording a decision — a decision on a case nobody picked up is not a review.',
    smCaseActionFailed: 'That case action failed — try again.',
    smCaseNoReviewers:
      'No active user other than you holds sanctions.screen, so there is nobody to assign to.',
    smComplianceOfficerOnly: 'Compliance Officer only',
    smClearanceYoursRecorded:
      'Your view that this is a false positive is recorded, with your reason. A second holder ' +
      'of the permission records it and the case closes.',
    smClearanceProposedByColleague:
      'A colleague recorded this as a false positive. Read their reason; if you agree, record ' +
      'it yourself and the case closes.',
    smClearanceWaitingForASecondPerson:
      'Waiting for a second person. Whoever recorded a false positive cannot be the one who ' +
      'confirms it, because your office separates duties.',
    smClearanceProposalBasis: 'Their reason',
    smClearanceWithdrawMine: 'Withdraw what I recorded',
    smReviewReasonAria: 'Review reason for {name}',
    slapRefusalAct: 'view the service level policies',
    slapCouldNotLoadSlaPolicies: 'Could not load SLA policies — try again.',
    slapThatActionFailedTryAgain: 'That action failed — try again.',
    slapSlaPolicies: 'Service durations your office sets',
    slapDefaultsNotice:
      'These durations are default values set by the system. You can change them to suit your office’s work, or leave them as they are if they fit.',
    slapEveryDeadlineInTheSystem:
      "Every deadline in the system is configured here, with no code change. This table also states what each deadline RESTS ON and who may change it: a deadline a legal article states is read-only and shows the article; everything else is an internal standard your office sets and changes.",
    slapDurationLocked: 'Stated by an article — read-only',
    slapDurationOffice: "An internal standard — your office's to change",
    slapNoPolicies: 'No policies.',
    calWeekHeading: 'Working calendar',
    calScreenIntro:
      "Your office's working days, and the holidays that deadlines counted in working days skip.",
    calWeekIntro:
      "Your office's weekly rest days. Every deadline counted in working days skips them.",
    calWeekTab: 'Working week',
    calOfficialTab: 'Official holidays',
    calOfficialIntro:
      'Fixed-date holidays, entered once for every office. They are not edited here.',
    calOfficialNone: 'No official holidays recorded for this year.',
    calOfficeTab: 'Your office holidays',
    calBookTab: 'Inspection book',
    calBookIntro:
      'Every deadline extended by a holiday your office declared: the date as it ' +
      'stands, the date it would have been, and the occasion that moved it. A record, ' +
      'not a judgement.',
    calBookNone: 'No deadline has been extended by a holiday your office declared.',
    calBookColRecord: 'Record',
    calBookColDueAt: 'Due',
    calBookColWithout: 'Without the office holiday',
    calBookColOccasions: 'What moved it',
    calBookExtendedNote: 'The deadline was extended by a holiday the office declared —',
    calBookWithoutUnknown: 'Not recorded',
    calBookLoadError: 'Could not load the inspection book — try again.',
    calOfficeIntro:
      'The moving occasions set by official announcement each year, and your own ' +
      'closures. Every holiday here extends deadlines counted in working days, and that ' +
      'is recorded beside each date it moved.',
    calOfficeNone: 'No holidays recorded for your office this year.',
    calHolidayColFrom: 'From',
    calHolidayColTo: 'To',
    calHolidayColOccasion: 'Occasion',
    calHolidayColDeclaredBy: 'Entered by',
    calHolidayEndedBadge: 'Ended',
    calHolidayAddButton: 'Record an office holiday',
    calHolidayStartsOnLabel: 'From',
    calHolidayEndsOnLabel: 'To (leave empty for a single day)',
    calHolidayNameArLabel: 'Occasion',
    calHolidayNameArHint:
      'In Arabic. This name is shown beside every deadline extended by this holiday.',
    calHolidayNameEnLabel: 'Occasion in English (optional)',
    calHolidaySubmit: 'Record the holiday',
    calHolidayAdded: 'The holiday is recorded.',
    calHolidayEndButton: 'End',
    calHolidayEndHeading: 'End a holiday',
    calHolidayEndReasonLabel: 'Why it is ending',
    calHolidayEndReasonHint:
      'Why this is no longer a holiday. Deadlines counted before it ends keep their dates.',
    calHolidayEndSubmit: 'End the holiday',
    calHolidayEnded:
      'The holiday is ended, and deadlines counted before that have not moved.',
    calHolidayYearLabel: 'Year',
    calHolidayLoadError: 'Could not load the holiday calendar — try again.',
    calWeekInForceHeading: 'The week in force now',
    calWeekRestDaysLabel: 'Weekly rest days',
    calWeekRestDaysHint:
      "Choose your office's rest days. Leave at least one working day.",
    calWeekNoRestDays: 'No rest day — the office works every day of the week.',
    calWeekWorkingDaysLabel: 'Working days',
    calWeekEffectiveFromLabel: 'Effective from',
    calWeekEffectiveFromHint:
      'The day deadlines start being counted on the new week. Today or later.',
    calWeekReasonLabel: 'Reason (optional)',
    calWeekDeclareButton: 'Declare a new working week',
    calWeekSubmit: 'Declare the week',
    calWeekDeclared: 'The new week is recorded.',
    calWeekChainHeading: 'Declaration history',
    calWeekChainIntro:
      'A declaration never erases the one before it. Every deadline already counted keeps the ' +
      'week that produced it, so its date can still be explained.',
    calWeekColRestDays: 'Rest days',
    calWeekColEffectiveFrom: 'Effective from',
    calWeekColDeclaredBy: 'Declared by',
    calWeekColDeclaredAt: 'Declared on',
    calWeekColReason: 'Reason',
    calWeekInForceBadge: 'In force now',
    calWeekBySystem: 'The system, at migration',
    /** Walk finding Q6 — what the epoch MEANS. See the Arabic for why the stored value stays. */
    calWeekFromTheBeginning: 'From the beginning, before this screen',
    calWeekSystemReason:
      'The week every deadline in the system was counted on before this screen existed, recorded as it was so that no past date moves until your office chooses otherwise.',
    calWeekNone: 'No declarations.',
    calWeekLoadError: 'Could not load the working calendar — try again.',
    calDaySunday: 'Sunday',
    calDayMonday: 'Monday',
    calDayTuesday: 'Tuesday',
    calDayWednesday: 'Wednesday',
    calDayThursday: 'Thursday',
    calDayFriday: 'Friday',
    calDaySaturday: 'Saturday',
    slapHolidaysHeading: 'Non-working days',
    slapHolidaysIntro:
      'Every deadline measured in business days is counted against this calendar. ' +
      'A day listed here does not consume any of the allowance.',
    slapHolidaysEmptyWarning:
      'The calendar is EMPTY. Every business-day deadline is currently computed as ' +
      'though Fridays were the only non-working days of the year, so deadlines land ' +
      'earlier than they really fall, a breach is reported before it happens, and ' +
      'work finished inside the true window is recorded late. The compliance figures ' +
      'currently overstate lateness — against this brokerage. Enter the officially ' +
      'observed days.',
    slapHolidayDate: 'Date',
    slapHolidayDateHint: 'The date of the holiday.',
    slapHolidayName: 'Occasion',
    slapHolidayCalendar: 'Calendar',
    slapHolidayAllCalendars: 'All calendars',
    slapHolidayAdd: 'Add non-working day',
    slapHolidayAddError: 'Could not add that day — try again.',
    slapHolidayLoadError: 'Could not load the calendar — try again.',
    slapHolidayCanAct: 'see the non-working days a deadline is counted against',
    slapHolidayCannotAct: 'enter one',
    slapHolidayLoading: 'Loading the calendar…',
    slapHolidayYear: 'Year',
    slapHolidayYearOwes: 'This year is still missing days',
    slapHolidayFixedMissing: 'Fixed-date holidays not yet entered',
    slapHolidayAddFixed: 'Add the fixed holidays for this year',
    slapHolidayFixedNote:
      'Four holidays fall on the same date every year: New Year\'s Day (1 Jan), Labour ' +
      'Day (1 May), Independence Day (25 May), Christmas (25 Dec).',
    slapHolidayMovingHeading: 'Islamic occasions — entered from the official announcement',
    slapHolidayMovingNote:
      'These dates are set by official announcement in Jordan and can differ by a day ' +
      'from any calendar conversion, so the system does not compute them. Enter the ' +
      'first day from the announcement and the system fills the rest, using the number ' +
      'of days the occasion runs.',
    slapHolidayOccasion: 'Occasion',
    slapHolidayStartDate: 'First day',
    slapHolidayAddOccasion: 'Enter the occasion',
    slapHolidayDays: 'days',
    slapHolidayYearComplete: 'This year is complete — every known holiday is entered.',
    slapHolidayOccasionError: 'Could not enter that occasion — try again.',
    slapProcess: 'Process',
    /* §3 finding 12 — `SlaPolicy.policyName`'s own English wording, carried over so the two
     * languages say the same thing. See the Arabic block above for why the set exists. */
    slaProcClaimFollowupInsurer: 'Claim follow-up (insurer non-response)',
    slaProcComplaintResolution: 'Customer complaint resolution',
    slaProcConsentWithdrawal: 'Consent withdrawal reflected in register',
    slaProcDataSharingDecision: 'Data sharing decision',
    slaProcDisposalBatch: 'Disposal batch execution',
    slaProcRfqQuoteResponse: "The insurer's response to a quote request",
    slaProcDpiaReview: 'DPIA screening review',
    slaProcDsrAccessDeletion: 'Data subject request — access or deletion',
    slaProcDsrCorrectionObjection: 'Data subject request — correction or objection',
    slaProcIncidentContainment: 'Incident containment (critical severity)',
    slaProcIncidentNotification: 'Material incident — Senior Management notification',
    slaProcKycEdd: 'KYC compliance review (enhanced due diligence)',
    slaProcKycStandard: 'KYC compliance review (standard)',
    slaProcLegalHoldReview: 'Legal Hold necessity review',
    slaProcQuarterlyAccessReview: 'Quarterly access review',
    slaProcRenewalStart: 'Renewal workflow start',
    slaProcRenewalIdle: 'A policy renewal nobody moved',
    slaProcLeadErasureOffer: 'Offering to erase a lead who never became a customer',
    slaProcSanctionsMatchReview: 'Sanctions match review (Compliance adjudication)',
    slaProcServiceRequest: 'Customer service request fulfilment',
    slaProcTerminationRevocation: 'Termination access revocation',
    slaProcVendorAnnualReview: 'Vendor annual review (Medium/High tier)',
    slaProcVendorRevocation: 'Vendor access revocation on termination',
    slapDuration: 'Duration',
    slapSource: 'Source',
    slapCalendar: 'Calendar',
    slapStatutoryIntro:
      'Deadlines the law states, not ones your office sets. They are entered on the provider screen with their article and shown here read-only.',
    slapStatutoryNotEnteredYet: 'Not entered yet',
    slapStatus: 'Status',
    slapAction: 'Action',
    slapNotALegalRequirement: 'Not a legal requirement',
    // Defining a new SLA policy.
    slapCreateOpen: 'Define a new SLA policy',
    slapCreateLegend: 'New SLA policy',
    slapCreateCode: 'Policy code',
    slapCreateCodeHint:
      '3 to 64 characters of upper-case letters, digits and hyphens, e.g. SLA-DSR-ACCESS. ' +
      'It is quoted in governance documents, so it does not change when the duration does.',
    slapCreateName: 'Policy name',
    slapCreateProcess: 'Process',
    slapCreateWorkflowState: 'Workflow state (leave empty for the whole process)',
    slapCreateDescription: 'Description',
    slapCreateDuration: 'Duration',
    slapCreateUnit: 'Unit',
    slapCreateCalendar: 'Calendar',
    slapCreateSourceType: 'Where this SLA comes from',
    // The Arabic half of this key carries the derivation and the reason there is no
    // `ENUM_LABEL.SlaSourceType` family yet. Read it before adding one.
    slapUnitMinutes: 'Minutes',
    slapUnitHours: 'Hours',
    slapUnitBusinessDays: 'Business days',
    slapUnitCalendarDays: 'Calendar days',
    slapUnitMonths: 'Months',
    slapSourceInternalPolicy: 'Internal policy',
    slapSourceContractual: 'Contractual',
    slapSourceOperational: 'Operational',
    slapSourceOther: 'Other',
    slapSourceRegulatory: 'Regulatory',
    slapRegulatoryCanAct: 'create this policy',
    slapRegulatoryCannotAct: 'record it as required by regulation',
    slapCreateRegulatoryWarning:
      'Recording this as a legal requirement means naming the instrument that imposes it. The reference and the document are both required.',
    slapCreateSourceReference: 'Reference',
    slapCreateSourceDocument: 'Document',
    slapCreateSourceSection: 'Section',
    slapCreateBornDraft:
      'A new policy is created as a DRAFT. Activation is its own recorded decision, so the duration does not apply until then.',
    slapCreateSave: 'Save the policy',
    slapCreateCancel: 'Cancel',
    slapCreateFailed: 'Could not create the policy.',
    slap247: '24/7',
    slapCustom: 'Custom',
    slapJordanWorkingDays: 'Jordan working days',
    slapSave: 'Save',
    slapDeactivate: 'Deactivate',
    slapActivate: 'Activate',
    slapReadOnly: 'Read only',
    slapDurationAria: 'Duration for {name}',
    shRefusalAct: 'view the screening health report',
    shCouldNotLoadScreeningHealth: 'Could not load screening health — try again.',
    shListHealth: 'the screening provider status',
    shListOverview: 'the last 30 days of screening figures',
    shCapSanctions: 'Sanctions',
    shCapPep: 'Politically exposed persons (PEP)',
    shCapWatchlist: 'Watchlists',
    shCapAdverseMedia: 'Adverse media',
    shCapIndividual: 'Individual screening',
    shCapEntity: 'Entity screening',
    shCapBatch: 'Batch screening',
    shCapOngoingMonitoring: 'Ongoing monitoring',
    shCapWebhooks: 'Webhooks',
    /*
     * THE TWENTY-SEVEN CAPABILITY NOTES — the sentence under each capability name, which until
     * this batch was English prose the api sent and this screen rendered verbatim. An Arabic
     * compliance officer read an English token with an English sentence under it, on the screen
     * whose job is to say whether customers are actually being screened.
     *
     * `hardcoded-ui-english.py` reported 0 and was right to: it reads the WEB tree and these
     * strings did not exist here. That is the structural class the thirteen risk-questionnaire
     * prompts already recorded by name, met for the SECOND time.
     *
     * The api now names a `CapabilityNoteKey` and the web resolves it, so the FOUR keys that
     * interpolate carry their parameter rather than their sentence.
     *
     * EVERY ENGLISH VALUE BELOW IS THE API'S OWN FORMER STRING, verbatim — asserted against
     * `git show HEAD` by the edit that moved them. What changed is WHERE the sentence lives, not
     * what it says, so no English was written on this path.
     */
    shNoteBuiltInSanctionsSynced: 'OFAC SDN + UN Consolidated, synced locally.',
    shNoteBuiltInCacheEmpty: 'Configured, but the local cache is empty — the sync has never completed.',
    shNoteBuiltInNoPepData: 'This provider has NO PEP data. PEP screening requires a commercial provider or an on-premise dataset that includes PEP data.',
    shNoteBuiltInSanctionsOnly: 'Only sanctions lists are synced.',
    shNoteBuiltInAdverseMediaUnavailable: 'Not available.',
    shNoteBuiltInIndividualNames: 'Names are matched.',
    shNoteBuiltInEntityLegalNames: 'Legal names are matched.',
    shNoteBuiltInBatchLocal: 'Batched locally; no external rate limit applies.',
    shNoteBuiltInMonitoringSchedule: 'The 4-hourly re-screening batch plus re-screening on list update.',
    shNoteBuiltInWebhooksNotApplicable: 'Not applicable to a local cache.',
    shNoteCommercialContractCoverage: 'Actual coverage depends on the contracted product — verify against the provider agreement before relying on it.',
    shNoteCommercialIndividual: 'Individual screening.',
    shNoteCommercialEntity: 'Entity screening.',
    shNoteCommercialBatchFanOut: 'Sequential fan-out; switch to a native batch endpoint if the provider has one.',
    shNoteCommercialMonitoringEnrolment: 'Requires provider-side monitoring enrolment, which is a contract decision — not enabled by this adapter alone.',
    shNoteCommercialWebhooksNotConfigured: 'Requires a verified callback endpoint and a shared secret; not configured.',
    shNoteOnPremiseDataset: 'Dataset "{name}".',
    shNoteOnPremisePepVerify: 'Depends on whether dataset "{name}" actually ingested PEP collections — verify against the engine dataset listing before relying on it.',
    shNoteOnPremisePepSanctionsOnly: 'Dataset "{name}" is scoped to sanctions; no PEP data is searched.',
    shNoteOnPremiseAdverseMediaUnavailable: 'Not provided by this engine.',
    shNoteOnPremisePersonSchema: 'Person schema.',
    shNoteOnPremiseOrganizationSchema: 'Organization schema.',
    shNoteOnPremiseBatchFanOut: 'Fanned out sequentially to respect the engine.',
    shNoteOnPremiseMonitoringScheduler: 'Via the re-screening scheduler, not a provider push.',
    shNoteOnPremiseWebhooksUnsupported: 'The engine does not push events.',
    shNoteNotConfigured: 'Not configured.',
    shNoteNotConfiguredMissing: 'Not configured — missing {list}.',
    shScreeningHealth: 'Screening health',
    shHealthFresh: 'The list was last refreshed {n} hour(s) ago.',
    shHealthStale:
      'The list is out of date: last refreshed {n} hour(s) ago, and the limit is {m} hour(s).',
    shHealthNeverRefreshed: 'The list has not been refreshed yet.',
    shHealthNotConfigured: 'The provider is not configured.',
    shHealthUnreachable: 'The provider could not be reached.',
    shHealthSanctionsOnly: 'It covers sanctions lists only.',
    shHealthReachableNoDate:
      'The provider is reachable and does not say when the list was refreshed.',
    shWhichProviderActuallyPerformsScreening:
      'Which provider actually performs screening, whether its data is current, and what it covers. NOT_CONFIGURED or UNAVAILABLE means screening did not happen — it is not a negative result.',
    shLoading: 'Loading…',
    shProvider: 'Provider',
    shStatus: 'Status',
    shState: 'State',
    shType: 'Type',
    shAuthentication: 'Authentication',
    shAccepted: 'Accepted',
    shRejected: 'Rejected',
    shNotApplicable: 'Not applicable',
    shName: 'Name',
    shCapabilities: 'Capabilities',
    shSupportedMeansTheAdapterImplements:
      '“Supported” means the adapter implements it; “Configured” means this deployment supplied what it needs; “Operational” means it works right now. Conflating the three is how a system claims coverage it does not have.',
    shCapability: 'Capability',
    shSupported: 'Supported',
    shConfigured: 'Configured',
    shOperational: 'Operational',
    shPepScreeningIsNotOperational:
      'PEP screening is NOT operational. No customer may be represented as clear of PEP status.',
    shDataset: 'Dataset',
    shVersion: 'Version',
    shLastUpdated: 'Last updated',
    shCheckedAt: 'Checked at',
    shMatchingRules: 'Matching rules',
    shTheseThresholdsAreConfigurableAnd:
      'These thresholds are configurable and represent the broker’s own risk appetite. They are not a regulatory rule.',
    shHigh: 'High',
    shReview: 'Review',
    shDiscardBelow: 'Ignore below',
    shSendIdentifiersToProvider: 'Send identifiers to provider',
    shYes: 'Yes',
    shNo: 'No',
    shAHealthCheckAnswersWhether:
      'A health check answers whether the provider is reachable. These numbers answer how many customers were actually screened.',
    shNoScreeningAttemptsRecordedIn: 'No screening attempts recorded in this window.',
    shTotal: 'Total',
    shDidNotProduceAUsable: 'Did not produce a usable answer',
    shTheseCustomersWereNotScreened:
      'These customers were NOT screened — and were not treated as clear. See the reasons below.',
    shMostRecentFailures: 'Most recent failures',
    shOutcome: 'Outcome',
    shProvider2: 'Provider',
    shReason: 'Reason',
    shHoldsAndCaseWorkload: 'Holds and case workload',
    shDecidableFilesCurrentlyHeld: 'Decidable files currently held',
    shPendingMatches: 'Pending matches',
    shCaseState: 'Case state',
    shCount: 'Count',
    shNoOpenCases: 'No open cases.',
    shSanctionsListGenerations: 'Sanctions list generations',
    shAScreeningReadsOnlyThe:
      'A screening reads only the PUBLISHED generation. One still downloading is invisible to it.',
    shNoGenerationExistsNoSync:
      'No generation exists — no sync has completed, and no customer can be treated as clear.',
    shSource: 'Source',
    shStatus2: 'Status',
    shRecords: 'Records',
    shAdded: 'Added',
    shRolledBack: 'Rolled back: ',
    shRecurringWork: 'Recurring work',
    shRecurringReScreen: 'Recurring re-screen',
    shUnknown: 'unknown',
    shListSync: 'List sync',
    shUnknown2: 'unknown',
    shLastSuccessfulSync: 'Last successful sync',
    shNever: 'never',
    shSyncHistory: 'Sync history',
    shFailNameNotComparable: 'The name has no letters that can be compared. Correct the name, then screen again.',
    shFailProvider: 'The provider did not finish the check. Try again, and tell the system administrator if it keeps happening.',
    shSyncDidNotFinish: 'The sync did not finish, and the list screening uses has not changed.',
    shSyncAlreadyRunning: 'This list is being synced now.',
    shGenerationRefused: 'This version was refused because it holds fewer records than expected. Screening did not use it.',
    shThresholdsInvalid: 'The configured matching thresholds are out of order, so the default ones are used. Tell the system administrator.',
    shHoldSettingsInvalid: 'A file-hold setting has an invalid value and was not used. Tell the system administrator.',
    shNoSyncHasRunYet: 'No sync has run yet.',
    shSource2: 'Source',
    shStatus3: 'Status',
    shRecords2: 'Records',
  },
} as const;
