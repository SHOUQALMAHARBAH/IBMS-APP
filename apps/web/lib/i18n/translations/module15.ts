// MODULE 15 parts 0–2 — know your customer and anti-money-laundering: who is screened against
// the sanctions lists and who carries a written reason instead, the national list imported by
// hand, how old a list may be, what the customer answered about public positions, and the
// history of a file's risk rating.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER and is listed for the owner to read
// and change — EXCEPT the six `m15PepDef…` strings, which are NOT the engineer's: they are the
// three definitions of article 2 of the AML instructions, copied character for character from
// `docs/legal/aml-instructions-2-2016.md` (only the markdown bold markers removed), and
// `lib/module15/wording.test.ts` slices that paper at test time and compares.
//
// ⛔ No sentence here says a check for politically exposed persons or for money laundering was
// made: the system screens against SANCTIONS lists only (part 0 item 1). The refusal sentences
// are NOT here — they are in the errors file, keyed by their codes.
export const MODULE15 = {
  AR: {
    navScreeningCoverage: 'تغطية فحص العقوبات',
    navWatchlistNational: 'القائمة الوطنية وعمر القوائم',
    m15LoadError: 'تعذّر تحميل البيانات. حدّث الصفحة وحاول مرة أخرى.',
    m15ActionError: 'تعذّر الحفظ. حاول مرة أخرى.',
    m15Saved: 'حُفِظ.',
    m15NotRecorded: 'غير مسجَّل',
    m15ListOfacSdn: 'قائمة العقوبات الأمريكية (OFAC)',
    m15ListUnConsolidated: 'قائمة مجلس الأمن الموحّدة',
    m15ListJoNational: 'القائمة الوطنية الأردنية',
    m15ListUnknown: 'قائمة أخرى',
    m15ListOlderDays:
      'استُعمِلت {القائمة} وهي أقدم ممّا يسمح به مكتبك: عمرها بالأيام {العمر}، وحدّ المكتب بالأيام {الحد}.',
    m15ListOlderMonths:
      'استُعمِلت {القائمة} وهي أقدم ممّا يسمح به مكتبك: عمرها بالأيام {العمر}، وحدّ المكتب بالأشهر {الحد}.',
    m15ListNotLoaded:
      '{القائمة} لم تكن محمَّلة حين أُجري هذا الفحص، فلم يُفحَص العميل عليها.',

    m15CovHeading: 'تغطية فحص العقوبات',
    m15CovIntro:
      'كلّ عميلٍ إمّا فُحِص على قوائم العقوبات — ويظهر تاريخ فحصه وإصدار القائمة — أو كُتِب سبب عدم فحصه. تعرض هذه الصفحة من لم يُفحَص، والتحذيرات التي سُجِّلت قبل عمليةٍ لعميلٍ فحصُه غير صالح.',
    m15CovRefusalAct: 'عرض تغطية فحص العقوبات',
    m15CovTabUnscreened: 'لم يُفحَصوا',
    m15CovTabNoReason: 'بلا فحص وبلا سبب',
    m15CovTabAll: 'كل العملاء',
    m15CovTabWarnings: 'تحذيرات قبل العمليات',
    m15CovSummary:
      'عملاء المكتب: {العملاء} · لم يُفحَصوا: {المتروكون} · منهم بلا سبب مكتوب: {بلاسبب}',
    m15CovBadgeScreened: 'فُحِص',
    m15CovBadgeNotScreened: 'لم يُفحَص',
    m15CovBadgeReason: 'له سبب مكتوب',
    m15CovScreenedOn: 'آخر فحص على قوائم العقوبات: {التاريخ}',
    m15CovDataset: 'إصدار القائمة:',
    m15CovNeverScreened: 'لم يُفحَص هذا العميل على قوائم العقوبات.',
    m15CovAttemptedNoList:
      'جرت محاولة فحص ولم تكن أيّ قائمة محمَّلة، فلم يُفحَص العميل فعلاً.',
    m15CovReasonLine: 'سبب عدم الفحص: {السبب}',
    m15CovReasonBy: 'كتبه {الاسم} في {التاريخ}.',
    m15CovNoReason: 'لم يُكتَب سبب لعدم الفحص.',
    m15CovNoFile: 'لا ملف «اعرف عميلك» لهذا العميل، والفحص يُسجَّل على الملف.',
    m15CovAddReason: '+ سبب عدم الفحص',
    m15CovReasonLabel: 'لماذا لم يُفحَص هذا العميل؟',
    m15CovReasonHint:
      'عشرة أحرف على الأقل. يبقى السبب في السجلّ باسمك وتاريخه، ولا يُعدَّل.',
    m15CovScreenNow: 'افحص الآن',
    m15CovScreenedNow: 'جرى الفحص وسُجِّلت نتيجته على ملف العميل.',
    m15CovUnscreenedEmpty: 'كل عملاء المكتب فُحِصوا على قوائم العقوبات.',
    m15CovUnscreenedEmptyNext:
      'حين يُضاف عميلٌ ولم يُفحَص بعد يظهر هنا، فتفحصه أو تكتب سبب عدم فحصه.',
    m15CovNoReasonEmpty: 'لا عميل بلا فحص وبلا سبب مكتوب.',
    m15CovNoReasonEmptyNext:
      'من لم يُفحَص وله سبب مكتوب تجده في «لم يُفحَصوا».',
    m15CovAllEmpty: 'لا عملاء في المكتب بعد.',
    m15CovAllEmptyNext: 'أضف عميلاً من صفحة العملاء، فيظهر هنا مع حالة فحصه.',
    m15WarnIntro:
      'يُسجَّل التحذير حين تُصدَر وثيقة أو تُعدَّل تعديلاً جوهرياً أو يُدفَع مبلغ لعميلٍ فحصُه غير صالح. التحذير لا يمنع العملية.',
    m15WarnEmpty: 'لم يُسجَّل تحذير قبل أيّ عملية.',
    m15WarnEmptyNext:
      'إن جرت عمليةٌ لعميلٍ فحصُه غير صالح يظهر تحذيرها هنا مع سببه.',
    m15OpPolicyIssuance: 'إصدار وثيقة',
    m15OpPolicyChange: 'تعديل جوهري على وثيقة',
    m15OpPaymentOut: 'دفع مبلغ',
    m15OpUnknown: 'عملية أخرى',
    m15WarnOpenRecord: 'افتح السجلّ',
    m15WarnBy: 'قام بالعملية {الاسم} في {التاريخ}.',
    m15WarnWhat: 'ما كان في فحص العميل:',
    m15CondNoKycFile: 'لا ملف «اعرف عميلك» للعميل، فلم يُفحَص قط.',
    m15CondListOlder: 'آخر فحص استعمل قائمةً أقدم ممّا يسمح به المكتب.',
    m15CondNeverScreened: 'لم يُفحَص العميل قط.',
    m15CondUnresolved: 'آخر فحص لم يكتمل.',
    m15CondPotentialMatch: 'مطابقة محتملة لم تُحسَم.',
    m15CondConfirmedSanctions: 'مطابقة مؤكَّدة على قوائم العقوبات.',
    m15CondConfirmedPep: 'مطابقة مؤكَّدة لشخص سياسي ممثل للمخاطر.',
    m15CondConfirmedWatchlist: 'مطابقة مؤكَّدة على قائمة مراقبة.',
    m15CondPendingReview: 'مطابقات تنتظر المراجعة.',
    m15CondIdentityChanged: 'تغيّرت بيانات الهوية بعد آخر فحص.',
    m15CondListUpdated: 'أُضيفت أسماء إلى القائمة بعد آخر فحص.',
    m15CondStale: 'آخر فحص أقدم من الحدّ المعتمد.',
    m15CondUnknown: 'فحص العميل غير صالح.',

    m15HoldNeverScreened: 'لم يُجرَ أيّ فحص على هذا الملف، فلا نتيجة تُقبَل.',
    m15HoldUnresolved:
      'لم يخرج الفحص بجوابٍ يُعتمَد عليه ({النتائج}). هذا العميل لم يُبرَّأ: الفحص لم يكتمل.',
    m15HoldPotentialMatch:
      'أعاد الفحص مطابقةً محتملة واحدة على الأقل فوق حدّ المراجعة.',
    m15HoldConfirmedSanctions:
      'أكّد مراجِعٌ مطابقةً على قوائم العقوبات في هذا الملف. عدد المطابقات المؤكَّدة: {العدد}.',
    m15HoldConfirmedPep:
      'أكّد مراجِعٌ مطابقةً لشخصٍ سياسي ممثل للمخاطر في هذا الملف.',
    m15HoldConfirmedWatchlist:
      'أكّد مراجِعٌ مطابقةً على قائمة مراقبة في هذا الملف.',
    m15HoldPendingReview:
      'مطابقاتٌ ما زالت تنتظر المراجعة، وعددها: {العدد}. راجِعها من قائمة المطابقات قبل البتّ في هذا الملف.',
    m15HoldIdentityChanged:
      'تغيّرت بيانات الهوية في هذا الملف بعد فحصه: أُضيف شخص أو حُذف أو صُحِّح. أعِد الفحص قبل البتّ.',
    m15HoldIdentityNotRecorded:
      'فُحِص هذا الملف قبل أن يسجّل النظام أيّ بيانات هويةٍ فحصها، فلا تُربَط النتيجة بالأشخاص المسجَّلين في الملف الآن. أعِد الفحص قبل البتّ.',
    m15HoldListUpdated:
      'أُضيفت أسماء إلى قائمة عقوبات بعد فحص هذا الملف، فالنتيجة أقدم من القائمة الحالية. أعِد الفحص قبل البتّ.',
    m15HoldStale:
      'آخر فحصٍ عمره بالأيام {العمر}، والحدّ المعتمد بالأيام {الحد}. أعِد الفحص قبل البتّ في هذا الملف.',
    m15HoldUnknown: 'سببٌ آخر يوقف اعتماد هذا الملف. راجِع مسؤول الالتزام.',
    m15OutcomeNotConfigured: 'لا مزوّد فحص مُعَدّ',
    m15OutcomeScreeningFailed: 'فشلت محاولة الفحص',
    m15OutcomeUnableToScreen: 'لا قائمة صالحة يُفحَص عليها',
    m15OutcomeUnknown: 'نتيجة غير معروفة',
    m15HoldStandsFor: 'هذا الملف لا يُعتمَد الآن:',

    m15NatHeading: 'القائمة الوطنية وعمر القوائم',
    m15NatIntro:
      'القائمة الوطنية الأردنية لا تصل تلقائياً: يستوردها المكتب ملفاً مع تاريخ صدورها، يراجع المعاينة، ثم ينشرها. وهنا يحدّد المكتب كم يجوز أن يبلغ عمر كلّ قائمة قبل أن يُصرَّح بذلك على نتيجة الفحص نفسها.',
    m15NatRefusalAct: 'عرض القائمة الوطنية وعمر القوائم',
    m15NatTabImports: 'استيراد القائمة الوطنية',
    m15NatTabAge: 'عمر القوائم',
    m15NatNew: '+ استيراد القائمة الوطنية',
    m15NatReadOnly:
      'تقرأ هذه الصفحة ولا تستورد. الاستيراد والنشر لمن يحمل صلاحية «{الصلاحية}».',
    m15NatFile: 'ملف القائمة',
    m15NatFileHint:
      'جدول محفوظ نصّاً بصيغة CSV (UTF-8)، سطرٌ لكل اسم، وحجمه لا يتجاوز 2 ميغابايت. إن سمّى السطر الأول الأعمدة فعمود الأسماء عنوانه «الاسم»، ويُقرأ «الرقم المرجعي» و«ملاحظات» إن وُجدا. وإن لم يسمِّها فالعمود الأول هو الاسم، والثاني الرقم المرجعي، والثالث الملاحظات.',
    m15NatIssuedOn: 'تاريخ صدور القائمة',
    m15NatIssuedOnHint:
      'التاريخ المكتوب على القائمة نفسها، لا تاريخ استيرادها.',
    m15NatUpload: 'ارفع الملف واعرض المعاينة',
    m15NatUploaded: 'قُرئ الملف. راجِع المعاينة ثم انشر أو ارفض.',
    m15NatUnnamedFile: 'ملف بلا اسم',
    m15NatIssuedLine: 'صدرت في {التاريخ}',
    m15NatIssuedMissing: 'تاريخ الصدور غير مسجَّل',
    m15NatImportedLine: 'استوردها {الاسم} في {التاريخ}.',
    m15NatRows: 'الأسماء المقروءة: {العدد}',
    m15NatPublishedLine: 'نشرها {الاسم} في {التاريخ}.',
    m15NatAdded: 'أسماء لم تكن في القائمة السابقة: {العدد}',
    m15NatRejectedLine: 'رُفِضت في {التاريخ}. السبب: {السبب}',
    m15NatSupersededLine: 'حلّ محلّها استيرادٌ أحدث في {التاريخ}.',
    m15NatStatusDownloaded: 'قُرئ الملف',
    m15NatStatusValidated: 'ينتظر النشر',
    m15NatStatusPublished: 'منشورة — يُفحَص عليها',
    m15NatStatusSuperseded: 'استُبدِلت',
    m15NatStatusRejected: 'مرفوضة',
    m15NatEmpty: 'لم يُستورَد أيّ ملف للقائمة الوطنية.',
    m15NatEmptyNext:
      'استوردها من زرّ «+ استيراد القائمة الوطنية»: اختر الملف واكتب تاريخ صدوره.',
    m15NatEmptyNextReader:
      'يستوردها من يحمل صلاحية استيراد القائمة الوطنية، ثم تظهر هنا.',
    m15NatOpenPreview: 'اعرض المعاينة',
    m15NatPreviewHeading: 'معاينة الاستيراد',
    m15NatPreviewSample: 'أول الأسماء في الملف',
    m15NatPreviewNoSample: 'لا أسماء تُعرَض من هذا الاستيراد.',
    m15NatColName: 'الاسم',
    m15NatColReference: 'الرقم المرجعي',
    m15NatColNote: 'ملاحظات',
    m15NatReadSkippedEmpty: 'سطور بلا اسم لم تُقرأ: {العدد}',
    m15NatReadSkippedDuplicate: 'سطور مكرّرة لم تُقرأ: {العدد}',
    m15NatReadHeader: 'قُرئ السطر الأول عناوينَ للأعمدة.',
    m15NatReadNoHeader: 'لا سطر عناوين في الملف؛ قُرئ العمود الأول اسماً.',
    m15NatReadTruncated:
      'الملف أطول من الحدّ الأقصى لعدد السطور، فلم يُقرأ ما بعد الحدّ.',
    m15NatPublish: 'انشر',
    m15NatPublishNote:
      'النشر يجعل هذه القائمة هي التي يُفحَص عليها عملاء مكتبك، ويُعاد فحصهم عليها بعده.',
    m15NatPublished: 'نُشِرت القائمة، ويُعاد فحص العملاء عليها الآن.',
    m15NatReject: 'ارفض',
    m15NatRejectReason: 'سبب الرفض',
    m15NatRejectReasonHint: 'عشرة أحرف على الأقل.',
    m15NatRejected: 'رُفِض الاستيراد.',
    m15NatInForce: 'القائمة الوطنية المعمول بها الآن',
    m15AgeLimitsHeading: 'الحدّان اللذان وضعهما مكتبك',
    m15AgeIntro:
      'رقمان يضعهما مكتبك، وليسا من نصٍّ قانوني. فحصٌ جرى على قائمةٍ أقدم لا يُرفَض ولا يُخفى: تقوله النتيجة نفسها.',
    m15AgeDaysAutomatic: 'القوائم التي تتحدّث تلقائياً — الحدّ بالأيام',
    m15AgeMonthsNational: 'القائمة الوطنية — الحدّ بالأشهر',
    m15AgeDaysHint: 'من 1 إلى 365.',
    m15AgeMonthsHint: 'من 1 إلى 60.',
    m15AgeEdit: 'عدّل الحدّين',
    m15AgeListsHeading: 'عمر كل قائمة الآن',
    m15AgeAsOf: 'بتاريخ {التاريخ} · عمرها بالأيام: {العمر}',
    m15AgeVersion: 'الإصدار:',
    m15AgeLimitDays: 'حدّ المكتب بالأيام: {الحد}',
    m15AgeLimitMonths: 'حدّ المكتب بالأشهر: {الحد}',
    m15AgeWithin: 'ضمن الحدّ',
    m15AgeOlder: 'أقدم من الحدّ',
    m15AgeNotLoaded: 'غير محمَّلة',
    m15AgeNotLoadedLine:
      'لا إصدار منشور من هذه القائمة، فلا يُفحَص أحدٌ عليها.',
    m15AgeListsEmpty: 'لم يصل بيان القوائم.',

    m15PaneTab: 'اعرف عميلك وفحص العقوبات',
    m15ResHeading: 'نتائج الفحص',
    m15ResIntro:
      'ما يفحصه النظام هو قوائم العقوبات فقط. كل فحصٍ يبقى في هذه القائمة ولا يُحذَف.',
    m15ResRefusalAct: 'عرض نتائج الفحص',
    m15ResNoFile: 'لا ملف «اعرف عميلك» لهذا العميل بعد، فلا فحص مسجَّل.',
    m15ResSanctions: 'فحص العقوبات',
    m15ResOldPep: 'سطر قديم باسم «الأشخاص السياسيون ممثلو المخاطر»',
    m15ResOldAml: 'سطر قديم باسم «غسل الأموال»',
    m15ResRecordedWithoutCheck: 'سُجِّل بلا فحص',
    m15ResRecordedWithoutCheckLine:
      'هذا السطر نسخةٌ من نتيجة فحص العقوبات كُتبت تحت اسمٍ آخر. لم يُجرَ فحصٌ من هذا النوع.',
    m15ResClear: 'لا مطابقة',
    m15ResHit: 'وُجدت مطابقة',
    m15ResPending: 'لم يكتمل — لم تُفحَص أيّ قائمة',
    m15ResOn: 'في {التاريخ}',
    m15ResDataset: 'إصدار القائمة:',
    m15TrigFileSubmitted: 'عند تقديم الملف',
    m15TrigPersonAsked: 'بطلب موظف',
    m15TrigIdentityChanged: 'بعد تغيّر بيانات الهوية',
    m15TrigNewListPublished: 'بعد نشر قائمة جديدة',
    m15TrigRecurringBatch: 'الفحص الدوري',
    m15TrigLegacyImport: 'مع استيراد سجلات قديمة',
    m15TrigUnknown: 'لم يُسجَّل ما الذي شغّله',
    m15ResEmpty: 'لم يُجرَ أيّ فحص على هذا الملف.',
    m15ResEmptyDraft:
      'لم يُرسَل الملف إلى المراجعة بعد. يُشغَّل فحص العقوبات بعد إرساله.',
    m15ResEmptySubmitted:
      'أُرسل الملف إلى المراجعة، وهو ينتظر «تشغيل الفحص» في «قائمة فحص اعرف عميلك».',
    m15Rescreen: 'أعد فحص العقوبات',
    m15Rescreened: 'أُعيد الفحص. النتائج السابقة باقية في القائمة.',

    m15PepHeading: 'سؤال العميل عن المناصب العامة',
    m15PepChecksNothing:
      'النظام لا يفحص أيّ قائمةٍ للأشخاص السياسيين ممثلي المخاطر. ما يظهر هنا هو جواب العميل كما سُجِّل.',
    m15PepRefusalAct: 'عرض جواب العميل عن المناصب العامة',
    m15PepUnanswered: 'لم يُجَب بعد',
    m15PepUnansweredLine:
      'لم يُسأل العميل، أو لم يُسجَّل جوابه. هذا ليس جواباً بالنفي.',
    m15PepAnsweredYes: 'أجاب العميل: نعم',
    m15PepAnsweredNo: 'أجاب العميل: لا',
    m15PepAnsweredOn: 'سُئل العميل في {التاريخ}.',
    m15PepRecordedBy: 'سجّله {الاسم} في {التاريخ}.',
    m15PepWho: 'من يشغل المنصب أو شغله',
    m15PepWhoSelf: 'العميل نفسه',
    m15PepWhoRelative: 'قريب له من الدرجة الأولى',
    m15PepWhoAssociate: 'شخص مقرَّب منه',
    m15PepWhoRequired: 'اختر من يشغل المنصب أو شغله.',
    m15PepWhen: 'الآن أم من قبل',
    m15PepNow: 'يشغله الآن',
    m15PepBefore: 'شغله من قبل',
    m15PepWhere: 'أين',
    m15PepInJordan: 'في المملكة',
    m15PepAbroad: 'في دولة أجنبية',
    m15PepIntl: 'في منظمة دولية',
    m15PepWhereRequired: 'اختر أين يشغل المنصب أو شغله.',
    m15PepPosition: 'تفاصيل المنصب',
    m15PepPositionLine: 'المنصب: {المنصب}',
    m15PepAdd: '+ إجابة العميل عن المناصب العامة',
    m15PepQuestion:
      'هل يشغل العميل، أو قريبٌ له من الدرجة الأولى، أو شخصٌ مقرَّب منه، منصباً عاماً بارزاً — أو شغله من قبل؟',
    m15PepAnswerLabel: 'جواب العميل',
    m15PepAnswerYes: 'نعم',
    m15PepAnswerNo: 'لا',
    m15PepYesMeansEdd: '«نعم» تضع ملف العميل تحت العناية الواجبة المعزَّزة.',
    m15PepAnsweredOnLabel: 'تاريخ سؤال العميل',
    m15PepDefinitionsHeading:
      'التعريفات بنصّها من المادة (2) من تعليمات مكافحة غسل الأموال وتمويل الإرهاب في أنشطة التأمين رقم (2) لسنة 2016',
    m15PepDefForeignTerm: 'الأشخاص السياسيون ممثلو المخاطر الأجانب',
    m15PepDefForeignText:
      '«الأشخاص الذين يشغلون أو شغلوا وظائف عامة في دولة أجنبية كرئيس دولة أو حكومة أو قاضي أو عسكري أو منصب حكومي رفيع المستوى أو سياسي بارز أو شخصية بارزة في حزب سياسي أو مسؤول تنفيذي في الشركات المملوكة لدولة أجنبية ويشمل أفراد عائلاتهم حتى الدرجة الأولى كحد أدنى أو الأشخاص المقربين منهم»',
    m15PepDefDomesticTerm: 'الأشخاص السياسيون ممثلو المخاطر المحليون',
    m15PepDefDomesticText:
      '«الأشخاص الذين يشغلون أو شغلوا وظائف عامة عليا في المملكة كرؤساء الحكومات أو مسؤول حكومي رفيع المستوى أو سياسي بارز أو قاض أو عسكري أو شخصية بارزة في حزب سياسي أو مسؤول تنفيذي في الشركات المملوكة للدولة ويشمل أفراد عائلاتهم حتي الدرجة الأولى كحد أدنى أو الأشخاص المقربين منهم»',
    m15PepDefIntlTerm:
      'الأشخاص الموكلة إليهم (أو الذين أوكلت إليهم) مهام بارزة من قبل منظمة دولية',
    m15PepDefIntlText:
      '«أعضاء الإدارة العليا أي المديرين ونواب المديرين وأعضاء المجلس أو المناصب التي تعادلها»',
    m15PepHistory: 'الإجابات السابقة',

    m15RiskHeading: 'درجة المخاطر ومراجعتها',
    m15RiskRefusalAct: 'عرض سجلّ درجة المخاطر',
    m15RiskNoFile: 'لا ملف «اعرف عميلك» لهذا العميل بعد، فلا درجة مخاطر.',
    m15RiskLevelStandard: 'عادية',
    m15RiskLevelHigh: 'مرتفعة',
    m15RiskCurrent: 'الدرجة الحالية: {الدرجة}',
    m15RiskNoRating:
      'لا درجة مخاطر لهذا الملف بعد. تُحدَّد أول مرة حين يُفحَص العميل.',
    m15RiskLastReview: 'آخر مراجعة قام بها شخص: {التاريخ}، {الاسم}.',
    m15RiskNeverReviewed: 'لم يراجع أحدٌ هذه الدرجة بعد.',
    m15RiskNextDue: 'المراجعة القادمة: {التاريخ}',
    m15RiskNoNextDue: 'لم يُحدَّد موعد المراجعة القادمة.',
    m15RiskOverdue: 'تجاوزت موعد المراجعة',
    m15RiskHistory: 'سجلّ الدرجة',
    m15RiskHistoryEmpty: 'لا سطور في سجلّ الدرجة.',
    m15RiskByAutomatic: 'تلقائي بعد فحص العقوبات',
    m15RiskByBefore: 'قبل هذا التغيير',
    m15RiskByUnknown: 'لم يُسجَّل من راجع',
    m15RiskTriggerPeriodic: 'مراجعة دورية',
    m15RiskTriggerChange: 'مراجعة لتغيّرٍ طرأ',
    m15RiskWhy: 'السبب: {السبب}',
    m15RiskNextLine: 'حُدِّدت المراجعة التالية في {التاريخ}.',
    m15RiskAdd: '+ مراجعة درجة المخاطر',
    m15RiskLevel: 'الدرجة بعد المراجعة',
    m15RiskTrigger: 'لماذا تُراجَع الآن',
    m15RiskReason: 'سبب الدرجة',
    m15RiskReasonHint: 'عشرة أحرف على الأقل: ما الذي نُظِر فيه وما الذي تقرّر.',
    m15RiskNextReview: 'موعد المراجعة القادمة',
    m15RiskNextReviewHint: 'بعد اليوم، ولا يتجاوز سنتين من اليوم.',
  },
  EN: {
    navScreeningCoverage: 'Sanctions screening coverage',
    navWatchlistNational: 'National list and list age',
    m15LoadError: 'Could not load the data. Refresh the page and try again.',
    m15ActionError: 'Could not save. Try again.',
    m15Saved: 'Saved.',
    m15NotRecorded: 'Not recorded',
    m15ListOfacSdn: 'US sanctions list (OFAC)',
    m15ListUnConsolidated: 'UN Security Council consolidated list',
    m15ListJoNational: 'Jordanian national list',
    m15ListUnknown: 'Another list',
    m15ListOlderDays:
      '{القائمة} was used while older than your office allows: {العمر} days old, against an office limit of {الحد} days.',
    m15ListOlderMonths:
      '{القائمة} was used while older than your office allows: {العمر} days old, against an office limit of {الحد} months.',
    m15ListNotLoaded:
      '{القائمة} was not loaded when this check ran, so the customer was not screened against it.',

    m15CovHeading: 'Sanctions screening coverage',
    m15CovIntro:
      'Every customer is either screened against the sanctions lists — with the date and the list generation — or carries a written reason why not. This page lists those who are not screened, and the warnings recorded before an operation for a customer whose screening was not valid.',
    m15CovRefusalAct: 'view sanctions screening coverage',
    m15CovTabUnscreened: 'Not screened',
    m15CovTabNoReason: 'Not screened, no reason',
    m15CovTabAll: 'All customers',
    m15CovTabWarnings: 'Warnings before operations',
    m15CovSummary:
      'Customers: {العملاء} · not screened: {المتروكون} · of them with no written reason: {بلاسبب}',
    m15CovBadgeScreened: 'Screened',
    m15CovBadgeNotScreened: 'Not screened',
    m15CovBadgeReason: 'Has a written reason',
    m15CovScreenedOn: 'Last screened against the sanctions lists: {التاريخ}',
    m15CovDataset: 'List generation:',
    m15CovNeverScreened:
      'This customer has not been screened against the sanctions lists.',
    m15CovAttemptedNoList:
      'A check was attempted and no list was loaded, so the customer was not actually screened.',
    m15CovReasonLine: 'Reason not screened: {السبب}',
    m15CovReasonBy: 'Written by {الاسم} on {التاريخ}.',
    m15CovNoReason: 'No reason has been written for not screening.',
    m15CovNoFile:
      'This customer has no KYC file, and a screening is recorded on the file.',
    m15CovAddReason: '+ Reason not screened',
    m15CovReasonLabel: 'Why is this customer not screened?',
    m15CovReasonHint:
      'At least ten characters. The reason stays on record with your name and its date, and is not edited.',
    m15CovScreenNow: 'Screen now',
    m15CovScreenedNow:
      'The check ran and its result is recorded on the customer file.',
    m15CovUnscreenedEmpty:
      'Every customer of the office has been screened against the sanctions lists.',
    m15CovUnscreenedEmptyNext:
      'A customer added and not yet screened appears here, to be screened or given a written reason.',
    m15CovNoReasonEmpty:
      'No customer is both unscreened and without a written reason.',
    m15CovNoReasonEmptyNext:
      'Customers not screened who have a written reason are under "Not screened".',
    m15CovAllEmpty: 'The office has no customers yet.',
    m15CovAllEmptyNext:
      'Add a customer from the customers page; they appear here with their screening state.',
    m15WarnIntro:
      'A warning is recorded when a policy is issued or materially changed, or money is paid out, for a customer whose screening is not valid. The warning does not stop the operation.',
    m15WarnEmpty: 'No warning has been recorded before any operation.',
    m15WarnEmptyNext:
      'If an operation goes ahead for a customer whose screening is not valid, its warning appears here with the reason.',
    m15OpPolicyIssuance: 'Policy issuance',
    m15OpPolicyChange: 'Material change to a policy',
    m15OpPaymentOut: 'Payment out',
    m15OpUnknown: 'Another operation',
    m15WarnOpenRecord: 'Open the record',
    m15WarnBy: 'The operation was made by {الاسم} on {التاريخ}.',
    m15WarnWhat: "What stood in the customer's screening:",
    m15CondNoKycFile: 'The customer has no KYC file, so was never screened.',
    m15CondListOlder:
      'The last check used a list older than the office allows.',
    m15CondNeverScreened: 'The customer was never screened.',
    m15CondUnresolved: 'The last check did not complete.',
    m15CondPotentialMatch: 'A potential match is undecided.',
    m15CondConfirmedSanctions: 'A confirmed match on the sanctions lists.',
    m15CondConfirmedPep: 'A confirmed match for a politically exposed person.',
    m15CondConfirmedWatchlist: 'A confirmed match on a watchlist.',
    m15CondPendingReview: 'Matches are awaiting review.',
    m15CondIdentityChanged: 'Identity details changed after the last check.',
    m15CondListUpdated: 'Names were added to the list after the last check.',
    m15CondStale: 'The last check is older than the configured limit.',
    m15CondUnknown: "The customer's screening is not valid.",

    m15HoldNeverScreened:
      'No screening has been performed on this file. There is no result to accept.',
    m15HoldUnresolved:
      'Screening did not produce a usable answer ({النتائج}). This customer has NOT been cleared — the check did not complete.',
    m15HoldPotentialMatch:
      'The check returned at least one potential match above the review threshold.',
    m15HoldConfirmedSanctions:
      'A reviewer has confirmed a sanctions match on this file. Confirmed matches: {العدد}.',
    m15HoldConfirmedPep:
      'A reviewer has confirmed a politically-exposed-person match on this file.',
    m15HoldConfirmedWatchlist:
      'A reviewer has confirmed a watchlist match on this file.',
    m15HoldPendingReview:
      'Matches are still awaiting review: {العدد}. Work the review queue before deciding this file.',
    m15HoldIdentityChanged:
      'The identity details on this file changed after it was screened — a subject was added, removed, or corrected. Re-run screening before deciding.',
    m15HoldIdentityNotRecorded:
      'This file was screened before the system recorded which identity details it checked, so the result cannot be tied to the people currently on the file. Re-run screening before deciding.',
    m15HoldListUpdated:
      'Names were added to a sanctions list after this file was screened, so the result predates the current list. Re-run screening before deciding.',
    m15HoldStale:
      'The most recent screening is {العمر} days old, past the configured {الحد}-day limit. Re-screen before deciding this file.',
    m15HoldUnknown:
      'Another reason is holding this file. Ask the compliance officer.',
    m15OutcomeNotConfigured: 'no screening provider configured',
    m15OutcomeScreeningFailed: 'the screening attempt failed',
    m15OutcomeUnableToScreen: 'no usable list to screen against',
    m15OutcomeUnknown: 'unknown outcome',
    m15HoldStandsFor: 'This file cannot be approved now:',

    m15NatHeading: 'National list and list age',
    m15NatIntro:
      'The Jordanian national list does not arrive automatically: the office imports it as a file with its issue date, reads the preview, then publishes it. Here the office also sets how old each list may be before the screening result itself says so.',
    m15NatRefusalAct: 'view the national list and list age',
    m15NatTabImports: 'National list imports',
    m15NatTabAge: 'List age',
    m15NatNew: '+ Import the national list',
    m15NatReadOnly:
      'You read this page and do not import. Importing and publishing belong to holders of "{الصلاحية}".',
    m15NatFile: 'List file',
    m15NatFileHint:
      'A table saved as text in CSV (UTF-8), one name per row, no larger than 2 MB. If the first row names its columns, the names column is headed "الاسم" or "name", and "reference" and "notes" are read when present. Otherwise the first column is the name, the second the reference and the third the note.',
    m15NatIssuedOn: 'Date the list was issued',
    m15NatIssuedOnHint:
      'The date written on the list itself, not the date it is imported.',
    m15NatUpload: 'Upload and show the preview',
    m15NatUploaded:
      'The file was read. Review the preview, then publish or reject.',
    m15NatUnnamedFile: 'Unnamed file',
    m15NatIssuedLine: 'Issued on {التاريخ}',
    m15NatIssuedMissing: 'Issue date not recorded',
    m15NatImportedLine: 'Imported by {الاسم} on {التاريخ}.',
    m15NatRows: 'Names read: {العدد}',
    m15NatPublishedLine: 'Published by {الاسم} on {التاريخ}.',
    m15NatAdded: 'Names not in the previous list: {العدد}',
    m15NatRejectedLine: 'Rejected on {التاريخ}. Reason: {السبب}',
    m15NatSupersededLine: 'Replaced by a newer import on {التاريخ}.',
    m15NatStatusDownloaded: 'File read',
    m15NatStatusValidated: 'Awaiting publication',
    m15NatStatusPublished: 'Published — screened against',
    m15NatStatusSuperseded: 'Replaced',
    m15NatStatusRejected: 'Rejected',
    m15NatEmpty: 'No national list file has been imported.',
    m15NatEmptyNext:
      'Import it with "+ Import the national list": choose the file and enter its issue date.',
    m15NatEmptyNextReader:
      'A holder of the national-list import permission imports it; it then appears here.',
    m15NatOpenPreview: 'Show the preview',
    m15NatPreviewHeading: 'Import preview',
    m15NatPreviewSample: 'The first names in the file',
    m15NatPreviewNoSample: 'No names to show from this import.',
    m15NatColName: 'Name',
    m15NatColReference: 'Reference',
    m15NatColNote: 'Notes',
    m15NatReadSkippedEmpty: 'Rows with no name, not read: {العدد}',
    m15NatReadSkippedDuplicate: 'Repeated rows, not read: {العدد}',
    m15NatReadHeader: 'The first row was read as column headings.',
    m15NatReadNoHeader:
      'The file has no heading row; the first column was read as the name.',
    m15NatReadTruncated:
      'The file is longer than the row limit, so rows past the limit were not read.',
    m15NatPublish: 'Publish',
    m15NatPublishNote:
      "Publishing makes this the list your office's customers are screened against, and re-screens them against it.",
    m15NatPublished:
      'The list is published, and customers are being re-screened against it.',
    m15NatReject: 'Reject',
    m15NatRejectReason: 'Reason for rejecting',
    m15NatRejectReasonHint: 'At least ten characters.',
    m15NatRejected: 'The import was rejected.',
    m15NatInForce: 'The national list in force now',
    m15AgeLimitsHeading: 'The two limits your office set',
    m15AgeIntro:
      'Two numbers your office sets; neither comes from a legal text. A check that ran against an older list is neither refused nor hidden: the result itself says so.',
    m15AgeDaysAutomatic: 'Lists that update themselves — limit in days',
    m15AgeMonthsNational: 'National list — limit in months',
    m15AgeDaysHint: 'From 1 to 365.',
    m15AgeMonthsHint: 'From 1 to 60.',
    m15AgeEdit: 'Change the two limits',
    m15AgeListsHeading: 'How old each list is now',
    m15AgeAsOf: 'As of {التاريخ} · {العمر} days old',
    m15AgeVersion: 'Generation:',
    m15AgeLimitDays: 'Office limit in days: {الحد}',
    m15AgeLimitMonths: 'Office limit in months: {الحد}',
    m15AgeWithin: 'Within the limit',
    m15AgeOlder: 'Older than the limit',
    m15AgeNotLoaded: 'Not loaded',
    m15AgeNotLoadedLine:
      'No generation of this list is published, so nobody is screened against it.',
    m15AgeListsEmpty: 'The statement of the lists did not arrive.',

    m15PaneTab: 'KYC and sanctions screening',
    m15ResHeading: 'Screening results',
    m15ResIntro:
      'The system screens against sanctions lists only. Every check stays in this list and is never deleted.',
    m15ResRefusalAct: 'view the screening results',
    m15ResNoFile:
      'This customer has no KYC file yet, so no screening is recorded.',
    m15ResSanctions: 'Sanctions screening',
    m15ResOldPep: 'An old row named "politically exposed persons"',
    m15ResOldAml: 'An old row named "money laundering"',
    m15ResRecordedWithoutCheck: 'Recorded without a check',
    m15ResRecordedWithoutCheckLine:
      'This row is a copy of the sanctions outcome written under another name. No check of this kind was made.',
    m15ResClear: 'No match',
    m15ResHit: 'A match was found',
    m15ResPending: 'Did not complete — no list was checked',
    m15ResOn: 'on {التاريخ}',
    m15ResDataset: 'List generation:',
    m15TrigFileSubmitted: 'when the file was submitted',
    m15TrigPersonAsked: 'asked for by an employee',
    m15TrigIdentityChanged: 'after identity details changed',
    m15TrigNewListPublished: 'after a new list was published',
    m15TrigRecurringBatch: 'the recurring check',
    m15TrigLegacyImport: 'with an import of old records',
    m15TrigUnknown: 'what started it was not recorded',
    m15ResEmpty: 'No screening has been performed on this file.',
    m15ResEmptyDraft:
      'The file has not been sent for review yet. The sanctions check is run after it is sent.',
    m15ResEmptySubmitted:
      'The file was sent for review and waits for “Run screening” in the KYC queue.',
    m15Rescreen: 'Re-run the sanctions check',
    m15Rescreened: 'The check ran again. Earlier results stay in the list.',

    m15PepHeading: 'The customer asked about public positions',
    m15PepChecksNothing:
      "The system checks no list of politically exposed persons. What is shown here is the customer's answer as recorded.",
    m15PepRefusalAct: "view the customer's answer about public positions",
    m15PepUnanswered: 'Not answered yet',
    m15PepUnansweredLine:
      'The customer has not been asked, or the answer was not recorded. This is not a "no".',
    m15PepAnsweredYes: 'The customer answered: yes',
    m15PepAnsweredNo: 'The customer answered: no',
    m15PepAnsweredOn: 'The customer was asked on {التاريخ}.',
    m15PepRecordedBy: 'Recorded by {الاسم} on {التاريخ}.',
    m15PepWho: 'Who holds or held the position',
    m15PepWhoSelf: 'The customer',
    m15PepWhoRelative: 'A first-degree relative',
    m15PepWhoAssociate: 'A close associate',
    m15PepWhoRequired: 'Choose who holds or held the position.',
    m15PepWhen: 'Now or before',
    m15PepNow: 'Holds it now',
    m15PepBefore: 'Held it before',
    m15PepWhere: 'Where',
    m15PepInJordan: 'In the Kingdom',
    m15PepAbroad: 'In a foreign state',
    m15PepIntl: 'In an international organization',
    m15PepWhereRequired: 'Choose where the position is or was held.',
    m15PepPosition: 'Details of the position',
    m15PepPositionLine: 'Position: {المنصب}',
    m15PepAdd: "+ The customer's answer about public positions",
    m15PepQuestion:
      'Does the customer, a first-degree relative, or a close associate hold a prominent public position — or did any of them hold one before?',
    m15PepAnswerLabel: "The customer's answer",
    m15PepAnswerYes: 'Yes',
    m15PepAnswerNo: 'No',
    m15PepYesMeansEdd:
      'A "yes" puts the customer\'s file under enhanced due diligence.',
    m15PepAnsweredOnLabel: 'Date the customer was asked',
    m15PepDefinitionsHeading:
      'The definitions, word for word, from article 2 of the AML/CFT Instructions for Insurance Activities No. 2 of 2016 (the Arabic text is the instrument)',
    m15PepDefForeignTerm: 'الأشخاص السياسيون ممثلو المخاطر الأجانب',
    m15PepDefForeignText:
      '«الأشخاص الذين يشغلون أو شغلوا وظائف عامة في دولة أجنبية كرئيس دولة أو حكومة أو قاضي أو عسكري أو منصب حكومي رفيع المستوى أو سياسي بارز أو شخصية بارزة في حزب سياسي أو مسؤول تنفيذي في الشركات المملوكة لدولة أجنبية ويشمل أفراد عائلاتهم حتى الدرجة الأولى كحد أدنى أو الأشخاص المقربين منهم»',
    m15PepDefDomesticTerm: 'الأشخاص السياسيون ممثلو المخاطر المحليون',
    m15PepDefDomesticText:
      '«الأشخاص الذين يشغلون أو شغلوا وظائف عامة عليا في المملكة كرؤساء الحكومات أو مسؤول حكومي رفيع المستوى أو سياسي بارز أو قاض أو عسكري أو شخصية بارزة في حزب سياسي أو مسؤول تنفيذي في الشركات المملوكة للدولة ويشمل أفراد عائلاتهم حتي الدرجة الأولى كحد أدنى أو الأشخاص المقربين منهم»',
    m15PepDefIntlTerm:
      'الأشخاص الموكلة إليهم (أو الذين أوكلت إليهم) مهام بارزة من قبل منظمة دولية',
    m15PepDefIntlText:
      '«أعضاء الإدارة العليا أي المديرين ونواب المديرين وأعضاء المجلس أو المناصب التي تعادلها»',
    m15PepHistory: 'Earlier answers',

    m15RiskHeading: 'Risk rating and its review',
    m15RiskRefusalAct: 'view the risk rating history',
    m15RiskNoFile: 'This customer has no KYC file yet, so no risk rating.',
    m15RiskLevelStandard: 'Standard',
    m15RiskLevelHigh: 'High',
    m15RiskCurrent: 'Current rating: {الدرجة}',
    m15RiskNoRating:
      'This file has no risk rating yet. The first is set when the customer is screened.',
    m15RiskLastReview: 'Last reviewed by a person: {التاريخ}, {الاسم}.',
    m15RiskNeverReviewed: 'Nobody has reviewed this rating yet.',
    m15RiskNextDue: 'Next review: {التاريخ}',
    m15RiskNoNextDue: 'No date is set for the next review.',
    m15RiskOverdue: 'Review overdue',
    m15RiskHistory: 'Rating history',
    m15RiskHistoryEmpty: 'The rating history has no lines.',
    m15RiskByAutomatic: 'Automatic, after the sanctions check',
    m15RiskByBefore: 'Before this change',
    m15RiskByUnknown: 'The reviewer was not recorded',
    m15RiskTriggerPeriodic: 'Periodic review',
    m15RiskTriggerChange: 'Review because something changed',
    m15RiskWhy: 'Reason: {السبب}',
    m15RiskNextLine: 'The following review was set for {التاريخ}.',
    m15RiskAdd: '+ Risk rating review',
    m15RiskLevel: 'Rating after the review',
    m15RiskTrigger: 'Why it is reviewed now',
    m15RiskReason: 'Reason for the rating',
    m15RiskReasonHint:
      'At least ten characters: what was looked at and what was decided.',
    m15RiskNextReview: 'Date of the next review',
    m15RiskNextReviewHint:
      'After today, and no more than two years from today.',
  },
} as const;
