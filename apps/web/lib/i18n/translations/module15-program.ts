// MODULE 15 PART 3 — the notification officer and his deputy, the yearly money-laundering risk
// assessment, and suspicion reports (AML Instructions 2/2016 art. 13/د, 15 as amended, 16).
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER, for the owner to read and change. No
// sentence here quotes an article: each says in the office's own words what the screen does. The
// refusal sentences are NOT here — they are in the errors file, keyed by their codes.
export const MODULE15_PROGRAM = {
  AR: {
    navAmlProgram: 'مدير الإخطار وتقييم المخاطر',
    navSuspicionReports: 'بلاغات الاشتباه',
    docCategoryAmlOfficerNonObjection:
      'عدم ممانعة البنك المركزي على مدير الإخطار',
    docCategoryAmlRiskAssessment: 'تقرير تقييم مخاطر غسل الأموال',
    docCategorySuspicionUnitForm: 'نموذج إخطار الوحدة',
    notifSuspicionReportNew: 'بلاغات تنتظر قرار مدير الإخطار',
    homeActSuspicionReportNew: 'اقرأ البلاغ وقرِّر',

    m15pLoadError: 'تعذّر تحميل البيانات. حدّث الصفحة وحاول مرة أخرى.',
    m15pActionError: 'تعذّر الحفظ. حاول مرة أخرى.',
    m15pSaved: 'حُفِظ.',
    m15pNotRecorded: 'غير مسجَّل',
    m15pOpenPaper: 'افتح الورقة',

    // ── /aml-program ────────────────────────────────────────────────────────────────────────
    m15pHeading: 'مدير الإخطار وتقييم المخاطر',
    m15pIntro:
      'من يتلقّى بلاغات الاشتباه في مكتبك ومن ينوب عنه، وتقرير تقييم مخاطر غسل الأموال وتمويل الإرهاب الذي يُعَدّ كل سنة. ما ينقص هنا يُذكَر ولا يوقف أيّ عمل.',
    m15pRefusalAct: 'عرض مدير الإخطار وتقييم المخاطر',
    m15pTabOfficers: 'مدير الإخطار ونائبه',
    m15pTabAssessments: 'تقييم المخاطر السنوي',
    m15pTabFigures: 'أرقام التعليمات',
    m15pFigIntro:
      'أرقام نصّت عليها تعليمات مكافحة غسل الأموال وتمويل الإرهاب، ومع كل رقم مادته ونصّها. تُعرَض هنا للقراءة، ولا يعدّلها المكتب.',
    m15pFigArticle: 'المصدر: {المادة}',
    m15pFigPublished: 'تاريخ النشر في الجريدة الرسمية: {التاريخ}',
    m15pFigNoValue: 'لا رقم',
    m15pFigEmpty: 'لم تُدخَل أرقام التعليمات بعد.',
    m15pFigEmptyNext: 'يُدخِلها مشغّل المنصّة، وتظهر هنا حين تُدخَل.',

    m15pRoleOfficer: 'مدير الإخطار',
    m15pRoleDeputy: 'نائب مدير الإخطار',
    m15pNoOfficer: 'لم يُسمَّ مسؤول إخطار في مكتبك بعد.',
    m15pNoDeputy: 'لم يُسمَّ نائب لمدير الإخطار في مكتبك بعد.',
    m15pNoOfficerNext: 'سمِّه من زرّ «+ تسمية مسؤول أو نائب» أعلى الصفحة.',
    m15pNoOfficerNextReader: 'يسمّيه من يملك صلاحية إدارة هذه الصفحة في مكتبك.',
    m15pNewDesignation: '+ تسمية مسؤول أو نائب',
    m15pDesignationHeading: 'تسمية مسؤول أو نائب',
    m15pReplaceWarning:
      'في هذا المنصب شخص الآن. حين تحفظ تنتهي تسميته في تاريخ بدء الشخص الجديد، ويبقى في السجل.',
    m15pRole: 'المنصب',
    m15pPerson: 'الشخص',
    m15pPersonChoose: 'اختر شخصاً',
    m15pStartedOn: 'تاريخ البدء',
    m15pStartedSince: 'في المنصب منذ {التاريخ}',
    m15pNonObjectionOn: 'تاريخ عدم ممانعة البنك المركزي',
    m15pNonObjectionFile: 'ورقة عدم الممانعة',
    m15pNonObjectionFileHint:
      'ملف واحد: PDF أو صورة، حتى 2 ميغابايت. اختياري، ويمكن إضافته لاحقاً.',
    m15pUnitNotifiedOn: 'تاريخ إبلاغ الوحدة',
    m15pCbjNotifiedOn: 'تاريخ إبلاغ البنك المركزي',
    m15pLaterHint: 'اختياري الآن. ما لا تسجّله يظهر في القائمة على أنه ناقص.',
    m15pFactNonObjection: 'عدم ممانعة البنك المركزي: {التاريخ}',
    m15pFactUnit: 'أُبلِغت الوحدة: {التاريخ}',
    m15pFactCbj: 'أُبلِغ البنك المركزي: {التاريخ}',
    m15pMissingHeading: 'لم يُسجَّل بعد:',
    m15pMissingNonObjection: 'عدم ممانعة البنك المركزي على التعيين',
    m15pMissingUnit: 'تاريخ إبلاغ الوحدة بالتعيين',
    m15pMissingCbj: 'تاريخ إبلاغ البنك المركزي بالتعيين',
    m15pMissingEndNonObjection: 'عدم ممانعة البنك المركزي على إنهاء الخدمة',
    m15pMissingEndUnit: 'تاريخ إبلاغ الوحدة بإنهاء الخدمة',
    m15pMissingEndCbj: 'تاريخ إبلاغ البنك المركزي بإنهاء الخدمة',
    m15pCompleteFacts: 'أكمل البيانات',
    m15pCompleteFactsHeading: 'إكمال بيانات التسمية',
    m15pEndedOn: 'تاريخ انتهاء التسمية',
    m15pEndedOnHint:
      'اتركه فارغاً ما دام الشخص في منصبه. إذا سمّيت شخصاً آخر للمنصب نفسه انتهت هذه التسمية تلقائياً.',
    m15pEndNonObjectionOn: 'تاريخ عدم ممانعة البنك المركزي على إنهاء الخدمة',
    m15pEndUnitNotifiedOn: 'تاريخ إبلاغ الوحدة بإنهاء الخدمة',
    m15pEndCbjNotifiedOn: 'تاريخ إبلاغ البنك المركزي بإنهاء الخدمة',
    m15pHistoryHeading: 'من شغل المنصبين سابقاً',
    m15pHistoryPeriod: 'من {من} إلى {إلى}',
    m15pUnknownPerson: 'شخص لم يعد في المكتب',

    m15pNewAssessment: '+ تقرير تقييم مخاطر',
    m15pAssessmentHeading: 'تقرير تقييم مخاطر',
    m15pNextNever:
      'لم يُسجَّل أيّ تقرير تقييم مخاطر في مكتبك بعد، فلا موعد يُحسَب للتقرير القادم.',
    m15pNextNeverNext:
      'سجِّل آخر تقرير أعدّه المكتب من زرّ «+ تقرير تقييم مخاطر».',
    m15pNextDue: 'التقرير القادم مستحقّ في {التاريخ}.',
    m15pNextAlert:
      'التقرير القادم مستحقّ في {التاريخ} — بقي أقلّ من {الأيام} يوماً.',
    m15pNextOverdue:
      'التقرير القادم كان مستحقّاً في {التاريخ} ولم يُسجَّل بعد.',
    m15pNextRule: 'الموعد سنة بعد نهاية آخر فترة قُيِّمت.',
    m15pPeriod: 'الفترة: من {من} إلى {إلى}',
    m15pPeriodFrom: 'بداية الفترة',
    m15pPeriodTo: 'نهاية الفترة',
    m15pAssessmentFile: 'ملف التقرير',
    m15pAssessmentFileHint: 'ملف واحد: PDF أو صورة، حتى 2 ميغابايت.',
    m15pApprovedByName: 'من اعتمده',
    m15pApprovedOn: 'تاريخ الاعتماد',
    m15pApprovedLine: 'اعتمده {الاسم} في {التاريخ}',
    m15pSubmittedOn: 'تاريخ تقديمه إلى البنك المركزي',
    m15pSubmittedOnHint:
      'اختياري. إن لم يُقدَّم بعد فاتركه فارغاً وسجّله لاحقاً.',
    m15pSubmittedLine: 'قُدِّم إلى البنك المركزي في {التاريخ}',
    m15pNotSubmitted: 'لم يُقدَّم بعد',
    m15pRecordSubmission: 'سجّل تاريخ التقديم',
    m15pRecordSubmissionHeading: 'تاريخ تقديم التقرير',
    m15pSubmissionOnce: 'يُسجَّل تاريخ التقديم مرة واحدة ولا يُغيَّر بعدها.',
    m15pOpenAssessment: 'افتح التقرير',

    // ── /suspicion-reports ──────────────────────────────────────────────────────────────────
    m15pSrHeading: 'بلاغات الاشتباه',
    m15pSrIntro:
      'ما بلّغ به موظفو المكتب. هذه الصفحة لمدير الإخطار ونائبه وحدهما: لا يظهر شيء منها في ملف العميل ولا في أيّ صفحة أخرى، وكل فتح لبلاغ يُسجَّل هنا.',
    m15pSrRefusalAct: 'عرض بلاغات الاشتباه',
    m15pSrTabAwaiting: 'تنتظر قراراً',
    m15pSrTabDecided: 'قُرِّر فيها',
    m15pSrAwaitingEmpty: 'لا بلاغ ينتظر قراراً.',
    m15pSrAwaitingEmptyNext: 'حين يبلّغ موظف يظهر بلاغه هنا ويصلك تنبيه.',
    m15pSrDecidedEmpty: 'لم يُقرَّر في أيّ بلاغ بعد.',
    m15pSrDecidedEmptyNext: 'افتح بلاغاً من «تنتظر قراراً» وسجّل قرارك فيه.',
    m15pSrReportedBy: 'بلّغ به {الاسم} في {الوقت}',
    m15pSrAbout: 'عن:',
    m15pSrNoSubject: 'لم يُذكَر عميل ولا اسم',
    m15pSrOpen: 'افتح البلاغ',
    m15pSrDetailHeading: 'بلاغ اشتباه',
    m15pSrDescription: 'ما بلّغ به الموظف',
    m15pSrStateAwaiting: 'ينتظر قراراً',
    m15pSrStateFiled: 'حُفِظ',
    m15pSrStateToNotify: 'قُرِّر إخطار الوحدة',
    m15pSrStateNotified: 'أُخطِرت الوحدة',
    m15pSrDecisionHeading: 'القرار',
    m15pSrDecision: 'قرارك',
    m15pSrDecisionNotify: 'إخطار الوحدة',
    m15pSrDecisionFile: 'حفظ البلاغ',
    m15pSrReason: 'السبب',
    m15pSrReasonHint:
      'مطلوب عند الحفظ: عشرة أحرف على الأقل. اختياري عند إخطار الوحدة.',
    m15pSrDecide: 'سجّل القرار',
    m15pSrDecisionOnce: 'يُسجَّل القرار مرة واحدة ولا يُغيَّر بعدها.',
    m15pSrDecidedLine: 'قرّر {الاسم} في {الوقت}: {القرار}',
    m15pSrReasonLine: 'السبب: {السبب}',
    m15pSrNoticeHeading: 'إخطار الوحدة',
    m15pSrNoticeAt: 'متى أُخطِرت الوحدة',
    m15pSrNoticeBy: 'كيف أُخطِرت ومن أخطرها',
    m15pSrNoticeByHint: 'مثلاً: بالبريد المعتمد، سلّمه مدير الإخطار.',
    m15pSrNoticeFile: 'نسخة نموذج الوحدة بعد تعبئته',
    m15pSrNoticeFileHint: 'ملف واحد: PDF أو صورة، حتى 2 ميغابايت. اختياري.',
    m15pSrRecordNotice: 'سجّل الإخطار',
    m15pSrNoticeLine: 'أُخطِرت الوحدة في {الوقت} — {الكيفية}',
    m15pSrOpenForm: 'افتح نموذج الوحدة',
    m15pSrTrailHeading: 'سجلّ البلاغ',
    m15pSrEventReported: 'بُلِّغ به',
    m15pSrEventOpened: 'فُتِح',
    m15pSrEventDecided: 'سُجِّل القرار',
    m15pSrEventUnitNotified: 'سُجِّل إخطار الوحدة',
    m15pSrEventFormOpened: 'فُتِح نموذج الوحدة',
    m15pSrEventLine: '{الحدث} — {الاسم} — {الوقت}',

    // ── the report panel on /suspicion-reports ──────────────────────────────────────────────────────────────
    m15pRnOpen: '+ بلاغ اشتباه',
    m15pRnHeading: 'بلِّغ مدير الإخطار',
    m15pRnIntro:
      'إذا رأيت في عملك ما يدعو إلى الاشتباه فاكتبه هنا. يصل ما تكتبه إلى مدير الإخطار وحده، ولا يظهر في ملف العميل ولا لأيّ موظف آخر.',
    m15pRnNoTelling:
      'لا تخبر العميل ولا أيّ شخص آخر بأنك بلّغت أو بما كتبته هنا.',
    m15pRnCustomer: 'العميل (إن كان البلاغ عن عميل في ملفاتك)',
    m15pRnSubjectName: 'اسم الشخص أو الجهة (إن لم يكن عميلاً مسجّلاً)',
    m15pRnDescription: 'ما الذي رأيته؟',
    m15pRnDescriptionHint: 'اكتب ما حصل ومتى، بعشرة أحرف على الأقل.',
    m15pRnSend: 'أرسل إلى مدير الإخطار',
    m15pRnReceived: 'وصل بلاغك إلى مدير الإخطار.',
    m15pRnReceivedNext:
      'لا شيء آخر مطلوب منك الآن. لن يظهر البلاغ في صفحاتك، ولا تخبر به أحداً.',
    m15pRnAnother: 'بلاغ آخر',
  },
  EN: {
    navAmlProgram: 'Notification officer and risk assessment',
    navSuspicionReports: 'Suspicion reports',
    docCategoryAmlOfficerNonObjection:
      'Central Bank non-objection for the notification officer',
    docCategoryAmlRiskAssessment: 'Money-laundering risk assessment report',
    docCategorySuspicionUnitForm: 'Unit notification form',
    notifSuspicionReportNew: 'Reports awaiting the notification officer',
    homeActSuspicionReportNew: 'Read the report and decide',

    m15pLoadError: 'Could not load the data. Refresh the page and try again.',
    m15pActionError: 'Could not save. Try again.',
    m15pSaved: 'Saved.',
    m15pNotRecorded: 'Not recorded',
    m15pOpenPaper: 'Open the paper',

    m15pHeading: 'Notification officer and risk assessment',
    m15pIntro:
      'Who receives suspicion reports in your office and who deputises, and the yearly money-laundering and terrorism-financing risk assessment report. What is missing here is stated and stops no work.',
    m15pRefusalAct: 'view the notification officer and risk assessment',
    m15pTabOfficers: 'Notification officer and deputy',
    m15pTabAssessments: 'Yearly risk assessment',
    m15pTabFigures: 'Figures in the instructions',
    m15pFigIntro:
      'Figures stated by the anti-money-laundering instructions, each with its article and its text. Shown here to read; the office does not edit them.',
    m15pFigArticle: 'Source: {المادة}',
    m15pFigPublished: 'Published in the Official Gazette on: {التاريخ}',
    m15pFigNoValue: 'No figure',
    m15pFigEmpty: 'The instructions’ figures have not been entered yet.',
    m15pFigEmptyNext:
      'The platform operator enters them; they appear here once entered.',

    m15pRoleOfficer: 'Notification officer',
    m15pRoleDeputy: 'Deputy notification officer',
    m15pNoOfficer: 'No notification officer has been named in your office yet.',
    m15pNoDeputy:
      'No deputy notification officer has been named in your office yet.',
    m15pNoOfficerNext:
      'Name one with “+ Name an officer or deputy” at the top of the page.',
    m15pNoOfficerNextReader:
      'Whoever may manage this page in your office names one.',
    m15pNewDesignation: '+ Name an officer or deputy',
    m15pDesignationHeading: 'Name an officer or deputy',
    m15pReplaceWarning:
      'Somebody holds this post now. When you save, their appointment ends on the new person’s start date and stays in the history.',
    m15pRole: 'Post',
    m15pPerson: 'Person',
    m15pPersonChoose: 'Choose a person',
    m15pStartedOn: 'Start date',
    m15pStartedSince: 'In post since {التاريخ}',
    m15pNonObjectionOn: 'Date of the Central Bank’s non-objection',
    m15pNonObjectionFile: 'Non-objection paper',
    m15pNonObjectionFileHint:
      'One file: PDF or image, up to 2 MB. Optional, and can be added later.',
    m15pUnitNotifiedOn: 'Date the Unit was told',
    m15pCbjNotifiedOn: 'Date the Central Bank was told',
    m15pLaterHint: 'Optional now. What you leave out is listed as missing.',
    m15pFactNonObjection: 'Central Bank non-objection: {التاريخ}',
    m15pFactUnit: 'Unit told: {التاريخ}',
    m15pFactCbj: 'Central Bank told: {التاريخ}',
    m15pMissingHeading: 'Not recorded yet:',
    m15pMissingNonObjection:
      'The Central Bank’s non-objection to the appointment',
    m15pMissingUnit: 'The date the Unit was told of the appointment',
    m15pMissingCbj: 'The date the Central Bank was told of the appointment',
    m15pMissingEndNonObjection:
      'The Central Bank’s non-objection to ending the service',
    m15pMissingEndUnit: 'The date the Unit was told of the end of service',
    m15pMissingEndCbj:
      'The date the Central Bank was told of the end of service',
    m15pCompleteFacts: 'Complete the details',
    m15pCompleteFactsHeading: 'Complete the appointment’s details',
    m15pEndedOn: 'Date the appointment ended',
    m15pEndedOnHint:
      'Leave empty while the person is in post. Naming somebody else for the same post ends this appointment by itself.',
    m15pEndNonObjectionOn:
      'Date of the Central Bank’s non-objection to ending the service',
    m15pEndUnitNotifiedOn: 'Date the Unit was told of the end of service',
    m15pEndCbjNotifiedOn:
      'Date the Central Bank was told of the end of service',
    m15pHistoryHeading: 'Who held the two posts before',
    m15pHistoryPeriod: 'From {من} to {إلى}',
    m15pUnknownPerson: 'Somebody no longer in the office',

    m15pNewAssessment: '+ Risk assessment report',
    m15pAssessmentHeading: 'Risk assessment report',
    m15pNextNever:
      'No risk assessment report has been recorded in your office yet, so no date is computed for the next one.',
    m15pNextNeverNext:
      'Record the last report the office prepared with “+ Risk assessment report”.',
    m15pNextDue: 'The next report is due on {التاريخ}.',
    m15pNextAlert:
      'The next report is due on {التاريخ} — fewer than {الأيام} days are left.',
    m15pNextOverdue:
      'The next report was due on {التاريخ} and has not been recorded.',
    m15pNextRule:
      'The date is one year after the end of the last period assessed.',
    m15pPeriod: 'Period: {من} to {إلى}',
    m15pPeriodFrom: 'Period start',
    m15pPeriodTo: 'Period end',
    m15pAssessmentFile: 'Report file',
    m15pAssessmentFileHint: 'One file: PDF or image, up to 2 MB.',
    m15pApprovedByName: 'Approved by',
    m15pApprovedOn: 'Approval date',
    m15pApprovedLine: 'Approved by {الاسم} on {التاريخ}',
    m15pSubmittedOn: 'Date submitted to the Central Bank',
    m15pSubmittedOnHint:
      'Optional. If it has not been submitted yet, leave it empty and record it later.',
    m15pSubmittedLine: 'Submitted to the Central Bank on {التاريخ}',
    m15pNotSubmitted: 'Not submitted yet',
    m15pRecordSubmission: 'Record the submission date',
    m15pRecordSubmissionHeading: 'Submission date of the report',
    m15pSubmissionOnce:
      'The submission date is recorded once and not changed after.',
    m15pOpenAssessment: 'Open the report',

    m15pSrHeading: 'Suspicion reports',
    m15pSrIntro:
      'What the office’s employees reported. This page is for the notification officer and deputy alone: nothing of it appears on a customer’s file or on any other page, and every opening of a report is recorded here.',
    m15pSrRefusalAct: 'view suspicion reports',
    m15pSrTabAwaiting: 'Awaiting a decision',
    m15pSrTabDecided: 'Decided',
    m15pSrAwaitingEmpty: 'No report awaits a decision.',
    m15pSrAwaitingEmptyNext:
      'When an employee reports, the report appears here and you are notified.',
    m15pSrDecidedEmpty: 'No report has been decided yet.',
    m15pSrDecidedEmptyNext:
      'Open a report under “Awaiting a decision” and record your decision.',
    m15pSrReportedBy: 'Reported by {الاسم} at {الوقت}',
    m15pSrAbout: 'About:',
    m15pSrNoSubject: 'No customer and no name given',
    m15pSrOpen: 'Open the report',
    m15pSrDetailHeading: 'Suspicion report',
    m15pSrDescription: 'What the employee reported',
    m15pSrStateAwaiting: 'Awaiting a decision',
    m15pSrStateFiled: 'Filed',
    m15pSrStateToNotify: 'Decided: notify the Unit',
    m15pSrStateNotified: 'Unit notified',
    m15pSrDecisionHeading: 'Decision',
    m15pSrDecision: 'Your decision',
    m15pSrDecisionNotify: 'Notify the Unit',
    m15pSrDecisionFile: 'File the report',
    m15pSrReason: 'Reason',
    m15pSrReasonHint:
      'Required when filing: at least ten characters. Optional when notifying the Unit.',
    m15pSrDecide: 'Record the decision',
    m15pSrDecisionOnce: 'The decision is recorded once and not changed after.',
    m15pSrDecidedLine: '{الاسم} decided at {الوقت}: {القرار}',
    m15pSrReasonLine: 'Reason: {السبب}',
    m15pSrNoticeHeading: 'Notice to the Unit',
    m15pSrNoticeAt: 'When the Unit was notified',
    m15pSrNoticeBy: 'How it was notified and by whom',
    m15pSrNoticeByHint:
      'For example: by the approved mail, handed in by the notification officer.',
    m15pSrNoticeFile: 'The Unit’s form, filled in',
    m15pSrNoticeFileHint: 'One file: PDF or image, up to 2 MB. Optional.',
    m15pSrRecordNotice: 'Record the notice',
    m15pSrNoticeLine: 'Unit notified at {الوقت} — {الكيفية}',
    m15pSrOpenForm: 'Open the Unit’s form',
    m15pSrTrailHeading: 'The report’s own record',
    m15pSrEventReported: 'Reported',
    m15pSrEventOpened: 'Opened',
    m15pSrEventDecided: 'Decision recorded',
    m15pSrEventUnitNotified: 'Unit notice recorded',
    m15pSrEventFormOpened: 'Unit form opened',
    m15pSrEventLine: '{الحدث} — {الاسم} — {الوقت}',

    m15pRnOpen: '+ Suspicion report',
    m15pRnHeading: 'Report to the notification officer',
    m15pRnIntro:
      'If something in your work gives grounds for suspicion, write it here. What you write reaches the notification officer alone, and appears neither on the customer’s file nor to any other employee.',
    m15pRnNoTelling:
      'Do not tell the customer or anybody else that you reported, or what you wrote here.',
    m15pRnCustomer:
      'Customer (if the report is about a customer in your files)',
    m15pRnSubjectName:
      'Name of the person or body (if not a registered customer)',
    m15pRnDescription: 'What did you see?',
    m15pRnDescriptionHint:
      'Write what happened and when, in at least ten characters.',
    m15pRnSend: 'Send to the notification officer',
    m15pRnReceived: 'Your report reached the notification officer.',
    m15pRnReceivedNext:
      'Nothing more is needed from you now. The report will not appear on your pages; tell nobody about it.',
    m15pRnAnother: 'Another report',
  },
} as const;
