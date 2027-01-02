/**
 * 🔴 EVERY DOMAIN REFUSAL'S CODE, IN ONE PLACE — OWNER DECISIONS 178 AND 180.
 *
 * ## THE DEFECT THIS CLOSES, AND ITS MEASURED SIZE
 *
 * After message 62 took the api's English off every screen, a refusal the server knows the reason
 * for arrives at a reader as «حدث خطأ ما — حاول مرة أخرى.». Measured 30 November 2026 by
 * `scripts/measurements/domain-refusals.py`: **460 refusals in 417 distinct groups** reach a
 * broker that way. A broker who typed the wrong current password, chose one they had used before,
 * or uploaded a customer file missing a column meets the same six words for three different
 * mistakes.
 *
 * Decision 178 ruling 4 is the build; decision 180 made the SENTENCES the engineer's, per site.
 *
 * ## THE CODE TRAVELS. THE SENTENCE NEVER DOES.
 *
 * Decision 172's rule, unchanged: the wire carries a code and the web owns the words. ⛔ So
 * rewording any `message:` in the api cannot change which Arabic sentence a reader sees, and ⛔ no
 * screen may discriminate on the api's prose — `/settings/email` shipped that defect once and
 * `email-gap-code.test.ts` exists because of it.
 *
 * ## ⛔ WHY THE CODES ARE LITERALS AT THE THROW AND NOT DERIVED FROM THE MESSAGE
 *
 * A registry keyed on the message text was considered and rejected. It would mean the code was a
 * FUNCTION of the prose — so a reworded message either loses its sentence silently or needs a
 * second table kept in step with 417 regexes. A literal beside the message is what any reader can
 * see, and what a reworded message cannot break.
 *
 * ## HOW A FAMILY SHARES A SENTENCE WITHOUT THE SENTENCE BECOMING FILLER
 *
 * Decision 180 ruling 1 forbids «جملة عامة تعبئة مكان». It does NOT forbid a PARAMETRISED sentence
 * — that is decision 172's own device, where 34 sentences cover 2,280 decorator applications
 * because «{الخانة} مطلوبة.» names the box it is about. The same applies here: a refusal whose
 * sentence is «لا يمكن تنفيذ هذا الإجراء والحالة «{الحالة}».» with the state's own Arabic name in
 * the slot is SPECIFIC, and one that reads «حدث خطأ ما» is not.
 *
 * ⟶ So a code belongs to a FAMILY where the family's sentence, with this site's parameters, says
 * what happened and what to do. Where it cannot, the site gets its own code and its own sentence.
 *
 * ## THE NAMING RULE, WHICH IS LOAD-BEARING FOR THE GATE
 *
 * `<AREA>_<WHAT>`: upper snake case, ASCII, no spaces, no full stop. The web's map is keyed on
 * these and `check:error-sentences` compares the two lists in both directions, so a code added here
 * without a sentence there fails BY NAME.
 */

/**
 * The families whose sentence takes a parameter. Listed first because most codes belong to one.
 *
 * ⚠️ A family's sentence is written ONCE on the web and is specific at every site because the
 * PARAMETER is. The parameter is always a thing the reader can see — a state's Arabic name, the
 * thing that is missing, a bound — and ⛔ never an id, a column name or an internal code.
 */
