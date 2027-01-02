// The primary sidebar nav (AppNav.tsx) — on every authenticated screen, so
// the highest-visibility translation target in the whole app. Also carries
// the original item #1 keys (language/switchToArabic/switchToEnglish/
// signOut), unchanged from the first dictionary. signedInAs/noRoleAssigned
// went with the sidebar footer block the navbar profile menu replaced.
export const NAV = {
  AR: {
    language: 'اللغة',
    switchToArabic: 'العربية',
    switchToEnglish: 'English',
    signOut: 'تسجيل الخروج',
    navPrimaryAria: 'التنقّل الرئيسي',
    /*
     * THE RAIL'S COLLAPSE CONTROL — owner message 65 §3. Engineer-written (decision 180 ruling 1)
     * and registered in `docs/arabic-written-by-engineer.md`; measured first, no shipping string
     * anywhere names folding a sidebar.
     *
     * ⚠️ TWO KEYS, NOT ONE. The control's accessible name has to say what pressing it WILL do,
     * and that is the opposite sentence in each state. One key would make it announce «collapse»
     * while it expands.
     */
    navCollapseRail: 'طيّ القائمة الجانبية',
    navExpandRail: 'توسيع القائمة الجانبية',
    navOpenMenu: 'القائمة',
    navCloseMenu: 'أغلق القائمة',
    navbarAria: 'الحساب والإعدادات',
    themeLabel: 'المظهر',
    themeLight: 'فاتح',
    themeDark: 'داكن',

    navHome: 'الرئيسية',
    navLeads: 'العملاء المحتملون',
    navProspects: 'العملاء المرتقبون',
    navCustomers: 'العملاء',
    navKycQueue: 'قائمة فحص اعرف عميلك',
    navNeedsAssessments: 'تقييمات الاحتياجات',
    navRiskSurveys: 'مسوحات المخاطر',
    navInsurancePrograms: 'برامج التأمين',
    navCrossSell: 'البيع المتبادل',
    navUpSell: 'البيع الإضافي',
    navCrm: 'إدارة علاقات العملاء',
    /* RENAMED 2026-10-19: this entry opens `/opportunities`, and calling it the RFQ screen is
     * what made the RFQ list look connected when it had no entry at all. */
    navOpportunitiesMarket: 'الفرص / السوق',
    navRfqs: 'طلبات عروض الأسعار',
    navPolicies: 'الوثائق',
    navClaimsAnalytics: 'تحليلات المطالبات',
    /* DECISION 167/13 — «الفواتير», her own word, sliced from row ١٦٧/١٣ and pinned by
     * `decision-167.strings.test.ts` alongside `invHeading`. ⛔ Its own key rather than a second
     * render of `invHeading`: a nav label and a page title are two sites (decision 157 ruling 2). */
    navInvoices: 'الفواتير',
    navClientAccounting: 'حسابات العملاء',
    navInsurerAccounting: 'حسابات شركات التأمين',
    navPaymentChannels: 'قنوات الدفع',
    navBankReconciliation: 'التسوية البنكية',
    navFinancialReport: 'التقرير المالي',
    navCustomerRequests: 'طلبات العملاء',
    navComplaints: 'الشكاوى',
    navCommunications: 'المراسلات',
    navFeedback: 'آراء العملاء',
    navRetention: 'الاحتفاظ بالعملاء',
    navSlaDashboard: 'لوحة اتفاقيات مستوى الخدمة',
    navConsent: 'الموافقات',
    // 🔴 Owner decision 189 — the office's own consent text. Engineer Arabic, registered.
    navConsentText: 'نصّ الموافقة',
    navDsr: 'طلبات أصحاب البيانات',
    navRetentionDisposal: 'الاحتفاظ والإتلاف',
    navCrossBorderTransfer: 'النقل عبر الحدود',
    navDataSharing: 'مشاركة البيانات',
    navDpiaScreening: 'فحص تقييم أثر حماية البيانات',
    navNotices: 'الإشعارات',
    navRopa: 'سجل أنشطة المعالجة',
    navDpoWorkspace: 'مساحة عمل مسؤول حماية البيانات',
    navAmlMonitoring: 'مراقبة غسل الأموال',
    navWatchlistSync: 'مزامنة القوائم الرقابية',
    navRegulatoryCompliance: 'الالتزام التنظيمي',
    navOperationalPiRisk: 'المخاطر التشغيلية ومخاطر المسؤولية المهنية',
    navIncidentManagement: 'إدارة الحوادث',
    navInternalControls: 'الضوابط الداخلية',
    navInternalAuditFindings: 'نتائج التدقيق الداخلي',
    navWorkingCalendar: 'تقويم العمل',
    navAuditTrail: 'سجل التدقيق',
    navKpiDashboard: 'لوحة مؤشرات الأداء',
    navSalesPerformance: 'أداء المبيعات',
    navSalesDashboard: 'لوحة المبيعات',
    navPolicyDashboard: 'لوحة الوثائق',
    navClaimsDashboard: 'لوحة المطالبات',
    navFinancialDashboard: 'اللوحة المالية',
    navComplianceDashboard: 'لوحة الالتزام',
    navInsurerEmployeePerformanceDashboard: 'لوحة أداء شركات التأمين والموظفين',
    navInsurerPerformance: 'أداء شركة التأمين',
    navEmployeePerformance: 'أداء الموظف',
    navPortfolioAnalysis: 'تحليل المحفظة',
    navProfitabilityAnalysis: 'تحليل الربحية',
    navPlanningExport: 'مدخلات التخطيط الاستراتيجي',
    navEmployees: 'الموظفون',
    navApprovals: 'الموافقات',
    navWorkHandOvers: 'تسليم العمل لزميل',
    /*
     * ⚠️ UNRENDERED SINCE MESSAGE 74 ROW 3, AND KEPT ON PURPOSE. The national-ID reveal stopped
     * being a sidebar destination — it is an action inside the employee file, and a narrow search
     * `/employees` renders for the reader who cannot open that file. ⛔ Her Arabic is not deleted
     * because a layout changed: this is the `oppListCustomerLabel` precedent, and a ratified string
     * removed is one that has to be re-ratified if the shape ever comes back.
     */
    navEmployeeReveal: 'كشف رقم وطني لموظف',
    navInsurers: 'شركات التأمين',
    navInsurerDirectory: 'دليل شركات التأمين',
    navVendors: 'الموردون',
    navInformationAssets: 'الأصول المعلوماتية',
    navDocuments: 'المستندات',
    navBcpDrPlans: 'خطط استمرارية الأعمال والتعافي من الكوارث',
    navKnowledgeBase: 'قاعدة المعرفة',
    navAccessRecertification: 'إعادة اعتماد الصلاحيات',
    navRenewalCases: 'حالات التجديد',
    // MODULE 18 — register §٧١.
    navRenewalRate: 'نسبة تجديد الوثائق',
    navRenewalWindow: 'موعد بدء تجديد الوثائق',
    navClaims: 'المطالبات',
    navScreeningMatches: 'مطابقات العقوبات',
    navScreeningHealth: 'حالة الفحص',
    navSlaPolicies: 'مُدَد الخدمة',
    navExecutiveDashboard: 'لوحة الإدارة التنفيذية',
    navUserAdmin: 'المستخدمون',
    navCustomerImport: 'استيراد العملاء',
    navEmailIntegration: 'بريد المكتب',
    navProviderOffices: 'مكاتب المنصّة',
    /*
     * OWNER DECISION 135's screen, and the label is HER screen title — decision 173 row 1,
     * «الأرقام القانونية», sliced rather than re-worded. A nav entry whose words differ from the
     * heading it leads to is two names for one screen.
     */
    navProviderLegalValues: 'الأرقام القانونية',
    /* And decision 138's, from decision 173 row 7. */
    navOfficeLegalValues: 'أرقام يقرّرها مكتبك',
    /* OWNER DECISION 126 element 8, label from decision 173 row 13 — her screen title, sliced. */
    navDeclaredActs: 'دفتر الإقرارات',
    navCompanyRecord: 'سجلّ شركتنا',
    navProviderRegisterOffice: 'تسجيل مكتب وساطة',
    navProviderRegisterInsurer: 'تسجيل شركة تأمين',
    navRoleAdmin: 'الأدوار والصلاحيات',
    navDutySegregation: 'الفصل بين المهام',
    navApprovalChains: 'مراحل الموافقة',
    navOrgUnits: 'أقسام المكتب وفروعه',
    navInsuranceLines: 'فروع التأمين',
    navSecurity: 'الأمان',
    navGroupNewBusiness: 'الأعمال الجديدة',
    navGroupClients: 'العملاء',
    navGroupPolicies: 'الوثائق',
    navGroupFinance: 'المالية',
    navGroupService: 'خدمة العملاء',
    navGroupDashboards: 'اللوحات',
    navGroupPerformance: 'الأداء والتحليل',
    navGroupPrivacy: 'الخصوصية وحماية البيانات',
    navGroupCompliance: 'الالتزام والمخاطر',
    navGroupOperations: 'العمليات',
    navGroupAdmin: 'الإدارة',
    navSearchLabel: 'البحث في الأقسام',
    navSearchPlaceholder: 'ابحث في الأقسام',
    navSearchNoResults: 'لا يوجد قسم مطابق. جرّب كلمة أقصر.',
    notifBellAriaEmpty: 'الإشعارات، لا شيء يحتاج إلى انتباه',
    notifBellAriaWithCount: 'الإشعارات، {count} بحاجة إلى انتباه',
    notifPanelAria: 'ما يحتاج إلى انتباهك',
    notifNothingToDo: 'لا شيء يحتاج إلى انتباهك الآن.',
    /*
     * 🔴 WALK 2 ROW 3 — THE LABEL SAYS WHOSE NUMBER THIS IS.
     *
     *   > «المتجاوزة: ١ لهذا الدور، ٨ للمدير، ٠ على اللوحة»
     *
     * One definition now serves the bell and `/sla-dashboard` (see
     * `NotificationRepository.countOverdueSlaTimers`), so the figures agree about WHAT they
     * count. ⚠️ They still differ about HOW MANY, and correctly: `slaTargetsFor` narrows the
     * bell to the escalation targets this reader's own roles name, so a manager and a
     * compliance officer see two subsets of the one book-wide figure the dashboard draws.
     *
     * ⟶ The old label said «المتجاوزة» flat, which is a claim about the BOOK — and the first
     *   thing a reader does with two different book-wide figures is conclude that one of them
     *   is broken. The clause is what makes the smaller number readable.
     */
    notifSlaOverdue: 'مهل متجاوزة مُصعَّدة إلى دورك',
    notifClaimFollowup: 'مطالبات بانتظار رد شركة التأمين',
    notifAmlAlert: 'تنبيهات مراقبة المعاملات المفتوحة',
    notifScreeningMatch: 'نتائج فحص بحاجة إلى مراجعة',
    notifServiceRequestAssigned: 'طلبات خدمة مُسنَدة إليك',
    notifCustomerPendingKyc: 'عملاؤك بانتظار اعتماد اعرف عميلك',
    notifKycAwaitingDecision: 'ملفات اعرف عميلك بانتظار قرار',
    /*
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 — the three bell lines OWNER
     * DECISION 167/10 asks for. Recorded in `docs/arabic-written-by-engineer.md`.
     *
     * ⚠️ A BELL LINE NAMES THE WORK, NOT THE ACT. Every sibling above reads as a noun phrase
     * («ملفات اعرف عميلك بانتظار قرار»), because the count sits beside it and an imperative
     * would read as an instruction with a number after it. These three follow that shape — the
     * SHAPE is the house pattern and the words are mine.
     *
     * ⛔ And the decided terms are used as they are (ruling 3): «مطالبة», «وثيقة» and
     * «إفصاح تضارب المصالح» are what the rest of the product calls them.
     */
    notifClaimNew: 'مطالبات جديدة بانتظار التسجيل',
    notifPolicyAwaitingCheck: 'وثائق صادرة بانتظار التدقيق',
    notifRecommendationAwaitingDisclosure:
      'توصيات واقفة بانتظار إفصاح تضارب المصالح',
    /*
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 — owner decisions 185/187 ask for
     * a bell line and name no words for it. Recorded in `docs/arabic-written-by-engineer.md`.
     *
     * ⚠️ THE SAME NOUN-PHRASE SHAPE as every sibling above, and the decided terms as they are
     * (ruling 3): «الموظف المسؤول» is HER phrase from decision 183 ruling 1 and
     * «نُقِلَت» is the verb of her own permission name «نقل العميل لموظف آخر».
     *
     * ⛔ IT DOES NOT SAY WHICH RECORD, because the api sends a COUNT and never a row — so a
     * sentence naming a customer would be a sentence this line cannot support. «سجلات» covers
     * the three kinds one code moves (her ruling 2) without claiming any of them.
     */
    notifOwnerTransferReceived: 'سجلات نُقِلَت إليك',
    /*
     * 🔴 OWNER DECISION 135 — and ALL THREE STRINGS BELOW ARE HERS, from decision 173.
     *
     * The label is sliced from row 5's own opening clause, «تغيّر رقم في التعليمات» — so the bell's
     * word for this source is the first four words of the sentence it expands into, which is why
     * the two cannot drift. And rows 5 and 6 are copied WHOLE, with only her own bracketed slots
     * becoming placeholders, exactly as `notifNewPermissionSentence` treats decision 133's.
     *
     * ⛔ TWO SENTENCES AND NOT ONE WITH AN OPTIONAL CLAUSE, because she wrote two: row 5 is a
     * figure that CHANGED (it names what it replaced) and row 6 is a figure that was CORRECTED
     * (it does not, because the wrong one was never the law). Collapsing them would make the
     * product assert «بدل {القديم}» about a figure nobody ever owed.
     *
     * `legal-value-strings.spec.ts` re-slices all three from `docs/decision-173-*.md` at test time.
     */
    notifLegalValueChanged: 'تغيّر رقم في التعليمات',
    notifLegalValueChangedSentence:
      'تغيّر رقم في التعليمات: {name} صار {newValue} بدل {oldValue}، ويُعمَل به من {date} (المادة {article}، صفحة {page}).',
    notifLegalValueCorrectedSentence:
      'صُحِّح رقم في التعليمات: {name} صار {value}، ويُعمَل به من {date}.',
    // OWNER DECISION 131, wording ratified in OWNER DECISION 133. Sliced from her own table
    // in docs/decision-133-strings-ratified.md; only her three bracketed SLOTS became
    // placeholders. `article-15-d.strings.spec.ts` re-slices and compares byte for byte.
    notifNewPermission: 'صلاحية جديدة في النظام',
    notifNewPermissionSentence:
      'صلاحية جديدة في النظام: {name}. {description}. تتحكّم في: {controls}. لم تُعطَ لأحد بعد — قرّر لمن تعطيها من مصفوفة الصلاحيات.',
    /*
     * 🔴 OWNER DECISION 160 RULING 2 — HER SENTENCE WITHOUT THE «تتحكّم في:» CLAUSE.
     *
     * «الجملة العربية لا تحمل عنوان خادم ولا رمزاً ولا كلمة لاتينية. حين لا شاشة تُسمّى
     * بالعربية، لا تُعرَض عبارة «تتحكّم في:».» The bell printed an api route into that slot —
     * «تتحكّم في: POST /rfqs (the art. 15/d declaration branch)» — because a permission that
     * opens no screen has only its routes to name, and `controlsLabel` handed them over
     * verbatim as the honest answer. On the screen the presenter opens when he grants the
     * declaration permission live, that is an English route in the middle of an Arabic
     * sentence.
     *
     * ⛔ NOT ONE OTHER WORD CHANGES, and that is CHECKABLE rather than asserted:
     * `new-permission-sentence.test.ts` derives this value by deleting exactly the clause from
     * the key above and requires the two to agree, so a reword smuggled in beside the deletion
     * cannot survive. ⛔ Her own template above is untouched.
     */
    notifNewPermissionSentenceNoScreen:
      'صلاحية جديدة في النظام: {name}. {description}. لم تُعطَ لأحد بعد — قرّر لمن تعطيها من مصفوفة الصلاحيات.',
    // The same sentence with her NAME slot removed -- see the key's note in the EN block.
    notifNewPermissionSentenceNoName:
      'صلاحية جديدة في النظام: {description}. تتحكّم في: {controls}. لم تُعطَ لأحد بعد — قرّر لمن تعطيها من مصفوفة الصلاحيات.',
    // OWNER DECISION 160 ruling 2 applied to the no-name template — same deletion, derived and
    // checked the same way.
    notifNewPermissionSentenceNoNameNoScreen:
      'صلاحية جديدة في النظام: {description}. لم تُعطَ لأحد بعد — قرّر لمن تعطيها من مصفوفة الصلاحيات.',
  },
  EN: {
    language: 'Language',
    switchToArabic: 'العربية',
    switchToEnglish: 'English',
    signOut: 'Sign out',
    navPrimaryAria: 'Primary',
    /* The rail's collapse control (message 65 §3) — two keys, because the name must say what
       pressing it will do and that is the opposite sentence in each state. */
    navCollapseRail: 'Collapse the sidebar',
    navExpandRail: 'Expand the sidebar',
    navOpenMenu: 'Menu',
    navCloseMenu: 'Close the menu',
    navbarAria: 'Account and settings',
    themeLabel: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',

    navHome: 'Home',
    navLeads: 'Leads',
    navProspects: 'Prospects',
    navCustomers: 'Customers',
    navKycQueue: 'KYC queue',
    navNeedsAssessments: 'Needs assessments',
    navRiskSurveys: 'Risk surveys',
    navInsurancePrograms: 'Insurance programs',
    navCrossSell: 'Cross-sell',
    navUpSell: 'Up-sell',
    navCrm: 'Relationship (CRM)',
    /* See the Arabic above. */
    navOpportunitiesMarket: 'Opportunities / market',
    navRfqs: 'RFQs',
    navPolicies: 'Policies',
    navClaimsAnalytics: 'Claims analytics',
    navInvoices: 'Invoices',
    navClientAccounting: 'Client accounting',
    navInsurerAccounting: 'Insurer accounting',
    navPaymentChannels: 'Payment channels',
    navBankReconciliation: 'Bank reconciliation',
    navFinancialReport: 'Financial report',
    navCustomerRequests: 'Customer requests',
    navComplaints: 'Complaints',
    navCommunications: 'Communications',
    navFeedback: 'Feedback',
    navRetention: 'Customer retention',
    navSlaDashboard: 'SLA dashboard',
    navConsent: 'Consent',
    navConsentText: 'Consent text',
    navDsr: 'Data Subject Requests',
    navRetentionDisposal: 'Retention & Disposal',
    navCrossBorderTransfer: 'Cross-Border Transfer',
    navDataSharing: 'Data Sharing',
    navDpiaScreening: 'DPIA Screening',
    navNotices: 'Notices',
    navRopa: 'RoPA',
    navDpoWorkspace: 'DPO Workspace',
    navAmlMonitoring: 'AML monitoring',
    navWatchlistSync: 'Watchlist sync',
    navRegulatoryCompliance: 'Regulatory compliance',
    navOperationalPiRisk: 'Operational & PI risk',
    navIncidentManagement: 'Incident management',
    navInternalControls: 'Internal controls',
    navInternalAuditFindings: 'Internal audit findings',
    navWorkingCalendar: 'Working calendar',
    navAuditTrail: 'Audit trail',
    navKpiDashboard: 'KPI dashboard',
    navSalesPerformance: 'Sales performance',
    navSalesDashboard: 'Sales Dashboard',
    navPolicyDashboard: 'Policy Dashboard',
    navClaimsDashboard: 'Claims Dashboard',
    navFinancialDashboard: 'Financial Dashboard',
    navComplianceDashboard: 'Compliance Dashboard',
    navInsurerEmployeePerformanceDashboard:
      'Insurer & Employee Performance Dashboard',
    navInsurerPerformance: 'Insurer performance',
    navEmployeePerformance: 'Employee performance',
    navPortfolioAnalysis: 'Portfolio analysis',
    navProfitabilityAnalysis: 'Profitability analysis',
    navPlanningExport: 'Strategic planning inputs',
    navEmployees: 'Employees',
    navApprovals: 'Approvals',
    navWorkHandOvers: 'Hand work to a colleague',
    navEmployeeReveal: 'Employee national ID',
    navInsurers: 'Insurers',
    navInsurerDirectory: 'Insurer directory',
    navVendors: 'Vendors',
    navInformationAssets: 'Information assets',
    navDocuments: 'Documents',
    navBcpDrPlans: 'BCP / DR plans',
    navKnowledgeBase: 'Knowledge base',
    navAccessRecertification: 'Access recertification',
    navRenewalCases: 'Renewal cases',
    navRenewalRate: 'Policy renewal rate',
    navRenewalWindow: 'When policy renewal starts',
    navClaims: 'Claims',
    navScreeningMatches: 'Sanctions matches',
    navScreeningHealth: 'Screening health',
    navSlaPolicies: 'Service durations',
    navExecutiveDashboard: 'Executive Dashboard',
    navUserAdmin: 'Users',
    navCustomerImport: 'Customer import',
    navEmailIntegration: 'Office mailbox',
    navProviderOffices: 'Platform offices',
    navProviderLegalValues: 'Figures the Instructions state',
    navOfficeLegalValues: 'Figures your office decides',
    navDeclaredActs: 'Register of declarations',
    navCompanyRecord: 'Our company record',
    navProviderRegisterOffice: 'Register a brokerage office',
    navProviderRegisterInsurer: 'Register an insurance company',
    navRoleAdmin: 'Roles & permissions',
    navDutySegregation: 'Separation of duties',
    navApprovalChains: 'Stages of approval',
    navOrgUnits: 'Departments & branches',
    navInsuranceLines: 'Lines of business',
    navSecurity: 'Security',
    navGroupNewBusiness: 'New business',
    navGroupClients: 'Clients',
    navGroupPolicies: 'Policies',
    navGroupFinance: 'Finance',
    navGroupService: 'Customer service',
    navGroupDashboards: 'Dashboards',
    navGroupPerformance: 'Performance & analysis',
    navGroupPrivacy: 'Privacy & data protection',
    navGroupCompliance: 'Compliance & risk',
    navGroupOperations: 'Operations',
    navGroupAdmin: 'Administration',
    navSearchLabel: 'Search modules',
    navSearchPlaceholder: 'Search modules',
    navSearchNoResults: 'No module matches that. Try a shorter word.',
    notifBellAriaEmpty: 'Notifications, nothing needs attention',
    notifBellAriaWithCount: 'Notifications, {count} needing attention',
    notifPanelAria: 'What needs your attention',
    notifNothingToDo: 'Nothing needs your attention right now.',
    notifSlaOverdue: 'Overdue SLA deadlines escalated to your role',
    notifClaimFollowup: 'Claims awaiting an insurer response',
    notifAmlAlert: 'Open transaction-monitoring alerts',
    notifScreeningMatch: 'Screening matches to review',
    notifServiceRequestAssigned: 'Service requests assigned to you',
    notifCustomerPendingKyc: 'Your customers awaiting KYC approval',
    notifKycAwaitingDecision: 'KYC files awaiting a decision',
    notifClaimNew: 'New claims awaiting registration',
    notifPolicyAwaitingCheck: 'Issued policies awaiting their check',
    notifRecommendationAwaitingDisclosure:
      'Recommendations held for a conflict-of-interest disclosure',
    notifOwnerTransferReceived: 'Records transferred to you',
    /*
     * OWNER DECISION 135's notification. The Arabic is hers (decision 173 rows 5 and 6); this
     * mirrors it, and the English half is the engineer's — the ratified text is the Arabic.
     */
    notifLegalValueChanged: 'A figure in the Instructions has changed',
    notifLegalValueChangedSentence:
      'A figure in the Instructions has changed: {name} is now {newValue} instead of {oldValue}, applying from {date} (art. {article}, page {page}).',
    notifLegalValueCorrectedSentence:
      'A figure in the Instructions has been corrected: {name} is now {value}, applying from {date}.',
    /*
     * OWNER DECISION 131's notification. The Arabic is hers (decision 133); this mirrors it.
     *
     * 🔴 AND THE `NoName` VARIANT IS A REPORTED GAP, NOT A STYLE CHOICE. Her sentence opens
     * with the permission's NAME -- «صلاحية جديدة في النظام: [اسمها]» -- and OWNER DECISION
     * 127 forbids ever showing a permission CODE to a user. The Arabic names come from a
     * derivation table over all 232 codes that is NOT built (message 38 §4 defers it), and
     * exactly ONE name exists today, hers, for a code that cannot be marked.
     *
     * ⟶ So where no name exists the sentence renders WITHOUT that clause. The alternatives
     *   were to show the code (127 forbids it) or to invent a name (the standing rule
     *   forbids it, and a name is hers). Dropping the clause is the only one that neither
     *   lies nor invents, and it is reported rather than quietly shipped.
     */
    notifNewPermission: 'A new permission in the system',
    notifNewPermissionSentence:
      'A new permission in the system: {name}. {description}. It controls: {controls}. It has not been granted to anyone yet — decide who gets it from the permission matrix.',
    // OWNER DECISION 160 ruling 2. Decision 160's «ما لا يتغيّر» keeps the English WORDS as
    // they are and says the display condition follows the Arabic, so the English clause goes
    // with it: same deletion, same derivation test.
    notifNewPermissionSentenceNoScreen:
      'A new permission in the system: {name}. {description}. It has not been granted to anyone yet — decide who gets it from the permission matrix.',
    notifNewPermissionSentenceNoName:
      'A new permission in the system: {description}. It controls: {controls}. It has not been granted to anyone yet — decide who gets it from the permission matrix.',
    // The same, on the no-name template.
    notifNewPermissionSentenceNoNameNoScreen:
      'A new permission in the system: {description}. It has not been granted to anyone yet — decide who gets it from the permission matrix.',
  },
} as const;
