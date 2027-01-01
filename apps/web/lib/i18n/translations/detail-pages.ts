// Detail & create screens — the `[id]` and `new` pages behind the list
// screens: Employee, Up-sell, Cross-sell, CRM, Insurance Program, Vendor,
// Needs Assessment, Prospect.
//
// The "could not be found" line recurs on seven of these with a different
// noun each time. It is deliberately NOT one parameterised key: Arabic
// agreement follows the noun's gender (هذا العميل / هذه الوثيقة), so a single
// template would be wrong on roughly half of them.
//
// The `pold*` and `leadd*` blocks at the end were CONVERTED from inline
// ternaries on policies/[id] and leads/[id]; that Arabic is moved verbatim.
export const DETAIL_PAGES = {
  AR: {
    // ---- Employee detail ---------------------------------------------------
    empdHeading: 'الموظف',
    empdRevealNationalId: 'إظهار الرقم الوطني',
    empdReveal: 'إظهار',
    empdCompleteChecklist: 'إتمام قائمة التحقق',
    empdMarkDone: 'تم',
    empdYes: 'نعم',
    empdKnowledgeTransferDone: 'إتمام نقل المعرفة:',
    empdDeviceReturned: 'إعادة الجهاز:',
    empdPhysicalAccessRevoked: 'إلغاء الوصول المادي:',
    empdSystemAccessRevoked: 'إلغاء الوصول للأنظمة:',
    empdTrainingDueDate: 'تاريخ الاستحقاق (اختياري)',
    empdTrainingName: 'اسم التدريب',
    empdMarkComplete: 'وضع علامة مكتمل',
    empdTerminateButton: 'إنهاء الخدمة',
    empdFullValue: 'القيمة الكاملة:',
    empdRevealReason: 'السبب (10 أحرف على الأقل)',
    empdActive: 'على رأس عمله',
    empdTerminatedOn: 'انتهت الخدمة في {date}',
    empdStatusLabel: 'الحالة:',
    empdHireDateLabel: 'تاريخ التعيين:',
    empdLicensedRoleLabel: 'الدور المرخَّص:',
    cbjApprovalHeading: 'الموافقة من البنك المركزي الأردني',
    cbjApprovalUnavailable:
      'لم يُرسل الخادم حالة الموافقة لهذا الشخص، فلا يمكن عرضها. وهذا يختلف عن عدم وجود موافقة — حدِّث الصفحة، وإن تكرّر فأبلغ من يصلّح النظام.',
    cbjApprovalNone: 'لا تُسجَّل لهذا الشخص موافقة من البنك المركزي الأردني.',
    cbjApprovalStatusLabel: 'حالة الموافقة:',
    cbjApprovalStatusCurrent: 'سارية',
    cbjApprovalStatusSuspended: 'موقوفة',
    cbjApprovalStatusCancelled: 'ملغاة',
    cbjApprovalDateLabel: 'تاريخ الموافقة:',
    cbjApprovalDateUnrecorded: 'غير مسجَّل',
    cbjApprovalTypes: 'أنواع التأمين المعتمدة:',
    cbjApprovalNoTypes: 'لا يوجد — لم يُسجَّل أي فرع تأمين بعد',
    cbjApprovalNoBranches: 'لم تُسجَّل فروع تأمين لهذه الموافقة بعد.',
    cbjApprovalAddBranchLabel: 'إضافة فرع تأمين',
    cbjApprovalAddBranch: 'إضافة',
    cbjApprovalRemoveBranch: 'إزالة',
    cbjApprovalSave: 'حفظ الموافقة',
    cbjApprovalWithdraw: 'سحب الموافقة',
    cbjApprovalNotCounted:
      'لا تُحتسب ضمن الحد الأدنى للكوادر المعتمدة؛ السارية وحدها تُحتسب.',
    cbjApprovalGenericError: 'تعذَّر تحديث الموافقة — حاول مرة أخرى.',
    // Correcting an employee record. The note says what CANNOT be corrected, because the absent
    // fields are the control: name, national ID and hire date are not on the form at all.
    empdCorrectOpen: 'تصحيح بيانات السجل',
    empdCorrectLegend: 'تصحيح بيانات السجل',
    empdCorrectNote:
      'الاسم والرقم الوطني وتاريخ التعيين لا تُصحَّح من هنا — فهي تحدد الشخص والتعيين نفسه. ' +
      'التاريخان سجل لما وقع فعلاً، فلا يمكن أن يكونا في المستقبل.',
    empdCorrectConfidentiality: 'تاريخ التوقيع على تعهد السرية',
    empdCorrectBackgroundCheck: 'تاريخ إنجاز التحقق من الخلفية',
    empdCorrectSave: 'حفظ التصحيح',
    empdCorrectCancel: 'إلغاء الإدخال',
    empdCorrectFailed: 'تعذر حفظ التصحيح.',
    empdPositionLabel: 'المسمّى الوظيفي:',
    empdNationalIdLabel: 'الرقم الوطني:',
    empdFamilyName: 'اسم العائلة:',
    empdGrandfatherName: 'اسم الجد:',
    empdFatherName: 'اسم الأب:',
    empdGivenName: 'الاسم الأول:',
    /* ⚠️ THE IDENTITY PANE'S TAB LABEL, added when `/employees/[id]` went onto `RecordPage`
       (message 70 §5). Its four `<h2>` sections became four tabs, and three of them already
       had a shipped heading — the login, the training and the de-provisioning checklist.
       The person's own details had none, the `<h2>` there being their NAME.
       ⚠️ THE VALUE IS COPIED: `companySectionIdentity` ships «الهُويّة» for the office
       record's own identity tab (180/1 — use a shipped word before writing one).
       ⛔ Its KEY is not borrowed: one word in two homes is 157/2, and the house convention
       is a key per screen with the value copied. Registered in §٢١. */
    empdIdentityTab: 'الهُويّة',
    empdLoginHeading: 'حساب الدخول',
    empdLoginExists: 'هذا الشخص يملك حساباً:',
    empdLoginNone: 'لا يملك هذا الشخص حساب دخول.',
    empdLoginButton: 'إنشاء حساب دخول لهذا الشخص',
    empdLoginSubmit: 'إنشاء الحساب',
    empdLoginCreated: 'تم إنشاء حساب الدخول وربطه بهذا الشخص.',
    empdLoginError: 'تعذّر إنشاء حساب الدخول.',
    empdLoginRefusalAct: 'منح هذا الموظف حساب دخول',
    empdTrainingHeading: 'التوعية الأمنية والتدريب',
    empdNoTraining: 'لم يُسجَّل أي تدريب بعد.',
    empdColTraining: 'التدريب',
    empdColDue: 'الاستحقاق',
    empdColCompleted: 'تاريخ الإكمال',
    empdAssignTrainingHeading: 'إسناد تدريب',
    empdAssignButton: 'إسناد',
    empdDeprovisioningHeading: 'قائمة إلغاء صلاحيات الوصول',
    empdLoading: 'جارٍ التحميل…',
    empdLoadError: 'تعذّر تحميل بيانات هذا الموظف — حاول مرة أخرى.',
    empdRevealError: 'تعذّر إظهار الحقل.',
    empdRecordTrainingError: 'تعذّر تسجيل التدريب.',
    empdCompleteTrainingError: 'تعذّر إكمال التدريب.',
    empdTerminateError: 'تعذّر إنهاء خدمة هذا الموظف.',
    empdChecklistUpdateError: 'تعذّر تحديث القائمة.',
    empdChecklistCompleteError: 'تعذّر إكمال القائمة.',
    empdRefusalAct: 'عرض هذا الموظف',
    empdDeprovisioningTriggered:
      'بوشر في {at} — مستحق في يوم العمل نفسه (تصعيد خلال 24 ساعة إلى إدارة تقنية المعلومات إن بقي مفتوحاً).',

    // ---- Up-sell (list + detail) ---------------------------------------------
    upsHeading: 'البيع الإضافي',
    upsUnderInsuranceFlagged: 'رُصد نقص في التغطية',
    upsLastScan: 'آخر مسح',
    upsDesignedSi: 'مبلغ التأمين المُصمَّم',
    upsAssetValue: 'القيمة الحالية للأصل',
    upsShortfall: 'النقص',
    upsUnderinsuredRaised:
      'تأمين أقل من اللازم بأكثر من {percent}% — تم رفع توصية.',
    upsAdequate: 'التأمين كافٍ (ضمن {percent}% من قيمة الأصل).',
    upsFlaggedOn: 'رُصد في {at}',
    upsDismissPlaceholder: 'مثال: العميل رفض الزيادة',
    upsDismissed: 'مستبعدة',
    upsConvertError: 'تعذّر التحويل — حاول مرة أخرى.',
    upsWorking: 'جارٍ التنفيذ…',
    upsConvertButton: 'تحويل',
    upsDismissError: 'تعذّر الاستبعاد — حاول مرة أخرى.',
    upsCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    upsLoadError: 'تعذّر تحميل توصيات البيع الإضافي — حاول مرة أخرى.',
    upsScanError: 'تعذّر تشغيل المسح — حاول مرة أخرى.',
    upsScanning: 'جارٍ المسح…',
    upsScanButton: 'ابحث عن نقص التغطية الآن',
    upsNoDesignedSi:
      'لا يوجد مبلغ تأمين مصمَّم للممتلكات للمقارنة به — جمّع برنامج تأمين أولاً.',
    upsAlreadyActioned:
      'يوجد نقص في التغطية، لكن سبق اتخاذ إجراء على توصية بقيمة الأصل هذه — فلم تُرفع من جديد.',
    upsAlreadyOpen: 'يوجد نقص في التغطية — وثمة توصية مفتوحة بالفعل.',
    upsLoading: 'جارٍ التحميل…',
    upsRefusalAct: 'عرض توصيات البيع الإضافي',
    upsDetectRefusalAct: 'تشغيل فحص البيع الإضافي',
    upsCurrentAssetValue: 'القيمة الحالية للأصل (دينار أردني)',
    upsDesignedSumInsured: 'مبلغ التأمين المصمَّم (دينار أردني)',
    upsConfirmDismiss: 'تأكيد التجاهل',
    upsWhyNotPursued: 'لماذا لا تجري متابعة هذه الزيادة؟',
    upsdHeading: 'توصية نقص التغطية',
    upsdFlagged: 'تاريخ الرصد',
    upsdResolved: 'تاريخ الإغلاق',
    upsdDismissReason: 'سبب الاستبعاد',
    upsdConsent: 'موافقة البيع الإضافي',
    upsdWhyNotPursued: 'لماذا لا تجري متابعة الزيادة؟',
    upsdNotFound:
      'تعذّر العثور على توصية البيع الإضافي هذه — قد لا تكون موجودة، أو لا تملك صلاحية الوصول إليها.',
    upsdLoadError: 'تعذّر تحميل توصية البيع الإضافي — حاول مرة أخرى.',
    upsdMarketing: 'تسويقية',

    // ---- Cross-sell (list + detail) ---------------------------------------------
    xsHeading: 'البيع المتبادل',
    xsLastScan: 'آخر مسح',
    xsDismissPlaceholder: 'مثال: مغطّى ضمن وثيقة جماعية لدى جهة أخرى',
    xsDismissed: 'مستبعدة',
    xsConvertError: 'تعذّر التحويل — حاول مرة أخرى.',
    xsWorking: 'جارٍ التنفيذ…',
    xsConvertButton: 'تحويل',
    xsDismissError: 'تعذّر الاستبعاد — حاول مرة أخرى.',
    xsCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    xsLoadError: 'تعذّر تحميل فرص البيع المتبادل — حاول مرة أخرى.',
    xsScanError: 'تعذّر تشغيل المسح — حاول مرة أخرى.',
    xsScanning: 'جارٍ المسح…',
    xsScanButton: 'ابحث عن الفجوات الآن',
    xsNoInForceCover: 'لا توجد تغطية سارية — فهو ليس هدفاً للبيع المتبادل بعد.',
    xsScanGaps: 'الثغرات: {gaps} · {count} مرصودة حديثًا',
    xsBenchmarkLabel: 'المعيار:',
    xsScanNoGaps: 'لا شيء',
    xsLoading: 'جارٍ التحميل…',
    xsRefusalAct: 'عرض فرص البيع المتبادل',
    xsDetectRefusalAct: 'تشغيل فحص البيع المتبادل',
    xsNoOpportunities:
      'لا توجد فرص بيع متبادل لهذا العميل. يرصد الفحص الليلي فجوة عندما يملك العميل وثيقة سارية وتنقصه أحد فروع التأمين المرجعية.',
    xsConfirmDismiss: 'تأكيد التجاهل',
    xsWhyNotPursued: 'لماذا لا تجري متابعة هذه الفجوة؟',
    xsdFlagged: 'تاريخ الرصد',
    xsdResolved: 'تاريخ الإغلاق',
    xsdDismissReason: 'سبب الاستبعاد',
    xsdConsent: 'موافقة البيع المتبادل',
    xsdWhyNotPursued: 'لماذا لا تجري متابعة هذه الفجوة؟',
    xsdNotFound:
      'تعذّر العثور على فرصة البيع المتبادل هذه — قد لا تكون موجودة، أو لا تملك صلاحية الوصول إليها.',
    xsdLoadError: 'تعذّر تحميل فرصة البيع المتبادل — حاول مرة أخرى.',
    xsdMarketing: 'تسويقية',

    // ---- CRM ------------------------------------------------------------------
    crmHeading: 'إدارة علاقات العملاء',
    crmLogHeading: 'تسجيل تفاعل',
    crmChannelLabel: 'القناة',
    crmLogged: 'تم تسجيل التفاعل.',
    crmTimeline: 'الخط الزمني',
    crmDetailPlaceholder: 'مثال: اتصلنا لتأكيد شروط التجديد',
    crmCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    crmLoadError: 'تعذّر تحميل عرض هذا العميل — حاول مرة أخرى.',
    crmInvalidDate: 'أدخل تاريخاً ووقتاً صحيحين، أو اترك التاريخ فارغاً.',
    crmLogError: 'تعذّر تسجيل التفاعل — حاول مرة أخرى.',
    crmLogging: 'جارٍ التسجيل…',
    crmLogButton: 'تسجيل التفاعل',
    crmLoading: 'جارٍ التحميل…',
    crmRefusalAct: 'عرض السجل الكامل للعميل',
    crmCountInteractions: 'التفاعلات:',
    crmCountPolicies: 'الوثائق:',
    crmCountClaims: 'المطالبات:',
    crmCountComplaints: 'الشكاوى:',
    crmLogRefusalAct: 'تسجيل التفاعلات',
    crmTimelineCanAct: 'تسجيل تفاعل مع هذا العميل',
    crmTimelineCannotAct: 'الاطلاع على سجلهم الكامل',
    crmWhenOptional: 'متى (اختياري — الافتراضي الآن)',
    crmWhatHappened: 'ماذا حدث؟',

    // ---- Insurance program (detail + new) -------------------------------------------
    iprogdSourceNeedsAssessment: 'تقييم الاحتياجات المصدر',
    iprogdAssetSurvey: 'مسح الأصول',
    iprogdDerivedSi: 'مبلغ التأمين المشتق (من مسح المخاطر)',
    iprogdReopenButton: 'إعادة الفتح للمراجعة',
    iprogdReassembleButton: 'إعادة التجميع من النتائج الحالية',
    iprogdReassemblyNote:
      'ستُسنِد إعادة التجميع مبالغ التأمين لفرعَي التأمين على الممتلكات ضد جميع الأخطار وتوقف الأعمال من هذه الأرقام.',
    iprogdLines: 'فروع البرنامج',
    iprogdNoLines: 'لا توجد فروع تأمين.',
    iprogdColLine: 'فرع التأمين',
    iprogdColSiBasis: 'أساس مبلغ التأمين (دينار أردني)',
    iprogdNotFound:
      'تعذّر العثور على برنامج التأمين هذا — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    iprogdLoadError: 'تعذّر تحميل برنامج التأمين — حاول مرة أخرى.',
    iprogdToMarketError: 'تعذّر طرح هذا البرنامج في السوق — حاول مرة أخرى.',
    iprogdNotStarted:
      'لم يبدأ — فروع الممتلكات وتوقّف الأعمال بلا أساس لمبلغ التأمين بعد',
    iprogdNeedsAssessmentLabel: 'تقييم الاحتياجات ({status})',
    iprogdAssetCountLabel: 'عدد الأصول: {count}',
    iprogdSumInsuredAtQuotation: 'تُحدَّد عند عرض السعر',
    naReviewMarkReviewedButton: 'تسجيل المراجعة',
    naReviewReturnForChangesButton: 'إعادة للتعديل',
    naFromApplication: 'كتبنا ما أجاب عنه العميل في طلب التأمين رقم {الرقم}. راجعه ثم احفظ.',
    naFormSaveDraftButton: 'حفظ المسودة وعرض التغطية الموصى بها',
    naFormSaveQuestionnaireButton: 'حفظ الاستبيان',
    naNewProfileSelectPlaceholder: 'اختر…',
    iprogdFinalizeError: 'تعذّر الاعتماد النهائي — حاول مرة أخرى.',
    iprogdWorking: 'جارٍ التنفيذ…',
    iprogdFinalizeButton: 'اعتماد نهائي',
    iprogdReassembleError: 'تعذّرت إعادة التجميع — حاول مرة أخرى.',
    iprogdFinalized: 'مُعتمَد نهائياً',
    iprogdToMarketButton: 'الطرح في السوق',
    iprogdReopenError: 'تعذّرت إعادة الفتح — حاول مرة أخرى.',
    iprognIntro:
      'يُهيَّأ فرعا التأمين على الممتلكات ضد جميع الأخطار وتوقّف الأعمال بمبلغ التأمين المشتق من مسح المخاطر؛ أما أساس بقية فروع التأمين فيُحدَّد لاحقاً في مرحلة عروض الأسعار.',
    iprognHeading: 'تجميع برنامج تأمين',
    iprognRefusalAct: 'تجميع برنامج تأمين',
    iprognCoverageLines: 'فروع التغطية المراد تجميعها',
    iprognNoLines:
      'لا يوصي تقييم الاحتياجات هذا بأي فروع تغطية — لا شيء لتجميعه.',
    iprognThisOneIs: 'تقييم الاحتياجات هذا حالته {status}.',
    iprognApprovedWord: 'معتمد',
    iprognOnlyApproved: 'لا يمكن تجميع البرنامج إلا من تقييم احتياجات',
    iprognNoAssessmentSelected:
      'لم يُختَر أي تقييم احتياجات — افتح تقييم احتياجات معتمداً وجمِّع البرنامج من هناك.',
    iprognNotFound:
      'تعذّر العثور على تقييم الاحتياجات هذا — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    iprognLoadError: 'تعذّر تحميل تقييم الاحتياجات — حاول مرة أخرى.',
    iprognAssembleError: 'تعذّر تجميع البرنامج — حاول مرة أخرى.',
    iprognApproved: 'مُعتمَد',
    iprognAssembling: 'جارٍ التجميع…',
    iprognAssembleButton: 'تجميع برنامج التأمين',
    iprognLoading: 'جارٍ التحميل…',
    iprognAssessmentStatus: 'حالة تقييم الاحتياجات: {status}.',

    // ---- Vendor detail --------------------------------------------------------------
    vendHeading: 'المورّد',
    vendRiskTiering: 'تصنيف المخاطر',
    vendDataShareReadiness: 'الجاهزية لمشاركة البيانات',
    vendDpaHeading: 'اتفاقيات معالجة البيانات',
    vendColSigned: 'موقّعة',
    vendColDpoApproved: 'اعتمدها مسؤول حماية البيانات',
    vendNoDpas: 'لا توجد اتفاقيات معالجة بيانات في الملف.',
    vendTermination: 'إنهاء التعاقد',
    vendReady: 'جاهز لمشاركة البيانات أو منح الوصول.',
    vendNotReadyWithReasons: 'غير جاهز: {reasons}',
    /*
     * 🔴 OWNER DECISION 178/180 — THE THREE REASONS A VENDOR IS NOT READY, IN ARABIC.
     *
     * `{reasons}` above used to be interpolated with the api's own ENGLISH: «Risk tier has not
     * been assigned yet.» inside an Arabic frame, on a screen a broker reads. ⚠️ And
     * `check:error-sentences` read ZERO for it, because that census hunts `.message` reads and
     * these ride a 200 BODY.
     *
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1, recorded in
     * `docs/arabic-written-by-engineer.md`. Each says what is missing AND who supplies it, because
     * the reader of this screen is not always the person who can fix the thing named.
     *
     * ⛔ «تقييم المخاطر» AND «اتفاقية معالجة البيانات» AND «مسؤول حماية البيانات» are DECIDED
     * TERMS used as they are (ruling 3) — they are the names of the register, the agreement and
     * the role elsewhere in this product, and a synonym here would make one thing read as two.
     */
    vendReasonRiskTierNotAssigned:
      'لم يُحدَّد تصنيف خطر هذا المورّد بعد. حدِّده أولاً، فالجاهزية تُقاس عليه.',
    vendReasonNoSignedDpa:
      'لا توجد اتفاقية معالجة بيانات موقّعة لهذا المورّد. أنشئها ووقّعها قبل أي مشاركة بيانات.',
    vendReasonDpoHasNotApproved:
      'اتفاقية معالجة البيانات موقّعة ولم يعتمدها مسؤول حماية البيانات بعد. الاعتماد شرطٌ لكل تصنيف خطر.',
    vendLoading: 'جارٍ التحميل…',
    vendLoadError: 'تعذّر تحميل بيانات هذا المورّد — حاول مرة أخرى.',
    vendTierError: 'تعذّر تحديد فئة المخاطر.',
    vendReviewError: 'تعذّر تسجيل المراجعة السنوية.',
    vendTerminateError: 'تعذّر إنهاء التعاقد مع هذا المورّد.',
    vendRevokeError: 'تعذّر إلغاء الوصول.',
    vendReadinessError: 'تعذّر احتساب الجاهزية.',
    vendDpaCreateError: 'تعذّر إنشاء اتفاقية معالجة بيانات.',
    vendDpaSignError: 'تعذّر توقيع الاتفاقية.',
    vendRevokeAccessButton: 'إلغاء الوصول',
    vendTerminateButton: 'إنهاء التعاقد (تأكيد إعادة البيانات أو إتلافها)',
    vendTerminateAttestation:
      'أُقِرُّ أنّني تحقّقتُ بنفسي من إعادةِ المورّد ({vendor}) للبيانات أو إتلافِها، وهذا الإقرار نهائي.',
    vendDpoApproveButton: 'موافقة مسؤول حماية البيانات',
    vendSignButton: 'توقيع',
    vendNo: 'لا',
    vendYes: 'نعم',
    vendUnsigned: 'غير موقّعة',
    vendCreateDpaButton: 'إنشاء اتفاقية معالجة بيانات جديدة',
    vendCheckReadinessButton: 'فحص الجاهزية',
    vendRecordAnnualReviewButton: 'تسجيل إتمام المراجعة السنوية',
    vendSetTierButton: 'تحديد الفئة',
    vendRiskTierField: 'فئة المخاطر',
    vendNotRevoked: 'لم يُلغَ',
    vendAccessRevoked: 'إلغاء الوصول:',
    vendNotTerminated: 'لم يُنهَ التعاقد',
    vendTerminationConfirmed: 'تأكيد إنهاء التعاقد:',
    vendNotScheduled: 'غير مجدولة',
    vendAnnualReviewDue: 'المراجعة السنوية مستحقة في:',
    vendUnassigned: 'غير محدّدة',
    vendRiskTierLabel: 'فئة المخاطر:',
    vendTypeLabel: 'النوع:',
    vendDpaApproveAct: 'تسجيل اعتماد مسؤول حماية البيانات',
    vendRefusalAct: 'عرض هذا المورّد',

    // ---- Needs assessment (new + detail) -----------------------------------------------
    nanRiskProfileLabel: 'ملف المخاطر',
    nanNoRiskProfile: 'لا يوجد ملف مخاطر بعد — أضف واحداً أدناه.',
    nanLoadingRiskProfiles: 'جارٍ تحميل ملفات المخاطر…',
    nanHeading: 'تقييم احتياجات جديد',
    nanRefusalAct: 'بدء تقييم احتياجات',
    nanSelectToStart: 'اختر ملف مخاطر أو أضف واحداً لبدء الاستبيان.',
    nanPriorClaims: 'ملخّص سجل المطالبات السابقة (اختياري)',
    nanNewProfileSite: 'ملف مخاطر جديد — وسم الموقع (اختياري)',
    nanExistingProfile: 'ملف مخاطر قائم',
    nanRiskSurveysLink: 'استبيانات المخاطر',
    nanSitePlaceholder: 'مثال: المكتب الرئيسي، مستودع العقبة',
    nanCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    nanLoadError: 'تعذّر تحميل ملفات المخاطر — حاول مرة أخرى.',
    nanCreateError: 'تعذّر إنشاء ملف المخاطر — حاول مرة أخرى.',
    nanAdding: 'جارٍ الإضافة…',
    nanAddButton: 'إضافة ملف مخاطر',
    nadHeading: 'تقييم الاحتياجات',
    /* 🔴 OWNER DECISION 163 RULING 1 — «تقييم الاحتياجات — {اسم العميل}». ⛔ No new word:
       the noun is the key above's and the « — » join is `rfqDetailHeading`'s. */
    nadHeadingWithCustomer: 'تقييم الاحتياجات — {customer}',
    nadRecommendedCoverage: 'التغطية الموصى بها',
    nadApprovedPlacementNote:
      'معتمد — يمكن لمسؤول التسويق/الفني الآن تجميع برنامج التأمين.',
    nadSaveError: 'تعذّر حفظ تقييم الاحتياجات — حاول مرة أخرى.',
    nadQuestionnaireLoadError: 'تعذّر تحميل الاستبيان — حاول مرة أخرى.',
    nadRiskQuestionnaire: 'استبيان المخاطر',
    nadLoadingQuestionnaire: 'جارٍ تحميل الاستبيان…',
    nadRejecting: 'جارٍ الرفض…',
    nadReturning: 'جارٍ الإعادة…',
    nadApproving: 'جارٍ الاعتماد…',
    nadRecording: 'جارٍ التسجيل…',
    nadActionError: 'تعذّر إتمام هذا الإجراء — حاول مرة أخرى.',
    nadReviewPanelHeading: 'المراجعة والاعتماد',
    nadReviewedNote:
      'رُوجعت هذه التقييمات. اعتمدها لإطلاقها، أو أعِدها للتعديل.',
    nadPendingReviewNote:
      'سجّل مراجعتك للتغطية الموصى بها، ثم اعتمدها أو ارفضها. لا يمكن ربطها بفرصة أو طلب عرض سعر قبل الاعتماد.',
    nadReviewApprovalHeading: 'المراجعة والاعتماد',
    nadReviewReasonLabel: 'السبب (مطلوب لإعادة الطلب للتعديل أو رفضه)',
    nadGapNotePlaceholder:
      'مثال: لا توجد تغطية للأمن السيبراني — العميل يحتفظ ببيانات البطاقات',
    nadAssembleProgramButton: 'تجميع برنامج التأمين ←',
    nadAwaitingManager: 'بانتظار المراجعة والاعتماد من مدير فرع المكتب أو القسم.',
    nadNoCoverageLines:
      'لا توجد فروع تغطية موصى بها بناءً على الإجابات الحالية.',
    nadReviewedBy: 'راجعه',
    nadApprovedBy: 'اعتمده',
    nadAnswers: 'الإجابات',
    nadConsent: 'موافقة تقييم الاحتياجات والمخاطر',
    nadNotFound:
      'تعذّر العثور على تقييم الاحتياجات هذا — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    nadLoadError: 'تعذّر تحميل تقييم الاحتياجات — حاول مرة أخرى.',
    nadListAssessment: 'هذا التقييم',
    nadListQuestionnaire: 'قائمة الأسئلة',
    nadSubmitError: 'تعذّر الإرسال للمراجعة — حاول مرة أخرى.',
    nadStatusPendingReview: 'بانتظار المراجعة',
    nadStatusReviewed: 'تمت مراجعته',
    nadStatusUnderwriting: 'قيد الاكتتاب',
    nadStatusApproved: 'مُعتمَد',
    nadSubmitting: 'جارٍ الإرسال…',
    nadSubmitButton: 'إرسال للمراجعة',

    // ---- Prospect (detail + new) ----------------------------------------------------------
    prosdColSector: 'القطاع',
    prosdColActivity: 'النشاط',
    prosdColEmployeeCount: 'عدد الموظفين',
    prosdColBusinessSize: 'حجم النشاط',
    prosdColLocation: 'الموقع',
    prosdColContactPerson: 'جهة الاتصال',
    prosdColProductsOfInterest: 'المنتجات محل الاهتمام',
    prosdColExpectedPremium: 'القسط المتوقّع (دينار أردني)',
    prosdNotFound:
      'تعذّر العثور على هذا العميل المرتقب — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    prosdLoadError: 'تعذّر تحميل بيانات هذا العميل المرتقب — حاول مرة أخرى.',
    prosnHeading: 'تأهيل عميل مرتقب',
    prosnIntro:
      'تحويل عميل محتمل مؤهَّل إلى عميل مرتقب، وتسجيل ملف تأهيله (القطاع، النشاط، الحجم، الموقع، جهة الاتصال، المنتجات محل الاهتمام، القسط المتوقع).',
    prosnConverting: 'جارٍ التحويل…',
    prosnConvertError:
      'تعذّر تحويل هذا العميل المحتمل إلى عميل مرتقب — حاول مرة أخرى.',
    prosnIndustryPlaceholder: 'مثال: الصناعات التحويلية',
    prosnSegmentPlaceholder: 'مثال: المنشآت الصغيرة والمتوسطة، الشركات الكبرى',
    prosnPremiumPlaceholder: 'مثال: 1250.500',
    prosnLinesPlaceholder:
      'مثال: التأمين الطبي، تأمين المركبات، تأمين الممتلكات',
    /*
     * 🔴 MESSAGE 74 ROW 7l — «مفصولة بفواصل» WAS AN INSTRUCTION FOR A BOX THAT IS GONE.
     *
     * The field is a picker now, so a label telling a reader to separate with commas describes a
     * control nobody is shown — and the comma is an implementation detail of how the chosen names
     * are joined, which is this product's business and not the reader's. Found by reading the
     * capture, not by a test.
     */
    prosnProductsOfInterest: 'المنتجات محل الاهتمام (اختياري)',
    prosnExpectedPremium: 'القسط المتوقَّع بالدينار الأردني (اختياري)',
    prosnContactPerson: 'جهة الاتصال (اختياري)',
    prosnLocation: 'الموقع (اختياري)',
    /*
     * MESSAGE 74 ROW 7c — the second level, beside the governorate.
     *
     * ⛔ NO NEW ARABIC INVENTED: «المنطقة» is the word `City`'s own seeded rows and the office
     * registration screen already use for this level, and «(اختياري)» is the suffix the
     * sibling labels on this very form carry. ⚠️ And it is a SEPARATE label rather than a
     * longer one, because the two halves are two fields — a label reading «الموقع والمنطقة»
     * over two controls is the «two columns under one heading» defect the eye-gates refuse.
     */
    prosnLocationArea: 'المنطقة (اختياري)',
    prosnBusinessSize: 'حجم النشاط (اختياري)',
    prosnEmployeeCount: 'عدد الموظفين (اختياري)',
    prosnActivity: 'النشاط (اختياري)',
    prosnSector: 'القطاع (اختياري)',
    /*
     * THE TWENTY-ONE ISIC SECTIONS — owner decision 195 ruling 5, and the register is
     * `apps/web/lib/reference/isic-sections.ts`, which carries the source and the reasoning.
     *
     * ⚠️ WRITTEN UNDER DECISION 191, AND «الصناعات التحويلية» IS NOT MINE: it is the exact Arabic
     * `prosnIndustryPlaceholder` has shipped as since the prospect form was built, which is also the
     * evidence that this field's domain IS this classification. Decision 180 ruling 1 says use a
     * shipped string before writing a new one, so section C takes it verbatim.
     *
     * ⚠️ AND THE VOCABULARY IS THE PRODUCT'S OWN WHERE IT HAS ONE: «التأمين», «النقل», «التعليم»,
     * «الإدارة العامة» and «الخدمات» all ship elsewhere in this dictionary, so a reader meets the
     * same word here as on the screen that owns each subject. ⛔ A second vocabulary for the same
     * twenty-one things is the defect this would otherwise have created.
     *
     * ⛔ AND THEY ARE SECTIONS, NOT DIVISIONS. ISIC goes four levels deep to 419 classes; a broker
     * answering «which sector» is answering at the top level, and 419 options in a picker is a worse
     * field than the free text it replaces.
     */
    isicA: 'الزراعة والحراجة وصيد الأسماك',
    isicB: 'التعدين واستغلال المحاجر',
    isicC: 'الصناعات التحويلية',
    isicD: 'إمدادات الكهرباء والغاز والبخار وتكييف الهواء',
    isicE: 'إمدادات المياه وأنشطة الصرف وإدارة النفايات ومعالجتها',
    isicF: 'التشييد والبناء',
    isicG: 'تجارة الجملة والتجزئة وإصلاح المركبات والدرّاجات النارية',
    isicH: 'النقل والتخزين',
    isicI: 'أنشطة الإقامة وخدمات الطعام',
    isicJ: 'المعلومات والاتصالات',
    isicK: 'الأنشطة المالية وأنشطة التأمين',
    isicL: 'الأنشطة العقارية',
    isicM: 'الأنشطة المهنية والعلمية والتقنية',
    isicN: 'أنشطة الخدمات الإدارية وخدمات الدعم',
    isicO: 'الإدارة العامة والدفاع والضمان الاجتماعي الإلزامي',
    isicP: 'التعليم',
    isicQ: 'أنشطة صحة الإنسان والعمل الاجتماعي',
    isicR: 'الفنون والترفيه والتسلية',
    isicS: 'أنشطة الخدمات الأخرى',
    isicT: 'أنشطة الأسر المعيشية كأصحاب عمل، وأنشطتها في إنتاج ما تستخدمه لنفسها',
    isicU: 'أنشطة المنظمات والهيئات غير الخاضعة للولاية الوطنية',
    prosnCompanyName: 'اسم الشركة',
    prosnQualificationHeading: 'تفاصيل التأهيل',
    prosnRefusalAct: 'تسجيل عميل مرتقب',
    rpdBackToSites: '← العودة إلى المواقع',
    rpdHeading: 'مسح المخاطر',
    rpdHeadingWithSite: 'مسح المخاطر — {site}',
    rpdPriorClaims: 'المطالبات السابقة: {summary}',
    rsLoading: 'جارٍ تحميل مسح المخاطر…',
    rsAssetSurvey: 'مسح الأصول',
    rsDerivedSi: 'مبلغ التأمين المشتق',
    rsColType: 'النوع',
    rsColDescription: 'الوصف',
    rsColDeclaredValue: 'القيمة المصرّح بها',
    rsColAnnualGrossProfit: 'إجمالي الربح السنوي',
    rsColIndemnityMonths: 'التعويض (بالأشهر)',
    rsColFleet: 'الأسطول',
    rsProperty: 'الممتلكات (دينار أردني)',
    rsBusinessInterruption: 'توقّف الأعمال (دينار أردني)',
    rsTotal: 'الإجمالي (دينار أردني)',
    rsIndemnityPeriod: 'مدة التعويض',
    rsFleetVehicles: 'مركبات الأسطول',
    rsValuePlaceholder: 'مثال: 500000.000',
    rsBiBasis: 'أساس توقّف الأعمال',
    rsTypeBuilding: 'مبنى',
    rsTypePlant: 'آلات ومعدّات',
    rsTypeStock: 'مخزون / محتويات',
    rsTypeFleet: 'أسطول مركبات',
    rsTypeOther: 'أخرى',
    rsRemoveAssetAria: 'إزالة أصل {type}',
    rsNotFound:
      'تعذّر العثور على ملف المخاطر هذا — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    rsLoadError: 'تعذّر تحميل مسح المخاطر — حاول مرة أخرى.',
    rsAddError: 'تعذّرت إضافة الأصل — حاول مرة أخرى.',
    rsRemoveError: 'تعذّرت إزالة الأصل — حاول مرة أخرى.',
    rsAdding: 'جارٍ الإضافة…',
    rsAddButton: 'إضافة أصل',

    // ---- policies/[id] + leads/[id] — CONVERTED, not rewritten ----------
    // Both were already bilingual via inline ternaries; this Arabic is that
    // text moved verbatim. Keys generated from the English.
    poldNotFound: 'غير موجود',
    poldPleaseTryAgain: 'يرجى المحاولة مرة أخرى',
    poldLoading: 'جاري التحميل...',
    poldBackToList: 'العودة إلى القائمة',
    poldNotFound2: 'غير موجود',
    poldPolicyDetails: 'تفاصيل الوثيقة',
    poldBasicInformation: 'المعلومات الأساسية',
    poldPolicyNumber: 'رقم الوثيقة',
    poldStatus: 'الحالة',
    poldInceptionDate: 'تاريخ البداية',
    poldInceptionNotSet: 'لم يُحدَّد بعد — لم تُصدَر الوثيقة',
    /*
     * 🔴 WALK 2 ROW 4 — «صفحة الوثيقة بلا تاريخ انتهاء، وهو موجود في القاعدة وفي ملف العميل».
     *
     * `Policy.expiryDate` has always been on the wire and this page drew `inceptionDate`,
     * `createdAt` and `updatedAt` and not it — so the one date a reader of a policy actually
     * needs was the one date the policy's own page did not carry.
     *
     * ⛔ THE LABEL IS NOT A NEW WORD. These are the characters `policySectionExpiry` already
     * prints on `/opportunities/[id]` with its `: {date}` tail removed — the same move the
     * incidents board's `statusContainmentOverdueTile` made with its brackets, and
     * `message-78-strings.test.ts` asserts it is a prefix of that shipped value rather than a
     * second spelling that may drift.
     */
    poldExpiryDate: 'تاريخ الانتهاء',
    /*
     * ⚠️ AND IT IS NOT `poldInceptionNotSet`, WHICH WOULD BE FALSE HERE. That sentence names
     * its own cause — «لم تُصدَر الوثيقة» — and an ISSUED policy with no expiry is the case the
     * coordinator met: the field is optional at issuance, so a live policy can carry none.
     * ⛔ And «—» is refused for the reason decision 173 row 9 gives: a dash reads as «there is
     * none», which is true of the VALUE and says nothing about why.
     *
     * ⚠️ AN ENGINEER SENTENCE under decision 180 ruling 1, registered in
     * `docs/arabic-written-by-engineer.md`. It says what is missing and does NOT say to go and
     * add one: whether an expiry can be recorded after issuance is module 7's question (walk
     * row 38), and instructing a reader to do something this screen cannot do is worse than
     * saying nothing.
     */
    poldExpiryNotRecorded: 'لم يُسجَّل تاريخ انتهاء لهذه الوثيقة.',
    poldCustomer: 'العميل',
    poldCreated: 'تاريخ الإنشاء',
    poldUpdated: 'آخر تحديث',
    poldCommercialTerms: 'الشروط التجارية',
    poldInsurer: 'شركة التأمين',
    poldPremium: 'القسط',
    /*
     * «مبلغ التحمّل» — AND THIS ONE KEY LABELS TWO SCREENS, WHICH THE OWNER HAS SEEN AND KEPT.
     *
     * `ClaimCard.tsx:687` — the settlement input a claims officer types money into — and
     * `policies/[id]/page.tsx:327`, the policy page's commercial terms. Measured and reported
     * 2026-11-11; her ruling is decision 129 §5-ب: **it stays as it is** — one key for both
     * screens, because in BOTH of them the thing being named is an AMOUNT.
     *
     * The short summary line stays «التحمّل» (`claimDeductibleShort`), and that is not a second
     * word for one fact: it is the same word without the «مبلغ», used mid-sentence where the
     * amount is already on the line. ⚠️ Note for anybody writing a test here: «التحمّل» is a
     * SUBSTRING of «مبلغ التحمّل», so a text assertion cannot tell the two apart — pin the
     * input's accessible name, as `settlement-duty.spec.ts:232` does.
     *
     * What is still owed and is NOT this key's problem: a `pold*` (policy-detail) key is rendered
     * by a CLAIM component. That is a key restructure.
     */
    poldDeductible: 'مبلغ التحمّل',
    poldCommission: 'العمولة',
    poldBack: 'العودة',
    leaddNotFound: 'غير موجود',
    leaddPleaseTryAgain: 'يرجى المحاولة مرة أخرى',
    leaddLoading: 'جاري التحميل...',
    leaddBackToList: 'العودة إلى القائمة',
    leaddNotFound2: 'غير موجود',
    leaddLeadDetails: 'تفاصيل العميل المحتمل',
    leaddBasicInformation: 'المعلومات الأساسية',
    leaddFullName: 'الاسم الكامل',
    leaddStatus: 'الحالة',
    leaddSource: 'المصدر',
    leaddPhone: 'الهاتف',
    leaddEmail: 'البريد الإلكتروني',
    leaddMarketingConsent: 'موافقة التسويق',
    leaddYes: 'نعم',
    leaddNo: 'لا',
    leaddCreated: 'تاريخ الإنشاء',
    leaddUpdated: 'آخر تحديث',
    leaddBack: 'العودة',
    crmIntro:
      'تسجيل كل نقطة تواصل مع العميل (اجتماع، مكالمة، بريد إلكتروني، واتساب، زيارة، عرض، تجديد، مطالبة، شكوى) ورؤية الجدول الزمني الشامل: التفاعلات حالياً، إضافة إلى الوثائق والمطالبات والشكاوى عند توفر تلك الوحدات.',
    crmTimelineEmpty:
      'لا يوجد شيء في الجدول الزمني لهذا العميل بعد. سجّل أول تفاعل أعلاه — ' +
      'وستظهر هنا أيضاً الوثائق والمطالبات والشكاوى عند توفر تلك الوحدات.',
    xsIntro:
      'فحص ليلي يقارن فروع التأمين في الوثائق السارية لكل عميل بقائمة فروع تأمين مرجعية ويحدد الفجوات. حوّل الفرصة للمضي بها إلى طلب عروض أسعار، أو ارفضها مع ذكر السبب.',
    upsIntro:
      'فحص ليلي يقارن مبلغ التأمين المصمم للممتلكات لكل عميل بالقيمة الحالية لأصوله الممسوحة ويقترح زيادة عند وجود فجوة جوهرية. حوّل التوصية للمضي بالزيادة، أو ارفضها مع ذكر السبب.',
    upsEmptyForCustomer:
      'لا توجد توصيات بيع إضافي لهذا العميل. يرفع الفحص الليلي توصية عندما ' +
      'تتجاوز قيمة أصول العميل الممسوحة مبلغ التأمين المصمم للممتلكات بفارق ' +
      'جوهري.',
    xsdBackToList: '→ كل فرص البيع المتبادل',
    iprogdBackToList: '→ كل برامج التأمين',
    iprogdHeading: 'برنامج التأمين',
    iprogdHeadingWithSite: 'برنامج التأمين — {site}',
    /* 🔴 OWNER DECISION 163 RULING 1 — «برنامج التأمين — {اسم البرنامج} — {اسم العميل}».
       ⛔ NOT ONE NEW WORD: «برنامج التأمين» and the « — » join are the key above's own, and
       the second « — » is the same separator `rfqDetailHeading` («طلب عرض أسعار — {line}»)
       already ships. A programme with no site label takes the customer alone. */
    iprogdHeadingWithSiteAndCustomer: 'برنامج التأمين — {site} — {customer}',
    iprogdHeadingWithCustomer: 'برنامج التأمين — {customer}',
    iprogdStatus: 'الحالة: {status}',
    iprogdProperty: 'الممتلكات',
    iprogdBusinessInterruption: 'توقُّف الأعمال',
    iprogdIndemnityPeriod: 'فترة التعويض',
    iprogdMonths: '{count} شهرًا',
    nadBackToList: '→ كل تقييمات الاحتياجات',
    upsdBackToList: '→ كل توصيات البيع الإضافي',
    prospdBackToList: '→ كل العملاء المرتقبين',
    /*
     * 🔴 WALK FINDING M18 — the label on the picker four screens now carry. «أبواب لا تؤدّي»
     * was four nav items that could only tell the reader to go somewhere else and come back.
     */
    crmCustomerPickerLabel: 'اختر العميل',

    crmNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم افتح الجدول الزمني ' +
      'لعلاقته من هناك.',
    xsNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم افتح فرص البيع المتبادل ' +
      'الخاصة به من هناك.',
    upsNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم افتح توصيات البيع ' +
      'الإضافي الخاصة به من هناك.',
    nanNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم ابدأ التقييم من هناك.',
    nanRiskProfilePickLocation:
      'اختر الموقع الذي يغطيه هذا التقييم، أو أضف موقعاً. أما مسح الأصول ' +
      'التفصيلي واشتقاق مبلغ التأمين فيوجدان ضمن {link}.',
    prospnNoLeadSelected:
      'لم يتم اختيار عميل محتمل — عُد إلى {link} وحوّل عميلاً محتملاً مؤهلاً ' +
      'من هناك.',
    prospnPipelineLink: 'مسار العملاء المحتملين',
  },
  EN: {
    empdHeading: 'Employee',
    empdRevealNationalId: 'Reveal national ID',
    empdReveal: 'Reveal',
    empdCompleteChecklist: 'Complete checklist',
    empdMarkDone: 'Mark done',
    empdYes: 'Yes',
    empdKnowledgeTransferDone: 'Knowledge transfer done:',
    empdDeviceReturned: 'Device returned:',
    empdPhysicalAccessRevoked: 'Physical access revoked:',
    empdSystemAccessRevoked: 'System access revoked:',
    empdTrainingDueDate: 'Due date (optional)',
    empdTrainingName: 'Training name',
    empdMarkComplete: 'Mark complete',
    empdTerminateButton: 'Terminate employment',
    empdFullValue: 'Full value:',
    empdRevealReason: 'Reason (min. 10 characters)',
    empdActive: 'Active',
    empdTerminatedOn: 'Terminated {date}',
    empdStatusLabel: 'Status:',
    empdHireDateLabel: 'Hire date:',
    empdLicensedRoleLabel: 'Licensed role:',
    cbjApprovalHeading: 'CBJ approval',
    cbjApprovalUnavailable:
      'The server did not send this person’s CBJ approval, so it cannot be shown. That is not the same as having no approval on record — reload, and if it persists tell whoever maintains the system.',
    cbjApprovalNone: 'No CBJ approval is recorded for this person.',
    cbjApprovalStatusLabel: 'Approval status:',
    cbjApprovalStatusCurrent: 'Current',
    cbjApprovalStatusSuspended: 'Suspended',
    cbjApprovalStatusCancelled: 'Cancelled',
    cbjApprovalDateLabel: 'CBJ approval date:',
    cbjApprovalDateUnrecorded: 'not recorded',
    cbjApprovalTypes: 'Approved insurance types:',
    cbjApprovalNoTypes: 'none — no branch recorded yet',
    cbjApprovalNoBranches: 'No branches are recorded for this approval yet.',
    cbjApprovalAddBranchLabel: 'Add a branch',
    cbjApprovalAddBranch: 'Add',
    cbjApprovalRemoveBranch: 'Remove',
    cbjApprovalSave: 'Save approval',
    cbjApprovalWithdraw: 'Withdraw approval',
    cbjApprovalNotCounted:
      'does not count toward the minimum approved staff — only a current approval does.',
    cbjApprovalGenericError: 'Could not update the approval — try again.',
    // Correcting an employee record.
    empdCorrectOpen: 'Correct this record',
    empdCorrectLegend: 'Correct this record',
    empdCorrectNote:
      'The name, national ID and hire date are not corrected here — they identify the person and ' +
      'the employment itself. Both dates are records of something that already happened, so ' +
      'neither can be in the future.',
    empdCorrectConfidentiality: 'Confidentiality undertaking signed on',
    empdCorrectBackgroundCheck: 'Background check completed on',
    empdCorrectSave: 'Save the correction',
    empdCorrectCancel: 'Discard',
    empdCorrectFailed: 'Could not save the correction.',
    empdPositionLabel: 'Position:',
    empdNationalIdLabel: 'National ID:',
    empdFamilyName: 'Family name:',
    empdGrandfatherName: "Grandfather's name:",
    empdFatherName: "Father's name:",
    empdGivenName: 'Given name:',
    empdIdentityTab: 'Identity',
    empdLoginHeading: 'Login',
    empdLoginExists: 'This person holds an account:',
    empdLoginNone: 'This person has no login.',
    empdLoginButton: 'Create a login for this person',
    empdLoginSubmit: 'Create the login',
    empdLoginCreated: 'The login was created and linked to this person.',
    empdLoginError: 'The login could not be created.',
    empdLoginRefusalAct: 'give this employee a login',
    empdTrainingHeading: 'Security awareness training',
    empdNoTraining: 'No training recorded yet.',
    empdColTraining: 'Training',
    empdColDue: 'Due',
    empdColCompleted: 'Completed',
    empdAssignTrainingHeading: 'Assign training',
    empdAssignButton: 'Assign',
    empdDeprovisioningHeading: 'Access de-provisioning checklist',
    empdLoading: 'Loading…',
    empdLoadError: 'Could not load this employee — try again.',
    empdRevealError: 'Could not reveal the field.',
    empdRecordTrainingError: 'Could not record the training.',
    empdCompleteTrainingError: 'Could not complete the training.',
    empdTerminateError: 'Could not terminate this employee.',
    empdChecklistUpdateError: 'Could not update the checklist.',
    empdChecklistCompleteError: 'Could not complete the checklist.',
    empdRefusalAct: 'view this employee',
    empdDeprovisioningTriggered:
      'Triggered {at} — due the same business day (24h escalation to IT management if still open).',

    upsHeading: 'Up-sell',
    upsUnderInsuranceFlagged: 'Under-insurance flagged',
    upsLastScan: 'Last scan',
    upsDesignedSi: 'Designed Sum Insured',
    upsAssetValue: 'Current asset value',
    upsShortfall: 'Shortfall',
    upsUnderinsuredRaised:
      'Under-insured by more than {percent}% — a recommendation was raised.',
    upsAdequate: 'Adequately insured (within {percent}% of asset value).',
    upsFlaggedOn: 'Flagged {at}',
    upsDismissPlaceholder: 'e.g. client declined the increase',
    upsDismissed: 'Dismissed',
    upsConvertError: 'Could not convert — try again.',
    upsWorking: 'Working…',
    upsConvertButton: 'Convert',
    upsDismissError: 'Could not dismiss — try again.',
    upsCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    upsLoadError: 'Could not load up-sell recommendations — try again.',
    upsScanError: 'Could not run the scan — try again.',
    upsScanning: 'Scanning…',
    upsScanButton: 'Scan for under-insurance now',
    upsNoDesignedSi:
      'No designed property Sum Insured to compare against — assemble an insurance program first.',
    upsAlreadyActioned:
      'Under-insured, but a prior recommendation at this asset value was already actioned — not re-raised.',
    upsAlreadyOpen: 'Under-insured — a recommendation is already open.',
    upsLoading: 'Loading…',
    upsRefusalAct: 'view up-sell recommendations',
    upsDetectRefusalAct: 'run the up-sell scan',
    upsCurrentAssetValue: 'Current asset value (JOD)',
    upsDesignedSumInsured: 'Designed Sum Insured (JOD)',
    upsConfirmDismiss: 'Confirm dismiss',
    upsWhyNotPursued: 'Why is the increase not being pursued?',
    upsdHeading: 'Under-insurance recommendation',
    upsdFlagged: 'Flagged',
    upsdResolved: 'Resolved',
    upsdDismissReason: 'Dismiss reason',
    upsdConsent: 'Up-sell consent',
    upsdWhyNotPursued: 'Why is the increase not being pursued?',
    upsdNotFound:
      'This up-sell recommendation could not be found — it may not exist, or you may not have access to it.',
    upsdLoadError: 'Could not load this up-sell recommendation — try again.',
    upsdMarketing: 'Marketing',

    xsHeading: 'Cross-sell',
    xsLastScan: 'Last scan',
    xsDismissPlaceholder: 'e.g. covered under a group policy elsewhere',
    xsDismissed: 'Dismissed',
    xsConvertError: 'Could not convert — try again.',
    xsWorking: 'Working…',
    xsConvertButton: 'Convert',
    xsDismissError: 'Could not dismiss — try again.',
    xsCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    xsLoadError: 'Could not load cross-sell opportunities — try again.',
    xsScanError: 'Could not run the scan — try again.',
    xsScanning: 'Scanning…',
    xsScanButton: 'Scan for gaps now',
    xsNoInForceCover: 'No in-force cover — not a cross-sell target yet.',
    xsScanGaps: 'Gaps: {gaps} · {count} newly flagged',
    xsBenchmarkLabel: 'Benchmark:',
    xsScanNoGaps: 'none',
    xsLoading: 'Loading…',
    xsRefusalAct: 'view cross-sell opportunities',
    xsDetectRefusalAct: 'run the cross-sell scan',
    xsNoOpportunities:
      'No cross-sell opportunities for this customer. The nightly scan flags a gap when the customer holds an in-force policy but is missing a benchmark line.',
    xsConfirmDismiss: 'Confirm dismiss',
    xsWhyNotPursued: 'Why is this gap not being pursued?',
    xsdFlagged: 'Flagged',
    xsdResolved: 'Resolved',
    xsdDismissReason: 'Dismiss reason',
    xsdConsent: 'Cross-sell consent',
    xsdWhyNotPursued: 'Why is this gap not being pursued?',
    xsdNotFound:
      'This cross-sell opportunity could not be found — it may not exist, or you may not have access to it.',
    xsdLoadError: 'Could not load this cross-sell opportunity — try again.',
    xsdMarketing: 'Marketing',

    crmHeading: 'Relationship (CRM)',
    crmLogHeading: 'Log an interaction',
    crmChannelLabel: 'Channel',
    crmLogged: 'Interaction logged.',
    crmTimeline: 'Timeline',
    crmDetailPlaceholder: 'e.g. Called to confirm the renewal terms',
    crmCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    crmLoadError: 'Could not load this customer view — try again.',
    crmInvalidDate: 'Enter a valid date and time, or leave the date blank.',
    crmLogError: 'Could not log the interaction — try again.',
    crmLogging: 'Logging…',
    crmLogButton: 'Log interaction',
    crmLoading: 'Loading…',
    crmRefusalAct: "view a customer's full history",
    crmCountInteractions: 'Interactions:',
    crmCountPolicies: 'Policies:',
    crmCountClaims: 'Claims:',
    crmCountComplaints: 'Complaints:',
    crmLogRefusalAct: 'log interactions',
    crmTimelineCanAct: 'log an interaction with this customer',
    crmTimelineCannotAct: 'see their full history',
    crmWhenOptional: 'When (optional — defaults to now)',
    crmWhatHappened: 'What happened?',

    iprogdSourceNeedsAssessment: 'Source needs assessment',
    iprogdAssetSurvey: 'Asset survey',
    iprogdDerivedSi: 'Derived Sum Insured (from the risk survey)',
    iprogdReopenButton: 'Reopen for revision',
    iprogdReassembleButton: 'Re-assemble from current results',
    iprogdReassemblyNote:
      'A re-assembly would seed the Property All Risks and Business Interruption lines from these figures.',
    iprogdLines: 'Program lines',
    iprogdNoLines: 'No lines.',
    iprogdColLine: 'Insurance line',
    iprogdColSiBasis: 'Sum Insured basis (JOD)',
    iprogdNotFound:
      'This insurance program could not be found — it may not exist, or you may not have access to it.',
    iprogdLoadError: 'Could not load this insurance program — try again.',
    iprogdToMarketError: 'Could not take this program to market — try again.',
    iprogdNotStarted:
      'Not started — Property / BI lines have no Sum Insured basis yet',
    iprogdNeedsAssessmentLabel: 'Needs assessment ({status})',
    iprogdAssetCountLabel: '{count} asset(s) surveyed',
    iprogdSumInsuredAtQuotation: 'set at quotation',
    naReviewMarkReviewedButton: 'Mark reviewed',
    naReviewReturnForChangesButton: 'Return for changes',
    naFromApplication: 'Filled in with what the customer answered in application {الرقم}. Check it, then save.',
    naFormSaveDraftButton: 'Save draft & see recommended cover',
    naFormSaveQuestionnaireButton: 'Save questionnaire',
    naNewProfileSelectPlaceholder: '— select —',
    iprogdFinalizeError: 'Could not finalize — try again.',
    iprogdWorking: 'Working…',
    iprogdFinalizeButton: 'Finalize',
    iprogdReassembleError: 'Could not re-assemble — try again.',
    iprogdFinalized: 'Finalized',
    iprogdToMarketButton: 'Take to market',
    iprogdReopenError: 'Could not reopen — try again.',
    iprognIntro:
      "Property All Risks and Business Interruption lines are seeded with the Sum Insured derived from the risk survey; every other line's basis is set later at the quotation stage.",
    iprognHeading: 'Assemble an insurance program',
    iprognRefusalAct: 'assemble an insurance programme',
    iprognCoverageLines: 'Coverage lines to assemble',
    iprognNoLines:
      'This needs assessment recommends no coverage lines — nothing to assemble.',
    iprognThisOneIs: 'This one is {status}.',
    iprognApprovedWord: 'approved',
    iprognOnlyApproved: 'A program can only be assembled from an',
    iprognNoAssessmentSelected:
      'No needs assessment selected — open an approved needs assessment and assemble the program from there.',
    iprognNotFound:
      'That needs assessment could not be found — it may not exist, or you may not have access to it.',
    iprognLoadError: 'Could not load the needs assessment — try again.',
    iprognAssembleError: 'Could not assemble the program — try again.',
    iprognApproved: 'Approved',
    iprognAssembling: 'Assembling…',
    iprognAssembleButton: 'Assemble insurance program',
    iprognLoading: 'Loading…',
    iprognAssessmentStatus: 'Needs assessment status: {status}.',

    vendHeading: 'Vendor',
    vendRiskTiering: 'Risk tiering',
    vendDataShareReadiness: 'Data-share readiness',
    vendDpaHeading: 'Data Processing Agreements',
    vendColSigned: 'Signed',
    vendColDpoApproved: 'DPO approved',
    vendNoDpas: 'No Data Processing Agreements on file.',
    vendTermination: 'Termination',
    vendReady: 'Ready for a data share or access grant.',
    vendNotReadyWithReasons: 'Not ready: {reasons}',
    vendReasonRiskTierNotAssigned:
      'This vendor has no risk tier yet. Set it first — readiness is measured against it.',
    vendReasonNoSignedDpa:
      'No signed Data Processing Agreement is on file for this vendor. Create and sign one before any data share.',
    vendReasonDpoHasNotApproved:
      'The Data Processing Agreement is signed but the data protection officer has not approved it yet. The approval is required for every risk tier.',
    vendLoading: 'Loading…',
    vendLoadError: 'Could not load this vendor — try again.',
    vendTierError: 'Could not set the risk tier.',
    vendReviewError: 'Could not record the annual review.',
    vendTerminateError: 'Could not terminate this vendor.',
    vendRevokeError: 'Could not revoke access.',
    vendReadinessError: 'Could not compute readiness.',
    vendDpaCreateError: 'Could not create a Data Processing Agreement.',
    vendDpaSignError: 'Could not sign the agreement.',
    vendRevokeAccessButton: 'Revoke access',
    vendTerminateButton: 'Terminate (confirm data return/destruction)',
    vendTerminateAttestation:
      "I confirm that I have myself verified the vendor's ({vendor}) return or destruction of the data, and this attestation cannot be withdrawn.",
    vendDpoApproveButton: 'DPO approve',
    vendSignButton: 'Sign',
    vendNo: 'no',
    vendYes: 'yes',
    vendUnsigned: 'unsigned',
    vendCreateDpaButton: 'Create a new DPA',
    vendCheckReadinessButton: 'Check readiness',
    vendRecordAnnualReviewButton: 'Record annual review completed',
    vendSetTierButton: 'Set tier',
    vendRiskTierField: 'Risk tier',
    vendNotRevoked: 'not revoked',
    vendAccessRevoked: 'Access revoked:',
    vendNotTerminated: 'not terminated',
    vendTerminationConfirmed: 'Termination confirmed:',
    vendNotScheduled: 'not scheduled',
    vendAnnualReviewDue: 'Annual review due:',
    vendUnassigned: 'unassigned',
    vendRiskTierLabel: 'Risk tier:',
    vendTypeLabel: 'Type:',
    vendDpaApproveAct: 'record the data protection officer approval',
    vendRefusalAct: 'view this vendor',

    nanRiskProfileLabel: 'Risk profile',
    nanNoRiskProfile: 'No risk profile yet — add one below.',
    nanLoadingRiskProfiles: 'Loading risk profiles…',
    nanHeading: 'New needs assessment',
    nanRefusalAct: 'start a needs assessment',
    nanSelectToStart:
      'Select or add a risk profile to start the questionnaire.',
    nanPriorClaims: 'Prior claims history summary (optional)',
    nanNewProfileSite: 'New risk profile — site label (optional)',
    nanExistingProfile: 'Existing risk profile',
    nanRiskSurveysLink: 'Risk surveys',
    nanSitePlaceholder: 'e.g. Head office, Aqaba warehouse',
    nanCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    nanLoadError: 'Could not load risk profiles — try again.',
    nanCreateError: 'Could not create the risk profile — try again.',
    nanAdding: 'Adding…',
    nanAddButton: 'Add risk profile',
    nadHeading: 'Needs assessment',
    nadHeadingWithCustomer: 'Needs assessment — {customer}',
    nadRecommendedCoverage: 'Recommended coverage',
    nadApprovedPlacementNote:
      'Approved — a Placement/Technical Officer can now assemble the insurance program.',
    nadSaveError: 'Could not save the needs assessment — try again.',
    nadQuestionnaireLoadError: 'Could not load the questionnaire — try again.',
    nadRiskQuestionnaire: 'Risk questionnaire',
    nadLoadingQuestionnaire: 'Loading questionnaire…',
    nadRejecting: 'Rejecting…',
    nadReturning: 'Returning…',
    nadApproving: 'Approving…',
    nadRecording: 'Recording…',
    nadActionError: 'Could not complete that action — try again.',
    nadReviewPanelHeading: 'Review and approval',
    nadReviewedNote:
      'This assessment has been reviewed. Approve it to release it, or send it back for changes.',
    nadPendingReviewNote:
      'Record your review of the recommended cover, then approve or reject it. It cannot be linked to an opportunity or RFQ until approved.',
    nadReviewApprovalHeading: 'Review & approval',
    nadReviewReasonLabel: 'Reason (required to return for changes or reject)',
    nadGapNotePlaceholder:
      'e.g. Cyber cover is missing — client stores card data',
    nadAssembleProgramButton: 'Assemble insurance program →',
    nadAwaitingManager:
      'Awaiting review and approval by a Branch/Department Manager.',
    nadNoCoverageLines:
      'No coverage lines recommended from the current answers.',
    nadReviewedBy: 'Reviewed by',
    nadApprovedBy: 'Approved by',
    nadAnswers: 'Answers',
    nadConsent: 'Needs & risk assessment consent',
    nadNotFound:
      'This needs assessment could not be found — it may not exist, or you may not have access to it.',
    nadLoadError: 'Could not load this needs assessment — try again.',
    nadListAssessment: 'this needs assessment',
    nadListQuestionnaire: 'the questionnaire',
    nadSubmitError: 'Could not submit for review — try again.',
    nadStatusPendingReview: 'Pending review',
    nadStatusReviewed: 'Reviewed',
    nadStatusUnderwriting: 'Underwriting',
    nadStatusApproved: 'Approved',
    nadSubmitting: 'Submitting…',
    nadSubmitButton: 'Submit for review',

    prosdColSector: 'Sector',
    prosdColActivity: 'Activity',
    prosdColEmployeeCount: 'Employee count',
    prosdColBusinessSize: 'Business size',
    prosdColLocation: 'Location',
    prosdColContactPerson: 'Contact person',
    prosdColProductsOfInterest: 'Products of interest',
    prosdColExpectedPremium: 'Expected premium (JOD)',
    prosdNotFound:
      'This prospect could not be found — it may not exist, or you may not have access to it.',
    prosdLoadError: 'Could not load this prospect — try again.',
    prosnHeading: 'Qualify prospect',
    prosnIntro:
      'Convert a qualified lead into a prospect and capture its qualification profile (sector, activity, size, location, contact, products of interest, expected premium).',
    prosnConverting: 'Converting…',
    prosnConvertError: 'Could not convert this lead to a prospect — try again.',
    prosnIndustryPlaceholder: 'e.g. Manufacturing',
    prosnSegmentPlaceholder: 'e.g. SME, Corporate',
    prosnPremiumPlaceholder: 'e.g. 1250.500',
    prosnLinesPlaceholder: 'e.g. Medical, Motor, Property',
    prosnProductsOfInterest: 'Products of interest (optional)',
    prosnExpectedPremium: 'Expected premium, JOD (optional)',
    prosnContactPerson: 'Contact person (optional)',
    prosnLocation: 'Location (optional)',
    prosnLocationArea: 'Area (optional)',
    prosnBusinessSize: 'Business size (optional)',
    prosnEmployeeCount: 'Employee count (optional)',
    prosnActivity: 'Activity (optional)',
    prosnSector: 'Sector (optional)',
    isicA: 'Agriculture, forestry and fishing',
    isicB: 'Mining and quarrying',
    isicC: 'Manufacturing',
    isicD: 'Electricity, gas, steam and air conditioning supply',
    isicE: 'Water supply; sewerage, waste management and remediation',
    isicF: 'Construction',
    isicG: 'Wholesale and retail trade; repair of motor vehicles',
    isicH: 'Transportation and storage',
    isicI: 'Accommodation and food service activities',
    isicJ: 'Information and communication',
    isicK: 'Financial and insurance activities',
    isicL: 'Real estate activities',
    isicM: 'Professional, scientific and technical activities',
    isicN: 'Administrative and support service activities',
    isicO: 'Public administration and defence; compulsory social security',
    isicP: 'Education',
    isicQ: 'Human health and social work activities',
    isicR: 'Arts, entertainment and recreation',
    isicS: 'Other service activities',
    isicT: 'Activities of households as employers',
    isicU: 'Activities of extraterritorial organizations and bodies',
    prosnCompanyName: 'Company name',
    prosnQualificationHeading: 'Qualification details',
    prosnRefusalAct: 'record a prospect',
    rpdBackToSites: '← Back to sites',
    rpdHeading: 'Risk survey',
    rpdHeadingWithSite: 'Risk survey — {site}',
    rpdPriorClaims: 'Prior claims: {summary}',
    rsLoading: 'Loading risk survey…',
    rsAssetSurvey: 'Asset survey',
    rsDerivedSi: 'Derived Sum Insured',
    rsColType: 'Type',
    rsColDescription: 'Description',
    rsColDeclaredValue: 'Declared value',
    rsColAnnualGrossProfit: 'Annual gross profit',
    rsColIndemnityMonths: 'Indemnity (mo)',
    rsColFleet: 'Fleet',
    rsProperty: 'Property (JOD)',
    rsBusinessInterruption: 'Business Interruption (JOD)',
    rsTotal: 'Total (JOD)',
    rsIndemnityPeriod: 'Indemnity period',
    rsFleetVehicles: 'Fleet vehicles',
    rsValuePlaceholder: 'e.g. 500000.000',
    rsBiBasis: 'Business Interruption basis',
    rsTypeBuilding: 'Building',
    rsTypePlant: 'Plant & equipment',
    rsTypeStock: 'Stock / contents',
    rsTypeFleet: 'Vehicle fleet',
    rsTypeOther: 'Other',
    rsRemoveAssetAria: 'Remove {type} asset',
    rsNotFound:
      'This risk profile could not be found — it may not exist, or you may not have access to it.',
    rsLoadError: 'Could not load the risk survey — try again.',
    rsAddError: 'Could not add the asset — try again.',
    rsRemoveError: 'Could not remove the asset — try again.',
    rsAdding: 'Adding…',
    rsAddButton: 'Add asset',

    // ---- policies/[id] + leads/[id] — CONVERTED, not rewritten ----------
    // Both were already bilingual via inline ternaries; this Arabic is that
    // text moved verbatim. Keys generated from the English.
    poldNotFound: 'Not found',
    poldPleaseTryAgain: 'Please try again',
    poldLoading: 'Loading...',
    poldBackToList: 'Back to List',
    poldNotFound2: 'Not found',
    poldPolicyDetails: 'Policy Details',
    poldBasicInformation: 'Basic Information',
    poldPolicyNumber: 'Policy Number',
    poldStatus: 'Status',
    poldInceptionDate: 'Inception Date',
    poldInceptionNotSet: 'Not set yet — the policy has not been issued',
    poldExpiryDate: 'Expiry',
    poldExpiryNotRecorded: 'No expiry date is recorded for this policy.',
    poldCustomer: 'Customer',
    poldCreated: 'Created',
    poldUpdated: 'Updated',
    poldCommercialTerms: 'Commercial Terms',
    poldInsurer: 'Insurer',
    poldPremium: 'Premium',
    poldDeductible: 'Deductible',
    poldCommission: 'Commission',
    poldBack: 'Back',
    leaddNotFound: 'Not found',
    leaddPleaseTryAgain: 'Please try again',
    leaddLoading: 'Loading...',
    leaddBackToList: 'Back to List',
    leaddNotFound2: 'Not found',
    leaddLeadDetails: 'Lead Details',
    leaddBasicInformation: 'Basic Information',
    leaddFullName: 'Full Name',
    leaddStatus: 'Status',
    leaddSource: 'Source',
    leaddPhone: 'Phone',
    leaddEmail: 'Email',
    leaddMarketingConsent: 'Marketing Consent',
    leaddYes: 'Yes',
    leaddNo: 'No',
    leaddCreated: 'Created',
    leaddUpdated: 'Updated',
    leaddBack: 'Back',
    crmIntro:
      'Log every customer touchpoint (meeting, call, email, ' +
      'WhatsApp, visit, proposal, renewal, claim, complaint) and see the 360° ' +
      'timeline: interactions today, plus policies, claims and complaints ' +
      'once those modules land.',
    crmTimelineEmpty:
      "Nothing on this customer's timeline yet. Log the first interaction " +
      'above — policies, claims and complaints will appear here too once ' +
      'those modules exist.',
    xsIntro:
      "A nightly job compares each customer's in-force policy " +
      'lines against a benchmark line list and flags the gaps. Convert an ' +
      'opportunity to take it forward into an RFQ, or dismiss it with a ' +
      'reason.',
    upsIntro:
      "A nightly job compares each customer's designed property " +
      'Sum Insured against the current value of their surveyed assets and ' +
      'proposes an increase where the gap is material. Convert a ' +
      'recommendation to take the increase forward, or dismiss it with a ' +
      'reason.',
    upsEmptyForCustomer:
      'No up-sell recommendations for this customer. The nightly scan raises ' +
      "one when a customer's surveyed asset value grows materially past their " +
      'designed property Sum Insured.',
    xsdBackToList: '← All cross-sell opportunities',
    iprogdBackToList: '← All insurance programs',
    iprogdHeading: 'Insurance program',
    iprogdHeadingWithSite: 'Insurance program — {site}',
    iprogdHeadingWithSiteAndCustomer: 'Insurance program — {site} — {customer}',
    iprogdHeadingWithCustomer: 'Insurance program — {customer}',
    iprogdStatus: 'Status: {status}',
    iprogdProperty: 'Property',
    iprogdBusinessInterruption: 'Business Interruption',
    iprogdIndemnityPeriod: 'Indemnity period',
    iprogdMonths: '{count} months',
    nadBackToList: '← All needs assessments',
    upsdBackToList: '← All up-sell recommendations',
    prospdBackToList: '← All prospects',
    crmCustomerPickerLabel: 'Choose the customer',
    crmNoCustomerSelected:
      'No customer selected — open a customer from {link} and open its ' +
      'relationship timeline from there.',
    xsNoCustomerSelected:
      'No customer selected — open a customer from {link} and open its ' +
      'cross-sell opportunities from there.',
    upsNoCustomerSelected:
      'No customer selected — open a customer from {link} and open its ' +
      'up-sell recommendations from there.',
    nanNoCustomerSelected:
      'No customer selected — open a customer from {link} and start the ' +
      'assessment from there.',
    nanRiskProfilePickLocation:
      'Pick the location this assessment covers, or add one. The detailed ' +
      'asset survey and Sum Insured derivation live under {link}.',
    prospnNoLeadSelected:
      'No lead selected — go back to the {link} and convert a qualified lead ' +
      'from there.',
    prospnPipelineLink: 'pipeline',
  },
} as const;
