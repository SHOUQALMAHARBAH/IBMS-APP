// Operations & administration cluster — Employees (#66), Vendors (#67/#71),
// Documents (#70), Knowledge Base (#74), BCP/DR (#72-73), Information Assets
// (#69), Access Recertification, Claims Analytics (#30), Risk Profiles (#6),
// Insurance Programs (#7), Needs Assessments (#5), Prospects (#2), account
// Security, and the Home launcher.
//
// Prefix notes: `ia` is already taken by insurer-accounting, so Information
// Assets uses `iasset`. `usr*` and `ren*` at the end were CONVERTED from
// inline ternaries on settings/users and renewal-cases — that Arabic is moved
// verbatim, and the keys read mechanically because they were generated.
export const OPERATIONS = {
  AR: {
    // ---- Account security -------------------------------------------------
    secHeading: 'الأمان',
    secMfaHeading: 'المصادقة متعدّدة العوامل',
    // A QR is unusable to anyone whose authenticator is on the SAME device as the screen, or who
    // has no camera, or whose camera cannot focus on it. The key is the same secret in a form a
    // person can type, which is why every authenticator offers manual entry.
    secManualKeyLabel: 'أو أدخل هذا المفتاح يدوياً في التطبيق:',
    secManualKeyHint:
      'استخدم هذا إن كان تطبيق المصادقة على نفس الجهاز، أو إن لم تتمكن من مسح الرمز.',
    secScanInstruction:
      'امسح رمز الاستجابة السريعة بتطبيق المصادقة لديك، ثم أدخل الرمز المكوّن من ستة أرقام الذي يعرضه.',
    secSession: 'الجلسة',
    secEnrollError: 'تعذّر بدء تسجيل المصادقة متعدّدة العوامل.',
    secEnabledMessage: 'تم تفعيل المصادقة متعدّدة العوامل على حسابك.',
    secInvalidCode: 'رمز غير صحيح — حاول مرة أخرى.',
    secEnabled: 'مُفعَّلة',
    /*
     * 🔴 THE ONLY THING THIS PANE SAID TO AN ENROLLED READER WAS «مُفعَّلة» — message 72 item 17,
     * owner decision 199. Every block below it is `user.mfaEnabled ? null : …`, so a reader who
     * had already paired an authenticator opened the tab and met one word and nothing to do.
     *
     * ⛔ AND THE OBVIOUS FILLING — «pair a new authenticator» — IS REFUSED ON A MEASUREMENT.
     * `POST /auth/mfa/totp/enroll` really does mint a second credential for an already-enrolled
     * user, so the control would work; but `MfaCredentialRepository.activate` does NOT deactivate
     * the previous one, so re-pairing would leave the OLD authenticator valid. Whether replacing
     * a device revokes the device it replaces is a decision about account access, which is one of
     * the three things the standing rules stop for.
     *
     * ⟶ So the pane says what IS true: the account is protected, and the way to change the
     * authenticator is through the administrator, because there is no self-service path. That is
     * the «say what to do next» rule `check:load-error-way-forward` enforces one layer over.
     */
    secMfaEnrolledNote:
      'حسابك محميّ بتطبيق مصادقة. إن غيّرت جهازك أو فقدته، راجع مسؤول النظام لإعادة التسجيل — لا يمكن تغيير التطبيق من هنا.',
    secNotEnrolled: 'غير مسجَّلة — مطلوبة قبل استخدام معظم أجزاء النظام',
    secQrAlt: 'رمز الاستجابة السريعة لتسجيل المصادقة',
    secAuthCodeLabel: 'رمز المصادقة',
    secAccessEnds: 'ينتهي وصولك إلى النظام في: {at}',
    secVerifyingButton: 'جارٍ التحقّق…',
    secVerifyButton: 'التحقّق والتفعيل',
    secStartingButton: 'جارٍ البدء…',
    secEnrollButton: 'تسجيل تطبيق المصادقة',

    // ---- Employees (#66) ---------------------------------------------------
    empHeading: 'الموظفون',
    empIntro:
      'سجلات الموظفين، وتتبّع التراخيص والشهادات، والتوعية الأمنية والتدريب.',
    empNone: 'لا توجد سجلات موظفين بعد.',
    empColName: 'الاسم',
    empColPosition: 'المسمّى الوظيفي',
    empColLicensedRole: 'الدور المرخَّص',
    empColHireDate: 'تاريخ التعيين',
    empColTerminated: 'منتهية خدمته',
    empViewButton: 'عرض',
    /*
     * 🔴 MESSAGE 74 ROW 7l — THIS SUGGESTED THE ONE VALUE THE API REFUSES BY NAME.
     *
     * It read «مثال: ممثل وسيط مرخَّص من البنك المركزي الأردني», and the English twin read «e.g.
     * CBJ-licensed Broker Representative» — which is **verbatim one of the two spellings module 0
     * item (g) migrated OUT of this column**, and which `looksLikeCbjApproval` now refuses on
     * sight. A reader following the example was refused, with a sentence telling them to use a
     * different field.
     *
     * ⛔ AND THE FIELD IS NOT A LIST, WHICH IS THE OTHER HALF. The census had it down as a closed
     * legal set — «the licensed roles article 3 names». It is the opposite: the CBJ capacity is
     * a STRUCTURED field of its own since item (g), and this column is what is left for OTHER
     * regulated certifications, which no instrument enumerates. ⟶ Free text, and the example now
     * points at the kind of thing it is actually for.
     */
    empLicensedRolePlaceholder:
      'مثال: شهادة مهنية في التأمين — واعتمادُ البنك المركزي يُسجَّل في خانته الخاصة',
    empLoading: 'جارٍ التحميل…',
    empLoadError: 'تعذّر تحميل الموظفين — حاول مرة أخرى.',
    empCreateError: 'تعذّر إنشاء سجل الموظف.',
    empRefusalAct: 'عرض الموظفين',
    // § 1.83 — the narrow reveal search. Arabic FIRST because this is an Arabic-first platform and a
    // Compliance Officer in Amman is the primary reader of this screen.
    empRevealHeading: 'كشف الرقم الوطني لموظف',
    empRevealIntro:
      'ابحث عن الشخص بالاسم، ثم اكشف رقمه الوطني مع بيان السبب. لا تُتاح هنا أي بيانات أخرى عن الموظفين.',
    empRevealSearchLabel: 'اسم الموظف',
    empRevealSearchPlaceholder: 'مثال: أحمد الزعبي',
    empRevealSearchHint:
      'الاسم مطلوب — حرفان على الأقل. لا توجد قائمة بجميع الموظفين على هذه الشاشة.',
    empRevealSearchButton: 'بحث',
    empRevealSearching: 'جارٍ البحث…',
    empRevealNothingSearchedYet: 'اكتب اسمًا للبدء.',
    empRevealNoMatches: 'لا يوجد موظف بهذا الاسم.',
    empRevealSearchError: 'تعذّر تنفيذ البحث — حاول مرة أخرى.',
    /*
     * ⛔ `empRevealRefusalAct` WAS REMOVED HERE IN MESSAGE 74 ROW 3, AND `screen-copy.test.ts` IS
     * WHAT REQUIRED THE DECISION.
     *
     * It was the act in `/employees/reveal`'s own refusal: that screen was a DESTINATION whose only
     * purpose was the reveal, so a reader arriving without the grant had come for exactly the thing
     * being refused and naming it helped. Row 3 removed the destination — the search is a component
     * `/employees` renders for the one reader who may reveal and may not read the register.
     *
     * ⟶ A reader with NEITHER code now asks for the REGISTER and is answered about `employee.read`,
     *   which is the code they were actually refused. Naming the reveal at somebody who never asked
     *   for it would be a worse sentence, so the act has no honest site left.
     *
     * ⚠️ AND THE ORPHAN-ACT GATE IS BINARY ON PURPOSE — «a screen that used to refuse a reader now
     * says NOTHING» is the usual meaning of an unused act key, and it has no exemption list. This
     * one is the rare correct drop, so the key goes rather than the gate being loosened; it is in
     * git if a site for it ever returns.
     */
    empRevealNoPosition: 'المسمّى الوظيفي غير مسجَّل',
    empRevealCurrent: 'على رأس عمله',
    empRevealFormer: 'انتهت خدمته',
    empRevealStartButton: 'كشف الرقم الوطني',
    empRevealReasonLabel: 'سبب الكشف (عشرة أحرف على الأقل)',
    empRevealConfirmButton: 'تأكيد الكشف',
    empRevealNationalIdLabel: 'الرقم الوطني:',
    empRevealFailed: 'تعذّر كشف الرقم الوطني.',
    empRevealLoading: 'جارٍ التحميل…',
    empSubmitButton: 'تسجيل الموظف',
    empLicensedRole: 'الدور المرخَّص (اختياري)',
    empHireDate: 'تاريخ التعيين',
    empPosition: 'المسمّى الوظيفي (اختياري)',
    empNationalId: 'الرقم الوطني',
    empFamilyName: 'اسم العائلة',
    empGrandfatherName: 'اسم الجد (اختياري)',
    empFatherName: 'اسم الأب (اختياري)',
    empGivenName: 'الاسم الأول',
    empCreateHeading: 'تسجيل موظف جديد',

    // ---- The unified person form: one screen, one Save ----------------------
    empPersonHeading: 'بيانات الشخص',
    empEnglishNameHeading: 'الاسم بالإنجليزية (اختياري)',
    empEnglishNameHint:
      'لا يُترجم النظام الاسم العربي تلقائياً — إن تُرك فارغاً يبقى فارغاً، ويظهر الاسم العربي في كل الشاشات.',
    empGivenNameEn: 'الاسم الأول بالإنجليزية',
    empFatherNameEn: 'اسم الأب بالإنجليزية',
    empGrandfatherNameEn: 'اسم الجد بالإنجليزية',
    empFamilyNameEn: 'اسم العائلة بالإنجليزية',
    empPlacementHeading: 'الموقع في المنظمة',
    empDepartment: 'القسم',
    empBranch: 'فرع المكتب',
    empUnset: '— غير محدَّد —',
    empOrgUnitsMissing:
      'لا توجد أقسام أو فروع للمكتب بعد. أنشئها من شاشة أقسام المكتب وفروعه أولاً.',
    empOrgUnitsLink: 'أقسام المكتب وفروعه',
    empAccountHeading: 'حساب الدخول',
    empGiveLogin: 'منح هذا الشخص حساب دخول',
    empGiveLoginHint:
      'حفظ واحد يُنشئ الشخص وحسابه معاً. الاسم يُبنى من أجزاء الاسم أعلاه، والقسم وفرع المكتب يُستخدمان للاثنين.',
    empAccountNeedsOrgUnits:
      'حساب الدخول يحتاج قسماً وفرعاً للمكتب. أنشئ واحداً من كل منهما من شاشة أقسام المكتب وفروعه، ثم عد إلى هنا.',
    empAccountEmail: 'البريد الإلكتروني',
    empTempPassword: 'كلمة مرور مؤقتة',
    empTempPasswordHint:
      'سيُطلب من الشخص تغييرها وتسجيل عامل مصادقة ثانٍ عند أول دخول.',
    empRolesHeading: 'الأدوار',
    empRolesHint: 'دور واحد على الأقل — الحساب بلا أدوار لا يملك أي صلاحية.',
    empRolesNone: 'لا توجد أدوار فعّالة لمنحها.',
    empRoleRequired: 'اختر دوراً واحداً على الأقل.',
    empRegistrationType: 'طريقة الدخول',
    empRegistrationDefault: 'كلمة مرور في هذا النظام',
    empRegistrationWindows: 'حساب ويندوز (مُسجَّل فقط)',
    empRegistrationHint:
      'مُسجَّل للتوثيق فقط — لا يوجد ربط مع مجال ويندوز بعد، وكل حساب يحتاج كلمة مرور هنا.',
    empSubmitWithLogin: 'تسجيل الشخص وإنشاء الحساب',
    empCreatedPerson: 'تم تسجيل الشخص.',
    empCreatedWithLogin: 'تم تسجيل الشخص وإنشاء حساب الدخول.',
    empLoginCanAct: 'تسجيل الأشخاص',
    empLoginCannotAct: 'منحهم حساب دخول',

    // ---- Vendors (#67 / #71) ------------------------------------------------
    venHeading: 'المورّدون',
    venIntro:
      'سجل المورّدين المشترك — مورّدو المشتريات العامّون («أخرى») إلى جانب مورّدي إدارة المورّدين المصنَّفين حسب المخاطر (شركة تأمين، معيد تأمين، خبير معاينة، تقنية معلومات/سحابة، طباعة/أرشفة، تسويق/مركز اتصال). افتح المورّد لتصنيف مخاطره واتفاقيات معالجة البيانات وإنهاء التعاقد.',
    venColName: 'الاسم',
    venColType: 'النوع',
    venColRiskTier: 'فئة المخاطر',
    venManageButton: 'إدارة',
    venSearchPlaceholder: 'الاسم، بالعربية أو الإنجليزية',
    venLoading: 'جارٍ التحميل…',
    venNoneMatch: 'لا يوجد مورّد يطابق بحثك.',
    venNone: 'لا توجد سجلات مورّدين بعد.',
    venLoadError: 'تعذّر تحميل المورّدين — حاول مرة أخرى.',
    venCreateError: 'تعذّر إنشاء المورّد.',
    venSubmitButton: 'تسجيل المورّد',
    venCreateHeading: 'تسجيل مورّد جديد',
    venUpdateError: 'تعذّر تحديث المورّد.',
    venRefusalAct: 'عرض المورّدين',

    // ---- Documents (#70) -----------------------------------------------------
    docHeading: 'المستندات',
    docIntro:
      'ملف التأمين الإلكتروني — ضبط الإصدارات وتجاوز قفل الحذف لمستندات وثيقة واحدة.',
    docLookUp: 'استعراض المستندات',
    /*
     * 🔴 OWNER DECISION 148 — THE CONTROL THAT READS A STORED FILE BACK.
     *
     * `GET /documents/:id/content` shipped built and enforced with NO way in from any screen,
     * because the label did not exist: «تنزيل» ships on seven sibling buttons and «الملف» on
     * this very screen, and OWNER DECISION 125 forbids joining two shipped words into a third.
     * It was declared unreached with the creditor named — one ratified word — and she ruled it.
     *
     * SLICED from decision 148 §٣ and never retyped; `document-category.strings.test.ts`
     * re-slices it and compares byte for byte.
     */
    docDownloadStoredButton: 'تنزيل الملف',
    docNone: 'لا توجد مستندات مسجّلة لهذه الوثيقة.',
    /* 🔴 THE STATE BEFORE ANY LOOKUP — walk 41's own capture is what found it. The list
       held `null` until a policy was looked up, so `/documents` drew SKELETON ROWS from
       the first paint and never stopped: a reader met a screen that looked permanently
       busy, which is her «بتحسها بيسك فش فيها تصميم واضح» for this very screen.
       ⛔ `docNone` cannot say it — «لا توجد مستندات مسجّلة لهذه الوثيقة» names a policy
       that has not been chosen, which is a false statement, not a shorter one. */
    docChoosePolicyFirst: 'اختر وثيقةً من الأعلى لعرض مستنداتها.',
    docColFile: 'الملف',
    docColCategory: 'الفئة',
    docColClassification: 'التصنيف',
    docColVersion: 'الإصدار',
    docColDeletion: 'الحذف',
    docSaveVersionButton: 'حفظ إصدار',
    docPolicyClassification: 'تصنيف ملف الوثيقة',
    docComputeButton: 'احتساب',
    docUnlocked: 'غير مقفل',
    docLoading: 'جارٍ التحميل…',
    docLoadError: 'تعذّر تحميل المستندات — حاول مرة أخرى.',
    docVersionError: 'تعذّر إنشاء إصدار جديد.',
    docUnlockAct: 'فك قفل هذا المستند',
    docDeleteError: 'تعذّر حذف المستند.',
    docClassificationSummaryIntro:
      'أعلى تصنيف موجود عبر الملف الإلكتروني للوثيقة — لا يُحتسب كمتوسط أبداً.',
    docStorageReference: 'مرجع التخزين',
    docFileName: 'اسم الملف',
    docVersionHeading: 'تسجيل إصدار جديد',
    docUnlockButton: 'إلغاء القفل للحذف',
    docNewVersionButton: 'إصدار جديد',
    docLocked: 'مقفل',
    docPolicyIdLabel: 'معرّف الوثيقة',
    docPolicyNotFound: 'الوثيقة غير موجودة.',
    docComputeError: 'تعذّر احتساب ملخّص التصنيف.',
    docRefusalAct: 'عرض المستندات',
    docsHighestClassification: '— أعلى تصنيف:',
    docsClassificationNone: 'لا يوجد',

    // ---- Knowledge base (#74) --------------------------------------------------
    kbHeading: 'قاعدة المعرفة',
    kbIntro:
      'معرفة المنتجات، وشهية شركات التأمين، وأدلة الأسعار، والمستجدّات التنظيمية للموظفين. ويمكن نشر كل مقالة بالإنجليزية أو العربية أو بكلتيهما.',
    kbNone: 'لم تُنشر أي مقالات بعد.',
    kbColTitle: 'العنوان',
    kbColCategory: 'الفئة',
    kbColPublished: 'تاريخ النشر',
    kbPublishSection: 'نشر مقالة جديدة',
    kbBodyEn: 'النص (بالإنجليزية، اختياري)',
    kbBodyArLabel:
      'النص بالعربية (اختياري)',
    kbTitleEn: 'العنوان (بالإنجليزية)',
    kbTitleAr:
      'العنوان بالعربية (اختياري)',
    kbPublishButton: 'نشر المقالة',
    kbLoading: 'جارٍ التحميل…',
    kbLoadError: 'تعذّر تحميل قاعدة المعرفة — حاول مرة أخرى.',
    kbPublishError: 'تعذّر نشر المقالة.',
    kbUpdateError: 'تعذّر تحديث المقالة.',
    kbRefusalAct: 'عرض قاعدة المعرفة',

    // ---- BCP / DR (#72-73) --------------------------------------------------------
    bcpHeading: 'استمرارية الأعمال والتعافي من الكوارث',
    bcpIntro:
      'خطة (بهدف زمن التعافي وهدف نقطة الاسترجاع وسجل الاختبارات) لكل سيناريو من السيناريوهات الخمسة المسمّاة: انقطاع النظام، وفقدان المكتب أو الموقع، والهجوم السيبراني وبرامج الفدية، وتعذّر توفّر الكوادر الأساسية، وانقطاع الخدمة لدى شركة التأمين.',
    bcpColRto: 'زمن التعافي (ساعات)',
    bcpColRpo: 'نقطة الاسترجاع (ساعات)',
    bcpColLastTested: 'آخر اختبار',
    bcpColNextTestDue: 'الاختبار التالي المستحق',
    bcpNone:
      'لم تُسجَّل أي خطة بعد — أضف خطة لكل سيناريو من السيناريوهات الخمسة.',
    bcpLoading: 'جارٍ التحميل…',
    bcpLoadError: 'تعذّر تحميل خطط استمرارية الأعمال — حاول مرة أخرى.',
    bcpCreateError: 'تعذّر إنشاء الخطة.',
    bcpRecordTestError: 'تعذّر تسجيل الاختبار.',
    bcpSubmitButton: 'تسجيل الخطة',
    bcpRpoHours: 'نقطة الاسترجاع (ساعات)',
    bcpRtoHours: 'زمن التعافي (ساعات)',
    bcpScenario: 'السيناريو',
    bcpCreateHeading: 'تسجيل خطة جديدة',
    bcpRecordTestButton: 'تسجيل اختبار',
    bcpNextTestDueLabel: 'تاريخ الفحص القادم للخطة.',
    bcpNoPlanOnFile: '— لا توجد خطة مسجّلة',
    // THE OWNER'S OWN WORDS, and «غير مجدول» is MASCULINE deliberately. A byte-identical
    // English twin ships one screen over — `vendNotScheduled`, 'not scheduled' — whose Arabic
    // is «غير مجدولة», FEMININE, agreeing with «المراجعة»; this screen's subject is «الفحص»,
    // masculine, which is her own noun for it from `bcpNextTestDueLabel`. Measured: her form IS
    // the twin minus its taa marbuta, and that is exactly why it could not be derived —
    // dropping ة to change grammatical gender is MORPHOLOGY, and a slice that happens to be
    // one character is the trap, not the licence. DO NOT POINT EITHER KEY AT THE VENDOR TWIN.
    //
    // «لم يُفحَص بعد» is decision 60's own frame — `commonNotAssessedYet` is «لم» + «يُقيَّم» +
    // «بعد», identical prefix, suffix and diacritic placement, only the root differs. It is NOT
    // that key and must not be pointed at it either: a plan not ASSESSED and a plan not TESTED
    // are different claims, and `declared-vocabulary.test.ts` refuses a fourth key carrying one
    // of her three words.
    //
    // AND THERE IS A SHIPPING ARABIC WORD FOR AN ENGLISH `never` ONE SCREEN OVER, AND IT IS
    // THE WRONG ONE: `shNever` on /screening-health is «لا يوجد» — *none exists*, a statement
    // about the RECORD, where hers is a statement about the PLAN. That is decision 60's own
    // «غير متوفّر» / «لم يُقيَّم بعد» distinction, and reusing it would have said the plan has
    // no test record rather than that it has not been tested.
    bcpNeverTested: 'لم يُفحَص بعد',
    bcpNoTestScheduled: 'غير مجدول',
    bcpRefusalAct: 'عرض خطط استمرارية العمل والتعافي من الكوارث وصيانتها',

    // ---- Information assets (#69) ---------------------------------------------------
    iassetHeading: 'أصول المعلومات',
    iassetIntro:
      'جرد الأصول وفق البند 8.1 من معيار ISO 27001 — كل أصل معلوماتي (مخزن بيانات، أو مستودع مستندات، أو نسخة احتياطية، أو تكامل) مع مالكه وتصنيفه.',
    iassetNone: 'لم تُسجَّل أي أصول معلومات بعد.',
    iassetColName: 'الاسم',
    iassetColType: 'النوع',
    iassetColClassification: 'التصنيف',
    iassetColOwner: 'المالك',
    iassetLoading: 'جارٍ التحميل…',
    iassetLoadError: 'تعذّر تحميل أصول المعلومات — حاول مرة أخرى.',
    iassetCreateError: 'تعذّر إنشاء أصل المعلومات.',
    iassetSubmitButton: 'تسجيل الأصل',
    iassetOwnerUserId: 'معرّف المستخدم المالك',
    iassetCreateHeading: 'تسجيل أصل معلومات جديد',
    iassetUpdateError: 'تعذّر تحديث الأصل.',
    iassetRefusalAct: 'عرض أصول المعلومات',

    // ---- Access recertification --------------------------------------------------------
    acrHeading: 'إعادة اعتماد الصلاحيات',
    acrQueueHeading: 'قائمة المراجعة الخاصة بك',
    acrStartCycleButton: 'بدء دورة',
    acrNone: 'لا توجد بنود إعادة اعتماد صلاحيات مسنَدة إليك للمراجعة حالياً.',
    acrLoading: 'جارٍ التحميل…',
    acrLoadError: 'تعذّر تحميل قائمة المراجعة — حاول مرة أخرى.',
    acrRefusalAct: 'مراجعة استمرار حاجة الموظفين إلى صلاحياتهم',
    // The administrator review record — Part 5.1: whoever can administer users is NOT exempt
    // from recertification of their own access, and this is the record proving they were covered.
    acrAdminHeading: 'سجل مراجعة حسابات المسؤولين',
    acrAdminIntro:
      'من يملك إدارة المستخدمين ليس مستثنى من مراجعة صلاحياته. هذا السجل يبيّن أي حسابات ' +
      'المسؤولين شملتها الدورة، ومن راجع كل منها.',
    acrAdminCycleLabel: 'الدورة',
    // SLICED, none of it typed. «الموضوع» from `commColSubject`, «الدورة» from
    // `acrAdminCycleLabel` directly above, «تأكيد» from `rdConfirmButton`. New keys
    // rather than pointers at those three, so a table header on this screen is not
    // hostage to the wording of a column on another one.
    // «إزالة» from `rcScopeRemove`.
    rsRemoveAssetButton: 'إزالة',
    acrColSubject: 'الموضوع',
    acrColCycle: 'الدورة',
    acrConfirmButton: 'تأكيد',
    acrAdminNoCycles: 'لم تُفتح أي دورة مراجعة بعد.',
    acrAdminNoneCovered:
      'لم تشمل هذه الدورة أي حساب مسؤول. راجِع الدورة.',
    acrAdminColSubject: 'الحساب',
    acrAdminColReviewer: 'المراجع',
    acrAdminColDecision: 'القرار',
    acrAdminColReviewedAt: 'تاريخ المراجعة',
    acrAdminSelfReview: '(راجع صلاحياته بنفسه)',
    acrAdminNotYetReviewed: 'لم تُراجع بعد',
    acrAdminDecisionConfirmed: 'أُكِّدت',
    acrAdminDecisionRevoked: 'سُحبت',
    acrAdminDecisionChanged: 'عُدِّلت',
    acrAdminLoadFailed:
      'تعذر تحميل سجل مراجعة حسابات المسؤولين — حاول مرة أخرى.',
    acrStartCycleError: 'تعذّر بدء الدورة — حاول مرة أخرى.',
    acrCycleStartedMessage: 'بدأت الدورة «{name}»، وهي الآن في قائمة المراجعة أدناه.',
    naListUpdatedLabel: 'آخر تحديث: {date}',
    acrCycleDueDate: 'تاريخ الاستحقاق (اختياري — الافتراضي 15 يوماً)',
    acrCycleLabel: 'وسم الدورة',
    acrStartCycleHeading: 'بدء دورة إعادة اعتماد جديدة',
    acrCycleNamePlaceholder: 'مثال: الربع الأول 2026 — مراجعة استثنائية',
    acrDecisionError: 'تعذّر تسجيل قرارك — حاول مرة أخرى.',
    acrFlagForChange: 'وسم للتغيير',
    acrAdminNotExempt: 'وصول إداري — غير مستثنى من المراجعة',
    acrStatusDecision: 'الحالة / القرار',
    acrCurrentRoles: 'الأدوار الحالية',
    acrQueueIntro:
      'قائمة إعادة اعتماد الوصول — أكّد أن كل شخص ما زال يحتاج الوصول المُدرج، أو ألغِه أو ضَع عليه وسماً للتغيير.',
    acrQuarterlyNote:
      'تعمل الدورة تلقائياً كل ربع سنة أيضاً. استخدم هذا لبدء دورة عند الطلب — يحصل كل مستخدم يحمل دوراً نشطاً حالياً على عنصر مُسنَد إلى مراجع مؤهَّل.',
    acrQueueCaption:
      'قائمة إعادة اعتماد الوصول — أكّد أن كل شخص ما زال يحتاج الوصول المُدرج، أو ألغِه أو ضَع عليه وسماً.',
    acrConfirmAccessAria: 'تأكيد صلاحية الوصول لـ {name}',
    acrRevokeAccessAria: 'سحب صلاحية الوصول من {name}',
    acrFlagAccessAria: 'الإشارة إلى تغيير صلاحية الوصول لـ {name}',

    // ---- Claims analytics (#30) -----------------------------------------------------------
    claHeading: 'تحليلات المطالبات',
    claIntro:
      'معدّل الخسارة (المطالبات المدفوعة ÷ الأقساط المكتتبة، منذ البداية) مجمّعاً حسب العميل أو الوثيقة أو فرع التأمين. والمطالبة المرفوضة لا تُحتسب؛ والمطالبة المفتوحة لا تُحتسب حتى تُسوّى. والصفوف مرتّبة من الأسوأ أولاً.',
    claNone: 'لا توجد وثائق مكتتبة لإعداد تقرير عنها بعد.',
    claLossRatio: 'معدّل الخسارة',
    claClaimsPaid: 'المطالبات المدفوعة',
    claWrittenPremium: 'الأقساط المكتتبة منذ البداية',
    claColClaims: 'المطالبات',
    claColPolicies: 'الوثائق',
    claGroupBy: 'التجميع حسب',
    claInsuranceLine: 'فرع التأمين',
    claGroupClient: 'العميل',
    claGroupPolicy: 'الوثيقة',
    claLoading: 'جارٍ التحميل…',
    claLoadError: 'تعذّر تحميل تفصيل معدّل الخسارة — حاول مرة أخرى.',
    claColTotal: 'الإجمالي',
    claRefusalAct: 'عرض تحليلات المطالبات',

    // ---- Risk profiles (#6) -------------------------------------------------------------------
    rpIntro:
      'الرقم الذي يُبنى عليه برنامج التأمين الواحد للعميل متعدّد المواقع. أما تجميع البرنامج نفسه فهو العملية رقم 7.',
    rpSitesHeading: 'المواقع',
    rpSurveysIntro:
      'المسح التفصيلي للأصول لكل موقع، لاشتقاق مبلغ التأمين وفترة التعويض، مجمَّعاً عبر المواقع للعميل متعدد المواقع.',
    rpIndemnityPeriod: 'فترة التعويض (بالأشهر)',
    rpAnnualGrossProfit: 'الربح الإجمالي السنوي (دينار أردني)',
    rpDeclaredValue: 'القيمة المصرَّح بها (دينار أردني)',
    rpVehicleCount: 'عدد المركبات',
    rpAssetDescription: 'الوصف (اختياري)',
    rpAssetType: 'نوع الأصل',
    rpNoAssetsYet: 'لم تُمسح أي أصول لهذا الموقع بعد.',
    rpSurveyIntro:
      'المسح التفصيلي للمباني والمعدّات والمخزون والأرباح السنوية والأسطول لهذا الموقع.',
    rsSurveyIntro:
      'المسح التفصيلي للمباني والمعدّات والمخزون والأرباح السنوية والأسطول لهذا الموقع. ويُشتق مبلغ التأمين وفترة التعويض أدناه منه.',
    rpPriorClaimsField: 'ملخّص سجل المطالبات السابقة (اختياري)',
    rpSiteLabelField: 'وسم الموقع (اختياري)',
    rpNoProfileYet:
      'لا يوجد ملف مخاطر لهذا العميل بعد — أضف الموقع الأول أدناه.',
    rpPriorClaims: 'مطالبات سابقة: {summary}',
    rpAddSiteHeading: 'إضافة موقع',
    rpSurveysHeading: 'مسوحات المخاطر',
    rpColProperty: 'الممتلكات (دينار أردني)',
    rpColBusinessInterruption: 'توقّف الأعمال (دينار أردني)',
    rpColTotal: 'الإجمالي (دينار أردني)',
    rpColIndemnityPeriod: 'مدة التعويض',
    rpColFleetVehicles: 'مركبات الأسطول',
    rpSitePlaceholder: 'مثال: المكتب الرئيسي، مستودع العقبة',
    rpCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    rpLoading: 'جارٍ التحميل…',
    rpLoadError: 'تعذّر تحميل ملفات المخاطر — حاول مرة أخرى.',
    rpListProfiles: 'سجلّات تقييم المخاطر',
    rpListConsolidated: 'الملخّص المجمَّع',
    rpAddSiteError: 'تعذّرت إضافة الموقع — حاول مرة أخرى.',
    rpAddingButton: 'جارٍ الإضافة…',
    rpAddSiteButton: 'إضافة موقع',
    rpRefusalAct: 'عرض ملفات المخاطر',
    rpOpenSurveyAria: 'فتح مسح المخاطر لـ {name}',
    rpConsolidatedSumInsured: 'إجمالي مبلغ التأمين الموحَّد',

    // ---- Insurance programs (#7) ------------------------------------------------------------------
    iprogHeading: 'برامج التأمين',
    iprogLoading: 'جارٍ التحميل…',
    iprogCustomerNotFound:
      'تعذّر العثور على هذا العميل — قد لا يكون موجوداً، أو لا تملك صلاحية الوصول إليه.',
    iprogLoadError: 'تعذّر تحميل برامج التأمين — حاول مرة أخرى.',
    iprogRefusalAct: 'عرض برامج التأمين',
    iprogNoneForCustomer:
      'لا يوجد برنامج تأمين لهذا العميل بعد — جمِّع واحداً من تقييم احتياجات معتمد.',
    iprogOpenProgramAria: 'فتح برنامج التأمين المُجمَّع في {at}',
    /* 🔴 OWNER DECISION 150 RULING 1 — the three lists open from the sidebar now, and a row
       reached that way has to name its customer.

       ⛔ NO ARABIC IS COMPOSED HERE. Every value below is BYTE-IDENTICAL to a span already
       shipping for the same thing — «العميل» from `policiesCustomerLabel`, «فرع التأمين» from
       `policiesLineLabel`, «شركة التأمين» from `poldInsurer`, «تاريخ الإنشاء» from
       `poldCreated`, «لا توجد سجلات.» from `smNoRecords`. New KEYS rather than shared ones,
       which is this dictionary's own convention (twenty keys carry «العميل»): one key serving
       two screens is one key that cannot move.

       ⚠️ AND THE EMPTY-STATE SENTENCE IS A REPORTED EMPTY CELL. `oppListNoneYet` below says
       «لهذا العميل», which is FALSE on a book-wide list, so it keeps the customer-scoped branch
       and the book-wide branch takes the generic sentence. A sentence naming opportunities
       rather than records would be a new one, and that is hers. */
    iprogListCustomerLabel: 'العميل',
    iprogListCreatedLabel: 'تاريخ الإنشاء',
    iprogListNoRecords: 'لا توجد سجلات.',

    // ---- Needs assessments (#5) --------------------------------------------------------------------
    naHeading: 'تقييمات الاحتياجات',
    naLoading: 'جارٍ التحميل…',
    naNone: 'لا توجد تقييمات احتياجات بعد.',
    naLoadError: 'تعذّر تحميل تقييمات الاحتياجات — حاول مرة أخرى.',
    naRefusalAct: 'عرض تقييمات الاحتياجات',
    naViewAssessmentAria: 'عرض تقييم الاحتياجات المُسجَّل في {at}',

    // ---- Prospects (#2) -----------------------------------------------------------------------------
    prosHeading: 'العملاء المرتقبون',
    prosLoading: 'جارٍ التحميل…',
    prosSearchPlaceholder: 'اسم الشركة أو جهة الاتصال، بالعربية أو الإنجليزية',
    prosLoadError: 'تعذّر تحميل العملاء المرتقبين — حاول مرة أخرى.',
    prosNoneMatch: 'لا يوجد عميل مرتقب يطابق بحثك.',
    prosNone: 'لا يوجد عملاء مرتقبون بعد.',
    prosRefusalAct: 'عرض العملاء المرتقبين',
    prosIntro:
      'العملاء المحتملون المؤهَّلون الذين حُوِّلوا إلى عملاء مرتقبين. حوِّل عميلاً محتملاً من لوحة المسار لإضافته هنا.',
    prosViewProfileAria: 'عرض الملف الشخصي — {name}',

    // ---- Home launcher --------------------------------------------------------------------------------
    homeLeadsBlurb:
      'التقط عميلاً محتملاً من أي مصدر استقطاب وانقله عبر مراحل المسار.',
    homeProspectsBlurb: 'أهّل عميلاً محتملاً محوَّلاً وسجّل ملفه التجاري.',
    homeCustomersBlurb:
      'استقبل العملاء الأفراد والشركات، وسجّل المستفيدين الحقيقيين، ونفّذ فحص «اعرف عميلك».',
    homeKycQueueTitle: 'قائمة فحص اعرف عميلك',
    homeKycQueueBlurb:
      'راجع سجلات «اعرف عميلك» المعلّقة واعتمدها قبل تفعيل العميل.',
    homeAccessRecertBlurb: 'نفّذ دورة مراجعة الصلاحيات الدورية وأكملها.',
    homeSecurityBlurb: 'أدر المصادقة متعدّدة العوامل وراجع سياسة جلستك.',
    // The three destinations an office administrator holds and had no card for, plus the heading the
    // launcher needs now that it groups what it shows.
    homeRolesBlurb:
      'أنشئ أدوار مكتبك وحدّد صلاحيات كل دور من مصفوفة الصلاحيات الكاملة.',
    homeUsersBlurb:
      'أنشئ حسابات المستخدمين، وأسند الأدوار أو اسحبها، وفعّل الحساب أو ألغِه.',
    homeEmployeesBlurb: 'سجلات الموظفين والتراخيص والشهادات والتدريب.',
    homeOrgUnitsBlurb: 'أسماء أقسام مكتبك وفروعه — تُنشأ قبل تسجيل أول موظف.',
    homeInsuranceLinesBlurb:
      'فروع التأمين التي تُصنَّف بها أعمالك — أضِف فرع تأمين لا تغطيه القائمة القياسية.',
    navGroupAccount: 'حسابك',
    homeNoDestinations:
      'لا توجد شاشة متاحة لحسابك حالياً — لم تُسند إليك أي صلاحية بعد. راجع مسؤول النظام في مكتبك.',
    /**
     * 🔴 §3 FINDING 13 — HER OWN SENTENCE, GIVEN VERBATIM, AND IT CARRIES NO NAME SLOT.
     *
     * Her walk, on the `operator` account: *«ما بدي هذا الاسم يظهر هيك مرحباً، Platform
     * Operator بدي اياه " مرحبا، كيفك يا هندسة"»* — she does not want the name to appear like
     * that, and she wrote what she wants instead.
     *
     * ⟶ Measured, the offending half was `{name}`: it interpolates `user.fullName`, and for the
     * platform and sample accounts that is an ENGLISH ROLE LABEL rather than a person's name, so
     * an Arabic reader was greeted «مرحباً، Platform Operator».
     *
     * ⛔ THE SENTENCE IS HERS AND IS NOT IN THE ENGINEER REGISTER. It was given directly rather
     * than written here, which is the opposite of what decision 191 authorises; the register is
     * for sentences the ENGINEER composed.
     *
     * ⚠️ AND NOTHING IS LOST BY DROPPING THE NAME, which was checked rather than assumed:
     * `AppNavbar` renders `user.fullName` AND its initials in the chrome on every screen, and
     * `homeSignedInAs` right below this line names the reader's ROLES — which is the fact a
     * reader needs on a home screen («what may I do here»). ⛔ And the name was NOT moved into
     * that line instead: it reads «تسجيل الدخول باسم …», so putting «Platform Operator» there
     * would place the exact string she objected to one line lower.
     */
    /*
     * 🔴 OWNER DECISION 199 RULING 3 — THIS SENTENCE IS THE PLATFORM OPERATOR'S ALONE.
     *
     * Her walk wrote it ON the `operator` account, and message 70 shipped it to EVERY reader. So
     * a broker signing in to their own office was greeted with a line addressed to the person who
     * runs the platform. ⟶ `homeWelcomeGeneric` below is what everybody else gets.
     *
     * ⛔ The sentence is HERS and is not in the engineer register — it was given directly rather
     * than written here, which is the opposite of what decision 191 authorises.
     */
    homeWelcomeOperator: 'مرحبا، كيفك يا هندسة',
    /*
     * ── ROW 3 OF MESSAGE 73 — THE ACT EVERY WORK-QUEUE ROW OPENS, IN WORDS. ──
     *
     * §0b: *«one action button that opens the filtered list («افتح» is not enough: name the
     * act, e.g. «أسنِد دوراً»)»*. ⟶ One verb per kind, so a reader scanning the queue reads
     * what each row ASKS OF THEM rather than «open» twelve times.
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 as amended by decision 191, and
     * registered in `docs/arabic-written-by-engineer.md` §٣٤.
     *
     * ⛔ EVERY VERB IS THE PRODUCT'S OWN FOR THAT ACT, not a new vocabulary: «أسنِد» is the
     * owner's own example above, «دقِّق» is the policy-checking screen's word, «حصِّل» is the
     * collection module's, «احتوِ» is the incident containment timer's. A second word for one
     * act is the defect this product closed over twenty SLA process names in message 70.
     */
    homeActRfqAwaitingInsurer: 'تابِع الشركات',
    homeActQuotationAwaitingComparison: 'قارِن العروض',
    homeActNeedsAssessmentDraft: 'أكمِل التقييم',
    homeActCustomerMissingConsent: 'سجِّل الموافقة',
    homeActClaimOpen: 'تابِع المطالبات',
    homeActComplaintOpen: 'عالِج الشكاوى',
    homeActDsrOpen: 'نفِّذ الطلبات',
    homeActPolicyAwaitingCheck: 'دقِّق الوثائق',
    homeActCollectionOverdue: 'حصِّل المتأخرات',
    /*
     * ── 🔴 WALK FINDINGS P1 AND F1 — four acts for four new rows. ──
     *
     * ⚠️ EACH NAMES THE ACT, not «افتح» (decision 195 ruling 2, and message 73 row 3's
     * own sentence: *«name the act»*). ⛔ And «تابِع» is not reused for the premium row: the
     * insurer-follow-up act already carries it and a reader meeting the same verb twice on one
     * screen learns nothing from either.
     */
    homeActOpportunityAwaitingRfq: 'اطلب عرضاً',
    homeActInvoiceAwaitingCollection: 'تابِع القبض',
    homeActReconciliationExceptionOpen: 'سوِّ الفروق',
    homeActPremiumCollectedNotRemitted: 'ورِّد الأقساط',
    homeActUserWithoutRole: 'أسنِد دوراً',
    homeActEmployeeAwaitingDeprovisioning: 'اسحب الصلاحيات',
    homeActIncidentAwaitingContainment: 'احتوِ الحادثة',
    homeActSlaOverdue: 'عالِج المتأخّر',
    homeActClaimFollowup: 'تابِع المطالبة',
    homeActAmlAlert: 'راجِع التنبيه',
    homeActScreeningMatch: 'احسِم التطابق',
    homeActServiceRequestAssigned: 'ابدأ الطلب',
    homeActCustomerPendingKyc: 'أكمِل اعرف عميلك',
    homeActKycAwaitingDecision: 'احسِم الملف',
    homeActNewPermission: 'وزِّع الصلاحية',
    homeActClaimNew: 'سجِّل المطالبة',
    homeActRecommendationAwaitingDisclosure: 'أفصِح عن التوصية',
    homeActOwnerTransferReceived: 'استلِم العميل',
    homeActLegalValueChanged: 'راجِع القيمة',
    /**
     * 🔴 EVERYBODY ELSE'S GREETING, AND IT CARRIES THEIR NAME AGAIN — THE OWNER, 14 DECEMBER.
     *
     * «كانت تظهر اسم المستخدم الي معو الحساب… بتمنى انو رجعها زي ما كانت و بس خلى "مرحبا، كيفك يا
     * هندسة" للمزود فقطططط».
     *
     * ⟶ So this is THIS KEY'S OWN ORIGINAL VALUE, restored: it held «مرحباً، {name}» until
     *   `1134a4d6` on 10 December, when message 70 §3 finding 13 took the slot out. That removal
     *   was right about its own cause and wrong about the remedy — the offending half was never
     *   the name, it was that `user.fullName` on the PLATFORM and SAMPLE accounts is an English
     *   role label, so an Arabic reader was greeted «مرحباً، Platform Operator».
     *
     * ⚠️ AND BOTH HALVES OF THAT CAUSE ARE NOW CLOSED, which is why the slot can come back.
     * Decision 199 ruling 3 gave the operator her own sentence (below), so no platform account
     * reaches this line at all; and message 69 item 9 rewrote the eleven `sample.` accounts'
     * `fullName` to each role's own ratified ARABIC name.
     *
     * ⛔ AND `homeWelcomeGeneric` IS GONE RATHER THAN LEFT UNRENDERED. The convention that keeps a
     * string after its screen stops using it is about HER words; «مرحباً» alone was the
     * coordinator's wording in message 72 item 4, she has said it was wrong, and leaving it in the
     * dictionary is an invitation to put it back.
     */
    homeWelcome: 'مرحباً، {name}',

    /*
     * ---- THE HOME SCREEN'S THREE LAYERS — owner decisions 182 و183 ----------------------
     *
     * الحكم ١ من القرار ١٨٢: «شغلي اليوم» ثم الأرقام ثم «ابدأ جديد». والعناوين الثلاثة
     * كلماتها من ورقتها نفسها (`commonMyWorkToday` و`commonStartNew` في `common.ts`)،
     * والعنوان الأوسط والسطور أدناه كتبها المهندس بموجب القرار ١٨٠ بند ١ ومسجَّلة في
     * `docs/arabic-written-by-engineer.md`.
     *
     * ⚠️ وكل سطر عبارةٌ اسمية تسمّي الشغل لا الفعل — وهذا مقيس لا مختار: العدد يجلس
     * بجانبه، وصيغةُ الأمر تُقرأ أمراً بعده رقم. نفس شكل أسطر الجرس فوقها.
     */
    homeFiguresHeading: 'الأرقام',
    /* الأربعة التي تخصّ عملائي. {count} يجلس بجانب كل واحدة. */
    homeWorkRfqAwaitingInsurer: 'طلبات عروض لم تردّ عليها الشركة',
    homeWorkQuotationAwaitingComparison: 'عروض بانتظار المقارنة',
    homeWorkNeedsAssessmentDraft: 'تقييمات احتياج ما زالت مسوّدة',
    homeWorkCustomerMissingConsent: 'عملاء نشطون بلا موافقة مسجّلة',
    /* ✍️ خمسةٌ من رسالة ٦٦ §٨، كتبها المهندس بحكم القرار ١٨٠/١ ومسجّلةٌ في
     * `docs/arabic-written-by-engineer.md` §١٠.
     *
     * ⚠️ نفس الشكل: عبارةٌ اسميةٌ تسمّي الشغل، لأنّ العدد يجلس بجانبها.
     *
     * ⛔ ولا تقول أيٌّ منها «عملائي» ولا «المكتب»، وهذا مقيس: ثلاثةٌ من الخمسة على مستوى
     * المكتب كلِّه واثنتان تسألان سؤالَ شاشتهما نفسه — فجملةٌ تُسمّي النطاق تكون خاطئةً
     * لأربعةٍ منها. النطاقُ يصل للقارئ من `homeScopeMine`/`homeScopeOffice`، وهما موجودتان.
     *
     * ⛔ والمصطلحاتُ المقرَّرة كما هي (الحكم ٣): «مطالبة» و«شكوى» و«وثيقة» و«فاتورة» هي
     * ما يسمّيها به باقي المنتج، و«طلب بيانات» هو ما تسمّيه شاشة الطلبات نفسها. */
    homeWorkClaimOpen: 'مطالبات لم تُغلق',
    homeWorkComplaintOpen: 'شكاوى لم تُغلق',
    homeWorkDsrOpen: 'طلبات بيانات ما زالت قائمة',
    homeWorkPolicyAwaitingCheck: 'وثائق بانتظار التدقيق',
    /* ⚠️ «تأخّر موعد سدادها» لا «متأخّرة»: الثانية تُقرأ وصفاً للفاتورة نفسها، والمعنى
     * هو أنّ تاريخ الاستحقاق مضى — وهو ما يقيسه `daysOverdue` حرفياً. */
    homeWorkCollectionOverdue: 'فواتير تأخّر موعد سدادها',
    /*
     * ── 🔴 WALK FINDINGS P1 AND F1 — the four rows that did not exist. ──
     *
     * ⚠️ «تنتظر القبض» لا «غير مقبوضة»، و«تأخّر موعد سدادها» فوقه: الصفّان يقسمان الدفتر
     * قسمةً لا تتداخل — واحدٌ لم يحِنْ موعده وواحدٌ مضى، فلا تُعَدّ فاتورةٌ مرّتين.
     *
     * ⚠️ و«لم تُورَّد» لا «متأخّرة التوريد»: رقمُ مهلةِ التوريد في المادة ١٥ لم يُدخِلْه
     * المالِك بعد، فالصفّ يقول إنَّ القسط ما زال عند المكتب و⛔ لا يقول إنَّه تأخّر.
     */
    homeWorkOpportunityAwaitingRfq: 'فرص تنتظر طلب عرض',
    homeWorkInvoiceAwaitingCollection: 'فواتير تنتظر القبض',
    homeWorkReconciliationExceptionOpen: 'فروق تسوية بنكية مفتوحة',
    homeWorkPremiumCollectedNotRemitted: 'أقساط مقبوضة لم تُورَّد',
    /*
     * ── OWNER DECISION 199 RULING 2, ITEM 5 — the office administrator's three. ──
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 191 and REGISTERED in
     * `docs/arabic-written-by-engineer.md`, which is what keeps the words the owner's to change.
     * Each follows the shape the nine above already use: a plural noun for what is waiting, then
     * what is true of it — never an instruction and never a count, because `WorkQueue` renders
     * the figure itself.
     *
     * ⛔ The vocabulary is the product's own, checked before writing: «دور» is the Role screen's
     * word, «الصلاحيات» is what the de-provisioning checklist calls access, and «احتواء» is the
     * incident screen's own term for the PDPL containment step.
     */
    homeWorkUserWithoutRole: 'حسابات بلا دور',
    homeWorkEmployeeAwaitingDeprovisioning: 'موظفون لم تُسحب صلاحياتهم بعد',
    homeWorkIncidentAwaitingContainment: 'حوادث بانتظار الاحتواء',
    /* الأرقام الثلاثة. */
    homeFigureOpenOpportunities: 'فرص مفتوحة',
    homeFigureRfqsAwaitingReply: 'طلبات عروض بانتظار ردّ',
    homeFigureActiveCustomers: 'عملاء نشطون',
    /*
     * ⚠️ نطاق الرقم، ويظهر دائماً. الرقم نفسه يعني شيئين مختلفين: عملائي أنا، أو كل
     * المكتب — ورقمٌ بلا نطاقه هو الرقمُ المجرّد الذي وُجد القرار ٥٨ ليزيله.
     */
    homeScopeMine: 'عملائي',
    homeScopeOffice: 'المكتب كله',
    /* «ابدأ جديد» — ستة أفعال، كلٌّ يظهر لمن يملك إنشاءه. */
    homeCreateLead: 'عميل محتمل',
    homeCreateCustomer: 'عميل',
    homeCreateNeedsAssessment: 'تقييم احتياج',
    homeCreateRfq: 'طلب عروض أسعار',
    homeCreateClaim: 'مطالبة',
    homeCreateComplaint: 'شكوى',
    /* لا شغل مستنٍّ. ⚠️ وليست «لا توجد سجلات»: السجلات موجودة، وما ليس موجوداً هو ما ينتظر. */
    homeNoWork: 'لا شيء ينتظرك الآن.',
    homeWorkLoadError: 'تعذّر تحميل شغلك — حاول مرة أخرى.',
    homeSignedInAs: 'نظام إدارة وساطة التأمين. تسجيل الدخول باسم {roles}.',
    homeNoRole: 'لم يتم تعيين دور',
    usrLoading: 'جارٍ التحميل…',
    usrRefusalAct: 'عرض المستخدمين',
    renLoading: 'جارٍ التحميل…',
    renRefusalAct: 'عرض حالات التجديد',

    // ---- settings/users + renewal-cases — CONVERTED, not rewritten ------
    // Both screens were already bilingual via inline ternaries; the Arabic
    // below is that text moved verbatim.
    usrCouldNotLoadUsersTry: 'تعذّر تحميل المستخدمين — حاول مرة أخرى.',
    usrThatActionFailedTryAgain: 'فشل الإجراء — حاول مرة أخرى.',
    usrUsersRoles: 'المستخدمون والأدوار',
    /*
     * ENGINEER ARABIC, decision 191 — the merged access-administration page's description, and it
     * is the ONE sentence the merge needed.
     *
     * ⛔ The three panels' own intros each describe one third of the page and none describes the
     * page, so none could be reused; and `SettingsPage` requires a description, because a title
     * alone over three tabs says what the page is called and not what it is for.
     *
     * ⛔ AND IT IS NOT COMPOSED FROM THE THREE TAB LABELS, which would be decision 125's own
     * prohibition — her sentence assembled out of fragments of her other strings. It names the
     * subject in its own words: who works here, what they may do, and the constraint over it.
     */
    accessAdminIntro:
      'مستخدمو المكتب وأدوارهم وصلاحياتهم، والفصل بين المهام الذي يحكمها.',
    // 🔴 ITS FIRST SENTENCE IS STALE AND IS AN EMPTY CELL — OWNER DECISION 140, 2026-11-15.
    //
    // «يُنشئ التسجيل الذاتي حساباً بلا أي دور» describes something that no longer happens:
    // `POST /auth/signup` is refused in production, so no account arrives this way at all. The
    // REST of the line is still true and is the load-bearing half — roles are granted only here,
    // and revoking one records a date rather than deleting the record.
    //
    // ⛔ NOT REWRITTEN. A corrected sentence is new Arabic, and it is in none of decisions 133,
    // 136 or 139. Reported as an empty cell rather than composed. The line is left exactly as she
    // approved it until she rules.
    usrSelfServiceSignupCreatesAn:
      'تُمنح الأدوار من هنا فقط. إلغاء الدور يسجّل تاريخ الإلغاء ولا يحذف السجل.',
    usrFullName: 'الاسم الكامل',
    usrEmail: 'البريد الإلكتروني',
    usrPasswordMin12CharsWith:
      'كلمة المرور (12 محرفاً على الأقل، مع حرف كبير وصغير أو حرف عربي، ورقم ورمز)',
    usrDepartment: 'القسم',
    usrSelect: 'اختر…',
    usrBranch: 'فرع المكتب',
    usrSelect2: 'اختر…',
    usrRoles: 'الأدوار',
    usrSaving: 'جارٍ الحفظ…',
    usrProvisionUser: 'إنشاء المستخدم',
    /*
     * MODULE 5 — the confirmation the users panel never had (register §٥٤). ⛔ Not a new idea of
     * a sentence: it is owner decision 164 ruling 1's «تم إنشاء الدور بنجاح» with the object
     * this panel's own button names, «المستخدم».
     */
    usrCreatedToast: 'تم إنشاء المستخدم بنجاح',
    usrPickAtLeastOneRole:
      'اختر دوراً واحداً على الأقل — الحساب بلا دور لا يستطيع فعل شيء.',
    usrNoUsers: 'لا يوجد مستخدمون.',
    usrName: 'الاسم',
    usrEmail2: 'البريد',
    usrRoles2: 'الأدوار',
    usrActive: 'نشط',
    usrAction: 'إجراء',
    /*
     * 🔴 THE ROW'S ONE ACT — owner decision 199 ruling 2, item 8, and «إدارة» is HER OWN WORD:
     * «one «إدارة» action that opens the row's panel (grant, revoke, disable live there)». ⛔ It
     * is not in `docs/arabic-written-by-engineer.md` for that reason — the register is for
     * sentences the ENGINEER composed, and claiming hers in it is the one thing it exists to
     * prevent.
     */
    usrManageRow: 'إدارة',
    /*
     * The grant picker's own label, now that it is a `Field` in a panel rather than a bare
     * `<select>` in a table cell with an `aria-label`. ⚠️ SLICED from `usrRoleToGrantAria`'s own
     * opening clause rather than written: that string reads «الدور المراد منحه لـ{email}», so the
     * label it already carried for a screen reader is the label it now shows.
     */
    /*
     * ── 🔴 WALK FINDING S7 — «إعادة ضبط المصادقة» والأدوار المحمولة أصلاً. ──
     *
     * ⚠️ «صفِّر المصادقة» على الزرّ و«إعادة ضبط المصادقة الثنائية» على العنوان: الفعل على الزرّ
     * والاسم على العنوان، كما في كل لوحة هنا. ⛔ ولا كلمة «حذف»: ما يزول هو الاقتران، والشخص
     * يقترن من جديد في أوّل دخول.
     *
     * ⚠️ و«لا مُصادِق مقترن» ليست «لا حاجة لإعادة الضبط»: حسابٌ عليه العلَم بلا مُصادِق يطلب رمزاً
     * لا أحد يقدر أن ينتجه — وهو الحال الذي سجّلته `docs/first-run.md` §٧ والذي يُصلحه هذا الزرّ.
     */
    usrHeldRoles: 'أدواره الحالية',
    usrHoldsNoRole: 'لا دور — لا يصل إلى شيء بعد.',
    usrMfaResetHeading: 'إعادة ضبط المصادقة الثنائية',
    usrMfaResetPaired: 'مُصادِق مقترن بهذا الحساب.',
    usrMfaResetNotPaired:
      'لا مُصادِق مقترن بهذا الحساب — ومع ذلك قد يطلب الدخولُ رمزاً، وهذا ما يُصلحه الزرّ.',
    usrMfaResetReason: 'سبب إعادة الضبط',
    usrMfaResetReasonHint:
      'يُسجَّل في سجلّ التدقيق. عشرة أحرف على الأقل — مثلاً: فقد هاتفه، أو استبدله.',
    /*
     * ⚠️ `usrResetMfa` AND NOT `usrMfaResetAct` — THE NAME MATTERED AND A TEST SAID SO. Any key
     * ending in `Act` is, by this product's convention, half a sentence for `permissionRefusal()`
     * («view payment channels»), and `screen-copy.test.ts` refuses one rendered through a bare
     * `t()`. ⟶ This is a BUTTON LABEL, so it takes the verb shape its neighbours `usrDeactivate`
     * and `usrActivate` already use. ⛔ The gate was not widened to admit it.
     */
    usrResetMfa: 'صفِّر المصادقة',
    usrRoleToGrant: 'الدور المراد منحه',
    usrNone: '— بلا دور',
    // The unified User/Employee screen (Phase 3). `usrNone` stays because it is
    // still the right word in a sentence; a TABLE CELL needed a badge.
    usrNoRolesBadge: 'بلا أدوار',
    usrHrRecordColumn: 'سجل الموظف',
    usrHrRecordOpen: 'فتح السجل',
    usrHrRecordNone: 'لا يوجد سجل موظف مرتبط',
    /*
     * 🔴 WALK 2 ROW 43 — «نافذة سحب الدور: **الزرّان كلاهما «إلغاء»** (واحد يغلق وواحد يسحب)».
     *
     * ⚠️ AND THE CAUSE IS IN THIS LINE, not in the dialog. `usrRevoke` was «إلغاء» — the SAME
     * STRING as `commonCancel`, which `ConfirmButton` draws on its cancel control. So the confirm
     * button and the cancel button carried one word, and the reader had two identical buttons and
     * no way to tell which took the role away. ⛔ In English they always differed («Revoke» /
     * «Cancel»), which is why no screen test and no reading of the dialog could see it.
     *
     * ⟶ «سحب» is this product's shipped verb for withdrawing something that was recorded —
     *   `auditActionDiscard`, `discardButton`, `cbjApprovalWithdraw` («سحب الموافقة»),
     *   `smClearanceWithdrawMine` — and the object is named for the same reason decision 195
     *   ruling 2 makes a create button name its object.
     *
     * ⚠️ AN ENGINEER SENTENCE under decision 180 ruling 1, registered in
     * `docs/arabic-written-by-engineer.md`. The coordinator's own row calls this window «نافذة
     * سحب الدور», so the verb is read from her sentence rather than chosen.
     */
    usrRevoke: 'سحب الدور',
    /*
     * 🔴 AND «ولا تقول ما الفعل ولا عن أي موظف» — THE SECOND HALF OF ROW 43.
     *
     * The dialog's body was the role's name alone, under the heading «تأكيد». A reader who
     * manages a list of accounts was asked to confirm an unnamed act on an unnamed person.
     *
     * ⚠️ TWO SLOTS AND BOTH FILLED FROM THE ROW, so the sentence cannot be shown about a record
     * it is not addressing. ⛔ `domain-refusal-slots.test.ts`'s rule applies to it: a param with
     * no slot is discarded in silence.
     */
    usrRevokeRoleFromPerson: 'سحب الدور «{الدور}» من {الموظف}.',
    usrYes: 'نعم',
    usrNo: 'لا',
    usrGrant: 'منح',
    usrDeactivate: 'تعطيل',
    usrActivate: 'تفعيل',
    usrRoleToGrantAria: 'الدور المراد منحه لـ {email}',
    renCouldNotLoadRenewalCases: 'تعذّر تحميل حالات التجديد — حاول مرة أخرى.',
    renScanSummary:
      'تم فحص {scanned} وثيقة — فُتحت {opened}، وتُخطِّيت {skipped} لأنها مفتوحة أصلًا، وفشلت {failed}.',
    renThatActionFailedTryAgain: 'فشل الإجراء — حاول مرة أخرى.',
    renRenewalCases: 'حالات التجديد',
    renARenewalCaseOpensAutomatically:
      'تُفتح حالة التجديد تلقائياً قبل انتهاء الوثيقة بمدة الإشعار المحددة (90 يوماً افتراضياً).',
    renRunRenewalSweepNow: 'تشغيل فحص التجديد الآن',
    renNoRenewalCasesNothingIs: 'لا توجد حالات تجديد.',
    renCustomer: 'العميل',
    renPolicy: 'الوثيقة',
    renLine: 'فرع التأمين',
    renExpires: 'الانتهاء',
    renStatus: 'الحالة',
    renLossRatio: 'معدّل الخسارة',
    renReMarketing: 'إعادة التسويق',
    renAction: 'إجراء',
    renRequired: 'مطلوبة',
    renInsurerTermsWorsened: 'شروط المؤمِّن ساءت',
    renRiskChanged: 'تغيّر الخطر',
    secDevicesHeading: 'الأجهزة الموثوقة',
    secKeysHeading: 'مفاتيح تشفير البيانات',
    secKeysIntro:
      'المفاتيح التي تُشفَّر بها الحقول الشديدة السرية. تُعرض المُعرِّفات والحالة ' +
      'فقط — مادة المفتاح نفسها لا تصل إلى المتصفح ولا إلى أي استجابة.',
    secKeysColId: 'مُعرِّف المفتاح',
    secKeysColStatus: 'الحالة',
    secKeysActive: 'نشط — يُستخدم للتشفير الجديد',
    secKeysRetired: 'متقاعد — يفكّ تشفير الصفوف القديمة فقط',
    secKeysNone: 'لا توجد مفاتيح مُعدَّة.',
    secKeysLoadError: 'تعذّر تحميل قائمة المفاتيح — حاول مرة أخرى.',
    secKeysLoading: 'جارٍ تحميل المفاتيح…',
    secDevicesIntro:
      'هذه الأجهزة تتخطّى رمز التحقق عند تسجيل الدخول. ألغِ الثقة بأي جهاز لا تعرفه.',
    secNoTrustedDevices: 'لا توجد أجهزة موثوقة.',
    secUnnamedDevice: 'جهاز بلا اسم',
    secCfgAccessTokenLabel: 'عمر رمز الجلسة',
    secCfgAccessTokenMeaning: 'داخليّ، يُجدَّد تلقائياً',
    secCfgFailedAttemptsLabel: 'محاولات الدخول الفاشلة',
    secCfgFailedAttemptsMeaning: 'بعدها يُقفَل الحساب',
    secCfgHardLogoutLabel: 'الخروج النهائي بعد الخمول',
    secCfgHardLogoutMeaning: 'بعدها لا تُستأنَف الجلسة، ويُعاد الدخول من أوّله',
    secCfgHeading: 'إعدادات الأمان',
    secCfgIdleLabel: 'مدّة الخمول',
    secCfgIdleMeaning: 'يُخرَج المستخدم إذا ترك الشاشة هذه المدّة',
    secCfgLoadError: 'تعذّر تحميل إعدادات الأمان — حاول مرة أخرى.',
    secCfgLoading: 'جارٍ تحميل إعدادات الأمان…',
    secCfgLockoutLabel: 'مدّة القفل',
    secCfgLockoutMeaning: 'ثمّ يُفتَح من نفسه',
    secCfgRefreshTokenLabel: 'عمر رمز التجديد',
    secCfgRefreshTokenMeaning: 'بعده دخولٌ كامل',
    secCfgStepUpLabel: 'مدّة صلاحية التحقّق المضاعف',
    secCfgStepUpMeaning: 'قبل أن يُطلَب مرّةً ثانيةً لفعلٍ حسّاس',
    secDeviceTrustedOn: 'مُوثَّق في',
    secDeviceExpires: 'تنتهي الثقة في',
    secRevokeDevice: 'إلغاء الثقة',
    secRevokingDevice: 'جارٍ الإلغاء…',
    secRevokeDeviceAria: 'إلغاء الثقة بجهاز {device}',
    secPasswordHeading: 'كلمة المرور',
    secPasswordIntro:
      'تغيير كلمة المرور يُنهي كل جلساتك الأخرى ويلغي ثقة الأجهزة التي وثقت بها سابقاً.',
    secCurrentPasswordLabel: 'كلمة المرور الحالية',
    secChangePasswordButton: 'تغيير كلمة المرور',
    secChangingPasswordButton: 'جارٍ التغيير…',
    secPasswordChanged: 'تم تغيير كلمة المرور.',
    acrIntro:
      'مراجعة دورية (ربع سنوية) لمن يملك الصلاحيات. أكّد كل بند أدناه أو ألغِه أو ضع عليه علامة؛ وتشمل المراجعة صلاحيات مدير النظام/الأمن نفسه، وتُراجَع كما تُراجَع صلاحيات أي شخص آخر.',
    iprogIntro:
      'برنامج تأمين متعدد فروع التأمين يُبنى من قائمة تغطية معتمدة من تقييم الاحتياجات ومبلغ التأمين المشتق من مسح المخاطر، ثم يُعتمد نهائياً ليغذي طلب عروض الأسعار.',
    naIntro:
      'استبيان مخاطر منظّم يقترح قائمة تغطية، ثم بوابة مراجعة واعتماد. ابدأ تقييماً من ملف العميل.',
    secHardwareKeyPending:
      'دورُك مُعلَّمٌ بأنّه سيتطلّب مفتاحَ أمانٍ مادياً عندما يدعمه النظام. والنظامُ ' +
      'لا يقبل مفاتيحَ الأمان اليوم، فلا شيءَ عليك فعلُه — ورمزُ تطبيق المصادقة هو ' +
      'ما يفي بمتطلّب المصادقة الثنائية الإلزامية. هذا بيانٌ لا إجراء.',
    iprogNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم افتح برنامج التأمين ' +
      'الخاص به من هناك.',
    rpNoCustomerSelected:
      'لم يتم اختيار عميل — افتح عميلاً من {link} ثم ابدأ مسح المخاطر من ' +
      'هناك.',

    // ---- Roles & permission matrix (office-scoped custom RBAC, Phase 3) ----
    roleHeading: 'الأدوار والصلاحيات',
    roleIntro:
      'كل دور هنا يخصّ مكتبك وحده. تُحدَّد الصلاحيات لكل دور، ولا يمنح أي دور شيئاً لم يُعطَ له صراحةً.',
    // --- Role screen: the permission matrix, the generated machine name, and delete ---
    // --- Departments and branches (the four-action pilot) ---
    orgUnitHeading: 'أقسام المكتب وفروعه',
    orgUnitIntro:
      'أسماء أقسام مكتبك وفروعه. تُسند كل موظفة إلى قسم وفرع للمكتب، ولهذا يجب إنشاؤها قبل تسجيل أول شخص. لا تمنح هذه الأسماء أي صلاحية ولا تحدّد من يرى ماذا.',
    orgUnitDepartments: 'الأقسام',
    orgUnitBranches: 'فروع المكتب',
    /*
     * 🔴 WALK 2 ROW 51 — «إضافة قسم (البند ٣٣): العربي «اختياري» والإنجليزي هو الإلزامي، عكس
     * القرار ١٥١/٣. والبند معلَّم «جاهزاً».»
     *
     * ⚠️ AND THE MARKUP WAS ALREADY RIGHT. Closure B item 12 put `required` on the Arabic box and
     * took it off the English one, and the form posts `nameAr` as mandatory and omits an empty
     * `name` — all of it correct, all of it recorded in that file's own docblock. ⛔ THE WORDS
     * WERE NOT MOVED WITH IT: «(اختياري)» stayed on the Arabic label, so every reader was told the
     * opposite of what the form does, and the item was reported «ready» on the strength of the
     * markup.
     *
     * ⟶ The parenthetical moves to the field it is TRUE of. ⛔ No Arabic is written: «(اختياري)»
     *   is the shipped marker, in the shipped parentheses, one label over.
     */
    orgUnitNameEn: 'الاسم بالإنجليزية (اختياري)',
    orgUnitNameAr: 'الاسم بالعربية',
    /*
     * 🔴 WALK 2 ROW 14's OTHER HALF, ON THE RENAME ROW — «حيث يكون الزرّ معطَّلاً لسبب آخر … يقول
     * ذلك السبب».
     *
     * ⛔ THIS ONE CANNOT BECOME A `required`, and that is the reason it keeps its `disabled`:
     * «one of these two boxes» is a CROSS-FIELD rule, and `required` on either would demand that
     * one specifically. `RenameOrgUnitDto` accepts a DIFF — each half only when it carries a
     * value — so neither box is individually mandatory and both being blank is the one thing the
     * service refuses.
     *
     * ⚠️ AND IT IS NOT `errChooseAtLeastOne` («اختر واحداً على الأقل.»), which is about CHOOSING
     * from a list; this is about filling one of two boxes.
     *
     * ⚠️ AN ENGINEER SENTENCE under decision 180 ruling 1, registered in
     * `docs/arabic-written-by-engineer.md`.
     */
    orgUnitRenameNeedsAName: 'أدخل اسماً بالعربية أو بالإنجليزية.',
    orgUnitCreateButton: 'إضافة',
    /* 🔴 TWO CREATE LABELS THAT NAME THEIR OBJECT — OWNER DECISION 195 RULING 2, which says
       «+ مطالبة جديدة» and never «+ جديد». Measured: `orgUnitCreateButton` is «إضافة», a
       bare verb naming nothing, and it served BOTH kinds — so this screen's create control said
       «Add» with no object at all. Found converting it to `SettingsPage` (message 70 §5), where
       one control's label follows the open tab and therefore has to say which kind it adds.
       ⚠️ THE NOUNS ARE THE PRODUCT'S OWN, checked before writing: «القسم» ships as
       `empDepartment` and `usrDepartment`, and «فرع المكتب» as `empBranch` and `usrBranch`, so a
       reader meets the same word here as on the two screens that already name these units.
       ⛔ `orgUnitCreateButton` STAYS, unrendered: her Arabic is not deleted because a control
       was renamed (the `oppListCustomerLabel` precedent). Registered in §٢٢. */
    orgUnitAddDepartment: 'إضافة قسم',
    orgUnitAddBranch: 'إضافة فرع',
    orgUnitRename: 'إعادة تسمية',
    orgUnitRetire: 'تعطيل',
    orgUnitCreated: 'تمت الإضافة.',
    orgUnitRenamed: 'تم تغيير الاسم.',
    orgUnitRetired: 'تم التعطيل — تبقى الإسنادات القائمة كما هي.',
    /*
     * 🔴 OWNER MESSAGE 79 — A RETIRED UNIT HAD NO WAY BACK, AND THESE THREE ARE HOW IT DOES.
     *
     * ⛔ TWO OF THE THREE ARE SLICED RATHER THAN WRITTEN, byte for byte, because a LABEL is not
     * what decision 180 ruling 1 hands the engineer:
     *
     *   · `orgUnitRetiredBadge` is `roleStatusInactive`'s «معطّل» — the same state word, in
     *     this same file, for the same act («تعطيل» above);
     *   · `orgUnitReactivate` is `roleReactivateButton`'s «إعادة التنشيط», which is the
     *     PRECEDENT the api's own controller cites for this route («`Role` has had
     *     `POST /roles/:id/reactivate` since Phase 3»).
     *
     * ⚠️ AND THE THIRD IS A CONFIRMATION, WHICH IS NEITHER A REFUSAL NOR AN ERROR — so it is
     * written with its boundary stated and RECORDED as a question, the way `/documents`'
     * `docNone` was: it says the counterpart of what `orgUnitRetired` says, so the pair reads as
     * one fact from two directions, and it is to be struck with a word from her.
     */
    orgUnitRetiredBadge: 'معطّل',
    orgUnitReactivate: 'إعادة التنشيط',
    orgUnitReactivated: 'عاد إلى الخدمة — يظهر في القوائم من جديد.',
    orgUnitNone: 'لا يوجد شيء بعد — أضِف الأول.',
    orgUnitLoadError: 'تعذّر تحميل أقسام المكتب وفروعه — حاول مرة أخرى.',
    orgUnitRefusalAct: 'عرض أقسام المكتب وفروعه',
    roleMatrixSummary: 'هذا الدور يملك {granted} من {total} صلاحية.',
    // OWNER DECISION 131, listed again in 133. Sliced from her own table; green is hers too.
    roleMatrixNewBadge: 'جديدة',
    // OWNER DECISION 134 — the label on the control that clears the mark WITHOUT granting
    // the code: «يعطيها لدور، أو يقرّر فيها» (decision 131), and this is the second way.
    //
    // SLICED byte-for-byte from `docs/decision-134-two-words-ratified.md`'s own §٢ table and
    // never retyped; `permission-descriptions.test.ts` re-slices it and compares. It was an
    // empty cell reported to her in message 38 — the matrix ships nothing meaning «the office
    // looked at this and chose not to grant it» — and `unreachable-routes.py` carried the
    // route as declared-unreached until this word arrived.
    roleMatrixDismissNew: 'إزالة علامة جديدة',
    roleMatrixNeedsCatalogue:
      'لا يمكن عرض مصفوفة الصلاحيات — حسابك لا يملك صلاحية «يرى قائمة الصلاحيات التي يمكن إسنادها إلى دور». يمكنك إنشاء الدور ثم يضبط صلاحياته من يملكها.',
    roleMatrixSearchLabel: 'ابحث في الصلاحيات',
    roleMatrixNoMatch: 'لا توجد صلاحية مطابقة لهذا البحث.',
    roleVerbFull: 'الكل',
    roleSelectAllInSection: 'تحديد كل صلاحيات هذا القسم',
    roleVerbView: 'عرض',
    roleVerbCreate: 'إنشاء',
    roleVerbEdit: 'تعديل',
    roleVerbDelete: 'حذف',
    roleVerbDeactivate: 'تعطيل',
    roleVerbManage: 'إدارة',
    roleVerbOther: 'أخرى',
    roleModuleAdmin: 'الإدارة والنظام',
    roleModuleClaims: 'المطالبات',
    roleModuleCommercial: 'المكتب الأمامي التجاري',
    roleModuleCompliance: 'الالتزام والمخاطر',
    roleModuleCustomer: 'العملاء',
    roleModuleCustomerService: 'خدمة العملاء',
    roleModuleFinance: 'المالية',
    roleModuleInsuranceOps: 'العمليات التأمينية',
    roleModuleReporting: 'التقارير الإدارية',
    roleModulePdpl: 'حماية البيانات',
    roleModuleSla: 'مستويات الخدمة',
    roleModuleSupporting: 'العمليات المساندة',
    roleModuleOther: 'أخرى',
    roleMachineNameLabel: 'الاسم البرمجي (يُنشأ تلقائياً)',
    roleMachineNameHint:
      'يُشتق من الاسم بالإنجليزية، ولا يمكن تغييره بعد الإنشاء — وهو ما يظهر في سجلّ التدقيق.',
    roleMachineNameUnreadable:
      'لا يمكن اشتقاق اسم برمجي مقروء من هذا الاسم. اكتب الاسم بالإنجليزية بحروف لاتينية (مثال: Claims Triage Desk).',
    roleEnglishNameRequired:
      'الاسم بالإنجليزية مطلوب — منه يُشتق الاسم البرمجي الدائم.',
    roleCreatePermissionsHeading: 'صلاحيات هذا الدور',
    roleCreatePermissionsIntro:
      'اختر ما يستطيع هذا الدور عمله. يمكن تعديل الصلاحيات لاحقاً، ويسري التعديل فوراً على كل من يحمل الدور.',
    roleDeleteButton: 'حذف',
    roleDeleteConfirmHeading: 'حذف الدور «{role}»؟',
    roleDeleteConfirmBody:
      'سيُحذف الدور فوراً ويُسحب من كل من يحمله — بلا إعادة إسناد. من يبقى بلا أدوار يبقى بلا صلاحيات، وهذا مقبول. ويبقى سجلّ من حمل الدور ومتى محفوظاً.',
    roleDeleteConfirmButton: 'أكّد الحذف',
    /**
     * 🔴 OWNER DECISION 164 RULING 1 — THE WORD DECISION 163 RULING 5 ASKED FOR, AND IT IS HERS.
     *
     * Her words: «تم إنشاء الدور بنجاح», sliced from her paper by
     * `decision-164.strings.test.ts` and re-sliced byte-for-byte at test time.
     *
     * ⛔ AND IT CARRIES NO FULL STOP, WHICH IS HERS TOO. `roleDeleted` directly below ends in
     * one; appending a stop here «for consistency» would be editing her ratified text, which is
     * exactly what decision 145 forbade when «تعذّر إرفاق المراسلة.» was given its own ending.
     * Pinned in both directions.
     *
     * ⚠️ This is NOT the «تم إنشاء الدور.» that decision 163 ruling 5 declined to build: that
     * would have been «تم إنشاء» from `empdLoginCreated` joined to «الدور» from `roleDeleted`, a
     * third word made out of two shipped ones. She wrote this one.
     */
    roleCreatedToast: 'تم إنشاء الدور بنجاح',
    roleDeleted: 'تم حذف الدور.',
    roleRefusalAct: 'عرض أدوار مكتبك',
    roleCouldNotLoad: 'تعذّر تحميل الأدوار — حاول مرة أخرى.',
    roleTableName: 'الدور',
    roleTableStatus: 'الحالة',
    roleTableHolders: 'من يحمله',
    roleTablePermissions: 'الصلاحيات',
    roleTableMfa: 'المصادقة',
    roleTableActions: 'إجراءات',
    roleStatusActive: 'نشط',
    roleStatusInactive: 'معطّل',
    roleSystemBadge: 'دور نظامي',
    roleSystemExplain:
      'دور يحدّده النظام لا يحدّده المكتب: لا يمكن تغيير اسمه ولا تعطيله ولا تعديل صلاحياته. هذه العلامة لا تمنح أي صلاحية بحد ذاتها.',
    roleNoRoles: 'لا توجد أدوار بعد.',
    dutySegHeading: 'عمليات تحتاج شخصين مختلفين',
    dutySegIntro:
      'ثماني عشرة عملية في هذا النظام لا يمكن أن ينفّذها شخص واحد: من يسجّل الإجراء لا يمكن أن يكون من يعتمده. هذه قائمة بها، ومعها ما إذا كان مكتبك يملك شخصاً ثانياً لكل منها اليوم.',
    /*
     * 🔴 HER WORD, GIVEN 6 DECEMBER 2026 — the qualifier for the dual-control table's THIRD
     * needs-assessment row (decision 193 ruling 1's reviewer/approver pair).
     *
     * ⚠️ RATIFIED, NOT ENGINEER-WRITTEN, so it is NOT in `docs/arabic-written-by-engineer.md`:
     * it is recorded in `docs/owner-words-message-68.md` with the question she was asked, and
     * `duty-segregation-rows.test.ts` slices it from there rather than reading this literal.
     *
     * ⛔ NOT «(راجعه واعتمده)», which was offered and rejected — two shipped words joined, which
     * decision 125 forbids. Hers names what makes the row different: approving one's OWN review.
     */
    dutySegQualifierApprovedOwnReview: 'اعتمد مراجعته',
    dutySegColPermission: 'صلاحية المعتمِد',
    /* 🔴 OWNER DECISION 163 RULING 4 — «يعتمد تقييم حاجات العميل (راجعه)» and «… (اعتمده)».
       `NeedsAssessment` carries TWO maker/checker pairs and both name one permission, so this
       table printed the same row name twice with no way to tell which operation was which.
       ⛔ THIS VALUE IS A FORMAT AND CARRIES NO WORD: the name comes from decision 127's table
       and the qualifier from `nadReviewedBy` / `nadApprovedBy`, which are the words the
       needs-assessment screen itself shows beside the two people. Her ruling says so by name:
       «الكلمتان موجودتان بصفحة التقييم». */
    dutySegPermissionQualified: '{name} ({qualifier})',
    dutySegColHolders: 'عدد من يملكها',
    dutySegColStatus: 'الحالة',
    dutySegStatusNobody: 'لا يمكن إتمامها — لا أحد يملك الصلاحية',
    dutySegStatusSingle: 'شخص واحد فقط — تتعطّل إن كان هو من سجّل الإجراء',
    dutySegStatusReady: 'جاهزة',
    dutySegRefusalAct: 'عرض توزيع الفصل بين المهام على أدوار المكتب',
    dutySegLoadError:
      'تعذّر تحميل قائمة العمليات التي تحتاج شخصين — حاول مرة أخرى.',
    roleCreateHeading: 'إنشاء دور',
    roleFieldName: 'الاسم البرمجي',
    roleFieldNameHint:
      'ثابت، ويُكتب في سجلّ التدقيق. لا يمكن تغييره بعد الإنشاء.',
    roleFieldNameEn: 'الاسم بالإنجليزية',
    roleFieldNameAr: 'الاسم بالعربية',
    roleFieldDescription: 'الوصف',
    roleCreateButton: 'إنشاء الدور',
    roleCreating: 'جارٍ الإنشاء…',
    roleRetireButton: 'تعطيل الدور',
    roleReactivateButton: 'إعادة التنشيط',
    roleEditButton: 'الصلاحيات',
    roleSaveNamesButton: 'حفظ الأسماء',
    roleMatrixHeading: 'صلاحيات {role}',
    roleMatrixIntro:
      'اختر ما يستطيع حاملو هذا الدور فعله. يُحفظ الاختيار بالكامل مرة واحدة.',
    roleMatrixReadOnly: 'هذا دور نظامي، لذلك تُعرض صلاحياته للقراءة فقط.',
    roleMatrixSave: 'حفظ الصلاحيات',
    roleMatrixSaving: 'جارٍ الحفظ…',
    roleMatrixSaved: 'تم حفظ الصلاحيات.',
    roleMatrixSelectedCount: 'المحدَّد: {count} من {total}',
    /*
     * 🔴 OWNER DECISION 171 — HER OWN PHRASE, verbatim from the ruling that asks for this control.
     *
     * ⛔ The REMOVAL beside it has no word of hers, so it takes `rcScopeRemove` — «إزالة», a whole
     * shipped word for exactly this act — rather than a composed «أزِل الشاشة كاملة». And the
     * three states take `roleMatrixSelectedCount` above, which already says «x of y» on this very
     * screen, rather than three state words nobody has ratified.
     */
    roleScreenGrantAll: 'أعطِ الشاشة كاملة',
    roleMatrixClose: 'إغلاق',
    roleSegregationWarning:
      'تنبيه: هذا الدور يجمع تصنيف الحوادث والتوقيع المزدوج عليه. سيُحفظ كما هو — وما زال النظام يمنع الشخص نفسه من التوقيع على تصنيفه — لكن استقلال الدورين يصبح خياراً اتخذته أنت.',
    roleMfaAlwaysLabel: 'تتطلّب المصادقة في كل مرة',
    /* 🔴 OWNER DECISION 125 / 144 §٥ sites ٣ and ٤ — see the note in `rfq.ts` for why a
       bare dash is a refusal to say WHICH absence. Site ٣ is the machine name before an
       English name has been typed (it is DERIVED from the English, so the cell is empty
       because there is nothing to derive from yet — which is an instruction, not a gap);
       site ٤ is the MFA column for a role that does not demand a step-up every time.
       ⛔ Sliced from her paper at test time, never retyped. */
    roleMachineNameAwaitingEnglish: 'اكتب الاسم بالإنجليزية',
    roleMfaNotAlwaysLabel: 'لا تتطلّب المصادقة في كل مرة',
    roleMfaHardwareLabel: 'تتطلّب مفتاح أمان',
    roleMfaHeading: 'خصائص الأمان',
    roleScopeHeading: 'نطاق فروع التأمين',
    roleUnreachableGrantsWarning:
      'لا تفتح {count} من الصلاحيات المحددة أي شاشة في قائمة التنقل: {codes}. قد يكون هذا صحيحاً — فقد تكون الصلاحية تحكم عنصراً داخل شاشة تُفتح بصلاحية أخرى، أو يستخدمها تكامل خارجي، أو لم تُبنَ شاشتها بعد. هذا تنبيه فقط ولا يمنع الحفظ.',
    roleScopeIntro:
      'يحدِّد النطاق فروع التأمين التي تسري داخلها صلاحيات هذا الدور. الصلاحيات نفسها لا تُكرَّر لكل نوع — النوع خاصية للدور.',
    roleScopeTypeLabel: 'نوع التأمين',
    roleScopeEveryType: 'كل الأنواع (غير مقيَّد)',
    roleScopeEveryTypeNote:
      'هذا الدور غير مقيَّد: تسري صلاحياته في كل أنواع التأمين وكل فروعها. هذه هي حالة كل دور لم يُحدَّد نطاقه.',
    roleScopeBranchesIntro:
      'اختر فروع التأمين — أو لا تختر شيئاً ليسري الدور في كل فروع هذا النوع.',
    roleScopeEveryBranchNote:
      'لم يُحدَّد أي فرع تأمين، لذا يسري هذا الدور في كل فروع هذا النوع.',
    roleScopeSave: 'حفظ النطاق',
    roleMfaIntro:
      'كلتا الخصّيتين مشدّدتان تلقائياً. تخفيف أيّ منهما يُضعف ضابطاً أمنياً، لذلك يُطلب منك تأكيد هويتك أولاً ويُسجَّل التغيير.',
    roleMfaSave: 'حفظ خصائص الأمان',
    roleStepUpHeading: 'تأكيد الهوية',
    roleStepUpIntro:
      'أدخل كلمة مرورك (ورمز المصادقة إن كان مطلوباً) لتأكيد هذا التغيير.',
    roleStepUpPassword: 'كلمة المرور',
    roleStepUpCode: 'رمز المصادقة (اختياري)',
    roleStepUpConfirm: 'تأكيد ومتابعة',
    roleStepUpCancel: 'إلغاء',
    roleStepUpFailed: 'تعذّر تأكيد الهوية — تحقّق من كلمة المرور والرمز.',
  },
  EN: {
    secHeading: 'Security',
    secMfaHeading: 'Multi-factor authentication',
    secManualKeyLabel: 'Or type this key into the app by hand:',
    secManualKeyHint:
      'Use this if your authenticator is on the same device as this screen, or you cannot scan the code.',
    secScanInstruction:
      'Scan this QR code with your authenticator app, then enter the 6-digit code it shows.',
    secSession: 'Session',
    secEnrollError: 'Could not start MFA enrollment.',
    secEnabledMessage:
      'Multi-factor authentication is now enabled on your account.',
    secInvalidCode: 'Invalid code — try again.',
    secEnabled: 'Enabled',
    secMfaEnrolledNote:
      'Your account is protected by an authenticator app. If you change or lose your device, ask your system administrator to re-enrol you — the app cannot be changed from here.',
    secNotEnrolled: 'Not enrolled — required before you can use most of WASEET 360',
    secQrAlt: 'MFA enrollment QR code',
    secAuthCodeLabel: 'Authentication code',
    secAccessEnds: 'Your access to WASEET 360 ends: {at}',
    secVerifyingButton: 'Verifying…',
    secVerifyButton: 'Verify and enable',
    secStartingButton: 'Starting…',
    secEnrollButton: 'Enroll authenticator app',

    empHeading: 'Employees',
    empIntro:
      'Employee records, licensing/certification tracking, and security awareness training.',
    empNone: 'No employees recorded yet.',
    empColName: 'Name',
    empColPosition: 'Position',
    empColLicensedRole: 'Licensed role',
    empColHireDate: 'Hire date',
    empColTerminated: 'Terminated',
    empViewButton: 'View',
    empLicensedRolePlaceholder:
      'e.g. a professional insurance certification — the Central Bank approval has its own field',
    empLoading: 'Loading…',
    empLoadError: 'Could not load employees — try again.',
    empCreateError: 'Could not create the employee record.',
    empRefusalAct: 'view employees',
    // § 1.83 — the narrow reveal search.
    empRevealHeading: "Reveal an employee's national ID",
    empRevealIntro:
      'Find the person by name, then reveal their national ID with a stated reason. No other employee data is available here.',
    empRevealSearchLabel: 'Employee name',
    empRevealSearchPlaceholder: 'e.g. Ahmad Al-Zoubi',
    empRevealSearchHint:
      'A name is required — at least two characters. This screen has no list of all employees.',
    empRevealSearchButton: 'Search',
    empRevealSearching: 'Searching…',
    empRevealNothingSearchedYet: 'Type a name to begin.',
    empRevealNoMatches: 'No employee by that name.',
    empRevealSearchError: 'The search could not be run — try again.',
    empRevealNoPosition: 'No job title recorded',
    empRevealCurrent: 'Currently employed',
    empRevealFormer: 'No longer employed',
    empRevealStartButton: 'Reveal national ID',
    empRevealReasonLabel: 'Reason for revealing (at least ten characters)',
    empRevealConfirmButton: 'Confirm reveal',
    empRevealNationalIdLabel: 'National ID:',
    empRevealFailed: 'The national ID could not be revealed.',
    empRevealLoading: 'Loading…',
    empSubmitButton: 'Record employee',
    empLicensedRole: 'Licensed role (optional)',
    empHireDate: 'Hire date',
    empPosition: 'Position (optional)',
    empNationalId: 'National ID',
    empFamilyName: 'Family name',
    empGrandfatherName: "Grandfather's name (optional)",
    empFatherName: "Father's name (optional)",
    empGivenName: 'Given name',
    empCreateHeading: 'Record a new employee',

    // ---- The unified person form: one screen, one Save ----------------------
    empPersonHeading: 'The person',
    empEnglishNameHeading: 'Name in English (optional)',
    empEnglishNameHint:
      'Nothing is transliterated for you — left empty it stays empty, and the Arabic name is what every screen shows.',
    empGivenNameEn: 'Given name in English',
    empFatherNameEn: "Father's name in English",
    empGrandfatherNameEn: "Grandfather's name in English",
    empFamilyNameEn: 'Family name in English',
    empPlacementHeading: 'Where they sit',
    empDepartment: 'Department',
    empBranch: 'Branch',
    empUnset: '— not set —',
    empOrgUnitsMissing:
      'No departments or branches yet. Create them on the Departments & branches screen first.',
    empOrgUnitsLink: 'Departments & branches',
    empAccountHeading: 'Login',
    empGiveLogin: 'Give this person a login',
    empGiveLoginHint:
      'One Save creates the person and their account together. The name comes from the parts above, and the department and branch are used for both.',
    empAccountNeedsOrgUnits:
      'A login needs a department and a branch. Create one of each on the Departments & branches screen, then come back.',
    empAccountEmail: 'Email',
    empTempPassword: 'Temporary password',
    empTempPasswordHint:
      'They will be asked to change it and to enrol a second factor on first sign-in.',
    empRolesHeading: 'Roles',
    empRolesHint:
      'At least one — an account with no roles holds no permissions at all.',
    empRolesNone: 'No active roles to grant.',
    empRoleRequired: 'Pick at least one role.',
    empRegistrationType: 'How they sign in',
    empRegistrationDefault: 'A password held here',
    empRegistrationWindows: 'Windows account (recorded only)',
    empRegistrationHint:
      'Recorded for the record only — there is no domain integration yet, and every account still needs a password here.',
    empSubmitWithLogin: 'Record the person and create the login',
    empCreatedPerson: 'The person was recorded.',
    empCreatedWithLogin: 'The person was recorded and their login created.',
    empLoginCanAct: 'record people',
    empLoginCannotAct: 'give them a login',

    venHeading: 'Vendors',
    venIntro:
      'The shared vendor register — Procurement’s general (“other”) vendors alongside Vendor Management’s risk-tiered ones (insurer, reinsurer, loss adjuster, IT/cloud, printing/archiving, marketing/call-centre). Open a vendor for risk tiering, Data Processing Agreements, and termination.',
    venColName: 'Name',
    venColType: 'Type',
    venColRiskTier: 'Risk tier',
    venManageButton: 'Manage',
    venSearchPlaceholder: 'Name, in Arabic or English',
    venLoading: 'Loading…',
    venNoneMatch: 'No vendors match your search.',
    venNone: 'No vendors recorded yet.',
    venLoadError: 'Could not load vendors — try again.',
    venCreateError: 'Could not create the vendor.',
    venSubmitButton: 'Record vendor',
    venCreateHeading: 'Record a new vendor',
    venUpdateError: 'Could not update the vendor.',
    venRefusalAct: 'view vendors',

    docHeading: 'Documents',
    docIntro:
      'The electronic Insurance File — version control and the deletion lock override for one policy’s documents.',
    docLookUp: 'Look up documents',
    docDownloadStoredButton: 'Download the file',
    docNone: 'No documents recorded for this policy.',
    docChoosePolicyFirst: 'Choose a policy above to see its documents.',
    docColFile: 'File',
    docColCategory: 'Category',
    docColClassification: 'Classification',
    docColVersion: 'Version',
    docColDeletion: 'Deletion',
    docSaveVersionButton: 'Save version',
    docPolicyClassification: 'Policy file classification',
    docComputeButton: 'Compute',
    docUnlocked: 'Unlocked',
    docLoading: 'Loading…',
    docLoadError: 'Could not load documents — try again.',
    docVersionError: 'Could not create a new version.',
    docUnlockAct: 'unlock that document',
    docDeleteError: 'Could not delete the document.',
    docClassificationSummaryIntro:
      "The highest classification present across a policy's electronic file — never averaged.",
    docStorageReference: 'Storage reference',
    docFileName: 'File name',
    docVersionHeading: 'Record a new version',
    docUnlockButton: 'Unlock for deletion',
    docNewVersionButton: 'New version',
    docLocked: 'Locked',
    docPolicyIdLabel: 'Policy ID',
    docPolicyNotFound: 'Policy not found.',
    docComputeError: 'Could not compute the classification summary.',
    docRefusalAct: 'view documents',
    docsHighestClassification: '— highest classification:',
    docsClassificationNone: 'none',

    kbHeading: 'Knowledge Base',
    kbIntro:
      'Product knowledge, insurer appetite, rate guides, and regulatory updates for staff. Each article may be published in English, Arabic, or both.',
    kbNone: 'No articles published yet.',
    kbColTitle: 'Title',
    kbColCategory: 'Category',
    kbColPublished: 'Published',
    kbPublishSection: 'Publish a new article',
    kbBodyEn: 'Body (English, optional)',
    kbBodyArLabel:
      'Body in Arabic (optional)',
    kbTitleEn: 'Title (English)',
    kbTitleAr:
      'Title in Arabic (optional)',
    kbPublishButton: 'Publish article',
    kbLoading: 'Loading…',
    kbLoadError: 'Could not load the knowledge base — try again.',
    kbPublishError: 'Could not publish the article.',
    kbUpdateError: 'Could not update the article.',
    kbRefusalAct: 'view and publish knowledge base articles',

    bcpHeading: 'Business Continuity & Disaster Recovery',
    bcpIntro:
      'A plan (with RTO/RPO and test history) for each of the five named scenarios: system outage, office/site loss, cyberattack/ransomware, key-staff unavailability, insurer-side service interruption.',
    bcpColRto: 'RTO (hrs)',
    bcpColRpo: 'RPO (hrs)',
    bcpColLastTested: 'Last tested',
    bcpColNextTestDue: 'Next test due',
    bcpNone: 'No plans recorded yet — add one for each of the five scenarios.',
    bcpLoading: 'Loading…',
    bcpLoadError: 'Could not load BCP/DR plans — try again.',
    bcpCreateError: 'Could not create the plan.',
    bcpRecordTestError: 'Could not record the test.',
    bcpSubmitButton: 'Record plan',
    bcpRpoHours: 'RPO (hours)',
    bcpRtoHours: 'RTO (hours)',
    bcpScenario: 'Scenario',
    bcpCreateHeading: 'Record a new plan',
    bcpRecordTestButton: 'Record test',
    bcpNextTestDueLabel: 'The next test date for this plan.',
    bcpNoPlanOnFile: '— no plan on file',
    // UNCHANGED from what these two cells already rendered as bare literals, so no English
    // reader sees any difference. One measured divergence, reported rather than reworded: her
    // Arabic carries «بعد» (YET) and `never` does not — both true of the same row, but the
    // English is the terser half, which is the opposite of this dictionary's usual direction.
    bcpNeverTested: 'never',
    bcpNoTestScheduled: 'not scheduled',
    bcpRefusalAct:
      'view and maintain the business-continuity and disaster-recovery plans',

    iassetHeading: 'Information Assets',
    iassetIntro:
      'The ISO 27001 Clause 8.1 asset inventory — every information asset (a data store, a document repository, a backup, an integration) with its owner and classification.',
    iassetNone: 'No information assets recorded yet.',
    iassetColName: 'Name',
    iassetColType: 'Type',
    iassetColClassification: 'Classification',
    iassetColOwner: 'Owner',
    iassetLoading: 'Loading…',
    iassetLoadError: 'Could not load information assets — try again.',
    iassetCreateError: 'Could not create the information asset.',
    iassetSubmitButton: 'Record asset',
    iassetOwnerUserId: 'Owner user ID',
    iassetCreateHeading: 'Record a new information asset',
    iassetUpdateError: 'Could not update the asset.',
    iassetRefusalAct: 'view the information asset register',

    acrHeading: 'Access recertification',
    acrQueueHeading: 'Your review queue',
    acrStartCycleButton: 'Start a cycle',
    acrNone:
      'No access-recertification items are currently assigned to you for review.',
    acrLoading: 'Loading…',
    acrLoadError: 'Could not load your review queue — try again.',
    acrRefusalAct: 'review who still needs the access they hold',
    // The administrator review record — Part 5.1: whoever can administer users is NOT exempt
    // from recertification of their own access, and this is the record proving they were covered.
    acrAdminHeading: 'Administrator access review record',
    acrAdminIntro:
      'Whoever can administer users is not exempt from review of their own access. This record ' +
      'shows which administrator accounts a cycle covered, and who reviewed each one.',
    acrAdminCycleLabel: 'Cycle',
    rsRemoveAssetButton: 'Remove',
    acrColSubject: 'Subject',
    acrColCycle: 'Cycle',
    acrConfirmButton: 'Confirm',
    acrAdminNoCycles: 'No review cycle has been opened yet.',
    acrAdminNoneCovered:
      'This cycle covered no administrator account. Review the cycle.',
    acrAdminColSubject: 'Account',
    acrAdminColReviewer: 'Reviewer',
    acrAdminColDecision: 'Decision',
    acrAdminColReviewedAt: 'Reviewed on',
    acrAdminSelfReview: '(reviewed their own access)',
    acrAdminNotYetReviewed: 'Not yet reviewed',
    acrAdminDecisionConfirmed: 'Confirmed',
    acrAdminDecisionRevoked: 'Revoked',
    acrAdminDecisionChanged: 'Changed',
    acrAdminLoadFailed:
      'Could not load the administrator access review record — try again.',
    acrStartCycleError: 'Could not start the cycle — try again.',
    acrCycleStartedMessage: 'Cycle "{name}" started — your review queue below now reflects it.',
    naListUpdatedLabel: 'Updated {date}',
    acrCycleDueDate: 'Due date (optional — defaults to 15 days)',
    acrCycleLabel: 'Cycle label',
    acrStartCycleHeading: 'Start a new recertification cycle',
    acrCycleNamePlaceholder: 'e.g. Q1-2026 ad hoc',
    acrDecisionError: 'Could not record your decision — try again.',
    acrFlagForChange: 'Flag for change',
    acrAdminNotExempt: 'Admin access — not exempt from review',
    acrStatusDecision: 'Status / decision',
    acrCurrentRoles: 'Current roles',
    acrQueueIntro:
      'Access-recertification queue — confirm each person still needs the access listed, or revoke/flag it for change.',
    acrQuarterlyNote:
      'A cycle also runs automatically every quarter. Use this to start one on demand — every user currently holding an active role gets an item, assigned to an eligible reviewer.',
    acrQueueCaption:
      'Access-recertification queue — confirm each person still needs the access listed, or revoke/flag it.',
    acrConfirmAccessAria: 'Confirm access for {name}',
    acrRevokeAccessAria: 'Revoke access for {name}',
    acrFlagAccessAria: 'Flag access for change for {name}',

    claHeading: 'Claims analytics',
    claIntro:
      'Loss Ratio (paid claims ÷ written premium, all-time) aggregated by client, policy, or insurance line. A declined claim contributes nothing; an open claim is not counted until it settles. Rows are ordered worst-first.',
    claNone: 'No written policies to report on yet.',
    claLossRatio: 'Loss ratio',
    claClaimsPaid: 'Claims paid',
    claWrittenPremium: 'Written premium',
    claColClaims: 'Claims',
    claColPolicies: 'Policies',
    claGroupBy: 'Group by',
    claInsuranceLine: 'Insurance line',
    claGroupClient: 'Client',
    claGroupPolicy: 'Policy',
    claLoading: 'Loading…',
    claLoadError: 'Could not load the loss-ratio breakdown — try again.',
    claColTotal: 'Total',
    claRefusalAct: 'view the claims analytics',

    rpIntro:
      'The figure a multi-site client’s single Insurance Program is built from. Program assembly itself is Process 7.',
    rpSitesHeading: 'Sites / locations',
    rpSurveysIntro:
      'The detailed asset survey per location, deriving the Sum Insured and indemnity period, consolidated across sites for a multi-site client.',
    rpIndemnityPeriod: 'Indemnity period (months)',
    rpAnnualGrossProfit: 'Annual gross profit (JOD)',
    rpDeclaredValue: 'Declared value (JOD)',
    rpVehicleCount: 'Number of vehicles',
    rpAssetDescription: 'Description (optional)',
    rpAssetType: 'Asset type',
    rpNoAssetsYet: 'No assets surveyed yet for this location.',
    rpSurveyIntro:
      'The detailed building / equipment / stock / annual-profit / fleet survey for this location.',
    rsSurveyIntro:
      'The detailed building / equipment / stock / annual-profit / fleet survey for this location. The Sum Insured and indemnity period below are derived from it.',
    rpPriorClaimsField: 'Prior claims history summary (optional)',
    rpSiteLabelField: 'Site label (optional)',
    rpNoProfileYet:
      'No risk profile yet for this customer — add the first site below.',
    rpPriorClaims: 'Prior claims: {summary}',
    rpAddSiteHeading: 'Add a site / location',
    rpSurveysHeading: 'Risk surveys',
    rpColProperty: 'Property (JOD)',
    rpColBusinessInterruption: 'Business Interruption (JOD)',
    rpColTotal: 'Total (JOD)',
    rpColIndemnityPeriod: 'Indemnity period',
    rpColFleetVehicles: 'Fleet vehicles',
    rpSitePlaceholder: 'e.g. Head office, Aqaba warehouse',
    rpCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    rpLoading: 'Loading…',
    rpLoadError: 'Could not load risk profiles — try again.',
    rpListProfiles: 'the risk-assessment records',
    rpListConsolidated: 'the consolidated summary',
    rpAddSiteError: 'Could not add the site — try again.',
    rpAddingButton: 'Adding…',
    rpAddSiteButton: 'Add site',
    rpRefusalAct: 'view risk profiles',
    rpOpenSurveyAria: 'Open risk survey for {name}',
    rpConsolidatedSumInsured: 'Consolidated Sum Insured',

    iprogHeading: 'Insurance programs',
    iprogLoading: 'Loading…',
    iprogCustomerNotFound:
      'This customer could not be found — it may not exist, or you may not have access to it.',
    iprogLoadError: 'Could not load insurance programs — try again.',
    iprogRefusalAct: 'view insurance programmes',
    iprogNoneForCustomer:
      'No insurance program yet for this customer — assemble one from an approved needs assessment.',
    iprogOpenProgramAria: 'Open the insurance program assembled on {at}',
    /* 🔴 OWNER DECISION 150 RULING 1 — see the Arabic note; every value is a span already
       shipping for the same thing. */
    iprogListCustomerLabel: 'Client',
    iprogListCreatedLabel: 'Created',
    iprogListNoRecords: 'No records.',

    naHeading: 'Needs assessments',
    naLoading: 'Loading…',
    naNone: 'No needs assessments yet.',
    naLoadError: 'Could not load needs assessments — try again.',
    naRefusalAct: 'view needs assessments',
    naViewAssessmentAria: 'View the needs assessment recorded on {at}',

    prosHeading: 'Prospects',
    prosLoading: 'Loading…',
    prosSearchPlaceholder: 'Company or contact name, in Arabic or English',
    prosLoadError: 'Could not load prospects — try again.',
    prosNoneMatch: 'No prospects match your search.',
    prosNone: 'No prospects yet.',
    prosRefusalAct: 'view prospects',
    prosIntro:
      'Qualified leads that have been converted into prospects. Convert a lead from the pipeline board to add one here.',
    prosViewProfileAria: 'View profile — {name}',

    homeLeadsBlurb:
      'Capture a lead from any acquisition source and move it through the pipeline.',
    homeProspectsBlurb:
      'Qualify a converted lead and record its business profile.',
    homeCustomersBlurb:
      'Onboard individual and corporate customers, capture UBOs, and run KYC screening.',
    homeKycQueueTitle: 'KYC compliance queue',
    homeKycQueueBlurb:
      'Review and approve pending KYC records before a customer is activated.',
    homeAccessRecertBlurb: 'Run and complete the periodic access-review cycle.',
    homeSecurityBlurb:
      'Manage multi-factor authentication and review your session policy.',
    homeRolesBlurb:
      "Define your office's roles and set each one's permissions from the full matrix.",
    homeUsersBlurb:
      'Create user accounts, grant or revoke roles, activate or deactivate access.',
    homeEmployeesBlurb:
      'Employee records, licences, certifications and training.',
    homeOrgUnitsBlurb:
      "Your office's department and branch names — created before the first employee.",
    homeInsuranceLinesBlurb:
      'The lines of business your work is classified by — add one the standard list does not cover.',
    navGroupAccount: 'Your account',
    homeNoDestinations:
      'No screen is available to your account yet — no permissions have been granted to it. Ask your office administrator.',
    /*
     * ⚠️ THE ENGLISH IS NOT A TRANSLATION OF HER COLLOQUIAL ARABIC, and that is deliberate.
     * «كيفك يا هندسة» is a warm Levantine address with no English equivalent that is not either
     * stilted or wrong; rendering it word for word would produce a sentence no English reader
     * would write. ⟶ The English keeps the register of the Arabic — a greeting with no name —
     * rather than its idiom.
     */
    homeWelcomeOperator: 'Welcome back',
    homeActRfqAwaitingInsurer: 'Follow up the insurers',
    homeActQuotationAwaitingComparison: 'Compare the quotes',
    homeActNeedsAssessmentDraft: 'Finish the assessment',
    homeActCustomerMissingConsent: 'Record the consent',
    homeActClaimOpen: 'Follow up the claims',
    homeActComplaintOpen: 'Work the complaints',
    homeActDsrOpen: 'Fulfil the requests',
    homeActPolicyAwaitingCheck: 'Check the policies',
    homeActCollectionOverdue: 'Collect the arrears',
    homeActOpportunityAwaitingRfq: 'Request a quote',
    homeActInvoiceAwaitingCollection: 'Follow up collection',
    homeActReconciliationExceptionOpen: 'Settle the differences',
    homeActPremiumCollectedNotRemitted: 'Remit the premiums',
    homeActUserWithoutRole: 'Assign a role',
    homeActEmployeeAwaitingDeprovisioning: 'Revoke the access',
    homeActIncidentAwaitingContainment: 'Contain the incident',
    homeActSlaOverdue: 'Work what is overdue',
    homeActClaimFollowup: 'Follow up the claim',
    homeActAmlAlert: 'Review the alert',
    homeActScreeningMatch: 'Decide the match',
    homeActServiceRequestAssigned: 'Start the request',
    homeActCustomerPendingKyc: 'Finish the KYC',
    homeActKycAwaitingDecision: 'Decide the file',
    homeActNewPermission: 'Grant the permission',
    homeActClaimNew: 'Register the claim',
    homeActRecommendationAwaitingDisclosure: 'Disclose the recommendation',
    homeActOwnerTransferReceived: 'Take over the customer',
    homeActLegalValueChanged: 'Review the value',
    homeWelcome: 'Welcome, {name}',

    /* ---- the home screen's three layers (owner decisions 182/183) ---- */
    homeFiguresHeading: 'Figures',
    homeWorkRfqAwaitingInsurer: 'Quote requests the insurer has not answered',
    homeWorkQuotationAwaitingComparison: 'Quotations awaiting comparison',
    homeWorkNeedsAssessmentDraft: 'Needs assessments still in draft',
    homeWorkCustomerMissingConsent: 'Active customers with no consent on file',
    homeWorkClaimOpen: 'Claims not yet closed',
    homeWorkComplaintOpen: 'Complaints not yet closed',
    homeWorkDsrOpen: 'Data-subject requests still running',
    homeWorkPolicyAwaitingCheck: 'Policies awaiting their check',
    homeWorkCollectionOverdue: 'Invoices past their due date',
    homeWorkOpportunityAwaitingRfq: 'Opportunities awaiting a quote request',
    homeWorkInvoiceAwaitingCollection: 'Invoices awaiting collection',
    homeWorkReconciliationExceptionOpen: 'Open bank-reconciliation differences',
    homeWorkPremiumCollectedNotRemitted: 'Premiums collected and not remitted',
    homeWorkUserWithoutRole: 'Accounts with no role',
    homeWorkEmployeeAwaitingDeprovisioning: 'Employees whose access is not yet revoked',
    homeWorkIncidentAwaitingContainment: 'Incidents awaiting containment',
    homeFigureOpenOpportunities: 'Open opportunities',
    homeFigureRfqsAwaitingReply: 'Quote requests awaiting a reply',
    homeFigureActiveCustomers: 'Active customers',
    homeScopeMine: 'my customers',
    homeScopeOffice: 'the whole office',
    homeCreateLead: 'Lead',
    homeCreateCustomer: 'Customer',
    homeCreateNeedsAssessment: 'Needs assessment',
    homeCreateRfq: 'Quote request',
    homeCreateClaim: 'Claim',
    homeCreateComplaint: 'Complaint',
    homeNoWork: 'Nothing is waiting on you right now.',
    homeWorkLoadError: 'Your work could not be loaded — try again.',
    homeSignedInAs:
      'Insurance Brokerage Management System. Signed in as {roles}.',
    homeNoRole: 'no role assigned',
    usrLoading: 'Loading…',
    usrRefusalAct: 'view user accounts',
    renLoading: 'Loading…',
    renRefusalAct: 'view renewals',

    // ---- settings/users + renewal-cases — CONVERTED, not rewritten ------
    // Both screens were already bilingual via inline ternaries; the Arabic
    // below is that text moved verbatim.
    usrCouldNotLoadUsersTry: 'Could not load users — try again.',
    usrThatActionFailedTryAgain: 'That action failed — try again.',
    usrUsersRoles: 'Users & roles',
    accessAdminIntro:
      'The office’s users, their roles and permissions, and the separation of duties that governs them.',
    usrSelfServiceSignupCreatesAn:
      'Roles are granted only here. Revoking stamps the withdrawal date; the grant record is never deleted.',
    usrFullName: 'Full name',
    usrEmail: 'Email',
    usrPasswordMin12CharsWith:
      'Password (min. 12 chars, with upper, lower, digit and symbol)',
    usrDepartment: 'Department',
    usrSelect: '— select —',
    usrBranch: 'Branch',
    usrSelect2: '— select —',
    usrRoles: 'Roles',
    usrSaving: 'Saving…',
    usrProvisionUser: 'Provision user',
    usrCreatedToast: 'User created successfully.',
    usrPickAtLeastOneRole:
      'Pick at least one role — a zero-role account can do nothing.',
    usrNoUsers: 'No users.',
    usrName: 'Name',
    usrEmail2: 'Email',
    usrRoles2: 'Roles',
    usrActive: 'Active',
    usrAction: 'Action',
    usrManageRow: 'Manage',
    usrHeldRoles: 'Roles already held',
    usrHoldsNoRole: 'No role — this account reaches nothing yet.',
    usrMfaResetHeading: 'Reset two-factor authentication',
    usrMfaResetPaired: 'An authenticator is paired with this account.',
    usrMfaResetNotPaired:
      'No authenticator is paired with this account — sign-in may still ask for a code, and this is what the button repairs.',
    usrMfaResetReason: 'Reason for the reset',
    usrMfaResetReasonHint:
      'Recorded in the audit trail. At least ten characters — for example: lost the phone, or replaced it.',
    usrResetMfa: 'Reset the authenticator',
    usrRoleToGrant: 'Role to grant',
    usrNone: '— none',
    usrNoRolesBadge: 'No roles assigned',
    usrHrRecordColumn: 'HR record',
    usrHrRecordOpen: 'Open record',
    usrHrRecordNone: 'No linked employee record',
    usrRevoke: 'Revoke role',
    usrRevokeRoleFromPerson: 'Revoke the role «{الدور}» from {الموظف}.',
    usrYes: 'Yes',
    usrNo: 'No',
    usrGrant: 'Grant',
    usrDeactivate: 'Deactivate',
    usrActivate: 'Activate',
    usrRoleToGrantAria: 'Role to grant to {email}',
    renCouldNotLoadRenewalCases: 'Could not load renewal cases — try again.',
    renScanSummary:
      'Scanned {scanned} policy/policies — opened {opened}, skipped {skipped} already open, {failed} failed.',
    renThatActionFailedTryAgain: 'That action failed — try again.',
    renRenewalCases: 'Renewal cases',
    renARenewalCaseOpensAutomatically:
      'A renewal case opens automatically at the configured lead time before a policy expires (90 days by default). It is the record the loss-ratio recompute, the retention sweep and the renewal SLA timer all key off.',
    renRunRenewalSweepNow: 'Run renewal sweep now',
    renNoRenewalCasesNothingIs:
      'No renewal cases — nothing is inside the lead-time window yet.',
    renCustomer: 'Customer',
    renPolicy: 'Policy',
    renLine: 'Line',
    renExpires: 'Expires',
    renStatus: 'Status',
    renLossRatio: 'Loss ratio',
    renReMarketing: 'Re-marketing',
    renAction: 'Action',
    renRequired: 'Required',
    renInsurerTermsWorsened: 'Insurer terms worsened',
    renRiskChanged: 'Risk changed',
    secDevicesHeading: 'Trusted devices',
    secKeysHeading: 'Data encryption keys',
    secKeysIntro:
      'The keys Highly Confidential fields are encrypted with. Identifiers and status ' +
      'only — the key material itself never reaches a browser or any response.',
    secKeysColId: 'Key ID',
    secKeysColStatus: 'Status',
    secKeysActive: 'Active — used for new encryption',
    secKeysRetired: 'Retired — decrypts existing rows only',
    secKeysNone: 'No keys are configured.',
    secKeysLoadError: 'Could not load the key list — try again.',
    secKeysLoading: 'Loading keys…',
    secDevicesIntro:
      'These devices skip the verification code at sign-in. Revoke any you do not recognise.',
    secNoTrustedDevices: 'No trusted devices.',
    secUnnamedDevice: 'Unnamed device',
    secCfgAccessTokenLabel: 'Session token expiry',
    secCfgAccessTokenMeaning: 'Internal; renewed automatically.',
    secCfgFailedAttemptsLabel: 'Failed sign-in attempts',
    secCfgFailedAttemptsMeaning: 'After this the account is locked.',
    secCfgHardLogoutLabel: 'Automatic sign-out after idle',
    secCfgHardLogoutMeaning: 'After this the session cannot be resumed — signing in starts from the beginning.',
    secCfgHeading: 'Security configuration',
    secCfgIdleLabel: 'Idle timeout',
    secCfgIdleMeaning: 'The user is signed out if they leave the screen for this long.',
    secCfgLoadError: 'Could not load the security configuration — try again.',
    secCfgLoading: 'Loading the security configuration…',
    secCfgLockoutLabel: 'Lockout duration',
    secCfgLockoutMeaning: 'Then it unlocks by itself.',
    secCfgRefreshTokenLabel: 'Refresh token expiry',
    secCfgRefreshTokenMeaning: 'After this, a full sign-in.',
    secCfgStepUpLabel: 'Step-up verification expiry',
    secCfgStepUpMeaning: 'Before it is asked for a second time for a sensitive action.',
    secDeviceTrustedOn: 'Trusted on',
    secDeviceExpires: 'Trust ends',
    secRevokeDevice: 'Revoke',
    secRevokingDevice: 'Revoking…',
    secRevokeDeviceAria: 'Revoke trust for {device}',
    secPasswordHeading: 'Password',
    secPasswordIntro:
      'Changing your password signs out every other session and stops trusting devices you had trusted before.',
    secCurrentPasswordLabel: 'Current password',
    secChangePasswordButton: 'Change password',
    secChangingPasswordButton: 'Changing…',
    secPasswordChanged: 'Your password has been changed.',
    acrIntro:
      'Periodic (quarterly) review of who holds access. Confirm, ' +
      "revoke, or flag each item below; a System/Security Administrator's own " +
      "access is included and reviewed the same as anyone else's.",
    iprogIntro:
      'A multi-line Insurance Program assembled from an approved ' +
      "needs assessment's coverage list and the risk survey's derived Sum " +
      'Insured, then finalized to feed an RFQ.',
    naIntro:
      'A structured risk questionnaire that recommends a coverage ' +
      "list, then a review and approval gate. Start one from a customer's " +
      'profile.',
    secHardwareKeyPending:
      'Your role is marked to require a hardware security key once this system ' +
      'supports them. It cannot accept one today, so there is nothing for you to ' +
      'do — your authenticator-app code is what satisfies the mandatory-MFA ' +
      'requirement. This is a note, not an action.',
    iprogNoCustomerSelected:
      'No customer selected — open a customer from {link} and open its ' +
      'insurance program from there.',
    rpNoCustomerSelected:
      'No customer selected — open a customer from {link} and start the risk ' +
      'survey from there.',

    // ---- Roles & permission matrix (office-scoped custom RBAC, Phase 3) ----
    roleHeading: 'Roles and permissions',
    roleIntro:
      'Every role here belongs to your office alone. Permissions are set per role, and a role grants nothing it has not explicitly been given.',
    // --- Role screen: the permission matrix, the generated machine name, and delete ---
    // --- Departments and branches (the four-action pilot) ---
    orgUnitHeading: 'Departments and branches',
    orgUnitIntro:
      "Your office's department and branch names. Every employee is assigned to one of each, which is why these must exist before the first person is registered. These names grant no permission and decide nothing about who sees what.",
    orgUnitDepartments: 'Departments',
    orgUnitBranches: 'Branches',
    orgUnitNameEn: 'Name (English) — optional',
    orgUnitNameAr: 'Name (Arabic)',
    orgUnitRenameNeedsAName: 'Enter a name in Arabic or in English.',
    orgUnitCreateButton: 'Add',
    orgUnitAddDepartment: 'Add a department',
    orgUnitAddBranch: 'Add a branch',
    orgUnitRename: 'Rename',
    orgUnitRetire: 'Deactivate',
    orgUnitCreated: 'Added.',
    orgUnitRenamed: 'Renamed.',
    orgUnitRetired: 'Deactivated — existing assignments are unchanged.',
    orgUnitRetiredBadge: 'Retired',
    orgUnitReactivate: 'Reactivate',
    orgUnitReactivated: 'Back in service — it is offered in the pickers again.',
    orgUnitNone: 'Nothing here yet — add the first one.',
    orgUnitLoadError: 'Could not load departments and branches — try again.',
    orgUnitRefusalAct: "view the office's departments and branches",
    roleMatrixSummary: 'This role has {granted} of {total} permissions.',
    // Hers in Arabic; this mirrors it. Shown in green -- see matrixNewBadgeStyle.
    roleMatrixNewBadge: 'New',
    roleMatrixDismissNew: 'Remove new mark',
    roleMatrixNeedsCatalogue:
      'The permission matrix cannot be shown — your account does not hold permission.read. You can still create the role, and someone who holds it can set its permissions.',
    roleMatrixSearchLabel: 'Search permissions',
    roleMatrixNoMatch: 'No permission matches that search.',
    roleVerbFull: 'Full',
    roleSelectAllInSection: 'Select every permission in this section',
    roleVerbView: 'View',
    roleVerbCreate: 'Create',
    roleVerbEdit: 'Edit',
    roleVerbDelete: 'Delete',
    roleVerbDeactivate: 'Retire',
    roleVerbManage: 'Manage',
    roleVerbOther: 'Other',
    roleModuleAdmin: 'Administration and system',
    roleModuleClaims: 'Claims',
    roleModuleCommercial: 'Commercial front office',
    roleModuleCompliance: 'Compliance and risk',
    roleModuleCustomer: 'Customers',
    roleModuleCustomerService: 'Customer service',
    roleModuleFinance: 'Finance',
    roleModuleInsuranceOps: 'Insurance operations',
    roleModuleReporting: 'Management reporting',
    roleModulePdpl: 'Data protection',
    roleModuleSla: 'Service levels',
    roleModuleSupporting: 'Supporting operations',
    roleModuleOther: 'Other',
    roleMachineNameLabel: 'Machine name (generated)',
    roleMachineNameHint:
      'Derived from the English name and permanent once saved — this is what appears in the audit log.',
    roleMachineNameUnreadable:
      'No readable machine name can be derived from this. Enter the English name in Latin letters — for example, Claims Triage Desk.',
    roleEnglishNameRequired:
      'The English name is required — the permanent machine name is derived from it.',
    roleCreatePermissionsHeading: 'What this role can do',
    roleCreatePermissionsIntro:
      'Choose what this role may do. Permissions can be changed later, and a change applies immediately to everyone holding the role.',
    roleDeleteButton: 'Delete',
    roleDeleteConfirmHeading: 'Delete the role "{role}"?',
    roleDeleteConfirmBody:
      'The role goes immediately and is withdrawn from everyone holding it — with no reassignment. Anyone left with no roles has no permissions, which is an accepted outcome. The record of who held it, and when, is kept.',
    roleDeleteConfirmButton: 'Confirm delete',
    /**
     * ⚠️ THE ENGLISH HALF COMES FROM HER PAPER'S ENGINEER SECTION, NOT FROM «كلام الإدارة بحرفه».
     *
     * Decision 164's ratified text is the Arabic; its «For the engineer» section supplies
     * *"Role created successfully."* for the English. That is the paper's own instruction rather
     * than an invention here — and it is reported as the weaker of the two provenances, because
     * every other ratified name in this repository is Arabic with the English an EMPTY CELL
     * (message 50 §13). Hers to correct in one line.
     */
    roleCreatedToast: 'Role created successfully.',
    roleDeleted: 'The role was deleted.',
    roleRefusalAct: "view this office's roles",
    roleCouldNotLoad: 'Could not load roles — try again.',
    roleTableName: 'Role',
    roleTableStatus: 'Status',
    roleTableHolders: 'Held by',
    roleTablePermissions: 'Permissions',
    roleTableMfa: 'MFA',
    roleTableActions: 'Actions',
    roleStatusActive: 'Active',
    roleStatusInactive: 'Retired',
    roleSystemBadge: 'System role',
    roleSystemExplain:
      'A role the platform defines rather than your office: it cannot be renamed, retired, or re-granted. The flag itself grants nothing.',
    roleNoRoles: 'No roles yet.',
    dutySegHeading: 'Operations that need two different people',
    dutySegIntro:
      'Eighteen operations in this system cannot be done by one person: whoever records the action cannot be the one who approves it. This is the list, with whether your office has a second person for each of them today.',
    /* Decision 127: no English permission name is ruled, so the English half is the engineer's.
       «approved their own review» is what the Arabic says, in the voice the other two use. */
    dutySegQualifierApprovedOwnReview: 'approved their own review',
    dutySegColPermission: "Approver's permission",
    dutySegPermissionQualified: '{name} ({qualifier})',
    dutySegColHolders: 'People who hold it',
    dutySegColStatus: 'Status',
    dutySegStatusNobody: 'Cannot be completed — nobody holds the permission',
    dutySegStatusSingle:
      'Only one person — blocked whenever they are the one who recorded it',
    dutySegStatusReady: 'Ready',
    dutySegRefusalAct: 'view how this office separates duties across its roles',
    dutySegLoadError:
      'Could not load the list of operations needing two people — try again.',
    roleCreateHeading: 'Create a role',
    roleFieldName: 'Machine name',
    roleFieldNameHint:
      'Stable, and written into the audit log. It cannot be changed after creation.',
    roleFieldNameEn: 'Name (English)',
    roleFieldNameAr: 'Name (Arabic)',
    roleFieldDescription: 'Description',
    roleCreateButton: 'Create role',
    roleCreating: 'Creating…',
    roleRetireButton: 'Retire role',
    roleReactivateButton: 'Reactivate',
    roleEditButton: 'Permissions',
    roleSaveNamesButton: 'Save names',
    roleMatrixHeading: 'Permissions for {role}',
    roleMatrixIntro:
      'Choose what holders of this role can do. The whole selection is saved at once.',
    roleMatrixReadOnly:
      'This is a system role, so its permissions are shown read-only.',
    roleMatrixSave: 'Save permissions',
    roleMatrixSaving: 'Saving…',
    roleMatrixSaved: 'Permissions saved.',
    roleMatrixSelectedCount: 'Selected: {count} of {total}',
    // OWNER DECISION 171 — the English half, which her paper does not rule.
    roleScreenGrantAll: 'Give the whole screen',
    roleMatrixClose: 'Close',
    roleSegregationWarning:
      'Heads up: this role both classifies an incident and co-signs that classification. It will save as-is — and the system still refuses a co-sign by whoever recorded the classification — but keeping the two on one role is now a choice you have made.',
    roleMfaAlwaysLabel: 'Always require MFA',
    roleMachineNameAwaitingEnglish: 'Type the name in English',
    roleMfaNotAlwaysLabel: 'Does not require MFA every time',
    roleMfaHardwareLabel: 'Require a hardware security key',
    roleMfaHeading: 'Security attributes',
    roleScopeHeading: 'Insurance-line scope',
    roleUnreachableGrantsWarning:
      '{count} of the selected permissions open no screen in the navigation: {codes}. That can be correct — the permission may gate a control on a screen reached by another permission, be used by an integration, or its screen may not be built yet. This is a warning only and does not block saving.',
    roleScopeIntro:
      'The scope decides which insurance lines this role’s permissions apply within. The permission codes themselves are not duplicated per type — the type belongs to the role.',
    roleScopeTypeLabel: 'Insurance type',
    roleScopeEveryType: 'Every type (unrestricted)',
    roleScopeEveryTypeNote:
      'This role is unrestricted: its permissions apply in every insurance type and every branch. That is the state of every role whose scope has not been set.',
    roleScopeBranchesIntro:
      'Choose the branches — or choose none, and the role applies in every branch of this type.',
    roleScopeEveryBranchNote:
      'No branch is chosen, so this role applies in every branch of this type.',
    roleScopeSave: 'Save scope',
    roleMfaIntro:
      'Both are strict by default. Relaxing either weakens a security control, so you are asked to confirm your identity first and the change is recorded.',
    roleMfaSave: 'Save security attributes',
    roleStepUpHeading: 'Confirm your identity',
    roleStepUpIntro:
      'Enter your password (and an authentication code if one is required) to confirm this change.',
    roleStepUpPassword: 'Password',
    roleStepUpCode: 'Authentication code (optional)',
    roleStepUpConfirm: 'Confirm and continue',
    roleStepUpCancel: 'Cancel',
    roleStepUpFailed:
      'Could not confirm your identity — check your password and code.',
  },
} as const;
