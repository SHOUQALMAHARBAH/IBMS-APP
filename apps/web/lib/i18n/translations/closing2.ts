/**
 * THE CLOSING STAGE, SECOND PART — what was still not done of the owner's requests (owner decision 253).
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md`.
 */
export const CLOSING_2 = {
  AR: {
    // ط٢٠٢ — a package that leaves by hand is locked
    c2ZipHeading: 'كلمة سر الملف',
    c2ZipFileIs: 'نزل على جهازك ملف مقفل:',
    c2ZipSendApart:
      'أرسل الملف بالبريد، وأرسل كلمة السر بطريقة أخرى: بالهاتف أو برسالة على الجوال. لا تكتبها في البريد نفسه.',
    c2ZipOnce:
      'تظهر هذه الكلمة مرة واحدة، ولا يحفظها النظام. إن ضاعت نزّل الملف من جديد وخذ كلمة جديدة.',
    c2ZipOpensWith:
      'إن لم يفتح الملف عند الشركة فلتفتحه ببرنامج لفك الضغط، لأن بعض الأجهزة لا تفتح الملفات المقفلة وحدها.',
    c2ZipCopy: 'انسخ الكلمة',
    c2ZipCopied: 'نُسخت الكلمة.',
    c2ZipNotCopied: 'لم تُنسخ الكلمة. ظلّلها وانسخها بيدك.',
    c2ZipDone: 'أخذت الكلمة',
    c2ZipClaimOpen: 'تنزيل أوراق المطالبة للشركة',
    c2ZipClaimIntro:
      'تنزل الأوراق التي تختارها في ملف واحد مقفل بكلمة سر، وفيه قائمة بأسمائها.',
    c2ZipClaimGo: 'نزّل الملف المقفل',
    c2ZipClaimError: 'لم ينزل الملف. حاول مرة أخرى.',
    c2DrPackageNeedsPaper: 'اختر ورقة واحدة على الأقل لترسلها للشركة.',
    c2DrPackageTooLarge:
      'الأوراق التي اخترتها أكبر مما يحمله البريد. نزّلها على ملفين، بعضها في كل ملف.',
    c2MailOpen: 'أرسله من بريد المكتب',
    c2MailNoMailbox: 'لم يُربط بريد المكتب بعد. نزّل الحزمة وأرسلها بيدك.',
    c2MailNeedsConsent: 'سجّل موافقة العميل على هذه الشركة أولاً.',
    c2MailHeading: 'إرسال الطلب إلى {الشركة}',
    c2MailLoadError: 'لم تُفتح الرسالة. حاول مرة أخرى.',
    c2MailFrom: 'يخرج من بريد المكتب:',
    c2MailTo: 'البريد المرسَل إليه',
    c2MailOfQuotes: 'عروض الأسعار',
    c2MailOfCompany: 'بريد الشركة',
    c2MailOfRelations: 'علاقات الوسطاء',
    c2MailOfClaims: 'المطالبات',
    c2MailSubject: 'عنوان الرسالة',
    c2MailBody: 'نص الرسالة',
    c2MailFileHint:
      'يُرفق ملف الطلب مقفلاً بكلمة سر تظهر لك بعد الإرسال. لا تكتب في الرسالة اسم العميل ولا رقمه، فهما داخل الملف.',
    c2MailSend: 'أرسل الطلب',
    c2MailSendAgain: 'أرسله مرة أخرى',
    c2MailArrived: 'وصل الطلب',
    c2MailCutOff:
      'ربما وصل هذا الطلب إلى الشركة. بدأ إرساله {الموظف} في {الوقت} ولم نعرف نتيجته. اسأل الشركة أولاً: إن وصل فاضغط «وصل الطلب»، وإلا فأرسله مرة أخرى.',
    c2MailNoAddress:
      'لا بريد مسجّلاً لهذه الشركة. سجّله في سجلّها ثم ارجع إلى هنا.',
    c2MailOpenCompany: 'افتح سجلّ الشركة',
    c2MailNotSent:
      'لم يُرسل الطلب. حاول مرة أخرى، أو نزّل الحزمة وأرسلها بيدك.',
    c2MailRejected:
      'رفض بريد المكتب الإرسال. اطلب من مسؤول المكتب أن يربطه من جديد.',
    c2MailWindowSent: 'أُرسل الطلب إلى',
    c2MailWindowMayHave: 'ربما وصل الطلب، ولم نعرف نتيجة الإرسال. أُرسل إلى',
    c2MailSendApart:
      'هذه كلمة سر الملف المرفق. أرسلها للشركة بطريقة أخرى: بالهاتف أو برسالة على الجوال. لا ترسلها بالبريد.',
    c2MailOnce:
      'تظهر هذه الكلمة مرة واحدة، ولا يحفظها النظام. إن ضاعت فنزّل الحزمة وأرسلها بكلمة جديدة.',
    c2MailStateSent: 'أرسله {الموظف} من بريد المكتب في {الوقت} إلى',
    c2MailStateFailed:
      'لم يخرج الطلب من بريد المكتب. حاول {الموظف} في {الوقت} أن يرسله إلى',
    c2MailStateUnknown:
      'ربما وصل الطلب، ولم نعرف نتيجته. افتح الإرسال وقل ما حدث. أرسله {الموظف} في {الوقت} إلى',
    c2DrMailNeedsMailbox:
      'لم يُربط بريد المكتب بعد، فلا شيء يُرسل منه. نزّل الحزمة وأرسلها بيدك، أو اطلب من مسؤول المكتب أن يربط البريد.',
    c2DrMailAddress:
      'هذا البريد غير مسجّل في سجلّ الشركة. سجّله هناك أولاً، أو اختر بريداً من القائمة.',
    c2DrMailPortal:
      'هذه الشركة تستلم الطلبات من بوابتها. أرسل الطلب من بطاقة البوابة.',
    c2DrMailAlready: 'أُرسل هذا الطلب إلى هذه الشركة من قبل.',
    c2DrMailMayHaveArrived:
      'ربما وصل هذا الطلب إلى الشركة: بدأ إرساله ولم نعرف نتيجته. اسألها أولاً، ثم اختر «وصل الطلب» أو «أرسله مرة أخرى».',
    c2DrMailNothing:
      'لا رسالة تنتظر جواباً عن هذا الطلب. حدّث الصفحة لترى أين وصل.',
    c2DrMailTooLarge:
      'ملف الطلب أكبر مما يحمله البريد. نزّل الحزمة وأرسلها بطريقة أخرى.',
    c2KindGovernment: 'جهة حكومية',
    c2KindNonProfit: 'جهة غير ربحية',
    c2KindOther: 'جهة أخرى',
    c2KindGovernmentHint:
      'وزارة أو بلدية أو مؤسسة عامة. لا يُطلَب لها مالك ولا سجل تجاري.',
    c2KindNonProfitHint:
      'جمعية أو نقابة أو مؤسسة خيرية: من سجّلها ومن أسّسها ومن أين يأتي مالها.',
    c2KindOtherHint:
      'ليست فرداً ولا شركة ولا أياً مما سبق. تكتب ما هي وتُرفق ما يُثبتها.',
    c2KindProfileOfBody: 'بيانات الجهة',
    c2KindLabel: 'نوع الجهة',
    c2KindChangeHint:
      'عند الحفظ يُمحى من الملف ما لا يخصّ النوع الجديد. الأوراق تبقى.',
    c2KindWhatIsIt: 'ما هي هذه الجهة',
    c2KindWhatIsItHint:
      'بكلمات تفهمها الشركة التي ستؤمّنها، مثل: صندوق تكافل لموظفي مصنع.',
    c2KindRegistrationNumber: 'رقم التسجيل',
    c2KindRegistrationDate: 'تاريخ التسجيل',
    c2KindRegisteredBy: 'الجهة التي سجّلتها',
    c2KindWork: 'عمل الجهة',
    c2KindPurposes: 'غايات الجهة',
    c2KindFounders: 'المؤسّسون أو أعضاء الهيئة الإدارية',
    c2KindFunding: 'من أين يأتي مالها',
    c2KindFoundingLaw: 'القانون أو القرار الذي أنشأ الجهة',
    c2KindProof: 'الورقة التي تُثبت وجود الجهة',
    c2KindFoundingHint: 'اسمه ورقمه وسنته.',
    c2KindSignatory: 'المفوَّض بالتوقيع وصفته',
    c2KindSignatoryHint: 'اسمه الكامل ثم وظيفته في الجهة.',
    c2KindPaperLaw: 'صورة القانون أو القرار الذي أنشأ الجهة',
    c2KindPaperCertificate: 'شهادة تسجيل الجهة',
    c2KindPaperSignatory: 'كتاب تفويض بالتوقيع',
    c2KindPaperProof: 'ورقة تُثبت وجود الجهة',
    c2KindPapersNeeded:
      'قبل اعتماد «اعرف عميلك» يُطلَب من هذا العميل: {الأوراق}. يمكنك رفعها الآن أو لاحقاً من ملفه.',
    c2KindPapersIntroSuffix:
      '، ارفع الورقة نفسها. تُحفَظ مشفّرة وتُفتَح من ملف العميل.',
    c2KindPapersWhere:
      'الورقة الناقصة تُرفع من تبويب المستندات في هذا الملف، ويُختار نوعها عند رفعها.',
    c2KindOwnersMayBe:
      'لا يُشترط مالك لهذا النوع من العملاء. إن كان لأحد سيطرة على الجهة فسجّله، وإلا فانتقل إلى الخطوة التالية.',
    c2KindOwnersNotAsked: 'لا يُطلَب مالك لهذا النوع من العملاء.',
    c2FieldEntityKind: 'نوع الجهة',
    c2FieldPreviousKind: 'نوعها قبل التغيير',
    c2DrGovernmentNoOwners:
      'هذا العميل جهة حكومية، ولا يُسجَّل لها مالك مستفيد. إن كان النوع خطأ فصحّحه من «بيانات ملف العميل» أولاً.',
    c2DrKindHasOwners:
      'لا يصير هذا العميل جهة حكومية: سُجّل له مالك مستفيد هو {name}، والجهة الحكومية لا مالك لها. إن كان الملف فُتح خطأ فافتح للجهة ملفاً جديداً.',
  },
  EN: {
    c2ZipHeading: 'The password of the file',
    c2ZipFileIs: 'A locked file was saved on your computer:',
    c2ZipSendApart:
      'Send the file by e-mail, and the password by another way: by telephone or a text message. Do not write it in the same e-mail.',
    c2ZipOnce:
      'The password is shown once and the system does not keep it. If it is lost, download the file again and take a new one.',
    c2ZipOpensWith:
      'If the file does not open at the company, let them open it with an unzipping program: some computers do not open locked files by themselves.',
    c2ZipCopy: 'Copy the password',
    c2ZipCopied: 'The password was copied.',
    c2ZipNotCopied:
      'The password was not copied. Select it and copy it yourself.',
    c2ZipDone: 'I have the password',
    c2ZipClaimOpen: "Download the claim's papers for the company",
    c2ZipClaimIntro:
      'The papers you choose are saved in one file locked with a password, with a list of their names inside.',
    c2ZipClaimGo: 'Download the locked file',
    c2ZipClaimError: 'The file was not downloaded. Try again.',
    c2DrPackageNeedsPaper: 'Choose at least one paper to send to the company.',
    c2DrPackageTooLarge:
      'The papers you chose are larger than an e-mail carries. Download them as two files, some in each.',
    c2MailOpen: 'Send from the office mailbox',
    c2MailNoMailbox:
      'The office mailbox is not connected yet. Download the package and send it yourself.',
    c2MailNeedsConsent: 'Record the customer’s consent for this company first.',
    c2MailHeading: 'Send the request to {الشركة}',
    c2MailLoadError: 'The message did not open. Try again.',
    c2MailFrom: 'It leaves from the office mailbox:',
    c2MailTo: 'Send to',
    c2MailOfQuotes: 'Quotations',
    c2MailOfCompany: 'The company',
    c2MailOfRelations: 'Broker relations',
    c2MailOfClaims: 'Claims',
    c2MailSubject: 'Subject',
    c2MailBody: 'Text',
    c2MailFileHint:
      'The request is attached as a file locked with a password shown to you after sending. Do not write the customer’s name or number in the message: they are inside the file.',
    c2MailSend: 'Send the request',
    c2MailSendAgain: 'Send it again',
    c2MailArrived: 'It arrived',
    c2MailCutOff:
      'This request may have reached the company. {الموظف} began sending it at {الوقت} and its result is not known. Ask the company first: if it arrived press “It arrived”, otherwise send it again.',
    c2MailNoAddress:
      'No e-mail is recorded for this company. Record it on its page, then come back here.',
    c2MailOpenCompany: 'Open the company',
    c2MailNotSent:
      'The request was not sent. Try again, or download the package and send it yourself.',
    c2MailRejected:
      'The office mailbox refused to send. Ask the office administrator to connect it again.',
    c2MailWindowSent: 'The request was sent to',
    c2MailWindowMayHave:
      'The request may have arrived; the result of sending is not known. It was sent to',
    c2MailSendApart:
      'This is the password of the attached file. Send it to the company another way: by telephone or a text message. Do not send it by e-mail.',
    c2MailOnce:
      'The password is shown once and the system does not keep it. If it is lost, download the package and send it with a new one.',
    c2MailStateSent: 'Sent by {الموظف} from the office mailbox at {الوقت} to',
    c2MailStateFailed:
      'The request did not leave the office mailbox. {الموظف} tried at {الوقت} to send it to',
    c2MailStateUnknown:
      'The request may have arrived; its result is not known. Open the message and say what happened. Sent by {الموظف} at {الوقت} to',
    c2DrMailNeedsMailbox:
      'The office mailbox is not connected yet, so nothing can be sent from it. Download the package and send it yourself, or ask the office administrator to connect the mailbox.',
    c2DrMailAddress:
      'This e-mail is not on the company record. Record it there first, or choose one from the list.',
    c2DrMailPortal:
      'This company receives requests through its portal. Send the request from the portal card.',
    c2DrMailAlready: 'This request was already sent to this company.',
    c2DrMailMayHaveArrived:
      'This request may have reached the company: it began to leave and its result is not known. Ask the company first, then choose “It arrived” or “Send it again”.',
    c2DrMailNothing:
      'No message about this request is waiting for an answer. Refresh the page to see where it stands.',
    c2DrMailTooLarge:
      'The package is larger than e-mail can carry. Download it and send it another way.',
    c2KindGovernment: 'Government body',
    c2KindNonProfit: 'Non-profit',
    c2KindOther: 'Other entity',
    c2KindGovernmentHint:
      'A ministry, a municipality or a public institution. No owner and no commercial registration is asked for.',
    c2KindNonProfitHint:
      'A society, a union or a charity: who registered it, who founded it and where its money comes from.',
    c2KindOtherHint:
      'Not a person, a company or any of the above. You write what it is and attach what proves it.',
    c2KindProfileOfBody: 'Details of the entity',
    c2KindLabel: 'Kind of entity',
    c2KindChangeHint:
      'On saving, what the new kind has no place for is removed from the file. The papers stay.',
    c2KindWhatIsIt: 'What this entity is',
    c2KindWhatIsItHint:
      'In words the insurer will understand, such as: a mutual fund for the staff of a factory.',
    c2KindRegistrationNumber: 'Registration number',
    c2KindRegistrationDate: 'Registration date',
    c2KindRegisteredBy: 'Who registered it',
    c2KindWork: 'What the entity does',
    c2KindPurposes: 'Purposes of the entity',
    c2KindFounders: 'Founders or members of its board',
    c2KindFunding: 'Where its money comes from',
    c2KindFoundingLaw: 'The law or decision that created it',
    c2KindProof: 'The paper that proves it exists',
    c2KindFoundingHint: 'Its name, number and year.',
    c2KindSignatory: 'Who signs for it, and in what capacity',
    c2KindSignatoryHint: 'Full name, then the post held in the entity.',
    c2KindPaperLaw: 'Copy of the law or decision that created it',
    c2KindPaperCertificate: 'Registration certificate of the entity',
    c2KindPaperSignatory: 'Letter authorising the signatory',
    c2KindPaperProof: 'A paper that proves the entity exists',
    c2KindPapersNeeded:
      'Before KYC is approved this customer is asked for: {الأوراق}. Upload them now, or later from the file.',
    c2KindPapersIntroSuffix:
      "'s KYC file. Upload the paper itself. It is stored encrypted and opened from the customer's file.",
    c2KindPapersWhere:
      'A missing paper is uploaded from the documents tab of this file, and its kind is chosen there.',
    c2KindOwnersMayBe:
      'No owner is required for this kind of customer. If somebody controls the entity, record them; otherwise go on to the next step.',
    c2KindOwnersNotAsked: 'No owner is asked for from this kind of customer.',
    c2FieldEntityKind: 'Kind of entity',
    c2FieldPreviousKind: 'Its kind before the change',
    c2DrGovernmentNoOwners:
      'This customer is a government body, which has no beneficial owner. If the kind is wrong, correct it first under the details of the customer file.',
    c2DrKindHasOwners:
      'This customer cannot become a government body: {name} is recorded as a beneficial owner, and a government body has none. If the file was opened by mistake, open a new one for the body.',
  },
} as const;