export const DOMAIN_REFUSAL_CODES = [
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // PASSWORD CHANGE — her first named family.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  /** The forced change is already done; this route is the wrong door. */
  'PASSWORD_FORCED_CHANGE_ALREADY_DONE',
  /** Reused a password from the retained history. Takes the count. */
  'PASSWORD_PREVIOUSLY_USED',

  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // SANCTIONS SCREENING — her third named family.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  /** The local watchlist cache is empty, so nothing has been checked against anything. */
  'SCREENING_WATCHLIST_EMPTY',
  /** The provider could not be reached. ⚠️ THE PROVIDER is down, not us — and the sentence says so,
   *  because a broker told «something went wrong» will retry for an hour. */
  'SCREENING_PROVIDER_UNREACHABLE',
  /** A decision on a case nobody picked up. */
  'SCREENING_CASE_NOT_PICKED_UP',
  /** Already decided; a recorded decision is not overwritten. */
  'SCREENING_ALREADY_DECIDED',
  /** OWNER DECISION 167/6 — §1.1's three, declared here so the whole set has one home. */
  'SANCTIONS_CLEARANCE_NEEDS_PROPOSAL',
  'SANCTIONS_CLEARANCE_PROPOSAL_EXISTS',
  'SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL',
  /** A KYC file cannot be approved while a screening hold stands. */
  'KYC_SCREENING_HOLD_STANDS',

  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // OFFICE AND COMPANY REGISTRATION — her fourth named family.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  /** Reserved to the platform operator. */
  'REGISTRATION_RESERVED_TO_OPERATOR',
  /** A platform-unique identifier is taken. Takes the thing and the holder. */
  'REGISTRATION_IDENTIFIER_TAKEN',
  /** The company is already in the directory and was linked to its existing record. */
  'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY',
  /** The office already has an account that somebody has entered. */
  'OFFICE_ALREADY_ENTERED',
  /** The licensed scope names a branch this office is not licensed for. */
  'REGISTRATION_BRANCH_NOT_LICENSED',

  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // THE PARAMETRISED FAMILIES. One sentence each, specific at every site.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  /** The record's own state forbids the act. Takes the state's ARABIC name — decision 172 #31. */
  'STATE_FORBIDS_ACT',
  /** Something has to exist or be done first. Takes what, in Arabic. */
  'PRECONDITION_MISSING',
  /** A figure is outside its bound. Takes the figure and the bound. */
  'VALUE_OUT_OF_RANGE',
  /** The thing named is not one of this office's own. Takes what kind. */
  'NOT_ONE_OF_YOURS',
  /** A second person is required — decision 172 #27's territory. */
  'SECOND_PERSON_REQUIRED',
  /** The deployment is not configured for this. ⚠️ Reserved to a sysadmin-facing screen. */
  'DEPLOYMENT_NOT_CONFIGURED',
  /** A quote cannot arrive from a company the request never reached — §1.2. */
  'QUOTE_NEEDS_A_SENT_REQUEST',
  /** OWNER DECISION 167/2 — §2.1's. */
  'DPO_MANAGER_COMBINED_DECLARATION_REQUIRED',
  'DPO_MANAGER_COMBINED_REASON_REQUIRED',
  /*
   * OWNER DECISION 168 — «تعطيل» / «إعادة تفعيل» for an office or an insurance company.
   *
   * FIVE codes for one pair of routes, and each names a different thing that went wrong: the id
   * is not an organization at all; the id is an organization of the OTHER kind; the act would
   * change nothing, in each direction; and the caller is not the provider. ⚠️ Separate rather
   * than one `PROVIDER_ORGANIZATION_REFUSED`, because the remedy differs in every case — decision
   * 180 ruling 1's own instruction that a refusal says what happened and what to do next.
   *
   * ⛔ The short-reason case is NOT here: that is a DTO validation failure and travels as decision
   * 172's `VALIDATION_FAILED` with its field and rule, which is the mechanism that already exists.
   */
  'PROVIDER_ORGANIZATION_NOT_FOUND',
  'PROVIDER_ORGANIZATION_WRONG_TYPE',
  'PROVIDER_ORGANIZATION_ALREADY_DEACTIVATED',
  'PROVIDER_ORGANIZATION_ALREADY_ACTIVE',
  'PROVIDER_ONLY_ACT',
  /*
   * OWNER DECISION 166 — «سبب الاستبعاد»: excluding a lead takes a reason from the closed list.
   *
   * TWO codes rather than one, because they are two different things a reader has to do about it.
   * The first is «you used the wrong door»: the generic transition route carries no body, so a
   * caller aiming DISQUALIFIED at it is told which route takes the reason. The second is a lost
   * race — the lead moved on between the transition and the reason write — where the remedy is to
   * re-read the row rather than to retry, because its stage is no longer what the caller saw.
   */
  'LEAD_DISQUALIFICATION_NEEDS_A_REASON',
  'LEAD_EXCLUSION_REASON_NOT_RECORDED',
  /*
   * OWNER DECISIONS 185 and 187 — «نقل العميل لموظف آخر».
   *
   * FOUR codes, one per thing that can be wrong with a transfer, because the remedy differs in
   * every case: the chosen employee is in another office (so they are not pickable at all); they
   * are deactivated (so the record would land on nobody); they already own it (so the act would
   * change nothing and would still write an audit row and a notification); and the record itself
   * has no owner to move from.
   */
  'TRANSFER_TARGET_IS_ANOTHER_OFFICE',
  'TRANSFER_TARGET_IS_INACTIVE',
  'TRANSFER_TARGET_ALREADY_OWNS_IT',
  'TRANSFER_RECORD_HAS_NO_OWNER',
  /*
   * OWNER DECISION 135 — the provider enters an instrument figure, and corrects one.
   *
   * THREE codes, and each names a different thing the operator has to do about it:
   *
   *   * the code is not one the instrument STATES. Decision 123's third form splits the table by
   *     code — a figure the instrument states is the provider's, a figure it DEFERS is each
   *     office's — so this route refusing an office-owned code is criterion 7 from the other
   *     side. The remedy is the office's own screen, which the sentence names.
   *   * the row being corrected is not the provider's, or is already corrected. A second
   *     correction of the same row would be two rows claiming to replace one, which the unique
   *     refuses anyway; saying so beats a `P2002` reaching a reader.
   *   * the correction's figure is the same as the one it corrects, so the act would write a
   *     correction mark and change nothing — the `TRANSFER_TARGET_ALREADY_OWNS_IT` shape, where
   *     an act that changes nothing still leaves a record saying somebody did something.
   */
  'LEGAL_VALUE_CODE_IS_NOT_THE_INSTRUMENT_S',
  'LEGAL_VALUE_IS_NOT_CORRECTABLE',
  'LEGAL_VALUE_CORRECTION_CHANGES_NOTHING',
  /*
   * 🔴 OWNER DECISION 189 — the office has published no consent text, so no consent is recorded.
   *
   * ⚠️ AND ITS SENTENCE IS HERS, not the engineer's: decision 173 ROW 28 words it for the employee
   * — «لا يوجد نصّ موافقة منشور لمكتبك، فلا تُسجَّل الموافقة الآن. أكمل الشغل، وراجع مسؤول النظام
   * في مكتبك.» So this code is NOT in `docs/arabic-written-by-engineer.md`; it is in
   * `RATIFIED_REFUSAL_SENTENCES`.
   *
   * ⛔ A REFUSAL rather than a silent record with an empty version: a consent row that cannot say
   * what the customer was shown is not evidence of anything, and it would still read as evidence.
   */
  'CONSENT_TEXT_NOT_PUBLISHED',
  /*
   * 🔴 OWNER DECISION 189 RULING 3 — re-publishing the identical text changes nothing and is
   * refused, because two version numbers naming the same words make «the version shown» ambiguous
   * in exactly the conversation it exists for.
   */
  'CONSENT_TEXT_PUBLISH_CHANGES_NOTHING',

  // ───────────────────────────────────────────────────────────────────────────────────────────
  // 🔴 THE LICENCE GATE — OWNER DECISION 126 CRITERION 4, BUILT IN MESSAGE 67-B §3.
  //
  // ## WHY THESE FOUR ARRIVE LATE, WHICH IS THE FINDING RATHER THAN THE FIX
  //
  // `license-gate.service.ts` has refused an unlicensed act since art. 21/b/5's table landed,
  // with a reasoned English sentence per state — and its own comment explained why English was
  // acceptable: *«every screen that attempts an issuance renders `err.message` RAW from the
  // api»*. That was TRUE when written.
  //
  // ⚠️ MESSAGE 62 MADE IT FALSE, and nothing failed. That batch took the api's prose off every
  // screen (`raw-server-text` 281 → 0), so `rfqs/new/page.tsx` now reads
  // `refusalSentence(err, t) ?? t('rfqNewCreateError')` — and a licence refusal carrying NO CODE
  // falls through to the generic line. So since message 62 a broker stopped by the CBJ has been
  // told «تعذّر إنشاء الطلب» and nothing else.
  //
  // 🔴 AND IT COST HER A RATIFIED SENTENCE. `RENEWAL_AWAITING_DECLARATION_REFUSAL_AR` is decision
  // 136(ب)'s own Arabic, served as the `message` precisely so it would reach the reader. The same
  // change silently stopped it reaching anybody — a ratified string removed from the product by a
  // repair two modules away, with every gate green. `LICENCE_RENEWAL_AWAITING_DECLARATION` is
  // what puts it back, and ⛔ the api keeps serving the Arabic in `message` too, so the one path
  // that still reads it is unaffected.
  // ───────────────────────────────────────────────────────────────────────────────────────────

  /**
   * ART. 21/b/5 — the office is stopped in THIS insurance branch and trading in the rest.
   *
   * ⚠️ PARAMETRISED on the branch's own name, which is what makes the sentence specific rather
   * than filler (decision 180 ruling 1's distinction): a reader told «your licence is limited»
   * cannot act, and one told which branch can place the business in another.
   */
  'LICENCE_BLOCKED_IN_THIS_GEOGRAPHIC_BRANCH',
  'LICENCE_GEOGRAPHIC_BRANCH_UNRESOLVED',
  'LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH',

  /**
   * The same article, where the request does not say which insurance branch it belongs to.
   *
   * ⛔ A SEPARATE CODE, not a share with the one above, because the two say opposite things about
   * the office: this one is a gap in the REQUEST and the office may well be free to act. The
   * gate's own comment makes that distinction load-bearing, so the sentence must keep it.
   */
  'LICENCE_INSURANCE_BRANCH_UNRESOLVED',

  /**
   * Art. 21/a/9 — the licence is not in force at all.
   *
   * 🔴 TWO CODES, SPLIT BY WHAT THE READER MUST DO, which is decision 180 ruling 1's own test for
   * whether a sentence is specific or filler. The five derived states collapse to two actions:
   * a term that is missing or has run out is fixed BY THE OFFICE — record the current term with
   * its certificate — while a CBJ suspension or cancellation is not something anything in this
   * product lifts, and a sentence telling that reader to record a term would send them to a
   * screen that cannot help them.
   *
   * ⛔ AND NEITHER IS PARAMETRISED ON THE STATE, which the first version was. `domainRefusalParams`
   * passes params through UNTOUCHED by design, so a `state: 'EXPIRED'` slot renders the raw enum
   * member at an Arabic reader — the exact defect closure B item 13 is about, arriving inside the
   * machinery built to prevent it.
   */
  'LICENCE_NOT_IN_FORCE',
  'LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ',

  /** Decision 136(ب) — filed, proof attached, and only the standing declaration is missing. */
  'LICENCE_RENEWAL_AWAITING_DECLARATION',

  /*
   * OWNER DECISION 144 RULING 11 (closure B item 12) — provisioning an account needs a department
   * and a branch, and the PROVIDER's own account does not.
   *
   * TWO codes, not one, because the remedy is a DIFFERENT route in each case: a missing department
   * is created at `POST /admin/departments` and a missing branch at `POST /admin/branches`, and an
   * administrator told «something is missing» has to guess which of the two lists to go and fill.
   * The pair is the same shape the four transfer codes take, for the same reason.
   *
   * ⚠️ AND THEY EXIST BECAUSE THE DTO CANNOT ASK. The requirement moved out of
   * `ProvisionUserDto` — which cannot see which organization is provisioning — into
   * `UserAdminService.provision`, where `Organization.type` is known. A refusal raised in a
   * service is one of the 4xx this census counts, so it carries a code or the reason is lost.
   */
  'PROVISION_NEEDS_A_DEPARTMENT',
  'PROVISION_NEEDS_A_BRANCH',

  // ───────────────────────────────────────────────────────────────────────────────────────────
  // 🔴 MESSAGE 68 §2 — THE REMAINING 384 REFUSALS, EVERY ONE WITH ITS OWN CODE.
  //
  // ## WHAT THIS CLOSES, AND THE MEASURED FIGURE BEFORE AND AFTER
  //
  // `scripts/measurements/domain-refusals.py --check` read **432 uncoded refusals in 391
  // groups** on 6 December 2026. Each reached a reader as «حدث خطأ ما — حاول مرة أخرى.», so a
  // broker who chose a deactivated insurer, typed an expiry before an inception, or tried to
  // close a complaint twice met the same six words for three different things. It reads **0**
  // now, and `UNCODED_BUDGET` is 0, so a new uncoded 4xx fails the gate by name.
  //
  // ## ⚠️ AND THE CENSUS'S OWN MATCHER WAS HIDING THREE CODED REFUSALS
  //
  // Its code test was `refusal\(` — case-sensitive — and `license-gate.service.ts` imports the
  // helper as `refusal as codedRefusal`, because it has a LOCAL `refusal(act, standing)` that
  // composes the English. So message 67-B's three licence codes read as UNCODED for a whole
  // message, inside a budget that absorbed them in silence. ⟶ The matcher now reads any
  // identifier ENDING in `refusal`/`Refusal`, and the honest «before» figure is 432 rather than
  // the 435 the previous report carried.
  //
  // ## ONE CODE PER GROUP, AND THE SENTENCE CARRIES NO SLOT UNLESS THE SLOT IS A FIGURE
  //
  // ⛔ NOT a handful of parametrised families. `domainRefusalParams` passes params through
  // UNTOUCHED (message 67-B §6 paid for that lesson), so a family keyed on a STATE would render
  // the raw enum member at an Arabic reader — which is closure B item 13's defect arriving
  // inside the machinery built to prevent it. ⟶ Each group's sentence is complete without a
  // slot, naming what happened and the next thing the reader does; the 18 that do take a slot
  // take a BOUND or a MINIMUM, which is a number and renders as one.
  //
  // ⚠️ AND A GROUP IS A REASON, NOT A THROW. 432 sites carry these 384 codes, because several
  // sites raise one reason — and four pairs of groups share a code where the situation and the
  // remedy are genuinely the same thing said twice.
  // ───────────────────────────────────────────────────────────────────────────────────────────
  'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
  'A15D_CHANNEL_NOT_APPROVED',
  'A15D_COMMUNICATION_NOT_ON_FILE',
  'A15D_DECLARATION_NEEDS_PERMISSION',
  'A15D_DECLARATION_REQUIRED',
  'A15D_EVIDENCE_BELONGS_TO_ONE_EXEMPTION',
  'A15D_EVIDENCE_MUST_BE_INBOUND',
  'A15D_EVIDENCE_MUST_BE_SAME_CUSTOMER',
  'A15D_EXEMPTION_NOT_FOR_THIS_LINE',
  'A15D_EXPECTED_PREMIUM_ABOVE_CEILING',
  'A15D_EXPECTED_PREMIUM_REQUIRED',
  'A15D_PANEL_IS_LARGE_ENOUGH',
  'A15D_PREMIUM_BELONGS_TO_ONE_EXEMPTION',
  'A15D_REASON_TOO_SHORT',
  'ACCESS_WINDOW_ENDED',
  'ACCESS_WINDOW_END_BEFORE_START',
  'ACCESS_WINDOW_NOT_STARTED',
  'ACCOUNT_IS_DISABLED',
  'ACCOUNT_TEMPORARILY_LOCKED',
  'ACCOUNT_WITHOUT_A_PERSON_NEEDS_A_NAME',
  'ACKNOWLEDGEMENT_BEFORE_DELIVERY',
  'ALERT_CANNOT_BE_ESCALATED',
  'ALERT_NEEDS_ESCALATION_FIRST',
  'ANSWERS_HAVE_UNKNOWN_QUESTIONS',
  'ANSWERS_MUST_BE_KEYED_BY_QUESTION',
  'ANSWER_IS_MISSING',
  'ANSWER_MUST_BE_A_WHOLE_NUMBER',
  'ANSWER_MUST_BE_YES_OR_NO',
  'API_INTEGRATION_NEEDS_AN_ENDPOINT',
  'ASSESSMENT_EDIT_NEEDS_DRAFT',
  'ASSESSMENT_RECOMMENDS_NO_LINES',
  'ASSESSMENT_REJECTION_NEEDS_A_REASON',
  'ASSESSMENT_RETURN_NEEDS_A_REASON',
  'AS_OF_DATE_NEEDS_A_RATING',
  'CANCELLATION_NEEDS_AN_ACTIVE_POLICY',
  'CANCELLATION_POLICY_HAS_NO_PREMIUM',
  'CANCELLATION_PREMIUM_IN_FORCE_NOT_POSITIVE',
  'CANNOT_DEACTIVATE_YOUR_OWN_ACCOUNT',
  /* 🔴 WALK FINDING S7 — an administrator clearing their OWN second factor from the
     administration screen. ⛔ Refused rather than quietly allowed: re-pairing your own
     authenticator is a self-service act that proves the password and the current code first, and
     this route proves neither. */
  'CANNOT_RESET_YOUR_OWN_SECOND_FACTOR',
  'CATEGORY_HAS_NOTHING_BLOCKED',
  'CATEGORY_HAS_NO_RETENTION_CLOCK',
  'CATEGORY_RAISES_NO_NOTICE',
  'CBJ_APPROVAL_DATE_IS_NOT_A_DAY',
  'CBJ_APPROVAL_DATE_NEEDS_A_STATUS',
  'CBJ_BRANCH_NAME_EXACTLY_ONE',
  'CERTIFICATE_COVERAGE_NOT_IN_FORCE',
  'CERTIFICATE_NEEDS_AN_ISSUED_POLICY',
  'CERTIFICATE_NEEDS_EXECUTED_DISPOSAL',
  'CHANNEL_CUSTOMER_SIDE_ONLY',
  'CHANNEL_DERIVES_THE_METHOD',
  'CHANNEL_INSURER_SIDE_ONLY',
  'CHANNEL_IS_DISABLED',
  'CHANNEL_IS_NOT_SECURE_ENOUGH',
  'CHANNEL_NOT_THIS_CUSTOMERS',
  'CHANNEL_NOT_THIS_INSURERS',
  'CHANNEL_SIDE_DOES_NOT_MATCH_INVOICE',
  'CLAIM_ADJUSTER_DATE_BEFORE_LOSS',
  'CLAIM_ADJUSTER_PROGRESS_EMPTY',
  'CLAIM_APPROVED_ABOVE_ESTIMATE',
  'CLAIM_APPROVED_AMOUNT_NOT_POSITIVE',
  'CLAIM_ASSESSMENT_ALREADY_CONCLUDED',
  'CLAIM_ASSESSMENT_PHASE_CLOSED',
  'CLAIM_CLOSURE_NEEDS_PAYMENT_CONFIRMED',
  'CLAIM_CLOSURE_NEEDS_SETTLED_OR_DECLINED',
  'CLAIM_DECLINED_HAS_NO_PAYMENT',
  'CLAIM_DEDUCTIBLE_ABOVE_APPROVED',
  'CLAIM_DEDUCTIBLE_NEGATIVE',
  'CLAIM_DOCUMENTATION_INCOMPLETE',
  'CLAIM_DOCUMENTS_NEED_REGISTRATION',
  'CLAIM_ESTIMATED_LOSS_NOT_POSITIVE',
  'CLAIM_FILTER_POLICY_OR_CUSTOMER',
  'CLAIM_HAS_NO_LOSS_ADJUSTER',
  'CLAIM_MEDICAL_REPORT_NEEDS_TOP_CLASSIFICATION',
  'CLAIM_NEEDS_SECOND_APPROVER',
  'CLAIM_PAYMENT_DATE_BEFORE_LOSS',
  'CLAIM_REGISTRATION_NEEDS_NOTIFIED',
  'CLAIM_SECOND_APPROVER_NOT_REQUIRED',
  'CLAIM_SETTLED_WITHOUT_SETTLEMENT_ROW',
  'CLAIM_SETTLEMENT_IN_BLOCKED_RETENTION',
  'CLAIM_SETTLEMENT_NEEDS_APPROVAL',
  'CLAIM_THIRD_PARTY_FLAG_MISSING',
  'CLAIM_VERDICT_NEEDS_ADJUSTER_PROGRESS',
  'CLAIM_VERDICT_NEEDS_SUBMISSION',
  'COLLECTED_DOES_NOT_RECONCILE',
  'COLLECTION_AMOUNT_NOT_POSITIVE',
  'COLLECTION_NEEDS_AN_INVOICED_INVOICE',
  'COLLECTION_WOULD_OVERPAY',
  'COMBINED_DUTY_ACT_REASON_TOO_SHORT',
  'COMMISSION_EFFECTIVE_FROM_NOT_A_DATE',
  'COMMISSION_ENTRY_NOT_OUTSTANDING',
  'COMMISSION_GOVERNED_RATE_OUT_OF_RANGE',
  'COMMISSION_LINE_NOT_IN_CATALOGUE',
  'COMMISSION_NO_AGREEMENT_IN_FORCE',
  'COMMISSION_NO_OVERRIDE_PENDING',
  'COMMISSION_OVERRIDE_ABOVE_PREMIUM',
  'COMMISSION_OVERRIDE_NEGATIVE',
  'COMMISSION_POLICY_HAS_NO_PREMIUM',
  'COMMISSION_RATE_OUT_OF_RANGE',
  'COMMISSION_SUPERSEDING_RATE_TOO_EARLY',
  'COMMISSION_VAT_RATE_OUT_OF_RANGE',
  'COMPANY_ADMIN_GRANTS_UNKNOWN',
  'COMPANY_INVITE_IS_THE_OPERATORS',
  'COMPANY_LINES_NOT_IN_CATALOGUE',
  'COMPANY_NOT_IN_SHARED_CATALOGUE',
  'COMPANY_RECORD_IS_FOR_AN_INSURER',
  'COMPARISON_DUPLICATE_SCORE',
  'COMPARISON_INSURER_HAS_NO_QUOTE',
  'COMPARISON_NEEDS_A_QUOTATION',
  'COMPARISON_SCORE_OUT_OF_RANGE',
  'COMPETING_QUOTE_IS_THE_RECOMMENDED_ONE',
  'COMPLAINT_ALREADY_CLOSED',
  'COMPLAINT_CLOSED_ACT_REFUSED',
  'COMPLAINT_CLOSED_CANNOT_ESCALATE',
  'COMPLAINT_CLOSED_CANNOT_REOPEN',
  'COMPLAINT_CLOSED_NO_FURTHER_ACTION',
  'COMPLAINT_CLOSURE_NEEDS_RESOLVED',
  'COMPLAINT_HAS_NO_RESOLVER',
  'COMPLAINT_RESOLVED_AWAITING_SIGNOFF',
  'COMPLAINT_RESOLVED_AWAITING_SIGNOFF_ASSIGN',
  'COMPLAINT_RESOLVED_INTERNALLY',
  'COMPLAINT_RESOLVED_NOTHING_TO_ASSIGN',
  'CONSENT_ALREADY_WITHDRAWN',
  'CONSENT_SUBJECT_EXACTLY_ONE',
  'CONSENT_WAS_NEVER_GRANTED',
  'COVERAGE_SCHEDULE_IS_EMPTY',
  'COVERAGE_SCHEDULE_VALUE_WRONG_TYPE',
  'COVERAGE_SCHEDULE_WRONG_SHAPE',
  'CURRENCY_MUST_BE_THE_ONE_SUPPORTED',
  'CURRENCY_MUST_BE_THREE_LETTERS',
  'CUSTOMER_ADDRESS_IS_CORPORATE_ONLY',
  'CUSTOMER_CONTACT_NOTHING_TO_CORRECT',
  'CUSTOMER_CORRECTION_CHANGES_NOTHING',
  'CUSTOMER_IDENTIFIERS_ARE_INDIVIDUAL_ONLY',
  'CUSTOMER_IDENTIFIERS_NOTHING_TO_CORRECT',
  'REMITTANCE_NEEDS_THE_WHOLE_COLLECTION',
  'CLAIM_DECISION_NEEDS_MONEY_ROUTE',
  'OPENING_BALANCE_ALREADY_RECORDED',
  'OPENING_BALANCE_HAS_NO_INVOICE_PAPER',
  'LOSS_REPORTING_PERIOD_NEEDS_ITS_UNIT',
  'POLICY_LIFE_INSURED_ONLY_FOR_PERSONS',
  'POLICY_MISSING_CONTENT_NEEDS_REASON',
  'POLICY_SIMILAR_NEEDS_REASON',
  'POLICY_EXACT_DUPLICATE',
  'POLICY_PREMIUM_ZERO',
  'POLICY_PERIOD_REQUIRED',
  'BENEFICIARY_CHANGE_IS_ITS_OWN_ENDORSEMENT',
  'BENEFICIARY_CHANGE_NEEDS_THE_NEW_ONE',
  'LIFE_BENEFICIARY_CHANGE_NEEDS_NOTICE',
  'SHARE_IS_FOR_A_BENEFICIARY_ONLY',
  'BENEFICIARY_SHARE_FOR_ALL_OR_NONE',
  'BENEFICIARY_SHARES_NOT_ONE_HUNDRED',
  'OPENING_BALANCE_DUE_DATE_NOT_PAST',
  'OPENING_BALANCE_AMOUNT_ZERO',
  'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
  'CUSTOMER_PAPER_KIND_ALREADY_RECORDED',
  'SYSTEM_ACCOUNT_IS_NOT_A_PERSON',
  'INSTALMENT_NEEDED',
  'INSTALMENT_NOT_ON_THIS_INVOICE',
  'INSTALMENT_AMOUNT_NOT_POSITIVE',
  'INSTALMENTS_DO_NOT_ADD_UP',
  'INSTALMENT_DATES_NOT_IN_ORDER',
  'COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON',
  'DINAR_HAS_NO_EXCHANGE_RATE',
  'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
  'RATE_DAY_NOT_VALID',
  'PAYMENT_IN_THE_INVOICE_CURRENCY',
  'PAYMENT_CURRENCY_NOT_OFFERED',
  'RECEIPT_REFERENCE_TAKEN',
  // ─────────────────────────────────────────────────────────────────
  // MODULE 8 — the tax and the fees are the insurer's, and a transfer keeps its real day.
  // ─────────────────────────────────────────────────────────────────
  /** Premium, tax and fees do not come to the invoice's total. */
  'INVOICE_TOTAL_IS_NOT_ITS_THREE_AMOUNTS',
  /** The instalments' amounts cannot carry the three figures to the fils. */
  'INSTALMENTS_CANNOT_SHARE_THE_AMOUNTS',
  /** The day of a transfer to an insurer has not come yet. */
  'REMITTANCE_DAY_STILL_TO_COME',
  'INSTALMENT_WAITS_FOR_A_CHEQUE',
  'CHEQUE_HAS_NO_PAYMENT',
  'CHEQUE_PAID_FOR_SOMETHING',
  'CHEQUE_VOID_NEEDS_A_REASON',
  'INSTALMENT_CHANGED_MEANWHILE',
  'MONEY_LOOKS_REPEATED',
  'INSURER_CHEQUE_NOT_COLLECTED_YET',
  'BALANCE_PAYS_DINARS_ONLY',
  'MONEY_DAY_STILL_TO_COME',
  'IBAN_NOT_VALID',
  'TRUST_ACCOUNT_ALREADY_OPEN',
  'TRUST_ACCOUNT_CLOSED_BEFORE_IT_OPENED',
  'TRUST_ACCOUNT_ALREADY_CLOSED',
  'TRUST_ACCOUNT_NOT_RECORDED',
  'TRUST_ACCOUNT_HOLDS_LESS',
  'STATEMENT_PERIOD_OUT_OF_ORDER',
  'STATEMENT_LINES_NEEDED',
  'STATEMENT_LINE_OUTSIDE_ITS_PERIOD',
  'STATEMENT_DOES_NOT_ADD_UP',
  'STATEMENT_DAYS_ALREADY_KEPT',
  'STATEMENT_LINE_OR_PAPER_TAKEN',
  'STATEMENT_MATCH_AMOUNTS_DIFFER',
  'DIFFERENCE_NEEDS_A_REASON',
  'DIFFERENCE_ALREADY_CLOSED',
  'STATEMENT_FILE_NOT_READABLE',
  'STATEMENT_HEADINGS_NOT_FOUND',
  'STATEMENT_LINE_NOT_READABLE',
  'STATEMENT_HAS_NO_LINES',
  'PAYMENT_MEANS_ONE_STAYS_ON',
  'PAYMENT_MEANS_UNKNOWN',
  'PAYMENT_MEANS_SWITCHED_OFF',
  'CHEQUE_IS_NOT_MONEY_YET',
  'PAYMENT_REFERENCE_NEEDED',
  'PAYMENT_PARTY_NEEDED',
  'PAYMENT_MEANS_NEEDED',
  'BARRED_KIND_NAME_IS_THE_LAWS',
  'BARRED_PREMIUM_NEEDS_DECLARATION',
  'MONEY_DECLARATION_NOT_HELD',
  'INSTALMENT_PAID_TO_THE_INSURER',
  'RECEIPT_LOOKS_REPEATED',
  'OUTGOING_CHEQUE_NOT_WRITTEN',
  'CHEQUE_ALREADY_RECORDED',
  'CHEQUE_STEP_NOT_OPEN',
  'CHEQUE_STEP_BEFORE_THE_LAST',
  'CHEQUE_RETURN_NEEDS_A_REASON',
  'CHEQUE_MOVED_MEANWHILE',
  'CHEQUE_IS_IN_DINARS',
  'CHEQUE_NAMES_ONE_PAYEE',
  'CHEQUE_MORE_THAN_LEFT',
  /** More than is left of the instalment, after what came for it and the cheques waiting for it. */
  'DIRECT_PAYMENT_MORE_THAN_LEFT',
  /** The same payment to the insurer, on the same day, is recorded already. */
  'DIRECT_PAYMENT_LOOKS_REPEATED',
  /** A cheque the bank has not answered covers all that is left of the instalment. */
  'DIRECT_PAYMENT_WAITS_FOR_A_CHEQUE',
  'INSTALMENT_NAMES_NO_INSURER',
  'NOTICE_BEFORE_THE_DUE_DAY',
  'INSTALMENT_ALREADY_CARRIED',
  'SET_OFF_NEEDS_A_POLICY',
  'INSTALMENT_NOTHING_OWED',
  'DEBT_CLOSURE_ALREADY_ASKED',
  'DEBT_HAS_A_CHEQUE_WAITING',
  'DEBT_REFUSAL_NEEDS_A_REASON',
  'DEBT_CHANGED_SINCE_ASKED',
  'DEBT_CLOSURE_ALREADY_DECIDED',
  'REFUND_ALREADY_CREDITED',
  'REFUND_NOT_WITH_THE_OFFICE_YET',
  'BALANCE_HOLDS_LESS',
  'BALANCE_DOES_NOT_FIT_THE_INSTALMENT',
  'REFUND_ALREADY_PAID',
  'REFUND_CHANGED_MEANWHILE',
  'CLAIM_MONEY_HANDED_BEFORE_RECEIVED',
  'CLAIM_MONEY_BEFORE_THE_DECISION',
  'CLAIM_HAS_NO_DECIDED_AMOUNT',
  'CLAIM_MONEY_ALREADY_RECORDED',
  'CLAIM_MONEY_NOT_HELD',
  /** The office holds more than one part of the claim's money, and none was named. */
  'CLAIM_MONEY_SAY_WHICH_PART',
  /** The day of the transfer is before the instalment was collected. */
  'REMITTANCE_BEFORE_ITS_COLLECTION',
  /** This insurer already has a transfer with this reference, for other instalments. */
  'REMITTANCE_REFERENCE_TAKEN',
  /** All of the insurer's share of the instalment has gone already. */
  'REMITTANCE_ALREADY_SENT',
  /** An instalment named on a transfer is not this office's. */
  'TRANSFER_NAMES_AN_UNKNOWN_INSTALMENT',
  /** The instalments named belong to more than one insurer. */
  'TRANSFER_IS_TO_ONE_INSURER',
  /** The instalments named are of life and of general insurance together. */
  'TRANSFER_IS_OF_ONE_TYPE_OF_INSURANCE',
  'REMITTANCE_WAITS_FOR_THE_DIFFERENCE',
  'INVOICE_IS_CANCELLED',
  'INVOICE_HAS_MONEY_ON_IT',
  'PRIVACY_NOTICE_CUSTOMER_ALREADY_TOLD',
  'PRIVACY_NOTICE_TOLD_DAY_NOT_POSSIBLE',
  'CUSTOMER_LINK_NOT_USABLE',
  'CUSTOMER_LINK_DIGITS_WRONG',
  'CUSTOMER_PAGE_NOT_FOR_EMPLOYEES',
  'MANDATE_TEXT_PUBLISH_CHANGES_NOTHING',
  'MANDATE_TEXT_CHANGED_MEANWHILE',
  'MANDATE_REASON_ALREADY_WRITTEN',
  'MANDATE_CUSTOMER_HAS_NO_EMAIL',
  'MANDATE_CUSTOMER_HAS_NO_IDENTITY',
  'MANDATE_REQUEST_ALREADY_WAITING',
  'MANDATE_PAPER_CLOSED_MAILBOX_CONNECTED',
  'MANDATE_PAPER_MISSING',
  'MANDATE_PAPER_TOO_LARGE',
  'MANDATE_PAPER_NOT_PDF_OR_IMAGE',
  'MANDATE_LINE_UNKNOWN',
  'MANDATE_DATES_OUT_OF_ORDER',
  'MANDATE_REQUEST_NOT_CHOSEN',
  'MANDATE_NOT_REPLACEABLE',
  'MANDATE_LINK_NOT_NEEDED',
  'MANDATE_ALREADY_ANSWERED',
  'MANDATE_NOT_IN_FORCE',
  'PRIVACY_NOTICE_SEND_NEEDS_MAILBOX',
  'CUSTOMER_NATIONAL_NUMBER_ALREADY_RECORDED',
  'NATIONAL_NUMBER_NOT_TEN_DIGITS',
  'DISABILITY_KIND_MISSING',
  'CORRECTION_REQUEST_NOT_THIS_CUSTOMERS',
  'POLICY_IMPORTED_FILE_INCOMPLETE',
  'IMPORT_FILE_NOT_ATTACHED',
  'IMPORT_FILE_TOO_LARGE',
  'IMPORT_FILE_TOO_MANY_ROWS',
  'IMPORT_FILE_HAS_NO_DATA_ROWS',
  'IMPORT_NOT_EXCEL',
  'IMPORT_HAS_MACROS',
  'IMPORT_HAS_EXTERNAL_CONTENT',
  'IMPORT_HAS_FORMULA',
  'IMPORT_SHEET_MISSING',
  'IMPORT_SHEET_UNKNOWN',
  'IMPORT_COLUMN_MISSING',
  'IMPORT_COLUMN_UNKNOWN',
  'IMPORT_NO_REFUSED_ROWS_LEFT',
  'IMPORT_ROW_ALREADY_DECIDED',
  'IMPORT_CORRECTION_NEEDS_CUSTOMER_PERMISSION',
  'DISABILITY_DURATION_MISSING',
  'DISABILITY_NOT_RECORDED',
  'DISABILITY_REPORT_ALREADY_SEEN',
  'DISABILITY_REPORT_NOT_ASKED_AGAIN',
  'MEDICAL_REPORT_TOO_LARGE',
  'MEDICAL_REPORT_NOT_PDF_OR_IMAGE',
  'ANSWER_NOT_ONE_OF_THE_OPTIONS',
  'ANSWER_TEXT_TOO_LONG',
  'ANSWER_DATE_NOT_READABLE',
  'ANSWER_AMOUNT_NOT_READABLE',
  'COUNTRY_NOT_KNOWN',
  'LEGAL_FORM_NOT_KNOWN',
  'CUSTOMER_REGISTRATION_DATE_IN_FUTURE',
  'CUSTOMER_PASSPORT_ALREADY_RECORDED',
  'UBO_PASSPORT_ALREADY_RECORDED',
  'CUSTOMER_REGISTRATION_NUMBER_ALREADY_RECORDED',
  'CUSTOMER_IDENTIFIER_ALREADY_RECORDED',
  'CUSTOMER_FIELD_NOT_FOR_THIS_KIND',
  'CUSTOMER_FILE_NOTHING_TO_SAVE',
  'CUSTOMER_FILE_CHANGED_MEANWHILE',
  'KYC_FILE_INCOMPLETE',
  'CUSTOMER_UBO_IS_CORPORATE_ONLY',
  'DATA_SHARING_ALREADY_DECIDED',
  'DATE_IS_NOT_A_DAY',
  'DATE_NEEDS_A_PLAIN_DAY_OR_OFFSET',
  'DECISION_FILTER_OPPORTUNITY_OR_CUSTOMER',
  'DECISION_NEEDS_A_SENT_RECOMMENDATION',
  'DECLARED_ACT_REASON_TOO_SHORT',
  'DELIVERY_NEEDS_A_VERIFIED_POLICY',
  'DIRECTORY_LINE_CODE_UNKNOWN',
  'INSURER_DIRECTORY_ENTRY_NOT_FOUND',
  'DISCARD_REASON_TOO_SHORT',
  'DISCARD_RECORD_IS_COMMITTED',
  'DISCLOSURE_TOO_SHORT',
  'DISPLAY_NAME_COMES_FROM_THE_PERSON',
  'DISPOSAL_CLOSURE_NEEDS_A_CERTIFICATE',
  'DISPOSAL_ITEM_UNDER_LEGAL_HOLD',
  'DOCUMENT_ALREADY_SUPERSEDED',
  'DPIA_CANNOT_BE_ESCALATED',
  'DPIA_NOT_AN_UNCHECKED_AUTO_APPROVAL',
  'DPIA_NOT_AWAITING_REVIEW',
  'DSR_CLOSED_CLOCK_ALREADY_STOPPED',
  'DSR_CLOSURE_NEEDS_AN_OUTCOME',
  'DSR_CORRECTION_NOT_RECORDED',
  'DSR_DELETION_NEEDS_HOLD_CONFIRMATION',
  'DSR_EXTENSION_ALREADY_USED',
  'DSR_EXTENSION_IS_ACCESS_ONLY',
  'DSR_HAS_NO_PROCESSOR',
  'DSR_HAS_NO_RUNNING_CLOCK',
  'DSR_HOLD_BLOCKS_FULL_FULFILMENT',
  'DSR_STATE_FORBIDS_THAT_STEP',
  'DSR_SUBJECT_EXACTLY_ONE',
  'DUE_AT_IS_NOT_A_DATE',
  'DUTY_SEGREGATION_MODE_REASON_TOO_SHORT',
  'ENDORSEMENT_ADJUSTMENT_ALREADY_CALCULATED',
  'ENDORSEMENT_ADJUSTMENT_NEEDS_CONFIRMED',
  'ENDORSEMENT_ADVANCE_OUT_OF_ORDER',
  'ENDORSEMENT_APPLY_NEEDS_ADJUSTMENT',
  'ENDORSEMENT_DATE_AFTER_EXPIRY',
  'ENDORSEMENT_DATE_BEFORE_SCHEDULE',
  'ENDORSEMENT_NEEDS_AN_ACTIVE_POLICY',
  'ENDORSEMENT_NOTIFY_NEEDS_APPLIED',
  'ENDORSEMENT_NO_REFUND_APPROVAL_PENDING',
  'ENDORSEMENT_OCCURRED_BEFORE_SUBMISSION',
  'ENDORSEMENT_PENDING_REFUND_APPROVAL',
  'ENDORSEMENT_POLICY_PERIOD_UNUSABLE',
  'ENDORSEMENT_REFUND_NEEDS_APPROVAL',
  'ENDPOINT_GIVEN_WITH_NO_API',
  'EXPORT_NEEDS_A_WATERMARK',
  'EXTENSION_NAMES_NO_RECORDS',
  'FORM_MAPPING_DUPLICATE_KEYS',
  'FORM_MAPPING_FIELD_HAS_NO_NAME',
  'FORM_MAPPING_ENUM_NEEDS_OPTIONS',
  'VENDOR_INSURER_LINK_NEEDS_INSURER_TYPE',
  // Module 5, last part — owner decisions 215 (Word forms, the signed copy) and 217 («موقوفة»).
  'WORD_FORM_FILE_TOO_LARGE',
  'WORD_FORM_NOT_A_WORD_DOCUMENT',
  'WORD_FORM_HAS_MACROS',
  'WORD_FORM_HAS_EXTERNAL_CONTENT',
  'WORD_FORM_UNPACKS_TOO_LARGE',
  'WORD_FORM_TOO_MANY_PARTS',
  'UPLOAD_FILE_NOT_ATTACHED',
  'FORM_MAPPING_PAYLOAD_UNREADABLE',
  'SIGNED_COPY_FILE_TOO_LARGE',
  'SIGNED_COPY_NOT_PDF_OR_IMAGE',
  'INSURER_AGREEMENT_NOT_RECORDED',
  'INSURER_AGREEMENT_ALREADY_SUSPENDED',
  'INSURER_AGREEMENT_NOT_SUSPENDED',
  'TWO_TYPES_DECLARATION_NOT_NEEDED',
  'DPO_CHANGED_SINCE_OPENED',
  'ONE_PERSON_TWO_TYPES_NEEDS_DECLARATION',
  'LEAVING_WORK_STILL_OPEN',
  'LEAVING_TOO_MUCH_WORK',
  'LEAVING_NOTHING_OPEN',
  'LEAVING_RECIPIENT_NOT_ACTIVE',
  'LEAVING_NO_ACCOUNT',
  'LEAVING_KIND_RECIPIENT_MISSING',
  'LEAVING_RECIPIENT_LACKS_CODE',
  'DPO_RECORD_ENDED',
  'DPO_ALREADY_SERVING',
  'VACANCY_DECLARATION_NOT_NEEDED',
  'VACANCY_DECLARATION_RECORD_UNKNOWN',
  'VACANCY_ACT_NEEDS_DECLARATION',
  'VACANCY_EXTENSION_TOO_LONG',
  'VACANCY_EXTENDED_ONCE_ONLY',
  'VACANCY_POST_HAS_NO_FILLING_TERM',
  'VACANCY_SUBSTITUTE_IS_THE_FORMER_HOLDER',
  'VACANCY_DATE_BEFORE_IT_BEGAN',
  'VACANCY_CHANGED_SINCE_OPENED',
  'VACANCY_ALREADY_OPEN',
  'VACANCY_LINE_NOT_LICENSED',
  'VACANCY_NEEDS_LINES',
  'YEARLY_DECLARATION_NEEDS_A_NOTE',
  'EXAM_RESULT_NEEDS_APPLICATION_DATE',
  'EXAM_EXEMPTION_NEEDS_GROUND_AND_PAPER',
  'JOB_TITLE_UNKNOWN',
  'JOB_TITLE_ALREADY_EXISTS',
  'STAFF_PERSON_LEFT_THE_OFFICE',
  'STAFF_ENTRY_ALREADY_WITHDRAWN',
  'STAFF_ENTRY_CHANGED_SINCE_OPENED',
  'DECLARATION_SAVED_WITHOUT_ITS_PAPER',
  'STAFF_DATES_OUT_OF_ORDER',
  'STAFF_PAPER_NOT_YOURS_TO_ATTACH',
  'STAFF_PAPER_FILE_REQUIRED',
  'PRODUCT_REFERENCE_LINE_NOT_OFFERED',
  'CAPITAL_NOT_RECORDED',
  'CAPITAL_SPLIT_DOES_NOT_ADD_UP',
  'COVER_NOTE_NOT_PDF_OR_IMAGE',
  'COVER_NOTE_FILE_TOO_LARGE',
  'COVER_NOTE_ENDS_BEFORE_IT_STARTS',
  'COVER_NOTE_NEEDS_ACCEPTED_QUOTATION',
  'LETTER_KIND_DOES_NOT_FIT',
  'LETTER_NEEDS_CUSTOMER_ACCEPTANCE',
  'APPLICATION_DATE_IN_FUTURE',
  'APPLICATION_ALREADY_RECORDED',
  'APPLICATION_CORRECTION_NEEDS_REASON',
  'APPLICATION_CORRECTION_CHANGES_NOTHING',
  'APPLICATION_RECEIPT_AFTER_ANSWER',
  'APPLICATION_RESPONSE_ALREADY_WITHDRAWN',
  'APPLICATION_NEEDS_CUSTOMER_ACCEPTANCE',
  'QUOTATION_COVERAGE_TERM_UNKNOWN',
  'RFQ_FORM_FIELD_UNKNOWN',
  'RFQ_FORM_LOCKED_AFTER_SEND',
  'RFQ_SEND_HELD_NO_CONSENT',
  'GATE_ONLY_FOR_AN_INSURANCE_COMPANY',
  'GATE_REQUEST_NOT_IN_THAT_STATE',
  'GATE_MOVE_NOT_ALLOWED',
  'GATE_DECLINE_NEEDS_A_REASON',
  'GATE_INFORMATION_NAMES_NOTHING',
  'GATE_QUOTATION_AMOUNTS_INVALID',
  'GATE_QUOTATION_NUMBER_ALREADY_USED',
  'GATE_QUOTATION_VALIDITY_IN_THE_PAST',
  'GATE_AMENDMENT_NEEDS_A_REASON',
  'GATE_REQUEST_NOT_OPEN_FOR_PRICING',
  'GATE_DRAFT_ALREADY_OPEN',
  'GATE_NOTHING_TO_EXTEND',
  'GATE_DRAFT_NOT_EDITABLE',
  'GATE_PRICE_IS_AN_AMENDMENT_NOW',
  'GATE_APPROVER_IS_THE_PREPARER',
  'GATE_DRAFT_NOT_AWAITING_APPROVAL',
  'GATE_RETURN_NEEDS_A_REASON',
  'GATE_APPLICATION_NOT_OPENED',
  'GATE_REFUSAL_NEEDS_A_REASON',
  'GATE_COMPANY_NOT_ON_THE_PORTAL',
  'GATE_REQUEST_ALREADY_SENT',
  'GATE_INFORMATION_ALREADY_ANSWERED',
  'GATE_INFORMATION_ANSWER_DOES_NOT_MATCH',
  'GATE_APPLICATION_NEEDS_THE_CUSTOMERS_CHOICE',
  'GATE_APPLICATION_ALREADY_SENT',
  // MODULE 19, PART 2 — issuing through the insurer's portal.
  'GATE_AMENDED_PERIOD_INVALID',
  'GATE_EXTENSION_MOVES_ONLY_THE_DATE',
  'GATE_PERIOD_ENDS_BEFORE_IT_STARTS',
  'GATE_MEDICAL_PAPER_NEEDS_ITS_CODE',
  'GATE_ISSUANCE_NOT_STARTED',
  'GATE_ISSUER_IS_THE_PRICER',
  'GATE_POLICY_DRAFT_CHANGED_MEANWHILE',
  'GATE_POLICY_FORM_INCOMPLETE',
  'GATE_POLICY_DIFFERS_FROM_THE_QUOTATION',
  'GATE_POLICY_NUMBER_ALREADY_USED',
  'GATE_COVERAGE_TERM_UNKNOWN',
  'GATE_POLICY_NOTHING_TO_SEND_AGAIN',
  'GATE_NO_AMENDMENT_TO_AGREE_TO',
  'GATE_POLICY_HAS_NOT_ARRIVED',
  'GATE_POLICY_ALREADY_RECEIVED',
  'GATE_POLICY_WAS_RETURNED',
  'GATE_POLICY_RETURN_TOO_LATE',
  'GATE_POLICY_RECORDED_BY_HAND_DIFFERS',
  'GATE_CORRECTION_INVOICE_HAS_MONEY',
  'POLICY_ARRIVED_FROM_THE_COMPANY',
  'ENDORSEMENT_GOES_THROUGH_THE_PORTAL',
  'ENDORSEMENT_FIGURE_IS_THE_COMPANYS',
  'GATE_CHANGE_NOT_FOR_THIS_POLICY',
  'GATE_CHANGE_ALREADY_SENT',
  'GATE_CHANGE_ALREADY_ANSWERED',
  'GATE_CHANGE_AMOUNTS_INVALID',
  'GATE_CHANGE_NEEDS_ITS_NUMBER',
  'GATE_CHANGE_REFUSAL_NEEDS_A_REASON',
  'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
  'STATEMENT_PERIOD_ENDS_BEFORE_IT_STARTS',
  'STATEMENT_PERIOD_STILL_TO_COME',
  'STATEMENT_CUSTOMER_HAS_NO_EMAIL',
  'STATEMENT_CUSTOMER_HAS_NO_IDENTITY',
  'STATEMENT_HAND_OVER_DAY_OUT_OF_RANGE',
  'CHANNEL_CONSENT_ALREADY_RECORDED',
  'CHANNEL_CONSENT_WITHDRAWN_BEFORE_GIVEN',
  'CHANNEL_CONSENT_NOT_IN_FORCE',
  'CHANNEL_CONSENT_DAY_STILL_TO_COME',
  'GATE_COMPANY_NOTICE_BEFORE_RECEIPT',
  'GATE_COMPANY_NOTICE_OUTSIDE_THE_PERIOD',
  'GATE_CANCELLATION_ALREADY_ASKED',
  'GATE_COMPANY_NOTICE_COVER_INVALID',
  'GATE_COMPANY_NOTICE_CANCELLATION_WAITS',
  'GATE_COMPANY_NOTICE_NEEDS_ITS_CODE',
  'GATE_COMPANY_NOTICE_ALREADY_ANSWERED',
  'GATE_COMPANY_NOTICE_CANCELLATION_UNDER_WAY',
  'GATE_COMPANY_NOTICE_HALF_RECORDED',
  'GATE_CHANGE_WAITS_FOR_SECOND_PERSON',
  'GATE_CHANGE_DRAFT_ALREADY_DECIDED',
  'GATE_CHANGE_NEEDS_ANOTHER_PERSON',
  'GATE_POLICY_HAS_ENDED',
  'GATE_RENEWAL_TERMS_INVALID',
  'GATE_RENEWAL_NOT_FOR_THIS_POLICY',
  'GATE_RECEIPT_ABOVE_WHAT_IS_DUE',
  'GATE_RECEIPT_IN_THE_FUTURE',
  'GATE_RECEIPT_ALREADY_WITHDRAWN',
  'GATE_RECEIPT_CAME_WITH_A_TRANSFER',
  'GATE_TRANSFER_ANSWER_ALREADY_STANDS',
  'GATE_TRANSFER_ARRIVED_BEFORE_IT_LEFT',
  'GATE_TRANSFER_ARRIVES_IN_THE_FUTURE',
  'GATE_TRANSFER_ALREADY_WRITTEN_BY_HAND',
  'GATE_TRANSFER_CAME_BACK',
  'GATE_TRANSFER_WAS_CANCELLED',
  'QUOTATION_FROM_PORTAL_NOT_EDITABLE',
  'CODE_NOT_FOR_AN_INSURANCE_COMPANY',
  'INSURANCE_COMPANY_CODE_CANNOT_BE_GRANTED',
  'CONSENT_INSURER_ONLY_ON_DISCLOSURE',
  'WORD_FORM_HAS_EMBEDDED_OBJECT',
  'WORD_FORM_HAS_ACTIVE_FIELD',
  'HOLD_SUBJECT_AT_MOST_ONE',
  'INCIDENT_COSIGN_ONLY_FOR_MATERIAL',
  'INCIDENT_HAS_NO_CLASSIFIER',
  'INCIDENT_NEEDS_CLASSIFICATION',
  'INCIDENT_NOTIFICATION_ONLY_FOR_MATERIAL',
  'INCIDENT_REGULATOR_NEEDS_COSIGN',
  'INCIDENT_SUBJECTS_NEED_COSIGN',
  'INSTANT_CANNOT_BE_IN_THE_FUTURE',
  'INSTANT_NEEDS_AN_OFFSET',
  'INSURANCE_LINE_IDS_DO_NOT_EXIST',
  'INSURANCE_LINE_ID_DOES_NOT_EXIST',
  'INSURER_HAS_DECLINED_THE_REQUEST',
  'INSURER_IS_DEACTIVATED_FOR_PLACEMENT',
  'INSURER_IS_DEACTIVATED_FOR_SHORTLIST',
  'INSURER_IS_LINKED_TO_ITS_COMPANY',
  'INSURER_NAME_COMES_FROM_CATALOGUE',
  'INSURER_NOT_ON_THE_SHORTLIST',
  'INVITE_TARGET_IS_NOT_AN_INSURANCE_COMPANY',
  'INVITE_TARGET_IS_NOT_AN_OFFICE',
  'INVOICE_ALREADY_COLLECTED_IN_FULL',
  'INVOICE_DUE_DATE_IN_THE_PAST',
  'INVOICE_DUE_DATE_IS_NOT_A_DAY',
  'INVOICE_DUE_DATE_TOO_FAR_AHEAD',
  'INVOICE_FEES_ABOVE_PREMIUM',
  'INVOICE_FEES_NEGATIVE',
  'INVOICE_FILTER_POLICY_OR_CUSTOMER',
  'INVOICE_HAS_NO_POLICY_TO_REMIT',
  'INVOICE_POLICY_HAS_NO_PREMIUM',
  'INVOICE_POLICY_NOT_FOUND',
  'INVOICE_TAX_ABOVE_PREMIUM',
  'INVOICE_TAX_NEGATIVE',
  'ISSUING_OFFICE_COULD_NOT_BE_READ',
  'KYC_DECISION_NOT_FROM_THIS_STATE',
  'KYC_FILE_ALREADY_IN_PROGRESS',
  'KYC_HIGH_RISK_NEEDS_EDD_FIRST',
  'KYC_INDIVIDUAL_NEEDS_IDENTIFIERS',
  'KYC_NO_HIGH_RISK_RESULT',
  'KYC_REJECTION_NEEDS_A_REASON',
  'KYC_RERUN_NEEDS_APPROVED',
  'KYC_RUN_SCREENING_NEEDS_SUBMITTED',
  'KYC_SCREENING_NOT_COMPLETED',
  'LAST_ACTIVE_USER_ADMINISTRATOR',
  'LAST_ROLE_WITH_USER_ADMIN',
  'LAST_ROLE_WITH_USER_ADMIN_DELETE',
  'LAST_ROLE_WITH_USER_ADMIN_RETIRE',
  'LAST_USER_ADMIN_GRANT',
  'LEAD_QUALIFICATION_HAS_ITS_OWN_FORM',
  'LEGAL_FIGURE_CAPITAL_BANDS_OUT_OF_ORDER',
  'LEGAL_FIGURE_CARRIES_NO_NUMBER',
  'LEGAL_FIGURE_HAS_NO_ROW_IN_FORCE',
  'LEGAL_FIGURE_IS_NOT_A_WHOLE_NUMBER',
  'LEGAL_HOLD_ALREADY_RELEASED',
  'LEGAL_VALUE_TWO_OWNERS_IN_FORCE',
  'LEGAL_VALUE_WINDOWS_OVERLAP',
  'BROKER_FILING_PROOF_NEEDS_BOTH',
  // OWNER DECISION 242 — the proof of the office's own licence renewal, attached after the filing.
  'BROKER_RENEWAL_PROOF_ALREADY_HELD',
  'BROKER_RENEWAL_NOT_FILED_YET',
  'BROKER_NATURAL_PERSON_ONE_TYPE',
  'BROKER_SCOPE_NAME_EXACTLY_ONE_LINE',
  'LINE_NOT_ON_THE_PROGRAM',
  'MAILBOX_DISCONNECT_FAILED',
  'MAILBOX_NO_REFRESH_TOKEN',
  'MAILBOX_PROVIDER_REJECTED_THE_CODE',
  'MARKETING_CONSENT_NOT_GRANTED',
  'MARKET_NEEDS_A_FINAL_PROGRAM',
  'MASTER_FORM_NEEDS_A_SHARED_LINE',
  'MFA_CODE_INVALID',
  'NATIONAL_ID_REVEAL_NEEDS_PERMISSION',
  'NATURAL_PERSON_BRANCHES_SPAN_TWO_TYPES',
  'NOT_A_REGISTERED_INSURANCE_COMPANY',
  'NOT_THE_ASSIGNED_REVIEWER',
  'OFFBOARDING_CHECKLIST_INCOMPLETE',
  'OFFICE_ADMIN_GRANTS_UNKNOWN',
  'OFFICE_FORM_LINE_DOES_NOT_EXIST',
  'OFFICE_INVITE_IS_THE_OPERATORS',
  'OFFICE_LINES_NOT_IN_CATALOGUE',
  'PASSWORD_DOES_NOT_MEET_POLICY',
  'PASSWORD_RESET_LINK_INVALID',
  'PERIOD_END_BEFORE_START',
  'PERIOD_FIELDS_GO_TOGETHER',
  'PERMISSION_IS_NOT_HELD',
  'PERSON_HOLDS_NO_CBJ_APPROVAL',
  'PERSON_OR_EXISTING_EMPLOYEE',
  'PERSON_RECORD_NEEDS_ITS_OWN_PERMISSION',
  'PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED',
  'POLICY_CHECK_NEEDS_ISSUED',
  'POLICY_EXPIRY_BEFORE_INCEPTION',
  'POLICY_FILTER_OPPORTUNITY_OR_CUSTOMER',
  'POLICY_HAS_NO_DELIVERY',
  'POLICY_HAS_NO_PLACING_OFFICER',
  'POLICY_HAS_NO_SCHEDULE_TO_CHECK',
  'POLICY_ISSUANCE_NEEDS_CONFIRMED_PLACEMENT',
  'POLICY_NEEDS_AN_ACCEPT_DECISION',
  'POLICY_NEEDS_A_SENT_RECOMMENDATION',
  'POLICY_PREMIUM_NEGATIVE',
  'PRIVACY_NOTICE_ALREADY_REVIEWED',
  'PROGRAM_HAS_NO_LINES',
  'PROGRAM_HAS_NO_SOURCE_ASSESSMENT',
  'PROGRAM_NEEDS_AN_APPROVED_ASSESSMENT',
  'PROGRAM_REASSEMBLE_NEEDS_DRAFT',
  'PROSPECT_NEEDS_A_QUALIFIED_LEAD',
  'PROVIDER_DASHBOARD_IS_THE_OPERATORS',
  'QUOTATION_BI_PERIOD_OUT_OF_RANGE',
  'QUOTATION_COMMISSION_RATE_OUT_OF_RANGE',
  'QUOTATION_FIGURE_NEGATIVE',
  'QUOTATION_FILTER_EXACTLY_ONE',
  'QUOTATION_IS_A_SUPERSEDED_VERSION',
  'QUOTATION_NOT_A_CURRENT_VERSION',
  'QUOTATION_NOT_ON_THIS_OPPORTUNITY',
  'QUOTATION_PREMIUM_NOT_POSITIVE',
  'QUOTATION_VERSION_SUPERSEDED',
  'QUOTA_OWNER_OR_BRANCH',
  'RATING_NEEDS_ITS_AS_OF_DATE',
  'RATIONALE_FACTORS_MISSING',
  'RATIONALE_FACTORS_UNKNOWN_KEYS',
  'RATIONALE_FACTOR_REASON_MISSING',
  'RATIONALE_FACTOR_REASON_UNKNOWN',
  'RATIONALE_TOO_SHORT',
  'RECOMMENDATION_BELOW_THRESHOLD',
  'RECOMMENDATION_NEEDS_A_COMPARISON',
  'RECOMMENDATION_NOT_FLAGGED_FOR_CONFLICT',
  'RECONCILE_NEEDS_A_COLLECTED_INVOICE',
  'RECONCILIATION_EXCEPTION_RESOLVED',
  'RECONCILIATION_NEEDS_A_RESUME_STATE',
  'RECORDS_ARE_NOT_BLOCKED',
  'RECORD_IS_DISCARDED',
  'RECORD_NOT_THIS_CUSTOMERS',
  'REFUND_NEEDS_AN_APPLIED_ENDORSEMENT',
  'REFUND_NEEDS_APPROVAL',
  'REGISTERED_COMPANY_NOT_ACTIVE',
  'CLAIM_REGISTRATION_REPLACED_BY_SEND',
  'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
  'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
  'CLAIM_CLOSED_TAKES_NO_CHANGE',
  'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD',
  'CLAIM_CLOSURE_NEEDS_REASON',
  'CLAIM_CLOSURE_WITHOUT_TELLING_NEEDS_REASON',
  'CLAIM_DOCUMENT_ROUTE_REPLACED',
  'CLAIM_NOTICE_CHANNEL_NOT_APPROVED',
  'CLAIM_REOPEN_NOT_CLOSED',
  'BROKER_MOVE_NEW_OFFICE_LETTER_NOT_ACCEPTED',
  'BROKER_MOVE_AUTHORIZATION_FILE_REQUIRED',
  'BROKER_MOVE_LETTER_FILE_REQUIRED',
  'BROKER_MOVE_FILE_TOO_LARGE',
  'BROKER_MOVE_FILE_NOT_PDF_OR_IMAGE',
  'BROKER_MOVE_LINE_UNKNOWN',
  'BROKER_MOVE_INSURER_UNKNOWN',
  'BROKER_MOVE_DATE_IN_FUTURE',
  'BROKER_MOVE_DATES_OUT_OF_ORDER',
  'BROKER_MOVE_ANSWER_NEEDS_DATE',
  'BROKER_MOVE_HELD_POLICY_ALREADY_ENDED',
  'BROKER_MOVE_ARRIVAL_NOT_THIS_CUSTOMER',
  'CO_BROKERAGE_CONDITION_NEEDS_EVIDENCE_OR_REASON',
  'CO_BROKERAGE_SPLIT_NOT_WHOLE',
  'CO_BROKERAGE_SPLIT_IS_FIXED',
  'CO_BROKERAGE_SPLIT_IS_IN_USE',
  'CO_BROKERAGE_SIGNED_DAY_STILL_TO_COME',
  'CO_BROKERAGE_NEEDS_SIGNED_SPLIT',
  'CO_BROKERAGE_POLICY_OF_ANOTHER',
  'CO_BROKERAGE_POLICY_ALREADY_SHARED',
  'CO_BROKERAGE_NEEDS_A_LATER_AGREEMENT',
  'CO_BROKERAGE_POLICY_IS_ISSUED',
  'INCIDENT_OCCURRED_AFTER_DISCOVERY',
  'INCIDENT_TOLD_BEFORE_DISCOVERY',
  'INCIDENT_TOLD_ALREADY_RECORDED',
  'INCIDENT_ERADICATION_OUT_OF_ORDER',
  'INCIDENT_IN_DOUBT_IS_MATERIAL',
  'INCIDENT_LIGHTER_ANSWER_NEEDS_REASON',
  'INCIDENT_CLASSIFICATION_IS_SETTLED',
  'INCIDENT_MATERIAL_NEEDS_NOTICE',
  'INCIDENT_HARM_LIKELY_NEEDS_NOTICE',
  'INCIDENT_HARM_NEEDS_AN_ANSWER',
  'INCIDENT_PEOPLE_CONCERNED_NOT_TOLD',
  'DSR_REQUESTER_NEEDS_NAME_AND_PAPER',
  'DSR_CLOSED_TAKES_NOTHING_MORE',
  'DSR_ANSWER_NEEDS_AN_OUTCOME',
  'DSR_ANSWER_ALREADY_RECORDED',
  'DSR_ANSWER_BEFORE_ITS_DECISION',
  'DSR_TOLD_DAY_OUT_OF_RANGE',
  'DSR_EXTENSION_TOLD_TOO_LATE',
  'DSR_CLOSE_NEEDS_THE_ANSWER',
  'CONSENT_LIST_CHANGED_MEANWHILE',
  'CONSENT_TOLD_BEFORE_WITHDRAWN',
  'CONSENT_TOLD_DAY_OUT_OF_RANGE',
  'CONSENT_TOLD_ALREADY_RECORDED',
  'RISK_ACCEPTED_UNTIL_A_LATER_DAY',
  'RISK_ACCEPTANCE_NEEDS_A_PLAN',
  'RISK_ANSWERED_MEANWHILE',
  'PARTNER_SHARE_MORE_THAN_OWED',
  'PARTNER_SHARE_NOT_OWED_ON_THAT_DAY',
  'PARTNER_SHARE_NOTHING_TO_GIVE_BACK',
  'PARTNER_CHEQUE_NOT_WRITTEN',
  'PARTNER_REFERENCE_ALREADY_RECORDED',
  'PARTNER_INVOICE_ALREADY_RECORDED',
  'PARTNER_PAYMENT_IS_CANCELLED',
  'CO_BROKERAGE_PAPER_NOT_YOURS_TO_ATTACH',
  'CO_BROKERAGE_PAPER_FILE_REQUIRED',
  'CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED',
  'CO_BROKERAGE_CHANGED_SINCE_OPENED',
  'WIND_DOWN_LICENSE_NOT_STOPPED',
  'WIND_DOWN_POLICY_NOT_ON_LIST',
  'WIND_DOWN_OTHER_BROKER_NEEDS_NAME',
  // Module 15 part 3 — the notification officer and his deputy, the yearly risk assessment,
  // and suspicion reports.
  'AML_PROGRAM_FILE_TOO_LARGE',
  'AML_PROGRAM_FILE_NOT_PDF_OR_IMAGE',
  'AML_PROGRAM_DATE_IN_FUTURE',
  'AML_OFFICER_USER_UNKNOWN',
  'AML_OFFICER_ALREADY_IN_POST',
  'AML_OFFICER_AND_DEPUTY_SAME_PERSON',
  'AML_OFFICER_START_BEFORE_CURRENT',
  'AML_OFFICER_CHANGED_SINCE_OPENED',
  'AML_OFFICER_ALREADY_ENDED',
  'AML_OFFICER_END_BEFORE_START',
  'AML_OFFICER_END_FACTS_NEED_END',
  'AML_ASSESSMENT_FILE_REQUIRED',
  'AML_ASSESSMENT_PERIOD_OUT_OF_ORDER',
  'AML_ASSESSMENT_SUBMITTED_BEFORE_APPROVAL',
  'AML_ASSESSMENT_ALREADY_SUBMITTED',
  'SUSPICION_REPORT_NEEDS_DESCRIPTION',
  'SUSPICION_REPORT_CUSTOMER_UNKNOWN',
  'SUSPICION_FILED_NEEDS_REASON',
  'SUSPICION_REPORT_ALREADY_DECIDED',
  'SUSPICION_REPORT_NOT_DECIDED_TO_NOTIFY',
  'SUSPICION_UNIT_NOTICE_NEEDS_HOW',
  'SUSPICION_UNIT_NOTICE_IN_FUTURE',
  'SUSPICION_UNIT_NOTICE_ALREADY_RECORDED',
  // MODULE 15 — know your customer and anti-money-laundering.
  'SCREENING_LIST_AGE_NEEDS_AN_OFFICE',
  'SCREENING_NOT_DONE_REASON_TOO_SHORT',
  'CUSTOMER_HAS_A_BENEFICIAL_OWNER',
  'KYC_COMPANY_NEEDS_OWNER_OR_REASON',
  'SCREENING_COVERAGE_CUSTOMER_HAS_NO_FILE',
  'NATIONAL_LIST_FILE_REQUIRED',
  'NATIONAL_LIST_FILE_TOO_LARGE',
  'NATIONAL_LIST_FILE_NOT_READABLE',
  'NATIONAL_LIST_FILE_HAS_NO_NAMES',
  'NATIONAL_LIST_ISSUE_DATE_IN_FUTURE',
  'NATIONAL_LIST_IMPORT_NOT_AWAITING_PUBLICATION',
  'PEP_DECLARATION_YES_NEEDS_WHO_AND_WHERE',
  'PEP_DECLARATION_DATE_IN_FUTURE',
  'RISK_REVIEW_NEXT_DATE_BEYOND_TWO_YEARS',
  'RISK_REVIEW_NEXT_DATE_IN_PAST',
  'RISK_REVIEW_FILE_HAS_NO_RATING',
  'CLAIM_REOPEN_NEEDS_REASON',
  'CLAIM_ALREADY_SENT_TO_COMPANY',
  'CLAIM_DATE_IN_FUTURE',
  'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
  'CLAIM_PAPERS_ASKED_NEEDS_WHAT',
  'CLAIM_NOT_WITH_COMPANY',
  'CLAIM_PAPER_NEEDS_TITLE',
  'CLAIM_PAPER_FILE_TOO_LARGE',
  'CLAIM_PAPER_NOT_PDF_OR_IMAGE',
  'CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE',
  'INSURER_NEEDS_CATALOGUE_OR_BOTH_NAMES',
  'RETENTION_PERIOD_BELOW_LEGAL_MINIMUM',
  'DSR_BLOCKED_RECORDS_STOP_ERASURE',
  'COMMUNICATION_CHANNEL_IS_NOT_HIS',
  'COMMUNICATION_CHANNEL_MISSING',
  'COMMUNICATION_LANGUAGE_IS_NOT_HIS',
  'RECOMMENDATION_NEEDS_APPROVAL_FIRST',
  'RECOMMENDATION_NEEDS_DISCLOSURE_FIRST',
  'CLAIM_LOSS_BEFORE_COVER',
  'CLAIM_LOSS_AFTER_COVER',
  'CLAIM_LOSS_OUTSIDE_COVER',
  'CLAIM_NOT_SENT_YET',
  'CLAIM_DECISION_NEEDS_KIND',
  'CLAIM_DECISION_NEEDS_DATE',
  'CLAIM_DECISION_NEEDS_AMOUNT',
  'CLAIM_REFUSAL_HAS_NO_AMOUNT',
  'CLAIM_DECISION_NEEDS_COMPANY_REASON',
  'CLAIM_DECISION_CORRECTION_NEEDS_REASON',
  'CLAIM_DECISION_ALREADY_CORRECTED',
  'CLAIM_CUSTOMER_TOLD_NEEDS_DECISION',
  'CLAIM_NOTICE_NEEDS_TIME',
  'CLAIM_NOTICE_NEEDS_CHANNEL',
  // Module 11 — the life of a record.
  'RECORD_IS_BLOCKED',
  'BLOCKED_RECORD_IS_NOT_CHANGED',
  'CUSTOMER_IDENTITY_ERASED',
  'CUSTOMER_IS_NOT_BLOCKED',
  'CUSTOMER_NOT_DUE_FOR_ERASURE',
  // Module 18, left from module 11 (owner decision 242/1): a lead who never became a customer.
  'LEAD_NOT_DUE_FOR_ERASURE',
  // … and no customer is made from the prospect file of a lead who was erased.
  'PROSPECT_OF_AN_ERASED_LEAD',
  'DISPOSAL_NAMES_NO_RECORD',
  'DISPOSAL_RECORD_ALREADY_NAMED',
  'DISPOSAL_ITEM_ALREADY_SETTLED',
  'DISPOSAL_IS_WAITING',
  'DISPOSAL_IS_NOT_APPROVED',
  'BACKUP_DATE_IN_THE_FUTURE',
  'BACKUP_REQUEST_ALREADY_DECIDED',
  'BACKUP_REFUSAL_NEEDS_A_REASON',
  'CLAIM_NOTICE_NEEDS_WHAT_WAS_TOLD',
  'CLAIM_REASSIGN_NEEDS_EMPLOYEE',
  'CLAIM_REASSIGN_NEEDS_REASON',
  'CLAIM_REASSIGN_EMPLOYEE_NOT_ACTIVE',
  'CLAIM_ALREADY_WITH_THAT_EMPLOYEE',
  'CLAIM_HANDOVER_NEEDS_FROM',
  'CLAIM_ADJUSTER_NEEDS_NAME',
  'CLAIM_REQUIRED_PAPER_NEEDS_LINE',
  'CLAIM_REQUIRED_PAPER_DUPLICATE',
  'LEGAL_VALUE_CODE_IS_REFERENCE_ONLY',
  'REGISTERING_AN_ORGANIZATION_IS_THE_OPERATORS',
  'CALENDAR_OWNER_REQUIRED',
  'WORKING_WEEK_HAS_NO_WORKING_DAY',
  'WORKING_WEEK_EFFECTIVE_FROM_IN_PAST',
  'DURATION_STATED_BY_AN_ARTICLE',
  'DURATION_BELOW_ITS_FLOOR',
  'HOLIDAY_ENDS_BEFORE_IT_STARTS',
  'HOLIDAY_ALREADY_OFFICIAL',
  'HOLIDAY_NOT_FOUND',
  'HOLIDAY_ALREADY_ENDED',
  'OFFICE_HOLIDAY_NAME_MUST_BE_ARABIC',
  'REGULATORY_SLA_NEEDS_ITS_INSTRUMENT',
  'REGULATORY_SLA_NEEDS_PERMISSION',
  'REMARKETING_NEEDS_A_TRIGGER',
  'REMITTANCE_NEEDS_A_COLLECTION',
  'REMITTANCE_NEEDS_RECONCILIATION',
  'RENAME_IS_EMPTY',
  'RENEWAL_CASE_IS_CLOSED',
  // MODULE 18 — renewal. Sorted with their neighbours; each is thrown in `renewal.service.ts`
  // except the last two, which are the request's (`rfq.service.ts`) and art. 15/د's.
  'RENEWAL_DATE_IN_FUTURE',
  'RENEWAL_ENDS_BY_ITS_OUTCOME',
  'RENEWAL_HAS_NO_NEW_POLICY',
  'RENEWAL_HAS_A_NEW_POLICY',
  'RENEWAL_NOTICE_TERMS_NOT_READABLE',
  'RENEWAL_INTENT_NOT_RECEIVED_YET',
  'RENEWAL_LOST_NEEDS_A_REASON',
  'RENEWAL_LOST_OTHER_NEEDS_A_NOTE',
  'RENEWAL_NEEDS_REASON_FOR_NO_NEW_QUOTATIONS',
  'RENEWAL_NOTICE_CHANNEL_NOT_APPROVED',
  'RENEWAL_OUTCOME_ALREADY_RECORDED',
  'RENEWAL_REQUEST_CHANGED_MEANWHILE',
  'RENEWAL_REQUEST_OUT_OF_ORDER',
  'RENEWAL_STATEMENT_IS_WITHDRAWN_WITH_A_REASON',
  'RENEWAL_STATEMENT_NOT_STANDING',
  'POLICY_END_NOTICE_ALREADY_SENT_TODAY',
  'POLICY_END_NOTICE_NEEDS_ADDRESS',
  'POLICY_END_NOTICE_NEEDS_MAILBOX',
  'POLICY_END_NOTICE_NOT_SENT',
  'POLICY_HAS_NO_END_DATE_TO_TELL',
  'LINE_NOT_ON_THE_RENEWAL',
  'A15D_GROUP_MEDICAL_YEARS_USED_UP',
  'INSURER_VIOLATION_POLICY_NOT_THIS_INSURERS',
  'INSURER_VIOLATION_NOTICE_NOT_DUE_YET',
  'INSURER_VIOLATION_ALREADY_RECORDED_FOR_POLICY',
  'RETENTION_CASE_CANNOT_BE_CLOSED',
  'RETENTION_ITEM_ALREADY_CONFIRMED',
  'RETENTION_ITEM_IS_CONFIRMED',
  'RETENTION_PERIOD_NOT_CONFIRMED',
  'RETIRED_UNIT_CANNOT_BE_RENAMED',
  'REVEAL_NEEDS_A_JUSTIFICATION',
  'RFQ_PARENT_OPPORTUNITY_IS_CLOSED',
  'ROLE_ALREADY_DELETED',
  'ROLE_BRANCHES_NEED_AN_INSURANCE_TYPE',
  'ROLE_BRANCH_OUTSIDE_ITS_TYPE',
  'ROLE_IS_DEFINED_BY_THE_PLATFORM',
  'ROLE_SCOPE_EXCLUDES_THIS_LINE',
  'SCREENING_ASSIGNEE_DOES_NOT_EXIST',
  'SCREENING_ASSIGNEE_IS_INACTIVE',
  'SCREENING_CANNOT_ESCALATE_TO_YOURSELF',
  'SCREENING_CASE_IS_SOMEBODY_ELSES',
  'SCREENING_CASE_TRANSITION_REFUSED',
  'SCREENING_DECISION_NEEDS_A_PICKED_UP_CASE',
  'SCREENING_ESCALATION_TARGET_UNUSABLE',
  'SCREENING_PROPOSAL_NEEDS_A_PICKED_UP_CASE',
  'SELF_SIGNUP_IS_CLOSED',
  'SERVICE_REQUEST_ALREADY_IN_THAT_STATE',
  'SERVICE_REQUEST_ALREADY_STARTED',
  'SERVICE_REQUEST_CANNOT_BE_REASSIGNED',
  'SHORTLISTED_INSURERS_DO_NOT_EXIST',
  'SHORTLIST_IS_EMPTY',
  'SLA_POLICY_NOT_IN_FORCE',
  'SLA_SOURCE_CHANGE_NEEDS_PERMISSION',
  'STATEMENT_BATCH_TOO_LARGE',
  'STATEMENT_DUPLICATE_LINE',
  'SUBMISSION_NOT_ON_THIS_REQUEST',
  'SUMMARY_NEEDS_AN_ISSUED_POLICY',
  'TEAM_PERFORMANCE_IS_A_MANAGERS',
  'THRESHOLD_LOCKED_AFTER_SEND',
  'THRESHOLD_NEGATIVE',
  'TRANSFER_DESTINATION_MUST_BE_ABROAD',
  'UNIT_ALREADY_RETIRED',
  'UNIT_IS_NOT_RETIRED',
  'UNKNOWN_BRANCH',
  'UNKNOWN_DEPARTMENT',
  'UNKNOWN_EMPLOYEE',
  'UNKNOWN_HOLIDAY_OCCASION',
  'UNKNOWN_PERMISSION_CODES',
  'UNKNOWN_ROLE_ID',
  'UNKNOWN_ROLE_IDS',
  'VENDOR_HAS_NO_SCHEDULED_REVIEW',
  'VENDOR_NOT_READY_FOR_A_DATA_SHARE',
  'VENDOR_NOT_TERMINATED_YET',
  'VENDOR_TERMINATION_NEEDS_ATTESTATION',
  'WATCHLIST_GENERATION_IS_EMPTY',
  'WATCHLIST_ONLY_SUPERSEDED_ROLLS_BACK',
  'WORKFLOW_ALREADY_IN_THAT_STATUS',
  'WORKFLOW_TRANSITION_NOT_ALLOWED',
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // INTERNAL AUDIT PERIOD — §3 finding 8. The period became two dates, and these are the two
  // ways a caller can hand over something that is not a period.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * One bound without the other. ⚠️ The database CHECK refuses this too and stays — what it
   * cannot do is tell the reader WHICH box to fill, and a `check_violation` surfacing as
   * «حدث خطأ ما» over a form with one empty date on it is the defect decision 172 #3 exists for.
   */
  'AUDIT_PERIOD_NEEDS_BOTH_BOUNDS',
  /** The end is before the start, which renders as a range running backwards. */
  'AUDIT_PERIOD_ENDS_BEFORE_IT_STARTS',
  'RECORD_PAPER_TOO_LARGE',
  'RECORD_PAPER_NOT_PDF_OR_IMAGE',
  'COMPLAINT_COMPLAINANT_NAME_REQUIRED',
  'COMPLAINT_LEVEL_NOT_HIGHER',
  'COMPLAINT_LEVEL_MOVE_IN_FUTURE',
  'COMPLAINT_LEVEL_MOVE_BEFORE_COMPLAINT',
  'COMPLAINT_LEVEL_MOVE_PAPER_REQUIRED',
  'COMPLAINT_LEVEL_CHANGED_SINCE_OPENED',
  'SERVICE_REQUEST_ALREADY_WITH_THAT_EMPLOYEE',
  'SERVICE_REQUEST_ASSIGNEE_NOT_ACTIVE',
  'SERVICE_REQUEST_REASSIGN_NEEDS_REASON',
  'SERVICE_REQUEST_CHANGED_SINCE_OPENED',
  'REGULATORY_DATE_IN_FUTURE',
  'REGULATORY_YEAR_OUT_OF_RANGE',
  'TRAINING_COURSE_NOT_OVER_YET',
  'TRAINING_COURSE_DATES_OUT_OF_ORDER',
  'TRAINING_COURSE_HOURS_NOT_POSITIVE',
  'TRAINING_EMPLOYEE_UNKNOWN',
  'TRAINING_COURSE_ALREADY_WITHDRAWN',
  'REGULATOR_SUBMISSION_PAPER_REQUIRED',
  'REGULATOR_YEAR_END_NOT_A_DAY',
  'INSURER_VIOLATION_INSURER_UNKNOWN',
  'INSURER_VIOLATION_NOTICE_DATES_REQUIRED',
  'INSURER_VIOLATION_NOTICE_NOT_LATE',
  'INSURER_VIOLATION_REPORTED_BEFORE_KNOWN',
  'INSURER_VIOLATION_ALREADY_REPORTED',
  'DAILY_REPORT_DAY_NOT_OVER',
  'EXTENSION_NEEDS_MONTHS',
  'OFFICE_EXPORT_EMPTIED_BY_ERASURE',
  // Owner decision 242/3: the copy's file was deleted the night its period ended.
  'OFFICE_EXPORT_FILE_DELETED_AT_END_OF_PERIOD',
  'OFFICE_EXPORT_DAYS_OUT_OF_RANGE',
  'OFFICE_EXPORT_NO_LONGER_AVAILABLE',
  'OFFICE_EXPORT_NOT_READY',
  'OFFICE_EXPORT_ALREADY_RUNNING',
  'OFFICE_EXPORT_NEEDS_A_REASON',
  'DSR_COPY_NEEDS_A_CUSTOMER',
  'DSR_COPY_IS_FOR_ACCESS_ONLY',
  'DSR_IDENTITY_NOT_VERIFIED_YET',
  'DSR_CONSENT_NOT_OF_THIS_REQUEST',
  'DSR_NO_CONSENT_WITHDRAWN',
  'DSR_MARKETING_CONSENT_STANDS',
  'DSR_ERASURE_NOT_DONE_YET',
  'DSR_OUTCOME_NEEDS_A_REASON',
  'EXTENSION_BEYOND_CONSENT',
  'EXTENSION_CONSENT_OF_ANOTHER_CUSTOMER',
  'EXTENSION_CONSENT_NOT_USABLE',
  'CONSENT_PERIOD_ONLY_FOR_LONGER_KEEPING',
  'CONSENT_LONGER_KEEPING_IS_FOR_A_CUSTOMER',
  'CONSENT_LONGER_KEEPING_NEEDS_A_PERIOD',
  'CONSENT_LONGER_KEEPING_NEEDS_A_PURPOSE',
  'DPIA_CHANGED_SINCE_OPENED',
  'DPIA_IS_CLOSED',
  'DPIA_BOXES_STILL_EMPTY',
  'DPIA_NOT_CLOSED_YET',
  'DPIA_ROW_ALREADY_SIGNED',
  'DPIA_NO_RECOMMENDATION_YET',
  'DPIA_RECOMMENDATION_REQUIRED',
  'DPIA_ROW_TAKES_NO_TEXT',
  'DPIA_SIGNER_ALREADY_SIGNED',
  // Module 18, left from module 11 (owner decision 242/5, 242/6, 242/7): the officer's row, a new
  // assessment from a closed one, and a copy of his data that was handed over.
  'DPIA_OFFICER_ROW_IS_THE_OFFICERS',
  'DPIA_NO_OFFICER_RECORDED',
  'DPIA_OFFICER_HAS_NO_ACCOUNT',
  'DPIA_OFFICER_SIGNS_ON_PAPER',
  'DPIA_OFFICER_SIGNS_HIMSELF',
  'DPIA_COPY_NEEDS_A_CLOSED_ONE',
  'DPO_ACCOUNT_IS_FOR_AN_INSIDE_OFFICER',
  'DPO_ACCOUNT_NOT_FOUND',
  'DSR_COPY_NOT_YET_HANDED_OVER',
  'DSR_COPY_HAND_OVER_NOT_WRITTEN',
  'DSR_COPY_HAND_OVER_NOTE_TOO_SHORT',
  'DSR_COPY_NOTE_IS_FOR_ACCESS_ONLY',
  'INCIDENT_MOMENT_NEEDS_THE_HOUR',
  'INCIDENT_DISCOVERY_AFTER_REPORT',
  'INCIDENT_DISCOVERY_ALREADY_RECORDED',
  'INCIDENT_DISCOVERY_AFTER_NOTICE',
  'INCIDENT_NOTICE_BEFORE_DISCOVERY',
  'INCIDENT_REGULATOR_HAS_NO_NOTICE',
  'INCIDENT_SUBJECTS_HAVE_NO_NOTICE',
  // MODULE 9 — the notice of a cheque received is not the paper of every cheque.
  'CHEQUE_NOTICE_IS_FOR_RECEIVED_ONES',
  'CHEQUE_COLLECTED_HAS_A_RECEIPT',
  // MODULE 9 — the settlement of commission, its tax documents, and a fee from the customer.
  'COMMISSION_SETTLEMENT_NOTHING_TO_RECEIVE',
  'COMMISSION_SETTLEMENT_CHANGED_MEANWHILE',
  'COMMISSION_SETTLEMENT_HAS_NO_DIFFERENCE',
  'COMMISSION_SETTLEMENT_NOT_PAID_YET',
  'COMMISSION_SETTLEMENT_IS_CLOSED',
  'COMMISSION_RECEIPT_ALREADY_RECORDED',
  'COMMISSION_INVOICE_ALREADY_RECORDED',
  'COMMISSION_CREDIT_NOTE_NOT_ASKED_FOR',
  'COMMISSION_TAX_DOCUMENT_NUMBER_TAKEN',
  'TAX_DOCUMENT_DAY_STILL_TO_COME',
  'CUSTOMER_FEE_LOOKS_REPEATED',
  // MODULE 14
  'COMMISSION_SETTLEMENT_HAS_A_PAYMENT',
  'COMMISSION_SETTLEMENT_HAS_A_TAX_DOCUMENT',
  'COMMISSION_SETTLEMENT_IS_WITHDRAWN',
  'INVOICE_ENDORSEMENT_ADDED_NO_PREMIUM',
  'REMITTANCE_TAKEN_OFF_THE_COMMISSION',
  'PREMIUM_TO_OFFICE_DAY_NOT_COME',
  'PREMIUM_TO_OFFICE_NOTHING_LEFT',
  'PREMIUM_TO_OFFICE_NEEDS_MATCHING',
  'PREMIUM_TO_OFFICE_BEFORE_IT_CAME_IN',
  'VOUCHER_IS_CANCELLED',
  'VOUCHER_CANCELLATION_ALREADY_ASKED',
  'VOUCHER_CANCELLATION_ALREADY_ANSWERED',
  'VOUCHER_CANCELLATION_REFUSAL_NEEDS_A_REASON',
  'VOUCHER_IS_ON_A_BANK_STATEMENT',
  'VOUCHER_WENT_BY_A_CHEQUE',
  'VOUCHER_USED_HIS_BALANCE',
  'VOUCHER_FOLLOWED_BY_A_TRANSFER',
  'VOUCHER_FOLLOWED_BY_A_SETTLEMENT',
  'VOUCHER_HAS_AN_OPEN_DIFFERENCE',
  'VOUCHER_DEBT_WAS_CLOSED',
  'VOUCHER_REST_WAS_CARRIED',
  'VOUCHER_MONEY_WENT_ON',
  'LEDGER_ACCOUNT_IN_USE_KEEPS_ITS_PLACE',
  'LEDGER_ACCOUNT_HAS_ACCOUNTS_UNDER_IT',
  'LEDGER_ACCOUNT_A_RULE_NAMES_IT',
  'LEDGER_ACCOUNT_PARENT_IS_RETIRED',
  'LEDGER_CHART_FILE_MISSING',
  'LEDGER_CHART_FILE_NOT_READABLE',
  'LEDGER_CHART_HEADINGS_NOT_FOUND',
  'LEDGER_CHART_HAS_NO_ROWS',
  'LEDGER_CHART_HAS_TOO_MANY_ROWS',
  'LEDGER_ACCOUNT_CODE_TAKEN',
  'LEDGER_ACCOUNT_IN_USE_IS_RETIRED',
  'LEDGER_ACCOUNT_PARENT_OF_ANOTHER_KIND',
  'LEDGER_ACCOUNT_PARENT_TAKES_ENTRIES',
  'LEDGER_ACCOUNT_UNDER_ITSELF',
  'LEDGER_ACCOUNT_UNKNOWN',
  'LEDGER_RULE_NEEDS_TWO_ACCOUNTS',
  'LEDGER_RULE_NEEDS_TWO_DIFFERENT_ACCOUNTS',
  'LEDGER_ACCOUNT_TAKES_NO_ENTRIES',
  'LEDGER_LINE_HAS_ONE_SIDE',
  'LEDGER_ENTRY_DOES_NOT_BALANCE',
  'LEDGER_REVERSAL_BEFORE_ITS_ENTRY',
  'LEDGER_REVERSAL_ALREADY_ASKED',
  'LEDGER_REFUSAL_NEEDS_A_REASON',
  'LEDGER_PERIOD_IS_CLOSED',
  'LEDGER_REQUEST_ALREADY_ANSWERED',
  'LEDGER_ENTRY_ALREADY_REVERSED',
  'LEDGER_ENTRY_IS_NOT_REVERSED',
  'LEDGER_ENTRY_FOLLOWS_ANOTHER',
  'LEDGER_REVERSAL_WOULD_REPEAT',
  'LEDGER_YEAR_DAYS_ARE_WRONG',
  'LEDGER_YEAR_OVERLAPS',
  'LEDGER_YEAR_HAS_ENTRIES',
  'LEDGER_MONTH_HAS_NOT_ENDED',
  'LEDGER_MONTH_IS_CLOSED',
  'LEDGER_MONTHS_CLOSE_IN_ORDER',
  'LEDGER_MONTH_CLOSES_WITH_ITS_YEAR',
  'LEDGER_YEAR_IS_CLOSED',
  'LEDGER_YEAR_HAS_NOT_ENDED',
  'LEDGER_EARLIER_YEAR_IS_OPEN',
  'LEDGER_YEAR_CLOSES_TO_EQUITY',
  'LEDGER_ONLY_LAST_MONTH_REOPENS',
  'LEDGER_CLOSING_WITH_WAITING_NEEDS_A_REASON',
  'LEDGER_PERIOD_CHANGED_MEANWHILE',
  'LEDGER_RANGE_ENDS_BEFORE_IT_BEGINS',
  // Closing stage 1 — the office's forms and what is filled in them.
  'APPLICATION_ALREADY_CLOSED',
  'APPLICATION_CANNOT_BE_REOPENED',
  'APPLICATION_CHANGED_MEANWHILE',
  'APPLICATION_DRAFT_ALREADY_OPEN',
  'APPLICATION_FILE_CORRECTION_NEEDS_REASON',
  'APPLICATION_FORM_NOT_OFFERED_HERE',
  'APPLICATION_HAS_NO_SIGNED_COPY',
  'APPLICATION_IS_NOT_A_DRAFT',
  'APPLICATION_NOTHING_TO_CORRECT',
  'APPLICATION_NOT_WHOLE',
  'APPLICATION_SENT_BEFORE_FINISHED',
  'APPLICATION_SHARES_NOT_A_HUNDRED',
  'APPLICATION_SHARE_NEEDS_CONSENT',
  'APPLICATION_SIGNED_BEFORE_FINISHED',
  'APPLICATION_WAS_SENT_TO_A_COMPANY',
  'GATE_TAKES_NO_SIGNED_PAPER',
  'RFQ_APPLICATION_REOPENED_MEANWHILE',
  'FORM_ANSWER_DAY_STILL_TO_COME',
  'FORM_ANSWER_NOT_A_CHOICE',
  'FORM_ANSWER_NOT_A_DAY',
  'FORM_ANSWER_NOT_A_NUMBER',
  'FORM_ANSWER_TOO_LONG',
  'FORM_BOX_IS_NOT_OF_THIS_FORM',
  'FORM_TOP_GRADE_NEEDS_PERMISSION',
  'OFFICE_FORM_CHANGED_MEANWHILE',
  'OFFICE_FORM_CHOICE_NEEDS_OPTIONS',
  'OFFICE_FORM_COLUMN_HAS_NO_TABLE',
  'OFFICE_FORM_FIELD_HAS_NO_GRADE',
  'OFFICE_FORM_FILE_MISSING',
  'OFFICE_FORM_GRADE_TOO_LOOSE',
  'OFFICE_FORM_HAS_NO_FIELD',
  'OFFICE_FORM_HAS_OPEN_MARKS',
  'OFFICE_FORM_HEALTH_NOT_ASKED',
  'OFFICE_FORM_ITEM_DROPPED',
  'OFFICE_FORM_ITEM_HAS_NO_NAME',
  'OFFICE_FORM_ITEM_TWICE',
  'OFFICE_FORM_MEANING_TWICE',
  'OFFICE_FORM_MEANING_UNKNOWN',
  'OFFICE_FORM_NOTHING_TO_COPY',
  'OFFICE_FORM_NOT_SWITCHED_ON',
  'OFFICE_FORM_OPERATION_NEEDS_BOXES',
  'OFFICE_FORM_OPERATION_NEEDS_ONE',
  'OFFICE_FORM_REVIEW_ALREADY_OPEN',
  'OFFICE_FORM_TOO_LONG',
  'OFFICE_FORM_VERSION_IN_USE',
  // CLOSING STAGE 1 — third parties, sharing, destruction, and the papers of their operations.
  'OPERATION_FORM_IS_MISSING',
  'OPERATION_FORM_CHANGED_MEANWHILE',
  'OPERATION_FORM_ANSWER_NOT_TAKEN',
  'OPERATION_FORM_BOX_IS_EMPTY',
  'OPERATION_PAPER_NEEDS_ITS_RECORD_PERMISSION',
  'OPERATION_PAPER_IS_FILLED_ON_ITS_SCREEN',
  'OPERATION_PAPER_IS_SIGNED',
  'OPERATION_PAPER_IS_NOT_FINISHED',
  'OPERATION_PAPER_CHANGED_MEANWHILE',
  'VENDOR_RELATIONSHIP_HAS_ENDED',
  'VENDOR_ASSESSMENT_WAITS_FOR_ITS_ANSWER',
  'VENDOR_ASSESSMENT_NEEDS_ANOTHER_PERSON',
  'VENDOR_ASSESSMENT_ALREADY_DECIDED',
  'VENDOR_CONTRACT_AFTER_A_REFUSAL',
  'VENDOR_REVIEW_DAY_IS_AHEAD',
  'VENDOR_RETURN_PROOF_IS_FILED',
  'SUB_PROCESSOR_NEEDS_ANOTHER_PERSON',
  'SUB_PROCESSOR_ALREADY_ANSWERED',
  'AGREEMENT_SIGNING_DAY_IS_AHEAD',
  'AGREEMENT_ENDS_BEFORE_ITS_SIGNING',
  'AGREEMENT_MISSING_CLAUSES_NEED_A_REASON',
  'DATA_SHARING_NOTHING_WAS_ASKED',
  'DATA_SHARING_ANSWERED_BY_WHO_ASKED',
  'DATA_SHARING_NEEDS_A_SAFE_WAY',
  'DATA_SHARING_HAS_NO_FORM',
  'DATA_SHARING_NEEDS_ITS_CONSENT',
  'DATA_SHARING_WAITS_FOR_ITS_ANSWER',
  'REGULATOR_REQUEST_IS_NOT_VERIFIED',
  'DESTRUCTION_NEEDS_THE_PARTYS_CERTIFICATE',
  'DESTRUCTION_DAY_IS_NOT_POSSIBLE',
  'CERTIFICATE_ALREADY_ISSUED',
  'CERTIFICATE_NEEDS_ANOTHER_SIGNER',
  'CERTIFICATE_ALREADY_SIGNED_TWICE',
  'CERTIFICATE_NEEDS_ITS_SECOND_SIGNATURE',
  // Closing stage 1 — the office's standards and procedures.
  'OFFICE_STANDARD_NOT_ISSUED',
  'OFFICE_STANDARD_DAY_STILL_TO_COME',
  'OFFICE_STANDARD_DAY_BEFORE_THE_LAST',
  'OFFICE_STANDARD_CHANGED_MEANWHILE',
  'OFFICE_STANDARD_NOT_IN_FORCE',
  'PRIVACY_REPORT_ISSUED_TODAY',
  // Closing stage 1, part 3 — the privacy rounds, the samples, temporary permissions and requests for access.
  'PRIVACY_ROUND_FAULT_NEEDS_FINDINGS',
  'PRIVACY_ROUND_NEEDS_A_BRANCH',
  'PRIVACY_ROUND_NEEDS_A_DEPARTMENT',
  'PRIVACY_SAMPLE_HAS_NO_PERIOD',
  'PRIVACY_SAMPLE_ALREADY_DRAWN',
  'PRIVACY_SAMPLE_FAULT_NEEDS_A_NOTE',
  'PRIVACY_SAMPLE_ITEM_ALREADY_CHECKED',
  'TEMPORARY_MANAGER_GRANTS_HIMSELF',
  'TEMPORARY_PERMISSION_CANNOT_OUTLAST',
  'TEMPORARY_PERMISSION_TO_ONESELF',
  'TEMPORARY_PERMISSION_NOT_OF_AN_OFFICE',
  'TEMPORARY_PERMISSION_DAY_HAS_PASSED',
  'TEMPORARY_PERMISSION_HAS_NO_LONGEST',
  'TEMPORARY_PERMISSION_TOO_LONG',
  'TEMPORARY_PERMISSION_NEEDS_AN_OPEN_ACCOUNT',
  'TEMPORARY_PERMISSION_ALREADY_HELD',
  'TEMPORARY_PERMISSION_HAS_ENDED',
  'ACCESS_REQUEST_IS_ROLES_OR_PERMISSIONS',
  'ACCESS_REQUEST_ASKER_HAS_NO_DEPARTMENT',
  'ACCESS_REQUEST_FOR_ONESELF',
  'ACCESS_REQUEST_OF_ANOTHER_DEPARTMENT',
  'ACCESS_REQUEST_PERMISSIONS_NEED_A_DAY',
  'ACCESS_REQUEST_ALREADY_WAITS',
  'ACCESS_REQUEST_NEEDS_AN_ACCOUNT',
  'ACCESS_REQUEST_ANSWERED_BY_ITS_OWN',
  'ACCESS_REQUEST_ROLE_IS_NOT_IN_USE',
  'ACCESS_REQUEST_ROLE_ALREADY_HELD',
  'ACCESS_REQUEST_ALREADY_ANSWERED',
  'STAFF_ACCESS_ALREADY_LOOKED_AT',
  'ACCESS_REVIEW_HAS_OPEN_ITEMS',
  'ACCESS_REVIEW_ALREADY_CLOSED',
  'SYSTEM_QUESTION_CANNOT_BE_REMOVED',
  'QUESTION_COMES_BEFORE_WHAT_OPENS_IT',
  'QUESTIONNAIRE_NOT_READABLE',
  'QUESTION_NEEDS_TWO_DIFFERENT_OPTIONS',
  'QUESTIONNAIRE_CHANGED_MEANWHILE',
  'FOREIGN_PAYMENT_NEEDS_ITS_AMOUNT',
  'EXCHANGE_DIFFERENCE_NOT_SEEN',
  'CURRENCY_HELD_IS_LESS',
  'CURRENCY_EXCHANGE_RECORDED',
  'PARTNER_CHEQUE_IS_IN_DINARS',
  'CARRIED_PAYMENT_ALREADY_ASKED',
  'CARRIED_PAYMENT_ALREADY_ANSWERED',
  'CARRIED_PAYMENT_REFUSAL_NEEDS_A_REASON',
  'CARRIED_PAYMENT_NEEDS_APPROVAL',
  'CARRIED_PAYMENT_ALREADY_PAID',
  'CARRIED_PAYMENT_BEFORE_IT_WAS_CARRIED',
  'CARRIED_PAYMENT_NEEDS_A_CARRIED_PREMIUM',
  'CARRIED_PAYMENT_IS_IN_DINARS',
  'CARRIED_PAYMENT_NOTHING_LEFT',
  'REMITTANCE_MONEY_WENT_TO_THE_OFFICE',
  'LEDGER_ENTRY_ONE_TYPE_OR_SHARED',
  'LEDGER_SHARE_IS_NOTHING',
  'LEDGER_OPENING_NEEDS_THE_CHART',
  'LEDGER_OPENING_HAS_NO_AMOUNTS',
  'LEDGER_OPENING_ALREADY_ASKED',
  'LEDGER_OPENING_STANDS_ALREADY',
  'LEDGER_REOPENING_ALREADY_ASKED',
  'LEDGER_ANSWER_NEEDS_ITS_CODE',
  'POLICY_CORRECTION_NEEDS_A_DIFFERENCE',
  'PORTAL_POLICY_IS_CORRECTED_BY_ITS_COMPANY',
  'CODE_NOT_FOR_THE_PROVIDER',
  'INSURER_COMPANY_IS_SUSPENDED',
] as const;

