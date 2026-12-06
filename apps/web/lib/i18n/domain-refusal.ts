import type { TranslationKey } from './translations';

/**
 * 🔴 ONE ARABIC SENTENCE PER DOMAIN REFUSAL — OWNER DECISIONS 178 AND 180.
 *
 * ## WHAT THIS CLOSES
 *
 * After message 62 took the api's English off every screen, a refusal the server knows the reason
 * for arrived as «حدث خطأ ما — حاول مرة أخرى.». Measured 30 November 2026: **460 refusals in 417
 * groups** reach a broker that way. Decision 180 ruling 1 makes the sentences the engineer's, per
 * site: read when and where the refusal fires, and say what happened AND what the broker does
 * next. ⛔ Never a filler sentence, never an id or a field name.
 *
 * Every sentence written under that ruling is recorded in `docs/arabic-written-by-engineer.md`.
 *
 * ## THE CODE IS THE KEY, AND THAT IS THE WHOLE DESIGN
 *
 * `apps/api/src/common/domain-refusal-codes.ts` declares the codes; this file maps each to a
 * sentence. ⛔ Nothing here matches on the api's prose — `/settings/email` shipped that defect
 * once, where rewording a message would have silently stopped the screen recognising its own case.
 *
 * ⚠️ MIRRORED, because `apps/web` does not depend on `apps/api`.
 * `scripts/measurements/domain-refusals.py --check` compares the two lists in BOTH directions, so
 * a code added on the api with no sentence here fails by name, and a sentence here for a code
 * nothing sends is reported as rot.
 *
 * ## ⛔ A PARAMETRISED SENTENCE IS NOT A GENERIC ONE
 *
 * Ruling 1 forbids a filler sentence. It does not forbid a slot: that is decision 172's own device,
 * where «{الخانة} مطلوبة.» is specific because the box it names is. So `STATE_FORBIDS_ACT` and
 * `PRECONDITION_MISSING` carry one sentence each and are specific at every site, because the
 * PARAMETER is what the reader needs. Where a parameter cannot carry the specific fact, the site
 * gets its own code.
 */

/** Mirrors `DOMAIN_REFUSAL_CODES` on the api. Compared at gate time, in both directions. */
export const DOMAIN_REFUSAL_CODES = [
  'PASSWORD_FORCED_CHANGE_ALREADY_DONE',
  'PASSWORD_PREVIOUSLY_USED',
  'IMPORT_MAPPING_MISSING_COLUMN',
  'IMPORT_MAPPING_COLUMN_NOT_IN_FILE',
  'IMPORT_FILE_HAS_NO_DATA_ROWS',
  'IMPORT_FILE_TOO_MANY_ROWS',
  'IMPORT_FILE_TOO_LARGE',
  'IMPORT_MAPPING_VALUE_EMPTY',
  'IMPORT_MAPPING_NOT_AN_OBJECT',
  'SCREENING_WATCHLIST_EMPTY',
  'SCREENING_PROVIDER_UNREACHABLE',
  'SCREENING_CASE_NOT_PICKED_UP',
  'SCREENING_ALREADY_DECIDED',
  'SANCTIONS_CLEARANCE_NEEDS_PROPOSAL',
  'SANCTIONS_CLEARANCE_PROPOSAL_EXISTS',
  'SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL',
  'KYC_SCREENING_HOLD_STANDS',
  'REGISTRATION_RESERVED_TO_OPERATOR',
  'REGISTRATION_IDENTIFIER_TAKEN',
  'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY',
  'OFFICE_ALREADY_ENTERED',
  'REGISTRATION_BRANCH_NOT_LICENSED',
  'STATE_FORBIDS_ACT',
  'PRECONDITION_MISSING',
  'VALUE_OUT_OF_RANGE',
  'NOT_ONE_OF_YOURS',
  'SECOND_PERSON_REQUIRED',
  'DEPLOYMENT_NOT_CONFIGURED',
  'QUOTE_NEEDS_A_SENT_REQUEST',
  'DPO_MANAGER_COMBINED_DECLARATION_REQUIRED',
  'DPO_MANAGER_COMBINED_REASON_REQUIRED',
  // OWNER DECISION 168 — mirrored from `apps/api/src/common/domain-refusal-codes.ts`, where the
  // five are explained.
  //
  // 🔴 AND THAT COMPARISON DID NOT EXIST UNTIL MESSAGE 66 §4. This comment used to end «…
  // `domain-refusal-codes.test.ts` compares the two lists at test time», and **there was no such
  // file anywhere in the repository** — so this mirror had been unchecked since decision 168's
  // codes landed. ⚠️ Measured when it was found: the lists had NOT drifted (42 api codes, 36 here,
  // and the six missing were the six message 66 had just added upstream), so the claim was lucky
  // rather than true. ⟶ `apps/web/test/domain-refusal-codes.test.ts` is the test it named, built
  // now, and it reads the api's file as TEXT because `apps/web` does not depend on `apps/api`.
  'PROVIDER_ORGANIZATION_NOT_FOUND',
  'PROVIDER_ORGANIZATION_WRONG_TYPE',
  'PROVIDER_ORGANIZATION_ALREADY_DEACTIVATED',
  'PROVIDER_ORGANIZATION_ALREADY_ACTIVE',
  'PROVIDER_ONLY_ACT',
  // OWNER DECISION 166 — «سبب الاستبعاد» (message 66 §3).
  'LEAD_DISQUALIFICATION_NEEDS_A_REASON',
  'LEAD_EXCLUSION_REASON_NOT_RECORDED',
  // OWNER DECISIONS 185 and 187 — «نقل العميل لموظف آخر» (message 66 §7).
  'TRANSFER_TARGET_IS_ANOTHER_OFFICE',
  'TRANSFER_TARGET_IS_INACTIVE',
  'TRANSFER_TARGET_ALREADY_OWNS_IT',
  'TRANSFER_RECORD_HAS_NO_OWNER',
  // OWNER DECISION 135 — the provider enters and corrects an instrument figure (message 67 §2.1).
  'LEGAL_VALUE_CODE_IS_NOT_THE_INSTRUMENT_S',
  'LEGAL_VALUE_IS_NOT_CORRECTABLE',
  'LEGAL_VALUE_CORRECTION_CHANGES_NOTHING',

  // -- message 67-B section 3: the licence gate (owner decision 126 criterion 4) -----------
  'LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH',
  'LICENCE_INSURANCE_BRANCH_UNRESOLVED',
  'LICENCE_NOT_IN_FORCE',
  'LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ',
  'LICENCE_RENEWAL_AWAITING_DECLARATION',
  // OWNER DECISION 144 RULING 11 — provisioning needs a department and a branch, and the
  // PROVIDER's own account does not (closure B item 12, message 67-D).
  'PROVISION_NEEDS_A_DEPARTMENT',
  'PROVISION_NEEDS_A_BRANCH',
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
] as const;

