/**
 * MODULE 9 — the commission as the insurer's debt: the two ledgers, the statement of each insurer, the
 * settlements and their tax invoice, the policies that wait for a rate, and a fee from the customer.
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md` §٧٤. The article of the fee's window is the api's and is not here.
 */
export const MODULE9_COMMISSION = {
  AR: {
    m9cNotifLateGeneral: 'شركات تأمين تأخرت بعمولة المكتب — تأمينات عامة',
    m9cNotifLateLife: 'شركات تأمين تأخرت بعمولة المكتب — تأمين حياة',
    m9cHomeLateAct: 'افتح كشف الشركات',
    m9cNotifDiffGeneral: 'تسويات عمولة فيها فرق مفتوح — تأمينات عامة',
    m9cNotifDiffLife: 'تسويات عمولة فيها فرق مفتوح — تأمين حياة',
    m9cHomeDiffAct: 'راجع الفرق',
    m9cNotifBillGeneral:
      'تسويات عمولة لم تُسجَّل فاتورتها الضريبية — تأمينات عامة',
    m9cNotifBillLife: 'تسويات عمولة لم تُسجَّل فاتورتها الضريبية — تأمين حياة',
    m9cHomeBillAct: 'سجّل الفاتورة',
    m9cNotifCreditGeneral: 'تسويات عمولة تنتظر إشعاراً دائناً — تأمينات عامة',
    m9cNotifCreditLife: 'تسويات عمولة تنتظر إشعاراً دائناً — تأمين حياة',
    m9cHomeCreditAct: 'سجّل الإشعار الدائن',
    m9cNotifRateMissing: 'وثائق صدرت ولا نسبة عمولة مسجّلة ليوم إصدارها',
    m9cHomeRateAct: 'سجّل النسبة',
    m9cNav: 'عمولات المكتب',
    m9cIntro:
      'العمولة التي على شركات التأمين للمكتب: متى يحين موعدها، وما قُبض منها، وما تأخّر.',
    m9cAct: 'عرض عمولات المكتب',
    m9cTabStatement: 'كشف الشركات',
    m9cTabSettlements: 'التسويات',
    m9cTabLedger: 'دفتر العمولة',
    m9cTabWaiting: 'وثائق بلا نسبة',
    m9cTabRates: 'جدول النسب',
    m9cBook: 'الدفتر',
    m9cBookNotice:
      'للتأمينات العامة دفتر ولتأمينات الحياة دفتر، ولا يُجمع بينهما في رقم واحد.',
    m9cLoadError: 'تعذّر تحميل العمولات. حاول مرة أخرى.',
    m9cActFailed: 'لم يُحفظ. حاول مرة أخرى.',

    m9cNet: 'العمولة قبل الضريبة',
    m9cTax: 'ضريبتها',
    m9cTotal: 'المجموع مع الضريبة',
    m9cReceived: 'قُبض منها',
    m9cLeft: 'الباقي على الشركة',
    m9cLate: 'المتأخر منها',
    m9cNotYetDue: 'لم يحن موعدها',
    m9cToReturn: 'تُردّ لشركة التأمين',
    m9cClosedPart: 'أُقفل بسبب مكتوب',
    m9cDue: 'استُحقّ مع الضريبة',
    m9cAsOf: 'حتى يوم {التاريخ}',
    m9cMostLate: 'أكثر تأخير بالأيام: {الأيام}',
    m9cNoDateCount: 'حركات بلا موعد: {العدد}',
    m9cPolicies: 'الوثائق',
    m9cOpenStatement: 'افتح الكشف',
    m9cStatementEmpty: 'لا عمولة مستحقّة في هذا الدفتر بعد',
    m9cStatementEmptyNext:
      'تُستحقّ العمولة حين يدفع العميل دفعة كاملة من قسطه. سجِّل الدفع من صفحة الفاتورة.',
    m9cOpenInvoices: 'افتح الفواتير',

    m9cStatementOf: 'كشف عمولة {الشركة}',
    m9cBackToStatements: 'ارجع إلى كشف الشركات',
    m9cExcel: 'نزّل الكشف إكسل',
    m9cPdf: 'نزّل الكشف PDF',
    m9cFilterAll: 'الكل',
    m9cFilterOpen: 'لم تُقبض',
    m9cFilterLate: 'متأخرة',
    m9cFilterReceived: 'قُبضت',
    m9cFilterLabel: 'أي الحركات',
    m9cStatementRowsEmpty: 'لا حركات لهذه الشركة في هذا الدفتر',
    m9cSearch: 'ابحث برقم الوثيقة',
    m9cSearchLedger: 'ابحث برقم الوثيقة أو اسم الشركة',

    m9cColMovement: 'الحركة',
    m9cColPolicy: 'الوثيقة',
    m9cColPaidOn: 'يوم الدفع',
    m9cColDue: 'موعد الاستحقاق',
    m9cColState: 'الحالة',
    m9cColWhen: 'اليوم',
    m9cColSettlement: 'التسوية',
    m9cColPeriod: 'المدة',
    m9cColExpected: 'المطلوب من الشركة',
    m9cColDifference: 'الفرق',
    m9cColInvoice: 'فاتورتها الضريبية',
    m9cInstalmentOf: 'الدفعة {الرقم} من {العدد}',
    m9cCorrects: 'تصحّح الحركة {الرقم}',
    m9cReceivedOn: 'قُبضت في {التاريخ}',
    m9cCorrectedBy: 'بعد تصحيح مقداره {المبلغ} بملحق أو تعديل',
    m9cLateBy: 'أيام التأخير: {الأيام}',

    m9cKindEarned: 'عمولة دفعة',
    m9cKindReversed: 'عمولة رُدّت بملحق أو إلغاء',
    m9cKindAdjusted: 'تعديل معتمد',

    m9cStateDue: 'لم يحن موعدها',
    m9cStateLate: 'متأخرة',
    m9cStateReceived: 'قُبضت',
    m9cStateToReturn: 'تُردّ لشركة التأمين',
    m9cStateReversed: 'أُلغيت قبل قبضها',
    m9cStateClosed: 'أُقفل باقيها بسبب مكتوب',
    m9cStateNoDate: 'بلا موعد',

    m9cDueLaw: 'القانون: {التاريخ}',
    m9cDueLawFrom: 'القانون: {التاريخ} (أيام العمل بعد نهاية الشهر: {الأيام})',
    m9cDueAgreement: 'الاتفاقية: {التاريخ}',
    m9cDueNoFigure: 'لا موعد: لم تُدخَل مهلة القانون بعد',
    m9cDueFreeLook:
      'لا تُستحقّ قبل {التاريخ}: مدة النظرة غير المقيدة لدفعات الحياة ({الأيام} أيام)',
    m9cDueFreeLookSource: 'مصدر المدة: {الصك}، {المادة}',
    m9cDueFreeLookMissing:
      'لا موعد: لم تُدخَل مدة النظرة غير المقيدة لدفعات الحياة بعد',

    m9cLedgerEmpty: 'لا حركات في هذا الدفتر بعد',
    m9cLedgerTotals: 'مجموع ما في القائمة',
    m9cLedgerTotalsLine: 'قبل الضريبة {الصافي}، وضريبتها {الضريبة}',

    m9cNewSettlement: 'تسوية جديدة',
    m9cSettlementName: 'التسوية {الرقم}',
    m9cSettlementsEmpty: 'لا تسويات في هذا الدفتر بعد',
    m9cSettlementsEmptyNext:
      'تجمع التسوية ما استُحقّ على شركة واحدة عن مدة، وتُقارَن بما تدفعه.',
    m9cSFilterAll: 'كل التسويات',
    m9cSFilterOpen: 'تنتظر الدفع',
    m9cSFilterDifference: 'فيها فرق',
    m9cSFilterNoInvoice: 'لم تصدر فاتورتها',
    m9cSFilterCredit: 'تحتاج إشعاراً دائناً',
    m9cSWaiting: 'تنتظر دفع الشركة',
    m9cSShort: 'دُفع أقلّ منها',
    m9cSPaid: 'دُفعت كاملة',
    m9cSOver: 'دُفع أكثر منها',
    m9cSClosed: 'أُقفل فرقها',
    m9cPoliciesCount: 'وثائقها: {العدد}',
    m9cPeriod: 'من {البداية} إلى {النهاية}',
    m9cInvoiceNotYet: 'لم تصدر بعد',

    m9cDrSetOffPolicy:
      'هذا رصيد من دفاتر قديمة بلا وثيقة، فلا عمولة تُخصَم منها. سجّله ديناً على المكتب.',
    m9cDraftInsurer: 'شركة التأمين',
    m9cDraftDay: 'أي يوم من المدة',
    m9cDraftDayHint: 'تُحسب المدة من دورة التسوية المكتوبة في اتفاقية الشركة.',
    m9cDraftShow: 'اعرض ما يدخل فيها',
    m9cDraftCycle: 'دورة التسوية: {الدورة}',
    m9cDraftCycleDefault:
      'لا دورة مكتوبة في اتفاقية هذه الشركة، فحُسبت المدة شهراً. تُكتب الدورة في ملف الشركة، تبويب الاتفاقية.',
    m9cDraftRunning: 'لم تنتهِ هذه المدة بعد. يدخل ما استُحقّ حتى اليوم فقط.',
    m9cDraftNone: 'لا شيء على هذه الشركة خارج تسوية سابقة حتى هذا اليوم',
    m9cDraftNoneNext: 'اختر يوماً آخر أو شركة أخرى.',
    m9cDraftWaiting:
      'حركات لا تدخل بعد لأن مدة النظرة غير المقيدة لم تنتهِ: {العدد}',
    m9cDraftMake: 'أنشئ التسوية',
    m9cDraftFailed: 'تعذّر تجهيز التسوية. حاول مرة أخرى.',
    m9cDraftDone: 'أُنشئت التسوية {الرقم}.',

    m9cBackToSettlements: 'ارجع إلى التسويات',
    m9cPrepared: 'أعدّها {الاسم} في {التاريخ}',
    m9cSetOff: 'أقساط خُصمت من العمولة',
    m9cSetOffTitle: 'أقساط لم يدفعها عملاؤها وخُصمت من هذه العمولة',
    m9cLinesTitle: 'ما فيها من وثائق',
    m9cMoneyTitle: 'ما دفعته الشركة',
    m9cMoneyNone: 'لم يُسجَّل دفع من الشركة بعد.',
    m9cReceive: 'سجّل دفع الشركة',
    m9cReceiveIntro:
      'الباقي من هذه التسوية {المبلغ}. اكتب ما وصل فعلاً، ولو كان أقلّ أو أكثر.',
    m9cReceiveAmount: 'المبلغ الذي وصل',
    m9cReceiveDay: 'يوم وصوله',
    m9cReceiveReference: 'مرجع الشركة أو البنك',
    m9cReceiveReferenceHint: 'رقم الحوالة أو الشيك كما في كشف البنك.',
    m9cReceiveDone: 'سُجّل الدفع.',
    m9cDifferenceShort: 'دفعت الشركة أقلّ من المطلوب بمبلغ {المبلغ}',
    m9cDifferenceOver: 'دفعت الشركة أكثر من المطلوب بمبلغ {المبلغ}',
    m9cDifferenceNext:
      'يبقى الفرق مفتوحاً حتى تدفعه الشركة أو يُقفَل بسبب مكتوب.',
    m9cClose: 'أقفل الفرق',
    m9cCloseIntro:
      'لا يُسجَّل شيء على التسوية بعد إقفال فرقها، ويبقى الفرق ظاهراً عليها.',
    m9cCloseReason: 'لماذا يُقفَل الفرق',
    m9cCloseDone: 'أُقفل الفرق.',
    m9cClosedLine:
      'أقفله {الاسم} في {التاريخ}، والفرق {المبلغ}. السبب: {السبب}',

    m9cTaxTitle: 'فاتورة هذه العمولة في نظام الفوترة الوطني',
    m9cTaxIntro:
      'تصدرها بنفسك من نظام الفوترة الوطني بهذه الأرقام، ثم تسجّل رقمها ويومها وترفع ملفها.',
    m9cTaxInsurer: 'اسم شركة التأمين',
    m9cTaxNumber: 'رقمها الضريبي',
    m9cTaxNumberMissing: 'لم يُكتب بعد',
    m9cTaxNumberEdit: 'اكتب الرقم الضريبي',
    m9cTaxNumberChange: 'عدّل الرقم الضريبي',
    m9cTaxNumberHint: 'أرقام فقط، كما في شهادة تسجيل الشركة في الضريبة.',
    m9cTaxNumberDone: 'حُفظ الرقم الضريبي.',
    m9cTaxSettlement: 'رقم التسوية',
    m9cTaxRecord: 'سجّل الفاتورة',
    m9cTaxRecordCredit: 'سجّل الإشعار الدائن',
    m9cTaxKindInvoice: 'فاتورة',
    m9cTaxKindCredit: 'إشعار دائن',
    m9cTaxDocNumber: 'رقمها في نظام الفوترة',
    m9cTaxDocDay: 'يوم إصدارها',
    m9cTaxDocFile: 'ملفها وعليه رمز QR',
    m9cTaxOpenFile: 'نزّل الملف',
    m9cTaxDone: 'سُجّلت.',
    m9cTaxCreditOwed:
      'رُدّ جزء من عمولة هذه التسوية بعد إصدار فاتورتها. أصدر إشعاراً دائناً بهذه الأرقام ثم سجّله هنا.',
    m9cTaxNothing: 'لا مبلغ في هذه التسوية تصدر له فاتورة.',
    m9cBy: 'سجّلها {الاسم}',
    m9cUnknownPerson: 'غير معروف',

    m9cWaitingIntro:
      'صدرت فواتير هذه الوثائق لعملائها، ولا نسبة عمولة مكتوبة ليوم إصدارها. تُحسب عمولتها وحدها حين تُسجَّل النسبة.',
    m9cWaitingEmpty: 'لكل وثيقة نسبة عمولة',
    m9cWaitingEmptyNext: 'إن صدرت وثيقة بلا نسبة مكتوبة ظهرت هنا.',
    m9cWaitingDay: 'يوم الإصدار',
    m9cWaitingPremium: 'القسط',
    m9cWaitingInvoice: 'الفاتورة',
    m9cWaitingOpenRates: 'سجّل النسبة',
    m9cNotRecorded: 'غير مسجّلة',

    m9cRateBefore: 'النسبة المعمول بها الآن',
    m9cRateBeforeLine: '{النسبة} منذ {التاريخ}، وضريبتها {الضريبة}',
    m9cRateBeforeNone: 'لا نسبة مكتوبة لهذه الشركة في هذا الفرع.',
    m9cRateKeeps:
      'لا تتغيّر النسبة القديمة: تنتهي يوم تبدأ الجديدة، وتبقى الوثائق التي صدرت قبل ذلك اليوم على نسبتها.',
    m9cRateDone: 'سُجّلت النسبة.',

    m9cAuditMovement: 'حركة عمولة',
    m9cSettlementWord: 'تسوية عمولة',

    m9cEarnLabel: 'متى تُستحقّ العمولة مع الدفعات',
    m9cEarnHint: 'إن تُركت بلا تحديد حُسبت مع كل دفعة بقدرها.',
    m9cEarnPerInstalment: 'مع كل دفعة بقدرها',
    m9cEarnWhole: 'كاملة مع أول دفعة',

    m9cPolicyTitle: 'عمولة هذه الوثيقة',
    m9cPolicyCounts: 'العمولة المعتمدة',
    m9cPolicyOpenLedger: 'افتح دفتر العمولة',

    m9cFeeTitle: 'أجر من العميل',
    m9cFeeIntro:
      'ما يأخذه المكتب من العميل نفسه عن هذا التأمين، إلى جانب عمولة شركة التأمين.',
    m9cFeeNone: 'لا أجر مسجَّل على هذه الوثيقة.',
    m9cFeeOpen: 'سجّل أجراً من العميل',
    m9cFeeAct: 'تسجيل أجر من العميل إلى جانب عمولة شركة التأمين',
    m9cFeeAmount: 'مبلغ الأجر',
    m9cFeeFor: 'عن ماذا',
    m9cFeeForHint: 'الخدمة التي يدفع العميل عنها.',
    m9cFeeDay: 'يوم الاتفاق عليه',
    m9cFeeLawful:
      'الأصل أن يأخذ المكتب عمولته من شركة التأمين وحدها. إن لم يكن للأجر داعٍ فأغلق النموذج.',
    m9cFeeLoadError: 'تعذّر تحميل أجر العميل. حاول مرة أخرى.',
    m9cFeeDone: 'سُجّل الأجر.',
    m9cFeeLine: 'اتُّفق عليه في {التاريخ}. أقرّ به {الاسم}: {السبب}',
    m9cSite16Y7: 'أجر من العميل إلى جانب عمولة شركة التأمين',

    m9cDrNothing:
      'لا شيء على هذه الشركة خارج تسوية سابقة حتى اليوم المختار. اختر يوماً آخر.',
    m9cDrChanged:
      'تغيّرت الأرقام منذ فُتحت الشاشة. حدّث الصفحة واقرأها ثم أكمل.',
    m9cDrNoDifference: 'دفعت الشركة المطلوب كاملاً، فلا فرق يُقفَل.',
    m9cDrNotPaid:
      'لم يُسجَّل دفع من الشركة على هذه التسوية بعد. يُقفَل الفرق بعد أن تدفع.',
    m9cDrClosed: 'أُقفل فرق هذه التسوية، فلا يُسجَّل عليها شيء بعد ذلك.',
    m9cDrReceiptTwice: 'سُجّل دفع بهذا المرجع على هذه التسوية من قبل.',
    m9cDrInvoiceTwice: 'سُجّلت فاتورة هذه التسوية من قبل. حدّث الصفحة لتراها.',
    m9cDrNoCreditNote:
      'لا عمولة رُدّت من هذه التسوية بلا إشعار دائن، فلا إشعار يُسجَّل.',
    m9cDrNumberTaken: 'سُجّلت ورقة بهذا الرقم من قبل. راجع الرقم.',
    m9cDrDayToCome: 'يوم الإصدار لم يأتِ بعد. تُسجَّل الورقة بعد إصدارها.',
    m9cDrFeeTwice: 'سُجّل على هذه الوثيقة أجر بالمبلغ واليوم والسبب أنفسها.',
  },
  EN: {
    m9cNotifLateGeneral:
      'Insurers late with the office’s commission — general insurance',
    m9cNotifLateLife:
      'Insurers late with the office’s commission — life insurance',
    m9cHomeLateAct: 'Open the insurers’ statement',
    m9cNotifDiffGeneral:
      'Commission settlements with an open difference — general insurance',
    m9cNotifDiffLife:
      'Commission settlements with an open difference — life insurance',
    m9cHomeDiffAct: 'Review the difference',
    m9cNotifBillGeneral:
      'Commission settlements with no tax invoice recorded — general insurance',
    m9cNotifBillLife:
      'Commission settlements with no tax invoice recorded — life insurance',
    m9cHomeBillAct: 'Record the invoice',
    m9cNotifCreditGeneral:
      'Commission settlements waiting for a credit note — general insurance',
    m9cNotifCreditLife:
      'Commission settlements waiting for a credit note — life insurance',
    m9cHomeCreditAct: 'Record the credit note',
    m9cNotifRateMissing:
      'Policies issued with no commission rate recorded for their day',
    m9cHomeRateAct: 'Record the rate',
    m9cNav: 'Office commission',
    m9cIntro:
      'The commission the insurers owe the office: when each falls due, what was received and what is late.',
    m9cAct: 'see the office’s commission',
    m9cTabStatement: 'Insurers’ statement',
    m9cTabSettlements: 'Settlements',
    m9cTabLedger: 'Commission ledger',
    m9cTabWaiting: 'Policies without a rate',
    m9cTabRates: 'Rates table',
    m9cBook: 'Ledger',
    m9cBookNotice:
      'General insurance has its own ledger and life insurance has its own; no figure adds the two.',
    m9cLoadError: 'The commission could not be loaded. Try again.',
    m9cActFailed: 'Not saved. Try again.',

    m9cNet: 'Commission before tax',
    m9cTax: 'Its tax',
    m9cTotal: 'Total with tax',
    m9cReceived: 'Received of it',
    m9cLeft: 'Left on the insurer',
    m9cLate: 'Late of it',
    m9cNotYetDue: 'Not yet due',
    m9cToReturn: 'Goes back to the insurer',
    m9cClosedPart: 'Closed with a written reason',
    m9cDue: 'Owed with tax',
    m9cAsOf: 'As of {التاريخ}',
    m9cMostLate: 'Most days late: {الأيام}',
    m9cNoDateCount: 'Movements without a date: {العدد}',
    m9cPolicies: 'Policies',
    m9cOpenStatement: 'Open the statement',
    m9cStatementEmpty: 'No commission is owed in this ledger yet',
    m9cStatementEmptyNext:
      'Commission is owed once the customer pays a whole instalment. Record the payment on the invoice.',
    m9cOpenInvoices: 'Open the invoices',

    m9cStatementOf: 'Commission statement of {الشركة}',
    m9cBackToStatements: 'Back to the insurers’ statement',
    m9cExcel: 'Download as Excel',
    m9cPdf: 'Download as PDF',
    m9cFilterAll: 'All',
    m9cFilterOpen: 'Not received',
    m9cFilterLate: 'Late',
    m9cFilterReceived: 'Received',
    m9cFilterLabel: 'Which movements',
    m9cStatementRowsEmpty: 'This insurer has no movements in this ledger',
    m9cSearch: 'Search by policy number',
    m9cSearchLedger: 'Search by policy number or insurer',

    m9cColMovement: 'Movement',
    m9cColPolicy: 'Policy',
    m9cColPaidOn: 'Paid on',
    m9cColDue: 'Due on',
    m9cColState: 'State',
    m9cColWhen: 'Day',
    m9cColSettlement: 'Settlement',
    m9cColPeriod: 'Period',
    m9cColExpected: 'Asked of the insurer',
    m9cColDifference: 'Difference',
    m9cColInvoice: 'Its tax invoice',
    m9cInstalmentOf: 'Instalment {الرقم} of {العدد}',
    m9cCorrects: 'Corrects movement {الرقم}',
    m9cReceivedOn: 'Received on {التاريخ}',
    m9cCorrectedBy:
      'After a correction of {المبلغ} by an endorsement or an override',
    m9cLateBy: 'Days late: {الأيام}',

    m9cKindEarned: 'Commission of an instalment',
    m9cKindReversed:
      'Commission taken back by an endorsement or a cancellation',
    m9cKindAdjusted: 'Approved adjustment',

    m9cStateDue: 'Not yet due',
    m9cStateLate: 'Late',
    m9cStateReceived: 'Received',
    m9cStateToReturn: 'Goes back to the insurer',
    m9cStateReversed: 'Taken back before it was received',
    m9cStateClosed: 'Rest closed with a written reason',
    m9cStateNoDate: 'No date',

    m9cDueLaw: 'The law: {التاريخ}',
    m9cDueLawFrom:
      'The law: {التاريخ} (working days after the end of the month: {الأيام})',
    m9cDueAgreement: 'The agreement: {التاريخ}',
    m9cDueNoFigure: 'No date: the law’s period has not been entered yet',
    m9cDueFreeLook:
      'Not owed before {التاريخ}: the free-look period of a life annuity ({الأيام} days)',
    m9cDueFreeLookSource: 'The period is read from: {الصك}, {المادة}',
    m9cDueFreeLookMissing:
      'No date: the free-look period of life annuities has not been entered yet',

    m9cLedgerEmpty: 'No movements in this ledger yet',
    m9cLedgerTotals: 'Total of the list',
    m9cLedgerTotalsLine: 'Before tax {الصافي}, and its tax {الضريبة}',

    m9cNewSettlement: 'New settlement',
    m9cSettlementName: 'Settlement {الرقم}',
    m9cSettlementsEmpty: 'No settlements in this ledger yet',
    m9cSettlementsEmptyNext:
      'A settlement gathers what one insurer owes for a period, to compare with what it pays.',
    m9cSFilterAll: 'All settlements',
    m9cSFilterOpen: 'Waiting for payment',
    m9cSFilterDifference: 'With a difference',
    m9cSFilterNoInvoice: 'Invoice not issued',
    m9cSFilterCredit: 'Needs a credit note',
    m9cSWaiting: 'Waiting for the insurer',
    m9cSShort: 'Paid less',
    m9cSPaid: 'Paid in full',
    m9cSOver: 'Paid more',
    m9cSClosed: 'Difference closed',
    m9cPoliciesCount: 'Its policies: {العدد}',
    m9cPeriod: 'From {البداية} to {النهاية}',
    m9cInvoiceNotYet: 'Not issued yet',

    m9cDrSetOffPolicy:
      'This is a balance from old books with no policy, so there is no commission to take it from. Record it as the office’s debt.',
    m9cDraftInsurer: 'Insurer',
    m9cDraftDay: 'Any day of the period',
    m9cDraftDayHint:
      'The period follows the settlement cycle written in the insurer’s agreement.',
    m9cDraftShow: 'Show what goes into it',
    m9cDraftCycle: 'Cycle: {الدورة}',
    m9cDraftCycleDefault:
      'This insurer’s agreement names no cycle, so a month was taken. The cycle is written in the insurer’s file, on the agreement tab.',
    m9cDraftRunning:
      'This period has not ended. Only what was owed up to today goes in.',
    m9cDraftNone:
      'Up to that day this insurer owes nothing outside an earlier settlement',
    m9cDraftNoneNext: 'Choose another day or another insurer.',
    m9cDraftWaiting:
      'Movements left out because the free-look period has not ended: {العدد}',
    m9cDraftMake: 'Make the settlement',
    m9cDraftFailed: 'The settlement could not be prepared. Try again.',
    m9cDraftDone: 'Settlement {الرقم} was made.',

    m9cBackToSettlements: 'Back to the settlements',
    m9cPrepared: 'Prepared by {الاسم} on {التاريخ}',
    m9cSetOff: 'Premiums taken off the commission',
    m9cSetOffTitle:
      'Premiums their customers did not pay, taken off this commission',
    m9cLinesTitle: 'The policies in it',
    m9cMoneyTitle: 'What the insurer paid',
    m9cMoneyNone: 'No payment by the insurer is recorded yet.',
    m9cReceive: 'Record the insurer’s payment',
    m9cReceiveIntro:
      '{المبلغ} is left of this settlement. Write what really arrived, less or more.',
    m9cReceiveAmount: 'The amount that arrived',
    m9cReceiveDay: 'The day it arrived',
    m9cReceiveReference: 'The insurer’s or the bank’s reference',
    m9cReceiveReferenceHint:
      'The transfer or cheque number, as on the bank’s statement.',
    m9cReceiveDone: 'The payment was recorded.',
    m9cDifferenceShort: 'The insurer paid {المبلغ} less than was asked for',
    m9cDifferenceOver: 'The insurer paid {المبلغ} more than was asked for',
    m9cDifferenceNext:
      'The difference stays open until the insurer pays it or it is closed with a written reason.',
    m9cClose: 'Close the difference',
    m9cCloseIntro:
      'Nothing more is recorded on the settlement after that, and the difference stays in sight on it.',
    m9cCloseReason: 'Why the difference is closed',
    m9cCloseDone: 'The difference was closed.',
    m9cClosedLine:
      'Closed by {الاسم} on {التاريخ}, a difference of {المبلغ}. Reason: {السبب}',

    m9cTaxTitle: 'This commission’s invoice on the national e-invoicing system',
    m9cTaxIntro:
      'You issue it yourself on the national system with these figures, then record its number and day and upload its file.',
    m9cTaxInsurer: 'Insurer’s name',
    m9cTaxNumber: 'Its tax number',
    m9cTaxNumberMissing: 'Not written yet',
    m9cTaxNumberEdit: 'Write the tax number',
    m9cTaxNumberChange: 'Change the tax number',
    m9cTaxNumberHint: 'Digits only, as on the insurer’s tax registration.',
    m9cTaxNumberDone: 'The tax number was saved.',
    m9cTaxSettlement: 'Settlement number',
    m9cTaxRecord: 'Record the invoice',
    m9cTaxRecordCredit: 'Record the credit note',
    m9cTaxKindInvoice: 'Invoice',
    m9cTaxKindCredit: 'Credit note',
    m9cTaxDocNumber: 'Its number on the national system',
    m9cTaxDocDay: 'The day it was issued',
    m9cTaxDocFile: 'Its file with the QR code',
    m9cTaxOpenFile: 'Download the file',
    m9cTaxDone: 'Recorded.',
    m9cTaxCreditOwed:
      'Part of this settlement’s commission was taken back after its invoice was issued. Issue a credit note with these figures, then record it here.',
    m9cTaxNothing: 'This settlement holds no amount to invoice.',
    m9cBy: 'Recorded by {الاسم}',
    m9cUnknownPerson: 'Unknown',

    m9cWaitingIntro:
      'The customers of these policies have their invoices, and no commission rate is written for the day of issue. The commission is computed by itself once the rate is recorded.',
    m9cWaitingEmpty: 'Every policy has a commission rate',
    m9cWaitingEmptyNext:
      'A policy issued with no rate written for it will be listed here.',
    m9cWaitingDay: 'Issued on',
    m9cWaitingPremium: 'Premium',
    m9cWaitingInvoice: 'Invoice',
    m9cWaitingOpenRates: 'Record the rate',
    m9cNotRecorded: 'Not recorded',

    m9cRateBefore: 'The rate in force now',
    m9cRateBeforeLine: '{النسبة} since {التاريخ}, its tax {الضريبة}',
    m9cRateBeforeNone: 'No rate is written for this insurer in this line.',
    m9cRateKeeps:
      'The old rate does not change: it ends the day the new one begins, and policies issued before that day keep it.',
    m9cRateDone: 'The rate was recorded.',

    m9cAuditMovement: 'Commission movement',
    m9cSettlementWord: 'Commission settlement',

    m9cEarnLabel: 'When commission is owed on instalments',
    m9cEarnHint: 'Left unset, it is owed with each instalment in proportion.',
    m9cEarnPerInstalment: 'With each instalment, in proportion',
    m9cEarnWhole: 'Whole, with the first instalment',

    m9cPolicyTitle: 'This policy’s commission',
    m9cPolicyCounts: 'The commission that counts',
    m9cPolicyOpenLedger: 'Open the commission ledger',

    m9cFeeTitle: 'A fee from the customer',
    m9cFeeIntro:
      'What the office takes from the customer for this insurance, beside the insurer’s commission.',
    m9cFeeNone: 'No fee is recorded on this policy.',
    m9cFeeOpen: 'Record a fee from the customer',
    m9cFeeAct: 'record a fee from the customer beside the insurer’s commission',
    m9cFeeAmount: 'Amount of the fee',
    m9cFeeFor: 'What it is for',
    m9cFeeForHint: 'The service the customer pays for.',
    m9cFeeDay: 'The day it was agreed',
    m9cFeeLawful:
      'As a rule the office takes its commission from the insurer alone. If the fee is not needed, close this form.',
    m9cFeeLoadError: 'The customer’s fee could not be loaded. Try again.',
    m9cFeeDone: 'The fee was recorded.',
    m9cFeeLine: 'Agreed on {التاريخ}. Declared by {الاسم}: {السبب}',
    m9cSite16Y7: 'A fee from the customer beside the insurer’s commission',

    m9cDrNothing:
      'Up to the chosen day this insurer owes nothing outside an earlier settlement. Choose another day.',
    m9cDrChanged:
      'The figures changed since the screen was opened. Refresh, read them again, then go on.',
    m9cDrNoDifference:
      'The insurer paid what was asked for: there is no difference to close.',
    m9cDrNotPaid:
      'No payment by the insurer is recorded on this settlement yet. A difference is closed after it pays.',
    m9cDrClosed:
      'This settlement’s difference was closed; nothing more is recorded on it.',
    m9cDrReceiptTwice:
      'A payment with this reference is recorded on this settlement already.',
    m9cDrInvoiceTwice:
      'This settlement’s invoice is recorded already. Refresh to see it.',
    m9cDrNoCreditNote:
      'No commission of this settlement was taken back without a credit note, so there is none to record.',
    m9cDrNumberTaken:
      'A document with this number is recorded already. Check the number.',
    m9cDrDayToCome:
      'The day of issue has not come. A document is recorded after it is issued.',
    m9cDrFeeTwice:
      'The same fee, of the same day and amount, is recorded on this policy already.',
  },
} as const;
