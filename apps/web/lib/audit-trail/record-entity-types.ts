import { auditKindWord } from './audit-words';
import type { TranslationKey } from '../i18n/translations';
import {
  isWorkflowEntityType,
  WORKFLOW_ENTITY_LABEL,
} from './workflow-entity-types';

/**
 * OWNER DECISION 53 — THE WORD FOR A RECORD TYPE ON `/internal-controls` AND `/sla-dashboard`,
 * DERIVED FROM WHAT THE PRODUCT ALREADY SAYS.
 *
 * Decision 49's test is *a name where the set is CLOSED, the type and number where it is OPEN*,
 * and both these sets ARE closed — the maker/checker registry by `check:maker-checker-pairs`,
 * the SLA registry by its own inventory spec — so the ruling says name them. Batch eight reported
 * that nine words were missing on each screen and STOPPED, which was the right call on what it
 * had measured and the wrong conclusion: **it measured against decision 41's eighteen labels
 * alone and never looked outside that map.** Every single member turned out to have a source
 * already shipping in the product. The correction is recorded here rather than only in a report,
 * because the mistake was a procedure not applied, not a fact got wrong.
 *
 * NOT ONE ARABIC WORD IS TYPED OR EVEN NEW. Fifteen of the sixteen entries POINT AT THE KEY
 * ALREADY RENDERING ON THAT ENTITY'S OWN SCREEN — which is exactly decision 41's mechanism and
 * its stated reason: *the word in the dropdown is the word at the top of the screen the reader
 * came from*. The sixteenth is the one slice, below.
 *
 * TWO MAPS, NOT ONE, and that is deliberate. The two screens answer about different closed sets
 * (fifteen maker/checker pairs; sixteen SLA-tracked workflows) which overlap without either
 * containing the other, so a single merged map would be TOTAL over neither and a member could go
 * missing from the set that needed it while the map still looked complete.
 * `record-entity-types.spec.ts` asserts each map is total over its OWN source of truth, read from
 * the api rather than restated here.
 *
 * SEVERAL WORDS ARE BROADER THAN THEIR MEMBER AND THAT IS SHIPPED AND RECORDED, never narrowed —
 * narrowing means writing, which is decision 94's reservation. The precedent is decision 41's
 * own: `DisposalBatch` renders «الاحتفاظ والإتلاف», the whole retention-and-disposal module, and
 * `KYCRecord` renders its queue's heading. Each broader row carries a note saying so.
 */

/** The one derived key. Every other entry is a pointer. */
export const RECORD_ENTITY_DERIVED_KEYS = {
  /**
   * `PolicyChecking` has no screen of its own, and the only string in the product naming it is
   * the operational-risk source label «اختلاف في تدقيق الوثيقة» / 'Policy Checking discrepancy'.
   * Pointing at that whole value would label a policy-checking record a DISCREPANCY, which is a
   * false statement about a record that may have none — so the word is SLICED out of it.
   *
   * The Arabic is a byte-identical substring of `opSourcePolicyCheckingDiscrepancy`'s own value
   * with its first two words dropped, verified as a substring and as NFC by the derivation. The
   * English is sliced from the OTHER end, because the two languages order the words differently:
   * mirroring the Arabic slice produced 'Checking discrepancy' on the first run, a wrong label
   * caught by reading the output rather than by the script failing.
   */
  recordEntityPolicyChecking: 'recordEntityPolicyChecking',
} as const;

/**
 * The fifteen maker/checker entity types, each to the key already naming it.
 *
 * Source of truth: `apps/api/src/common/maker-checker-pairs.config.ts`. A sixteenth pair cannot
 * ship unworded — the spec beside this file fails by name.
 */