export type DomainRefusalCode = (typeof DOMAIN_REFUSAL_CODES)[number];

/**
 * Code → the key of its sentence.
 *
 * ⛔ A TOTAL `Record`, so a code declared with no sentence is a COMPILE error here rather than a
 * blank line on a screen (decision 148's rule, which has cost this repository a blank cell twice).
 */
export const DOMAIN_REFUSAL_SENTENCE: Record<DomainRefusalCode, TranslationKey> =
  {
    // ── her first named family: the password change ───────────────────────────────────────────
    PASSWORD_FORCED_CHANGE_ALREADY_DONE: 'drPasswordForcedChangeAlreadyDone',
    PASSWORD_PREVIOUSLY_USED: 'drPasswordPreviouslyUsed',

    // ── her second: the import ───────────────────────────────────────────────────────────────
    IMPORT_MAPPING_MISSING_COLUMN: 'drImportMappingMissingColumn',
    IMPORT_MAPPING_COLUMN_NOT_IN_FILE: 'drImportMappingColumnNotInFile',
    IMPORT_FILE_HAS_NO_DATA_ROWS: 'drImportFileHasNoDataRows',
    IMPORT_FILE_TOO_MANY_ROWS: 'drImportFileTooManyRows',
    IMPORT_FILE_TOO_LARGE: 'drImportFileTooLarge',
    IMPORT_MAPPING_VALUE_EMPTY: 'drImportMappingValueEmpty',
    IMPORT_MAPPING_NOT_AN_OBJECT: 'drImportMappingNotAnObject',

    // ── her third: sanctions screening ───────────────────────────────────────────────────────
    SCREENING_WATCHLIST_EMPTY: 'drScreeningWatchlistEmpty',
    SCREENING_PROVIDER_UNREACHABLE: 'drScreeningProviderUnreachable',
    SCREENING_CASE_NOT_PICKED_UP: 'drScreeningCaseNotPickedUp',
    SCREENING_ALREADY_DECIDED: 'drScreeningAlreadyDecided',
    SANCTIONS_CLEARANCE_NEEDS_PROPOSAL: 'drSanctionsClearanceNeedsProposal',
    SANCTIONS_CLEARANCE_PROPOSAL_EXISTS: 'drSanctionsClearanceProposalExists',
    SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL:
      'drSanctionsClearanceNotYourProposal',
    KYC_SCREENING_HOLD_STANDS: 'drKycScreeningHoldStands',

    // ── her fourth: office and company registration ──────────────────────────────────────────
    REGISTRATION_RESERVED_TO_OPERATOR: 'drRegistrationReservedToOperator',
    REGISTRATION_IDENTIFIER_TAKEN: 'drRegistrationIdentifierTaken',
    INSURANCE_COMPANY_ALREADY_IN_DIRECTORY: 'regInsAlreadyInDirectory',
    OFFICE_ALREADY_ENTERED: 'drOfficeAlreadyEntered',
    REGISTRATION_BRANCH_NOT_LICENSED: 'drRegistrationBranchNotLicensed',

    // ── the parametrised families ────────────────────────────────────────────────────────────
    STATE_FORBIDS_ACT: 'errWrongState',
    PRECONDITION_MISSING: 'drPreconditionMissing',
    VALUE_OUT_OF_RANGE: 'drValueOutOfRange',
    NOT_ONE_OF_YOURS: 'drNotOneOfYours',
    SECOND_PERSON_REQUIRED: 'errSelfApproval',
    DEPLOYMENT_NOT_CONFIGURED: 'drDeploymentNotConfigured',
    QUOTE_NEEDS_A_SENT_REQUEST: 'drQuoteNeedsASentRequest',
    DPO_MANAGER_COMBINED_DECLARATION_REQUIRED: 'dpoAssignAcknowledge',
    DPO_MANAGER_COMBINED_REASON_REQUIRED: 'dpoAssignReasonRequired',
    // OWNER DECISION 168 — the platform operator's deactivate / reactivate pair.
    PROVIDER_ORGANIZATION_NOT_FOUND: 'drProviderOrgNotFound',
    PROVIDER_ORGANIZATION_WRONG_TYPE: 'drProviderOrgWrongType',
    PROVIDER_ORGANIZATION_ALREADY_DEACTIVATED: 'drProviderOrgAlreadyOff',
    PROVIDER_ORGANIZATION_ALREADY_ACTIVE: 'drProviderOrgAlreadyOn',
    /*
     * ⚠️ `drProviderOperatorOnly`, NOT `drProviderOnlyAct`. A key ending in `Act` is read by
     * `screen-copy.test.ts` as a permission-refusal ACT PHRASE — the «عرض الفواتير» family — and
     * it refused the first spelling by name: «an act key is declared and no screen uses it».
     * A naming convention another guard depends on is a convention, not a preference.
     */
    PROVIDER_ONLY_ACT: 'drProviderOperatorOnly',

    // ── message 66 §3: excluding a lead (owner decision 166) ─────────────────────────────────
    LEAD_DISQUALIFICATION_NEEDS_A_REASON: 'drLeadExclusionNeedsAReason',
    LEAD_EXCLUSION_REASON_NOT_RECORDED: 'drLeadExclusionReasonNotRecorded',

    /*
     * ── message 67 §3: no published consent text (owner decisions 189 · 173 row 28) ──────────
     *
     * ⚠️ HER SENTENCE, byte-exact, and the key says so. Row 28 is the EMPLOYEE's — the person at
     * the touchpoint who cannot record a consent — and row 29 the administrator's, which is a
     * notice rather than a refusal and lives on the screen.
     */
    CONSENT_TEXT_NOT_PUBLISHED: 'drConsentTextNotPublished',
    /*
     * ⚠️ THE ENGINEER'S, under decision 180 ruling 1 — she gives no sentence for this case, and it
     * is a refusal. Registered in `docs/arabic-written-by-engineer.md`.
     */
    CONSENT_TEXT_PUBLISH_CHANGES_NOTHING: 'drConsentTextPublishChangesNothing',

    // ── message 66 §7: transferring a record (owner decisions 185 · 187) ─────────────────────
    TRANSFER_TARGET_IS_ANOTHER_OFFICE: 'drTransferTargetOtherOffice',
    TRANSFER_TARGET_IS_INACTIVE: 'drTransferTargetInactive',
    TRANSFER_TARGET_ALREADY_OWNS_IT: 'drTransferTargetAlreadyOwns',
    TRANSFER_RECORD_HAS_NO_OWNER: 'drTransferRecordHasNoOwner',

    // ── message 67 §2.1: the instrument's own figures (owner decision 135) ───────────────────
    LEGAL_VALUE_CODE_IS_NOT_THE_INSTRUMENT_S: 'drLegalValueNotInstrumentOwned',
    LEGAL_VALUE_IS_NOT_CORRECTABLE: 'drLegalValueNotCorrectable',
    LEGAL_VALUE_CORRECTION_CHANGES_NOTHING: 'drLegalValueCorrectionNoChange',

    /*
     * -- message 67-B section 3: the licence gate ---------------------------------------------
     *
     * 🔴 THESE FIVE RESCUE A REFUSAL THAT HAD STOPPED SPEAKING. The gate has refused an
     * unlicensed act since art. 21/b/5's table landed, and its own comment said English was
     * acceptable because «every screen that attempts an issuance renders `err.message` RAW».
     * That was true then; message 62 made it false, and nothing failed — so a broker stopped by
     * the CBJ has been reading «تعذّر إنشاء الطلب» ever since.
     *
     * ⚠️ AND IT HAD COST HER A RATIFIED SENTENCE: decision 136(ب)'s own Arabic was served as the
     * api's `message` precisely so it would reach the reader, and the same change stopped it
     * reaching anybody. `drLicenceRenewalAwaitingDeclaration` is that sentence, SLICED from the
     * api's own constant at test time, and it is declared in `RATIFIED_REFUSAL_SENTENCES` below
     * so the engineer's register cannot claim it.
     */
    LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH: 'drLicenceBlockedInBranch',
    LICENCE_INSURANCE_BRANCH_UNRESOLVED: 'drLicenceBranchUnresolved',
    LICENCE_NOT_IN_FORCE: 'drLicenceNotInForce',
    LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ: 'drLicenceSuspendedByCbj',
    LICENCE_RENEWAL_AWAITING_DECLARATION:
      'drLicenceRenewalAwaitingDeclaration',
    PROVISION_NEEDS_A_DEPARTMENT: 'drProvisionNeedsDepartment',
    PROVISION_NEEDS_A_BRANCH: 'drProvisionNeedsBranch',
  };

