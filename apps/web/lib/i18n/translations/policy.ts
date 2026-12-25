// Policy, Endorsement, Claim, Finance, Commission domains (Processes 18-40, Domain C post-policy)
export const POLICY = {
  AR: {
    // PolicySection.tsx
    policySectionHeading: 'الوثيقة',
    policyNoneYet: 'لم تُحلَّ وثيقة بعد.',
    policyLoadError: 'تعذر تحميل الوثيقة — حاول مرة أخرى.',
    policyCommonLoading: 'جارٍ التحميل…',
    policyTypeLabel: 'النوع',
    policyStatusLabel: 'الحالة',
    policyCoverageScheduleHeading: 'جدول التغطية',
    policySectionRequestedPremium: 'القسط المطلوب: {amount}',
    policySectionIssuedPremium: 'القسط الصادر: {amount}',
    policySectionPremiumVariance: '(الفرق: {amount})',
    policySectionInception: 'تاريخ بدء التغطية: {date}',
    policySectionExpiry: 'تاريخ الانتهاء: {date}',
    policySectionScheduleEffective: 'ساري من {date}',
    policySectionScheduleOngoing: 'بلا تاريخ انتهاء',
    policySectionNamedPerils: 'الأخطار المسمَّاة:',
    policySectionExtensions: 'التوسعات:',
    policySectionCheckedBy: 'دقّقها: {name} في {date}',
    policySectionDeliveryRecipient: 'المستقبِل: {name}',
    policySectionReceiptAcknowledged: 'أُقِرّ بالاستلام في {date}',
    endorsementCommissionReversalLabel: 'عكس العمولة',
    endorsementBasisProRata: 'تناسبي',
    endorsementBasisShortPeriod: 'المدة القصيرة',
    claimDocRequiredMark: '(إلزامي)',
    claimCardBrokerProcessed: 'الوسيط هو من ينفّذ هذه الدفعة',
    claimCardSecondApproved: 'تمّ الاعتماد الثاني',
    claimCardAwaitingSecondApprover: 'بانتظار الاعتماد الثاني',
    claimCardSettledMark: 'مسوّاة',
    polCommOverridePendingApproval: '(بانتظار الاعتماد)',
    polCommOverrideApproved: '(معتمد)',
    polCommStatementAmountInline: 'مبلغ كشف الحساب',
    polCommStatementMustEqual: '(يجب أن يساوي {amount})',
    policyAcknowledgeReceiptButton: 'الإقرار بالاستلام',
    policyRequestedExtensionsLabel: 'الملحقات المطلوبة',
    policyRequestedPerilsLabel: 'الأخطار المسمّاة المطلوبة',
    policyRequestedSumsLabel: 'مبالغ التأمين المطلوبة',
    policyRequestedLimitsLabel: 'الحدود المطلوبة',
    policyQcGroupLimits: 'الحدود',
    policyQcGroupSums: 'المبالغ المؤمَّن عليها',
    policyQcGroupPerils: 'الأخطار المسمَّاة',
    policyQcGroupExtensions: 'التوسعات',
    policyQcColRequested: 'المطلوب',
    policyQcColIssued: 'الصادر',
    policyQcRowDiffers: 'يوجد اختلاف',
    policyQcRowMatches: 'مطابق',
    policyQcAddItem: 'إضافة',
    policyQcRemoveItem: 'إزالة',
    policyQcBlockedBlankRow: 'أدخل التغطية المطلوبة',
    /*
     * 🔴 WALK 2 ROW 34 — TWO ROWS WITH ONE NAME, AND THE PAYLOAD IS AN OBJECT.
     *
     * The schedule is keyed by the item's name, so a second row carrying a name the first row
     * already used OVERWRITES it: one of the two figures is gone, the form looks complete, and
     * nothing on screen says which one went. ⛔ The form cannot resolve it — only the officer
     * knows which of the two they meant — so it refuses and names the act.
     *
     * ⚠️ AN ENGINEER SENTENCE UNDER DECISION 180 RULING 1, registered in
     * `docs/arabic-written-by-engineer.md`. ⛔ No shipped sentence covers it:
     * `policyQcBlockedBlankRow` is about an EMPTY row, which is the opposite fault.
     */
    policyIssuanceDuplicateItem: 'تكرَّر اسم بند في التغطية — غيِّر الاسم أو احذف السطر المكرَّر.',
    policyRequestedCoverageNote: 'أدخل التغطية المطلوبة — يقارنها النظام بنداً بنداً مع الجدول الصادر.',
    policyPiRiskEventLogged: 'تم تسجيل واقعة مخاطر مسؤولية مهنية.',
    policyAttachDocumentHeading: 'إرفاق مستند',
    policyElectronicFileHeading: 'مستندات الملف الإلكتروني',
    policyDownloadCertificate: 'تنزيل شهادة التأمين (PDF)',
    policyIssuedDocumentsHeading: 'المستندات الصادرة',
    policyMustBeJsonObject: 'يجب أن يكون كائن JSON غير فارغ.',
    policyRecordIssuanceHeading: 'تسجيل إصدار شركة التأمين',
    policyAddDocumentButton: 'إضافة مستند',
    policyDocFileNamePlaceholder: 'اسم الملف',
    policyDocStorageRefPlaceholder: 'مرجع التخزين',
    policyDocCategoryAria: 'فئة المستند {n}',
    policyDocClassificationAria: 'تصنيف المستند {n}',
    policyDocFileNameAria: 'اسم ملف المستند {n}',
    policyDocStorageRefAria: 'مرجع تخزين المستند {n}',
    policyDownloadScheduleButton: 'تنزيل ملخص الجدول (PDF)',
    policyDeliveryHeading: 'التسليم',
    policyRecordDeliveryButton: 'تسجيل التسليم',
    policyNoClaimsYet: 'لا توجد مطالبات بعد.',
    policyDownloadInvoiceButton: 'تنزيل الفاتورة (PDF)',
    policyIntro: 'تُحدَّد الوثيقة بعد قبول العميل؛ يسجل الإصدار رقم الوثيقة الصادر من المؤمِّن والقسط وجدول التغطية والمستندات.',
    policyInceptionDateLabel: 'تاريخ بدء التغطية',
    policyExpiryDateLabel: 'تاريخ الانتهاء (اختياري)',
    policyPlaceButton: 'تنسيب الوثيقة',
    policyPlacingButton: 'جارٍ التحديد…',
    policyPolicyNumberLabel: 'رقم الوثيقة',
    policyIssuedPremiumLabel: 'القسط الصادر',
    policyLimitsLabel: 'الحدود (JSON)',
    policySumsInsuredLabel: 'المبالغ المؤمَّن عليها (JSON)',
    policyNamedPerilsLabel: 'الأخطار المسمَّاة',
    policyExtensionsLabel: 'التوسعات',
    policyIssueButton: 'تسجيل الإصدار',
    policyIssuingButton: 'جارٍ التسجيل…',
    policyCheckButton: 'تشغيل الفحص',
    policyCheckingButton: 'جارٍ الفحص…',
    policyScheduleDownloadError: 'تعذر إنشاء ملخص الجدول — حاول مرة أخرى.',
    policyCertificateDownloadError: 'تعذر إنشاء الشهادة — حاول مرة أخرى.',
    policyActionError: 'تعذر إتمام هذا الإجراء — حاول مرة أخرى.',
    policyDeliveryRecipientLabel: 'المستقبِل',
    policyDeliveryRecipientPlaceholder: 'الاسم / البريد الإلكتروني / مرجع شركة الشحن',
    policyRecordDeliveryButtonText: 'تسجيل التسليم',

    // EndorsementSection.tsx
    endorsementSectionHeading: 'الملحقات',
    /*
     * 🔴 THIS SECTION RENDERED `null` UNTIL OWNER DECISION 197 RULING 1 (message 71 item 4).
     * An endorsement is recorded against an ACTIVE policy, so on an early-stage opportunity
     * the whole block vanished -- and a reader cannot tell a section that does not apply yet
     * from a section that failed to load. ⚠️ The wording follows `policyNoneMessage` on this
     * same screen: what is absent, then what makes it appear. Registered in
     * `docs/arabic-written-by-engineer.md`.
     */
    endorsementNoActivePolicyYet:
      'لا توجد ملحقات. يُسجَّل الملحق على وثيقة سارية، فيظهر هنا بعد أن تصبح وثيقة هذه الفرصة سارية.',
    endorsementIntro: 'تعديل الوثيقة بعد الإصدار: إضافة فروع تأمين، زيادة الحدود، تغيير المؤمِّن.',
    endorsementLoadError: 'تعذر تحميل الملحقات — حاول مرة أخرى.',
    endorsementNoneYet: 'لم يُسجَّل ملحق بعد.',
    endorsementCreateButton: 'طلب ملحق',
    endorsementChangeTypeLabel: 'التغيير',
    // 🔴 DECISION 146 ruling 6-a — `EndorsementSection.tsx:273` printed the English
    // `Premium adjustment` INSIDE the page on an Arabic-first platform. It was not a
    // blind spot: `hardcoded-ui-english.py` reported it and held it in
    // DECLARED_PARENTHETICALS as a string owed an Arabic word. This is that word,
    // sliced from the decision 146 annex §٧ and never retyped.
    endorsementPremiumAdjustmentLabel: 'فرق القسط',
    endorsementRequestHeading: 'طلب ملحق',
    endorsementTypePositive: 'إيجابي (يضيف قسط)',
    endorsementTypeNegative: 'سلبي (يُرجع قسط)',
    endorsementEffectiveFromInputLabel: 'ساري من',
    endorsementEffectiveFromHint: 'أول يوم يسري فيه الملحق.',
    endorsementCoverCeasesHint:
      'أول يوم لا تسري فيه التغطية.',
    endorsementAdvanceButton: 'تقديم إلى المؤمِّن',
    endorsementCalculateButton: 'حساب التعديل',
    // «إلغاء» from `rcActionKindCancellation`. CORRECT here and nowhere near the
    // discard: this really is a cancellation endorsement on a live policy, which is
    // the one thing «إلغاء» means in this product.
    endorsementCancellationLabel: 'إلغاء',
    endorsementApplyButton: 'تطبيق',
    endorsementApproveRefundButton: 'الموافقة على الاسترجاع',
    endorsementNotifyButton: 'إخطار العميل',
    endorsementDisburseRefundButton: 'صرف المبلغ المسترد',
    endorsementWorkingButton: 'جارٍ العمل…',
    endorsementActionError: 'تعذر إتمام هذا الإجراء — حاول مرة أخرى.',
    endorsementCancellationReasonLabel: 'السبب',
    endorsementCancellationBasisLabel: 'الأساس',
    endorsementCancelButton: 'طلب إلغاء',

    // ClaimSection.tsx
    claimSectionHeading: 'المطالبات',
    /* The same case -- a claim is notified once the policy's issuance is complete (197/1). */
    claimNoIssuedPolicyYet:
      'لا توجد مطالبات. يُسجَّل إشعار المطالبة بعد اكتمال إصدار وثيقة هذه الفرصة، فتظهر هنا.',
    decisionNoRecommendationSentYet:
      'لم يُرسَل عرض التوصية إلى العميل بعد. حين يُرسَل ويُقرِّر العميل، يظهر قراره هنا بتاريخه وسنده.',
    claimIntro: 'إشعار المطالبة → التسجيل → التوثيق → التقييم → المتابعة → التسوية → الإغلاق.',
    claimLoadError: 'تعذر تحميل المطالبات — حاول مرة أخرى.',
    claimNotifyButton: 'إشعار بمطالبة',
    /*
     * OWNER DECISION 176 RULING 1 — «تاريخ وقوع الخسارة».
     *
     * This read «تاريخ تقديم الخسارة», the date the loss was SUBMITTED, over an input whose value is
     * the day it HAPPENED: the full walk found it, and `IsNotFutureDate` guards this very field on the
     * api side with the words «it is a record of something that already happened». A label naming the
     * wrong event is worse than a missing one, because the reader fills it confidently.
     *
     * ⚠️ AND THE KEY NAME IS NOW A MISNOMER, REPORTED RATHER THAN RENAMED. `…DueDateLabel` describes a
     * deadline and this is an occurrence date; renaming a key is not a ruled change (the
     * `usrSelfServiceSignupCreatesAn` precedent, message 50).
     */
    claimLossDueDateLabel: 'تاريخ وقوع الخسارة',
    /*
     * MESSAGE 74 ROW 7g — the CATEGORY, beside the narrative above.
     *
     * ⛔ NO NEW ARABIC INVENTED: «تصنيف» is the word this product already uses for a closed
     * grouping a record is filed under, and «(اختياري)» is the suffix every optional field on
     * these forms carries. ⚠️ And it is a SEPARATE label rather than a longer one on the
     * narrative — two controls under one heading is the defect the eye-gates refuse.
     */
    claimCauseCategoryLabel: 'تصنيف سبب الخسارة (اختياري)',
    claimCauseOfLossLabel: 'سبب الخسارة',
    claimNotifyingButton: 'جارٍ الإشعار…',
    claimCreateError: 'تعذر إنشاء المطالبة — حاول مرة أخرى.',
    claimRegistrationHeading: 'التسجيل مع المؤمِّن',
    claimRegistrationError: 'تعذر إتمام التسجيل — حاول مرة أخرى.',
    claimInsurerRefLabel: 'مرجع المطالبة لدى المؤمِّن',
    claimBrokerNumberLabel: 'رقم المطالبة للوسيط (اختياري)',
    claimAdjusterLabel: 'مُقيِّم الخسائر',
    claimAdjusterFirmLabel: 'شركة التقييم (اختياري)',
    claimRegisterButton: 'تسجيل وتعيين المُقيِّم',
    claimRegisteringButton: 'جارٍ التسجيل…',
    claimDocumentationHeading: 'التوثيق',
    claimDocumentationComplete: 'مكتملة',
    claimDocumentationMissing: 'ناقص {docs}',
    claimDocTypeLabel: 'نوع المستند',
    claimClassificationLabel: 'التصنيف',
    claimFileNameLabel: 'اسم الملف',
    claimStorageRefLabel: 'مرجع التخزين',
    claimFileButton: 'إرسال المستند',
    claimFilingButton: 'جارٍ الإرسال…',
    claimDocError: 'تعذر إرسال هذا المستند — حاول مرة أخرى.',
    claimAssessmentHeading: 'التقييم',
    claimCompletionDateLabel: 'تاريخ الاكتمال (مسح المُقيِّم / التحقيق)',
    /*
     * 🔴 WALK 2 ROW 14's SECOND HALF — «حيث يكون الزرّ معطَّلاً لسبب آخر … يقول ذلك السبب».
     *
     * The adjuster's two stamps are write-once: once «المعاينة» is recorded the button is
     * genuinely unavailable, and that is a FINISHED STATE rather than an empty box — so it keeps
     * its `disabled` and says why, which is exactly the case the owner's row carves out.
     *
     * ⚠️ «سُجِّل» IS THE PRODUCT'S OWN VERB for this — `cmpLoggedToast`, `calWeekDeclared`,
     * `renewalAlreadyRecorded` all use it — and the DATE is already printed above the buttons by
     * `stamp()`, so the sentence says the fact and not the figure.
     *
     * ⚠️ AN ENGINEER SENTENCE under decision 180 ruling 1, registered in
     * `docs/arabic-written-by-engineer.md`.
     */
    claimAlreadyRecorded: 'سُجِّل هذا من قبل.',
    claimSurveyButton: 'تأكيد اكتمال المسح',
    claimInvestigationButton: 'تأكيد اكتمال التحقيق',
    claimSubmitButton: 'إرسال للتقييم',
    claimVerdictLabel: 'قرار التقييم',
    claimRecordVerdictButton: 'تسجيل القرار',
    claimAssessmentError: 'تعذر إتمام خطوة التقييم — حاول مرة أخرى.',
    claimResolveAlertButton: 'حلّ',
    claimSettlementHeading: 'التسوية',
    claimSettlementError: 'تعذر إتمام التسوية — حاول مرة أخرى.',
    claimCloseButton: 'إغلاق المطالبة',
    claimRunning: 'جارٍ التشغيل…',
    endorsementRequesting: 'جارٍ الطلب…',
    endorsementNoVersionYet: 'لا يوجد إصدار للجدول بعد.',
    endorsementNewVersionOpened: 'فُتح إصدار جديد من جدول التغطية.',
    endorsementCoverCeases: 'تتوقّف التغطية',
    endorsementRequestCancellation: 'طلب إلغاء',
    endorsementPremiumUnsigned: 'مبلغ القسط (بدون إشارة)',
    endorsementRefundLabel: 'استرداد',
    endorsementRefundApprovedBy: 'اعتمده {user}',
    endorsementRefundAwaiting: 'بانتظار موافقة المدير',
    endorsementRefundAutoCleared: 'تمّت التسوية تلقائياً (دون الحد)',
    polFinInvoiceError: 'تعذّر إصدار الفاتورة — حاول مرة أخرى.',
    polCommStatementRef: 'مرجع كشف الحساب / الدفعة',
    polCommStatementAmount: 'مبلغ كشف الحساب',
    polCommOverrideReason: 'السبب (إلزامي، ويُسجَّل)',
    polCommOverrideAmount: 'مبلغ التعديل',
    polCommManualOverride: 'تعديل يدوي',
    polCommGrossInclVat: 'الإجمالي (شامل ضريبة المبيعات)',
    claimSweepError: 'تعذّر تشغيل جولة المتابعة — حاول مرة أخرى.',
    claimCloseError: 'تعذّر إغلاق المطالبة — حاول مرة أخرى.',
    claimAlertResolveError: 'تعذّر إغلاق التنبيه — حاول مرة أخرى.',
    claimCompleteDocsFirst: 'أكمل التوثيق الإلزامي أولاً.',
    claimSubrogationFlag: 'وسم للحلول محل المؤمَّن له / الاسترداد',
    claimSubrogationFlagged: 'موسوم للحلول محل المؤمَّن له / الاسترداد',
    claimThirdPartyContact: 'بيانات الاتصال بالطرف الثالث (اختياري، تُخزَّن مشفَّرة)',
    claimThirdPartyName: 'اسم الطرف الثالث (اختياري)',
    claimThirdPartyInvolved: 'يوجد طرف ثالث',
    claimEstimatedLossLabel: 'الخسارة التقديرية',
    claimsQueueHeading: 'المطالبات',
    claimsQueueIntro:
      'كل مطالبة ضمن نطاق عملك، الأحدث أولاً. افتح مطالبة لتسجيلها أو توثيقها أو تقييمها أو تسويتها أو إغلاقها.',
    claimsQueueSearchLabel: 'بحث',
    claimsQueueSearchPlaceholder: 'رقم المطالبة أو مرجع المؤمِّن أو رقم الوثيقة',
    claimsQueueStatusFilterLabel: 'الحالة',
    claimsQueueStatusAll: 'كل الحالات',
    claimsQueueAlertOnlyLabel: 'التي تحتاج متابعة فقط',
    claimsQueueAlertOnlyHint: 'مطالبات لديها تنبيه متابعة غير مُغلق مع المؤمِّن.',
    claimsQueueNoneYet:
      'لا توجد مطالبات بعد. تظهر المطالبة هنا فور الإبلاغ عنها على وثيقة صادرة.',
    claimsQueueNoneMatch: 'لا توجد مطالبة تطابق هذا البحث. جرّب مرجعاً أو حالة أخرى.',
    claimsQueueRefusalAct: 'عرض المطالبات',
    /*
     * 🔴 THE FINAL WALK §ب-٢ — THE CLAIMS SECTION'S OWN REFUSAL ACT.
     *
     * `ClaimSection` rendered the SERVER'S English sentence — «You do not hold a permission
     * required to perform this action» — under «المطالبات» on the opportunity page, which is the
     * last section of the one screen the whole demo path runs through.
     *
     * ⛔ ITS OWN KEY WITH THE SAME TEXT (decision 157 ruling 2), never a second render of
     * `claimsQueueRefusalAct`: that one belongs to the claims QUEUE, and a later reword of the
     * queue's act would otherwise move a sentence on the opportunity page.
     */
    claimSectionRefusalAct: 'عرض المطالبات',
    claimsQueueLoadError: 'تعذر تحميل المطالبات — حاول مرة أخرى.',
    claimsQueueViewAria: 'فتح المطالبة {name}',
    claimsQueueNoNumberYet: 'لم يُسجَّل رقم مطالبة بعد',
    /* ── owner decision 187 ruling 4: the claims queue wears «المسار» (message 66 §4).
     *
     * ⚠️ FIVE KEYS, AND EVERY VALUE IS A SLICE. «كل المفتوحين» is the leads strip's own ratified
     * word (decision 167/15, `leadsStageAllOpen`), «المرحلة» and «الرقم» are column headings this
     * dictionary already carries elsewhere, «فتح السجل» is `usrHrRecordOpen` byte-identical, and
     * the «+» button reuses the shipped «تسجيل مطالبة». ⛔ Only the order sentence is written, and
     * it is in `docs/arabic-written-by-engineer.md` §٩ with the leads one it mirrors. ── */
    claimsStageAllOpen: 'كل المفتوحين',
    claimsQueueColNumber: 'الرقم',
    claimsQueueColStage: 'المرحلة',
    claimsOpenRecord: 'فتح السجل',
    claimsQueueOrderLegend: 'الأقدم في مرحلته أولاً.',
    claimsQueuePolicyLabel: 'الوثيقة',
    claimsQueueLossDateLabel: 'تاريخ الخسارة',
    claimsQueueEstimatedLabel: 'الخسارة التقديرية',
    claimsQueueAlertBadge: 'بانتظار المؤمِّن',
    claimsQueueDocsIncompleteBadge: 'التوثيق ناقص',
    claimsDetailBackButton: '→ كل المطالبات',
    claimsDetailLoadError: 'تعذر تحميل هذه المطالبة — حاول مرة أخرى.',
    claimsDetailNotFound:
      'لا توجد مطالبة بهذا المعرّف ضمن نطاق عملك.',
    claimsDetailHeading: 'المطالبة {name}',
    claimsDetailHeadingByLoss: 'مطالبة عن خسارة بتاريخ {at}',
    claimLossOnLabel: 'الخسارة بتاريخ',
    claimLargeClaimSuffix: 'مطالبة كبيرة',
    claimDeductibleShort: 'التحمّل',
    claimNetSettlementShort: 'الصافي',
    claimEstimatedShort: 'المقدَّر',
    claimSettlementApprovedSeparator: 'معتمد',
    claimClientPaymentConfirmedLabel: 'تم تأكيد دفعة العميل',
    claimAdjusterWorkFirstTitle: 'سجّل معاينة مُقيِّم الخسائر والتحقيق أولاً.',
    claimAdjusterInlineLabel: 'مُقيِّم الخسائر',
    claimLocationLabel: 'الموقع (اختياري)',
    claimInsurerRefShort: 'مرجع شركة التأمين',
    claimClientReceivedOn: 'استلم العميل مبلغ التسوية بتاريخ',
    claimDeclinedNote: 'مرفوضة من شركة التأمين — لا توجد دفعة. أغلق المطالبة لتشغيل إعادة احتساب معدّل الخسارة.',
    claimSecondApproveButton: 'الاعتماد الثاني للتسوية',
    claimRecordSettlementButton: 'تسجيل التسوية',
    claimBrokerProcessesPayment: 'الوسيط هو من ينفّذ هذه الدفعة (يستلزم معتمداً ثانياً)',
    claimApprovedAmountLabel: 'المبلغ المعتمد',
    claimFollowUpAlertHeading: 'تنبيه متابعة شركة التأمين',

    // FinanceSection.tsx
    financeSectionHeading: 'المالية',
    /* The same case -- the invoice and its collection follow the issued premium (197/1). */
    financeNoIssuedPremiumYet:
      'لا توجد بيانات مالية بعد. تظهر الفاتورة وتحصيلها هنا بعد تسجيل إصدار الوثيقة وقسطها.',
    financeLoadError: 'تعذر تحميل البيانات المالية — حاول مرة أخرى.',
    financePremiumLabel: 'القسط',
    financeTaxLabel: 'الضريبة',
    financeFeesLabel: 'الرسوم',
    financeCommissionDeductedLabel: 'خصم العمولة',
    financeTotalLabel: 'المجموع المستحق',
    financeStatusLabel: 'الحالة',
    financeCollectedLabel: 'المُحصَّل',
    financeOutstandingLabel: 'الرصيد المتبقي',
    financeInstalmentAmountLabel: 'مبلغ الدفعة',
    financePaymentReferenceLabel: 'مرجع الدفعة (إلزامي)',
    financeInstalmentsLabel: 'الدفعات المسجّلة',
    financeRemittedLabel: 'تم تحويله إلى المؤمِّن',
    financeTaxAmountLabel: 'مبلغ الضريبة',
    financeFeesAmountLabel: 'مبلغ الرسوم',
    financeDueDateLabel: 'تاريخ الاستحقاق',
    financeReceivedViaLabel: 'استلام عن طريق',
    financeIssueInvoiceButton: 'إصدار فاتورة',
    financeRecordCollectionButton: 'تسجيل تحصيل',
    financeReconcileButton: 'تسوية الأموال المستلمة',
    financeRemitButton: 'تحويل {amount} إلى المؤمِّن',
    financeMethodLabel: 'الطريقة',
    financeNoInvoiceMessage: 'لا توجد فاتورة قسط بعد. القسط المراد إصداره فاتورة: {amount} (يتم خصم العمولة تلقائياً من سعر العرض المُحدَّد).',
    financeCreateError: 'تعذر إتمام هذا الإجراء — حاول مرة أخرى.',
    /*
     * 🔴 WALK FINDING F3 — «ولا رسالة نجاح بعد القبض».
     *
     * ⛔ ولا تقول «سُدِّدت الفاتورة»: القبض الجزئيّ حالةٌ مشروعة وشائعة هنا — ومشية المالِكة نفسها
     * رصدت واحداً — وحالةُ الفاتورة بعده شأنُ صفِّها في الجدول لا شأنُ هذه الجملة.
     */
    finReceiptRecordedToast: 'سُجِّل القبض.',

    // CommissionSection.tsx
    commissionSectionHeading: 'العمولة',
    /*
     * The same case (197/1). ⛔ NOT `commissionNoneYet`, which is a DIFFERENT fact: that one
     * says an issued policy has no commission entry yet, and this one says there is no issued
     * policy to compute one from. Collapsing them would tell a reader the calculation is
     * pending when nothing has been issued.
     */
    commissionNoIssuedPremiumYet:
      'لا تُحسَب العمولة قبل تسجيل إصدار الوثيقة وقسطها. تظهر هنا بعد ذلك محسوبةً من القسط المُحصَّل.',
    commissionIntro: 'حساب عمولة الوسيط من القسط المُحصَّل.',
    commissionLoadError: 'تعذر تحميل بيانات العمولة — حاول مرة أخرى.',
    commissionNoneYet: 'لا يوجد إدخال عمولة لهذه الوثيقة بعد.',
    commissionAmountLabel: 'المبلغ',
    commissionCalculatedLabel: 'المُحسوبة',
    commissionStatusLabel: 'الحالة',
    commissionCalculateButton: 'حساب العمولة',
    commissionApproveButton: 'الموافقة',
    commissionApprovingButton: 'جارٍ الموافقة…',
    commissionCreateError: 'تعذر إتمام هذا الإجراء — حاول مرة أخرى.',

    // Enum labels


    claimStatusClosed: 'مغلقة',
    claimCoverageUnresolved: 'تعذّر تحديد التغطية بتاريخ الخسارة',
    claimCoverageOpenEnd: 'مفتوحة',
    claimCoverageInForce: 'نسخة التغطية السارية: {from} ← {to}',
    claimClosureHeading: 'الإغلاق',
    claimRunSweepButton: 'تشغيل مسح المتابعة',
    claimNotifySubmitButton: 'الإبلاغ عن مطالبة',
    claimThirdPartyInvolvedRow: 'يوجد طرف ثالث',
    claimFollowUpRaised: 'أُثير في {date}.',

    financeBillingStatusPaid: 'مدفوعة',
    financeMethodBank: 'تحويل بنكي',
    financeMethodCheque: 'شيك',
    financeMethodCash: 'نقد',
    financeMethodCard: 'بطاقة',
    financeInvoiceStatusInvoiced: 'صدرت الفاتورة',
    financeInvoiceStatusCollected: 'حُصِّلت',
    financeInvoiceStatusReconciled: 'سُوِّيت',
    financeInvoiceStatusRemitted: 'حُوِّلت إلى المؤمِّن',
    financeInvoiceStatusExceptionRaised: 'أُثيرت حالة استثناء',
    financeInvoiceStatusExceptionResolved: 'عُولجت حالة الاستثناء',

    commissionReconciledLabel: 'مُسوّاة',
    commissionRaiseOverrideButton: 'رفع تجاوز يدوي',
    // policies/page.tsx — the book-wide policy list (Process 20 work surface)
    policiesListHeading: 'الوثائق',
    policiesListIntro:
      'كل وثيقة يمكنك الاطلاع عليها. استخدم الحالة أو البحث للوصول إلى وثيقة بعينها.',
    policiesSearchLabel: 'بحث',
    policiesSearchPlaceholder: 'رقم الوثيقة أو فرع التأمين أو اسم العميل',
    policiesStatusFilterLabel: 'الحالة',
    policiesStatusAll: 'كل الحالات',
    policiesNoneYet:
      'لا توجد وثائق لعرضها. تظهر الوثيقة هنا بعد وضع فرصة مقبولة من العميل وإصدارها.',
    /*
     * 🔴 DECISION 209, Q8 — WHY THIS LIST IS EMPTY FOR A READER WHO OWNS NO CUSTOMERS.
     *
     * Her K2 walk met «لا توجد وثيقة مطابقة» as a claims officer and read it as a broken screen.
     * It was not: `GET /policies/search` filters to the ACTOR'S OWN customers unless they hold
     * `policy.all-owners.read`, and `demo.claims` owns ZERO — so the refusal was the correct
     * answer to the query that actually ran, and the screen simply did not say so.
     *
     * ⛔ `policiesNoneYet` CANNOT BE REUSED HERE, which is the whole point: «تظهر الوثيقة هنا بعد
     * … وإصدارها» tells a reader the office has issued none, and the office has issued plenty.
     * A true sentence about the wrong thing is what made the screen read as broken.
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 and registered in
     * `docs/arabic-written-by-engineer.md`. ⛔ It names no permission code and promises no grant —
     * decision 209 leaves who holds `policy.all-owners.read` to each office (rule 131), so the
     * sentence states the SCOPE of the list and stops.
     */
    policiesNoneForYourCustomers:
      'لا توجد وثائق لعملائك. هذه القائمة تعرض وثائق العملاء المُسنَدين إليك فقط.',
    policiesNoneMatch: 'لا توجد وثيقة تطابق هذا البحث. جرّب رقم وثيقة أو اسم عميل آخر.',
    policiesRefusalAct: 'عرض الوثائق',
    policiesLoadError: 'تعذر تحميل الوثائق — حاول مرة أخرى.',
    policiesCapNotice:
      'تعرض هذه القائمة أحدث {count} وثيقة. ضيّق البحث أو الحالة للوصول إلى وثائق أقدم.',
    policiesCountLabel: 'عدد الوثائق المعروضة: {count}',
    policiesViewAria: 'عرض الوثيقة {name}',
    policiesNoNumberYet: 'لم يصدر رقم بعد',
    policiesCustomerLabel: 'العميل',
    policiesLineLabel: 'فرع التأمين',
    // PolicyStatus, one key per enum member. The `policyStatus*` set further
    // up is a DIFFERENT, older vocabulary (Draft / Issuance pending /
    // Delivery pending) with no members for DISCREPANCY, VERIFIED, ISSUED or
    // DELIVERED — and, checked at the time of writing, no consumers at all,
    // which is why it drifted from the enum unnoticed. These are keyed to the
    // real enum and consumed through a Record<PolicyStatus, TranslationKey>,
    // so a new status becomes a compile error rather than a raw token on screen.
    policyStatePlacementConfirmed: 'وضع مؤكد',
    policyStateIssued: 'صادرة',
    policyStateCheckingInProgress: 'قيد الفحص',
    policyStateDiscrepancy: 'يوجد اختلاف',
    policyStateVerified: 'مُدقَّقة',
    policyStateDelivered: 'مُسلَّمة',
    policyStateActive: 'سارية',
    policyStateCancelled: 'ملغاة',
    policyStateExpired: 'منتهية',
    policyRemoveDocRowButton: 'إزالة',
    policyAttachDocsButton: 'إرفاق',
    policyQcResultLabel: 'فحص ضبط الجودة:',
    policyQcHeading: 'فحص ضبط الجودة',
    policyQcRerunHeading: 'إعادة تشغيل فحص ضبط الجودة',
    policyQcDiscrepancyBlocked: 'تباين — التسليم متوقّف',
    policyQcVerified: 'مُتحقَّق منها',
    policyAwaitingAcknowledgement: 'بانتظار إقرار العميل بالاستلام',
    policyDeliveryMethodEmail: 'البريد الإلكتروني',
    policyDeliveryMethodPortal: 'بوابة العملاء',
    policyDeliveryMethodCourier: 'شركة شحن',
    policyDeliveryMethodInPerson: 'تسليم شخصي',
    polClaimConfirmPaymentClose: 'تأكيد الدفع وإغلاق المطالبة',
    polCommissionReconcileMarkPaid: 'تسوية ووسم كمدفوعة',
    polClaimSurveyLabel: 'المعاينة',
    polClaimInvestigationLabel: 'التحقيق',
    polClaimVerdictLabel: 'القرار',
    policyCheckError: 'تعذّر تسجيل نتيجة التدقيق — حاول مرة أخرى.',
  },
  EN: {
    // PolicySection.tsx
    policySectionHeading: 'Policy',
    policyNoneYet: 'No policy placed yet.',
    policyLoadError: 'Could not load the policy — try again.',
    policyCommonLoading: 'Loading…',
    policyTypeLabel: 'Type',
    policyStatusLabel: 'Status',
    policyCoverageScheduleHeading: 'Coverage schedule',
    policySectionRequestedPremium: 'Requested {amount}',
    policySectionIssuedPremium: 'Issued {amount}',
    policySectionPremiumVariance: '(Δ {amount})',
    policySectionInception: 'Inception {date}',
    policySectionExpiry: 'Expiry {date}',
    policySectionScheduleEffective: 'Effective {date}',
    policySectionScheduleOngoing: 'ongoing',
    policySectionNamedPerils: 'perils:',
    policySectionExtensions: 'extensions:',
    policySectionCheckedBy: 'Checked by {name} on {date}',
    policySectionDeliveryRecipient: 'to {name}',
    policySectionReceiptAcknowledged: 'receipt acknowledged {date}',
    endorsementCommissionReversalLabel: 'commission reversal',
    endorsementBasisProRata: 'Pro-rata',
    endorsementBasisShortPeriod: 'Short-period',
    claimDocRequiredMark: '(required)',
    claimCardBrokerProcessed: 'broker-processed',
    claimCardSecondApproved: 'second-approved',
    claimCardAwaitingSecondApprover: 'awaiting a second approver',
    claimCardSettledMark: 'settled',
    polCommOverridePendingApproval: '(pending approval)',
    polCommOverrideApproved: '(approved)',
    polCommStatementAmountInline: 'Insurer statement amount',
    polCommStatementMustEqual: '(must equal {amount})',
    policyAcknowledgeReceiptButton: 'Acknowledge receipt',
    policyRequestedExtensionsLabel: 'Requested extensions',
    policyRequestedPerilsLabel: 'Requested named perils',
    policyRequestedSumsLabel: 'Requested sums insured',
    policyRequestedLimitsLabel: 'Requested limits',
    policyQcGroupLimits: 'Limits',
    policyQcGroupSums: 'Sums insured',
    policyQcGroupPerils: 'Named perils',
    policyQcGroupExtensions: 'Extensions',
    policyQcColRequested: 'Requested',
    policyQcColIssued: 'Issued',
    policyQcRowDiffers: 'Discrepancy',
    policyQcRowMatches: 'Matches',
    policyQcAddItem: 'Add',
    policyQcRemoveItem: 'Remove',
    policyQcBlockedBlankRow: 'Enter the Requested Coverage',
    policyIssuanceDuplicateItem:
      'A coverage item name is repeated — rename it or remove the duplicate row.',
    policyRequestedCoverageNote: 'Enter the Requested Coverage — the system compares it line-by-line against the issued schedule.',
    policyPiRiskEventLogged: 'A Professional Indemnity risk event has been logged.',
    policyAttachDocumentHeading: 'Attach a document',
    policyElectronicFileHeading: 'Electronic file documents',
    policyDownloadCertificate: 'Download certificate (PDF)',
    policyIssuedDocumentsHeading: 'Issued documents',
    policyMustBeJsonObject: 'Must be a non-empty JSON object.',
    policyRecordIssuanceHeading: 'Record insurer issuance',
    policyAddDocumentButton: 'Add document',
    policyDocFileNamePlaceholder: 'file name',
    policyDocStorageRefPlaceholder: 'storage reference',
    policyDocCategoryAria: 'Document {n} category',
    policyDocClassificationAria: 'Document {n} classification',
    policyDocFileNameAria: 'Document {n} file name',
    policyDocStorageRefAria: 'Document {n} storage reference',
    policyDownloadScheduleButton: 'Download schedule summary (PDF)',
    policyDeliveryHeading: 'Delivery',
    policyRecordDeliveryButton: 'Record delivery',
    policyNoClaimsYet: 'No claims yet.',
    policyDownloadInvoiceButton: 'Download invoice (PDF)',
    policyIntro: 'Placed once the client accepts; issuance records the insurer-issued policy number, premium, coverage schedule and documents.',
    policyInceptionDateLabel: 'Inception date',
    policyExpiryDateLabel: 'Expiry date (optional)',
    policyPlaceButton: 'Place policy',
    policyPlacingButton: 'Placing…',
    policyPolicyNumberLabel: 'Policy number',
    policyIssuedPremiumLabel: 'Issued premium',
    policyLimitsLabel: 'Limits (JSON)',
    policySumsInsuredLabel: 'Sums insured (JSON)',
    policyNamedPerilsLabel: 'Named perils',
    policyExtensionsLabel: 'Extensions',
    policyIssueButton: 'Record issuance',
    policyIssuingButton: 'Recording…',
    policyCheckButton: 'Run check',
    policyCheckingButton: 'Checking…',
    policyScheduleDownloadError: 'Could not generate the schedule summary — try again.',
    policyCertificateDownloadError: 'Could not generate the certificate — try again.',
    policyActionError: 'That action could not be completed — try again.',
    policyDeliveryRecipientLabel: 'Recipient',
    policyDeliveryRecipientPlaceholder: 'name / email / courier reference',
    policyRecordDeliveryButtonText: 'Record delivery',

    // EndorsementSection.tsx
    endorsementSectionHeading: 'Endorsements',
    endorsementNoActivePolicyYet:
      'No endorsements. An endorsement is recorded against an active policy, so it appears here once this opportunity has one.',
    endorsementIntro: 'Amend the policy after issuance: add lines, increase limits, change insurer.',
    endorsementLoadError: 'Could not load endorsements — try again.',
    endorsementNoneYet: 'No endorsements recorded yet.',
    endorsementCreateButton: 'Request endorsement',
    endorsementChangeTypeLabel: 'Change',
    endorsementRequestHeading: 'Request an endorsement',
    endorsementTypePositive: 'Positive (adds premium)',
    endorsementTypeNegative: 'Negative (returns premium)',
    endorsementEffectiveFromInputLabel: 'Effective from',
    endorsementEffectiveFromHint: 'The first day the endorsement applies.',
    endorsementCoverCeasesHint: 'The first day cover no longer applies.',
    endorsementAdvanceButton: 'Advance to insurer',
    endorsementCalculateButton: 'Calculate adjustment',
    endorsementPremiumAdjustmentLabel: 'Premium adjustment',
    endorsementCancellationLabel: 'Cancellation',
    endorsementApplyButton: 'Apply',
    endorsementApproveRefundButton: 'Approve refund',
    endorsementNotifyButton: 'Notify client',
    endorsementDisburseRefundButton: 'Pay refund',
    endorsementWorkingButton: 'Working…',
    endorsementActionError: 'That action could not be completed — try again.',
    endorsementCancellationReasonLabel: 'Reason',
    endorsementCancellationBasisLabel: 'Basis',
    endorsementCancelButton: 'Request cancellation',

    // ClaimSection.tsx
    claimSectionHeading: 'Claims',
    claimNoIssuedPolicyYet:
      'No claims. A claim is notified once this opportunity policy issuance is complete, and appears here then.',
    decisionNoRecommendationSentYet:
      'The recommendation has not been sent to the client yet. Once it is sent and the client decides, their decision appears here with its date and evidence.',
    claimIntro: 'Notify claim → register → document → assess → follow up → settle → close.',
    claimLoadError: 'Could not load claims — try again.',
    claimNotifyButton: 'Notify a claim',
    // OWNER DECISION 176 RULING 1 — its engineer note gives this half too: "Date of loss".
    claimLossDueDateLabel: 'Date of loss',
    claimCauseCategoryLabel: 'Cause category (optional)',
    claimCauseOfLossLabel: 'Cause of loss',
    claimNotifyingButton: 'Notifying…',
    claimCreateError: 'Could not create the claim — try again.',
    claimRegistrationHeading: 'Register with the insurer',
    claimRegistrationError: 'Registration could not be completed — try again.',
    claimInsurerRefLabel: 'Insurer claim reference',
    claimBrokerNumberLabel: 'Broker claim number (optional)',
    claimAdjusterLabel: 'Loss adjuster',
    claimAdjusterFirmLabel: 'Adjuster firm (optional)',
    claimRegisterButton: 'Register & assign adjuster',
    claimRegisteringButton: 'Registering…',
    claimDocumentationHeading: 'Documentation',
    claimDocumentationComplete: 'complete',
    claimDocumentationMissing: 'missing {docs}',
    claimDocTypeLabel: 'Document type',
    claimClassificationLabel: 'Classification',
    claimFileNameLabel: 'File name',
    claimStorageRefLabel: 'Storage reference',
    claimFileButton: 'File document',
    claimFilingButton: 'Filing…',
    claimDocError: 'That document could not be filed — try again.',
    claimAssessmentHeading: 'Assessment',
    claimCompletionDateLabel: 'Completion date (adjuster survey / investigation)',
    claimAlreadyRecorded: 'This has already been recorded.',
    claimSurveyButton: 'Mark survey complete',
    claimInvestigationButton: 'Mark investigation complete',
    claimSubmitButton: 'Submit for assessment',
    claimVerdictLabel: 'Assessment verdict',
    claimRecordVerdictButton: 'Record verdict',
    claimAssessmentError: 'That assessment step could not be completed — try again.',
    claimResolveAlertButton: 'Resolve',
    claimSettlementHeading: 'Settlement',
    claimSettlementError: 'That settlement step could not be completed — try again.',
    claimCloseButton: 'Close claim',
    claimRunning: 'Running…',
    endorsementRequesting: 'Requesting…',
    endorsementNoVersionYet: 'No schedule version yet.',
    endorsementNewVersionOpened: 'A new coverage-schedule version was opened.',
    endorsementCoverCeases: 'Cover ceases',
    endorsementRequestCancellation: 'Request a cancellation',
    endorsementPremiumUnsigned: 'Premium amount (unsigned)',
    endorsementRefundLabel: 'Refund',
    endorsementRefundApprovedBy: 'approved by {user}',
    endorsementRefundAwaiting: 'awaiting manager approval',
    endorsementRefundAutoCleared: 'auto-cleared (below threshold)',
    polFinInvoiceError: 'Could not generate the invoice — try again.',
    polCommStatementRef: 'Statement / payment reference',
    polCommStatementAmount: 'Statement amount',
    polCommOverrideReason: 'Reason (required, logged)',
    polCommOverrideAmount: 'Override amount',
    polCommManualOverride: 'Manual override',
    polCommGrossInclVat: 'Gross (incl. VAT)',
    claimSweepError: 'The follow-up sweep could not run — try again.',
    claimCloseError: 'The claim could not be closed — try again.',
    claimAlertResolveError: 'That alert could not be resolved — try again.',
    claimCompleteDocsFirst: 'Complete the mandatory documentation first.',
    claimSubrogationFlag: 'Flag for subrogation / recovery',
    claimSubrogationFlagged: 'subrogation / recovery flagged',
    claimThirdPartyContact: 'Third party contact (optional, stored encrypted)',
    claimThirdPartyName: 'Third party name (optional)',
    claimThirdPartyInvolved: 'A third party is involved',
    claimEstimatedLossLabel: 'Estimated loss',
    claimsQueueHeading: 'Claims',
    claimsQueueIntro:
      'Every claim in your book, newest first. Open a claim to register, document, assess, settle or close it.',
    claimsQueueSearchLabel: 'Search',
    claimsQueueSearchPlaceholder: 'Claim number, insurer reference or policy number',
    claimsQueueStatusFilterLabel: 'Status',
    claimsQueueStatusAll: 'All statuses',
    claimsQueueAlertOnlyLabel: 'Needs follow-up only',
    claimsQueueAlertOnlyHint: 'Claims with an unresolved insurer follow-up alert.',
    claimsQueueNoneYet:
      'No claims yet. A claim appears here as soon as one is notified against an issued policy.',
    claimsQueueNoneMatch: 'No claim matches this search. Try another reference or status.',
    claimsQueueRefusalAct: 'view claims',
    // The final walk §ب-٢ — the claims section's own act, same text, its own key.
    claimSectionRefusalAct: 'view claims',
    claimsQueueLoadError: 'Could not load claims — try again.',
    claimsQueueViewAria: 'Open claim {name}',
    claimsQueueNoNumberYet: 'No claim number yet',
    /* owner decision 187 ruling 4 — see the Arabic half for which words are slices. */
    claimsStageAllOpen: 'All open',
    claimsQueueColNumber: 'Number',
    claimsQueueColStage: 'Stage',
    claimsOpenRecord: 'Open record',
    claimsQueueOrderLegend: 'Longest in stage first.',
    claimsQueuePolicyLabel: 'Policy',
    claimsQueueLossDateLabel: 'Loss date',
    claimsQueueEstimatedLabel: 'Estimated loss',
    claimsQueueAlertBadge: 'Awaiting insurer',
    claimsQueueDocsIncompleteBadge: 'Documentation incomplete',
    claimsDetailBackButton: '← All claims',
    claimsDetailLoadError: 'Could not load this claim — try again.',
    claimsDetailNotFound:
      'No claim with that id is in your book.',
    claimsDetailHeading: 'Claim {name}',
    claimsDetailHeadingByLoss: 'Claim for a loss on {at}',
    claimLossOnLabel: 'Loss',
    claimLargeClaimSuffix: 'large claim',
    claimDeductibleShort: 'deductible',
    claimNetSettlementShort: 'net',
    claimEstimatedShort: 'Estimated',
    claimSettlementApprovedSeparator: 'approved',
    claimClientPaymentConfirmedLabel: 'Client payment confirmed',
    claimAdjusterWorkFirstTitle: 'Record the adjuster survey + investigation first.',
    claimAdjusterInlineLabel: 'adjuster',
    claimLocationLabel: 'Location (optional)',
    claimInsurerRefShort: 'Insurer ref',
    claimClientReceivedOn: 'Client received the settlement payment on',
    claimDeclinedNote: 'Declined by the insurer — no payment. Close the claim to trigger the Loss Ratio recompute.',
    claimSecondApproveButton: 'Second-approve settlement',
    claimRecordSettlementButton: 'Record settlement',
    claimBrokerProcessesPayment: 'The broker processes this payment (forces a second approver)',
    claimApprovedAmountLabel: 'Approved amount',
    claimFollowUpAlertHeading: 'Insurer follow-up alert',

    // FinanceSection.tsx
    financeSectionHeading: 'Finance',
    financeNoIssuedPremiumYet:
      'No finance yet. The invoice and its collection appear here once the policy issuance and its premium are recorded.',
    financeLoadError: 'Could not load finance data — try again.',
    financePremiumLabel: 'Premium',
    financeTaxLabel: 'Tax',
    financeFeesLabel: 'Fees',
    financeCommissionDeductedLabel: 'Less commission',
    financeTotalLabel: 'Total due',
    financeStatusLabel: 'Status',
    financeCollectedLabel: 'Collected',
    financeOutstandingLabel: 'Outstanding balance',
    financeInstalmentAmountLabel: 'Instalment amount',
    financePaymentReferenceLabel: 'Payment reference (required)',
    financeInstalmentsLabel: 'Recorded instalments',
    financeRemittedLabel: 'Remitted to insurer',
    financeTaxAmountLabel: 'Tax amount',
    financeFeesAmountLabel: 'Fees amount',
    financeDueDateLabel: 'Due date',
    financeReceivedViaLabel: 'Received via',
    financeIssueInvoiceButton: 'Issue invoice',
    financeRecordCollectionButton: 'Record collection',
    financeReconcileButton: 'Reconcile collected funds',
    financeRemitButton: 'Remit {amount} to insurer',
    financeMethodLabel: 'Method',
    financeNoInvoiceMessage: 'No premium invoice yet. Premium to bill: {amount} (commission is netted automatically from the placed quotation rate).',
    financeCreateError: 'That action could not be completed — try again.',
    finReceiptRecordedToast: 'The payment is recorded.',

    // CommissionSection.tsx
    commissionSectionHeading: 'Commission',
    commissionNoIssuedPremiumYet:
      'Commission is not calculated before the policy issuance and its premium are recorded. It appears here afterwards, computed from the collected premium.',
    commissionIntro: 'Calculate broker commission on the collected premium.',
    commissionLoadError: 'Could not load commission data — try again.',
    commissionNoneYet: 'No commission entry for this policy yet.',
    commissionAmountLabel: 'Amount',
    commissionCalculatedLabel: 'Calculated',
    commissionStatusLabel: 'Status',
    commissionCalculateButton: 'Calculate commission',
    commissionApproveButton: 'Approve',
    commissionApprovingButton: 'Approving…',
    commissionCreateError: 'That action could not be completed — try again.',

    // Enum labels


    claimStatusClosed: 'Closed',
    claimCoverageUnresolved: 'coverage at loss date could not be resolved',
    claimCoverageOpenEnd: 'open',
    claimCoverageInForce: 'coverage version in force: {from} → {to}',
    claimClosureHeading: 'Closure',
    claimRunSweepButton: 'Run follow-up sweep',
    claimNotifySubmitButton: 'Notify claim',
    claimThirdPartyInvolvedRow: 'Third party involved',
    claimFollowUpRaised: 'raised {date}.',

    financeBillingStatusPaid: 'Paid',
    financeMethodBank: 'Bank transfer',
    financeMethodCheque: 'Cheque',
    financeMethodCash: 'Cash',
    financeMethodCard: 'Card',
    financeInvoiceStatusInvoiced: 'Invoiced',
    financeInvoiceStatusCollected: 'Collected',
    financeInvoiceStatusReconciled: 'Reconciled',
    financeInvoiceStatusRemitted: 'Remitted',
    financeInvoiceStatusExceptionRaised: 'Exception raised',
    financeInvoiceStatusExceptionResolved: 'Exception resolved',

    commissionReconciledLabel: 'Reconciled',
    commissionRaiseOverrideButton: 'Raise manual override',
    // policies/page.tsx — the book-wide policy list (Process 20 work surface)
    policiesListHeading: 'Policies',
    policiesListIntro:
      'Every policy you can see. Filter by status or search to reach a specific one.',
    policiesSearchLabel: 'Search',
    policiesSearchPlaceholder: 'Policy number, insurance line, or client name',
    policiesStatusFilterLabel: 'Status',
    policiesStatusAll: 'All statuses',
    policiesNoneYet:
      'No policies to show. A policy appears here once an accepted opportunity has been placed and issued.',
    policiesNoneForYourCustomers:
      'No policies for your customers. This list shows the policies of the customers assigned to you.',
    policiesNoneMatch:
      'No policy matches that search. Try a different policy number or client name.',
    policiesRefusalAct: 'view policies',
    policiesLoadError: 'Could not load policies — try again.',
    policiesCapNotice:
      'Showing the most recent {count} policies. Narrow the search or status to reach older ones.',
    policiesCountLabel: 'Showing {count} policies',
    policiesViewAria: 'View policy {name}',
    policiesNoNumberYet: 'No number issued yet',
    policiesCustomerLabel: 'Client',
    policiesLineLabel: 'Insurance line',
    // See the AR note above: keyed to the real PolicyStatus enum, unlike the
    // older `policyStatus*` set.
    policyStatePlacementConfirmed: 'Placement confirmed',
    policyStateIssued: 'Issued',
    policyStateCheckingInProgress: 'Checking in progress',
    policyStateDiscrepancy: 'Discrepancy',
    policyStateVerified: 'Verified',
    policyStateDelivered: 'Delivered',
    policyStateActive: 'Active',
    policyStateCancelled: 'Cancelled',
    policyStateExpired: 'Expired',
    policyRemoveDocRowButton: 'Remove',
    policyAttachDocsButton: 'Attach',
    policyQcResultLabel: 'Quality-control check:',
    policyQcHeading: 'Quality-control check',
    policyQcRerunHeading: 'Re-run the quality-control check',
    policyQcDiscrepancyBlocked: 'DISCREPANCY — Delivery blocked',
    policyQcVerified: 'verified',
    policyAwaitingAcknowledgement: 'awaiting client acknowledgement',
    policyDeliveryMethodEmail: 'Email',
    policyDeliveryMethodPortal: 'Client portal',
    policyDeliveryMethodCourier: 'Courier',
    policyDeliveryMethodInPerson: 'In person',
    polClaimConfirmPaymentClose: 'Confirm payment & close claim',
    polCommissionReconcileMarkPaid: 'Reconcile & mark paid',
    polClaimSurveyLabel: 'Survey',
    polClaimInvestigationLabel: 'Investigation',
    polClaimVerdictLabel: 'Verdict',
    policyCheckError: 'The check could not be recorded. Try again.',
  },
} as const;
