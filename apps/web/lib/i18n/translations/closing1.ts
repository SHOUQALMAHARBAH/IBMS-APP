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
    c1DrQuestionnaire:
      'لم يصل الاستبيان كاملاً. حدّث الصفحة وأعد التعديل.',
    c1DrOptions:
      'اكتب خيارين مختلفين على الأقل لهذا السؤال.',
    c1DrMeanwhile:
      'حفظ زميل لك نسخة جديدة من الاستبيان أثناء عملك. حدّث الصفحة لترى ما كتبه، ثم أعد تعديلك.',
    navNeedsQuestionnaire:
      'أسئلة تقييم الاحتياجات',
    c1QIntro:
      'الأسئلة التي يسألها موظفك للعميل قبل أن يقترح له تغطية. أضف أسئلة مكتبك ورتّب الأسئلة وعدّل كلامها. التقييم السابق يبقى على الأسئلة التي سُئل بها.',
    c1QKindINDIVIDUAL:
      'الأفراد',
    c1QKindCORPORATE:
      'الشركات',
    c1QKinds:
      'نوع العميل',
    c1QNew:
      '+ سؤال جديد',
    c1QNewHeading:
      'سؤال جديد',
    c1QEditHeading:
      'تعديل السؤال',
    c1QFromSystem:
      'من النظام',
    c1QFromOffice:
      'من مكتبك',
    c1QOptionalBadge:
      'اختياري',
    c1QReworded:
      'كلامه معدَّل',
    c1QOpens:
      'يظهر بعد جواب «{السؤال}»',
    c1QUp:
      'ارفع السؤال: {السؤال}',
    c1QDown:
      'أنزل السؤال: {السؤال}',
    c1QEdit:
      'تعديل',
    c1QStop:
      'إيقاف',
    c1QReturn:
      'إعادة السؤال',
    c1QStoppedHeading:
      'أسئلة أوقفها المكتب ({العدد})',
    c1QCount:
      'يُسأل العميل {العدد} سؤالاً بهذا الترتيب',
    c1QPromptAr:
      'السؤال بالعربي',
    c1QPrompt:
      'السؤال بالإنجليزي',
    c1QPromptHint:
      'اختياري. إن تركته ظهر السؤال العربي في الشاشة الإنجليزية.',
    c1QSystemHint:
      'كلامه الأصلي: {السؤال}',
    c1QHealthHint:
      'لا تسأل هنا عن مرض أو حالة صحية.',
    c1QType:
      'كيف يُجاب عنه',
    c1QChooseType:
      'اختر نوع الجواب',
    c1QTypeBoolean:
      'نعم أو لا',
    c1QTypeChoice:
      'خيار واحد من قائمة',
    c1QTypeChoices:
      'أكثر من خيار من قائمة',
    c1QTypeText:
      'نص قصير',
    c1QTypeNumber:
      'عدد',
    c1QTypeDate:
      'تاريخ',
    c1QTypeMoney:
      'مبلغ بالدينار',
    c1QOptions:
      'الخيارات',
    c1QOptionsHint:
      'اكتب كل خيار في سطر. خياران على الأقل.',
    c1QOptional:
      'يجوز تركه بلا جواب',
    c1QPut:
      'ضعه في الاستبيان',
    c1QKeep:
      'اعتمد التعديل',
    c1QOwnWords:
      'أعد كلامه الأصلي',
    c1QUnsaved:
      'عدّلت الاستبيان ولم تحفظه بعد. الموظفون ما زالوا يرون النسخة السابقة.',
    c1QSave:
      'احفظ نسخة جديدة',
    c1QDiscard:
      'تراجع عن التعديلات',
    c1QSaved:
      'حُفظت النسخة {الرقم}. كل تقييم جديد يستعملها.',
    c1QVersions:
      'نسخ الاستبيان',
    c1QVersion:
      'النسخة {الرقم}',
    c1QVersionCurrent:
      'المستعملة الآن',
    c1QVersionBy:
      'كتبها {الموظف} يوم {التاريخ}',
    c1QVersionBySystem:
      'أسئلة النظام كما جاءت، منذ يوم {التاريخ}',
    c1QVersionUsed:
      'سُئل بها {العدد} تقييماً',
    c1QVersionUnused:
      'لم يُسأل بها أحد بعد',
    c1QVersionOpen:
      'اعرض أسئلتها',
    c1QLoadError:
      'تعذّر فتح الاستبيان. حدّث الصفحة وحاول من جديد.',
    c1QSaveError:
      'تعذّر حفظ الاستبيان. حاول من جديد.',
    c1QRefusal:
      'تعديل أسئلة تقييم الاحتياجات',
    c1PaperButton:
      'نزّل التقييم للطباعة',
    c1PaperError:
      'تعذّر تجهيز الورقة. حاول من جديد.',
    c1SrLabel:
      'ابحث عن عميل أو وثيقة أو مطالبة أو فاتورة أو طلب',
    c1SrPlaceholder:
      'ابحث بالاسم أو الرقم',
    c1SrSHORT:
      'اكتب ثلاثة أحرف على الأقل، أو رقم العميل كاملاً.',
    c1SrSearching:
      'جارٍ البحث…',
    c1SrNothing:
      'لا نتيجة بهذا الاسم أو الرقم بين ما تفتحه صلاحياتك.',
    c1SrNational:
      'لا يُبحث من هنا بالرقم الوطني. اكتب الاسم أو رقم العميل في مكتبك.',
    c1SrError:
      'تعذّر البحث. حاول من جديد.',
    c1SrMore:
      'يوجد غيرها. اكتب كلمة أخرى لتضييق البحث.',
    c1SrCount:
      '{العدد} نتيجة',
    c1SrKindCUSTOMER:
      'عميل',
    c1SrKindPOLICY:
      'وثيقة',
    c1SrKindCLAIM:
      'مطالبة',
    c1SrKindINVOICE:
      'فاتورة',
    c1SrKindAPPLICATION:
      'طلب تأمين',
    c1SrCustomerNumber:
      'رقمه في المكتب {الرقم}',
    c1SrNoNumber:
      'بلا رقم بعد',
    c1SrKindREQUEST:
      'طلب عروض',
    c1KindSearch:
      'بحث في المكتب',
    c1KindQuestionnaire:
      'أسئلة تقييم الاحتياجات',
    c1QNoneTitle:
      'مكتبك لم يضف سؤالاً بعد',
    c1QNoneBody:
      'أضف من «+ سؤال جديد» ما يهمّ مكتبك أن يعرفه عن العميل. يُسأل بعد حفظ النسخة الجديدة.',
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
    c1DrOptions:
      'Write at least two different options for this question.',
    c1DrMeanwhile:
      'A colleague saved a newer version of the questionnaire meanwhile. Refresh the page to see it, then make your change again.',
    navNeedsQuestionnaire:
      'Needs assessment questions',
    c1QIntro:
      'The questions your employee asks a customer before suggesting cover. Add your office’s own, order them and reword them. An earlier assessment keeps the questions it was asked.',
    c1QKindINDIVIDUAL:
      'Individuals',
    c1QKindCORPORATE:
      'Companies',
    c1QKinds:
      'Kind of customer',
    c1QNew:
      '+ New question',
    c1QNewHeading:
      'New question',
    c1QEditHeading:
      'Edit the question',
    c1QFromSystem:
      'System',
    c1QFromOffice:
      'Your office',
    c1QOptionalBadge:
      'Optional',
    c1QReworded:
      'Reworded',
    c1QOpens:
      'Asked because of the answer to “{السؤال}”',
    c1QUp:
      'Move up: {السؤال}',
    c1QDown:
      'Move down: {السؤال}',
    c1QEdit:
      'Edit',
    c1QStop:
      'Stop asking',
    c1QReturn:
      'Ask it again',
    c1QStoppedHeading:
      'Questions the office stopped ({العدد})',
    c1QCount:
      'The customer is asked {العدد} questions in this order',
    c1QPromptAr:
      'The question in Arabic',
    c1QPrompt:
      'The question in English',
    c1QPromptHint:
      'Optional. Left empty, the Arabic question is shown on the English screen.',
    c1QSystemHint:
      'Its original words: {السؤال}',
    c1QHealthHint:
      'Do not ask about an illness or a state of health here.',
    c1QType:
      'How it is answered',
    c1QChooseType:
      'Choose the kind of answer',
    c1QTypeBoolean:
      'Yes or no',
    c1QTypeChoice:
      'One option from a list',
    c1QTypeChoices:
      'Any number of options from a list',
    c1QTypeText:
      'Short text',
    c1QTypeNumber:
      'A number',
    c1QTypeDate:
      'A date',
    c1QTypeMoney:
      'An amount in dinars',
    c1QOptions:
      'The options',
    c1QOptionsHint:
      'Write each option on its own line. Two at least.',
    c1QOptional:
      'It may be left unanswered',
    c1QPut:
      'Put it in the questionnaire',
    c1QKeep:
      'Keep the change',
    c1QOwnWords:
      'Use its original words',
    c1QUnsaved:
      'You changed the questionnaire and have not saved it. Employees still see the earlier version.',
    c1QSave:
      'Save a new version',
    c1QDiscard:
      'Undo my changes',
    c1QSaved:
      'Version {الرقم} is saved. Every new assessment uses it.',
    c1QVersions:
      'Versions of the questionnaire',
    c1QVersion:
      'Version {الرقم}',
    c1QVersionCurrent:
      'In use now',
    c1QVersionBy:
      'Written by {الموظف} on {التاريخ}',
    c1QVersionBySystem:
      'The system’s questions as they came, since {التاريخ}',
    c1QVersionUsed:
      '{العدد} assessments were asked it',
    c1QVersionUnused:
      'Nobody has been asked it yet',
    c1QVersionOpen:
      'Show its questions',
    c1QLoadError:
      'The questionnaire could not be opened. Refresh the page and try again.',
    c1QSaveError:
      'The questionnaire could not be saved. Try again.',
    c1QRefusal:
      'change the needs-assessment questions',
    c1PaperButton:
      'Download the assessment to print',
    c1PaperError:
      'The paper could not be prepared. Try again.',
    c1SrLabel:
      'Find a customer, policy, claim, invoice or application',
    c1SrPlaceholder:
      'Search by name or number',
    c1SrSHORT:
      'Type at least three letters, or a customer’s whole number.',
    c1SrSearching:
      'Searching…',
    c1SrNothing:
      'Nothing by this name or number among what your permissions open.',
    c1SrNational:
      'A national number is not searched from here. Type the name, or the customer’s number in your office.',
    c1SrError:
      'The search did not work. Try again.',
    c1SrMore:
      'There are more. Type another word to narrow it.',
    c1SrCount:
      '{العدد} results',
    c1SrKindCUSTOMER:
      'Customer',
    c1SrKindPOLICY:
      'Policy',
    c1SrKindCLAIM:
      'Claim',
    c1SrKindINVOICE:
      'Invoice',
    c1SrKindAPPLICATION:
      'Application',
    c1SrCustomerNumber:
      'Number {الرقم} in the office',
    c1SrNoNumber:
      'No number yet',
    c1SrKindREQUEST:
      'Request for quotes',
    c1KindSearch:
      'A search in the office',
    c1KindQuestionnaire:
      'Needs assessment questions',
    c1QNoneTitle:
      'Your office has not added a question yet',
    c1QNoneBody:
      'Add from “+ New question” what your office wants to know about a customer. It is asked once the new version is saved.',
  },
} as const;
