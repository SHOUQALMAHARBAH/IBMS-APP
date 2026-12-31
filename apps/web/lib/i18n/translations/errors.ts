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

    /**
     * #3 — a required field left empty, and the replacement for «Please fill out this field».
     *
     * 🔴 REWORDED 22 DECEMBER 2026 BY THE OWNER'S OWN INSTRUCTION — walk pattern ن٨, and her
     * wording: *«P7 «مطلوبة» for every field: the sentence agrees with the field, or is reworded
     * so it need not («أدخل …»)»*.
     *
     * ## WHY THE RATIFIED SENTENCE COULD NOT STAND
     *
     * «{الخانة} مطلوبة.» is an ADJECTIVE agreeing with its subject, and `{الخانة}` is every field
     * name in the product. The coordinator read «رمز المكتب **مطلوبة**» — masculine noun,
     * feminine adjective — ten times on one form. ⛔ And agreement cannot be computed: Arabic
     * gender is a property of each noun, so the alternative is a gender column on all 292 field
     * labels, maintained by hand, wrong the first time somebody adds a field.
     *
     * ⟶ **An IMPERATIVE takes no agreement at all.** «أدخل اسم العميل.» and «أدخل رمز المكتب.»
     *   are both correct, for every noun in the product, for ever. That is her own second
     *   option and it is the one that cannot rot.
     *
     * ⚠️ DECISION 172 ROW 3 IS AMENDED, NOT IGNORED — `docs/decision-172-arabic-errors.md` says
     * so in its own row, and `decision-172.strings.test.ts` still pins the shipped string against
     * that paper, so the two cannot drift apart again.
     */
    errRequired: 'أدخل {الخانة}.',
    /**
     * 🔴 #3 WITHOUT A FIELD NAME — WALK FINDING O10, «الملخّص يكتب «حدث خطأ ما — حاول مرة أخرى»
     * عشر مرات».
     *
     * A sentence that needs a label and meets a screen with no label for that field used to fall
     * all the way to #32, the generic catch-all. On the provider's registration form — 76 fields
     * — submitting empty produced «حدث خطأ ما» TEN TIMES, under ten different boxes, as if ten
     * unrelated things had gone wrong.
     *
     * ⛔ AND THE OLD FALLBACK'S REASONING WAS RIGHT ABOUT WHAT IT REFUSED. It refused to render
     * the COLUMN NAME («قيمة customerId غير صحيحة.») and refused to humanise it into English on
     * an Arabic screen. Both still hold. ⟶ What it got wrong is the ALTERNATIVE: the honest
     * answer is not «something went wrong», it is the same instruction with no name in it — the
     * box is already marked, focused and scrolled to, so «this one» is unambiguous.
     *
     * ⚠️ AND IT TAKES NO AGREEMENT EITHER. «الخانة» is feminine and fixed, so this sentence is
     * correct beside every field in the product — the same property that made «أدخل {الخانة}.»
     * the answer to ن٨ one line up.
     */
    errRequiredUnnamed: 'أكمل هذه الخانة.',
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
    errValueNotAvailable:
      'القيمة المختارة في {الخانة} غير متاحة. اختر من القائمة.',
    /** #10 — money written wrongly; the replacement for `must be a decimal string`. */
    errMoneyShape:
      '{الخانة} مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).',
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
    errPastEventDate:
      'هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.',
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
    errSelfApproval:
      'من سجّل هذا الإجراء لا يمكن أن يكون من يعتمده. يلزم شخص ثانٍ.',
    /** #28 — the record is gone. */
    errRecordGone: 'هذا السجلّ لم يعد موجوداً. حدّث الصفحة.',
    /** #29 — somebody else edited the same record. */
    errChangedMeanwhile:
      'عدّل شخص آخر هذا السجلّ قبل قليل. حدّث الصفحة وأعد المحاولة.',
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
    errRecommendationRationaleTooShort:
      'اكتب مبرّر التوصية، 10 أحرف على الأقل، ليعمل الزرّ.',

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
     * 🔴 WALK 2 ROW 53 — THE MARK ON A WIZARD STEP HOLDING A REFUSED FIELD.
     *
     *   > «والمستخدم في الخطوة ٨ والجملة مخفية في الخطوة ١، **والخطوة ١ عليها «تمّت»**»
     *
     * `Stepper`'s state was positional, so a step the server had just refused announced itself
     * as finished. The step the reader is sent to becomes «current» by being revealed; any OTHER
     * marked step needs a word inside its box, and `Stepper`'s `note` is the slot for one.
     *
     * ⛔ IT IS NOT A NEW SENTENCE. It is the run of characters `errSomeFieldsNeedCorrecting`
     * above it already ships — «بعض الخانات **تحتاج تصحيحاً**.» — with its subject and full stop
     * dropped, because a step box holds two or three words. `message-78-strings.test.ts` asserts
     * the containment rather than letting two spellings drift.
     *
     * ⚠️ AND IT IS A STATE OF THE STEP, not of one field: the sentence under the box still names
     * which box and why.
     */
    errStepNeedsCorrecting: 'تحتاج تصحيحاً',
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
    drKycScreeningHoldStands:
      'على هذا الملف حجز من فحص العقوبات، ولا يُعتمَد قبل أن يُقبَل الحجز كتابةً. اذهب إلى مراجعة ' +
      'مطابقات العقوبات أولاً.',
    drNotOneOfYours: '{الخانة} ليست من {النطاق} في مكتبك. اختر من القائمة.',
    drOfficeAlreadyEntered:
      'هذا المكتب فيه حساب دخله صاحبه فعلاً، فلا تُرسَل دعوة ثانية. اطلب من صاحبه استعادة كلمة ' +
      'المرور إن نسيها.',
    drPasswordForcedChangeAlreadyDone:
      'كلمة المرور الإلزامية غُيِّرت من قبل. غيّرها من «الأمان» في إعداداتك متى أردت.',
    drPasswordPreviouslyUsed:
      'هذه الكلمة استُعملت من قبل. اختر كلمة لم تستعملها في آخر {العدد} كلمات.',
    drPreconditionMissing: 'يلزم {المطلوب} قبل هذا الإجراء.',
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
    drProviderOrgAlreadyOff:
      'هذه الجهة معطَّلة أصلاً. لا شيء يُسجَّل مرة ثانية.',
    drProviderOrgAlreadyOn:
      'هذه الجهة مفعَّلة أصلاً. لا شيء يُسجَّل مرة ثانية.',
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
    /*
     * 🔴 ART. 21/b/6 — THE GEOGRAPHIC BRANCH, WHICH IS NOT THE INSURANCE BRANCH BESIDE IT.
     * Message 74 row 9b, written under decision 180 ruling 1 and registered in §٤٧.
     *
     * ⚠️ «الفرع» IS THE SAME WORD FOR BOTH SANCTIONS AND THEY ARE NOT THE SAME THING, which is
     * exactly why the sentence names what KIND of branch it means: art. 21/b/5 stops «فرع
     * التأمين» and 21/b/6 stops «فرع المكتب». A reader who sees «أوقف … في الفرع» alone cannot
     * tell whether their motor business is stopped everywhere or their Irbid office is shut.
     *
     * ⛔ AND IT SAYS WHAT IS **NOT** STOPPED, like its sibling: the instrument's sanction is
     * partial by design («في فرع أو أكثر»), and a sentence that named only the refusal would
     * read as the whole licence going.
     */
    drLicenceBlockedInGeographicBranch:
      'أوقف البنك المركزي ترخيص مكتبك في فرع المكتب «{الفرع}»، فلا يمكن إصدار عمل جديد منه. وبقية فروع مكتبك تعمل كالمعتاد، والعمل على ما هو قائم من هذا الفرع لا يتأثّر: التحصيل والمطالبات والإلغاء والتقارير والالتزام.',
    /*
     * ⚠️ A SEPARATE SENTENCE, and it says the OPPOSITE thing about the office: the limit may not
     * reach this act at all — what is missing is the BRANCH on the request. ⛔ Never folded into
     * the one above, which would tell an office it is suspended when nobody said so.
     */
    drLicenceGeographicBranchUnresolved:
      'ترخيصُ مكتبك موقوفٌ في فرعٍ أو أكثر من فروع المكتب، وهذا الطلب لا يذكر من أيِّ فرعٍ صدر، فلا يمكن تطبيق القيد عليه. أكمل فرعَ المكتب على الطلب وأعد المحاولة.',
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
    drValueOutOfRange: '{الخانة} {القيمة}، والحدّ {الحدّ}.',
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

    /*
     * 🔴 MESSAGE 68 §2 — ONE SENTENCE PER REFUSAL GROUP, 384 OF THEM.
     *
     * ✍️ Written by the engineer (decision 180 ruling 1 · decision 191), recorded in
     * `docs/arabic-written-by-engineer.md` §٩. Each says what happened AND the next thing the
     * reader does. ⛔ No id, no column name, no permission code, no enum member.
     */
    drA15dAckNotTicked:
      'لم يُؤشَّر على الإقرار. التأشير يدويّ ولا يُسجَّل الإجراء بدونه.',
    drA15dChannelNotApproved:
      'طلبٌ وصل بهذه الوسيلة ليس من وسائل الإبلاغ المعتمدة في المادة 22/س، فلا يكون إثباتاً لهذا الاستثناء. اختر مراسلة بوسيلة معتمدة.',
    drA15dCommunicationNotOnFile:
      'لا مراسلة بهذا الرقم في ملفّات مكتبك. اختر المراسلة من سجلّ تواصل العميل.',
    drA15dDeclarationNeedsPermission:
      'الإقرار بأن طلب العروض يذهب إلى أقلّ من ثلاث شركات يحتاج صلاحية لا تحملها. راجع من يدير الصلاحيات في مكتبك.',
    drA15dDeclarationRequired:
      'هذا الطلب يذهب إلى أقلّ من ثلاث شركات ولم يُختَر له استثناء، فيحتاج إقراراً مكتوباً بسببه مع التأشير عليه.',
    drA15dEvidenceOneExemption:
      'إثبات طلب العميل خاصٌّ بالمادة 15/د/5 وحدها. امسحه، أو اختر ذاك الاستثناء.',
    drA15dEvidenceMustBeInbound:
      'الإثبات يكون شيئاً أرسله العميل. الرسالة الصادرة هي المكتب يتكلّم، لا العميل يطلب. اختر رسالة واردة.',
    drA15dEvidenceSameCustomer:
      'الإثبات يكون مراسلة من عميل هذا الطلب نفسه. اختر من سجلّ تواصله.',
    drA15dExemptionNotForLine:
      'هذا الاستثناء لا ينطبق على طلب في هذا الفرع من فروع التأمين. الاستثناءات المتاحة هنا معروضة على القائمة.',
    drA15dPremiumAboveCeiling:
      'القسط السنوي المتوقَّع فوق سقف المادة 15/د/4، فهذا الاستثناء لا ينطبق على الطلب. اختر استثناءً آخر أو سجّل إقراراً.',
    drA15dExpectedPremiumRequired:
      'هذا الاستثناء يقوم على أن القسط السنوي المتوقَّع لا يفوق السقف، فاكتب القسط المتوقَّع.',
    drA15dPanelLargeEnough:
      'هذا الطلب يذهب إلى ثلاث شركات أو أكثر، فالمادة 15/د محقَّقة ولا يلزمه استثناء ولا إقرار. أزِل الاستثناء بدل تسجيل واحد لا يُحتاج إليه.',
    drA15dPremiumOneExemption:
      'القسط السنوي المتوقَّع خاصٌّ بالمادة 15/د/4 وحدها. امسحه، أو اختر ذاك الاستثناء.',
    drA15dReasonTooShort:
      'السبب المكتوب يكون {الأدنى} أحرف على الأقل. السجلّ يقول لماذا، و«نعم» ليست سبباً.',
    drAccessWindowEnded:
      'انتهت مدّة دخولك المحدَّدة. راجع مسؤول النظام في مكتبك ليمدّها إن كان العمل ما زال قائماً.',
    drAccessWindowEndBeforeStart:
      'تاريخ انتهاء مدّة الدخول قبل تاريخ بدئها. راجع التاريخين.',
    drAccessWindowNotStarted:
      'مدّة دخولك لم تبدأ بعد. حسابك مفتوح من تاريخ لاحق — راجع مسؤول النظام في مكتبك إن كان التاريخ خطأ.',
    drAccountIsDisabled:
      'هذا الحساب موقوف. راجع مسؤول النظام في مكتبك ليعيد تفعيله.',
    drAccountTemporarilyLocked:
      'أُقفل الحساب مؤقتاً بعد محاولات دخول خاطئة متتابعة. انتظر قليلاً ثم أعد المحاولة، أو استعد كلمة المرور.',
    drAccountNeedsAName:
      'الحساب الذي لا سجلّ شخص له يحتاج اسماً مكتوباً — هو ما يُقرأ به كلُّ سطر تدقيق لهذا الحساب.',
    drAcknowledgementBeforeDelivery:
      'تاريخ الإقرار بالاستلام قبل تاريخ التسليم. راجع التاريخين.',
    drAlertCannotBeEscalated:
      'حالة هذا التنبيه لا تسمح بتصعيده. اقرأ حالته على قائمة التنبيهات.',
    drAlertNeedsEscalationFirst:
      'صعّد هذا التنبيه أولاً، ثم يُبلَّغ به الجهة المختصّة.',
    drAnswersUnknownQuestions:
      'في الأجوبة أسئلة ليست من هذا الاستبيان، وقد يكون تغيّر بعد أن فتحت الصفحة. أعِد تحميل الصفحة وأجب من جديد.',
    drAnswersKeyedByQuestion:
      'أجوبة الاستبيان تُحفَظ من الشاشة نفسها. أعِد تحميل الصفحة وأجب من النموذج بدل كتابتها بيدك.',
    drAnswerIsMissing:
      'سؤالٌ في الاستبيان بلا جواب. أجب كل الأسئلة — الناقص منها مُعلَّم على النموذج.',
    drAnswerMustBeWholeNumber:
      'هذا السؤال جوابه عدد صحيح لا يزيد على {الأعلى}. اكتب عدداً داخل المدى.',
    drAnswerMustBeYesOrNo:
      'هذا السؤال جوابه نعم أو لا. اختر أحدهما من النموذج.',
    drApiIntegrationNeedsEndpoint:
      'الربط البرمجي يحتاج عنوانه. اكتب العنوان، أو اختر طريقة ربط أخرى.',
    drAssessmentEditNeedsDraft:
      'لا يُعدَّل الاستبيان إلا والتقييم مسوَّدة. اقرأ حالة التقييم عليه.',
    drAssessmentNoLines:
      'تقييم الاحتياج لا يوصي بأي فرع تغطية، فلا شيء يُركَّب. أعِد النظر في أجوبة التقييم.',
    drAssessmentRejectNeedsReason:
      'رفض تقييم الاحتياج يحتاج سبباً مكتوباً. اكتب السبب ثم سجّل الرفض.',
    drAssessmentReturnNeedsReason:
      'إعادة تقييم الاحتياج للتعديل تحتاج سبباً مكتوباً. اكتب ما يُصحَّح فيه.',
    drAsOfDateNeedsRating:
      'كتبت تاريخاً بلا تصنيف مالي. اكتب التصنيف بجانبه، أو امسح التاريخ.',
    drCancellationNeedsActivePolicy:
      'يُسجَّل الإلغاء على وثيقة سارية. اقرأ حالة الوثيقة عليها.',
    drCancellationNoPremium:
      'لم يُسجَّل على هذه الوثيقة قسطٌ مُصدَر ولا مدّة، فلا يُحسَب قسطُ إلغاءٍ مُرتجَع. سجّل الإصدار أولاً.',
    drCancellationPremiumNotPositive:
      'القسط الساري على هذه الوثيقة بعد ملاحقها المطبَّقة ليس موجَباً، فلا يُحسَب قسطُ إلغاءٍ مُرتجَع. راجع ملاحق الوثيقة.',
    drCannotDeactivateSelf:
      'لا توقف حسابك الإداري بنفسك. يوقفه مسؤولٌ ثانٍ إن كان ذلك المطلوب.',
    /*
     * 🔴 WALK FINDING S7, AND THE SENTENCE SAYS WHERE THE READER GOES INSTEAD — decision 180 ruling
     * 1's own requirement: say what happened and what the broker does next.
     *
     * ⚠️ «من «الأمان»» rather than «من إعداداتك»: «الأمان» is the shipped tab label, and a refusal
     * naming a screen by a word that is not on it sends the reader looking for something else.
     */
    drCannotResetOwnSecondFactor:
      'لا تُصفِّر مصادقتك من شاشة الإدارة. أعِد اقترانها بنفسك من «الأمان»، فهي تتحقّق من كلمة مرورك ومن رمزك الحالي أولاً.',
    drCategoryNothingBlocked:
      'لا سجلّ في هذه الفئة في مرحلة الحجب الآن — إمّا لا مدّة احتفاظ محدَّدة لها، أو حجزٌ قانونيٌّ ساري يغطّيها كلها فتُحفَظ تحته لا تحت حجب الاحتفاظ.',
    drCategoryNoRetentionClock:
      'هذه الفئة لا مهلة احتفاظ لها في النظام، فلا سجلّ فيها في مرحلة الحجب ولا شيء يُستخرَج. شاشة الاحتفاظ والإتلاف تقول أي الفئات يراقبها النظام ولماذا لا يراقب غيرها.',
    drCategoryRaisesNoNotice:
      'النظام لا يحلّ أي سجلّات تعنيها هذه الفئة، فلا يرفع لها تنبيهاً ولا شيء يُمَدّ. تمديد فئة لا تراقبها المهلة يسجّل قراراً عن سجلّات لا يستطيع أحد عدَّها.',
    drCbjApprovalDateNotADay:
      'تاريخ اعتماد البنك المركزي ليس يوماً موجوداً. اختره من منتقي التاريخ.',
    drCbjApprovalNeedsStatus:
      'تاريخُ اعتمادِ البنك المركزي لا يُسجَّل بلا حالة. أعطِ الاعتماد حالته (ساري أو موقوف أو ملغى)، أو امسح التاريخ معه.',
    drCbjBranchExactlyOne:
      'اختر فرعاً واحداً: إمّا من القائمة المشتركة أو من فروع مكتبك.',
    drCertificateCoverageNotInForce:
      'تغطية هذه الوثيقة لم تبقَ سارية، فلا تُصدَر شهادة تأمين عليها. اقرأ حالة الوثيقة عليها.',
    drCertificateNeedsIssuedPolicy:
      'لم تُصدَر هذه الوثيقة بعد، فلا تغطية تُشهَد. سجّل الإصدار أولاً.',
    drCertificateNeedsExecuted:
      'تُصدَر شهادة الإتلاف بعد تسجيل تنفيذ الإتلاف. سجّل التنفيذ أولاً.',
    drChannelCustomerSideOnly:
      'قناة العميل تحمل العميل وحده ولا تحمل شركة تأمين. اختر العميل، وامسح الشركة.',
    drChannelDerivesMethod:
      'وسيلة الدفع تُشتَقّ من القناة، والوسيلة التي اخترتها تخالف قناتها. أزل الوسيلة واترك القناة تحدّدها.',
    drChannelInsurerSideOnly:
      'قناة الشركة تحمل شركة التأمين وحدها ولا تحمل عميلاً. اختر الشركة، وامسح العميل.',
    drChannelIsDisabled:
      'قناة الدفع هذه موقوفة. أعِد تفعيلها من شاشة قنوات الدفع، أو اختر غيرها.',
    drChannelNotSecureEnough:
      'بيانات بهذا التصنيف لا تُشارَك على هذه القناة. اختر قناة آمنة من القائمة.',
    drChannelNotThisCustomers:
      'قناة الدفع التي اخترتها ليست من قنوات عميل هذه الفاتورة. اختر من قنواته.',
    drChannelNotThisInsurers:
      'قناة الدفع التي اخترتها ليست من قنوات شركة تأمين هذه الوثيقة. اختر من قنواتها.',
    drChannelSideMismatch:
      'قناة الدفع هذه لجهة غير جهة هذه الفاتورة — قناة العميل للتحصيل منه، وقناة الشركة للتوريد إليها. اختر القناة المناسبة.',
    drClaimAdjusterDateBeforeLoss:
      'التاريخ الذي كتبته قبل تاريخ الحادث، ولا يُعايَن حادث لم يقع بعد. راجع التاريخين.',
    drClaimAdjusterProgressEmpty:
      'اكتب تاريخ إتمام المعاينة أو تاريخ إتمام التحقيق أو كليهما. حفظٌ بلا تاريخ لا يسجّل شيئاً.',
    drClaimApprovedAboveEstimate:
      'المبلغ المعتمد أكبر من الخسارة المقدَّرة، والشركة لا تعتمد أكثر من المطلوب. راجع الرقمين.',
    drClaimApprovedAmountNotPositive:
      'المبلغ المعتمد يكون أكبر من صفر. اكتب المبلغ كما اعتمدته شركة التأمين.',
    drClaimAssessmentAlreadyConcluded:
      'صدر قرار التقدير على هذه المطالبة. اقرأه على المطالبة، ولتصحيحه راجع شركة التأمين.',
    drClaimAssessmentPhaseClosed:
      'انتهت مرحلة التقدير على هذه المطالبة، فلا يُسجَّل تقدّم الخبير بعدها. اقرأ قرار التقدير على المطالبة.',
    drClaimClosureNeedsPaymentConfirmed:
      'أكّد استلام العميل دفعة التسوية أولاً، ثم تُغلق المطالبة.',
    drClaimClosureNeedsSettledOrDeclined:
      'تُغلق المطالبة بعد تسويتها وتأكيد استلام العميل دفعتَها، أو إن كانت مرفوضة. اقرأ حالتها على المطالبة.',
    drClaimDeclinedHasNoPayment:
      'هذه المطالبة مرفوضة فلا دفعة تسوية تُؤكَّد. أغلقها بلا تأكيد دفعة.',
    drClaimDeductibleAboveApproved:
      'التحمّل أكبر من المبلغ المعتمد، فيصير الصافي بالسالب. راجع الرقمين.',
    drClaimDeductibleNegative:
      'التحمّل لا يكون بالسالب. اكتبه صفراً إن لم يكن على هذه المطالبة تحمّل.',
    drClaimDocumentationIncomplete:
      'المستندات المطلوبة لهذه المطالبة ناقصة، والناقص منها مُعلَّم على قائمة المستندات. أرفقه ثم أعد الإرسال للتقدير.',
    drClaimDocumentsNeedRegistration:
      'سجّل المطالبة عند شركة التأمين أولاً، ثم أرفق مستنداتها.',
    drClaimEstimatedLossNotPositive:
      'قيمة الخسارة المقدَّرة تكون أكبر من صفر. اكتب المبلغ المقدَّر كما بلّغ عنه العميل.',
    drClaimFilterPolicyOrCustomer:
      'صفِّ المطالبات بالوثيقة أو بالعميل، لا بالاثنين. أزل أحد المرشِّحين.',
    drClaimHasNoLossAdjuster:
      'لم يُسجَّل خبير معاينة على هذه المطالبة. سجّلها عند شركة التأمين أولاً — الخبير يُسجَّل مع التسجيل.',
    drClaimMedicalReportClassification:
      'التقرير الطبي بيانات شخصية حسّاسة، فيُصنَّف «سري جداً» ولا شيء أدنى من ذلك. غيّر التصنيف ثم أرفقه.',
    drClaimNeedsSecondApprover:
      'هذه التسوية تحتاج معتمِداً ثانياً قبل أن تُعَدّ مسوّاة. يعتمدها شخص ثانٍ من حَمَلة الصلاحية.',
    drClaimPaymentDateBeforeLoss:
      'تاريخ استلام الدفعة قبل تاريخ الحادث. راجع التاريخ.',
    drClaimRegistrationNeedsNotified:
      'لا تُسجَّل المطالبة عند الشركة إلا وهي «مُبلَّغ عنها». حدّث الصفحة واقرأ حالتها الحالية.',
    drClaimSecondApproverNotRequired:
      'هذه التسوية لا تحتاج معتمِداً ثانياً، فسجّلها من زرّ التسوية نفسه.',
    drClaimSettledWithoutSettlementRow:
      'المطالبة مسوّاة ولا سجلّ تسوية عليها، فلا شيء تُؤكَّد دفعتُه. راجع مسؤول النظام في مكتبك.',
    drClaimSettlementBlockedRetention:
      'انتهت مدّة الاحتفاظ بهذه التسوية فصارت في مرحلة الحجب، ولا يُعمل عليها. راجع شاشة الاحتفاظ والإتلاف.',
    drClaimSettlementNeedsApproval:
      'تُسجَّل التسوية على مطالبة معتمدة كلياً أو جزئياً. المرفوضة لا تسوية لها، والمسوّاة أو المغلقة انتهت.',
    drClaimThirdPartyFlagMissing:
      'كتبت بيانات طرف ثالث ولم تؤشّر أن في المطالبة طرفاً ثالثاً. أشّر الخانة، أو امسح البيانات.',
    drClaimVerdictNeedsAdjusterProgress:
      'لم يُتِمّ خبير المعاينة المعاينة والتحقيق. سجّل تاريخَي إتمامهما على المطالبة قبل قرار التقدير.',
    drClaimVerdictNeedsSubmission:
      'أرسل المطالبة للتقدير أولاً، ثم يُسجَّل قرار التقدير عليها.',
    drCollectedDoesNotReconcile:
      'المحصَّل لا يطابق المفوتَر. سجّل الفرق كحالة تسوية — الفرق لا يُشطَب من هنا.',
    drCollectionAmountNotPositive:
      'المبلغ المحصَّل يكون أكبر من صفر. اكتب المبلغ كما وصل.',
    drCollectionNeedsInvoiced:
      'يُسجَّل سند التحصيل على فاتورة مُصدَرة لم تُحصَّل بعد. اقرأ حالة الفاتورة عليها.',
    drCollectionWouldOverpay:
      'هذا المبلغ يرفع المحصَّل فوق المستحقّ. سجّل المبلغ المستحقّ الباقي، والزيادة فرقٌ يُسجَّل كحالة تسوية.',
    drCombinedDutyReasonTooShort:
      'مكتبك أعلن أن شخصاً واحداً قد يؤدّي نصفَي هذا الإجراء، فيُسجَّل الإجراء بسبب مكتوب، {الأدنى} أحرف على الأقل، يقول لماذا أدّاهما الشخص نفسه. يُحفَظ دائماً ويظهر في تقرير الاعتماد الذاتي.',
    drCommissionEffectiveFromNotADate:
      'تاريخ بدء السريان ليس يوماً موجوداً. اكتبه من منتقي التاريخ.',
    drCommissionEntryNotOutstanding:
      'لا يُعدَّل يدوياً إلا قيدُ عمولة ما زال مستحقاً. اقرأ حالة القيد على كشف العمولات.',
    drCommissionEntryWasReversed:
      'هذا القيد مردود، والمردود لا يُسوّى. اقرأ قيد الردّ المقابل له.',
    drCommissionGovernedRateOutOfRange:
      'النسبة التي يحكمها الاتفاق خارج المدى المسموح، فلا يُركَّب القيد. صحّح النسبة على الاتفاق.',
    drCommissionLineNotInCatalogue:
      'هذا الفرع ليس من فروع التأمين في القائمة المشتركة، واتفاق العمولة لا يُسجَّل على فرع لا يطابقه شيء آخر. اختر فرعاً من القائمة.',
    drCommissionNoAgreementInForce:
      'لا اتفاق عمولة سارياً لهذه الشركة وهذا الفرع في ذلك التاريخ. سجّل الاتفاق على جدول النسب أولاً.',
    drCommissionNoOverridePending:
      'لا تعديل يدوي معلَّقاً على هذا القيد، فلا شيء يُعتمَد. اقرأ القيد على كشف العمولات.',
    drCommissionOverrideAbovePremium:
      'مبلغ التعديل اليدوي أكبر من القسط. راجع المبلغ.',
    drCommissionOverrideNegative:
      'مبلغ التعديل اليدوي لا يكون بالسالب. اكتب المبلغ الصحيح للعمولة.',
    drCommissionOverridePendingBlocks:
      'على هذا القيد تعديل يدوي معلَّق. اعتمده أو ارفضه، ثم سوِّ القيد.',
    drCommissionPolicyHasNoPremium:
      'لم يُسجَّل قسط مُصدَر على هذه الوثيقة، والعمولة تُحسَب على القسط. سجّل الإصدار أولاً.',
    drCommissionRateOutOfRange:
      'نسبة العمولة خارج المدى المسموح، والأعلى {الأعلى}%. اكتب النسبة كما في الاتفاق.',
    drCommissionReversalBlocks:
      'على هذا القيد ردُّ عمولة ناشئ عن ملحق على الوثيقة. أنهِ الردّ أولاً، ثم سوِّ القيد.',
    drCommissionStatementMismatch:
      'مبلغ كشف الشركة لا يطابق العمولة المسجَّلة. سجّل الفرق كحالة تسوية — الفرق لا يُشطَب من هنا.',
    drCommissionSupersedingTooEarly:
      'الاتفاق المفتوح لهذه الشركة وهذا الفرع بدأ في تاريخ لاحق لما كتبت، والنسبة الجديدة لا تبدأ قبل التي تحلّ مكانها. اختر تاريخاً لا يسبقه.',
    drCommissionVatRateOutOfRange:
      'نسبة ضريبة المبيعات خارج المدى المسموح، والأعلى {الأعلى}%. راجع النسبة.',
    drCommissionWouldExceedPremium:
      'العمولة المحسوبة أكبر من القسط. راجع النسبة على الاتفاق.',
    drCompanyAdminGrantsUnknown:
      'مجموعة صلاحيات مسؤول الشركة تسمّي رموزاً ليست في القائمة، فلم تُسجَّل الشركة. راجع مجموعة الصلاحيات.',
    drCompanyInviteIsOperators:
      'دعوة مسؤول شركة تأمين من عمل مشغّل المنصّة وحده.',
    drCompanyLinesNotInCatalogue:
      'بعض الفروع المرخَّصة للشركة ليست من القائمة المشتركة، وفروعها تُختار من الفروع القياسية. اختر من القائمة.',
    drCompanyNotInSharedCatalogue:
      'هذه الشركة ليست في القائمة المشتركة. سجّلها باسمها العربي واسمها الإنجليزي بدلاً من اختيارها.',
    drCompanyRecordIsForInsurer:
      'هذه الشاشة تعرض لشركة التأمين سجلَّها على المنصّة، وجهتك ليست شركة تأمين. هي ليست فارغة — هي ليست لك.',
    drComparisonDuplicateScore:
      'أعطيت هذه الشركة درجتين في المقارنة نفسها. أبقِ واحدة.',
    drComparisonInsurerNoQuote:
      'لا عرض حالياً من هذه الشركة على هذا الطلب، فلا صفّ لها في المقارنة. سجّل عرضها أولاً.',
    drComparisonNeedsAQuotation:
      'لا عروض حالية على هذا الطلب تُقارَن. سجّل عرضاً واحداً على الأقل أولاً.',
    drComparisonScoreOutOfRange:
      'الدرجة خارج المدى المسموح، وهو من {الأدنى} إلى {الأعلى}. اكتب درجة داخله.',
    drCompetingQuoteIsRecommended:
      'العرض المنافس يكون غير العرض الموصى به. اختر عرضاً آخر.',
    drComplaintAlreadyClosed:
      'هذه الشكوى مغلقة أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drComplaintClosedActRefused:
      'هذه الشكوى مغلقة، فلا تُعدَّل. سجّل شكوى جديدة إن ظهر موضوع جديد.',
    drComplaintClosedNoEscalate:
      'هذه الشكوى مغلقة، فلا تُصعَّد. سجّل شكوى جديدة إن ظهر ما يُصعَّد.',
    drComplaintClosedNoReopen:
      'هذه الشكوى مغلقة، والمغلقة لا تُعاد فتحها. سجّل شكوى جديدة إن عاد العميل بالموضوع نفسه.',
    drComplaintClosedNoAction: 'هذه الشكوى مغلقة، فلا إجراء عليها بعد ذلك.',
    drComplaintClosureNeedsResolved:
      'تُغلق الشكوى بعد معالجتها. سجّل المعالجة أولاً.',
    drComplaintHasNoResolver:
      'هذه الشكوى معالَجة ولا يُعرَف من عالجها، فلا يمكن التحقّق من فصل المهام في اعتماد الإغلاق. راجع مسؤول النظام في مكتبك.',
    drComplaintResolvedAwaitSignoff:
      'هذه الشكوى معالَجة وتنتظر اعتماد الإغلاق. اعتمد إغلاقها أو أعِد فتحها.',
    drComplaintResolvedAwaitSignoffAssign:
      'هذه الشكوى معالَجة وتنتظر اعتماد الإغلاق، فلا تُسنَد إلى أحد. اعتمد إغلاقها أو أعِد فتحها.',
    drComplaintResolvedInternally:
      'هذه الشكوى عُولجت داخلياً، فلا تُصعَّد. أعِد فتحها إن لم يقبل العميل المعالجة.',
    drComplaintResolvedNothingToAssign:
      'هذه الشكوى معالَجة، فلا تُسنَد إلى أحد. أعِد فتحها إن بقي فيها عمل.',
    drConsentAlreadyWithdrawn:
      'هذه الموافقة مسحوبة أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drConsentSubjectExactlyOne:
      'الموافقة تُسجَّل لصاحب بيانات واحد: عميل أو شخص مؤمَّن عليه أو عميل محتمل. اختر واحداً.',
    drConsentWasNeverGranted:
      'هذه الموافقة لم تُمنَح أصلاً، فلا شيء يُسحَب. اقرأ حالتها على سجلّ الموافقات.',
    drCoverageScheduleIsEmpty:
      'جدول التغطية بلا بند واحد. اكتب بنوده على النموذج.',
    drCoverageScheduleValueType:
      'قيمةٌ في جدول التغطية ليست نصّاً ولا رقماً. اكتبها من النموذج.',
    drCoverageScheduleWrongShape:
      'جدول التغطية يُحفَظ من الشاشة نفسها. أعِد تحميل الصفحة واكتبه من النموذج بدل كتابته بيدك.',
    drCurrencyMustBeSupported:
      'هذا النظام يحفظ المبالغ ويجمعها بالدينار الأردني وحده ولا يحمل أسعار صرف، فعرضٌ بعملة أخرى لا يُجمَع في أي رقم قسط بلا أن يكون خطأً صامتاً. اكتب العرض بالدينار.',
    drCurrencyThreeLetters: 'رمز العملة ثلاثة أحرف. اختر العملة من القائمة.',
    drCustomerAddressCorporateOnly:
      'العنوان المسجَّل خانةُ عميلٍ شركة، وهذا العميل فرد — ولا عنوان مسجَّل على سجلّ الفرد.',
    drCustomerContactNothingToFix:
      'لم تكتب شيئاً يُصحَّح. اكتب الهاتف أو البريد أو العنوان المسجَّل، واحداً منها على الأقل.',
    drCustomerCorrectionNoChange:
      'كل قيمة كتبتها هي القيمة المسجَّلة أصلاً، فلا شيء يُصحَّح ولا شيء يُعاد فحصه.',
    drCustomerIdentifiersIndividual:
      'تاريخ الميلاد ورقم الجواز خانتا عميلٍ فرد، وهذا العميل شركة. هما على سجلّات مالكي الشركة — صحّحهما هناك.',
    drCustomerIdentifiersNothingToFix:
      'لم تكتب شيئاً يُصحَّح. اكتب تاريخ الميلاد أو الجنسية أو رقم الجواز.',
    m7DrRemittanceNeedsWhole:
      'لم يُقبَض من العميل كامل مبلغ هذه الدفعة بعد. سجّل ما تبقّى منها أولاً، ثم سجّل إرسالها إلى الشركة.',
    m8DrTotalNotThree:
      'مجموع الفاتورة لا يساوي القسط والضريبة والرسوم معاً. راجع المبالغ الثلاثة ثم أعد المحاولة.',
    m8DrInstalmentsCannotShare:
      'لا يمكن توزيع القسط والضريبة والرسوم على هذه الدفعات بمبالغها الحالية. عدّل مبالغ الدفعات ثم أعد المحاولة.',
    m8DrTransferDayToCome:
      'يوم التحويل لم يأتِ بعد. اكتب اليوم الذي خرج فيه المال فعلاً.',
    m8DrWaitsCheque:
      'يوجد شيك لهذه الدفعة لم يُحصَّل ولم يُعَد بعد، ومع هذا المبلغ تُدفَع مرّتين. سجّل رجوع الشيك أولاً، أو انتظر حتى يحصّله البنك.',
    m8DrChequeNoPayment:
      'لم تُسجَّل بعد الدفعة التي كُتِب لها هذا الشيك. سجّلها أولاً: توريد لشركة تأمين، أو مرتجع، أو مال مطالبة.',
    m8DrChequePaid: 'سُجِّلت دفعة بهذا الشيك، فلا يُلغى.',
    m8DrChequeVoidReason: 'اكتب سبب إلغاء الشيك.',
    m8DrInstalmentChanged:
      'تغيّرت هذه الدفعة قبل لحظات: أُلغيت فاتورتها أو دفعها العميل لشركة التأمين. حدّث الصفحة وراجعها.',
    m8DrMoneyRepeated:
      'سُجِّل المبلغ نفسه في اليوم نفسه من قبل. إن كانت حركة أخرى فأكّد ذلك، وإلا فلا تسجّلها مرّة ثانية.',
    m8DrInsurerCheque:
      'الشيك المؤجل ليس مالاً بعد. سجّل المبلغ يوم يحصّله البنك.',
    m8DrBalanceDinars: 'رصيد العميل بالدينار، وهذه الفاتورة بعملة أخرى.',
    m8DrDayToCome:
      'هذا اليوم لم يأتِ بعد. اكتب اليوم الذي تحرّك فيه المال فعلاً.',
    m8DrIban: 'رقم الآيبان غير صحيح. انقله كما هو على كشف البنك.',
    m8DrTrustOpen:
      'يوجد حساب أمانة مفتوح لهذا النوع من التأمين. أغلقه أولاً ثم سجّل الجديد.',
    m8DrTrustCloseEarly: 'يوم الإغلاق قبل يوم فتح الحساب. راجع التاريخ.',
    m8DrTrustClosed: 'هذا الحساب مغلق من قبل.',
    m8DrTrustNone:
      'لا يوجد حساب أمانة مفتوح لهذا النوع من التأمين. سجّله أولاً من شاشة حساب الأمانة.',
    m8DrTrustHoldsLess:
      'الموجود من هذا المال في حساب الأمانة {الموجود} فقط، والباقي مال غيره. اكتب مبلغاً لا يزيد عليه.',
    m8DrStPeriod: 'آخر يوم في الكشف قبل أول يوم فيه. راجع التاريخين.',
    m8DrStLinesNeeded:
      'ملف PDF أو الصورة يُحفَظ ولا تُقرأ أسطره. اكتب الأسطر في الجدول ثم احفظ.',
    m8DrStLineOutside:
      'تاريخ السطر رقم {السطر} خارج أيام الكشف. راجع تاريخه أو أيام الكشف.',
    m8DrStNotAddUp:
      'رصيد أول المدة مع الأسطر يساوي {المحسوب}، ورصيد آخر المدة المكتوب {المكتوب}. راجع الأسطر والرصيدين.',
    m8DrStDaysKept:
      'يوجد كشف محفوظ لهذا الحساب من {من} إلى {إلى}، وأيامه تتداخل مع هذا الكشف.',
    m8DrStTaken:
      'هذا السطر أو أحد السندات المختارة مُطابَق من قبل. حدّث الصفحة واختر من الباقي.',
    m8DrStAmounts:
      'مجموع السندات {السندات} والسطر {السطر}. اختر سندات مجموعها يساوي السطر.',
    m8DrDiffReason:
      'يوجد فرق مفتوح على هذا السطر. اكتب لماذا هذه السندات هي نفسها السطر.',
    m8DrDiffClosed: 'هذا الفرق مُقفَل من قبل.',
    m8DrStUnreadable:
      'لم نستطع قراءة هذا الملف. ارفع كشف البنك بصيغة إكسل أو CSV، أو اكتب الأسطر بيدك.',
    m8DrStHeadings:
      'لم نجد في الملف عمود التاريخ وعمود المبلغ. تأكّد أنّ صفّ العناوين موجود فيه، أو اكتب الأسطر بيدك.',
    m8DrStLineBad:
      'السطر رقم {السطر} بلا تاريخ أو بلا مبلغ يُقرأ. صحّحه ثم أعد المحاولة.',
    m8DrStEmpty: 'لا توجد أسطر في هذا الملف.',
    m8DrMeansOne: 'يجب أن تبقى وسيلة دفع واحدة على الأقل مفتوحة.',
    m8DrMeansUnknown: 'وسيلة الدفع هذه غير موجودة في القائمة. اختر واحدة منها.',
    m8DrMeansOff:
      'مكتبك أوقف وسيلة الدفع هذه. اختر غيرها، أو أعد فتحها من إعدادات المال.',
    m8DrChequeNotMoney:
      'الشيك لا يُحسب مقبوضاً حتى يحصّله البنك. سجّله في شاشة الشيكات.',
    m8DrReferenceNeeded:
      'اكتب مرجع هذه الدفعة كما يظهر على إشعار البنك أو الوسيلة.',
    m8DrPartyNeeded:
      'اكتب اسم الجهة التي دفعت بهذه الوسيلة: جهة العمل أو جهة التمويل.',
    m8DrMeansNeeded: 'اختر كيف دُفِع المبلغ.',
    m8DrKindLaw:
      'اسم هذا النوع منقول من التعليمات ولا يُعدَّل. يمكنك تعديل الفروع المرتبطة به.',
    m8DrBarredNeeds:
      'قسط هذا النوع لا يستلمه الوسيط: {النوع}. يدفعه العميل لشركة التأمين مباشرة، أو تكتب إقراراً بسبب.',
    m8DrDeclarationNotHeld:
      'ليس لديك صلاحية هذا الإقرار. اطلب ممّن يملكها في مكتبك أن يسجّله.',
    m8DrPaidDirect:
      'دفع العميل هذه الدفعة لشركة التأمين مباشرة، فلا يُقبَض عليها شيء.',
    m8DrRepeated:
      'قُبِض المبلغ نفسه على هذه الدفعة في اليوم نفسه. إن كانت دفعة أخرى فأكّد ذلك، وإلا فلا تسجّلها مرّة ثانية.',
    m8DrChequeNotWritten:
      'لا يوجد شيك مكتوب بهذا الرقم وبمبلغ {المبلغ} لهذه الجهة. سجّله أولاً في شاشة الشيكات.',
    m8DrChequeTaken: 'شيك بهذا الرقم من هذا البنك مسجَّل من قبل.',
    m8DrChequeStep:
      'لا يمكن نقل الشيك إلى هذه الحالة من حالته الآن. حدّث الصفحة وراجع حالته.',
    m8DrChequeStepEarly:
      'آخر خطوة على هذا الشيك كانت يوم {اليوم}. اكتب ذلك اليوم أو يوماً بعده.',
    m8DrChequeReason: 'اكتب سبب إعادة الشيك كما ذكره البنك.',
    m8DrChequeMoved:
      'غيّر زميل حالة هذا الشيك قبل لحظات. حدّث الصفحة وراجع حالته.',
    m8DrChequeDinars: 'الشيك يُسجَّل بالدينار، وهذه الفاتورة بعملة أخرى.',
    m8DrChequePayee: 'اختر لمن كُتِب الشيك: شركة تأمين واحدة أو عميل واحد.',
    m8DrChequeMore:
      'مبلغ الشيك أكبر ممّا بقي على هذه الدفعة، بعد حساب الشيكات الأخرى المستلَمة لها.',
    m8DrNoInsurer:
      'هذا الرصيد الافتتاحي لا يذكر شركة تأمين، فلا توجد شركة تُبلَّغ.',
    m8DrNoticeEarly:
      'موعد هذه الدفعة {اليوم}، ولا تُعدّ غير مدفوعة قبله. راجع تاريخ الإبلاغ.',
    m8DrCarried: 'سُجِّل من قبل أنّ المكتب تحمّل هذه الدفعة.',
    m8DrNothingOwed: 'لا شيء باقٍ على العميل في هذه الدفعة.',
    m8DrClosureAsked: 'طُلِب إقفال هذا الدين من قبل، والطلب ينتظر الموافقة.',
    m8DrDebtCheque:
      'يوجد شيك لهذه الدفعة لم يُحصَّل ولم يُعَد بعد. انتظر نتيجته قبل طلب الإقفال.',
    m8DrDebtRefusal:
      'اكتب سبب الرفض في عشرة أحرف على الأقل، ليعرف صاحب الطلب ماذا يفعل.',
    m8DrDebtChanged:
      'وصل مال أو شيك لهذا الدين بعد الطلب. ارفض الطلب، ثم اطلب إقفال ما بقي.',
    m8DrClosureDecided: 'بُتَّ في هذا الطلب من قبل. حدّث الصفحة.',
    m8DrCredited: 'ما أعادته شركة التأمين عن هذا المرتجع مسجَّل من قبل.',
    m8DrNotCredited:
      'لم تُعِد شركة التأمين هذا المال بعد، فلا يوجد رصيد يبقى للعميل. سجّل أولاً ما أعادته الشركة.',
    m8DrBalanceLess: 'رصيد العميل {الموجود}. اكتب مبلغاً لا يزيد عليه.',
    m8DrBalanceFit:
      'هذه الدفعة لا تأخذ هذا المبلغ: إمّا مدفوعة أو ملغاة، أو الباقي عليها أقلّ منه.',
    m8DrRefundPaid: 'دُفِع هذا المرتجع للعميل كلّه من قبل.',
    m8DrRefundChanged: 'تغيّر هذا المرتجع قبل لحظات. حدّث الصفحة وراجعه.',
    m8DrHandedEarly:
      'استلم المكتب هذا المال يوم {اليوم}. اكتب ذلك اليوم أو يوماً بعده.',
    m8DrBeforeDecision:
      'قرّرت شركة التأمين يوم {اليوم}. اكتب ذلك اليوم أو يوماً بعده.',
    m8DrNoDecided: 'لم تقرّر شركة التأمين مبلغاً لهذه المطالبة بعد.',
    m8DrClaimNotHeld:
      'لا يوجد عند المكتب مال لهذه المطالبة: لم يُستلَم، أو سُلِّم من قبل.',
    m8DrTransferBeforeCollection:
      'يوم التحويل قبل يوم قبض الدفعة من العميل. راجع التاريخ.',
    m8DrTransferReferenceTaken:
      'هذا المرجع مسجَّل على تحويل آخر لشركة التأمين نفسها. اكتب مرجع هذا التحويل كما في كشف البنك.',
    m8DrTransferAlreadySent:
      'وُرِّد كل ما لشركة التأمين من هذه الدفعة من قبل. لا شيء باقٍ ليُحوَّل.',
    m8DrTransferUnknownInstalment:
      'إحدى الدفعات المختارة لم تعد تنتظر التوريد. حدّث الصفحة واختر من جديد.',
    m8DrTransferOneInsurer:
      'التحويل الواحد لشركة تأمين واحدة. اختر دفعات شركة واحدة فقط.',
    m8DrTransferOneType:
      'سند الصرف الواحد لنوع واحد من التأمين. سجّل دفعات تأمين الحياة في تحويل، ودفعات التأمينات العامة في تحويل آخر.',
    m7DrClaimNeedsMoneyRoute:
      'حدّد كيف يصل المبلغ إلى العميل: عبر المكتب، أم من الشركة إليه مباشرة.',
    drOpeningAlreadyRecorded:
      'هذا الرصيد مسجَّل من قبل: العميل نفسه والمبلغ والتاريخ والرقم القديم. لا يُسجَّل مرتين.',
    drOpeningNoPaper:
      'الرصيد الافتتاحي ليس فاتورة صدرت من النظام، فلا ورقة له هنا. استعمل ورقته القديمة.',
    drLossPeriodNeedsUnit:
      'اكتب مدة التبليغ عن الخسارة ووحدتها معاً: الرقم، ثم ساعات أو أيام أو أيام عمل.',
    drLifeInsuredPersonsOnly:
      'المؤمَّن عليه يُسجَّل في تأمين الأشخاص فقط. احذفه من هذه الوثيقة.',
    drPolicyMissingContent:
      'ينقص الوثيقة {العدد} من بيانات العقد. أكملها، أو اكتب سبب الإصدار من دونها ({الأدنى} أحرف على الأقل).',
    drPolicySimilar:
      'توجد وثائق مشابهة لهذه الوثيقة ({العدد}). راجعها، ثم اكتب سبب الإصدار ({الأدنى} أحرف على الأقل).',
    drPolicyExactDuplicate:
      'هذه الوثيقة مسجَّلة من قبل بكل بياناتها: العميل والشركة والفرع والرقم والتاريخان والقسط. لا تُصدَر مرتين.',
    drPolicyPremiumZero:
      'لا تُصدَر وثيقة بقسط صفر. أدخل القسط كما في وثيقة الشركة.',
    drPolicyPeriodRequired:
      'أدخل تاريخ بداية الوثيقة وتاريخ نهايتها. من دون تاريخ النهاية لا تظهر الوثيقة للتجديد.',
    drBeneficiaryOwnEndorsement:
      'يتغيّر المستفيد بملحق نوعه «تغيير المستفيد» فقط. اختر هذا النوع، أو احذف أسماء المستفيدين.',
    drBeneficiaryNeedsNew: 'اكتب اسم المستفيد الجديد.',
    drLifeBeneficiaryNotice:
      'تغيير المستفيد في تأمين الحياة يحتاج إشعاراً خطياً. ارفع الإشعار أولاً.',
    drShareBeneficiaryOnly: 'الحصة تُكتب للمستفيد فقط.',
    drBeneficiaryShareAllOrNone:
      'اكتب حصة لكل مستفيد، أو لا تكتب حصة لأي منهم.',
    drBeneficiarySharesNotHundred: 'مجموع حصص المستفيدين يجب أن يكون 100.',
    drOpeningDueNotPast:
      'الرصيد الافتتاحي لدين قديم، فتاريخ استحقاقه قبل اليوم. الدين الجديد يُسجَّل بفاتورة.',
    drOpeningAmountZero: 'أدخل مبلغاً أكبر من صفر.',
    drPaperNotUploadedOrFiled:
      'هذه الورقة غير مرفوعة، أو أُرفقت من قبل. اخترها وارفعها مرة أخرى.',
    drCustomerPaperKindAlreadyRecorded:
      'غيَّر شخص آخر نوع هذه الورقة قبلك. حدِّث الصفحة وانظر ما سُجِّل.',
    m7SystemAccountIsNotAPerson:
      'هذا حساب النظام للمهام التلقائية وليس موظفاً. لا يُعطى دوراً ولا يُشغَّل ولا يُربط بأحد.',
    drInstalmentNeeded:
      'هذه الفاتورة تُدفع على دفعات. اختر الدفعة التي تسجّل عليها.',
    drInstalmentNotOnInvoice:
      'هذه الدفعة ليست من دفعات هذه الفاتورة. أعد فتح الفاتورة واختر الدفعة منها.',
    drInstalmentAmountNotPositive:
      'لكل دفعة مبلغ أكبر من صفر. اكتب مبلغ الدفعة أو احذفها.',
    drInstalmentsDoNotAddUp:
      'مجموع الدفعات {المجموع} والفاتورة {الفاتورة}. عدّل الدفعات حتى يتساويا بالفلس.',
    drInstalmentDatesNotInOrder:
      'كل دفعة تستحق بعد التي قبلها. رتّب تواريخ الدفعات.',
    drCompulsoryMotorSplit:
      'التأمين الإلزامي للمركبات يُدفع مرة واحدة. إن قسمته على دفعات فاكتب السبب، {الأدنى} أحرف على الأقل.',
    drDinarHasNoRate:
      'المبلغ المقبوض بالدينار لا سعر صرف له. امسح السعر وتاريخه ومصدره، أو اختر العملة التي دُفع بها.',
    drForeignPaymentNeedsRate:
      'المبلغ المقبوض بعملة غير الدينار يحتاج سعر الصرف وتاريخه ومصدره. أكمل الثلاثة.',
    drRateDayNotValid: 'تاريخ سعر الصرف يومٌ مضى أو اليوم. صحّح التاريخ.',
    drPaymentInInvoiceCurrency:
      'هذه الفاتورة ليست بالدينار، فتُدفع بعملتها. اختر عملة الفاتورة.',
    drPaymentCurrencyNotOffered:
      'هذه العملة ليست في قائمة العملات. اختر عملة من القائمة.',
    drReceiptReferenceTaken:
      'سُجّل على هذه الدفعة سند قبض بالرقم المرجعي نفسه وبمبلغ أو طريقة مختلفة. راجع السند المسجَّل، أو اكتب الرقم المرجعي للسند الجديد.',
    drRemittanceWaitsForDifference:
      'على هذه الدفعة فرقٌ مفتوح مع كشف شركة التأمين. أغلق الفرق من شاشة التسوية ثم سجّل التوريد.',
    drInvoiceIsCancelled:
      'هذه الفاتورة ملغاة، فلا يُسجَّل عليها قبض ولا تُلغى مرة ثانية. افتح الفاتورة التي حلّت محلّها.',
    drInvoiceHasMoneyOnIt:
      'قُبض مبلغ على هذه الفاتورة، فلا تُلغى. ما دُفع يُعاد إلى العميل بحركة ردّ مستقلة.',
    drPrivacyAlreadyTold:
      'هذا العميل مسجَّل أنه أُبلِغ بهذا الإشعار، أو يُرسَل إليه الآن. أعد فتح القائمة.',
    drPrivacyToldDay: 'يوم الإبلاغ يكون بين يوم نشر الإشعار واليوم.',
    drCustomerLinkNotUsable:
      'هذا الرابط لا يعمل. اطلب من المكتب رابطاً جديداً.',
    drCustomerLinkDigitsWrong:
      'هذه ليست آخر أربع خانات من الرقم المسجَّل لدى المكتب. باقي لك من المحاولات: {العدد}.',
    drCustomerPageNotForEmployees: 'العميل وحده يجيب، من الرابط الذي وصله.',
    drMandateTextNoChange: 'هذا هو النصّ الساري نفسه. عدّله ثم انشره.',
    drMandateTextChanged:
      'نشر زميلك نسخة أخرى وأنت تكتب. افتح النصّ من جديد ثم انشر تعديلك.',
    drMandateReasonWritten:
      'كُتِب سبب لهذا العمل من قبل، والسبب المكتوب لا يتغيّر.',
    drMandateNoEmail:
      'لا يوجد بريد إلكتروني مسجَّل لهذا العميل. أضفه في ملفه ثم أرسل الطلب.',
    drMandateNoIdentity:
      'لا يوجد في ملف العميل رقم وطني ولا جواز سفر ولا رقم تسجيل، ولن يستطيع فتح الصفحة بدونه. أضفه ثم أرسل الطلب.',
    drMandateAlreadyWaiting:
      'طُلِب هذا التفويض من العميل ولم يجب بعد. أرسل له الرابط من جديد بدل طلب ثانٍ.',
    drMandatePaperClosed:
      'بريد المكتب متصل، فيوافق العميل من الرابط الذي يصله ولا يُرفَع تفويض ورقي.',
    drMandatePaperMissing: 'أرفق الورقة التي وقّعها العميل.',
    drMandatePaperTooLarge: 'الملف أكبر من 2 ميغابايت. اختر ملفاً أصغر.',
    drMandatePaperType: 'الورقة تكون ملف PDF أو صورة. اختر ملفاً آخر.',
    drMandateLineUnknown: 'اختر فرع تأمين واحداً أو أكثر من قائمة المكتب.',
    drMandateDates: 'تاريخ الانتهاء قبل تاريخ البدء، أو مضى. صحّحه.',
    drMandateRequestNotChosen: 'اختر طلب العميل الذي يخصّه هذا التفويض.',
    drMandateNotReplaceable:
      'لم يعد هذا التفويض سارياً فلا يُعدَّل. اطلب تفويضاً جديداً.',
    drMandateLinkNotNeeded:
      'انتهى هذا التفويض أو أُجيب عنه، فلا رابط يُرسَل له.',
    drMandateAlreadyAnswered:
      'أجاب العميل أو أُلغي الطلب قبل قليل. افتح ملف العميل من جديد لترى النتيجة.',
    drMandateNotInForce: 'هذا التفويض غير سارٍ، فلا شيء يُسحَب.',
    drPrivacySendNeedsMailbox:
      'بريد المكتب غير متصل، فلا يمكن الإرسال. اربط بريد المكتب من الإعدادات أولاً.',
    drCustomerNationalNumberRecorded:
      'الرقم الوطني هذا مسجَّل على عميل آخر: {name}. افتح ملفه بدل فتح ملف ثانٍ.',
    drNationalNumberNotTenDigits: 'الرقم الوطني للأردني عشرة أرقام.',
    drDisabilityKindMissing: 'اختر نوعاً واحداً من الإعاقة على الأقل.',
    drCorrectionRequestNotTheirs:
      'طلب التصحيح الذي اخترته ليس لهذا العميل. اختر طلباً من القائمة.',
    drPolicyImportedFileIncomplete:
      'هذا العميل مستورَد وملفه ناقص، فلا تصدر له وثيقة قبل اكتماله. الناقص: {missing}. أكمله من ملف العميل ثم أعد الإصدار.',
    drImportFileNotAttached: 'لم يُرفَق ملف. اختر القالب بعد تعبئته.',
    drImportFileTooLarge:
      'حجم الملف أكبر من {limit} ميغابايت. اقسمه على ملفين واستورد كلاً وحده.',
    drImportFileTooManyRows:
      'في الملف أكثر من {limit} صف. اقسمه على ملفين واستورد كلاً وحده.',
    drImportFileHasNoDataRows:
      'لا صفّ في الملف غير صفوف المثال. اكتب بيانات عملائك تحت العناوين ثم أعد الرفع.',
    drImportNotExcel:
      'هذا ليس ملف إكسل يمكن قراءته. نزّل القالب، واحفظه بصيغة xlsx بعد تعبئته.',
    drImportHasMacros:
      'في الملف وحدات ماكرو، ولا يُقرأ ملف فيه ماكرو. انسخ البيانات إلى القالب واحفظه بصيغة xlsx.',
    drImportHasExternalContent:
      'الملف مربوط بملف أو موقع خارجي. انسخ البيانات إلى القالب كقيم فقط ثم أعد الرفع.',
    drImportHasFormula:
      'في الخانة {cell} من ورقة «{sheet}» معادلة. اكتب القيمة نفسها بدل المعادلة ثم أعد الرفع.',
    drImportSheetMissing:
      'ورقة «{sheet}» غير موجودة في الملف. نزّل القالب من جديد وانقل بياناتك إليه.',
    drImportSheetUnknown:
      'في الملف ورقة باسم «{sheet}» وليست من أوراق القالب. احذفها ثم أعد الرفع.',
    drImportColumnMissing:
      'عمود «{column}» غير موجود في ورقة «{sheet}». أعد العمود بعنوانه كما في القالب، أو اتركه فارغاً ولا تحذفه.',
    drImportColumnUnknown:
      'عمود «{column}» في ورقة «{sheet}» ليس من أعمدة القالب. احذفه أو أعد عنوانه كما كان.',
    drImportNoRefusedRowsLeft:
      'لم يبقَ صفّ مرفوض ينتظر في هذا الاستيراد، فلا ملف يُنزَّل.',
    drImportRowAlreadyDecided:
      'هذا الصفّ صُحّح أو استُبعد قبل لحظات. حدّث الصفحة لترى حاله.',
    drImportCorrectionNeedsCustomerPermission:
      'تصحيح صفّ مرفوض يُدخل عميلاً، فيلزمه مع صلاحية التصحيح صلاحية إضافة العملاء أو تعديلهم. اطلبها من مدير النظام في مكتبك.',
    drDisabilityDurationMissing: 'حدِّد هل الإعاقة دائمة أم مؤقتة ثم احفظ.',
    drDisabilityNotRecorded:
      'لا إعاقة مسجَّلة لهذا العميل. سجّلها أولاً، ثم سجّل تقريرها الطبي.',
    drDisabilityReportAlreadySeen:
      'سُجِّل الاطلاع على هذا التقرير من قبل، والإعاقة دائمة فلا يُطلب تقريرها ثانية.',
    drDisabilityReportNotAskedAgain:
      'الإعاقة دائمة وتقريرها محفوظ، فلا يُطلب ثانية. إن كان الملف المحفوظ خاطئاً فاكتب السبب ({الأدنى} أحرف على الأقل) وارفع الصحيح.',
    drMedicalReportTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أكبر حجم يُحفظ. احفظ نسخة أصغر من التقرير أو صوّره، فالصور يصغّرها النظام.',
    drMedicalReportNotPdfOrImage:
      'التقرير الطبي يُرفع ملف PDF أو صورة (PNG أو JPEG). هذا الملف ليس أيّاً منها، ولو كان اسمه يوحي بذلك.',
    drAnswerNotOneOfOptions:
      'في الأجوبة خيار ليس من خيارات السؤال. اختر من الخيارات الظاهرة في النموذج.',
    drAnswerTextTooLong:
      'الجواب المكتوب أطول من {الأعلى} حرفاً. اختصره ثم احفظ.',
    drAnswerDateNotReadable:
      'التاريخ غير مفهوم. اكتبه بترتيب سنة-شهر-يوم، مثل 2027-05-31.',
    drAnswerAmountNotReadable:
      'المبلغ يُكتب أرقاماً بالدينار، وبثلاث خانات عشرية على الأكثر، مثل 450.000.',
    drCountryNotKnown:
      'هذه الدولة ليست في قائمة الدول. اختر الدولة من القائمة.',
    drLegalFormNotKnown: 'هذا الشكل القانوني ليس في القائمة. اختره من القائمة.',
    drCustomerRegistrationDateFuture:
      'تاريخ تسجيل الشركة لا يكون في المستقبل. صحّح التاريخ.',
    drCustomerPassportRecorded:
      'رقم الجواز هذا مسجَّل على عميل آخر: {name}. افتح ملفه بدل فتح ملف ثانٍ.',
    drUboPassportRecorded:
      'رقم الجواز هذا مسجَّل على مالك آخر في الشركة نفسها: {name}.',
    drCustomerRegNumberRecorded:
      'رقم السجل التجاري هذا مسجَّل على شركة أخرى في مكتبك: {name}. افتح ملفها بدل فتح ملف ثانٍ.',
    drCustomerIdentifierRecorded:
      'هذا الرقم أو التاريخ مسجَّل من قبل، ولا يُغيَّر من هنا. تُملأ هذه الخانة فقط حين تكون فارغة.',
    drCustomerFieldWrongKind:
      'في النموذج خانة لا تخصّ هذا النوع من العملاء. حدّث الصفحة ثم أعد المحاولة.',
    drCustomerFileNothingToSave:
      'لم تغيّر شيئاً يُحفَظ. عدّل خانة واحدة على الأقل.',
    drCustomerFileChanged:
      'عدّل شخص آخر هذا الملف بعد أن فتحته. حدّث الصفحة لترى آخر نسخة، ثم أعد تعديلك.',
    drKycFileIncomplete: 'لا يُعتمَد الملف قبل اكتماله. الناقص: {missing}.',
    drCustomerUboCorporateOnly:
      'أصحاب المصلحة المنتفعون لعميلٍ شركة، وهذا العميل فرد.',
    drDataSharingAlreadyDecided:
      'صدر القرار على طلب مشاركة البيانات هذا. اقرأه على الطلب.',
    drDateIsNotADay: 'هذا التاريخ ليس يوماً موجوداً. اختره من منتقي التاريخ.',
    drDateNeedsPlainDayOrOffset:
      'هذا التاريخ مكتوب بصيغة لا تحدّد يومه. اختره من منتقي التاريخ بدل كتابته بيدك.',
    drDecisionFilterOppOrCustomer:
      'صفِّ قرارات العميل بالفرصة أو بالعميل، واحداً منهما لا الاثنين ولا بلا واحد.',
    drDecisionNeedsSentRecommendation:
      'لم تُرسَل توصية إلى العميل على هذه الفرصة، فلا شيء يقرّر فيه. أرسل التوصية أولاً.',
    drDeclaredActReasonTooShort:
      'السبب المكتوب يكون {الأدنى} أحرف على الأقل. المستشار القانوني طلب نصّ السبب بحرفه لا كلمةً رمزية.',
    drDeliveryNeedsVerified:
      'يُسجَّل التسليم مرّة واحدة بعد أن تجتاز الوثيقة الفحص. اقرأ حالتها عليها.',
    drDirectoryLineCodeUnknown:
      'رمز فرع التأمين غير معروف في القائمة المشتركة التي يُصفّى عليها الدليل. اختر فرعاً من القائمة — الصفحة الفارغة ستُقرأ «لا شركة تكتب هذا الفرع» وهي ليست كذلك.',
    /* Walk findings A4 · A12 — adding a company from the directory. Engineer sentence under
       decision 180 ruling 1, registered in `docs/arabic-written-by-engineer.md`. */
    /* Walk finding L15 — an individual gets an individual's questionnaire. Engineer sentence
       under decision 180 ruling 1; the QUESTIONS themselves are the owner's and are a
       reported empty cell in `docs/questions-for-owner-after-77.md`. */
    drInsurerDirectoryEntryNotFound:
      'لم نعد نجد هذه الشركة في الدليل المشترك. ارجع إلى الدليل واخترها من جديد، أو سجّلها بإدخال بياناتها.',
    drDiscardReasonTooShort:
      'إلغاء السجلّ يحتاج سبباً مكتوباً، {الأدنى} أحرف على الأقل، يقول لماذا سُجِّل خطأً. يبقى على السجلّ دائماً وهو كل ما يقرؤه من يعود إليه.',
    drDiscardRecordIsCommitted:
      'هذا السجلّ مضى عن الحدّ الذي يُلغى قبله، فلا يُلغى بعده. اقرأ ما بُني عليه على الشاشة نفسها.',
    drDisclosureTooShort:
      'الإفصاح يكون {الأدنى} أحرف على الأقل. يُحفَظ دائماً وهو ما يجيب «بماذا أُبلغ هذا المكتب ومتى» — وكلمة واحدة لا تجيبه.',
    drDisplayNameFromPerson:
      'اسم الحساب يُركَّب من أجزاء اسم الشخص نفسه، فلا تكتب اسماً ثانياً معه — إملاءان لشخص واحد لا يَدَعان ما يقول أيّهما الصحيح.',
    drDisposalClosureNeedsCert:
      'لا شهادة إتلاف مرفقة على هذه الدفعة، فلا تُغلق. أصدِر الشهادة أولاً.',
    drDisposalItemUnderHold:
      'هذا البند تحت حجز قانوني ساري، فهو مستثنى من الإتلاف الدوري. أنهِ الحجز أولاً إن انقضى سببه.',
    drDocumentAlreadySuperseded:
      'حلّت محلَّ هذا المستند نسخة أحدث. أنشئ النسخة الجديدة من أحدث نسخة في سلسلته.',
    drDpiaCannotBeEscalated: 'حالة هذا الفحص لا تسمح بتصعيده. اقرأ حالته عليه.',
    drDpiaNotUncheckedAuto:
      'المراجعة بالعيّنة تكون على فحص قُبِل آلياً ولم تُراجَع عيّنته بعد. اقرأ حالة الفحص عليه.',
    drDpiaNotAwaitingReview:
      'هذا الفحص المبدئي لا ينتظر مراجعة — رُوجِع أو صُعِّد أو قُبِل آلياً. اقرأ حالته عليه.',
    drDsrClosedClockStopped:
      'هذا الطلب مغلق ومهلته توقّفت أصلاً، فلا شيء يُوقَف. اقرأ حالته عليه.',
    drDsrClosureNeedsOutcome:
      'يُغلق الطلب بعد أن يُسجَّل منفَّذاً أو منفَّذاً جزئياً أو مرفوضاً. سجّل النتيجة أولاً.',
    drDsrCorrectionNotRecorded:
      'هذا طلب تصحيح ولم يُسجَّل عليه تصحيح. صحّح بيانات العميل أولاً — التصحيح يسجّل رقم هذا الطلب — أو سجّله منفَّذاً جزئياً مع ما تمّ وما لم يتمّ.',
    drDsrDeletionNeedsHoldCheck:
      'هذا طلب حذف، فلا يُعَدّ منفَّذاً بالكامل قبل أن تؤكّد أنه لا حجز احتفاظ ينطبق. أشّر التأكيد، أو سجّله منفَّذاً جزئياً إن كان هناك حجز.',
    drDsrExtensionAlreadyUsed:
      'استُعمل تمديد هذا الطلب الواحد. لا تمديد ثانياً.',
    drDsrExtensionAccessOnly:
      'تمديد الخمسة عشر يوم عملٍ لطلبات الوصول وحدها، وهذا الطلب من نوع آخر. اقرأ نوعه عليه.',
    drDsrHasNoProcessor:
      'هذا الطلب لا يُعرَف من نفّذه، فلا يمكن التحقّق من فصل المهام في اعتماد الإغلاق. راجع مسؤول النظام في مكتبك.',
    drDsrNoRunningClock: 'لا مهلة جارية على هذا الطلب تُوقَف. اقرأ حالته عليه.',
    drDsrHoldBlocksFull:
      'حجزٌ قانونيٌّ ساري يسمّي صاحب البيانات هذا، فلا يُعَدّ الطلب منفَّذاً بالكامل. سجّله منفَّذاً جزئياً مع الإشارة إلى الحجز، حتى يُنهى.',
    drDsrStateForbidsStep:
      'حالة الطلب الآن لا تسمح بهذه الخطوة. حدّث الصفحة واقرأ حالته، فالخطوات المتاحة معروضة عليه.',
    drDsrSubjectExactlyOne:
      'الطلب يكون لصاحب بيانات واحد: عميل أو شخص مؤمَّن عليه. اختر واحداً.',
    drDueAtIsNotADate: 'تاريخ الاستحقاق ليس تاريخاً. اختره من منتقي التاريخ.',
    drDutySegModeReasonTooShort:
      'تغيير طريقة فصل المهام في مكتبك يحتاج سبباً مكتوباً، {الأدنى} أحرف على الأقل. يبقى في سجلّ التدقيق دائماً وهو ما يجيب «من قرّر هذا ومتى».',
    drEndorsementAdjCalculated:
      'حُسبت تسوية هذا الملحق أصلاً، وتعديل القسط يدوياً يكون في أوّل حساب لها. اقرأ التسوية على الملحق.',
    drEndorsementAdjNeedsConfirmed:
      'تُحسَب التسوية المالية بعد تأكيد شركة التأمين للملحق. سجّل التأكيد أولاً.',
    drEndorsementAdvanceOutOfOrder:
      'خطوات الملحق تمشي: مطلوب، ثم مُرسَل إلى الشركة، ثم مؤكَّد منها. اقرأ حالته عليه.',
    drEndorsementApplyNeedsAdj:
      'يُطبَّق الملحق بعد حساب تسويته المالية. احسبها أولاً.',
    drEndorsementDateAfterExpiry:
      'التاريخ الذي كتبته بعد انتهاء الوثيقة. اختر تاريخاً قبل الانتهاء.',
    drEndorsementDateBeforeSchedule:
      'التاريخ الذي كتبته قبل بداية نسخة جدول التغطية الحالية. اختر تاريخاً داخل المدّة السارية.',
    drEndorsementNeedsActivePolicy:
      'يُسجَّل الملحق على وثيقة سارية. اقرأ حالة الوثيقة عليها.',
    drEndorsementNotifyNeedsApplied:
      'يُبلَّغ العميل بعد تطبيق الملحق على الوثيقة. طبّقه أولاً.',
    drEndorsementNoRefundPending:
      'لا اعتماد مبلغ مرتجَع معلَّقاً على هذا الملحق. اقرأ حالته عليه.',
    drEndorsementBeforeSubmission:
      'وقتُ الحدوث قبل إرسال الملحق إلى شركة التأمين. راجع التاريخين.',
    drEndorsementPendingRefund:
      'هذا الملحق ينتظر اعتماد المبلغ المرتجَع. اعتمده من شاشة المبالغ المرتجعة أولاً.',
    drEndorsementPeriodUnusable:
      'مدّة الوثيقة (من تاريخ البدء إلى الانتهاء) صفر أو غير مسجَّلة، فلا يُحسَب قسطُ إلغاءٍ مُرتجَع. سجّل تاريخَي الوثيقة أولاً.',
    drEndorsementNoQuotedRate:
      'عرضُ هذه الوثيقة لم يحمل نسبة عمولة، فلا يُحسَب ردُّ العمولة آلياً. سجّل النسبة على العرض أولاً.',
    drEndorsementRefundNeedsApproval:
      'على هذا الملحق قسطٌ مُرتجَع بلغ حدَّ الاعتماد ولم يُعتمَد. يعتمده شخص ثانٍ من شاشة المبالغ المرتجعة، ثم يُطبَّق الملحق.',
    drEndpointWithNoApi:
      'كتبت عنوان ربط برمجي مع طريقة ربط لا تستعمله. امسح العنوان، أو اختر الربط البرمجي.',
    drExportNeedsWatermark:
      'هذه المستندات لا تُصدَّر ولا تُطبَع ولا تُنزَّل بلا علامة مائية. صدّرها من زرّ التصدير على الشاشة، فهو يضع العلامة.',
    drExtensionNamesNoRecords:
      'التمديد يسمّي السجلّات التي يغطّيها. اختر السجلّات — تمديد لا شيء ليس قراراً.',
    drFormMappingDuplicateKeys:
      'في جدول المطابقة أكثر من خانة بالمفتاح نفسه. أبقِ واحدة لكل مفتاح.',
    drFormMappingEnumNeedsOptions:
      'خانة الاختيار من قائمة تحتاج خياراً واحداً على الأقل. اكتب خياراتها، أو غيّر نوع الخانة.',
    drFormMappingFieldHasNoName:
      'خانة بلا اسم. اكتب اسم الخانة بالعربية — وهو ما يراه من يعبّئ النموذج.',
    drVendorInsurerLinkNeedsInsurerType:
      'لا يُربَط بسجلّ شركة تأمين إلا مورّدٌ نوعُه «شركة تأمين». غيّر نوع المورّد، أو سجّله بلا ربط.',
    drWordFormFileTooLarge:
      'حجم الملف أكبر من 2 ميغابايت، وهو الحدّ الأقصى. صغّر الملف (احذف الصور منه مثلاً) ثم ارفعه من جديد.',
    drWordFormNotAWordDocument:
      'هذا الملف ليس مستند Word بصيغة ‎.docx. افتحه في Word واحفظه بصيغة «مستند Word (‎.docx)» ثم ارفعه.',
    drWordFormHasMacros:
      'في هذا الملف وحدات ماكرو، ولا نقبل ملفاً فيه ماكرو. احفظه من Word بصيغة ‎.docx من دون ماكرو ثم ارفعه.',
    drWordFormHasExternalContent:
      'في هذا الملف محتوى يُجلَب من خارجه (صورة أو قالب على الإنترنت)، ولا نقبل ذلك. ضمّن الصور داخل الملف وأزل الروابط الخارجية ثم ارفعه.',
    drWordFormUnpacksTooLarge:
      'محتوى هذا الملف بعد فكّ ضغطه أكبر من الحدّ المسموح (20 ميغابايت). صغّر المستند ثم ارفعه.',
    drWordFormTooManyParts:
      'في هذا الملف أجزاء داخلية أكثر من الحدّ المسموح (500 جزء). انسخ محتواه إلى مستند Word جديد واحفظه ثم ارفعه.',
    drUploadFileNotAttached: 'لم يُرفَق أيّ ملف. اختر الملف ثم أعد المحاولة.',
    drFormMappingPayloadUnreadable:
      'وصلت حقول النموذج بصيغة تعذّرت قراءتها. حدّث الصفحة ثم احفظ من جديد.',
    drSignedCopyFileTooLarge:
      'حجم الملف أكبر من 2 ميغابايت، وهو الحدّ الأقصى. صغّر النسخة الممسوحة ثم ارفعها من جديد.',
    drSignedCopyNotPdfOrImage:
      'نسخة العقد الموقّع تُقبَل ملف PDF أو صورة (PNG أو JPEG) فقط. حوّل الملف إلى إحدى هذه الصيغ ثم ارفعه.',
    drInsurerAgreementNotRecorded:
      'لم تُسجَّل اتفاقية مع هذه الشركة بعد. سجّل الاتفاقية أولاً.',
    drInsurerAgreementAlreadySuspended:
      'الاتفاقية موقوفة أصلاً. حدّث الصفحة لترى حالتها.',
    drInsurerAgreementNotSuspended:
      'الاتفاقية غير موقوفة، فلا إيقاف لرفعه. حدّث الصفحة لترى حالتها.',
    drTwoTypesDeclarationNotNeeded:
      'هذا الفرع من النوع المعتمد له الموظف، فلا يحتاج إقراراً. أضفه من «فرع معتمد» مباشرة.',
    drDpoChangedSinceOpened:
      'غيّر زميلٌ هذا السجل بعد أن فتحته. افتحه من جديد ثم احفظ تعديلك.',
    drOnePersonTwoTypesNeedsDeclaration:
      'هذا الشخص معتمد للنوع الآخر من التأمين. اقرأ نص المادة واكتب السبب وأقرّ، ثم احفظ.',
    drLeavingWorkStillOpen:
      'لا تزال باسم هذا الموظف أعمال مفتوحة. سلّمها إلى زميل من ملفه أولاً، ثم أقفل حسابه.',
    drLeavingTooMuchWork:
      'أعمال هذا الموظف المفتوحة أكثر من {الأقصى} في نوع واحد. اتصل بمزوّد النظام ليسلّمها على دفعات.',
    drLeavingNothingOpen:
      'لا أعمال مفتوحة باسم هذا الموظف. حدّث الصفحة، فربما سُلِّمت من قبل.',
    drLeavingRecipientNotActive: 'اختر زميلاً آخر حسابه فعّال ليستلم الأعمال.',
    drLeavingNoAccount:
      'ليس لهذا الموظف حساب في النظام، فلا أعمال باسمه تُسلَّم.',
    drDpoRecordEnded:
      'انتهت مهمة هذا المسؤول ويبقى سجله كما هو. سجّل المسؤول الجديد.',
    drDpoAlreadyServing:
      'عندك مسؤول حماية بيانات مسجَّل ولا يزال قائماً. سجّل انتهاء مهمته أولاً، ثم سجّل الجديد.',
    drVacancyDeclarationNotNeeded:
      'لم يعد في مكتبك مركز شاغر بلا بديل. أعد العمل، فلا يحتاج إقراراً.',
    drVacancyDeclarationRecordUnknown:
      'لم نجد السجل الذي يخصّه هذا الإقرار. ارجع إلى الصفحة وأعد العمل من أوله.',
    drVacancyActNeedsDeclaration:
      'مركز في مكتبك شاغر بلا بديل مطابق. اقرأ نص المادة واكتب السبب وأقرّ، ثم يكمل النظام العمل.',
    drVacancyExtensionTooLong:
      'التمديد لا يتجاوز {الأقصى} يوماً. اكتب عدد أيام أقل.',
    drVacancyExtendedOnceOnly:
      'مُدِّدت المدة من قبل، والمادة تسمح بتمديد واحد فقط.',
    drVacancyPostHasNoFillingTerm:
      'المادة تحدّد مدة لملء مركز مدير الأعمال والممارس فقط، فلا تمديد لهذا المركز.',
    drVacancySubstituteIsTheFormerHolder:
      'لا يكون البديل هو نفسه من ترك المركز. اختر شخصاً آخر.',
    drVacancyDateBeforeItBegan:
      'هذا اليوم قبل اليوم الذي شغر فيه المركز. صحّح التاريخ.',
    drVacancyChangedSinceOpened:
      'تغيّر هذا الشغور بعد أن فتحته. حدّث الصفحة، ثم أكمل.',
    drVacancyAlreadyOpen:
      'هذا الشغور مسجَّل ولا يزال قائماً. افتحه من القائمة وأكمل عليه.',
    drVacancyLineNotLicensed:
      'أحد الفروع المختارة ليس على ترخيص مكتبك. احذفه من الاختيار، ثم احفظ.',
    drVacancyNeedsLines:
      'اختر فروع التأمين التي كان المركز مسؤولاً عنها، فالبديل يُحتسب للفروع نفسها فقط.',
    drYearlyDeclarationNeedsANote: 'اكتب ما هو العمل أو الحصّة وأين.',
    drExamResultNeedsApplicationDate:
      'اكتب تاريخ تقديم طلب الامتحان، فمنه تُحسب مدة الإعادة.',
    drExamExemptionNeedsGroundAndPaper:
      'الإعفاء من الامتحان يحتاج سبباً من المادة وورقته. اختر السبب وأرفق الورقة.',
    drJobTitleUnknown:
      'هذا المسمّى ليس في قائمة مكتبك أو أُوقف. اختر مسمّى من القائمة.',
    drJobTitleAlreadyExists:
      'في مكتبك مسمّى وظيفي بهذا الاسم. اكتب اسماً آخر، أو أعد المسمّى الموقوف.',
    drStaffPersonLeftTheOffice:
      'هذا الشخص ترك العمل في المكتب. اختر من لا يزال يعمل فيه.',
    drStaffEntryAlreadyWithdrawn:
      'هذا البند سُحب من قبل. حدّث الصفحة لترى الملف كما هو الآن.',
    drStaffDatesOutOfOrder: 'تاريخ النهاية قبل تاريخ البداية. صحّح التاريخين.',
    drStaffPaperNotYoursToAttach:
      'هذه الورقة مرفقة بسجل آخر أو رفعها غيرك. ارفع الملف من جديد، ثم احفظ.',
    drStaffPaperFileRequired: 'اختر ملف الورقة، ثم احفظ.',
    drProductReferenceLineNotOffered:
      'هذا الفرع ليس من فروع التأمين المسجَّلة لهذه الشركة عندك. أضف الفرع للشركة أولاً.',
    drCapitalNotRecorded:
      'لم يُسجَّل رأس المال المدفوع لمكتبك، فلا يوجد مبلغ لتقسيمه. راجع مزوّد النظام لتسجيله.',
    drCapitalSplitDoesNotAddUp:
      'مجموع المبلغين لا يساوي رأس المال المدفوع المسجَّل لمكتبك. صحّح المبلغين حتى يساوي مجموعهما الرقم المسجَّل.',
    drCoverNoteNotPdfOrImage:
      'إشعار التغطية يُقبَل ملف PDF أو صورة (PNG أو JPEG) فقط. حوّل الملف ثم ارفعه.',
    drCoverNoteFileTooLarge:
      'حجم الملف أكبر من 2 ميغابايت، وهو الحدّ الأقصى. صغّر النسخة الممسوحة ثم ارفعها.',
    drCoverNoteEndsBeforeItStarts:
      'نهاية إشعار التغطية يجب أن تكون بعد بدايته. صحّح التاريخ والوقت.',
    drCoverNoteNeedsAcceptedQuotation:
      'إشعار التغطية يُربَط بالعرض الذي وافق عليه العميل. سجّل قرار العميل أولاً.',
    drLetterKindDoesNotFit:
      'رسالة القبول للشركة التي اختارها العميل، ورسالة الاعتذار لباقي الشركات. اختر الرسالة المناسبة لهذا العرض.',
    drLetterNeedsCustomerAcceptance:
      'لا تصدر رسالة القبول أو الاعتذار قبل موافقة العميل. سجّل قرار العميل أولاً.',
    drApplicationDateInFuture:
      'هذا التاريخ في المستقبل. اكتب التاريخ الذي حصل فيه الاستلام أو الردّ فعلاً.',
    drApplicationAlreadyRecorded:
      'سُجّل طلب التأمين لهذا العرض من قبل. افتحه من ملف طلب العروض.',
    drApplicationCorrectionNeedsReason:
      'اكتب سبب التصحيح في عشرة أحرف على الأقل. القيمة السابقة تبقى في السجل، والسبب هو ما يفسّر الفرق.',
    drApplicationCorrectionChangesNothing:
      'التاريخ الذي أدخلته هو التاريخ المسجَّل نفسه، فلا شيء يُصحَّح.',
    drApplicationReceiptAfterAnswer:
      'لا يكون ردّ الشركة قبل استلامها الطلب. اسحب الردّ أولاً، أو اختر تاريخ استلام لا يتجاوز تاريخ الردّ.',
    drApplicationResponseAlreadyWithdrawn: 'سُحب هذا الردّ من قبل.',
    drApplicationNeedsCustomerAcceptance:
      'لم يُسجَّل قرار العميل بالموافقة على هذا العرض. سجّل قرار العميل أولاً ثم سجّل طلب التأمين.',
    drQuotationCoverageTermUnknown:
      'في العرض خطر أو توسعة أو مبلغ تأمين ليس في قائمة هذا الفرع. اختر من القائمة.',
    drRfqFormFieldUnknown:
      'في الإجابات خانة ليست في نموذج هذه الشركة. حدّث الصفحة ثم أعد التعبئة.',
    drRfqFormLockedAfterSend:
      'أُرسل الطلب إلى هذه الشركة، فلا تُعدَّل إجابات نموذجها بعد الإرسال.',
    drGateOnlyForAnInsuranceCompany: 'بوابة التسعير لشركات التأمين فقط.',
    drGateRequestNotInThatState:
      'تغيّرت حالة هذا الطلب قبل تنفيذ الخطوة. حدّث الصفحة ثم أعد المحاولة.',
    drGateMoveNotAllowed:
      'لا يُنقَل الطلب من حالته الحالية إلى هذه الحالة يدوياً.',
    drGateDeclineNeedsAReason: 'اكتب سبب الاعتذار في 10 أحرف على الأقل.',
    drGateInformationNamesNothing:
      'سمِّ خانة ناقصة أو مستنداً ناقصاً واحداً على الأقل.',
    drGateQuotationAmountsInvalid:
      'القسط يجب أن يكون أكبر من صفر، والرسوم والضرائب لا تكون سالبة.',
    drGateQuotationNumberAlreadyUsed:
      'رقم العرض هذا مستعمل في طلب آخر لشركتك. اكتب رقماً آخر.',
    drGateQuotationValidityInThePast:
      'تاريخ صلاحية العرض مضى. اختر يوماً لم يمضِ.',
    drGateAmendmentNeedsAReason:
      'اختار العميل هذا العرض، فتعديله يحتاج سبباً مكتوباً في 10 أحرف على الأقل ثم اعتماداً جديداً.',
    drGateRequestNotOpenForPricing: 'هذا الطلب في حالة لا يُعَدّ فيها سعر.',
    drGateDraftAlreadyOpen: 'يوجد سعر قيد الإعداد لهذا الطلب. أكمله أولاً.',
    drGateNothingToExtend:
      'يُمدَّد العرض الذي أُرسل أو الذي انتهت صلاحيته فقط.',
    drGateDraftNotEditable:
      'السعر الذي أُرسل للاعتماد أو اعتُمد لا يُعدَّل. التغيير نسخة جديدة.',
    drGatePriceIsAnAmendmentNow:
      'اختار العميل السعر الذي أُرسل قبل هذا. افتح هذا السعر من جديد واكتب سبب التعديل، ثم أرسله للاعتماد.',
    drEndorsementFigureIsTheCompanys:
      'شركة التأمين حدّدت هذا المبلغ حين أكّدت التغيير عبر البوابة، فلا يُكتَب غيره هنا. اتركه كما هو، أو اطلب من الشركة تغييراً آخر.',
    drGateApproverIsThePreparer:
      'شركتك اختارت أن يكون التسعير والاعتماد بشخصين، فلا يعتمد السعر من أعدّه. يعتمده مستخدم آخر.',
    drGateDraftNotAwaitingApproval:
      'هذا السعر ليس بانتظار الاعتماد. حدّث الصفحة.',
    drGateReturnNeedsAReason:
      'اكتب سبب إعادة السعر إلى معدّه في 10 أحرف على الأقل.',
    drGateApplicationNotOpened: 'افتح طلب التأمين أولاً ثم سجّل الرد.',
    drGateRefusalNeedsAReason: 'اكتب سبب رفض طلب التأمين في 10 أحرف على الأقل.',
    drGateCompanyNotOnThePortal:
      'هذه الشركة مسجّلة عند مكتبك فقط وليس لها حساب في البوابة. نزّل الحزمة وأرسلها بنفسك.',
    drGateRequestAlreadySent:
      'أُرسل هذا الطلب إلى هذه الشركة عبر البوابة من قبل.',
    drGateInformationAlreadyAnswered: 'أُجيب عن طلب المعلومات هذا من قبل.',
    drGateInformationAnswerDoesNotMatch:
      'أجب عن بند واحد على الأقل مما طلبته الشركة، ولا تُضف بنوداً لم تطلبها.',
    drGateApplicationNeedsTheCustomersChoice:
      'يُرسَل طلب التأمين إلى الشركة التي وافق العميل على عرضها فقط.',
    drGateApplicationAlreadySent: 'لهذا العرض طلب تأمين مسجَّل من قبل.',
    drGateAmendedPeriodInvalid:
      'تغيير المدة يحتاج يومين: أول يوم وآخر يوم، وآخر يوم بعد الأول.',
    drGateExtensionMovesOnlyTheDate:
      'التمديد يغيّر آخر يوم لصلاحية العرض فقط. أيّ تغيير آخر نسخة جديدة تُعتمَد من جديد.',
    drGatePeriodEndsBeforeItStarts:
      'آخر يوم في مدة التأمين يجب أن يكون بعد أول يوم.',
    drGateMedicalPaperNeedsItsCode:
      'هذه ورقة طبية، ويفتحها فقط من أُعطي صلاحية فتح الأوراق الطبية.',
    drGateIssuanceNotStarted:
      'الوثيقة تُعبّأ وتُصدَر والطلب قيد الإصدار فقط. حدّث الصفحة لترى حالته الآن.',
    drGateIssuerIsThePricer:
      'شركتك اختارت شخصين، فلا يُصدر الوثيقة من حدّد سعرها. يُصدرها مستخدم آخر.',
    drGatePolicyDraftChangedMeanwhile:
      'حفظ زميل لك تغييراً على هذه الوثيقة بعد أن فتحتَها. افتحها من جديد وراجعها ثم أكمل.',
    drGatePolicyFormIncomplete:
      'الوثيقة ينقصها شيء لا تصدر من دونه. أكمل الخانات المذكورة.',
    drGatePolicyDiffersFromTheQuotation:
      'الوثيقة تختلف عن العرض الذي اختاره العميل. صحّحها، أو عدّل العرض واعتمده ثم أصدر.',
    drGatePolicyNumberAlreadyUsed:
      'أصدرت شركتك وثيقة أخرى بهذا الرقم. اكتب رقماً آخر.',
    drGateCoverageTermUnknown:
      'في الوثيقة خطر أو توسعة أو مبلغ ليس من قائمة هذا النوع من التأمين. اختر من القائمة.',
    drGatePolicyNothingToSendAgain:
      'وصلت هذه الوثيقة إلى المكتب، فلا حاجة إلى إرسالها مرة أخرى.',
    drGateNoAmendmentToAgreeTo:
      'لا يوجد عرض معدَّل بانتظار موافقة العميل. حدّث الصفحة.',
    drGatePolicyHasNotArrived: 'أصدرت الشركة هذه الوثيقة ولم يصل ملفها بعد.',
    drGatePolicyAlreadyReceived: 'استلم مكتبك هذه الوثيقة من قبل. حدّث الصفحة.',
    drGatePolicyWasReturned:
      'أُعيدت هذه الوثيقة إلى الشركة لتصحيحها. انتظر النسخة المصحَّحة.',
    drGatePolicyReturnTooLate:
      'دُقِّقت هذه الوثيقة واعتُمدت، فلا تُعاد. أيّ تغيير عليها يكون بملحق.',
    drGatePolicyRecordedByHandDiffers:
      'سجّل مكتبك وثيقة لهذا الطلب باليد، وهي تختلف عمّا أرسلته الشركة في الرقم أو القسط أو المدة. أعد ما أرسلته الشركة بسبب إن كان خطأ.',
    drGateCorrectionInvoiceHasMoney:
      'حُصِّل مبلغ على فاتورة النسخة السابقة، والنسخة المصحَّحة تغيّر أرقامها. أعدها إلى الشركة لتُرسلها بالأرقام السابقة، ثم اطلب الفرق بملحق.',
    drPolicyArrivedFromTheCompany:
      'أصدرت شركة التأمين هذه الوثيقة عبر البوابة، فلا تُكتَب باليد. استلمها من صفحة طلب العروض.',
    drEndorsementGoesThroughThePortal:
      'هذا التغيير يمرّ عبر بوابة شركة التأمين، والشركة هي التي تؤكّده أو ترفضه.',
    drGateChangeNotForThisPolicy:
      'لم تأتِ هذه الوثيقة عبر البوابة، فأرسل تغييرها إلى الشركة بالطريقة المعتادة.',
    drGateChangeAlreadySent: 'أُرسل هذا التغيير إلى الشركة من قبل.',
    drGateChangeAlreadyAnswered:
      'ردّت شركتك على هذا التغيير من قبل. حدّث الصفحة.',
    drGateChangeAmountsInvalid:
      'اكتب قسط التغيير وضريبته ورسومه. إن لم يتغيّر شيء فاكتب صفراً.',
    drGateChangeNeedsItsNumber: 'تأكيد التغيير يحتاج رقم الملحق ويوم إصداره.',
    drGateChangeRefusalNeedsAReason:
      'اكتب سبب رفض التغيير في 10 أحرف على الأقل.',
    drGatePolicyHasEnded: 'انتهت هذه الوثيقة أو أُلغيت.',
    drGateRenewalTermsInvalid:
      'الرغبة في التجديد تحتاج قسطاً ومبالغ تأمين وحدوداً من قائمة هذا النوع من التأمين.',
    drGateRenewalNotForThisPolicy:
      'لم تصل هذه الوثيقة إلى المكتب بعد، فلا يُرسَل إشعار بتجديدها.',
    drGateReceiptAboveWhatIsDue:
      'المبلغ يجب أن يكون أكبر من صفر ولا يزيد على ما بقي لشركتك على هذه الوثيقة.',
    drGateReceiptInTheFuture: 'سجّل المبلغ بيوم وصوله، اليوم أو قبله.',
    drGateReceiptAlreadyWithdrawn: 'سُحب هذا المبلغ من قبل. حدّث الصفحة.',
    drQuotationFromPortalNotEditable:
      'هذا العرض أرسلته شركة التأمين عبر البوابة، فلا يعدّله المكتب. التعديل يأتي من الشركة نسخةً جديدة.',
    drCodeNotForAnInsuranceCompany:
      'هذه الصلاحية ليست من صلاحيات شركات التأمين، فلا تُمنَح لدور في شركتك.',
    drInsuranceCompanyCodeCannotBeGranted:
      'هذه الصلاحية خاصّة بشركات التأمين، فلا تُمنَح لدور في مكتب وساطة.',
    drRfqSendHeldNoConsent:
      'لم يوافق العميل على مشاركة بياناته مع هذه الشركة، فلم يُرسَل إليها الطلب. سجّل موافقته عليها من بطاقة الموافقات في هذا الطلب ثم أرسل. باقي الشركات لا تتأثّر.',
    drConsentInsurerOnlyOnDisclosure:
      'تُسمّى شركة التأمين في موافقة العميل على مشاركة بياناته مع شركة تأمين فقط. اختر هذا الغرض، أو احذف اسم الشركة.',
    drWordFormHasEmbeddedObject:
      'في هذا الملف كائن مضمَّن (ملف آخر داخل المستند) أو عنصر تحكّم، ولا نقبل ذلك. احذفه من المستند، أو ضع مكانه صورة له، ثم احفظ الملف وارفعه.',
    drWordFormHasActiveField:
      'في هذا الملف حقل يشغّل برنامجاً أو يجلب محتوى من ملف آخر عند فتحه، ولا نقبل ذلك. افتح الملف في Word، حوّل الحقول إلى نص عادي (حدّد الكل ثم Ctrl+Shift+F9)، احفظه ثم ارفعه.',
    drHoldSubjectAtMostOne:
      'الحجز يسمّي صاحب بيانات واحداً على الأكثر: عميلاً أو شخصاً مؤمَّناً عليه. أزل أحدهما.',
    drIncidentCosignOnlyMaterial:
      'التوقيع المزدوج من الإدارة العليا لا يلزم إلا للحادث الجوهري، وهذا الحادث ليس كذلك. اقرأ تصنيفه على الحادث.',
    drIncidentHasNoClassifier:
      'هذا الحادث مصنَّف ولا يُعرَف من صنّفه، فلا يمكن التحقّق من فصل المهام في التوقيع المزدوج. راجع مسؤول النظام في مكتبك.',
    drIncidentNeedsClassification:
      'هذا الحادث لم يُصنَّف بعد. صنّفه أولاً، ثم يُبلَّغ أصحاب البيانات المتأثّرون.',
    drIncidentNotifyOnlyMaterial:
      'إبلاغ الإدارة العليا لا يلزم إلا للحادث الجوهري، وهذا الحادث ليس كذلك. اقرأ تصنيفه على الحادث.',
    drIncidentRegulatorNeedsCosign:
      'هذا الحادث جوهري، فيُسجَّل توقيع الإدارة العليا المزدوج قبل إبلاغ الجهة الرقابية.',
    drIncidentSubjectsNeedCosign:
      'هذا الحادث جوهري، فيُسجَّل توقيع الإدارة العليا المزدوج قبل إبلاغ أصحاب البيانات المتأثّرين.',
    drInstantCannotBeFuture:
      'هذا الوقت في المستقبل، وهو سجلُّ شيء وقع فعلاً. اكتب وقت وقوعه.',
    drInstantNeedsAnOffset:
      'هذا الوقت مكتوب بلا منطقة زمنية، فلا تُعرَف اللحظة التي يقصدها. اختره من منتقي الوقت.',
    drInsuranceLineIdsMissing:
      'بعض فروع التأمين التي اخترتها غير موجودة. اختر من قائمة الفروع، أو أضف النوع أولاً.',
    drInsuranceLineIdMissing:
      'فرع التأمين الذي اخترته غير موجود. اختر من قائمة الفروع.',
    drInsurerHasDeclined:
      'اعتذرت هذه الشركة عن هذا الطلب. سجّل إرسالاً جديداً إليها قبل أن تسجّل عرضها.',
    drInsurerDeactivatedPlacement:
      'هذه الشركة موقوفة، فلا تُغطَّى عندها وثيقة. أعِد تفعيلها من شاشة الشركات إن كانت التغطية ماضية، أو اختر غيرها — وثائقها ومطالباتها وفواتيرها القائمة لا تتأثّر في الحالتين.',
    drInsurerDeactivatedShortlist:
      'هذه الشركة موقوفة، فلا تُضاف إلى القائمة القصيرة. أعِد تفعيلها من شاشة الشركات، أو اختر غيرها — وثائقها ومطالباتها وفواتيرها القائمة لا تتأثّر في الحالتين.',
    drInsurerIsLinkedToCompany:
      'سجلُّ هذه الشركة مربوط بشركة تأمين مسجَّلة، فتفاصيلها الخاصّة تجيب عنها هي ولا تُعدَّل من هنا. شروط تعاملك معها ما زالت قابلة للتعديل، ولإعادة التفاصيل إلى مكتبك افصل الربط أولاً.',
    drInsurerNameFromCatalogue:
      'اسم هذه الشركة من القائمة المشتركة ولا يُغيَّر من هنا. الشركة التي سجّلها مكتبك بنفسه هي التي يُغيَّر اسمها.',
    drInsurerNotOnShortlist:
      'هذه الشركة ليست على قائمة هذا الطلب القصيرة، فلا يُسجَّل عرضها. أضفها إلى القائمة أولاً.',
    drInviteTargetNotCompany:
      'هذا الطريق يدعو أوّل مسؤول لشركة تأمين، والجهة التي اخترتها من نوع آخر. اختر شركة تأمين، أو ادعُ مسؤول مكتب من شاشته.',
    drInviteTargetNotOffice:
      'هذا الطريق يدعو أوّل مسؤول لمكتب وساطة، والجهة التي اخترتها من نوع آخر. اختر مكتباً، أو ادعُ مسؤول شركة تأمين من شاشته.',
    drInvoiceAlreadyCollected:
      'هذا المبلغ محصَّل بالكامل. الزيادة فرقٌ يُسجَّل كحالة تسوية، لا تحصيلاً آخر.',
    drInvoiceDueDateInPast:
      'تاريخ الاستحقاق في الماضي، والفاتورة تُستحقّ اليوم أو بعده. اختر تاريخاً لاحقاً.',
    drInvoiceDueDateNotADay:
      'تاريخ الاستحقاق ليس يوماً موجوداً. اختره من منتقي التاريخ.',
    drInvoiceDueDateTooFar:
      'تاريخ الاستحقاق أبعد من {الأعلى} يوماً. راجع التاريخ.',
    drInvoiceFeesAbovePremium: 'الرسوم أكبر من القسط. راجع الرقم.',
    drInvoiceFeesNegative:
      'الرسوم لا تكون بالسالب. اكتبها صفراً إن لم تكن على هذه الفاتورة رسوم.',
    drInvoiceFilterPolicyOrCustomer:
      'صفِّ الفواتير بالوثيقة أو بالعميل، لا بالاثنين — هما سؤالان مختلفان. أزل أحد المرشِّحين.',
    drInvoiceNoCommissionRate:
      'لا نسبة عمولة لهذه الوثيقة. سجّل اتفاق عمولة على جدول النسب، أو سجّل النسبة على العرض.',
    drInvoiceNoPolicyToRemit:
      'هذه الفاتورة غير مرتبطة بوثيقة، فلا شركة تأمين تُورَّد إليها. اقرأ الفاتورة.',
    drInvoicePlacedRateOutOfRange:
      'نسبة العمولة المسجَّلة على التغطية خارج المدى المسموح، فلا تُركَّب الفاتورة. صحّح النسبة على العرض أو على الاتفاق.',
    drInvoicePolicyNoPremium:
      'لم يُسجَّل قسط مُصدَر على هذه الوثيقة، والفاتورة تُبنى على القسط. سجّل الإصدار أولاً.',
    drInvoicePolicyNotFound:
      'وثيقة هذه الفاتورة غير موجودة. راجع مسؤول النظام في مكتبك.',
    drInvoiceTaxAbovePremium: 'الضريبة أكبر من القسط. راجع الرقم.',
    drInvoiceTaxNegative:
      'الضريبة لا تكون بالسالب. اكتبها صفراً إن لم تكن على هذه الفاتورة ضريبة.',
    drIssuingOfficeUnreadable:
      'لم يُقرَأ المكتب المُصدِر، فلا تُنتَج شهادة تسمّيه. راجع مسؤول النظام في مكتبك.',
    drKycDecisionNotFromThisState:
      'حالة هذا الملف لا يُسجَّل منها قرار. اقرأ حالته عليه.',
    drKycFileAlreadyInProgress:
      'لهذا العميل ملفُّ «اعرف عميلك» قائمٌ لم يُنهَ. أنهِ القائم قبل أن تبدأ ملفاً آخر — الملف مفتوح على سجلّ العميل.',
    drKycHighRiskNeedsEdd:
      'نتيجة الفحص عالية الخطورة، فتمرّ على العناية الواجبة المعزَّزة قبل أن يُسجَّل قرار. ابدأ العناية المعزَّزة من زرّها على الملف.',
    drKycIndividualNeedsIdentifiers:
      'لا يُرسَل ملفُّ فردٍ بلا تاريخ ميلاده وجنسيته: الفحص يحلّ المطابقة بالاسم مع هذين، وملفٌّ بدونهما يُفحَص بالاسم وحده. سجّل الناقص على سجلّ العميل أولاً.',
    drKycNoHighRiskResult:
      'لا نتيجة فحص عالية الخطورة على هذا الملف تبدأ منها العناية الواجبة المعزَّزة. اقرأ نتيجة الفحص على الملف.',
    drKycRejectionNeedsAReason:
      'رفض ملفِّ «اعرف عميلك» يحتاج سبباً مكتوباً. اكتب السبب ثم سجّل الرفض.',
    drKycRerunNeedsApproved:
      'إعادة الفحص تكون على ملفٍّ معتمد. اقرأ حالة الملف عليه.',
    drKycRunScreeningNeedsSubmitted:
      'فحصُ ملفٍّ لأوّل مرّة يكون وهو «مُرسَل». الملف المعتمد يُعاد فحصه من زرّ إعادة الفحص.',
    drKycScreeningNotCompleted:
      'لم يكتمل فحص هذا الملف. شغّل الفحص أولاً، ثم يُسجَّل القرار.',
    drLastActiveUserAdmin:
      'هذا آخرُ مسؤولِ مستخدمين نشطٍ، وإيقافه يترك المكتب بلا من يدخل ويعيد الصلاحية. وفّر مسؤولاً ثانياً أولاً.',
    drLastRoleWithUserAdmin:
      'هذا الدور الوحيد الذي يملك حاملوه إدارة المستخدمين، وسحبها منه يترك المكتب بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية، وأعطِ شخصاً ذاك الدور، أولاً.',
    drLastRoleUserAdminDelete:
      'هذا الدور الوحيد الذي يمنح إدارة المستخدمين، وحذفه يترك المكتب بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية أولاً.',
    drLastRoleUserAdminRetire:
      'هذا الدور الوحيد الذي يمنح إدارة المستخدمين، وإيقافه يترك المكتب بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية أولاً.',
    drLastUserAdminGrant:
      'هذا آخرُ منحٍ ساري لإدارة المستخدمين، وسحبه يترك المكتب بلا من يعيده. أعطِ شخصاً ثانياً هذه الصلاحية أولاً.',
    drLeadQualificationOwnForm:
      'تحويل العميل المحتمل إلى مرتقب يأخذ ملفَّ تأهيله، فيُعمل من زرّ التأهيل لا من خطوة الحالة العامّة.',
    drLegalFigureBandsOutOfOrder:
      'شرائح رأس المال في المادة 4/أ غير مرتَّبة، فلا يقع أي عدد فروع في الشريحة الثانية. راجع مسؤول النظام — ليس هذا خطأً منك.',
    drLegalFigureNoNumber:
      'رقمٌ قانونيٌّ ساري ولا يحمل قيمة. راجع مسؤول النظام — ليس هذا خطأً منك.',
    drLegalFigureNoRowInForce:
      'رقمٌ قانونيٌّ تقوم عليه إجابات الترخيص لا صفَّ ساري له، والنظام لا يفترض رقماً لا يملكه. راجع مسؤول النظام — ليس هذا خطأً منك.',
    drLegalFigureNotWhole:
      'رقمٌ قانونيٌّ يُقرأ عدداً من الأيام أو السنوات أو الفروع، وقيمته ليست عدداً صحيحاً. راجع مسؤول النظام — تقريبُه يحرّك حدّاً قانونياً بلا أن يقول.',
    drLegalHoldAlreadyReleased:
      'هذا الحجز مُنهى أصلاً، فلا يحتاج مراجعة. اقرأ حالته على قائمة الحجوزات.',
    drLegalValueTwoOwners:
      'هذا الرقم القانوني له صفّان ساريان في اليوم نفسه، أحدهما من المنصّة والآخر من المكتب، وواحد منهما لا يجب أن يكون موجوداً. القراءة مرفوضة بدل اختيار أحدهما — راجع مسؤول النظام.',
    drLegalValueWindowsOverlap:
      'هذا الرقم القانوني له أكثر من صفّ ساري في اليوم نفسه لمالك واحد، ومدَد سريانها متقاطعة. راجع مسؤول النظام — الرقم لا يُقرأ وفيه صفّان مفتوحان.',
    drLicenceFilingProofNeedsBoth:
      'إثبات التقديم يحتاج المستند ورقم إشارة البنك المركزي معاً. واحدٌ بلا الآخر ليس إثبات تقديم.',
    drLicenceNaturalPersonOneType:
      'هذا المكتب مسجَّل مؤسسةً فردية، ولها نوع تأمين واحد فقط (تعليمات البنك المركزي رقم 9 لسنة 2026، م 3/أ). الفرع الذي تضيفه من النوع الآخر — سجّل المكتب شركةً، أو اختر فروعاً من نوع واحد.',
    drLicenceScopeOneLine:
      'اختر فرعاً واحداً: إمّا من القائمة المشتركة أو من فروع مكتبك، لا الاثنين ولا بلا واحد.',
    drLineNotOnTheProgram:
      'هذا الفرع ليس من فروع ملف العميل لهذه الفرصة. اختر من فروعه المصمَّمة، أو أضفه إلى الملف أولاً.',
    drMailboxDisconnectFailed:
      'لم يُفصَل صندوق البريد ولم يتغيّر شيء. أعد المحاولة، وإن تكرّر راجع مسؤول النظام في مكتبك.',
    drMailboxNoRefreshToken:
      'لم يُعِد المزوّد رمزَ تجديد، وغالباً لأن الإذن أُعطي سابقاً بلا وصول دون اتصال. اسحب إذن التطبيق عند المزوّد ثم أعِد الربط.',
    drMailboxProviderRejectedCode:
      'رفض مزوّد البريد رمز التفويض. أعِد الربط من البداية — الرمز يُستعمَل مرّة واحدة ومدّته قصيرة.',
    drMarketingConsentNotGranted:
      'لا موافقة تسويق سارية لهذا العميل، فلا تُرسَل إليه رسالة تسويقية. سجّل موافقته أولاً، أو أرسلها رسالة خدمة لا تسويقاً.',
    drMarketNeedsFinalProgram:
      'يُؤخَذ ملف العميل إلى السوق بعد تثبيته. ثبّته أولاً.',
    drMasterFormNeedsSharedLine:
      'هذا الفرع من إضافات مكتبك، وجدول نموذج الشركة تقرؤه كل مكاتب المنصّة — فلا يُربَط إلا بفرع من القائمة المشتركة. اختر من القائمة، أو اطلب إضافة هذا النوع إليها.',
    drMfaCodeInvalid:
      'الرمز غير مطابق. افتح تطبيق المصادقة واكتب الرمز الظاهر الآن — يتغيّر كل ثلاثين ثانية.',
    drNationalIdRevealNeedsPermission:
      'كشف الرقم الوطني أو رقم الجواز يحتاج صلاحية لا تحملها. راجع من يدير الصلاحيات في مكتبك.',
    drNaturalPersonTwoTypes:
      'الوسيط الشخص الطبيعي يُرخَّص لنوع تأمين واحد (تعليمات البنك المركزي رقم 9 لسنة 2026، م 3/أ)، والفروع التي اخترتها من النوعين. سجّل المكتب شركةً، أو اختر فروعاً من نوع واحد.',
    drNotRegisteredInsuranceCompany:
      'هذه الجهة ليست شركة تأمين مسجَّلة على المنصّة، والشركة المسجَّلة وحدها تجيب عن تفاصيلها المنشورة.',
    drRegisteredCompanyNotActive:
      'هذه الشركة المسجَّلة غير مفعَّلة على المنصّة الآن، فلا تستلم الطلبات عبر البوابة. أبقِ السجل على تسجيل مكتبك إلى أن تُفعَّل الشركة.',
    drClaimRegistrationReplacedBySend:
      'لم يعد تسجيل المطالبة لدى الشركة خطوةً مستقلّة. سجِّل أنّ المطالبة أُرسلت إلى الشركة من صفحة المطالبة.',
    drClaimAssessmentNotOfficesWork:
      'تقييم المطالبة عمل شركة التأمين وليس عمل المكتب. المكتب يسجّل قرار الشركة كما وصل.',
    drClaimSettlementNotOfficesWork:
      'المكتب لا يسجّل تسويةً ولا يعتمدها. التسويات المسجَّلة قبل هذا التغيير تبقى مقروءةً على المطالبة، والمبلغ الذي وافقت عليه الشركة يُسجَّل مع قرارها.',
    drClaimClosedTakesNoChange:
      'المطالبة مغلقة، والمطالبة المغلقة لا تقبل أيّ تعديل.',
    drClaimClosureNeedsCustomerTold:
      'قرّرت الشركة ولم يُبلَّغ العميل بعد. سجِّل تبليغ العميل ثم أغلق المطالبة.',
    drClaimClosureWithoutTellingNeedsReason:
      'إغلاق المطالبة بلا تبليغ العميل يحتاج سبباً مكتوباً من عشرة أحرف على الأقل.',
    drClaimDocumentRouteReplaced:
      'أوراق المطالبة تُرفَع من تبويب «الأوراق» في سجلّ المطالبة. الأوراق المسجَّلة سابقاً باقية ومقروءة.',
    drClaimNoticeChannelNotApproved:
      'الواتساب غير معتمد وسيلةً لتبليغ العميل. اختر وسيلة أخرى.',
    drClaimReopenNotClosed: 'هذه المطالبة ليست مغلقة، فلا شيء يُعاد فتحه.',
    drBrokerMoveNewOfficeLetter:
      'كتابٌ من المكتب الجديد لا يُقبل تفويضاً. العميل نفسه يبلّغ الشركة بتفويضٍ خطّي موقّع منه، فارفع ذلك التفويض.',
    drBrokerMoveAuthorizationFile:
      'أرفق التفويض الخطّي الذي وقّعه العميل. بلا الملف الموقّع لا يُسجَّل القدوم.',
    drBrokerMoveLetterFile:
      'أرفق كتاب التعيين الذي وقّعه العميل. الكتاب يُحفظ كما هو ولا يُنشأ هنا.',
    drBrokerMoveFileTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أقصى حجم لورقة محفوظة. صغّره ثم ارفعه.',
    drBrokerMoveFileKind:
      'الورقة يجب أن تكون ملف PDF أو صورة (PNG أو JPEG). الملف يُقرأ بمحتواه لا باسمه.',
    drBrokerMoveLineUnknown:
      'أحد أنواع التأمين المختارة ليس في قائمة مكتبك. اختر من القائمة.',
    drBrokerMoveInsurerUnknown:
      'شركة التأمين المختارة ليست في قائمة مكتبك. اختر من القائمة.',
    drBrokerMoveDateInFuture: 'هذا التاريخ لم يأتِ بعد. سجّل ما حدث فعلاً.',
    drBrokerMoveDatesOrder:
      'التواريخ ليست بترتيبها: خطوةٌ مؤرَّخة قبل الخطوة التي تسبقها. صحّح التاريخ.',
    drBrokerMoveAnswerDate: 'سجّل جواب الشركة مع تاريخ الجواب.',
    drBrokerMoveHeldEnded:
      'هذه الوثيقة انتهت. تُسجَّل هنا الوثيقة السارية فقط.',
    drBrokerMoveArrivalCustomer: 'سجلّ القدوم المختار يخصّ عميلاً آخر.',
    drCoBrokerageCondition:
      'كل شرط من الشروط الأربعة يحتاج دليله، أو سبباً مكتوباً لغيابه لا يقلّ عن عشرة أحرف.',
    drCoBrokerageSplit: 'مجموع الحصّتين أكثر من مئة بالمئة. صحّح النسبتين.',
    drCoBrokeragePaperNotYours:
      'ورقةٌ مذكورةٌ هنا لم تُرفَع لهذه الاتفاقية، أو أنّها مُرفَقةٌ باتفاقيةٍ أخرى. ارفع الورقة من جديد.',
    drCoBrokeragePaperFileRequired: 'اختر ملفّ الورقة.',
    drCoBrokerageSecondBroker:
      'رقم قيد وسيطٍ واحد فقط يُثبَّت على جدول الوثيقة. لا يُضاف وسيطٌ ثانٍ إليه، والعمل المشترك يُسجَّل في هذه الاتفاقية.',
    drCoBrokerageChangedSinceOpened:
      'عدّل شخصٌ آخر هذه الاتفاقية بعد أن فتحتَها، فلم يُحفَظ شيءٌ ممّا كتبتَه. افتحها من جديد لترى التعديل ثم احفظ.',
    drWindDownNotStopped:
      'ترخيص المكتب ليس موقوفاً ولا ملغى، فلا عقد يحتاج ترتيباً.',
    drWindDownNotOnList:
      'هذه الوثيقة ليست من العقود المبرمة قبل وقف الترخيص أو إلغائه.',
    drWindDownBrokerName: 'اكتب اسم الوسيط المرخّص الذي سيتابع هذا العقد.',
    // Module 15 part 3 — written by the engineer; each says what happened and what to do next.
    drAmlFileTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أقصى حجم لورقة محفوظة. اختر ملفاً أصغر.',
    drAmlFileNotPdfOrImage:
      'الورقة يجب أن تكون ملف PDF أو صورة. يُقرأ الملف من محتواه لا من اسمه.',
    drAmlDateInFuture: 'هذا التاريخ لم يأتِ بعد. سجّل ما حصل فعلاً.',
    drAmlOfficerUserUnknown:
      'الشخص المختار ليس مستخدماً فعّالاً في مكتبك. اختر شخصاً آخر.',
    drAmlOfficerAlreadyInPost:
      'هذا الشخص يشغل هذا المنصب الآن. لتسجيل بيان لاحق عن تسميته اضغط «أكمل البيانات».',
    drAmlOfficerAndDeputySame:
      'مدير الإخطار ونائبه شخصان مختلفان. اختر شخصاً آخر لهذا المنصب.',
    drAmlOfficerStartBeforeCurrent:
      'تاريخ البدء قبل تاريخ بدء من يشغل هذا المنصب اليوم. اختر تاريخاً لا يسبقه.',
    drAmlOfficerChanged:
      'غيّر شخص آخر هذه التسمية بعد أن فتحتها، فلم يُحفَظ شيء مما أدخلته. أغلق النافذة وافتحها من جديد لترى التغيير.',
    drAmlOfficerAlreadyEnded:
      'انتهت هذه التسمية من قبل، وتاريخ انتهائها لا يُغيَّر بعد تسجيله.',
    drAmlOfficerEndBeforeStart: 'تاريخ الانتهاء قبل تاريخ بدء هذه التسمية.',
    drAmlOfficerEndFactsNeedEnd:
      'هذا الشخص ما زال في منصبه. بيانات إنهاء الخدمة تُسجَّل بعد تسجيل تاريخ انتهاء التسمية.',
    drAmlAssessmentFileRequired:
      'أرفق ملف التقرير. لا يُسجَّل تقرير تقييم المخاطر بلا ملفه.',
    drAmlAssessmentPeriodOrder: 'نهاية الفترة قبل بدايتها. صحّح التاريخين.',
    drAmlAssessmentSubmittedEarly: 'تاريخ التقديم قبل تاريخ اعتماد التقرير.',
    drAmlAssessmentAlreadySubmitted:
      'سُجِّل تاريخ تقديم هذا التقرير من قبل. حدّث الصفحة لتراه.',
    drSuspicionNeedsDescription: 'اكتب ما رأيته بعشرة أحرف على الأقل.',
    drSuspicionCustomerUnknown:
      'لم يُعثَر على العميل المختار. اختره من جديد، أو اكتب الاسم في الخانة التي تليه.',
    drSuspicionFiledNeedsReason:
      'قرار الحفظ يحتاج سبباً مكتوباً من عشرة أحرف على الأقل.',
    drSuspicionAlreadyDecided:
      'سُجِّل قرار في هذا البلاغ من قبل. أغلق النافذة وافتح البلاغ من جديد لتقرأه.',
    drSuspicionNotDecidedToNotify:
      'يُسجَّل إخطار الوحدة في بلاغ قُرِّر إخطارها به. سجّل القرار أولاً.',
    drSuspicionNoticeNeedsHow: 'اكتب كيف أُخطِرت الوحدة ومن أخطرها.',
    drSuspicionNoticeInFuture:
      'هذا الوقت لم يأتِ بعد. سجّل متى أُخطِرت الوحدة فعلاً.',
    drSuspicionNoticeAlreadyRecorded:
      'سُجِّل إخطار الوحدة بهذا البلاغ من قبل. أغلق النافذة وافتح البلاغ من جديد لتقرأه.',
    drScreeningListAgeNeedsOffice:
      'حدّا عمر القوائم يخصّان مكتباً، وهذه الجلسة ليست لمكتب.',
    drScreeningNotDoneReasonShort:
      'اكتب سبب عدم فحص هذا العميل في عشرة أحرف على الأقل.',
    drScreeningCoverageNoFile:
      'لا ملف «اعرف عميلك» لهذا العميل بعد. افتح الملف أولاً، فالفحص يُسجَّل عليه.',
    drNationalListFileRequired: 'اختر ملف القائمة.',
    drNationalListFileTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أقصى حجم لملف القائمة.',
    drNationalListFileNotReadable:
      'الملف ليس جدولاً نصّياً. احفظ القائمة بصيغة CSV (UTF-8) واختره من جديد.',
    drNationalListFileNoNames:
      'لم يُقرأ أيّ اسم من الملف. الأسماء تكون في العمود الأول، أو في عمودٍ عنوانه «الاسم».',
    drNationalListIssueDateFuture: 'تاريخ صدور القائمة لا يكون بعد اليوم.',
    drNationalListNotAwaiting:
      'هذا الاستيراد لا ينتظر النشر: نُشِر من قبل أو استُبدِل أو رُفِض.',
    drPepYesNeedsWhoAndWhere:
      'جواب «نعم» يحتاج: من يشغل المنصب أو شغله، وأين، وهل يشغله الآن أم شغله من قبل.',
    drPepDateInFuture: 'تاريخ سؤال العميل لا يكون بعد اليوم.',
    drRiskReviewBeyondTwoYears:
      'موعد المراجعة القادمة لا يتجاوز سنتين من اليوم.',
    drRiskReviewNextInPast: 'موعد المراجعة القادمة يكون بعد اليوم.',
    drRiskReviewNoRating:
      'لا درجة مخاطر لهذا الملف بعد. تُحدَّد أول درجة حين يُفحَص العميل.',
    drClaimReopenNeedsReason:
      'إعادة فتح المطالبة تحتاج سبباً مكتوباً من عشرة أحرف على الأقل.',
    drClaimClosureNeedsReason:
      'إغلاق المطالبة قبل قرار الشركة يحتاج سبباً مكتوباً من عشرة أحرف على الأقل.',
    drClaimAlreadySentToCompany: 'أُرسلت هذه المطالبة إلى الشركة من قبل.',
    drClaimDateInFuture: 'التاريخ بعد اليوم. سجِّل ما حدث فعلاً.',
    drClaimDateBeforePreviousStep:
      'التاريخ قبل تاريخ الخطوة التي سبقته. صحِّح التاريخ.',
    drClaimPapersAskedNeedsWhat: 'اكتب الأوراق التي طلبتها الشركة.',
    drClaimNotWithCompany:
      'المطالبة ليست لدى الشركة الآن، فلا يُسجَّل عليها طلب أوراق ولا اكتمالها.',
    drClaimPaperNeedsTitle: 'اكتب اسم الورقة.',
    drClaimPaperFileTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أقصى حجم لورقة مطالبة محفوظة.',
    drClaimPaperNotPdfOrImage:
      'ورقة المطالبة ملف PDF أو صورة (PNG أو JPEG). يُقرأ الملف من محتواه لا من اسمه.',
    drClaimMedicalPaperNeedsItsCode:
      'التقرير الطبي لا يفتحه إلا من يحمل صلاحيته.',
    drInsurerNeedsCatalogueOrBothNames:
      'اختر الشركة من القائمة المشتركة، أو اكتب اسمها بالعربية وبالإنجليزية معاً. لا يُجمَع بين الطريقتين.',
    drRetentionPeriodBelowLegalMinimum:
      'هذه المدة أقصر من الحدّ الأدنى الذي يفرضه القانون لهذه الفئة. اكتب مدة تساويه أو تزيد عليه.',
    drDsrBlockedRecordsStopErasure:
      'لصاحب الطلب سجلّات محجوبة لم تنتهِ مدة حفظها القانونية، فلا تُمحى الآن ولو طلب ذلك. استعمل «تنفيذ جزئي» واذكر ما لم يُمحَ.',
    drCommunicationChannelIsNotHis:
      'القناة التي اخترتها غير القناة المفضّلة المسجّلة في ملف العميل. اترك الخانة على التفضيل المسجّل، أو عدّل ملفه أولاً.',
    drCommunicationChannelMissing:
      'لا قناة مفضّلة مسجّلة في ملف العميل تصلح للإرسال. اختر القناة من القائمة.',
    drCommunicationLanguageIsNotHis:
      'لغة الرسالة غير اللغة المسجّلة في ملف العميل. اكتبها بلغته المسجّلة، أو عدّل ملفه أولاً.',
    drRecommendationNeedsApprovalFirst:
      'لا تُرسَل التوصية ولا تُطبَع قبل موافقة مسؤول أعلى، لأن قسط العرض الموصى به فوق الحدّ المستهدف. اطلب موافقته أولاً.',
    drRecommendationNeedsDisclosureFirst:
      'لا تُرسَل التوصية ولا تُطبَع قبل تسجيل إفصاح تضارب المصالح. يسجّله من عليه التضارب بنفسه.',
    drClaimLossBeforeCover:
      'تاريخ الخسارة قبل بداية التغطية في هذه الوثيقة. تأكّد من التاريخ، أو اختر الوثيقة التي كانت سارية يومها.',
    drClaimLossAfterCover:
      'تاريخ الخسارة بعد انتهاء التغطية في هذه الوثيقة. تأكّد من التاريخ، أو اختر الوثيقة التي كانت سارية يومها.',
    drClaimLossOutsideCover:
      'لا تغطية سارية في هذه الوثيقة في تاريخ الخسارة. تأكّد من التاريخ ومن أن الوثيقة صادرة.',
    drClaimNotSentYet:
      'لم تُرسَل المطالبة إلى الشركة بعد، فلا قرار للشركة عليها. سجِّل إرسالها أولاً.',
    drClaimDecisionNeedsKind:
      'اختر قرار الشركة: موافقة، أو موافقة جزئية، أو رفض.',
    drClaimDecisionNeedsDate: 'أدخل تاريخ قرار الشركة.',
    drClaimDecisionNeedsAmount:
      'أدخل المبلغ الذي وافقت عليه الشركة، أكبر من صفر.',
    drClaimRefusalHasNoAmount:
      'المطالبة المرفوضة لا مبلغ موافَق عليه فيها. اترك خانة المبلغ فارغة.',
    drClaimDecisionNeedsCompanyReason:
      'الرفض والموافقة الجزئية يُسجَّلان مع سبب الشركة نفسه، في عشرة أحرف على الأقل.',
    drClaimDecisionCorrectionNeedsReason:
      'على هذه المطالبة قرار مسجَّل. تسجيل قرار آخر تصحيحٌ له ويحتاج سبباً مكتوباً من عشرة أحرف على الأقل، ويبقى القرار الأول محفوظاً.',
    drClaimDecisionAlreadyCorrected:
      'صُحِّح هذا القرار قبل قليل. افتح المطالبة من جديد وصحِّح القرار الظاهر فيها.',
    drClaimCustomerToldNeedsDecision:
      'لا يُسجَّل تبليغ العميل إلا بعد تسجيل قرار الشركة كما وصل، ولا يُبلَّغ بالقرار نفسه مرتين.',
    drClaimNoticeNeedsTime: 'أدخل متى بُلِّغ العميل، بالتاريخ والوقت.',
    drClaimNoticeNeedsChannel: 'اختر الوسيلة التي بُلِّغ بها العميل.',
    drClaimNoticeNeedsWhatWasTold:
      'اكتب ما بُلِّغ به العميل، في عشرة أحرف على الأقل.',
    drClaimReassignNeedsEmployee: 'اختر الموظف الذي تنتقل إليه المطالبة.',
    drClaimReassignNeedsReason:
      'اكتب سبب نقل المطالبة إلى موظف آخر، في عشرة أحرف على الأقل.',
    drClaimReassignEmployeeNotActive:
      'الموظف المختار ليس مستخدماً فعّالاً في مكتبك.',
    drClaimAlreadyWithThatEmployee:
      'هذا الموظف هو المسؤول عن المطالبة الآن. اختر موظفاً آخر.',
    drClaimHandoverNeedsFrom: 'اختر الموظف الذي تنتقل مطالباته المفتوحة.',
    drClaimAdjusterNeedsName: 'أدخل اسم مسوّي الخسائر.',
    drClaimRequiredPaperNeedsLine: 'اختر نوع التأمين الذي تُطلَب له الورقة.',
    drClaimRequiredPaperDuplicate:
      'هذه الورقة موجودة في قائمة هذا النوع من التأمين.',
    drLegalValueCodeIsReferenceOnly:
      'هذا الرقم مرجعيّ يكتبه مزوّد النظام من مصدره، ولا يعلنه المكتب.',
    drNotTheAssignedReviewer:
      'هذا البند مُسنَد إلى مراجع آخر، فلا تراجعه أنت. اقرأ اسم المراجع على البند.',
    drOffboardingChecklistIncomplete:
      'كل بنود قائمة إنهاء الخدمة تُسجَّل قبل إتمامها: الدخول إلى الأنظمة، والدخول المادّي، وإعادة الأجهزة، ونقل المعرفة. الناقص منها مُعلَّم على القائمة.',
    drOfficeAdminGrantsUnknown:
      'مجموعة صلاحيات مسؤول المكتب تسمّي رموزاً ليست في القائمة، فلم يُسجَّل المكتب — مسؤولٌ ناقصُ قدرةٍ عطلٌ لا يجده أحد حتى يحتاجها أحد. راجع مجموعة الصلاحيات.',
    drOfficeFormLineMissing:
      'فرع التأمين الذي اخترته غير موجود. اختر من قائمة الفروع — وإضافات مكتبك مدرَجة فيها وتصلح لنماذج مكتبك.',
    drOfficeInviteIsOperators:
      'دعوة أوّل مسؤول لمكتب من عمل مشغّل المنصّة وحده — الفعل ينشئ حساباً داخل مكتب آخر، ولهذا لا تكفيه الصلاحية.',
    drOfficeLinesNotInCatalogue:
      'بعض الفروع المرخَّصة ليست من القائمة المشتركة، ونطاق الترخيص يُختار من الفروع القياسية. اختر من القائمة — وفروع المكتب الإضافية تُسجَّل بعد التسجيل.',
    drPasswordDoesNotMeetPolicy:
      'كلمة المرور لا تحقّق الشروط. الشروط مكتوبة تحت الخانة، ويُعلَّم كلُّ شرط يتحقّق وأنت تكتب.',
    drPasswordResetLinkInvalid:
      'رابط استعادة كلمة المرور لم يعد صالحاً — انتهت مدّته أو استُعمل مرّة. اطلب رابطاً جديداً من «نسيت كلمة المرور».',
    drPeriodEndBeforeStart:
      'تاريخ انتهاء الفترة قبل تاريخ بدئها. راجع التاريخين.',
    drPeriodFieldsGoTogether:
      'اسم الفترة وتاريخ بدئها وتاريخ انتهائها تُكتَب كلها أو لا يُكتَب منها شيء، فتُقرأ الفترة الافتراضية. أكمل الناقص، أو امسح الثلاثة.',
    drPermissionIsNotHeld:
      'هذا الإجراء يحتاج صلاحية لا تحملها. راجع من يدير الصلاحيات في مكتبك.',
    drPersonNoCbjApproval:
      'هذا الشخص لا يحمل اعتماد البنك المركزي، فلا شيء ينتسب إليه فرعٌ. سجّل الاعتماد أولاً.',
    drPersonOrExistingEmployee:
      'أنشئ الشخص هنا أو اربط سجلّ موظف قائماً، واحداً منهما لا الاثنين.',
    drPersonRecordNeedsPermission:
      'إنشاء سجلّ شخص يحتاج صلاحية إنشاء الموظفين مع إدارة المستخدمين. دورك يُصدِر دخولاً لمن له سجلّ موظف أصلاً، ولا يُنشئ السجلّ نفسه — اختر موظفاً موجوداً، أو راجع من يدير الصلاحيات.',
    drPlatformCodeNotGrantable:
      'بعض الرموز التي اخترتها أثرُها يعبر المكاتب، فلا تُمنَح إلا لدور من مشغّل المنصّة. مكتبك لا يمنحها لنفسه، ولا تغيّر ذلك أي صلاحية — هي صفةُ الرمز لا صفةُ دورك.',
    drPolicyCheckNeedsIssued:
      'تُفحَص الوثيقة بعد إصدارها، أو يُعاد فحصها إن سُجِّل عليها اختلاف. اقرأ حالتها عليها.',
    drPolicyExpiryBeforeInception:
      'تاريخ انتهاء الوثيقة قبل تاريخ بدئها. راجع التاريخين.',
    drPolicyFilterOppOrCustomer:
      'صفِّ الوثائق بالفرصة أو بالعميل، لا بالاثنين. أزل أحد المرشِّحين.',
    drPolicyHasNoDelivery:
      'لا تسليم مسجَّلاً على هذه الوثيقة، فلا شيء يُقَرّ باستلامه. سجّل التسليم أولاً.',
    drPolicyNoPlacingOfficer:
      'لا يُعرَف من سجّل تغطية هذه الوثيقة، فلا يمكن فرض فصل المهام على فحصها. راجع مسؤول النظام في مكتبك.',
    drPolicyNoScheduleToCheck:
      'لا جدول تغطية مُصدَراً على هذه الوثيقة يُفحَص عليه. سجّل الإصدار أولاً.',
    drPolicyIssuanceNeedsPlacement:
      'يُسجَّل الإصدار مرّة واحدة بعد تأكيد التغطية عند الشركة. اقرأ حالة الوثيقة عليها.',
    drPolicyNeedsAcceptDecision:
      'لا قرار قبولٍ من العميل على هذه الفرصة، والوثيقة تُنشَأ بعد قبوله التوصية. سجّل قراره أولاً.',
    drPolicyNeedsSentRecommendation:
      'على هذه الفرصة قرار قبول ولا توصية مُرسَلة تُغطَّى. أرسل التوصية أولاً.',
    drPolicyPremiumNegative:
      'القسط المُصدَر لا يكون بالسالب. اكتب القسط كما أصدرته الشركة.',
    drPrivacyNoticeAlreadyReviewed:
      'رُوجِع هذا الإشعار قانونياً أصلاً. اقرأ المراجعة عليه.',
    drProgramHasNoLines:
      'لا فروع على هذا البرنامج. أعِد تركيبه قبل أن تُثبِّته.',
    drProgramNoSourceAssessment:
      'لا تقييم احتياج مسجَّلاً كمصدر لهذا البرنامج، فلا يُعاد تركيبه. ركّب برنامجاً جديداً من التقييم.',
    drProgramNeedsApprovedAssessment:
      'يُركَّب ملف العميل من تقييم احتياج معتمد. اعتمد التقييم أولاً.',
    drProgramReassembleNeedsDraft:
      'لا يُعاد تركيب إلا برنامجٍ مسوَّدة. أعِد فتح البرنامج أولاً.',
    drProspectNeedsQualifiedLead:
      'لا يُحوَّل إلى مرتقب إلا عميلٌ محتملٌ مؤهَّل. اقرأ حالة المحتمل عليه.',
    drProviderDashboardOperators:
      'لوحة المنصّة تقرأ كل مكاتب الوساطة، فهي لمشغّل المنصّة وحده. هي ليست فارغة، ولا تفتحها صلاحية — الرمز لا يُمنَح لمكتب أصلاً.',
    drQuotationBiPeriodOutOfRange:
      'مدّة تعويض توقّف العمل عدد أشهر صحيح بين {الأدنى} و{الأعلى}. اكتب عدداً داخل المدى.',
    drQuotationCommissionOutOfRange:
      'نسبة العمولة على العرض خارج المدى المسموح، والأعلى {الأعلى}%. اكتب النسبة كما عرضتها الشركة.',
    drQuotationFigureNegative:
      'هذا الرقم لا يكون بالسالب. اكتبه صفراً إن لم يكن على هذا العرض.',
    drQuotationFilterExactlyOne:
      'صفِّ العروض بطلب العروض أو بالفرصة أو بالعميل، واحداً منها لا أكثر. أزل الزائد.',
    drQuotationSupersededVersion:
      'هذا العرض نسخة حلّت محلَّها نسخة أحدث. أوصِ بالنسخة الحالية من سلسلته.',
    drQuotationNotCurrentVersion:
      'هذا العرض ليس النسخة الحالية من عروض هذه الفرصة. اختر النسخة الحالية.',
    drQuotationNotOnOpportunity:
      'هذا العرض ليس من عروض هذه الفرصة. اختر من عروضها.',
    drQuotationPremiumNotPositive:
      'القسط يكون أكبر من صفر — عرضٌ بلا قسط ليس عرضاً. اكتب القسط كما عرضته الشركة.',
    drQuotationVersionSuperseded:
      'هذه النسخة من العرض حلّت محلَّها نسخة أحدث. عدّل النسخة الحالية من سلسلته.',
    drQuotaOwnerOrBranch:
      'الهدف يكون لموظف أو لفرع، واحداً منهما لا الاثنين ولا بلا واحد. اختر أحدهما.',
    drRatingNeedsAsOfDate:
      'التصنيف المالي يحمل التاريخ الذي كان عليه. اكتب التاريخ بجانب التصنيف، أو امسح التصنيف — تصنيفٌ بلا تاريخ دعوى لا سجلُّ عنايةٍ في اختيار هذه الشركة.',
    drRationaleFactorsMissing:
      'مبرّر التوصية يعالج كل عامل من عوامله، لا السعر وحده. اكتب ملاحظة لكل عامل على النموذج.',
    drRationaleFactorsUnknown:
      'في عوامل المبرّر عوامل ليست من عوامله. أعِد تحميل الصفحة واكتبها من النموذج.',
    /*
     * 🔴 OWNER DECISION 167 RULING 12 CHANGED WHAT THESE TWO REFUSE — message 74 row 7k. The
     * factors were six free notes and are a ready list each now, so «the note is too short» is
     * about a control that no longer exists. ⛔ The sentence is REPLACED rather than reworded:
     * it named a length a reader can no longer do anything about.
     *
     * ⚠️ AND THE OBLIGATION IT GUARDED IS THE SAME ONE — Part 3.3's «never price alone» — so
     * both sentences keep its second clause verbatim. Written under decision 180 ruling 1,
     * registered in `docs/arabic-written-by-engineer.md` §٤٥.
     */
    drRationaleFactorReasonMissing:
      'اختر سببَ هذا العامل من قائمته — التوصية تعالجه لا السعر وحده.',
    drRationaleFactorReasonUnknown:
      'هذا السببُ ليس من أسباب هذا العامل. لكلِّ عاملٍ قائمتُه، واختر من قائمة «{العامل}».',
    drRationaleTooShort:
      'مبرّر التوصية يكون {الأدنى} أحرف على الأقل. اكتب لماذا هذه الشركة وهذا العرض.',
    drRecommendationBelowThreshold:
      'هذه التوصية تحت حدّ القسط المستهدَف على الفرصة، فلا تحتاج اعتماد موظف أعلى. أرسلها.',
    drRecommendationNeedsComparison:
      'تُصاغ التوصية بعد بناء المقارنة على الفرصة. ابنِ المقارنة أولاً.',
    drRecommendationNoConflictFlag:
      'لم تُؤشَّر على هذه التوصية حالةُ تعارض مصالح، فلا إفصاح يلزمها.',
    drReconcileNeedsCollected:
      'تأتي التسوية بعد تحصيل مسجَّل. سجّل التحصيل أولاً.',
    drReconExceptionResolved:
      'حالة التسوية هذه مُنهاة أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drReconNeedsResumeState:
      'أعادةُ فتح هذه الفاتورة تحتاج أن تقول بأي حالة تعود. اختر الحالة من القائمة.',
    drRecordsAreNotBlocked:
      'هذه السجلّات ليست في مرحلة الحجب، فاستخراجها بأمر قضائي أو تدقيقي يسجّل إلزاماً لم ينطبق. السجلّ يُضاف ولا يُسحَب — اقرأها من شاشتها نفسها.',
    drRecordIsDiscarded:
      'هذا السجلّ مُلغى لأنه سُجِّل خطأً، فلا يُعمل عليه. سبب الإلغاء مكتوب عليه.',
    drRecordNotThisCustomers:
      'السجلّ الذي اخترته ليس لهذا العميل. اختر من سجلّات هذا العميل.',
    drRefundNeedsAppliedEndorsement:
      'يُصرَف المبلغ المرتجَع بعد تطبيق تسوية الملحق على الوثيقة. طبّق الملحق أولاً.',
    drRefundNeedsApproval:
      'هذا المبلغ المرتجَع بلغ حدَّ الاعتماد ولم يُعتمَد. يعتمده شخص ثانٍ — ولا يعتمده من سجّله.',
    drRegisterOrgIsOperators:
      'تسجيل جهة على هذه المنصّة من عمل مشغّل المنصّة وحده، ولا يُمنَح لمكتب: هو ينشئ مستأجراً مستقلاً، وذلك أثرٌ لا يملكه مكتب وساطة على آخر.',
    /*
     * ── OWNER DECISION 200 — a deadline that does not say whose days it counts on. ──
     *
     * Module 2 §4.2: «كلُّ مهلةٍ تقول على أيِّ تقويمٍ تُعَدّ… فمهلةٌ بلا تقويمٍ مسمّىً ترفض الحفظ.»
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 180 ruling 1, registered in §٣٦. ⛔ It names the
     * three answers rather than saying «a value is required», because the refusal is useful only
     * if the reader can tell WHICH of the three this deadline is — and «مطلوب» cannot.
     */
    drCalendarOwnerRequired:
      'حدّد على أيام مَن تُحسَب هذه المهلة: أيام عمل مكتبك، أو أيام عمل الطرف الآخر (شركة التأمين)، أو الأيام التقويمية كلها.',
    drWorkingWeekNoWorkingDay:
      'اترك يوم عمل واحداً على الأقل في الأسبوع. أسبوع كله عطلة يعني أن المُهَل المحسوبة بأيام العمل لا تنتهي أبداً.',
    drWorkingWeekEffectiveInPast:
      'الأسبوع الجديد يسري من اليوم أو بعده. تاريخ ماضٍ يغيّر مُهَلاً حُسِبَت وأُبلِغَت من قبل.',
    drDurationStatedByArticle:
      'هذه المدة تنصّ عليها مادة قانونية ({article})، فتُقرأ ولا تُعدَّل. ما يضعه مكتبك ويغيّره هو المعايير الداخلية.',
    drHolidayEndsBeforeStart:
      'آخر يوم عطلة قبل أولها. صحّح التاريخين، أو اترك خانة «إلى» فارغة ليوم واحد.',
    drHolidayAlreadyOfficial:
      'هذا اليوم عطلة رسمية لكل المكاتب أصلاً، ولا يُحتسب مرتين. عطل مكتبك هي المناسبات المتحرّكة وإغلاقاتك الخاصة.',
    drHolidayNotFound: 'هذه العطلة ليست في تقويم مكتبك.',
    drHolidayAlreadyEnded:
      'هذه العطلة مُنهاة من قبل، والمُهَل المحسوبة قبل إنهائها تبقى كما هي.',
    drHolidayNameMustBeArabic:
      'اكتب اسم المناسبة بالعربية. هذا الاسم يظهر بجانب كل موعد امتدّ بهذه العطلة، فيقرؤه من يسأل عن التاريخ.',
    drRegulatorySlaNeedsInstrument:
      'المهلة النظامية تسمّي السند الذي يوجبها. اكتب السند، أو صنّفها سياسةً داخلية أو تعاقدية أو تشغيلية — ولا يُسجَّل هدفٌ داخليٌّ على أنه مطلبٌ قانوني.',
    drRegulatorySlaNeedsPermission:
      'وسمُ مهلةٍ بأنها «نظامية» يحتاج صلاحية لا تحملها. راجع من يدير الصلاحيات في مكتبك، أو صنّفها سياسةً داخلية.',
    drRemarketingNeedsTrigger:
      'أشّر سبباً واحداً على الأقل: تغيّرُ الخطر عن التجديد السابق، أو سوءُ شروط الشركة.',
    drRemittanceNeedsCollection:
      'لا تحصيل مسجَّلاً هنا بعد. سجّل التحصيل وسوِّه قبل التوريد.',
    drRemittanceNeedsReconcile:
      'يأتي التوريد بعد التسوية. سوِّ المحصَّل أولاً.',
    drRenameIsEmpty:
      'أعِد التسمية باسم عربي أو باسم إنجليزي أو بكليهما. حفظٌ بلا اسم يقول «تمّ» ولا يغيّر شيئاً.',
    drRenewalCaseIsClosed:
      'انتهى هذا التجديد، فلا يُسجَّل عليه شيء بعد الآن. اقرأ نتيجته على صفحته.',
    drRetentionCaseCannotClose:
      'حالة حالة الاستبقاء هذه لا تسمح بإغلاقها. اقرأ حالتها على الحالة نفسها.',
    drRetentionItemAlreadyConfirmed:
      'صدّق المستشار القانوني هذا البند أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drRetentionItemConfirmed:
      'صدّق المستشار القانوني هذا البند، فلم يبقَ قابلاً للتعديل. أضف بنداً جديداً بدلاً من تعديله.',
    drRetentionPeriodNotConfirmed:
      'لم يُصدِّق المستشار القانوني مدّة الاحتفاظ بهذه الفئة، فلا تُرشَّح سجلّاتها للإتلاف. صدِّق المدّة أولاً — هي مسوَّدة حتى ذلك، والإتلاف على مسوَّدة لا يُرَدّ.',
    drRetiredUnitNoRename:
      'هذه الوحدة متوقّفة، وإعادة تسميتها تغيّر اسماً تشير إليه سجلّات قائمة. أعِد تفعيلها أولاً إن كانت عائدة للعمل.',
    drRevealNeedsJustification:
      'كشف هذه الخانة يحتاج تبريراً مكتوباً، {الأدنى} أحرف على الأقل. يُحفَظ دائماً وهو ما يجيب «لماذا احتاج أحدٌ قراءتها».',
    drRfqParentOppClosed:
      'حالة الفرصة الأمّ لا تسمح بتغيير طلبات العروض عليها. اقرأ حالتها عليها.',
    drRoleAlreadyDeleted: 'هذا الدور محذوف أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drRoleBranchesNeedType:
      'الدور بلا نوع تأمين غيرُ مقيَّد، فقائمة فروع عليه تصف تضييقاً لا يفرضه شيء. أعطِ الدور نوع تأمين، أو امسح فروعه.',
    drRoleBranchOutsideType:
      'فرعٌ اخترته من نوع تأمين غير نوع هذا الدور، ونطاقٌ كهذا يناقض نفسه. اختر فروعاً من نوع الدور.',
    drRoleDefinedByPlatform:
      'هذا الدور تعرّفه المنصّة ولا يُعدَّل من هنا. أنشئ دوراً خاصّاً بمكتبك بدلاً منه.',
    drRoleScopeExcludesLine:
      'نطاق دورك لا يشمل هذا الفرع من فروع التأمين، فلا تعمل فيه. راجع من يدير الصلاحيات في مكتبك.',
    drScreeningAssigneeMissing:
      'الموظف الذي اخترته غير موجود. اختر من قائمة الموظفين.',
    drScreeningAssigneeInactive:
      'هذا الموظف موقوف، فلا تُسنَد إليه حالة. اختر موظفاً نشطاً.',
    drScreeningEscalateToSelf: 'التصعيد يكون إلى شخص آخر. اختر موظفاً غيرك.',
    drScreeningCaseSomebodyElses:
      'هذه الحالة مُسنَدة إلى مراجع آخر. أعِد إسنادها إليك قبل أن تبدأ العمل، فتبقى القائمة تقول من يعمل عليها فعلاً.',
    drScreeningCaseTransitionRefused:
      'حالة هذه الحالة الآن لا تسمح بهذه الخطوة. حدّث الصفحة واقرأ حالتها، فالخطوات المتاحة معروضة عليها.',
    drScreeningDecisionNeedsPickup:
      'أسنِد هذه الحالة وابدأ مراجعتها قبل أن تسجّل قراراً — قرارٌ على حالة لم يأخذها أحد ليس مراجعة.',
    drScreeningEscalationTarget:
      'الموظف الذي اخترته للتصعيد غير موجود أو موقوف. اختر موظفاً نشطاً من القائمة.',
    drScreeningProposalNeedsPickup:
      'أسنِد هذه الحالة وابدأ مراجعتها قبل أن تقترح أنها مطابقة خاطئة — اقتراحٌ على حالة لم يأخذها أحد ليس مراجعة.',
    drSelfSignupClosed:
      'إنشاء حساب بنفسك مغلق على هذا التركيب. يفتح لك حساباً مسؤولُ النظام في مكتبك.',
    drServiceRequestAlreadyInState:
      'هذا الطلب في هذه الحالة أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drServiceRequestAlreadyStarted:
      'هذا الطلب بُدئ العمل فيه أصلاً. اقرأ حالته على الطلب.',
    drServiceRequestNoReassign:
      'حالة هذا الطلب لا تسمح بإعادة إسناده. اقرأ حالته على الطلب.',
    drShortlistedInsurersMissing:
      'بعض الشركات التي اخترتها غير موجودة. اختر من قائمة شركات مكتبك.',
    drShortlistIsEmpty: 'اختر شركة تأمين واحدة على الأقل للقائمة القصيرة.',
    /*
     * 🔴 MODULE 2 QUALITY CRITERION 5 — «ولا رقمَ مهلةٍ في الكود». Message 74 row 9, written
     * under decision 180 ruling 1 and registered in `docs/arabic-written-by-engineer.md` §٤٦.
     *
     * ⛔ It names the NEXT STEP rather than only the fault, which is ruling 1's own requirement:
     * the reader of this sentence is an officer whose act was refused, and «run the seed» is
     * not their job — «راجع مسؤول النظام» is.
     */
    drSlaPolicyNotInForce:
      'لا توجد سياسةُ مدّةٍ سارية لهذا المسار، فلا مدّةَ تُحسب منها المهلة. ولا يستعيض النظامُ عن ذلك برقمٍ في برمجته. راجع مسؤولَ النظام في مكتبك.',
    drSlaSourceChangeNeedsPermission:
      'تغييرُ مصدرِ المهلة أو سندِها يحتاج صلاحية لا تحملها — الدعوى بأن مهلةً مطلوبةٌ قانوناً قرارٌ غير تغييرِ مدّتها، ويُضبَط وحده. راجع من يدير الصلاحيات في مكتبك.',
    drStatementBatchTooLarge:
      'دفعة الكشف لا تزيد على {الأعلى} سطر. اقسم الكشف وارفعه على دفعات.',
    drStatementDuplicateLine: 'في هذا الكشف سطران لفاتورة واحدة. أبقِ واحداً.',
    drSubmissionNotOnRequest:
      'هذا الإرسال ليس من إرسالات هذا الطلب. اترك الخانة فارغة لتخاطب كل الشركات، أو اختر شركة من قائمته القصيرة.',
    drSummaryNeedsIssuedPolicy:
      'لم تُصدَر هذه الوثيقة بعد، فلا جدول تغطية يُلخَّص. سجّل الإصدار أولاً.',
    drTeamPerformanceIsManagers:
      'أداء الفريق يقرؤه مديرُ الفرع أو القسم أو الإدارة التنفيذية. راجع من يدير الصلاحيات في مكتبك.',
    drThresholdLockedAfterSend:
      'لا يُغيَّر حدُّ القسط المستهدَف بعد إرسال التوصية. اقرأ حالة الفرصة عليها.',
    drThresholdNegative:
      'حدُّ القسط المستهدَف لا يكون بالسالب. اكتبه صفراً إن لم يكن على هذه الفرصة حدّ.',
    drTransferDestinationAbroad:
      'هذا السجلّ لنقل البيانات خارج الأردن، فبلد المقصد يكون خارجه. اختر بلداً آخر، أو سجّل المشاركة داخل الأردن على شاشة مشاركة البيانات.',
    drUnitAlreadyRetired:
      'هذه الوحدة متوقّفة أصلاً. لا شيء يُسجَّل مرّة ثانية.',
    drUnitIsNotRetired:
      'هذه الوحدة ليست متوقّفة، فلا شيء يُعاد. اقرأ حالتها على قائمة الوحدات.',
    drUnknownBranch: 'هذا الفرع غير معروف. اختر من فروع مكتبك.',
    drUnknownDepartment: 'هذا القسم غير معروف. اختر من أقسام مكتبك.',
    drUnknownEmployee: 'هذا الموظف غير معروف. اختر من سجلّات موظفي مكتبك.',
    drUnknownHolidayOccasion:
      'هذه المناسبة ليست من عطل الأردن المتحرّكة. اختر من قائمة المناسبات.',
    drUnknownPermissionCodes:
      'بعض رموز الصلاحيات التي اخترتها غير معروفة. أعِد تحميل شاشة الأدوار واختر من مصفوفتها.',
    drUnknownRoleId:
      'هذا الدور غير معروف في مكتبك — والدور يخصّ مكتباً واحداً. اختر من أدوار مكتبك.',
    drUnknownRoleIds:
      'بعض الأدوار التي اخترتها غير معروفة في مكتبك — والدور يخصّ مكتباً واحداً، فدورُ مكتبٍ آخر يُقرأ هنا مجهولاً، وذلك مقصود. اختر من أدوار مكتبك.',
    drVendorNoScheduledReview:
      'لا مراجعة سنوية محدَّدة لهذا المورّد الآن. حدّد موعد المراجعة أولاً.',
    drVendorNotReadyForShare:
      'هذا المورّد غير جاهز لمشاركة بيانات، وأسباب عدم جاهزيته معروضة على سجلّه. أكملها أولاً.',
    drVendorNotTerminatedYet:
      'لم يُنهَ التعامل مع هذا المورّد بعد. سجّل الإنهاء أولاً.',
    drVendorTerminationNeedsAttestation:
      'إنهاءُ التعامل مع مورّد يحتاج إقراراً صريحاً بأن بياناتنا عنده أُعيدت أو أُتلفت. أشّر الإقرار ثم سجّل الإنهاء.',
    drWatchlistGenerationEmpty:
      'لم يبقَ في هذه النسخة سجلّ — مضت مدّة الاحتفاظ بها فلا تُستعاد. شغّل مزامنة جديدة.',
    drWatchlistOnlySuperseded:
      'لا يُرجَع إلا إلى نسخة بيانات حلّت محلَّها نسخة أحدث. اقرأ حالة النسخ على شاشة مزامنة القوائم.',
    drWorkflowAlreadyInStatus:
      'هذا السجلّ في هذه الحالة أصلاً. حدّث الصفحة واقرأ حالته.',
    drWorkflowTransitionNotAllowed:
      'حالة هذا السجلّ الآن لا تسمح بهذه الخطوة. حدّث الصفحة واقرأ حالته، فالخطوات المتاحة معروضة عليه.',
    /**
     * §3 finding 8. ⚠️ Engineer-written under decision 191 and registered in
     * `docs/arabic-written-by-engineer.md` §١٤. Both sentences say WHAT TO DO rather than what is
     * wrong, which is decision 180 ruling 1's own test — the reader is standing in front of two
     * date boxes.
     */
    drAuditPeriodNeedsBothBounds:
      'فترة التدقيق تحتاج بدايةً ونهايةً معاً. أكمل التاريخ الناقص.',
    drAuditPeriodEndsBeforeStart:
      'نهاية فترة التدقيق قبل بدايتها. صحّح أحد التاريخين.',
    drRecordPaperTooLarge:
      'الملف أكبر من 2 ميغابايت، وهو أقصى حجم لورقة محفوظة. اختر ملفاً أصغر.',
    drRecordPaperNotPdfOrImage:
      'الورقة يجب أن تكون ملف PDF أو صورة. يُقرأ الملف من محتواه لا من اسمه.',
    drComplaintComplainantName:
      'كتبتَ صلة المشتكي بالعميل أو وسيلة الاتصال به دون اسمه. اكتب اسم المشتكي، أو اترك الخانات الثلاث فارغة إن كان العميل نفسه هو المشتكي.',
    drComplaintLevelNotHigher:
      'الشكوى وصلت هذا المستوى أو أعلى منه. تُنقَل إلى مستوى أعلى فقط.',
    drComplaintLevelMoveFuture: 'تاريخ النقل لم يأتِ بعد. سجِّل ما حدث فعلاً.',
    drComplaintLevelMoveBefore:
      'تاريخ النقل قبل تاريخ تسجيل الشكوى. صحِّح التاريخ.',
    drComplaintLevelMovePaper:
      'أرفِق الورقة التي رُفعت بها الشكوى، أو اكتب مرجع الورقة المحفوظة في مكان آخر.',
    drComplaintLevelChanged:
      'نقل شخص آخر هذه الشكوى بعد أن فتحتَها، فلم يُحفَظ شيء مما كتبت. افتحها من جديد لترى أين وصلت.',
    drServiceRequestSameEmployee:
      'هذا الطلب عند هذا الموظف أصلاً. اختر موظفاً آخر.',
    drServiceRequestAssigneeInactive:
      'هذا الموظف ليس له حساب فعّال في المكتب. اختر موظفاً يستطيع الدخول.',
    drServiceRequestReassignReason:
      'اكتب سبب نقل الطلب إلى موظف آخر، عشرة أحرف على الأقل.',
    drServiceRequestChanged:
      'نقل شخص آخر هذا الطلب بعد أن فتحتَه، فلم يُحفَظ شيء مما كتبت. افتحه من جديد لترى عند مَن هو.',
    drRegulatoryDateInFuture: 'هذا التاريخ لم يأتِ بعد. سجِّل ما حدث فعلاً.',
    drRegulatoryYearOutOfRange: 'اختر سنة بين 2000 والسنة القادمة.',
    drTrainingCourseNotOver:
      'تُسجَّل الدورة بعد أن تنتهي، فساعاتها تُحسب في يومها الأخير. اختر تاريخ انتهاء مضى.',
    drTrainingCourseDatesOrder:
      'تاريخ انتهاء الدورة قبل تاريخ بدايتها. صحِّح أحد التاريخين.',
    drTrainingCourseHours: 'اكتب عدد ساعات الدورة، أكثر من صفر.',
    drTrainingEmployeeUnknown:
      'هذا الشخص ليس في سجلّ موظفي المكتب. اختر موظفاً من القائمة.',
    drTrainingCourseWithdrawn:
      'هذه الدورة سُحبت من قبل. تبقى في السجلّ مشطوبة ولا تُحسب ساعاتها.',
    drRegulatorSubmissionPaper:
      'أرفِق الملف الذي أُرسل إلى البنك المركزي. يُسجَّل الإرسال مع ما أُرسل.',
    drRegulatorYearEndNotADay:
      'هذا الشهر ليس فيه هذا اليوم. اختر آخر يوم في سنتكم المالية.',
    drInsurerViolationInsurer:
      'هذه الشركة ليست في قائمة شركات التأمين لدى المكتب. اختر شركة من القائمة.',
    drInsurerViolationNoticeDates:
      'إشعار التجديد المتأخر يحتاج تاريخين: يوم انتهاء العقد ويوم وصول الإشعار. اكتبهما.',
    drInsurerViolationNoticeNotLate:
      'وصل الإشعار قبل انتهاء العقد بـ{days} يوماً، وهذا ضمن المدة التي تحددها التعليمات ({min} يوماً)، فليس إشعاراً متأخراً. إن كانت المخالفة شيئاً آخر فاختر «مخالفة أخرى».',
    drInsurerViolationReportedBeforeKnown:
      'تاريخ إعلام البنك المركزي قبل تاريخ علم المكتب بالمخالفة. صحِّح أحد التاريخين.',
    drInsurerViolationAlreadyReported:
      'تاريخ إعلام البنك المركزي مسجَّل لهذه المخالفة من قبل، فلم يتغيّر شيء.',
    drDailyReportDayNotOver: 'التقرير ليومٍ انتهى. اختر أمس أو يوماً قبله.',
  },

  EN: {
    errRequired: '{الخانة} is required.',
    /** #3 with no field name — see the Arabic for why. Walk finding O10. */
    errRequiredUnnamed: 'Complete this field.',
    errInvalidValue: '{الخانة} is not valid.',
    errTooShort: '{الخانة} must be at least {العدد} characters.',
    errTooLong: '{الخانة} must be at most {العدد} characters.',
    errLengthBetween:
      '{الخانة} must be between {الأدنى} and {الأعلى} characters.',
    errChooseFromList: 'Choose {الخانة} from the list.',
    errValueNotAvailable:
      'The value chosen for {الخانة} is not available. Choose from the list.',
    errMoneyShape:
      '{الخانة} is an amount in digits, with at most 3 decimal places (e.g. 1100.500).',
    errWholeNumber: '{الخانة} must be a whole number.',
    errBelowMinimum: '{الخانة} must not be less than {الأدنى}.',
    errAboveMaximum: '{الخانة} must not be more than {الأعلى}.',
    errNumberBetween: '{الخانة} must be between {الأدنى} and {الأعلى}.',
    errDigitsOnly: 'This field accepts digits only.',
    errExactDigits: '{الخانة} must be exactly {العدد} digits.',
    errFormat: 'The format of {الخانة} is not valid.',
    errEmail: 'Enter a valid email address.',
    errDate: 'Enter a valid date as day/month/year.',
    errPastEventDate:
      'This date records something that already happened, so it cannot be in the future.',
    errEndBeforeStart: 'The end date must be after the start date.',
    errDateOfBirth: 'That date of birth is not valid.',
    errChooseAtLeastOne: 'Choose at least one.',
    errChooseAtMost: 'Choose no more than {العدد}.',
    errUrl: 'Enter a valid link beginning with https://',
    errSelfApproval:
      'Whoever recorded this action cannot be the one who approves it. A second person is required.',
    errRecordGone: 'This record no longer exists. Refresh the page.',
    errChangedMeanwhile:
      'Someone else edited this record a moment ago. Refresh the page and try again.',
    errDuplicate: '{الخانة} is already recorded.',
    errWrongState:
      'This action cannot be carried out while the status is "{الحالة}".',
    errNetwork:
      'Could not reach the system. Check your internet connection and try again.',
    errSessionExpired: 'Your session has ended. Sign in again.',
    errNoMarketingConsent:
      'There is no marketing consent on record for this customer.',
    errRecommendationRationaleTooShort:
      'Write the recommendation rationale, at least 10 characters, to enable the button.',
    // Decision 176 ruling 2 — its engineer note gives this half: "Some fields need correcting."
    errSomeFieldsNeedCorrecting: 'Some fields need correcting.',
    errStepNeedsCorrecting: 'needs correcting',
    /* The English halves of the domain-refusal sentences — see the Arabic block. */
    drDeploymentNotConfigured:
      'This feature is not configured on this deployment. Tell whoever administers the system.',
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
    drPreconditionMissing: '{المطلوب} is required before this action.',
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
    drLicenceBlockedInGeographicBranch:
      'The Central Bank has suspended your office’s licence in the «{الفرع}» office branch, so new business cannot be issued from it. Your office’s other branches are unaffected, and so is work on existing business from this one: collection, claims, cancellations, reporting and compliance.',
    drLicenceGeographicBranchUnresolved:
      'Your office’s licence is suspended in one or more of its branches, and this request does not say which branch it was issued from, so the limit cannot be applied to it. Complete the office branch on the request and try again.',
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
    drValueOutOfRange: '{الخانة} is {القيمة}, and the limit is {الحدّ}.',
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

    /* -- message 68 section 2: the English halves, the engineer's (decision 172's own note). */
    drA15dAckNotTicked:
      'The declaration was not acknowledged. The acknowledgement is ticked by hand and the act is not recorded without it.',
    drA15dChannelNotApproved:
      "A request arriving by this means is not one of art. 22/s's approved means of notification, so it cannot be the evidence for this exemption. Pick a communication on an approved means.",
    drA15dCommunicationNotOnFile:
      "No communication with that id is on file for your office. Pick it from the customer's contact log.",
    drA15dDeclarationNeedsPermission:
      'Declaring that a quote request goes to fewer than three insurers needs a permission you do not hold. Ask whoever manages permissions in your office.',
    drA15dDeclarationRequired:
      'This request goes to fewer than three insurers and no exemption was chosen, so it needs a written declaration with its reason and the acknowledgement ticked.',
    drA15dEvidenceOneExemption:
      "Evidence of the customer's request belongs to art. 15/d/5 alone. Clear it, or choose that exemption.",
    drA15dEvidenceMustBeInbound:
      'The evidence has to be something the customer sent. An outbound message is the office speaking, not the customer asking. Pick an inbound one.',
    drA15dEvidenceSameCustomer:
      "The evidence has to be a communication from this request's own customer. Pick from that customer's contact log.",
    drA15dExemptionNotForLine:
      'This exemption does not apply to a request on this insurance branch. The ones available here are listed in the control.',
    drA15dPremiumAboveCeiling:
      "The expected annual premium is above art. 15/d/4's ceiling, so that exemption does not apply to this request. Choose another, or record a declaration.",
    drA15dExpectedPremiumRequired:
      'This exemption rests on the expected annual premium being at or below the ceiling, so enter the expected premium.',
    drA15dPanelLargeEnough:
      'This request goes to three or more insurers, so art. 15/d is satisfied and it needs no exemption and no declaration. Remove the exemption rather than record one nothing needs.',
    drA15dPremiumOneExemption:
      'The expected annual premium belongs to art. 15/d/4 alone. Clear it, or choose that exemption.',
    drA15dReasonTooShort:
      'The written reason has to be at least {الأدنى} characters. The record has to say why, and "yes" is not a reason.',
    drAccessWindowEnded:
      'Your time-boxed access has ended. Ask whoever administers the system in your office to extend it if the work is still running.',
    drAccessWindowEndBeforeStart:
      "The access window's end falls before its start. Check both dates.",
    drAccessWindowNotStarted:
      'Your access window has not started. The account opens on a later date — ask whoever administers the system in your office if that date is wrong.',
    drAccountIsDisabled:
      'This account is disabled. Ask whoever administers the system in your office to re-enable it.',
    drAccountTemporarilyLocked:
      'The account is locked for a while after repeated failed sign-ins. Wait a little and try again, or reset the password.',
    drAccountNeedsAName:
      'An account with no person record needs a written name — it is what every audit row of this account is read by.',
    drAcknowledgementBeforeDelivery:
      'The acknowledgement date falls before the delivery date. Check both dates.',
    drAlertCannotBeEscalated:
      "This alert's status does not allow escalating it. Read its status on the alert list.",
    drAlertNeedsEscalationFirst:
      'Escalate this alert first, then it is reported to the authority.',
    drAnswersUnknownQuestions:
      'The answers name questions that are not in this questionnaire, which may have changed since the page was opened. Reload the page and answer again.',
    drAnswersKeyedByQuestion:
      "The questionnaire's answers are saved from the screen itself. Reload the page and answer from the form rather than typing them.",
    drAnswerIsMissing:
      'A question in the questionnaire has no answer. Answer them all — the missing ones are marked on the form.',
    drAnswerMustBeWholeNumber:
      'This question is answered with a whole number no greater than {الأعلى}. Enter one inside the range.',
    drAnswerMustBeYesOrNo:
      'This question is answered yes or no. Pick one on the form.',
    drApiIntegrationNeedsEndpoint:
      'An API integration needs its endpoint. Enter the endpoint, or choose a different integration method.',
    drAssessmentEditNeedsDraft:
      "The questionnaire is edited only while the assessment is a draft. Read the assessment's status on it.",
    drAssessmentNoLines:
      "The needs assessment recommends no coverage lines, so there is nothing to assemble. Revisit the assessment's answers.",
    drAssessmentRejectNeedsReason:
      'Rejecting a needs assessment needs a written reason. Enter it, then record the rejection.',
    drAssessmentReturnNeedsReason:
      'Returning a needs assessment for changes needs a written reason. Say what has to be corrected in it.',
    drAsOfDateNeedsRating:
      'An as-of date was entered with no financial strength rating. Enter the rating beside it, or clear the date.',
    drCancellationNeedsActivePolicy:
      "A cancellation is raised on an active policy. Read the policy's status on it.",
    drCancellationNoPremium:
      'This policy carries no issued premium and no period, so a cancellation return premium cannot be computed. Record the issuance first.',
    drCancellationPremiumNotPositive:
      "The premium in force on this policy after its applied endorsements is not positive, so a cancellation return premium cannot be computed. Check the policy's endorsements.",
    drCannotDeactivateSelf:
      'You do not deactivate your own administrator account. A second administrator does it if that is what is wanted.',
    drCannotResetOwnSecondFactor:
      'You do not clear your own authenticator from the administration screen. Re-pair it yourself under Security, which proves your password and your current code first.',
    drCategoryNothingBlocked:
      'No record in this category is in the blocked phase right now — either no retention period is set for it, or an active legal hold covers the whole category, in which case the records are kept under that hold rather than under a retention block.',
    drCategoryNoRetentionClock:
      'This category has no retention clock in this system, so no record in it is in the blocked phase and there is nothing to retrieve. The retention and disposal screen says which categories this system can watch and why the others cannot be.',
    drCategoryRaisesNoNotice:
      'This system cannot resolve which records this category means, so it raises no notice for it and there is nothing to extend. Extending a category the clock does not watch would record a decision about records nobody can enumerate.',
    drCbjApprovalDateNotADay:
      'The CBJ approval date is not a day that exists. Pick it from the date control.',
    drCbjApprovalNeedsStatus:
      'A CBJ approval date is not recorded without a status. Give the approval its status (current, suspended or cancelled), or clear the date as well.',
    drCbjBranchExactlyOne:
      "Name exactly one branch: either from the shared catalogue or from your office's own lines.",
    drCertificateCoverageNotInForce:
      "This policy's coverage is no longer in force, so a certificate of insurance is not issued on it. Read the policy's status on it.",
    drCertificateNeedsIssuedPolicy:
      'This policy has not been issued yet, so there is no coverage to certify. Record the issuance first.',
    drCertificateNeedsExecuted:
      'A certificate of destruction is issued once the destruction itself is recorded. Record the execution first.',
    drChannelCustomerSideOnly:
      'A customer channel names the customer alone and no insurer. Choose the customer and clear the insurer.',
    drChannelDerivesMethod:
      'The payment method is derived from the channel, and the method chosen disagrees with it. Clear the method and let the channel decide it.',
    drChannelInsurerSideOnly:
      'An insurer channel names the insurer alone and no customer. Choose the insurer and clear the customer.',
    drChannelIsDisabled:
      'This payment channel is disabled. Re-enable it on the payment-channels screen, or pick another.',
    drChannelNotSecureEnough:
      'Data of this classification is not shared over that channel. Pick a secure one from the list.',
    drChannelNotThisCustomers:
      "The payment channel chosen is not one of this invoice's customer's channels. Pick from theirs.",
    drChannelNotThisInsurers:
      "The payment channel chosen is not one of this policy's insurer's channels. Pick from theirs.",
    drChannelSideMismatch:
      'This payment channel belongs to the other side of the invoice — a customer channel collects from the customer, an insurer channel remits to the insurer. Pick the right one.',
    drClaimAdjusterDateBeforeLoss:
      'The date entered falls before the loss date, and a loss cannot be surveyed before it happens. Check both dates.',
    drClaimAdjusterProgressEmpty:
      'Enter the survey completion date, the investigation completion date, or both. Saving with neither records nothing.',
    drClaimApprovedAboveEstimate:
      'The approved amount is above the estimated loss, and an insurer does not approve more than was claimed. Check both figures.',
    drClaimApprovedAmountNotPositive:
      'The approved amount has to be greater than zero. Enter it as the insurer approved it.',
    drClaimAssessmentAlreadyConcluded:
      'The assessment on this claim is already concluded. Read the verdict on the claim; to correct it, go back to the insurer.',
    drClaimAssessmentPhaseClosed:
      'The assessment phase on this claim is over, so adjuster progress is no longer recorded. Read the assessment verdict on the claim.',
    drClaimClosureNeedsPaymentConfirmed:
      "Confirm the customer's receipt of the settlement payment first, then the claim is closed.",
    drClaimClosureNeedsSettledOrDeclined:
      "A claim is closed once it is settled and the customer's receipt of the payment is confirmed, or if it was declined. Read its status on the claim.",
    drClaimDeclinedHasNoPayment:
      'This claim is declined, so there is no settlement payment to confirm. Close it with no payment confirmation.',
    drClaimDeductibleAboveApproved:
      'The deductible is above the approved amount, which would make the net settlement negative. Check both figures.',
    drClaimDeductibleNegative:
      'The deductible cannot be negative. Enter zero if this claim carries none.',
    drClaimDocumentationIncomplete:
      'The documents this claim needs are incomplete, and the missing ones are marked on its document list. Attach them, then submit for assessment again.',
    drClaimDocumentsNeedRegistration:
      'Register the claim with the insurer first, then attach its documents.',
    drClaimEstimatedLossNotPositive:
      'The estimated loss has to be greater than zero. Enter the amount as the customer reported it.',
    drClaimFilterPolicyOrCustomer:
      'Filter claims by policy or by customer, not by both. Clear one of the two filters.',
    drClaimHasNoLossAdjuster:
      'No loss adjuster is recorded on this claim. Register it with the insurer first — the adjuster is recorded with the registration.',
    drClaimMedicalReportClassification:
      'A medical report is sensitive personal data, so it is classified HIGHLY CONFIDENTIAL and nothing less. Change the classification and attach it again.',
    drClaimNeedsSecondApprover:
      'This settlement needs a second approver before it counts as settled. A second holder of the permission approves it.',
    drClaimPaymentDateBeforeLoss:
      'The payment receipt date falls before the loss date. Check the date.',
    drClaimRegistrationNeedsNotified:
      'A claim is registered with the insurer only while it is NOTIFIED. Refresh the page and read its current status.',
    drClaimSecondApproverNotRequired:
      'This settlement needs no second approver, so record it from the settlement control itself.',
    drClaimSettledWithoutSettlementRow:
      'The claim is settled with no settlement record on it, so there is no payment to confirm. Ask whoever administers the system in your office.',
    drClaimSettlementBlockedRetention:
      "This settlement's retention period has run out and it is in the blocked phase, so it cannot be worked on. See the retention and disposal screen.",
    drClaimSettlementNeedsApproval:
      'A settlement is recorded on a claim approved in full or in part. A declined claim has no payout, and a settled or closed one is done.',
    drClaimThirdPartyFlagMissing:
      'Third-party details were entered without ticking that a third party is involved. Tick the box, or clear the details.',
    drClaimVerdictNeedsAdjusterProgress:
      'The loss adjuster has not completed the survey and the investigation. Record both completion dates on the claim before the assessment verdict.',
    drClaimVerdictNeedsSubmission:
      'Submit the claim for assessment first, then the verdict is recorded on it.',
    drCollectedDoesNotReconcile:
      'The collected amount does not reconcile to the invoiced amount. Raise the difference as a reconciliation exception — it is never written off here.',
    drCollectionAmountNotPositive:
      'The collected amount has to be greater than zero. Enter it as it arrived.',
    drCollectionNeedsInvoiced:
      "A collection receipt is recorded on an invoiced, uncollected invoice. Read the invoice's status on it.",
    drCollectionWouldOverpay:
      'This amount would take the collected total above what is due. Record the balance still owed; the excess is a difference recorded as a reconciliation exception.',
    drCombinedDutyReasonTooShort:
      'Your office has declared that one person may perform both halves of this operation, so the act is recorded with a written reason of at least {الأدنى} characters saying why the same person did both. It is kept permanently and appears in the self-approval report.',
    drCommissionEffectiveFromNotADate:
      'The effective-from date is not a day that exists. Pick it from the date control.',
    drCommissionEntryNotOutstanding:
      "Only an outstanding commission entry takes a manual override. Read the entry's status on the commission statement.",
    drCommissionEntryWasReversed:
      'This entry has been reversed, and a reversed entry is not reconciled. Read the reversing entry beside it.',
    drCommissionGovernedRateOutOfRange:
      'The rate the agreement governs is outside the permitted range, so the entry cannot be composed. Correct the rate on the agreement.',
    drCommissionLineNotInCatalogue:
      "This branch is not one of the shared catalogue's insurance lines, and a commission agreement is not recorded against a line nothing else can match. Pick one from the list.",
    drCommissionNoAgreementInForce:
      'No commission agreement is in force for this insurer and line on that date. Record it on the rate table first.',
    drCommissionNoOverridePending:
      'No manual override is pending on this entry, so there is nothing to approve. Read the entry on the commission statement.',
    drCommissionOverrideAbovePremium:
      'The override amount is larger than the premium. Check the amount.',
    drCommissionOverrideNegative:
      'The override amount cannot be negative. Enter the correct commission amount.',
    drCommissionOverridePendingBlocks:
      'A manual override is pending on this entry. Approve or reject it, then reconcile the entry.',
    drCommissionPolicyHasNoPremium:
      'No issued premium is recorded on this policy, and commission is calculated on the premium. Record the issuance first.',
    drCommissionRateOutOfRange:
      'The commission rate is outside the permitted range; the maximum is {الأعلى}%. Enter the rate as the agreement states it.',
    drCommissionReversalBlocks:
      'A commission reversal arising from a policy endorsement stands on this entry. Resolve it first, then reconcile.',
    drCommissionStatementMismatch:
      "The insurer's statement amount does not match the recorded commission. Raise the difference as a reconciliation exception — a difference is never written off here.",
    drCommissionSupersedingTooEarly:
      'The open agreement for this insurer and line started after the date entered, and a superseding rate cannot start before the one it replaces. Choose a date that is not earlier.',
    drCommissionVatRateOutOfRange:
      'The sales-tax rate is outside the permitted range; the maximum is {الأعلى}%. Check the rate.',
    drCommissionWouldExceedPremium:
      'The calculated commission is larger than the premium. Check the rate on the agreement.',
    drCompanyAdminGrantsUnknown:
      "The company administrator's grant set names codes the catalogue does not contain, so the company was not registered. Check the grant set.",
    drCompanyInviteIsOperators:
      "Inviting an insurance company's administrator is the platform operator's work alone.",
    drCompanyLinesNotInCatalogue:
      "Some of the company's licensed lines are not in the shared catalogue, and a company's lines are chosen from the standard ones. Pick from the list.",
    drCompanyNotInSharedCatalogue:
      'That company is not in the shared catalogue. Register it with its Arabic and English names instead of picking it.',
    drCompanyRecordIsForInsurer:
      'This screen shows an insurance company its own platform record, and your organization is not an insurance company. It is not empty — it is not yours.',
    drComparisonDuplicateScore:
      'This insurer has been scored twice in the same comparison. Keep one score.',
    drComparisonInsurerNoQuote:
      'This insurer has no current quotation on this request, so it has no comparison row. Capture its quote first.',
    drComparisonNeedsAQuotation:
      'There are no current quotations on this request to compare. Capture at least one quote first.',
    drComparisonScoreOutOfRange:
      'The score is outside its range, which runs from {الأدنى} to {الأعلى}. Enter a score inside it.',
    drCompetingQuoteIsRecommended:
      'The competing quote has to be other than the recommended one. Pick a different quote.',
    drComplaintAlreadyClosed:
      'This complaint is already closed. Nothing is recorded a second time.',
    drComplaintClosedActRefused:
      'This complaint is closed, so it is not changed. Log a new one if a new matter has appeared.',
    drComplaintClosedNoEscalate:
      'This complaint is closed, so it is not escalated. Log a new one if something to escalate has appeared.',
    drComplaintClosedNoReopen:
      'This complaint is closed, and a closed complaint is not reopened. Log a new one if the customer returns with the same matter.',
    drComplaintClosedNoAction:
      'This complaint is closed, so no further action is taken on it.',
    drComplaintClosureNeedsResolved:
      'A complaint is closed once it is resolved. Record the resolution first.',
    drComplaintHasNoResolver:
      'This complaint is resolved with no recorded resolver, so segregation on the closure sign-off cannot be verified. Ask whoever administers the system in your office.',
    drComplaintResolvedAwaitSignoff:
      'This complaint is resolved and awaiting closure sign-off. Sign off its closure, or reopen it.',
    drComplaintResolvedAwaitSignoffAssign:
      'This complaint is resolved and awaiting closure sign-off, so it is not assigned to anybody. Sign off its closure, or reopen it.',
    drComplaintResolvedInternally:
      'This complaint was settled internally, so it is not escalated. Reopen it if the customer did not accept the resolution.',
    drComplaintResolvedNothingToAssign:
      'This complaint is resolved, so it is not assigned to anybody. Reopen it if work remains.',
    drConsentAlreadyWithdrawn:
      'This consent is already withdrawn. Nothing is recorded a second time.',
    drConsentSubjectExactlyOne:
      'A consent is recorded for one data subject: a customer, an insured person, or a lead. Choose one.',
    drConsentWasNeverGranted:
      'This consent was never granted, so there is nothing to withdraw. Read its state on the consent record.',
    drCoverageScheduleIsEmpty:
      'The coverage schedule carries no entries. Enter them on the form.',
    drCoverageScheduleValueType:
      'A value in the coverage schedule is neither text nor a number. Enter it from the form.',
    drCoverageScheduleWrongShape:
      'The coverage schedule is saved from the screen itself. Reload the page and enter it from the form rather than typing it.',
    drCurrencyMustBeSupported:
      'This system holds and totals money in Jordanian dinars alone and carries no exchange rates, so a quote in another currency could not be summed into any premium figure without being silently wrong. Enter the quote in dinars.',
    drCurrencyThreeLetters:
      'A currency code is three letters. Pick the currency from the list.',
    drCustomerAddressCorporateOnly:
      "A registered address is a corporate customer's field, and this customer is an individual — an individual's record carries no registered address.",
    drCustomerContactNothingToFix:
      'Nothing was entered to correct. Enter the phone, the email or the registered address — at least one of them.',
    drCustomerCorrectionNoChange:
      'Every value entered is already the value on record, so there is nothing to correct and nothing to re-screen.',
    drCustomerIdentifiersIndividual:
      "Date of birth and passport number are an individual customer's fields, and this customer is a company. They sit on the company's owner records — correct them there.",
    drCustomerIdentifiersNothingToFix:
      'Nothing was entered to correct. Enter the date of birth, the nationality or the passport number.',
    m7DrRemittanceNeedsWhole:
      'The customer has not paid this instalment in full yet. Record what is left of it first, then record sending it to the company.',
    m8DrTotalNotThree:
      'The invoice total is not the premium, the tax and the fees together. Check the three amounts and try again.',
    m8DrInstalmentsCannotShare:
      'The premium, the tax and the fees cannot be shared over these instalments as their amounts stand. Change the instalment amounts and try again.',
    m8DrTransferDayToCome:
      'The day of the transfer has not come yet. Write the day the money actually left.',
    m8DrWaitsCheque:
      'A cheque for this instalment is neither collected nor returned yet, and with this amount it would be paid twice. Record the cheque as returned first, or wait until the bank collects it.',
    m8DrChequeNoPayment:
      'The payment this cheque was written for is not recorded yet. Record it first: a remittance to an insurer, a refund, or claim money.',
    m8DrChequePaid:
      'A payment is recorded by this cheque, so it is not voided.',
    m8DrChequeVoidReason: 'Write why the cheque was voided.',
    m8DrInstalmentChanged:
      'This instalment changed a moment ago: its invoice was cancelled, or the customer paid the insurer. Refresh the page and check it.',
    m8DrMoneyRepeated:
      'The same amount is recorded on the same day already. If it is another movement, confirm that; if not, do not record it again.',
    m8DrInsurerCheque:
      'A post-dated cheque is not money yet. Record the amount on the day the bank collects it.',
    m8DrBalanceDinars:
      'The customer’s balance is in dinars, and this invoice is in another currency.',
    m8DrDayToCome:
      'This day has not come yet. Write the day the money actually moved.',
    m8DrIban:
      'This IBAN is not correct. Copy it as the bank statement shows it.',
    m8DrTrustOpen:
      'A trust account is already open for this type of insurance. Close it first, then record the new one.',
    m8DrTrustCloseEarly:
      'The closing day is before the day the account was opened. Check the date.',
    m8DrTrustClosed: 'This account is closed already.',
    m8DrTrustNone:
      'No trust account is open for this type of insurance. Record it first on the trust account screen.',
    m8DrTrustHoldsLess:
      'Only {الموجود} of this money is in the trust account; the rest is other people’s. Write an amount that is not more than it.',
    m8DrStPeriod:
      'The statement’s last day is before its first. Check the two dates.',
    m8DrStLinesNeeded:
      'A PDF or a picture is kept, but its lines are not read. Type the lines in the table, then save.',
    m8DrStLineOutside:
      'Line {السطر} is dated outside the statement’s days. Check its date or the statement’s days.',
    m8DrStNotAddUp:
      'The opening balance and the lines come to {المحسوب}, and the closing balance written is {المكتوب}. Check the lines and the two balances.',
    m8DrStDaysKept:
      'A statement of this account is kept from {من} to {إلى}, and its days overlap this one.',
    m8DrStTaken:
      'This line, or one of the papers chosen, is matched already. Refresh the page and choose from what is left.',
    m8DrStAmounts:
      'The papers come to {السندات} and the line is {السطر}. Choose papers that come to the line.',
    m8DrDiffReason:
      'A difference is open on this line. Write why these papers are the line.',
    m8DrDiffClosed: 'This difference is closed already.',
    m8DrStUnreadable:
      'This file could not be read. Upload the bank statement as Excel or CSV, or type the lines yourself.',
    m8DrStHeadings:
      'The date and amount columns were not found in the file. Make sure the row of headings is in it, or type the lines yourself.',
    m8DrStLineBad:
      'Line {السطر} has no date or no amount that can be read. Correct it and try again.',
    m8DrStEmpty: 'There are no lines in this file.',
    m8DrMeansOne: 'At least one means of payment stays switched on.',
    m8DrMeansUnknown:
      'This means of payment is not in the list. Choose one from it.',
    m8DrMeansOff:
      'Your office switched this means of payment off. Choose another, or switch it on again in the money settings.',
    m8DrChequeNotMoney:
      'A cheque does not count as received until the bank collects it. Record it on the cheques screen.',
    m8DrReferenceNeeded:
      'Write this payment’s reference as the bank’s or the service’s notice shows it.',
    m8DrPartyNeeded:
      'Write who paid by this means: the employer or the financing company.',
    m8DrMeansNeeded: 'Choose how it was paid.',
    m8DrKindLaw:
      'This kind’s name is taken from the Instructions and is not changed. You can change the lines tied to it.',
    m8DrBarredNeeds:
      'The broker does not receive the premium of this kind: {النوع}. The customer pays the insurer directly, or you declare it with a reason.',
    m8DrDeclarationNotHeld:
      'You do not hold the permission for this declaration. Ask someone in your office who does to record it.',
    m8DrPaidDirect:
      'The customer paid this instalment straight to the insurer, so nothing is received on it.',
    m8DrRepeated:
      'The same amount was received on this instalment on the same day. If it is another payment, confirm that; if not, do not record it again.',
    m8DrChequeNotWritten:
      'No cheque of this number and of {المبلغ} was written to this party. Record it first on the cheques screen.',
    m8DrChequeTaken:
      'A cheque of this number of this bank is recorded already.',
    m8DrChequeStep:
      'The cheque cannot move to this state from the one it is in. Refresh the page and check its state.',
    m8DrChequeStepEarly:
      'The last step on this cheque was on {اليوم}. Write that day or a later one.',
    m8DrChequeReason: 'Write why the bank returned the cheque.',
    m8DrChequeMoved:
      'A colleague moved this cheque a moment ago. Refresh the page and check its state.',
    m8DrChequeDinars:
      'A cheque is recorded in dinars, and this invoice is in another currency.',
    m8DrChequePayee:
      'Choose who the cheque was written to: one insurer or one customer.',
    m8DrChequeMore:
      'The cheque is more than what is left of this instalment once the other cheques received for it are counted.',
    m8DrNoInsurer:
      'This opening balance names no insurer, so there is none to tell.',
    m8DrNoticeEarly:
      'This instalment is due on {اليوم} and is not unpaid before it. Check the day of the notice.',
    m8DrCarried:
      'It is recorded already that the office carried this instalment.',
    m8DrNothingOwed: 'The customer owes nothing on this instalment.',
    m8DrClosureAsked:
      'Closing this debt was asked for already, and the request waits for approval.',
    m8DrDebtCheque:
      'A cheque for this instalment is neither collected nor returned yet. Wait for its result before asking to close the debt.',
    m8DrDebtRefusal:
      'Write why you refuse, in at least ten characters, so whoever asked knows what to do.',
    m8DrDebtChanged:
      'Money or a cheque came for this debt after the request. Refuse it, then ask to close what is left.',
    m8DrClosureDecided: 'This request was answered already. Refresh the page.',
    m8DrCredited:
      'What the insurer gave back on this refund is recorded already.',
    m8DrNotCredited:
      'The insurer has not given this money back yet, so there is no balance to keep for the customer. Record first what the insurer gave back.',
    m8DrBalanceLess:
      'The customer’s balance is {الموجود}. Write an amount that is not more than it.',
    m8DrBalanceFit:
      'This instalment cannot take that amount: it is paid or cancelled, or less than it is left.',
    m8DrRefundPaid: 'This refund was paid to the customer in full already.',
    m8DrRefundChanged:
      'This refund changed a moment ago. Refresh the page and check it.',
    m8DrHandedEarly:
      'The office received this money on {اليوم}. Write that day or a later one.',
    m8DrBeforeDecision:
      'The insurer decided on {اليوم}. Write that day or a later one.',
    m8DrNoDecided: 'The insurer has not decided an amount for this claim yet.',
    m8DrClaimNotHeld:
      'The office holds no money of this claim: it was not received, or it was handed over already.',
    m8DrTransferBeforeCollection:
      'The day of the transfer is before the day the instalment was collected from the customer. Check the date.',
    m8DrTransferReferenceTaken:
      'This reference is on another transfer to the same insurer. Write this transfer’s own reference as the bank statement shows it.',
    m8DrTransferAlreadySent:
      'All of the insurer’s share of this instalment was sent before. Nothing is left to transfer.',
    m8DrTransferUnknownInstalment:
      'One of the chosen instalments no longer waits to be remitted. Refresh the page and choose again.',
    m8DrTransferOneInsurer:
      'One transfer goes to one insurer. Choose instalments of one insurer only.',
    m8DrTransferOneType:
      'One payment voucher is for one type of insurance. Record the life instalments in one transfer and the general ones in another.',
    m7DrClaimNeedsMoneyRoute:
      'Say how the money reaches the customer: through the office, or from the company directly.',
    drOpeningAlreadyRecorded:
      'This balance is already recorded: the same customer, amount, day and old number. It is not recorded twice.',
    drOpeningNoPaper:
      'An opening balance is not an invoice this system issued, so it has no paper here. Use the old one.',
    drLossPeriodNeedsUnit:
      'Enter the loss-reporting period with its unit: the number, then hours, days or working days.',
    drLifeInsuredPersonsOnly:
      'An insured life is recorded in insurance of persons only. Remove it from this policy.',
    drPolicyMissingContent:
      'The contract lacks {العدد} item(s). Complete them, or write why it is issued without them (at least {الأدنى} characters).',
    drPolicySimilar:
      'There are similar policies ({العدد}). Review them, then write why this one is issued (at least {الأدنى} characters).',
    drPolicyExactDuplicate:
      'This policy is already recorded with all the same details: customer, company, line, number, dates and premium. It is not issued twice.',
    drPolicyPremiumZero:
      "A policy is not issued with a zero premium. Enter the premium as the company's policy states it.",
    drPolicyPeriodRequired:
      "Enter the policy's first and last day. Without the last day it never comes up for renewal.",
    drBeneficiaryOwnEndorsement:
      'A beneficiary changes by an endorsement of the kind “change of beneficiary” only. Choose that kind, or remove the beneficiaries.',
    drBeneficiaryNeedsNew: "Write the new beneficiary's name.",
    drLifeBeneficiaryNotice:
      'Changing the beneficiary of a life policy needs a written notice. Upload the notice first.',
    drShareBeneficiaryOnly: 'A share is written for a beneficiary only.',
    drBeneficiaryShareAllOrNone:
      'Write a share for every beneficiary, or for none of them.',
    drBeneficiarySharesNotHundred:
      "The beneficiaries' shares must come to 100.",
    drOpeningDueNotPast:
      'An opening balance is an old debt, so it was due before today. A new debt is recorded by an invoice.',
    drOpeningAmountZero: 'Enter an amount above zero.',
    drPaperNotUploadedOrFiled:
      'This paper was not uploaded, or it is already filed. Choose it and upload it again.',
    drCustomerPaperKindAlreadyRecorded:
      'Someone else changed the kind of this paper before you. Refresh the page and see what is recorded.',
    m7SystemAccountIsNotAPerson:
      "This is the system's own account for automatic jobs, not a person. It takes no role, is never switched on and is linked to nobody.",
    drInstalmentNeeded:
      'This invoice has more than one instalment. Choose the instalment you are recording on.',
    drInstalmentNotOnInvoice:
      'This instalment is not on this invoice. Open the invoice again and choose from its instalments.',
    drInstalmentAmountNotPositive:
      'Every instalment carries an amount above zero. Enter its amount or remove it.',
    drInstalmentsDoNotAddUp:
      'The instalments come to {المجموع} and the invoice is {الفاتورة}. Change them until the two are equal to the fils.',
    drInstalmentDatesNotInOrder:
      'Each instalment is due after the one before it. Put the dates in order.',
    drCompulsoryMotorSplit:
      'Compulsory motor insurance is paid at once. To pay it in parts, write the reason, at least {الأدنى} characters.',
    drDinarHasNoRate:
      'A payment in dinars has no exchange rate. Clear the rate, its day and its source, or choose the currency that was paid.',
    drForeignPaymentNeedsRate:
      'A payment in a currency other than the dinar needs the exchange rate, its day and its source. Fill in all three.',
    drRateDayNotValid:
      'The day of the exchange rate is today or earlier. Correct the date.',
    drPaymentInInvoiceCurrency:
      "This invoice is not in dinars, so it is paid in its own currency. Choose the invoice's currency.",
    drPaymentCurrencyNotOffered:
      'This currency is not on the list. Choose one from the list.',
    drReceiptReferenceTaken:
      'A receipt with this reference is already on this instalment with a different amount or method. Check that receipt, or enter the reference of the new payment.',
    drRemittanceWaitsForDifference:
      "There is an open difference with the insurer's statement on this instalment. Close it on the reconciliation screen, then record the remittance.",
    drInvoiceIsCancelled:
      'This invoice is cancelled, so no receipt is recorded on it and it is not cancelled again. Open the invoice that replaced it.',
    drInvoiceHasMoneyOnIt:
      'Money has been received on this invoice, so it is not cancelled. What was paid goes back to the customer as a refund of its own.',
    drPrivacyAlreadyTold:
      'This customer is already recorded as told of this notice, or is being sent it now. Open the list again.',
    drPrivacyToldDay:
      'The day must be between the day the notice was published and today.',
    drCustomerLinkNotUsable:
      'This link does not work. Ask the office for a new one.',
    drCustomerLinkDigitsWrong:
      'These are not the last four characters of the number registered at the office. Attempts left: {العدد}.',
    drCustomerPageNotForEmployees:
      'Only the customer answers, from the link sent to him.',
    drMandateTextNoChange:
      'This is the text already in force. Change it, then publish.',
    drMandateTextChanged:
      'A colleague published another version while you were writing. Open the text again, then publish your change.',
    drMandateReasonWritten:
      'A reason was already written for this act, and a written reason does not change.',
    drMandateNoEmail:
      'This customer has no registered e-mail. Add it to the file, then send the request.',
    drMandateNoIdentity:
      "The customer's file has no national, passport or registration number, and he cannot open the page without it. Add it, then send the request.",
    drMandateAlreadyWaiting:
      'The customer was already asked for this mandate and has not answered. Send the link again instead of a second request.',
    drMandatePaperClosed:
      "The office's mailbox is connected, so the customer agrees from the link sent to him and no paper mandate is uploaded.",
    drMandatePaperMissing: 'Attach the paper the customer signed.',
    drMandatePaperTooLarge:
      'The file is larger than 2 MB. Choose a smaller one.',
    drMandatePaperType:
      'The paper must be a PDF or an image. Choose another file.',
    drMandateLineUnknown:
      "Choose one line of insurance or more from the office's list.",
    drMandateDates:
      'The end date is before the start date, or has passed. Correct it.',
    drMandateRequestNotChosen:
      "Choose the customer's request this mandate is for.",
    drMandateNotReplaceable:
      'This mandate is no longer in force, so it cannot be changed. Ask for a new one.',
    drMandateLinkNotNeeded:
      'This mandate has ended or was answered, so there is no link to send.',
    drMandateAlreadyAnswered:
      "The customer has answered, or the request was just cancelled. Open the customer's file again to see the result.",
    drMandateNotInForce:
      'This mandate is not in force, so there is nothing to withdraw.',
    drPrivacySendNeedsMailbox:
      "The office's mailbox is not connected, so nothing can be sent. Connect it from the settings first.",
    drCustomerNationalNumberRecorded:
      'This national number is already recorded on another customer: {name}. Open that file instead of creating a second one.',
    drNationalNumberNotTenDigits:
      "A Jordanian's national number is ten digits.",
    drDisabilityKindMissing: 'Choose at least one kind of disability.',
    drCorrectionRequestNotTheirs:
      "The correction request you chose is not this customer's. Choose one from the list.",
    drPolicyImportedFileIncomplete:
      'This customer was imported and the file is incomplete, so no policy is issued yet. Missing: {missing}. Complete the customer file, then issue the policy.',
    drImportFileNotAttached:
      'No file was attached. Choose the filled template.',
    drImportFileTooLarge:
      'The file is larger than {limit} MB. Split it and import each part.',
    drImportFileTooManyRows:
      'The file has more than {limit} rows. Split it and import each part.',
    drImportFileHasNoDataRows:
      'The file holds only the example rows. Type your customers under the headings and upload it again.',
    drImportNotExcel:
      'This is not an Excel file that can be read. Download the template and save it as .xlsx once filled.',
    drImportHasMacros:
      'The file contains macros and is not read. Copy the data into the template and save it as .xlsx.',
    drImportHasExternalContent:
      'The file is linked to another file or site. Paste the data into the template as values only and upload it again.',
    drImportHasFormula:
      'Cell {cell} of the sheet “{sheet}” holds a formula. Type the value itself and upload the file again.',
    drImportSheetMissing:
      'The sheet “{sheet}” is not in the file. Download the template again and move your data into it.',
    drImportSheetUnknown:
      'The file has a sheet named “{sheet}” that is not in the template. Delete it and upload the file again.',
    drImportColumnMissing:
      'The column “{column}” is not in the sheet “{sheet}”. Put it back with the template’s heading; it may stay empty.',
    drImportColumnUnknown:
      'The column “{column}” in the sheet “{sheet}” is not in the template. Delete it or restore its heading.',
    drImportNoRefusedRowsLeft:
      'No refused row is waiting in this import, so there is no file to download.',
    drImportRowAlreadyDecided:
      'This row was corrected or dropped moments ago. Refresh the page to see where it stands.',
    drImportCorrectionNeedsCustomerPermission:
      'Correcting a refused row creates a customer, so it also needs the permission to add or edit customers. Ask your office administrator for it.',
    drDisabilityDurationMissing:
      'State whether the disability is permanent or temporary, then save.',
    drDisabilityNotRecorded:
      'No disability is recorded for this customer. Record it first, then its medical report.',
    drDisabilityReportAlreadySeen:
      'This report was already recorded as seen. The disability is permanent, so its report is not asked for again.',
    drDisabilityReportNotAskedAgain:
      'The disability is permanent and its report is stored, so it is not asked for again. If the stored file is the wrong one, write the reason (at least {الأدنى} characters) and upload the right one.',
    drMedicalReportTooLarge:
      'The file is larger than 2 MB, the most that is stored. Save a smaller copy of the report or photograph it: the system shrinks images.',
    drMedicalReportNotPdfOrImage:
      'A medical report is uploaded as a PDF or an image (PNG or JPEG). This file is neither, whatever its name suggests.',
    drAnswerNotOneOfOptions:
      "An answer is not one of the question's options. Choose from the options shown on the form.",
    drAnswerTextTooLong:
      'The written answer is longer than {الأعلى} characters. Shorten it and save again.',
    drAnswerDateNotReadable:
      'The date could not be read. Write it as year-month-day, for example 2027-05-31.',
    drAnswerAmountNotReadable:
      'The amount is written in digits, in dinars, with at most three decimals, for example 450.000.',
    drCountryNotKnown:
      'That country is not in the countries list. Choose one from the list.',
    drLegalFormNotKnown:
      'That legal form is not in the list. Choose one from the list.',
    drCustomerRegistrationDateFuture:
      "A company's registration date cannot be in the future. Correct the date.",
    drCustomerPassportRecorded:
      'This passport number is already recorded on another customer: {name}. Open that file instead of creating a second one.',
    drUboPassportRecorded:
      'This passport number is already recorded on another owner of the same company: {name}.',
    drCustomerRegNumberRecorded:
      'This commercial registration number is already recorded on another company in your office: {name}. Open that file instead of creating a second one.',
    drCustomerIdentifierRecorded:
      'This number or date is already on record and is not changed here. This box can be filled only while it is empty.',
    drCustomerFieldWrongKind:
      'The form carries a field that does not belong to this kind of customer. Refresh the page and try again.',
    drCustomerFileNothingToSave:
      'Nothing was changed. Edit at least one field.',
    drCustomerFileChanged:
      'Somebody else changed this file after you opened it. Refresh to see the latest version, then make your change again.',
    drKycFileIncomplete:
      'The file cannot be approved until it is complete. Missing: {missing}.',
    drCustomerUboCorporateOnly:
      'Beneficial owners belong to a corporate customer, and this customer is an individual.',
    drDataSharingAlreadyDecided:
      'This data-sharing request has already been decided. Read the decision on the request.',
    drDateIsNotADay:
      'This is not a day that exists. Pick it from the date control.',
    drDateNeedsPlainDayOrOffset:
      'This date is written in a form that does not fix which day it is. Pick it from the date control rather than typing it.',
    drDecisionFilterOppOrCustomer:
      'Filter client decisions by opportunity or by customer — exactly one of the two.',
    drDecisionNeedsSentRecommendation:
      'No recommendation has been sent to the customer on this opportunity, so there is nothing to decide on. Send the recommendation first.',
    drDeclaredActReasonTooShort:
      'The written reason has to be at least {الأدنى} characters. The legal adviser asked for the verbatim text of the reason, not a token.',
    drDeliveryNeedsVerified:
      'Delivery is recorded once, after the policy passes checking. Read its status on it.',
    drDirectoryLineCodeUnknown:
      'The insurance-line code is not known in the shared catalogue the directory filters on. Pick one from the list — an empty page would read as "no company writes this", which is not the case.',
    drInsurerDirectoryEntryNotFound:
      'That company is no longer in the shared directory. Open the directory and choose it again, or register it by entering its details.',
    drDiscardReasonTooShort:
      'Discarding a record needs a written reason of at least {الأدنى} characters saying why it was raised in error. It stays on the record permanently and is all anybody reading it later has to go on.',
    drDiscardRecordIsCommitted:
      'This record is past the point at which it can be discarded. Read what has been built on it on the same screen.',
    drDisclosureTooShort:
      'A disclosure has to be at least {الأدنى} characters. It is kept permanently and is what answers "what was this office told, and when" — one word does not answer it.',
    drDisplayNameFromPerson:
      "The account's display name is composed from the person's own name parts, so do not enter a second name beside it — two spellings of one person leave nothing to say which is right.",
    drDisposalClosureNeedsCert:
      'No certificate of destruction is attached to this batch, so it is not closed. Issue the certificate first.',
    drDisposalItemUnderHold:
      'This item is under an active legal hold, so it is excluded from routine disposal. Release the hold first if its reason has passed.',
    drDocumentAlreadySuperseded:
      'A newer version has superseded this document. Create the new version from the latest one in its chain.',
    drDpiaCannotBeEscalated:
      "This screening's state does not allow escalating it. Read its state on it.",
    drDpiaNotUncheckedAuto:
      "A spot check happens on an auto-approved screening that has not been spot-checked. Read the screening's state on it.",
    drDpiaNotAwaitingReview:
      'This screening is not awaiting review — it has been reviewed, escalated, or auto-approved. Read its state on it.',
    drDsrClosedClockStopped:
      'This request is closed and its clock has already stopped, so there is nothing to pause. Read its status on it.',
    drDsrClosureNeedsOutcome:
      'A request is closed once it is recorded as fulfilled, partially fulfilled, or rejected. Record the outcome first.',
    drDsrCorrectionNotRecorded:
      "This is a correction request and no correction is recorded against it. Correct the customer's details first — the correction records this request's id — or record it partially fulfilled with what was done and what could not be.",
    drDsrDeletionNeedsHoldCheck:
      'This is a deletion request, so it is not marked fully fulfilled before you confirm no retention hold applies. Tick the confirmation, or record it partially fulfilled if one does.',
    drDsrExtensionAlreadyUsed:
      'This request has already used its one extension. There is no second one.',
    drDsrExtensionAccessOnly:
      'The fifteen-working-day extension is for access requests alone, and this request is of another type. Read its type on it.',
    drDsrHasNoProcessor:
      'This request has no recorded processor, so segregation on the closure sign-off cannot be verified. Ask whoever administers the system in your office.',
    drDsrNoRunningClock:
      'This request has no running clock to pause. Read its status on it.',
    drDsrHoldBlocksFull:
      'An active legal hold names this data subject, so the request is not marked fully fulfilled. Record it partially fulfilled, referencing the hold, until the hold is released.',
    drDsrStateForbidsStep:
      "The request's current status does not allow that step. Refresh the page and read its status; the available steps are shown on it.",
    drDsrSubjectExactlyOne:
      'The request is for one data subject: a customer or an insured person. Choose one.',
    drDueAtIsNotADate:
      'The due date is not a date. Pick it from the date control.',
    drDutySegModeReasonTooShort:
      'Changing how your office separates duties needs a written reason of at least {الأدنى} characters. It stays in the audit trail permanently and is what answers "who decided this, and when".',
    drEndorsementAdjCalculated:
      "This endorsement's adjustment is already calculated, and a premium override is supplied on the first calculation only. Read the adjustment on the endorsement.",
    drEndorsementAdjNeedsConfirmed:
      'The financial adjustment is calculated once the insurer has confirmed the endorsement. Record the confirmation first.',
    drEndorsementAdvanceOutOfOrder:
      'An endorsement walks: requested, then submitted to the insurer, then confirmed by it. Read its status on the endorsement.',
    drEndorsementApplyNeedsAdj:
      'An endorsement is applied once its financial adjustment is calculated. Calculate it first.',
    drEndorsementDateAfterExpiry:
      'The date entered falls after the policy expires. Choose a date before expiry.',
    drEndorsementDateBeforeSchedule:
      'The date entered falls before the current coverage-schedule version began. Choose a date inside the period in force.',
    drEndorsementNeedsActivePolicy:
      "A mid-term endorsement is raised on an active policy. Read the policy's status on it.",
    drEndorsementNotifyNeedsApplied:
      'The customer is notified once the endorsement is applied to the policy. Apply it first.',
    drEndorsementNoRefundPending:
      'No refund approval is pending on this endorsement. Read its status on it.',
    drEndorsementBeforeSubmission:
      'The occurrence time falls before the endorsement was submitted to the insurer. Check both dates.',
    drEndorsementPendingRefund:
      'This endorsement is waiting on the refund approval. Approve it on the refunds screen first.',
    drEndorsementPeriodUnusable:
      "The policy period is zero or unset, so a cancellation return premium cannot be computed. Record the policy's two dates first.",
    drEndorsementNoQuotedRate:
      "The policy's quotation captured no commission rate, so a commission reversal cannot be computed automatically. Record the rate on the quotation first.",
    drEndorsementRefundNeedsApproval:
      'This endorsement carries a return premium at or above the approval threshold and it has not been approved. A second person approves it on the refunds screen, then the endorsement is applied.',
    drEndpointWithNoApi:
      'An endpoint was entered with an integration method that does not use one. Clear the endpoint, or choose the API method.',
    drExportNeedsWatermark:
      'These documents are not exported, printed or downloaded without a watermark. Export them from the control on the screen, which applies it.',
    drExtensionNamesNoRecords:
      'An extension names the records it covers. Choose the records — extending nothing is not a decision.',
    drFormMappingDuplicateKeys:
      'The mapping carries more than one field with the same key. Keep one per key.',
    drFormMappingEnumNeedsOptions:
      "A choose-from-a-list field needs at least one option. Enter its options, or change the field's type.",
    drFormMappingFieldHasNoName:
      'A field with no name. Enter the field’s Arabic name — it is what whoever fills the form reads.',
    drVendorInsurerLinkNeedsInsurerType:
      'Only a vendor of type “insurer” can be linked to an insurer record. Change the vendor type, or register it without the link.',
    drWordFormFileTooLarge:
      'The file is larger than 2 MB, which is the limit. Make it smaller (remove its pictures, for example) and upload it again.',
    drWordFormNotAWordDocument:
      'This file is not a Word document in .docx format. Open it in Word, save it as “Word Document (.docx)”, then upload it.',
    drWordFormHasMacros:
      'This file contains macros, and a file with macros is not accepted. Save it from Word as .docx without macros, then upload it.',
    drWordFormHasExternalContent:
      'This file fetches content from outside itself (a picture or a template on the internet), which is not accepted. Embed the pictures in the file and remove the external links, then upload it.',
    drWordFormUnpacksTooLarge:
      'The contents of this file are larger than the limit once unpacked (20 MB). Make the document smaller, then upload it.',
    drWordFormTooManyParts:
      'This file holds more internal parts than the limit (500). Copy its contents into a new Word document, save it, then upload it.',
    drUploadFileNotAttached:
      'No file was attached. Choose the file and try again.',
    drFormMappingPayloadUnreadable:
      'The form’s fields arrived in a shape that could not be read. Refresh the page and save again.',
    drSignedCopyFileTooLarge:
      'The file is larger than 2 MB, which is the limit. Make the scanned copy smaller and upload it again.',
    drSignedCopyNotPdfOrImage:
      'The signed contract copy is accepted as a PDF or an image (PNG or JPEG) only. Convert the file to one of these, then upload it.',
    drInsurerAgreementNotRecorded:
      'No agreement with this company has been recorded yet. Record the agreement first.',
    drInsurerAgreementAlreadySuspended:
      'The agreement is already suspended. Refresh the page to see its state.',
    drInsurerAgreementNotSuspended:
      'The agreement is not suspended, so there is no suspension to lift. Refresh the page to see its state.',
    drTwoTypesDeclarationNotNeeded:
      'This line is of the type the employee is already approved for, so it needs no declaration. Add it the ordinary way.',
    drDpoChangedSinceOpened:
      'A colleague changed this officer’s record after you opened it. Open it again before you save.',
    drOnePersonTwoTypesNeedsDeclaration:
      'This person is approved for the other type of insurance. Read the article, write the reason and acknowledge, then save.',
    drLeavingWorkStillOpen:
      'This employee still has open work. Hand it to a colleague from their file first, then close the account.',
    drLeavingTooMuchWork:
      'This employee has more than {الأقصى} open records of one kind. Contact the system provider to hand them over in parts.',
    drLeavingNothingOpen:
      'Nothing is open in this employee’s name. Refresh the page; the work may already be handed over.',
    drLeavingRecipientNotActive:
      'Choose another colleague with an active account to receive the work.',
    drLeavingNoAccount:
      'This employee has no account, so no work stands in their name.',
    drDpoRecordEnded:
      'This officer’s record has ended and stays as it was. Record the new officer.',
    drDpoAlreadyServing:
      'A data-protection officer is already recorded as serving. End that record first, then record the new one.',
    drVacancyDeclarationNotNeeded:
      'Your office no longer has a vacant post without a substitute. Do the act again; it needs no declaration.',
    drVacancyDeclarationRecordUnknown:
      'The record this declaration is about was not found. Go back to the page and start the act again.',
    drVacancyActNeedsDeclaration:
      'A post in your office is vacant with no matching substitute. Read the article, write the reason and acknowledge, and the act goes on.',
    drVacancyExtensionTooLong:
      'The extension is {الأقصى} days at most. Write fewer days.',
    drVacancyExtendedOnceOnly:
      'The term was already extended, and the article allows one extension only.',
    drVacancyPostHasNoFillingTerm:
      'The article sets a term for the manager’s and the practitioner’s post only, so this post has no extension.',
    drVacancySubstituteIsTheFormerHolder:
      'The person who left the post cannot cover it. Choose somebody else.',
    drVacancyDateBeforeItBegan:
      'This day is before the post fell vacant. Correct the date.',
    drVacancyChangedSinceOpened:
      'This vacancy changed after you opened it. Refresh the page, then continue.',
    drVacancyAlreadyOpen:
      'This vacancy is already recorded and still open. Open it from the list and continue there.',
    drVacancyLineNotLicensed:
      'One of the chosen lines is not on your office’s licence. Take it out, then save.',
    drVacancyNeedsLines:
      'Choose the insurance lines the post answered for: a substitute counts only for the same lines.',
    drYearlyDeclarationNeedsANote:
      'Write what the work or the share is, and where.',
    drExamResultNeedsApplicationDate:
      'Write the day the exam was applied for: the time for sitting again is counted from it.',
    drExamExemptionNeedsGroundAndPaper:
      'An exemption needs its reason from the article and its paper. Choose the reason and attach the paper.',
    drJobTitleUnknown:
      'This job title is not on your office’s list, or is retired. Choose one from the list.',
    drJobTitleAlreadyExists:
      'Your office already has a job title with this name. Write another name, or bring the retired one back.',
    drStaffPersonLeftTheOffice:
      'This person has left the office. Choose somebody still working in it.',
    drStaffEntryAlreadyWithdrawn:
      'This entry was already withdrawn. Refresh the page to see the file as it is now.',
    drStaffDatesOutOfOrder:
      'The end date is before the start date. Correct the two dates.',
    drStaffPaperNotYoursToAttach:
      'This paper is on another record or was uploaded by somebody else. Upload the file again, then save.',
    drStaffPaperFileRequired: 'Choose the file of the paper, then save.',
    drProductReferenceLineNotOffered:
      'This line is not among the lines recorded for this company in your office. Add the line to the company first.',
    drCapitalNotRecorded:
      'No paid-up capital is recorded for your office, so there is nothing to split. Ask the system provider to record it.',
    drCapitalSplitDoesNotAddUp:
      "The two amounts do not add up to your office's recorded paid-up capital. Correct them so that they do.",
    drCoverNoteNotPdfOrImage:
      'A cover note is accepted as a PDF or an image (PNG or JPEG) only. Convert the file, then upload it.',
    drCoverNoteFileTooLarge:
      'The file is larger than 2 MB, which is the limit. Make the scanned copy smaller, then upload it.',
    drCoverNoteEndsBeforeItStarts:
      'The cover note must end after it starts. Correct the date and time.',
    drCoverNoteNeedsAcceptedQuotation:
      "A cover note is linked to the quotation the customer accepted. Record the customer's decision first.",
    drLetterKindDoesNotFit:
      'The acceptance letter is for the company the customer chose, and the apology letter is for the others. Choose the letter that fits this quotation.',
    drLetterNeedsCustomerAcceptance:
      "The acceptance or apology letter is not issued before the customer agrees. Record the customer's decision first.",
    drApplicationDateInFuture:
      'This date is in the future. Enter the date the receipt or the reply actually happened.',
    drApplicationAlreadyRecorded:
      "The insurance application for this quotation is already recorded. Open it from the request's file.",
    drApplicationCorrectionNeedsReason:
      'Write the reason for the correction in at least ten characters. The earlier value stays on the record, and the reason is what explains the difference.',
    drApplicationCorrectionChangesNothing:
      'The date you entered is the date already recorded, so there is nothing to correct.',
    drApplicationReceiptAfterAnswer:
      'The company cannot have answered before it received the application. Withdraw the answer first, or choose a receipt date on or before the answer.',
    drApplicationResponseAlreadyWithdrawn:
      'This answer has already been withdrawn.',
    drApplicationNeedsCustomerAcceptance:
      "The customer's decision to accept this quotation has not been recorded. Record the customer's decision first, then record the insurance application.",
    drQuotationCoverageTermUnknown:
      "The quotation names a peril, an extension or a sum insured that is not in this line's list. Choose from the list.",
    drRfqFormFieldUnknown:
      "The answers name a field that is not in this company's form. Refresh the page and fill it in again.",
    drRfqFormLockedAfterSend:
      'The request has been sent to this company, so its form answers can no longer be changed.',
    drGateOnlyForAnInsuranceCompany:
      'The pricing portal is for insurance companies only.',
    drGateRequestNotInThatState:
      'This request changed state before the step was applied. Reload the page and try again.',
    drGateMoveNotAllowed:
      'A request cannot be moved by hand from its current state to that one.',
    drGateDeclineNeedsAReason:
      'Write the reason for declining, in at least 10 characters.',
    drGateInformationNamesNothing: 'Name at least one missing box or document.',
    drGateQuotationAmountsInvalid:
      'The premium must be greater than zero, and fees and taxes cannot be negative.',
    drGateQuotationNumberAlreadyUsed:
      'This quotation number is already used on another request of your company. Enter a different one.',
    drGateQuotationValidityInThePast:
      "The quotation's validity date has passed. Choose a day that has not passed.",
    drGateAmendmentNeedsAReason:
      'The customer selected this quotation, so changing it needs a written reason of at least 10 characters and a new approval.',
    drGateRequestNotOpenForPricing:
      'This request is in a state in which no price is prepared.',
    drGateDraftAlreadyOpen:
      'A price is already being prepared for this request. Finish it first.',
    drGateNothingToExtend:
      'Only a quotation that was sent, or whose validity has passed, can be extended.',
    drGateDraftNotEditable:
      'A price that was submitted for approval or approved is not edited. A change is a new version.',
    drGatePriceIsAnAmendmentNow:
      'The customer chose the price sent before this one. Open this price again, enter why it changes, then submit it for approval.',
    drEndorsementFigureIsTheCompanys:
      'The insurance company stated this amount when it confirmed the change through the portal, so another is not entered here. Leave it as it is, or ask the company for another change.',
    drGateApproverIsThePreparer:
      'Your company prices and approves with two persons, so the one who prepared this price cannot approve it. Another user approves it.',
    drGateDraftNotAwaitingApproval:
      'This price is not awaiting approval. Reload the page.',
    drGateReturnNeedsAReason:
      'Write why the price is sent back to its preparer, in at least 10 characters.',
    drGateApplicationNotOpened:
      'Open the insurance application first, then record the answer.',
    drGateRefusalNeedsAReason:
      'Write the reason for refusing the application, in at least 10 characters.',
    drGateCompanyNotOnThePortal:
      'This company is registered by your office only and has no portal account. Download the package and send it yourself.',
    drGateRequestAlreadySent:
      'This request has already been sent to this company through the portal.',
    drGateInformationAlreadyAnswered:
      'This information request has already been answered.',
    drGateInformationAnswerDoesNotMatch:
      'Answer at least one of the items the company asked for, and only those items.',
    drGateApplicationNeedsTheCustomersChoice:
      'The insurance application goes only to the company whose quotation the customer accepted.',
    drGateApplicationAlreadySent:
      'An insurance application is already recorded for this quotation.',
    drGateAmendedPeriodInvalid:
      'Changing the period needs both days, and the last comes after the first.',
    drGateExtensionMovesOnlyTheDate:
      'An extension changes only the last day of the quotation. Any other change is a new version with its own approval.',
    drGatePeriodEndsBeforeItStarts:
      'The last day of the insurance period must come after its first.',
    drGateMedicalPaperNeedsItsCode:
      'This is a medical paper. Only people given the permission for medical papers may open it.',
    drGateIssuanceNotStarted:
      'A policy is filled and issued only while its request is being issued. Reload the page to see its state.',
    drGateIssuerIsThePricer:
      'Your company chose two persons, so whoever set this price does not issue the policy. Another user issues it.',
    drGatePolicyDraftChangedMeanwhile:
      'A colleague saved a change to this policy after you opened it. Open it again, check it, then go on.',
    drGatePolicyFormIncomplete:
      'The policy is missing something it cannot be issued without. Complete the boxes listed.',
    drGatePolicyDiffersFromTheQuotation:
      'The policy differs from the quotation the customer chose. Correct it, or amend the quotation and approve it first.',
    drGatePolicyNumberAlreadyUsed:
      'Your company already issued another policy with this number. Enter a different one.',
    drGateCoverageTermUnknown:
      'The policy names a peril, an extension or a sum that is not on the list of this line. Choose from the list.',
    drGatePolicyNothingToSendAgain:
      'This policy has already reached the office. There is nothing to send again.',
    drGateNoAmendmentToAgreeTo:
      'There is no amended quotation waiting for the customer. Reload the page.',
    drGatePolicyHasNotArrived:
      'The company issued this policy, and its file has not arrived yet.',
    drGatePolicyAlreadyReceived:
      'Your office already received this policy. Reload the page.',
    drGatePolicyWasReturned:
      'This policy went back to the company to be corrected. Wait for the corrected version.',
    drGatePolicyReturnTooLate:
      'This policy was checked and verified, so it is not returned. A change to it is an endorsement.',
    drGatePolicyRecordedByHandDiffers:
      'Your office recorded a policy for this request by hand, and it differs from what the company sent in its number, premium or period. Return the company’s one with a reason if it is wrong.',
    drGateCorrectionInvoiceHasMoney:
      'Money was collected on the invoice of the version before, and this one changes its figures. Return it to the company to send it with the earlier figures, then ask for the difference as an endorsement.',
    drPolicyArrivedFromTheCompany:
      'The insurance company issued this policy through the portal, so it is not typed by hand. Receive it from the request for quotes.',
    drEndorsementGoesThroughThePortal:
      'This change goes through the insurer’s portal, and the company confirms or refuses it there.',
    drGateChangeNotForThisPolicy:
      'This policy did not come through the portal. Send its change to the company the usual way.',
    drGateChangeAlreadySent: 'This change was already sent to the company.',
    drGateChangeAlreadyAnswered:
      'Your company already answered this change. Reload the page.',
    drGateChangeAmountsInvalid:
      'State the premium, tax and fees of the change. If nothing changes, write zero.',
    drGateChangeNeedsItsNumber:
      'Confirming a change needs the endorsement’s number and its day of issue.',
    drGateChangeRefusalNeedsAReason:
      'Write why the change is refused, in at least 10 characters.',
    drGatePolicyHasEnded: 'This policy has ended or was cancelled.',
    drGateRenewalTermsInvalid:
      'A wish to renew needs a premium, sums insured and limits from the list of this line.',
    drGateRenewalNotForThisPolicy:
      'This policy has not reached the office yet, so no renewal notice is sent for it.',
    drGateReceiptAboveWhatIsDue:
      'The amount must be above zero and not more than what is still open to your company on this policy.',
    drGateReceiptInTheFuture:
      'Record the amount on the day it arrived, today or before.',
    drGateReceiptAlreadyWithdrawn:
      'This amount was already withdrawn. Reload the page.',
    drQuotationFromPortalNotEditable:
      'This quotation was sent by the insurance company through the portal, so the office cannot edit it. A change comes from the company as a new version.',
    drCodeNotForAnInsuranceCompany:
      'This permission does not belong to insurance companies, so it cannot be granted to a role in your company.',
    drInsuranceCompanyCodeCannotBeGranted:
      'This permission belongs to insurance companies, so it cannot be granted to a role in a brokerage office.',
    drRfqSendHeldNoConsent:
      "The customer has not agreed to share his data with this company, so the request was not sent to it. Record his consent for it on this request's consent card, then send. The other companies are not affected.",
    drConsentInsurerOnlyOnDisclosure:
      "An insurer is named only on a customer's consent to share data with an insurer. Choose that purpose, or remove the insurer.",
    drWordFormHasEmbeddedObject:
      'This file holds an embedded object (another file inside the document) or a control, which is not accepted. Delete it from the document, or put a picture of it in its place, then save the file and upload it.',
    drWordFormHasActiveField:
      'This file holds a field that starts a program or pulls in another file when it is opened, which is not accepted. Open it in Word, turn the fields into plain text (select all, then Ctrl+Shift+F9), save it, then upload it.',
    drHoldSubjectAtMostOne:
      'A hold names at most one data subject: a customer or an insured person. Clear one of the two.',
    drIncidentCosignOnlyMaterial:
      'The Senior Management co-sign is needed for a material incident only, and this one is not classified that way. Read its classification on the incident.',
    drIncidentHasNoClassifier:
      'This incident is classified with no recorded classifier, so segregation on the co-sign cannot be verified. Ask whoever administers the system in your office.',
    drIncidentNeedsClassification:
      'This incident has not been classified yet. Classify it first, then the affected data subjects are notified.',
    drIncidentNotifyOnlyMaterial:
      'Notifying Senior Management is required for a material incident only, and this one is not classified that way. Read its classification on the incident.',
    drIncidentRegulatorNeedsCosign:
      'This incident is material, so the Senior Management co-sign is recorded before the regulator is notified.',
    drIncidentSubjectsNeedCosign:
      'This incident is material, so the Senior Management co-sign is recorded before the affected data subjects are notified.',
    drInstantCannotBeFuture:
      'This time is in the future, and it records something that has already happened. Enter the time it happened.',
    drInstantNeedsAnOffset:
      'This time carries no timezone, so the instant it names is not knowable. Pick it from the time control.',
    drInsuranceLineIdsMissing:
      'Some of the insurance lines chosen do not exist. Pick from the list of lines, or add the type first.',
    drInsuranceLineIdMissing:
      'The insurance line chosen does not exist. Pick from the list of lines.',
    drInsurerHasDeclined:
      'This insurer has declined this request. Record a fresh submission to it before capturing its quote.',
    drInsurerDeactivatedPlacement:
      'This insurer is deactivated, so a policy is not placed with it. Re-enable it on the insurers screen if the placement should go ahead, or choose another — its existing policies, claims and invoices are unaffected either way.',
    drInsurerDeactivatedShortlist:
      'This insurer is deactivated, so it is not added to the shortlist. Re-enable it on the insurers screen, or choose another — its existing policies, claims and invoices are unaffected either way.',
    drInsurerIsLinkedToCompany:
      "This insurer's record is linked to a registered insurance company, so the company's own details are answered by that company and are not edited here. Your office's relationship terms are still editable; to take the details back, unlink the record first.",
    drInsurerNameFromCatalogue:
      "This insurer's name comes from the shared catalogue and is not changed here. Only a company your office registered itself can be renamed.",
    drInsurerNotOnShortlist:
      "This insurer is not on this request's shortlist, so its quote is not captured. Add it to the shortlist first.",
    drInviteTargetNotCompany:
      'This route invites the first administrator of an insurance company, and the organization chosen is of another type. Pick an insurance company, or invite an office administrator from that screen.',
    drInviteTargetNotOffice:
      'This route invites the first administrator of a brokerage office, and the organization chosen is of another type. Pick an office, or invite an insurance company administrator from that screen.',
    drInvoiceAlreadyCollected:
      'This amount is collected in full. An overpayment is a difference recorded as a reconciliation exception, not another receipt.',
    drInvoiceDueDateInPast:
      'The due date is in the past, and an invoice is due today or later. Pick a later date.',
    drInvoiceDueDateNotADay:
      'The due date is not a day that exists. Pick it from the date control.',
    drInvoiceDueDateTooFar:
      'The due date is more than {الأعلى} days ahead. Check the date.',
    drInvoiceFeesAbovePremium:
      'The fees amount is larger than the premium. Check the figure.',
    drInvoiceFeesNegative:
      'The fees amount cannot be negative. Enter zero if this invoice carries none.',
    drInvoiceFilterPolicyOrCustomer:
      'Filter invoices by policy or by customer, not by both — they are two different questions. Clear one of the two filters.',
    drInvoiceNoCommissionRate:
      'There is no commission rate for this policy. Record a commission agreement on the rate table, or record the rate on the quotation.',
    drInvoiceNoPolicyToRemit:
      'This invoice is not tied to a policy, so there is no insurer to remit to. Read the invoice.',
    drInvoicePlacedRateOutOfRange:
      'The commission rate recorded on the placement is outside the permitted range, so the invoice cannot be composed. Correct it on the quotation or on the agreement.',
    drInvoicePolicyNoPremium:
      'No issued premium is recorded on this policy, and the invoice is built on the premium. Record the issuance first.',
    drInvoicePolicyNotFound:
      "This invoice's policy was not found. Ask whoever administers the system in your office.",
    drInvoiceTaxAbovePremium:
      'The tax amount is larger than the premium. Check the figure.',
    drInvoiceTaxNegative:
      'The tax amount cannot be negative. Enter zero if this invoice carries none.',
    drIssuingOfficeUnreadable:
      'The issuing office could not be read, so a certificate naming it cannot be produced. Ask whoever administers the system in your office.',
    drKycDecisionNotFromThisState:
      "A decision is not recorded from this file's status. Read its status on the file.",
    drKycFileAlreadyInProgress:
      "This customer already has a KYC file in progress. Finish it before starting another — it is open on the customer's record.",
    drKycHighRiskNeedsEdd:
      'The screening result is high risk, so it goes through enhanced due diligence before a decision is recorded. Start it from the control on the file.',
    drKycIndividualNeedsIdentifiers:
      "An individual's file is not submitted without the date of birth and nationality: screening resolves a match on the name together with those two, and a file without them is checked on the name alone. Record the missing value on the customer's record first.",
    drKycNoHighRiskResult:
      'There is no high-risk screening result on this file to start enhanced due diligence from. Read the screening result on the file.',
    drKycRejectionNeedsAReason:
      'Rejecting a KYC file needs a written reason. Enter it, then record the rejection.',
    drKycRerunNeedsApproved:
      "Re-screening happens on an approved file. Read the file's status on it.",
    drKycRunScreeningNeedsSubmitted:
      'A first screening run happens while the file is SUBMITTED. An approved file is re-screened from the re-run control.',
    drKycScreeningNotCompleted:
      'Screening on this file has not completed. Run it first, then the decision is recorded.',
    drLastActiveUserAdmin:
      'This is the last active user administrator, and deactivating them would leave the office with nobody able to sign in and grant the access back. Provision a second administrator first.',
    drLastRoleWithUserAdmin:
      'This is the only role whose holders have user administration, and removing it would leave the office with nobody able to grant it back. Give another role that permission, and somebody that role, first.',
    drLastRoleUserAdminDelete:
      'This is the only role that grants user administration, and deleting it would leave the office with nobody able to grant it back. Give another role that permission first.',
    drLastRoleUserAdminRetire:
      'This is the only role that grants user administration, and retiring it would leave the office with nobody able to grant it back. Give another role that permission first.',
    drLastUserAdminGrant:
      'This is the last active grant of user administration, and revoking it would leave the office with nobody able to grant it back. Give a second person that permission first.',
    drLeadQualificationOwnForm:
      'Converting a lead to a prospect captures its qualification profile, so it is done from the qualification control rather than the generic status step.',
    drLegalFigureBandsOutOfOrder:
      "Art. 4/a's capital bands are out of order, so no branch count falls in the second band. Ask whoever administers the system — this is not your mistake.",
    drLegalFigureNoNumber:
      'A legal figure is in force but carries no value. Ask whoever administers the system — this is not your mistake.',
    drLegalFigureNoRowInForce:
      'A legal figure the licence answers rest on has no row in force, and this system does not supply a figure it does not have. Ask whoever administers the system — this is not your mistake.',
    drLegalFigureNotWhole:
      'A legal figure read as a count of days, years or branches carries a value that is not a whole number. Ask whoever administers the system — truncating it would move a statutory threshold without saying so.',
    drLegalHoldAlreadyReleased:
      'This hold has already been released, so it needs no further review. Read its state on the holds list.',
    drLegalValueTwoOwners:
      'This legal figure has two rows in force on the same day, one from the platform and one from the office, and one of them should not exist. The read is refused rather than picking a winner — ask whoever administers the system.',
    drLegalValueWindowsOverlap:
      'This legal figure has more than one row in force on the same day for one owner, and their effective windows overlap. Ask whoever administers the system — the figure is not read while two windows are open.',
    drLicenceFilingProofNeedsBoth:
      'A filing proof needs both the document and the Central Bank reference number. One without the other is not evidence of a filing.',
    drLicenceNaturalPersonOneType:
      'This office is registered as a sole establishment, which may be licensed for one insurance type only (CBJ Instructions No. 9 of 2026, art. 3/a). The branch being added is of the other type — register the office as corporate, or choose branches within a single type.',
    drLicenceScopeOneLine:
      "Name exactly one branch: either from the shared catalogue or from your office's own lines — not both, not neither.",
    drLineNotOnTheProgram:
      "That branch is not one of this opportunity's insurance programme's lines. Pick from its designed lines, or add it to the programme first.",
    drMailboxDisconnectFailed:
      'The mailbox was not disconnected and nothing changed. Try again, and if it repeats ask whoever administers the system in your office.',
    drMailboxNoRefreshToken:
      'The provider returned no refresh token, usually because consent was previously granted without offline access. Revoke the app at the provider, then reconnect.',
    drMailboxProviderRejectedCode:
      'The mail provider rejected the authorization code. Start the connection again — the code is single-use and short-lived.',
    drMarketingConsentNotGranted:
      'No marketing consent stands for this customer, so a marketing message is not sent. Record the consent first, or send it as a service message rather than marketing.',
    drMarketNeedsFinalProgram:
      'An insurance programme is taken to market once it is finalized. Finalize it first.',
    drMasterFormNeedsSharedLine:
      "This branch is your office's own addition, and an insurer form mapping is read by every office on the platform — so it is mapped only to a shared-catalogue line. Pick one from the list, or ask for this type to be added to it.",
    drMfaCodeInvalid:
      'The code does not match. Open your authenticator app and type the code showing now — it changes every thirty seconds.',
    drNationalIdRevealNeedsPermission:
      'Revealing a national ID or a passport number needs a permission you do not hold. Ask whoever manages permissions in your office.',
    drNaturalPersonTwoTypes:
      'A natural-person broker is licensed for one insurance type (CBJ Instructions No. 9 of 2026, art. 3/a), and the branches chosen span both. Register the office as corporate, or choose branches within a single type.',
    drNotRegisteredInsuranceCompany:
      'That organization is not an insurance company registered on this platform, and only a registered company answers for its own published details.',
    drRegisteredCompanyNotActive:
      'That registered company is not active on the platform right now, so it cannot receive requests through the portal. Keep the record as your own until the company is active again.',
    drClaimRegistrationReplacedBySend:
      "Registering a claim with the company is no longer a step of its own. Record that the claim was sent to the company from the claim's page.",
    drClaimAssessmentNotOfficesWork:
      "Assessing a claim is the insurance company's work, not the office's. The office records the company's decision as it arrived.",
    drClaimSettlementNotOfficesWork:
      'The office neither records nor approves a settlement. Settlements recorded before this change stay readable on the claim, and the amount the company approved is recorded with its decision.',
    drClaimClosedTakesNoChange:
      'The claim is closed, and a closed claim takes no change.',
    drClaimClosureNeedsCustomerTold:
      'The company has decided and the customer has not been told yet. Record telling the customer, then close the claim.',
    drClaimClosureWithoutTellingNeedsReason:
      'Closing a claim without telling the customer needs a written reason of at least ten characters.',
    drClaimDocumentRouteReplaced:
      'A claim’s papers are uploaded from the «papers» tab of the claim record. Papers filed before stay readable.',
    drClaimNoticeChannelNotApproved:
      'WhatsApp is not an approved means of telling a customer. Choose another means.',
    drClaimReopenNotClosed:
      'This claim is not closed, so there is nothing to open again.',
    drBrokerMoveNewOfficeLetter:
      "A letter from the new office is never accepted as the customer's authorization. The customer tells the company himself, with a written authorization he signed.",
    drBrokerMoveAuthorizationFile:
      'Attach the written authorization the customer signed. Without the signed file the arrival is not recorded.',
    drBrokerMoveLetterFile:
      'Attach the appointment letter the customer signed. The letter is stored as it is and is never generated here.',
    drBrokerMoveFileTooLarge:
      'The file is larger than 2 MB, which is the most a stored paper may be.',
    drBrokerMoveFileKind:
      'The paper must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
    drBrokerMoveLineUnknown:
      "One of the chosen lines of insurance is not in this office's list.",
    drBrokerMoveInsurerUnknown:
      "The chosen insurance company is not in this office's list.",
    drBrokerMoveDateInFuture:
      'This date has not come yet. Record what has already happened.',
    drBrokerMoveDatesOrder:
      'The dates are out of order: a step is dated before the step that comes before it.',
    drBrokerMoveAnswerDate:
      "Record the company's answer together with the date it answered.",
    drBrokerMoveHeldEnded:
      'This policy has already ended. Only a policy still in force is recorded as held through another broker.',
    drBrokerMoveArrivalCustomer:
      'The arrival record named belongs to another customer.',
    drCoBrokerageCondition:
      'Each of the four conditions needs its evidence, or a written reason of at least ten characters for why it is missing.',
    drCoBrokerageSplit:
      'The two shares together are more than one hundred percent.',
    drCoBrokeragePaperNotYours:
      'A paper named here was not uploaded for this agreement, or is already on another one.',
    drCoBrokeragePaperFileRequired: 'Choose the file of the paper.',
    drCoBrokerageSecondBroker:
      'One broker registration number is fixed on a policy schedule. A second broker is never added to it; joint work is recorded in this agreement instead.',
    drCoBrokerageChangedSinceOpened:
      'Somebody else changed this agreement after you opened it, so nothing you wrote was saved. Open it again to see the change, then save.',
    drWindDownNotStopped:
      "The office's licence is neither suspended nor cancelled, so there is no contract to arrange for.",
    drWindDownNotOnList:
      'This policy is not among the contracts made before the licence was suspended or cancelled.',
    drWindDownBrokerName:
      'Name the licensed broker who will follow this contract.',
    drAmlFileTooLarge:
      'The file is larger than 2 MB, the most a stored paper may be. Choose a smaller file.',
    drAmlFileNotPdfOrImage:
      'The paper must be a PDF or an image. The file is read by its content, not by its name.',
    drAmlDateInFuture:
      'This date has not come yet. Record what has already happened.',
    drAmlOfficerUserUnknown:
      'The chosen person is not an active user of your office. Choose somebody else.',
    drAmlOfficerAlreadyInPost:
      'This person already holds this post. To record a later fact about the appointment, use “Complete the details”.',
    drAmlOfficerAndDeputySame:
      'The notification officer and the deputy are two different people. Choose somebody else for this post.',
    drAmlOfficerStartBeforeCurrent:
      'The start date is before the start date of the person who holds this post today. Choose a date that is not earlier.',
    drAmlOfficerChanged:
      'Somebody else changed this appointment after you opened it, so nothing of yours was saved. Close the panel and open it again to see the change.',
    drAmlOfficerAlreadyEnded:
      'This appointment has already ended, and its end date is not changed after it is recorded.',
    drAmlOfficerEndBeforeStart:
      'The end date is before the date this appointment started.',
    drAmlOfficerEndFactsNeedEnd:
      'This person still holds the post. The end-of-service details are recorded after the appointment’s end date is.',
    drAmlAssessmentFileRequired:
      'Attach the report’s file. A risk assessment report is not recorded without its file.',
    drAmlAssessmentPeriodOrder:
      'The period ends before it starts. Correct the two dates.',
    drAmlAssessmentSubmittedEarly:
      'The submission date is before the date the report was approved.',
    drAmlAssessmentAlreadySubmitted:
      'A submission date is already recorded for this report. Refresh the page to see it.',
    drSuspicionNeedsDescription:
      'Write what you saw, in at least ten characters.',
    drSuspicionCustomerUnknown:
      'The chosen customer was not found. Choose again, or write the name in the next box.',
    drSuspicionFiledNeedsReason:
      'A decision to file needs a written reason of at least ten characters.',
    drSuspicionAlreadyDecided:
      'A decision is already recorded for this report. Close the panel and open the report again to read it.',
    drSuspicionNotDecidedToNotify:
      'The notice to the Unit is recorded on a report decided to be notified. Record the decision first.',
    drSuspicionNoticeNeedsHow: 'Write how the Unit was notified and by whom.',
    drSuspicionNoticeInFuture:
      'This time has not come yet. Record when the Unit was actually notified.',
    drSuspicionNoticeAlreadyRecorded:
      'The notice to the Unit is already recorded for this report. Close the panel and open the report again to read it.',
    drScreeningListAgeNeedsOffice:
      'The list-age limits belong to an office; this session has none.',
    drScreeningNotDoneReasonShort:
      'Write why this customer is not screened, in at least ten characters.',
    drScreeningCoverageNoFile:
      'This customer has no KYC file yet. Open the file first; the screening is recorded on it.',
    drNationalListFileRequired: 'Choose the file of the list.',
    drNationalListFileTooLarge:
      'The file is larger than 2 MB, which is the most a list file may be.',
    drNationalListFileNotReadable:
      'The file is not a text table. Save the list as CSV (UTF-8) and choose it again.',
    drNationalListFileNoNames:
      'No name could be read from the file. The first column, or a column headed «الاسم», must hold the names.',
    drNationalListIssueDateFuture:
      'The date the list was issued cannot be after today.',
    drNationalListNotAwaiting:
      'This import is not waiting to be published: it was already published, replaced or discarded.',
    drPepYesNeedsWhoAndWhere:
      'A «yes» says who holds or held the position, where, and whether it is held now or was held before.',
    drPepDateInFuture: 'The day the customer answered cannot be after today.',
    drRiskReviewBeyondTwoYears:
      'The next review cannot be more than two years from today.',
    drRiskReviewNextInPast: 'The next review must be on a day after today.',
    drRiskReviewNoRating:
      'This file has no risk rating yet. The first rating is set when the customer is screened.',
    drClaimReopenNeedsReason:
      'Opening a closed claim again needs a written reason of at least ten characters.',
    drClaimClosureNeedsReason:
      'Closing a claim before the company has decided needs a written reason of at least ten characters.',
    drClaimAlreadySentToCompany: 'This claim was already sent to the company.',
    drClaimDateInFuture:
      'The date is after today. Record what has already happened.',
    drClaimDateBeforePreviousStep:
      'The date is before the step that came before it. Correct the date.',
    drClaimPapersAskedNeedsWhat: 'Write which papers the company asked for.',
    drClaimNotWithCompany:
      'The claim is not with the company now, so neither a request for papers nor their completion can be recorded on it.',
    drClaimPaperNeedsTitle: 'Name the paper.',
    drClaimPaperFileTooLarge:
      'The file is larger than 2 MB, the most a stored claim paper may be.',
    drClaimPaperNotPdfOrImage:
      'A claim paper is a PDF or an image (PNG or JPEG). The file is read by its content, not its name.',
    drClaimMedicalPaperNeedsItsCode:
      'A medical paper is opened only by whoever holds the permission for it.',
    drInsurerNeedsCatalogueOrBothNames:
      'Choose the company from the shared list, or type its name in Arabic and in English. Not both ways at once.',
    drRetentionPeriodBelowLegalMinimum:
      'This period is shorter than the legal minimum for this category. Enter one equal to it or longer.',
    drDsrBlockedRecordsStopErasure:
      'This person has blocked records whose legal retention has not ended, so they are not erased now even at their request. Use partial fulfilment and say what was not erased.',
    drCommunicationChannelIsNotHis:
      'The channel you chose is not the one recorded in the customer’s file. Leave the box on the recorded preference, or change the file first.',
    drCommunicationChannelMissing:
      'The customer’s file records no preferred channel that can be used. Choose the channel from the list.',
    drCommunicationLanguageIsNotHis:
      'The language of the message is not the one recorded in the customer’s file. Write it in that language, or change the file first.',
    drRecommendationNeedsApprovalFirst:
      'The recommendation is neither sent nor printed before a senior officer approves it, because the recommended premium is above the target. Ask for the approval first.',
    drRecommendationNeedsDisclosureFirst:
      'The recommendation is neither sent nor printed before the conflict of interest is disclosed. Whoever has the conflict records it.',
    drClaimLossBeforeCover:
      'The date of loss is before the cover of this policy began. Check the date, or choose the policy that was in force then.',
    drClaimLossAfterCover:
      'The date of loss is after the cover of this policy ended. Check the date, or choose the policy that was in force then.',
    drClaimLossOutsideCover:
      'No cover of this policy was in force on the date of loss. Check the date, and that the policy is issued.',
    drClaimNotSentYet:
      'The claim has not been sent to the company yet, so the company has decided nothing on it. Record that it was sent first.',
    drClaimDecisionNeedsKind:
      'Choose what the company decided: approved, partly approved or refused.',
    drClaimDecisionNeedsDate: "Enter the date of the company's decision.",
    drClaimDecisionNeedsAmount:
      'Enter the amount the company approved, greater than zero.',
    drClaimRefusalHasNoAmount:
      'A refused claim has no approved amount. Leave the amount empty.',
    drClaimDecisionNeedsCompanyReason:
      "A refusal or a partial approval is recorded with the company's own reason, at least ten characters.",
    drClaimDecisionCorrectionNeedsReason:
      'A decision is already recorded on this claim. Recording another corrects it and needs a written reason of at least ten characters; the first decision stays.',
    drClaimDecisionAlreadyCorrected:
      'This decision was corrected a moment ago. Open the claim again and correct the decision it shows.',
    drClaimCustomerToldNeedsDecision:
      "Telling the customer is recorded only after the company's decision is on record as it arrived, and not twice for the same decision.",
    drClaimNoticeNeedsTime:
      'Enter when the customer was told, by date and time.',
    drClaimNoticeNeedsChannel: 'Choose how the customer was told.',
    drClaimNoticeNeedsWhatWasTold:
      'Write what the customer was told, at least ten characters.',
    drClaimReassignNeedsEmployee: 'Choose the employee the claim passes to.',
    drClaimReassignNeedsReason:
      'Write why the claim passes to another employee, at least ten characters.',
    drClaimReassignEmployeeNotActive:
      'The employee chosen is not an active user of your office.',
    drClaimAlreadyWithThatEmployee:
      'This employee is already responsible for the claim. Choose another.',
    drClaimHandoverNeedsFrom: 'Choose the employee whose open claims pass on.',
    drClaimAdjusterNeedsName: "Enter the loss adjuster's name.",
    drClaimRequiredPaperNeedsLine:
      'Choose the line of insurance the paper is required for.',
    drClaimRequiredPaperDuplicate:
      'This paper is already on the list for this line.',
    drLegalValueCodeIsReferenceOnly:
      'This figure is a reference the system provider writes from its source; an office does not declare it.',
    drNotTheAssignedReviewer:
      "This item is assigned to another reviewer, so you do not review it. Read the reviewer's name on the item.",
    drOffboardingChecklistIncomplete:
      'Every item on the offboarding checklist is recorded before it is completed: system access, physical access, device return, and knowledge transfer. The missing ones are marked on the list.',
    drOfficeAdminGrantsUnknown:
      "The office administrator's grant set names codes the catalogue does not contain, so the office was not registered — an administrator short of a capability is a defect nobody finds until somebody needs it. Check the grant set.",
    drOfficeFormLineMissing:
      "The insurance line chosen does not exist. Pick from the list of lines — your office's own additions are listed there too and are valid for your own form mappings.",
    drOfficeInviteIsOperators:
      "Inviting an office's first administrator is the platform operator's work alone — the act creates an account inside another office, which is why holding the permission is not enough on its own.",
    drOfficeLinesNotInCatalogue:
      "Some of the licensed lines are not in the shared catalogue, and a licence scope is chosen from the standard ones. Pick from the list — an office's own additional lines are recorded after registration.",
    drPasswordDoesNotMeetPolicy:
      'The password does not meet the rules. They are listed under the box, and each is ticked as you type.',
    drPasswordResetLinkInvalid:
      'The reset link is no longer valid — it has expired or has already been used. Ask for a new one from "Forgot password".',
    drPeriodEndBeforeStart:
      "The period's end falls before its start. Check both dates.",
    drPeriodFieldsGoTogether:
      "The period's label, start and end are entered all together or not at all, in which case the default period is read. Complete the missing one, or clear all three.",
    drPermissionIsNotHeld:
      'This act needs a permission you do not hold. Ask whoever manages permissions in your office.',
    drPersonNoCbjApproval:
      'This person holds no CBJ approval, so there is nothing for a branch to belong to. Record the approval first.',
    drPersonOrExistingEmployee:
      'Either create the person here or link an existing employee record — one of the two, not both.',
    drPersonRecordNeedsPermission:
      'Creating a person record needs the employee-create permission as well as user administration. Your role can issue a login for somebody who already has an employee record but not create the record itself — pick an existing employee, or ask whoever manages permissions.',
    drPlatformCodeNotGrantable:
      'Some of the codes chosen have an effect that reaches across offices, so they are granted only to a role of the platform operator. Your office cannot grant them to itself, and no permission changes that — it is a property of the code, not of your role.',
    drPolicyCheckNeedsIssued:
      'A policy is checked once it is issued, or re-checked if a discrepancy was recorded on it. Read its status on it.',
    drPolicyExpiryBeforeInception:
      "The policy's expiry date falls before its inception date. Check both dates.",
    drPolicyFilterOppOrCustomer:
      'Filter policies by opportunity or by customer, not by both. Clear one of the two filters.',
    drPolicyHasNoDelivery:
      'No delivery is recorded on this policy, so there is nothing to acknowledge. Record the delivery first.',
    drPolicyNoPlacingOfficer:
      'No placing officer is recorded on this policy, so maker/checker on its check cannot be enforced. Ask whoever administers the system in your office.',
    drPolicyNoScheduleToCheck:
      'This policy carries no issued coverage schedule to check against. Record the issuance first.',
    drPolicyIssuanceNeedsPlacement:
      "Issuance is recorded once, after the placement is confirmed with the insurer. Read the policy's status on it.",
    drPolicyNeedsAcceptDecision:
      'There is no client ACCEPT decision on this opportunity, and a policy is created once the customer accepts the recommendation. Record the decision first.',
    drPolicyNeedsSentRecommendation:
      'This opportunity carries an accept decision but no sent recommendation to place. Send the recommendation first.',
    drPolicyPremiumNegative:
      'The issued premium cannot be negative. Enter it as the insurer issued it.',
    drPrivacyNoticeAlreadyReviewed:
      'This notice has already been legally reviewed. Read the review on it.',
    drProgramHasNoLines:
      'This programme carries no lines. Re-assemble it before finalizing.',
    drProgramNoSourceAssessment:
      'No source needs assessment is recorded for this programme, so it cannot be re-assembled. Assemble a new one from the assessment.',
    drProgramNeedsApprovedAssessment:
      'An insurance programme is assembled from an approved needs assessment. Approve the assessment first.',
    drProgramReassembleNeedsDraft:
      'Only a draft programme is re-assembled. Reopen the programme first.',
    drProspectNeedsQualifiedLead:
      "Only a qualified lead is converted to a prospect. Read the lead's status on it.",
    drProviderDashboardOperators:
      "The platform dashboard reads every brokerage office, so it is the platform operator's alone. It is not empty, and no permission grant opens it — the code cannot be granted to an office at all.",
    drQuotationBiPeriodOutOfRange:
      'The business-interruption period is a whole number of months between {الأدنى} and {الأعلى}. Enter one inside the range.',
    drQuotationCommissionOutOfRange:
      'The commission rate on the quote is outside the permitted range; the maximum is {الأعلى}%. Enter it as the insurer quoted it.',
    drQuotationFigureNegative:
      'This figure cannot be negative. Enter zero if the quote does not carry it.',
    drQuotationFilterExactlyOne:
      'Filter quotations by request, by opportunity, or by customer — exactly one of the three. Clear the extra ones.',
    drQuotationSupersededVersion:
      'That quotation is a superseded version. Recommend the current version of its chain.',
    drQuotationNotCurrentVersion:
      'That quotation is not a current-version quote on this opportunity. Pick the current version.',
    drQuotationNotOnOpportunity:
      "That quotation is not one of this opportunity's quotes. Pick from its own.",
    drQuotationPremiumNotPositive:
      'The premium has to be greater than zero — a quotation with no premium is not a quote. Enter it as the insurer quoted it.',
    drQuotationVersionSuperseded:
      'This version of the quote has been superseded by a newer one. Revise the current version of its chain.',
    drQuotaOwnerOrBranch:
      'A target belongs to an employee or to a branch — exactly one of the two. Choose one.',
    drRatingNeedsAsOfDate:
      'A financial strength rating carries the date it was as at. Enter the date beside the rating, or clear the rating — a rating with no date is a claim rather than a record of the care taken in choosing this insurer.',
    drRationaleFactorsMissing:
      'The rationale addresses each of its factors, not price alone. Write a note for each one on the form.',
    drRationaleFactorsUnknown:
      'The rationale factors name factors that are not its own. Reload the page and enter them from the form.',
    drRationaleFactorReasonMissing:
      "Choose this factor's reason from its list — the recommendation addresses it, not price alone.",
    drRationaleFactorReasonUnknown:
      "That reason is not one of this factor's. Each factor has its own list — choose from «{العامل}»'s.",
    drRationaleTooShort:
      "The recommendation's rationale has to be at least {الأدنى} characters. Say why this insurer and this quote.",
    drRecommendationBelowThreshold:
      "This recommendation is below the opportunity's target premium threshold, so it needs no senior-officer approval. Send it.",
    drRecommendationNeedsComparison:
      'A recommendation is drafted once the comparison on the opportunity is built. Build the comparison first.',
    drRecommendationNoConflictFlag:
      'No conflict of interest was flagged on this recommendation, so no disclosure is required of it.',
    drReconcileNeedsCollected:
      'Reconciliation follows a recorded collection. Record the collection first.',
    drReconExceptionResolved:
      'This reconciliation exception is already resolved. Nothing is recorded a second time.',
    drReconNeedsResumeState:
      'Reopening this invoice needs you to say which state it returns to. Choose it from the list.',
    drRecordsAreNotBlocked:
      'These records are not in the blocked phase, so retrieving them on a judicial or audit basis would record a compulsion that did not apply. The register is append-only and a row cannot be taken back out — read them through their own screen instead.',
    drRecordIsDiscarded:
      'This record was discarded as raised in error, so it is not worked on. The discard reason is written on it.',
    drRecordNotThisCustomers:
      "The record chosen does not belong to this customer. Pick from this customer's own records.",
    drRefundNeedsAppliedEndorsement:
      "A refund is disbursed once the endorsement's premium adjustment is applied to the policy. Apply the endorsement first.",
    drRefundNeedsApproval:
      'This refund is at or above the approval threshold and has not been approved. A second person approves it — never whoever raised it.',
    drRegisterOrgIsOperators:
      "Registering an organization on this platform is the platform operator's work alone, and it is not something an office can be granted: it creates a separate tenant, which is an effect no brokerage office may have on another.",
    drCalendarOwnerRequired:
      "Say whose working days this deadline counts on: your office's, the other party's (the insurance company's), or every calendar day.",
    drWorkingWeekNoWorkingDay:
      'Leave at least one working day in the week. A week that is entirely rest means business-day deadlines never run out.',
    drWorkingWeekEffectiveInPast:
      'A new week takes effect from today onwards. A past date would change deadlines that were already counted and reported.',
    drDurationStatedByArticle:
      'This duration is stated by a legal article ({article}), so it is read-only. What your office sets and changes are the internal standards.',
    drHolidayEndsBeforeStart:
      'The last day of the holiday is before its first. Correct the two dates, or leave the end empty for a single day.',
    drHolidayAlreadyOfficial:
      'That day is already an official holiday for every office, and it is not counted twice. Your own calendar is for moving occasions and your own closures.',
    drHolidayNotFound: 'That holiday is not on your office calendar.',
    drHolidayAlreadyEnded:
      'That holiday has already been ended, and deadlines counted before it ended keep the dates they were given.',
    drHolidayNameMustBeArabic:
      'Write the occasion in Arabic. This name is shown beside every deadline that was extended by it, so it is read by whoever asks about the date.',
    drRegulatorySlaNeedsInstrument:
      'A regulatory deadline names the instrument that requires it. Enter the instrument, or classify it as internal policy, contractual or operational — an internal target is never recorded as a legal requirement.',
    drRegulatorySlaNeedsPermission:
      'Marking a deadline as regulatory needs a permission you do not hold. Ask whoever manages permissions in your office, or classify it as internal policy.',
    drRemarketingNeedsTrigger:
      "Tick at least one trigger: the risk changed since the last renewal, or the insurer's terms worsened.",
    drRemittanceNeedsCollection:
      'No collection is recorded here yet. Collect and reconcile it before remitting.',
    drRemittanceNeedsReconcile:
      'A remittance follows reconciliation. Reconcile what was collected first.',
    drRenameIsEmpty:
      'Rename with an Arabic name, an English name, or both. Saving with neither reports success and changes nothing.',
    drRenewalCaseIsClosed:
      'This renewal has ended, so nothing more is recorded on it. Read its outcome on its page.',
    drRetentionCaseCannotClose:
      "This retention case's status does not allow closing it. Read its status on the case.",
    drRetentionItemAlreadyConfirmed:
      'Legal counsel has already confirmed this item. Nothing is recorded a second time.',
    drRetentionItemConfirmed:
      'Legal counsel has confirmed this item, so it is no longer editable. Add a new item instead of editing it.',
    drRetentionPeriodNotConfirmed:
      "Legal counsel has not confirmed this category's retention period, so its records are not nominated for disposal. Confirm the period first — it is a draft until then, and destruction against a draft cannot be undone.",
    drRetiredUnitNoRename:
      'This unit is retired, and renaming it would change a label existing records point at. Bring it back first if it is returning to use.',
    drRevealNeedsJustification:
      'Revealing this field needs a written justification of at least {الأدنى} characters. It is kept permanently and is what answers "why did somebody need to read it".',
    drRfqParentOppClosed:
      "The parent opportunity's status no longer allows changing its quote requests. Read its status on it.",
    drRoleAlreadyDeleted:
      'This role is already deleted. Nothing is recorded a second time.',
    drRoleBranchesNeedType:
      'A role with no insurance type is unrestricted, so a branch list on it would describe a narrowing nothing enforces. Give the role an insurance type, or clear its branches.',
    drRoleBranchOutsideType:
      "A branch chosen is of an insurance type other than this role's, and a scope like that contradicts itself. Choose branches within the role's own type.",
    drRoleDefinedByPlatform:
      "This role is defined by the platform and is not changed here. Create your office's own role instead.",
    drRoleScopeExcludesLine:
      "Your role's scope does not cover this insurance branch, so you cannot work in it. Ask whoever manages permissions in your office.",
    drScreeningAssigneeMissing:
      'The chosen employee does not exist. Pick from the employee list.',
    drScreeningAssigneeInactive:
      'That employee is deactivated, so a case is not assigned to them. Pick an active one.',
    drScreeningEscalateToSelf:
      'An escalation goes to somebody else. Pick an employee other than yourself.',
    drScreeningCaseSomebodyElses:
      'This case is assigned to another reviewer. Re-assign it to yourself before starting work, so the queue keeps saying who is actually on it.',
    drScreeningCaseTransitionRefused:
      "This case's current status does not allow that step. Refresh the page and read its status; the available steps are shown on it.",
    drScreeningDecisionNeedsPickup:
      'Assign this case and start the review before recording a decision — a decision on a case nobody picked up is not a review.',
    drScreeningEscalationTarget:
      'The employee chosen for the escalation does not exist or is deactivated. Pick an active one from the list.',
    drScreeningProposalNeedsPickup:
      'Assign this case and start the review before proposing a false positive — a proposal on a case nobody picked up is not a review.',
    drSelfSignupClosed:
      'Creating your own account is closed on this deployment. Ask whoever administers the system in your office to open one for you.',
    drServiceRequestAlreadyInState:
      'This request is already in that state. Nothing is recorded a second time.',
    drServiceRequestAlreadyStarted:
      'Work on this request has already started. Read its status on the request.',
    drServiceRequestNoReassign:
      "This request's status does not allow reassigning it. Read its status on the request.",
    drShortlistedInsurersMissing:
      "Some of the insurers chosen do not exist. Pick from your office's own insurers list.",
    drShortlistIsEmpty: 'Choose at least one insurer for the shortlist.',
    drSlaPolicyNotInForce:
      'No SLA policy is in force for this workflow, so there is no duration to count the deadline from. This system does not substitute a figure from its own code. Ask whoever administers the system in your office.',
    drSlaSourceChangeNeedsPermission:
      "Changing a deadline's source or citation needs a permission you do not hold — asserting that a deadline is legally required is a different decision from changing its duration, and is controlled separately. Ask whoever manages permissions in your office.",
    drStatementBatchTooLarge:
      'A statement batch cannot exceed {الأعلى} lines. Split the statement and upload it in batches.',
    drStatementDuplicateLine:
      'This statement carries two lines for one invoice. Keep one.',
    drSubmissionNotOnRequest:
      "That submission is not one of this request's. Leave the field empty to address the whole panel, or pick an insurer from its shortlist.",
    drSummaryNeedsIssuedPolicy:
      'This policy has not been issued yet, so there is no coverage schedule to summarize. Record the issuance first.',
    drTeamPerformanceIsManagers:
      "A team's performance is read by a branch or department manager, or by executive management. Ask whoever manages permissions in your office.",
    drThresholdLockedAfterSend:
      "The target premium threshold is not changed after the recommendation is sent. Read the opportunity's status on it.",
    drThresholdNegative:
      'The target premium threshold cannot be negative. Enter zero if this opportunity has none.',
    drTransferDestinationAbroad:
      'This record covers transferring data outside Jordan, so the destination country has to be outside it. Pick another country, or record a within-Jordan share on the data-sharing screen.',
    drUnitAlreadyRetired:
      'This unit is already retired. Nothing is recorded a second time.',
    drUnitIsNotRetired:
      'This unit is not retired, so there is nothing to bring back. Read its state on the units list.',
    drUnknownBranch:
      "That branch is not known. Pick one of your office's own branches.",
    drUnknownDepartment:
      "That department is not known. Pick one of your office's own departments.",
    drUnknownEmployee:
      "That employee is not known. Pick one of your office's own employee records.",
    drUnknownHolidayOccasion:
      "That occasion is not one of Jordan's moving public holidays. Pick from the list of occasions.",
    drUnknownPermissionCodes:
      'Some of the permission codes chosen are not known. Reload the roles screen and pick from its matrix.',
    drUnknownRoleId:
      "That role is not known in your office — a role belongs to one office. Pick from your office's own roles.",
    drUnknownRoleIds:
      "Some of the roles chosen are not known in your office — a role belongs to one office, so another office's role reads as unknown here, which is deliberate. Pick from your office's own roles.",
    drVendorNoScheduledReview:
      'This vendor has no annual review currently scheduled. Schedule one first.',
    drVendorNotReadyForShare:
      'This vendor is not ready for a data share, and the reasons are shown on its record. Close them first.',
    drVendorNotTerminatedYet:
      'This vendor has not been terminated yet. Record the termination first.',
    drVendorTerminationNeedsAttestation:
      'Terminating a vendor needs an explicit attestation that our data held by them was returned or destroyed. Tick the attestation, then record the termination.',
    drWatchlistGenerationEmpty:
      'No records are left in this generation — it is past its retention window and cannot be restored. Run a fresh sync.',
    drWatchlistOnlySuperseded:
      "Only a dataset generation that a newer one replaced can be rolled back to. Read the generations' states on the watchlist-sync screen.",
    drWorkflowAlreadyInStatus:
      'This record is already in that status. Refresh the page and read its status.',
    drWorkflowTransitionNotAllowed:
      "This record's current status does not allow that step. Refresh the page and read its status; the available steps are shown on it.",
    drAuditPeriodNeedsBothBounds:
      'An audit period needs both a start and an end. Fill in the missing date.',
    drAuditPeriodEndsBeforeStart:
      'The audit period ends before it starts. Correct one of the two dates.',
    drRecordPaperTooLarge:
      'The file is larger than 2 MB, the most a stored paper may be. Choose a smaller file.',
    drRecordPaperNotPdfOrImage:
      'The paper must be a PDF or an image. The file is read by its content, not by its name.',
    drComplaintComplainantName:
      "You gave the complainant's relation or contact without a name. Name the complainant, or leave all three empty when the customer himself complained.",
    drComplaintLevelNotHigher:
      'The complaint has already reached this level or a higher one. It moves only upward.',
    drComplaintLevelMoveFuture:
      'That day has not come yet. Record what has already happened.',
    drComplaintLevelMoveBefore:
      'The complaint cannot have moved up before the day it was recorded. Correct the date.',
    drComplaintLevelMovePaper:
      'Attach the paper the complaint went up with, or write the reference of the paper kept elsewhere.',
    drComplaintLevelChanged:
      'Somebody else moved this complaint after you opened it. Nothing of yours was saved. Open it again to see where it stands.',
    drServiceRequestSameEmployee:
      'This request is already with that employee. Choose somebody else.',
    drServiceRequestAssigneeInactive:
      'That employee has no active account in this office. Choose somebody who can sign in.',
    drServiceRequestReassignReason:
      'Write why the request is passed on — at least ten characters.',
    drServiceRequestChanged:
      'Somebody else passed this request on after you opened it. Nothing of yours was saved. Open it again to see who has it.',
    drRegulatoryDateInFuture:
      'This date has not come yet. Record what has already happened.',
    drRegulatoryYearOutOfRange: 'Choose a year between 2000 and next year.',
    drTrainingCourseNotOver:
      'A course is recorded once it is over: its hours are counted on its last day.',
    drTrainingCourseDatesOrder: 'The course cannot end before it begins.',
    drTrainingCourseHours:
      'Enter how many hours the course was — more than zero.',
    drTrainingEmployeeUnknown:
      'The chosen person is not on this office’s employee register.',
    drTrainingCourseWithdrawn:
      'This course was already withdrawn. It stays on the register, struck, and is not counted.',
    drRegulatorSubmissionPaper:
      'Attach the file that was sent. A submission is recorded with what was sent.',
    drRegulatorYearEndNotADay:
      'That month does not have that day. Choose the last day of your financial year.',
    drInsurerViolationInsurer:
      'The chosen insurer is not on this office’s list of insurers.',
    drInsurerViolationNoticeDates:
      'A late renewal notice needs two dates: the day the contract ends and the day the notice arrived.',
    drInsurerViolationNoticeNotLate:
      'The notice arrived {days} days before the contract ends, which is within the {min} days the instructions give. It is not a late notice.',
    drInsurerViolationReportedBeforeKnown:
      'The Central Bank cannot have been told before the office came to know of the violation.',
    drInsurerViolationAlreadyReported:
      'The day the Central Bank was told is already recorded for this violation. Nothing was changed.',
    drDailyReportDayNotOver:
      'The report is for a day that has ended. Choose yesterday or an earlier day.',
  },
} as const;
