/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * OWNER DECISION 172 — THE THIRTY-FOUR ERROR SENTENCES. «موافقة على الكل», 29 November 2026.
 *
 * Her worked example is the whole brief: Ahmad types «ألف» in the premium field and today sees
 * `premium must be a decimal string with at most 3 decimal places`. After this he sees, under that
 * field, «القسط مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).»
 *
 * ## EVERY ARABIC VALUE HERE IS HERS, BYTE FOR BYTE
 *
 * ⛔ NOT ONE IS COMPOSED. `decision-172.strings.test.ts` re-slices all of them from
 * `docs/decision-172-arabic-errors.md` at test time and compares byte for byte, so a value edited
 * here fails by name rather than drifting. Where her table marks a sentence «شغّالة» the SHIPPING
 * key is used and no second copy is made — #26 is `permissionRefusal` and #32 is
 * `authGenericError`, both already in the dictionary, and neither is duplicated into this file.
 *
 * ## THE PLACEHOLDER NAMES ARE ARABIC, AND THAT IS DELIBERATE
 *
 * «{الخانة}», «{العدد}», «{الأدنى}», «{الأعلى}», «{الحالة}» are her own tokens, inside her own
 * sentences. Renaming them to `{field}` / `{count}` would edit ratified text — the byte-for-byte
 * slice above is what makes that visible — so they stay, and `translate()` substitutes them exactly
 * as it substitutes any other name.
 *
 * ⟶ AND THE ENGLISH HALVES CARRY THE SAME TOKENS, so ONE params object serves both languages. The
 * alternative — English tokens in the English half — makes the caller's params depend on the active
 * language, which is a second source of truth for something that has to agree with itself. An
 * Arabic token inside an English sentence reads oddly and is a NAME rather than copy; nothing
 * renders it.
 *
 * ## «{الخانة}» IS THE FIELD'S OWN LABEL ON THE SCREEN THAT IS SHOWING THE ERROR
 *
 * Her ruling: not the DTO's property name, not a central glossary. The screen already holds the
 * word it printed over that input, and that is the word a reader is looking at. A field with no
 * label on that screen falls to a sentence that needs none — see `field-error.ts`.
 *
 * ## THE ENGLISH IS THE ENGINEER'S
 *
 * Decision 172's own engineer note says so: «English halves are yours to write.» So the EN values
 * here are written rather than ratified, and ⛔ they are not back-translated into Arabic anywhere.
 */
