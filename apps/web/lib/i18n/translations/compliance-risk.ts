// Compliance & risk cluster — AML/CFT Transaction Monitoring (#48), Watchlist
// Sync (#49), Regulatory Compliance (#51), Operational & PI Risk (#53-54),
// Incident Management (#55), Internal Controls (#56), Internal Audit
// Findings (#57) and the Audit Trail (Part 5.1).
//
// The three screening/SLA screens in this cluster were already bilingual and
// live in compliance-screening.ts instead — their Arabic was moved rather
// than rewritten.
//
// Vocabulary fixed once and reused:
//   الالتزام            compliance
//   المخاطر             risk
//   التصعيد             escalation
//   الحادث              incident
//   الجهة المختصة       the competent authority
//   سجل التدقيق         audit trail / audit log
//   المسؤولية المهنية    professional indemnity
export const COMPLIANCE_RISK = {
  AR: {
    // ---- AML/CFT transaction monitoring (#48) ---------------------------
    tmHeading: 'مراقبة المعاملات لمكافحة غسل الأموال وتمويل الإرهاب',
    tmIntro:
      'تُرصد تلقائياً مدفوعات الأقساط الكبيرة غير المعتادة، وعمليات الإلغاء والاسترجاع المتكرّرة، ومصادر الدفع من أطراف ثالثة (مسح ليلي، أو شغّله الآن). ويمكن تصعيد النمط المرصود إلى نشاط مشبوه ثم إبلاغ الجهة المختصة به — ويبقى السجل هنا دليلاً في الحالتين.',
    tmCustomerIdOptionalLabel: 'العميل (اختياري)',
    tmCustomerIdLabel: 'العميل',
    /* Decision 49's declared fallback, for a `patternType` outside the five the
     * schema declares. A contiguous slice of `atEntityTypeUnlabelled` = «نوع السجل
     * كما هو مخزَّن», which reads correctly standing alone as a tooltip. */
    tmPatternUnlabelled: 'كما هو مخزَّن',
    tmPatternLabel: 'النمط',
    tmDetailLabel: 'التفاصيل',
    tmRunSweepButton: 'تشغيل مسح الكشف الآن',
    tmColCustomer: 'العميل',
    tmColStatus: 'الحالة',
    tmColEscalated: 'مُصعَّد',
    tmColReported: 'مُبلَّغ عنه',
    tmColDetected: 'تاريخ الرصد',
    tmColAction: 'الإجراء',
    tmEscalateButton: 'تصعيد',
    tmReportButton: 'إبلاغ الجهة المختصة',
    tmCloseButton: 'إغلاق',
    tmLogButton: 'تسجيل تنبيه',
    tmSavingButton: 'جارٍ الحفظ…',
    tmLoading: 'جارٍ التحميل…',
    tmNone: 'لا توجد تنبيهات مراقبة معاملات.',
    tmLoadError: 'تعذّر تحميل تنبيهات مراقبة المعاملات — حاول مرة أخرى.',
    tmSweepSummary:
      'تم فحص {scanned} حالة — أُنشئ {created} تنبيهًا، و{skipped} مرصودة أصلًا، وفشلت {failed}.',
    tmActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    tmRefusalAct: 'عرض تنبيهات مراقبة المعاملات',

    // ---- Watchlist sync (#49) --------------------------------------------
    wsHeading: 'مزامنة قوائم العقوبات',
    shMissingConfig:
      'إعدادات ناقصة: {missing}. الفحص الآلي غير مُهيّأ، ومراجعة الالتزام مطلوبة قبل متابعة سير العمل.',
    shScreeningAttempts: 'عمليات الفحص (آخر {days} يومًا)',
    shHoldsReleased: 'حالات رفع الإيقاف (آخر {days} يومًا)',
    wsRescreenSummary:
      'أُعيد فحص {screened} عميلًا نشطًا — {hits} منها بنتيجة مطابقة، وفشلت {failed}.',
    wsIntro:
      'تُزامَن قائمتان عامّتان مجانيتان للعقوبات (OFAC SDN وقائمة الأمم المتحدة الموحّدة) محلياً كل اثنتَي عشرة ساعة — وهي وتيرة التحديث الفعلية للقائمتين — ويُعاد فحص كل عميل نشط عليهما كل أربع ساعات. ويمكن تشغيل كليهما يدوياً من هنا.',
    wsSyncButton: 'مزامنة القوائم الآن',
    wsRunBatchButton: 'تشغيل دفعة الفحص الدوري الآن',
    wsColSource: 'المصدر',
    wsColStatus: 'الحالة',
    wsColRecords: 'السجلات',
    wsGenerationsHeading: 'إصدارات القوائم',
    wsGenerationsIntro:
      'كل تنزيل للقائمة يُحفظ كإصدار. الإصدار المنشور هو الذي يجري الفحص ' +
      'مقابله الآن.',
    wsGenerationsNone: 'لا توجد إصدارات بعد — لم تُنفَّذ أي مزامنة.',
    wsColVersion: 'الإصدار',
    wsColDownloaded: 'نُزّل في',
    wsColGenerationStatus: 'الحالة',
    wsRestore: 'استعادة هذا الإصدار',
    wsRestoreReason: 'سبب استعادة قائمة أقدم (10 أحرف على الأقل)',
    wsRestoreReasonHint:
      'استعادة إصدار أقدم تُضيّق ما يمكن أن يكتشفه الفحص. اذكر ما حدث للإصدار ' +
      'الأحدث — السبب يُسجَّل في سجل التدقيق ويُنسب إليك.',
    wsRestoreConfirm: 'تأكيد الاستعادة',
    wsCancel: 'إلغاء',
    wsRestoreError: 'تعذّرت استعادة هذا الإصدار.',
    wsGenerationsLoadError: 'تعذّر تحميل إصدارات القوائم — حاول مرة أخرى.',
    wsRestoreUnavailable:
      'لا يمكن الاستعادة إلا إلى إصدار سابق ما زالت سجلاته محفوظة.',
    wsRolledBackFrom: 'استُعيد — السبب المسجَّل:',
    wsGenerationsLoading: 'جارٍ تحميل الإصدارات…',
    wsColStarted: 'وقت البدء',
    wsColCompleted: 'وقت الانتهاء',
    wsLoading: 'جارٍ التحميل…',
    wsNone: 'لم تُنفَّذ أي مزامنة بعد.',
    wsLoadError: 'تعذّر تحميل حالة المزامنة — حاول مرة أخرى.',
    wsActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    wsRefusalAct: 'عرض حالة المزامنة',

    // ---- Regulatory compliance (#51) --------------------------------------
    rcHeading: 'الالتزام التنظيمي',
    rcIntro:
      'حالة ترخيص الوسيط لدى البنك المركزي الأردني — ويُحظر الاكتتاب الجديد تلقائياً فور انتهائه — إضافة إلى تقويم الالتزامات التنظيمية مع الجهة المسؤولة وتاريخ الاستحقاق وتتبّع إثبات التقديم.',
    rcLicenseHeading: 'ترخيص الوسيط',
    rcLicenseNumberLabel: 'رقم الترخيص',
    rcColStatus: 'الحالة',
    rcExpires: 'ينتهي في',
    rcIssuedAtLabel: 'تاريخ الإصدار',
    rcExpiresAtLabel: 'تاريخ الانتهاء',
    rcCalendarHeading: 'تقويم الالتزامات',
    rcObligationLabel: 'الالتزام',
    rcOwnerUserIdLabel: 'معرّف المستخدم المسؤول',
    rcColDue: 'الاستحقاق',
    rcColEvidence: 'الإثبات',
    rcColAction: 'الإجراء',
    rcRecordSubmissionButton: 'تسجيل التقديم',
    rcEvidenceRefLabel: 'مرجع الإثبات',
    rcNoCalendarItems: 'لا توجد بنود في تقويم الالتزامات.',
    rcNoLicense: 'لا يوجد سجل ترخيص بعد.',
    rcNoLicenseBlocksBusiness:
      'لا يوجد لدى هذا المكتب أي مدة ترخيص مسجّلة — وإصدار أعمال جديدة محجوب. ممارسة النشاط دون ترخيص ساري سبب لعقوبة إدارية (تعليمات البنك المركزي الأردني رقم 9 لسنة 2026، المادة 21/أ/9). سجّل الترخيص وشهادته أدناه.',
    rcTermsHeading: 'مدد الترخيص',
    rcScopeHeading: 'نطاق الترخيص',
    providerOfficesHeading: 'مكاتب الوساطة على المنصّة',
    providerOfficesRefusalAct: 'يقرأ حالة مكاتب الوساطة على المنصّة',
    /*
     * 🔴 OWNER DECISION 214, ANSWER 16 — TWO WORDS DELETED AND NOTHING ELSE.
     *
     * Her instruction: «تُحذَف كلمتا «أخرى غير مكتبك» فتصير الجملة «مكاتب وساطة»،
     * ولا يُغيَّر شيءٌ آخر.» ⚠️ The reason the question existed: this screen's reader is the
     * PROVIDER operator, who has no office — so «other than your office» named a thing they do
     * not have. ⛔ The rest of the sentence is untouched, including the two clauses about what
     * the screen does NOT carry.
     */
    providerOfficesCrossOfficeNote:
      'تنبيه: هذه الشاشة تعبُر حدود المكاتب — وهي تُظهر مكاتب وساطة. ولا تحتوي أي بيانات عملاء أو وثائق أو أقساط أو عمولات، ولا أي بيانات تخصّ شخصاً بعينه؛ وتاريخ آخر استخدام هو للمكتب لا لأي مستخدم.',
    /*
     * 🔴 OWNER DECISION 173 ROW 22 — «الرقم المجمّع عند المزوّد», hers byte-exact.
     *
     * ⚠️ IT IS A CAVEAT RATHER THAN A LABEL, and that is what her sentence actually is: it does not
     * name the figure, it states what the figure is NOT. So it renders BESIDE the three counts as
     * their explanation — the same job `providerOfficesCrossOfficeNote` does for the table above
     * it, which is why it sits next to that key.
     *
     * ⛔ The HEADING and the three count labels beside it are the engineer's and are registered in
     * `docs/arabic-written-by-engineer.md`: her row 22 gives one sentence for this block and no
     * words for its parts.
     */
    providerDeclaredActTotalNote:
      'رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.',
    providerDeclaredActTotalHeading: 'إقرارات التعليمات على المنصّة',
    providerDeclaredActTotalDeclarations: 'إقرار',
    providerDeclaredActTotalActs: 'إجراء',
    providerDeclaredActTotalOffices: 'مكتب أقرّ',
    providerDeclaredActTotalLoadError:
      'تعذّر تحميل الرقم المجمّع — حاول مرة أخرى.',
    providerOfficesLoading: 'جارٍ التحميل…',
    providerOfficesLoadError: 'تعذّر تحميل مكاتب المنصّة — حاول مرة أخرى.',
    providerOfficesEmpty:
      'لا تُرجِع المنصّة أي مكتب، وهذه ليست نتيجة طبيعية — راجع الاتصال بقاعدة البيانات قبل الاعتماد على هذه الشاشة.',
    providerOfficesColOffice: 'المكتب',
    /*
     * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 22: «لا شاشة تسرد شركات التأمين المسجّلة».
     *
     * ⚠️ MEASURED, AND THE ROW IS HALF RIGHT IN A WAY THAT MATTERS. `/provider-offices` DOES
     * contain the registered insurance companies — it branches on `organizationType` and renders
     * `providerOfficesLicenceNotApplicable` for them, deliberately, so a company is not reported
     * as being in regulatory default. What was missing is any way to TELL: the table had no type
     * column, so a company was distinguishable only by the dashes in four licence cells.
     *
     * ⟶ So the companies are listed and were unfindable, which is why her row reads as it does.
     *
     * ⛔ NEITHER WORD IS WRITTEN. «مكتب وساطة» is a run out of this screen's OWN
     * `providerOfficesLicenceNotApplicable` («لا ينطبق — ليست مكتب وساطة»), and «شركة تأمين» is
     * `vendTypeInsurer`'s whole value. `provider-office-type-words.test.ts` slices both at test
     * time, so neither can drift from its source.
     *
     * ⚠️ AND THE HEADING IS REPORTED, NOT REWRITTEN. `providerOfficesHeading` says «مكاتب الوساطة
     * على المنصّة», which is false of the company rows — but renaming a screen is a decision about
     * what the screen IS, and her row asks for the companies to be findable rather than for the
     * title to change. The column makes them findable; the heading is in the census.
     */
    providerOfficesColType: 'النوع',
    providerOfficesTypeBrokerageOffice: 'مكتب وساطة',
    providerOfficesTypeInsuranceCompany: 'شركة تأمين',
    providerOfficesColStatus: 'حالة المكتب',
    /*
     * 🔴 OWNER DECISION 191 — closure B items 13 and 22. The «حالة المكتب» cell printed the stored
     * token (`ACTIVE`) at an Arabic reader; these three words are the engineer's, registered in
     * `docs/arabic-written-by-engineer.md` §٧.
     *
     * ⚠️ NONE OF THEM IS «موقوف» BARE, AND THAT IS THE CONSTRAINT THAT CHOSE THEM. The SAME ROW
     * carries «الموقف» (`providerOfficesColStanding`), whose SUSPENDED word already IS «موقوف» —
     * about the LICENCE, by an act of the regulator. A bare «موقوف» here would put the same word
     * twice on one row meaning two different things, and the one a reader would act on is the
     * licence. So this column says WHAT is stopped: the office's sign-in.
     *
     * Each word is the meaning `schema.prisma`'s own `OrgStatus` comments give:
     * SUSPENDED «blocks login, data retained», DEACTIVATED «Office has left the platform».
     */
    providerOfficesOrgStatusActive: 'يعمل',
    providerOfficesOrgStatusSuspended: 'الدخول موقوف',
    providerOfficesOrgStatusDeactivated: 'غادر المنصّة',
    providerOfficesColLicence: 'رقم الترخيص',
    providerOfficesColExpiry: 'تاريخ الانتهاء',
    providerOfficesColStanding: 'الموقف',
    providerOfficesColBranches: 'فروع التأمين المرخَّصة',
    providerOfficesColUsers: 'المستخدمون',
    providerOfficesColLastUsed: 'آخر استخدام للمكتب',
    providerOfficesNoLicence: 'لا ترخيص مسجَّل',
    providerOfficesMayNotIssue: 'ممنوعٌ من الإصدار',
    providerOfficesMayNotIssueNote:
      'يوجدُ قرارٌ رقابيٌّ قائمٌ يَمنعُ هذا المكتبَ من إصدارِ أعمالٍ جديدة. تفاصيلُ القرارِ تبقى لدى المكتبِ نفسِه ولا تَظهرُ هنا.',
    providerOfficesNoTermOnRecord:
      'لا مدة ترخيص مسجَّلة — يُمنع العمل الجديد (م. 21/أ/9)',
    providerOfficesLapsed: 'منتهٍ — يُمنع العمل الجديد',
    providerOfficesInGoodStanding: 'ساري',
    providerOfficesBranchesValue: '{total} ({dormant} بلا أي عمل)',
    providerOfficesUsersValue: '{active} نشط من {total}',
    providerOfficesNeverUsed: 'لم يُستخدم بعد',
    providerOfficesColAdministrator: 'المسؤول الأول',
    /*
     * 🔴 THE FULL WALK §A ITEM 10 / DECISION 167/17 — THE PROVIDER SCREEN'S STANDING WORD NOW
     * MATCHES THE LICENCE SCREEN'S, AND THESE THREE ARE THE STATES IT COULD NOT NAME.
     *
     * It printed a four-way branch over the DATE-ONLY lapse and called its negation «ساري». Past
     * expiry that boolean is `!renewalFiledOnTime`, which is `false` for FOUR renewal states —
     * three of them EXPIRED with `mayPractise: false` — so an office that filed on time and then
     * stopped was called «ساري». Measured on the owner's database 2026-11-28: office B reads
     * «قيدَ التجديد» on `/regulatory-compliance` and read «ساري» here.
     *
     * ⛔ NOT ONE NEW WORD. All three are SLICED from the licence screen's own shipping values
     * (`rcStandingRenewalPending`, `rcStandingSuspended`, `rcStandingCancelled`) and pinned
     * byte-for-byte against them by `provider-standing-words.test.ts`. The other three states reuse
     * this screen's existing keys: ACTIVE takes `providerOfficesInGoodStanding` («ساري»), EXPIRED
     * takes `providerOfficesLapsed`, and NO_TERM_ON_RECORD takes `providerOfficesNoTermOnRecord`.
     *
     * ⛔ AND THEY ARE THEIR OWN KEYS RATHER THAN A SECOND RENDER OF THE `rcStanding*` ONES —
     * decision 157 ruling 2. One key serving two screens is one key that cannot move: a reword for
     * the office's own licence screen would silently change a cross-office dashboard nobody was
     * looking at.
     *
     * ⚠️ SUSPENDED AND CANCELLED CANNOT BE REACHED ON THIS SCREEN TODAY and are here anyway.
     * The provider's derivation is given NO ACTS — register entry 97, the owner's 2026-10-21
     * ruling — and only a `RegulatoryAction` produces either status, so `mayNotIssue` is the one
     * bit that reports that half. They exist because the status is a CLOSED SIX-VALUE UNION and a
     * partial map renders a BLANK CELL, which is the defect decision 148 and
     * `declared-vocabulary.test.ts` exist to stop. `provider-standing-words.test.ts` asserts the
     * map is total, and the unreachability is asserted rather than asserted-in-a-comment.
     */
    providerOfficesStandingRenewalPending: 'قيدَ التجديد',
    providerOfficesStandingSuspended: 'موقوف',
    providerOfficesStandingCancelled: 'ملغى',
    providerOfficesHasAdministrator: 'له حساب',
    providerOfficesNoAccountYet: 'لا يوجد حساب — لا يستطيع أحد الدخول',
    providerOfficesInviteOpen: 'دعوة المسؤول الأول',
    providerOfficesInviteCancel: 'إلغاء الدعوة',
    /*
     * 🔴 OWNER DECISION 168 — HER TWO WORDS, verbatim from the ruling: «تعطيل» and «إعادة تفعيل».
     *
     * ⛔ The REASON field reuses `commonReasonLabel` «السبب:» and the submit reuses `commonSave`,
     * so nothing else here is a new word. The heading below is the ONE thing written for this, and
     * it is her two words joined to the object they act on, which is the shape every sibling
     * heading on this screen already has.
     */
    providerOfficesDeactivate: 'تعطيل',
    /*
     * 🔴 WALK FINDING O7 — «ولا رسالة نجاح بعد التعطيل ولا بعد إعادة التفعيل».
     *
     * ⚠️ جملتان لا واحدة: زرٌّ واحد يؤدّي فعلَين متعاكسَين، و«تمّ» بعد أيٍّ منهما جملةٌ لا يستطيع
     * القارئ أن يقابلها بما قصد. ⛔ ولا اسمَ مكتبٍ فيهما: الرسالة تطفو فوق قائمةٍ صفُّ المكتب فيها.
     */
    providerOfficesDeactivatedToast: 'عُطِّل المكتب. لم يعد أحدٌ من موظّفيه يستطيع الدخول.',
    providerOfficesReactivatedToast: 'أُعيد تفعيل المكتب. عاد موظّفوه يستطيعون الدخول.',
    providerOfficesReactivate: 'إعادة تفعيل',
    providerOfficesStandingReasonHint:
      'اكتب لماذا. يُحفظ السبب في السجل مع من نفّذ ومتى، ولا يُحذف.',
    providerOfficesInviteHeading: 'دعوة المسؤول الأول لهذه المنظمة',
    providerOfficesInviteEmailLabel:
      'البريد الإلكتروني للعمل (يصبح هوية الدخول)',
    providerOfficesInviteNameLabel: 'الاسم الكامل كما يظهر على الحساب',
    providerOfficesInviteReasonLabel:
      'سبب منح هذه المنظمة مسؤولاً أول (10 أحرف على الأقل)',
    providerOfficesInviteSubmit: 'إرسال الدعوة',
    providerOfficesInviteSending: 'جارٍ الإرسال…',
    providerOfficesInviteReasonTooShort:
      'السبب يحتاج 10 أحرف على الأقل — يُسجَّل في سجل التدقيق ويجعل هذا الإنشاء قابلاً للمساءلة.',
    providerOfficesInviteNoPasswordNote:
      'لا يُنشئ النظام كلمة مرور ولا يولّدها ولا يحفظها ولا يعرضها على أحد في أي مرحلة. يدخل المسؤول المدعو بطلب إعادة تعيين كلمة المرور على بريده.',
    providerOfficesInviteChannelNote:
      'تُرسل الدعوة من صندوق بريد المزوّد نفسه، لأن المنظمة الجديدة لا تملك صندوقاً ولا تستطيع ربطه قبل أن يدخلها أحد. وإن لم يكن بريد المزوّد مربوطاً فسيُنشأ الحساب ولن تُرسل الدعوة، وسيقول لك النظام ذلك صراحةً. ولا يُستخدم أي عنوان مشترك بديلاً.',
    providerOfficesInviteNotLicensingNote:
      'هذه دعوة أول حساب يفتح المنظمة على المنصّة، وليست استيفاءً لأي شرط ترخيص. الحد الأدنى للكوادر المعتمدة — مدير الأعمال التأمينية والقائم بأعمال الوساطة — شرطٌ من البنك المركزي يُسجَّل على الموظفين، وهو شيء آخر.',
    providerOfficesInviteCompanyLimitNote:
      'تنبيه قبل دعوة شركة تأمين: سيستطيع هذا المسؤول الدخول وقراءة سجل شركته وحده، ولا شيء غير ذلك. لا صندوق طلبات تسعير ولا تسعير ولا إصدار — تلك هي البوابة، وهي مديول منفصل لم يُبنَ بعد. وجود حساب للشركة لا يعني أنها جاهزة للعمل.',
    providerOfficesInviteDone:
      'أُرسلت الدعوة. أُنشئ الحساب {email} بدور {roleName}، ويدخل بطلب إعادة تعيين كلمة المرور.',
    providerOfficesInviteFailed: 'لم تُرسل الدعوة',
    providerOfficesInviteNotSentHeading: 'أُنشئ الحساب ولم تُرسل الدعوة',
    providerOfficesInviteNotSentNoMailbox:
      'أُنشئ الحساب {email} بدور {roleName}، ولم تصل الدعوة إلى صاحبها: المزوّد لم يربط صندوق بريد، فلا يوجد عنوان تُرسل منه الرسالة. لا يستطيع أحد الدخول إلى هذه المنظمة حتى تُرسل الدعوة. اربط بريد المزوّد من الإعدادات ← تكامل البريد، ثم أعد الدعوة — تُصدر رابطاً جديداً ولا تُنشئ حساباً ثانياً.',
    providerOfficesInviteNotSentRejected:
      'أُنشئ الحساب {email} بدور {roleName}، ولم تصل الدعوة: صندوق بريد المزوّد مربوط ولكن المزوّد رفض بيانات الاعتماد. أعد الربط من الإعدادات ← تكامل البريد، ثم أعد الدعوة.',
    providerOfficesInviteNotSentFailed:
      'أُنشئ الحساب {email} بدور {roleName}، ولم تصل الدعوة: فشل الإرسال لدى المزوّد. أعد الدعوة — تُصدر رابطاً جديداً ولا تُنشئ حساباً ثانياً.',
    providerOfficesInviteDevLinkNote:
      'بريد الدعوة غير موصول على هذا الجهاز. هذا الرابط معروضٌ لأن الواجهة البرمجية مُشغَّلة بـ ENABLE_DEV_RESET_TOKEN للتطوير والاختبار فقط، ولا يظهر أبداً في بيئة الإنتاج. وهو رمزٌ لمرّة واحدة ينتهي بعد ساعتين، وليس كلمة مرور — من يفتحه يختار كلمة مروره بنفسه.',
    providerOfficesInviteDevLinkLabel: 'افتح رابط تعيين كلمة المرور',
    providerOfficesLicenceNotApplicable: 'لا ينطبق — ليست مكتب وساطة',
    rcStaffingHeading: 'الحد الأدنى للكوادر المعتمدة',
    rcStaffingRequired: 'العدد المطلوب:',
    rcStaffingCurrent: 'المسجَّل حالياً:',
    rcStaffingMetNote:
      'يستوفي هذا المكتب الحد الأدنى للكوادر المعتمدة لنطاق ترخيصه.',
    rcStaffingShortNote:
      'عدد الأشخاص الحاملين لموافقة سارية من البنك المركزي أقل من العدد الذي يتطلّبه نطاق الترخيص: شخص واحد لنوع تأمين واحد، وشخصان للنوعين. تُسجَّل الموافقة على سجل كل شخص. وإضافة النوع الثاني ستُرفَض حتى يُسجَّل شخصان.',
    rcScopeTypes: 'أنواع التأمين',
    rcScopeBranches: 'فروع التأمين المرخّصة',
    rcScopeNoBranches:
      'لم تُسجّل أي فروع تأمين بعد. لا يُحدّد نوع التأمين إلا من فروعه.',
    rcScopeAddBranch: 'إضافة فرع تأمين',
    /*
     * «فرع التأمين» AND NOT «فرع المكتب» — RATIFIED BY THE OWNER 2026-11-11 (message 35 §1.1).
     *
     * Her first instruction put these two keys in the OFFICE-branch half of the split. The
     * measurement disagreed: both sit on the LICENCE-SCOPE screen, their neighbours are
     * `rcScopeTypes` («أنواع التأمين») and `rcScopeBranches` («الفروع المرخّصة»), and art. 3/a
     * derives the insurance TYPE from the branch — so «فرع المكتب» here would have been worse than
     * the bare word, because it would have named a place with staff in it where the row means a
     * line of business. She read it and agreed.
     *
     * Recorded AT the keys, not only in the report, so the next reader does not "restore" the
     * first instruction. The rule itself — no key ships the bare «الفرع» — is guarded at budget
     * zero in `declared-vocabulary.test.ts`.
     */
    rcScopeBranchLabel: 'فرع التأمين',
    rcLineChoosePlaceholder: 'اختر فرع تأمين…',
    rcScopeRemove: 'إزالة',
    rcScopeColBranch: 'فرع التأمين',
    rcScopeColType: 'النوع',
    rcScopeSoleEstablishmentNote:
      'هذا المكتب مسجّل كمؤسسة فردية (شخص طبيعي)، ويجوز ترخيصه لنوع تأمين واحد فقط (المادة 3/أ). إضافة فرع تأمين من النوع الآخر سيُرفض.',
    rcScopeOneTypeBasisNote:
      'وتُطبَّق قاعدةُ النوع الواحد على كلِّ مكتب وساطة، مباشرةً كان أو إعادةَ تأمين، لأنّ هذا النظام لا يحمل نصّاً تنظيميّاً منفصلاً لوساطة إعادة التأمين — فإن كان هذا المكتب وسيطَ إعادة تأمين فهذا هو سندُ تطبيق المادة 3/أ عليه، ومسألةُ شمولها لوسيط إعادة التأمين غيرُ محسومةٍ هنا.',
    rcCapitalHeading: 'رأس المال (المادة 4/أ)',
    rcCapitalCountingUnitUnverified:
      'وحدةُ عدِّ فروع التأمين التي تُحدَّد بها شريحةُ المادة 4/أ قيدُ التحقّق مع البنك المركزي. يُحسَب الرقم أدناه بعدِّ فروع كتالوجنا البالغة 32 فرعاً، وقد يكون التصنيفُ الرقابيُّ المعتمَد أقصرَ من ذلك — فيتغيّر العدد وتتغيّر معه الشريحة. الرقمُ للاطّلاع ولا يُعتمَد عليه التزاماً مالياً حتى يصل التصنيفُ الرسمي.',
    rcCapitalRequired: 'رأس المال المطلوب',
    rcCapitalPaidUp: 'رأس المال المدفوع',
    rcCapitalUnrecordedWarning:
      'لم يُسجّل رأس مال لهذا المكتب، لذلك لا يمكن التحقّق من متطلّب المادة 4/أ. هذه ملاحظة للتحقّق ولا تمنع أي إجراء.',
    rcCapitalShortfallWarning:
      'رأس المال المدفوع أقل من متطلّب المادة 4/أ لعدد فروع التأمين المرخّصة. هذه ملاحظة للتحقّق ولا تمنع أي إجراء — المرجع هو وثائق تسجيل المكتب.',
    rcCapitalMeets: 'رأس المال المدفوع يستوفي متطلّب المادة 4/أ لهذا النطاق.',
    rcRenewalDueBy: 'آخر موعد لتقديم طلب التجديد',
    rcExpiryNotEndOfYearWarning:
      'تاريخ الانتهاء المُدخل ليس 31 كانون الأول/ديسمبر. مدة الترخيص تنتهي في 31 كانون الأول (المادة 10/ب) — تحقّق من التاريخ كما هو مطبوع على الشهادة. لم يُرفض الإدخال.',
    rcExpiryNotThreeYearTermWarning:
      'تاريخ الانتهاء المُدخل لا يطابق مدة الثلاث سنوات التي تقتضيها المادة 10/ب: المدة ثلاث سنوات ميلادية تنتهي في 31 كانون الأول، ويُعتبر جزء السنة الميلادية لهذه الغاية سنة — فسنة الإصدار تُحتسب سنة كاملة. تحقّق من التاريخ كما هو مطبوع على الشهادة. لم يُرفض الإدخال.',
    rcValidPendingRenewalDecision:
      'انتهى تاريخ هذه المدة المطبوع، ويُعامَل الترخيص على أنه ما زال ساريًا لأن طلب التجديد قُدّم في موعده بإثباته وسُجِّل الإقرار، إلى حين صدور قرار البنك المركزي. هذا قرار داخلي للمكتب ولا يستند إلى نص في تعليمات رقم (9) لسنة 2026.',
    rcRenewalFiledLate:
      'قُدّم طلب التجديد بعد الموعد المحدّد (المادة 11) — لن يستمر سريان الترخيص بعد تاريخ الانتهاء.',
    rcExpectedThreeYearExpiry: 'نهاية مدة الثلاث سنوات المتوقّعة',
    rcColRenewalFiled: 'تاريخ تقديم طلب التجديد',
    rcNotFiled: 'لم يُقدَّم',
    rcCurrentTerm: 'المدة الحالية',
    rcRecordRenewalButton: 'تسجيل تقديم طلب التجديد',
    rcRenewalAlreadyFiled:
      'سُجِّل طلب التجديد لهذه المدة، ولا يمكن تغيير تاريخه.',
    rcRenewButton: 'تجديد الترخيص',
    rcCreateButton: 'إنشاء ترخيص',
    rcAddObligationButton: 'إضافة التزام',
    rcSavingButton: 'جارٍ الحفظ…',
    rcLoading: 'جارٍ التحميل…',
    rcLicenseLoadError: 'تعذّر تحميل ترخيص الوسيط — حاول مرة أخرى.',
    rcCalendarLoadError: 'تعذّر تحميل تقويم الالتزامات — حاول مرة أخرى.',
    rcStandingHeading: 'حالةُ الترخيص',
    /*
     * THE SIX DERIVED STANDINGS. ⛔ OWNER DECISION 128 — «ساري» AND «حكماً» NEVER DESCRIBE AN
     * OFFICE PAST ITS PRINTED EXPIRY, however good its renewal filing is.
     *
     * `docs/decision-128-renewal-under-study-proof-opens-not-date.md` (10 November 2026): an office
     * whose licence term has ended, whose renewal was filed on time and whose proof of filing is
     * attached goes on issuing — and the word for that state is the one already here,
     * `rcStandingRenewalPending` («قيدَ التجديد»). Its licence has EXPIRED; what continues is
     * permission to work while the regulator decides.
     *
     * So `rcStandingActive` («ساري») belongs to a term INSIDE its printed dates and to nothing
     * else. A screen that reached for it to describe the under-study state would be telling an
     * office — and an inspector — that a licence is current when the instrument says it ran out.
     * The decision says so in terms, and the map in `regulatory-compliance/page.tsx` is what keeps
     * the two apart: `ACTIVE` → this key, `RENEWAL_PENDING` → the other.
     */
    rcStandingNoTerm: 'لا توجدُ مدّةُ ترخيصٍ مسجّلة',
    rcStandingActive: 'ساري',
    rcStandingRenewalPending: 'قيدَ التجديد',
    /*
     * 🔴 OWNER DECISION 133's «القرار ١٢٨» TABLE — SEVEN STRINGS, SLICED AND NEVER RETYPED.
     *
     * Six of the seven are below; the seventh is «قيدَ التجديد» directly above, which was
     * already shipping when she ratified the table and is marked «شغّالة أصلاً» on her own row.
     * `license-renewal.strings.test.ts` re-slices all of them from her table and compares byte
     * for byte, so one word changed here fails by name.
     *
     * ⚠️ THE STAMP'S CELL CARRIES THREE «…» SPANS AND THE STAMP IS THE FIRST. The other two are
     * the words she FORBIDS on this state — «ساري» and «حكماً» — so a slice taking the last span
     * would put a forbidden word on the record as its stamp, and would still pass against a
     * dictionary that had made the same mistake. The test asserts all three by position.
     */
    rcRenewalStamp: 'صدرت والتجديد قيد الدراسة',
    rcRenewalProofLabel: 'إثبات تقديم طلب التجديد',
    rcRenewalRequestedAtLabel: 'تاريخ تقديم الطلب',
    rcRenewalReferenceLabel: 'رقم الوارد أو الرقم المرجعي',
    rcRenewalDeclarationSentence:
      'أُقرّ بأنه لم يصل المكتبَ من البنك المركزي رفضٌ لطلب التجديد ولا إشعارُ نقص.',
    /*
     * 🔴 OWNER DECISION 153 §٢ ROW ٣ — ITS OWN KEY, AND THAT IS THE WHOLE POINT.
     *
     * This screen rendered `rcRecordRenewalButton` on TWO controls: the one that FILES the
     * renewal application and the one that records the standing DECLARATION. Two acts, one
     * name — «تسجيل تقديم طلب التجديد» — and declaring that no refusal and no deficiency
     * notice has arrived is not filing an application. Her second walk read it (§T1).
     *
     * ⛔ SLICED from `docs/decision-153-answer-sheet-3.md`, never retyped, and re-sliced at
     * test time by `decision-153.strings.test.ts`. ⛔ And the filing control keeps its label:
     * one key serving a filing button and a declaration button is one key that cannot move,
     * which is what `oppListRefusalAct` already taught this dictionary.
     */
    rcRecordDeclarationButton: 'تسجيل الإقرار',
    /*
     * OWNER DECISION 128's two new `RegulatoryActionKind` members. They are NOT suspensions:
     * each ends the renewal-under-study state and does nothing else, which is why
     * `deriveLicenseStanding` reads them in one place and `foldActs` skips them by name.
     */
    rcActKindDeficiencyNotice: 'إشعار نقص',
    rcActKindRenewalRefusal: 'رفض تجديد',
    /*
     * 🔴 OWNER DECISION 136(ب) — the sentence shown when issuance is refused because nobody has
     * declared yet. Two of its three parts already ship («قيدَ التجديد» above, and «راجع مسؤول
     * النظام في مكتبك.» at `operations.ts:440`); «ولم يُسجَّل الإقرار بعد» is new and HERS.
     *
     * ⛔ It does NOT say the licence has expired. The office genuinely may not issue — but what
     * is missing is one act by their own administrator, and a sentence that read as «your licence
     * is gone» would send an employee to the Central Bank instead of down the corridor.
     */
    rcRenewalAwaitingDeclaration:
      'الترخيص قيدَ التجديد، ولم يُسجَّل الإقرار بعد. راجع مسؤول النظام في مكتبك.',
    /*
     * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 26 (decision 159): «حالتا الترخيص «بلا إثبات»
     * و«انتهت بفعل» بلا جملة تقول للموظف ماذا يفعل».
     *
     * MEASURED: `/regulatory-compliance` special-cases `AWAITING_DECLARATION` and NOTHING ELSE, so
     * two of the three barred states reached the screen with the standing shown and no sentence —
     * the reader is told they may not practise and not what to do about it.
     *
     * ⛔ SPLIT BY WHAT THE READER MUST DO, NOT PARAMETRISED ON THE STATE. Message 67-B §3's own
     * lesson: `domainRefusalParams` passes params through untouched, so a sentence built around a
     * state token renders the token. These are two sentences because they ask for two different
     * things — one is a document the office already owes, the other is a decision no screen in
     * this product can undo.
     *
     * ⚠️ AND `ENDED_BY_ACT` CARRIES A `kind` (DEFICIENCY_NOTICE | RENEWAL_REFUSAL) AND STILL GETS
     * ONE SENTENCE. What the reader must DO is identical either way, and the kind is already named
     * in its own column by `rcActKind*` — a second telling would be decision 153 ruling 1's
     * said-twice defect.
     *
     * ⚠️ AND THE KEY IS NOT CALLED `…EndedByAct`, WHICH IS A RECORDED TRAP RATHER THAN
     * taste: `test/screen-copy.test.ts` reads a key ENDING IN `Act` as a permission-refusal
     * ACT PHRASE — a fragment that must go through `permissionRefusal()` — and refuses it as
     * rendered directly. It refused this one by name on the first run. `…ByRegulator` says
     * the same thing and names WHO ended it, which the sentence is about.
     *
     * Both are the engineer's, registered in `docs/arabic-written-by-engineer.md` §٧.
     */
    rcRenewalNoProof:
      'قُدّم طلب التجديد في موعده، ولم تُرفَق شهادة الترخيص الجديدة. والمنع قائم حتى تُدوَّن مدّة الترخيص الجديدة مع شهادتها.',
    rcRenewalEndedByRegulator:
      'انتهى الترخيص بقرارٍ من الجهة الرقابية، ولا يرفعه شيءٌ في هذا النظام. وإذا صدر ترخيصٌ جديد فدوِّن مدّته مع شهادتها.',
    rcStandingExpired: 'منتهي',
    rcStandingSuspended: 'موقوف',
    rcStandingCancelled: 'ملغى',
    /*
     * 🔴 OWNER DECISION 159 RULING 3 — WHO DECLARED, AND WHEN, UNDER THE STANDING.
     *
     * «موافقة على الجملة الشغّالة» — her ruling approves the sentence ALREADY SHIPPING,
     * `dpoAssignAcknowledgedOn`, and this value is SLICED from it byte for byte by
     * `license-renewal.strings.test.ts`.
     *
     * ⛔ ITS OWN KEY, NOT A SECOND RENDER OF THAT ONE (decision 157 ruling 2). The DPO
     * assignment card and the licence standing are two screens; a later reword of one would
     * otherwise move the other, on a screen nobody was looking at.
     *
     * The NAME is `actorNameShown` — the name as it stood on the day of the declaration,
     * never the account's name today (decision 159 §٣).
     */
    rcRenewalDeclaredBy: 'أقرّ به {who} في {when}',
    rcStandingDerived:
      'هذه الحالةُ مُستنبَطةٌ من مدَدِ الترخيصِ المسجّلةِ ومن قراراتِ الجهةِ الرقابيةِ المدوَّنة. وهي نفسُ الحالةِ التي يَمنعُ النظامُ على أساسِها الأعمالَ الجديدة.',
    rcStandingMayNotPractise:
      'لا يجوزُ للمكتبِ مباشرةُ أعمالٍ جديدةٍ في هذه الحالة: إصدارُ وثيقةٍ جديدةٍ، أو تجديدُها، أو طلبُ عروضٍ من الشركات، أو إصدارُ توصيةٍ للعميل، أو ملحقٌ يزيدُ التغطية، أو إصدارُ شهادةِ تأمين. أمّا التحصيلُ والتوريدُ والمطالباتُ والإلغاءُ والتقاريرُ وأعمالُ الامتثالِ فتستمرُّ.',
    rcStandingDecisionRef: 'رقمُ قرارِ الجهةِ الرقابية',
    rcStandingDeemedCancelled:
      'عُدَّ الترخيصُ ملغىً بحكمِ المادة 14/ج: مضى على الإيقافِ بناءً على طلبِ الوسيطِ أكثرُ من سنتين. لم يَصدُر بذلك قرارٌ من الجهةِ الرقابية، وهذا ما استنبطَه النظامُ من التواريخِ المسجّلة.',
    rcActionsHeading: 'قراراتُ الجهةِ الرقابيةِ المدوَّنة',
    /*
     * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 8: «وعنوان يفصل قسمَي شاشة الترخيص».
     *
     * MEASURED: under the one `rcLicenseHeading` h2, `rcActionsHeading` names the REGULATOR's
     * recorded decisions — and the renewal-FILING form sits directly beneath it with no heading of
     * its own. Two different subjects under one heading: what the Central Bank decided about this
     * office, and what the office itself filed. A reader scrolling cannot tell where one ends.
     *
     * ⛔ NOT A NEW WORD, AND THE EXACT RELATIONSHIP IS STATED RATHER THAN CLAIMED LOOSELY.
     * The phrase is her own shipped `rcRecordRenewalButton` («تسجيل تقديم طلب التجديد») with its
     * leading verbal noun dropped — so the section and the control that acts on it cannot drift
     * into two names for one thing. ⛔ It is NOT composed from two strings, which decision 125
     * forbids; it is one run out of one string.
     *
     * ⚠️ IT IS NOT A BYTE-LEVEL SUBSTRING, AND SAYING SO WOULD HAVE BEEN FALSE. This heading
     * carries the diacritics its sibling `rcActionsHeading` carries and her button does not, so
     * the containment holds only once diacritics are removed from both. That is a PRESENTATION
     * convention rather than a different word — and `closure-b-item-8.strings.test.ts` checks the
     * relationship in exactly those terms, so the claim is verified rather than asserted.
     *
     * ⚠️ AND THE DECLARATION BLOCK ABOVE IS DELIBERATELY LEFT UNHEADED. Decision 163 put that one
     * FIRST in its region precisely so the presenter's single act is not «مدفون بين خانات تدوين
     * القرار», and it already carries its own sentence; a heading over it would be a change she did
     * not ask for in a place she has ruled on. Her item names ONE heading.
     */
    rcRenewalFilingHeading: 'تقديمُ طلبِ التجديد',
    rcActionKind: 'نوعُ القرار',
    rcActionKindSuspension: 'إيقاف',
    rcActionKindCancellation: 'إلغاء',
    rcActionKindReinstatement: 'إعادةُ تفعيل',
    rcActionBasis: 'سندُ القرار',
    rcActionBasisBrokerRequest: 'بناءً على طلبِ المكتب',
    rcActionBasisSanction: 'عقوبةٌ مفروضة',
    rcActionEffectiveFrom: 'تاريخُ نفاذِ القرار',
    rcActionDecisionRef: 'رقمُ القرار',
    rcActionSuspendedUntil: 'ينتهي الإيقافُ في (إن كان محدَّدًا)',
    rcRecordActionButton: 'تدوينُ القرار',
    rcActionReplacesMarker:
      'هنا يُدوَّنُ القرارُ كما وردَ في الكتاب: نوعُه وسندُه وتاريخُ نفاذِه ورقمُه.',
    rcNoticeHeading: 'تنبيهُ تجديدِ الترخيص',
    rcNoticeFirst:
      'بقي على انتهاءِ مدّةِ الترخيصِ خمسةٌ وأربعون يومًا، وهو الموعدُ الذي يَجبُ أن يُقدَّمَ فيه طلبُ التجديد (المادة 11).',
    rcNoticeSecond: 'بقي على انتهاءِ مدّةِ الترخيصِ ثلاثون يومًا.',
    rcNoticeContinuing:
      'مدّةُ الترخيصِ على وشكِ الانتهاء، وسيَظهرُ هذا التنبيهُ في كلِّ مرّةٍ حتى يَمضيَ التاريخ.',
    rcNoticeExpired: 'مضى تاريخُ انتهاءِ مدّةِ الترخيص.',
    rcNoticeDays: 'الأيّامُ المتبقّية',
    rcNoticeDaysSince: 'الأيّامُ المنقضيةُ على الانتهاء',
    rcNoticeApplicationDueBy: 'آخرُ موعدٍ لتقديمِ طلبِ التجديد (المادة 11)',
    rcNoticeFiled:
      'طلبُ التجديدِ مدوَّنٌ لدينا. وهذا لا يَرفعُ المنعَ ولا يُوقِفُ التنبيه: تقديمُ الطلبِ ليس قرارًا، والذي يَرفعُ المنعَ هو تسجيلُ الإقرار، أو تدوينُ مدّةِ الترخيصِ الجديدةِ مع شهادتِها.',
    rcNoticeNotFiled: 'لا يوجدُ طلبُ تجديدٍ مدوَّنٌ لدينا.',
    rcNoticeNoSource:
      'موعدُ الخمسةِ والأربعين يومًا مأخوذٌ من المادة 11. أمّا موعدُ الثلاثين يومًا فهو تنبيهٌ داخليٌّ إضافيٌّ لا يَستندُ إلى نصٍّ.',
    rcActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    rcRefusalAct: 'عرض شاشة الالتزام التنظيمي',
    rcCalendarRefusalAct: 'عرض تقويم الالتزام',
    rcDueDate: 'تاريخ الاستحقاق',
    rcOwnerUserId: 'معرّف المستخدم المالك',
    rcExpiresAt: 'تاريخ الانتهاء',
    rcIssuedAt: 'تاريخ الإصدار',
    rcScopeOfAuth: 'نطاق التفويض',
    rcLicenseNumber: 'رقم الترخيص',
    rcEvidenceRefAria: 'مرجع الإثبات لـ {name}',

    // ---- Operational & PI risk (#53-54) ------------------------------------
    opHeading: 'المخاطر التشغيلية ومخاطر المسؤولية المهنية',
    opIntro:
      'سجل مخاطر عام يغطي التعرّضات التشغيلية والسيبرانية والمالية والالتزامية والسمعية، إضافة إلى وثيقة المسؤولية المهنية الخاصة بالوسيط وأحداث المخاطر المتتبَّعة عليها — فالوسيط الذي لا يملك تغطية مسؤولية مهنية سارية يكون في حد ذاته مخالفاً لشروط الترخيص.',
    opRegisterHeading: 'سجل المخاطر',
    opRiskTypeLabel: 'نوع الخطر',
    opRiskDescriptionLabel: 'وصف الخطر',
    opPiExpiresFieldLabel: 'تاريخ انتهاء المسؤولية المهنية',
    opColType: 'النوع',
    opColMitigation: 'إجراء التخفيف',
    opColStatus: 'الحالة',
    opColAction: 'الإجراء',
    opMitigationActionLabel: 'إجراء التخفيف',
    opSaveMitigationButton: 'حفظ إجراء التخفيف',
    /* ⚠️ The row's own control, and it names its act (195/2): «إجراء» alone would not say which,
       on a screen that also logs a risk and a PI event. */
    opOpenMitigationButton: 'تسجيل إجراء التخفيف',
    /* 🔴 NAMES THE OBJECT, because `opCloseButton` read «إغلاق» — the same word that closes the
       side panel on this very screen, and `operational-pi-risk.spec.ts` carried a comment scoping
       around the collision rather than the product removing it. */
    opCloseRiskButton: 'إغلاق هذا الخطر',
    /* Shown above the box when the register holds no mitigation for this risk yet. ⛔ Not an empty
       paragraph and not a dash: the panel is asked to state what is recorded, and «nothing yet» is
       a different answer from a blank line. */
    opNoMitigationYet: 'لم يُسجَّل إجراءُ تخفيفٍ لهذا الخطر بعد.',
    opCloseButton: 'إغلاق',
    opPiHeading: 'وثيقة المسؤولية المهنية',
    opPiInsurerLabel: 'اسم شركة تأمين المسؤولية المهنية',
    opColInsurer: 'شركة التأمين',
    opPiCoverageLimitLabel: 'حد التغطية (دينار أردني)',
    opColCoverageLimit: 'حد التغطية',
    /* MODULE 5 PART 2 — the deductible of the office's own professional-indemnity policy.
       «مبلغ التحمّل» is the owner's word (module 5 paper); the hint and the empty-cell word are
       engineer-written and registered (§٥٤). ⛔ No minimum is stated because none is imposed. */
    opPiDeductibleLabel: 'مبلغ التحمّل (دينار أردني)',
    opPiDeductibleHint: 'اختياري. لا حدَّ أدنى له.',
    opColDeductible: 'مبلغ التحمّل',
    opPiDeductibleNone: 'لم يُسجَّل',
    opExpires: 'ينتهي في',
    opClaimsHistoryLabel: 'ملخّص سجل المطالبات',
    opColClaimsHistory: 'سجل المطالبات',
    opSaveButton: 'حفظ',
    opEventsHeading: 'أحداث مخاطر المسؤولية المهنية',
    opEventPolicyIdLabel:
      'معرّف وثيقة المسؤولية المهنية (اختياري — الافتراضي هو الحالية)',
    opEventDescriptionLabel: 'وصف حدث مخاطر المسؤولية المهنية',
    opColSource: 'المصدر',
    // «يدوي» from `integrationMethodManual`, sliced not typed.
    opSourceManual: 'يدوي',
    opSourcePolicyCheckingDiscrepancy: 'اختلاف في تدقيق الوثيقة',
    opLogRiskButton: 'تسجيل خطر',
    opLogPiButton: 'تسجيل وثيقة مسؤولية مهنية',
    opLogEventButton: 'تسجيل حدث مخاطر',
    opSavingButton: 'جارٍ الحفظ…',
    opLoading: 'جارٍ التحميل…',
    opNoRisks: 'لا توجد مخاطر مسجّلة في السجل بعد.',
    opNoPiPolicy: 'لم تُسجَّل وثيقة مسؤولية مهنية بعد.',
    opNoEvents: 'لا توجد أحداث مخاطر مسجّلة بعد.',
    opRegisterLoadError: 'تعذّر تحميل سجل المخاطر — حاول مرة أخرى.',
    opPiLoadError: 'تعذّر تحميل سجل وثيقة المسؤولية المهنية — حاول مرة أخرى.',
    opEventsLoadError:
      'تعذّر تحميل أحداث مخاطر المسؤولية المهنية — حاول مرة أخرى.',
    opActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    opRefusalAct: 'عرض سجل المخاطر',
    opPiRefusalAct: 'عرض وثيقة المسؤولية المهنية',
    opMitigationRowAria: 'إجراء التخفيف',
    opClaimsHistoryRowAria: 'سجل المطالبات',
    opEventMitigationAria: 'إجراء التخفيف للحادث',

    // ---- Incident management (#55) -----------------------------------------
    incHeading: 'إدارة الحوادث',
    /*
     * 🔴 ONE SENTENCE — OWNER DECISION 199 RULING 2, ITEM 14: «the intro is five lines of arrows;
     * one sentence, the chain is already drawn below».
     *
     * It was the seven stages written out with arrows plus two parentheticals — five lines of
     * screen above a `Stepper` that DRAWS those same seven stages. Two copies in one viewport
     * (decision 153 ruling 1), and the copy nobody can scan.
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 191 and registered. ⛔ Nothing is lost that the
     * screen does not already show: the chain is the strip, the four-hour containment target is
     * the row's own limit bar, and the classification's dual approval is stated where that act is
     * performed. ⛔ And the vocabulary is the product's own — «الحوادث» is this screen's heading
     * and «الإغلاق» its last stage.
     */
    incIntro:
      'سجل حوادث أمن المعلومات وحماية البيانات. كل حادثة تُتابَع عبر المراحل أدناه حتى الإغلاق.',
    incTitleLabel: 'عنوان الحادث',
    incDescriptionLabel: 'وصف الحادث',
    incColTitle: 'العنوان',
    incColSeverity: 'درجة الخطورة',
    incColStatus: 'الحالة',
    incColClassification: 'التصنيف',
    incColAction: 'الإجراء',
    /*
     * OWNER DECISION 56 — the two incident acts collect what they claim.
     *
     * EVERY ARABIC STRING BELOW IS A CONTIGUOUS SLICE of the owner's own approved
     * documents, verified by substring check rather than by eye:
     *
     *   PRIV-FRM-06 § III  «وصف أي إجراء احتواء فوري (كعزل نظام أو تعطيل حساب)»
     *   PRIV-FRM-06 § II   «الأنظمة / البيانات المتأثرة (وتصنيفها إن عُرف)»
     *                      «عدد أصحاب البيانات المتأثرين تقريباً (إن أمكن تقديره)»
     *   PRIV-FRM-06        «ثالثاً: …» · «رابعاً: التقييم الأولي» (the headings)
     *   PRIV-SOP-09 step 4 «… الحادث يمس بيانات شخصية، وتحديد فئات البيانات …»
     *
     * So nothing here is composed and decision 94 is not engaged. THE HINTS ARE HER
     * OWN EXAMPLES: `incContainDescHint` is the parenthetical from her form, which is
     * why this screen needs no invented placeholder.
     */
    incContainmentLogHeading: 'الإجراءات الفورية المتخذة',
    incContainDescLabel: 'وصف أي إجراء احتواء فوري',
    incContainDescHint: 'كعزل نظام أو تعطيل حساب',
    incImpactAssessmentHeading: 'التقييم الأولي',
    incTouchesPersonalDataLabel: 'الحادث يمس بيانات شخصية',
    incDataCategoriesLabel: 'فئات البيانات',
    incDataCategoriesHint: 'وتصنيفها إن عُرف',
    incSubjectsEstimateLabel: 'عدد أصحاب البيانات المتأثرين تقريباً',
    incSubjectsEstimateHint: 'إن أمكن تقديره',
    incContainButton: 'احتواء',
    incAssessButton: 'تقييم الأثر',
    incClassifyMaterialButton: 'تصنيف كمادي',
    incClassifyNonMaterialButton: 'تصنيف كغير مادي',
    incCoSignButton: 'توقيع مشترك (الإدارة العليا)',
    incNotifySeniorButton: 'إبلاغ الإدارة العليا',
    incNotifyRegulatorsButton: 'إبلاغ الجهات الرقابية',
    incNotifySubjectsButton: 'إبلاغ أصحاب البيانات المتأثرين',
    incRecoverButton: 'تسجيل التعافي',
    incCloseButton: 'إغلاق',
    incReportButton: 'الإبلاغ عن حادث',
    incSavingButton: 'جارٍ الحفظ…',
    incLoading: 'جارٍ التحميل…',
    incNone: 'لا توجد حوادث مسجّلة بعد.',
    incLoadError: 'تعذّر تحميل الحوادث — حاول مرة أخرى.',
    incActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    incRefusalAct: 'عرض الحوادث',
    incStatusReported: 'مُبلَّغ عنه',
    incStatusContained: 'جرى احتواؤه',
    incStatusImpactAssessed: 'جرى تقييم أثره',
    incStatusClassified: 'مُصنَّف',
    incStatusNotified: 'جرى الإبلاغ',
    incStatusRecovered: 'جرى التعافي',
    incStatusClosed: 'مغلق',
    incClassMaterial: 'مادي',
    incClassNonMaterial: 'غير مادي',
    incClassNotYetClassified: 'لم يُصنَّف بعد',
    incRoleDpo: 'مسؤول حماية البيانات',
    incRoleExec: 'الإدارة التنفيذية',
    /* 🔴 CLOSURE B ITEM 6 — THE THREE REGULATOR NAMES, RATIFIED IN DECISION 144 §٦ AND
       SLICED FROM IT at test time by `decision-144-regulators.strings.test.ts`.

       ⚠️ HER PAPER NAMES WHERE EACH COMES FROM, and two of the three are not from a page
       image in her folders: `CBJ` is sliced from what already ships here (`cbjApprovalHeading`
       carries it), while `NCSC` and the Council are from their own official sites —
       «والاسمان الأخيران من موقعين رسميين، لا من صورة صفحة في مجلدات الإدارة. صادقت عليهما
       الإدارة وهي تعلم ذلك.» ⛔ So they are HERS and are not in the engineer register. */
    incRegulatorCbj: 'البنك المركزي الأردني',
    incRegulatorNcsc: 'المركز الوطني للأمن السيبراني',
    incRegulatorDataProtectionCouncil: 'مجلس حماية البيانات الشخصية',
    incRootCauseAria: 'تحليل السبب الجذري',

    // ---- Internal controls (#56) --------------------------------------------
    icHeading: 'الضوابط الداخلية — تدقيق الموافقة الذاتية',
    icIntro:
      'كل ثنائية «منفّذ/مدقّق» في المخطّط، تُفحص مباشرةً بحثاً عن صف يكون فيه المنفّذ والمدقّق الشخص نفسه. وكل ثنائية مسنودة أصلاً بقيد في قاعدة البيانات يُفترض أن يجعل ذلك مستحيلاً — فالنتيجة النظيفة هي المتوقّع لا المفاجئ. ويُنفَّذ هذا الفحص تلقائياً كل ليلة أيضاً.',
    icViolationsHeading: 'مخالفات الموافقة الذاتية المكتشفة',
    /*
     * OWNER DECISION 54 — HERS VERBATIM, and the reasoning is part of the decision.
     *
     * `truncated` IS LOAD-BEARING. Reaching `INTERNAL_CONTROLS_SCAN_LIMIT` means that
     * pair's result is INCOMPLETE — there may be violations past the limit — so a row
     * reading *no violations* under a truncated scan is NOT clean. A reader who does not
     * read English was reading `(truncated)` as clean, which is the worst available
     * outcome for a self-approval report. The Arabic says WHY and HOW MANY, which the
     * English never did.
     *
     * THE 20000 IS TIED TO THE CONSTANT BY AN ASSERTION, NOT INTERPOLATED, and
     * `screen-copy.test.ts` fails by name if the constant moves away from the string.
     *
     * 🔴 CORRECTED 2026-11-19 — OWNER DECISION 146 RULING 1-أ. This note used to give a
     * SECOND reason for the assertion: that interpolating would render through
     * `formatNumber`, which keeps digits WESTERN, and so would silently overrule the
     * owner's own «٢٠٠٠٠» — Arabic-Indic numerals in prose being this dictionary's
     * established convention (measured then at 210 characters across 14 files).
     * **She reversed that convention**: «كل رقم مكتوب في نصوص النظام غربي», and annex §٣
     * names this very key as row 13 of the fifty-three. The digits above are Western now.
     *
     * ⟶ The first reason stands on its own and is why the assertion is kept.
     */
    icTruncatedNote: '(نتيجة غير مكتملة — فُحِص أول 20000 سجل)',
    /* `dormant` carries BOTH halves on purpose — watched, AND not yet written to.
     * «غير مستعمل» alone would leave the reader asking why the pair is listed at
     * all, which is the question the flag exists to answer. */
    icDormantNote: '(مُراقَب ولم يُستعمَل بعد)',
    icColEntity: 'الكيان',
    icColPair: 'الثنائية',
    /*
     * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 17: «شاشة الضوابط الداخلية بأسماء مفهومة».
     *
     * Seventeen pair labels. The «الثنائية» column printed the DATABASE COLUMN PAIR
     * (`createdByUserId / approvedByUserId`) at a compliance officer and an external auditor, and
     * `pairLabel`'s own interface comment says it exists to DISAMBIGUATE a second pair on one
     * entity rather than to be read.
     *
     * Each label names what the TWO PEOPLE DID, maker then checker, in the order the two columns
     * beside it are already in. All seventeen are the engineer's, registered with their reasons.
     *
     * ⚠️ The two `NeedsAssessment` rows MUST differ and do: «راجعه» against «اعتمده». They share
     * a maker and the registry forbids treating them as interchangeable.
     */
    icPairKycRecord: 'من أنشأ الملف / من اعتمده',
    icPairPolicyChecking: 'من أبرم الوثيقة / من دقّقها',
    /*
     * 🔴 OWNER DECISION 214, ANSWER 19 — `PolicyChecking`'s SECOND control.
     *
     * The pair above compares the PLACER with the checker; this one compares the ISSUER
     * with the checker, and `/internal-controls` printed its field names —
     * «issuedByUserId (Policy) / checkedByUserId» — to an Arabic officer. ⛔ One word from
     * the sentence above, and that one word was hers to write.
     */
    icPairPolicyCheckingIssuer: 'من أصدر الوثيقة / من دقّقها',
    icPairRefund: 'من طلب الاسترداد / من اعتمده',
    icPairDisposalBatch: 'من رشّح للإتلاف / من اعتمده من حماية البيانات',
    icPairRetentionScheduleItem:
      'من ضبط مدّة الاحتفاظ / من أكّدها من المستشار القانوني',
    icPairDataSharingApproval: 'من طلب المشاركة / من اعتمدها',
    icPairDataProcessingAgreement:
      'من قيّم المعالج / من اعتمده من حماية البيانات',
    icPairSettlement: 'من اعتمد التسوية / من اعتمدها ثانياً',
    icPairCommissionLedgerEntry: 'من طلب تجاوز العمولة / من اعتمد التجاوز',
    icPairRecommendation: 'من صاغ التوصية / من اعتمدها',
    icPairAccessRecertificationItem: 'صاحب الوصول المُراجَع / من راجعه',
    icPairNeedsAssessmentReview: 'من أعدّ التقييم / من راجعه',
    icPairNeedsAssessmentApproval: 'من أعدّ التقييم / من اعتمده',
    /*
     * ✍️ THE ENGINEER'S, closure B item 17's eighteenth phrase (decision 191 · decision 180
     * ruling 1's register). Registered in `docs/arabic-written-by-engineer.md`.
     *
     * ⚠️ IT NAMES BOTH HALVES AS THE OTHER SEVENTEEN DO — «من <الأول> / من <الثاني>» — and both
     * halves here are the MANAGER's, which is the fact the row exists to show. ⛔ Not «من اعتمد
     * مراجعته»: that is the owner's TABLE QUALIFIER on `/settings/roles`, a different column on
     * a different screen, and reusing it here would make one phrase answer two questions.
     */
    icPairNeedsAssessmentReviewApproval: 'من راجع التقييم / من اعتمده',
    icPairComplaint: 'من حلّ الشكوى / من اعتمد إغلاقها',
    icPairDataSubjectRequest: 'من نفّذ الطلب / من أغلقه',
    icPairIncidentReport:
      'من صنّف الحادث من حماية البيانات / من وقّع معه من الإدارة العليا',
    icPairScreeningMatch:
      'من اقترح اعتماد المطابقة الخاطئة / من اعتمد الاقتراح',
    icColRecord: 'السجل',
    icColUser: 'المستخدم',
    icByPair: 'حسب الثنائية',
    icColRowsChecked: 'الصفوف المفحوصة',
    icColViolations: 'المخالفات',
    icColDbCheck: 'قيد قاعدة البيانات',
    icNoWriter: 'لا توجد شيفرة تطبيق تكتب في هذا النموذج بعد.',
    icNone: 'لم يُجرَ أي تدقيق بعد — شغّله لفحص كل ثنائية.',
    // Zero violations is the EXPECTED result, not an absence of data: every
    // pair is backed by a DB constraint. The copy has to read as a pass.
    icClean:
      'لم يُعثر على أي مخالفة موافقة ذاتية. جميع الثنائيات المفحوصة سليمة.',
    /*
     * OWNER DECISION 197 RULING 1 / MESSAGE 71 ITEM 5 -- /internal-controls IS A LIST OF CONTROLS
     * WITH A STATE, AND THESE ARE THE WORDS THAT MAKES POSSIBLE.
     *
     * Her note on this screen is «مش مفهومة هاي الصفحة بدها تصميم جديد كامل», and what it showed
     * was THREE tables a reader had to join mentally: the declared acts, a list of violations, and
     * a by-pair breakdown. The violations live INSIDE the control they are violations OF now, and
     * each control carries a STATE -- so «is this control holding?» is answered on the row rather
     * than by cross-referencing two tables.
     *
     * ⛔ `icClean` IS NOT REUSED FOR `icStateHolding`: that one is a SENTENCE about the whole scan
     * («لم يُعثر على أي مخالفة … جميع الثنائيات المفحوصة سليمة») where this is ONE control's own
     * state. A sentence about every pair, printed per row, would be a false claim per row.
     *
     * ⚠️ AND `icStateDormant` IS A STRICT SUBSTRING of `icDormantNote`'s own
     * «(مُراقَب ولم يُستعمَل بعد)» -- no word written, which is the same call
     * `icDeclaredAccessFlag` records for itself one block below.
     *
     * Registered in `docs/arabic-written-by-engineer.md`.
     */
    icControlsTab: 'الضوابط',
    icStateHolding: 'سليم',
    icStateBreached: 'مخالفات',
    icStateDormant: 'لم يُستعمَل بعد',
    icControlViolationsInPanel: 'المخالفات المكتشفة في هذه الثنائية',
    icControlNoViolationsInPanel: 'لا مخالفة في هذه الثنائية.',
    /*
     * 🔴 THE GUARD ON THE ONE WAY THIS LAYOUT COULD LOSE A ROW (message 71 item 5).
     *
     * A violation is shown inside the control it violates, matched on its entity and pair. A
     * violation whose pair is in no control row would therefore render NOWHERE -- and the
     * separate table this replaces could not lose one. The api sends both halves from one scan
     * over one registry so it should never fire; it says so rather than being trusted.
     *
     * ⚠️ IT NAMES A COUNT AND A NEXT STEP, which is the standard every refusal here is
     * held to by `check:load-error-way-forward`: a reader who cannot act on a sentence has
     * been told about a dead end.
     */
    icOrphanViolations:
      'عُثر على {count} مخالفة لا تنتمي إلى أي ضابط في هذه القائمة — أبلِغ مدير النظام، فالتقرير نفسه ناقص.',
    icRunButton: 'تشغيل التدقيق الآن',
    icRunningButton: 'جارٍ التشغيل…',
    icPairsScanned: 'الثنائيات المفحوصة',
    icLoading: 'جارٍ التحميل…',
    icRunError: 'تعذّر تشغيل التدقيق — حاول مرة أخرى.',
    // Part 4 step 6 — the self-approval report. «الاعتماد الذاتي» names what it is; the access row is
    // flagged «مراجعة صلاحيات نفسه» because "reviewed their own access" is the phrase that has to stand out,
    // not a generic warning glyph.
    icDeclaredHeading: 'اعتمادات ذاتية معلنة',
    icDeclaredIntro:
      'الحالات التي نفّذ فيها شخص واحد طرفي عملية تتطلب شخصين، في مكتب أعلن السماح بذلك. كل حالة مسجّلة بسببها وبالأدوار التي كان يحملها. أي مراجعة لصلاحيات الشخص نفسه تظهر في الأعلى ومُعلَّمة.',
    icDeclaredOfficeSegregated: 'هذا المكتب يفصل بين المهام.',
    icDeclaredOfficeCombined:
      'هذا المكتب أعلن السماح بتنفيذ الشخص نفسه لطرفي العملية.',
    icDeclaredOfficeDeclaredBy: 'أعلنه {who}.',
    icDeclaredOfficeNeverDeclared: 'لم يُعلَن هذا صراحةً — هو الوضع الافتراضي.',
    icDeclaredEmpty: 'لا توجد اعتمادات ذاتية معلنة.',
    icDeclaredColWhen: 'التاريخ',
    icDeclaredColWho: 'الشخص',
    icDeclaredColPair: 'العملية',
    icDeclaredColRoles: 'الأدوار التي تمنح الاعتماد',
    icDeclaredColReason: 'السبب المسجّل',
    /* The trailing separator was DROPPED — a strict substring of what shipped, no word
       written. It was there to run into the date beside it in running text; the flag
       sits in a PILL now, where a dangling dash has nothing left to separate and reads
       as a stray stroke. The screenshot is what showed it. */
    icDeclaredAccessFlag: 'مراجعة صلاحيات نفسه',
    icDeclaredHatAmbiguous: 'أكثر من دور يمنح الاعتماد',
    icDeclaredTruncated: 'تُعرض أحدث الحالات فقط.',
    icDeclaredLoadError:
      'تعذّر تحميل الاعتمادات الذاتية المعلنة. حاول مرة أخرى.',
    icRefusalAct: 'عرض تقرير الضوابط الداخلية',

    // ---- Internal audit findings (#57) ---------------------------------------
    iafHeading: 'ملاحظات التدقيق الداخلي',
    iafIntro:
      'تسجيل ملاحظات التدقيق، ومتابعة مسار المعالجة، والإغلاق عند الانتهاء. ولا يجوز إلا للالتزام تسجيل ملاحظة أو تعديل خطة معالجتها؛ ويجوز للالتزام أو لمدير فرع المكتب/الدائرة إغلاقها.',
    iafAuditPeriodLabel: 'الفترة التدقيقية',
    iafAuditPeriodFieldLabel: 'فترة التدقيق',
    /**
     * 🔴 §3 FINDING 8 — «فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش مفهوم
     * بالزبط شو يسجل الموظف».
     *
     * ⚠️ «من» and «إلى» are the words this product already uses for a period's bounds —
     * `dashPeriodStart` and `dashPeriodEnd` carry them — so these three keys are the SAME
     * vocabulary at a new site rather than a second one. Engineer-written under decision 191 and
     * registered in `docs/arabic-written-by-engineer.md` §١٤.
     */
    iafAuditPeriodStartLabel: 'بداية فترة التدقيق',
    iafAuditPeriodEndLabel: 'نهاية فترة التدقيق',
    /** ⚠️ The em dash is INSIDE the Arabic, so the order reads correctly right to left. */
    iafAuditPeriodRange: '{from} — {to}',
    iafFindingLabel: 'الملاحظة',
    iafColFinding: 'الملاحظة',
    iafColRemediation: 'المعالجة',
    iafRemediationActionLabel: 'إجراء المعالجة',
    iafColStatus: 'الحالة',
    iafColAction: 'الإجراء',
    iafSaveRemediationButton: 'حفظ المعالجة',
    iafCloseButton: 'إغلاق',
    iafRecordButton: 'تسجيل ملاحظة',
    iafSavingButton: 'جارٍ الحفظ…',
    iafLoading: 'جارٍ التحميل…',
    iafNone: 'لا توجد ملاحظات تدقيق داخلي مسجّلة بعد.',
    iafLoadError: 'تعذّر تحميل ملاحظات التدقيق الداخلي — حاول مرة أخرى.',
    iafActionError: 'تعذّر تنفيذ الإجراء — حاول مرة أخرى.',
    iafRefusalAct: 'عرض ملاحظات التدقيق الداخلي',
    iafRemediationActionAria: 'إجراء المعالجة',

    // ---- Audit trail (Part 5.1) ----------------------------------------------
    atHeading: 'سجل التدقيق',
    atIntro:
      'العدسة القرائية فقط للمدقّق الخارجي: السجلات، وتاريخ المستندات، وتاريخ انتقالات حالات سير العمل لفترة ارتباط محدّدة. والوصول نفسه محدّد زمنياً عبر إعدادات حساب كل مستخدم، لا من هنا.',
    atColOccurred: 'وقت الحدوث',
    atColAction: 'الإجراء',
    atColEntity: 'الكيان',
    /*
     * ENGINEER ARABIC, decision 191 — four hints for the identifier fields on `/audit-trail`, and
     * they exist because her note on that screen is «شكله بخزي و مش مرتب … ولسا بده معرفات».
     *
     * ⛔ THE FIELDS THEMSELVES CANNOT GO, and the measurement is in the screen's own comments:
     * thirteen of the eighteen workflow types carry no human-readable column for a picker to search
     * over, and of the five that do, NEITHER role that can read this screen holds `policy.read`,
     * `claim.read` or `lead.list.read`. A picker there would 403 on every search (decision 170) and
     * ⛔ granting a code to make a field work is forbidden (131).
     *
     * ⟶ So what is fixed is the DEAD END: a reader in front of a box asking for a uuid is told
     * where the uuid comes from. ⚠️ And `atDocumentIdFromTableHint` is a SECOND sentence rather
     * than a parameter, because the external auditor has no document chooser at all — pointing
     * them at a list they cannot see would be false, so they are pointed at «الكيان», the column
     * of the log that carries the id they do have.
     */
    atEntityIdSourceHint: 'اختره من القائمة المجاورة بدل لصق المعرّف.',
    atDocumentIdFromTableHint:
      'اختر المستند من سجل التدقيق: اضغط «تاريخ المستند» في سطره.',
    /*
     * 🔴 CORRECTED 14 DECEMBER. It read «اختر نوع السجل والصق معرّفه.» — *paste its identifier* —
     * and row 1 removed the box there was to paste into. A sentence that tells a reader to do
     * something the screen no longer offers is worse than no sentence: it reads as a missing
     * control. ⟶ It now names the two steps that exist.
     */
    atWorkflowNeedsBothHint: 'اختر نوع السجل ثم اختر السجل نفسه.',
    atDocumentNeedsIdHint: 'اختر المستند أولاً.',

    atColUser: 'المستخدم',
    atActorLabel: 'الشخص الذي نفّذ الإجراء',
    atColSensitive: 'حسّاس',
    atNone: 'لا توجد قيود.',
    atAuditLogHeading: 'سجل التدقيق',
    atWorkflowHistoryHeading: 'تاريخ سير العمل',
    atDocumentHistoryHeading: 'تاريخ المستند',
    atColVersions: 'الإصدارات',
    atColVersion: 'الإصدار',
    atColFile: 'الملف',
    atColCategory: 'الفئة',
    atColClassification: 'التصنيف',
    atColUploadedBy: 'رفعه',
    atColCreated: 'تاريخ الإنشاء',
    atEntityTypeLabel: 'نوع الكيان',
    atEntityIdLabel: 'معرّف الكيان',
    /*
     * ── OWNER DECISION 199 RULING 2, ITEM 12 — the two-step record chooser's own words. ──
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 191 and registered in
     * `docs/arabic-written-by-engineer.md`. ⛔ The nouns are the product's own: «العميل» is what
     * four screens already key, and «السجل» is the word this screen's own Entity column uses.
     */
    atChooseCustomerLabel: 'اختر العميل',
    atChooseRecordLabel: 'اختر السجل',
    atChooseRecordNone: 'اختر',
    /*
     * ── ROW 1 OF MESSAGE 73 — THE IDENTIFIER BOX IS GONE, AND THESE TWO REPLACE IT. ──
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 as amended by decision 191, and
     * registered in `docs/arabic-written-by-engineer.md`. ⛔ Every noun is the product's own:
     * «السجل» is the word this screen's Entity column uses, and «الرابط» is `commonLink`'s.
     *
     * ⛔ AND NEITHER SENTENCE PRINTS THE IDENTIFIER. A reader who followed a link from a record
     * knows which record it is; showing them a uuid to prove it is the defect the owner names
     * («ولسا بده معرفات») wearing the word «read-only».
     */
    atRecordFromLink: 'هذا السجل محدَّد من الرابط الذي فتحتَ منه.',
    atRecordFromLinkClear: 'اختر سجلاً آخر',
    /*
     * The «any type» option, mirroring `atActionAny` one line below it — same shape, same
     * screen, same control. ⛔ Not «الكل», which says nothing about what is being left open.
     */
    atEntityTypeAny: 'كل الأنواع',
    atActionLabel: 'نوع العملية',
    atActionAny: 'كل العمليات',
    atFromLabel: 'من تاريخ',
    atToLabel: 'إلى تاريخ',
    atWorkflowEntityTypeLabel: 'نوع كيان سير العمل',
    // Owner decision 41 — the empty option on a select that used to be a free-text box. The eighteen
    // option words are NOT here: each one is the translation key of the heading of that entity's own
    // screen, resolved in `lib/audit-trail/workflow-entity-types.ts`, so the word a reader sees in this
    // list is the word at the top of the screen they came from.
    atWorkflowEntityTypeChoose: 'اختر نوع الكيان…',
    atEntityRef: '{type} رقم {ref}',
    atEntityTypeUnlabelled: 'نوع السجل كما هو مخزَّن',
    // The three workflow-entity words that had no label, owner decision of 2026-10-23.
    // DERIVED, never typed: each is sliced out of a string already rendering in the product —
    // «الفرص» from the corrected `/opportunities` NAV label (its `/ السوق` half belongs to the
    // combined screen), «الملحقات» from `policyRequestedExtensionsLabel`, «الفواتير» from
    // `caColInvoices`. Their own keys rather than pointers at those three, so an entity label is
    // not hostage to a table column's wording or a nav entry's second noun.
    //
    // THE DIVERGENCE THIS COMMENT ONCE REPORTED IS CLOSED — OWNER DECISION 42, same day. The policy
    // screen's `endorsementSectionHeading` said «التعديلات», a GENERAL word that would fit any
    // change anywhere; it now says «الملحقات», so the word in this dropdown and the word at the top
    // of the policy screen are one word. «ملحق» is the owner's own word in the ز.١ list.
    /* Owner decision 53 — SLICED out of `opSourcePolicyCheckingDiscrepancy`, never typed:
     * that string calls it a DISCREPANCY, which a policy-checking record may not have. */
    recordEntityPolicyChecking: 'تدقيق الوثيقة',
    workflowEntityOpportunity: 'الفرص',
    workflowEntityEndorsement: 'الملحقات',
    workflowEntityInvoice: 'الفواتير',
    atWorkflowEntityIdLabel: 'معرّف كيان سير العمل',
    atLookUpButton: 'بحث',
    atBrowseButton: 'تصفح',
    atLoading: 'جارٍ التحميل…',
    atLogLoadError: 'تعذّر تصفّح سجل التدقيق — حاول مرة أخرى.',
    atWorkflowLoadError: 'تعذّر تحميل تاريخ سير العمل — حاول مرة أخرى.',
    atDocumentLoadError: 'تعذّر تحميل تاريخ المستند — حاول مرة أخرى.',
    atAuditLogRefusalAct: 'عرض سجل التدقيق',
    atWorkflowRefusalAct: 'عرض سجل سير العمل',
    atDocumentRefusalAct: 'عرض سجل المستندات',
    /*
     * 🔴 OWNER DECISION 138's SCREEN — AND HER WORDS ARE DECISION 173 ROWS 7-12.
     *
     * Row 7 is the title, row 8 the paragraph under it, row 10 the warning's heading, row 11 the
     * empty mark and its button, row 12 the small line beneath. `legal-value-strings.spec.ts`
     * re-slices every one from `docs/decision-173-closure-a-screens.md` at test time.
     *
     * ⚠️ ROW 8 IS NOT ENGINEER PROSE EVEN THOUGH IT READS LIKE IT — her own source column marks it
     * «شغّالة», sliced from `legal-value.declare`'s shipped description («يُدخل للمكتب رقماً
     * أحالته التعليمات إلى قرار لم يصدر بعد، ومعه مرجعه وتاريخ العمل به»). So it is hers twice
     * over and appears in no engineer register.
     */
    officeValuesHeading: 'أرقام يقرّرها مكتبك',
    officeValuesIntro:
      'هذه أرقام أحالتها التعليمات إلى قرار لم يصدر بعد عن البنك المركزي، فيُدخلها مكتبك بنفسه، ومع كل رقم مرجعه وتاريخ العمل به.',
    officeValuesReminderHeading: 'على مكتبك أن يقرّر هذه بنفسه',
    officeValuesNotFilled: 'لم يُعبَّأ بعد',
    officeValuesFillNow: 'عبّئه الآن',
    officeValuesReminderNote:
      'المكتب يعمل قبل أن تُعبّأ، لكنها تلزم ليمشي المكتب كله على ما قرّره.',
    /*
     * 🔴 AND THE THREE FIGURE NAMES ARE HERS TOO — decision 173 row 9: «أسماء الأرقام الثلاثة
     * تُؤخَذ بحرفها من ورقة القرار ١٢٣ … ولا يُركَّب اسم جديد».
     *
     * Sliced from decision 123's own line: «أسسُ احتسابِ العمولةِ وسقوفُها م(٢٢/ز) · شروطُ عقدِ
     * المسؤوليةِ المهنية م(١٠/أ/٤) · قائمةُ العقودِ محدَّدةِ المنافعِ والتغطيات م(٢/أ)». ⛔ The
     * article reference is left OFF each name, because the screen renders it in its own column.
     *
     * ⚠️ THEY ARE DUPLICATED FROM `legal-value-names.config.ts` ON THE api SIDE, which is a second
     * home and is unavoidable: the api sends them in a notification payload and the web renders
     * them on a screen, and `apps/web` does not depend on `apps/api`. ⟶ `legal-value-strings
     * .spec.ts` slices BOTH from decision 123's paper, so the two cannot drift from each other
     * without drifting from her.
     */
    officeValueCommission: 'أسسُ احتسابِ العمولةِ وسقوفُها',
    officeValueProfessionalIndemnity: 'شروطُ عقدِ المسؤوليةِ المهنية',
    officeValueDefinedBenefit: 'قائمةُ العقودِ محدَّدةِ المنافعِ والتغطيات',
    /* The rest is the engineer's — field labels, an act phrase and empty states. Registered in
     * `docs/arabic-written-by-engineer.md`. */
    officeValuesRefusalAct: 'إدخال الأرقام التي يقرّرها المكتب',
    officeValuesLoadError: 'تعذّر تحميل أرقام مكتبك — حاول مرة أخرى.',
    officeValuesReference: 'مرجع القرار في مكتبك',
    officeValuesReferenceHint:
      'رقم قرار البنك المركزي، أو خطاب، أو قرار مجلس إدارة — ما يستند إليه هذا الرقم في مكتبك.',
    officeValuesValue: 'القيمة',
    officeValuesEffectiveFrom: 'تاريخ العمل به',
    officeValuesNote: 'ملاحظة',
    officeValuesSave: 'حفظ',
    officeValuesCancel: 'إلغاء',
    officeValuesDeclaredBy: 'أدخله {name}',
    officeValuesAllFilled: 'عبّأ مكتبك كل الأرقام الثلاثة.',
    // Module 8 — what the office declared for one figure, read from its row.
    officeValuesHistoryIntro: 'كل ما أدخله مكتبك لهذا الرقم، الأحدث أولاً.',
    officeValuesHistoryEmpty: 'لم يُدخل مكتبك هذا الرقم بعد.',
    officeValuesHistoryLoadError:
      'تعذّر تحميل ما أدخله مكتبك لهذا الرقم. حاول مرة أخرى.',
    officeValuesHistoryLoading: 'جارٍ تحميل ما أدخله مكتبك',
    officeValuesHistoryUntil: 'يُعمل به حتى',
    officeValuesHistoryOpenEnded: 'بلا تاريخ انتهاء',
    officeValuesHistoryInForce: 'المعمول به اليوم',
    officeValuesHistoryClose: 'إغلاق',
    /*
     * 🔴 «دفتر الإقرارات» — OWNER DECISION 126 element 8, and HER WORDS ARE DECISION 173
     * ROWS 13-16: the title, the paragraph under it, the six column headings, and the sentence for
     * a period with nothing in it. `decision-173.strings.test.ts` re-slices all four from
     * `docs/decision-173-closure-a-screens.md` at test time.
     *
     * ⚠️ «الإجراء» IS A COLUMN HEADING AND NOT A VERB HERE. Her row 15 lists it between «الموظف»
     * and «المادة», so the cell holds WHAT WAS DONE — which this screen renders as the article's
     * own site, never as an internal enum member.
     */
    declaredActsHeading: 'دفتر الإقرارات',
    declaredActsIntro:
      'كل إجراء نفّذه موظف بعد تنبيه بمادة من التعليمات، ومعه سببه المكتوب وإقراره. يُعرَض كما سُجِّل، ولا يُعدَّل.',
    declaredActsColDate: 'التاريخ',
    declaredActsColEmployee: 'الموظف',
    declaredActsColAction: 'الإجراء',
    declaredActsColArticle: 'المادة',
    declaredActsColReason: 'السبب المكتوب',
    declaredActsColAcknowledgement: 'الإقرار',
    declaredActsEmptyInPeriod: 'لا إقرارات مسجّلة في هذه الفترة.',
    /* The rest is the engineer's — filter labels, a refusal act phrase, a load error, and the
     * names of the seven declaration SITES. Registered in `docs/arabic-written-by-engineer.md`. */
    declaredActsRefusalAct: 'عرض دفتر الإقرارات',
    declaredActsLoadError: 'تعذّر تحميل دفتر الإقرارات — حاول مرة أخرى.',
    declaredActsFilterFrom: 'من تاريخ',
    declaredActsFilterTo: 'إلى تاريخ',
    declaredActsFilterEmployee: 'الموظف',
    declaredActsFilterArticle: 'المادة',
    declaredActsFilterAll: 'الكل',
    declaredActsFilterApply: 'تصفية',
    declaredActsFilterClear: 'إزالة التصفية',
    /*
     * 🔴 OWNER DECISION 173 ROW 21 — «تقرير المكتب», AND IT REPLACES AN ENGINEER SENTENCE AT THE
     * SAME SITE.
     *
     * §2.3 of this message wrote `declaredActsTotal: '{count} إقراراً'` and registered it in
     * `docs/arabic-written-by-engineer.md`. Her row 21 is the ratified sentence for that exact
     * place and says MORE: it names the period and it carries the second figure. ⟶ So the engineer
     * sentence is GONE, not kept beside it, and its register row is struck with the reason — a
     * register that still claimed this sentence would be claiming authorship of hers.
     *
     * ⚠️ IT CARRIES `{العدد}` TWICE, which `translate` CANNOT render: that function is
     * `replaceAll` over a params object, so one token name means one value and both slots would
     * print the same number. ⛔ The token was NOT renamed — that edits ratified text — and the
     * sentence is interpolated POSITIONALLY by `declaredActReportLine`, which reads this value and
     * fills the first occurrence with the declarations and the second with the acts.
     */
    declaredActsReportLine: 'في هذه الفترة: {العدد} إقراراً على {العدد} إجراء.',
    /*
     * 🔴 OWNER DECISION 173 ROWS 18-20 — «حالة الإيقاف», all three hers, byte-exact.
     *
     * ⚠️ ROW 19 CARRIES TWO DIFFERENT TOKENS, so it goes through `translate` normally — unlike row
     * 21 above, and the contrast is the reason that one needed a helper at all.
     */
    suspensionStateHeading: 'حالة الإيقاف',
    suspensionStateBlocked:
      'موقوف عن الإصدار في فرع التأمين «{الفرع}» منذ {التاريخ}.',
    /*
     * 🔴 ART. 21/b/6 — THE OFFICE BRANCH, BESIDE THE INSURANCE BRANCH ABOVE. Message 74
     * row 9b, under decision 180 ruling 1 and registered in §٤٧.
     *
     * ⚠️ «فرع المكتب» AGAINST «فرع التأمين», and the two words are the whole reason this is a
     * second sentence rather than a second row in the first list: art. 21/b says «فرع» for both
     * sanctions, and a reader who sees «موقوف في الفرع «إربد»» beside «موقوف في الفرع
     * «المركبات»» cannot tell which of the two their office is actually under.
     *
     * ⛔ AND «عن الإصدار **من**» RATHER THAN «**في**» — a geographic branch is where business is
     * issued FROM, and an insurance branch is what it is issued IN. One preposition carries the
     * whole difference for a reader.
     */
    suspensionStateBlockedBranch:
      'موقوف عن الإصدار من فرع المكتب «{الفرع}» منذ {التاريخ}.',
    suspensionStateNone: 'لا إيقاف على مكتبك.',
    /*
     * 🔴 OWNER DECISION 173 ROW 23 — «على الوثيقة والطلب والتوصية», hers byte-exact.
     *
     * One key for all three surfaces, which is right: it is the same fact about the same kind of
     * record, and three keys would be three things to keep in step for one sentence.
     */
    /*
     * ═══ THE CONSENT-TEXT SCREEN — THE ENGINEER'S ARABIC (decision 180 ruling 1) ═══════════════
     *
     * Her decision 189 gives the RULE and her 173 §و gives the words the CUSTOMER reads. The office
     * administrator's own screen — headings, field labels, the series, the publish control — has no
     * ratified text, so these are the engineer's and every one is in
     * `docs/arabic-written-by-engineer.md`.
     *
     * ⛔ AND THE THREE SECTION LABELS ARE HER RULING 3's OWN WORDS, sliced: «الغرض · فئات البيانات
     * المشمولة · الجهات التي قد تُشارَك معها البيانات». Those three are not engineer Arabic — they
     * are the ruling naming its own parts, and the test slices them from the paper.
     */
    consentTextHeading: 'نصّ الموافقة',
    consentTextIntro:
      'هذا هو النصّ الذي يُعرَض على العميل قبل أن يوافق. يكتبه مكتبك بنفسه، وكل حفظ يُنشئ إصداراً جديداً لا يُعدَّل ولا يُحذَف بعده، وكل موافقة تُسجَّل تشير إلى الإصدار الذي عُرض وقتها.',
    consentTextSectionPurpose: 'الغرض',
    consentTextSectionDataCategories: 'فئات البيانات المشمولة',
    consentTextSectionSharingParties: 'الجهات التي قد تُشارَك معها البيانات',
    consentTextArabicLabel: 'بالعربية',
    consentTextEnglishLabel: 'بالإنجليزية (اختياري)',
    consentTextPublish: 'نشر إصدار جديد',
    consentTextAllSectionsRequired:
      'الأقسام الثلاثة بالعربية مطلوبة قبل النشر: الغرض، وفئات البيانات، والجهات التي قد تُشارَك معها.',
    consentTextInForce: 'الإصدار الساري: {رقم} — نشره {الاسم} في {التاريخ}',
    consentTextSeriesHeading: 'الإصدارات السابقة',
    consentTextNoneYet:
      'لم يَنشُر مكتبك نصّ موافقة بعد، فلا تُسجَّل الموافقات. اكتب الأقسام الثلاثة وانشر الإصدار الأول.',
    consentTextLoadError: 'تعذّر تحميل نصّ الموافقة — حاول مرة أخرى.',
    consentTextRefusalAct: 'كتابة نصّ الموافقة',
    consentTextEnglishMissing: 'لم يُكتَب نصّ إنجليزي لهذا القسم.',
    /*
     * ✅ AND THE ADMIN NOTICE IS HERS NOW — OWNER DECISION 190 RULING 5 RATIFIED IT BYTE FOR BYTE.
     *
     * It shipped in message 67 as an ENGINEER sentence, because her row 29 had a slot with nothing
     * to put in it. Ruling 5 (3 December 2026) answers that slot: «سطر ١٧٣/٢٩ (تنبيه الأدمن): «لا
     * يوجد نصّ موافقة منشور لمكتبك» — بلا خانة «{نقطة التماس}»، لأن النصّ واحد لكل مكتب (١٨٩/٣)».
     *
     * ⟶ So the value below is now entirely hers in two halves, and NEITHER was edited to make that
     *   true: the first clause is ruling 5's own sentence, and the remainder — «. انشره ليتمكّن
     *   الموظفون من تسجيل الموافقات.» — is her row 29's second sentence verbatim. The engineer's
     *   reading of the empty cell was ratified rather than replaced, which is the one outcome that
     *   needed no change here at all.
     *
     * ⛔ It is OUT of `docs/arabic-written-by-engineer.md` for that reason: a register that went on
     *   claiming a sentence she has since ratified would be useless for the one thing decision 180
     *   ruling 4 built it for.
     *
     * The account below is KEPT as history — it is why the sentence took this shape.
     *
     * 🔴 WHY IT WAS THE ENGINEER'S: HER ROW 29 HAD A SLOT WITH NOTHING TO PUT
     * IN IT — WHICH WAS REPORTED RATHER THAN FILLED.
     *
     * Her row 29 reads «لا يوجد نصّ موافقة منشور لـ«{نقطة التماس}». انشره ليتمكّن الموظفون من
     * تسجيل الموافقات.» — and «{نقطة التماس}» is a TOUCHPOINT.
     *
     * ⟶ Her decision 189 ruling 3, which is LATER the same day, makes the consent text the
     *   OFFICE's: «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه». There is one text per office and no
     *   per-touchpoint version, so there is no touchpoint to name — the notice would have to invent
     *   one, or print an empty slot.
     *
     * ⛔ SO HER SENTENCE IS NOT EDITED and HALF OF IT IS NOT SLICED either (slicing half a sentence
     * is the composition decision 125 forbids). This is an engineer sentence saying the same thing
     * about the object her later ruling actually created, registered as such — and row 29 is
     * reported as an empty cell, the same answer §2.6b gave about «تركُّز» and §2.1 about the
     * thirteen figures.
     */
    consentTextAdminNotice:
      'لا يوجد نصّ موافقة منشور لمكتبك. انشره ليتمكّن الموظفون من تسجيل الموافقات.',
    /*
     * ═══ OWNER DECISION 173 §و — TAKING THE CUSTOMER'S CONSENT (decisions 154 · 189) ═══════════
     *
     * Rows 17, 24, 25, 26 and 27. ⚠️ ROWS 24, 25 AND 26 ARE HER FORM `PRIV-FRM-04` VERBATIM —
     * «نموذجك حرفياً» in her own source column — so they are not merely ratified, they are a
     * customer-facing legal text. ⛔ Nothing here is reworded, reordered or abbreviated.
     */

    /*
     * 🔴 ROW 17, AND ITS SLOT IS THE OFFICE'S OWN NAME — she answered «ب» to her own question.
     *
     * Her form says «قيام الشركة»; she asked whether that should become «المكتب», the office's own
     * name, or stay as written, and chose the office's name: «اسم المكتب نفسه (مثلاً «قيام مكتب
     * ناصر للتأمينات»)».
     *
     * ⚠️ AND THE REASON MATTERS FOR WHICH NAME IS USED. Her recommendation for «ب» was that «العميل
     * ما يفكّر إنه بيوافق لشركة التأمين» — the customer must not think they are consenting to the
     * INSURER. So the slot takes the brokerage office's own legal name as it appears on its record,
     * from `/auth/me`'s `organizationName`.
     */
    consentBoxProcessing:
      'أوافق على قيام {اسم المكتب} بمعالجة بياناتي الشخصية للغرض المحدد أعلاه',
    /* ROW 24 — her form verbatim. The «no bundling» rule of the privacy standard's §6.3, said to
     * the customer rather than only enforced in code. */
    consentBoxProcessingNote:
      '(هذا المربع منفصل تماماً عن أي موافقة تسويقية، ولا يجوز دمجهما)',
    /* ROW 25 — her form verbatim. */
    consentBoxMarketing:
      'أوافق (اختياري ومنفصل) على تلقي عروض وتحديثات تسويقية عبر الرسائل النصية/البريد الإلكتروني',
    /* ROW 26 — her form verbatim, under BOTH boxes. ⚠️ It names `PRIV-FRM-05`, a form reference,
     * which is transcribed and not translated. */
    consentWithdrawalNote:
      'يحق لصاحب البيانات سحب هذه الموافقة في أي وقت دون التأثير على أي وثيقة تأمينية سارية، باستخدام نموذج سحب الموافقة (PRIV-FRM-05).',
    /*
     * ROW 27 — the three channels, «مصادَق عليها من قبل» (decision 154), restated «للتذكير فقط».
     * ⛔ `PHONE` is a channel and nothing more: her ruling 2 keeps call recording out of this
     * product entirely.
     */
    /*
     * ⚠️ THE GROUP'S OWN LABEL IS THE ENGINEER'S — her row 27 gives the three CHANNELS and no
     * heading for the question they answer. ⛔ Concatenating the three names into a legend was the
     * first version and it is not a label: «حضورياً/على الهاتف/بنموذج موقَّع» as a heading tells a
     * screen reader the options twice and names the question not at all.
     */
    /*
     * 🔴 THE ENGINEER'S, AND IT CLOSES A HOLE IN A CUSTOMER-FACING LEGAL SENTENCE.
     *
     * Her row 17 is «أوافق على قيام {اسم المكتب} بمعالجة بياناتي…» and she chose «ب» — the office's
     * OWN name — so the slot has no generic filler. MEASURED: `/auth/me`'s `organizationName` is
     * declared `nullable: true` on the wire, so a session really can arrive without one.
     *
     * ⟶ With no name the sentence reads «أوافق على قيام  بمعالجة», a legal statement naming
     *   nobody. ⛔ So the boxes are NOT rendered and this says why. Her option «أ» («قيام المكتب»,
     *   the generic word) is NOT used as a fallback: she considered it and chose «ب», and
     *   substituting the option she rejected would be overruling her by default.
     */
    consentOfficeNameMissing:
      'لا يظهر اسم مكتبك في هذه الجلسة، ونصّ الموافقة يسمّي المكتب. لا تُسجَّل الموافقة الآن — راجع مسؤول النظام في مكتبك.',
    consentChannelLabel: 'كيف أُخِذت الموافقة؟',
    consentChannelInPerson: 'حضورياً',
    consentChannelPhone: 'على الهاتف',
    consentChannelSignedForm: 'بنموذج موقَّع',
    issuedFromBranch: 'فرع المكتب عند الإصدار: {الاسم}',
    /*
     * ⚠️ AND THE ABSENT CASE IS THE ENGINEER'S, BECAUSE SHE GIVES NO WORD FOR IT — registered in
     * `docs/arabic-written-by-engineer.md`.
     *
     * Her row 23 is «{الاسم}», a NAME, and measured on dev there is no name to print for any
     * record: 0 of 41 employees carry a branch, so every one of the 197 existing rows and every row
     * created today is stamped NULL.
     *
     * ⛔ AND THE ROW IS SHOWN RATHER THAN HIDDEN, which is decision 124's criterion 3 — «يُسجَّل
     * ناقصاً صريحاً». A hidden row would let a reader conclude the branch simply was not asked for;
     * this says it was asked for and is not on record, which is the true and more useful statement.
     * ⛔ And it is NOT «المركز الرئيسي» or any other guess: «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ
     * النظام».
     */
    issuedFromBranchNotRecorded: 'فرع المكتب عند الإصدار: غير مسجَّل',
    declaredActsNetworkAddress: 'عنوان الشبكة',
    declaredActsTransactionRef: 'رقم الحركة',
    declaredActsResponsibility: 'المسؤولية',
    /*
     * ⚠️ THE SEVEN SITE NAMES, AND EVERY ONE IS A TRANSCRIBED ARTICLE REFERENCE PLUS HER OWN
     * «فرع التأمين»-style phrasing from the schema's own enum comments — which are the article
     * subjects as the instrument states them. ⛔ `ARTICLE_15_D_FEWER_THAN_THREE_INSURERS` on a
     * screen is the defect decision 182's content rule names in as many words, and these exist so
     * the «الإجراء» column never shows one.
     */
    declaredActSiteArticle15D: 'طلب عروض وصل أقلّ من ثلاث شركات تأمين',
    declaredActSiteArticle19A3:
      'تسجيل قسط غير مسدَّد ديناً على الوسيط أو مقاصّته',
    declaredActSiteArticle16Y8: 'قبض قسط في الحالات الممنوعة',
    declaredActSitePractisingAfterWithdrawn: 'العمل بعد سحب التفويض',
    declaredActSiteStaffBelowMinimum: 'الإصدار بكادر أقلّ من الحدّ الأدنى',
    declaredActSiteManagerIsDpo: 'مدير المكتب يحمل حماية البيانات',
    declaredActSiteOnePersonLifeAndGeneral: 'شخص واحد للحياة والعامّ',
  },
  EN: {
    tmHeading: 'AML/CFT transaction monitoring',
    tmIntro:
      'Unusually large premium payments, frequent cancellations/refunds, and third-party payment sources are flagged automatically (nightly sweep, or run it now). Escalate a flagged pattern to suspicious activity, then report it to the competent authority — the record stays here as evidence either way.',
    tmCustomerIdOptionalLabel: 'Customer (optional)',
    tmCustomerIdLabel: 'Customer',
    tmPatternUnlabelled: 'as stored',
    tmPatternLabel: 'Pattern',
    tmDetailLabel: 'Detail',
    tmRunSweepButton: 'Run detection sweep now',
    tmColCustomer: 'Customer',
    tmColStatus: 'Status',
    tmColEscalated: 'Escalated',
    tmColReported: 'Reported',
    tmColDetected: 'Detected',
    tmColAction: 'Action',
    tmEscalateButton: 'Escalate',
    tmReportButton: 'Report to authority',
    tmCloseButton: 'Close',
    tmLogButton: 'Log alert',
    tmSavingButton: 'Saving…',
    tmLoading: 'Loading…',
    tmNone: 'No transaction-monitoring alerts.',
    tmLoadError: 'Could not load transaction-monitoring alerts — try again.',
    tmSweepSummary:
      'Scanned {scanned} candidate(s) — created {created} alert(s), {skipped} already flagged, {failed} failed.',
    tmActionError: 'That action failed — try again.',
    tmRefusalAct: 'view the transaction monitoring alerts',

    wsHeading: 'Sanctions watchlist sync',
    shMissingConfig:
      'Missing configuration: {missing}. Automated screening provider is not configured. Compliance review is required before the applicable workflow can proceed.',
    shScreeningAttempts: 'Screening attempts (last {days} days)',
    shHoldsReleased: 'Holds released (last {days} days)',
    wsRescreenSummary:
      'Re-screened {screened} active customer(s) — {hits} produced a HIT, {failed} failed.',
    wsIntro:
      "Two free public sanctions lists (OFAC SDN, UN Consolidated) are synced locally every 12 hours — the lists' own real-world refresh cadence — and every ACTIVE customer is re-screened against them every 4 hours. Both can also be run on demand here.",
    wsSyncButton: 'Sync watchlists now',
    wsRunBatchButton: 'Run recurring screening batch now',
    wsColSource: 'Source',
    wsColStatus: 'Status',
    wsColRecords: 'Records',
    wsGenerationsHeading: 'List generations',
    wsGenerationsIntro:
      'Every download of a list is kept as a generation. The PUBLISHED one is what ' +
      'screening runs against right now.',
    wsGenerationsNone: 'No generations yet — no sync has run.',
    wsColVersion: 'Generation',
    wsColDownloaded: 'Downloaded',
    wsColGenerationStatus: 'Status',
    wsRestore: 'Restore this generation',
    wsRestoreReason: 'Reason for restoring an older list (min. 10 characters)',
    wsRestoreReasonHint:
      'Restoring an older generation narrows what screening can find. Say what was ' +
      'wrong with the newer one — the reason is written to the audit log and ' +
      'attributed to you.',
    wsRestoreConfirm: 'Confirm restore',
    wsCancel: 'Cancel',
    wsRestoreError: 'Could not restore that generation.',
    wsGenerationsLoadError: 'Could not load the list generations — try again.',
    wsRestoreUnavailable:
      'Only a superseded generation whose records are still held can be restored.',
    wsRolledBackFrom: 'Restored — recorded reason:',
    wsGenerationsLoading: 'Loading generations…',
    wsColStarted: 'Started',
    wsColCompleted: 'Completed',
    wsLoading: 'Loading…',
    wsNone: 'No sync has run yet.',
    wsLoadError: 'Could not load the sync status — try again.',
    wsActionError: 'That action failed — try again.',
    wsRefusalAct: 'view the watchlist sync status',

    rcHeading: 'Regulatory compliance',
    rcIntro:
      "The broker's own CBJ license status — new business is automatically blocked once it lapses — plus a calendar of regulatory obligations with owner, due date, and evidence-of-submission tracking.",
    rcLicenseHeading: 'Broker license',
    rcLicenseNumberLabel: 'License number',
    rcColStatus: 'Status',
    rcExpires: 'Expires',
    rcIssuedAtLabel: 'Issued at',
    rcExpiresAtLabel: 'Expires at',
    rcCalendarHeading: 'Compliance calendar',
    rcObligationLabel: 'Obligation',
    rcOwnerUserIdLabel: 'Owner user ID',
    rcColDue: 'Due',
    rcColEvidence: 'Evidence',
    rcColAction: 'Action',
    rcRecordSubmissionButton: 'Record submission',
    rcEvidenceRefLabel: 'Evidence ref',
    rcNoCalendarItems: 'No compliance calendar items.',
    rcNoLicense: 'No broker license record exists yet.',
    rcNoLicenseBlocksBusiness:
      'This office holds no licence term on record — and new business issuance is blocked. Practising without a current licence is a ground for administrative sanction (CBJ Instructions No. 9 of 2026, art. 21/a/9). Record the licence and its certificate below.',
    rcTermsHeading: 'Licence terms',
    rcScopeHeading: 'Licence scope',
    providerOfficesHeading: 'Brokerage offices on the platform',
    providerOfficesRefusalAct:
      'read the state of brokerage offices on the platform',
    providerOfficesCrossOfficeNote:
      'This screen crosses office boundaries — it shows other brokerage offices, not only yours. It contains no customer, policy, premium or commission data and nothing about any individual person; the last-used date is the office’s, not any user’s.',
    providerDeclaredActTotalNote:
      'An aggregate figure from every office, with no names and no detail.',
    providerDeclaredActTotalHeading:
      'Instruction declarations across the platform',
    providerDeclaredActTotalDeclarations: 'declarations',
    providerDeclaredActTotalActs: 'actions',
    providerDeclaredActTotalOffices: 'offices have declared',
    providerDeclaredActTotalLoadError:
      'The aggregate figure could not be loaded — try again.',
    providerOfficesLoading: 'Loading…',
    providerOfficesLoadError:
      'Could not load the platform offices — try again.',
    providerOfficesEmpty:
      'The platform returned no offices at all, which is not a normal result — check the database connection before relying on this screen.',
    providerOfficesColOffice: 'Office',
    providerOfficesColType: 'Type',
    providerOfficesTypeBrokerageOffice: 'brokerage office',
    providerOfficesTypeInsuranceCompany: 'Insurer',
    providerOfficesColStatus: 'Office status',
    providerOfficesOrgStatusActive: 'Working',
    providerOfficesOrgStatusSuspended: 'Sign-in suspended',
    providerOfficesOrgStatusDeactivated: 'Left the platform',
    providerOfficesColLicence: 'Licence number',
    providerOfficesColExpiry: 'Expires',
    providerOfficesColStanding: 'Standing',
    providerOfficesColBranches: 'Licensed branches',
    providerOfficesColUsers: 'Users',
    providerOfficesColLastUsed: 'Office last used',
    providerOfficesNoLicence: 'no licence recorded',
    providerOfficesMayNotIssue: 'May not issue',
    providerOfficesMayNotIssueNote:
      'A standing regulatory decision bars this office from issuing new business. The decision itself stays with the office and is not shown here.',
    providerOfficesNoTermOnRecord:
      'no licence term on record — new business blocked (art. 21/a/9)',
    providerOfficesLapsed: 'lapsed — new business blocked',
    providerOfficesInGoodStanding: 'in force',
    providerOfficesBranchesValue: '{total} ({dormant} with no business)',
    providerOfficesUsersValue: '{active} active of {total}',
    providerOfficesNeverUsed: 'never used',
    providerOfficesColAdministrator: 'First administrator',
    // The English mirror of the three standing words, sliced from the licence screen's own
    // English halves for the same reason the Arabic is. See the Arabic block's header.
    providerOfficesStandingRenewalPending: 'Renewal pending',
    providerOfficesStandingSuspended: 'Suspended',
    providerOfficesStandingCancelled: 'Cancelled',
    providerOfficesHasAdministrator: 'has an account',
    providerOfficesNoAccountYet: 'no account — nobody can sign in',
    providerOfficesInviteOpen: 'Invite the first administrator',
    providerOfficesInviteCancel: 'Cancel invitation',
    // OWNER DECISION 168 — the English halves, which her paper does not rule.
    providerOfficesDeactivate: 'Deactivate',
    providerOfficesDeactivatedToast:
      'The office is deactivated. None of its staff can sign in.',
    providerOfficesReactivatedToast:
      'The office is active again. Its staff can sign in.',
    providerOfficesReactivate: 'Reactivate',
    providerOfficesStandingReasonHint:
      'Say why. The reason is kept on the record with who did it and when, and is never deleted.',
    providerOfficesInviteHeading:
      'Invite this organization its first administrator',
    providerOfficesInviteEmailLabel:
      'Work email (becomes the sign-in identity)',
    providerOfficesInviteNameLabel:
      'Full name, as it should appear on the account',
    providerOfficesInviteReasonLabel:
      'Why this organization is being given a first administrator (at least 10 characters)',
    providerOfficesInviteSubmit: 'Send the invitation',
    providerOfficesInviteSending: 'Sending…',
    providerOfficesInviteReasonTooShort:
      'The reason needs at least 10 characters — it is recorded on the audit row and is what makes this creation answerable rather than merely recorded.',
    providerOfficesInviteNoPasswordNote:
      'No password is created, generated, recorded or displayed anywhere, by anyone, at any point. The invited administrator signs in by requesting a password reset on their own email.',
    providerOfficesInviteChannelNote:
      'The invitation is sent from the provider own connected mailbox, because a new organization has none and cannot connect one before somebody is inside it. If no provider mailbox is connected the account is created and the invitation is NOT sent, and the system says so plainly. No shared or platform address is ever used instead.',
    providerOfficesInviteNotLicensingNote:
      'This invites the first account that OPENS the organization on this platform. It satisfies no licensing requirement: the minimum approved staff — the insurance-business manager and the broker-in-charge — is a Central Bank requirement recorded against employees, and is a different thing.',
    providerOfficesInviteCompanyLimitNote:
      'Before inviting an insurance company: this administrator will be able to sign in and read the company own record, and nothing more. No RFQ inbox, no pricing, no issuance — those are the gateway, which is a separate module and is not built. A company having an account does not make it operational.',
    providerOfficesInviteDone:
      'Invitation sent. The account {email} was created with the role {roleName}, and signs in by requesting a password reset.',
    providerOfficesInviteFailed: 'The invitation was not sent',
    providerOfficesInviteNotSentHeading:
      'The account was created and the invitation was NOT sent',
    providerOfficesInviteNotSentNoMailbox:
      'The account {email} was created with the role {roleName}, and the invitation did not reach them: the provider has connected no mailbox, so there is no address to send from. Nobody can enter this organization until an invitation arrives. Connect the provider mailbox at Settings → Email integration, then re-invite — that issues a fresh link and creates no second account.',
    providerOfficesInviteNotSentRejected:
      'The account {email} was created with the role {roleName}, and the invitation did not arrive: a provider mailbox is connected but the provider rejected the credential. Reconnect it at Settings → Email integration, then re-invite.',
    providerOfficesInviteNotSentFailed:
      'The account {email} was created with the role {roleName}, and the invitation did not arrive: the mail provider failed the send. Re-invite — that issues a fresh link and creates no second account.',
    providerOfficesInviteDevLinkNote:
      'Invitation mail is not wired on this machine. This link is shown only because the api was started with ENABLE_DEV_RESET_TOKEN for development and testing, and it never appears in production. It is a one-time token that expires in two hours, not a password — whoever opens it chooses their own.',
    providerOfficesInviteDevLinkLabel: 'Open the set-password link',
    providerOfficesLicenceNotApplicable:
      'not applicable — not a brokerage office',
    rcStaffingHeading: 'Minimum approved staff',
    rcStaffingRequired: 'Required:',
    rcStaffingCurrent: 'Currently recorded:',
    rcStaffingMetNote:
      'This office meets the minimum approved staff for its licence scope.',
    rcStaffingShortNote:
      'Fewer people hold a current CBJ approval than this licence scope requires: one approved person for one insurance type, two for both. The approval is recorded on each person’s own employee record. Adding the second type will be refused until two are on record.',
    rcScopeTypes: 'Insurance types',
    rcScopeBranches: 'Licensed branches',
    rcScopeNoBranches:
      'No branches recorded yet. An insurance type is only ever determined by its branches.',
    rcScopeAddBranch: 'Add branch',
    rcScopeBranchLabel: 'Branch',
    rcLineChoosePlaceholder: '— choose an insurance line —',
    rcScopeRemove: 'Remove',
    rcScopeColBranch: 'Branch',
    rcScopeColType: 'Type',
    rcScopeSoleEstablishmentNote:
      'This office is registered as a sole establishment (natural person), which may be licensed for ONE insurance type only (art. 3/a). Adding a branch of the other type will be refused.',
    rcScopeOneTypeBasisNote:
      'The one-type rule is applied to every brokerage office, direct or reinsurance alike, because this product holds no separate regulatory text for reinsurance brokerage — so if this office is a reinsurance broker, that is the basis on which art. 3/a is being applied to it, and whether the article governs such a broker is not settled here.',
    rcCapitalHeading: 'Capital (art. 4/a)',
    rcCapitalCountingUnitUnverified:
      'The unit used to count branches for the art. 4/a slab is under verification with the Central Bank. The figure below counts the 32 lines of our own catalogue; the Bank may license against a shorter regulatory classification, which would change the count and with it the slab. Shown for information — do not rely on it as a financial obligation until the official classification arrives.',
    rcCapitalRequired: 'Required capital',
    rcCapitalPaidUp: 'Paid-up capital',
    rcCapitalUnrecordedWarning:
      'No paid-up capital is recorded for this office, so the art. 4/a requirement cannot be checked. This is a note to verify and blocks nothing.',
    rcCapitalShortfallWarning:
      'The recorded paid-up capital is below what art. 4/a requires for this number of licensed branches. This is a note to verify and blocks nothing — the authority is the office’s registration documents.',
    rcCapitalMeets:
      'The recorded paid-up capital meets the art. 4/a requirement for this scope.',
    rcRenewalDueBy: 'Renewal application due by',
    rcExpiryNotEndOfYearWarning:
      'The expiry you entered is not a 31 December. A licence term ends on 31 December (art. 10/b) — check it against the date printed on the certificate. The entry was not refused.',
    rcExpiryNotThreeYearTermWarning:
      'The expiry you entered does not match the three-year term art. 10/b requires: a term runs three calendar years ending 31 December, and part of a calendar year counts as a year — so the year of issue counts as a full first year. Check it against the date printed on the certificate. The entry was not refused.',
    rcValidPendingRenewalDecision:
      "This term's printed expiry has passed, and the licence is treated as still valid because the renewal application was filed on time, until the CBJ's decision issues. This is an internal decision and rests on no provision of Instructions No. 9 of 2026.",
    rcRenewalFiledLate:
      'The renewal application was filed after the deadline (art. 11) — the licence will not remain valid past its expiry.',
    rcExpectedThreeYearExpiry: 'Expected end of a three-year term',
    rcColRenewalFiled: 'Renewal filed',
    rcNotFiled: 'Not filed',
    rcCurrentTerm: 'Current term',
    rcRecordRenewalButton: 'Record renewal application',
    rcRenewalAlreadyFiled:
      'A renewal application is already recorded for this term; its filing date cannot be changed.',
    rcRenewButton: 'Renew license',
    rcCreateButton: 'Create license',
    rcAddObligationButton: 'Add obligation',
    rcSavingButton: 'Saving…',
    rcLoading: 'Loading…',
    rcLicenseLoadError: 'Could not load the broker license — try again.',
    rcCalendarLoadError: 'Could not load the compliance calendar — try again.',
    rcStandingHeading: 'Licence standing',
    rcStandingNoTerm: 'No licence term on record',
    rcStandingActive: 'Current',
    rcStandingRenewalPending: 'Renewal pending',
    /* OWNER DECISION 128 + 133 + 136(ب) — the English mirror. The ARABIC is hers and is sliced
     * from her table; these are ours, and they are mirrors rather than translations of record:
     * where a word of hers is the ruling, the Arabic is what the test pins. */
    rcRenewalStamp: 'Issued while the renewal was under study',
    rcRenewalProofLabel: 'Proof the renewal application was filed',
    rcRenewalRequestedAtLabel: 'Date the application was filed',
    rcRenewalReferenceLabel: 'Inbound number or reference',
    rcRenewalDeclarationSentence:
      'I declare that the office has received no refusal of the renewal application and no ' +
      'deficiency notice from the Central Bank.',
    /* OWNER DECISION 153 §٢ row ٣. The Arabic is HERS and is what the test pins; this half is
     * a MIRROR, as this block's own header says of every English string beside it — and it is
     * composed from words already shipping on this screen for these two things: «Record» from
     * `rcRecordRenewalButton` and «declaration» from `rcRenewalAwaitingDeclaration`. */
    rcRecordDeclarationButton: 'Record the declaration',
    rcActKindDeficiencyNotice: 'Deficiency notice',
    rcActKindRenewalRefusal: 'Renewal refusal',
    rcRenewalAwaitingDeclaration:
      'The licence is under renewal and the declaration has not been recorded yet. Speak to ' +
      'your system administrator.',
    rcRenewalNoProof:
      'The renewal application was filed on time and no new licence certificate is attached. ' +
      'The block stands until the new licence term is recorded together with its certificate.',
    rcRenewalEndedByRegulator:
      'The licence ended by a decision of the regulator, and nothing in this system lifts it. ' +
      'If a new licence is issued, record its term together with its certificate.',
    rcStandingExpired: 'Expired',
    rcStandingSuspended: 'Suspended',
    rcStandingCancelled: 'Cancelled',
    // OWNER DECISION 159 ruling 3. The English half is NOT ruled, so it takes the shipping
    // English of the same sentence, byte for byte, by the same slice.
    rcRenewalDeclaredBy: 'Acknowledged by {who} on {when}',
    rcStandingDerived:
      'This standing is derived from the recorded licence terms and any recorded regulator decision, not stored as a field. It is the same answer the system blocks new business on.',
    rcStandingMayNotPractise:
      'In this state the office may not place new business: issuing a policy, renewing one, requesting quotes from insurers, issuing a recommendation to the customer, an endorsement that increases cover, or issuing an insurance certificate. Collection and remittance, claims, cancellations, reporting and compliance work all continue.',
    rcStandingDecisionRef: 'Regulator decision reference',
    rcStandingDeemedCancelled:
      'Deemed cancelled under art. 14/c: a suspension made at the office own request has stood for more than two years. No regulator decision says so — the system derived it from the recorded dates.',
    rcActionsHeading: 'Recorded regulator decisions',
    rcRenewalFilingHeading: 'Renewal application',
    rcActionKind: 'Decision',
    rcActionKindSuspension: 'Suspension',
    rcActionKindCancellation: 'Cancellation',
    rcActionKindReinstatement: 'Reinstatement',
    rcActionBasis: 'Basis',
    rcActionBasisBrokerRequest: 'At the office own request',
    rcActionBasisSanction: 'Imposed as a sanction',
    rcActionEffectiveFrom: 'Takes effect from',
    rcActionDecisionRef: 'Decision reference',
    rcActionSuspendedUntil: 'Suspension ends on (if it is dated)',
    rcRecordActionButton: 'Record the decision',
    rcActionReplacesMarker:
      'Record the decision as the letter states it: its kind, its basis, the date it takes effect and its reference. This replaces a single button that marked the licence lapsed and stored none of that, so a suspension was recorded with nothing to cite.',
    rcNoticeHeading: 'Licence renewal notice',
    rcNoticeFirst:
      'The licence term expires in 45 days, which is the day the renewal application falls due (art. 11).',
    rcNoticeSecond: 'The licence term expires in 30 days.',
    rcNoticeContinuing:
      'The licence term is running out. This notice appears on every reading until the date passes.',
    rcNoticeExpired: 'The licence term expiry date has passed.',
    rcNoticeDays: 'Days remaining',
    rcNoticeDaysSince: 'Days since expiry',
    rcNoticeApplicationDueBy: 'Renewal application due by (art. 11)',
    /*
     * 🔴 OWNER DECISION 191 — closure B item 24, and the English was MISSING A REMEDY.
     *
     * The Arabic names TWO things that lift the block — «تسجيلُ الإقرار، أو تدوينُ مدّةِ الترخيصِ
     * الجديدةِ مع شهادتِها» — and the English named only the second. So an English reader was told
     * there is one way out of a block when there are two, and the one it dropped is the CHEAPER
     * one: recording the declaration needs no new certificate.
     *
     * ⛔ THE ARABIC IS NOT TOUCHED — it is ratified, diacritised, and it was the correct half.
     */
    rcNoticeFiled:
      'A renewal application is on record. It does NOT lift the block and it does not stop this notice: filing is not a decision, and what lifts the block is recording the declaration, or recording the new licence term together with its certificate.',
    rcNoticeNotFiled: 'No renewal application is on record.',
    rcNoticeNoSource:
      'The 45-day point is art. 11s own deadline. The 30-day point is an additional internal reminder and rests on no provision.',
    rcActionError: 'That action failed — try again.',
    rcRefusalAct: 'view the regulatory compliance screen',
    rcCalendarRefusalAct: 'view the compliance calendar',
    rcDueDate: 'Due date',
    rcOwnerUserId: 'Owner user ID',
    rcExpiresAt: 'Expires at',
    rcIssuedAt: 'Issued at',
    rcScopeOfAuth: 'Scope of authorization',
    rcLicenseNumber: 'License number',
    rcEvidenceRefAria: 'Evidence reference for {name}',

    opHeading: 'Operational & Professional Indemnity Risk',
    opIntro:
      "A generic risk register across operational / cyber / financial / compliance / reputational exposures, plus the broker's own Professional Indemnity policy and the risk events tracked against it — a broker without valid PI cover is itself a licensing breach.",
    opRegisterHeading: 'Risk register',
    opRiskTypeLabel: 'Risk type',
    opRiskDescriptionLabel: 'Risk description',
    opPiExpiresFieldLabel: 'PI expires at',
    opColType: 'Type',
    opColMitigation: 'Mitigation',
    opColStatus: 'Status',
    opColAction: 'Action',
    opMitigationActionLabel: 'mitigation action',
    opSaveMitigationButton: 'Save mitigation',
    opOpenMitigationButton: 'Record mitigation',
    opCloseRiskButton: 'Close this risk',
    opNoMitigationYet: 'No mitigation has been recorded for this risk yet.',
    opCloseButton: 'Close',
    opPiHeading: 'Professional Indemnity policy',
    opPiInsurerLabel: 'PI insurer name',
    opColInsurer: 'Insurer',
    opPiCoverageLimitLabel: 'Coverage limit (JOD)',
    opColCoverageLimit: 'Coverage limit',
    opPiDeductibleLabel: 'Deductible (JOD)',
    opPiDeductibleHint: 'Optional. It has no minimum.',
    opColDeductible: 'Deductible',
    opPiDeductibleNone: 'Not recorded',
    opExpires: 'Expires',
    opClaimsHistoryLabel: 'claims history summary',
    opColClaimsHistory: 'Claims history',
    opSaveButton: 'Save',
    opEventsHeading: 'PI risk events',
    opEventPolicyIdLabel:
      'PI policy id (optional — defaults to the current one)',
    opEventDescriptionLabel: 'PI risk event description',
    opColSource: 'Source',
    opSourceManual: 'Manual',
    opSourcePolicyCheckingDiscrepancy: 'Policy Checking discrepancy',
    opLogRiskButton: 'Log risk',
    opLogPiButton: 'Log PI policy',
    opLogEventButton: 'Log risk event',
    opSavingButton: 'Saving…',
    opLoading: 'Loading…',
    opNoRisks: 'No risks recorded in the register yet.',
    opNoPiPolicy: 'No Professional Indemnity policy recorded yet.',
    opNoEvents: 'No PI risk events recorded yet.',
    opRegisterLoadError: 'Could not load the risk register — try again.',
    opPiLoadError: 'Could not load the PI policy record — try again.',
    opEventsLoadError: 'Could not load PI risk events — try again.',
    opActionError: 'That action failed — try again.',
    opRefusalAct: 'view the operational risk register',
    opPiRefusalAct: 'view the professional indemnity policy',
    opMitigationRowAria: 'Mitigation',
    opClaimsHistoryRowAria: 'Claims history',
    opEventMitigationAria: 'Mitigation for this event',

    incHeading: 'Incident Management',
    incIntro:
      'A register of information-security and data-protection incidents. Each one is followed through the stages below until it is closed.',
    incTitleLabel: 'Incident title',
    incDescriptionLabel: 'Incident description',
    incColTitle: 'Title',
    incColSeverity: 'Severity',
    incColStatus: 'Status',
    incColClassification: 'Classification',
    incColAction: 'Action',
    incContainmentLogHeading: 'Immediate actions taken',
    incContainDescLabel: 'Describe the immediate containment action',
    incContainDescHint: 'such as isolating a system or disabling an account',
    incImpactAssessmentHeading: 'Initial assessment',
    incTouchesPersonalDataLabel: 'The incident touches personal data',
    incDataCategoriesLabel: 'Data categories',
    incDataCategoriesHint: 'and their classification if known',
    incSubjectsEstimateLabel: 'Approximate number of affected data subjects',
    incSubjectsEstimateHint: 'if it can be estimated',
    incContainButton: 'Contain',
    incAssessButton: 'Assess impact',
    incClassifyMaterialButton: 'Classify Material',
    incClassifyNonMaterialButton: 'Classify Non-Material',
    incCoSignButton: 'Co-sign (Senior Management)',
    incNotifySeniorButton: 'Notify Senior Management',
    incNotifyRegulatorsButton: 'Notify regulators',
    incNotifySubjectsButton: 'Notify affected subjects',
    incRecoverButton: 'Recover',
    incCloseButton: 'Close',
    incReportButton: 'Report incident',
    incSavingButton: 'Saving…',
    incLoading: 'Loading…',
    incNone: 'No incidents recorded yet.',
    incLoadError: 'Could not load incidents — try again.',
    incActionError: 'That action failed — try again.',
    incRefusalAct: 'view and report incidents',
    incStatusReported: 'Reported',
    incStatusContained: 'Contained',
    incStatusImpactAssessed: 'Impact assessed',
    incStatusClassified: 'Classified',
    incStatusNotified: 'Notified',
    incStatusRecovered: 'Recovered',
    incStatusClosed: 'Closed',
    incClassMaterial: 'Material',
    incClassNonMaterial: 'Non-material',
    incClassNotYetClassified: 'Not yet classified',
    incRoleDpo: 'Data Protection Officer',
    incRoleExec: 'Executive Management',
    incRegulatorCbj: 'Central Bank of Jordan',
    incRegulatorNcsc: 'National Cyber Security Centre',
    incRegulatorDataProtectionCouncil: 'Personal Data Protection Council',
    incRootCauseAria: 'Root cause analysis',

    icHeading: 'Internal controls — self-approval audit',
    icIntro:
      'Every maker/checker pair in the schema, scanned live for a row where the maker and checker resolve to the same person. Each pair is already backed by a database constraint that should make this impossible — a clean run is the expected outcome, not a surprise. This also runs automatically every night.',
    icViolationsHeading: 'Self-approval violations found',
    icTruncatedNote:
      '(incomplete result — only the first 20,000 records were scanned)',
    icDormantNote: '(watched, and not yet used)',
    icColEntity: 'Entity',
    icColPair: 'Pair',
    icPairKycRecord: 'Who created the file / who approved it',
    icPairPolicyChecking: 'Who placed the policy / who checked it',
    icPairPolicyCheckingIssuer: 'Who issued the policy / who checked it',
    icPairRefund: 'Who raised the refund / who approved it',
    icPairDisposalBatch:
      'Who nominated it for disposal / who approved it for data protection',
    icPairRetentionScheduleItem:
      'Who set the retention period / who confirmed it as legal counsel',
    icPairDataSharingApproval: 'Who requested the sharing / who approved it',
    icPairDataProcessingAgreement:
      'Who assessed the processor / who approved it for data protection',
    icPairSettlement: 'Who approved the settlement / who approved it second',
    icPairCommissionLedgerEntry:
      'Who requested the commission override / who approved the override',
    icPairRecommendation: 'Who drafted the recommendation / who approved it',
    icPairAccessRecertificationItem:
      'Whose access is reviewed / who reviewed it',
    icPairNeedsAssessmentReview:
      'Who prepared the assessment / who reviewed it',
    icPairNeedsAssessmentApproval:
      'Who prepared the assessment / who approved it',
    icPairNeedsAssessmentReviewApproval:
      'Who reviewed the assessment / who approved it',
    icPairComplaint: 'Who resolved the complaint / who approved its closure',
    icPairDataSubjectRequest: 'Who carried out the request / who closed it',
    icPairIncidentReport:
      'Who classified the incident for data protection / who co-signed from senior management',
    icPairScreeningMatch:
      'Who proposed clearing it as a false match / who approved the proposal',
    icColRecord: 'Record',
    icColUser: 'User',
    icByPair: 'By pair',
    icColRowsChecked: 'Rows checked',
    icColViolations: 'Violations',
    icColDbCheck: 'DB CHECK',
    icNoWriter: 'No application code writes to this model yet.',
    icNone: 'No audit has been run yet — run one to scan every pair.',
    icClean: 'No self-approval violations found. Every pair scanned is clean.',
    icControlsTab: 'Controls',
    icStateHolding: 'Holding',
    icStateBreached: 'Violations',
    icStateDormant: 'Not used yet',
    icControlViolationsInPanel: 'Self-approval violations found in this pair',
    icControlNoViolationsInPanel: 'No violation in this pair.',
    icOrphanViolations:
      '{count} violation(s) belong to no control in this list — tell the system administrator, because the report itself is incomplete.',
    icRunButton: 'Run audit now',
    icRunningButton: 'Running…',
    icPairsScanned: 'Pairs scanned',
    icLoading: 'Loading…',
    // Part 4 step 6 — the self-approval report.
    icDeclaredHeading: 'Declared self-approvals',
    icDeclaredIntro:
      'Occasions where one person performed both halves of an operation that needs two, in an office that has declared this is allowed. Each one carries its reason and the roles the person was acting under. A review of somebody\u2019s own access appears at the top, flagged.',
    icDeclaredOfficeSegregated: 'This office separates duties.',
    icDeclaredOfficeCombined:
      'This office has declared that one person may perform both halves.',
    icDeclaredOfficeDeclaredBy: 'Declared by {who}.',
    icDeclaredOfficeNeverDeclared:
      'Nobody has declared this explicitly — it is the default.',
    icDeclaredEmpty: 'No declared self-approvals.',
    icDeclaredColWhen: 'When',
    icDeclaredColWho: 'Who',
    icDeclaredColPair: 'Operation',
    icDeclaredColRoles: 'Roles granting the approval',
    icDeclaredColReason: 'Recorded reason',
    /* The trailing separator was DROPPED — a strict substring of what shipped, no word
       written. It was there to run into the date beside it in running text; the flag
       sits in a PILL now, where a dangling dash has nothing left to separate and reads
       as a stray stroke. The screenshot is what showed it. */
    icDeclaredAccessFlag: 'Reviewed their own access',
    icDeclaredHatAmbiguous: 'more than one role grants this',
    icDeclaredTruncated: 'Showing the most recent only.',
    icDeclaredLoadError:
      'Could not load the declared self-approvals. Try again.',
    icRunError: 'Could not run the audit — try again.',
    icRefusalAct: 'view the internal controls report',

    iafHeading: 'Internal Audit Findings',
    iafIntro:
      'Record audit findings, track the remediation path, and close once resolved. Only Compliance may record a finding or update its remediation plan; Compliance or a Branch/Department Manager may close it.',
    iafAuditPeriodLabel: 'Audit period label',
    iafAuditPeriodFieldLabel: 'Audit period',
    iafAuditPeriodStartLabel: 'Audit period from',
    iafAuditPeriodEndLabel: 'Audit period to',
    iafAuditPeriodRange: '{from} — {to}',
    iafFindingLabel: 'Finding',
    iafColFinding: 'Finding',
    iafColRemediation: 'Remediation',
    iafRemediationActionLabel: 'remediation action',
    iafColStatus: 'Status',
    iafColAction: 'Action',
    iafSaveRemediationButton: 'Save remediation',
    iafCloseButton: 'Close',
    iafRecordButton: 'Record finding',
    iafSavingButton: 'Saving…',
    iafLoading: 'Loading…',
    iafNone: 'No internal audit findings recorded yet.',
    iafLoadError: 'Could not load internal audit findings — try again.',
    iafActionError: 'That action failed — try again.',
    iafRefusalAct: 'view internal audit findings',
    iafRemediationActionAria: 'Remediation action',

    atHeading: 'Audit Trail',
    atIntro:
      "The External Auditor's read-only lens: logs, document history, and workflow-state transition history for a defined engagement period. Access itself is time-boxed via each user's own account settings, not configured here.",
    atColOccurred: 'Occurred',
    atColAction: 'Action',
    atColEntity: 'Entity',
    atEntityIdSourceHint:
      'Choose it from the list beside this instead of pasting an identifier.',
    atDocumentIdFromTableHint:
      'Choose the document from the audit log: press “Document history” on its row.',
    atWorkflowNeedsBothHint:
      'Choose a record type, then choose the record itself.',
    atDocumentNeedsIdHint: 'Choose the document first.',

    atColUser: 'User',
    atActorLabel: 'Who did it',
    atColSensitive: 'Sensitive',
    atNone: 'No entries.',
    atAuditLogHeading: 'Audit log',
    atWorkflowHistoryHeading: 'Workflow history',
    atDocumentHistoryHeading: 'Document history',
    atColVersions: 'Versions',
    atColVersion: 'Version',
    atColFile: 'File',
    atColCategory: 'Category',
    atColClassification: 'Classification',
    atColUploadedBy: 'Uploaded by',
    atColCreated: 'Created',
    atEntityTypeLabel: 'Entity type',
    atEntityIdLabel: 'Entity id',
    atChooseCustomerLabel: 'Choose the customer',
    atChooseRecordLabel: 'Choose the record',
    atChooseRecordNone: 'Choose',
    atRecordFromLink: 'This record came from the link you opened.',
    atRecordFromLinkClear: 'Choose another record',
    atEntityTypeAny: 'Any type',
    atActionLabel: 'Action',
    atActionAny: 'Any action',
    atFromLabel: 'From',
    atToLabel: 'To',
    atWorkflowEntityTypeLabel: 'Workflow entity type',
    atWorkflowEntityTypeChoose: 'Choose a type…',
    atEntityRef: '{type} number {ref}',
    atEntityTypeUnlabelled: 'record type as stored',
    recordEntityPolicyChecking: 'Policy Checking',
    workflowEntityOpportunity: 'Opportunities',
    workflowEntityEndorsement: 'Endorsements',
    workflowEntityInvoice: 'Invoices',
    atWorkflowEntityIdLabel: 'Workflow entity id',
    atLookUpButton: 'Look up',
    atBrowseButton: 'Browse',
    atLoading: 'Loading…',
    atLogLoadError: 'Could not browse the audit log — try again.',
    atWorkflowLoadError: 'Could not load workflow history — try again.',
    atDocumentLoadError: 'Could not load document history — try again.',
    atAuditLogRefusalAct: 'view the audit trail',
    atWorkflowRefusalAct: 'view the workflow history',
    atDocumentRefusalAct: 'view the document history',
    // OWNER DECISION 138's screen. The Arabic is hers (decision 173 rows 7-12 and decision 123's
    // own line for the three names); the English half is the engineer's.
    officeValuesHeading: 'Figures your office decides',
    officeValuesIntro:
      'These are figures the Instructions defer to a Central Bank decision that has not been issued, so your office enters them itself — each with the reference it rests on and the date it takes effect.',
    officeValuesReminderHeading: 'Your office has to decide these itself',
    officeValuesNotFilled: 'Not entered yet',
    officeValuesFillNow: 'Enter it now',
    officeValuesReminderNote:
      'The office works before they are entered, but they are needed for the whole office to run on what it decided.',
    officeValueCommission: 'Commission calculation bases and ceilings',
    officeValueProfessionalIndemnity:
      'Professional indemnity contract conditions',
    officeValueDefinedBenefit:
      'List of contracts with defined benefits and coverages',
    officeValuesRefusalAct: 'entering the figures your office decides',
    officeValuesLoadError: 'Could not load your office’s figures — try again.',
    officeValuesReference: 'Your office’s reference for the decision',
    officeValuesReferenceHint:
      'A Central Bank decision number, a letter, or a board minute — whatever this figure rests on in your office.',
    officeValuesValue: 'Value',
    officeValuesEffectiveFrom: 'Applies from',
    officeValuesNote: 'Note',
    officeValuesSave: 'Save',
    officeValuesCancel: 'Cancel',
    officeValuesDeclaredBy: 'Entered by {name}',
    officeValuesAllFilled: 'Your office has entered all three figures.',
    officeValuesHistoryIntro:
      'Everything your office entered for this figure, newest first.',
    officeValuesHistoryEmpty: 'Your office has not entered this figure yet.',
    officeValuesHistoryLoadError:
      'Could not load what your office entered for this figure. Try again.',
    officeValuesHistoryLoading: 'Loading what your office entered',
    officeValuesHistoryUntil: 'Applies until',
    officeValuesHistoryOpenEnded: 'No end date',
    officeValuesHistoryInForce: 'In force today',
    officeValuesHistoryClose: 'Close',
    // OWNER DECISION 126 element 8. The Arabic is hers (decision 173 rows 13-16); the English half
    // is the engineer's.
    declaredActsHeading: 'Register of declarations',
    declaredActsIntro:
      'Every action an employee took after a warning citing an article of the Instructions, with the reason they wrote and their acknowledgement. Shown as recorded, and never edited.',
    declaredActsColDate: 'Date',
    declaredActsColEmployee: 'Employee',
    declaredActsColAction: 'Action',
    declaredActsColArticle: 'Article',
    declaredActsColReason: 'Written reason',
    declaredActsColAcknowledgement: 'Acknowledgement',
    declaredActsEmptyInPeriod: 'No declarations were recorded in this period.',
    declaredActsRefusalAct: 'view the register of declarations',
    declaredActsLoadError:
      'Could not load the register of declarations — try again.',
    declaredActsFilterFrom: 'From',
    declaredActsFilterTo: 'To',
    declaredActsFilterEmployee: 'Employee',
    declaredActsFilterArticle: 'Article',
    declaredActsFilterAll: 'All',
    declaredActsFilterApply: 'Filter',
    declaredActsFilterClear: 'Clear the filter',
    declaredActsReportLine:
      'In this period: {العدد} declarations across {العدد} actions.',
    /*
     * ⚠️ THE ARABIC TOKEN NAMES SURVIVE INTO THE ENGLISH, which is decision 172's own device and
     * not an oversight: her placeholder is inside her sentence, so renaming it in either half
     * would mean one `params` shape per language — and a caller whose params depend on the active
     * language is the defect that device exists to avoid. The same is true of row 19 below.
     */
    suspensionStateHeading: 'Suspension state',
    suspensionStateBlocked:
      'Stopped from issuing in the "{الفرع}" insurance branch since {التاريخ}.',
    suspensionStateBlockedBranch:
      'Stopped from issuing from the "{الفرع}" office branch since {التاريخ}.',
    suspensionStateNone: 'No suspension applies to your office.',
    consentTextHeading: 'Consent text',
    consentTextIntro:
      'This is the text shown to a customer before they consent. Your office writes it. Every save publishes a new version that can no longer be changed or removed, and each consent recorded from then on points at the version that was shown at the time.',
    consentTextSectionPurpose: 'Purpose',
    consentTextSectionDataCategories: 'Categories of data covered',
    consentTextSectionSharingParties: 'Parties the data may be shared with',
    consentTextArabicLabel: 'In Arabic',
    consentTextEnglishLabel: 'In English (optional)',
    consentTextPublish: 'Publish a new version',
    consentTextAllSectionsRequired:
      'All three Arabic sections are required before publishing: the purpose, the data categories, and the parties the data may be shared with.',
    consentTextInForce:
      'Version in force: {رقم} — published by {الاسم} on {التاريخ}',
    consentTextSeriesHeading: 'Earlier versions',
    consentTextNoneYet:
      'Your office has not published a consent text yet, so no consents are recorded. Write the three sections and publish the first version.',
    consentTextLoadError: 'The consent text could not be loaded — try again.',
    consentTextRefusalAct: 'write the consent text',
    consentTextEnglishMissing:
      'No English text has been written for this section.',
    consentTextAdminNotice:
      'There is no published consent text for your office. Publish one so staff can record consents.',
    consentBoxProcessing:
      'I consent to {اسم المكتب} processing my personal data for the purpose stated above',
    consentBoxProcessingNote:
      '(This box is entirely separate from any marketing consent, and the two may not be combined)',
    consentBoxMarketing:
      'I consent (optional and separate) to receiving marketing offers and updates by SMS/email',
    consentWithdrawalNote:
      'The data subject may withdraw this consent at any time without affecting any policy in force, using the consent withdrawal form (PRIV-FRM-05).',
    consentOfficeNameMissing:
      "Your office's name is not present in this session, and the consent text names the office. The consent cannot be recorded now — refer to your system administrator.",
    consentChannelLabel: 'How was the consent obtained?',
    consentChannelInPerson: 'In person',
    consentChannelPhone: 'By telephone',
    consentChannelSignedForm: 'By signed form',
    issuedFromBranch: 'Office branch at issue: {الاسم}',
    issuedFromBranchNotRecorded: 'Office branch at issue: not recorded',
    declaredActsNetworkAddress: 'Network address',
    declaredActsTransactionRef: 'Transaction reference',
    declaredActsResponsibility: 'Responsibility',
    declaredActSiteArticle15D:
      'A quote request reached fewer than three insurance companies',
    declaredActSiteArticle19A3:
      'An unpaid premium booked as a debt on the broker, or set off',
    declaredActSiteArticle16Y8: 'A premium collected in the prohibited cases',
    declaredActSitePractisingAfterWithdrawn:
      'Practising after the authorisation was withdrawn',
    declaredActSiteStaffBelowMinimum:
      'Issuing with approved staff below the minimum',
    declaredActSiteManagerIsDpo:
      'The office manager also holds data protection',
    declaredActSiteOnePersonLifeAndGeneral:
      'One person for both life and general',
  },
} as const;
