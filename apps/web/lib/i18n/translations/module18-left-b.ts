// MODULE 18, WHAT WAS LEFT OF MODULE 11 (OWNER DECISION 242, items 4 to 7) — the signed consent
// paper, the data-protection officer's row of an impact assessment and the paper an officer from
// outside signed, «تقييم جديد من هذا», the screening an assessment was opened from, leaving the
// form with unsaved text, and a copy of his data that is done once it was handed over.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is to be
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md`. The one
// exception is `m18bDpiaCopy`, which is the owner's own name for the button (decision 242/6).
export const MODULE18_LEFT_B = {
  AR: {
    // 242/4 — beside the consent.
    m18bConsentSignedPaper: 'ورقة الموافقة الموقَّعة (اختياري)',
    m18bConsentSignedPaperOpen: 'افتح الورقة الموقَّعة',
    m18bConsentSignedPaperFile: 'ورقة-الموافقة-الموقَّعة',
    m18bConsentSignedPaperErased: 'مُحيت الورقة الموقَّعة',

    // 242/5 — the officer's record: which account is his.
    m18bOfficerAccount: 'حسابه في النظام (اختياري)',
    m18bOfficerAccountHint:
      'اختر حسابه إن كان من موظفي المكتب، ليوقّع بنفسه بند المراقب في تقييم الأثر. لا يمنحه ذلك أي صلاحية.',
    m18bOfficerAccountNone: 'بلا حساب',
    m18bOfficerAccountFact: 'حسابه في النظام',
    m18bOfficerAccountsLoadError:
      'تعذّر تحميل قائمة حسابات المكتب — أغلق النموذج وافتحه ثم حاول مرة أخرى.',

    // 242/5 — the officer's row of an impact assessment.
    m18bDpiaOfficerRowHeading: 'بند المراقب',
    m18bDpiaOfficerNone:
      'لم يسجّل المكتب مراقباً لحماية البيانات. سجِّله أولاً، فبنده لا يوقّعه غيره.',
    m18bDpiaOfficerNoAccount:
      'سجلّ المراقب {الاسم} لا يسمّي حسابه في النظام. اربط حسابه في سجلّه، ثم يوقّع بنده بنفسه.',
    m18bDpiaOfficerSignsHimself:
      'هذا البند يوقّعه المراقب {الاسم} بنفسه، ولا يوقّعه غيره.',
    m18bDpiaOfficerIsYou: 'أنت المراقب المسجَّل: هذا البند توقّعه أنت.',
    m18bDpiaOfficerOutside:
      'المراقب {الاسم} من خارج المكتب: يوقّع على ورقة، وتُرفَع الورقة هنا.',
    m18bDpiaOfficerOutsideAsk:
      'المراقب {الاسم} من خارج المكتب ويوقّع على ورقة. يرفع الورقة من يحمل صلاحية التوقيع على التقييم.',
    m18bDpiaOfficerOpenRecord: 'افتح سجلّ المراقب',
    m18bDpiaOfficerPaperUpload: 'ارفع الورقة التي وقّعها المراقب',
    m18bDpiaOfficerPaperField: 'الورقة التي وقّعها المراقب',
    m18bDpiaOfficerPaperJob: 'صفته كما في الورقة',
    m18bDpiaOfficerPaperJobDefault: 'مراقب حماية البيانات',
    m18bDpiaOfficerPaperExplain:
      'يُكتب في البند اسم المراقب كما في سجلّ المكتب، ويُحفَظ معه من رفع الورقة ومتى. رفعُ الورقة ليس توقيعاً منك.',
    m18bDpiaOfficerPaperSave: 'احفظ الورقة في بند المراقب',
    m18bDpiaOfficerOnPaper:
      'وقّعها {المراقب} على ورقة، رفعها {الرافع} في {التاريخ}',
    m18bDpiaUploaderUnknown: 'موظف في المكتب',
    m18bDpiaOfficerPaperOpen: 'افتح الورقة',
    m18bDpiaOfficerPaperFile: 'ورقة-توصية-المراقب',
    m18bDpiaOnlyOfficerRowLeft:
      'لم يبقَ إلا بند المراقب، ولا يوقّعه غير المراقب.',

    // 242/6 — a new assessment from a closed one, and the screening it came from.
    m18bDpiaCopy: 'تقييم جديد من هذا',
    m18bDpiaCopyExplain:
      'يبقى هذا التقييم كما وُقِّع. إن كان فيه خطأ فابدأ منه تقييماً جديداً بمحتواه بلا تواقيع، وصحِّحه هناك.',
    m18bDpiaCopyError: 'تعذّر بدء تقييم جديد من هذا التقييم. أعد المحاولة.',
    m18bDpiaCopiedFrom: 'نُسخ من تقييم {التاريخ}: {الموضوع}',
    m18bDpiaCopiesHeading: 'تقييمات جديدة بدأت من هذا التقييم',
    m18bDpiaCopyLine: '{الموضوع} · {التاريخ}',
    m18bDpiaFromScreening: 'فُتح من الفحص الأوّلي المسجَّل في {التاريخ}',
    m18bScreeningAssessment: 'التقييم الكامل المفتوح في {التاريخ}',

    // 242/6 — leaving the form with unsaved text.
    m18bUnsavedHeading: 'مغادرة النموذج',
    m18bUnsavedBody: 'في النموذج نصٌّ لم يُحفَظ. أتغادر بلا حفظ؟',
    m18bUnsavedStay: 'ابقَ',
    m18bUnsavedLeave: 'غادِر',

    // 242/7 — a copy of his data.
    m18bDsrCopyNotDownloaded:
      'لم تُنزَّل النسخة بعد. نزِّلها، أو اكتب كيف سُلِّمت.',
    m18bDsrCopyHowHandedOver: 'كيف سُلِّمت النسخة؟',
    m18bDsrCopyHowHandedOverHint: 'مثلاً: سُلِّمت له ورقياً في المكتب.',
    m18bDsrCopyInsuredNote:
      'هذا الطلب لشخص مؤمَّن عليه في ملف عميل آخر، فلا نسخة تُنزَّل له هنا. اكتب كيف سُلِّمت إليه بياناته.',
    m18bDsrCopyHandedOver: 'كيف سُلِّمت النسخة: {النص}',

    // The refusals of the four.
    drDpiaOfficerRowIsTheOfficers:
      'هذا البند يوقّعه مراقب حماية البيانات المسجَّل في المكتب، ولا يوقّعه غيره.',
    drDpiaNoOfficerRecorded:
      'لم يسجّل المكتب مراقباً لحماية البيانات. سجِّل المراقب أولاً، ثم يُوقَّع بنده.',
    drDpiaOfficerHasNoAccount:
      'سجلّ المراقب لا يسمّي حسابه في النظام. اربط حسابه في سجلّه، ثم يوقّع بنده بنفسه.',
    drDpiaOfficerSignsOnPaper:
      'المراقب من خارج المكتب ولا حساب له. ارفع الورقة التي وقّعها.',
    drDpiaOfficerSignsHimself:
      'المراقب من داخل المكتب ويوقّع بنده بنفسه. لا تُرفَع ورقة إلا لمراقب من خارج المكتب.',
    drDpiaCopyNeedsAClosedOne:
      'هذا التقييم ما زال يُكتب: عدِّله في مكانه. يبدأ تقييم جديد من تقييم مغلق فقط.',
    drDpoAccountIsForAnInsideOfficer:
      'يُربَط الحساب بمن كان من داخل المكتب فقط. من كان من خارجه يوقّع على ورقة.',
    drDpoAccountNotFound:
      'الحساب المختار ليس من حسابات المكتب الفاعلة. اختر حساباً من القائمة.',
    drDsrCopyNotYetHandedOver:
      'لم تُنزَّل نسخة بياناته بعد. نزِّلها، أو اكتب كيف سُلِّمت النسخة.',
    drDsrCopyHandOverNotWritten:
      'هذا الطلب لشخص مؤمَّن عليه، ولا نسخة تُنزَّل له هنا. اكتب كيف سُلِّمت إليه بياناته.',
    drDsrCopyHandOverNoteTooShort:
      'اكتب كيف سُلِّمت النسخة في {العدد} أحرف على الأقل.',
    drDsrCopyNoteIsForAccessOnly:
      'خانة «كيف سُلِّمت النسخة؟» لطلب نسخة من البيانات فقط.',
  },
  EN: {
    m18bConsentSignedPaper: 'The signed consent paper (optional)',
    m18bConsentSignedPaperOpen: 'Open the signed paper',
    m18bConsentSignedPaperFile: 'signed-consent-paper',
    m18bConsentSignedPaperErased: 'The signed paper was erased',

    m18bOfficerAccount: 'His account in the system (optional)',
    m18bOfficerAccountHint:
      'Choose his account if he is one of the office’s people, so that he signs the officer’s row of an impact assessment himself. It grants him no permission.',
    m18bOfficerAccountNone: 'No account',
    m18bOfficerAccountFact: 'His account in the system',
    m18bOfficerAccountsLoadError:
      'The office’s accounts could not be loaded — close the form, open it and try again.',

    m18bDpiaOfficerRowHeading: 'The officer’s row',
    m18bDpiaOfficerNone:
      'The office has recorded no data-protection officer. Record him first: nobody else signs his row.',
    m18bDpiaOfficerNoAccount:
      'The record of the officer {الاسم} names no account. Link his account on his record; then he signs his row himself.',
    m18bDpiaOfficerSignsHimself:
      'This row is signed by the officer {الاسم} himself, and by nobody else.',
    m18bDpiaOfficerIsYou:
      'You are the recorded officer: this row is yours to sign.',
    m18bDpiaOfficerOutside:
      'The officer {الاسم} is from outside the office: he signs on paper, and the paper is uploaded here.',
    m18bDpiaOfficerOutsideAsk:
      'The officer {الاسم} is from outside the office and signs on paper. Whoever may sign the assessment uploads the paper.',
    m18bDpiaOfficerOpenRecord: 'Open the officer’s record',
    m18bDpiaOfficerPaperUpload: 'Upload the paper the officer signed',
    m18bDpiaOfficerPaperField: 'The paper the officer signed',
    m18bDpiaOfficerPaperJob: 'His capacity as on the paper',
    m18bDpiaOfficerPaperJobDefault: 'Data-protection officer',
    m18bDpiaOfficerPaperExplain:
      'The row takes the officer’s name as the office recorded it, with who uploaded the paper and when. Uploading the paper is not your signature.',
    m18bDpiaOfficerPaperSave: 'Keep the paper in the officer’s row',
    m18bDpiaOfficerOnPaper:
      'Signed by {المراقب} on paper, uploaded by {الرافع} on {التاريخ}',
    m18bDpiaUploaderUnknown: 'an employee of the office',
    m18bDpiaOfficerPaperOpen: 'Open the paper',
    m18bDpiaOfficerPaperFile: 'officer-recommendation-paper',
    m18bDpiaOnlyOfficerRowLeft:
      'Only the officer’s row is left, and nobody but the officer signs it.',

    m18bDpiaCopy: 'New assessment from this one',
    m18bDpiaCopyExplain:
      'This assessment stays as it was signed. If something in it is wrong, begin a new one from it, with its content and no signatures, and correct it there.',
    m18bDpiaCopyError:
      'A new assessment could not be begun from this one. Try again.',
    m18bDpiaCopiedFrom: 'Copied from the assessment of {التاريخ}: {الموضوع}',
    m18bDpiaCopiesHeading: 'New assessments begun from this one',
    m18bDpiaCopyLine: '{الموضوع} · {التاريخ}',
    m18bDpiaFromScreening: 'Opened from the screening recorded on {التاريخ}',
    m18bScreeningAssessment: 'The full assessment opened on {التاريخ}',

    m18bUnsavedHeading: 'Leaving the form',
    m18bUnsavedBody:
      'The form holds text that is not saved. Leave without saving?',
    m18bUnsavedStay: 'Stay',
    m18bUnsavedLeave: 'Leave',

    m18bDsrCopyNotDownloaded:
      'The copy has not been downloaded yet. Download it, or write how it was handed over.',
    m18bDsrCopyHowHandedOver: 'How was the copy handed over?',
    m18bDsrCopyHowHandedOverHint:
      'For example: handed to him on paper at the office.',
    m18bDsrCopyInsuredNote:
      'This request is from a person insured on another customer’s file, so no copy is downloaded for him here. Write how his data was handed to him.',
    m18bDsrCopyHandedOver: 'How the copy was handed over: {النص}',

    drDpiaOfficerRowIsTheOfficers:
      'This row is signed by the data-protection officer the office recorded, and by nobody else.',
    drDpiaNoOfficerRecorded:
      'The office has recorded no data-protection officer. Record the officer first; then his row is signed.',
    drDpiaOfficerHasNoAccount:
      'The officer’s record names no account. Link his account on his record; then he signs his row himself.',
    drDpiaOfficerSignsOnPaper:
      'The officer is from outside the office and has no account. Upload the paper he signed.',
    drDpiaOfficerSignsHimself:
      'The officer is from inside the office and signs his row himself. A paper is uploaded only for an officer from outside.',
    drDpiaCopyNeedsAClosedOne:
      'This assessment is still being written: change it where it is. A new one is begun from a closed assessment only.',
    drDpoAccountIsForAnInsideOfficer:
      'An account is linked only to somebody from inside the office. Somebody from outside signs on paper.',
    drDpoAccountNotFound:
      'The chosen account is not one of the office’s active accounts. Choose one from the list.',
    drDsrCopyNotYetHandedOver:
      'The copy of his data has not been downloaded yet. Download it, or write how the copy was handed over.',
    drDsrCopyHandOverNotWritten:
      'This request is from an insured person, and no copy is downloaded for him here. Write how his data was handed to him.',
    drDsrCopyHandOverNoteTooShort:
      'Write how the copy was handed over in {العدد} characters at least.',
    drDsrCopyNoteIsForAccessOnly:
      'The box «How was the copy handed over?» belongs to a request for a copy of his data only.',
  },
} as const;