export const MAKER_CHECKER_ENTITY_LABEL = {
  // --- the six decision 41 already worded, pointed at the SAME keys it uses, so the two maps
  //     cannot drift into two words for one entity.
  BackupDeletionRequest: 'm11aKindBackupDeletionRequest',
  UncollectedDebtClosure: 'm8KindDebtClosure',
  VoucherCancellation: 'm14vKind',
  CarriedPremiumPayment: 'c1cpKind',
  JournalRequest: 'm14lKindRequest',
  Complaint: 'complaintsHeading',
  DataSubjectRequest: 'dsrHeading',
  /** BROADER — the whole retention-and-disposal module. Decision 41's own choice, kept. */
  DisposalBatch: 'rdHeading',
  IncidentReport: 'incHeading',
  /** BROADER — the KYC QUEUE's heading, not one record. Decision 41's own choice, kept. */
  KYCRecord: 'kycQueuePageHeading',
  NeedsAssessment: 'naHeading',

  // --- the nine batch eight reported as wordless. Every one had a source.
  /** BROADER — the recertification MODULE. The item and the cycle share this word and never
   * share a screen: the ITEM is a maker/checker pair, the CYCLE is an SLA-tracked workflow. */
  AccessRecertificationItem: 'acrHeading',
  /** BROADER — commission as a concept, not one ledger entry. */
  CommissionLedgerEntry: 'commissionSectionHeading',
  DataProcessingAgreement: 'vendDpaHeading',
  /** BROADER — third parties AND data sharing, not one approval. */
  DataSharingApproval: 'dsaHeading',
  PolicyChecking: 'recordEntityPolicyChecking',
  Recommendation: 'recSectionHeading',
  Refund: 'endorsementRefundLabel',
  /** BROADER — the retention SCHEDULE, not one row of it. */
  RetentionScheduleItem: 'rdScheduleHeading',
  /*
   * OWNER DECISION 167/6 — the seventeenth pair's entity.
   *
   * ⛔ NO NEW WORD. `SLA_ENTITY_LABEL` below already points `ScreeningMatch` at this exact key,
   * and pointing both maps at ONE key is what stops the same entity acquiring two words — the
   * rule the six decision 41 already worded are annotated with at the top of this map.
   *
   * BROADER — the match REVIEW queue's own heading, not one match, and identically so in both
   * maps for the same reason.
   */
  ScreeningMatch: 'smSanctionsMatchReview',
  Settlement: 'claimSettlementHeading',
} as const satisfies Record<string, TranslationKey>;

/**
 * The eighteen SLA-tracked entity types, each to the key already naming it.
 *
 * Source of truth: `apps/api/src/modules/sla/sla-registry.config.ts`.
 */
export const SLA_ENTITY_LABEL = {
  // --- the seven decision 41 already worded.
  Claim: 'claimsQueueHeading',
  Complaint: 'complaintsHeading',
  DataSubjectRequest: 'dsrHeading',
  /** BROADER — see the maker/checker map. */
  DisposalBatch: 'rdHeading',
  PrivacyStatusReport: 'c1tReportTitle',
  IncidentReport: 'incHeading',
  /** BROADER — see the maker/checker map. */
  KYCRecord: 'kycQueuePageHeading',
  RenewalCase: 'renRenewalCases',
  PrivacyRound: 'c1rKindRound',
  PrivacySample: 'c1rKindSample',
  TemporaryPermission: 'c1rKindTemporary',
  /** MODULE 18 (decision 242/1) — the twenty-fifth: a lead who never became a customer is
   *  offered for erasure a year after the last contact. BROADER — the leads screen's own word. */
  Lead: 'leadsHeading',
  /** MODULE 8 — the twenty-seventh: the day a cheque is due. */
  Cheque: 'm8ChNav',
  /** MODULE 5 — the seventeenth: the quote-response period is tracked on a request for quotes.
   *  The nav's own word for that screen, so `/sla-dashboard` and the rail say the same thing. */
  RFQ: 'navRfqs',
  /** MODULE 4 — the eighteenth: how long the customer's link stays open. */
  Mandate: 'm4Mandates',
  CustomerStatement: 'm17StKindStatement',
  /** MODULE 11 — the six waits before a deletion or an expiry. No clock runs on these records:
   *  the nightly work counts their days. A word is here so that no screen can draw the name. */
  CoBrokeragePaper: 'm11PapersTab',
  DisposalBatchItem: 'm11BatchesHeading',
  LegacyImportIssue: 'slaProcRefusedImportRow',
  RecordDeletionNotice: 'slaProcDeletionNoticeLead',
  ReplacedMedicalReport: 'slaProcReplacedReport',
  UnsavedPaper: 'unsavedPaperAuditKind',
  Employee: 'empHeading',

  // --- the nine batch eight reported as wordless.
  AccessDeprovisioningChecklist: 'empdDeprovisioningHeading',
  /** BROADER — the recertification MODULE, as the item is. */
  AccessRecertificationCycle: 'acrHeading',
  /** BROADER — consent MANAGEMENT, not one record. */
  ConsentRecord: 'consHeading',
  /** BROADER — third parties AND data sharing, not one approval. */
  DataSharingApproval: 'dsaHeading',
  DpiaScreening: 'dpiaHeading',
  LegalHold: 'rdHoldsHeading',
  /** BROADER — the match REVIEW queue's own heading, not one match. */
  ScreeningMatch: 'smSanctionsMatchReview',
  /** BROADER — customer requests as a queue. */
  ServiceRequest: 'srHeading',
  Vendor: 'venHeading',
} as const satisfies Record<string, TranslationKey>;

