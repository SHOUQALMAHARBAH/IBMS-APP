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
  // LEGACY IMPORT — her second named family. Eight refusals, and every one is a fact about the
  // FILE the broker just uploaded, which is why not one of them can share a sentence.
  // ─────────────────────────────────────────────────────────────────────────────────────────────
  'IMPORT_MAPPING_MISSING_COLUMN',
  'IMPORT_MAPPING_COLUMN_NOT_IN_FILE',
  'IMPORT_FILE_HAS_NO_DATA_ROWS',
  'IMPORT_FILE_TOO_MANY_ROWS',
  'IMPORT_FILE_TOO_LARGE',
  'IMPORT_MAPPING_VALUE_EMPTY',
  'IMPORT_MAPPING_NOT_AN_OBJECT',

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
