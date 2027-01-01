// Finance cluster — Client Accounting (#33), Insurer Accounting (#34),
// Commission Rates (#35), Payment Channels (#38), Bank Reconciliation (#39)
// and the consolidated Financial Report (#40).
//
// Prefixes: ca / ia / crate / pc / br / fr. Note `comm*` is NOT available —
// customer-service.ts already owns it for Communications.
//
// Accounting vocabulary fixed once and reused across all six screens:
//   الذمم المدينة        receivables
//   الذمم الدائنة        payables
//   أعمار الديون         ageing
//   القسط / الأقساط      premium(s)
//   العمولة              commission
//   ضريبة المبيعات       VAT (Jordan's General Sales Tax)
//   التوريد              remittance to the insurer
//   التسوية البنكية      bank reconciliation
//   صافي المركز          net position
export const FINANCE = {
  AR: {
    // ---- Client accounting (#33) ----------------------------------------
    /*
     * 🔴 DECISION 167/13 — THE FINANCE INVOICE SCREEN. Ahmad records a receipt and later a
     * remittance, and until now the only place to do either was the finance block inside
     * `/opportunities/[id]`, which finance is refused on.
     *
     * ⛔ NOT ONE WORD IS INVENTED, and the two the owner gave are BYTE-EXACT from her own row:
     * «الفواتير», «تسجيل قبض» and «تسجيل توريد» — sliced from
     * `docs/decision-167-walk-answers-17.md` row ١٦٧/١٣ and re-sliced at test time by
     * `decision-167.strings.test.ts`.
     *
     * Every other word is SLICED from a key already shipping on the finance surface, named here and
     * pinned byte-for-byte by the same test:
     *
     *   invColCustomer  <- caColClient              invColCollected <- financeCollectedLabel
     *   invColPolicy    <- policyPolicyNumberLabel  invColRemitted  <- financeRemittedLabel
     *   invColInsurer   <- iaColInsurer             invColStatus    <- financeStatusLabel
     *   invColTotal     <- financeTotalLabel        invColDue       <- financeDueDateLabel
     *
     * ⛔ THEIR OWN KEYS RATHER THAN A SECOND RENDER OF THOSE — decision 157 ruling 2: one key
     * serving two screens is one key that cannot move, and a reword for the ageing report would
     * silently change this table.
     */
    invHeading: 'الفواتير',
    invRecordReceiptButton: 'تسجيل قبض',
    invRecordRemittanceButton: 'تسجيل توريد',
    invColCustomer: 'العميل',
    invColPolicy: 'رقم الوثيقة',
    invColInsurer: 'شركة التأمين',
    invColTotal: 'المجموع المستحق',
    invColCollected: 'المُحصَّل',
    invColRemitted: 'تم تحويله إلى المؤمِّن',
    invColStatus: 'الحالة',
    invColDue: 'تاريخ الاستحقاق',
    /* 🔴 DECISION 169 RULING 1 — THE SCREEN'S OWN ACT PHRASE, AND IT IS A COMPOSITION THE OWNER
     * RATIFIED RATHER THAN ONE I MADE.
     *
     * Message 57 reported this as an EMPTY ARABIC CELL and borrowed `caRefusalAct` — whose words
     * «عرض تقرير حسابات العملاء» name the AGEING REPORT, a different screen on the same
     * permission. It refused to compose «عرض الفواتير» out of «عرض» and «الفواتير» because
     * decision 125 forbids making a third word out of two shipped ones, and because ratifying ONE
     * composition (decision 152 §١'s «عرض الفرص») is not ratifying the pattern.
     *
     * ⟶ She has now ratified THIS one, by name, in decision 169 ruling 1: «**«عرض الفواتير»**:
     *   «عرض» من النصوص الشغّالة و«الفواتير» كلمة الإدارة في ١٦٧/١٣. تركيب صادقت عليه الإدارة».
     *
     * ⛔ ITS OWN KEY, never a reword of `caRefusalAct` — decision 169 ruling 1 says that key is not
     * changed and keeps serving `/client-accounting`, which decision 157 ruling 2 already requires:
     * one key serving two screens is one key that cannot move. Sliced from her paper's own
     * guillemets and re-sliced at test time by `decision-169.strings.test.ts`. */
    invRefusalAct: 'عرض الفواتير',
    /* Walk finding M19 — the customer file's invoices pane. Written by the engineer under
       decision 180 ruling 1 (`/invoices` ships no load-error sentence of its own) and
       registered in `docs/arabic-written-by-engineer.md`. */
    invLoadError:
      'تعذّر تحميل فواتير هذا العميل. حاول مرة أخرى، وإن تكرّر الأمر فراجع مسؤولَ النظام.',
    caHeading: 'حسابات العملاء',
    caAgeingFromWhen:
      'يُحسَب العمر من تاريخ استحقاق الفاتورة حتى التاريخ المرجعي.',
    caIntro:
      'الذمم المدينة موزّعة بأعمارها حسب العميل — كل فاتورة قسط لم تُحصَّل بالكامل بعد، مقسّمة إلى شرائح 30 و60 و90 يوماً بالقياس إلى التاريخ المرجعي. والصفوف مرتّبة من الأسوأ أولاً (الأقدم ديناً أولاً).',
    caAsOf: 'تاريخ الرصيد',
    caColClient: 'العميل',
    caColOutstanding: 'المستحق',
    caColInvoices: 'الفواتير',
    caColOldest: 'الأقدم',
    /*
     * THE `1–30 days` AGEING BUCKET — owner answer 1, and this is NOT `dclmAgeing0To30`.
     *
     * That string reads «من ٠ إلى ٣٠ يوماً» and covers DAY ZERO, which on a receivables
     * report is the `current` bucket — a separate column one place to the left. The two
     * differ by exactly ONE codepoint (U+0660 against U+0661), which is the whole reason
     * this row was opened rather than closed with a pointer: a header claiming a range its
     * column does not hold is a false label, and worse than an English one.
     *
     * The bytes are the owner's and were already in the product — `frAgeing1To30` on
     * `/financial-report` is byte-identical, and this value was copied from it rather than
     * retyped. `dclmAgeing31To60` / `frAgeing31To60` are already byte-identical siblings, so
     * one ageing heading per screen family is this dictionary's own shape.
     */
    caAgeing1To30: 'من 1 إلى 30 يوماً',
    caColTotal: 'الإجمالي',
    caNone: 'لا توجد ذمم مدينة قائمة.',
    caLoading: 'جارٍ التحميل…',
    caLoadError: 'تعذّر تحميل تقرير أعمار الديون — حاول مرة أخرى.',
    caRefusalAct: 'عرض تقرير حسابات العملاء',

    // ---- Insurer accounting (#34) ---------------------------------------
    iaHeading: 'حسابات شركات التأمين',
    /*
     * ⚠️ THE ENGINEER'S (decision 180 ruling 1 covers a refusal; this is a label, so it is
     * recorded in `docs/arabic-written-by-engineer.md` under closure B item 27). It replaces the
     * English word «since» printed inside an Arabic screen.
     */
    insacSinceCollected: 'منذ التحصيل في {التاريخ}',
    iaIntro:
      'ما يترتّب على الوسيط لكل شركة تأمين — القسط مع ضريبته ورسومه مما حُصِّل من العميل ولم يُورَّد بعد — إلى جانب المبلغ المورَّد حتى تاريخه. والصفوف مرتّبة من الأسوأ أولاً (الالتزام الأقدم غير المورَّد أولاً).',
    iaAsOf: 'تاريخ الرصيد',
    iaColInsurer: 'شركة التأمين',
    iaColOutstanding: 'المستحق',
    iaColInvoices: 'الفواتير',
    iaColOldest: 'الأقدم',
    iaColRemittedToDate: 'المورَّد حتى تاريخه',
    iaColRemittances: 'التوريدات',
    iaColTotal: 'الإجمالي',
    iaNone: 'لا توجد مبالغ مستحقة أو مورَّدة لأي شركة تأمين بعد.',
    iaLoading: 'جارٍ التحميل…',
    iaLoadError: 'تعذّر تحميل تقرير الذمم الدائنة — حاول مرة أخرى.',
    iaRefusalAct: 'عرض تقرير حسابات شركات التأمين',

    // ---- Commission rates (#35) -----------------------------------------
    crateHeading: 'نسب العمولة',
    crateIntro:
      /*
     * 🔴 §3 FINDING 10, SECOND HALF — «هو هذا للعرض ولا بيقدر الشخص يعدل عليه؟»
     *
     * Her question had an answer on the screen and it was the WRONG one. This sentence ended
     * «ويعدّل الجدولَ الالتزامُ والمديرون» — Compliance and Managers alter the table — and
     * **decision 167/7 removed `commission-rate.manage` from COMPLIANCE_OFFICER on 30 November**
     * («الالتزام يرى النسب ولا يغيّرها»). ⟶ Measured against the fixture generated from the
     * seeded database: `commission-rate.manage` is held by **BRANCH_DEPARTMENT_MANAGER alone**,
     * and COMPLIANCE_OFFICER holds `commission-rate.read`.
     *
     * So the screen told a compliance officer they could edit a table they cannot, and told a
     * manager nothing about which of the two they were. ⚠️ The stale clause is the same defect
     * message 67-D found in `commission.spec.ts`, which had asserted «Compliance sees the add
     * form» and passed for five days after the ruling made it false — one ruling, two places
     * that still described the world before it.
     *
     * ⟶ The sentence names the two roles by what each may DO, which is both true now and the
     * answer to her question.
     */
    'جدول نسب العمولة الخاضع للحوكمة، بحسب شركة التأمين وفرع التأمين. وأي تغيير في النسبة يفتح نافذة جديدة ويُغلق سابقتها في اللحظة ذاتها — فلا تكون هناك سوى نافذة واحدة مفتوحة لكل ثنائية. تطبّق المالية هذه النسب على الوثائق، ويرى الالتزامُ النسبَ ولا يغيّرها، ويعدّل الجدولَ المديرون.',
    crateInsurerLabel: 'شركة التأمين',
    crateSelectInsurer: 'اختر شركة تأمين…',
    crateLineLabel: 'فرع التأمين',
    crateLineChoose: 'اختر فرع تأمين…',
    crateRateAria: 'نسبة العمولة المئوية',
    crateVatAria: 'نسبة ضريبة المبيعات المئوية',
    crateEffectiveFromLabel: 'ساري من',
    crateEffectiveFromHint: 'أول يوم تسري فيه نسبة العمولة هذه.',
    crateColRate: 'النسبة',
    crateColVat: 'الضريبة',
    crateColEffectiveTo: 'ساري إلى',
    crateColStatus: 'الحالة',
    crateOpen: 'مفتوحة',
    crateStatusClosed: 'مغلق',
    crateOpenWindowButton: 'فتح نافذة نسبة',
    crateSavingButton: 'جارٍ الحفظ…',
    crateNone: 'لا توجد اتفاقيات عمولة بعد.',
    crateLoading: 'جارٍ التحميل…',
    crateLoadError: 'تعذّر تحميل جدول نسب العمولة — حاول مرة أخرى.',
    crateOpenError: 'تعذّر فتح نافذة النسبة — حاول مرة أخرى.',
    crateRefusalAct: 'عرض جدول نسب العمولة',

    // ---- Payment channels (#38) -----------------------------------------
    pcHeading: 'قنوات الدفع',
    pcIntro:
      'قنوات الدفع المعتمدة للعملاء (الأموال الواردة، على سند قبض) ولشركات التأمين (الأموال الصادرة، على إشعار توريد). تتولّى المالية صيانة هذه القائمة، وتصبح القناة قابلة للاستخدام فور إضافتها وتظل كذلك حتى تُعطَّل. ولا يُحفظ من رقم الحساب سوى آخر أرقام منه.',
    pcOwnerLabel: 'الجهة المالكة',
    pcOwnerFieldLabel: 'المالك',
    pcColOwnerType: 'نوع الجهة المالكة',
    pcOwnerIdAria: 'معرّف الجهة المالكة',
    pcCustomer: 'عميل',
    pcInsurer: 'شركة تأمين',
    pcCustomerIdLabel: 'العميل',
    pcInsurerIdLabel: 'معرّف شركة التأمين',
    pcChannelTypeLabel: 'نوع القناة',
    pcLabelLabel: 'التسمية',
    pcBankNameLabel: 'اسم البنك',
    pcBankPlaceholder: 'بنك القاهرة عمّان — دينار أردني',
    pcAccountLabel: 'الحساب (آخر 2–4 أرقام)',
    pcColType: 'النوع',
    pcColBank: 'البنك',
    pcColAccount: 'الحساب',
    pcColStatus: 'الحالة',
    pcActive: 'نشطة',
    pcDisabled: 'معطّلة',
    pcDisableButton: 'تعطيل',
    pcAddButton: 'إضافة قناة',
    pcSavingButton: 'جارٍ الحفظ…',
    pcNone: 'لا توجد قنوات دفع بعد.',
    pcLoading: 'جارٍ التحميل…',
    pcLoadError: 'تعذّر تحميل قائمة قنوات الدفع — حاول مرة أخرى.',
    pcAddError: 'تعذّرت إضافة قناة الدفع — حاول مرة أخرى.',
    pcDisableError: 'تعذّر تعطيلها — حاول مرة أخرى.',
    pcRefusalAct: 'عرض قنوات الدفع',

    // ---- Bank reconciliation (#39) ---------------------------------------
    brHeading: 'التسوية البنكية',
    brIntro:
      'مقارنة كشف شركة التأمين بسجل الوسيط (القسط مع ضريبته ورسومه). وكل فرق غير صفري يفتح حالة عدم تطابق بالمبلغ الدقيق — ولا يُشطب أبداً. تُدرَس كل حالة وتُغلق بتفسير مكتوب، ولا يُعدَّل الرقم إطلاقاً.',
    brStatementLinesLabel: 'سطور كشف الحساب',
    brStatementLinesHintBefore: 'سطور كشف الحساب — سطر واحد لكل',
    brStatementLinesHintAfter: '',
    brOpenExceptions: 'حالات عدم التطابق المفتوحة',
    brColInvoice: 'الفاتورة',
    brColStatement: 'الكشف',
    brColBroker: 'الوسيط',
    brColVariance: 'الفرق',
    brColStatus: 'الحالة',
    /*
     * 🔴 WALK 2 ROW 20 — «لا يُعرَف الفرق على أي وثيقة».
     *
     * Where a difference genuinely has no policy behind it — the exception carries no
     * invoice, or the invoice carries no policy, or the insurer has not issued a number yet
     * — the row SAYS so. ⛔ `commonEmptyField` («—») was what it said before, and a dash
     * reads as «there is none» about the VALUE while saying nothing about why; it was also
     * indistinguishable from the lookup defect this row is about, which is how every row in
     * the book came to show one unnoticed.
     *
     * ⚠️ AN ENGINEER SENTENCE under decision 180 ruling 1, registered in
     * `docs/arabic-written-by-engineer.md`.
     */
    brNoPolicyOnThisDifference: 'لا وثيقة خلف هذا الفرق',
    brColAction: 'الإجراء',
    brInvestigateButton: 'بدء التحقّق',
    brResolveButton: 'إغلاق الحالة',
    brResolutionNoteAria: 'ملاحظة الإغلاق (10 أحرف على الأقل)',
    brRunButton: 'تشغيل التسوية',
    brRunningButton: 'جارٍ التشغيل…',
    brNone: 'لا توجد حالات عدم تطابق مفتوحة.',
    brLoading: 'جارٍ التحميل…',
    brLoadError: 'تعذّر تحميل حالات عدم التطابق — حاول مرة أخرى.',
    brDetectError: 'تعذّر تشغيل الكشف — حاول مرة أخرى.',
    brActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    brRefusalAct: 'معالجة فروق التسوية البنكية',
    brStatusReconciled: 'مُسوّاة',
    /*
     * 🔴 OWNER DECISION 214, ANSWER 14 — HER WORDS FOR THIS LABEL.
     *
     * It read «استئناف الفاتورة كـ…» — a verb plus a trailing «كـ…» that asked the reader to
     * finish the sentence from the control beside it. ⛔ Her replacement names the FIELD:
     * «الحالة التي تعود إليها الفاتورة», which is what the picker is choosing.
     */
    brResumeInvoiceAs: 'الحالة التي تعود إليها الفاتورة',
    brResolutionNoteRowAria: 'ملاحظة المعالجة',
    brResumeInvoiceRowAria: 'رقم الفاتورة لإعادة الربط',
    brDetectReconciled: '{count} مُسوّاة',

    // ---- Financial report (#40) ------------------------------------------
    frHeading: 'التقرير المالي',
    frIntro:
      'اللوحة المالية الموحّدة — ذمم العملاء المدينة وأعمارها، وما هو مستحق لشركات التأمين وما وُرِّد إليها، وعمولة المكتب (المحسوبة / المقبوضة / غير المقبوضة / المردودة)، ونتيجة المحفظة بحسب فرع التأمين وشريحة العملاء.',
    frAsOf: 'تاريخ الرصيد',
    frClientReceivables: 'ذمم العملاء المدينة',
    frInsurerPayables: 'الذمم الدائنة لشركات التأمين',
    frCommissionIncome: 'عمولة كل الوثائق حتى اليوم',
    frColInsurer: 'شركة التأمين',
    frEarned: 'المحسوبة',
    frPaid: 'المقبوضة',
    frOutstanding: 'غير المقبوضة',
    frReversed: 'المردودة',
    frBookResultByLine: 'نتيجة المحفظة حسب فرع التأمين',
    frBookResultBySegment: 'نتيجة المحفظة حسب شريحة العملاء',
    frNoPolicies: 'لا توجد وثائق مكتتبة.',
    frColGroup: 'المجموعة',
    frColPremiumWritten: 'أقساط المحفظة',
    frColClaimsPaid: 'المطالبات المدفوعة',
    frColCommission: 'العمولة بعد المردود',
    frColNetPosition: 'صافي المركز',
    frColPolicies: 'الوثائق',
    frOutstandingTotal: 'إجمالي المستحق',
    frCurrent: 'الجاري',
    frOutstandingCollectedNotRemitted: 'المستحق (محصَّل ولم يُورَّد)',
    frRemittedToDate: 'المورَّد حتى تاريخه',
    frEarnedGross: 'المحسوبة قبل الضريبة',
    frGrossInclVat: 'المحسوبة مع ضريبة المبيعات',
    frReversedClawedBack: 'المردودة لشركات التأمين',
    frNetEarnedAfterClawbacks: 'العمولة بعد المردود',
    frPaidReconciled: 'المقبوضة من شركات التأمين',
    frOutstandingStillToCollect: 'غير المقبوضة بعد',
    frVat: 'ضريبة المبيعات',
    frLoading: 'جارٍ التحميل…',
    frLoadError: 'تعذّر تحميل التقرير المالي — حاول مرة أخرى.',
    frRefusalAct: 'عرض التقرير المالي',
    frAgeing1To30: 'من 1 إلى 30 يوماً',
    frAgeing31To60: 'من 31 إلى 60 يوماً',
    frAgeing61To90: 'من 61 إلى 90 يوماً',
    frAgeing90Plus: 'أكثر من 90 يوماً',
    frInvoicesAcrossCustomers: '{invoices} موزّعة على {customers}.',
    frAcrossInsurers: 'موزّعة على {insurers}.',
    frNetPositionNote:
      '«صافي المركز» هو نتيجة الاكتتاب للمحفظة — الأقساط المكتتبة ناقص المطالبات المدفوعة ناقص العمولة بعد المردود — وليس هامش الوساطة نفسه (ذلك هو «العمولة بعد المردود»). القيمة السالبة تعني أن فرع التأمين دفع أكثر مما حصّله من أقساط.',
    brResumeReconciled: 'مسوّاة',
  },
  EN: {
    // The English mirror of the invoice screen's words, sliced from the same shipping keys. The
    // Arabic is the owner's and is pinned; see the Arabic block's header.
    invHeading: 'Invoices',
    invRecordReceiptButton: 'Record a receipt',
    invRecordRemittanceButton: 'Record a remittance',
    invColCustomer: 'Client',
    invColPolicy: 'Policy number',
    invColInsurer: 'Insurer',
    invColTotal: 'Total due',
    invColCollected: 'Collected',
    invColRemitted: 'Remitted to insurer',
    invColStatus: 'Status',
    invColDue: 'Due date',
    // Decision 169 ruling 1's own English, given in its engineer note: "view invoices".
    invRefusalAct: 'view invoices',
    invLoadError:
      'Could not load this customer’s invoices. Try again; if it keeps happening, contact your system administrator.',
    caHeading: 'Client accounting',
    caAgeingFromWhen:
      'Age is counted from the invoice due date to the reference date.',
    caIntro:
      'Accounts receivable aged by customer — every premium invoice that has not yet been collected in full, split into 30 / 60 / 90-day buckets against the reference date. Rows are ordered worst-first (oldest debt first).',
    caAsOf: 'As of date',
    caColClient: 'Client',
    caColOutstanding: 'Outstanding',
    caColInvoices: 'Invoices',
    caColOldest: 'Oldest',
    caAgeing1To30: '1–30 days',
    caColTotal: 'Total',
    caNone: 'No outstanding receivables to report.',
    caLoading: 'Loading…',
    caLoadError: 'Could not load the ageing report — try again.',
    caRefusalAct: 'view the client accounting report',

    iaHeading: 'Insurer accounting',

    insacSinceCollected: 'since collected on {التاريخ}',
    iaIntro:
      'What the broker owes each insurer — the premium with its tax and fees that has been collected from the client but not yet remitted — alongside the amount remitted to date. Rows are ordered worst-first (the oldest unremitted obligation first).',
    iaAsOf: 'As of date',
    iaColInsurer: 'Insurer',
    iaColOutstanding: 'Outstanding',
    iaColInvoices: 'Invoices',
    iaColOldest: 'Oldest',
    iaColRemittedToDate: 'Remitted to date',
    iaColRemittances: 'Remittances',
    iaColTotal: 'Total',
    iaNone: 'Nothing owed to or remitted from any insurer yet.',
    iaLoading: 'Loading…',
    iaLoadError: 'Could not load the payables report — try again.',
    iaRefusalAct: 'view the insurer accounting report',

    crateHeading: 'Commission rates',
    crateIntro:
      'The governed commission-rate table, by insurer and insurance line. A rate change opens a new window and closes the prior one at the same instant — only one window is ever open per pair. Finance applies these rates to policies; Compliance reads the rates and does not change them; Managers alter the table.',
    crateInsurerLabel: 'Insurer',
    crateSelectInsurer: 'Select an insurer…',
    crateLineLabel: 'Insurance line',
    crateLineChoose: 'Select an insurance line…',
    crateRateAria: 'Rate percent',
    crateVatAria: 'VAT rate percent',
    crateEffectiveFromLabel: 'Effective from',
    crateEffectiveFromHint: 'The first day this commission rate applies.',
    crateColRate: 'Rate',
    crateColVat: 'VAT',
    crateColEffectiveTo: 'Effective to',
    crateColStatus: 'Status',
    crateOpen: 'Open',
    crateStatusClosed: 'Closed',
    crateOpenWindowButton: 'Open rate window',
    crateSavingButton: 'Saving…',
    crateNone: 'No commission agreements yet.',
    crateLoading: 'Loading…',
    crateLoadError: 'Could not load the commission rate table — try again.',
    crateOpenError: 'Could not open the rate window — try again.',
    crateRefusalAct: 'view the commission rate table',

    pcHeading: 'Payment channels',
    pcIntro:
      'The approved payment channels for customers (money in, on a collection receipt) and insurers (money out, on a remittance). Finance maintains this list; a channel is usable the moment it is added and stays so until it is deactivated. Only the last few digits of an account are ever stored.',
    pcOwnerLabel: 'Owner',
    pcOwnerFieldLabel: 'Owner',
    pcColOwnerType: 'Owner type',
    pcOwnerIdAria: 'Owner id',
    pcCustomer: 'Customer',
    pcInsurer: 'Insurer',
    pcCustomerIdLabel: 'Customer',
    pcInsurerIdLabel: 'Insurer ID',
    pcChannelTypeLabel: 'Channel type',
    pcLabelLabel: 'Label',
    pcBankNameLabel: 'Bank name',
    pcBankPlaceholder: 'Cairo Amman Bank — JOD',
    pcAccountLabel: 'Account (last 2–4 digits)',
    pcColType: 'Type',
    pcColBank: 'Bank',
    pcColAccount: 'Acct',
    pcColStatus: 'Status',
    pcActive: 'Active',
    pcDisabled: 'Deactivated',
    pcDisableButton: 'Deactivate',
    pcAddButton: 'Add channel',
    pcSavingButton: 'Saving…',
    pcNone: 'No payment channels yet.',
    pcLoading: 'Loading…',
    pcLoadError: 'Could not load the payment-channel list — try again.',
    pcAddError: 'Could not add the payment channel — try again.',
    pcDisableError: 'Could not deactivate it — try again.',
    pcRefusalAct: 'view the payment channels an office sends money through',

    brHeading: 'Bank reconciliation',
    brIntro:
      "Compare an insurer's statement against the broker's record (the premium with its tax and fees). Every non-zero variance raises an exception with the exact amount — it is never written off. Investigate and close each one with a written explanation; the figure is never adjusted.",
    brStatementLinesLabel: 'Statement lines',
    brStatementLinesHintBefore: 'Statement lines — one',
    brStatementLinesHintAfter: 'per line',
    brOpenExceptions: 'Open exceptions',
    brColInvoice: 'Invoice',
    brColStatement: 'Statement',
    brColBroker: 'Broker',
    brColVariance: 'Variance',
    brColStatus: 'Status',
    brNoPolicyOnThisDifference: 'No policy behind this difference',
    brColAction: 'Action',
    brInvestigateButton: 'Investigate',
    brResolveButton: 'Resolve',
    brResolutionNoteAria: 'Resolution note (min 10 chars)',
    brRunButton: 'Run reconciliation',
    brRunningButton: 'Running…',
    brNone: 'No open reconciliation exceptions.',
    brLoading: 'Loading…',
    brLoadError: 'Could not load reconciliation exceptions — try again.',
    brDetectError: 'Detection failed — try again.',
    brActionError: 'That action failed — try again.',
    brRefusalAct: 'investigate bank-reconciliation exceptions',
    brStatusReconciled: 'Reconciled',
    brResumeInvoiceAs: 'Resume invoice as…',
    brResolutionNoteRowAria: 'Resolution note',
    brResumeInvoiceRowAria: 'Invoice to resume as',
    brDetectReconciled: '{count} reconciled',

    frHeading: 'Financial report',
    frIntro:
      "The consolidated financial dashboard — client receivables and ageing, what is owed to and remitted from insurers, the office's commission (calculated / received / not received / returned), and the book's result by line of business and client segment.",
    frAsOf: 'As of date',
    frClientReceivables: 'Client receivables',
    frInsurerPayables: 'Insurer payables',
    frCommissionIncome: 'Commission on all policies to date',
    frColInsurer: 'Insurer',
    frEarned: 'Calculated',
    frPaid: 'Received',
    frOutstanding: 'Not received',
    frReversed: 'Returned',
    frBookResultByLine: 'Book result by line',
    frBookResultBySegment: 'Book result by client segment',
    frNoPolicies: 'No written policies.',
    frColGroup: 'Group',
    frColPremiumWritten: 'Premium written',
    frColClaimsPaid: 'Claims paid',
    frColCommission: 'Commission after returns',
    frColNetPosition: 'Net position',
    frColPolicies: 'Policies',
    frOutstandingTotal: 'Outstanding total',
    frCurrent: 'Current',
    frOutstandingCollectedNotRemitted: 'Outstanding (collected, not remitted)',
    frRemittedToDate: 'Remitted to date',
    frEarnedGross: 'Calculated, before tax',
    frGrossInclVat: 'Calculated, with sales tax',
    frReversedClawedBack: 'Returned to insurers',
    frNetEarnedAfterClawbacks: 'Commission after returns',
    frPaidReconciled: 'Received from insurers',
    frOutstandingStillToCollect: 'Not received yet',
    frVat: 'VAT',
    frLoading: 'Loading…',
    frLoadError: 'Could not load the financial report — try again.',
    frRefusalAct: 'view the financial report',
    frAgeing1To30: '1–30 days',
    frAgeing31To60: '31–60 days',
    frAgeing61To90: '61–90 days',
    frAgeing90Plus: '90+ days',
    frInvoicesAcrossCustomers: '{invoices} across {customers}.',
    frAcrossInsurers: 'Across {insurers}.',
    frNetPositionNote:
      "“Net position” is the book's underwriting result — premium written " +
      "less claims paid less commission after returns — not the brokerage's own margin " +
      '(that is “Commission after returns”). A negative figure means the line paid out more ' +
      'than it took in premium.',
    brResumeReconciled: 'Reconciled',
  },
} as const;