/**
 * Whether a stored type has a word, as a TYPE PREDICATE rather than a boolean.
 *
 * A predicate is what makes `LABEL[type]` unreachable without the guard: a plain boolean would
 * need a cast at the call site, and a cast is where a guard becomes optional. Batch eight proved
 * this is load-bearing rather than stylistic — planting `true ?` at the `/audit-trail` call site
 * guarded by its own predicate was a BUILD error (`TS7053`), not a test failure, because the
 * compiler refuses to index the map with a bare `string`.
 *
 * `hasOwnProperty` rather than `in`, so a member named `toString` cannot read as worded.
 */
export function makerCheckerEntityLabel(type: string): TranslationKey | null {
  return Object.prototype.hasOwnProperty.call(MAKER_CHECKER_ENTITY_LABEL, type)
    ? MAKER_CHECKER_ENTITY_LABEL[
        type as keyof typeof MAKER_CHECKER_ENTITY_LABEL
      ]
    : null;
}

export function slaEntityLabel(type: string): TranslationKey | null {
  return Object.prototype.hasOwnProperty.call(SLA_ENTITY_LABEL, type)
    ? SLA_ENTITY_LABEL[type as keyof typeof SLA_ENTITY_LABEL]
    : null;
}

/**
 * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 17: «شاشة الضوابط الداخلية بأسماء مفهومة».
 *
 * `/internal-controls` rendered `pairLabel` AS STORED into its «الثنائية» column, and
 * `pairLabel` is a DATABASE COLUMN PAIR: `createdByUserId / approvedByUserId`,
 * `nominatedByUserId / dpoApprovedByUserId`, and so on. So a compliance officer and an external
 * auditor — the two audiences `internal-controls.view` reaches — read Prisma field names where
 * the question is «which two people, and what did each of them do».
 *
 * ⚠️ AND `pairLabel` WAS NEVER MEANT TO BE READ. `MakerCheckerPair`'s own interface comment says
 * what it is for: «Distinguishes this pair when one entity has more than one (NeedsAssessment)» —
 * a disambiguator, not a display string. Rendering it was reading an internal key out loud.
 *
 * ⛔ AND THE ENTITY MAP ABOVE WAS NOT THE DEFECT. `MAKER_CHECKER_ENTITY_LABEL` is TOTAL over the
 * registry and its spec enforces that, so the «الإجراء» column has always shown a word and the
 * raw `entityType` fallbacks beside it are UNREACHABLE for a maker/checker pair. The missing
 * words were only ever these.
 *
 * ## THE KEY IS THE ENTITY **AND** THE PAIR, NEVER THE ENTITY ALONE
 *
 * `NeedsAssessment` carries TWO pairs with the SAME maker (`createdByUserId`) and different
 * checkers (`reviewedByUserId`, `approvedByUserId`), and the registry's header says they «must
 * never be interchangeable — a declared combined REVIEW must not excuse a self-APPROVAL». An
 * entity-keyed map would collapse exactly those two, which is the one collapse that changes what
 * a reader concludes about a control.
 *
 * ## THE WORDS NAME WHAT EACH PERSON DID
 *
 * Decision 191 ruling 2's bar: «الجملة تطابق ما حدث فعلاً في ذلك الموضع وتلك الحالة». A pair is
 * two acts, so each label is two acts, in the order the registry stores them (maker then checker)
 * — which is the order the two columns beside it are already in.
 *
 * ⚠️ Row 11 is the exception and is worded as one: `AccessRecertificationItem`'s maker is the
 * SUBJECT of the review, not an actor. The registry records that no permission exists for it and
 * none CAN — «a person does not need a grant to be the one whose access is reviewed» — so its
 * first half is «صاحب الوصول المُراجَع» and not «من…», which would assert an act nobody performed.
 *
 * Every one of the seventeen is engineer Arabic, registered in
 * `docs/arabic-written-by-engineer.md` §٧ with its site and reason.
 */