/**
 * The codes whose sentence is RATIFIED rather than engineer-written.
 *
 * ⚠️ Declared so `docs/arabic-written-by-engineer.md` can be checked against this file: a sentence
 * the owner wrote must NOT appear in the engineer's register, and one the engineer wrote must. The
 * register is decision 180 ruling 4's whole mechanism, and a register that quietly claimed her
 * words would make it useless for the one thing it is for.
 */
export const RATIFIED_REFUSAL_SENTENCES: readonly DomainRefusalCode[] = [
  // decision 172 #31.
  'STATE_FORBIDS_ACT',
  // decision 172 #27.
  'SECOND_PERSON_REQUIRED',
  // decision 179 row ٢.
  'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY',
  // the owner's own notice text, pinned by hash (decision 94's exception).
  'DPO_MANAGER_COMBINED_DECLARATION_REQUIRED',
  /*
   * decision 173 row 28 — «لا يوجد نصّ موافقة منشور لمكتبك، فلا تُسجَّل الموافقة الآن. أكمل الشغل،
   * وراجع مسؤول النظام في مكتبك.»
   *
   * ⚠️ DECLARED HERE PRECISELY BECAUSE DECISION 180 RULING 1 MAKES THE ENGINEER THE DEFAULT AUTHOR
   * of a refusal sentence. This one is hers, so the engineer register must NOT claim it — and
   * `check:error-sentences` compares the two lists for exactly that reason: a register that
   * silently claimed a ratified sentence would be useless for the one thing ruling 4 built it for.
   */
  'CONSENT_TEXT_NOT_PUBLISHED',
  /*
   * decision 136(ب) — «الترخيص قيدَ التجديد، ولم يُسجَّل الإقرار بعد. راجع مسؤول النظام في مكتبك.»
   *
   * ⚠️ Three of its spans already shipped before she ratified it («قيدَ التجديد» from
   * `rcStandingRenewalPending`, «راجع مسؤول النظام في مكتبك.» from the no-screen-assigned line),
   * and `license-renewal.spec.ts` re-slices the whole sentence from her paper. ⛔ The web copy is
   * sliced from the api's own constant by `licence-refusal-code.test.ts` rather than retyped, so
   * there is no second home for her words that could drift.
   */
  'LICENCE_RENEWAL_AWAITING_DECLARATION',
];

/** Is this a code the api declares? A type predicate, so the map cannot be indexed without it. */
export function isDomainRefusalCode(
  value: unknown,
): value is DomainRefusalCode {
  return (
    typeof value === 'string' &&
    (DOMAIN_REFUSAL_CODES as readonly string[]).includes(value)
  );
}
