// Enum value labels — the words a person reads where the database stores a
// code. Every list, table and detail screen that prints a `status`,
// `category`, `classification`, `severity` or `outcome` reads its label from
// here through `lib/i18n/enum-labels.ts`, so `PENDING_KYC` never reaches the
// screen in either language.
//
// One file rather than thirty: these vocabularies are cross-cutting (a
// DocumentCategory is printed on four unrelated screens), and splitting them
// per domain would put the same value in several places — the exact thing
// that let eight of them drift out of sync before this existed.
export const ENUMS = {
  AR: {
    // Module 0-ب item (c) — نوع ترخيص الوساطة (المادة 3/ب). محور مستقل تمامًا عن نوعي التأمين
    // (عام/حياة) اللذين يُشتقّان من فروع الترخيص ولا يُخزَّنان.
    // Module 0-ب item (b) — the brokerage office's own LEGAL FORM, which is a
    // different axis from `BrokerageKind` below (direct vs reinsurance) and from the
    // life/general split module 0 derives from the licence's branches.
    //
    // NEITHER WORD WAS TYPED. «مؤسسة فردية» is SLICED from the owner's own
    // art. 3/a notice, `rcScopeOneTypeBasisNote`, which reads «هذا المكتب مسجّل
    // كمؤسسة فردية (شخص طبيعي)» — so the word is hers, on this exact enum, and
    // the parenthetical there is why the English keeps both halves.
    //
    // «شركة» is COPIED from `customerTypeCorporate`. That crosses from a CUSTOMER to
    // this office, which is stated rather than hidden: it is the same legal-form
    // distinction (a natural person against a registered company) and `BrokerKind` has
    // exactly two members, so there is no partnership case for it to be wrong about.
    // If the owner wants the office's form worded differently from a customer's, this
    // is the key to change and the comment is why it reads as it does.
    brokerKindCorporate: 'شركة',
    brokerKindNaturalPerson: 'مؤسسة فردية',
    brokerageKindDirect: 'وساطة تأمين مباشر',
    brokerageKindReinsurance: 'وساطة إعادة تأمين',
    // Module 0-ب item (c) — طريقة تبادل البيانات مع شركة التأمين. بيانات الدخول والمفاتيح
    // لا تُحفظ في هذه الجداول إطلاقًا.
    integrationMethodApi: 'ربط برمجي (API)',
    integrationMethodPortal: 'بوابة إلكترونية',
    integrationMethodEmail: 'بريد إلكتروني',
    integrationMethodManual: 'يدوي',
    // AuditAction
    auditActionCreate: 'إنشاء',
    auditActionRead: 'اطّلاع',
    auditActionUpdate: 'تعديل',
    auditActionDelete: 'حذف',
    // «سحب» لا «إلغاء»: الإلغاء في هذا النظام يعني ملحق إلغاء على وثيقة سارية.
    auditActionDiscard: 'سحب',
    auditActionSlaEscalated: 'تصعيد مستوى خدمة',
    auditActionEncryptionKeyUsed: 'استخدام مفتاح التشفير',
    auditActionApprove: 'اعتماد',
    auditActionReject: 'رفض',
    auditActionTransition: 'تغيير حالة',
    auditActionExport: 'تصدير',
    auditActionPrint: 'طباعة',
    auditActionLogin: 'تسجيل دخول',
    auditActionLoginFailed: 'محاولة دخول فاشلة',
    auditActionLogout: 'تسجيل خروج',
    auditActionPasswordResetRequested: 'طلب إعادة تعيين كلمة المرور',
    auditActionPasswordResetCompleted: 'اكتمال إعادة تعيين كلمة المرور',
    auditActionMfaEnrolled: 'تسجيل المصادقة الثنائية',
    auditActionMfaVerified: 'تحقق المصادقة الثنائية',
    auditActionMfaFailed: 'فشل المصادقة الثنائية',
    auditActionStepUpVerified: 'تحقق إضافي ناجح',
    auditActionAccessWindowExpired: 'انتهاء نافذة الوصول',
    // OWNER DECISION 168 — her own two words, «تعطيل» and «إعادة تفعيل», as the audit trail reads
    // them. Written by the engineer only in the sense of being placed here; the words are hers.
    auditActionDeactivate: 'تعطيل',
    auditActionReactivate: 'إعادة تفعيل',
    // OWNER DECISIONS 185/187 — the FIRST WORD of her own ratified permission name «نقل العميل
    // لموظف آخر», which is the verbal noun this column's register is built from: «إنشاء»,
    // «تعديل», «سحب», «تعطيل». ⛔ Not a composition — one word of hers, standing where every
    // other row stands one word.
    auditActionTransfer: 'نقل',
    // ClaimStatus
    claimStatusNotified: 'مُبلَّغ عنها',
    claimStatusRegistered: 'مسجّلة',
    claimStatusDocumentationInProgress: 'استكمال المستندات',
    claimStatusUnderAssessment: 'قيد التقييم',
    claimStatusPartiallyApproved: 'معتمدة جزئياً',
    claimStatusDeclined: 'مرفوضة',
    claimStatusSettled: 'مسوّاة',
    claimStatusApproved: 'معتمدة',
    // CrossSellStatus
    xsStatusOpen: 'مفتوحة',
    xsStatusConverted: 'محوّلة',
    xsStatusDismissed: 'مستبعدة',
    // DataClassification
    dataClassPublic: 'عام',
    dataClassInternal: 'داخلي',
    dataClassConfidential: 'سرّي',
    dataClassHighlyConfidential: 'سرّي للغاية',
    // DataSharingChannel
    dshChannelSecureSftp: 'نقل آمن SFTP',
    dshChannelEncryptedEmail: 'بريد إلكتروني مُشفَّر',
    dshChannelVendorSecurePortal: 'بوابة المورّد الآمنة',
    dshChannelCbjRegulatoryPortal: 'البوابة التنظيمية للبنك المركزي',
    dshChannelInPersonEncryptedMedia: 'تسليم شخصي بوسيط مُشفَّر',
    dshChannelUnencryptedEmail: 'بريد إلكتروني غير مُشفَّر',
    dshChannelPostalMail: 'بريد عادي',
    dshChannelOtherUnsecured: 'وسيلة أخرى غير آمنة',
    // DatasetVersionStatus
    datasetStatusDownloaded: 'مُنزَّلة',
    datasetStatusValidated: 'مُتحقَّق منها',
    datasetStatusPublished: 'منشورة',
    datasetStatusSuperseded: 'مستبدَلة',
    datasetStatusRejected: 'مرفوضة',
    // DisposalBatchStatus
    rdStatusClosed: 'مغلقة',
    docCategoryEmployeeFilePaper: 'ورقة من ملف موظف',
    // DocumentCategory
    //
    // 🔴 OWNER DECISION 148 — THE THREE BELOW CLOSED A DEFECT, NOT A GAP IN A NEW FEATURE.
    //
    // Measured 2026-11-16: `ENUM_LABEL.DocumentCategory` carried 13 keys for 16 schema
    // members, and `translate()` returns `undefined` for a missing key — so React rendered
    // NOTHING. **7 of 15 `Document` rows on dev showed a BLANK category cell**, on four
    // screens. The three words are HERS, sliced from decision 148 §٣ and never retyped;
    // `document-category.strings.test.ts` re-slices them and compares byte for byte.
    // OWNER DECISION 148 — the certificate OWNER DECISION 142 stores. It is the only
    // category whose rows carry their own bytes; every other `Document` row is a pointer.
    docCategoryCertificateOfInsurance: 'شهادة تأمين',
    docCategoryInsurerFormSource: 'نموذج شركة تأمين (ملف Word)',
    docCategoryInsurerAgreementSignedCopy: 'نسخة موقّعة من اتفاقية شركة تأمين',
    docCategoryBrokerLicenseCertificate: 'شهادة ترخيص الوسيط',
    docCategoryInsurerLicenseCertificate: 'شهادة ترخيص شركة التأمين',
    docCategoryRegulatoryDecision: 'قرار من البنك المركزي',
    docCategoryApplicationProposal: 'طلب التأمين',
    docCategoryRiskSurvey: 'مسح المخاطر',
    docCategoryQuotation: 'عرض سعر',
    docCategoryComparison: 'مقارنة',
    docCategoryRecommendation: 'توصية',
    docCategoryClientApproval: 'موافقة العميل',
    docCategoryPolicy: 'وثيقة تأمين',
    docCategoryEndorsement: 'ملحق',
    docCategoryInvoice: 'فاتورة',
    docCategoryReceipt: 'سند قبض',
    docCategoryClaim: 'مطالبة',
    docCategoryCorrespondence: 'مراسلات',
    docCategoryOther: 'أخرى',
    // DocumentClassification
    docClassConfidential: 'سرّي',
    docClassHighlyConfidential: 'سرّي للغاية',
    // DpiaOutcome
    dpiaOutcomeEscalatedFullDpia: 'مُصعَّد إلى تقييم أثر كامل',
    // EndorsementStatus
    endStatusRequested: 'مطلوب',
    endStatusSubmittedToInsurer: 'مُرسَل إلى شركة التأمين',
    endStatusInsurerConfirmed: 'مؤكَّد من شركة التأمين',
    endStatusFinancialAdjustmentCalculated: 'احتُسبت التسوية المالية',
    endStatusRefundApprovalPending: 'بانتظار اعتماد الاسترداد',
    endStatusApplied: 'مُطبَّق',
    endStatusClientNotified: 'أُبلغ العميل',
    // IncidentSeverity
    incSeverityLow: 'منخفضة',
    incSeverityMedium: 'متوسطة',
    incSeverityHigh: 'عالية',
    incSeverityCritical: 'حرجة',
    // InsuranceProgramStatus
    iprogStatusDraft: 'مسودة',
    iprogStatusFinalized: 'معتمد نهائياً',
    iprogStatusSuperseded: 'مستبدَل',
    // InternalAuditFindingStatus
    iafStatusOpen: 'مفتوحة',
    iafStatusClosed: 'مغلقة',
    // KbCategory
    kbCategoryProductKnowledge: 'معرفة المنتجات',
    kbCategoryInsurerAppetite: 'توجهات شركات التأمين',
    kbCategoryRateGuide: 'دليل الأسعار',
    kbCategoryRegulatoryUpdate: 'تحديث تنظيمي',
    // NeedsAssessmentStatus
    nadStatusDraft: 'مسودة',
    nadStatusRejected: 'مرفوض',
    // ProspectStatus
    prospStatusQualifying: 'قيد التأهيل',
    // ProviderHealthState
    provStateHealthy: 'سليم',
    provStateDegraded: 'متدهور',
    provStateUnavailable: 'غير متاح',
    provStateNotConfigured: 'غير مُهيّأ',
    provStateConfigured: 'مُهيّأ',
    provStateFailed: 'فشل',
    // ProviderHealthStatus
    provHealthHealthy: 'سليم',
    provHealthDegraded: 'متدهور',
    provHealthUnavailable: 'غير متاح',
    provHealthNotConfigured: 'غير مُهيّأ',
    // ReconciliationExceptionStatus
    recExcStatusOpen: 'مفتوحة',
    recExcStatusInvestigating: 'قيد البحث',
    recExcStatusResolved: 'مُسوّاة',
    // RenewalStatus
    renStatusRenewalDue: 'التجديد مستحق',
    renStatusInProgress: 'قيد التنفيذ',
    renStatusQuotesObtained: 'وردت عروض الأسعار',
    renStatusRecommended: 'صدرت التوصية',
    renStatusClientDecision: 'قرار العميل',
    renStatusRenewed: 'مُجدَّدة',
    renStatusLapsed: 'منتهية',
    renStatusCancelled: 'ملغاة',
    // RiskRegisterStatus
    rrStatusOpen: 'مفتوح',
    rrStatusClosed: 'مغلق',
    // ScreeningAttemptOutcome
    screenProviderBuiltIn: 'القائمة المحلية المزامنة',
    screenProviderOnPremise: 'محرك فحص محلي',
    screenProviderCommercial: 'مزوّد تجاري',
    screenOutcomeNoMatch: 'لا يوجد تطابق',
    screenOutcomePotentialMatch: 'تطابق محتمل',
    screenOutcomeNotConfigured: 'غير مُهيّأ',
    screenOutcomeScreeningFailed: 'فشل الفحص',
    screenOutcomeUnableToScreen: 'تعذّر الفحص',
    // ScreeningHoldStatus
    holdStatusReviewRequired: 'تتطلب مراجعة',
    holdStatusBlocked: 'محجوبة',
    // ScreeningMatchStatus
    /*
     * OWNER DECISION 59 — HER OWN WORD, and it stands OVER the string that was shipping.
     *
     * This read «قيد الانتظار». The rule is that a word is a slice of a shipping string
     * OR it is hers; this one is hers, so the shipping string loses.
     *
     * HER REASON IS WHY THE WORD MATTERS RATHER THAN THE WORDING: the other two members
     * are DECISION words. «مستبعد» and «مؤكَّد» are verdicts, so the trio reads as one
     * family — no verdict yet · excluded · confirmed — whereas «قيد الانتظار» says *in a
     * queue*, which is a statement about the system's backlog rather than about a
     * decision somebody owes.
     *
     * THE VALUE CHANGED; NO SECOND KEY WAS ADDED. Two words for one state is exactly the
     * inconsistency her walk reported, and a second key is how it happens — the KYC
     * wizard and `/screening-matches` would each pick one. Both screens now read this
     * key through `ENUM_LABEL.ScreeningMatchStatus`, which is what makes one word
     * structural rather than coincidental.
     */
    matchStatusPending: 'لم يُبَتَّ فيه',
    matchStatusCleared: 'مستبعد',
    matchStatusConfirmed: 'مؤكَّد',
    // SlaPolicyStatus
    // «الكل» copied from `insFilterAll`, for the FILTER's ALL pseudo-member — which
    // is not an enum member, so `ENUM_LABEL.SlaPolicyStatus` has no slot for it.
    slaPolFilterAll: 'الكل',
    slaPolStatusDraft: 'مسودة',
    slaPolStatusActive: 'سارية',
    slaPolStatusInactive: 'غير سارية',
    // TimelineEventKind
    timelineKindInteraction: 'تفاعل',
    timelineKindPolicy: 'وثيقة',
    timelineKindClaim: 'مطالبة',
    timelineKindComplaint: 'شكوى',
    // TransactionMonitoringStatus
    tmStatusOpen: 'مفتوح',
    tmStatusClosed: 'مغلق',
    // UpSellStatus
    upsStatusOpen: 'مفتوحة',
    upsStatusConverted: 'محوّلة',
    upsStatusDismissed: 'مستبعدة',
    // WatchlistSource
    wlSourceOfacSdn: 'قائمة OFAC للمصنّفين',
    wlSourceUnConsolidated: 'قائمة الأمم المتحدة الموحدة',
    // WatchlistSyncRunStatus
    syncRunStatusRunning: 'قيد التشغيل',
    syncRunStatusSucceeded: 'نجحت',
    syncRunStatusFailed: 'فشلت',
    // AssetType
    assetTypeBuilding: 'مبنى',
    assetTypeEquipment: 'معدات',
    assetTypeStock: 'مخزون',
    assetTypeVehicle: 'مركبة',
    assetTypeOther: 'أخرى',
    // BcpDrScenario
    bcpScenarioSystemOutage: 'انقطاع الأنظمة',
    bcpScenarioOfficeSiteLoss: 'فقدان المكتب أو الموقع',
    bcpScenarioCyberattackRansomware: 'هجوم سيبراني أو فدية',
    bcpScenarioKeyStaffUnavailability: 'غياب الكوادر الأساسية',
    bcpScenarioInsurerServiceInterruption: 'انقطاع خدمة شركة التأمين',
    // ClaimDocType
    claimDocTypeClaimForm: 'نموذج المطالبة',
    claimDocTypePoliceReport: 'تقرير الشرطة',
    claimDocTypeMedicalReport: 'تقرير طبي',
    claimDocTypePhoto: 'صورة',
    claimDocTypeInvoice: 'فاتورة',
    claimDocTypeRepairEstimate: 'تقدير إصلاح',
    claimDocTypeExpertReport: 'تقرير خبير',
    claimDocTypeCorrespondence: 'مراسلات',
    // ComplaintCategory
    complaintsCatDeniedClaim: 'مطالبة مرفوضة',
    complaintsCatDelayedIssuance: 'تأخر الإصدار',
    complaintsCatPremiumDispute: 'خلاف على القسط',
    complaintsCatUnansweredClaim: 'مطالبة دون رد',
    complaintsCatOther: 'أخرى',
    // ConsentPurpose
    consPurposeOptUnderwriting: 'الاكتتاب',
    consPurposeOptClaims: 'المطالبات',
    consPurposeOptMarketing: 'التسويق',
    consPurposeOptKycAml: 'اعرف عميلك ومكافحة غسل الأموال',
    consPurposeOptSharingWithInsurer: 'المشاركة مع شركة التأمين',
    consPurposeOptOther: 'أخرى',
    // CrossBorderLegalBasis
    cbtBasisStatutoryException: 'استثناء قانوني',
    cbtBasisStandardContractualClauses: 'بنود تعاقدية معيارية',
    cbtBasisExplicitConsent: 'موافقة صريحة',
    // DisposalMethod
    disposalMethodCertifiedSecureWipeNist80088: 'مسح آمن معتمد (NIST 800-88)',
    disposalMethodPhysicalDestruction: 'إتلاف مادي',
    disposalMethodCertifiedShredding: 'تمزيق معتمد',
    // EndorsementChangeType
    endChangeTypeAddVehicle: 'إضافة مركبة',
    endChangeTypeRemoveVehicle: 'حذف مركبة',
    endChangeTypeAddEmployee: 'إضافة موظف',
    endChangeTypeRemoveEmployee: 'حذف موظف',
    endChangeTypeAddressChange: 'تغيير العنوان',
    endChangeTypeSumInsuredIncrease: 'زيادة مبلغ التأمين',
    endChangeTypeAddLocation: 'إضافة موقع',
    endChangeTypeChangeBeneficiary: 'تغيير المستفيد',
    endChangeTypeCoverageAmendment: 'تعديل التغطية',
    // InteractionChannel
    crmChannelMeeting: 'اجتماع',
    crmChannelCall: 'مكالمة',
    crmChannelEmail: 'بريد إلكتروني',
    crmChannelWhatsapp: 'واتساب',
    crmChannelVisit: 'زيارة',
    crmChannelProposal: 'عرض',
    crmChannelRenewal: 'تجديد',
    crmChannelClaim: 'مطالبة',
    crmChannelComplaint: 'شكوى',
    crmChannelSms: 'رسالة نصية',
    crmChannelPortal: 'بوابة',
    // OWNER DECISION 133 section 3 ruling 2 — HERS, sliced from her own sentence.
    crmChannelWrittenNotice: 'تبليغ خطي',
    crmChannelOther: 'أخرى',
    // PaymentChannelType
    pcTypeBankTransfer: 'حوالة بنكية',
    pcTypeCheque: 'شيك',
    pcTypeCard: 'بطاقة',
    pcTypeCash: 'نقداً',
    // PrivacyNoticeTouchpoint
    pnTouchpointLeadCapture: 'التقاط العميل المحتمل',
    pnTouchpointOnboardingKyc: 'التهيئة واعرف عميلك',
    pnTouchpointNeedsRiskAssessment: 'تقييم الاحتياجات والمخاطر',
    pnTouchpointRfqMarketPlacement: 'طلب عروض الأسعار والتنسيب',
    pnTouchpointClaims: 'المطالبات',
    pnTouchpointGroupMedicalLifeMotorFleet: 'الطبي الجماعي والحياة وأساطيل المركبات',
    pnTouchpointRenewalCrossSell: 'التجديد والبيع المتبادل',
    // RiskRegisterType
    rrTypeOperational: 'تشغيلية',
    rrTypeCyber: 'سيبرانية',
    rrTypeFinancial: 'مالية',
    rrTypeCompliance: 'التزام',
    rrTypeReputational: 'سمعة',
    // RiskTier
    riskTierLow: 'منخفض',
    riskTierMedium: 'متوسط',
    riskTierHigh: 'مرتفع',
    // RoleName
    roleNameSalesRelationshipOfficer: 'موظف المبيعات وعلاقات العملاء',
    roleNamePlacementTechnicalOfficer: 'موظف الاكتتاب والتنسيب',
    roleNamePolicyCheckingOfficer: 'موظف تدقيق الوثائق',
    roleNameClaimsOfficer: 'موظف المطالبات',
    roleNameFinanceCollectionsOfficer: 'موظف المالية والتحصيل',
    roleNameComplianceOfficer: 'موظف الالتزام',
    roleNameDataProtectionOfficer: 'مسؤول حماية البيانات',
    roleNameBranchDepartmentManager: 'مدير فرع المكتب أو القسم',
    roleNameExecutiveManagement: 'الإدارة التنفيذية',
    roleNameSystemSecurityAdministrator: 'مدير النظام والأمن',
    roleNameExternalAuditor: 'مدقق خارجي',
    // TransactionMonitoringPattern
    tmPatternLargePremiumPayment: 'دفعة قسط كبيرة',
    tmPatternFrequentCancellations: 'إلغاءات متكررة',
    tmPatternFrequentRefunds: 'استردادات متكررة',
    tmPatternThirdPartyPaymentSource: 'الدفع من طرف ثالث',
    tmPatternOther: 'أخرى',
    // VendorType
    vendTypeInsurer: 'شركة تأمين',
    vendTypeReinsurer: 'شركة إعادة تأمين',
    vendTypeLossAdjuster: 'خبير معاينة',
    vendTypeItCloud: 'تقنية المعلومات والحوسبة السحابية',
    vendTypePrintingArchiving: 'طباعة وأرشفة',
    vendTypeMarketingCallCentre: 'تسويق ومركز اتصال',
    vendTypeOther: 'أخرى',
    // InformationAssetType
    infoAssetTypeCustomerData: 'بيانات العملاء',
    infoAssetTypePolicyData: 'بيانات الوثائق',
    infoAssetTypeDocumentStore: 'مخزن المستندات',
    infoAssetTypeBackup: 'نسخة احتياطية',
    infoAssetTypeIntegration: 'تكامل',
    infoAssetTypeOther: 'أخرى',
  },
  EN: {
    // Module 0-ب item (c) — the brokerage licence type (art. 3/b). A DIFFERENT AXIS from the
    // life/general types, which are derived from the licence's branches and never stored.
    brokerKindCorporate: 'Corporate',
    brokerKindNaturalPerson: 'Natural person (sole establishment)',
    brokerageKindDirect: 'Direct insurance brokerage',
    brokerageKindReinsurance: 'Reinsurance brokerage',
    // Module 0-ب item (c) — how the system exchanges data with an insurance company.
    // Credentials and keys never enter these tables.
    integrationMethodApi: 'API integration',
    integrationMethodPortal: 'Web portal',
    integrationMethodEmail: 'Email',
    integrationMethodManual: 'Manual',
    // AuditAction
    auditActionCreate: 'Create',
    auditActionRead: 'Read',
    auditActionUpdate: 'Update',
    auditActionDelete: 'Delete',
    // "Withdrawn", not "Cancelled": a cancellation in this product is an endorsement on a live policy,
    // which is the same collision `DiscardControl`'s Arabic wording had to avoid.
    auditActionDiscard: 'Withdrawn',
    auditActionSlaEscalated: 'SLA escalated',
    auditActionEncryptionKeyUsed: 'Encryption key used',
    auditActionApprove: 'Approve',
    auditActionReject: 'Reject',
    auditActionTransition: 'Status change',
    auditActionExport: 'Export',
    auditActionPrint: 'Print',
    auditActionLogin: 'Sign-in',
    auditActionLoginFailed: 'Failed sign-in',
    auditActionLogout: 'Sign-out',
    auditActionPasswordResetRequested: 'Password reset requested',
    auditActionPasswordResetCompleted: 'Password reset completed',
    auditActionMfaEnrolled: 'MFA enrolled',
    auditActionMfaVerified: 'MFA verified',
    auditActionMfaFailed: 'MFA failed',
    auditActionStepUpVerified: 'Step-up verified',
    auditActionAccessWindowExpired: 'Access window expired',
    auditActionDeactivate: 'Deactivated',
    auditActionReactivate: 'Reactivated',
    auditActionTransfer: 'Transferred',
    // ClaimStatus
    claimStatusNotified: 'Notified',
    claimStatusRegistered: 'Registered',
    claimStatusDocumentationInProgress: 'Documentation in progress',
    claimStatusUnderAssessment: 'Under assessment',
    claimStatusPartiallyApproved: 'Partially approved',
    claimStatusDeclined: 'Declined',
    claimStatusSettled: 'Settled',
    claimStatusApproved: 'Approved',
    // CrossSellStatus
    xsStatusOpen: 'Open',
    xsStatusConverted: 'Converted',
    xsStatusDismissed: 'Dismissed',
    // DataClassification
    dataClassPublic: 'Public',
    dataClassInternal: 'Internal',
    dataClassConfidential: 'Confidential',
    dataClassHighlyConfidential: 'Highly confidential',
    // DataSharingChannel
    dshChannelSecureSftp: 'Secure SFTP',
    dshChannelEncryptedEmail: 'Encrypted email',
    dshChannelVendorSecurePortal: 'Vendor secure portal',
    dshChannelCbjRegulatoryPortal: 'CBJ regulatory portal',
    dshChannelInPersonEncryptedMedia: 'In person, encrypted media',
    dshChannelUnencryptedEmail: 'Unencrypted email',
    dshChannelPostalMail: 'Postal mail',
    dshChannelOtherUnsecured: 'Other, unsecured',
    // DatasetVersionStatus
    datasetStatusDownloaded: 'Downloaded',
    datasetStatusValidated: 'Validated',
    datasetStatusPublished: 'Published',
    datasetStatusSuperseded: 'Superseded',
    datasetStatusRejected: 'Rejected',
    // DisposalBatchStatus
    rdStatusClosed: 'Closed',
    docCategoryEmployeeFilePaper: 'Employee file paper',
    // DocumentCategory
    /* The Arabic is HERS (decision 148) and is what the tests pin; these are our mirrors.
     * «شهادة الترخيص» already ships, and «الوسيط» / «شركة التأمين» are her additions that tell
     * the two licence certificates apart — they are DIFFERENT INSTRUMENTS (Law No. 12 of 2021
     * art. 82), which is why the schema gives each its own category rather than sharing one. */
    docCategoryCertificateOfInsurance: 'Certificate of insurance',
    docCategoryInsurerFormSource: 'Insurer form (Word file)',
    docCategoryInsurerAgreementSignedCopy: 'Signed copy of an insurer agreement',
    docCategoryBrokerLicenseCertificate: "Broker's licence certificate",
    docCategoryInsurerLicenseCertificate: "Insurance company's licence certificate",
    docCategoryRegulatoryDecision: 'Central Bank decision',
    docCategoryApplicationProposal: 'Application / proposal',
    docCategoryRiskSurvey: 'Risk survey',
    docCategoryQuotation: 'Quotation',
    docCategoryComparison: 'Comparison',
    docCategoryRecommendation: 'Recommendation',
    docCategoryClientApproval: 'Client approval',
    docCategoryPolicy: 'Policy',
    docCategoryEndorsement: 'Endorsement',
    docCategoryInvoice: 'Invoice',
    docCategoryReceipt: 'Receipt',
    docCategoryClaim: 'Claim',
    docCategoryCorrespondence: 'Correspondence',
    docCategoryOther: 'Other',
    // DocumentClassification
    docClassConfidential: 'Confidential',
    docClassHighlyConfidential: 'Highly confidential',
    // DpiaOutcome
    dpiaOutcomeEscalatedFullDpia: 'Escalated to a full DPIA',
    // EndorsementStatus
    endStatusRequested: 'Requested',
    endStatusSubmittedToInsurer: 'Submitted to insurer',
    endStatusInsurerConfirmed: 'Insurer confirmed',
    endStatusFinancialAdjustmentCalculated: 'Financial adjustment calculated',
    endStatusRefundApprovalPending: 'Refund approval pending',
    endStatusApplied: 'Applied',
    endStatusClientNotified: 'Client notified',
    // IncidentSeverity
    incSeverityLow: 'Low',
    incSeverityMedium: 'Medium',
    incSeverityHigh: 'High',
    incSeverityCritical: 'Critical',
    // InsuranceProgramStatus
    iprogStatusDraft: 'Draft',
    iprogStatusFinalized: 'Finalized',
    iprogStatusSuperseded: 'Superseded',
    // InternalAuditFindingStatus
    iafStatusOpen: 'Open',
    iafStatusClosed: 'Closed',
    // KbCategory
    kbCategoryProductKnowledge: 'Product knowledge',
    kbCategoryInsurerAppetite: 'Insurer appetite',
    kbCategoryRateGuide: 'Rate guide',
    kbCategoryRegulatoryUpdate: 'Regulatory update',
    // NeedsAssessmentStatus
    nadStatusDraft: 'Draft',
    nadStatusRejected: 'Rejected',
    // ProspectStatus
    prospStatusQualifying: 'Qualifying',
    // ProviderHealthState
    provStateHealthy: 'Healthy',
    provStateDegraded: 'Degraded',
    provStateUnavailable: 'Unavailable',
    provStateNotConfigured: 'Not configured',
    provStateConfigured: 'Configured',
    provStateFailed: 'Failed',
    // ProviderHealthStatus
    provHealthHealthy: 'Healthy',
    provHealthDegraded: 'Degraded',
    provHealthUnavailable: 'Unavailable',
    provHealthNotConfigured: 'Not configured',
    // ReconciliationExceptionStatus
    recExcStatusOpen: 'Open',
    recExcStatusInvestigating: 'Investigating',
    recExcStatusResolved: 'Resolved',
    // RenewalStatus
    renStatusRenewalDue: 'Renewal due',
    renStatusInProgress: 'In progress',
    renStatusQuotesObtained: 'Quotes obtained',
    renStatusRecommended: 'Recommended',
    renStatusClientDecision: 'Client decision',
    renStatusRenewed: 'Renewed',
    renStatusLapsed: 'Lapsed',
    renStatusCancelled: 'Cancelled',
    // RiskRegisterStatus
    rrStatusOpen: 'Open',
    rrStatusClosed: 'Closed',
    // ScreeningAttemptOutcome
    screenProviderBuiltIn: 'Synced local list',
    screenProviderOnPremise: 'On-premise screening engine',
    screenProviderCommercial: 'Commercial provider',
    screenOutcomeNoMatch: 'No match',
    screenOutcomePotentialMatch: 'Potential match',
    screenOutcomeNotConfigured: 'Not configured',
    screenOutcomeScreeningFailed: 'Screening failed',
    screenOutcomeUnableToScreen: 'Unable to screen',
    // ScreeningHoldStatus
    holdStatusReviewRequired: 'Review required',
    holdStatusBlocked: 'Blocked',
    // ScreeningMatchStatus
    matchStatusPending: 'Pending',
    matchStatusCleared: 'Cleared',
    matchStatusConfirmed: 'Confirmed',
    // SlaPolicyStatus
    slaPolFilterAll: 'All',
    slaPolStatusDraft: 'Draft',
    slaPolStatusActive: 'Active',
    slaPolStatusInactive: 'Inactive',
    // TimelineEventKind
    timelineKindInteraction: 'Interaction',
    timelineKindPolicy: 'Policy',
    timelineKindClaim: 'Claim',
    timelineKindComplaint: 'Complaint',
    // TransactionMonitoringStatus
    tmStatusOpen: 'Open',
    tmStatusClosed: 'Closed',
    // UpSellStatus
    upsStatusOpen: 'Open',
    upsStatusConverted: 'Converted',
    upsStatusDismissed: 'Dismissed',
    // WatchlistSource
    wlSourceOfacSdn: 'OFAC SDN',
    wlSourceUnConsolidated: 'UN consolidated list',
    // WatchlistSyncRunStatus
    syncRunStatusRunning: 'Running',
    syncRunStatusSucceeded: 'Succeeded',
    syncRunStatusFailed: 'Failed',
    // AssetType
    assetTypeBuilding: 'Building',
    assetTypeEquipment: 'Equipment',
    assetTypeStock: 'Stock',
    assetTypeVehicle: 'Vehicle',
    assetTypeOther: 'Other',
    // BcpDrScenario
    bcpScenarioSystemOutage: 'System outage',
    bcpScenarioOfficeSiteLoss: 'Office / site loss',
    bcpScenarioCyberattackRansomware: 'Cyberattack / ransomware',
    bcpScenarioKeyStaffUnavailability: 'Key staff unavailability',
    bcpScenarioInsurerServiceInterruption: 'Insurer service interruption',
    // ClaimDocType
    claimDocTypeClaimForm: 'Claim form',
    claimDocTypePoliceReport: 'Police report',
    claimDocTypeMedicalReport: 'Medical report',
    claimDocTypePhoto: 'Photo',
    claimDocTypeInvoice: 'Invoice',
    claimDocTypeRepairEstimate: 'Repair estimate',
    claimDocTypeExpertReport: 'Expert report',
    claimDocTypeCorrespondence: 'Correspondence',
    // ComplaintCategory
    complaintsCatDeniedClaim: 'Denied claim',
    complaintsCatDelayedIssuance: 'Delayed issuance',
    complaintsCatPremiumDispute: 'Premium dispute',
    complaintsCatUnansweredClaim: 'Unanswered claim',
    complaintsCatOther: 'Other',
    // ConsentPurpose
    consPurposeOptUnderwriting: 'Underwriting',
    consPurposeOptClaims: 'Claims',
    consPurposeOptMarketing: 'Marketing',
    consPurposeOptKycAml: 'KYC / AML',
    consPurposeOptSharingWithInsurer: 'Sharing with insurer',
    consPurposeOptOther: 'Other',
    // CrossBorderLegalBasis
    cbtBasisStatutoryException: 'Statutory exception',
    cbtBasisStandardContractualClauses: 'Standard contractual clauses',
    cbtBasisExplicitConsent: 'Explicit consent',
    // DisposalMethod
    disposalMethodCertifiedSecureWipeNist80088: 'Certified secure wipe (NIST 800-88)',
    disposalMethodPhysicalDestruction: 'Physical destruction',
    disposalMethodCertifiedShredding: 'Certified shredding',
    // EndorsementChangeType
    endChangeTypeAddVehicle: 'Add vehicle',
    endChangeTypeRemoveVehicle: 'Remove vehicle',
    endChangeTypeAddEmployee: 'Add employee',
    endChangeTypeRemoveEmployee: 'Remove employee',
    endChangeTypeAddressChange: 'Address change',
    endChangeTypeSumInsuredIncrease: 'Sum insured increase',
    endChangeTypeAddLocation: 'Add location',
    endChangeTypeChangeBeneficiary: 'Change beneficiary',
    endChangeTypeCoverageAmendment: 'Coverage amendment',
    // InteractionChannel
    crmChannelMeeting: 'Meeting',
    crmChannelCall: 'Call',
    crmChannelEmail: 'Email',
    crmChannelWhatsapp: 'WhatsApp',
    crmChannelVisit: 'Visit',
    crmChannelProposal: 'Proposal',
    crmChannelRenewal: 'Renewal',
    crmChannelClaim: 'Claim',
    crmChannelComplaint: 'Complaint',
    crmChannelSms: 'SMS',
    crmChannelPortal: 'Portal',
    // Mirrors her Arabic. Art. 22/s's first approved means: a written/paper notice.
    crmChannelWrittenNotice: 'Written notice',
    crmChannelOther: 'Other',
    // PaymentChannelType
    pcTypeBankTransfer: 'Bank transfer',
    pcTypeCheque: 'Cheque',
    pcTypeCard: 'Card',
    pcTypeCash: 'Cash',
    // PrivacyNoticeTouchpoint
    pnTouchpointLeadCapture: 'Lead capture',
    pnTouchpointOnboardingKyc: 'Onboarding / KYC',
    pnTouchpointNeedsRiskAssessment: 'Needs / risk assessment',
    pnTouchpointRfqMarketPlacement: 'RFQ / market placement',
    pnTouchpointClaims: 'Claims',
    pnTouchpointGroupMedicalLifeMotorFleet: 'Group medical / life / motor fleet',
    pnTouchpointRenewalCrossSell: 'Renewal / cross-sell',
    // RiskRegisterType
    rrTypeOperational: 'Operational',
    rrTypeCyber: 'Cyber',
    rrTypeFinancial: 'Financial',
    rrTypeCompliance: 'Compliance',
    rrTypeReputational: 'Reputational',
    // RiskTier
    riskTierLow: 'Low',
    riskTierMedium: 'Medium',
    riskTierHigh: 'High',
    // RoleName
    roleNameSalesRelationshipOfficer: 'Sales / Relationship Officer',
    roleNamePlacementTechnicalOfficer: 'Placement / Technical Officer',
    roleNamePolicyCheckingOfficer: 'Policy Checking Officer',
    roleNameClaimsOfficer: 'Claims Officer',
    roleNameFinanceCollectionsOfficer: 'Finance / Collections Officer',
    roleNameComplianceOfficer: 'Compliance Officer',
    roleNameDataProtectionOfficer: 'Data Protection Officer',
    roleNameBranchDepartmentManager: 'Branch / Department Manager',
    roleNameExecutiveManagement: 'Executive Management',
    roleNameSystemSecurityAdministrator: 'System / Security Administrator',
    roleNameExternalAuditor: 'External Auditor',
    // TransactionMonitoringPattern
    tmPatternLargePremiumPayment: 'Large premium payment',
    tmPatternFrequentCancellations: 'Frequent cancellations',
    tmPatternFrequentRefunds: 'Frequent refunds',
    tmPatternThirdPartyPaymentSource: 'Third-party payment source',
    tmPatternOther: 'Other',
    // VendorType
    vendTypeInsurer: 'Insurer',
    vendTypeReinsurer: 'Reinsurer',
    vendTypeLossAdjuster: 'Loss adjuster',
    vendTypeItCloud: 'IT / cloud',
    vendTypePrintingArchiving: 'Printing / archiving',
    vendTypeMarketingCallCentre: 'Marketing / call centre',
    vendTypeOther: 'Other',
    // InformationAssetType
    infoAssetTypeCustomerData: 'Customer data',
    infoAssetTypePolicyData: 'Policy data',
    infoAssetTypeDocumentStore: 'Document store',
    infoAssetTypeBackup: 'Backup',
    infoAssetTypeIntegration: 'Integration',
    infoAssetTypeOther: 'Other',
  },
} as const;