export const MAKER_CHECKER_PAIR_LABEL = {
  'KYCRecord::createdByUserId / approvedByUserId': 'icPairKycRecord',
  'PolicyChecking::placedByUserId / checkedByUserId': 'icPairPolicyChecking',
  /* 🔴 OWNER DECISION 214, ANSWER 19 — the ISSUER against the checker, which printed its
     field names until she named it. The `(Policy)` in the key is the api's own: this pair
     follows the `policy` relation rather than two plain columns, which is why it lives
     outside `MAKER_CHECKER_REGISTRY` and carries that parenthetical. */
  'PolicyChecking::issuedByUserId (Policy) / checkedByUserId':
    'icPairPolicyCheckingIssuer',
  'Refund::raisedByUserId / approvedByUserId': 'icPairRefund',
  'DisposalBatch::nominatedByUserId / dpoApprovedByUserId':
    'icPairDisposalBatch',
  'BackupDeletionRequest::requestedByUserId / decidedByUserId':
    'icPairBackupDeletion',
  'UncollectedDebtClosure::requestedByUserId / decidedByUserId':
    'icPairDebtClosure',
  'VoucherCancellation::requestedByUserId / decidedByUserId': 'm14vPair',
  'CarriedPremiumPayment::requestedByUserId / decidedByUserId': 'c1cpPair',
  'JournalRequest::requestedByUserId / decidedByUserId': 'm14lPair',
  'RetentionScheduleItem::setByUserId / confirmedByLegalCounselByUserId':
    'icPairRetentionScheduleItem',
  'DataSharingApproval::requestedByUserId / approvedByUserId':
    'icPairDataSharingApproval',
  'DataProcessingAgreement::assessedByUserId / dpoApprovedByUserId':
    'icPairDataProcessingAgreement',
  'Settlement::approvedByUserId / secondApproverUserId': 'icPairSettlement',
  'CommissionLedgerEntry::overrideRequestedByUserId / overrideApprovedByUserId':
    'icPairCommissionLedgerEntry',
  'Recommendation::draftedByUserId / approvedByUserId': 'icPairRecommendation',
  'AccessRecertificationItem::subjectUserId / reviewerUserId':
    'icPairAccessRecertificationItem',
  'NeedsAssessment::createdByUserId / reviewedByUserId':
    'icPairNeedsAssessmentReview',
  'NeedsAssessment::createdByUserId / approvedByUserId':
    'icPairNeedsAssessmentApproval',
  // OWNER DECISION 193 RULING 1 — the third pair on this table: the manager who recorded the
  // review and the one who approved it. ⛔ Its own word, not a share with either row above: the
  // register exists so an inspector reads WHICH two halves one person did.
  'NeedsAssessment::reviewedByUserId / approvedByUserId':
    'icPairNeedsAssessmentReviewApproval',
  'Complaint::resolvedByUserId / closureApprovedByUserId': 'icPairComplaint',
  'DataSubjectRequest::processedByUserId / closedByUserId':
    'icPairDataSubjectRequest',
  'IncidentReport::classifiedByDpoUserId / seniorManagementCoSignUserId':
    'icPairIncidentReport',
  'ScreeningMatch::clearanceProposedByUserId / reviewedByUserId':
    'icPairScreeningMatch',
} as const satisfies Record<string, TranslationKey>;

/**
 * The word for one pair, or `null` where the registry has grown a pair nobody has worded.
 *
 * `null` rather than the stored `pairLabel`: a column-pair string is what item 17 removed from
 * this screen, so falling back to it would put the defect back the first time an eighteenth pair
 * lands. The spec beside this file fails by name instead, which is the only moment anybody knows
 * which word is owed.
 */
export function makerCheckerPairLabel(
  entityType: string,
  pairLabel: string,
): TranslationKey | null {
  const key = `${entityType}::${pairLabel}`;
  return Object.prototype.hasOwnProperty.call(MAKER_CHECKER_PAIR_LABEL, key)
    ? MAKER_CHECKER_PAIR_LABEL[key as keyof typeof MAKER_CHECKER_PAIR_LABEL]
    : null;
}

