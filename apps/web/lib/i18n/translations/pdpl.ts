// PDPL / privacy cluster — Consent (M03), Data Subject Requests (M04),
// Retention & Disposal (M06), Cross-Border Transfer (M07), Data Sharing
// (M08), DPIA (M10), Privacy Notices, RoPA, and the DPO Workspace.
//
// Same convention as every dictionary before it. The Arabic here is the
// regulated register: Jordan PDPL No. 24/2023 vocabulary, written for a DPO
// or compliance officer rather than transliterated from the English.
//
// Terms fixed once and reused across all nine screens:
//   صاحب البيانات      data subject
//   الموافقة            consent
//   سحب الموافقة        withdrawal of consent
//   المعالجة            processing
//   الاحتفاظ / الإتلاف   retention / disposal
//   الحجز القانوني       legal hold
//   النقل عبر الحدود     cross-border transfer
//   تقييم الأثر على حماية البيانات   DPIA
//   سجل أنشطة المعالجة   RoPA
//   مسؤول حماية البيانات  Data Protection Officer
export const PDPL = {
  AR: {
    // ---- Consent (M03) --------------------------------------------------
    consHeading: 'إدارة الموافقات',
    consIntro:
      'تسجيل قرار الموافقة (منح أو رفض صريح) عند نقطة تماس محدّدة. الموافقة والمعالجة بمقتضى الضرورة التعاقدية ضابطان منفصلان ومستقلان دائماً (PRIV-SOP-04) — ولا تُدمج الموافقة التسويقية مع أي غرض آخر أبداً. وسحب الموافقة إجراء من خطوتين: طلب السحب (ويبدأ مهلة يومَي عمل)، ثم تأكيده (فيُثبَت في السجل، ويوقف فوراً أي إرسال تسويقي لاحق إذا كانت الموافقة تسويقية).',
    consDataSubjectLabel: 'صاحب البيانات',
    consDataSubjectKindLabel: 'نوع صاحب البيانات',
    consKindCustomer: 'عميل',
    consKindInsuredPerson: 'شخص مؤمَّن عليه',
    consKindLead: 'عميل محتمل',
    consSubjectLead: 'عميل محتمل',
    consCustomerIdLabel: 'العميل',
    consInsuredPersonIdLabel: 'اعرض موافقات شخص مؤمَّن واحد فقط',
    consLeadIdLabel: 'اعرض موافقات عميل محتمل واحد فقط',
    consPurposeLabel: 'الغرض',
    consDecisionLabel: 'القرار',
    consGrant: 'منح',
    consDecline: 'رفض',
    consTextVersionLabel: 'إصدار نص الموافقة',
    consTextVersionPlaceholder: 'مثال: privacy-notice-v1.2',
    consFilterLabel: 'اعرض موافقات عميل واحد فقط',
    pnNoneForTouchpoint: 'لم يُنشر إشعار خصوصية لنقطة التواصل هذه بعد.',
    consNoDecisionYet: 'لم يُسجَّل أي قرار بعد.',
    consPreviouslyDeclined: 'سبق الرفض.',
    /* 🔴 CLOSURE B ITEM 31 — written by the engineer per decision 180 ruling 1 and registered
       in `docs/arabic-written-by-engineer.md`. The widget rendered «Granted 2026-11-19 (v3)»
       and «Previously withdrawn 2026-11-19.» in English, on SIX screens, on the control that
       captures a real customer's consent.
       ⚠️ «سبق السحب في …» takes its opening from `consPreviouslyDeclined` directly above —
       the sibling state's own shipped words — and adds the date this one has and that one
       does not. ⛔ The version stays in the line: a consent points AT a version (القرار ١٨٩), and one whose
       version is invisible cannot be checked against the text that was shown.
       ⚠️ HER DECISION NUMBER IS IN ARABIC DIGITS HERE ON PURPOSE, as the Arabic comments in these
       dictionaries already write theirs. `check:legal-numbers` treats this whole 950-line object
       as the VALUE of a `PDPL` declaration whose header cites the PDPL law, so ANY bare ASCII
       number anywhere inside it reads as a hard-coded legal figure — it refused this file on a
       plain ASCII one. ⚠️ And this very note quoted the digits once and tripped the gate AGAIN — the comment-quotes-the-pattern class, third time in this batch. ⛔ Declaring the figure would have been the wrong repair: there is no figure. */
    consGrantedOn: 'مُنِحت في {التاريخ} (الإصدار {الإصدار})',
    /* ⚠️ A SEPARATE SENTENCE FOR A MISSING DATE rather than a dash in the slot. The old line
       printed «Granted — (v3)», and a dash inside a sentence is decision 125's defect in its
       quietest form: the reader cannot tell a missing date from a date nobody recorded. */
    consGrantedDateUnknown: 'مُنِحت، وتاريخها غير مسجَّل (الإصدار {الإصدار})',
    consPreviouslyWithdrawn: 'سبق السحب في {التاريخ}.',
    consWithdrawing: 'جارٍ سحب الموافقة…',
    // SLICED from the line above — «سحب الموافقة» — rather than written. A verbal
    // noun is this dictionary's own convention for a button («تأكيد», «إزالة»,
    // «تنزيل»), so no imperative had to be constructed.
    //
    // «سحب» and NOT «إلغاء»: in this product «إلغاء» is a policy CANCELLATION, and
    // the discard control's own note in `common.ts` guards that collision. «سحب
    // الموافقة» is also the standard term and is already the one this screen uses
    // while the withdrawal is in flight.
    consWithdrawButton: 'سحب الموافقة',
    consCaptureFailed: 'فشل تسجيل الموافقة — حاول مرة أخرى.',
    consStatusLoadError: 'تعذّر تحميل حالة الموافقة — حاول مرة أخرى.',
    consWidgetRefusalAct: 'عرض سجلات موافقة هذا العميل',
    consFilterButton: 'تصفية',
    consRecordButton: 'تسجيل القرار',
    consSavingButton: 'جارٍ الحفظ…',
    consColMarketing: 'تسويقية',
    consColStatus: 'الحالة',
    consColTextVersion: 'إصدار النص',
    consColActions: 'الإجراءات',
    consRequestWithdrawal: 'طلب السحب',
    consConfirmWithdrawal: 'تأكيد السحب',
    consLoading: 'جارٍ التحميل…',
    consNone: 'لا توجد سجلات موافقة بعد.',
    consLoadError: 'تعذّر تحميل سجلات الموافقة — حاول مرة أخرى.',
    consSubmitError: 'تعذّر حفظ القرار — حاول مرة أخرى.',
    consWithdrawalLogged: 'سُجِّل طلب سحب الموافقة — يجب تحديث السجل قبل {due}.',
    consWithdrawalSlaDeadline: 'الموعد النهائي المقرَّر',
    consRequestError: 'تعذّر تنفيذ الطلب — حاول مرة أخرى.',
    consWithdrawError: 'تعذّر تنفيذ السحب — حاول مرة أخرى.',
    consRefusalAct: 'عرض سجلات الموافقة',
    consStatusGranted: 'ممنوحة',
    consStatusDeclined: 'مرفوضة',
    /* 🔴 THE STATUS COLUMN HARDCODED ENGLISH IN TWO OF ITS THREE BRANCHES — it rendered
       `Active` and `` `Withdrawn ${date}` `` as LITERALS beside a third branch that called
       `t()`, on the PDPL consent register. Found while putting the screen on `ListPage`
       (message ٧٠ §٥).
       ⚠️ THE DECISION NUMBERS BELOW ARE IN ARABIC-INDIC DIGITS ON PURPOSE: `check:legal-numbers`
       reads this whole dictionary as the VALUE of a declaration whose header cites the PDPL law,
       so any bare ASCII number here reads as a legal figure — the recorded trap, which refused
       this very comment on ١٢ ك١.
       ⛔ The withdrawn branch needed NO new Arabic: `consPreviouslyWithdrawn` is a ratified
       sentence that already carries the date slot (١٨٠/١ says USE one before writing one).
       ⚠️ This is the only new word, and its VALUE is copied: `slaPolStatusActive` and
       `cbjApprovalStatusCurrent` both ship «سارية» in the feminine, which agrees with
       «موافقة». ⛔ Their KEYS are not borrowed — one word in two homes is ١٥٧/٢, and the
       house convention is a key per screen with the value copied. */
    consStatusActive: 'سارية',
    consStatusNeverGranted: 'لم تُمنح قط',
    consTextVersionRowAria: '{label} — إصدار نص الموافقة',

    // ---- Data Subject Requests (M04) ------------------------------------
    dsrHeading: 'طلبات أصحاب البيانات',
    dsrIntro:
      'طلبات الاطلاع أو التصحيح أو الحذف أو الاعتراض، تُسجَّل لحظة ورودها. وتُتابَع مقابل مهلة خمسة عشر يوم عمل (الاطلاع/الحذف) أو عشرة أيام عمل (التصحيح/الاعتراض)، مع تصعيد إلى مسؤول حماية البيانات ثم المدير العام. ولا يجوز اعتبار طلب الحذف مُنفَّذاً بالكامل ما دام هناك حجز احتفاظ قائم — يُستخدم التنفيذ الجزئي بدلاً من ذلك. ويتطلب الإغلاق اعتماد مسؤول حماية بيانات غير الذي عالج الطلب.',
    dsrCustomerIdLabel: 'العميل',
    /* ⛔ NO NEW ARABIC: «تصفية» is the word `consFilterButton` already ships. A key belongs to
       its screen, which is why this is a second key and not a reuse of the consent one. */
    dsrFilterButton: 'تصفية',
    dsrTypeLabel: 'النوع',
    dsrColCustomer: 'العميل',
    dsrColStatus: 'الحالة',
    dsrColSlaDue: 'استحقاق المهلة',
    dsrColAction: 'الإجراء',
    dsrNoRetentionHold: 'لا يوجد حجز احتفاظ قائم',
    dsrVerifyIdentity: 'التحقق من الهوية',
    dsrClockHeading: 'ساعة المهلة القانونية',
    dsrClockCounts: 'موقوفة: {paused} من {open} ساعة مفتوحة',
    dsrClockReason: 'سبب إيقاف الساعة',
    dsrClockReasonHint:
      'اذكر سبب توقف المهلة — عشرة أحرف على الأقل. يُسجَّل السبب في سجل التدقيق لكل ' +
      'ساعة تُوقف، وساعة موقوفة بلا سبب مذكور لا تختلف عن ساعة نسي أحدهم استئنافها.',
    dsrClockPause: 'إيقاف الساعة',
    dsrClockResume: 'استئناف الساعة',
    dsrClockDone: 'إغلاق',
    dsrClockLoadError: 'تعذّر قراءة حالة الساعة — حاول مرة أخرى.',
    dsrClockActionError: 'تعذّر تنفيذ الإجراء على الساعة — حاول مرة أخرى.',
    dsrStartButton: 'بدء المعالجة',
    dsrAssignButton: 'إسناد',
    dsrExtendButton: 'تمديد 15 يوماً',
    dsrFulfilButton: 'تنفيذ',
    dsrPartiallyFulfilButton: 'تنفيذ جزئي',
    dsrRejectButton: 'رفض',
    dsrCloseButton: 'إغلاق',
    dsrTextPlaceholder: 'معرّف مسؤول حماية البيانات / السبب / المبرّر',
    dsrRetentionRefPlaceholder: 'مرجع جدول الاحتفاظ',
    dsrLogButton: 'تسجيل الطلب',
    dsrSavingButton: 'جارٍ الحفظ…',
    dsrLoading: 'جارٍ التحميل…',
    dsrNone: 'لا توجد طلبات لأصحاب البيانات.',
    dsrLoadError: 'تعذّر تحميل طلبات أصحاب البيانات — حاول مرة أخرى.',
    dsrViewCustomerRfqs: 'طلبات عروض الأسعار لهذا العميل',
    dsrActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    dsrRefusalAct: 'عرض طلبات أصحاب البيانات',
    dsrStatusReceived: 'وارد',
    dsrStatusIdentityVerified: 'تم التحقق من الهوية',
    dsrStatusInProgress: 'قيد المعالجة',
    dsrStatusFulfilled: 'مُنفَّذ',
    dsrStatusPartiallyFulfilled: 'مُنفَّذ جزئياً',
    dsrStatusRejected: 'مرفوض',
    dsrStatusClosed: 'مغلق',
    dsrChannelPost: 'بريد',
    dsrChannelTelephone: 'هاتف',
    dsrChannelInPerson: 'حضورٌ شخصيّ',
    dsrChannelWebsiteForm: 'نموذجُ الموقع',
    dsrChannelLabel: 'كيف وصل الطلب',
    dsrRequestTextLabel: 'نصُّ الطلب كما ورد',
    dsrTypeAccess: 'اطلاع',
    dsrTypeCorrection: 'تصحيح',
    dsrTypeDeletion: 'حذف',
    dsrTypeObjection: 'اعتراض',
    dsrTextAria: 'نص الطلب',
    dsrRetentionRefAria: 'مرجع جدول الاستبقاء',
    dsrNoRetentionHoldAria: 'لا يوجد حجز استبقاء مفتوح',

    // ---- Retention & Disposal (M06) -------------------------------------
    rdHeading: 'الاحتفاظ والإتلاف',
    rdIntro:
      'جدول مدد الاحتفاظ لكل فئة سجلات (بانتظار تأكيد المستشار القانوني)، والحجوزات القانونية التي تستثني فئة من الإتلاف الدوري، ومسار الإتلاف بالرقابة المزدوجة (يرشّح مدير الدائرة، ويعتمد مسؤول حماية البيانات، ويُشهَد على التنفيذ، وتُشترط شهادة إتلاف قبل الإغلاق — بمهلة تنفيذ ثلاثين يوماً).',
    rdScheduleHeading: 'جدول الاحتفاظ',
    rdRecordCategoryLabel: 'فئة السجلات',
    rdRetentionMonthsLabel: 'مدة الاحتفاظ (بالأشهر)',
    rdLegalBasisLabel: 'السند القانوني (اختياري)',
    rdAddCategoryButton: 'إضافة فئة',
    rdColCategory: 'الفئة',
    rdColMonths: 'الأشهر',
    rdColLegalBasis: 'السند القانوني',
    rdColConfirmed: 'مؤكَّدة',
    rdColAction: 'الإجراء',
    rdSaveButton: 'حفظ',
    rdConfirmButton: 'تأكيد',
    rdNoScheduleItems: 'لا توجد بنود في جدول الاحتفاظ بعد.',
    rdHoldsHeading: 'الحجوزات القانونية',
    rdScopeLabel: 'النطاق',
    rdHoldCustomerIdLabel: 'العميل (اختياري)',
    rdPlaceHoldButton: 'فرض حجز',
    rdNoHolds: 'لا توجد حجوزات قانونية.',
    rdColSubject: 'الموضوع',
    rdColNextReviewDue: 'الاستحقاق التالي للمراجعة',
    rdColStatus: 'الحالة',
    rdRecordReviewButton: 'تسجيل مراجعة',
    rdReleaseButton: 'رفع الحجز',
    // The legal hold's OTHER state, beside its opposite. «سارية» is COPIED from
    // `slaPolStatusActive` and verified as a copy.
    //
    // A CORRECTION OF MY OWN from one commit earlier, where this was declared for
    // the owner on the ground that «سارية» carries a recorded caution. It does —
    // but that caution is about a PI RECORD being current while its COVER has
    // lapsed, and this product ALREADY uses «سارية» for a non-cover thing being in
    // force: an SLA policy. A legal hold in force is the same concept.
    //
    // «على رأس عمله» (`empdActive`) was the wrong candidate and both read 'Active'
    // in English — an EMPLOYEE at his post. Caught by reading the Arabic.
    rdHoldInForce: 'سارية',
    rdReleased: 'مرفوع',
    rdBatchesHeading: 'دفعات الإتلاف',
    rdBatchCategoryIdLabel: 'فئة السجلات التي تُتلفها هذه الدفعة',
    rdNominateBatchButton: 'ترشيح دفعة',
    rdNoBatches: 'لا توجد دفعات إتلاف.',
    rdColSlaDue: 'استحقاق المهلة',
    rdColCertificate: 'الشهادة',
    rdManagerApproveButton: 'اعتماد المدير',
    rdDpoApproveButton: 'اعتماد مسؤول حماية البيانات',
    rdRecordExecutionButton: 'تسجيل التنفيذ',
    rdIssueCertificateButton: 'إصدار الشهادة',
    rdCloseButton: 'إغلاق',
    rdAttached: 'مرفقة',
    rdNoPeriodSet:
      'لم تُحدَّد مدّة',
    rdFloorApplies:
      'يسري حدٌّ أدنى نظاميٌّ: {article} — {months} شهرًا على الأقل. تضع الشركةُ مدّتَها عند هذا الحدِّ أو أعلى منه بناءً على استشارتِها القانونية.',
    rdInertNothingMeasured:
      'لا يُحتسَبُ شيءٌ على هذه الفئةِ ولا يُقترَحُ أيُّ سجلٍّ للتخلُّصِ منه، إلى أن تُحدَّدَ المدّةُ ويُصادِقَ عليها المستشارُ القانوني.',
    rdDraftPending: 'مسودّة — قيد الانتظار',
    rdNoFloorNotice:
      'هذا النظامُ لا يعرف حدّاً أدنى قانونياً لفئةٍ بهذا الاسم — وهذا لا يعني أنّ القانونَ لا يضع لها حدّاً. فإن كانت هذه سجلّاتَ «اعرف عميلك» فحدُّها خمسُ سنواتٍ على الأقل بموجب قانون مكافحة غسل الأموال وتمويل الإرهاب رقم 20 لسنة 2021 (المادة 17/أ)، تُحسَب من إتمامِ المعاملة أو انتهاءِ العلاقة، أيُّهما أطول. وإن كانت سجلّاتٍ ماليةً أو تجاريةً فحدُّها عشرُ سنواتٍ من إغلاقِ المعاملة بموجب قانون التجارة رقم 12 لسنة 1966 (المادة 19). اكتب سببَ المدّة التي اخترتَها، وأقِرَّ بأنّك قرأتَ ما سبق.',
    rdNoFloorHeading: 'فئةٌ لا نعرف لها حدّاً أدنى',
    rdNoFloorReasonLabel: 'سببُ المدّة التي اخترتَها',
    rdNoFloorAcknowledgeLabel: 'أُقِرُّ بأنّي قرأتُ ما سبق',
    rdNoFloorSaveButton: 'احفظ مع هذا الإقرار',
    rdNoFloorReasonTooShort:
      'اكتب سبباً لا يقلُّ عن عشرة أحرف — فالسؤالُ بعد سنةٍ هو لماذا اختيرت هذه المدّة.',
    rdNoFloorDeclaredOn: 'أُقِرَّ بهذه المدّة',
    rdNoticeHeading: 'مدَدُ الاحتفاظِ المنتهية',
    rdNoticeLoading: 'جارٍ قراءةُ مدَدِ الاحتفاظ…',
    rdNoticeNone: 'لا توجدُ فئةٌ انتهت مدّتُها.',
    rdNoticeColCategory: 'فئةُ السجلات',
    rdNoticeColElapsed: 'سجلّاتٌ انتهت مدّتُها',
    rdNoticeColBasis: 'الأساسُ القانونيُّ للحدِّ الأدنى',
    rdNoticeColCountedFrom: 'تُحسَبُ المدّةُ من',
    rdNoticeColChoices: 'الخيارات',
    rdNoticeUnwatched:
      'هذا النظامُ لا يعرفُ أيَّ سجلّاتٍ تعنيها هذه الفئة، فلا يَعُدُّها ولن يُنبّهَ عنها أبداً. المدّةُ التي حدّدتَها مُسجَّلة، والحدُّ الأدنى القانونيُّ ما زال يسري عليها — لكن لا شيءَ هنا يراقبُ الوقت.',
    rdNoticeNoHold: 'لا يوجدُ حجزٌ قانونيٌّ على هذه السجلات.',
    rdNoticeExtend: 'تمديد',
    rdNoticeExtendHeading: 'تمديدُ مدّةِ الاحتفاظ',
    rdNoticeMonthsLabel: 'التمديدُ بالأشهر',
    rdNoticeBasisLabel: 'الأساس',
    rdNoticeNoteLabel: 'ما يستندُ إليه المكتبُ فعلاً',
    rdNoticeInstrumentLabel: 'النصُّ التشريعيُّ (التشريع)',
    rdNoticeArticleLabel: 'المادة',
    rdNoticeHoldLabel: 'الحجزُ الذي يستندُ إليه التمديد',
    rdNoticeExtendSubmit: 'سجّلِ التمديد',
    rdNoticeBasisLegislative: 'نصٌّ تشريعيٌّ مُسمّى',
    rdNoticeBasisHold: 'حجزٌ قانونيٌّ أو نزاعٌ قائم',
    rdNoticeBasisConsent: 'موافقةٌ صريحةٌ من العميل — غيرُ متاحة',
    rdNoticeConsentWhy:
      'هذا الأساسُ يحتاجُ أن تَنُصَّ الموافقةُ المسجّلةُ على مدّتِها، حتى يُمكنَ رفضُ تمديدٍ يتجاوزُ ما وافقَ عليه العميل. والموافقاتُ في هذا النظامِ تحملُ غرضاً وتاريخَ منحٍ وتاريخَ سحبٍ، ولا تحملُ مدّة. فلا يُعرَضُ هذا الأساسُ حتى تُسجَّلَ المدّة.',
    rdBlockedHeading:
      'مرحلةُ الحجب',
    rdBlockedWhat:
      'السجلُّ الذي انتهت مدّةُ احتفاظِه يدخلُ مرحلةَ الحجب: يُحفَظُ لاستيفاءِ الحدِّ القانونيِّ الأدنى، ولا يُعالَج. أربعةُ شروطٍ تجعلُ هذا حجباً قانونياً وليس وصفاً: (1) لا يدخلُ أيَّ معالجةٍ جارية — فقد خرجَ من مسحِ مكافحةِ غسلِ الأموال، ومن تجميعِ العمولات، ومن صورةِ مستحقّاتِ الشركات؛ (2) لا يظهرُ للموظّفِ العادي؛ (3) لا يُستخرَجُ إلّا بطلبٍ قضائيٍّ أو بتدقيقٍ رسميٍّ من البنكِ المركزيِّ الأردني، بسببٍ مُدوَّنٍ وبصلاحيةٍ خاصة؛ (4) ولا يُمحى في هذه المرحلةِ ولو طلبَ العميلُ ذلك.',
    rdBlockedScopeLimit:
      'وهذه المرحلةُ تسري على الفئاتِ التي يستطيعُ النظامُ قياسَ مدّتِها فقط. أمّا ملفُّ العميلِ وسجلّاتُ العنايةِ الواجبةِ فلا تدخلُها: المادةُ 17/أ تَحسُبُ المدّةَ من إتمامِ العمليةِ أو من انتهاءِ العلاقةِ، أيُّهما أطول، ولا يُسجِّلُ هذا النظامُ تاريخاً لانتهاءِ العلاقة. فلا تُقاسُ مدّتُها، ولا يُقالُ إنّها محجوبة.',
    rdRetrieveCategoryLabel:
      'الفئةُ التي تنتمي إليها هذه السجلّات',
    rdRetrieveHeading:
      'استخراجُ سجلٍّ محجوب',
    rdRetrieveBasisLabel:
      'على أيِّ أساسٍ يُستخرَجُ',
    rdRetrieveBasisJudicial:
      'طلب قضائي',
    rdRetrieveWhenJudicial:
      'يُختارُ هذا السببُ إذا وصلَ المكتبَ كتابٌ من محكمةٍ أو من النيابةِ العامّةِ أو من دائرةِ التنفيذِ أو من أيِّ جهةٍ قضائيّةٍ يَطلُبُ مستنداً من الأرشيف.',
    rdRetrieveWriteJudicial:
      'ويُكتَبُ في الخانة: الجهةُ التي طلبت باسمِها، ورقمُ كتابِها وتاريخُه، ورقمُ الدعوى إن وُجِد، وما طُلِبَ بالتحديد.',
    rdRetrieveEgJudicial:
      'مثال: محكمةُ بدايةِ عمّان — كتابٌ رقم 1234 تاريخ 5/3/2026 — الدعوى 567/2026 — وثيقةُ تأمينِ العميل (فلان) وإيصالاتُ أقساطِها.',
    rdRetrieveBasisCbj:
      'تدقيق البنك المركزي',
    rdRetrieveWhenCbj:
      'يُختارُ هذا السببُ إذا كانَ الاسترجاعُ لتدقيقٍ رسميٍّ من البنكِ المركزيِّ الأردنيّ.',
    rdRetrieveWriteCbj:
      'ويُكتَبُ في الخانة: أيُّ تدقيقٍ هو — رقمُ كتابِ البنكِ المركزيِّ وتاريخُه، أو الفترةُ التي يُغطّيها التدقيق — ومَن طلبَ المستندَ من فريقِ التدقيق، وما طُلِبَ بالتحديد.',
    rdRetrieveEgCbj:
      'مثال: تدقيقُ البنكِ المركزيِّ لفترةِ 2025 — كتابٌ رقم 789 تاريخ 10/2/2026 — ملفُّ «اعرف عميلك» للعميل (فلان).',
    rdRetrieveBasisAmlu:
      'طلب وحدة مكافحة غسل الأموال وتمويل الإرهاب',
    rdRetrieveWhenAmlu:
      'يُختارُ هذا السببُ إذا وصلَ المكتبَ طلبٌ من وحدةِ مكافحةِ غسلِ الأموالِ وتمويلِ الإرهاب.',
    rdRetrieveWriteAmlu:
      'ويُكتَبُ في الخانة: رقمُ كتابِ الوحدةِ وتاريخُه، واسمُ العميلِ أو السجلِّ المطلوبِ، وما طُلِبَ بالتحديد.',
    rdRetrieveEgAmlu:
      'مثال: وحدةُ مكافحةِ غسلِ الأموال — كتابٌ رقم 456 تاريخ 8/3/2026 — ملفُّ «اعرف عميلك» وسجلُّ الفرزِ للعميل (فلان) وإيصالاتُ أقساطِه.',
    rdRetrieveBasisOther:
      'أخرى',
    rdRetrieveWhenOther:
      'يُختارُ هذا السببُ إذا كانَ الاسترجاعُ لسببٍ مشروعٍ لا يَنطبِقُ عليه أيٌّ من الأسبابِ السابقة — ويُكتَبُ السببُ نفسُه في الخانة.',
    rdRetrieveKindsOther:
      'ومن أمثلتِه: شكوى عميلٍ يُعادُ فحصُها · مطالبةٌ تُعادُ فتحُها من شركةِ التأمين · تدقيقُ دائرةِ ضريبةِ الدخلِ والمبيعات · طلبُ العميلِ نسخةً من ملفِّه · تدقيقُ مدقّقِ حساباتِ المكتبِ السنويّ · مراجعةٌ داخليةٌ أو تحقيقٌ داخليّ.',
    rdRetrieveWriteOther:
      'ويُكتَبُ في الخانة: مَن طلب، وبأيِّ كتابٍ أو طلبٍ وتاريخِه إن وُجِد، وما طُلِبَ بالتحديد.',
    rdRetrieveEgOther:
      'مثال: شكوى العميل (فلان) رقم 12 — أُعيدَ فحصُها بطلبِ مديرِ المكتبِ تاريخ 5/3/2026 — ملفُّ الشكوى ومرفقاتُها.',
    rdRetrieveBasisShared:
      'هذا الملفُّ خرجَ من الأرشيفِ بعدَ انتهاءِ مدّةِ حفظِه، وما يُكتَبُ هنا هو جوابُ المكتبِ إذا سُئِلَ لاحقاً: لماذا استُرجِع، ولمن.',
    rdRetrieveRecordsLabel:
      'السجلّاتُ التي طلبَها القضاءُ أو التدقيق',
    rdRetrieveNoteLabel:
      'مَن طلبَ، ولأيِّ غرض',
    rdRetrieveSubmit:
      'سجّلِ الاستخراج',
    rdRetrieveAppendOnly:
      'السجلُّ أدناه لا يُعدَّلُ ولا يُحذَفُ بعد كتابتِه.',
    rdRetrieveRegisterHeading:
      'سجلُّ الاستخراجات',
    rdRetrieveNone:
      'لم يُستخرَج أيُّ سجلٍّ محجوبٍ بعد.',
    rdRetrieveColBasis:
      'الأساس',
    rdRetrieveColNote:
      'البيان',
    rdRetrieveColWho:
      'مَن استخرجَه',
    rdRetrieveColWhen:
      'متى',

    // THE EXTENSION REGISTER — owner decision 43. Four new keys and every Arabic run sliced
    // out of a string already in the product, never typed: «سجل X» is this dictionary's own
    // register-heading shape (`dpowHoldRegister`, `dpowCbtRegister`, `dpowDpiaRegister`), the
    // extension word comes from `rdNoticeExtendSubmit`, the empty state is `coiRegEmpty` with
    // its own noun swapped, «حتى» comes from `dpowColDaysUntilDue` and «من» from
    // `coiRegWhoHeading`. Every other column reuses an existing key outright — the basis, the
    // statement, the category, the instrument, the article and the hold all already render here.
    rdExtRegisterHeading: 'سجل التمديد',
    rdExtRegisterNone: 'لا يوجد تمديد مسجّل في هذا المكتب بعد.',
    rdExtColRecord:
      'مرجع السجل',
    rdExtRecordNotRecorded:
      'لم يُسجَّل مرجع.',
    rdExtRecordTypeNone:
      'لا يوجد مرجع لهذا النوع من السجلات.',
    rdExtRecordGone:
      'السجل غير موجود.',
    rdExtColUntil: 'حتى',
    rdExtColWho: 'من',
    rdRetrieveDone:
      'تمّ تدوينُ الاستخراج.',
    rdNoticeTwoChoices:
      'وأمامَ المكتبِ خيارانِ لا ثلاثة: تمديدُ المدّةِ على أحدِ الأسبابِ الثلاثة، أو ترشيحُ السجلّاتِ للإتلاف. وفصلُ المعرّفاتِ عن القيمِ الماليةِ غيرُ متاحٍ في هذا النظام — فالسجلّاتُ التي يقيسُ النظامُ مدّتَها لا تحملُ هويةً أصلاً، والهويةُ على سجلِّ العميلِ نفسِه وهي مشتركةٌ بين كلِّ سجلّاتِه، فلا يُمكنُ فصلُها عن بعضِها. فحتى تُعالَجَ الهوية، الطريقُ الوحيدُ بعد انتهاءِ المدّةِ هو الإتلاف.',
    rdBackupLimit:
      'تنبيه: حذفُ السجلِّ من قاعدةِ البياناتِ الأساسيةِ ليس إتلافاً ما دامت نسخةٌ احتياطيةٌ تحملُه. لا يملكُ هذا النظامُ إتلافاً يشملُ النسخَ الاحتياطية، فلا تُوصَفُ أيُّ عمليةٍ هنا بأنها إتلافٌ كامل.',
    rdLoading: 'جارٍ التحميل…',
    rdLoadError: 'تعذّر تحميل سجل الاحتفاظ والإتلاف — حاول مرة أخرى.',
    rdListSchedule: 'جدول الاحتفاظ',
    rdListHolds: 'الحجوزات القانونية',
    rdListBatches: 'دفعات الإتلاف',
    rdInsuredPersonGeneric: 'شخص مؤمَّن عليه',
    rdActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    rdSavingButton: 'جارٍ الحفظ…',
    rdRefusalAct: 'عرض سجل الاحتفاظ والإتلاف',
    rdStatusNominated: 'مُرشَّحة',
    rdStatusManagerApproved: 'معتمدة من المدير',
    rdStatusDpoApproved: 'معتمدة من مسؤول حماية البيانات',
    rdStatusExecuted: 'مُنفَّذة',
    // These aria-labels are deliberately MORE specific than the visible label
    // beside them: the page has several 'Scope'/'Reason'/'…ID' fields across
    // three sections, and the accessible name is what disambiguates them.
    rdScopeAria: 'نطاق الحجز القانوني',
    rdReasonAria: 'سبب الحجز القانوني',
    rdHoldCategoryIdAria: 'معرّف فئة السجلات للحجز القانوني',
    rdHoldCustomerIdAria: 'معرّف العميل للحجز القانوني',
    rdHoldInsuredPersonIdAria: 'معرّف الشخص المؤمَّن عليه للحجز القانوني',
    rdMonthsAria: 'عدد الأشهر لـ {name}',
    rdDestructionMethodAria: 'طريقة الإتلاف',

    // ---- Cross-border transfer (M07) ------------------------------------
    cbtHeading: 'النقل عبر الحدود',
    cbtIntro:
      'يُحظر أي نقل للبيانات الشخصية خارج الأردن ما لم يُسجَّل سند قانوني واحد بالتحديد من ثلاثة (استثناء قانوني معترف به، أو الشروط التعاقدية النموذجية، أو موافقة صريحة مخصّصة للغرض). وتسجيل النقل هنا هو ذاته فعل الاعتماد — ولا يقوم به إلا مسؤول حماية البيانات.',
    cbtDescriptionLabel: 'وصف النقل',
    cbtDestinationLabel: 'دولة الوجهة',
    cbtLegalBasisLabel: 'السند القانوني',
    cbtEvidenceRefLabel: 'مرجع الإثبات (اختياري)',
    cbtLogButton: 'تسجيل النقل',
    cbtSavingButton: 'جارٍ الحفظ…',
    cbtColDestination: 'الوجهة',
    cbtColApprovedBy: 'اعتمده',
    cbtColTransferredAt: 'تاريخ النقل',
    cbtLoading: 'جارٍ التحميل…',
    cbtNone: 'لم تُسجَّل أي عمليات نقل عبر الحدود بعد.',
    cbtLoadError: 'تعذّر تحميل سجل النقل عبر الحدود — حاول مرة أخرى.',
    cbtActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    cbtRefusalAct: 'الموافقة على نقل البيانات الشخصية خارج الأردن',

    // ---- Data sharing (M08) ---------------------------------------------
    dsaHeading: 'الأطراف الثالثة ومشاركة البيانات',
    dsaIntro:
      'مسار مشاركة بيانات لمرة واحدة، منفصل عن العلاقة القائمة مع المورّد. وتتطلب المشاركة مع مورّد محدّد أن يكون قد صُنِّف حسب المخاطر وأصبح جاهزاً لمشاركة البيانات أولاً، إلا إذا كانت القناة تنظيمية معترفاً بها (كبوابة البنك المركزي الأردني) — ويبقى الأمر خاضعاً لفحوص التصنيف وأمان القناة في الحالتين.',
    dsaDescriptionLabel: 'وصف المشاركة',
    dsaVendorIdLabel: 'معرّف المورّد (اختياري)',
    dsaVendorLabel: 'المورّد (اختياري)',
    dsaClassificationLabel: 'تصنيف البيانات',
    dsaChannelLabel: 'قناة المشاركة',
    dsaRegulatoryChannelLabel: 'قناة تنظيمية',
    dsaRequestButton: 'طلب مشاركة',
    dsaSavingButton: 'جارٍ الحفظ…',
    dsaColSlaDue: 'استحقاق المهلة',
    dsaColStatus: 'الحالة',
    dsaColAction: 'الإجراء',
    dsaApproveButton: 'اعتماد',
    dsaDeclineButton: 'رفض',
    dsaLoading: 'جارٍ التحميل…',
    dsaNone: 'لا توجد طلبات مشاركة بيانات بعد.',
    dsaLoadError: 'تعذّر تحميل طلبات مشاركة البيانات — حاول مرة أخرى.',
    dsaActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    dsaRefusalAct: 'عرض طلبات مشاركة البيانات',
    dsaStatusApproved: 'معتمد',
    dsaStatusDeclined: 'مرفوض',
    dsaStatusPending: 'قيد الانتظار',

    // ---- DPIA (M10) ------------------------------------------------------
    dpiaHeading: 'الفحص المبدئي لتقييم الأثر على حماية البيانات',
    dpiaIntro:
      'استمارة الفحص المكوّنة من خمسة أسئلة. أي إجابة بـ«نعم» تستوجب مراجعة مسؤول حماية البيانات خلال خمسة أيام عمل؛ والنتيجة التي تكون جميع إجاباتها «لا» تُعتمد تلقائياً مع خضوعها للفحص العشوائي؛ ويمكن تصعيد الحالة عالية الخطورة جوهرياً وهي قيد المراجعة إلى تقييم أثر كامل.',
    dpiaSubjectLabel: 'وصف الموضوع',
    dpiaQSensitive: 'هل تتضمّن بيانات حسّاسة؟',
    dpiaQLargeScale: 'هل المعالجة واسعة النطاق؟',
    dpiaQCrossBorder: 'هل تتضمّن نقلاً عبر الحدود؟',
    dpiaQNewTech: 'هل تستخدم تقنية جديدة أو مراقبة؟',
    dpiaQNewChannel: 'هل تستخدم قناة رقمية جديدة؟',
    dpiaSubmitButton: 'إرسال الفحص',
    dpiaSavingButton: 'جارٍ الحفظ…',
    dpiaColSubject: 'الموضوع',
    dpiaColOutcome: 'النتيجة',
    dpiaColReviewDue: 'استحقاق المراجعة',
    dpiaColAction: 'الإجراء',
    dpiaSpotCheckButton: 'فحص عشوائي',
    dpiaRecordReviewButton: 'تسجيل المراجعة',
    dpiaEscalateButton: 'التصعيد إلى تقييم أثر كامل',
    dpiaLoading: 'جارٍ التحميل…',
    dpiaNone: 'لا توجد فحوص تقييم أثر بعد.',
    dpiaLoadError: 'تعذّر تحميل فحوص تقييم الأثر — حاول مرة أخرى.',
    dpiaActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    dpiaRefusalAct: 'عرض فحوص تقييم الأثر',
    dpiaOutcomeAutoApproved: 'معتمد تلقائياً',
    dpiaOutcomeDpoReviewRequired: 'يستوجب مراجعة مسؤول حماية البيانات',

    // ---- Privacy notices --------------------------------------------------
    pnHeading: 'إشعارات الخصوصية',
    pnIntro:
      'نص إشعار خصوصية ثنائي اللغة وخاضع لضبط الإصدارات لكل نقطة تماس. والنشر هو الفعل ذاته — لا توجد حالة مسودّة، وكل نشر لنقطة تماس يُنشئ إصداراً جديداً غير قابل للتعديل.',
    pnTouchpointLabel: 'نقطة التماس',
    pnTextEnLabel: 'النص (بالإنجليزية)',
    pnTextArLabel: 'النص (بالعربية)',
    pnPublishButton: 'نشر إصدار جديد',
    pnPublishingButton: 'جارٍ النشر…',
    pnColVersion: 'الإصدار',
    pnColPublished: 'تاريخ النشر',
    pnColLegallyReviewed: 'روجِع قانونياً',
    pnColAction: 'الإجراء',
    pnRecordLegalReviewButton: 'تسجيل المراجعة القانونية',
    pnLoading: 'جارٍ التحميل…',
    pnNone: 'لم يُنشر أي إشعار خصوصية بعد.',
    pnLoadError: 'تعذّر تحميل إشعارات الخصوصية — حاول مرة أخرى.',
    pnActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    pnRefusalAct: 'عرض إشعارات الخصوصية',

    // ---- RoPA -------------------------------------------------------------
    ropaHeading: 'سجل أنشطة المعالجة',
    ropaIntro:
      'سجل قابل للتصدير يوثّق كل نشاط معالجة، وفئات بياناته، وأغراضه، والجهات المستلمة، ومدة الاحتفاظ.',
    ropaActivityLabel: 'نشاط المعالجة',
    ropaDataCategoriesLabel: 'فئات البيانات (مفصولة بفواصل)',
    ropaPurposeLabel: 'الغرض',
    ropaRecipientsLabel: 'الجهات المستلمة (مفصولة بفواصل)',
    ropaRetentionMonthsLabel: 'مدة الاحتفاظ (بالأشهر، اختياري)',
    ropaExportButton: 'تصدير السجل',
    ropaAddButton: 'إضافة قيد',
    ropaSavingButton: 'جارٍ الحفظ…',
    ropaColActivity: 'النشاط',
    ropaColDataCategories: 'فئات البيانات',
    ropaColRecipients: 'الجهات المستلمة',
    ropaColRetentionMonths: 'الاحتفاظ (بالأشهر)',
    ropaLoading: 'جارٍ التحميل…',
    ropaNone: 'لا توجد قيود في سجل أنشطة المعالجة بعد.',
    ropaLoadError: 'تعذّر تحميل سجل أنشطة المعالجة — حاول مرة أخرى.',
    ropaActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    ropaExportError: 'تعذّر التصدير — حاول مرة أخرى.',
    ropaRefusalAct: 'عرض سجل أنشطة المعالجة',

    // ---- DPO workspace ----------------------------------------------------
    dpowHeading: 'مساحة عمل مسؤول حماية البيانات',
    dpowIntro:
      'حالة الموافقات، وقائمة طلبات أصحاب البيانات المفتوحة مع العدّ التنازلي للمهل، وسجل الحوادث وخروقات البيانات، وسجل تقييمات الأثر، وسجل الحجوزات القانونية السارية، وسجل النقل عبر الحدود — في شاشة واحدة.',
    dpowConsentStatus: 'حالة الموافقات',
    dpowDsrQueue: 'قائمة طلبات أصحاب البيانات',
    dpowNoOpenDsr: 'لا توجد طلبات أصحاب بيانات مفتوحة.',
    dpowColType: 'النوع',
    dpowColStatus: 'الحالة',
    dpowColSlaDue: 'استحقاق المهلة',
    dpowColDaysUntilDue: 'الأيام حتى الاستحقاق',
    dpowIncidentRegister: 'سجل الحوادث وخروقات البيانات',
    dpowNoOpenIncidents: 'لا توجد حوادث مفتوحة.',
    dpowColTitle: 'العنوان',
    dpowColSeverity: 'درجة الخطورة',
    dpowDpiaRegister: 'سجل تقييمات الأثر (بانتظار المراجعة)',
    dpowNoDpiaAwaiting: 'لا توجد فحوص تقييم أثر بانتظار المراجعة.',
    dpowHoldRegister: 'سجل الحجوزات القانونية (السارية)',
    dpowNoHolds: 'لا توجد حجوزات قانونية سارية.',
    dpowCbtRegister: 'سجل النقل عبر الحدود',
    dpowNoCbt: 'لم تُسجَّل أي عمليات نقل عبر الحدود بعد.',
    dpowColScope: 'النطاق',
    dpowColSubject: 'الموضوع',
    dpowColNextReviewDue: 'الاستحقاق التالي للمراجعة',
    dpowColDestination: 'الوجهة',
    dpowColLegalBasis: 'السند القانوني',
    dpowColTransferredAt: 'تاريخ النقل',
    dpowColOutcome: 'النتيجة',
    dpowColReviewDue: 'استحقاق المراجعة',
    dpowLoading: 'جارٍ التحميل…',
    dpowLoadError: 'تعذّر تحميل مساحة عمل مسؤول حماية البيانات — حاول مرة أخرى.',
    dpowOverdueBy: 'متأخِّر بـ {days} يومًا',
    dpowConsentActive: 'سارية:',
    dpowConsentWithdrawn: 'مسحوبة:',
    dpowConsentDeclined: 'مرفوضة:',
    dpowDaysLeft: '{days} يومًا',
    dpowRefusalAct: 'عرض مساحة عمل مسؤول حماية البيانات',
  },
  EN: {
    consHeading: 'Consent management',
    consIntro:
      'Capture a consent decision (grant or explicit decline) at a defined touchpoint. Consent and contractual-necessity processing are always two separate, independently-actionable controls (PRIV-SOP-04) — marketing consent is never combined with any other purpose. Withdrawal is a two-step flow: request it (starts a 2-business-day SLA clock), then confirm it (reflects it in the register and, for a MARKETING consent, immediately blocks further marketing sends).',
    consDataSubjectLabel: 'Data subject',
    consDataSubjectKindLabel: 'Data subject kind',
    consKindCustomer: 'Customer',
    consKindInsuredPerson: 'Insured person',
    consKindLead: 'Lead',
    consSubjectLead: 'Lead',
    consCustomerIdLabel: 'Customer',
    consInsuredPersonIdLabel: 'Show consents for one insured person only',
    consLeadIdLabel: 'Show consents for one lead only',
    consPurposeLabel: 'Purpose',
    consDecisionLabel: 'Decision',
    consGrant: 'Grant',
    consDecline: 'Decline',
    consTextVersionLabel: 'Consent text version',
    consTextVersionPlaceholder: 'e.g. privacy-notice-v1.2',
    consFilterLabel: 'Show consents for one customer only',
    pnNoneForTouchpoint: 'No privacy notice published for this touchpoint yet.',
    consNoDecisionYet: 'No decision captured yet.',
    consPreviouslyDeclined: 'Previously declined.',
    consGrantedOn: 'Granted {التاريخ} (version {الإصدار})',
    consGrantedDateUnknown: 'Granted, date not recorded (version {الإصدار})',
    consPreviouslyWithdrawn: 'Previously withdrawn {التاريخ}.',
    consWithdrawing: 'Withdrawing…',
    consWithdrawButton: 'Withdraw consent',
    consCaptureFailed: 'The capture failed — try again.',
    consStatusLoadError: 'Could not load consent status — try again.',
    consWidgetRefusalAct: "view this customer's consent records",
    consFilterButton: 'Filter',
    consRecordButton: 'Record decision',
    consSavingButton: 'Saving…',
    consColMarketing: 'Marketing',
    consColStatus: 'Status',
    consColTextVersion: 'Text version',
    consColActions: 'Actions',
    consRequestWithdrawal: 'Request withdrawal',
    consConfirmWithdrawal: 'Confirm withdrawal',
    consLoading: 'Loading…',
    consNone: 'No consent records.',
    consLoadError: 'Could not load consent records — try again.',
    consSubmitError: 'The submit failed — try again.',
    consWithdrawalLogged: 'Withdrawal request logged — reflect it in the register by {due}.',
    consWithdrawalSlaDeadline: 'the SLA deadline',
    consRequestError: 'The request failed — try again.',
    consWithdrawError: 'The withdrawal failed — try again.',
    consRefusalAct: 'view consent records',
    consStatusGranted: 'Granted',
    consStatusDeclined: 'Declined',
    consStatusActive: 'Active',
    consStatusNeverGranted: 'Never granted',
    consTextVersionRowAria: '{label} — consent text version',

    dsrHeading: 'Data Subject Requests',
    dsrIntro:
      'Access / Correction / Deletion / Objection requests, logged the moment they are received. Tracked against a 15-business-day (Access/Deletion) or 10-business-day (Correction/Objection) SLA with DPO-then-General-Manager escalation. A Deletion request cannot be marked fully fulfilled while a retention hold is open — use partial fulfilment instead. Closure needs sign-off from a different DPO officer than whoever processed it.',
    dsrCustomerIdLabel: 'Customer',
    dsrFilterButton: 'Filter',
    dsrTypeLabel: 'Type',
    dsrColCustomer: 'Customer',
    dsrColStatus: 'Status',
    dsrColSlaDue: 'SLA due',
    dsrColAction: 'Action',
    dsrNoRetentionHold: 'No open retention hold',
    dsrVerifyIdentity: 'Verify identity',
    dsrClockHeading: 'Statutory clock',
    dsrClockCounts: 'Paused: {paused} of {open} open clock(s)',
    dsrClockReason: 'Reason for stopping the clock',
    dsrClockReasonHint:
      'Say why the deadline is stopping — at least ten characters. The reason is written ' +
      'to the audit log for every clock it stops, and a stopped clock with no stated ' +
      'basis is indistinguishable from one somebody forgot to restart.',
    dsrClockPause: 'Stop the clock',
    dsrClockResume: 'Restart the clock',
    dsrClockDone: 'Done',
    dsrClockLoadError: 'Could not read the clock state — try again.',
    dsrClockActionError: 'That clock action failed — try again.',
    dsrStartButton: 'Start',
    dsrAssignButton: 'Assign',
    dsrExtendButton: 'Apply +15 day extension',
    dsrFulfilButton: 'Fulfil',
    dsrPartiallyFulfilButton: 'Partially fulfil',
    dsrRejectButton: 'Reject',
    dsrCloseButton: 'Close',
    dsrTextPlaceholder: 'dpo handler id / reason / justification',
    dsrRetentionRefPlaceholder: 'retention schedule reference',
    dsrLogButton: 'Log request',
    dsrSavingButton: 'Saving…',
    dsrLoading: 'Loading…',
    dsrNone: 'No Data Subject Requests.',
    dsrLoadError: 'Could not load Data Subject Requests — try again.',
    dsrViewCustomerRfqs: 'RFQs for this customer',
    dsrActionError: 'That action failed — try again.',
    dsrRefusalAct: 'view and log data subject requests',
    dsrStatusReceived: 'Received',
    dsrStatusIdentityVerified: 'Identity verified',
    dsrStatusInProgress: 'In progress',
    dsrStatusFulfilled: 'Fulfilled',
    dsrStatusPartiallyFulfilled: 'Partially fulfilled',
    dsrStatusRejected: 'Rejected',
    dsrStatusClosed: 'Closed',
    dsrChannelPost: 'Post',
    dsrChannelTelephone: 'Telephone',
    dsrChannelInPerson: 'In person',
    dsrChannelWebsiteForm: 'Website form',
    dsrChannelLabel: 'How the request arrived',
    dsrRequestTextLabel: 'The request as received',
    dsrTypeAccess: 'Access',
    dsrTypeCorrection: 'Correction',
    dsrTypeDeletion: 'Deletion',
    dsrTypeObjection: 'Objection',
    dsrTextAria: 'Request text',
    dsrRetentionRefAria: 'Retention schedule reference',
    dsrNoRetentionHoldAria: 'No open retention hold',

    rdHeading: 'Retention & Disposal',
    rdIntro:
      'The retention-period table per record category (pending Legal Counsel confirmation), Legal Holds that exclude a category from routine disposal, and the dual-control disposal workflow (Department Manager nominates, DPO approves, execution attested, a Certificate of Destruction required before closure — 30-day execution SLA).',
    rdScheduleHeading: 'Retention schedule',
    rdRecordCategoryLabel: 'Record category',
    rdRetentionMonthsLabel: 'Retention period (months)',
    rdLegalBasisLabel: 'Legal basis (optional)',
    rdAddCategoryButton: 'Add category',
    rdColCategory: 'Category',
    rdColMonths: 'Months',
    rdColLegalBasis: 'Legal basis',
    rdColConfirmed: 'Confirmed',
    rdColAction: 'Action',
    rdSaveButton: 'Save',
    rdConfirmButton: 'Confirm',
    rdNoScheduleItems: 'No retention-schedule items yet.',
    rdHoldsHeading: 'Legal holds',
    rdScopeLabel: 'Scope',
    rdHoldCustomerIdLabel: 'Customer (optional)',
    rdPlaceHoldButton: 'Place hold',
    rdNoHolds: 'No Legal Holds.',
    rdColSubject: 'Subject',
    rdColNextReviewDue: 'Next review due',
    rdColStatus: 'Status',
    rdRecordReviewButton: 'Record review',
    rdReleaseButton: 'Release',
    rdHoldInForce: 'In force',
    rdReleased: 'Released',
    rdBatchesHeading: 'Disposal batches',
    rdBatchCategoryIdLabel: 'The record category this batch disposes of',
    rdNominateBatchButton: 'Nominate batch',
    rdNoBatches: 'No disposal batches.',
    rdColSlaDue: 'SLA due',
    rdColCertificate: 'Certificate',
    rdManagerApproveButton: 'Manager-approve',
    rdDpoApproveButton: 'DPO-approve',
    rdRecordExecutionButton: 'Record execution',
    rdIssueCertificateButton: 'Issue certificate',
    rdCloseButton: 'Close',
    rdAttached: 'Attached',
    rdNoPeriodSet:
      'No period set',
    rdFloorApplies:
      'A statutory floor applies: {article} — at least {months} months. The office sets its own period at or above that, on its own legal advice.',
    rdInertNothingMeasured:
      'Nothing is measured against this category and no records are proposed for disposal until a period is set and legal counsel confirms it.',
    rdDraftPending: 'DRAFT — pending',
    rdNoFloorNotice:
      'This system does not know a statutory minimum for a record category with this name — and that does not mean the law sets none for it. If these are know-your-customer records, their minimum is at least five years under the Anti-Money Laundering and Counter-Terrorism Financing Law No. 20 of 2021 (art. 17/a), counted from completing the transaction or ending the relationship, whichever is longer. If they are financial or commercial records, their minimum is ten years from the closing of the transaction under the Commercial Law No. 12 of 1966 (art. 19). Write the reason for the period you have chosen, and confirm that you have read the above.',
    rdNoFloorHeading: 'A category we know no minimum for',
    rdNoFloorReasonLabel: 'Why you chose this period',
    rdNoFloorAcknowledgeLabel: 'I confirm I have read the above',
    rdNoFloorSaveButton: 'Save with this declaration',
    rdNoFloorReasonTooShort:
      'Write a reason of at least ten characters — a year from now the question is why this period was chosen.',
    rdNoFloorDeclaredOn: 'This period was declared',
    rdNoticeHeading: 'Retention periods that have ended',
    rdNoticeLoading: 'Reading retention periods…',
    rdNoticeNone: 'No category has reached the end of its period.',
    rdNoticeColCategory: 'Record category',
    rdNoticeColElapsed: 'Records past their period',
    rdNoticeColBasis: 'What sets the minimum',
    rdNoticeColCountedFrom: 'The period is counted from',
    rdNoticeColChoices: 'Choices',
    rdNoticeUnwatched:
      'This system has not been told which records this category name means, so it cannot count them and will never raise a notice for it. The period you set is recorded and the statutory floor still applies to it — but nothing here is watching the clock.',
    rdNoticeNoHold: 'No legal hold stands on these records.',
    rdNoticeExtend: 'Extend',
    rdNoticeExtendHeading: 'Extend the retention period',
    rdNoticeMonthsLabel: 'Extend by (months)',
    rdNoticeBasisLabel: 'Basis',
    rdNoticeNoteLabel: 'What the office is actually relying on',
    rdNoticeInstrumentLabel: 'Legislative instrument',
    rdNoticeArticleLabel: 'Article',
    rdNoticeHoldLabel: 'Which hold this extension relies on',
    rdNoticeExtendSubmit: 'Record the extension',
    rdNoticeBasisLegislative: 'A named legislative provision',
    rdNoticeBasisHold: 'A live legal hold or dispute',
    rdNoticeBasisConsent:
      'Explicit consent from the customer — not available',
    rdNoticeConsentWhy:
      'This basis needs the recorded consent to state its own duration, so an extension beyond what the customer agreed can be refused. Consent records in this system carry a purpose, a grant date and a withdrawal date — and no duration. It is not offered until a duration is recorded.',
    rdBlockedHeading:
      'The blocked phase',
    rdBlockedWhat:
      'A record whose retention period has ended enters the blocked phase: it is kept to satisfy the statutory minimum, and it is not processed. Four conditions are what make that a legal block rather than a label. (1) It enters no ongoing processing — it has left the anti-money-laundering receipt sweep, the commission roll-up and the insurer payables picture. (2) It is not visible to ordinary employees. (3) It is retrievable only on a judicial request or an official audit by the Central Bank of Jordan, on a recorded basis and behind its own permission. (4) And erasure is refused in this phase even if the customer asks.',
    rdBlockedScopeLimit:
      'This phase applies only to the categories whose period this system can measure. The customer file and the due-diligence records are NOT among them: art. 17/a counts from completing the transaction or ending the relationship, whichever is longer, and this system records no date for a relationship ending. So their clock is not measured, and they are never described as blocked.',
    rdRetrieveCategoryLabel:
      'Which category the records belong to',
    rdRetrieveHeading:
      'Retrieve a blocked record',
    rdRetrieveBasisLabel:
      'On what basis it is being retrieved',
    rdRetrieveBasisJudicial:
      'A judicial request',
    rdRetrieveWhenJudicial:
      'Choose this basis when a letter reaches the office from a court, the public prosecution, the execution department or any judicial authority asking for a document from the archive.',
    rdRetrieveWriteJudicial:
      'In the box, record: the authority that asked, by name; its letter number and date; the case number if there is one; and exactly what was asked for.',
    rdRetrieveEgJudicial:
      'Example: Amman Court of First Instance — letter no. 1234 dated 5/3/2026 — case 567/2026 — the insurance policy of customer (name) and its instalment receipts.',
    rdRetrieveBasisCbj:
      'A Central Bank audit',
    rdRetrieveWhenCbj:
      'Choose this basis when the retrieval is for an official audit by the Central Bank of Jordan.',
    rdRetrieveWriteCbj:
      'In the box, record: which audit it is — the Central Bank letter number and date, or the period the audit covers — who on the audit team asked for the document, and exactly what was asked for.',
    rdRetrieveEgCbj:
      'Example: Central Bank audit for the 2025 period — letter no. 789 dated 10/2/2026 — the know-your-customer file of customer (name).',
    rdRetrieveBasisAmlu:
      'A request from the Anti-Money Laundering and Counter-Terrorist Financing Unit',
    rdRetrieveWhenAmlu:
      'Choose this basis when a request reaches the office from the Anti-Money Laundering and Counter-Terrorist Financing Unit.',
    rdRetrieveWriteAmlu:
      'In the box, record: the letter number and date of the Unit, the name of the customer or the record asked for, and exactly what was asked for.',
    rdRetrieveEgAmlu:
      'Example: Anti-Money Laundering Unit — letter no. 456 dated 8/3/2026 — the know-your-customer file, the screening record and the instalment receipts of customer (name).',
    rdRetrieveBasisOther:
      'Other',
    rdRetrieveWhenOther:
      'Choose this basis when the retrieval is for a legitimate reason that none of the bases above covers — and write the reason itself in the box.',
    rdRetrieveKindsOther:
      'Among its kinds: a customer complaint being re-examined · a claim reopened by the insurer · an Income and Sales Tax Department audit · a customer asking for a copy of their file · the annual external auditor of the office · an internal review or internal investigation.',
    rdRetrieveWriteOther:
      'In the box, record: who asked, under which letter or request and its date if there is one, and exactly what was asked for.',
    rdRetrieveEgOther:
      'Example: complaint no. 12 of customer (name) — re-examined at the request of the office manager on 5/3/2026 — the complaint file and its attachments.',
    rdRetrieveBasisShared:
      'This file left the archive after its retention period had ended, and what is written here is the answer the office gives if it is later asked: why was it retrieved, and for whom.',
    rdRetrieveRecordsLabel:
      'The records the court or the audit asked for',
    rdRetrieveNoteLabel:
      'Who asked, and for what',
    rdRetrieveSubmit:
      'Record the retrieval',
    rdRetrieveAppendOnly:
      'The register below cannot be edited or deleted once written.',
    rdRetrieveRegisterHeading:
      'Register of retrievals',
    rdRetrieveNone:
      'No blocked record has been retrieved yet.',
    rdRetrieveColBasis:
      'Basis',
    rdRetrieveColNote:
      'Statement',
    rdRetrieveColWho:
      'Retrieved by',
    rdRetrieveColWhen:
      'When',
    rdExtRegisterHeading: 'Extension register',
    rdExtRegisterNone: 'Nobody in this office has recorded an extension yet.',
    rdExtColRecord:
      'Record reference',
    rdExtRecordNotRecorded:
      'No reference recorded.',
    rdExtRecordTypeNone:
      'No reference exists for this kind of record.',
    rdExtRecordGone:
      'The record is no longer present.',
    rdExtColUntil: 'Until',
    rdExtColWho: 'Who',
    rdRetrieveDone:
      'The retrieval has been recorded.',
    rdNoticeTwoChoices:
      "The office has TWO choices here, not three: extend the period on one of the three bases, or nominate the records for destruction. Separating the identifiers from the financial values is NOT available in this system — the records whose period it can measure carry no identity at all, and the identity sits on the customer record and is shared across every one of that customer's records, so it cannot be separated for some of them. Until that is handled, the only route after a period elapses is destruction.",
    rdBackupLimit:
      'Note: deleting a record from the primary database is not destruction while a backup holds the row. This system has no backup-scoped destruction, so nothing here may be described as complete destruction.',
    rdLoading: 'Loading…',
    rdLoadError: 'Could not load the retention/disposal register — try again.',
    rdListSchedule: 'the retention schedule',
    rdListHolds: 'the legal holds',
    rdListBatches: 'the disposal batches',
    rdInsuredPersonGeneric: 'An insured person',
    rdActionError: 'That action failed — try again.',
    rdSavingButton: 'Saving…',
    rdRefusalAct: 'view the retention and disposal register',
    rdStatusNominated: 'Nominated',
    rdStatusManagerApproved: 'Manager approved',
    rdStatusDpoApproved: 'DPO approved',
    rdStatusExecuted: 'Executed',
    rdScopeAria: 'Legal hold scope',
    rdReasonAria: 'Legal hold reason',
    rdHoldCategoryIdAria: 'Legal hold record category ID',
    rdHoldCustomerIdAria: 'Legal hold customer ID',
    rdHoldInsuredPersonIdAria: 'Legal hold insured person ID',
    rdMonthsAria: 'Months for {name}',
    rdDestructionMethodAria: 'Destruction method',

    cbtHeading: 'Cross-Border Transfer',
    cbtIntro:
      'Any transfer of personal data outside Jordan is blocked unless exactly one of three legal bases is recorded (a recognized statutory exception, Standard Contractual Clauses, or explicit purpose-specific consent). Logging a transfer here is the same act as approving it — only a Data Protection Officer may do so.',
    cbtDescriptionLabel: 'Transfer description',
    cbtDestinationLabel: 'Destination country',
    cbtLegalBasisLabel: 'Legal basis',
    cbtEvidenceRefLabel: 'Evidence reference (optional)',
    cbtLogButton: 'Log transfer',
    cbtSavingButton: 'Saving…',
    cbtColDestination: 'Destination',
    cbtColApprovedBy: 'Approved by',
    cbtColTransferredAt: 'Transferred at',
    cbtLoading: 'Loading…',
    cbtNone: 'No cross-border transfers logged yet.',
    cbtLoadError: 'Could not load the cross-border transfer register — try again.',
    cbtActionError: 'That action failed — try again.',
    cbtRefusalAct: 'approve sending personal data outside Jordan',

    dsaHeading: 'Third Parties & Data Sharing',
    dsaIntro:
      'A one-off data-sharing path separate from the standing vendor relationship. Sharing with a named vendor requires that vendor to be risk-tiered and data-share ready first, unless the channel is a recognized regulatory one (e.g. the CBJ portal) — still subject to classification and secure-channel checks either way.',
    dsaDescriptionLabel: 'Data sharing description',
    dsaVendorIdLabel: 'Vendor ID (optional)',
    dsaVendorLabel: 'Vendor (optional)',
    dsaClassificationLabel: 'Data classification',
    dsaChannelLabel: 'Sharing channel',
    dsaRegulatoryChannelLabel: 'Regulatory channel',
    dsaRequestButton: 'Request share',
    dsaSavingButton: 'Saving…',
    dsaColSlaDue: 'SLA due',
    dsaColStatus: 'Status',
    dsaColAction: 'Action',
    dsaApproveButton: 'Approve',
    dsaDeclineButton: 'Decline',
    dsaLoading: 'Loading…',
    dsaNone: 'No data-sharing requests yet.',
    dsaLoadError: 'Could not load data-sharing requests — try again.',
    dsaActionError: 'That action failed — try again.',
    dsaRefusalAct: 'view data-sharing requests',
    dsaStatusApproved: 'Approved',
    dsaStatusDeclined: 'Declined',
    dsaStatusPending: 'Pending',

    dpiaHeading: 'DPIA Screening',
    dpiaIntro:
      'The 5-question screening form. Any single "Yes" requires DPO review within 5 business days; an all-"No" result auto-approves subject to a spot-check; a materially high-risk case under review can be escalated to a Full DPIA.',
    dpiaSubjectLabel: 'Subject description',
    dpiaQSensitive: 'Involves sensitive data?',
    dpiaQLargeScale: 'Large-scale processing?',
    dpiaQCrossBorder: 'Cross-border transfer?',
    dpiaQNewTech: 'New technology / monitoring?',
    dpiaQNewChannel: 'New digital channel?',
    dpiaSubmitButton: 'Submit screening',
    dpiaSavingButton: 'Saving…',
    dpiaColSubject: 'Subject',
    dpiaColOutcome: 'Outcome',
    dpiaColReviewDue: 'Review due',
    dpiaColAction: 'Action',
    dpiaSpotCheckButton: 'Spot-check',
    dpiaRecordReviewButton: 'Record review',
    dpiaEscalateButton: 'Escalate to Full DPIA',
    dpiaLoading: 'Loading…',
    dpiaNone: 'No DPIA screenings yet.',
    dpiaLoadError: 'Could not load DPIA screenings — try again.',
    dpiaActionError: 'That action failed — try again.',
    dpiaRefusalAct: 'view the data-protection impact screenings',
    dpiaOutcomeAutoApproved: 'Auto-approved',
    dpiaOutcomeDpoReviewRequired: 'DPO review required',

    pnHeading: 'Notices',
    pnIntro:
      'Bilingual, version-controlled privacy notice text for each touchpoint. Publishing IS the act — there is no draft state, and each publish for a touchpoint is a new, immutable version.',
    pnTouchpointLabel: 'Touchpoint',
    pnTextEnLabel: 'Text (English)',
    pnTextArLabel: 'Text (Arabic)',
    pnPublishButton: 'Publish new version',
    pnPublishingButton: 'Publishing…',
    pnColVersion: 'Version',
    pnColPublished: 'Published',
    pnColLegallyReviewed: 'Legally reviewed',
    pnColAction: 'Action',
    pnRecordLegalReviewButton: 'Record legal review',
    pnLoading: 'Loading…',
    pnNone: 'No privacy notices published yet.',
    pnLoadError: 'Could not load privacy notices — try again.',
    pnActionError: 'That action failed — try again.',
    pnRefusalAct: 'view the privacy notices',

    ropaHeading: 'Records of Processing Activities',
    ropaIntro:
      'An exportable register documenting every processing activity, its data categories, purposes, recipients, and retention period.',
    ropaActivityLabel: 'Processing activity',
    ropaDataCategoriesLabel: 'Categories of data (comma-separated)',
    ropaPurposeLabel: 'Purpose',
    ropaRecipientsLabel: 'Recipients (comma-separated)',
    ropaRetentionMonthsLabel: 'Retention period (months, optional)',
    ropaExportButton: 'Export register',
    ropaAddButton: 'Add entry',
    ropaSavingButton: 'Saving…',
    ropaColActivity: 'Activity',
    ropaColDataCategories: 'Data categories',
    ropaColRecipients: 'Recipients',
    ropaColRetentionMonths: 'Retention (months)',
    ropaLoading: 'Loading…',
    ropaNone: 'No RoPA entries yet.',
    ropaLoadError: 'Could not load the RoPA register — try again.',
    ropaActionError: 'That action failed — try again.',
    ropaExportError: 'The export failed — try again.',
    ropaRefusalAct: 'view the record of processing activities',

    dpowHeading: 'DPO Workspace',
    dpowIntro:
      'Consent status, the open DSR queue with SLA countdowns, the incident/breach register, the DPIA register, the active Legal Hold register, and the cross-border transfer register — on one screen.',
    dpowConsentStatus: 'Consent status',
    dpowDsrQueue: 'DSR queue',
    dpowNoOpenDsr: 'No open Data Subject Requests.',
    dpowColType: 'Type',
    dpowColStatus: 'Status',
    dpowColSlaDue: 'SLA due',
    dpowColDaysUntilDue: 'Days until due',
    dpowIncidentRegister: 'Incident / breach register',
    dpowNoOpenIncidents: 'No open incidents.',
    dpowColTitle: 'Title',
    dpowColSeverity: 'Severity',
    dpowDpiaRegister: 'DPIA register (awaiting review)',
    dpowNoDpiaAwaiting: 'No DPIA screenings awaiting review.',
    dpowHoldRegister: 'Legal Hold register (active)',
    dpowNoHolds: 'No active Legal Holds.',
    dpowCbtRegister: 'Cross-border transfer register',
    dpowNoCbt: 'No cross-border transfers logged yet.',
    dpowColScope: 'Scope',
    dpowColSubject: 'Subject',
    dpowColNextReviewDue: 'Next review due',
    dpowColDestination: 'Destination',
    dpowColLegalBasis: 'Legal basis',
    dpowColTransferredAt: 'Transferred at',
    dpowColOutcome: 'Outcome',
    dpowColReviewDue: 'Review due',
    dpowLoading: 'Loading…',
    dpowLoadError: 'Could not load the DPO workspace — try again.',
    dpowOverdueBy: 'Overdue by {days}d',
    dpowConsentActive: 'Active:',
    dpowConsentWithdrawn: 'Withdrawn:',
    dpowConsentDeclined: 'Declined:',
    dpowDaysLeft: '{days}d',
    dpowRefusalAct: "view the data protection officer's workspace",
  },
} as const;
