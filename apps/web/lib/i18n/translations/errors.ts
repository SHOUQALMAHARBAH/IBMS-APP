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
  },
} as const;