/**
 * 🔴 OWNER DECISION 242 — THE REGISTER OF DECLARED ACTS NAMED ITS ROWS IN OUR OWN IDENTIFIERS.
 *
 * Item 17 above worded the register of CONTROLS. The tab beside it, the acts one person declared,
 * went on printing `KYCRecord · KYCRecord_maker_checker_distinct` — an entity's member name and a
 * database constraint's name — at the same two readers.
 *
 * ## WHAT A DECLARED ACT IS KEYED BY, AND WHY IT IS NOT ONE MAP
 *
 * A declared act stores the CONSTRAINT it excuses, and the constraint is the pair's identity in the
 * api's registry. The api therefore sends, beside it, the registry's own `pairLabel` for that
 * constraint, and the two words are the ones the controls tab already uses: the entity's from
 * `MAKER_CHECKER_ENTITY_LABEL`, the pair's from `MAKER_CHECKER_PAIR_LABEL`. ⛔ No second copy of
 * those nineteen rows keyed by constraint: a copy is the one that drifts.
 *
 * ⚠️ AND NOT EVERY DECLARED ACT IS A PAIR. Module 11 item 9 records the same person signing a
 * SECOND ROW of one paper under the same rule, and that act has no constraint and no pair in the
 * registry: the api sends `pairLabel: null` and the act's own name. Those are worded HERE, by that
 * name, and `record-entity-types.test.ts` reads the api for every such act — a second one that is
 * added without words fails there by name.
 */
export const DECLARED_ACT_OUTSIDE_PAIRS_LABEL = {
  /** `DPIA_SECOND_ROW_ACT` — a second row of the official impact-assessment form. */
  DpiaSignature_one_person_one_row: {
    entity: 'navDpiaAssessments',
    act: 'm18cActDpiaSecondRow',
  },
  VendorAssessment_decided_by_another: {
    entity: 'navVendors',
    act: 'c1vActVendorAssessment',
  },
  VendorSubProcessor_approved_by_another: {
    entity: 'navVendors',
    act: 'c1vActSubProcessor',
  },
} as const satisfies Record<
  string,
  { entity: TranslationKey; act: TranslationKey }
>;

/**
 * The two words of one declared act, or `null` where it has none.
 *
 * `null` and never the stored names: the caller says «عملية لم تُسمَّ بعد» rather than printing a
 * constraint. `pair` is the act's stored name (a constraint's, or a second-row act's own) and
 * `pairLabel` the registry's key for it, `null` for an act that is no pair.
 */
export function declaredActWords(act: {
  entity: string;
  pair: string;
  pairLabel?: string | null;
}): { entity: TranslationKey; act: TranslationKey } | null {
  if (act.pairLabel != null) {
    const entity = makerCheckerEntityLabel(act.entity);
    const pair = makerCheckerPairLabel(act.entity, act.pairLabel);
    return entity !== null && pair !== null ? { entity, act: pair } : null;
  }
  return Object.prototype.hasOwnProperty.call(
    DECLARED_ACT_OUTSIDE_PAIRS_LABEL,
    act.pair,
  )
    ? DECLARED_ACT_OUTSIDE_PAIRS_LABEL[
        act.pair as keyof typeof DECLARED_ACT_OUTSIDE_PAIRS_LABEL
      ]
    : null;
}

