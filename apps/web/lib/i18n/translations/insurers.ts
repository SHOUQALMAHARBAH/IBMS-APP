// /insurers, /insurers/new, /insurers/[id] — the office's own insurer records.
//
// Wording note that matters more than usual here: an insurer row is two kinds of fact, and the
// copy has to keep them apart. COMPANY-level facts (name, structure, switchboard, website,
// address, lines written) are public knowledge and are what the cross-office directory shows.
// RELATIONSHIP-level facts (credit terms, rating, named contacts) are this office's own commercial
// terms and never cross an office boundary. The headings say so in both languages, because a
// person deciding what to type into a field is the last line of that boundary.
export const INSURERS = {
  AR: {
    // /settings/insurance-lines — the office's own additions to the line vocabulary.
    lineAdminHeading: 'فروع التأمين',
    // The two insurance TYPES art. 3/a names. Here rather than in a screen's own dictionary
    // because `ENUM_LABEL.InsuranceLineCategory` is shared, and a shared label pointing at a
    // screen-specific key is how one wording ends up with two homes.
    insuranceLineCategoryGeneral: 'عام',
    insuranceLineCategoryLife: 'حياة',
    lineAdminIntro:
      'المفردات التي تُصنَّف بها الأعمال. القائمة القياسية منشورة على مستوى المنصة، ' +
      'ويمكن لمكتبك أن يضيف فرع تأمين لا تغطيه — والإضافات وحدها قابلة للتصحيح من هنا.',
    lineAdminStandard: 'قياسي',
    lineAdminOwn: 'إضافة هذا المكتب',
    lineAdminColName: 'الاسم',
    lineAdminColCategory: 'الفئة',
    lineAdminColOrigin: 'المصدر',
    lineAdminColActions: 'إجراءات',
    lineAdminAddHeading: 'إضافة فرع تأمين',
    lineAdminNone: 'لم يُسجَّل أي فرع تأمين بعد.',
    lineAdminNameEn: 'الاسم بالإنجليزية',
    lineAdminNameAr: 'الاسم بالعربية',
    lineAdminCategory: 'الفئة',
    lineAdminBothNamesNote:
      'الاسمان مطلوبان: العربية هي اللغة الأساسية لهذا النظام، واسم فرع التأمين يظهر في ' +
      'مستندات يقرأها العميل.',
    lineAdminNoCodeNote:
      'لا يمكن للمكتب إنشاء رمز لفرع التأمين: الرمز مُعرِّف على مستوى المنصة، ولو أنشأ ' +
      'مكتبان الرمز نفسه لمعنيين مختلفين لأصبح كل تقرير يجمع حسب الرمز خاطئاً.',
    lineAdminAdd: 'إضافة',
    lineAdminEdit: 'تصحيح',
    lineAdminSave: 'حفظ',
    lineAdminCancel: 'إلغاء',
    lineAdminStandardLocked: 'هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب',
    lineAdminAddError: 'تعذّرت إضافة فرع التأمين.',
    lineAdminSaveError: 'تعذّر حفظ التصحيح.',
    lineAdminLoadError: 'تعذّر تحميل فروع التأمين — حاول مرة أخرى.',
    lineAdminRefusalAct: 'إضافة فرع تأمين',
    lineAdminLoading: 'جارٍ التحميل…',
    // page.tsx — the list
    insListHeading: 'شركات التأمين',
    insListIntro:
      'شركات التأمين التي يتعامل معها مكتبك. يمكن تسجيل شركة من الدليل العام، أو شركة ' +
      'لا يعرفها أي دليل — كلتا الحالتين تمرّان من هنا.',
    insListRefusalAct: 'عرض شركات التأمين الخاصة بمكتبك',
    // A 403 has two very different causes and telling a person the wrong one costs them an
    // afternoon: the MFA guard refuses EVERY screen until an authenticator is paired, and it looks
    // identical to a missing permission unless the response code is read.
    insMfaRequired:
      'لم تُسجِّل بعد تطبيق المصادقة، والنظام يمنع كل الشاشات حتى تفعل. هذه ليست مشكلة صلاحيات: افتح «الأمان» من أسفل القائمة الجانبية، وامسح رمز QR بتطبيق مصادقة، وأدخل الرمز المكوَّن من ستة أرقام — ثم عُد إلى هنا.',
    insListLoadError: 'تعذر تحميل شركات التأمين — حاول مرة أخرى.',
    insListEmpty: 'لم يسجّل مكتبك أي شركة تأمين بعد.',
    insListEmptyFiltered: 'لا توجد شركة تأمين مطابقة لهذا البحث.',
    insListLoading: 'جارٍ التحميل…',
    insSearchLabel: 'ابحث بالاسم',
    insSearchButton: 'ابحث',
    insFilterDealing: 'هل يتعامل معها المكتب؟',
    insFilterAll: 'الكل',
    insFilterActive: 'المتعامل معها',
    insFilterInactive: 'غير المتعامل معها',
    insRegisterButton: 'سجّل شركة تأمين',
    /*
     * MESSAGE 74 ROW 4 — «+ إضافة شركة تأمين», HER OWN WORDS from message 70's request.
     *
     * ⛔ NOT A SECOND NAME FOR ONE ACT. `insRegisterButton` («سجّل شركة تأمين») is what the control
     * said while it was a bare link inside the FILTER BAR on `/insurers` — which is why her walk
     * reads «بس في بحث ما في طريقة أضيف اي شركة»: the capability was granted, the control existed,
     * and it was rendered among the search controls where a reader looking for «add» does not look.
     *
     * ⟶ The act gets the name she gave it, on both screens, at the top edge (195/2: the create
     *   button above, on the edge, and its name says its act). The old key is kept unrendered on
     *   the `oppListCustomerLabel` precedent.
     */
    insAddCompanyButton: '+ إضافة شركة تأمين',
    insLinesLabel: 'فروع التأمين',
    insLinesNone: 'لم تُحدَّد فروع تأمين بعد',
    insOfficeLocalBadge: 'مُسجَّلة محلياً',
    insOfficeLocalExplain:
      'سجّل مكتبك هذه الشركة بنفسه؛ فهي ليست في الدليل العام، واسمها يمكن لمكتبك تصحيحه.',
    insOfficeLineBadge: 'فرع تأمين أضافه مكتبك',
    // The three company structures. Not in enums.ts because they had no UI until this screen —
    // and a `t()` call built by string concatenation would have hidden that from the compiler.
    insStructureConventional: 'تقليدي',
    insStructureTakaful: 'تكافلي',
    insStructureTakafulWindow: 'نافذة تكافلية',

    // new/page.tsx — registration
    insNewHeading: 'تسجيل شركة تأمين',
    insNewIntro:
      'اختر شركة من الدليل العام، أو سجّل شركة لا يعرفها أي دليل. المسار واحد فقط لكل تسجيل.',
    insNewPathLabel: 'مصدر هوية الشركة',
    insNewPathMaster: 'من الدليل العام',
    insNewPathLocal: 'شركة يعرفها مكتبي فقط',
    insNewMasterLabel: 'الشركة في الدليل',
    insNewMasterChoose: 'اختر شركة…',
    insNewMasterUnavailable:
      'الدليل العام غير متاح لك، لذا يبقى التسجيل المحلي هو المسار المتوفر.',
    insNewLegalNameLabel: 'الاسم القانوني (إنجليزي)',
    insNewLegalNameArLabel: 'الاسم القانوني (عربي)',
    insNewStructureLabel: 'هيكل الشركة',
    insNewStructureChoose: 'اختر هيكلاً…',
    insNewCompanyHeading: 'بيانات الشركة',
    insNewCompanyIntro:
      'معلومات عامة عن الشركة. هذه هي المجموعة الوحيدة التي يظهرها الدليل للمكاتب الأخرى.',
    insNewPhoneLabel: 'هاتف الشركة',
    insNewEmailLabel: 'بريد الشركة',
    insNewWebsiteLabel: 'الموقع الإلكتروني',
    insNewAddressLabel: 'عنوان المراسلات',
    insNewRelationshipHeading: 'شروط مكتبك وجهات الاتصال',
    insNewRelationshipIntro:
      'خاصة بمكتبك ولا تعبر حدود المكاتب أبداً: لا يظهر أي منها في الدليل.',
    insNewCreditTermsLabel: 'مدة السداد (أيام)',
    insNewRatingLabel: 'التصنيف المالي',
    insNewRatingAsOfLabel: 'تاريخ التصنيف المالي',
    insNewRfqContactLabel: 'جهة اتصال طلبات الأسعار',
    insNewRfqEmailLabel: 'بريد جهة اتصال طلبات الأسعار',
    insNewClaimsContactLabel: 'جهة اتصال المطالبات',
    insNewClaimsEmailLabel: 'بريد جهة اتصال المطالبات',
    insNewSubmitButton: 'سجّل',
    insNewSavingButton: 'جارٍ الحفظ…',
    insNewRefusalAct: 'تسجيل شركة تأمين',
    insNewError: 'تعذر إكمال التسجيل.',

    // [id]/page.tsx — detail
    insDetailNotFound: 'تعذر العثور على شركة التأمين هذه.',
    /* MESSAGE 75 ROW 2 — owner decision 204 ruling 2, the insurer's form per line. */
    insFormsHeading: 'نماذج الشركة',
    insFormsIntro:
      'هنا نماذجُ هذه الشركةِ لكلِّ فرعِ تأمين، كما تُرسِلُها هي. يُدخِلُها مكتبُك مرّةً، وتُعبَّأ وقتَ طلبِ العرض.',
    insFormsNewForm: '+ نموذج جديد',
    insFormsEmpty:
      'لم يُدخَل بعدُ أيُّ نموذجٍ لهذه الشركة. أضِف نموذجاً لفرعِ تأمينٍ من الزرِّ أعلاه.',
    insFormsVersion: 'نسخة',
    insFormsSeeFields: 'اعرض الحقول',
    insFormsFieldCount: 'عدد الحقول:',
    insFormsColLabel: 'اسم الحقل',
    insFormsColLabelEn: 'الاسم بالإنجليزية (اختياري)',
    insFormsColType: 'نوع القيمة',
    insFormsColRequired: 'إلزاميّ',
    insFormsRequiredYes: 'نعم',
    insFormsRequiredNo: 'لا',
    insFormsLineLabel: 'فرع التأمين',
    insFormsLinePlaceholder: 'اختر فرع تأمين',
    insFormsSourceRefLabel: 'مرجع المستند الذي أُخِذ منه النموذج',
    insFormsFieldsHint:
      'اكتب حقولَ النموذجِ كما هي في ورقةِ الشركة. وكلُّ حفظٍ يُنشئ نسخةً جديدةً ولا يُعدِّل السابقة، فما قُدِّم على نسخةٍ قديمةٍ يبقى كما كان.',
    insFormsResolvedOffice:
      'لمكتبك نموذجٌ خاصٌّ بهذا الفرع. والحفظُ يُنشئ نسخةً جديدةً ولا يُلغي السابقة.',
    insFormsResolvedShared:
      'لا نموذجَ لمكتبك في هذا الفرع، ويُستعمَل النموذجُ المشتركُ من سجلِّ الشركات بدلاً منه. وحفظُك هنا يُقدَّم عليه في تقديماتِ مكتبك وحدَه.',
    insFormsResolvedNone:
      'لا نموذجَ لهذا الفرع، لا خاصٌّ بمكتبك ولا مشترك. فما يُقدَّم يعتمدُ على الحقولِ العامّةِ المجموعةِ في طلبِ العرض.',
    insFormsAddField: '+ حقل',
    insFormsRemoveField: 'احذف',
    insFormsTypeText: 'نصّ',
    insFormsTypeNumber: 'رقم',
    insFormsTypeDate: 'تاريخ',
    insFormsTypeEnum: 'اختيار من قائمة',
    insFormsTypeBoolean: 'نعم/لا',
    insFormsLoadError:
      'تعذّر عرضُ نماذجِ هذه الشركة. حدّث الصفحة لإعادة المحاولة.',
    insFormsSaveError: 'تعذّر حفظُ النموذج.',
    insDetailCompanyHeading: 'بيانات الشركة',
    insDetailRelationshipHeading: 'شروط مكتبك وجهات الاتصال',
    insDetailRelationshipNote: 'لا يعبر أي من هذه الحقول حدود المكاتب.',
    insDetailStructureLabel: 'الهيكل',
    insDetailPhoneLabel: 'الهاتف',
    insDetailEmailLabel: 'البريد الإلكتروني',
    insDetailWebsiteLabel: 'الموقع',
    insDetailAddressLabel: 'عنوان المراسلات',
    insDetailRestDaysLabel: 'أيام عطلة الشركة',
    insDetailRestDaysUnknown:
      'غير مسجّلة — تُحسَب مهلة ردّها على أيام عمل مكتبك.',
    insDetailCreditTermsLabel: 'مدة السداد',
    insDetailCreditTermsDays: '{days} يوماً',
    /*
     * MESSAGE 74 ROW 7i — WHOSE scale the grade is on.
     *
     * 🔴 The product had the column and no control, so every rating was a bare symbol: an «A»
     * from AM Best is its THIRD grade and an «A» from S&P is its SIXTH. ⛔ No new Arabic —
     * «جهة التصنيف» is `RATING_AGENCIES`' own description vocabulary, and this is its label.
     */
    insDetailRatingAgencyLabel: 'جهة التصنيف',
    /*
     * 🔴 MESSAGE 74 ROW 7i — THE REFUSAL THE AGENCY PICKER CREATED, written under decision 180
     * ruling 1 and recorded in `docs/arabic-written-by-engineer.md` §٤٤.
     *
     * Changing the agency clears the grade in the FORM and cannot clear it on the SERVER: this
     * panel reads a blank field as «leave it alone» (there is no wire value meaning «remove
     * this» — clearing a rating is its own route). So a save in that state would store the new
     * agency beside the OLD agency's symbol — «Aaa» under Fitch — which is this row's own defect
     * wearing a picker.
     *
     * ⟶ The save is blocked and the sentence says what happened and what to do, which is what
     *   ruling 1 asks of an engineer-written refusal.
     */
    insRatingRechooseOnScaleChange:
      'غيّرتَ جهةَ التصنيف، ودرجاتُ كلِّ جهةٍ سلَّمٌ خاصٌّ بها. اختر الدرجةَ من سلَّم الجهة الجديدة قبل الحفظ.',
    insDetailRatingLabel: 'التصنيف المالي',

    // DECISION 93's OTHER HALF, RENDERED. The api has always sent
    // `financialStrengthRatingAsOf` and the screen dropped it, so a solvency judgement showed with
    // no date on it — and the whole reason the clear control removes BOTH fields together is that a
    // rating attributed to a month that has passed is the defect. DERIVED, not written: the
    // parentheses-and-placeholder shape from `dcmpScanAsOf`, the words from `dashAsOf`.
    insDetailRatingAsOf: '(كما في {at})',
    insDetailRfqContactLabel: 'جهة اتصال طلبات الأسعار',
    insDetailClaimsContactLabel: 'جهة اتصال المطالبات',
    insDetailUnderwriterLabel: 'جهة الاكتتاب',
    insDetailRegisteredLabel: 'تاريخ التسجيل',
    insDetailEmptyField: '—',
    /*
     * MODULE 5, OWNER DECISION 211 — the agreement tab, the broker-relations contact and the
     * update trail. FIELD NAMES ARE THE V5 DICTIONARY'S, byte for byte, wherever it has one
     * (`docs/forms/broker-insurer-field-dictionary.md`, the agreement sheet and fields 25–27);
     * the four settlement cycles are the owner's own list (answer 4). Every other sentence here
     * is engineer-written under decision 191 and registered in
     * `docs/arabic-written-by-engineer.md` §٥٤.
     */
    insAgrTab: 'الاتفاقية',
    insAgrIntro:
      'اتفاقية مكتبك مع هذه الشركة ومُددها. كلُّ تعديلٍ يُضاف سطراً مؤرَّخاً ولا يمحو ما قبله.',
    insAgrNone: 'لم تُسجَّل اتفاقية مع هذه الشركة بعد.',
    insAgrNotRecorded: 'لم تُسجَّل',
    insAgrRecordedSince: 'مسجَّلة منذ {from}',
    insAgrReferenceLabel: 'الرقم المرجعي للاتفاقية',
    insAgrStartsLabel: 'تاريخ البداية',
    insAgrEndsLabel: 'تاريخ الانتهاء',
    insAgrStatusLabel: 'حالة الاتفاقية',
    insAgrStatusInEffect: 'سارية',
    insAgrStatusEnded: 'منتهية',
    insAgrSignedFileLabel: 'نسخة العقد الموقّع',
    insAgrSignedFileHint:
      'اختياري. اكتب أين تُحفَظ النسخة الورقية الموقّعة: رقم الملف أو مكانه. والملف نفسه يُرفَع من تبويب الاتفاقية.',
    insAgrCollectionByLabel: 'جهة تحصيل القسط',
    insAgrCollectionBroker: 'الوسيط',
    insAgrCollectionInsurer: 'شركة التأمين',
    insAgrRemittanceDaysLabel: 'مدة تحويل الأقساط (أيام)',
    insAgrRemittanceBasisLabel: 'أساس احتساب مدة التوريد',
    insAgrBasisCollection: 'من تاريخ تحصيل القسط من العميل',
    insAgrBasisMonthEnd: 'من نهاية الشهر',
    insAgrMaxCreditLabel: 'الحد الأقصى لمدة الائتمان الممنوحة للعميل (أيام)',
    insAgrQuoteResponseLabel: 'مدّة ردّها على طلب السعر (أيام عمل)',
    insAgrQuoteResponseHint:
      'إن تُركت فارغة سرت على هذه الشركة المدّةُ العامّة للمكتب من جدول المُدد.',
    insAgrCommissionPaymentLabel: 'مدّة سداد العمولة (أيام)',
    insAgrSettlementCycleLabel: 'دورة تسوية العمولة',
    insAgrCycleMonthly: 'شهرية',
    insAgrCycleQuarterly: 'كل ثلاثة أشهر',
    insAgrCycleSemiAnnual: 'كل ستة أشهر',
    insAgrCycleAnnual: 'سنوية',
    insAgrUnset: 'لم تُحدَّد',
    insAgrDays: '{days} يوماً',
    insAgrWorkingDays: '{days} يوم عمل',
    insAgrRecordButton: '+ تسجيل الاتفاقية',
    insAgrChangeButton: 'تعديل الاتفاقية',
    insAgrPanelHeading: 'اتفاقية المكتب مع الشركة',
    insAgrPanelNote:
      'لا بندَ هنا إلزاميّ. ما تحفظه يصير السطرَ الساري، والسطرُ السابق يبقى في سجلّ التغييرات.',
    insAgrChangeNoteLabel: 'سبب التعديل',
    insAgrChangeNoteHint: 'اختياري. يظهر في سجلّ التغييرات.',
    insAgrSaveError: 'تعذّر حفظ الاتفاقية — حاول مرة أخرى.',
    insAgrLoadError: 'تعذّر تحميل الاتفاقية — حاول مرة أخرى.',
    insAgrRefusalAct: 'عرض اتفاقية المكتب مع الشركة',
    insAgrHistoryHeading: 'سجلّ التغييرات',
    insAgrHistoryNone: 'لا تغييرات سابقة.',
    insAgrHistoryRange: 'من {from} إلى {to}',
    insAgrDpaHeading: 'اتفاقية معالجة البيانات',
    insAgrDpaInForce: 'سارية. وُقّعت في {signed}.',
    insAgrDpaInForceUntil: 'سارية. وُقّعت في {signed} وتنتهي في {expires}.',
    insAgrDpaNotInForce:
      'لا اتفاقية معالجة بيانات سارية مع هذه الشركة. سُجِّل ذلك، ولا يمنع أيَّ عمل.',
    insAgrDpaNoVendor:
      'هذه الشركة غير مسجَّلة في سجلّ المورّدين، فلا اتفاقية معالجة بيانات لها. سُجِّل ذلك، ولا يمنع أيَّ عمل.',
    /* MODULE 5, LAST PART — owner decisions 215 (Word forms, the signed copy) and 217 («موقوفة»). */
    insWordIntro:
      'عندك نموذج الشركة ملف Word؟ ارفعه فيقترح النظام حقوله، ثم راجعها وصحّحها قبل الحفظ. لا يُحفَظ شيء قبل مراجعتك.',
    insWordChoose:
      'اختيار ملف Word',
    insWordFileAria:
      'ملف Word لنموذج الشركة',
    insWordReading:
      'جارٍ قراءة الملف…',
    insWordProposed:
      'قرأنا «{file}» واقترحنا {count} حقلاً. راجع الأسماء والأنواع والترتيب، وصحّح أو أضف أو احذف، ثم احفظ.',
    insWordCapped:
      'في الملف {found} خانة، والنموذج الواحد يحمل {kept} حقلاً على الأكثر. اقترحنا أول {kept} حقلاً بترتيبها في الملف، وما بعدها لم يُقترَح. قسّم النموذج إلى أكثر من ملف إن احتجت الباقي.',
    insWordNoFields:
      'لم نتعرّف على أيّ حقل في «{file}»، فأدخل الحقول يدوياً، وسيُحفَظ الملف مع النموذج.',
    insWordUnrecHeading:
      'ما لم نتعرّف عليه في الملف',
    insWordUnrecLabelNoSpace:
      'سطر يبدو سؤالاً ولا مكان للإجابة بعده',
    insWordUnrecRepeatingTable:
      'جدول بصفوف متكرّرة — اقترحنا أعمدته حقولاً مرّة واحدة',
    insWordUnrecPicture:
      'صور — لا نقرأ ما بداخل الصور',
    insWordUnrecTextBox:
      'مربّعات نصّ — لا نقرأ ما بداخلها',
    insWordUnrecCount:
      'العدد: {count}',
    insWordAttached:
      'الملف المرفق: {file}',
    insWordRemoveFile:
      'إزالة الملف',
    insWordDownload:
      'تنزيل ملف Word الأصلي',
    insWordDownloadError:
      'تعذّر تنزيل الملف — حاول مرة أخرى.',
    insWordReadError:
      'تعذّرت قراءة الملف — حاول مرة أخرى.',
    insWordSourceFile:
      'ملف Word الأصلي:',
    insFormsOptionsLabel:
      'الخيارات (تفصل بينها فاصلة)',
    insFormsMoveUp:
      'إلى أعلى',
    insFormsMoveDown:
      'إلى أسفل',
    insAgrSuspended:
      'موقوفة',
    insListAgreementSuspended:
      'الاتفاقية موقوفة',
    insAgrSuspendedWarning:
      'هذه الاتفاقية موقوفة. الإيقاف تنبيه ولا يمنع أيّ عمل.',
    insAgrSuspensionReason:
      'سبب الإيقاف',
    insAgrSuspendButton:
      'إيقاف الاتفاقية',
    insAgrLiftButton:
      'رفع الإيقاف',
    insAgrSuspendPanelNote:
      'الإيقاف يُسجَّل صفّاً جديداً بتاريخه في سجلّ التغييرات، ويظهر «موقوفة» هنا وفي قائمة الشركات. هو تنبيه ولا يمنع أيّ عمل.',
    insAgrLiftPanelNote:
      'رفع الإيقاف يُسجَّل صفّاً جديداً بتاريخه في سجلّ التغييرات.',
    insAgrSuspendReasonLabel:
      'سبب الإيقاف',
    insAgrLiftReasonLabel:
      'سبب رفع الإيقاف',
    insAgrHistorySuspended:
      'أُوقفت الاتفاقية. السبب:',
    insAgrHistoryLifted:
      'رُفع الإيقاف. السبب:',
    insAgrSuspendError:
      'تعذّر إيقاف الاتفاقية — حاول مرة أخرى.',
    insAgrLiftError:
      'تعذّر رفع الإيقاف — حاول مرة أخرى.',
    /*
     * MODULE 19 PART 1, WHAT WAS LEFT, ITEM 1 — linking an office's record to a registered
     * company. Engineer-written (decision 191: labels from the act; 180/1: the two error
     * sentences), registered in docs/arabic-written-by-engineer.md §٥٩.
     */
    insLinkHeading: 'الربط بشركة تأمين مسجَّلة',
    insLinkNotLinked:
      'هذا السجل غير مربوط بشركة مسجَّلة: تفاصيل الشركة هنا من تسجيل مكتبك، وطلبات عروض الأسعار إليها تُسلَّم بملف يُنزَّل.',
    insLinkLinkedTo: 'مربوط بالشركة المسجَّلة',
    insLinkButton: 'ربط بشركة مسجَّلة',
    insLinkPickLabel: 'الشركة المسجَّلة',
    insLinkNoCompanies: 'لا توجد شركة تأمين مسجَّلة يمكن الربط بها.',
    insLinkChosen: 'الشركة المختارة — تأكَّد من رقم تسجيلها قبل الربط',
    insLinkNumberNotRecorded: 'لم يُسجَّل',
    insLinkWhatChanges:
      'بعد الربط: تفاصيل الشركة الخاصّة — اسمها وهاتفها وبريدها وموقعها وعنوانها — تجيب عنها الشركة نفسها ولا تُعدَّل من هنا، وطلبات عروض الأسعار الجديدة إليها تُرسَل عبر البوابة. الطلب المفتوح يبقى على الطريق الذي أُرسل به.',
    insLinkConfirmButton: 'تأكيد الربط',
    insLinkError: 'تعذّر ربط السجل بالشركة — حاول مرة أخرى.',
    insLinkChooseFirst: 'اختر الشركة المسجَّلة أولاً.',
    insUnlinkButton: 'فكّ الربط',
    insUnlinkHeading: 'فكّ الربط بالشركة المسجَّلة',
    insUnlinkWhatChanges:
      'بعد فكّ الربط: تعود تفاصيل الشركة إلى ما سجّله مكتبك، وطلبات عروض الأسعار الجديدة إليها تُسلَّم بملف يُنزَّل. الطلب الذي أُرسل عبر البوابة يبقى عليها.',
    insUnlinkReasonLabel: 'سبب فكّ الربط',
    insUnlinkReasonTooShort: 'اكتب سبب فكّ الربط في عشرة أحرف على الأقل.',
    insUnlinkConfirmButton: 'تأكيد فكّ الربط',
    insUnlinkError: 'تعذّر فكّ الربط — حاول مرة أخرى.',
    insAgrSignedCopyLabel:
      'ملف العقد الموقّع',
    insAgrSignedCopyNone:
      'لم يُرفَع ملف',
    insAgrSignedCopyUpload:
      'رفع ملف العقد الموقّع',
    insAgrSignedCopyReplace:
      'استبدال ملف العقد الموقّع',
    insAgrSignedCopyHint:
      'ملف PDF أو صورة، حتى 2 ميغابايت. كلّ رفع يُسجَّل صفّاً جديداً في سجلّ التغييرات.',
    insAgrSignedCopyFileAria:
      'ملف العقد الموقّع',
    insAgrSignedCopyDownload:
      'تنزيل الملف',
    insAgrSignedCopyUploadError:
      'تعذّر رفع الملف — حاول مرة أخرى.',
    insAgrSignedCopyDownloadError:
      'تعذّر تنزيل الملف — حاول مرة أخرى.',
    insAgrDpaOpenVendor: 'فتح سجلّ المورّد',
    insAgrDpaRegisterVendor: 'تسجيل الشركة في سجلّ المورّدين',
    insAgrDpaRegisterError: 'تعذّر تسجيل الشركة في سجلّ المورّدين — حاول مرة أخرى.',
    insAgrRatesNote:
      'تظهر النسب هنا لأنك تحمل صلاحية قراءتها. تعديلها من شاشة نسب العمولة.',
    insBrokerRelationsHeading: 'علاقات الوسطاء',
    insBrokerRelationsNameLabel: 'اسم مسؤول علاقات الوسطاء',
    insBrokerRelationsEmailLabel: 'بريد مسؤول علاقات الوسطاء',
    insBrokerRelationsPhoneLabel: 'هاتف مسؤول علاقات الوسطاء',
    insRestDaysHint:
      'أيام إغلاق الشركة الأسبوعية. تُحسَب عليها مهلةُ ردّها على طلب السعر.',
    insDetailUpdatedLabel: 'آخر تعديل',
    insDetailNeverUpdated: 'لم يُعدَّل منذ تسجيله',

    // deactivation / reactivation
    insDeactivateButton: 'أوقف التعامل',
    insReactivateButton: 'أعد التعامل',
    insImpactHeading: 'ما سيتأثر',
    insImpactIntro:
      'لا يُلغى أي من هذه الالتزامات ولا يتوقف: إيقاف التعامل يمنع العمل الجديد فقط، ' +
      'ويُسجَّل مع هذه الأرقام كما هي الآن.',
    insImpactInForce: 'وثائق سارية',
    insImpactInIssuance: 'وثائق ما زالت الشركة مطالبة بإجراء فيها',
    insImpactRenewals: 'حالات تجديد مفتوحة',
    insImpactRfqs: 'طلبات أسعار لم تُجَب',
    insImpactInvoices: 'فواتير غير مسددة',
    insImpactLoading: 'جارٍ حساب الأثر…',
    insImpactError: 'تعذر حساب الأثر.',
    insDeactivateReasonLabel: 'السبب',
    insDeactivateReasonRequired: 'السبب مطلوب لإيقاف التعامل.',
    insDeactivateConfirmButton: 'أكّد إيقاف التعامل',
    insReactivateReasonLabel: 'السبب (اختياري)',
    insReactivateConfirmButton: 'أكّد إعادة التعامل',
    insStatusCancelButton: 'إلغاء',
    insStatusBusyButton: 'جارٍ التنفيذ…',
    insStatusError: 'تعذر تغيير حالة التعامل.',
    insDeactivatedNotice: 'أوقف مكتبك التعامل مع هذه الشركة.',

    // directory/page.tsx — the cross-office directory
    insDirHeading: 'دليل شركات التأمين',
    insDirIntro:
      'كل شركة سجّلها أي مكتب على المنصة، مدخل واحد لكل شركة. للعثور على من يكتب تغطية ' +
      'لا يكتبها أحد على قائمة مكتبك — ولا يذكر الدليل أبداً أي مكتب يتعامل مع أي شركة.',
    insDirBoundaryNote:
      'يُظهر الدليل بيانات الشركة العامة فقط: لا شروط سداد، ولا تصنيفاً، ولا جهات اتصال خاصة بمكتب، ' +
      'ولا أي إشارة إلى المكاتب الأخرى.',
    insDirRefusalAct: 'البحث في دليل شركات التأمين المشترك بين المكاتب',
    insDirLoadError: 'تعذر تحميل الدليل — حاول مرة أخرى.',
    insDirSearchLabel: 'ابحث باسم الشركة',
    insDirLineLabel: 'فرع التأمين',
    insDirLineAny: 'أي فرع تأمين',
    insDirSearchButton: 'ابحث',
    insDirEmpty: 'لا توجد شركة مطابقة.',
    insDirEmptyForLine: 'لم يسجّل أي مكتب شركة تكتب فرع التأمين هذا.',
    insDirLoading: 'جارٍ التحميل…',
    insDirTotal: '{count} شركة',
    insDirNoContact: 'لم تُسجَّل بيانات اتصال.',
    insDirUnknownLine:
      'رفض الدليل فرع التأمين هذا لأنه ليس في الفهرس المُدار. هذا ليس نتيجة فارغة: اختر فرع تأمين من القائمة.',
  },
  EN: {
    // /settings/insurance-lines — the office's own additions to the line vocabulary.
    lineAdminHeading: 'Lines of business',
    insuranceLineCategoryGeneral: 'General',
    insuranceLineCategoryLife: 'Life',
    lineAdminIntro:
      'The vocabulary business is classified by. The standard list is published ' +
      'platform-wide; your office can add a line it does not cover — and only your ' +
      "office's own additions can be corrected here.",
    lineAdminStandard: 'Standard',
    lineAdminOwn: "This office's addition",
    lineAdminColName: 'Name',
    lineAdminColCategory: 'Category',
    lineAdminColOrigin: 'Origin',
    lineAdminColActions: 'Actions',
    lineAdminAddHeading: 'Add a line of business',
    lineAdminNone: 'No lines of business recorded yet.',
    lineAdminNameEn: 'Name (English)',
    lineAdminNameAr: 'Name (Arabic)',
    lineAdminCategory: 'Category',
    lineAdminBothNamesNote:
      "Both names are required: Arabic is this system's primary language, and a line " +
      'name appears on documents a client reads.',
    lineAdminNoCodeNote:
      'An office cannot mint a line CODE: a code is a platform-wide identifier, and ' +
      'two offices inventing the same code for different things would make every ' +
      'report that groups by code wrong.',
    lineAdminAdd: 'Add',
    lineAdminEdit: 'Correct',
    lineAdminSave: 'Save',
    lineAdminCancel: 'Cancel',
    lineAdminStandardLocked:
      'This is a standard line, managed by the system provider; it is not edited by the office.',
    lineAdminAddError: 'Could not add that line.',
    lineAdminSaveError: 'Could not save the correction.',
    lineAdminLoadError: 'Could not load the lines of business — try again.',
    lineAdminRefusalAct: 'add a line of business',
    lineAdminLoading: 'Loading…',
    // page.tsx — the list
    insListHeading: 'Insurers',
    insListIntro:
      "The insurance companies your office deals with. You can register one from the shared " +
      'catalogue, or one no catalogue has heard of — both paths run through here.',
    insListRefusalAct: "view this office's insurers",
    insMfaRequired:
      'You have not paired an authenticator app yet, and the system blocks every screen until you do. This is NOT a permissions problem: open Security at the bottom of the sidebar, scan the QR code with an authenticator app, enter the six-digit code — then come back here.',
    insListLoadError: 'Could not load insurers — try again.',
    insListEmpty: 'Your office has not registered an insurer yet.',
    insListEmptyFiltered: 'No insurer matches that search.',
    insListLoading: 'Loading…',
    insSearchLabel: 'Search by name',
    insSearchButton: 'Search',
    insFilterDealing: 'Does the office deal with it?',
    insFilterAll: 'All',
    insFilterActive: 'In play',
    insFilterInactive: 'Not dealt with',
    insRegisterButton: 'Register an insurer',
    insAddCompanyButton: '+ Add an insurer',
    insLinesLabel: 'Lines written',
    insLinesNone: 'No lines recorded yet',
    insOfficeLocalBadge: 'Registered locally',
    insOfficeLocalExplain:
      "Your office registered this company itself — it is in no shared catalogue, and its name is your office's to correct.",
    insOfficeLineBadge: 'Your office added this line',
    insStructureConventional: 'Conventional',
    insStructureTakaful: 'Takaful',
    insStructureTakafulWindow: 'Takaful window',

    // new/page.tsx — registration
    insNewHeading: 'Register an insurer',
    insNewIntro:
      'Pick a company from the shared catalogue, or register one no catalogue has heard of. One path per registration, never both.',
    insNewPathLabel: "Where the company's identity comes from",
    insNewPathMaster: 'The shared catalogue',
    insNewPathLocal: 'A company only my office knows',
    insNewMasterLabel: 'Company in the catalogue',
    insNewMasterChoose: 'Choose a company…',
    insNewMasterUnavailable:
      'The shared catalogue is not available to you, so local registration is the path you have.',
    insNewLegalNameLabel: 'Legal name (English)',
    insNewLegalNameArLabel: 'Legal name (Arabic)',
    insNewStructureLabel: 'Company structure',
    insNewStructureChoose: 'Choose a structure…',
    insNewCompanyHeading: 'Company details',
    insNewCompanyIntro:
      'Public facts about the company. This is the only group the cross-office directory shows.',
    insNewPhoneLabel: 'Company phone',
    insNewEmailLabel: 'Company email',
    insNewWebsiteLabel: 'Website',
    insNewAddressLabel: 'Correspondence address',
    insNewRelationshipHeading: "Your office's terms and contacts",
    insNewRelationshipIntro:
      'Yours alone, and it never crosses an office boundary: none of it appears in the directory.',
    insNewCreditTermsLabel: 'Credit terms (days)',
    insNewRatingLabel: 'Financial strength rating',
    insNewRatingAsOfLabel: 'Financial strength rating date',
    insNewRfqContactLabel: 'RFQ contact',
    insNewRfqEmailLabel: 'RFQ contact email',
    insNewClaimsContactLabel: 'Claims contact',
    insNewClaimsEmailLabel: 'Claims contact email',
    insNewSubmitButton: 'Register',
    insNewSavingButton: 'Saving…',
    insNewRefusalAct: 'register an insurer',
    insNewError: 'Could not complete the registration.',

    // [id]/page.tsx — detail
    insDetailNotFound: 'Could not find that insurer.',
    /* MESSAGE 75 ROW 2 — owner decision 204 ruling 2. */
    insFormsHeading: 'Company forms',
    insFormsIntro:
      "This company's own submission form for each insurance line, as it sends it. Your office enters it once; it is filled in at quote time.",
    insFormsNewForm: '+ New form',
    insFormsEmpty:
      'No form has been entered for this company yet. Add one for an insurance line from the button above.',
    insFormsVersion: 'Version',
    insFormsSeeFields: 'Show the fields',
    insFormsFieldCount: 'Fields:',
    insFormsColLabel: 'Field name (Arabic)',
    insFormsColLabelEn: 'Name in English (optional)',
    insFormsColType: 'Value type',
    insFormsColRequired: 'Required',
    insFormsRequiredYes: 'Yes',
    insFormsRequiredNo: 'No',
    insFormsLineLabel: 'Insurance line',
    insFormsLinePlaceholder: 'Choose an insurance line',
    insFormsSourceRefLabel: 'Reference for the document this form came from',
    insFormsFieldsHint:
      "Enter the form's fields as they appear on the company's paper. Every save creates a NEW VERSION and never edits the previous one, so anything already submitted against an older version stays as it was.",
    insFormsResolvedOffice:
      "Your office has its own form for this line. Saving creates a NEW VERSION and does not remove the previous one.",
    insFormsResolvedShared:
      "Your office has no form for this line, so the shared form from the companies register is used instead. Saving here takes precedence over it for your office's submissions only.",
    insFormsResolvedNone:
      'There is no form for this line — neither your office\'s nor a shared one. Submissions fall back to the general fields collected at quote request.',
    insFormsAddField: '+ Field',
    insFormsRemoveField: 'Remove',
    insFormsTypeText: 'Text',
    insFormsTypeNumber: 'Number',
    insFormsTypeDate: 'Date',
    insFormsTypeEnum: 'Choice from a list',
    insFormsTypeBoolean: 'Yes/No',
    insFormsLoadError:
      "This company's forms could not be shown. Refresh the page to try again.",
    insFormsSaveError: 'The form could not be saved.',
    insDetailCompanyHeading: 'Company details',
    insDetailRelationshipHeading: "Your office's terms and contacts",
    insDetailRelationshipNote: 'None of these fields crosses an office boundary.',
    insDetailStructureLabel: 'Structure',
    insDetailPhoneLabel: 'Phone',
    insDetailEmailLabel: 'Email',
    insDetailWebsiteLabel: 'Website',
    insDetailAddressLabel: 'Correspondence address',
    insDetailRestDaysLabel: 'Company rest days',
    insDetailRestDaysUnknown:
      "Not recorded — its reply deadline counts on your office's working days.",
    insDetailCreditTermsLabel: 'Credit terms',
    insDetailCreditTermsDays: '{days} days',
    insDetailRatingAgencyLabel: 'Rating agency',
    insRatingRechooseOnScaleChange:
      'You changed the rating agency, and each agency has its own scale. Choose the grade on the new scale before saving.',
    insDetailRatingLabel: 'Financial strength',
    insDetailRatingAsOf: '(as of {at})',
    insDetailRfqContactLabel: 'RFQ contact',
    insDetailClaimsContactLabel: 'Claims contact',
    insDetailUnderwriterLabel: 'Underwriter contact',
    insDetailRegisteredLabel: 'Registered',
    insDetailEmptyField: '—',
    // Module 5, owner decision 211 — the agreement tab, the broker-relations contact, the trail.
    insAgrTab: 'Agreement',
    insAgrIntro:
      "Your office's agreement with this company and its durations. A change adds a dated row and never erases the one before it.",
    insAgrNone: 'No agreement with this company has been recorded yet.',
    insAgrNotRecorded: 'Not recorded',
    insAgrRecordedSince: 'Recorded since {from}',
    insAgrReferenceLabel: 'Agreement reference number',
    insAgrStartsLabel: 'Start date',
    insAgrEndsLabel: 'End date',
    insAgrStatusLabel: 'Agreement status',
    insAgrStatusInEffect: 'In effect',
    insAgrStatusEnded: 'Ended',
    insAgrSignedFileLabel: 'Signed contract copy',
    insAgrSignedFileHint:
      'Optional. Write where the signed paper copy is kept: its file number or location. The file itself is uploaded from the agreement tab.',
    insAgrCollectionByLabel: 'Premium collected by',
    insAgrCollectionBroker: 'The broker',
    insAgrCollectionInsurer: 'The insurance company',
    insAgrRemittanceDaysLabel: 'Premium remittance period (days)',
    insAgrRemittanceBasisLabel: 'Basis for counting the remittance period',
    insAgrBasisCollection: 'From the date the premium is collected from the client',
    insAgrBasisMonthEnd: 'From the end of the month',
    insAgrMaxCreditLabel: 'Maximum credit period granted to the client (days)',
    insAgrQuoteResponseLabel: 'Its response time to a quote request (working days)',
    insAgrQuoteResponseHint:
      "Left empty, the office's general period from the durations table applies to this company.",
    insAgrCommissionPaymentLabel: 'Commission payment period (days)',
    insAgrSettlementCycleLabel: 'Commission settlement cycle',
    insAgrCycleMonthly: 'Monthly',
    insAgrCycleQuarterly: 'Every three months',
    insAgrCycleSemiAnnual: 'Every six months',
    insAgrCycleAnnual: 'Yearly',
    insAgrUnset: 'Not set',
    insAgrDays: '{days} days',
    insAgrWorkingDays: '{days} working days',
    insAgrRecordButton: '+ Record the agreement',
    insAgrChangeButton: 'Change the agreement',
    insAgrPanelHeading: "The office's agreement with the company",
    insAgrPanelNote:
      'Nothing here is mandatory. What you save becomes the row in force; the previous row stays in the change history.',
    insAgrChangeNoteLabel: 'Reason for the change',
    insAgrChangeNoteHint: 'Optional. Shown in the change history.',
    insAgrSaveError: 'Could not save the agreement — try again.',
    insAgrLoadError: 'Could not load the agreement — try again.',
    insAgrRefusalAct: "view the office's agreement with the company",
    insAgrHistoryHeading: 'Change history',
    insAgrHistoryNone: 'No earlier versions.',
    insAgrHistoryRange: 'From {from} to {to}',
    insAgrDpaHeading: 'Data-processing agreement',
    insAgrDpaInForce: 'In force. Signed on {signed}.',
    insAgrDpaInForceUntil: 'In force. Signed on {signed}, expires on {expires}.',
    insAgrDpaNotInForce:
      'No data-processing agreement is in force with this company. That is recorded, and it blocks nothing.',
    insAgrDpaNoVendor:
      'This company is not in the vendor register, so it has no data-processing agreement. That is recorded, and it blocks nothing.',
    /* MODULE 5, LAST PART — owner decisions 215 (Word forms, the signed copy) and 217 («موقوفة»). */
    insWordIntro:
      'Is the company’s form a Word file? Upload it and the system proposes its fields; review and correct them before saving. Nothing is saved before your review.',
    insWordChoose:
      'Choose a Word file',
    insWordFileAria:
      'Word file of the company’s form',
    insWordReading:
      'Reading the file…',
    insWordProposed:
      'We read “{file}” and proposed {count} fields. Review the names, types and order, correct, add or delete, then save.',
    insWordCapped:
      'The file holds {found} blanks, and one form carries at most {kept} fields. The first {kept} are proposed in the file\'s order; the rest are not. Split the form into more than one file if you need the rest.',
    insWordNoFields:
      'We recognised no field in “{file}”, so enter the fields by hand; the file will be saved with the form.',
    insWordUnrecHeading:
      'What we did not recognise in the file',
    insWordUnrecLabelNoSpace:
      'A line that reads as a question with no space for an answer after it',
    insWordUnrecRepeatingTable:
      'A table with repeating rows — its columns were proposed as fields once',
    insWordUnrecPicture:
      'Pictures — what is inside a picture is not read',
    insWordUnrecTextBox:
      'Text boxes — what is inside them is not read',
    insWordUnrecCount:
      'Count: {count}',
    insWordAttached:
      'Attached file: {file}',
    insWordRemoveFile:
      'Remove the file',
    insWordDownload:
      'Download the original Word file',
    insWordDownloadError:
      'The file could not be downloaded — try again.',
    insWordReadError:
      'The file could not be read — try again.',
    insWordSourceFile:
      'Original Word file:',
    insFormsOptionsLabel:
      'Options (separated by commas)',
    insFormsMoveUp:
      'Move up',
    insFormsMoveDown:
      'Move down',
    insAgrSuspended:
      'Suspended',
    insListAgreementSuspended:
      'Agreement suspended',
    insAgrSuspendedWarning:
      'This agreement is suspended. A suspension is a warning and blocks no work.',
    insAgrSuspensionReason:
      'Reason for the suspension',
    insAgrSuspendButton:
      'Suspend the agreement',
    insAgrLiftButton:
      'Lift the suspension',
    insAgrSuspendPanelNote:
      'The suspension is recorded as a new dated row in the change log, and “Suspended” shows here and in the insurers list. It is a warning and blocks no work.',
    insAgrLiftPanelNote:
      'Lifting the suspension is recorded as a new dated row in the change log.',
    insAgrSuspendReasonLabel:
      'Reason for the suspension',
    insAgrLiftReasonLabel:
      'Reason for lifting the suspension',
    insAgrHistorySuspended:
      'The agreement was suspended. Reason:',
    insAgrHistoryLifted:
      'The suspension was lifted. Reason:',
    insAgrSuspendError:
      'The agreement could not be suspended — try again.',
    insAgrLiftError:
      'The suspension could not be lifted — try again.',
    insLinkHeading: 'Link to a registered insurance company',
    insLinkNotLinked:
      'This record is not linked to a registered company: the company details here are what your office recorded, and quote requests to it are handed over as a downloaded file.',
    insLinkLinkedTo: 'Linked to the registered company',
    insLinkButton: 'Link to a registered company',
    insLinkPickLabel: 'Registered company',
    insLinkNoCompanies: 'There is no registered insurance company to link to.',
    insLinkChosen: 'The chosen company — check its registration number before linking',
    insLinkNumberNotRecorded: 'Not recorded',
    insLinkWhatChanges:
      'After linking: the company’s own details — its name, phone, e-mail, website and address — are answered by the company itself and are not edited here, and new quote requests to it are sent through the portal. An open request keeps the route it was sent by.',
    insLinkConfirmButton: 'Confirm the link',
    insLinkError: 'The record could not be linked to the company — try again.',
    insLinkChooseFirst: 'Choose the registered company first.',
    insUnlinkButton: 'Unlink',
    insUnlinkHeading: 'Unlink from the registered company',
    insUnlinkWhatChanges:
      'After unlinking: the company details go back to what your office recorded, and new quote requests to it are handed over as a downloaded file. A request already sent through the portal stays on it.',
    insUnlinkReasonLabel: 'Reason for unlinking',
    insUnlinkReasonTooShort: 'Write the reason for unlinking in at least ten characters.',
    insUnlinkConfirmButton: 'Confirm unlinking',
    insUnlinkError: 'The record could not be unlinked — try again.',
    insAgrSignedCopyLabel:
      'Signed contract file',
    insAgrSignedCopyNone:
      'No file uploaded',
    insAgrSignedCopyUpload:
      'Upload the signed contract file',
    insAgrSignedCopyReplace:
      'Replace the signed contract file',
    insAgrSignedCopyHint:
      'A PDF or an image, up to 2 MB. Each upload is recorded as a new row in the change log.',
    insAgrSignedCopyFileAria:
      'Signed contract file',
    insAgrSignedCopyDownload:
      'Download the file',
    insAgrSignedCopyUploadError:
      'The file could not be uploaded — try again.',
    insAgrSignedCopyDownloadError:
      'The file could not be downloaded — try again.',
    insAgrDpaOpenVendor: 'Open the vendor record',
    insAgrDpaRegisterVendor: 'Register the company in the vendor register',
    insAgrDpaRegisterError: 'Could not register the company in the vendor register — try again.',
    insAgrRatesNote:
      'The rates appear here because you hold the permission to read them. They are changed on the commission rates screen.',
    insBrokerRelationsHeading: 'Broker relations',
    insBrokerRelationsNameLabel: 'Broker relations officer',
    insBrokerRelationsEmailLabel: 'Broker relations email',
    insBrokerRelationsPhoneLabel: 'Broker relations phone',
    insRestDaysHint:
      "The company's weekly closing days. Its quote-response period is counted on them.",
    insDetailUpdatedLabel: 'Last edited',
    insDetailNeverUpdated: 'Not edited since it was registered',

    // deactivation / reactivation
    insDeactivateButton: 'Stop dealing with them',
    insReactivateButton: 'Put them back in play',
    insImpactHeading: 'What this affects',
    insImpactIntro:
      'None of these obligations is cancelled or stopped: stopping only prevents NEW business, and it is recorded with these counts as they stand now.',
    insImpactInForce: 'Policies in force',
    insImpactInIssuance: 'Policies the insurer still owes an action on',
    insImpactRenewals: 'Open renewal cases',
    insImpactRfqs: 'Unanswered RFQ submissions',
    insImpactInvoices: 'Unsettled invoices',
    insImpactLoading: 'Working out the impact…',
    insImpactError: 'Could not work out the impact.',
    insDeactivateReasonLabel: 'Reason',
    insDeactivateReasonRequired: 'A reason is required to stop dealing with an insurer.',
    insDeactivateConfirmButton: 'Confirm — stop dealing',
    insReactivateReasonLabel: 'Reason (optional)',
    insReactivateConfirmButton: 'Confirm — back in play',
    insStatusCancelButton: 'Cancel',
    insStatusBusyButton: 'Working…',
    insStatusError: 'Could not change the dealing status.',
    insDeactivatedNotice: 'Your office has stopped dealing with this company.',

    // directory/page.tsx — the cross-office directory
    insDirHeading: 'Insurer directory',
    insDirIntro:
      'Every company any office on the platform has registered, one entry per company. For finding who writes cover nobody on your panel writes — and it never says which offices deal with any of them.',
    insDirBoundaryNote:
      'The directory shows public company facts only: no credit terms, no rating, no office-specific contacts, and nothing at all about other offices.',
    insDirRefusalAct: 'search the cross-office insurer directory',
    insDirLoadError: 'Could not load the directory — try again.',
    insDirSearchLabel: 'Search by company name',
    insDirLineLabel: 'Insurance line',
    insDirLineAny: 'Any line',
    insDirSearchButton: 'Search',
    insDirEmpty: 'No company matches.',
    insDirEmptyForLine: 'No office has registered a company that writes this line.',
    insDirLoading: 'Loading…',
    insDirTotal: '{count} companies',
    insDirNoContact: 'No contact details recorded.',
    insDirUnknownLine:
      'The directory refused that line because it is not in the managed catalogue. This is NOT an empty result — pick a line from the list.',
  },
} as const;
