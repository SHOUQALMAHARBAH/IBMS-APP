/**
 * THE CLOSING STAGE, FIRST PART — what the owner asked for from the first day and the system did not have yet
 * (owner decision 252).
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md`.
 */
export const CLOSING_1 = {
  AR: {
    c1InvoiceUnnamed:
      'هذه فاتورة قديمة لملحق من ملاحق الوثيقة، ولا يُعرف أيّ ملحق. راجعها قبل أن تصدر فاتورة لملحق على هذه الوثيقة.',
    c1DrSystemQuestion:
      'لا يُحذف سؤال من أسئلة النظام، لأن التغطية المقترحة مبنية عليه. غيّر كلامه أو مكانه.',
    c1DrQuestionOrder:
      'هذا السؤال يظهر بعد جواب سؤال آخر، فيبقى تحته في الترتيب.',
    c1DrQuestionnaire: 'لم يصل الاستبيان كاملاً. حدّث الصفحة وأعد التعديل.',
    c1DrOptions: 'اكتب خيارين مختلفين على الأقل لهذا السؤال.',
    c1DrMeanwhile:
      'حفظ زميل لك نسخة جديدة من الاستبيان أثناء عملك. حدّث الصفحة لترى ما كتبه، ثم أعد تعديلك.',
    navNeedsQuestionnaire: 'أسئلة تقييم الاحتياجات',
    c1QIntro:
      'الأسئلة التي يسألها موظفك للعميل قبل أن يقترح له تغطية. أضف أسئلة مكتبك ورتّب الأسئلة وعدّل كلامها. التقييم السابق يبقى على الأسئلة التي سُئل بها.',
    c1QKindINDIVIDUAL: 'الأفراد',
    c1QKindCORPORATE: 'الشركات',
    c1QKinds: 'نوع العميل',
    c1QNew: '+ سؤال جديد',
    c1QNewHeading: 'سؤال جديد',
    c1QEditHeading: 'تعديل السؤال',
    c1QFromSystem: 'من النظام',
    c1QFromOffice: 'من مكتبك',
    c1QOptionalBadge: 'اختياري',
    c1QReworded: 'كلامه معدَّل',
    c1QOpens: 'يظهر بعد جواب «{السؤال}»',
    c1QUp: 'ارفع السؤال: {السؤال}',
    c1QDown: 'أنزل السؤال: {السؤال}',
    c1QEdit: 'تعديل',
    c1QStop: 'إيقاف',
    c1QReturn: 'إعادة السؤال',
    c1QStoppedHeading: 'أسئلة أوقفها المكتب ({العدد})',
    c1QCount: 'يُسأل العميل {العدد} سؤالاً بهذا الترتيب',
    c1QPromptAr: 'السؤال بالعربي',
    c1QPrompt: 'السؤال بالإنجليزي',
    c1QPromptHint: 'اختياري. إن تركته ظهر السؤال العربي في الشاشة الإنجليزية.',
    c1QSystemHint: 'كلامه الأصلي: {السؤال}',
    c1QHealthHint: 'لا تسأل هنا عن مرض أو حالة صحية.',
    c1QType: 'كيف يُجاب عنه',
    c1QChooseType: 'اختر نوع الجواب',
    c1QTypeBoolean: 'نعم أو لا',
    c1QTypeChoice: 'خيار واحد من قائمة',
    c1QTypeChoices: 'أكثر من خيار من قائمة',
    c1QTypeText: 'نص قصير',
    c1QTypeNumber: 'عدد',
    c1QTypeDate: 'تاريخ',
    c1QTypeMoney: 'مبلغ بالدينار',
    c1QOptions: 'الخيارات',
    c1QOptionsHint: 'اكتب كل خيار في سطر. خياران على الأقل.',
    c1QOptional: 'يجوز تركه بلا جواب',
    c1QPut: 'ضعه في الاستبيان',
    c1QKeep: 'اعتمد التعديل',
    c1QOwnWords: 'أعد كلامه الأصلي',
    c1QUnsaved:
      'عدّلت الاستبيان ولم تحفظه بعد. الموظفون ما زالوا يرون النسخة السابقة.',
    c1QSave: 'احفظ نسخة جديدة',
    c1QDiscard: 'تراجع عن التعديلات',
    c1QSaved: 'حُفظت النسخة {الرقم}. كل تقييم جديد يستعملها.',
    c1QVersions: 'نسخ الاستبيان',
    c1QVersion: 'النسخة {الرقم}',
    c1QVersionCurrent: 'المستعملة الآن',
    c1QVersionBy: 'كتبها {الموظف} يوم {التاريخ}',
    c1QVersionBySystem: 'أسئلة النظام كما جاءت، منذ يوم {التاريخ}',
    c1QVersionUsed: 'سُئل بها {العدد} تقييماً',
    c1QVersionUnused: 'لم يُسأل بها أحد بعد',
    c1QVersionOpen: 'اعرض أسئلتها',
    c1QLoadError: 'تعذّر فتح الاستبيان. حدّث الصفحة وحاول من جديد.',
    c1QSaveError: 'تعذّر حفظ الاستبيان. حاول من جديد.',
    c1QRefusal: 'تعديل أسئلة تقييم الاحتياجات',
    c1PaperButton: 'نزّل التقييم للطباعة',
    c1PaperError: 'تعذّر تجهيز الورقة. حاول من جديد.',
    c1SrLabel: 'ابحث عن عميل أو وثيقة أو مطالبة أو فاتورة أو طلب',
    c1SrPlaceholder: 'ابحث بالاسم أو الرقم',
    c1SrSHORT: 'اكتب ثلاثة أحرف على الأقل، أو رقم العميل كاملاً.',
    c1SrSearching: 'جارٍ البحث…',
    c1SrNothing: 'لا نتيجة بهذا الاسم أو الرقم بين ما تفتحه صلاحياتك.',
    c1SrNational:
      'لا يُبحث من هنا بالرقم الوطني. اكتب الاسم أو رقم العميل في مكتبك.',
    c1SrError: 'تعذّر البحث. حاول من جديد.',
    c1SrMore: 'يوجد غيرها. اكتب كلمة أخرى لتضييق البحث.',
    c1SrCount: '{العدد} نتيجة',
    c1SrKindCUSTOMER: 'عميل',
    c1SrKindPOLICY: 'وثيقة',
    c1SrKindCLAIM: 'مطالبة',
    c1SrKindINVOICE: 'فاتورة',
    c1SrKindAPPLICATION: 'طلب تأمين',
    c1SrCustomerNumber: 'رقمه في المكتب {الرقم}',
    c1SrNoNumber: 'بلا رقم بعد',
    c1SrKindREQUEST: 'طلب عروض',
    c1KindSearch: 'بحث في المكتب',
    c1KindQuestionnaire: 'أسئلة تقييم الاحتياجات',
    c1QNoneTitle: 'مكتبك لم يضف سؤالاً بعد',
    c1QNoneBody:
      'أضف من «+ سؤال جديد» ما يهمّ مكتبك أن يعرفه عن العميل. يُسأل بعد حفظ النسخة الجديدة.',
    c1DrCurAmount: 'أدخل المبلغ بالعملة التي دُفع بها.',
    c1DrCurSeen:
      'المقابل بالدينار {المقابل} والمستحق {المستحق}، والفرق {الفرق}. راجع المبلغ وسعر الصرف، وإن كانا صحيحين ضع إشارة على «اطّلعت على الفرق».',
    c1DrCurHeld:
      'الموجود من هذه العملة في حساب الأمانة {الموجود}. لا يُصرف أكثر منه.',
    c1DrCurRepeated: 'سُجِّل صرف بهذا المرجع من قبل.',
    c1DrCurPartner: 'الشيك لوسيط شريك يُكتب بالدينار.',
    c1CurAmount: 'المبلغ بتلك العملة',
    c1CurSeen: 'اطّلعت على الفرق، والمبلغ وسعر الصرف صحيحان',
    c1CurEqual: 'المقابل بالدينار {المبلغ}، بلا فرق.',
    c1CurGain:
      'المقابل بالدينار {المقابل} والمستحق {المستحق}. الفرق {الفرق} ربح للمكتب من سعر الصرف، ويُسجَّل وحده.',
    c1CurLoss:
      'المقابل بالدينار {المقابل} والمستحق {المستحق}. الفرق {الفرق} خسارة على المكتب من سعر الصرف، وتُسجَّل وحدها.',
    c1CurAtRate: '{المبلغ} بسعر {السعر}',
    c1CurChequeCollected:
      'هذا الشيك بعملة أخرى. أدخل سعر الصرف يوم حصّله البنك: يُقيَّد للعميل ما اتُّفق عليه يوم استُلم، والفرق يُسجَّل وحده.',
    c1CurHeading: 'العملات في الحساب',
    c1CurLead:
      'كل عملة وحدها كما هي في البنك، وبجانبها الدنانير التي قُبضت بها.',
    c1CurHeldDinars: 'قُبضت بـ {المبلغ}',
    c1CurExchange: 'سجِّل صرف عملة',
    c1CurExchangeIntro:
      'سجِّل هنا ما صرفه البنك من هذه العملة إلى الدينار. الموجود منها {الموجود}.',
    c1CurExchangeAmount: 'المبلغ المصروف',
    c1CurExchangeDinars: 'ما أعطاه البنك بالدينار',
    c1CurExchangeDone: 'سُجِّل الصرف بالسند {الرقم}.',
    c1CurExchangeFailed: 'تعذّر تسجيل الصرف. حاول مرة أخرى.',
    c1CurPurpose: 'صرف عملة إلى الدينار',
    c1CurDifference: 'فرق سعر الصرف',
    c1CurDifferenceBack: 'إلغاء فرق سعر الصرف',
    c1CurSide: 'سعر الصرف',
    m14lEvent_EXCHANGE_DIFFERENCE: 'فرق سعر الصرف',
    m14lEvent_EXCHANGE_DIFFERENCE_CANCELLED: 'إلغاء فرق سعر الصرف',
    m14lPart_GAIN: 'ربح من سعر الصرف',
    m14lPart_LOSS: 'خسارة من سعر الصرف',
    c1cpDrAsked:
      'طُلب دفع هذا القسط من قبل، والطلب ما زال مفتوحاً. أكمله قبل أن تطلب دفعة أخرى.',
    c1cpDrAnswered: 'أُجيب عن هذا الطلب من قبل. حدّث الصفحة لترى الجواب.',
    c1cpDrRefusalReason: 'اكتب سبب الرفض ليعرف من طلب الدفع ما عليه فعله.',
    c1cpDrNeedsApproval:
      'لم يوافق شخص ثانٍ على هذه الدفعة بعد. لا يُسجَّل الدفع قبل الموافقة.',
    c1cpDrPaid: 'هذه الدفعة مسجّلة من قبل ولها سندها.',
    c1cpDrBefore: 'يوم الدفع أسبق من يوم تحمّل المكتب لهذا القسط. صحّح اليوم.',
    c1cpDrNotCarried:
      'لم يتحمّل المكتب هذا القسط ديناً على العميل، فلا يدفعه من ماله.',
    c1cpDrDinars:
      'هذه الفاتورة ليست بالدينار، وما يدفعه المكتب عنها يُسجَّل بالدينار فقط.',
    c1cpDrNothing:
      'لم يبقَ من هذا القسط ما يدفعه المكتب: وصل إلى الشركة، أو دفعه العميل وماله في حساب الأمانة ويُحوَّل منه.',
    c1cpDrWentToOffice:
      'مال العميل عن هذا القسط انتقل إلى حساب المكتب، فلا يُدفع للشركة من حساب الأمانة. ادفعه من مال المكتب من شاشة «الأقساط غير المدفوعة».',
    c1cpKind: 'طلب دفع قسط حمله المكتب',
    c1cpPair: 'دفع قسط حمله المكتب: من طلبه ومن وافق عليه',
    c1cpNotifWaiting: 'طلبات دفع أقساط حملها المكتب تنتظر موافقتك',
    c1cpNotifToMake:
      'أقساط حملها المكتب وافق عليها شخص ثانٍ ولم يُسجَّل دفعها للشركة',
    c1cpHomeDecide: 'انظر في طلبات دفع الأقساط',
    c1cpHomePay: 'سجّل دفع الأقساط للشركات',
    c1cpTab: 'أقساط حملها المكتب',
    c1cpTile: 'أقساط حملها المكتب ولم تصل للشركة',
    c1cpNone: 'لا قسط حمله المكتب ينتظر دفعه للشركة',
    c1cpNoneNext:
      'يظهر القسط هنا بعد أن تسجّل في «على العملاء» أن المكتب حمله.',
    c1cpPayable: 'لم يصل الشركة بعد، وعلى المكتب أن يدفعه: {المبلغ}',
    c1cpPaidLine:
      'دفع المكتب للشركة {المبلغ} من ماله في {التاريخ}، بالسند {الرقم}',
    c1cpPaidCancelled: 'أُلغي هذا السند في {التاريخ}.',
    c1cpPaidReturned: 'رجع ما دُفع بهذا السند.',
    c1cpAsked: 'طلب {الموظف} دفع {المبلغ} للشركة في {التاريخ}:',
    c1cpApprovedToPay: 'وافق {الموظف} في {التاريخ}. حوّل المال ثم سجّل الدفع.',
    c1cpAskHeading: 'طلب دفع القسط للشركة من مال المكتب',
    c1cpAskIntro:
      'يُدفع من مال المكتب لا من حساب الأمانة، بعد موافقة شخص ثانٍ. ويبقى القسط ديناً على العميل.',
    c1cpReasonHint: 'لماذا يدفعه المكتب الآن. لا تكتب اسم عميل هنا.',
    c1cpAskSend: 'أرسل الطلب',
    c1cpAskDone: 'أُرسل الطلب، وينتظر موافقة شخص ثانٍ.',
    c1cpDecideHeading: 'قرار دفع القسط للشركة',
    c1cpApproveLabel: 'وافق على الدفع',
    c1cpApproveNote:
      'بعد موافقتك يُحوَّل المال من حساب المكتب، ثم يُسجَّل الدفع بسند.',
    c1cpRefuseNote: 'لا يُدفع شيء، ويمكن طلب الدفع مرة أخرى.',
    c1cpSecondPerson: 'أنت من طلب الدفع، فيقرره شخص آخر.',
    c1cpApprovedDone: 'تمت الموافقة. يُسجَّل الدفع بعد تحويل المال.',
    c1cpRefusedDone: 'رُفض الطلب، ولم يُدفع شيء.',
    c1cpPayHeading: 'تسجيل الدفع للشركة من مال المكتب',
    c1cpPayIntro:
      'سيُسجَّل دفع {المبلغ} من حساب المكتب للشركة، ويظهر لها في بوابتها كأي توريد.',
    c1cpPayDay: 'يوم خروج المال',
    c1cpPaySave: 'سجّل الدفع',
    c1cpPayDone: 'سُجّل الدفع بسند جديد، ووصل خبره إلى الشركة.',
    c1cpFailed: 'لم يتم ذلك. حاول مرة أخرى.',
    c1cpOfficeTitle: 'أقساط دفعها العملاء بعد أن وصلت الشركة من مال المكتب',
    c1cpOfficeIntro:
      'أخذت الشركة هذه الأقساط من عمولة المكتب أو دفعها المكتب لها من ماله، ثم دفعها العميل. هذا المال للمكتب. حوّله من حساب الأمانة إلى حساب المكتب، ثم سجّل التحويل هنا.',
    c1cpPaidByOffice: 'حمله المكتب في {التاريخ} ودفعه للشركة من ماله',
    c1cpInvoiceLine: 'دفع المكتب منه للشركة: {المبلغ}',
    c1cpMovement: 'قسط كان المكتب قد سدّده للشركة، نُقل إلى مال المكتب',
    c1DrOneTypeOrShared:
      'اختر نوع التأمين، أو اختر «مشترك بين النوعين» واكتب نسبة التأمين على الحياة.',
    c1DrShareNothing:
      'بهذه النسبة لا يبقى لأحد النوعين شيء. اكتب القيد لنوع واحد، أو غيّر النسبة.',
    c1DrOpeningChart:
      'دليل الحسابات فارغ. اكتب حسابات المكتب أولاً، ثم نزّل النموذج.',
    c1DrOpeningEmpty:
      'لا مبلغ في هذا الملف. اكتب رصيد كل حساب في عمود «مدين» أو «دائن».',
    c1DrOpeningAsked:
      'أرصدة البداية لهذا النوع تنتظر الموافقة. إذا كان فيها خطأ فارفضها أولاً.',
    c1DrOpeningStands:
      'أرصدة البداية لهذا النوع في الدفتر. لإدخالها من جديد اطلب عكس قيدها أولاً.',
    c1DrReopenAsked: 'طُلب فتح الشهر من قبل، وينتظر الموافقة.',
    c1DrAnswerCode:
      'الردّ على هذا الطلب ليس من صلاحياتك: فتح الشهر له صلاحيته، والموافقة على القيود لها صلاحيتها.',
    c1LedShared: 'مشترك بين النوعين',
    c1LedPercent: 'نسبة التأمين على الحياة %',
    c1LedPercentHint:
      'أكثر من صفر وأقل من 100، مثل 40 أو 33.5. والباقي للتأمينات العامة.',
    c1LedSplit: 'التأمينات العامة {العامة} · التأمين على الحياة {الحياة}',
    c1LedSharedBy: 'مشترك: {النسبة} للتأمين على الحياة',
    c1LedTwoEntries:
      'يصير قيدين عند الموافقة: التأمينات العامة {العامة} · التأمين على الحياة {الحياة}',
    c1LedOpening: 'أرصدة البداية',
    c1LedOpeningButton: 'أدخل أرصدة البداية من إكسل',
    c1LedOpeningIntro:
      'أرصدة حسابات المكتب يوم بدأ العمل على النظام. نزّل النموذج وفيه حسابات مكتبك، واكتب رصيد كل حساب في عمود «مدين» أو «دائن»، ثم ارفعه. يدخل الملف كله أو لا يدخل منه شيء.',
    c1LedOpeningOnce:
      'تدخل مرة واحدة لكل نوع تأمين. وإذا ظهر فيها خطأ بعد الموافقة عُكس قيدها وأُدخلت من جديد.',
    c1LedOpeningDebts:
      'لا تكتب هنا قسطاً قديماً سجّلته في صفحة الفواتير كرصيد سابق: ذاك يُقيَّد وحده.',
    c1LedOpeningTemplate: 'نموذج أرصدة البداية',
    c1LedOpeningDay: 'تاريخ الأرصدة',
    c1LedOpeningDayHint: 'آخر يوم قبل أن يبدأ المكتب عمله على النظام.',
    c1LedOpeningWhat: 'وصف القيد',
    c1LedOpeningText: 'أرصدة البداية يوم بدأ العمل على النظام',
    c1LedOpeningSend: 'أرسل الأرصدة للموافقة',
    c1LedOpeningSent: 'أُرسلت الأرصدة وتنتظر الموافقة.',
    c1LedOpeningAfterChart: 'بعد أن تكتب الحسابات أدخل أرصدتها',
    c1LedImpCodeMissing: 'لا رقم للحساب.',
    c1LedImpCodeUnknown: 'هذا الرقم ليس في دليل حسابات المكتب.',
    c1LedImpCodeTwice: 'هذا الحساب مكتوب في سطر قبله.',
    c1LedImpRetired: 'هذا الحساب موقوف.',
    c1LedImpGathers:
      'هذا الحساب يجمع حسابات تحته. اكتب الرصيد على الحسابات التي تحته.',
    c1LedImpBoth: 'في السطر مبلغ مدين ومبلغ دائن. اترك واحداً منهما.',
    c1LedImpAmount: 'المبلغ ليس رقماً موجباً بثلاث منازل عشرية على الأكثر.',
    c1LedRequestOpening: 'أرصدة البداية',
    c1LedRequestReopen: 'طلب فتح شهر {الشهر}',
    c1LedReopenSent: 'أُرسل الطلب. يُفتح الشهر بعد أن يوافق شخص آخر.',
    c1LedReopenWaits: 'طلب {الاسم} فتح شهر {الشهر}، وينتظر موافقة شخص آخر.',
    c1LedReopenSee: 'الطلبات التي تنتظر',
    c1LedReopenApprove: 'وافق على فتح الشهر',
    c1LedReopenRefuse: 'ارفض فتح الشهر',
    c1LedReopenApproveNote:
      'يُفتح الشهر فور موافقتك، ويمكن أن تدخله قيود من جديد. وإذا أُقفلت معه سنته المالية أُلغي قيد إقفالها بقيد عكسي.',
    c1LedReopenRefuseNote: 'يبقى الشهر مقفلاً، ويظهر السبب لمن طلب.',
    c1LedReopenRefusedDone: 'رُفض الطلب، وبقي الشهر مقفلاً.',
    c1LedWasReopened:
      'فُتح شهر {الشهر}: طلبه {الطالب} ووافق عليه {الاسم}، {الوقت}',
    c1LedReopenSecond: 'أنت من طلب فتح هذا الشهر. يوافق عليه شخص آخر.',
    c1DifOnList: 'الفرق بين هذه القائمة وكشف الشركة',
    c1DifOnStatement: 'الفرق بين هذا الكشف وقائمة «حسابات شركات التأمين»',
    c1DifWhat:
      'كشف الشركة يعدّ كل ما دفعه العملاء ولم يُورَّد بعد، ولو كانت الدفعة ناقصة. القائمة تعدّ الدفعة بعد أن تكتمل، لأنها تُورَّد كاملة.',
    c1DifNone: 'لا فرق بينهما الآن.',
    c1DifInStatement: 'في كشف الشركة',
    c1DifInList: 'في القائمة',
    c1DifBetween: 'الفرق',
    c1DifPartPaid: 'دفع العميل جزءاً من الدفعة، وتدخل القائمة حين تكتمل:',
    c1DifOpening:
      'رصيد من قبل النظام، والقائمة تعرضه وحده تحت «أرصدة البداية»:',
    c1DifForOffice:
      'خصمته الشركة من العمولة ثم دفعه العميل، فهو للمكتب وينتظر نقله من حساب الأمانة:',
    c1DifInsurerMoney: 'مال للشركة في حساب الأمانة لا تخصّه فاتورة:',
    c1DifOther: 'مبلغ يعدّه واحد منهما فقط لسبب آخر. راجع هذه الفاتورة:',
    c1DifOpenTransfers: 'افتح التوريد',
    c1DifOpenPapers: 'افتح السندات',
    c1DifOpenList: 'افتح قائمة حسابات شركات التأمين',
    c1DifShowAll: 'اعرض الكل ({العدد})',
    c1DifLoadError: 'تعذّر تحميل الفرق بين الرقمين — حاول مرة أخرى.',
    c1ReasonNoNames: 'لا تكتب اسم عميل هنا.',
    c1ShWhole: 'العمولة كاملةً قبل الضريبة',
    c1ShPartner: 'حصة الشريك',
    c1ShOffice: 'صافي المكتب',
    c1ShOfIt: 'منها حصة الشريك {الشريك}، وصافي المكتب {المكتب}',
    c1RegReview: 'راجع ما أدخلته قبل التسجيل',
    c1FixNeedsDifference:
      'هذه الوثيقة ليس فيها اختلاف ينتظر التصحيح الآن. افتحها من جديد لترى حالتها.',
    c1FixPortal:
      'هذه الوثيقة أصدرتها الشركة من بوابتها. أعدها إلى الشركة مع السبب لتصحّحها.',
    c1FixWho:
      'يصحّحها من يُصدر الوثائق: بعد أن تصحّح شركة التأمين ورقتها، يُسجَّل التصحيح من هنا ثم يُعاد التدقيق.',
    c1FixWhoPortal:
      'تصحّحها شركة التأمين: أعد الوثيقة إليها مع السبب، ويُعاد التدقيق حين تصل النسخة المصحّحة.',
    c1FixOpen: 'سجّل التصحيح',
    c1FixTitle: 'تصحيح التغطية بعد التدقيق',
    c1FixHint:
      'اكتب التغطية كما صارت في ورقة الشركة بعد التصحيح. يبقى ما كان قبلها في سجلّ الوثيقة.',
    c1FixPapers: 'ورقة الشركة المصحّحة',
    c1FixSaved: 'سُجّل التصحيح. تنتظر الوثيقة تدقيقاً جديداً.',
    c1VersionN: 'الإصدار {n}',
    c1ClaimNotified: 'سُجّل البلاغ عن المطالبة.',
    c1LegalSaved: 'حُفظت القيمة القانونية.',
    c1ReconNote: 'ملاحظة الإغلاق',
    c1ReconNoteHint: 'عشرة أحرف على الأقل: ما الذي حُلّ وكيف.',
    c1ReconResume: 'الحالة التي تعود إليها الفاتورة',
    c1ForgotSent:
      'إذا كان هذا البريد مسجَّلاً فقد أُرسل إليه رابط لتغيير كلمة المرور.',
    c1CodeNotProvider:
      'هذه الصلاحية من عمل مكاتب الوساطة، فلا تُعطى لدور عند مزوّد النظام.',
    c1EmployeeVersusUser:
      'الموظف هو الشخص نفسه: بياناته ومسمّاه وموافقة البنك المركزي عليه. المستخدم هو حساب الدخول إلى النظام. قد يكون الموظف بلا حساب.',
    c1AccessUntil: 'ينتهي الدخول يوم',
    c1AccessUntilHint:
      'لمن يحتاج الدخول مدة محدودة، كالمدقق الخارجي. يتوقف الحساب بنفسه بعد هذا اليوم، والمعتاد ألا تزيد المدة على تسعين يوماً.',
    c1AllLines: 'كل أنواع التأمين',
    c1PeriodMonth: 'الشهر',
    c1KycFile: 'الخطر وما ينقص الملف',
    c1KycMissing: 'ينقصه: {missing}.',
    c1CompanySuspended:
      'شركة التأمين هذه موقوفة على المنصّة الآن، فلا يُرسَل إليها طلب جديد. وثائقها ومطالباتها السابقة باقية كما هي.',
    c1HomeValues: 'أرقام على مكتبك أن يقرّرها',
    c1HomeValuesDo: 'قرّر الأرقام',
    c1HomeDurations: 'مُدد المكتب ما زالت كما جاءت مع النظام، ولم يراجعها أحد',
    c1HomeDurationsDo: 'راجع المُدد',
    c1HomeNoEvidence: 'طلبات عروض بناءً على طلب العميل، بلا مراسلة تثبته بعد',
    c1HomeNoEvidenceDo: 'أرفق المراسلة',
    c1NoEvidenceList:
      'إعفاءات «بناءً على طلب العميل» ما زالت بلا إثبات، وتبقى هنا حتى تُرفَق المراسلة:',
    c1AffectedLoading: 'يُحسب ما سيتأثّر…',
    c1AffectedUsers: 'أشخاص لن يستطيعوا الدخول: {count}',
    c1AffectedRequests: 'طلبات مفتوحة عبر البوابة ستقف: {count}',
    c1AffectedError: 'تعذّر حساب ما سيتأثّر. يمكنك المتابعة، أو حاول مرة أخرى.',
    c1RopaActivityHint: 'مثال: إصدار وثائق السيارات.',
    c1RopaPurposeHint: 'مثال: تنفيذ عقد التأمين مع العميل.',
    c1RopaDataHint:
      'مثال: الاسم، رقم الهاتف، البيانات الصحية. افصل بين كل واحد والذي بعده بفاصلة.',
    c1RopaRecipientsHint:
      'مثال: شركات التأمين، البنك المركزي. افصل بين كل واحد والذي بعده بفاصلة.',
    c1ClaimMoney: 'المبالغ',
    c1ClaimMoneyClaimed: 'المطلوب: {amount}',
    c1ClaimMoneyReceived: 'دفعته الشركة: {amount}',
    c1ClaimMoneyLeft: 'الباقي من قرارها: {amount}',
    c1ClaimMoneyAbove: 'دُفع أكثر من المطلوب',
    c1FeesHint: 'رسوم شركة التأمين كما هي مكتوبة في فاتورتها، لا أجر المكتب',
    c1ProspectToCustomer: 'افتح ملف عميل منه',
    c1ProspectOpenCustomer: 'افتح ملف العميل',
    c1ProspectCarried:
      'نقلنا ما هو مسجَّل عن العميل المرتقب: اسمه ونشاطه وعنوانه. راجعها وأكمل الباقي.',
    c1ProspectDraftWaiting:
      'عندك ملف لم يكتمل لعميل آخر، وهو المعروض هنا. أكمله أو امسحه أولاً، ثم افتح الملف من العميل المرتقب من جديد.',
    c1ProspectNotRead:
      'تعذّر نقل بيانات العميل المرتقب. اكتبها هنا، أو ارجع إليه — حاول مرة أخرى.',
    c1NewPermissions:
      'صلاحيات جديدة لم يقرّر مكتبك بعد لمن يعطيها: {names}. افتح صلاحيات الدور الذي تريده، فتجدها في قسمها وعليها علامة «جديدة».',
    c1MfaResetDone:
      'أُزيل المُصادِق عن هذا الحساب وأُنهيت جلساته المفتوحة. يدخل صاحبه بكلمة سرّه ثم يقرن تطبيقاً جديداً من «الأمان».',
    c1cpPaidTwice:
      'دفع المكتب هذا القسط للشركة، ثم دفعه العميل لها. على الشركة أن تردّ للمكتب {المبلغ}. متى ردّته، ألغِ سند الدفع من «السندات» في حساب الأمانة.',
    c1cpNothingLeft:
      'دفع العميل بعد الموافقة، فلم يبقَ على المكتب ما يدفعه للشركة.',
    c1QNewerVersion:
      'حفظ زميل نسخة أحدث، فلم تبقَ تعديلاتك التي لم تُحفظ. هذه هي الأسئلة كما هي الآن.',
  },
  EN: {
    c1InvoiceUnnamed:
      'An older invoice of one of this policy’s endorsements; which one is not known. Check it before you invoice an endorsement of this policy.',
    c1DrSystemQuestion:
      'A system question cannot be removed: the recommended cover is derived from it. Reword it or move it.',
    c1DrQuestionOrder:
      'This question is asked because of another’s answer, so it stays below it.',
    c1DrQuestionnaire:
      'The questionnaire did not arrive whole. Refresh the page and make the change again.',
    c1DrOptions: 'Write at least two different options for this question.',
    c1DrMeanwhile:
      'A colleague saved a newer version of the questionnaire meanwhile. Refresh the page to see it, then make your change again.',
    navNeedsQuestionnaire: 'Needs assessment questions',
    c1QIntro:
      'The questions your employee asks a customer before suggesting cover. Add your office’s own, order them and reword them. An earlier assessment keeps the questions it was asked.',
    c1QKindINDIVIDUAL: 'Individuals',
    c1QKindCORPORATE: 'Companies',
    c1QKinds: 'Kind of customer',
    c1QNew: '+ New question',
    c1QNewHeading: 'New question',
    c1QEditHeading: 'Edit the question',
    c1QFromSystem: 'System',
    c1QFromOffice: 'Your office',
    c1QOptionalBadge: 'Optional',
    c1QReworded: 'Reworded',
    c1QOpens: 'Asked because of the answer to “{السؤال}”',
    c1QUp: 'Move up: {السؤال}',
    c1QDown: 'Move down: {السؤال}',
    c1QEdit: 'Edit',
    c1QStop: 'Stop asking',
    c1QReturn: 'Ask it again',
    c1QStoppedHeading: 'Questions the office stopped ({العدد})',
    c1QCount: 'The customer is asked {العدد} questions in this order',
    c1QPromptAr: 'The question in Arabic',
    c1QPrompt: 'The question in English',
    c1QPromptHint:
      'Optional. Left empty, the Arabic question is shown on the English screen.',
    c1QSystemHint: 'Its original words: {السؤال}',
    c1QHealthHint: 'Do not ask about an illness or a state of health here.',
    c1QType: 'How it is answered',
    c1QChooseType: 'Choose the kind of answer',
    c1QTypeBoolean: 'Yes or no',
    c1QTypeChoice: 'One option from a list',
    c1QTypeChoices: 'Any number of options from a list',
    c1QTypeText: 'Short text',
    c1QTypeNumber: 'A number',
    c1QTypeDate: 'A date',
    c1QTypeMoney: 'An amount in dinars',
    c1QOptions: 'The options',
    c1QOptionsHint: 'Write each option on its own line. Two at least.',
    c1QOptional: 'It may be left unanswered',
    c1QPut: 'Put it in the questionnaire',
    c1QKeep: 'Keep the change',
    c1QOwnWords: 'Use its original words',
    c1QUnsaved:
      'You changed the questionnaire and have not saved it. Employees still see the earlier version.',
    c1QSave: 'Save a new version',
    c1QDiscard: 'Undo my changes',
    c1QSaved: 'Version {الرقم} is saved. Every new assessment uses it.',
    c1QVersions: 'Versions of the questionnaire',
    c1QVersion: 'Version {الرقم}',
    c1QVersionCurrent: 'In use now',
    c1QVersionBy: 'Written by {الموظف} on {التاريخ}',
    c1QVersionBySystem: 'The system’s questions as they came, since {التاريخ}',
    c1QVersionUsed: '{العدد} assessments were asked it',
    c1QVersionUnused: 'Nobody has been asked it yet',
    c1QVersionOpen: 'Show its questions',
    c1QLoadError:
      'The questionnaire could not be opened. Refresh the page and try again.',
    c1QSaveError: 'The questionnaire could not be saved. Try again.',
    c1QRefusal: 'change the needs-assessment questions',
    c1PaperButton: 'Download the assessment to print',
    c1PaperError: 'The paper could not be prepared. Try again.',
    c1SrLabel: 'Find a customer, policy, claim, invoice or application',
    c1SrPlaceholder: 'Search by name or number',
    c1SrSHORT: 'Type at least three letters, or a customer’s whole number.',
    c1SrSearching: 'Searching…',
    c1SrNothing:
      'Nothing by this name or number among what your permissions open.',
    c1SrNational:
      'A national number is not searched from here. Type the name, or the customer’s number in your office.',
    c1SrError: 'The search did not work. Try again.',
    c1SrMore: 'There are more. Type another word to narrow it.',
    c1SrCount: '{العدد} results',
    c1SrKindCUSTOMER: 'Customer',
    c1SrKindPOLICY: 'Policy',
    c1SrKindCLAIM: 'Claim',
    c1SrKindINVOICE: 'Invoice',
    c1SrKindAPPLICATION: 'Application',
    c1SrCustomerNumber: 'Number {الرقم} in the office',
    c1SrNoNumber: 'No number yet',
    c1SrKindREQUEST: 'Request for quotes',
    c1KindSearch: 'A search in the office',
    c1KindQuestionnaire: 'Needs assessment questions',
    c1QNoneTitle: 'Your office has not added a question yet',
    c1QNoneBody:
      'Add from “+ New question” what your office wants to know about a customer. It is asked once the new version is saved.',
    c1DrCurAmount: 'Enter the amount in the currency it was paid in.',
    c1DrCurSeen:
      'It comes to {المقابل} and settles {المستحق}: a difference of {الفرق}. Check the amount and the rate; if both are right, tick “I have seen the difference”.',
    c1DrCurHeld:
      'The trust account holds {الموجود} of this currency. No more than that can be exchanged.',
    c1DrCurRepeated: 'An exchange with this reference is recorded already.',
    c1DrCurPartner: 'A cheque to a partner broker is written in dinars.',
    c1CurAmount: 'Amount in that currency',
    c1CurSeen: 'I have seen the difference; the amount and the rate are right',
    c1CurEqual: 'It comes to {المبلغ}, with no difference.',
    c1CurGain:
      'It comes to {المقابل} and settles {المستحق}. The difference of {الفرق} is the office’s gain on exchange, and is recorded on its own.',
    c1CurLoss:
      'It comes to {المقابل} and settles {المستحق}. The difference of {الفرق} is the office’s loss on exchange, and is recorded on its own.',
    c1CurAtRate: '{المبلغ} at {السعر}',
    c1CurChequeCollected:
      'This cheque is in another currency. Enter the rate on the day the bank collected it: the customer is credited what was agreed the day it was taken, and the difference is recorded on its own.',
    c1CurHeading: 'Currencies in the account',
    c1CurLead:
      'Each currency on its own, as the bank holds it, with the dinars it was received for beside it.',
    c1CurHeldDinars: 'Received for {المبلغ}',
    c1CurExchange: 'Record an exchange',
    c1CurExchangeIntro:
      'Record here what the bank turned from this currency into dinars. {الموجود} of it is held.',
    c1CurExchangeAmount: 'Amount exchanged',
    c1CurExchangeDinars: 'Dinars the bank gave',
    c1CurExchangeDone: 'The exchange is recorded under voucher {الرقم}.',
    c1CurExchangeFailed: 'The exchange could not be recorded. Try again.',
    c1CurPurpose: 'Currency exchanged for dinars',
    c1CurDifference: 'Exchange difference',
    c1CurDifferenceBack: 'Exchange difference cancelled',
    c1CurSide: 'Exchange rate',
    m14lEvent_EXCHANGE_DIFFERENCE: 'Exchange difference',
    m14lEvent_EXCHANGE_DIFFERENCE_CANCELLED: 'Exchange difference cancelled',
    m14lPart_GAIN: 'Gain on exchange',
    m14lPart_LOSS: 'Loss on exchange',
    c1cpDrAsked:
      'Paying this premium was asked for already, and that request is still open. Finish it before asking again.',
    c1cpDrAnswered:
      'This request was answered already. Refresh the page to see the answer.',
    c1cpDrRefusalReason:
      'Write why it is refused, so whoever asked knows what to do.',
    c1cpDrNeedsApproval:
      'A second person has not approved this payment yet. It is recorded only after that.',
    c1cpDrPaid: 'This payment is recorded already and has its voucher.',
    c1cpDrBefore:
      'The day of payment is before the day the office took this premium on itself. Correct the day.',
    c1cpDrNotCarried:
      'The office did not take this premium on itself as the customer’s debt, so it does not pay it.',
    c1cpDrDinars:
      'This invoice is not in dinars, and what the office pays of it is recorded in dinars only.',
    c1cpDrNothing:
      'Nothing of this premium is left for the office to pay: the insurer has it, or the customer paid and his money goes from the trust account.',
    c1cpDrWentToOffice:
      'The customer’s money for this premium went to the office’s own account, so the insurer is not paid from the trust account. Pay it from the office’s money on the unpaid premiums screen.',
    c1cpKind: 'A request to pay a carried premium',
    c1cpPair: 'Paying a carried premium: who asked and who approved',
    c1cpNotifWaiting: 'Requests to pay carried premiums wait for your approval',
    c1cpNotifToMake: 'Carried premiums approved and not recorded as paid yet',
    c1cpHomeDecide: 'Look at the requests to pay premiums',
    c1cpHomePay: 'Record the payments to insurers',
    c1cpTab: 'Carried by the office',
    c1cpTile: 'Carried by the office and not with the insurer yet',
    c1cpNone: 'No carried premium waits to be paid to the insurer',
    c1cpNoneNext:
      'A premium appears here once it is recorded, under what customers owe, that the office carried it.',
    c1cpPayable: 'Not with the insurer yet, and the office’s to pay: {المبلغ}',
    c1cpPaidLine:
      'The office paid the insurer {المبلغ} of its own money on {التاريخ}, voucher {الرقم}',
    c1cpPaidCancelled: 'This voucher was cancelled on {التاريخ}.',
    c1cpPaidReturned: 'What this voucher paid came back.',
    c1cpAsked: '{الموظف} asked to pay the insurer {المبلغ} on {التاريخ}:',
    c1cpApprovedToPay:
      'Approved by {الموظف} on {التاريخ}. Send the money, then record the payment.',
    c1cpAskHeading: 'Ask to pay the insurer from the office’s money',
    c1cpAskIntro:
      'It is paid from the office’s own money and not the trust account, after a second person approves. The customer still owes the premium.',
    c1cpReasonHint:
      'Why the office pays it now. Do not write a customer’s name here.',
    c1cpAskSend: 'Send the request',
    c1cpAskDone: 'The request was sent and waits for a second person.',
    c1cpDecideHeading: 'Decide on paying the insurer',
    c1cpApproveLabel: 'Approve the payment',
    c1cpApproveNote:
      'After you approve, the money is sent from the office’s account, then recorded on a voucher.',
    c1cpRefuseNote: 'Nothing is paid, and it may be asked for again.',
    c1cpSecondPerson: 'You asked for this payment, so another person decides.',
    c1cpApprovedDone:
      'Approved. The payment is recorded once the money is sent.',
    c1cpRefusedDone: 'The request was refused, and nothing was paid.',
    c1cpPayHeading: 'Record the payment to the insurer',
    c1cpPayIntro:
      '{المبلغ} is recorded as paid to the insurer from the office’s account, and the insurer sees it in its portal like any transfer.',
    c1cpPayDay: 'The day the money left',
    c1cpPaySave: 'Record the payment',
    c1cpPayDone:
      'The payment is recorded on a new voucher, and the insurer was told.',
    c1cpFailed: 'That did not go through. Try again.',
    c1cpOfficeTitle:
      'Premiums customers paid after the insurer had them from the office’s money',
    c1cpOfficeIntro:
      'The insurer took these premiums off the office’s commission, or the office paid them itself, and the customer paid afterwards. This money is the office’s. Transfer it from the trust account to the office’s account, then record the transfer here.',
    c1cpPaidByOffice:
      'The office carried it on {التاريخ} and paid the insurer itself',
    c1cpInvoiceLine: 'Paid to the insurer by the office: {المبلغ}',
    c1cpMovement:
      'Premium the office had settled with the insurer, moved to the office’s money',
    c1DrOneTypeOrShared:
      'Choose the type of insurance, or “shared by both” and life insurance’s percentage.',
    c1DrShareNothing:
      'With this percentage nothing is left for one of the two types. Write the entry for one type, or change it.',
    c1DrOpeningChart:
      'The chart of accounts is empty. Write the office’s accounts first, then download the template.',
    c1DrOpeningEmpty:
      'There is no amount in this file. Write each balance under debit or credit.',
    c1DrOpeningAsked:
      'The opening balances of this type wait for approval. If they are wrong, have them refused first.',
    c1DrOpeningStands:
      'The opening balances of this type are in the ledger. To enter them again, ask for their entry to be reversed first.',
    c1DrReopenAsked:
      'Reopening the month was asked for already and waits for approval.',
    c1DrAnswerCode:
      'Answering this request is not among your permissions: reopening a month has its own, and approving entries has its own.',
    c1LedShared: 'Shared by both types',
    c1LedPercent: 'Life insurance’s share %',
    c1LedPercentHint:
      'Above 0 and below 100, such as 40 or 33.5. The rest is general insurance’s.',
    c1LedSplit: 'General {العامة} · Life {الحياة}',
    c1LedSharedBy: 'Shared: {النسبة} for life insurance',
    c1LedTwoEntries:
      'It becomes two entries when approved: general {العامة} · life {الحياة}',
    c1LedOpening: 'Opening balances',
    c1LedOpeningButton: 'Enter the opening balances from Excel',
    c1LedOpeningIntro:
      'The balances of the office’s accounts on the day it began working on the system. Download the template, which holds your own accounts, write each balance under debit or credit, and upload it. The whole file enters, or none of it.',
    c1LedOpeningOnce:
      'They enter once for each type of insurance. If a mistake shows after the approval, their entry is reversed and they are entered again.',
    c1LedOpeningDebts:
      'Do not write here an old premium you recorded on the invoices page as an earlier balance: that one is posted by itself.',
    c1LedOpeningTemplate: 'Opening balances template',
    c1LedOpeningDay: 'Date of the balances',
    c1LedOpeningDayHint:
      'The last day before the office began working on the system.',
    c1LedOpeningWhat: 'Description',
    c1LedOpeningText: 'Opening balances on the day work on the system began',
    c1LedOpeningSend: 'Send the balances for approval',
    c1LedOpeningSent: 'The balances were sent and wait for approval.',
    c1LedOpeningAfterChart:
      'Once the accounts are written, enter their balances',
    c1LedImpCodeMissing: 'It has no account number.',
    c1LedImpCodeUnknown:
      'This number is not in the office’s chart of accounts.',
    c1LedImpCodeTwice: 'This account is on an earlier line.',
    c1LedImpRetired: 'This account is retired.',
    c1LedImpGathers:
      'This account gathers others. Write the balance on the accounts under it.',
    c1LedImpBoth: 'It has both a debit and a credit amount. Leave one of them.',
    c1LedImpAmount:
      'The amount is not a positive number with at most three decimals.',
    c1LedRequestOpening: 'Opening balances',
    c1LedRequestReopen: 'A request to reopen {الشهر}',
    c1LedReopenSent:
      'The request was sent. The month opens once another person approves.',
    c1LedReopenWaits:
      '{الاسم} asked to reopen {الشهر}, and it waits for another person.',
    c1LedReopenSee: 'The requests that wait',
    c1LedReopenApprove: 'Approve reopening',
    c1LedReopenRefuse: 'Refuse reopening',
    c1LedReopenApproveNote:
      'The month opens as soon as you approve, and entries can be dated in it again. If its financial year closed with it, the closing entry is undone by a reversal.',
    c1LedReopenRefuseNote:
      'The month stays closed, and whoever asked sees the reason.',
    c1LedReopenRefusedDone:
      'The request was refused, and the month stays closed.',
    c1LedWasReopened:
      '{الشهر} was reopened: {الطالب} asked and {الاسم} approved, {الوقت}',
    c1LedReopenSecond:
      'You asked for this month to be reopened. Another person approves it.',
    c1DifOnList: 'How this list differs from the insurer’s statement',
    c1DifOnStatement:
      'How this statement differs from the insurer accounts list',
    c1DifWhat:
      'The statement counts everything customers paid that is not remitted yet, part-paid instalments included. The list counts an instalment once it is whole, because it is remitted whole.',
    c1DifNone: 'They do not differ now.',
    c1DifInStatement: 'In the statement',
    c1DifInList: 'In the list',
    c1DifBetween: 'Difference',
    c1DifPartPaid:
      'The customer paid part of the instalment; the list takes it when it is whole:',
    c1DifOpening:
      'Owed from before the system; the list shows it apart, under opening balances:',
    c1DifForOffice:
      'The insurer took it off the commission and the customer paid afterwards: it is the office’s own, waiting to leave the trust account:',
    c1DifInsurerMoney:
      'The insurer’s money in the trust account that no invoice explains:',
    c1DifOther:
      'Counted by one of the two only, for another reason. Check this invoice:',
    c1DifOpenTransfers: 'Open remittances',
    c1DifOpenPapers: 'Open the vouchers',
    c1DifOpenList: 'Open the insurer accounts list',
    c1DifShowAll: 'Show all ({العدد})',
    c1DifLoadError:
      'The difference between the two figures could not be loaded — try again.',
    c1ReasonNoNames: 'Do not write a customer’s name here.',
    c1ShWhole: 'The whole commission, before tax',
    c1ShPartner: 'The partner’s share',
    c1ShOffice: 'The office’s net',
    c1ShOfIt:
      'Of it the partner’s share {الشريك}, and the office’s net {المكتب}',
    c1RegReview: 'Check what you entered before registering',
    c1FixNeedsDifference:
      'This policy has no difference waiting to be put right now. Open it again to see where it stands.',
    c1FixPortal:
      'The company issued this policy through its portal. Return it to the company with the reason so it is corrected there.',
    c1FixWho:
      'Whoever issues policies puts it right: once the insurance company corrects its document, the correction is recorded here and the check is made again.',
    c1FixWhoPortal:
      'The insurance company puts it right: return the policy to it with the reason, and the check is made again when the corrected version arrives.',
    c1FixOpen: 'Record the correction',
    c1FixTitle: 'Put the cover right after the check',
    c1FixHint:
      "Write the cover as the company's corrected document has it. What it was before stays in the policy's history.",
    c1FixPapers: "The company's corrected document",
    c1FixSaved: 'The correction is recorded. The policy waits for a new check.',
    c1VersionN: 'Version {n}',
    c1ClaimNotified: 'The claim has been reported.',
    c1LegalSaved: 'The legal value is saved.',
    c1ReconNote: 'Closing note',
    c1ReconNoteHint: 'At least ten characters: what was settled and how.',
    c1ReconResume: 'The state the invoice goes back to',
    c1ForgotSent:
      'If that e-mail is registered, a link to change the password has been sent to it.',
    c1CodeNotProvider:
      'This permission belongs to the work of a brokerage office, so it cannot be given to a role of the provider.',
    c1EmployeeVersusUser:
      'An employee is the person: their details, job title and Central Bank approval. A user is the account that signs in to the system. An employee may have no account.',
    c1AccessUntil: 'Access ends on',
    c1AccessUntilHint:
      'For someone who needs access for a limited time, such as an external auditor. The account stops by itself after this day; ninety days is the usual most.',
    c1AllLines: 'All types of insurance',
    c1PeriodMonth: 'Month',
    c1KycFile: 'Risk, and what the file lacks',
    c1KycMissing: 'It lacks: {missing}.',
    c1CompanySuspended:
      'This insurance company is suspended on the platform now, so no new request is sent to it. Its earlier policies and claims stay as they are.',
    c1HomeValues: 'Figures your office has to decide',
    c1HomeValuesDo: 'Decide the figures',
    c1HomeDurations:
      'The office’s durations are still as they came with the system, and nobody has reviewed them',
    c1HomeDurationsDo: 'Review the durations',
    c1HomeNoEvidence:
      'Quote requests made at the customer’s request, with no message that proves it yet',
    c1HomeNoEvidenceDo: 'Attach the message',
    c1NoEvidenceList:
      'Exemptions “at the customer’s request” that still have no proof. They stay here until the message is attached:',
    c1AffectedLoading: 'Counting what this affects…',
    c1AffectedUsers: 'People who will not be able to sign in: {count}',
    c1AffectedRequests:
      'Open requests through the portal that will stop: {count}',
    c1AffectedError:
      'What this affects could not be counted. You can go on, or try again.',
    c1RopaActivityHint: 'For example: issuing motor policies.',
    c1RopaPurposeHint:
      'For example: carrying out the insurance contract with the customer.',
    c1RopaDataHint:
      'For example: name, phone number, health data. Put a comma between one and the next.',
    c1RopaRecipientsHint:
      'For example: insurance companies, the Central Bank. Put a comma between one and the next.',
    c1ClaimMoney: 'Amounts',
    c1ClaimMoneyClaimed: 'Claimed: {amount}',
    c1ClaimMoneyReceived: 'Paid by the insurer: {amount}',
    c1ClaimMoneyLeft: 'Left of its decision: {amount}',
    c1ClaimMoneyAbove: 'More was paid than was claimed',
    c1FeesHint:
      'The insurer’s own fees, as written on its invoice. Not the office’s fee',
    c1ProspectToCustomer: 'Open a customer file from it',
    c1ProspectOpenCustomer: 'Open the customer’s file',
    c1ProspectCarried:
      'What is recorded about the prospective customer was brought here: the name, the activity and the address. Check them and complete the rest.',
    c1ProspectDraftWaiting:
      'You have an unfinished file for another customer, shown here. Complete it or clear it first, then open the file from the prospective customer again.',
    c1ProspectNotRead:
      'The prospective customer’s data could not be brought here. Type it here, or go back to it — try again.',
    c1NewPermissions:
      'New permissions your office has not yet decided whom to give: {names}. Open the permissions of the role you want; each is in its section, marked “New”.',
    c1MfaResetDone:
      'The authenticator was removed from this account and its open sessions were ended. Its owner signs in with the password and pairs a new app from “Security”.',
    c1cpPaidTwice:
      'The office paid this premium to the insurer, and then the customer paid it too. The insurer owes the office {المبلغ} back. Once it is returned, cancel the payment voucher under «Papers» in the trust account.',
    c1cpNothingLeft:
      'The customer paid after the approval, so nothing is left for the office to pay the insurer.',
    c1QNewerVersion:
      'A colleague saved a newer version, so your unsaved changes were dropped. These are the questions as they stand now.',
  },
} as const;
