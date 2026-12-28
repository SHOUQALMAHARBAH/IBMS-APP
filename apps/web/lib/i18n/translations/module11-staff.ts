// MODULE 11 — what was left from module 16.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٦٩, except
// what a comment names as quoted.
export const MODULE11_STAFF = {
  AR: {
    // ── a customer's number, and two customers of one name ──
    m11sCustomerNumber: 'رقم العميل',
    m11sCustomerNumbered: 'العميل رقم {الرقم}',
    m11sBornIn: 'مواليد {السنة}',
    m11sCustomersSearchHint: 'الاسم أو رقم العميل',

    // ── the employee's file: emptying the title, a paper that came late ──
    m11sTitleEmpty: 'بلا مسمّى',
    m11sPaperAdd: 'أضف ورقة',
    m11sPaperAddHeading: 'إضافة ورقة إلى بند مسجَّل',
    m11sPaperAddWhat:
      'تُضاف الورقة إلى «{البند}» مع اسمك وتاريخ اليوم. الأوراق المحفوظة قبلها تبقى كما هي.',
    m11sPaperWhich: 'أي ورقة؟',
    m11sPaperChooseWhich: 'اختر الورقة',
    m11sPaperFile: 'ملف الورقة',
    m11sPaperSave: 'أضف الورقة',
    m11sPaperAdded: 'أُضيفت الورقة إلى البند.',
    m11sPaperAddedLine: '{الورقة}: أضافها {الاسم} في {التاريخ}',
    m11sPaperNumbered: '{الورقة} {الرقم}',
    m11sExamPaper: 'ورقة الامتحان',
    m11sDecNoPaper:
      'حُفظ هذا الإقرار بلا ورقة، ولا يُعدَّل بعد حفظه. إن وصلت ورقته فسجّل إقراراً جديداً للسنة نفسها ومعه الورقة.',
    drStaffEntryChangedSinceOpened:
      'تغيّر هذا البند قبل لحظات. حدّث الصفحة، ثم أضف الورقة.',
    drDeclarationSavedWithoutPaper:
      'حُفظ هذا الإقرار بلا ورقة، ولا يُعدَّل بعد حفظه. سجّل إقراراً جديداً للسنة نفسها ومعه الورقة.',

    // ── the durations screen ──
    slaProcErasureWindow: 'مهلة التراجع بين اعتماد محو عميل وتنفيذه',
    slaProcUnattachedPaper: 'حذف ورقة وساطة مشتركة لم تُربط باتفاقية',
    slaProcDeletionNoticeLead:
      'التنبيه قبل حذف الأوراق غير المرتبطة والصفوف المرفوضة',
    slaProcReplacedReport: 'حذف التقرير الطبي بعد استبداله',
    slaProcRefusedImportRow: 'حذف صفّ مرفوض من ملف الاستيراد لم يُصحَّح',
    slaProcStaffExpiryAlert: 'التنبيه قبل انتهاء اعتماد موظف أو شهادته',
    m11sDurationFloor: 'الحدّ الأدنى {الأيام}',
    drDurationBelowFloor:
      'هذه المدة يمكن إطالتها ولا يمكن تقصيرها عن حدّها الأدنى. الحدّ الأدنى بالأيام: {days}، وتدخل فيها أيام العطل.',

    // ── leaving: the four kinds that need a permission of their own ──
    m11sLvCodedKind: 'تُسلَّم إلى زميل يحمل صلاحيتها، تختاره أدناه.',
    m11sLvToKind: 'يستلم {النوع}',
    m11sLvToKindRequired: 'اختر الزميل الذي يستلم هذا النوع.',
    m11sLvRequestClock: 'مهلة كل طلب تبقى كما هي، ولا تبدأ من جديد.',
    m11sLvNobodyHoldsIt:
      'لا زميل آخر في المكتب يحمل صلاحية هذا النوع، فيبقى باسمه ويُسلَّم الباقي. أعطِ الصلاحية لزميل من صفحة الأدوار، ثم عد إلى هنا.',
    m11sLvOnlyThePersonReviewed:
      'من يحمل صلاحية المراجعة هو نفسه من تُراجَع صلاحياته، ولا أحد يراجع نفسه. تبقى باسمه حتى يحملها زميل آخر.',
    m11sLvBlockedFile: 'ملفّ محجوب',
    m11sLvNothingToMove: 'لا شيء يمكن تسليمه الآن',
    m11sLvSomeStay: 'ما بقي باسمه مذكور هنا مع السبب.',
    drLeavingKindRecipientMissing:
      'بعض الأعمال تحتاج صلاحية خاصة. اختر لكل نوع منها الزميل الذي يستلمه. إن لم يظهر لك النوع فحدّث الصفحة.',
    drLeavingRecipientLacksCode:
      'الزميل الذي اخترته لأحد الأنواع لم يعد يحمل صلاحيته. حدّث الصفحة واختر غيره.',
  },
  EN: {
    m11sCustomerNumber: 'Customer number',
    m11sCustomerNumbered: 'Customer no. {الرقم}',
    m11sBornIn: 'Born {السنة}',
    m11sCustomersSearchHint: 'Name or customer number',

    m11sTitleEmpty: 'No title',
    m11sPaperAdd: 'Add a paper',
    m11sPaperAddHeading: 'Add a paper to a recorded entry',
    m11sPaperAddWhat:
      'The paper is added to “{البند}” with your name and today’s date. The papers already saved stay as they are.',
    m11sPaperWhich: 'Which paper?',
    m11sPaperChooseWhich: 'Choose the paper',
    m11sPaperFile: 'The paper’s file',
    m11sPaperSave: 'Add the paper',
    m11sPaperAdded: 'The paper was added to the entry.',
    m11sPaperAddedLine: '{الورقة}: added by {الاسم} on {التاريخ}',
    m11sPaperNumbered: '{الورقة} {الرقم}',
    m11sExamPaper: 'The exam’s paper',
    m11sDecNoPaper:
      'This declaration was saved without a paper and does not change once saved. If its paper arrives, record a new declaration for the same year with the paper.',
    drStaffEntryChangedSinceOpened:
      'This entry changed a moment ago. Reload the page, then add the paper.',
    drDeclarationSavedWithoutPaper:
      'This declaration was saved without a paper and does not change once saved. Record a new one for the same year with its paper.',

    slaProcErasureWindow:
      "Time to change one's mind between approving a customer's erasure and running it",
    slaProcUnattachedPaper:
      'Deleting a co-brokerage paper attached to no agreement',
    slaProcDeletionNoticeLead:
      'Notice before unattached papers and refused rows are deleted',
    slaProcReplacedReport: 'Deleting a medical report after it was replaced',
    slaProcRefusedImportRow: 'Deleting a refused import row nobody corrected',
    slaProcStaffExpiryAlert:
      "Alert before an employee's approval or certificate ends",
    m11sDurationFloor: 'Minimum {الأيام}',
    drDurationBelowFloor:
      'This wait may be made longer, not shorter than its minimum. The minimum in days: {days}, holidays included.',

    m11sLvCodedKind:
      'Goes to a colleague who holds its permission; choose them below.',
    m11sLvToKind: 'Receives {النوع}',
    m11sLvToKindRequired: 'Choose the colleague who receives this kind.',
    m11sLvRequestClock:
      'Each request keeps its own deadline; it does not start again.',
    m11sLvNobodyHoldsIt:
      'No other colleague holds the permission for this kind, so it stays in their name and the rest goes. Give a colleague the permission on the roles page, then come back here.',
    m11sLvOnlyThePersonReviewed:
      'The only colleague who may review is the person being reviewed, and nobody reviews themselves. It stays in their name until another colleague holds the permission.',
    m11sLvBlockedFile: 'A blocked file',
    m11sLvNothingToMove: 'Nothing can be handed over now',
    m11sLvSomeStay:
      'What is still in their name is listed here with the reason.',
    drLeavingKindRecipientMissing:
      'Some of this work needs a permission of its own. Choose a colleague for each of those kinds. If a kind is not shown, reload the page.',
    drLeavingRecipientLacksCode:
      'The colleague chosen for one kind no longer holds its permission. Reload the page and choose another.',
  },
} as const;
