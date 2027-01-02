// Dashboards & reporting cluster — the general KPI dashboard (#58), Sales
// Performance (#59), the five module dashboards (Sales / Policy / Claims /
// Financial / Compliance), the Insurer & Employee Performance dashboard,
// Insurer Performance (#60), Employee Performance (#61), Portfolio Analysis
// (#62), Profitability Analysis (#63) and Strategic Planning Inputs (#65).
//
// The `dash*` block is SHARED chrome. Six dashboards carry the same filter
// bar — branch, insurance line, insurer, period, "Apply filters" — and the
// same "As of" / date-format hints. One key each, not six copies: the
// frontend directive's consistency rule applies to the words as much as to
// the layout, and duplicating them is how two dashboards end up disagreeing
// about what the same filter is called.
//
// The `exec*` block at the end is DIFFERENT in provenance: the Executive
// Dashboard was already bilingual via inline ternaries, so that Arabic was
// moved verbatim rather than rewritten. Its keys read mechanically because
// they were generated from the English.
export const DASHBOARDS = {
  AR: {
    /* DERIVED: `commonCurrentLabel` with its trailing colon dropped — the same run of
       characters. The source is used INLINE before a figure, where the colon belongs; a
       column header takes the words alone. No word was written. */
    commonCurrentHeading: 'الحالي',

    // ---- shared dashboard chrome ----------------------------------------
    // WITHDRAWN with the fourteen pickers: `dashBranchIdFilterAria` and
    // `dashInsurerIdFilterAria` were the `aria-label` on the raw inputs, and
    // `EntitySearch` labels its own control. Their text read «تصفية حسب معرّف الفرع» —
    // naming our surrogate key, which is exactly what decision 21 corrected in the
    // LABEL beside them and never in the aria, because `identifier-labels.py` counts a
    // PROMPT and an aria-label is not one. So two strings that still named a column
    // went out with the inputs that carried them.
    //
    // `spOneEmployee` / `spOneTeam` were PLACEHOLDERS on /sales-performance; each
    // ENTITY_SOURCES entry supplies its own (`entitySearchBranchPlaceholder`).
    dashBranchPlacingOfficerLabel: 'فرع موظّف الاكتتاب والتنسيب',
    dashBranchCustomerFileOwnerLabel: 'فرع مالك ملفِّ العميل',
    dashBranchLeadFileOwnerLabel: 'فرع مالك ملفِّ العميل المحتمل أو المرتقب',
    dashBranchEmployeeSelfLabel: 'فرع الموظّف',
    dashInsuranceLineLabel: 'فرع التأمين',
    dashInsurerIdLabel: 'اعرض شركة تأمين واحدة فقط',
    dashPeriodLabel: 'تسمية الفترة',
    dashPeriodStart: 'بداية الفترة',
    dashPeriodStartHint: 'أول يوم تُحسب عليه أرقام المبيعات.',
    dashPeriodEnd: 'نهاية الفترة',
    dashPeriodEndHint: 'آخر يوم تُحسب عليه أرقام المبيعات.',
    dashPeriodLabelPlaceholder: 'مثال: 2026-08',
    dashApplyFilters: 'تطبيق عوامل التصفية',
    dashAsOf: 'كما في',
    dashAsOfDateAria: 'تاريخ الرصيد',
    dashDatePlaceholder: 'سنة-شهر-يوم',
    dashMonthPlaceholder: 'سنة-شهر',
    dashLoading: 'جارٍ التحميل…',
    commonStatusLabel: 'الحالة:',
    commonCurrentLabel: 'الحالي:',
    // Item 5 batch 1, violation 1 — the provenance line, previously hardcoded ENGLISH on eight of the
    // sixteen reporting screens. `provGeneratedAt` is when the report was COMPUTED; `provAsOf` is the date
    // the figures are measured TO. Different claims, deliberately different sentences.
    /*
     * OWNER DECISION 58 — THE PERIOD BESIDE THE FIGURE, not only at the top of the
     * screen. Her words: «قسم العملاء المحتملون بيطلع 0 مع إنه في عملاء محتملون جدد»,
     * and her instruction that a bare «١٢٠» is the defect — «١٢٠ خلال تشرين الأول».
     *
     * `/dashboards/sales` ALREADY printed a period line at the top (`provPeriod`) and
     * she still read the screen as broken, which is the evidence that one line is not
     * enough: the figure and its period have to be in the same glance.
     *
     * TWO CLAUSES, NOT ONE, and the second is what keeps the first honest: a metric
     * the api declares `'asOf'` IGNORES the period filter, so printing «خلال …»
     * beside it would be a new false claim of exactly the kind this decision exists
     * to remove. Which clause a figure gets comes from `metricScope` on the wire.
     *
     * Both Arabic clauses are slices of strings already in this file — «خلال {window}»
     * from `slaDashDueSoonMeaning` and «كما في {at}» from `provAsOf` — so no Arabic
     * word was written for them.
     */
    dashFigureDuringPeriod: 'خلال {period}',
    dashFigureAsOf: 'كما في {at}',
    provGeneratedAt: 'صُدِّر في {at}.',
    dcmpSelfApprovalViolations: 'حالات موافقة ذاتية',
    dcmpScanAsOf: '(حتى {at})',
    dcmpNoScanYet: '(لم يُجرَ أي فحص بعد)',
    slaDashDueSoonMeaning: '«قريبة الاستحقاق» تعني غير مُنجَزة ويحلّ موعدها خلال {window}.',
    slaDashBreachRateMeaning: 'نسبة الإخلال = المتأخِّرة أو المُخلَّة من بين كل المهل التي حلّ موعدها.',
    provAsOf: 'الأرقام كما في {at}.',
    provGeneratedAtWithPeriod: 'صُدِّر في {at} — فترة السوق {period}.',
    provPeriod: 'الفترة {period} (من {from} إلى {to}).',
    dashNoData: 'لا توجد بيانات.',
    dashColGroup: 'المجموعة',
    dashColKey: 'المفتاح',
    dashColPolicies: 'الوثائق',
    dashTotalIssuedPremium: 'إجمالي الأقساط الصادرة (دينار أردني)',
    dashColPeriod: 'الفترة',
    dashHistory: 'السجل التاريخي',

    // ---- General KPI dashboard (#58) --------------------------------------
    kpiHeading: 'لوحة مؤشرات الأداء العامة',
    kpiIntro:
      'لقطة حيّة على مستوى المحفظة بالكامل تشمل كل الوحدات — المبيعات والوثائق والمطالبات والمالية وخدمة العملاء والالتزام والمخاطر.',
    kpiSales: 'المبيعات',
    kpiLeads: 'العملاء المحتملون',
    kpiProspects: 'العملاء المرتقبون',
    kpiOpportunities: 'الفرص',
    kpiPolicy: 'الوثائق',
    kpiClaims: 'المطالبات',
    kpiFinance: 'المالية',
    kpiCustomerService: 'خدمة العملاء',
    kpiComplianceRisk: 'الالتزام والمخاطر',
    kpiCustomers: 'العملاء',
    kpiTotalIssuedPremium: 'إجمالي الأقساط الصادرة (دينار أردني)',
    kpiOutstandingInvoiced: 'المفوتر المستحق (دينار أردني)',
    kpiCommissionThisMonth: 'العمولة المحسوبة هذا الشهر (دينار أردني)',
    kpiOpenServiceRequests: 'طلبات الخدمة المفتوحة',
    kpiOpenRiskItems: 'بنود سجل المخاطر المفتوحة',
    kpiOpenIncidents: 'الحوادث المفتوحة',
    kpiOpenAuditFindings: 'ملاحظات التدقيق الداخلي المفتوحة',
    kpiColStatus: 'الحالة',
    kpiColCount: 'العدد',
    kpiNone: 'لا توجد سجلات بعد.',
    kpiLoadError: 'تعذّر تحميل لوحة مؤشرات الأداء — حاول مرة أخرى.',
    kpiRefusalAct: 'عرض لوحة مؤشرات الأداء',

    // ---- Sales performance (#59) -------------------------------------------
    spHeading: 'أداء المبيعات',
    spIntro:
      'العملاء المرتقبون الجدد المؤهَّلون مقارنةً بالحصة المستهدفة، لكل موظف علاقات/مبيعات أو لكل فرع للمكتب أو فريق.',
    spLookUp: 'استعراض الأداء',
    spOwnerUserIdLabel: 'اعرض محفظة موظف واحد فقط',
    spPeriodOptionalLabel: 'تسمية الفترة (اختياري — الافتراضي هو الفترة الحالية)',
    spViewButton: 'عرض الأداء',
    spNoTarget: 'لم تُحدَّد حصة مستهدفة للفترة الحالية بعد.',
    spTargetNewProspects: 'الحصة المستهدفة — عملاء مرتقبون جدد',
    spPickFirst: 'اختر موظفاً أو فرعاً للمكتب أعلاه.',
    spActualNewProspects: 'الفعلي — عملاء مرتقبون جدد',
    spActualNewLeads: 'الفعلي — عملاء محتملون جدد',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. Each title is the QUESTION. */
    spChartFunnelQuestion: 'كم من عملائك المحتملين صاروا مرتقبين في هذه المدّة؟',
    spChartTargetQuestion: 'أين أنت من حصّتك المستهدفة؟',
    spChartNoActivity: 'لا نشاط مسجّل في هذه المدّة بعد.',
    spRingCaption: '{actual} من {target}',
    spAchievement: 'نسبة الإنجاز',
    spLoadError: 'تعذّر تحميل أداء المبيعات — حاول مرة أخرى.',
    spTargetRevised: 'جرى تعديل الحصة المستهدفة.',
    spTargetSet: 'جرى تحديد الحصة المستهدفة.',
    /* 🔴 CLOSURE B ITEM 31 — the submit button read «Revise» / «Set target» in English.
       ⚠️ DERIVED FROM THE TWO SENTENCES DIRECTLY ABOVE rather than composed freely: each
       button takes its own confirmation's verbal noun and object, so the control and the
       message it produces cannot describe the act with different words. Engineer-written per
       decision 180 ruling 1, registered in `docs/arabic-written-by-engineer.md`. */
    spReviseTarget: 'تعديل الحصة المستهدفة',
    spSetTarget: 'تحديد الحصة المستهدفة',
    spSaveTargetError: 'تعذّر حفظ الحصة المستهدفة.',
    spReviseButton: 'تعديل الحصة',
    spSetButton: 'تحديد الحصة',
    spRefusalAct: 'عرض أداء المبيعات',
    spPeriodRange: 'الفترة {label} ({from} إلى {to}).',

    // ---- Sales dashboard ----------------------------------------------------
    dsalHeading: 'لوحة المبيعات',
    dsalIntro:
      'العملاء المحتملون الجدد ومعدّل التحويل، والأقساط المكتتبة (أعمال جديدة مقابل تجديد)، والعمولة المحسوبة، وتحويل فرص البيع المتبادل والبيع الإضافي. والافتراضي هو الشهر الميلادي الحالي.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. Each title is the QUESTION. */
    dsalChartFunnelQuestion: 'كم من عملائك المحتملين صاروا مرتقبين؟',
    dsalChartPremiumQuestion: 'كم من أقساط الفترة أعمال جديدة وكم تجديد؟',
    dsalChartCrossUpQuestion: 'البيع المتبادل والإضافي: كم عُرِض وكم تحوّل؟',
    dsalChartNoLeads: 'لا عملاء محتملون في هذه الفترة. غيّر المدّة أو أضِف عميلاً محتملاً.',
    dsalChartNoPremium: 'لا أقساط مكتتبة في هذه الفترة.',
    dsalChartNoCrossUp: 'لا فرص بيع متبادل أو إضافي في هذه الفترة.',
    dsalChartNoRate: 'لا معدّل تحويل — لا عملاء محتملون في الفترة.',
    dsalNewLeads: 'عملاء محتملون جدد',
    dsalConvertedToProspect: 'المحوَّلون إلى عملاء مرتقبين',
    dsalConversionRate: 'معدّل التحويل',
    dsalPremiumWritten: 'الأقساط المكتتبة في الفترة',
    dsalNewBusiness: 'أعمال جديدة (دينار أردني)',
    dsalRenewal: 'تجديد (دينار أردني)',
    dsalTotal: 'الإجمالي (دينار أردني)',
    dsalCommissionIncome: 'العمولة المحسوبة في المدة',
    dsalCrossSellConversion: 'تحويل البيع المتبادل',
    dsalUpSellConversion: 'تحويل البيع الإضافي',
    dsalOpportunities: 'الفرص',
    dsalConverted: 'المحوَّلة',
    dsalRecommendations: 'التوصيات',
    dsalLoadError: 'تعذّر تحميل لوحة المبيعات — حاول مرة أخرى.',
    dsalRefusalAct: 'عرض لوحة المبيعات',

    // ---- Policy dashboard ---------------------------------------------------
    dpolHeading: 'لوحة الوثائق',
    dpolIntro:
      'الوثائق السارية والوثائق التي تقترب من الانتهاء لقطة حيّة كما هي الآن (وتنطبق نافذة التجديد على الوثائق المنتهية فقط). أما الوثائق الجديدة الصادرة والوثائق الملغاة (مع أسبابها) فمحصورة بالفترة المختارة، والافتراضي هو الشهر الميلادي الحالي.',
    dpolBeforeIssuance: '{customer} — قبل الإصدار',
    dpolRenewalWindowLabel: 'نافذة التجديد (بالأيام)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. Each title is the QUESTION. */
    dpolChartBookQuestion: 'ما شكل محفظتك اليوم؟',
    dpolChartBookCaption: 'نافذة التجديد: {days} يوماً',
    dpolChartCancelReasonQuestion: 'لماذا تُلغى الوثائق؟',
    dpolChartCancelLineQuestion: 'من أيّ فروع التأمين جاءت الإلغاءات؟',
    dpolChartNoPolicies: 'لا وثائق سارية في هذا النطاق.',
    dpolChartNoCancellations: 'لا إلغاءات في هذه الفترة.',
    dpolActivePolicies: 'الوثائق السارية',
    dpolExpiringPolicies: 'الوثائق المنتهية (ضمن نافذة التجديد)',
    dpolNewIssued: 'الوثائق الجديدة الصادرة',
    dpolCancelled: 'الوثائق الملغاة',
    dpolNoCancellations: 'لا توجد إلغاءات في هذه الفترة.',
    dpolColPolicy: 'الوثيقة',
    dpolColLine: 'فرع التأمين',
    dpolColReason: 'السبب',
    dpolColCancelledAt: 'تاريخ الإلغاء',
    dpolLoadError: 'تعذّر تحميل لوحة الوثائق — حاول مرة أخرى.',
    dpolRefusalAct: 'عرض لوحة الوثائق',
    dpolPeriodRange: 'الفترة {label} ({from} – {to}).',

    // ---- Claims dashboard ---------------------------------------------------
    dclmHeading: 'لوحة المطالبات',
    dclmIntro:
      'كل مؤشر هنا لقطة حيّة كما في تاريخ مرجعي (الافتراضي اليوم) — المطالبات المفتوحة مقابل المغلقة، وقيمة المطالبات القائمة، وأعمار المطالبات، ومعدّل الخسارة حسب العميل وفرع التأمين وشركة التأمين.',
    dclmOpenVsClosed: 'المطالبات المفتوحة مقابل المغلقة',
    dclmOpen: 'مفتوحة',
    dclmClosed: 'مغلقة',
    dclmOutstandingValue: 'قيمة المطالبات القائمة',
    dclmAgeing: 'أعمار المطالبات (المفتوحة)',
    dclmAgeingFromWhen:
      'يُحسَب العمر من يوم تسجيل المطالبة حتى التاريخ المرجعي.',
    dclmLossRatio: 'معدّل الخسارة',
    dclmColClaims: 'المطالبات (دينار أردني)',
    dclmColPremium: 'الأقساط (دينار أردني)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. The title is the QUESTION. */
    dclmChartLossRatioQuestion: 'أيّ فروع التأمين تكلّف أكثر ممّا تكسب؟',
    dclmChartNoLossRatio: 'لا نسب خسارة محسوبة لهذا النطاق بعد.',
    dclmColRatio: 'النسبة',
    dclmByClient: 'حسب العميل',
    dclmByLine: 'حسب فرع التأمين',
    dclmByInsurer: 'حسب شركة التأمين',
    dclmLoadError: 'تعذّر تحميل لوحة المطالبات — حاول مرة أخرى.',
    dclmRefusalAct: 'عرض لوحة المطالبات',
    dclmAgeing0To30: 'من 0 إلى 30 يوماً',
    dclmAgeing31To60: 'من 31 إلى 60 يوماً',
    dclmAgeing61To90: 'من 61 إلى 90 يوماً',
    dclmAgeing90Plus: 'أكثر من 90 يوماً',

    // ---- Financial dashboard -------------------------------------------------
    dfinHeading: 'اللوحة المالية',
    dfinIntro:
      'الذمم المدينة والدائنة لقطة زمنية كما في تاريخ مرجعي (الافتراضي اليوم). أما العمولة والربحية فتعكسان الوضع الحالي ولا تلتفتان إلى التاريخ المرجعي.',
    dfinReceivables: 'الذمم المدينة (بأعمارها)',
    dfinPayables: 'الذمم الدائنة لشركات التأمين',
    dfinCommissionIncome: 'عمولة كل الوثائق حتى اليوم',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. The title is the QUESTION. */
    dfinChartAgeingQuestion: 'كم ممّا لك على العملاء قديم؟',
    dfinChartOwedVsOwingQuestion: 'ما لك مقابل ما عليك',
    dfinChartCommissionQuestion: 'كم من العمولة المحسوبة لم يُقبَض بعد؟',
    dfinChartNothingOwed: 'لا ذمم مفتوحة اليوم. تظهر هنا فور صدور أوّل فاتورة لم تُسدَّد.',
    dfinChartNoCommission: 'لا عمولة مسجّلة بعد لهذه المدّة.',
    dfinEarned: 'المحسوبة',
    dfinOutstanding: 'غير المقبوضة',
    dfinPaid: 'المقبوضة',
    dfinProfitability: 'الربحية',
    dfinColPremium: 'الأقساط (دينار أردني)',
    dfinColClaims: 'المطالبات (دينار أردني)',
    dfinColCommission: 'العمولة بعد المردود (دينار أردني)',
    dfinColNetPosition: 'صافي المركز (دينار أردني)',
    dfinByLine: 'حسب فرع التأمين',
    dfinOutstandingCount: 'المستحق ({count})',
    dfinRemittedCount: 'المُحوَّل ({count})',
    dfinByClientSegment: 'حسب شريحة العملاء',
    dfinLoadError: 'تعذّر تحميل اللوحة المالية — حاول مرة أخرى.',
    dfinRefusalAct: 'عرض اللوحة المالية',

    // ---- Compliance dashboard -------------------------------------------------
    dcmpHeading: 'لوحة الالتزام',
    dcmpIntro:
      'تجميع حيّ للوضع الحالي — حالة «اعرف عميلك»، والشكاوى حسب الحالة والتصنيف، واستثناءات الالتزام (تنبيهات غسل الأموال المفتوحة وآخر مسح للموافقة الذاتية)، وحالة التقارير التنظيمية، وطلبات أصحاب البيانات المفتوحة، وحالة سجل الخروقات، ومتأخرات تقييم الأثر. ولا ينطبق تحديد النطاق بفرع المكتب إلا على «اعرف عميلك» والشكاوى وطلبات أصحاب البيانات وتنبيهات غسل الأموال — أما التقويم التنظيمي وسجل الخروقات وفحوص تقييم الأثر فلا بُعد فرعي أو مالك لها.',
    dcmpExceptions: 'استثناءات الالتزام',
    dcmpOpenAmlAlerts: 'تنبيهات غسل الأموال وتمويل الإرهاب المفتوحة',
    dcmpRegulatoryFiling: 'حالة التقارير والإيداعات التنظيمية',
    dcmpSubmitted: 'مقدَّمة',
    dcmpPending: 'قيد الانتظار',
    dcmpOverdue: 'متأخرة',
    dcmpOpenDsrs: 'طلبات أصحاب البيانات المفتوحة',
    dcmpBreachRegister: 'حالة سجل الخروقات',
    dcmpDpiaBacklog: 'متأخرات تقييم الأثر',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. Each title is the QUESTION. */
    dcmpChartKycQuestion: 'أين يقف فحص «اعرف عميلك» في مكتبك؟',
    dcmpChartComplaintStateQuestion: 'كم شكوى ما زالت مفتوحة؟',
    dcmpChartComplaintCategoryQuestion: 'في أيّ باب يشتكي عملاؤك أكثر؟',
    dcmpChartAmlQuestion: 'أيّ نمط مراقبة يرفع أكثر التنبيهات؟',
    dcmpChartDsrQuestion: 'أين تقف طلبات أصحاب البيانات؟',
    dcmpChartBreachQuestion: 'أين تقف الحوادث المسجّلة؟',
    dcmpChartDpiaQuestion: 'بأيّ نتيجة أُغلقت تقييمات الأثر؟',
    dcmpCategoryNone: 'بلا تصنيف',
    dcmpChartNoRows: 'لا صفوف في هذا التقسيم بعد.',
    dcmpChartCountColumn: 'العدد',
    dcmpKycStatus: 'حالة اعرف عميلك',
    dcmpComplaintsByStatus: 'الشكاوى حسب الحالة',
    dcmpComplaintsByCategory: 'الشكاوى حسب التصنيف',
    dcmpAmlByPattern: 'تنبيهات غسل الأموال حسب نوع النمط',
    dcmpByStatus: 'حسب الحالة',
    dcmpByOutcome: 'حسب النتيجة',
    dcmpLoadError: 'تعذّر تحميل لوحة الالتزام — حاول مرة أخرى.',
    dcmpRefusalAct: 'عرض لوحة الالتزام',

    // ---- Insurer & employee performance dashboard ------------------------------
    diepHeading: 'لوحة أداء شركات التأمين والموظفين',
    diepIntro:
      'درجة أداء شركة التأمين على أربعة محاور (البند #60) وإنجاز مؤشرات أداء الموظفين (البند #61) لفترة واحدة. ويحصر معرّف شركة التأمين جدولَ الشركات بدرجة شركة واحدة سبق احتسابها؛ أما تحديد النطاق بفرع المكتب فينطبق على أداء الموظفين فقط — إذ إنّ درجة شركة التأمين رقم على مستوى المحفظة كلها بلا بُعد فرعي. ولا يحمل أي من الجدولين بُعد فرع تأمين خاصاً به.',
    diepInsurerIdScopedLabel: 'معرّف شركة التأمين (جدول الشركات فقط)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. Each title is the QUESTION. */
    diepChartInsurerQuestion: 'أيّ شركات التأمين تخدمك أفضل؟',
    diepChartEmployeeQuestion: 'من يكتب أكثر، وكم عمولة جلب؟',
    diepChartRatesQuestion: 'من يُجدِّد ومن يبيع متبادلاً أكثر؟',
    diepInsurerSection: 'أداء شركات التأمين (4 محاور)',
    diepNoInsurerScores: 'لم تُحتسب درجات لأي شركة تأمين في هذه الفترة بعد.',
    diepColInsurer: 'شركة التأمين',
    diepQuoteResponse: 'سرعة الاستجابة للعروض',
    diepClaimsService: 'خدمة المطالبات',
    diepPrice: 'السعر',
    diepServiceQuality: 'جودة الخدمة',
    diepEmployeeSection: 'إنجاز مؤشرات أداء الموظفين',
    diepNoEmployeeRecords: 'لم تُحتسب سجلات أداء لأي موظف في هذه الفترة بعد.',
    diepColEmployee: 'الموظف',
    diepNewClients: 'عملاء جدد',
    diepPremiumWritten: 'الأقساط المكتتبة في الشهر',
    diepCommissionEarned: 'العمولة المحسوبة',
    diepRenewalRate: 'معدّل التجديد',
    diepCrossSellRate: 'معدّل البيع المتبادل',
    diepLoadError: 'تعذّر تحميل لوحة أداء شركات التأمين والموظفين — حاول مرة أخرى.',
    diepListInsurerScores: 'تقييمات شركات التأمين',
    diepListEmployeeRecords: 'سجلّات أداء الموظفين',
    diepRefusalAct: 'عرض لوحة أداء شركات التأمين والموظفين',

    // ---- Insurer performance (#60) ----------------------------------------------
    ipHeading: 'أداء شركة التأمين',
    ipIntro:
      'سرعة الاستجابة للعروض، وخدمة المطالبات، وتنافسية السعر، وجودة الخدمة — تُحتسب شهرياً لكل شركة تأمين.',
    ipLookUp: 'استعراض شركة تأمين',
    ipViewButton: 'عرض الأداء',
    ipNoScore: 'لم تُحتسب أي درجة لهذه الشركة بعد.',
    ipComputeNow: 'احتساب الآن',
    ipPeriodOptionalLabel: 'تسمية الفترة (اختياري)',
    ipPeriodStartOptionalLabel: 'بداية الفترة (اختياري)',
    ipPeriodStartHint: 'أول يوم تُحسب عليه الأرقام في هذه الشاشة.',
    ipPeriodEndOptionalLabel: 'نهاية الفترة (اختياري)',
    ipPeriodEndHint: 'آخر يوم تُحسب عليه الأرقام في هذه الشاشة.',
    ipComputeButton: 'احتساب',
    ipComputed: 'جرى احتساب الدرجة.',
    ipComputeError: 'تعذّر احتساب الدرجة.',
    ipLoadError: 'تعذّر تحميل أداء شركة التأمين — حاول مرة أخرى.',
    ipRefusalAct: 'عرض لوحة أداء شركات التأمين',
    ipComputeNote: 'تُحتسب للشركة المختارة أعلاه. اترك الفترة فارغة لاحتساب آخر شهر انتهى بتوقيت الأردن، وهو ما يحتسبه النظام بنفسه كل شهر.',
    ipMostRecentPeriod: 'أحدث فترة: {label} (احتُسبت {computed}).',

    // ---- Employee performance (#61) -----------------------------------------------
    epHeading: 'أداء الموظفين',
    epIntro:
      'العملاء الجدد، والأقساط المكتتبة، والعمولة المحسوبة، ومعدّل التجديد، ومعدّل البيع المتبادل — تُحتسب شهرياً لكل موظف.',
    epLookUp: 'استعراض موظف',
    epEmployeeIdLabel: 'معرّف الموظف',
    epViewButton: 'عرض الأداء',
    epNoRecord: 'لم يُحتسب أي سجل لهذا الموظف بعد.',
    epComputeNow: 'احتساب الآن',
    epComputeButton: 'احتساب',
    epPremiumWrittenJod: 'الأقساط المكتتبة في الشهر (دينار أردني)',
    epCommissionEarnedJod: 'العمولة المحسوبة (دينار أردني)',
    epComputed: 'جرى احتساب السجل.',
    epComputeError: 'تعذّر احتساب السجل.',
    epLoadError: 'تعذّر تحميل أداء الموظف — حاول مرة أخرى.',
    epMostRecentPeriod: 'أحدث فترة: {period}.',
    epDashMeaning: 'الشَّرطة تعني أنه لم تتوفَّر نتائج لتقييم تلك الفترة، وليست صفرًا محسوبًا.',
    epRefusalAct: 'عرض لوحة أداء الموظفين',
    epComputeNote: 'تُحتسب للموظف المختار أعلاه. اترك الفترة فارغة لاحتساب آخر شهر انتهى بتوقيت الأردن، وهو ما يحتسبه النظام بنفسه كل شهر.',

    // ---- Portfolio analysis (#62) --------------------------------------------------
    paHeading: 'تحليل المحفظة',
    paIntro:
      'المحفظة الصادرة، موزَّعة حسب فرع التأمين وشركة التأمين وشريحة العملاء والتوزيع الجغرافي (فرع المكتب).',
    paNone: 'لا توجد وثائق صادرة بعد.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. ⛔ A chart's title says what it
       ANSWERS, not what it plots: «حسب فرع التأمين» names the column, and a reader
       who opened a dashboard came with a question. */
    paChartLineQuestion: 'أين تتركّز محفظتك بين فروع التأمين؟',
    paChartInsurerQuestion: 'أيّ شركات التأمين تحمل أكبر قسط؟',
    paChartSegmentQuestion: 'كم من محفظتك شركات وكم أفراد؟',
    paChartGeographyQuestion: 'أين وثائقك على الخريطة؟',
    paChartNoPolicies: 'لا وثائق في هذا التقسيم بعد. تظهر هنا فور إصدار أول وثيقة.',
    paByLine: 'حسب فرع التأمين',
    paByInsurer: 'حسب شركة التأمين',
    paByClientSegment: 'حسب شريحة العملاء',
    paByGeography: 'حسب التوزيع الجغرافي (فرع المكتب)',
    paLoadError: 'تعذّر تحميل تحليل المحفظة — حاول مرة أخرى.',
    paRefusalAct: 'عرض تحليل المحفظة',

    // ---- Profitability analysis (#63) -------------------------------------------------
    praHeading: 'تحليل الربحية',
    praIntro:
      'العمولة بعد المردود مقابل تكلفة الخدمة (مدفوعات تسوية المطالبات، وهي أقرب مؤشر متاح لتكلفة الخدمة) حسب فرع التأمين وشريحة العملاء.',
    praNone: 'لا توجد وثائق مكتتبة بعد.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. A chart's title is the QUESTION. */
    praChartIncomeCostQuestion: 'هل عمولة كلّ فرع تغطّي كلفة خدمته؟',
    praChartNetShareQuestion: 'من أين يأتي صافي ربحك؟',
    praChartNetShareCaption: 'الفروع الرابحة وحدها. الخاسرة في الجدول أدناه بإشارتها.',
    praChartSegmentQuestion: 'أيّ شريحة عملاء أفضل تغطيةً لكلفتها؟',
    praChartNoRows: 'لا صفوف في هذا التقسيم بعد. تظهر هنا فور تسجيل أوّل عمولة.',
    praChartNoProfitableLine: 'لا فرع رابح بعد. الجدول أدناه يعرض كلّ الفروع بإشارتها.',
    praByLine: 'حسب فرع التأمين',
    praByClientSegment: 'حسب شريحة العملاء',
    praColClaims: 'المطالبات',
    praColCommissionIncome: 'العمولة بعد المردود (دينار أردني)',
    praColCostToServe: 'تكلفة الخدمة (دينار أردني)',
    praColNetProfitability: 'صافي الربحية (دينار أردني)',
    praLoadError: 'تعذّر تحميل تحليل الربحية — حاول مرة أخرى.',
    praRefusalAct: 'عرض تحليل الربحية',

    // ---- Strategic planning inputs (#65) --------------------------------------------
    pexHeading: 'مدخلات التخطيط الاستراتيجي',
    pexIntro:
      'حزمة مدخلات قابلة للتصدير تجمع صورة المحفظة ودرجات أداء شركات التأمين لفترة واحدة.',
    pexMarketPeriodLabel: 'فترة السوق (اختياري)',
    pexPortfolioByLine: 'المحفظة — حسب فرع التأمين',
    pexPortfolioByInsurer: 'المحفظة — حسب شركة التأمين',
    pexPortfolioBySegment: 'المحفظة — حسب شريحة العملاء',
    pexPortfolioByGeography: 'المحفظة — حسب التوزيع الجغرافي (فرع المكتب)',
    pexNoInsurerScores: 'لا توجد درجات أداء لشركات التأمين في هذه الفترة بعد.',
    pexGenerateButton: 'إنشاء التصدير',
    pexMarketHeading: 'السوق — أداء شركات التأمين ({period})',
    pexGeneratingButton: 'جارٍ الإنشاء…',
    pexExportError: 'تعذّر إنشاء التصدير — حاول مرة أخرى.',
    pexLoading: 'جارٍ التحميل…',
    pexNoPolicies: 'لا توجد وثائق صادرة بعد.',
    pexRefusalAct: 'تصدير أرقام التخطيط الاستراتيجي',
    pexPeriodNote: 'اتركه فارغاً لاحتساب آخر شهر انتهى بتوقيت الأردن. بيانات المحفظة تعكس دائماً الدفتر الحالي بغضّ النظر عن الفترة.',

    // ---- Executive Dashboard — CONVERTED, not rewritten ----------------
    // This screen was already bilingual via inline ternaries; the Arabic
    // below is that text moved verbatim. Keys are generated from the
    // English, hence the mechanical names.
    execCouldNotLoadTheExecutive: 'تعذّر تحميل لوحة الإدارة التنفيذية — حاول مرة أخرى.',
    execRefusalAct: 'عرض اللوحة التنفيذية',
    execPeriodAsOf: 'الفترة {period} · كما في {asOf}',
    execExecutiveDashboard: 'لوحة الإدارة التنفيذية',
    execTheSalesPolicyClaimsFinancial:
      'ملخّص تنفيذي يجمع لوحات المبيعات والوثائق والمطالبات والمالية والالتزام. كل رقم مأخوذ كما هو من لوحته الأصلية — لا يُعاد احتسابه هنا، حتى لا يختلف الملخّص عمّا يلخّصه.',
    execBranchId: 'اعرض فرعاً واحداً للمكتب فقط',
    execInsuranceLine: 'فرع التأمين',
    execAsOf: 'كما في تاريخ',
    execAsOfHint: 'تُعرض أرقام اللوحة كما كانت في هذا التاريخ.',
    execApplyFilters: 'تطبيق المرشّحات',
    execSales: 'المبيعات',
    execNewLeads: 'عملاء محتملون جدد',
    execConversionRate: 'معدّل التحويل',
    execCommissionIncomeJod: 'العمولة المحسوبة في المدة (دينار أردني)',
    execPolicy: 'الوثائق',
    execActivePolicies: 'وثائق سارية',
    execExpiringSoon: 'وثائق تقترب من الانتهاء',
    execClaims: 'المطالبات',
    execOpenClaims: 'مطالبات مفتوحة',
    execOutstandingClaimsValueJod: 'قيمة المطالبات القائمة (دينار أردني)',
    execFinancial: 'المالية',
    execReceivablesOutstandingJod: 'ذمم مدينة قائمة (دينار أردني)',
    execPayablesToInsurersJod: 'مستحقات للمؤمِّنين (دينار أردني)',
    execCompliance: 'الالتزام',
    /*
     * ── 🔴 MESSAGE 77 PART 3, ROW 42 — THE FIVE CHARTS' OWN WORDS. ──
     *
     * ⚠️ EVERY TITLE IS A QUESTION, which is the one thing the walk PRAISED about a board:
     * «العناوين أسئلة جيّدة («كم من عملائك المحتملين صاروا مرتقبين؟»)». A reader who can answer
     * the title from the picture has read the chart; one facing «المطالبات» has to work out what
     * it is telling them first.
     *
     * ⚠️ AND EVERY EMPTY SENTENCE SAYS WHAT IS MISSING AND WHY, never «لا توجد بيانات» —
     * `ChartFrame` refuses a default for exactly that reason: «a caller that cannot say what an
     * empty chart means has not decided what the chart is for».
     */
    execChartTrendQuestion: 'كيف تحرّك العمل خلال اثني عشر شهراً؟',
    execChartTrendCaption:
      'الأقساط المكتتَبة حسب شهر بدء التغطية، وعدد المطالبات حسب شهر الإبلاغ.',
    /*
     * 🔴 WALK 2 ROW 5 — the two halves of the caption above, one per frame.
     *
     * The chart it described became two (a count cannot share an axis with six figures of JOD),
     * and its caption already had exactly two clauses — one about each series, separated by a
     * «و». ⛔ So neither sentence is written: each is a span of the shipped one, with its own
     * full stop. `execChartTrendCaption` itself is KEPT: nine other boards copy this one, and a
     * key removed is a key the next board cannot reach for.
     */
    execChartTrendPremiumCaption: 'الأقساط المكتتَبة حسب شهر بدء التغطية.',
    execChartTrendClaimsCaption: 'عدد المطالبات حسب شهر الإبلاغ.',
    execChartTrendEmpty:
      'لا وثيقة بدأت ولا مطالبة وردت في الاثني عشر شهراً الماضية، فلا اتجاه بعد.',
    execChartPremiumWritten: 'الأقساط المكتتَبة',
    execChartClaimsNotified: 'المطالبات المُبلَّغة',
    execChartColMonth: 'الشهر',

    execChartLossRatioQuestion: 'أيُّ فروع التأمين يكلّفك أكثر ممّا يأتي به؟',
    execChartLossRatioCaption: 'نسبة الخسارة لكل فرع تأمين في هذه الفترة.',
    execChartLossRatioEmpty:
      'لا قسط ولا مطالبة على أيّ فرع في هذه الفترة، فلا نسبة خسارة تُحسَب.',
    execChartColLine: 'فرع التأمين',
    execChartColRatio: 'نسبة الخسارة',

    execChartPremiumShareQuestion: 'كم من أقساطك أعمال جديدة وكم تجديد؟',
    execChartPremiumShareCaption: 'الأقساط المكتتَبة في هذه الفترة، مقسومة على مصدرها.',
    execChartPremiumShareEmpty: 'لم يُكتتَب قسط في هذه الفترة، فلا قسمة تُعرَض.',
    execChartNewBusiness: 'أعمال جديدة',
    execChartRenewal: 'تجديد',
    execChartColKind: 'المصدر',
    execChartColPremium: 'القسط',

    execChartFunnelQuestion: 'كم من عملائك المحتملين صاروا مرتقبين؟',
    execChartFunnelCaption: 'العملاء المحتملون في هذه الفترة، وكم منهم تحوّل.',
    execChartFunnelEmpty: 'لم يصل عميل محتمل في هذه الفترة، فلا قمع يُرسَم.',
    execChartConvertedToProspect: 'تحوّلوا إلى مرتقبين',
    execChartColStage: 'المرحلة',
    execChartColCount: 'العدد',

    execChartAgeingQuestion: 'منذ متى والمطالبات المفتوحة مفتوحة؟',
    execChartAgeingCaption: 'المطالبات المفتوحة حسب عدد الأيام منذ الإبلاغ عنها.',
    execChartAgeingEmpty: 'لا مطالبة مفتوحة الآن، فلا أعمار تُحسَب.',
    execChartColBucket: 'الشريحة',
    execChartColValue: 'القيمة',
    execOpenDataSubjectRequests: 'طلبات أصحاب البيانات المفتوحة',
    execOpenComplianceExceptions: 'استثناءات التزام مفتوحة',
    execExceptionsOpenAmlCftAlerts:
      'الاستثناءات = تنبيهات غسل الأموال المفتوحة + سجل الاختراقات المفتوح.',
  },
  EN: {
    /* DERIVED: `commonCurrentLabel` with its trailing colon dropped — the same run of
       characters. The source is used INLINE before a figure, where the colon belongs; a
       column header takes the words alone. No word was written. */
    commonCurrentHeading: 'Current',

    dashBranchPlacingOfficerLabel: 'Branch of the placing officer',
    dashBranchCustomerFileOwnerLabel: 'Branch of the customer file owner',
    dashBranchLeadFileOwnerLabel: 'Branch of the lead or prospect file owner',
    dashBranchEmployeeSelfLabel: 'Branch of the employee',
    dashInsuranceLineLabel: 'Insurance line',
    dashInsurerIdLabel: 'Show one insurance company only',
    dashPeriodLabel: 'Period label',
    dashPeriodStart: 'Period start',
    dashPeriodStartHint: 'The first day sales figures are calculated from.',
    dashPeriodEnd: 'Period end',
    dashPeriodEndHint: 'The last day sales figures are calculated to.',
    dashPeriodLabelPlaceholder: 'e.g. 2026-08',
    dashApplyFilters: 'Apply filters',
    dashAsOf: 'As of',
    dashAsOfDateAria: 'As of date',
    dashDatePlaceholder: 'YYYY-MM-DD',
    dashMonthPlaceholder: 'YYYY-MM',
    dashLoading: 'Loading…',
    commonStatusLabel: 'Status:',
    commonCurrentLabel: 'Current:',
    // Item 5 batch 1, violation 1 — see the Arabic block for why these are two sentences and not one.
    dashFigureDuringPeriod: 'during {period}',
    dashFigureAsOf: 'as of {at}',
    provGeneratedAt: 'Generated {at}.',
    dcmpSelfApprovalViolations: 'Self-approval violations',
    dcmpScanAsOf: '(as of {at})',
    dcmpNoScanYet: '(no scan has run yet)',
    slaDashDueSoonMeaning: '“Due soon” = unresolved and due within {window}.',
    slaDashBreachRateMeaning: 'Breach rate = late-or-breached over all timers that have reached a deadline.',
    provAsOf: 'Figures as of {at}.',
    provGeneratedAtWithPeriod: 'Generated {at} — market period {period}.',
    provPeriod: 'Period {period} ({from} to {to}).',
    dashNoData: 'No data.',
    dashColGroup: 'Group',
    dashColKey: 'Key',
    dashColPolicies: 'Policies',
    dashTotalIssuedPremium: 'Total issued premium (JOD)',
    dashColPeriod: 'Period',
    dashHistory: 'History',

    kpiHeading: 'General KPI Dashboard',
    kpiIntro:
      'A live, book-wide snapshot across every module — Sales, Policy, Claims, Finance, Customer Service, and Compliance & Risk.',
    kpiSales: 'Sales',
    kpiLeads: 'Leads',
    kpiProspects: 'Prospects',
    kpiOpportunities: 'Opportunities',
    kpiPolicy: 'Policy',
    kpiClaims: 'Claims',
    kpiFinance: 'Finance',
    kpiCustomerService: 'Customer Service',
    kpiComplianceRisk: 'Compliance & Risk',
    kpiCustomers: 'Customers',
    kpiTotalIssuedPremium: 'Total issued premium (JOD)',
    kpiOutstandingInvoiced: 'Outstanding invoiced (JOD)',
    kpiCommissionThisMonth: 'Commission calculated this month (JOD)',
    kpiOpenServiceRequests: 'Open service requests',
    kpiOpenRiskItems: 'Open risk register items',
    kpiOpenIncidents: 'Open incidents',
    kpiOpenAuditFindings: 'Open internal audit findings',
    kpiColStatus: 'Status',
    kpiColCount: 'Count',
    kpiNone: 'No records yet.',
    kpiLoadError: 'Could not load the KPI dashboard — try again.',
    kpiRefusalAct: 'view the KPI dashboard',

    spHeading: 'Sales Performance',
    spIntro:
      'New prospects qualified against quota, per Sales/Relationship Officer or per branch/team.',
    spLookUp: 'Look up performance',
    spOwnerUserIdLabel: 'Show the book of one officer only',
    spPeriodOptionalLabel: 'Period label (optional — defaults to the current period)',
    spViewButton: 'View performance',
    spNoTarget: 'No target set for the current period yet.',
    spTargetNewProspects: 'Target — new prospects',
    spPickFirst: 'Pick an employee or a branch above.',
    spActualNewProspects: 'Actual — new prospects',
    spActualNewLeads: 'Actual — new leads',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    spChartFunnelQuestion: 'How many of your leads became prospects in this period?',
    spChartTargetQuestion: 'Where are you against your target?',
    spChartNoActivity: 'No activity recorded in this period yet.',
    spRingCaption: '{actual} of {target}',
    spAchievement: 'Achievement',
    spLoadError: 'Could not load sales performance — try again.',
    spTargetRevised: 'Target revised.',
    spTargetSet: 'Target set.',
    spReviseTarget: 'Revise the target',
    spSetTarget: 'Set the target',
    spSaveTargetError: 'Could not save the target.',
    spReviseButton: 'Revise target',
    spSetButton: 'Set target',
    spRefusalAct: 'view sales performance',
    spPeriodRange: 'Period {label} ({from} to {to}).',

    dsalHeading: 'Sales Dashboard',
    dsalIntro:
      'New leads and conversion rate, premium written (new vs. renewal), commission calculated, and cross-sell/up-sell opportunity conversion. Defaults to the current calendar month.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    dsalChartFunnelQuestion: 'How many of your leads became prospects?',
    dsalChartPremiumQuestion: "How much of the period's premium is new business, and how much renewal?",
    dsalChartCrossUpQuestion: 'Cross-sell and up-sell: how many offered, how many converted?',
    dsalChartNoLeads: 'No leads in this period. Change the period, or add a lead.',
    dsalChartNoPremium: 'No premium written in this period.',
    dsalChartNoCrossUp: 'No cross-sell or up-sell opportunities in this period.',
    dsalChartNoRate: 'No conversion rate — there were no leads in the period.',
    dsalNewLeads: 'New leads',
    dsalConvertedToProspect: 'Converted to Prospect',
    dsalConversionRate: 'Conversion rate',
    dsalPremiumWritten: 'Premium written',
    dsalNewBusiness: 'New business (JOD)',
    dsalRenewal: 'Renewal (JOD)',
    dsalTotal: 'Total (JOD)',
    dsalCommissionIncome: 'Commission calculated in the period',
    dsalCrossSellConversion: 'Cross-sell conversion',
    dsalUpSellConversion: 'Up-sell conversion',
    dsalOpportunities: 'Opportunities',
    dsalConverted: 'Converted',
    dsalRecommendations: 'Recommendations',
    dsalLoadError: 'Could not load the Sales Dashboard — try again.',
    dsalRefusalAct: 'view the sales dashboard',

    dpolHeading: 'Policy Dashboard',
    dpolIntro:
      'Active policies and expiring policies are a live snapshot as of now (the renewal window applies to expiring policies only). New policies issued and cancelled policies (with reasons) are scoped to the selected period, which defaults to the current calendar month.',
    dpolBeforeIssuance: '{customer} — before issuance',
    dpolRenewalWindowLabel: 'Renewal window (days)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    dpolChartBookQuestion: 'What does your book look like today?',
    dpolChartBookCaption: 'Renewal window: {days} days',
    dpolChartCancelReasonQuestion: 'Why are policies cancelled?',
    dpolChartCancelLineQuestion: 'Which lines did the cancellations come from?',
    dpolChartNoPolicies: 'No policies in force in this scope.',
    dpolChartNoCancellations: 'No cancellations in this period.',
    dpolActivePolicies: 'Active policies',
    dpolExpiringPolicies: 'Expiring policies (within renewal window)',
    dpolNewIssued: 'New policies issued',
    dpolCancelled: 'Cancelled policies',
    dpolNoCancellations: 'No cancellations in this period.',
    dpolColPolicy: 'Policy',
    dpolColLine: 'Line',
    dpolColReason: 'Reason',
    dpolColCancelledAt: 'Cancelled at',
    dpolLoadError: 'Could not load the Policy Dashboard — try again.',
    dpolRefusalAct: 'view the policy dashboard',
    dpolPeriodRange: 'Period {label} ({from} – {to}).',

    dclmHeading: 'Claims Dashboard',
    dclmIntro:
      'Every metric here is a live snapshot as of a reference date (default today) — open vs. closed claims, outstanding claims value, claims ageing, and loss ratio by client/line/insurer.',
    dclmOpenVsClosed: 'Open vs. closed claims',
    dclmOpen: 'Open',
    dclmClosed: 'Closed',
    dclmOutstandingValue: 'Outstanding claims value',
    dclmAgeing: 'Claims ageing (open claims)',
    dclmAgeingFromWhen:
      'Age is counted from the day the claim was registered to the reference date.',
    dclmLossRatio: 'Loss ratio',
    dclmColClaims: 'Claims (JOD)',
    dclmColPremium: 'Premium (JOD)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    dclmChartLossRatioQuestion: 'Which lines cost more than they earn?',
    dclmChartNoLossRatio: 'No loss ratios computed for this scope yet.',
    dclmColRatio: 'Ratio',
    dclmByClient: 'By client',
    dclmByLine: 'By insurance line',
    dclmByInsurer: 'By insurer',
    dclmLoadError: 'Could not load the Claims Dashboard — try again.',
    dclmRefusalAct: 'view the claims dashboard',
    dclmAgeing0To30: '0-30 days',
    dclmAgeing31To60: '31-60 days',
    dclmAgeing61To90: '61-90 days',
    dclmAgeing90Plus: '90+ days',

    dfinHeading: 'Financial Dashboard',
    dfinIntro:
      'Receivables and payables are a point-in-time snapshot as of a reference date (default today). Commission and profitability are current-state and ignore the reference date.',
    dfinReceivables: 'Receivables (ageing)',
    dfinPayables: 'Payables to insurers',
    dfinCommissionIncome: 'Commission on all policies to date',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    dfinChartAgeingQuestion: 'How much of what you are owed is old?',
    dfinChartOwedVsOwingQuestion: 'What you are owed against what you owe',
    dfinChartCommissionQuestion: 'How much of the calculated commission has not been received?',
    dfinChartNothingOwed: 'Nothing outstanding today. It appears here as soon as an invoice goes unpaid.',
    dfinChartNoCommission: 'No commission recorded for this period yet.',
    dfinEarned: 'Calculated',
    dfinOutstanding: 'Not received',
    dfinPaid: 'Received',
    dfinProfitability: 'Profitability',
    dfinColPremium: 'Premium (JOD)',
    dfinColClaims: 'Claims (JOD)',
    dfinColCommission: 'Commission after returns (JOD)',
    dfinColNetPosition: 'Net position (JOD)',
    dfinByLine: 'By line',
    dfinOutstandingCount: 'Outstanding ({count})',
    dfinRemittedCount: 'Remitted ({count})',
    dfinByClientSegment: 'By client segment',
    dfinLoadError: 'Could not load the Financial Dashboard — try again.',
    dfinRefusalAct: 'view the financial dashboard',

    dcmpHeading: 'Compliance Dashboard',
    dcmpIntro:
      'A live, current-state rollup — KYC status, complaints by status/category, compliance exceptions (open AML alerts and the latest self-approval scan), regulatory filing status, open DSRs, breach-register status, and the DPIA backlog. Branch scoping applies only to KYC, complaints, DSRs, and AML alerts — the regulatory calendar, breach register, and DPIA screenings carry no branch/owner dimension.',
    dcmpExceptions: 'Compliance exceptions',
    dcmpOpenAmlAlerts: 'Open AML/CFT alerts',
    dcmpRegulatoryFiling: 'Regulatory filing / report status',
    dcmpSubmitted: 'Submitted',
    dcmpPending: 'Pending',
    dcmpOverdue: 'Overdue',
    dcmpOpenDsrs: 'Open DSRs',
    dcmpBreachRegister: 'Breach-register status',
    dcmpDpiaBacklog: 'DPIA backlog',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    dcmpChartKycQuestion: 'Where does your office stand on know-your-customer?',
    dcmpChartComplaintStateQuestion: 'How many complaints are still open?',
    dcmpChartComplaintCategoryQuestion: 'What do your customers complain about most?',
    dcmpChartAmlQuestion: 'Which monitoring pattern raises the most alerts?',
    dcmpChartDsrQuestion: 'Where do data subject requests stand?',
    dcmpChartBreachQuestion: 'Where do the recorded incidents stand?',
    dcmpChartDpiaQuestion: 'How did the impact assessments close?',
    dcmpCategoryNone: 'No category',
    dcmpChartNoRows: 'No rows in this breakdown yet.',
    dcmpChartCountColumn: 'Count',
    dcmpKycStatus: 'KYC status',
    dcmpComplaintsByStatus: 'Complaints by status',
    dcmpComplaintsByCategory: 'Complaints by category',
    dcmpAmlByPattern: 'AML alerts by pattern type',
    dcmpByStatus: 'By status',
    dcmpByOutcome: 'By outcome',
    dcmpLoadError: 'Could not load the Compliance Dashboard — try again.',
    dcmpRefusalAct: 'view the compliance dashboard',

    diepHeading: 'Insurer & Employee Performance Dashboard',
    diepIntro:
      "Insurer performance score across 4 axes (backlog #60) and employee KPI achievement (backlog #61) for one period. Insurer ID scopes the insurer table to a single insurer's already-computed score; branch scoping applies only to employee performance — an insurer's score is a book-wide figure with no branch dimension. Neither table has an insurance-line dimension of its own.",
    diepInsurerIdScopedLabel: 'Insurer ID (insurer table only)',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    diepChartInsurerQuestion: 'Which insurers serve you best?',
    diepChartEmployeeQuestion: 'Who writes the most, and how much commission did it bring?',
    diepChartRatesQuestion: 'Who renews, and who cross-sells?',
    diepInsurerSection: 'Insurer performance (4 axes)',
    diepNoInsurerScores: 'No insurer scores computed for this period yet.',
    diepColInsurer: 'Insurer',
    diepQuoteResponse: 'Quote response',
    diepClaimsService: 'Claims service',
    diepPrice: 'Price',
    diepServiceQuality: 'Service quality',
    diepEmployeeSection: 'Employee KPI achievement',
    diepNoEmployeeRecords: 'No employee performance records computed for this period yet.',
    diepColEmployee: 'Employee',
    diepNewClients: 'New clients',
    diepPremiumWritten: 'Premium written',
    diepCommissionEarned: 'Commission calculated',
    diepRenewalRate: 'Renewal rate',
    diepCrossSellRate: 'Cross-sell rate',
    diepLoadError: 'Could not load the Insurer & Employee Performance Dashboard — try again.',
    diepListInsurerScores: 'the insurer scores',
    diepListEmployeeRecords: 'the employee performance records',
    diepRefusalAct: 'view the insurer and employee performance dashboard',

    ipHeading: 'Insurer Performance',
    ipIntro:
      'Quote-response speed, claims service, price competitiveness, and service quality, scored monthly per insurer.',
    ipLookUp: 'Look up an insurer',
    ipViewButton: 'View performance',
    ipNoScore: 'No score has been computed yet for this insurer.',
    ipComputeNow: 'Compute now',
    ipPeriodOptionalLabel: 'Period label (optional)',
    ipPeriodStartOptionalLabel: 'Period start (optional)',
    ipPeriodStartHint: 'The first day the figures on this screen are calculated from.',
    ipPeriodEndOptionalLabel: 'Period end (optional)',
    ipPeriodEndHint: 'The last day the figures on this screen are calculated to.',
    ipComputeButton: 'Compute',
    ipComputed: 'Score computed.',
    ipComputeError: 'Could not compute the score.',
    ipLoadError: 'Could not load insurer performance — try again.',
    ipRefusalAct: 'view the insurer performance dashboard',
    ipComputeNote: 'Scored for the insurer chosen above. Leave the period blank to score the last month that ended in Jordan time, which the system scores by itself every month.',
    ipMostRecentPeriod: 'Most recent period: {label} (computed {computed}).',

    epHeading: 'Employee Performance',
    epIntro:
      'New clients, premium written, commission calculated, renewal rate, and cross-sell rate, scored monthly per employee.',
    epLookUp: 'Look up an employee',
    epEmployeeIdLabel: 'Employee ID',
    epViewButton: 'View performance',
    epNoRecord: 'No record has been computed yet for this employee.',
    epComputeNow: 'Compute now',
    epComputeButton: 'Compute',
    epPremiumWrittenJod: 'Premium written (JOD)',
    epCommissionEarnedJod: 'Commission calculated (JOD)',
    epComputed: 'Record computed.',
    epComputeError: 'Could not compute the record.',
    epLoadError: 'Could not load employee performance — try again.',
    epMostRecentPeriod: 'Most recent period: {period}.',
    epDashMeaning: 'A dash means no outcomes existed to rate that period, not a computed 0%.',
    epRefusalAct: 'view the employee performance dashboard',
    epComputeNote: 'Scored for the employee chosen above. Leave the period blank to score the last month that ended in Jordan time, which the system scores by itself every month.',

    paHeading: 'Portfolio Analysis',
    paIntro:
      'The issued book, broken down by line, insurer, client segment, and geography (branch).',
    paNone: 'No issued policies yet.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    paChartLineQuestion: 'Where is your book concentrated across lines?',
    paChartInsurerQuestion: 'Which insurers carry the largest premium?',
    paChartSegmentQuestion: 'How much of your book is corporate, and how much individual?',
    paChartGeographyQuestion: 'Where are your policies?',
    paChartNoPolicies:
      'No policies in this breakdown yet. They appear here as soon as the first one is issued.',
    paByLine: 'By line',
    paByInsurer: 'By insurer',
    paByClientSegment: 'By client segment',
    paByGeography: 'By geography (branch)',
    paLoadError: 'Could not load portfolio analysis — try again.',
    paRefusalAct: 'view the portfolio analysis',

    praHeading: 'Profitability Analysis',
    praIntro:
      'Commission after returns vs. cost-to-serve (claims settlement payouts, the closest existing signal for servicing cost) by line and by client segment.',
    praNone: 'No written policies yet.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    praChartIncomeCostQuestion: "Does each line's commission cover what it costs to serve?",
    praChartNetShareQuestion: 'Where does your net profit come from?',
    praChartNetShareCaption:
      'Profitable lines only. Loss-making ones are in the table below, with their sign.',
    praChartSegmentQuestion: 'Which client segment best covers its cost?',
    praChartNoRows: 'No rows in this breakdown yet. They appear once the first commission is recorded.',
    praChartNoProfitableLine: 'No profitable line yet. The table below shows every line with its sign.',
    praByLine: 'By line',
    praByClientSegment: 'By client segment',
    praColClaims: 'Claims',
    praColCommissionIncome: 'Commission after returns (JOD)',
    praColCostToServe: 'Cost to serve (JOD)',
    praColNetProfitability: 'Net profitability (JOD)',
    praLoadError: 'Could not load profitability analysis — try again.',
    praRefusalAct: 'view the profitability analysis',

    pexHeading: 'Strategic Planning Inputs',
    pexIntro:
      'An exportable input pack pairing the portfolio picture with insurer performance scores for one period.',
    pexMarketPeriodLabel: 'Market period (optional)',
    pexPortfolioByLine: 'Portfolio — by line',
    pexPortfolioByInsurer: 'Portfolio — by insurer',
    pexPortfolioBySegment: 'Portfolio — by client segment',
    pexPortfolioByGeography: 'Portfolio — by geography (branch)',
    pexNoInsurerScores: 'No insurer performance scores for this period yet.',
    pexGenerateButton: 'Generate export',
    pexMarketHeading: 'Market — insurer performance ({period})',
    pexGeneratingButton: 'Generating…',
    pexExportError: 'Could not generate the export — try again.',
    pexLoading: 'Loading…',
    pexNoPolicies: 'No issued policies yet.',
    pexRefusalAct: 'export the strategic planning figures',
    pexPeriodNote: 'Leave blank to score the last month that ended in Jordan time. Portfolio data is always the current book, regardless of period.',

    // ---- Executive Dashboard — CONVERTED, not rewritten ----------------
    // This screen was already bilingual via inline ternaries; the Arabic
    // below is that text moved verbatim. Keys are generated from the
    // English, hence the mechanical names.
    execCouldNotLoadTheExecutive: 'Could not load the Executive Dashboard — try again.',
    execRefusalAct: 'view the executive dashboard',
    execPeriodAsOf: 'Period {period} · as of {asOf}',
    execExecutiveDashboard: 'Executive Dashboard',
    execTheSalesPolicyClaimsFinancial:
      'The Sales, Policy, Claims, Financial and Compliance dashboards rolled up. Every figure is lifted verbatim from the dashboard that produced it — nothing is recalculated here, so the summary can never disagree with what it summarises.',
    execBranchId: 'Show one branch only',
    execInsuranceLine: 'Insurance line',
    execAsOf: 'As of',
    execAsOfHint: 'Dashboard figures are shown as they stood on this date.',
    execApplyFilters: 'Apply filters',
    execSales: 'Sales',
    execNewLeads: 'New leads',
    execConversionRate: 'Conversion rate',
    execCommissionIncomeJod: 'Commission calculated in the period (JOD)',
    execPolicy: 'Policy',
    execActivePolicies: 'Active policies',
    execExpiringSoon: 'Expiring soon',
    execClaims: 'Claims',
    execOpenClaims: 'Open claims',
    execOutstandingClaimsValueJod: 'Outstanding claims value (JOD)',
    execFinancial: 'Financial',
    execReceivablesOutstandingJod: 'Receivables outstanding (JOD)',
    execPayablesToInsurersJod: 'Payables to insurers (JOD)',
    execCompliance: 'Compliance',
    execChartTrendQuestion: 'How has the business moved over twelve months?',
    execChartTrendCaption:
      'Premium written by the month cover started, and claims by the month they were notified.',
    execChartTrendEmpty:
      'No policy incepted and no claim was notified in the last twelve months, so there is no trend yet.',
    execChartTrendPremiumCaption: 'Premium written by month of inception.',
    execChartTrendClaimsCaption: 'Claims notified by month of notification.',
    execChartPremiumWritten: 'Premium written',
    execChartClaimsNotified: 'Claims notified',
    execChartColMonth: 'Month',

    execChartLossRatioQuestion: 'Which lines cost you more than they bring in?',
    execChartLossRatioCaption: 'Loss ratio per insurance line for this period.',
    execChartLossRatioEmpty:
      'No premium and no claim on any line this period, so no loss ratio can be computed.',
    execChartColLine: 'Insurance line',
    execChartColRatio: 'Loss ratio',

    execChartPremiumShareQuestion: 'How much of your premium is new business, and how much renewal?',
    execChartPremiumShareCaption: 'Premium written this period, split by where it came from.',
    execChartPremiumShareEmpty: 'No premium was written this period, so there is no split to show.',
    execChartNewBusiness: 'New business',
    execChartRenewal: 'Renewal',
    execChartColKind: 'Source',
    execChartColPremium: 'Premium',

    execChartFunnelQuestion: 'How many of your leads became prospects?',
    execChartFunnelCaption: 'Leads that arrived this period, and how many converted.',
    execChartFunnelEmpty: 'No lead arrived this period, so there is no funnel to draw.',
    execChartConvertedToProspect: 'Converted to prospects',
    execChartColStage: 'Stage',
    execChartColCount: 'Count',

    execChartAgeingQuestion: 'How long have the open claims been open?',
    execChartAgeingCaption: 'Open claims by the number of days since they were notified.',
    execChartAgeingEmpty: 'No claim is open right now, so there are no ages to compute.',
    execChartColBucket: 'Bucket',
    execChartColValue: 'Value',
    execOpenDataSubjectRequests: 'Open data-subject requests',
    execOpenComplianceExceptions: 'Open compliance exceptions',
    execExceptionsOpenAmlCftAlerts:
      'Exceptions = open AML/CFT alerts + open breach-register entries.',
  },
} as const;