/**
 * 🔴 OWNER DECISION 191 — CLOSURE B ITEM 35: «`User · uuid` و`PolicySearch`».
 *
 * `/audit-trail` words the EIGHTEEN workflow entity types and renders everything else as its
 * declared machine text — `{entityType} · {entityId}` in a monospace face under its own title.
 * That fallback is OWNER DECISION 49's own ruling and it is kept: `AuditLogEntry.entityType` is a
 * bare `String` with no enum, the set is OPEN, and «an honest number beats a name that quietly goes
 * missing».
 *
 * ⟶ BUT `User` IS NOT AN OPEN-SET ACCIDENT. MEASURED: 46 distinct types are written through
 *   `audit.record(...)`, and `User` is among the most frequent. A type that occurs constantly and
 *   has a word shipping one screen away is not the case decision 49's fallback was written for.
 *
 * ## ⛔ AND `PolicySearch` IS NOT FIXED BY A WORD — THE CELL'S SHAPE IS WRONG FOR IT
 *
 * MEASURED across all SEVEN search types (`ClaimSearch`, `CustomerSearch`, `DocumentSearch`,
 * `EmployeeSearch`, `PolicySearch`, `UserSearch`, `VendorSearch`): every one stores
 * `entityId: actor.id`, and `policy.service.ts` says so in its own words — «The actor, not a
 * policy: this row is about a person SEARCHING and there is no single policy it happened to».
 *
 * The cell renders `atEntityRef`, which is «{type} {ref}» — a RECORD REFERENCE. Giving a search a
 * word would therefore print «بحث في الوثائق <uuid of the searcher>», asserting that the uuid
 * identifies the record named beside it when it identifies the person who looked. That is a worse
 * statement than the monospace fallback, which at least declares itself machine text.
 *
 * ⟶ So the search class is REPORTED, not worded: what it needs is a different RENDERING (an act
 *   with no record reference), which is a screen decision rather than a missing word.
 *
 * ## NOT ONE ARABIC WORD IS WRITTEN HERE
 *
 * All seven entries POINT at a key already naming that thing on its own screen — the same
 * mechanism, and the same stated reason, as the two maps above: «the word in the dropdown is the
 * word at the top of the screen the reader came from». Several are BROADER than one record, which
 * is decision 41's own precedent and is annotated per row.
 */
export const AUDIT_ENTITY_LABEL = {
  /** BROADER — the users MODULE, from its own nav label. */
  User: 'navUserAdmin',
  Employee: 'empHeading',
  Prospect: 'prosHeading',
  /** BROADER — the documents screen, not one document. */
  Document: 'docHeading',
  /** BROADER — «الأدوار والصلاحيات», the screen a role is administered on. */
  Role: 'roleHeading',
  Insurer: 'insListHeading',
  TrustedDevice: 'secDevicesHeading',
} as const satisfies Record<string, TranslationKey>;

/**
 * The word for an audit row's type, or `null` to leave it as declared machine text.
 *
 * ⛔ CONSULTED AFTER `WORKFLOW_ENTITY_LABEL` AND NEVER INSTEAD OF IT. Where both could answer, the
 * workflow map wins, so a type that gains a workflow screen does not acquire a second word — the
 * property `record-entity-types.test.ts` already asserts for the other two maps.
 */
export function auditEntityLabel(type: string): TranslationKey | null {
  return Object.prototype.hasOwnProperty.call(AUDIT_ENTITY_LABEL, type)
    ? AUDIT_ENTITY_LABEL[type as keyof typeof AUDIT_ENTITY_LABEL]
    : null;
}

/**
 * THE ONE RESOLUTION FOR «what is this record type called», for every reader of an audit row.
 *
 * ## 🔴 WHY IT IS A FUNCTION AND NOT TWO BRANCHES AT TWO CALL SITES
 *
 * The chain — workflow map first, then the audit map, then nothing — was written out inline on
 * `/audit-trail`'s table, and on 14 December the browse FILTER needed the same answer. Two copies
 * of a precedence rule are free to disagree the day a type is added to one map, and the
 * disagreement would be a type the table words and the filter does not (or the reverse), on one
 * screen, about one column.
 *
 * ⛔ THE ORDER IS LOAD-BEARING AND IS THE EXISTING ONE: `WORKFLOW_ENTITY_LABEL` wins wherever both
 * could answer, so a type that gains a workflow screen does not acquire a second word.
 *
 * ⚠️ `null` MEANS «nobody has written a word for this», which is decision 49's declared fallback
 * and NOT an error: `AuditLogEntry.entityType` is an open set — measured, 77 distinct values on the
 * dev database — and an honest token beats a name that quietly goes missing.
 */
export function auditTypeWordKey(type: string): TranslationKey | null {
  if (isWorkflowEntityType(type)) return WORKFLOW_ENTITY_LABEL[type];
  // Module 11: every other kind the trail holds has a word too, asked last so it overrides nothing.
  return auditEntityLabel(type) ?? auditKindWord(type);
}

/**
 * The same answer, resolved to words — for a control that can only hold a string.
 *
 * A `<select>`'s option text and a `PickList`'s label are strings, so the «no word» case has to
 * become one. ⟶ The STORED TOKEN, which is what the table beside it shows for the same type.
 */
export function auditTypeWord(
  type: string,
  t: (key: TranslationKey) => string,
): string {
  const key = auditTypeWordKey(type);
  return key === null ? type : t(key);
}