export type DomainRefusalCode = (typeof DOMAIN_REFUSAL_CODES)[number];

/**
 * The shape a coded refusal puts on the wire.
 *
 * ⛔ `message` STAYS, and stays a string. Three things read the api's `message` structurally and
 * none is a reader: `api-client.ts` discriminates on `Array.isArray`, `actionErrorText` withholds
 * it on that basis, and `complaints.spec.ts` asserts the raw text never renders. `code` and
 * `params` are ADDITIVE, which is the same bargain decision 172's `fields` struck.
 */
export interface DomainRefusalBody {
  code: DomainRefusalCode;
  message: string;
  /**
   * What the web's sentence needs in its slots.
   *
   * ⛔ ARABIC VALUES WHERE THE SLOT IS A WORD A READER SEES — a state's name, the thing that is
   * missing. The api has those: `ENUM_LABEL`-style Arabic lives in the web, but a STATE's Arabic
   * name does not, so a site passing one must pass the enum MEMBER and let the web map it. Which
   * is why `state` is its own field rather than a free slot.
   */
  params?: Readonly<Record<string, string | number>>;
}

/**
 * Build a coded refusal body.
 *
 * ⚠️ A FUNCTION rather than a convention, so that `tsc` refuses an undeclared code at the throw
 * site. A bare object literal would be structurally compatible with anything.
 */
export function refusal(
  code: DomainRefusalCode,
  message: string,
  params?: Readonly<Record<string, string | number>>,
): DomainRefusalBody {
  return params === undefined ? { code, message } : { code, message, params };
}
