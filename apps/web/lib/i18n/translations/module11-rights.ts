// MODULE 11 — data-subject requests, longer keeping by consent, and the export of the office’s own data.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٦٩, except
// what a comment names as quoted.
export const MODULE11_RIGHTS = {
  AR: {
    drConsentLongerKeepingNeedsPurpose:
      'اكتب الغرض الذي وافق العميل على حفظ بياناته من أجله، بعشرة أحرف على الأقل.',
    drConsentLongerKeepingNeedsPeriod:
      'اختر اليوم الذي تنتهي فيه موافقة العميل. يكون يوماً بعد اليوم.',
    drConsentLongerKeepingIsForACustomer:
      'موافقة الحفظ مدّة أطول تُؤخذ من عميل فقط. اختر العميل.',
    drConsentPeriodOnlyForLongerKeeping:
      'الغرض المكتوب ويوم الانتهاء لموافقة الحفظ مدّة أطول فقط. اتركهما فارغين مع أي غرض آخر.',
    drExtensionConsentNotUsable:
      'هذه الموافقة لا تصلح لإطالة الحفظ: سُحبت، أو انتهت مدّتها، أو أُخذت لغرض آخر. خذ موافقة جديدة من العميل.',
    drExtensionConsentOfAnotherCustomer:
      'في القائمة سجلّات ليست لصاحب هذه الموافقة. موافقة عميل لا تطيل حفظ سجلّات غيره.',
    drExtensionBeyondConsent:
      'وافق العميل على الحفظ حتى {until} فقط. اختر مدّة تنتهي قبل هذا اليوم أو فيه.',
    drDsrOutcomeNeedsAReason:
      'اكتب ما الذي فُعل بشأن هذا الطلب ولماذا، بعشرة أحرف على الأقل.',
    drDsrErasureNotDoneYet:
      'ملف العميل لم يُمحَ بعد، فلا يُسجَّل الطلب «مُنفَّذاً». سجّل أن الملف باقٍ حتى تنتهي مدّة حفظه، أو نفّذ الطلب جزئياً.',
    drDsrMarketingConsentStands:
      'موافقة العميل على التسويق ما زالت سارية. اسحبها من صفحة هذا الطلب أولاً، ثم سجّله منفّذاً.',
    drDsrNoConsentWithdrawn:
      'لم تُسحب أي موافقة منذ وصل هذا الطلب. اسحب الموافقة التي طلب صاحبها سحبها، ثم سجّله منفّذاً.',
    drDsrConsentNotOfThisRequest:
      'لا يمكن سحب هذه الموافقة من هذا الطلب. افتح الطلب من جديد لترى موافقات صاحبه.',
    drDsrIdentityNotVerifiedYet:
      'لم تُسجَّل هوية صاحب الطلب بعد. تحقّق منها وسجّل ذلك أولاً.',
    drDsrCopyIsForAccessOnly:
      'نسخة البيانات لطلب الاطلاع فقط. هذا الطلب من نوع آخر.',
    drDsrCopyNeedsACustomer:
      'صاحب هذا الطلب شخص مؤمَّن عليه في ملف عميل آخر، فلا تُجهَّز له نسخة من هنا. اكتب له بياناته وسلّمها إليه بيدك.',
    drOfficeExportNeedsAReason:
      'اكتب لماذا تُؤخذ نسخة من بيانات المكتب كلها، بعشرة أحرف على الأقل.',
    drOfficeExportAlreadyRunning:
      'هناك نسخة قيد التجهيز الآن. انتظر حتى تنتهي، ثم اطلب غيرها.',
    drOfficeExportNotReady:
      'هذه النسخة لم تكتمل، فلا يُنزَّل منها شيء. اطلب نسخة جديدة.',
    drOfficeExportNoLongerAvailable:
      'انتهت مدّة تنزيل هذه النسخة في {until}. اطلب نسخة جديدة.',
    drOfficeExportDaysOutOfRange: 'اختر مدّة بين {least} و{most} يوماً.',
    drOfficeExportEmptiedByErasure:
      'أُفرغت هذه النسخة لأن بيانات عميل مُحيت بعد أخذها. اطلب نسخة جديدة.',
    navOfficeCopy: 'نسخة بيانات المكتب',
    drTypeRestriction: 'إخفاء بياناته',
    drTypeWithdrawal: 'سحب موافقة',
    drPurposeLongerKeeping: 'حفظ البيانات مدّة أطول',
    drConfirmHeading: 'أكّد أنك أنت',
    drConfirmIntro:
      'مضى وقت على دخولك، وهذا الطلب يحتاج تأكيداً قبل أن يكتمل. أدخل كلمة مرورك ورمز تطبيق المصادقة.',
    drConfirmSubmit: 'أكّد وأكمل',
    drConfirmNotGiven:
      'لم يكتمل الطلب لأن التأكيد لم يُدخَل. أعد المحاولة وأكّد أنك أنت.',
    drConfirmError:
      'لم يُقبل التأكيد. تحقّق من كلمة المرور والرمز، ثم حاول من جديد.',
    drDownloadError: 'تعذّر تنزيل الملف. حاول من جديد بعد قليل.',
    drDsrOpen: 'افتح الطلب',
    drDsrBack: 'كل الطلبات',
    drDsrLoadError: 'تعذّر فتح هذا الطلب. حاول من جديد بعد قليل.',
    drDsrRefusalAct: 'معالجة طلبات أصحاب البيانات',
    drDsrActError: 'لم يُحفظ ما فعلته. حاول من جديد بعد قليل.',
    drDsrFrom: 'صاحب الطلب',
    drDsrCustomerNumber: 'عميل رقم {الرقم}',
    drDsrCustomerErased: 'مُحيت بياناته',
    drDsrInsured: 'شخص مؤمَّن عليه في ملف عميل',
    drDsrReceived: 'وصل في',
    drDsrDue: 'آخر يوم للرد',
    drDsrStatus: 'حالته',
    drDsrVerifyFirst: 'تحقّق أولاً من أن صاحب الطلب هو نفسه، ثم سجّل ذلك هنا.',
    drDsrStartNext: 'الهوية مؤكّدة. ابدأ العمل على الطلب.',
    drDsrCopyHeading: 'نسخة من بياناته',
    drDsrCopyWhat:
      'ملف Excel بالعربية فيه كل ما يحفظه المكتب عنه، وأرقامه مكتوبة كاملة لأن النسخة له. أقسامه واحدة لكل العملاء:',
    drDsrCopyGive:
      'سلّمها إليه بيدك أو أرسلها إلى عنوانه المسجَّل. ويُسجَّل اسم من ينزّلها ووقت التنزيل.',
    drDsrCopyAfterIdentity: 'تُنزَّل النسخة بعد تسجيل التحقّق من هويته.',
    drDsrCopyDownload: 'نزّل نسخته',
    drDsrCopyTaken: 'نُزّلت في {التاريخ}',
    drDsrCopyFileName: 'نسخة-بيانات-العميل-{الرقم}.xlsx',
    drDsrCorrectHeading: 'تصحيح بياناته',
    drDsrCorrectHow:
      'افتح ملفه واضغط زر التصحيح، ثم اختر هذا الطلب في خانة الطلب. هكذا يُحفظ التصحيح جواباً عليه.',
    drDsrCorrectOpen: 'افتح ملف العميل',
    drDsrCorrectCount: 'تصحيحات سُجّلت على هذا الطلب: {العدد}',
    drDsrEraseHeading: 'هل يُمحى ملفه الآن؟',
    drDsrEraseLaw:
      'يُلزم القانون المكتب بحفظ سجلات العميل {السنوات} سنوات بعد انتهاء علاقته به. طلب المحو لا يقصّر هذه المدّة، ولا يستطيع أحد في المكتب تجاوزها.',
    drDsrEraseNotDue:
      'لم يحن موعد محو ملفه بعد. اكتب له ذلك، وسجّل النتيجة هنا. وعندما يحين الموعد يظهر اسمه في صفحة الحفظ والمحو، فيُمحى بموافقة شخصين.',
    drDsrEraseDue:
      'حان موعد محو ملفه. رشّحه للمحو من صفحة الحفظ والمحو، ثم عُد إلى هنا بعد أن يُمحى.',
    drDsrEraseHold:
      'على ملفه وقفٌ بسبب محكمة أو نزاع قائم. لا يُمحى منه شيء حتى يُرفع.',
    drDsrEraseDone: 'مُحيت بياناته. سجّل الطلب منفّذاً.',
    drDsrEraseOpenPage: 'افتح صفحة الحفظ والمحو',
    drDsrObjectHeading: 'إيقاف استعمال بياناته',
    drDsrObjectHow:
      'ما يوقفه النظام هو التسويق: اسحب موافقته على التسويق إن كانت سارية. ويبقى استعمال بياناته لخدمة وثائقه ومطالباته ولما يطلبه القانون.',
    drDsrHideHeading: 'إخفاء بياناته',
    drDsrHideHow:
      'تُسحب موافقته على التسويق، فلا يُرسل له المكتب عروضاً. ويبقى ملفه ظاهراً لمن يخدم وثائقه ومطالباته، فاشرح له ذلك في الجواب.',
    drDsrWithdrawHeading: 'الموافقة التي يريد سحبها',
    drDsrWithdrawHow: 'اسحب الموافقة التي ذكرها في طلبه، وحدها.',
    drDsrConsentStands: 'سارية منذ {التاريخ}',
    drDsrConsentWithdrawn: 'سُحبت في {التاريخ}',
    drDsrConsentRefused: 'رفضها وقت سؤاله',
    drDsrConsentNone: 'لا توجد موافقات مسجَّلة لصاحب هذا الطلب.',
    drDsrConsentTakeBack: 'اسحبها',
    drDsrConsentTakeBackBody:
      'تُسحب موافقة «{الموافقة}» من اليوم. لا تعود إلا إذا وافق صاحبها من جديد.',
    drDsrOutcomeHeading: 'النتيجة',
    drDsrOutcomeNone: 'لم تُسجَّل نتيجة لهذا الطلب بعد.',
    drDsrOutcomeChoose: 'اختر النتيجة',
    drDsrOutcomeDone: 'نُفِّذ',
    drDsrOutcomePartly: 'نُفِّذ بعضه',
    drDsrOutcomeRefused: 'رُفض',
    drDsrOutcomeReason: 'ماذا فُعل، ولماذا؟',
    drDsrOutcomeReasonHint:
      'هذا ما يُجاب به صاحب الطلب إذا سأل، وما يُعرض على الجهة الرقابية.',
    drDsrOutcomeKept: 'ما الذي يمنع تنفيذ الباقي؟',
    drDsrOutcomeKeptHint: 'مثلاً: مدّة حفظ ملف العميل لم تنتهِ.',
    drDsrOutcomeSave: 'سجّل النتيجة',
    drDsrOutcomeSaved:
      'سُجّلت النتيجة. بقي إغلاق الطلب، ويغلقه موظف آخر من قائمة الطلبات.',
    drDsrOutcomeBy: '{الاسم}، {التاريخ}',
    drTouchedCopy: 'أُعطي نسخة من بياناته',
    drTouchedDetails: 'صُحّحت بياناته',
    drTouchedFile: 'مُحي ملفه',
    drTouchedMarketing: 'سُحبت موافقته على التسويق',
    drTouchedConsent: 'سُحبت موافقة أخرى',
    drConsPurpose: 'الغرض الذي وافق عليه',
    drConsPurposeHint:
      'بكلام بسيط، مثلاً: ليجد مطالباته القديمة إذا عاد إلى المكتب.',
    drConsUntil: 'حتى أي يوم وافق؟',
    drConsUntilLine: 'حتى {التاريخ}',
    drConsEnded: 'انتهت مدّتها',
    drKeepHeading: 'عملاء وافقوا على حفظ ملفاتهم مدّة أطول',
    drKeepIntro:
      'ملف من انتهت علاقته بالمكتب يُمحى بعد مدّة حفظه. من وافق على مدّة أطول، تُمدَّد مدّة ملفه من هنا.',
    drKeepNone: 'لا توجد موافقة سارية على حفظ أطول',
    drKeepNoneNext:
      'تُسجَّل الموافقة من صفحة الموافقات، بغرض «حفظ البيانات مدّة أطول».',
    drKeepLoadError: 'تعذّر تحميل موافقات الحفظ. حاول من جديد بعد قليل.',
    drKeepColUntil: 'وافق حتى',
    drKeepButton: 'مدّد حفظ ملفه',
    drKeepAlready: 'حفظه ممدَّد',
    drKeepMonths: 'كم شهراً؟',
    drKeepMonthsHint: 'اتركها فارغة ليُحفظ حتى آخر يوم وافق عليه.',
    drKeepNote: 'لماذا يُحفظ مدّة أطول؟',
    drKeepSaved: 'مُدّد حفظ ملفه.',
    drKeepError: 'لم يُسجَّل التمديد. حاول من جديد بعد قليل.',
    drKeepWhich: 'موافقة أي عميل؟',
    drKeepWhichChoose: 'اختر العميل',
    drKeepWhichNone: 'لا يوجد بين أصحاب هذه السجلات من وافق على حفظ أطول.',
    drOcIntro:
      'نسخة كاملة من بيانات مكتبك، تأخذها إذا أراد المكتب الانتقال إلى نظام آخر أو حفظ نسخة عنده.',
    drOcRefusalAct: 'أخذ نسخة من بيانات المكتب',
    drOcLoadError: 'تعذّر تحميل هذه الصفحة. حاول من جديد بعد قليل.',
    drOcActError: 'لم يُحفظ ما طلبته. حاول من جديد بعد قليل.',
    drOcHoldsHeading: 'ما الذي في النسخة',
    drOcHoldsIntro:
      'كل ما سجّله مكتبك في هذه الأقسام. أرقام الهويات والهواتف فيها كاملة، فاحفظها في مكان آمن.',
    drOcFilesLine:
      'ومعها الملفات المرفوعة. التقارير الطبية تُذكر في القائمة ولا تُسلَّم. وإذا كانت الملفات كثيرة جداً ذُكرت كلها في القائمة فقط.',
    drOcEnglishNames:
      'أسماء الجداول داخل الملفات بالإنجليزية ليقرأها أي نظام، وملف «المحتويات» يشرحها بالعربية.',
    drOcNeverHeading: 'ما لا يدخل أي نسخة',
    drOcLeftSignIn: 'كلمات المرور ورموز الدخول وأجهزة الدخول وروابط العملاء.',
    drOcLeftSuspicion:
      'سجلّ الاشتباه وتنبيهات مراقبة العمليات. لا تدخل نسخة أي مكتب، سواء كان فيها شيء أم كانت فارغة، ومعها ما بُحث عنه في سجلّ الأعمال.',
    drOcLeftCompany: 'ما تكتبه شركات التأمين لنفسها على بوابتها.',
    drOcLeftCopies: 'النسخ التي أُخذت من قبل.',
    drOcRecorded:
      'يُسجَّل اسم من يطلب النسخة واسم من ينزّل أي جزء منها، مع الوقت.',
    drOcSettingsHeading: 'شكل النسخة ومدّة تنزيلها',
    drOcSettingsNow: '{الشكل}. تبقى للتنزيل {الأيام} يوماً.',
    drOcFormat: 'شكل الملفات',
    drOcFormatExcel: 'ملفات Excel',
    drOcFormatCsv: 'ملفات CSV النصّية، ويقرؤها أي نظام',
    drOcDays: 'كم يوماً تبقى للتنزيل؟',
    drOcDaysHint: 'من يوم إلى 365 يوماً. يسري على النسخ الجديدة فقط.',
    drOcSettingsChange: 'غيّر الشكل أو المدّة',
    drOcSettingsSave: 'احفظ',
    drOcSettingsSaved: 'حُفظ، ويسري على النسخ الجديدة.',
    drOcNew: 'خذ نسخة جديدة',
    drOcReason: 'لماذا تُؤخذ النسخة؟',
    drOcReasonHint: 'يُحفظ مع النسخة ويراه كل من يفتح هذه الصفحة.',
    drOcStart: 'ابدأ تجهيز النسخة',
    drOcStarted: 'بدأ تجهيز النسخة. تابع عملك، وستجدها هنا عندما تكتمل.',
    drOcListHeading: 'النسخ التي أُخذت',
    drOcEmpty: 'لم تُؤخذ أي نسخة بعد',
    drOcEmptyNext: 'اضغط «خذ نسخة جديدة» عندما يحتاجها المكتب.',
    drOcRunning: 'قيد التجهيز',
    drOcReady: 'جاهزة للتنزيل',
    drOcFailed: 'توقّفت قبل أن تكتمل',
    drOcExpired: 'انتهت مدّة تنزيلها',
    drOcEmptied: 'أُفرغت',
    drOcFailedNext: 'لا يُنزَّل منها شيء. خذ نسخة جديدة.',
    drOcEmptiedWhy:
      'مُحيت بيانات عميل بعد أخذها، فأُفرغت حتى لا تبقى بياناته فيها. خذ نسخة جديدة.',
    drOcAskedBy: 'طلبها {الاسم} في {التاريخ}',
    drOcUntil: 'تُنزَّل حتى {التاريخ}',
    drOcCounts: 'السجلات: {السجلات}. الملفات المرفقة: {المسلمة} من {المذكورة}.',
    drOcPartContents: 'المحتويات (ابدأ به)',
    drOcPartData: 'البيانات، ملف {الرقم}',
    drOcPartFiles: 'الملفات المرفوعة، مجموعة {الرقم}',
    drOcPartFile: 'ملف مرفوع كبير {الرقم}',
    drOcDownload: 'نزّل',
    drAreaOffice: 'المكتب وفروعه وإعداداته',
    drAreaStaff: 'الموظفون وصلاحياتهم',
    drAreaLicences: 'التراخيص والبنك المركزي',
    drAreaCustomers: 'العملاء',
    drAreaLeads: 'العملاء المحتملون',
    drAreaKyc: 'اعرف عميلك وفحص القوائم',
    drAreaNeeds: 'الاحتياجات والبرامج',
    drAreaInsurers: 'شركات التأمين',
    drAreaQuotes: 'طلبات الأسعار والعروض',
    drAreaPolicies: 'الوثائق والتجديدات',
    drAreaClaims: 'المطالبات',
    drAreaMoney: 'المال والعمولات',
    drAreaComplaints: 'الشكاوى والطلبات',
    drAreaMandates: 'التفويضات والوسطاء الآخرون',
    drAreaPrivacy: 'حماية البيانات',
    drAreaRetention: 'مدد الحفظ والمحو',
    drAreaCompliance: 'الالتزام والمخاطر',
    drAreaHistory: 'سجلّ الأعمال والملفات',
    drDsrCopyInsured:
      'صاحب الطلب مؤمَّن عليه في ملف عميل، ولا ملف له وحده. اجمع بياناته من وثائق ذلك العميل، وسلّمه ما يخصّه هو فقط.',
    drDsrEraseInsured:
      'صاحب الطلب مؤمَّن عليه في ملف عميل، فبياناته تُمحى مع ملف ذلك العميل ولا تُمحى قبله.',
    drOcRunningNote:
      'قد تطول إذا كان في المكتب ملفات كثيرة. يمكنك ترك الصفحة والعودة إليها.',
    drOcFilesOnlyListed:
      'الملفات المرفوعة كثيرة، فذُكرت في القائمة ولم تُسلَّم. اطلبها ممن يشغّل النظام.',
    drDsrPageWhat:
      'ما طلبه العميل بشأن بياناته، وما يفعله المكتب لطلبه، وجوابه المكتوب مع سببه.',
    drDocOfficeCopy: 'نسخة من بيانات المكتب',
    drRefExtensionNeedsMonths:
      'اكتب عدد الأشهر التي يُحفظ فيها السجل زيادة على مدّته.',
  },
  EN: {
    drConsentLongerKeepingNeedsPurpose:
      'Write what the customer agreed his data is kept for, in ten characters at least.',
    drConsentLongerKeepingNeedsPeriod:
      'Choose the day the customer’s agreement ends. It is a day after today.',
    drConsentLongerKeepingIsForACustomer:
      'Agreement to longer keeping is taken from a customer only. Choose the customer.',
    drConsentPeriodOnlyForLongerKeeping:
      'The written purpose and the end day belong to an agreement to longer keeping only. Leave them empty for any other purpose.',
    drExtensionConsentNotUsable:
      'This agreement cannot be used to keep the data longer: it was withdrawn, it has ended, or it was taken for something else. Take a new one from the customer.',
    drExtensionConsentOfAnotherCustomer:
      'The list holds records that are not this customer’s. One customer’s agreement does not lengthen the keeping of another’s records.',
    drExtensionBeyondConsent:
      'The customer agreed to keeping until {until} only. Choose a period that ends on or before that day.',
    drDsrOutcomeNeedsAReason:
      'Write what was done about this request and why, in ten characters at least.',
    drDsrErasureNotDoneYet:
      'The customer’s file has not been erased yet, so the request is not recorded as done. Record that the file stays until its keeping period ends, or answer the request in part.',
    drDsrMarketingConsentStands:
      'The customer’s agreement to marketing still stands. Withdraw it on this request’s page first, then record the request as done.',
    drDsrNoConsentWithdrawn:
      'No agreement has been withdrawn since this request arrived. Withdraw the one that was asked for, then record the request as done.',
    drDsrConsentNotOfThisRequest:
      'This agreement cannot be withdrawn from this request. Open the request again to see its owner’s agreements.',
    drDsrIdentityNotVerifiedYet:
      'The identity of whoever asked has not been recorded yet. Check it and record that first.',
    drDsrCopyIsForAccessOnly:
      'The copy of the data is for an access request only. This request is of another kind.',
    drDsrCopyNeedsACustomer:
      'This request is from a person insured on another customer’s file, so no copy is made for him here. Write out his data and hand it to him yourself.',
    drOfficeExportNeedsAReason:
      'Write why a copy of all the office’s data is taken, in ten characters at least.',
    drOfficeExportAlreadyRunning:
      'A copy is being made now. Wait until it ends, then ask for another.',
    drOfficeExportNotReady:
      'This copy did not reach its end, so nothing of it is downloaded. Ask for a new one.',
    drOfficeExportNoLongerAvailable:
      'The days for downloading this copy ended on {until}. Ask for a new one.',
    drOfficeExportDaysOutOfRange:
      'Choose a period between {least} and {most} days.',
    drOfficeExportEmptiedByErasure:
      'This copy was emptied because a customer’s data was erased after it was taken. Ask for a new one.',
    navOfficeCopy: 'The office’s data copy',
    drTypeRestriction: 'Hiding his data',
    drTypeWithdrawal: 'Withdrawing a consent',
    drPurposeLongerKeeping: 'Keeping the data longer',
    drConfirmHeading: 'Confirm it is you',
    drConfirmIntro:
      'You signed in a while ago and this request needs a confirmation before it goes on. Enter your password and your authenticator code.',
    drConfirmSubmit: 'Confirm and go on',
    drConfirmNotGiven:
      'The request did not go on because the confirmation was not given. Try again and confirm it is you.',
    drConfirmError:
      'The confirmation was not accepted. Check the password and the code, then try again.',
    drDownloadError: 'The file could not be downloaded. Try again in a moment.',
    drDsrOpen: 'Open the request',
    drDsrBack: 'All requests',
    drDsrLoadError: 'This request could not be opened. Try again in a moment.',
    drDsrRefusalAct: 'handle data subjects’ requests',
    drDsrActError: 'What you did was not saved. Try again in a moment.',
    drDsrFrom: 'Who asked',
    drDsrCustomerNumber: 'Customer number {الرقم}',
    drDsrCustomerErased: 'His data was erased',
    drDsrInsured: 'A person insured on a customer’s file',
    drDsrReceived: 'Received on',
    drDsrDue: 'Last day to answer',
    drDsrStatus: 'Its state',
    drDsrVerifyFirst:
      'First check that whoever asked is who he says, then record it here.',
    drDsrStartNext: 'The identity is confirmed. Start working on the request.',
    drDsrCopyHeading: 'A copy of his data',
    drDsrCopyWhat:
      'An Excel file in Arabic with everything the office keeps about him, his numbers in full because the copy is his. Its sections are the same for every customer:',
    drDsrCopyGive:
      'Hand it to him or send it to his recorded address. The name of whoever downloads it and the time are recorded.',
    drDsrCopyAfterIdentity:
      'The copy is downloaded after his identity is recorded as checked.',
    drDsrCopyDownload: 'Download his copy',
    drDsrCopyTaken: 'Downloaded on {التاريخ}',
    drDsrCopyFileName: 'customer-data-copy-{الرقم}.xlsx',
    drDsrCorrectHeading: 'Correcting his data',
    drDsrCorrectHow:
      'Open his file and press the correction button, then choose this request in the request box. The correction is then kept as its answer.',
    drDsrCorrectOpen: 'Open the customer’s file',
    drDsrCorrectCount: 'Corrections recorded on this request: {العدد}',
    drDsrEraseHeading: 'May his file be erased now?',
    drDsrEraseLaw:
      'The law obliges the office to keep a customer’s records for {السنوات} years after the relationship ends. A request to erase does not shorten this, and nobody in the office can go around it.',
    drDsrEraseNotDue:
      'The day to erase his file has not come. Write to him so, and record the outcome here. When it comes, his name appears on the retention page and he is erased with two people’s approval.',
    drDsrEraseDue:
      'The day to erase his file has come. Name him for erasure on the retention page, then come back here once he is erased.',
    drDsrEraseHold:
      'A court or an open dispute holds his file. Nothing of it is erased until the hold is lifted.',
    drDsrEraseDone: 'His data was erased. Record the request as done.',
    drDsrEraseOpenPage: 'Open the retention page',
    drDsrObjectHeading: 'Stopping the use of his data',
    drDsrObjectHow:
      'What the system stops is marketing: take back his marketing consent if it stands. His data is still used to serve his policies and claims and for what the law asks.',
    drDsrHideHeading: 'Hiding his data',
    drDsrHideHow:
      'His marketing consent is taken back, so the office sends him no offers. His file still shows for whoever serves his policies and claims, so explain that in the answer.',
    drDsrWithdrawHeading: 'The consent he wants to take back',
    drDsrWithdrawHow: 'Take back the consent he named, and only that one.',
    drDsrConsentStands: 'Stands since {التاريخ}',
    drDsrConsentWithdrawn: 'Taken back on {التاريخ}',
    drDsrConsentRefused: 'He refused it when asked',
    drDsrConsentNone: 'No consents are recorded for whoever asked.',
    drDsrConsentTakeBack: 'Take it back',
    drDsrConsentTakeBackBody:
      'The consent «{الموافقة}» is taken back from today. It returns only if he agrees again.',
    drDsrOutcomeHeading: 'The outcome',
    drDsrOutcomeNone: 'No outcome is recorded for this request yet.',
    drDsrOutcomeChoose: 'Choose the outcome',
    drDsrOutcomeDone: 'Done',
    drDsrOutcomePartly: 'Partly done',
    drDsrOutcomeRefused: 'Refused',
    drDsrOutcomeReason: 'What was done, and why?',
    drDsrOutcomeReasonHint:
      'This is what whoever asked is answered with, and what the regulator is shown.',
    drDsrOutcomeKept: 'What prevents doing the rest?',
    drDsrOutcomeKeptHint:
      'For example: the customer’s file is still inside its keeping period.',
    drDsrOutcomeSave: 'Record the outcome',
    drDsrOutcomeSaved:
      'The outcome is recorded. The request is still to be closed, by another employee, from the list of requests.',
    drDsrOutcomeBy: '{الاسم}, {التاريخ}',
    drTouchedCopy: 'He was given a copy of his data',
    drTouchedDetails: 'His details were corrected',
    drTouchedFile: 'His file was erased',
    drTouchedMarketing: 'His marketing consent was taken back',
    drTouchedConsent: 'Another consent was taken back',
    drConsPurpose: 'What he agreed to',
    drConsPurposeHint:
      'In simple words, for example: so that he finds his old claims if he returns to the office.',
    drConsUntil: 'Until which day did he agree?',
    drConsUntilLine: 'Until {التاريخ}',
    drConsEnded: 'Its period has ended',
    drKeepHeading: 'Customers who agreed to longer keeping of their files',
    drKeepIntro:
      'The file of a customer whose relationship ended is erased after its keeping period. For whoever agreed to longer, the period is extended here.',
    drKeepNone: 'No agreement to longer keeping stands today',
    drKeepNoneNext:
      'The agreement is recorded on the consents page, for the purpose «Keeping the data longer».',
    drKeepLoadError:
      'The agreements to longer keeping could not be loaded. Try again in a moment.',
    drKeepColUntil: 'Agreed until',
    drKeepButton: 'Keep his file longer',
    drKeepAlready: 'Kept longer',
    drKeepMonths: 'How many months?',
    drKeepMonthsHint:
      'Leave it empty to keep it until the last day he agreed to.',
    drKeepNote: 'Why is it kept longer?',
    drKeepSaved: 'His file is kept longer.',
    drKeepError: 'The extension was not recorded. Try again in a moment.',
    drKeepWhich: 'Which customer’s agreement?',
    drKeepWhichChoose: 'Choose the customer',
    drKeepWhichNone:
      'None of the people these records belong to agreed to longer keeping.',
    drOcIntro:
      'A full copy of your office’s data, taken when the office moves to another system or wants a copy of its own.',
    drOcRefusalAct: 'take a copy of the office’s data',
    drOcLoadError: 'This page could not be loaded. Try again in a moment.',
    drOcActError: 'What you asked for was not saved. Try again in a moment.',
    drOcHoldsHeading: 'What is in the copy',
    drOcHoldsIntro:
      'Everything your office recorded in these sections. Identity numbers and telephones are in full, so keep it in a safe place.',
    drOcFilesLine:
      'The uploaded files come with it. Medical reports are listed and not handed over. When the files are too many, all of them are listed only.',
    drOcEnglishNames:
      'The table names inside the files are in English so that any system reads them, and the «contents» file explains them in Arabic.',
    drOcNeverHeading: 'What no copy holds',
    drOcLeftSignIn:
      'Passwords, sign-in codes, sign-in devices and customers’ links.',
    drOcLeftSuspicion:
      'The suspicion register and the monitoring alerts. They are in no office’s copy, whether they hold anything or are empty, nor is what was searched for in the history of acts.',
    drOcLeftCompany:
      'What insurance companies write for themselves on their portal.',
    drOcLeftCopies: 'The copies taken before.',
    drOcRecorded:
      'The name of whoever asks for a copy and of whoever downloads any part of it is recorded, with the time.',
    drOcSettingsHeading: 'The copy’s format and how long it can be downloaded',
    drOcSettingsNow: '{الشكل}. It can be downloaded for {الأيام} days.',
    drOcFormat: 'The files’ format',
    drOcFormatExcel: 'Excel files',
    drOcFormatCsv: 'CSV text files that any system reads',
    drOcDays: 'How many days can it be downloaded?',
    drOcDaysHint: 'From one day to 365. It applies to new copies only.',
    drOcSettingsChange: 'Change the format or the days',
    drOcSettingsSave: 'Save',
    drOcSettingsSaved: 'Saved. It applies to new copies.',
    drOcNew: 'Take a new copy',
    drOcReason: 'Why is the copy taken?',
    drOcReasonHint:
      'It is kept with the copy and seen by everybody who opens this page.',
    drOcStart: 'Start making the copy',
    drOcStarted:
      'The copy is being made. Go on with your work; you will find it here when it is ready.',
    drOcListHeading: 'Copies taken',
    drOcEmpty: 'No copy has been taken yet',
    drOcEmptyNext: 'Press «Take a new copy» when the office needs one.',
    drOcRunning: 'Being made',
    drOcReady: 'Ready to download',
    drOcFailed: 'Stopped before its end',
    drOcExpired: 'Its download days are over',
    drOcEmptied: 'Emptied',
    drOcFailedNext: 'Nothing of it is downloaded. Take a new copy.',
    drOcEmptiedWhy:
      'A customer’s data was erased after it was taken, so it was emptied and his data does not stay in it. Take a new copy.',
    drOcAskedBy: 'Asked for by {الاسم} on {التاريخ}',
    drOcUntil: 'Can be downloaded until {التاريخ}',
    drOcCounts: 'Records: {السجلات}. Attached files: {المسلمة} of {المذكورة}.',
    drOcPartContents: 'Contents (start here)',
    drOcPartData: 'Data, file {الرقم}',
    drOcPartFiles: 'Uploaded files, bundle {الرقم}',
    drOcPartFile: 'Large uploaded file {الرقم}',
    drOcDownload: 'Download',
    drAreaOffice: 'The office, its branches and settings',
    drAreaStaff: 'Employees and what they may do',
    drAreaLicences: 'Licences and the Central Bank',
    drAreaCustomers: 'Customers',
    drAreaLeads: 'Leads',
    drAreaKyc: 'Know your customer and list screening',
    drAreaNeeds: 'Needs and programmes',
    drAreaInsurers: 'Insurance companies',
    drAreaQuotes: 'Requests for quotation and offers',
    drAreaPolicies: 'Policies and renewals',
    drAreaClaims: 'Claims',
    drAreaMoney: 'Money and commissions',
    drAreaComplaints: 'Complaints and requests',
    drAreaMandates: 'Mandates and other brokers',
    drAreaPrivacy: 'Data protection',
    drAreaRetention: 'Keeping periods and erasure',
    drAreaCompliance: 'Compliance and risk',
    drAreaHistory: 'The history of acts, and the files',
    drDsrCopyInsured:
      'Whoever asked is insured on a customer’s file and has no file of his own. Collect his data from that customer’s policies, and give him only what is his.',
    drDsrEraseInsured:
      'Whoever asked is insured on a customer’s file. His data is erased with that customer’s file and not before it.',
    drOcRunningNote:
      'It may take a while when the office has many files. You can leave this page and come back.',
    drOcFilesOnlyListed:
      'There are too many uploaded files, so they are listed and not handed over. Ask whoever runs the system for them.',
    drDsrPageWhat:
      'What the customer asked about his data, what the office does for it, and the written answer with its reason.',
    drDocOfficeCopy: 'A copy of the office’s data',
    drRefExtensionNeedsMonths:
      'Write how many months the record is kept beyond its period.',
  },
} as const;
