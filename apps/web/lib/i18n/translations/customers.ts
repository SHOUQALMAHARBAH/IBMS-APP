// /customers, /customers/[id], /customers/new, /customers/kyc-queue —
// Process 3-4, Customer Acquisition/Onboarding + KYC.
export const CUSTOMERS = {
  AR: {
    // The screen's own words live in `module3.ts` (m3Imp…); these four are read elsewhere too.
    impHeading: 'استيراد العملاء',
    impFileChoose: 'اختيار ملف',
    impFileNone: 'لم يُختَر ملف',
    impFieldNationality: 'الجنسية',
    customersHeading: "العملاء",
    customersProcessIntro:
      "اكتساب العملاء والتهيئة (أفراد وشركات)، اعرف عميلك، والملكية النفعية.",
    customersOnboardButton: "+ تهيئة عميل جديد",
    customersSearchLabel: "بحث",
    customersViewProfileAria: "عرض الملف الشخصي — {name}",
    customersRefusalAct: 'البحث في العملاء وعرض قائمتهم',
    customersColName: 'العميل',
    customersColType: 'النوع',
    customersNoneMatch: "لا يوجد عملاء مطابقون لبحثك.",
    customersNoneYet: "لا يوجد عملاء بعد.",
    /* 🔴 CLOSURE B ITEM 19 (OWNER DECISION 190 RULING 2) — «لا يوجد عملاء» لمدير المكتب ⟵
       «لا يوجد عملاء مسندون إليك».

       ⚠️ HER WORDS, SLICED from `docs/closure-b-41-items-text.md` by
       `closure-b-item-19.strings.test.ts` and never retyped — ruling 3 put that list in the
       repository so an item's wording has one home.

       🔴 AND THE OLD SENTENCE WAS NOT MERELY VAGUE, IT WAS FALSE FOR MOST READERS.
       `/customers` renders one empty state for everybody, and `customers/page.tsx`'s own
       comment records why that matters: without `customer.all-owners.read` **the api ALREADY
       forces `ownerUserId` to the caller's own id**. So a sales officer in an office of nine
       hundred customers, none of them theirs, was told «لا يوجد عملاء بعد.» — a claim about
       the OFFICE, made to a reader who was shown a slice of it.

       ⛔ AND THE OFFICE-WIDE SENTENCE IS KEPT RATHER THAN REPLACED: for a holder of that code
       the list really is the office's, so «بعد» is true and the new sentence would be the
       false one. Two readers, two true sentences — the screen already knows which it has. */
    customersNoneAssignedToYou: 'لا يوجد عملاء مسندون إليك',
    /*
     * 🔴 THE SAME FACT WITH A WAY FORWARD — owner decision 199 ruling 2, item 13, for a reader who
     * holds `customer.bulk-import`.
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 191 and registered. ⛔ The first clause is the
     * sentence above, unchanged, because it is still what is true; what is added is where this
     * reader's own customers come from, which is a FACT about the product rather than advice —
     * the import stamps the importer as owner.
     */
    customersNoneAssignedToYouImport:
      'لا يوجد عملاء مسندون إليك. العملاء الذين تستوردهم من «استيراد العملاء» يُسنَدون إليك.',

    customerTypeIndividual: "فرد",
    customerTypeCorporate: "شركة",
    customerStatusPendingKyc: "بانتظار اعرف عميلك",
    /*
     * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 20: «قائمة «اعرف عميلك» بفلتر «بدها شغل»، والعملاء
     * «بانتظار» يظهرون فيها».
     *
     * The engineer's, registered in `docs/arabic-written-by-engineer.md` §٧. «بدها شغل» is HER OWN
     * phrase from the item, kept verbatim rather than reworded — it is the clearest statement of
     * what the filter selects, and it is already her wording.
     *
     * ⚠️ The second half of her row is a PROPERTY, not a word: a customer «بانتظار اعرف عميلك»
     * (the key directly above) carries a DRAFT file, and `KYC_NEEDS_WORK` includes DRAFT precisely
     * so those customers appear here. Asserted in Playwright.
     */
    kycQueueOnlyNeedsWork: 'بدها شغل فقط',
    customerStatusActive: "نشط",
    customerStatusSuspended: "موقوف",
    customerStatusClosed: "مغلق",
    customerStatusLabel: "الحالة: {status}",

    // customers/[id]/page.tsx — profile
    customerProfileBackButton: "→ كل العملاء",
    customerProfileNotFound:
      "تعذر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.",
    customerProfileTypeStatusLine: "{type} — الحالة: {status}",
    customerKycStageLine: 'ملف اعرف عميلك: {stage}',
    customerKycStageQueueLink: 'افتح قائمة اعرف عميلك',
    customerKycStageNone: 'لا يوجد ملف اعرف عميلك لهذا العميل بعد.',
    customerProfileFieldReveal: "كشف",
    /*
     * THE IDENTITY PANE'S TAB — message 70 §5, when this screen became `RecordPage`'s panes.
     *
     * ⚠️ ITS VALUE IS `empdIdentityTab`'s, BYTE FOR BYTE, AND IT IS A SECOND KEY ON PURPOSE.
     * Decision 157 ruling 2 keeps one word in one home per screen, and the house convention here
     * is a key per screen for a shared word — four screens already key «العميل» separately. A
     * borrowed `empdIdentityTab` would put the EMPLOYEE screen's key on the customer file, so
     * renaming one heading would silently rename the other.
     *
     * ⛔ The card it names had no title at all, so there was no shipped heading to use (180/1).
     */
    custIdentityTab: "الهُوِيّة",
    customerConsentLabel: "موافقة التهيئة / اعرف عميلك",
    /*
     * OWNER DECISION 167/8, with DECISION 179 ROW ٤'s own words.
     *
     * ⛔ HERS, NOT ENGINEER ARABIC — re-SLICED from decision 179 at test time by
     * `customer-consent-warning.test.ts`. Her source column reads «على نمط #٣٥ من ١٧٢», which
     * is `errNoMarketingConsent` «لا توجد موافقة تسويق مسجّلة لهذا العميل.» — so the two are
     * deliberately ALIKE and deliberately DIFFERENT: that one is about MARKETING consent and
     * refuses a send, this one is about the ONBOARDING consent and refuses nothing.
     *
     * ⚠️ WHICH IS WHY THEY ARE TWO KEYS. `customer-consent-warning.test.ts` asserts the two
     * strings are NOT equal, because a single key serving both would make one sentence answer two
     * different questions — decision 157 ruling 2's lesson about a key that cannot move.
     */
    customerNoOnboardingConsentWarning:
      'لا توجد موافقة مسجّلة لهذا العميل.',
    customerFieldNationalId: "الرقم الوطني",
    customerFieldContactPhone: "رقم الهاتف",
    customerFieldContactEmail: "البريد الإلكتروني",
    customerFieldRegistrationNumber: "رقم السجل",
    customerFieldRegisteredAddress: "العنوان المسجل",
    customerCorrectHeading: "تصحيح بيانات الاتصال",
    customerCorrectIntro:
      "صحّح رقم الهاتف أو البريد الإلكتروني أو العنوان المسجل. اترك أي حقل فارغاً " +
      "لتركه كما هو — الحقول تبدأ فارغة عن قصد، لأن المعروض على الشاشة مُقنَّع " +
      "وليس القيمة نفسها.",
    customerCorrectOpen: "تصحيح بيانات الاتصال",
    customerCorrectPhone: "رقم الهاتف الجديد",
    customerCorrectEmail: "البريد الإلكتروني الجديد",
    customerCorrectAddress: "العنوان المسجل الجديد",
    customerCorrectReason: "سبب التصحيح",
    customerCorrectReasonHint:
      "يُسجَّل السبب مع كل حقل مُصحَّح ويُنسب إليك. اذكر من أبلغ عن الخطأ وكيف " +
      "تحقّقت منه.",
    customerCorrectSubmit: "تسجيل التصحيح",
    customerCorrectCancel: "إلغاء",
    customerCorrectError: "تعذّر تسجيل التصحيح — حاول مرة أخرى.",
    customerCorrectRefusalAct: 'تصحيح بيانات الاتصال بالعميل',
    // CORRECTED 2026-10-28: this named FOUR identifiers as uncorrectable and said the
    // re-screening mechanism was not built. The owner struck her own 2026-09-28 deferral for TWO
    // of them, and the mechanism now exists for those two — so the run «وتاريخ الميلاد والجنسية»
    // is DELETED and nothing else changes. What is left is still true: the name and the national
    // ID are not corrected anywhere, and no re-screening path exists for them.
    customerCorrectIdentifiersNote:
      "الاسم  ورقم الهوية لا تُصحَّح من هنا: تغييرها يستوجب " +
      "إعادة الفحص مقابل قوائم العقوبات، وهذه الآلية لم تُبنَ بعد.",
    // DERIVED, not typed. «تصحيح» is the first word of `customerCorrectRefusalAct`
    // above; «تاريخ الميلاد والجنسية» and the clause after the colon are contiguous runs of the
    // note immediately above, which named both fields and said what changing them requires.
    customerCorrectIdentifiersOpen: "تصحيح تاريخ الميلاد والجنسية",
    customerCorrectIdentifiersHeading: "تصحيح تاريخ الميلاد والجنسية",
    customerCorrectIdentifiersIntro: "تاريخ الميلاد والجنسية: تغييرها يستوجب إعادة الفحص مقابل قوائم العقوبات.",
    customerCorrectIdentifiersRefusalAct: "تصحيح تاريخ الميلاد والجنسية",
    // SLICED from `customerCorrectIdentifiersNote` above, which names these two
    // fields in one sentence — «الاسم وتاريخ الميلاد والجنسية ورقم الهوية». Not
    // typed. Nationality needs no new key at all: `impFieldNationality` already
    // ships «الجنسية» as a standalone label for the import field list.
    customerFieldDateOfBirth: "تاريخ الميلاد",
    customerFieldNatureOfBusiness: "طبيعة النشاط",
    customerFieldLanguagePreference: "تفضيل اللغة",
    /*
     * 🔴 OWNER DECISION 214, ANSWER 11 — «وسيلة التواصل المفضّلة», and answer 12 — the
     * example row says «الأردن». ⚠️ The country word was a reported empty cell: it lives in the
     * ISO register's `nameAr`, which the web does not import, and the i18n tree carried it only
     * inside longer phrases — so slicing it would have been authoring a word.
     */
    customerFieldPreferredContactChannel: "وسيلة التواصل المفضّلة",
    customerFieldGivenName: "الاسم الأول",
    customerFieldFatherName: "اسم الأب",
    customerFieldGrandfatherName: "اسم الجد",
    customerFieldFamilyName: "اسم العائلة",
    customerRevealJustificationLabel: 'مبرر كشف {field} (يُسجَّل)',
    customerRevealJustificationRequired:
      "يلزم إدخال مبرر مكتوب لكشف هذا الحقل.",
    customerRevealConfirmButton: "تأكيد الكشف",
    customerRevealError: "تعذر كشف هذا الحقل — حاول مرة أخرى.",

    customerUbosHeading: "المستفيدون الحقيقيون النهائيون",
    customerUbosNone: "لا يوجد مسجل.",
    customerUboPep: "شخص سياسي ممثل للمخاطر",

    customerDocumentsHeading: "المستندات",
    customerDocumentsNone: "لا يوجد مرفق.",
    customerPaperKindLabel: "نوع الورقة",
    customerPaperKindIdentityCard: "بطاقة هوية",
    customerPaperKindPassport: "جواز سفر",
    customerPaperKindCommercialRegister: "سجل تجاري",
    customerPaperKindOther: "ورقة أخرى",
    customerPaperKindHint:
      "صورة الهوية أو جواز السفر تُظهر الرقم الوطني، فلا تُفتح إلا بصلاحية كشفه وبسبب مكتوب.",
    customerPaperKindNotSaid: "لم يُحدَّد نوعها",
    customerPaperKindNotSaidHint:
      "إلى أن يُحدَّد نوعها تُعامَل كصورة هوية. من لا يملك صلاحية كشف الرقم الوطني يسجّلها هوية أو جواز سفر فقط.",
    customerPaperKindCorrect: "صحّح النوع",
    customerPaperKindCorrectHint:
      "صورة الهوية أو جواز السفر لا تُحوَّل إلى نوع آخر إلا بصلاحية كشف الرقم الوطني.",
    customerPaperKindSave: "احفظ النوع",
    customerPaperKindSaveError: "تعذر حفظ نوع الورقة. حاول مرة أخرى.",
    customerPaperNeedsRevealCode:
      "هذه الصورة تُظهر الرقم الوطني. فتحها يحتاج صلاحية كشف الرقم الوطني.",
    customerPaperUnsaidNeedsRevealCode:
      "لم يُحدَّد نوع هذه الورقة، فتُعامَل كصورة هوية. فتحها يحتاج صلاحية كشف الرقم الوطني.",
    customerPaperOpenReason: "سبب فتح الصورة",
    customerPaperOpenReasonHint: "الصورة تُظهر الرقم الوطني، والسبب يُسجَّل.",
    customerPaperOpenConfirm: "تأكيد الفتح",

    customerNeedsAssessmentHeading: "تقييم الاحتياجات",
    customerNeedsAssessmentIntro:
      "استبيان مخاطر منظّم يقترح قائمة تغطية، تتم مراجعتها واعتمادها قبل أن تغذي فرصة تجارية أو طلب عروض أسعار.",
    customerNeedsAssessmentStartButton: "بدء تقييم احتياجات",
    customerNeedsAssessmentRefusalAct: 'بدء تقييم احتياجات',

    customerRiskSurveyHeading: "مسح المخاطر",
    customerRiskSurveyIntro:
      "مسح تفصيلي للأصول لكل موقع (المبنى / المعدات / المخزون / الربح السنوي / الأسطول)، لاشتقاق مبلغ التأمين وفترة التعويض، مجمّعة عبر المواقع.",
    customerRiskSurveyOpenButton: "فتح مسح المخاطر",
    customerRiskSurveyRefusalAct: 'عرض ملفات المخاطر لهذا العميل',

    customerInsuranceProgramHeading: "برنامج التأمين",
    customerInsuranceProgramIntro:
      "برنامج تأمين متعدد فروع التأمين يُبنى من قائمة تغطية معتمدة من تقييم الاحتياجات ومبلغ التأمين المشتق من مسح المخاطر، ثم يُعتمد نهائياً ليغذي طلب عروض الأسعار.",
    customerInsuranceProgramOpenButton: "فتح برنامج التأمين",
    customerInsuranceProgramRefusalAct: 'عرض برامج التأمين لهذا العميل',

    customerCrossSellHeading: "البيع المتبادل",
    customerCrossSellIntro:
      "فحص ليلي يقارن فروع التأمين في الوثائق السارية لهذا العميل بقائمة فروع تأمين مرجعية ويحدد الفجوات كفرص بيع متبادل للتحويل أو الرفض.",
    customerCrossSellOpenButton: "فتح فرص البيع المتبادل",
    customerCrossSellRefusalAct: 'عرض فرص البيع المتبادل لهذا العميل',

    customerUpSellHeading: "البيع الإضافي",
    customerUpSellIntro:
      "فحص ليلي يقارن مبلغ التأمين المصمم للممتلكات لهذا العميل بالقيمة الحالية لأصوله الممسوحة ويقترح زيادة عند وجود فجوة جوهرية.",
    customerUpSellOpenButton: "فتح توصيات البيع الإضافي",
    customerUpSellRefusalAct: 'عرض توصيات البيع الإضافي لهذا العميل',

    customerCrmHeading: "إدارة علاقات العملاء",
    customerCrmIntro:
      "تسجيل كل نقطة تواصل مع العميل ورؤية الجدول الزمني الشامل.",
    customerCrmOpenButton: "فتح الجدول الزمني للعلاقة",
    customerCrmRefusalAct: 'عرض السجل الكامل لهذا العميل',

    // CustomerOnboardingWizard.tsx
    customerWizardStepType: "نوع العميل",
    customerWizardStepProfile: "الملف الشخصي",
    customerWizardStepUbos: "المستفيدون الحقيقيون",
    customerWizardStepDocuments: "المستندات",
    customerWizardStepReview: "المراجعة والإرسال",
    customerWizardCreateError: "تعذر إنشاء العميل — حاول مرة أخرى.",
    customerDuplicateNameHeading: "يوجد عميل بهذا الاسم بالفعل",
    customerDuplicateNameIntro:
      "افتح السجل أدناه وتأكد: إن كان هو نفس الشخص فلا تنشئ سجلاً ثانياً، وإن كان شخصاً آخر يحمل الاسم نفسه فتابع الإنشاء.",
    customerDuplicateNameSamePerson: "هو نفس الشخص — لا تنشئ سجلاً",
    customerDuplicateNameDifferentPerson: "شخص آخر — أنشئ السجل",
    customerDuplicateNameAbandoned:
      "لم يُنشأ سجل. افتح سجل العميل القائم من القائمة أعلاه لمتابعة العمل عليه.",
    customerDuplicateCheckFailed:
      "تعذر التحقق من وجود عميل بالاسم نفسه — تابع بحذر وراجع القائمة يدوياً.",
    customerWizardUboError: "تعذرت إضافة هذا المستفيد الحقيقي — حاول مرة أخرى.",
    customerWizardDocError: "تعذر إرفاق هذا المستند — حاول مرة أخرى.",
    /*
     * MESSAGE 74 ROW 1 — the draft autosave.
     *
     * ⚠️ DECISION 180 RULING 1 — an ERROR sentence, so the engineer writes it, per site, from what
     * the refusal actually is. Registered in `docs/arabic-written-by-engineer.md`.
     *
     * ⛔ NOT «تعذر الحفظ — حاول مرة أخرى» like its four siblings above, and the difference is the
     * point: there is no button she pressed and nothing to retry. The save is a BACKGROUND write,
     * so the three things she needs are that her typing is still on the screen, that the next step
     * will try again, and what to do if it keeps failing — which is to finish rather than to close.
     */
    customerWizardDraftSaveError:
      "تعذّر حفظ المسوّدة الآن. ما أُدخِل ما زال ظاهراً على الشاشة، ويُعاد الحفظ مع كل خطوة؛ وإن تكرّر التعذّر فأتمّ التسجيل قبل إغلاق الصفحة.",
    /* ⛔ NO NEW ARABIC: «آخر تحديث» is already shipping on four screens. A draft's own word for
       «saved» would be a fifth way of saying something the product already says. */
    customerWizardDraftSavedLabel: "آخر تحديث",
    /* ⛔ NO NEW ARABIC: «إزالة» already ships as four screen-scoped keys with this exact
       value (`rcScopeRemove`, `cbjApprovalRemoveBranch`, `rsRemoveAssetButton`,
       `policyQcRemoveItem`). A fifth key with the same word is this repository's convention —
       a key belongs to its screen — where reusing another screen's key is not. */
    customerWizardRemoveRowButton: "إزالة",
    /*
     * MESSAGE 74 ROW 1 — the last button did part of its work and stopped.
     *
     * ⚠️ DECISION 180 RULING 1 — an ERROR sentence, written per site. Registered in
     * `docs/arabic-written-by-engineer.md`.
     *
     * 🔴 IT EXISTS BECAUSE «تعذر إنشاء العميل — حاول مرة أخرى» WOULD BE FALSE HERE, AND DANGEROUS.
     * The last button creates, attaches the owners, attaches the documents, starts the file and
     * submits it — five routes with no transaction across them. A failure after the first leaves a
     * REAL customer, so the create sentence would be untrue, and the retry it invites is exactly
     * what makes the duplicate that layer 1 on this same screen exists to prevent.
     *
     * ⟶ So it says the three things she can act on: the customer EXISTS, not everything was
     *   attached, and the customer's own file is where the rest is completed.
     */
    customerWizardPartlyAttachedError:
      "أُنشئ العميل، ولم يكتمل إرفاق كل ما أُدخِل أو إرسال ملف اعرف عميلك. ⛔ لا تُعِد الإنشاء — سيُنشئ سجلاً ثانياً لنفس العميل. افتح ملف العميل من قائمة العملاء وأكمل ما نقص من هناك.",
    /*
     * ⛔ NO INVENTED PHRASE: «ملف العميل» is already shipping — `operations.ts`'s own
     * «ابدأ تقييماً من ملف العميل» — and «افتح» is the imperative the sentence directly above this
     * one uses for the same destination. This is a SPAN of text the product already says, which is
     * the whole of the no-new-Arabic rule; the first draft of this comment claimed a
     * `customerFileHeading` family that does not exist, and a justification nobody checked is how a
     * rule quietly stops being followed.
     */
    customerWizardOpenCreatedButton: "افتح ملف العميل",
    customerWizardTypeQuestion: "هل هذا العميل فرد أم شركة؟",
    customerWizardProfileHeadingCorporate: "الملف الشخصي للشركة",
    customerWizardProfileHeadingIndividual: "الملف الشخصي للفرد",
    customerWizardFatherNameOptionalLabel: "اسم الأب (اختياري)",
    customerWizardGrandfatherNameOptionalLabel: "اسم الجد (اختياري)",
    customerWizardLegalNameLabel: "الاسم القانوني (المسجل)",
    customerWizardRegistrationNumberLabel: "رقم السجل التجاري",
    customerWizardTaxRegLabel: "الرقم الضريبي (اختياري)",
    customerWizardLanguageArabicOption: "العربية",
    customerWizardLanguageEnglishOption: "الإنجليزية",
    customerWizardCreatingButton: "جارٍ الإنشاء…",
    customerWizardCreateButton: "إنشاء العميل وبدء اعرف عميلك",
    customerWizardUbosIntroPrefix: "سجّل كل فرد له ملكية أو سيطرة جوهرية على",
    customerWizardUbosIntroSuffix: ".",
    customerWizardOwnershipPercentLabel: "نسبة الملكية %",
    customerWizardPepCheckboxLabel: "شخص سياسي ممثل للمخاطر (PEP)",
    customerWizardAddOwnerButton: "إضافة مالك",
    customerWizardDocumentsHeading: "المستندات الداعمة",
    customerWizardDocumentsIntroPrefix:
      "مستندات الطلب/العرض لملف اعرف عميلك الخاص بـ",
    customerWizardDocumentsIntroSuffix:
      "، ارفع الورقة نفسها: الهوية أو جواز السفر أو السجل التجاري. تُحفَظ مشفّرة وتُفتَح من ملف العميل.",
    customerWizardClassificationLabel: "التصنيف",
    customerWizardClassificationConfidentialOption: "سري",
    customerWizardClassificationHighlyConfidentialOption:
      "سري للغاية (مثال: صورة الهوية)",
    customerWizardAttachDocumentButton: "إرفاق مستند",
    customerWizardReviewContactLine: "التواصل: {phone} / {email}",
    customerWizardReviewUbosLine: "عدد المستفيدين الحقيقيين المسجلين: {count}",
    customerWizardReviewDocumentsLine: "عدد المستندات المرفقة: {count}",
    customerWizardReviewSubmitIntro:
      "الإرسال يحيل ملف اعرف عميلك إلى الالتزام لفحص العقوبات " +
      'والاعتماد — يبقى العميل بحالة "بانتظار اعرف عميلك" حتى يُعتمد.',

    // customers/new/page.tsx
    customerNewHeading: "تهيئة عميل",
    customerNewIntro:
      "معالج اعرف عميلك خطوة بخطوة: نوع العميل، الملف الشخصي، المستفيدون الحقيقيون (للشركات)، المستندات الداعمة، ثم الإرسال إلى الالتزام للفحص والاعتماد.",
    customerNewRefusalAct: 'إضافة عميل',

    // KycQueue.tsx + customers/kyc-queue/page.tsx
    kycQueuePageHeading: "قائمة فحص اعرف عميلك",
    kycQueuePageIntro:
      "تشغيل فحص العقوبات، وتوجيه النتائج عالية المخاطر عبر العناية الواجبة المعززة، واعتماد أو رفض كل ملف اعرف عميلك. الاعتماد يُفعّل العميل؛ ومبدأ الفصل بين المُعِد والمدقق يمنع موظف الالتزام الذي سجّل الملف من اعتماده أيضاً.",
    kycQueueApproveCanAct: 'العمل على قائمة اعرف عميلك والاطلاع على ما ينتظره كل ملف',
    kycQueueApproveCannotAct: 'الموافقة على ملف أو رفضه',
    kycQueueRefusalAct: 'العمل على قائمة اعرف عميلك',
    kycQueueActionFailed: "تعذر تنفيذ الإجراء — حاول مرة أخرى.",
    kycQueueEmpty: "لا يوجد شيء في قائمة اعرف عميلك حالياً.",
    kycQueueColumnCustomer: "العميل",
    kycQueueHighRiskResult: "نتيجة فحص عالية المخاطر",
    kycQueueRunScreeningButton: "تشغيل الفحص",
    kycQueueEnterEddButton: "الدخول في العناية الواجبة المعززة",
    kycQueueApproveButton: "اعتماد",
    kycQueueRejectReasonPlaceholder: "سبب الرفض",
    kycQueueRejectButton: "رفض",
    // Part B §17 — the screening hold.
    kycHoldLoading: "جارٍ التحقق من حالة الفحص…",
    kycHoldNoHold: "لا يوجد تعليق على الفحص.",
    kycHoldReviewRequired: "يلزم قبول مكتوب قبل الاعتماد",
    kycHoldNoMatches: 'تمت المطابقة مقابل قائمة مُحمَّلة ولم تظهر أي مطابقة.',
    kycHoldBlocked: "الاعتماد ممنوع بسبب نتيجة الفحص",
    kycHoldReasonPlaceholder: "اذكر ما الذي يتم قبوله ولماذا",
    kycHoldReasonLabel: "قبول تعليق الفحص",
    kycHoldBlockedExplainer:
      "لا يمكن رفع هذا التعليق بأي سبب مكتوب. راجع المطابقة المؤكدة أولاً.",
    kycHoldPriorReleases: "حالات قبول سابقة",
    kycHoldConfigProblems: "إعدادات تعليق غير صالحة",
    kycStatusDraft: "مسودة",
    kycStatusSubmitted: "مُرسل",
    kycStatusScreening: "قيد الفحص",
    kycStatusEdd: "عناية واجبة معززة",
    kycStatusComplianceReview: "مراجعة الالتزام",
    kycStatusApproved: "معتمد",
    kycStatusRejected: "مرفوض",
    kycStatusPeriodicReviewDue: "مراجعة دورية مستحقة",
  },
  EN: {
    // The screen's own words live in `module3.ts` (m3Imp…); these four are read elsewhere too.
    impHeading: 'Customer import',
    impFileChoose: 'Choose a file',
    impFileNone: 'No file chosen',
    impFieldNationality: 'Nationality',
    customersHeading: "Customers",
    customersProcessIntro:
      "Customer acquisition and onboarding (individual and corporate), KYC, and " +
      "beneficial ownership.",
    customersOnboardButton: "+ Onboard a new customer",
    customersSearchLabel: "Search",
    customersViewProfileAria: "View profile — {name}",
    customersRefusalAct: 'find and list customers',
    customersColName: 'Customer',
    customersColType: 'Type',
    customersNoneMatch: "No customers match your search.",
    customersNoneYet: "No customers yet.",
    customersNoneAssignedToYou: 'No customers are assigned to you.',
    customersNoneAssignedToYouImport:
      'No customers are assigned to you. Customers you bring in through Customer import are assigned to you.',

    customerTypeIndividual: "Individual",
    customerTypeCorporate: "Corporate",
    customerStatusPendingKyc: "Pending KYC",
    kycQueueOnlyNeedsWork: 'Needs work only',
    customerStatusActive: "Active",
    customerStatusSuspended: "Suspended",
    customerStatusClosed: "Closed",
    customerStatusLabel: "Status: {status}",

    // customers/[id]/page.tsx — profile
    customerProfileBackButton: "← All customers",
    customerProfileNotFound:
      "This customer could not be found — it may not exist, or you may not have access to it.",
    customerProfileTypeStatusLine: "{type} — Status: {status}",
    customerKycStageLine: 'KYC file: {stage}',
    customerKycStageQueueLink: 'Open the KYC queue',
    customerKycStageNone: 'No KYC file has been opened for this customer yet.',
    customerProfileFieldReveal: "Reveal",
    custIdentityTab: "Identity",
    customerConsentLabel: "Onboarding / KYC consent",
    customerNoOnboardingConsentWarning:
      'No consent is recorded for this customer.',
    customerFieldNationalId: "National ID",
    customerFieldContactPhone: "Contact phone",
    customerFieldContactEmail: "Contact email",
    customerFieldRegistrationNumber: "Registration number",
    customerFieldRegisteredAddress: "Registered address",
    customerCorrectHeading: "Correct contact details",
    customerCorrectIntro:
      "Correct the phone number, email address or registered address. Leave a field " +
      "blank to leave it unchanged — the fields start empty deliberately, because " +
      "what the page shows is masked rather than the value itself.",
    customerCorrectOpen: "Correct contact details",
    customerCorrectPhone: "New phone number",
    customerCorrectEmail: "New email address",
    customerCorrectAddress: "New registered address",
    customerCorrectReason: "Reason for the correction",
    customerCorrectReasonHint:
      "The reason is stored against every corrected field and attributed to you. Say " +
      "who reported the error and how you verified it.",
    customerCorrectSubmit: "Record the correction",
    customerCorrectCancel: "Cancel",
    customerCorrectError: "Could not record the correction — try again.",
    customerCorrectRefusalAct: "correct a customer's contact details",
    // CORRECTED 2026-10-28 — see the Arabic side. Two of the four named here are correctable now.
    customerCorrectIdentifiersNote:
      "Name and national ID are not corrected here: changing one is a screening " +
      "event against the sanctions lists, and that mechanism is not built for them. " +
      "Date of birth and nationality have their own form, which re-screens.",
    customerCorrectIdentifiersOpen: "Correct date of birth or nationality",
    customerCorrectIdentifiersHeading: "Correct date of birth or nationality",
    customerCorrectIdentifiersIntro:
      "Date of birth and nationality: changing either requires re-screening " +
      "against the sanctions lists, which happens when you save.",
    customerCorrectIdentifiersRefusalAct:
      "correct a customer's date of birth or nationality",
    // Sliced from the same sentence, capitalised for a label position.
    customerFieldDateOfBirth: "Date of birth",
    customerFieldNatureOfBusiness: "Nature of business",
    customerFieldLanguagePreference: "Language preference",
    customerFieldPreferredContactChannel: "Preferred contact channel",
    customerFieldGivenName: "Given name",
    customerFieldFatherName: "Father's name",
    customerFieldGrandfatherName: "Grandfather's name",
    customerFieldFamilyName: "Family name",
    customerRevealJustificationLabel:
      "Justification for revealing {field} (logged)",
    customerRevealJustificationRequired:
      "A written justification is required to reveal this field.",
    customerRevealConfirmButton: "Confirm reveal",
    customerRevealError: "Could not reveal this field — try again.",

    customerUbosHeading: "Ultimate Beneficial Owners",
    customerUbosNone: "None recorded.",
    customerUboPep: "PEP",

    customerDocumentsHeading: "Documents",
    customerDocumentsNone: "None attached.",
    customerPaperKindLabel: "Kind of paper",
    customerPaperKindIdentityCard: "Identity card",
    customerPaperKindPassport: "Passport",
    customerPaperKindCommercialRegister: "Commercial register",
    customerPaperKindOther: "Another paper",
    customerPaperKindHint:
      "The picture of an identity card or a passport shows the national number, so it opens only with the permission to reveal it and a written reason.",
    customerPaperKindNotSaid: "its kind is not recorded",
    customerPaperKindNotSaidHint:
      "Until its kind is recorded it is treated as an identity paper. Without the permission to reveal the national number it can only be recorded as an identity card or a passport.",
    customerPaperKindCorrect: "Correct the kind",
    customerPaperKindCorrectHint:
      "An identity card or a passport is changed to another kind only with the permission to reveal the national number.",
    customerPaperKindSave: "Save the kind",
    customerPaperKindSaveError: "The kind could not be saved. Try again.",
    customerPaperNeedsRevealCode:
      "This picture shows the national number. Opening it needs the permission to reveal the national number.",
    customerPaperUnsaidNeedsRevealCode:
      "The kind of this paper is not recorded, so it is treated as an identity paper. Opening it needs the permission to reveal the national number.",
    customerPaperOpenReason: "Reason for opening the picture",
    customerPaperOpenReasonHint:
      "The picture shows the national number, and the reason is recorded.",
    customerPaperOpenConfirm: "Confirm opening",

    customerNeedsAssessmentHeading: "Needs assessment",
    customerNeedsAssessmentIntro:
      "A structured risk questionnaire that recommends a coverage list, " +
      "reviewed and approved before it feeds an opportunity or RFQ.",
    customerNeedsAssessmentStartButton: "Start a needs assessment",
    customerNeedsAssessmentRefusalAct: 'start a needs assessment',

    customerRiskSurveyHeading: "Risk survey",
    customerRiskSurveyIntro:
      "The detailed asset survey per location (building / equipment / " +
      "stock / annual profit / fleet), deriving the Sum Insured and indemnity " +
      "period, consolidated across sites.",
    customerRiskSurveyOpenButton: "Open the risk survey",
    customerRiskSurveyRefusalAct: "view this customer's risk profiles",

    customerInsuranceProgramHeading: "Insurance program",
    customerInsuranceProgramIntro:
      "A multi-line Insurance Program assembled from an approved " +
      "needs assessment's coverage list and the risk survey's derived " +
      "Sum Insured, then finalized to feed an RFQ.",
    customerInsuranceProgramOpenButton: "Open the insurance program",
    customerInsuranceProgramRefusalAct: "view this customer's insurance programmes",

    customerCrossSellHeading: "Cross-sell",
    customerCrossSellIntro:
      "A nightly scan compares this customer's in-force " +
      "policy lines against a benchmark line list and flags the gaps as " +
      "cross-sell opportunities to convert or dismiss.",
    customerCrossSellOpenButton: "Open cross-sell opportunities",
    customerCrossSellRefusalAct: "view this customer's cross-sell opportunities",

    customerUpSellHeading: "Up-sell",
    customerUpSellIntro:
      "A nightly job compares this customer's designed " +
      "property Sum Insured against the current value of their surveyed " +
      "assets and proposes an increase where the gap is material.",
    customerUpSellOpenButton: "Open up-sell recommendations",
    customerUpSellRefusalAct: "view this customer's up-sell recommendations",

    customerCrmHeading: "Relationship (CRM)",
    /*
     * 🔴 CLOSURE B ITEM 24 (decision 191) — AND THE AUTHORITY IS OWNER DECISION 153 §٢ ROW ١٨,
     * WHICH HAD ALREADY REMOVED THIS CLAUSE FROM THE ARABIC.
     *
     * Row ١٨ dropped «the trailing parenthetical listing which modules the 360° timeline can reach
     * yet» — `decision-150.strings.test.ts` applies that span to her decision-150 annex text at
     * comparison time and says so in its own header. So the Arabic lost the clause by her ruling
     * and THE ENGLISH WAS NEVER FOLLOWED THROUGH: «(interactions today, plus policies, claims and
     * complaints once those modules exist)» was still here.
     *
     * ⚠️ And the clause had gone FALSE as well as unruled — Domains B, C and E are built, so it
     * told an English reader those modules do not exist yet. Both reasons point the same way.
     *
     * ⛔ THE ARABIC IS NOT TOUCHED: it is the half that already obeys her.
     */
    customerCrmIntro:
      "Log every customer touchpoint and see the 360° timeline.",
    customerCrmOpenButton: "Open the relationship timeline",
    customerCrmRefusalAct: "view this customer's full history",

    // CustomerOnboardingWizard.tsx
    customerWizardStepType: "Customer type",
    customerWizardStepProfile: "Profile",
    customerWizardStepUbos: "Beneficial owners",
    customerWizardStepDocuments: "Documents",
    customerWizardStepReview: "Review & submit",
    customerWizardCreateError: "Could not create the customer — try again.",
    customerDuplicateNameHeading: "A customer with this name already exists",
    customerDuplicateNameIntro:
      "Open the record below and check: if it is the same person, do not create a second record; if it is somebody else with the same name, carry on.",
    customerDuplicateNameSamePerson: "Same person — do not create a record",
    customerDuplicateNameDifferentPerson: "A different person — create the record",
    customerDuplicateNameAbandoned:
      "No record was created. Open the existing customer from the list above to carry on with them.",
    customerDuplicateCheckFailed:
      "Could not check for a customer with the same name — carry on with care and check the list yourself.",
    customerWizardUboError: "Could not add this beneficial owner — try again.",
    customerWizardDocError: "Could not attach this document — try again.",
    customerWizardDraftSaveError:
      "Could not save the draft just now. What you entered is still on screen and the save is retried at every step; if it keeps failing, finish the registration before closing the page.",
    customerWizardDraftSavedLabel: "Last updated",
    customerWizardRemoveRowButton: "Remove",
    customerWizardPartlyAttachedError:
      "The customer was created, but not everything you entered was attached and the KYC file may not have been submitted. Do not create again — it would make a second record for the same customer. Open the customer's file from the customer list and finish from there.",
    customerWizardOpenCreatedButton: "Open the customer's file",
    customerWizardTypeQuestion: "Is this an individual or corporate customer?",
    customerWizardProfileHeadingCorporate: "Corporate profile",
    customerWizardProfileHeadingIndividual: "Individual profile",
    customerWizardFatherNameOptionalLabel: "Father's name (optional)",
    customerWizardGrandfatherNameOptionalLabel: "Grandfather's name (optional)",
    customerWizardLegalNameLabel: "Legal (registered) name",
    customerWizardRegistrationNumberLabel: "Commercial registration number",
    customerWizardTaxRegLabel: "Tax registration number (optional)",
    customerWizardLanguageArabicOption: "Arabic",
    customerWizardLanguageEnglishOption: "English",
    customerWizardCreatingButton: "Creating…",
    customerWizardCreateButton: "Create customer & start KYC",
    customerWizardUbosIntroPrefix:
      "Record every individual with significant ownership or control of",
    customerWizardUbosIntroSuffix: ".",
    customerWizardOwnershipPercentLabel: "Ownership %",
    customerWizardPepCheckboxLabel: "Politically Exposed Person (PEP)",
    customerWizardAddOwnerButton: "Add owner",
    customerWizardDocumentsHeading: "Supporting documents",
    customerWizardDocumentsIntroPrefix: "Application/proposal documents for",
    customerWizardDocumentsIntroSuffix:
      "'s KYC file. Upload the paper itself: the identity card, the passport or the commercial register. It is stored encrypted and opened from the customer's file.",
    customerWizardClassificationLabel: "Classification",
    customerWizardClassificationConfidentialOption: "Confidential",
    customerWizardClassificationHighlyConfidentialOption:
      "Highly confidential (e.g. ID scan)",
    customerWizardAttachDocumentButton: "Attach document",
    customerWizardReviewContactLine: "Contact: {phone} / {email}",
    customerWizardReviewUbosLine: "Beneficial owners recorded: {count}",
    customerWizardReviewDocumentsLine: "Documents attached: {count}",
    customerWizardReviewSubmitIntro:
      "Submitting hands this KYC file to Compliance for sanctions screening and " +
      "approval — the Customer stays PENDING_KYC until it's approved.",

    // customers/new/page.tsx
    customerNewHeading: "Onboard a customer",
    customerNewIntro:
      "A step-by-step KYC wizard: customer type, profile, beneficial owners " +
      "(if corporate), supporting documents, then submission to Compliance for screening " +
      "and approval.",
    customerNewRefusalAct: 'add a customer',

    // KycQueue.tsx + customers/kyc-queue/page.tsx
    kycQueuePageHeading: "KYC compliance queue",
    kycQueuePageIntro:
      "Run sanctions screening, route high-risk results through " +
      "enhanced due diligence, and approve or reject each KYC file. Approving activates " +
      "the Customer; maker/checker prevents the capturing officer from also being the approver.",
    kycQueueApproveCanAct: 'work the KYC queue and see what each file is waiting for',
    kycQueueApproveCannotAct: 'approve or reject a file',
    kycQueueRefusalAct: 'work the KYC queue',
    kycQueueActionFailed: "Action failed — try again.",
    kycQueueEmpty: "Nothing in the KYC queue right now.",
    kycQueueColumnCustomer: "Customer",
    kycQueueHighRiskResult: "High-risk screening result",
    kycQueueRunScreeningButton: "Run screening",
    kycQueueEnterEddButton: "Enter enhanced due diligence",
    kycQueueApproveButton: "Approve",
    kycQueueRejectReasonPlaceholder: "Rejection reason",
    kycQueueRejectButton: "Reject",
    // Part B §17 — the screening hold.
    kycHoldLoading: "Checking screening status…",
    kycHoldNoHold: "No screening hold.",
    kycHoldReviewRequired: "A written acceptance is required before approval",
    kycHoldNoMatches: 'Checked against a populated list — no matches.',
    kycHoldBlocked: "Approval is blocked by the screening result",
    kycHoldReasonPlaceholder: "State what is being accepted, and why",
    kycHoldReasonLabel: "Accept the screening hold",
    kycHoldBlockedExplainer:
      "No written reason releases this hold. Work the confirmed match first.",
    kycHoldPriorReleases: "Previously accepted",
    kycHoldConfigProblems: "Invalid hold configuration",
    kycStatusDraft: "Draft",
    kycStatusSubmitted: "Submitted",
    kycStatusScreening: "Screening",
    kycStatusEdd: "Enhanced due diligence",
    kycStatusComplianceReview: "Compliance review",
    kycStatusApproved: "Approved",
    kycStatusRejected: "Rejected",
    kycStatusPeriodicReviewDue: "Periodic review due",
  },
} as const;