export const ERRORS = {
  AR: {
    /* ── ب — أخطاء الخانات: sentences ٣–٢٥ ─────────────────────────────────────────────────── */

    /** #3 — a required field left empty, and the replacement for «Please fill out this field». */
    errRequired: '{الخانة} مطلوبة.',
    /** #4 — THE FIELD-LEVEL CATCH-ALL, in her own words: «قيمة بشكل غلط ما إلها جملة خاصّة». */
    errInvalidValue: 'قيمة {الخانة} غير صحيحة.',
    /** #5 — text shorter than the limit. */
    errTooShort: '{الخانة} {العدد} أحرف على الأقل.',
    /** #6 — text longer than the limit. */
    errTooLong: '{الخانة} لا تزيد على {العدد} حرفاً.',
    /** #7 — text that must sit between two bounds. */
    errLengthBetween: '{الخانة} بين {الأدنى} و{الأعلى} حرفاً.',
    /** #8 — must be chosen from a list; the replacement for `must be a UUID`. */
    errChooseFromList: 'اختر {الخانة} من القائمة.',
    /** #9 — a value outside the allowed list. */
    errValueNotAvailable: 'القيمة المختارة في {الخانة} غير متاحة. اختر من القائمة.',
    /** #10 — money written wrongly; the replacement for `must be a decimal string`. */
    errMoneyShape: '{الخانة} مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).',
    /** #11 — a whole number with no fraction. */
    errWholeNumber: '{الخانة} رقم صحيح بلا كسور.',
    /** #12 — below the allowed minimum. */
    errBelowMinimum: '{الخانة} لا تقلّ عن {الأدنى}.',
    /** #13 — above the allowed maximum. */
    errAboveMaximum: '{الخانة} لا تزيد على {الأعلى}.',
    /** #14 — a number between two bounds, such as a percentage. */
    errNumberBetween: '{الخانة} بين {الأدنى} و{الأعلى}.',
    /** #15 — a letter in a number field, which her note says is refused SILENTLY today. */
    errDigitsOnly: 'هذه الخانة تقبل أرقاماً فقط.',
    /** #16 — an exact digit count, such as a 5-digit account number; silent today. */
    errExactDigits: '{الخانة} {العدد} أرقام بالضبط.',
    /** #17 — a wrong format: telephone, national ID, IBAN. */
    errFormat: 'صيغة {الخانة} غير صحيحة.',
    /** #18 — an invalid email address. */
    errEmail: 'أدخل بريداً إلكترونياً صحيحاً.',
    /** #19 — an invalid date, and the replacement for the browser's `mm/dd/yyyy`. */
    errDate: 'أدخل تاريخاً صحيحاً بشكل يوم/شهر/سنة.',
    /**
     * #20 — a PAST-EVENT date given in the future: the loss, the survey, anything that records
     * something that happened.
     *
     * ⚠️ Her table marks it «شغّالة بصيغة المفرد» and names the source: `empdCorrectNote`'s second
     * sentence, which ships in the DUAL — «التاريخان سجل لما وقع فعلاً، فلا يمكن أن يكونا في
     * المستقبل.» She wrote the singular out herself, so THIS text is hers and is not a derivation;
     * it also spells «سجلّ» with the shadda where the shipping dual does not. Both are pinned.
     */
    errPastEventDate: 'هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.',
    /** #21 — an end date before its start. */
    errEndBeforeStart: 'تاريخ النهاية يكون بعد تاريخ البداية.',
    /** #22 — a date of birth in the future or otherwise impossible. */
    errDateOfBirth: 'تاريخ الميلاد غير صحيح.',
    /** #23 — at least one must be chosen. */
    errChooseAtLeastOne: 'اختر واحداً على الأقل.',
    /** #24 — more chosen than allowed. */
    errChooseAtMost: 'لا تختر أكثر من {العدد}.',
    /** #25 — an invalid link. Two fields in the system take one. */
    errUrl: 'أدخل رابطاً صحيحاً يبدأ بـ https://',

    /* ── ج — رفض الخادم لأسباب الشغل: sentences ٢٦–٣٦ ──────────────────────────────────────── */

    /*
     * #26 is `permissionRefusal` and #32 is `authGenericError`. ⛔ NEITHER IS COPIED HERE. Her
     * table marks both «شغّالة» and names the shipping key, and a second home for one sentence is
     * two places a reword has to reach.
     */

    /**
     * #27 — the two-person rule.
     *
     * ⚠️ «شغّالة»: its source is `dutySegregationIntro`, which carries the clause «من يسجّل الإجراء
     * لا يمكن أن يكون من يعتمده» inside a longer sentence about a sixteen-row table. Her #27 is the
     * refusal form of that clause — «من سجّل» rather than «من يسجّل» — plus a second sentence. So
     * it is hers and takes its own key; the shipping intro is pinned and unchanged.
     */
    errSelfApproval: 'من سجّل هذا الإجراء لا يمكن أن يكون من يعتمده. يلزم شخص ثانٍ.',
    /** #28 — the record is gone. */
    errRecordGone: 'هذا السجلّ لم يعد موجوداً. حدّث الصفحة.',
    /** #29 — somebody else edited the same record. */
    errChangedMeanwhile: 'عدّل شخص آخر هذا السجلّ قبل قليل. حدّث الصفحة وأعد المحاولة.',
    /** #30 — already recorded. */
    errDuplicate: '{الخانة} مسجّلة من قبل.',
    /** #31 — the action is not available in the current state. */
    errWrongState: 'لا يمكن تنفيذ هذا الإجراء والحالة «{الحالة}».',
    /** #33 — the network or the server is unreachable. */
    errNetwork: 'تعذّر الاتصال بالنظام. تحقّق من الإنترنت وحاول مرة أخرى.',
    /** #34 — the session has ended. */
    errSessionExpired: 'انتهت جلستك. ادخل مرة أخرى.',
    /**
     * #35 — no marketing consent on record for this customer.
     *
     * The server's sentence is `Marketing consent for customer 39b8…` — her own quotation — so this
     * one removes a uuid from a screen as well as translating it.
     */
    errNoMarketingConsent: 'لا توجد موافقة تسويق مسجّلة لهذا العميل.',
    /**
     * #36 — why «صياغة التوصية» is disabled. The empty cell message 56 reported and left.
     *
     * ⚠️ THE «10» IS WRITTEN IN WESTERN DIGITS, WHICH IS HER OWN SPELLING. `check:eastern-digits`
     * forbids Eastern digits in a shipped string (decision 146 ruling 1-أ) and her sentence already
     * agrees with it; the figure itself is decision 129's minimum.
     */
    errRecommendationRationaleTooShort: 'اكتب مبرّر التوصية، 10 أحرف على الأقل، ليعمل الزرّ.',

    /* ── The line above a form when more than one field is wrong ──────────────────────────────── */

    /*
     * ⚠️ THIS WAS AN EMPTY CELL UNTIL OWNER DECISION 176 RULING 2, AND THE PARAGRAPH IT REPLACES IS
     * KEPT BELOW AS HISTORY — because it is the evidence that refusing to compose was right.
     *
     * Message 61 declined to build this line and said why: her answer to question 1 was «أ» — the
     * error goes under the field that is wrong, «ولو في أكثر من خانة غلط، سطر فوق النموذج «في خانات
     * تحتاج تصحيح»» — and that phrase appeared inside her QUESTION rather than in the ratified
     * table. Composing it would have been making a sentence out of a description of one, which is
     * decision 125's rule. The nearest shipping candidate, `commonListsMissing`, is about lists
     * that failed to LOAD.
     *
     * 🔴 AND THE RATIFIED SENTENCE IS NOT THE ONE THAT WOULD HAVE BEEN ASSEMBLED, IN THREE WAYS.
     * Hers is «بعض الخانات تحتاج تصحيحاً.» — it opens with «بعض», which her question did not; it
     * carries the tanween on «تصحيحاً», where her question wrote «تصحيح»; and it ends with a FULL
     * STOP, which her question had none of. ⟶ A guess at «في خانات تحتاج تصحيح» would have been
     * wrong three times over, in a sentence a broker reads above every form in the product. The
     * same shape as decision 164 closing decision 163 ruling 5.
     *
     * ⛔ AND THE LINE NEVER STANDS ALONE — her own clarification, 20:45: «بس بكون مُعلَم على الخانات
     * الغلط مش بس يخلي المستخدم يحتار وين الغلط صح؟». So it is rendered only ALONGSIDE the marked
     * fields and their own sentences, and the screen moves focus to the first wrong field. A summary
     * that replaced the per-field sentences would leave a reader hunting, which is the defect she
     * named. `fieldSummaryLine` in `field-error.ts` is the one place that decides it is shown.
     */
    /** Decision 176 ruling 2 — above the form, when TWO OR MORE fields are wrong. */
    errSomeFieldsNeedCorrecting: 'بعض الخانات تحتاج تصحيحاً.',
    /*
     * 🔴 THE DOMAIN-REFUSAL SENTENCES — OWNER DECISIONS 178 AND 180.
     *
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1, and every one is recorded in
     * `docs/arabic-written-by-engineer.md`. Keyed on the CODE the api sends
     * (`domain-refusal-codes.ts`), never on its prose.
     *
     * Each says WHAT HAPPENED and WHAT THE BROKER DOES NEXT, which is her own test for one. ⛔ Not
     * a filler sentence, ⛔ no id, no column name, no internal code.
     *
     * ⚠️ THE SLOTS ARE ARABIC-NAMED, like hers in decision 172 — «{الخانة}», «{العدد}» — so
     * one params object serves both languages and renaming a token would edit ratified text.
     */
    drDeploymentNotConfigured:
      'هذه الميزة غير مهيّأة على هذا التركيب. أبلِغ من يدير النظام.',
    drImportFileHasNoDataRows:
      'الملف فيه سطر العناوين فقط ولا سطر بيانات واحد. أضف السطور ثم أعد الرفع.',
    drImportFileTooLarge:
      'حجم الملف أكبر مما يُقرأ، والحدّ {الأعلى} بايت. اقسمه واستورده على دفعات.',
    drImportFileTooManyRows:
      'الملف فيه {العدد} سطر بيانات، والحدّ {الأعلى}. اقسمه واستورده على دفعات.',
    drImportMappingColumnNotInFile:
      '«{الخانة}» مربوطة بعمود «{العمود}» وليس في الملف عمود بهذا الاسم. أعمدة الملف: {الأعمدة}.',
    drImportMappingMissingColumn:
      'لم تُحدَّد خانة الملف المقابلة لـ«{الخانة}». حدِّدها في جدول المطابقة ثم أعد الرفع.',
    drImportMappingNotAnObject:
      'جدول المطابقة يكون قائمة من «الخانة ← اسم العمود». أعد ضبطه من الشاشة بدل كتابته بيدك.',
    drImportMappingValueEmpty:
      '«{الخانة}» في جدول المطابقة بلا اسم عمود. اكتب اسم العمود كما هو في الملف.',
    drKycScreeningHoldStands:
      'على هذا الملف حجز من فحص العقوبات، ولا يُعتمَد قبل أن يُقبَل الحجز كتابةً. اذهب إلى مراجعة ' +
      'مطابقات العقوبات أولاً.',
    drNotOneOfYours:
      '{الخانة} ليست من {النطاق} في مكتبك. اختر من القائمة.',
    drOfficeAlreadyEntered:
      'هذا المكتب فيه حساب دخله صاحبه فعلاً، فلا تُرسَل دعوة ثانية. اطلب من صاحبه استعادة كلمة ' +
      'المرور إن نسيها.',
    drPasswordForcedChangeAlreadyDone:
      'كلمة المرور الإلزامية غُيِّرت من قبل. غيّرها من «الأمان» في إعداداتك متى أردت.',
    drPasswordPreviouslyUsed:
      'هذه الكلمة استُعملت من قبل. اختر كلمة لم تستعملها في آخر {العدد} كلمات.',
    drPreconditionMissing:
      'يلزم {المطلوب} قبل هذا الإجراء.',
    drQuoteNeedsASentRequest:
      'لم يُوضَع على الطلب علامة «أُرسل» لهذه الشركة، فلا شيء قدّمت عرضاً عليه. ضع العلامة أولاً.',
    /*
     * OWNER DECISION 168 — خمس جمل كتبها المهندس بموجب القرار ١٨٠ بند ١، ومسجّلة في
     * `docs/arabic-written-by-engineer.md`. كل واحدة تقول ما حدث وما العمل، لأنّ العلاج يختلف في
     * كل حالة — ولهذا هي خمسة رموز لا رمزاً واحداً.
     */
    drProviderOrgNotFound:
      'لا توجد جهة بهذا المعرّف على المنصّة. راجع المعرّف من قائمة المكاتب أو شركات التأمين.',
    drProviderOrgWrongType:
      'هذا المعرّف لجهة من نوع آخر. تعطيل مكتب الوساطة له شاشته، وتعطيل شركة التأمين له شاشتها.',
    drProviderOrgAlreadyOff: 'هذه الجهة معطَّلة أصلاً. لا شيء يُسجَّل مرة ثانية.',
    drProviderOrgAlreadyOn: 'هذه الجهة مفعَّلة أصلاً. لا شيء يُسجَّل مرة ثانية.',
    drProviderOperatorOnly:
      'تعطيل جهة أو إعادة تفعيلها من عمل مشغّل المنصّة وحده، ولا يملكه أي مكتب.',
    drRegistrationBranchNotLicensed:
      '«{الفرع}» ليس من فروع ترخيص هذا المكتب. اختر من فروعه المرخَّصة.',
    /*
     * -- message 67-B section 3: the licence gate -- OWNER DECISION 126 CRITERION 4 ------
     *
     * Engineer-written per decision 180 ruling 1 and registered in
     * `docs/arabic-written-by-engineer.md`, EXCEPT `drLicenceRenewalAwaitingDeclaration`,
     * which is HERS from decision 136(ب) and is sliced from the api's own constant at
     * test time by `licence-refusal-code.test.ts`.
     *
     * ⚠️ «{الفرع}» IS THE INSURANCE BRANCH'S OWN ARABIC NAME, which the api reads
     * from the SAME query as the acts. A reader told only that the licence is limited cannot
     * act; one told WHICH branch can place the business in another -- and the clause saying
     * the other branches are unaffected is what stops a partial suspension reading as a
     * total one.
     */
    drLicenceBlockedInBranch:
      'أوقف البنك المركزي ترخيص مكتبك في فرع التأمين «{الفرع}»، فلا يمكن إصدار عمل جديد فيه. وبقية فروع تأمين مكتبك تعمل كالمعتاد، والعمل على ما هو قائم في هذا الفرع لا يتأثّر: التحصيل والمطالبات والإلغاء والتقارير والالتزام.',
    /*
     * ⚠️ A SEPARATE SENTENCE, and it says the OPPOSITE thing about the office: the limit
     * may not reach this act at all -- what is missing is the branch on the REQUEST. ⛔ It
     * must not read like a refusal of the office, or a broker who is free to act stops
     * working.
     */
    drLicenceBranchUnresolved:
      'ترخيص مكتبك موقوف في بعض فروع التأمين، وهذا الطلب لا يذكر الفرع الذي يتبعه، فلا يمكن معرفة هل يسري عليه الإيقاف. أكمل فرع التأمين في الطلب ثم أعد المحاولة.',
    drLicenceNotInForce:
      'ترخيص مكتبك غير سارٍ الآن، فلا يمكن إصدار عمل جديد. سجّل مدّة الترخيص الحالية مع شهادتها، أو راجع مسؤول النظام في مكتبك. والعمل على ما هو قائم لا يتأثّر.',
    /*
     * ⛔ AND THIS ONE DOES NOT TELL THE READER TO RECORD A TERM. A CBJ suspension or
     * cancellation is not lifted by anything in this product, and sending that reader to a
     * screen that cannot help them is worse than saying so plainly.
     */
    drLicenceSuspendedByCbj:
      'أوقف البنك المركزي ترخيص مكتبك أو ألغاه، فلا يمكن إصدار عمل جديد. لا يُرفع هذا من داخل النظام — راجع مسؤول النظام في مكتبك. والعمل على ما هو قائم لا يتأثّر.',
    drLicenceRenewalAwaitingDeclaration:
      'الترخيص قيدَ التجديد، ولم يُسجَّل الإقرار بعد. راجع مسؤول النظام في مكتبك.',
    /*
     * CLOSURE B ITEM 12 · OWNER DECISION 144 RULING 11 — engineer Arabic (decision 191).
     *
     * TWO sentences and not one, because the remedy is a different list in each case: an
     * administrator told «something is missing» has to guess which of the two to go and fill.
     * Each says WHAT is missing and WHERE it is made, which is decision 180 ruling 1's test.
     * ⛔ Neither names a column or a route: «الأقسام» and «فروع المكتب» are the words those two
     * screens already use for themselves (`orgUnitDepartments` / `orgUnitBranches`).
     */
    drProvisionNeedsDepartment:
      'لكل حساب قسمٌ يُسجَّل فيه. اختر قسماً من قائمة أقسام مكتبك، أو أضف القسم أولاً من شاشة الأقسام وفروع المكتب.',
    drProvisionNeedsBranch:
      'لكل حساب فرعٌ يعمل فيه. اختر فرعاً من قائمة فروع مكتبك، أو أضف الفرع أولاً من شاشة الأقسام وفروع المكتب.',
    drRegistrationIdentifierTaken:
      '{الخانة} مسجّلة على المنصّة لـ«{الجهة}». راجع الرقم، فإن كان صحيحاً فالجهة مسجّلة أصلاً.',
    drRegistrationReservedToOperator:
      'تسجيل مكتب أو شركة على المنصّة لمشغّل المنصّة وحده. اطلب ذلك منه.',
    drSanctionsClearanceNeedsProposal:
      'لم يسجّل أحدٌ بعد أنّها مطابقة خاطئة. اعتمادها عمل شخصين: واحد يسجّلها بسببها، وثانٍ يعتمدها.',
    drSanctionsClearanceNotYourProposal:
      'لا يسحب ما سُجِّل إلا من سجّله. إن كان السبب خطأً فاطلب من صاحبه سحبه.',
    drSanctionsClearanceProposalExists:
      'سُجِّلت «مطابقة خاطئة» في هذا الملف من قبل. يعتمدها شخص ثانٍ، أو يسحبها من سجّلها.',
    drScreeningAlreadyDecided:
      'سُجِّل قرار في هذا الملف من قبل، والقرار المسجّل لا يُستبدَل. إن تغيّر الوضع فأعد فحص العميل.',
    drScreeningCaseNotPickedUp:
      'أسنِد الملف وابدأ المراجعة قبل تسجيل القرار. قرارٌ على ملف لم يفتحه أحد ليس مراجعة.',
    drScreeningProviderUnreachable:
      'مزوّد الفحص لا يستجيب الآن. العيب عنده لا عندنا، فأعد المحاولة بعد قليل ولا تمرّر الملف على ' +
      'أنّه بلا مطابقة.',
    drScreeningWatchlistEmpty:
      'قوائم العقوبات عند هذا المكتب فارغة، فلا شيء قُوبِل بشيء. شغّل مزامنة القوائم أولاً، ' +
      'فالنتيجة الفارغة قبلها لا تعني أنّ الاسم سليم.',
    drValueOutOfRange:
      '{الخانة} {القيمة}، والحدّ {الحدّ}.',
    /* ── message 66 §3 and §7 — ENGINEER-WRITTEN (القرار ١٨٠ الحكم ١), each in
     * `docs/arabic-written-by-engineer.md` §١٠. Each says what happened and what to do next. ── */
    drLeadExclusionNeedsAReason:
      'لا يُستبعَد عميل محتمل بلا سبب. اختر سبب الاستبعاد من القائمة ثم أعد المحاولة.',
    drLeadExclusionReasonNotRecorded:
      'انتقل العميل المحتمل إلى مرحلة أخرى قبل أن يُسجَّل سبب الاستبعاد. افتحه مرة أخرى واقرأ مرحلته الحالية.',
    /*
     * 🔴 OWNER DECISION 173 ROW 28 — HERS, BYTE-EXACT, AND IT IS A REFUSAL SENTENCE SHE WROTE.
     *
     * «لا يوجد نصّ موافقة منشور لمكتبك، فلا تُسجَّل الموافقة الآن. أكمل الشغل، وراجع مسؤول النظام
     * في مكتبك.»
     *
     * ⚠️ SO IT IS NOT IN `docs/arabic-written-by-engineer.md`. Decision 180 ruling 1 hands refusal
     * sentences to the engineer; this one she wrote herself, and `RATIFIED_REFUSAL_SENTENCES` is
     * where a code whose sentence is hers is declared — a register that quietly claimed it would be
     * useless for the one thing decision 180 ruling 4 built it for.
     *
     * ⛔ AND NOTE WHAT HER SENTENCE DOES THAT A HOUSE-FORM REFUSAL WOULD NOT: «أكمل الشغل» tells
     * the employee to CARRY ON. The consent is what cannot be recorded — not the customer, not the
     * policy, not the day's work — and a refusal that did not say so would stop an officer who had
     * no reason to stop.
     */
    drConsentTextNotPublished:
      'لا يوجد نصّ موافقة منشور لمكتبك، فلا تُسجَّل الموافقة الآن. أكمل الشغل، وراجع مسؤول النظام في مكتبك.',
    /*
     * ⚠️ THE ENGINEER'S (decision 180 ruling 1) — she words the MISSING-text case (row 28) and not
     * this one. It says what happened and what to do, which is that ruling's own requirement, and
     * ⛔ it does NOT tell the reader to «try again»: trying again with the same words would be
     * refused again, so the way forward is to change something or to leave the version alone.
     */
    drConsentTextPublishChangesNothing:
      'هذا النصّ مطابق حرفياً للإصدار الساري، فلن يُنشَر إصدار جديد. عدّل ما تريد تغييره، أو اترك الإصدار الساري كما هو.',
    drTransferTargetOtherOffice:
      'الموظف المختار ليس من موظفي مكتبك. اختر موظفاً من القائمة.',
    drTransferTargetInactive:
      'حساب هذا الموظف غير نشط، فلا يُنقَل إليه سجل. اختر موظفاً نشطاً.',
    drTransferTargetAlreadyOwns:
      'هذا الموظف هو المسؤول عن هذا السجل أصلاً، فلا شيء يُنقَل.',
    drTransferRecordHasNoOwner:
      'لا يوجد موظف مسؤول على هذا السجل لينتقل منه. أسنِد السجل أولاً.',
    drLegalValueNotInstrumentOwned:
      'هذا الرقم ليس من أرقام التعليمات، بل أحالته التعليمات إلى قرار لم يصدر، فيُدخله كل مكتب بنفسه من شاشة «أرقام يقرّرها مكتبك».',
    drLegalValueNotCorrectable:
      'هذا الرقم غير قابل للتصحيح: إمّا أنّه ليس من أرقام التعليمات، أو أنّه صُحِّح من قبل. اقرأ تاريخ الرقم واختر الصفّ النافذ.',
    drLegalValueCorrectionNoChange:
      'القيمة التي أدخلتها هي القيمة نفسها، فلا شيء يُصحَّح. أدخل القيمة الصحيحة، أو اترك الصفّ كما هو.',
  },

  EN: {
    errRequired: '{الخانة} is required.',
    errInvalidValue: '{الخانة} is not valid.',
    errTooShort: '{الخانة} must be at least {العدد} characters.',
    errTooLong: '{الخانة} must be at most {العدد} characters.',
    errLengthBetween: '{الخانة} must be between {الأدنى} and {الأعلى} characters.',
    errChooseFromList: 'Choose {الخانة} from the list.',
    errValueNotAvailable: 'The value chosen for {الخانة} is not available. Choose from the list.',
    errMoneyShape: '{الخانة} is an amount in digits, with at most 3 decimal places (e.g. 1100.500).',
    errWholeNumber: '{الخانة} must be a whole number.',
    errBelowMinimum: '{الخانة} must not be less than {الأدنى}.',
    errAboveMaximum: '{الخانة} must not be more than {الأعلى}.',
    errNumberBetween: '{الخانة} must be between {الأدنى} and {الأعلى}.',
    errDigitsOnly: 'This field accepts digits only.',
    errExactDigits: '{الخانة} must be exactly {العدد} digits.',
    errFormat: 'The format of {الخانة} is not valid.',
    errEmail: 'Enter a valid email address.',
    errDate: 'Enter a valid date as day/month/year.',
    errPastEventDate: 'This date records something that already happened, so it cannot be in the future.',
    errEndBeforeStart: 'The end date must be after the start date.',
    errDateOfBirth: 'That date of birth is not valid.',
    errChooseAtLeastOne: 'Choose at least one.',
    errChooseAtMost: 'Choose no more than {العدد}.',
    errUrl: 'Enter a valid link beginning with https://',
    errSelfApproval:
      'Whoever recorded this action cannot be the one who approves it. A second person is required.',
    errRecordGone: 'This record no longer exists. Refresh the page.',
    errChangedMeanwhile: 'Someone else edited this record a moment ago. Refresh the page and try again.',
    errDuplicate: '{الخانة} is already recorded.',
    errWrongState: 'This action cannot be carried out while the status is "{الحالة}".',
    errNetwork: 'Could not reach the system. Check your internet connection and try again.',
    errSessionExpired: 'Your session has ended. Sign in again.',
    errNoMarketingConsent: 'There is no marketing consent on record for this customer.',
    errRecommendationRationaleTooShort:
      'Write the recommendation rationale, at least 10 characters, to enable the button.',
    // Decision 176 ruling 2 — its engineer note gives this half: "Some fields need correcting."
    errSomeFieldsNeedCorrecting: 'Some fields need correcting.',
    /* The English halves of the domain-refusal sentences — see the Arabic block. */
    drDeploymentNotConfigured:
      'This feature is not configured on this deployment. Tell whoever administers the system.',
    drImportFileHasNoDataRows:
      'The file has a header row and not one data row. Add the rows and upload again.',
    drImportFileTooLarge:
      'The file is too large to read; the limit is {الأعلى} bytes. Split it and import in parts.',
    drImportFileTooManyRows:
      'The file has {العدد} data rows; the limit is {الأعلى}. Split it and import in parts.',
    drImportMappingColumnNotInFile:
      '“{الخانة}” is mapped to a column named “{العمود}”, which is not in the file. The file’s ' +
      'columns are: {الأعمدة}.',
    drImportMappingMissingColumn:
      'No file column is mapped to “{الخانة}”. Map it in the mapping table and upload again.',
    drImportMappingNotAnObject:
      'The mapping table is a list of field-to-column-name pairs. Set it from the screen rather ' +
      'than typing it by hand.',
    drImportMappingValueEmpty:
      '“{الخانة}” has no column name in the mapping table. Type the column name exactly as it ' +
      'appears in the file.',
    drKycScreeningHoldStands:
      'This file carries a screening hold, and it cannot be approved until the hold is accepted in ' +
      'writing. Go to the sanctions match review first.',
    drNotOneOfYours:
      '{الخانة} is not one of your office’s {النطاق}. Choose from the list.',
    drOfficeAlreadyEntered:
      'This office already has an account somebody has signed into, so a second invitation is not ' +
      'sent. Ask them to reset their password if they have forgotten it.',
    drPasswordForcedChangeAlreadyDone:
      'The mandatory password change is already done. Change your password from Security in your ' +
      'settings whenever you like.',
    drPasswordPreviouslyUsed:
      'You have used this password before. Choose one you have not used in your last {العدد} ' +
      'passwords.',
    drPreconditionMissing:
      '{المطلوب} is required before this action.',
    drQuoteNeedsASentRequest:
      'The request has not been marked sent to this company, so there is nothing for them to have ' +
      'quoted against. Mark it sent first.',
    drProviderOrgNotFound:
      'No organization with that id is on the platform. Check the id against the list of offices ' +
      'or insurance companies.',
    drProviderOrgWrongType:
      'That id belongs to a different kind of organization. A brokerage office is deactivated ' +
      'from its own screen, and an insurance company from its own.',
    drProviderOrgAlreadyOff:
      'That organization is already deactivated. Nothing is recorded a second time.',
    drProviderOrgAlreadyOn:
      'That organization is already active. Nothing is recorded a second time.',
    drProviderOperatorOnly:
      'Deactivating an organization or reactivating one is the platform operator’s act alone, and ' +
      'no office holds it.',
    drRegistrationBranchNotLicensed:
      '“{الفرع}” is not one of this office’s licensed branches. Choose from the branches it is ' +
      'licensed for.',
    drLicenceBlockedInBranch:
      'The Central Bank has suspended your office’s licence in the «{الفرع}» insurance branch, so new business cannot be issued in it. Your office’s other insurance branches are unaffected, and so is work on existing business in this one: collection, claims, cancellations, reporting and compliance.',
    drLicenceBranchUnresolved:
      'Your office’s licence is suspended in some insurance branches, and this request does not say which branch it belongs to, so the limit cannot be applied to it. Complete the insurance branch on the request and try again.',
    drLicenceNotInForce:
      'Your office’s licence is not currently in force, so new business cannot be issued. Record the current licence term together with its certificate, or see your office’s system administrator. Work on existing business is unaffected.',
    drLicenceSuspendedByCbj:
      'The Central Bank has suspended or cancelled your office’s licence, so new business cannot be issued. This cannot be lifted from inside the system — see your office’s system administrator. Work on existing business is unaffected.',
    drLicenceRenewalAwaitingDeclaration:
      'Your office’s licence is under renewal and the standing declaration has not been recorded yet. See your office’s system administrator.',
    drProvisionNeedsDepartment:
      'Every account is filed under a department. Pick one of your office’s departments, or add ' +
      'the department first on the departments and office branches screen.',
    drProvisionNeedsBranch:
      'Every account works at a branch. Pick one of your office’s branches, or add the branch ' +
      'first on the departments and office branches screen.',
    drRegistrationIdentifierTaken:
      '{الخانة} is already registered on this platform to “{الجهة}”. Check the number — if it is ' +
      'right, that party is already registered.',
    drRegistrationReservedToOperator:
      'Registering an office or a company on this platform is the platform operator’s alone. Ask ' +
      'them to do it.',
    drSanctionsClearanceNeedsProposal:
      'Nobody has recorded this as a false positive yet. Recording one takes two people: one ' +
      'records it with the basis, and a second confirms it.',
    drSanctionsClearanceNotYourProposal:
      'Only whoever recorded it may withdraw it. If the basis is wrong, ask them to withdraw it.',
    drSanctionsClearanceProposalExists:
      'A false positive was already recorded on this case. A second person confirms it, or whoever ' +
      'recorded it withdraws theirs.',
    drScreeningAlreadyDecided:
      'A decision was already recorded on this case, and a recorded decision is not overwritten. ' +
      'If the position has changed, re-screen the customer.',
    drScreeningCaseNotPickedUp:
      'Assign the case and start the review before recording a decision. A decision on a case ' +
      'nobody picked up is not a review.',
    drScreeningProviderUnreachable:
      'The screening provider is not responding. The fault is theirs rather than ours, so try ' +
      'again shortly and do not pass the file as having no match.',
    drScreeningWatchlistEmpty:
      'This office’s sanctions lists are empty, so nothing has been compared with anything. Run ' +
      'the list sync first — an empty result before that does not mean the name is clear.',
    drValueOutOfRange:
      '{الخانة} is {القيمة}, and the limit is {الحدّ}.',
    /* message 66 §3 and §7 — see the Arabic half; these are the engineer's sentences. */
    drLeadExclusionNeedsAReason:
      'A lead is not excluded without a reason. Choose the exclusion reason from the list and try again.',
    drLeadExclusionReasonNotRecorded:
      'The lead moved to another stage before its exclusion reason could be recorded. Open it again and read its current stage.',
    drConsentTextNotPublished:
      'Your office has not published a consent text, so the consent cannot be recorded now. Carry on with your work, and refer to your system administrator.',
    drConsentTextPublishChangesNothing:
      'This is word for word the version already in force, so no new version will be published. Change what you want to change, or leave the version in force as it is.',
    drTransferTargetOtherOffice:
      'The chosen employee is not one of your office’s. Choose an employee from the list.',
    drTransferTargetInactive:
      'This employee’s account is not active, so no record can be transferred to them. Choose an active employee.',
    drTransferTargetAlreadyOwns:
      'This employee is already responsible for this record, so nothing would move.',
    drTransferRecordHasNoOwner:
      'No employee is responsible for this record, so there is nobody to transfer it from. Assign it first.',
    drLegalValueNotInstrumentOwned:
      'This figure is not one the Instructions state — they defer it to a decision that has not been issued, so each office enters it itself from the «أرقام يقرّرها مكتبك» screen.',
    drLegalValueNotCorrectable:
      'This figure cannot be corrected: either it is not one the Instructions state, or it has already been corrected. Read the figure’s history and choose the row in force.',
    drLegalValueCorrectionNoChange:
      'The value you entered is the same as the one already recorded, so there is nothing to correct. Enter the right value, or leave the row as it is.',
  },
} as const;
