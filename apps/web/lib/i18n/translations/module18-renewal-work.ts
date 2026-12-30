// MODULE 18 — THE RENEWAL OF POLICIES: the work list, the rate and the office’s window.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٧١.
// ⛔ None of them quotes a legal text: a rule of the law is named by its article.
// ⛔ «تجديد» here is the renewal of a CUSTOMER'S POLICY, never of the office's own licence.
//
// ⚠️ A COUNT STANDS AFTER A COLON («عدد …: {العدد}») wherever a sentence would otherwise have to
// agree with it: Arabic has six forms for a counted noun, and a sentence written for three days
// is wrong for one, for two and for eleven.
export const MODULE18_RENEWAL_WORK = {
  AR: {
    // ── the work list (`/renewal-cases`) ──
    m18wListIntro:
      'كل وثيقة دخلت مدّة المكتب قبل انتهائها، الأقرب انتهاءً أولاً، ومع كل واحدة خطوتها التالية. تُفتح حالة التجديد تلقائياً، وتنتهي بتسجيل نتيجتها من سجلّها.',
    m18wStageOpen: 'مفتوحة',
    m18wStageEnded: 'منتهية',
    m18wStripLabel: 'تجديدات الوثائق',
    m18wColCustomer: 'العميل',
    m18wColPolicy: 'رقم الوثيقة',
    m18wColLine: 'فرع التأمين',
    m18wColInsurer: 'شركة التأمين',
    m18wColEnds: 'تاريخ الانتهاء',
    m18wColWorkingDays: 'أيام العمل الباقية',
    m18wColResponsible: 'الموظف المسؤول',
    m18wColNextStep: 'الخطوة التالية',
    m18wColOutcome: 'النتيجة',
    m18wColOutcomeDate: 'تاريخ النتيجة',
    m18wColNewPolicy: 'الوثيقة الجديدة',
    m18wColAction: 'الإجراء',
    m18wNoPolicyNumber: 'بلا رقم',
    m18wNoResponsible: 'لا موظف مسؤول مسجَّل',
    m18wNoEndDate: 'بلا تاريخ انتهاء',
    m18wEndPassed: 'انقضى تاريخ انتهائها',
    m18wEndsToday: 'تنتهي اليوم',
    m18wNoWorkingDayLeft: 'لم يبقَ يوم عمل قبل انتهائها',
    m18wNotRecorded: 'غير مسجَّل',
    m18wNoNewPolicy: 'لم تصدر وثيقة جديدة',
    m18wOpenRecord: 'افتح سجلّ التجديد',
    m18wRowActAria: '{الخطوة}، تجديد وثيقة {العميل}',
    m18wOrderLegend: 'الأقرب انتهاءً أولاً، وأيام العمل بحسب تقويم المكتب.',
    m18wEmptyOpenManager:
      'لا تجديد مفتوح الآن. شغّل فحص التجديد من الزر أعلى الصفحة ليفتح حالة لكل وثيقة دخلت مدّتها.',
    m18wEmptyOpen:
      'لا تجديد مفتوح الآن. تُفتح الحالة تلقائياً كل ليلة حين تدخل الوثيقة مدّة المكتب قبل انتهائها، فعُد إلى هذه القائمة غداً.',
    m18wEmptyEnded:
      'لم ينتهِ أي تجديد بعد. يظهر التجديد هنا بعد تسجيل نتيجته، وتُسجَّل النتيجة من سجلّ التجديد في قائمة «مفتوحة».',
    m18wEmptyNarrowed:
      'لا تجديد يطابق ما قُصرت عليه القائمة. اضغط «اعرض القائمة كلها» لترى كل التجديدات.',
    m18wNarrowedTo:
      'القائمة مقصورة على: {القيود}. عدد التجديدات المطابقة: {العدد}.',
    m18wNarrowYear: 'ما انتهى في سنة {السنة}',
    m18wNarrowOutcome: 'النتيجة «{النتيجة}»',
    m18wNarrowInsurer: 'شركة التأمين «{الاسم}»',
    m18wNarrowInsurerUnnamed: 'شركة تأمين واحدة',
    m18wNarrowLine: 'فرع التأمين «{الاسم}»',
    m18wNarrowLineUnnamed: 'فرع تأمين واحد',
    m18wNarrowResponsible: 'الموظف المسؤول «{الاسم}»',
    m18wNarrowResponsibleUnnamed: 'موظف مسؤول واحد',
    m18wNarrowCustomer: 'العميل «{الاسم}»',
    m18wNarrowCustomerUnnamed: 'عميل واحد',
    m18wClearNarrowing: 'اعرض القائمة كلها',
    m18wWithoutEndDate:
      'وثائق سارية بلا تاريخ انتهاء: {العدد}. لا موعد تجديد لها، ولا تُفتح لها حالة حتى يُسجَّل تاريخ انتهائها.',
    m18wWithoutEndDateOpen: 'افتح هذه الوثائق',
    m18wHeldHeading: 'وثائق لدى وسيط آخر',
    m18wHeldNotice:
      'هذه وثائق يحملها عملاء المكتب عبر وسيط آخر. تواريخ انتهائها مواعيد يعمل المكتب نحوها فقط: لا تُعدَّل من هنا، ولا تدخل في أي رقم من أرقام المكتب ولا في نسبة التجديد.',
    m18wHeldNoLine: 'فرع غير مسجَّل',
    m18wHeldEnds: 'تنتهي في {التاريخ} · بقي {الأيام} من أيام العمل',
    m18wHeldEndsToday: 'تنتهي اليوم، في {التاريخ}',
    m18wHeldEndsNoWorkingDay:
      'تنتهي في {التاريخ} · لم يبقَ يوم عمل قبل انتهائها',
    m18wHeldOpenCustomer: 'افتح وثائق العميل في انتقال العملاء',
    m18wSweepDone:
      'انتهى الفحص. الوثائق المفحوصة: {المفحوصة} · حالات فُتحت: {المفتوحة} · وثائق لها حالة مفتوحة من قبل: {المتروكة} · تعذّر فتحها: {الفاشلة}.',
    m18wSweepAttached: 'حالات قديمة أُعطيت فرصة تجديدها: {العدد}.',
    m18wSweepSettled:
      'حالات أُغلقت «جُدّدت» لأن وثيقتها الجديدة صدرت: {العدد}.',
    m18wListRefusalAct: 'عرض قائمة تجديد الوثائق',
    m18wListLoadError: 'تعذّر تحميل قائمة التجديد. حاول مرة أخرى.',
    m18wSweepError: 'تعذّر تشغيل فحص التجديد. حاول مرة أخرى.',

    // ── the rate (`/renewal-rate`) ──
    m18wRateIntro:
      'نسبة ما جُدّد من وثائق العملاء في السنة المختارة: للمكتب كله، ثم بحسب فرع التأمين أو شركة التأمين أو الموظف المسؤول. كل رقم يفتح التجديدات التي يعدّها.',
    m18wRateYearLabel: 'السنة',
    m18wRateHeadline: 'نسبة التجديد',
    m18wRateNone: 'لا نسبة بعد',
    m18wRateNoneWhy:
      'لم ينتهِ في هذه السنة تجديد سُجّلت نتيجته، فلا نسبة تُحسب.',
    m18wRateHow:
      'تُحسب النسبة هكذا: ما جُدّد، مع الشركة نفسها أو مع شركة أخرى، مقسوماً على كل ما انتهى بنتيجة مسجَّلة. ما انتهى بلا نتيجة مسجَّلة يظهر إلى جانبها ولا يدخل فيها، والوثائق لدى وسيط آخر ليست فيها.',
    // The rate counts the renewals of customers whose file is blocked today, so a year's rate
    // does not move when a file is blocked; the list a figure opens hides them.
    m18wRateNotListed:
      'منها {العدد} لعملاء ملفاتهم محجوبة، فلا تظهر في القائمة.',
    m18wRateNotListedWhole:
      'من تجديدات هذه السنة {العدد} لعملاء ملفاتهم محجوبة: تدخل في الأرقام، ولا تظهر في القائمة التي يفتحها الرقم.',
    m18wRateOpenAria: '{النتيجة}: {العدد}. افتح هذه التجديدات',
    m18wRateOpenGroupAria:
      '{المجموعة} · {النتيجة}: {العدد}. افتح هذه التجديدات',
    m18wRateTabsLabel: 'طريقة عرض نسبة التجديد',
    m18wRateByLine: 'بحسب فرع التأمين',
    m18wRateByInsurer: 'بحسب شركة التأمين',
    m18wRateByEmployee: 'بحسب الموظف المسؤول',
    m18wRateNoEmployee: 'بلا موظف مسؤول',
    m18wRateNoLine: 'وثائق بلا فرع من قائمة الفروع',
    m18wRateGroupNone: 'لا نسبة',
    m18wRateEmpty: 'لم ينتهِ أي تجديد في سنة {السنة}.',
    m18wRateEmptyNext:
      'يظهر التجديد هنا حين تُسجَّل نتيجته من سجلّه. اختر سنة أخرى، أو افتح قائمة التجديد لترى المفتوح منها.',
    m18wRateEmptyNextReader:
      'يظهر التجديد هنا حين تُسجَّل نتيجته من سجلّه. اختر سنة أخرى من القائمة أعلاه.',
    m18wRateOpenList: 'افتح قائمة التجديد',
    m18wRateReadOnly:
      'الأرقام هنا للقراءة: فتح التجديدات التي يعدّها كل رقم يحتاج إلى صلاحية «{الصلاحية}»، اطلبها ممن يدير الصلاحيات في مكتبك.',
    m18wRateRefusalAct: 'قراءة نسبة تجديد الوثائق',
    m18wRateLoadError: 'تعذّر تحميل نسبة التجديد. حاول مرة أخرى.',
    m18wRetry: 'حاول مرة أخرى',

    // ── the office's window (`/settings/renewal`) ──
    m18wWinIntro:
      'قبل كم يوماً من انتهاء الوثيقة يبدأ المكتب العمل على تجديدها. للمكتب مدّة واحدة لكل الفروع، ولفرع تأمين بعينه أن تكون له مدّته.',
    m18wWinOfficeHeading: 'مدّة المكتب لكل الفروع',
    m18wWinOfficeDays: 'عدد الأيام قبل انتهاء الوثيقة: {الأيام}.',
    m18wWinOfficeNone:
      'ليس للمكتب مدّة مسجَّلة في جدول المدد، فلا تُفتح أي حالة تجديد حتى تُسجَّل.',
    m18wWinOfficeWhere: 'تُعدَّل مدّة المكتب من جدول المدد.',
    m18wWinOpenDurations: 'افتح جدول المدد',
    m18wWinLawNote:
      'ما يُحدَّد هنا لا يغيّر مواعيد القانون: موعد إبلاغ العميل وموعد إشعار شركة التأمين يُحسبان من تاريخ انتهاء الوثيقة كما هما.',
    m18wWinLinesHeading: 'فروع لها مدّتها',
    m18wWinColDays: 'الأيام قبل الانتهاء',
    m18wWinColSetBy: 'من حدّدها ومتى',
    m18wWinSetBy: '{الاسم} · {الوقت}',
    m18wWinEdit: 'عدّل',
    m18wWinEditAria: 'عدّل مدّة فرع {الفرع}',
    m18wWinRemove: 'أزل',
    m18wWinRemoveHeading: 'إزالة مدّة الفرع',
    m18wWinRemoveBody: 'يعود فرع «{الفرع}» إلى مدّة المكتب لكل الفروع.',
    m18wWinNew: '+ مدّة لفرع تأمين',
    m18wWinEditHeading: 'تعديل مدّة الفرع',
    m18wWinDaysLabel: 'عدد الأيام قبل انتهاء الوثيقة',
    m18wWinDaysHint: 'من 1 إلى 365.',
    m18wWinChooseLine: 'اختر فرع التأمين',
    m18wWinAllLinesSet: 'لكل فرع من فروع المكتب مدّته الخاصة، فلا فرع يُضاف.',
    m18wWinNotSetBy: 'غير مسجَّل',
    m18wWinLinesEmpty: 'لا فرع له مدّة خاصة: كل الفروع تتبع مدّة المكتب.',
    m18wWinLinesEmptyNext:
      'إن احتاج فرع وقتاً أطول أو أقصر، أضف مدّته من «+ مدّة لفرع تأمين».',
    m18wWinLinesEmptyReader:
      'تحديد مدّة لفرع بعينه يحتاج إلى صلاحية «{الصلاحية}».',
    m18wWinSaved: 'حُفظت مدّة الفرع.',
    m18wWinRemoved: 'أزيلت مدّة الفرع، وعاد إلى مدّة المكتب.',
    m18wWinRefusalAct: 'عرض موعد بدء تجديد الوثائق',
    m18wWinLoadError: 'تعذّر تحميل موعد بدء التجديد. حاول مرة أخرى.',
    m18wWinActionError: 'تعذّر حفظ المدّة. حاول مرة أخرى.',

    // ── the insurers' violations tab (`/regulator-returns`) ──
    m18wViolHeading: 'من التجديدات',
    m18wViolIntro:
      'إشعارات تجديد وصلت متأخرة أو لم تصل، ولم تُسجَّل عنها مخالفة بعد. لا يُسجَّل شيء منها تلقائياً: المخالفة يسجّلها من علم بها.',
    m18wViolPolicy: 'رقم الوثيقة',
    m18wViolLate: 'وصل الإشعار متأخراً. أيام التأخير: {الأيام}.',
    m18wViolLateNoFigure: 'وصل الإشعار متأخراً.',
    m18wViolNever: 'لم يصل الإشعار.',
    m18wViolRecord: 'سجّل مخالفة',
    m18wViolOnePolicy: 'يُعرَض هنا ما يخصّ وثيقة واحدة فقط.',
    m18wViolOnePolicyNone:
      'لا مخالفة مسجَّلة عن إشعار تجديد هذه الوثيقة، ولا تأخّر فيه ينتظر التسجيل.',
    m18wViolShowAll: 'اعرض الكل',
    m18wViolRecordAria: 'سجّل مخالفة على {الشركة} عن الوثيقة {الرقم}',
    m18wViolKindNoNotice: 'إشعار تجديد لم يصل',
    m18wViolFromRenewal:
      'هذه المخالفة عن إشعار تجديد وثيقة واحدة: الشركة والوثيقة وتاريخاها مأخوذة من سجلّ التجديد.',

    // ── a policy held through another broker, in an office with no window (`/broker-moves`) ──
    m18wHeldIntroNoWindow:
      'وثيقةٌ ساريةٌ عند وسيطٍ آخر لا تُمَسّ: تُسجَّل هنا مع تاريخ انتهائها فقط، ولا تدخل في أقساط المكتب ولا عمولاته ولا أرقامه. لم يحدّد المكتب بعد متى يبدأ العمل على التجديد، فلا تُفتح فرصة تجديد حتى يحدّده.',
    m18wHeldRenewalNoWindow:
      'لم يحدّد المكتب متى يبدأ العمل على التجديد، فلا تُفتح فرصة التجديد حتى يحدّده.',

    // ── art. 15/د — the group medical exemption whose years are used up ──
    m18wA15dYearsUsedUp:
      'إعفاء تجديد التأمين الطبي الجماعي غير معروض: جُدّدت هذه الوثيقة به عدد السنوات المتتالية التي تسمح بها المادة 15/د، بحسب سجلّات التجديد في المكتب.',
  },
  EN: {
    m18wListIntro:
      'Every policy that has entered the office’s window before its end, nearest end first, each with its next step. A renewal case opens by itself and ends when its outcome is recorded on its record.',
    m18wStageOpen: 'Open',
    m18wStageEnded: 'Ended',
    m18wStripLabel: 'Policy renewals',
    m18wColCustomer: 'Customer',
    m18wColPolicy: 'Policy number',
    m18wColLine: 'Insurance line',
    m18wColInsurer: 'Insurer',
    m18wColEnds: 'End date',
    m18wColWorkingDays: 'Working days left',
    m18wColResponsible: 'Responsible employee',
    m18wColNextStep: 'Next step',
    m18wColOutcome: 'Outcome',
    m18wColOutcomeDate: 'Outcome date',
    m18wColNewPolicy: 'New policy',
    m18wColAction: 'Action',
    m18wNoPolicyNumber: 'No number',
    m18wNoResponsible: 'No responsible employee recorded',
    m18wNoEndDate: 'No end date',
    m18wEndPassed: 'Its end date has passed',
    m18wEndsToday: 'Ends today',
    m18wNoWorkingDayLeft: 'No working day left before it ends',
    m18wNotRecorded: 'Not recorded',
    m18wNoNewPolicy: 'No new policy was issued',
    m18wOpenRecord: 'Open the renewal record',
    m18wRowActAria: '{الخطوة}, renewal of the policy of {العميل}',
    m18wOrderLegend:
      'Nearest end first; working days are counted on the office’s calendar.',
    m18wEmptyOpenManager:
      'No renewal is open now. Run the renewal sweep from the button at the top of the page to open a case for every policy inside its window.',
    m18wEmptyOpen:
      'No renewal is open now. A case opens by itself every night when a policy enters the office’s window before its end, so come back to this list tomorrow.',
    m18wEmptyEnded:
      'No renewal has ended yet. A renewal appears here once its outcome is recorded, and the outcome is recorded from the renewal’s record in the “Open” list.',
    m18wEmptyNarrowed:
      'No renewal matches what the list is narrowed to. Press “Show the whole list” to see every renewal.',
    m18wNarrowedTo:
      'The list is narrowed to: {القيود}. Matching renewals: {العدد}.',
    m18wNarrowYear: 'what ended in {السنة}',
    m18wNarrowOutcome: 'the outcome “{النتيجة}”',
    m18wNarrowInsurer: 'the insurer “{الاسم}”',
    m18wNarrowInsurerUnnamed: 'one insurer',
    m18wNarrowLine: 'the insurance line “{الاسم}”',
    m18wNarrowLineUnnamed: 'one insurance line',
    m18wNarrowResponsible: 'the responsible employee “{الاسم}”',
    m18wNarrowResponsibleUnnamed: 'one responsible employee',
    m18wNarrowCustomer: 'the customer “{الاسم}”',
    m18wNarrowCustomerUnnamed: 'one customer',
    m18wClearNarrowing: 'Show the whole list',
    m18wWithoutEndDate:
      'Policies in force with no end date: {العدد}. They have no renewal date, and no case opens for them until their end date is recorded.',
    m18wWithoutEndDateOpen: 'Open these policies',
    m18wHeldHeading: 'Policies with another broker',
    m18wHeldNotice:
      'These are policies the office’s customers hold through another broker. Their end dates are only dates the office works towards: they are not edited here, and they are in none of the office’s figures nor in the renewal rate.',
    m18wHeldNoLine: 'Line not recorded',
    m18wHeldEnds: 'Ends on {التاريخ} · {الأيام} working days left',
    m18wHeldEndsToday: 'Ends today, {التاريخ}',
    m18wHeldEndsNoWorkingDay:
      'Ends on {التاريخ} · no working day left before it ends',
    m18wHeldOpenCustomer: 'Open the customer’s policies in broker moves',
    m18wSweepDone:
      'The sweep is done. Policies scanned: {المفحوصة} · cases opened: {المفتوحة} · policies that already had an open case: {المتروكة} · could not be opened: {الفاشلة}.',
    m18wSweepAttached: 'Older cases given their renewal opportunity: {العدد}.',
    m18wSweepSettled:
      'Cases closed as renewed because their new policy was issued: {العدد}.',
    m18wListRefusalAct: 'view the policy renewal list',
    m18wListLoadError: 'Could not load the renewal list. Try again.',
    m18wSweepError: 'Could not run the renewal sweep. Try again.',

    m18wRateIntro:
      'How much of the customers’ policies was renewed in the chosen year: for the whole office, then by insurance line, insurer or responsible employee. Every figure opens the renewals it counts.',
    m18wRateYearLabel: 'Year',
    m18wRateHeadline: 'Renewal rate',
    m18wRateNone: 'No rate yet',
    m18wRateNoneWhy:
      'No renewal whose outcome was recorded ended in this year, so there is no rate to count.',
    m18wRateHow:
      'The rate is counted like this: what was renewed, with the same insurer or with another, over everything that ended with a recorded outcome. What ended with no recorded outcome is shown beside it and is not in the rate, and policies with another broker are not in it.',
    m18wRateNotListed:
      'Of these, {العدد} belong to customers whose files are blocked, so they do not appear in the list.',
    m18wRateNotListedWhole:
      'Of this year’s renewals, {العدد} belong to customers whose files are blocked: they are in the figures, and not in the list a figure opens.',
    m18wRateOpenAria: '{النتيجة}: {العدد}. Open these renewals',
    m18wRateOpenGroupAria:
      '{المجموعة} · {النتيجة}: {العدد}. Open these renewals',
    m18wRateTabsLabel: 'How the renewal rate is shown',
    m18wRateByLine: 'By insurance line',
    m18wRateByInsurer: 'By insurer',
    m18wRateByEmployee: 'By responsible employee',
    m18wRateNoEmployee: 'No responsible employee',
    m18wRateNoLine: 'Policies with no line from the list of lines',
    m18wRateGroupNone: 'No rate',
    m18wRateEmpty: 'No renewal ended in {السنة}.',
    m18wRateEmptyNext:
      'A renewal appears here once its outcome is recorded on its record. Choose another year, or open the renewal list to see the open ones.',
    m18wRateEmptyNextReader:
      'A renewal appears here once its outcome is recorded on its record. Choose another year from the list above.',
    m18wRateOpenList: 'Open the renewal list',
    m18wRateReadOnly:
      'The figures here are for reading: opening the renewals each figure counts needs the permission “{الصلاحية}”; ask whoever manages permissions in your office.',
    m18wRateRefusalAct: 'read the policy renewal rate',
    m18wRateLoadError: 'Could not load the renewal rate. Try again.',
    m18wRetry: 'Try again',

    m18wWinIntro:
      'How many days before a policy ends the office starts working on its renewal. The office has one period for every line, and one insurance line may have its own.',
    m18wWinOfficeHeading: 'The office’s period for every line',
    m18wWinOfficeDays: 'Days before the policy ends: {الأيام}.',
    m18wWinOfficeNone:
      'The office has no period recorded in the durations table, so no renewal case opens until one is recorded.',
    m18wWinOfficeWhere:
      'The office’s period is changed in the durations table.',
    m18wWinOpenDurations: 'Open the durations table',
    m18wWinLawNote:
      'Nothing set here moves the law’s own dates: the day for telling the customer and the day for the insurer’s notice are counted from the policy’s end date as they are.',
    m18wWinLinesHeading: 'Lines with their own period',
    m18wWinColDays: 'Days before the end',
    m18wWinColSetBy: 'Who set it and when',
    m18wWinSetBy: '{الاسم} · {الوقت}',
    m18wWinEdit: 'Edit',
    m18wWinEditAria: 'Edit the period of the line {الفرع}',
    m18wWinRemove: 'Remove',
    m18wWinRemoveHeading: 'Remove the line’s period',
    m18wWinRemoveBody:
      'The line “{الفرع}” goes back to the office’s period for every line.',
    m18wWinNew: '+ Period for an insurance line',
    m18wWinEditHeading: 'Edit the line’s period',
    m18wWinDaysLabel: 'Days before the policy ends',
    m18wWinDaysHint: 'From 1 to 365.',
    m18wWinChooseLine: 'Choose the insurance line',
    m18wWinAllLinesSet:
      'Every line of the office has its own period, so there is no line to add.',
    m18wWinNotSetBy: 'Not recorded',
    m18wWinLinesEmpty:
      'No line has its own period: every line follows the office’s period.',
    m18wWinLinesEmptyNext:
      'If a line needs more or less time, add its period from “+ Period for an insurance line”.',
    m18wWinLinesEmptyReader:
      'Setting a period for one line needs the permission “{الصلاحية}”.',
    m18wWinSaved: 'The line’s period was saved.',
    m18wWinRemoved:
      'The line’s period was removed, and it follows the office’s period again.',
    m18wWinRefusalAct: 'view when policy renewal starts',
    m18wWinLoadError: 'Could not load when renewal starts. Try again.',
    m18wWinActionError: 'Could not save the period. Try again.',

    m18wViolHeading: 'From renewals',
    m18wViolIntro:
      'Renewal notices that arrived late or never came, with no violation recorded for them yet. None is recorded by itself: a violation is recorded by whoever came to know of it.',
    m18wViolPolicy: 'Policy number',
    m18wViolLate: 'The notice arrived late. Days late: {الأيام}.',
    m18wViolLateNoFigure: 'The notice arrived late.',
    m18wViolNever: 'The notice did not arrive.',
    m18wViolRecord: 'Record a violation',
    m18wViolOnePolicy: 'Only what concerns one policy is shown.',
    m18wViolOnePolicyNone:
      'No violation is recorded about this policy’s renewal notice, and no delay in it is waiting to be recorded.',
    m18wViolShowAll: 'Show all',
    m18wViolRecordAria:
      'Record a violation against {الشركة} about policy {الرقم}',
    m18wViolKindNoNotice: 'Renewal notice that never came',
    m18wViolFromRenewal:
      'This violation is about the renewal notice of one policy: the insurer, the policy and its two dates are taken from the renewal record.',

    m18wHeldIntroNoWindow:
      'A policy in force with another broker is not touched: it is recorded here with its end date only and enters none of the office’s premiums, commission or figures. The office has not set when work on a renewal starts, so no renewal opportunity opens until it does.',
    m18wHeldRenewalNoWindow:
      'The office has not set when work on a renewal starts, so the renewal opportunity does not open until it does.',

    m18wA15dYearsUsedUp:
      'The group medical renewal exemption is not offered: this policy has been renewed under it for as many consecutive years as art. 15/د allows, by this office’s own renewal records.',
  },
} as const;
