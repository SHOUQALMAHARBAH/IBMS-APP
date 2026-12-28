// Part F — Bilingual UI, full-app translation (post-item-#8 follow-up).
// Shared strings reused across many screens — generic verbs/labels, common
// loading/empty/error copy shapes. Domain-specific strings live in their own
// file in this directory (leads.ts, customers.ts, ...), merged into one
// `TranslationKey` union by ../translations.ts. Keyed by a semantic name
// (never by the English phrase itself), the same convention the original
// 6-key dictionary established.
export const COMMON = {
  AR: {
    /*
     * ⚠️ OWNER DECISION 60 IS STRUCK (2026-11-03, confirmed 2026-11-10). **DECISION 125 GOVERNS**
     * — `docs/decision-125-no-dash-a-word-per-field-by-its-screen.md` — and these three words are
     * the first three of what it asks for rather than the whole of it. THE DASH DOES NOT APPEAR
     * IN THE SYSTEM AT ALL: every empty value AND every option inside a select carries a word
     * fitted to its own screen, measured module by module. ⛔ The guard survives the strike and
     * is why nothing changes here today: the word is never invented — it is sliced from text
     * already shipping on that same screen, or it is the owner's, and the table (site · word ·
     * where it was sliced from) is shown to her before it ships. Measured on the day of the
     * strike: 163 sites across 67 files, and no shared helper.
     *
     * ---- what decision 60 said, kept because the three words below are still hers ----
     *
     * HER THREE WORDS, AND THERE WERE ONLY THREE.
     *
     * A bare em dash leaves a reader asking *was this forgotten, or does it not apply?* —
     * which is the confusion this pass exists to remove. Her ruling gives a word to exactly
     * three cases and leaves every other em dash alone:
     *
     *   commonNotAssessedYet    the thing has not been DONE yet — an impact assessment never
     *                           performed. The verb is assessment-specific on purpose; a
     *                           record that was never WRITTEN is a different claim.
     *   commonNotApplicable     it does not apply AT ALL — a bank name on a cash channel.
     *   commonNameNotResolved   the value is HELD and does not resolve — an actor id whose
     *                           name is gone. Named for a NAME deliberately, so it cannot be
     *                           reached for by a site that is merely empty.
     *
     * DO NOT ADD A FOURTH, AND DO NOT STRETCH ONE ONTO A SITE IT DOES NOT FIT. Her
     * instruction with the words was that a site which does not fall cleanly into one of the
     * three keeps its em dash and is RECORDED — a count cleared by widening a word is worse
     * than a count that stands. `docs/design-pass-register.md` carries the sites left alone.
     */
    commonNotApplicable: 'لا ينطبق',
    commonNotAssessedYet: 'لم يُقيَّم بعد',
    commonNameNotResolved: 'غير متوفّر',

    commonLoading: 'جارٍ التحميل…',
    commonWorking: 'جارٍ التنفيذ…',
    commonSaving: 'جارٍ الحفظ…',
    /*
     * OWNER DECISION 55 — ONE KEY FOR THREE SCREENS, not three keys: one concept, one
     * word, one place to change it. `/bcp-dr-plans`, `/dsr` and
     * `/regulatory-compliance` all render it.
     *
     * IT NAMES NO DEADLINE, AND THAT IS MEASURED RATHER THAN TERSE: on all three the
     * marker sits BESIDE THE DATE ITSELF, so the column already says which deadline
     * expired. `/incidents` is the exception and keeps the longer form — see below.
     */
    statusOverdue: '(فات موعده)',
    /*
     * THE EXCEPTION, AND THE REASON IS THE LAYOUT. On `/incidents` this marker sits
     * beside the incident's SEVERITY, not beside a date, so a reader who is not told
     * WHICH clock expired cannot work it out from the row. Do not shorten it to
     * `statusOverdue` for symmetry.
     */
    statusContainmentOverdue: '(فات موعد الاحتواء)',
    /* DERIVED: the line above with its brackets dropped — the same run of characters,
       for the summary tile, where a parenthetical would be wrong because the tile is
       not sitting beside anything. No word was written. */
    statusContainmentOverdueTile: 'فات موعد الاحتواء',
    /*
     * THE MOST DANGEROUS OF THE ELEVEN, and the wording carries the danger rather than
     * the mechanism. Measured: the loss ratio exceeded `MAX_LOSS_RATIO` (999.9999) and
     * was CLAMPED to fit `LossRatio.ratio @db.Decimal(7, 4)` — so THE DISPLAYED FIGURE
     * IS THE CEILING, NOT THE RATIO, and the renewal workflow depends on that number.
     * An Arabic reader was reading a clamped ratio as the true one.
     *
     * IT DELIBERATELY DOES NOT NAME THE LIMIT, unlike decision 54's «٢٠٠٠٠», so there
     * is NOTHING TO TIE TO `MAX_LOSS_RATIO` and no assertion is owed. A figure in the
     * string would be a second home for that constant; *the true one is higher* is
     * true at any ceiling.
     *
     * Shared by `/claims-analytics` (twice) and `/dashboards/claims`.
     */
    statusRatioCapped: '(بلغت الحدّ — الحقيقية أكبر)',
    /* `/operational-pi-risk` — professional-indemnity cover has ENDED. Speaks about the
     * COVER, which is why the record marker beside it speaks about the RECORD; see
     * `statusRecordCurrent`. */
    statusCoverLapsed: '(التغطية منتهية)',
    /* `/sla-dashboard` — a DRAFTED duration carries no regulatory source, so it must
     * not be read as one. This repository already keeps sourced and drafted SLA
     * durations apart as a decision; this is that distinction on the screen. */
    statusNoRegulatorySource: '(بلا سند نظاميّ)',
    /* `/audit-trail` — this document version is the one that was REQUESTED, not a final one. */
    statusRequestedVersion: '(النسخة المطلوبة)',
    /*
     * A WORDING TRAP THE OWNER RULED ON, AND IT MUST SURVIVE IN THIS COMMENT.
     *
     * A professional-indemnity record can be the CURRENT one while its cover has
     * LAPSED — that is precisely the state `statusCoverLapsed` exists for. So this is
     * «الحالية» and NOT «سارية»: «الحالية» speaks about the RECORD, «سارية» would
     * speak about the COVER, and «سارية (التغطية منتهية)» is a contradiction on one
     * line.
     *
     * DO NOT 'IMPROVE' THIS TO «سارية» LATER.
     */
    statusRecordCurrent: 'الحالية',
    /* The other half of the same pair — a superseded PI record. */
    statusRecordPast: 'سابقة',
    /* `/regulatory-compliance` — the obligation has been filed. */
    statusSubmitted: 'مُقدَّم',
    /* NOT «قيد الانتظار». The English said `pending`, which reads as *being processed*;
     * measured, `isSubmitted` is false — nothing has been filed at all, which is a
     * different fact and the one a regulator would ask about. */
    statusNotSubmitted: 'لم يُقدَّم',
    commonSave: 'حفظ',
    commonCancel: 'إلغاء',
    commonSearch: 'بحث',
    commonClear: 'مسح',
    entitySearchResultsLabel: 'نتائج البحث',
    commonSearchPlaceholder: 'الاسم، بالعربية أو الإنجليزية',
    commonEdit: 'تعديل',
    commonRename: 'إعادة تسمية',
    commonDelete: 'حذف',
    commonClose: 'إغلاق',
    /*
     * The calendar button beside every date box — walk pattern ن٧.
     *
     * ⚠️ THE WORD IS NOT A NEW ONE. «التقويم» already ships three times over in
     * `compliance-screening.ts` (`slapCalendar`, `slapHolidayCalendar`, `slapCreateCalendar`),
     * so nothing was written here: decision 180 ruling 1 hands the engineer REFUSALS and
     * ERRORS, not labels, and a label that already exists in Arabic for this exact object is
     * used rather than invented. ⟶ It is in `common` because the control is now in every
     * screen that takes a date, and three namespaced copies of one word is how two of them
     * eventually disagree.
     */
    commonCalendar: 'التقويم',
    /*
     * 🔴 THE ORDER A DATE IS TYPED IN — owner decision 199 ruling 2, item 12.
     *
     * ⚠️ WRITTEN BY THE ENGINEER under decision 191 and registered in
     * `docs/arabic-written-by-engineer.md`. ⛔ The three words are the product's own: «يوم»,
     * «شهر» and «سنة» each already ship in this dictionary, and the slash between them is what
     * `formatDate` already prints under decision 156 ruling 1.
     */
    commonDateOrder: 'يوم/شهر/سنة',
    commonBack: 'رجوع',
    commonSubmit: 'إرسال',
    /*
     * 🔴 «السابق», AND ITS VALUE IS COPIED RATHER THAN ITS KEY BORROWED — message 73 row 4.
     *
     * `pagingPrevious` already carries this exact word, and borrowing that key would put one
     * word in two homes (157/2): paging's «previous» is about a PAGE of a list, and this is
     * about a STEP of a wizard. The day either wants a different word, a shared key makes
     * that impossible without renaming the other.
     *
     * ⚠️ `commonNext` above is NOT duplicated for the same reason reversed: it is already
     * the generic word, with callers outside paging.
     */
    commonPrevious: 'السابق',
    commonNext: 'التالي',
    commonYes: 'نعم',
    commonNo: 'لا',
    commonOptional: 'اختياري',
    commonRequired: 'إلزامي',
    commonActions: 'الإجراءات',
    commonStatus: 'الحالة',
    commonTryAgain: 'تعذر تحميل البيانات — حاول مرة أخرى.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3: «والجدول يبقى تحت الرسم لمن يريد الرقم». */
    chartShowNumbers: 'اعرض الأرقام',

    /* ITEM 8 — the sentence a screen shows when SOME of its lists did not arrive, and the
     * names of the lists that recur across screens. One home: thirteen screens say this.
     *
     * 🔴 §3 FINDING 7 — AND HER QUESTION ABOUT IT WAS «WHAT DO YOU MEAN BY IT?»
     *
     * On `/retention-disposal`: *«تعذّر تحميل بعض القوائم، وما ظهر منها صالحٌ للاستخدام. القوائم
     * التي لم تُحمَّل: الحجوزات القانونية · دفعات الإتلاف — بتطلع هاي الرسالة شو قصدك فيها؟»*
     *
     * ⟶ Read against this repository's own rule, she is right and the sentence was wrong: it
     * named WHAT failed and never WHAT TO DO. `check:load-error-way-forward`'s whole subject is
     * that *«an error message that does not say what to fix is a dead end»*, and its own printed
     * instruction gives the house form — the sentence plus a way forward, «— حاول مرة أخرى.»,
     * which **114 keys already carry**. ⚠️ That gate never caught this one because it reads the
     * `*LoadError` family and this key is named for what it IS rather than for its class, so it
     * sat outside a population written to find exactly this.
     *
     * ⛔ THE CLAUSE IS COPIED FROM A SIBLING, NOT COMPOSED. Decision 180 ruling 1 says to USE a
     * sentence that already fits rather than write a second one, and `commonTryAgain` three
     * lines above carries this exact wording.
     *
     * ⚠️ And the «what you can see is usable» half STAYS. It is the one thing that stops a
     * reader abandoning a screen that is working — which is what she describes doing on the
     * retention screen — and it is the distinction a bare load error cannot make.
     */
    commonListsMissing:
      'تعذّر تحميل بعض القوائم، وما ظهر منها صالحٌ للاستخدام. حدّث الصفحة لإعادة المحاولة. القوائم التي لم تُحمَّل:',
    commonListDepartments: 'قائمة الأقسام',
    commonListBranches: 'قائمة فروع المكتب',
    commonListRoles: 'قائمة الأدوار',

    /*
     * ---- THE DESIGN-SYSTEM BATCH'S OWN WORDS (message 65 §2-§5) --------------------------
     *
     * EVERY ONE OF THESE IS EITHER HERS, SLICED, OR ENGINEER-WRITTEN AND REGISTERED. Owner
     * decision 180 ruling 1 lets the engineer write a small label; ruling 4 requires every one he
     * writes to be in `docs/arabic-written-by-engineer.md`. The provenance is on each line.
     */

    /* ---- HERS, SLICED FROM A DECISION PAPER ---- */
    // «شغلي اليوم» and «ابدأ جديد» are decision 182's own ruling 1, in her table.
    commonMyWorkToday: 'شغلي اليوم',
    commonStartNew: 'ابدأ جديد',
    // «الخطوة التالية» is decision 182 ruling 5.
    commonNextStep: 'الخطوة التالية',
    // «الموظف المسؤول» is decision 183 ruling 4 — her own word, from the picture she approved.
    commonResponsibleEmployee: 'الموظف المسؤول',

    /* ──────────────────────────────────────────────────────────────────────────────────────────
     * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
     *
     * ⛔ THE ACTION'S OWN NAME IS HERS. Message 66 §7 names the action «نقل العميل» in her own
     * text, and decision 187 ruling 1 names the permission «نقل العميل لموظف آخر». The BUTTON
     * takes the short one, because a button on a customer's own file does not have to say which
     * kind of record it is on.
     *
     * ✍️ THE OTHER FOUR ARE ENGINEER-WRITTEN (decision 180 ruling 1), each recorded in
     * `docs/arabic-written-by-engineer.md`. ⚠️ Two are DISABLED-BUTTON REASONS, which that ruling
     * covers as error sentences: each names the one thing missing, because a single «أكمل
     * الحقول» would make the reader guess which of two.
     * ────────────────────────────────────────────────────────────────────────────────────────── */
    commonTransferOwnerAction: 'نقل العميل',
    /* The panel's own confirm. ⛔ NOT «نقل العميل» again — two buttons carrying one phrase on one
     * screen is the duplication decision 153 ruling 1 removed, and a confirm that repeats the
     * opener says nothing about what pressing it does now. */
    commonTransferOwnerConfirm: 'انقل السجل',
    commonTransferToEmployeeLabel: 'الموظف الجديد',
    commonTransferNoEmployees: 'لا يوجد موظف آخر في هذا المكتب.',
    commonTransferNeedsEmployee: 'اختر الموظف الجديد من القائمة.',
    commonTransferNeedsReason: 'اكتب سبب النقل، عشرة أحرف على الأقل.',
    commonTransferFailed: 'تعذّر نقل السجل — حاول مرة أخرى.',
    /* ⚠️ The record has an owner by construction (the api refuses a transfer on one that does
     * not), so this renders only while the SCREEN has not resolved the name — never as a claim
     * that nobody is responsible. */
    commonTransferOwnerUnknown: 'غير معروف',
    /* «السبب» — SLICED from `discardReasonLabel` byte-identically. ⛔ Not that key reused: one key
     * serving two screens is one key that cannot move (decision 169 ruling 1), and that one is
     * named for a withdrawal. */
    commonTransferReasonLabel: 'السبب',
    /* ✍️ ENGINEER-WRITTEN (decision 180 ruling 1). ⚠️ «سجلّ التنقّلات» is HER phrase (message 66
     * §3) and it is about STAGES there; this one is about the responsible employee, so it is a
     * different heading rather than that key reused on a different fact. */
    commonTransferHistoryHeading: 'سجلّ نقل المسؤولية',
    /* '—' where a name could not be resolved. ⛔ SLICED from `insDetailEmptyField`, which is the
     * character this product already uses for an absent field value. */
    commonEmptyField: '—',

    /* ---- HERS, SLICED FROM A SHIPPING STRING ---- */
    // «هذا الشهر» ← `kpiCommissionThisMonth` «عمولة هذا الشهر (دينار أردني)».
    commonThisMonth: 'هذا الشهر',
    // «مخصّص» ← `slapCustom`, entire.
    commonCustomPeriod: 'مخصّص',
    // «من تاريخ» / «إلى تاريخ» ← `atFromLabel` / `atToLabel`, entire.
    commonPeriodFrom: 'من تاريخ',
    commonPeriodTo: 'إلى تاريخ',
    // «حد المتابعة» ← `rfqNewThresholdLabel` «حد المتابعة (أيام عمل)», first segment.
    commonFollowUpLimit: 'حد المتابعة',

    /* ---- ENGINEER-WRITTEN (decision 180 ruling 1), each in the register ---- */
    // The period picker's middle option. «هذا الشهر» is hers and this is its pair; there is no
    // shipping string for it anywhere, measured.
    commonLastMonth: 'الشهر الماضي',
    // A filtered list that matched nothing. ⚠️ NOT `smNoRecords` «لا توجد سجلات.»: that says the
    // records do not exist, and here they do — the search is hiding them.
    commonNoMatches: 'لا شيء يطابق ما كتبت.',
    // The confirm dialog. The heading names the act; this is the line under it.
    commonConfirmHeading: 'تأكيد',
    commonIrreversible: 'لا يمكن التراجع عن هذا الإجراء.',
    // The three stage states, announced to a screen reader beside each node.
    commonStageDone: 'تمّت',
    commonStageCurrent: 'الحالية',
    commonStageTodo: 'لم تبدأ',
    /* MESSAGE 75 ROW 4 — owner decision 204 ruling 4. ⛔ «أُضيف مباشرة» is HER wording, in the
       box; `commonStageSkipped` is the state a screen reader hears, which a grey box cannot say. */
    commonStageSkipped: 'لم تحدث ولا تحدث',
    journeyAddedDirectly: 'أُضيف مباشرة',
    // The delta chip's direction, announced beside the arrow.
    commonRose: 'ارتفع',
    commonFell: 'انخفض',
    // The session-expiry warning. ⚠️ `errSessionExpired` «انتهت جلستك. ادخل مرة أخرى.» is for
    // AFTER it ended; these are for before, which is a different thing to say.
    commonSessionEndingHeading: 'جلستك قاربت على الانتهاء',
    commonSessionEndingBody: 'ستنتهي جلستك بعد {minutes} دقيقة. اضغط «ابقَ في النظام» لمتابعة عملك.',
    commonSessionEndingHard: 'ستنتهي جلستك بعد {minutes} دقيقة وتحتاج الدخول مرة أخرى. احفظ ما تعمل عليه الآن.',
    commonStaySignedIn: 'ابقَ في النظام',
    // THE REFUSAL SENTENCE — the one place all 91 permission refusals are worded.
    // `{act}` is the screen's own act, in the language of the WORK rather than of the permission. The
    // grantor is named BY FUNCTION, never by role name: an office defines its own role names, so
    // «مسؤول المكتب» would be a sentence that can be false in any given office. The code goes in the
    // parenthetical, never in the sentence. See lib/i18n/permission-refusal.ts.
    permissionRefusal:
      'ليست لديك صلاحية {act} — اطلبها ممن يدير الصلاحيات في مكتبك. ({name})',
    // أي واحدة — a ROUTE guard, which ORs its codes (`required.some`).
    permissionRefusalAnyOf:
      'ليست لديك صلاحية {act}، وتكفي أي واحدة من هذه الصلاحيات — اطلبها ممن يدير الصلاحيات في مكتبك. ({name})',
    // كلها — a SCREEN that loads several endpoints together and closes if any one of them refuses.
    permissionRefusalAllOf:
      'ليست لديك صلاحية {act}، وهي تحتاج إلى هذه الصلاحيات كلها — اطلبها ممن يدير الصلاحيات في مكتبك. ({name})',
    // THE SECOND SHAPE — a reader who is partially enabled rather than refused. Keeps the half that says
    // what still works, and adds the grantor the eight originals all lacked.
    reducedCapability:
      'يمكنك {can}، لكن لا يمكنك {cannot} — اطلب ذلك ممن يدير الصلاحيات في مكتبك. ({name})',
    // An action that FAILED where a missing grant is the likely cause, not a certainty.
    permissionMayBeMissing:
      'تعذّر {act} — قد لا تكون لديك الصلاحية اللازمة. اطلبها ممن يدير الصلاحيات في مكتبك. ({name})',
    // Rendered by app/(app)/layout.tsx above EVERY authenticated screen while no authenticator is
    // paired. Without it the first sign-in lands on a home page whose every link answers 403, and
    // nothing on screen connects that to enrolment.
    mfaBannerTitle: 'خطوة واحدة قبل أن يعمل النظام: اربط تطبيق المصادقة',
    mfaBannerBody:
      'معظم الشاشات سترفض العمل حتى تربط تطبيق مصادقة بحسابك. هذه ليست مشكلة في صلاحياتك.',
    mfaBannerCta: 'اذهب إلى الأمان لإتمام الربط',
    pagingAria: 'تصفّح الصفحات',
    pagingRange: 'عرض {from}–{to} من {total}',
    pagingPrevious: 'السابق',
    pagingNext: 'التالي',
    customerPickerSearchLabel: 'ابحث عن عميل',
    customerPickerSearchPlaceholder: 'الاسم، بالعربية أو الإنجليزية',
    entitySearchCustomerPlaceholder: 'رقم العميل، أو ثلاثة أحرف على الأقل من الاسم أو من رقم السجل التجاري',
    customerPickerNonePlaceholder: '— اختر عميلاً —',
    customerPickerNoMatches: 'لا يوجد عميل مطابق لما أدخلته.',
    customerPickerSearchError: 'تعذّر تنفيذ بحث العملاء. حاول مرة أخرى.',
    entitySearchActorLabel: 'ابحث عن شخص',
    entitySearchActorPlaceholder: 'اسم الشخص الذي نفّذ الإجراء',
    entitySearchActorNone: '— كل الأشخاص —',
    entitySearchActorNoMatches: 'لا يوجد شخص بهذا الاسم في سجل التدقيق.',
    entitySearchActorError: 'تعذّر تنفيذ البحث عن الأشخاص. حاول مرة أخرى.',
    // THE FOUR PICKERS added 2026-10-02 — insurer, policy, user, branch. Each placeholder names what a
    // person actually HAS in front of them, which is the whole defect being fixed: the screens asked for
    // a uuid, which is in nobody's hand.
    entitySearchEmployeeLabel: 'ابحث عن موظف',
    entitySearchEmployeePlaceholder: 'اسم الموظف — حرفان على الأقل',
    entitySearchEmployeeNoMatches: 'لا يوجد موظف بهذا الاسم.',
    entitySearchEmployeeError: 'تعذّر تنفيذ البحث عن الموظفين. حاول مرة أخرى.',
    // A FORMER employee of the same name is exactly the case a picker has to disambiguate.
    entitySearchEmployeeFormer: 'لم يعد على رأس عمله',
    entitySearchInsurerLabel: 'ابحث عن شركة تأمين',
    entitySearchInsurerPlaceholder: 'اسم الشركة بالعربية أو بالإنجليزية',
    entitySearchInsurerNoMatches: 'لا توجد شركة تأمين مطابقة لما أدخلته.',
    entitySearchInsurerError: 'تعذّر تنفيذ البحث عن شركات التأمين. حاول مرة أخرى.',
    entitySearchPolicyLabel: 'ابحث عن وثيقة',
    entitySearchPolicyPlaceholder: 'رقم الوثيقة أو اسم العميل — ثلاثة أحرف على الأقل',
    entitySearchPolicyNoMatches: 'لا توجد وثيقة مطابقة لما أدخلته.',
    entitySearchPolicyError: 'تعذّر تنفيذ البحث عن الوثائق. حاول مرة أخرى.',
    // A policy is placed before it is issued, and the number arrives with issuance. Stated as a state
    // rather than left as an empty first column, which reads as a fault in the data.
    entitySearchPolicyUnnumbered: 'لم يُصدر لها رقم بعد',
    entitySearchUserLabel: 'ابحث عن مستخدم',
    entitySearchUserPlaceholder: 'اسم الموظف',
    entitySearchUserNoMatches: 'لا يوجد مستخدم بهذا الاسم.',
    entitySearchUserError: 'تعذّر تنفيذ البحث عن المستخدمين. حاول مرة أخرى.',
    entitySearchBranchLabel: 'ابحث عن فرع المكتب',
    entitySearchBranchPlaceholder: 'اسم فرع المكتب',
    entitySearchBranchNoMatches: 'لا يوجد فرع للمكتب مطابق لما أدخلته.',
    entitySearchBranchError: 'تعذّر تنفيذ البحث عن فروع المكتب. حاول مرة أخرى.',
    // The document chooser (owner decision 41). «مستند», NEVER «وثيقة»: in this product «وثيقة» is the
    // POLICY — `entitySearchPolicyLabel` above is «ابحث عن وثيقة» and `/policies` is «الوثائق» — so
    // reusing it here would make "find a document" read as "find a policy". The word is taken from the
    // documents screen's own heading («المستندات») rather than written, which is also why «الملف» is
    // the file name: the same screen's own column header. Same class of noun collision the discard
    // control's «سحب» note below guards against.
    entitySearchDocumentLabel: 'ابحث عن مستند',
    entitySearchDocumentPlaceholder: 'اسم الملف — ثلاثة أحرف على الأقل',
    entitySearchDocumentNoMatches: 'لا يوجد مستند مطابق لما أدخلته.',
    entitySearchDocumentError: 'تعذّر تنفيذ البحث عن المستندات. حاول مرة أخرى.',
    /*
     * THE DISPUTED-CLAIM PICKER's own words (owner decision 170) — ⛔ NOT ONE OF THEM IS NEW.
     *
     * All five are SLICED byte-for-byte from the keys the claims QUEUE already ships for this same
     * entity, and `decision-170.strings.test.ts` re-slices and compares at test time. Their OWN keys
     * rather than a second render of the queue's (decision 157 ruling 2): a reword of the queue's
     * search box must not move a word inside a picker on another screen.
     *
     * «مطالبة», never «شكوى» and never «وثيقة» — the same noun-collision care the document source
     * one block up takes: in this product «وثيقة» is the POLICY, and the thing being chosen here is
     * the CLAIM a complaint disputes.
     *
     * ⚠️ TWO SLICES ARE SUB-SPANS AND BOTH ARE SHORTER ON PURPOSE:
     *
     *   - the PLACEHOLDER takes the queue's FIRST segment only («رقم المطالبة»). The queue's full
     *     value promises the insurer reference and the policy number as well, and this picker matches
     *     NEITHER — decision 170 ruling 3 bounds it to what it displays — so the whole value would be
     *     a false promise. ⚠️ It is therefore incomplete rather than false: it does not mention that
     *     the customer's NAME matches too. A span saying both is an EMPTY CELL, reported, and not
     *     composed out of two shipping ones.
     *   - `noMatches` takes the queue's FIRST SENTENCE only. The second — «جرّب مرجعاً أو حالة
     *     أخرى.» — tells the reader to try another STATUS, and a picker has no status control.
     */
    entitySearchClaimLabel: 'بحث',
    entitySearchVendorPlaceholder: 'الاسم',
    entitySearchVendorNoMatches: 'لا يوجد مورّد يطابق بحثك.',
    entitySearchVendorError: 'تعذّر تحميل المورّدين — حاول مرة أخرى.',
    entitySearchClaimPlaceholder: 'رقم المطالبة',
    entitySearchClaimNoMatches: 'لا توجد مطالبة تطابق هذا البحث.',
    entitySearchClaimError: 'تعذر تحميل المطالبات — حاول مرة أخرى.',
    /* A claim is NOTIFIED before it is registered and the number arrives with registration, so this
       is a real state rather than a blank first column — the treatment `entitySearchPolicyUnnumbered`
       above already gives the same case on a policy. */
    entitySearchClaimUnnumbered: 'لم يُسجَّل رقم مطالبة بعد',
    // DiscardControl.tsx — withdrawing a record raised in error, shared by policy / claim / endorsement /
    // recommendation. NOT «إلغاء» anywhere: that word is this product's CANCELLATION (a cancellation
    // endorsement on a live policy), and reusing it here would make a withdrawal read as cancelling the
    // client's cover. «سحب» throughout, including the back button, which is where the collision would
    // otherwise slip in unnoticed.
    discardButton: 'سحب السجل — أُنشئ بالخطأ',
    discardHeading: 'سحب سجل أُنشئ بالخطأ',
    discardExplanation:
      'يبقى السجل ظاهراً ومُعلَّماً كمسحوب، ولا يُحذف. السحب نهائي: لا يمكن التراجع عنه ولا تعديله، ومن يحتاج سجلاً صحيحاً يُنشئ سجلاً جديداً.',
    discardReasonLabel: 'السبب',
    discardReasonHint:
      '{min} أحرف على الأقل. يبقى السبب على السجل بشكل دائم، وهو كل ما سيعتمد عليه من يقرؤه لاحقاً.',
    discardConfirmButton: 'تأكيد السحب',
    discardCancelButton: 'رجوع',
    discardWorkingButton: 'جارٍ الحفظ…',
    discardActionError: 'تعذّر سحب السجل. حاول مرة أخرى.',
    discardedBadge: 'مسحوب — أُنشئ بالخطأ',
    discardedOn: 'سُحب في {when}',
    // The generic sibling of `commonStatusLabel`, value copied from
    // `discardedReasonLabel` below — whose NAME is discard-specific while its
    // value is not, and three screens render this prefix with no discard in sight.
    commonReasonLabel: 'السبب:',
    discardedReasonLabel: 'السبب:',
    // /settings/duty-segregation — Part 4 step 4. Prefixed `dutyMode*`, NOT `dutySeg*`: the readiness list
    // on /settings/roles already owns that prefix (Part 5), and the i18n guard refused the collision — which
    // is the guard doing exactly what it exists for. Two adjacent features, two prefixes. NOT «إلغاء» and NOT «دمج المهام» loosely: «الفصل بين
    // المهام» is the control's own name in Arabic governance language, and the COMBINED mode is described as
    // «تنفيذ الشخص نفسه لطرفي العملية» — what actually happens — rather than a euphemism.
    dutyModeHeading: 'الفصل بين المهام',
    dutyModeIntro:
      'بعض العمليات تتطلب شخصين: من ينفّذها ومن يعتمدها. يحدّد هذا الإعداد ما إذا كان مكتبك يفصل بين الطرفين، أو يسمح للشخص نفسه بتنفيذهما مع تسجيل السبب في كل مرة.',
    dutyModeCurrentLabel: 'الوضع الحالي',
    dutyModeSegregated: 'مفصول — يلزم شخصان',
    dutyModeCombined: 'مدمج — يجوز للشخص نفسه تنفيذ الطرفين، مع تسجيل السبب',
    dutyModeNeverDeclared: 'لم يُعلَن هذا الوضع صراحةً — هو الوضع الافتراضي.',
    dutyModeDeclaredBy: 'أعلنه {who} في {when}',
    dutyModeReasonLabel: 'سبب الإعلان',
    dutyModeReasonHint:
      '{min} أحرف على الأقل. يُحفَظ في سجل التدقيق بشكل دائم، وهو ما يُجيب عن سؤال «من قرّر هذا ومتى».',
    dutyModeDeclareButton: 'إعلان الوضع',
    dutyModeWorkingButton: 'جارٍ الحفظ…',
    dutyModeLoadError: 'تعذّر تحميل وضع الفصل بين المهام. حاول مرة أخرى.',
    dutyModeRefusalAct: 'الاطلاع على كيفية فصل المهام في هذا المكتب',
    dutyModeSaveError: 'تعذّر إعلان الوضع. حاول مرة أخرى.',
    dutyModeReadOnly:
      'لديك صلاحية الاطلاع على هذا الوضع دون تغييره. من يعلن الوضع ليس من يراجع الأعمال التي يسمح بها.',
    dutyModeSaved: 'تم إعلان الوضع وتسجيله في سجل التدقيق.',
    // The act ON the record (step 5). «الشخص نفسه» — names what happened, not a euphemism for it.
    combinedDutyOnRecord: 'نفّذ الشخص نفسه طرفي هذه العملية بصفته ({roles})، والسبب المسجّل:',
    // When MORE THAN ONE of the actor's roles granted the checker permission, the record says it
    // cannot tell which — naming one would assert something the system does not know.
    combinedDutyOnRecordAmbiguous:
      'نفّذ الشخص نفسه طرفي هذه العملية، وكانت أكثر من صفة من صفاته تمنح هذه الصلاحية ' +
      '({roles})، فلا يمكن تحديد أيها استُند إليه. والسبب المسجّل:',
    // MODULE 0-ب — the DPO designation and its declaration (/settings/duty-segregation), and the
    // conflict-of-interest disclosure register (/settings/security). Prefixed `dpoAssign*` and
    // `coiReg*`: `dutyMode*` and `dutySeg*` are both taken by adjacent features and the i18n guard
    // refuses a collision.
    //
    // `dpoAssignNotice` AND `dpoAssignAcknowledge` ARE THE OWNER'S OWN TEXT, authorised the same way
    // the `sanctions.screen` description and decision 28's notice were. Their concatenation is
    // pinned BY HASH against the file she supplied — decision 94 still governs every other Arabic
    // string here, and a byte-level pin is what makes this one provably hers rather than retyped.
    coiRegDeclareButton:
      'تسجيل الإفصاح',
    coiRegDisclosureHint:
      '{min} أحرف على الأقل. اذكر ما هي المصلحة وبمن تتصل — فهذا ما يُجيب عن السؤال لاحقاً.',
    coiRegDisclosureLabel:
      'ما تريد الإفصاح عنه',
    coiRegEmpty:
      'لا يوجد إفصاح مسجّل في هذا المكتب بعد.',
    coiRegHeading:
      'الإفصاح عن تضارب المصالح',
    coiRegIntro:
      'إذا كان لديك مصلحة قد تتعارض مع عملك في المكتب — صلة بعميل أو بشركة تأمين أو بوسيط، أو عمل آخر، أو منفعة — فأفصح عنها هنا. الإفصاح عن نفسك لا يحتاج صلاحية: أنت صاحب الشأن، ومن عليه تضارب يجب أن يستطيع قوله. ولا يُعدَّل الإفصاح ولا يُحذَف بعد تسجيله؛ والتصحيح إفصاح جديد.',
    coiRegLoadError:
      'تعذّر تحميل سجل الإفصاح. حاول مرة أخرى.',
    coiRegSaveError:
      'تعذّر تسجيل الإفصاح. حاول مرة أخرى.',
    coiRegSaved:
      'تم تسجيل إفصاحك.',
    coiRegTableHeading:
      'سجل الإفصاح في المكتب',
    coiRegWhatHeading:
      'الإفصاح',
    coiRegWhenHeading:
      'متى',
    coiRegWhoHeading:
      'من أفصح',
    coiRegWorkingButton:
      'جارٍ التسجيل…',
    dpoAssignAcknowledge:
      'أقِرَّ بأنّك قرأتَ ما سبق.',
    /*
     * OWNER DECISION 167/2, with DECISION 179 ROW ٣'s own words.
     *
     * ⛔ THIS IS HERS, NOT ENGINEER ARABIC, and it is re-SLICED from decision 179 at test time by
     * `dpo-combined-warning.test.ts`. `dpoAssignNotice`'s two long paragraphs are hers too (pinned
     * by hash); this is the SHORT yellow line her ruling asks for — her own words for it are
     * «تنبيه أصفر» — so a reader meets the one-line warning first and the full notice beneath
     * it.
     */
    dpoAssignCombinedWarning:
      'مسؤول حماية البيانات هو مدير المكتب نفسه. يُسمح بذلك، واكتب السبب.',
    /*
     * ✍️ WRITTEN BY THE ENGINEER under decision 180 ruling 1 — the two small labels her
     * «واكتب السبب» needs, and the refusal when the box is empty. Recorded in
     * `docs/arabic-written-by-engineer.md`.
     *
     * ⚠️ THE HINT SAYS WHAT MAKES A REASON USEFUL rather than repeating the instruction. She has
     * already said «اكتب السبب» in the warning above, and a hint saying it again is the
     * wallpaper the engineer's superseded argument predicted. What it adds is WHO READS IT.
     */
    dpoAssignReasonLabel:
      'سبب وضع الوظيفتين على شخص واحد',
    dpoAssignReasonHint:
      '{min} أحرف على الأقل. اكتب حال مكتبك كما هو — أنّ ليس فيه أحد غيرك، أو أنّ من ' +
      'كانت له الوظيفة استقال — فهذا ما يقرأه المستشار والجهة الرقابية لاحقاً.',
    dpoAssignReasonRequired:
      'الإسنادان على شخص واحد، وهذا مسموح. اكتب السبب ليُسجَّل معهما، فالإقرار ' +
      'يُسجّل أنّ أحداً قرأ التنبيه، والسبب وحده يُسجّل حال المكتب.',
    dpoAssignReasonOnRecord:
      'السبب المسجّل:',
    dpoAssignAcknowledgedOn:
      'أقرّ به {who} في {when}',
    dpoAssignHeading:
      'إسناد مسؤول حماية البيانات',
    dpoAssignIntro:
      'قانون حماية البيانات الشخصية يوجب على المكتب أن يُسنِد وظيفة مسؤول حماية البيانات. سجّل هنا من أُسنِدت إليه — بالاسم. ويقدر المكتب أن يُسنِدها إلى شخص ثانٍ فيه، أو إلى مسؤول من خارجه، أو إلى مدير المكتب نفسه؛ ولا يمنع النظام أيّاً من ذلك.',
    dpoAssignLoadError:
      'تعذّر تحميل بيانات الإسناد. حاول مرة أخرى.',
    dpoAssignManagerLabel:
      'مدير المكتب المسجّل',
    dpoAssignManagerUnset:
      'لا يوجد اسم مسجّل لمدير المكتب. يُسجَّل عند التسجيل لدى مزوّد المنصّة، ولا يُعدَّل من هنا.',
    dpoAssignNameHint:
      'الاسم كما تريد أن يظهر. اتركه فارغاً إذا لم تُسنَد الوظيفة إلى أحد بعد.',
    dpoAssignNameLabel:
      'من أُسنِدت إليه وظيفة مسؤول حماية البيانات',
    dpoAssignNotice:
      'الإسنادان على شخصٍ واحد. وظيفةُ مديرِ المكتب ووظيفةُ مسؤولِ حماية البيانات مُسنَدتان إلى الشخصِ نفسِه.\n\nوقانونُ حماية البيانات الشخصية رقم (24) لسنة 2023، المادة 11/أ، يشترط في مسؤولِ حماية البيانات استقلالاً عن قراراتِ الإدارةِ التنفيذية — فمن مهامِه مراقبةُ الإدارةِ والتحقيقُ في الخروقاتِ ورفعُ التقارير. وعدمُ استيفاءِ ذلك يُعرِّض المكتبَ، بموجب المادتَين 21 و22، لإنذارٍ ثمّ غراماتٍ تصاعدية، ولإيقافِ الترخيصِ أو تعليقِ معالجةِ البيانات، ولحقِّ المتضرِّرِ في التعويض.\n\nويقدر المكتبُ أن يُسنِدها إلى أيِّ شخصٍ ثانٍ فيه — ولا يُشترَط اعتمادٌ تأمينيّ، بل معرفةٌ وسرّيةٌ واستقلالٌ عن قراراتِ الإدارة — أو إلى مسؤولٍ من خارج المكتب. وإن لم يكن في المكتبِ ثانٍ، فالإسنادُ على شخصٍ واحدٍ قرارُ المكتب، والنظامُ يسجّله ولا يمنعه.',
    dpoAssignSaveButton:
      'حفظ الإسناد',
    dpoAssignSaveError:
      'تعذّر حفظ الإسناد. حاول مرة أخرى.',
    dpoAssignSaved:
      'تم تسجيل الإسناد.',
    dpoAssignWorkingButton:
      'جارٍ الحفظ…',
    combinedDutyReasonLabel: 'سبب تنفيذك لطرفي العملية',
    combinedDutyReasonHint:
      'أنت من سجّل هذا الطلب، ومكتبك أعلن السماح لك باعتماده أيضاً. اذكر السبب — يُحفَظ بشكل دائم ويظهر في تقرير الاعتمادات الذاتية.',
  },
  EN: {
    /*
     * ⚠️ OWNER DECISION 60 IS STRUCK (2026-11-03, confirmed 2026-11-10). **DECISION 125 GOVERNS**
     * — `docs/decision-125-no-dash-a-word-per-field-by-its-screen.md` — and these three words are
     * the first three of what it asks for rather than the whole of it. THE DASH DOES NOT APPEAR
     * IN THE SYSTEM AT ALL: every empty value AND every option inside a select carries a word
     * fitted to its own screen, measured module by module. ⛔ The guard survives the strike and
     * is why nothing changes here today: the word is never invented — it is sliced from text
     * already shipping on that same screen, or it is the owner's, and the table (site · word ·
     * where it was sliced from) is shown to her before it ships. Measured on the day of the
     * strike: 163 sites across 67 files, and no shared helper.
     *
     * ---- what decision 60 said, kept because the three words below are still hers ----
     *
     * HER THREE WORDS, AND THERE WERE ONLY THREE.
     *
     * A bare em dash leaves a reader asking *was this forgotten, or does it not apply?* —
     * which is the confusion this pass exists to remove. Her ruling gives a word to exactly
     * three cases and leaves every other em dash alone:
     *
     *   commonNotAssessedYet    the thing has not been DONE yet — an impact assessment never
     *                           performed. The verb is assessment-specific on purpose; a
     *                           record that was never WRITTEN is a different claim.
     *   commonNotApplicable     it does not apply AT ALL — a bank name on a cash channel.
     *   commonNameNotResolved   the value is HELD and does not resolve — an actor id whose
     *                           name is gone. Named for a NAME deliberately, so it cannot be
     *                           reached for by a site that is merely empty.
     *
     * DO NOT ADD A FOURTH, AND DO NOT STRETCH ONE ONTO A SITE IT DOES NOT FIT. Her
     * instruction with the words was that a site which does not fall cleanly into one of the
     * three keeps its em dash and is RECORDED — a count cleared by widening a word is worse
     * than a count that stands. `docs/design-pass-register.md` carries the sites left alone.
     */
    commonNotApplicable: 'not applicable',
    commonNotAssessedYet: 'not assessed yet',
    commonNameNotResolved: 'not available',

    commonLoading: 'Loading…',
    commonWorking: 'Working…',
    commonSaving: 'Saving…',
    statusOverdue: '(past its deadline)',
    statusContainmentOverdue: '(containment deadline passed)',
    /* DERIVED: the line above with its brackets dropped — the same run of characters,
       for the summary tile, where a parenthetical would be wrong because the tile is
       not sitting beside anything. No word was written. */
    statusContainmentOverdueTile: 'containment deadline passed',
    statusRatioCapped: '(at the ceiling — the true ratio is higher)',
    statusCoverLapsed: '(cover has ended)',
    statusNoRegulatorySource: '(no regulatory source)',
    statusRequestedVersion: '(the requested version)',
    statusRecordCurrent: 'current',
    statusRecordPast: 'past',
    statusSubmitted: 'submitted',
    statusNotSubmitted: 'not submitted',
    commonSave: 'Save',
    commonCancel: 'Cancel',
    commonSearch: 'Search',
    commonClear: 'Clear',
    entitySearchResultsLabel: 'Search results',
    commonSearchPlaceholder: 'Name, in Arabic or English',
    commonEdit: 'Edit',
    commonRename: 'Rename',
    commonDelete: 'Delete',
    commonClose: 'Close',
    commonCalendar: 'Calendar',
    commonDateOrder: 'dd/mm/yyyy',
    commonBack: 'Back',
    commonSubmit: 'Submit',
    commonPrevious: 'Previous',
    commonNext: 'Next',
    commonYes: 'Yes',
    commonNo: 'No',
    commonOptional: 'Optional',
    commonRequired: 'Required',
    commonActions: 'Actions',
    commonStatus: 'Status',
    commonTryAgain: 'Could not load this — try again.',
    /* MESSAGE 75 ROW 3 — owner decision 204 ruling 3. */
    chartShowNumbers: 'Show the numbers',

    /* ITEM 8 — see the Arabic above, including §3 finding 7's way forward. */
    commonListsMissing:
      'Some lists did not load. What you can see is usable. Refresh the page to try again. Did not load:',
    commonListDepartments: 'the departments list',
    commonListBranches: 'the branches list',
    commonListRoles: 'the roles list',

    /* ---- the design-system batch (message 65 §2-§5) ---- */
    commonMyWorkToday: 'My work today',
    commonStartNew: 'Start new',
    commonNextStep: 'Next step',
    commonResponsibleEmployee: 'Responsible employee',
    commonTransferOwnerAction: 'Transfer customer',
    commonTransferOwnerConfirm: 'Transfer the record',
    commonTransferToEmployeeLabel: 'New responsible employee',
    commonTransferNoEmployees: 'No other employee is in this office.',
    commonTransferNeedsEmployee: 'Choose the new employee from the list.',
    commonTransferNeedsReason: 'Write why it is moving, at least ten characters.',
    commonTransferFailed: 'The record could not be transferred — try again.',
    commonTransferOwnerUnknown: 'Unknown',
    commonTransferReasonLabel: 'Reason',
    commonTransferHistoryHeading: 'Transfer history',
    commonEmptyField: '—',
    commonThisMonth: 'This month',
    commonCustomPeriod: 'Custom',
    commonPeriodFrom: 'From',
    commonPeriodTo: 'To',
    commonFollowUpLimit: 'follow-up limit',
    commonLastMonth: 'Last month',
    commonNoMatches: 'Nothing matches what you typed.',
    commonConfirmHeading: 'Confirm',
    commonIrreversible: 'This action cannot be undone.',
    commonStageDone: 'done',
    commonStageCurrent: 'current',
    commonStageTodo: 'not started',
    /* MESSAGE 75 ROW 4 — owner decision 204 ruling 4. */
    commonStageSkipped: 'did not happen, and will not',
    journeyAddedDirectly: 'added directly',
    commonRose: 'rose',
    commonFell: 'fell',
    commonSessionEndingHeading: 'Your session is about to end',
    commonSessionEndingBody:
      'Your session ends in {minutes} minutes. Press "Stay signed in" to carry on working.',
    commonSessionEndingHard:
      'Your session ends in {minutes} minutes and you will need to sign in again. Save what you are working on now.',
    commonStaySignedIn: 'Stay signed in',
    permissionRefusal:
      'You do not hold permission to {act} — ask whoever manages permissions in your office. ({code})',
    permissionRefusalAnyOf:
      'You do not hold permission to {act}, and any one of these permissions grants it — ask whoever manages permissions in your office. ({code})',
    permissionRefusalAllOf:
      'You do not hold permission to {act}, and it needs all of these permissions — ask whoever manages permissions in your office. ({code})',
    reducedCapability:
      'You can {can}, but not {cannot} — ask whoever manages permissions in your office to change that. ({code})',
    permissionMayBeMissing:
      'Could not {act} — you may not hold the permission for it. Ask whoever manages permissions in your office. ({code})',
    mfaBannerTitle: 'One step before the system works: pair an authenticator app',
    mfaBannerBody:
      'Most screens will refuse to load until you pair an authenticator app with your account. This is not a problem with your permissions.',
    mfaBannerCta: 'Go to Security to finish pairing',
    pagingAria: 'Pagination',
    pagingRange: 'Showing {from}–{to} of {total}',
    pagingPrevious: 'Previous',
    pagingNext: 'Next',
    customerPickerSearchLabel: 'Find a customer',
    customerPickerSearchPlaceholder: 'Name, in Arabic or English',
    entitySearchCustomerPlaceholder: 'The customer number, or at least three characters of the name or commercial registration number',
    customerPickerNonePlaceholder: '— select a customer —',
    customerPickerNoMatches: 'No customer matches what you entered.',
    customerPickerSearchError: 'The customer search could not run. Try again.',
    entitySearchActorLabel: 'Find a person',
    entitySearchActorPlaceholder: 'The name of whoever did it',
    entitySearchActorNone: '— everyone —',
    entitySearchActorNoMatches: 'Nobody by that name appears in the audit log.',
    entitySearchActorError: 'The person search could not be run. Try again.',
    // THE FOUR PICKERS added 2026-10-02 — see the note in the Arabic block above.
    entitySearchEmployeeLabel: 'Find an employee',
    entitySearchEmployeePlaceholder: "The person's name — at least two characters",
    entitySearchEmployeeNoMatches: 'No employee by that name.',
    entitySearchEmployeeError: 'The employee search could not run. Try again.',
    entitySearchEmployeeFormer: 'no longer employed here',
    entitySearchInsurerLabel: 'Find an insurer',
    entitySearchInsurerPlaceholder: 'The company name, in Arabic or English',
    entitySearchInsurerNoMatches: 'No insurer matches what you entered.',
    entitySearchInsurerError: 'The insurer search could not run. Try again.',
    entitySearchPolicyLabel: 'Find a policy',
    entitySearchPolicyPlaceholder:
      "Policy number or the customer's name — at least three characters",
    entitySearchPolicyNoMatches: 'No policy matches what you entered.',
    entitySearchPolicyError: 'The policy search could not run. Try again.',
    entitySearchPolicyUnnumbered: 'no number issued yet',
    entitySearchUserLabel: 'Find a user',
    entitySearchUserPlaceholder: "The person's name",
    entitySearchUserNoMatches: 'No user by that name.',
    entitySearchUserError: 'The user search could not run. Try again.',
    entitySearchBranchLabel: 'Find a branch',
    entitySearchBranchPlaceholder: 'The branch name',
    entitySearchBranchNoMatches: 'No branch matches what you entered.',
    entitySearchBranchError: 'The branch search could not run. Try again.',
    // See the Arabic block above on why this is «مستند» and not «وثيقة».
    entitySearchDocumentLabel: 'Find a document',
    entitySearchDocumentPlaceholder:
      'The file name — at least three characters',
    entitySearchDocumentNoMatches: 'No document matches what you entered.',
    entitySearchDocumentError: 'The document search could not run. Try again.',
    entitySearchClaimLabel: 'Search',
    entitySearchVendorPlaceholder: 'Name',
    entitySearchVendorNoMatches: 'No vendors match your search.',
    entitySearchVendorError: 'Could not load vendors — try again.',
    entitySearchClaimPlaceholder: 'Claim number',
    entitySearchClaimNoMatches: 'No claim matches this search.',
    entitySearchClaimError: 'Could not load claims — try again.',
    entitySearchClaimUnnumbered: 'No claim number yet',
    // DiscardControl.tsx — see the note in the Arabic block above on why «إلغاء» is not used there.
    discardButton: 'Withdraw as raised in error',
    discardHeading: 'Withdraw a record raised in error',
    discardExplanation:
      'The record stays visible, marked withdrawn — it is not deleted. A withdrawal is terminal: it cannot be reversed or edited, and anybody who needs a correct record creates a new one.',
    discardReasonLabel: 'Reason',
    discardReasonHint:
      'At least {min} characters. The reason stays on the record permanently and is all anybody reading it later has to go on.',
    discardConfirmButton: 'Confirm withdrawal',
    discardCancelButton: 'Back',
    discardWorkingButton: 'Saving…',
    discardActionError: 'Could not withdraw the record. Try again.',
    discardedBadge: 'Withdrawn — raised in error',
    discardedOn: 'Withdrawn on {when}',
    commonReasonLabel: 'Reason:',
    discardedReasonLabel: 'Reason:',
    // /settings/duty-segregation — Part 4 step 4.
    dutyModeHeading: 'Separation of duties',
    dutyModeIntro:
      'Some operations need two people: one to perform them and one to approve them. This setting decides whether your office separates those halves, or allows one person to do both with a recorded reason each time.',
    dutyModeCurrentLabel: 'Current setting',
    dutyModeSegregated: 'Separated — two people required',
    dutyModeCombined:
      'Combined — one person may do both halves, with a recorded reason',
    dutyModeNeverDeclared:
      'Nobody has declared this explicitly — it is the default.',
    dutyModeDeclaredBy: 'Declared by {who} on {when}',
    dutyModeReasonLabel: 'Reason for this declaration',
    dutyModeReasonHint:
      'At least {min} characters. Kept permanently in the audit trail, and it is what answers "who decided this, and when".',
    dutyModeDeclareButton: 'Declare setting',
    dutyModeWorkingButton: 'Saving…',
    dutyModeLoadError: 'Could not load the separation-of-duties setting. Try again.',
    dutyModeRefusalAct: 'view how this office separates duties',
    dutyModeSaveError: 'Could not declare the setting. Try again.',
    dutyModeReadOnly:
      'You can see this setting but not change it. Whoever declares it is not whoever reviews the acts it permits.',
    dutyModeSaved: 'Declared, and recorded in the audit trail.',
    combinedDutyOnRecord:
      'One person performed both halves of this, acting as {roles}. Recorded reason:',
    // When MORE THAN ONE of the actor's roles granted the checker permission, the record says it
    // cannot tell which — naming one would assert something the system does not know.
    combinedDutyOnRecordAmbiguous:
      'One person performed both halves of this. More than one of their roles grants that ' +
      'permission ({roles}), so which one authorised it cannot be determined. Recorded reason:',
    coiRegDeclareButton:
      'Record the disclosure',
    coiRegDisclosureHint:
      'At least {min} characters. Say what the interest is and who it connects to — that is what answers the question later.',
    coiRegDisclosureLabel:
      'What you are declaring',
    coiRegEmpty:
      'Nobody in this office has recorded a disclosure yet.',
    coiRegHeading:
      'Conflict of interest disclosure',
    coiRegIntro:
      'If you hold an interest that could conflict with your work for this office — a connection to a customer, an insurer or a broker, other employment, or a benefit — declare it here. Declaring about yourself needs no permission: you are the subject, and somebody who has a conflict must be able to say so. A disclosure cannot be edited or deleted once recorded; a correction is a new disclosure.',
    coiRegLoadError:
      'Could not load the disclosure register — try again.',
    coiRegSaveError:
      'Could not record the disclosure — try again.',
    coiRegSaved:
      'Your disclosure has been recorded.',
    coiRegTableHeading:
      'This office disclosure register',
    coiRegWhatHeading:
      'The disclosure',
    coiRegWhenHeading:
      'When',
    coiRegWhoHeading:
      'Who declared it',
    coiRegWorkingButton:
      'Recording…',
    dpoAssignAcknowledge:
      'Acknowledge that you have read the above.',
    dpoAssignCombinedWarning:
      'The data protection officer is the office manager himself. That is permitted — write the reason.',
    dpoAssignReasonLabel:
      'Why both functions are on one person',
    dpoAssignReasonHint:
      'At least {min} characters. Describe your office as it is — that there is nobody else in it, or that whoever held the function has left — because this is what an adviser and a regulator read later.',
    dpoAssignReasonRequired:
      'Both assignments name one person, and that is permitted. Write the reason so it is recorded with them: the acknowledgement records that somebody read the notice, and only the reason records the position the office is in.',
    dpoAssignReasonOnRecord:
      'Reason on record:',
    dpoAssignAcknowledgedOn:
      'Acknowledged by {who} on {when}',
    dpoAssignHeading:
      'Data protection officer assignment',
    dpoAssignIntro:
      'The Personal Data Protection Law requires this office to assign a data protection officer. Record here who holds it, by name. The office may assign it to a second person inside it, to an officer outside it, or to the office manager themselves, and the system prevents none of those.',
    dpoAssignLoadError:
      'Could not load the assignment — try again.',
    dpoAssignManagerLabel:
      'The office manager on record',
    dpoAssignManagerUnset:
      'No name is on record for the office manager. It is recorded when the platform provider registers the office and is not editable here.',
    dpoAssignNameHint:
      'The name as you want it to appear. Leave it empty if nobody holds it yet.',
    dpoAssignNameLabel:
      'Who holds the data protection officer assignment',
    dpoAssignNotice:
      'The two assignments are on one person. The office manager function and the data protection officer function are assigned to the same person.\n\nAnd the Personal Data Protection Law No. 24 of 2023, article 11/a, requires a data protection officer to be independent of executive management decisions — their duties include monitoring management, investigating breaches and reporting. Not meeting that exposes the office, under articles 21 and 22, to a warning and then escalating fines, to suspension of the licence or of data processing, and to the injured party right to compensation.\n\nThe office may assign it to any second person in it — no insurance accreditation is required, but knowledge, confidentiality and independence from management decisions — or to an officer outside the office. And if there is no second person in the office, assigning it to one person is the office decision, and the system records it and does not prevent it.',
    dpoAssignSaveButton:
      'Save the assignment',
    dpoAssignSaveError:
      'Could not save the assignment — try again.',
    dpoAssignSaved:
      'The assignment has been recorded.',
    dpoAssignWorkingButton:
      'Saving…',
    combinedDutyReasonLabel: 'Why you are doing both halves',
    combinedDutyReasonHint:
      'You raised this, and your office has declared that you may also approve it. Say why — it is kept permanently and appears in the self-approval report.',
  },
} as const;
