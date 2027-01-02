/**
 * Process 56 (backlog Part C #56, Domain F) — Internal Controls (Maker/
 * Checker). The backlog line reads "fully covered in Part A.5, plus a
 * periodic audit report scanning for any possible self-approval cases" — see
 * ibms-brain/meta/context/internal-controls-audit.md for the full design
 * note (why each pair below is here, which ones are DB-CHECK-backed, and the
 * one pair that structurally cannot be).
 *
 * `MAKER_CHECKER_REGISTRY` is the single source of truth this scan walks —
 * one entry per DB `CHECK` constraint added across
 * `20260826091424_add_maker_checker_check_constraints`,
 * `20260827120000_add_needs_assessment_status_enum`,
 * `20260903170000_add_complaint_management`,
 * `20260905120000_add_dsr_widening`, and
 * `20260906120000_add_incident_maker_checker_check`. Two entities
 * (`NeedsAssessment`, `PolicyChecking`) contribute more than one pair.
 *
 * `DisposalBatch` / `DataSharingApproval` / `DataProcessingAgreement` were
 * originally "core schema" models with no application code writing to them
 * (`dormant: true`, the #48 `third_party_payment_source` dormant-classifier
 * precedent: kept and scanned even at 0 rows, not removed, so the day a
 * real writer lands this report already covers it). All three now have a
 * real writer — `DisposalBatch`/M06 (backlog Part D item #3),
 * `DataProcessingAgreement`/M07 (backlog #71), `DataSharingApproval`/M08
 * (backlog Part D item #5) — so all three are now `dormant: false`.
 *
 * The ONE pair with `dbCheckConstraint: null` — `PolicyChecking.checkedByUserId`
 * vs the PARENT `Policy.issuedByUserId` — is not an oversight: a Postgres
 * `CHECK` constraint can only compare columns on the SAME row of the SAME
 * table, and these two columns live on different tables (`PolicyChecking`
 * and `Policy`). `PolicyCheckingService.check()`'s `assertDifferentActors`
 * call is this pair's only guard today; this periodic scan is its only
 * defense-in-depth backstop (see `ibms-brain/meta/context/policy-lifecycle.md`,
 * which flagged this exact open question before #56 answered it).
 */
/**
 * The maker/checker registry MOVED to `src/common/maker-checker-pairs.config.ts` — `src/common` cannot
 * import from `src/modules`, and `maker-checker.util.ts` needs the list to name a remedy in its refusal.
 * Re-exported here so every existing consumer of this module keeps working unchanged.
 */
export {
  MAKER_CHECKER_REGISTRY,
  type MakerCheckerPair,
} from '../../common/maker-checker-pairs.config';
import {
  UNNAMED_RECORD,
  type RecordName,
} from '../../repositories/record-names.repository';
import type {
  MakerCheckerConstraint,
  MakerCheckerPair,
} from '../../common/maker-checker-pairs.config';

/**
 * Where each pair keeps the act that explains one person on both sides — walk 3, part 2, row 1.
 *
 * An office that declared combined duties performs both halves with a written reason, and the row
 * then points at its `CombinedDutyAct`. Such a row is not a violation: it is counted by
 * `CombinedDutyReportService`. Only a match that nothing explains is one.
 *
 * Read from the ROW's own relation and not looked up by record id, because the act of a policy
 * check is filed under the policy. Typed by the constraint, so a new pair does not compile until it
 * says where its act stands. The two relations of the access review are its arrangement and the
 * review itself, and either one explains the match.
 */
export const DECLARED_ACT_RELATIONS: Record<
  MakerCheckerConstraint,
  readonly string[]
> = {
  KYCRecord_maker_checker_distinct: ['combinedDutyAct'],
  PolicyChecking_maker_checker_distinct: ['combinedDutyAct'],
  Refund_maker_checker_distinct: ['combinedDutyAct'],
  DisposalBatch_maker_checker_distinct: ['combinedDutyAct'],
  BackupDeletionRequest_maker_checker_distinct: ['combinedDutyAct'],
  UncollectedDebtClosure_maker_checker_distinct: ['combinedDutyAct'],
  VoucherCancellation_maker_checker_distinct: ['combinedDutyAct'],
  CarriedPremiumPayment_maker_checker_distinct: ['combinedDutyAct'],
  ClaimMoneyAboveDecision_maker_checker_distinct: ['combinedDutyAct'],
  BroughtInPolicyRequest_maker_checker_distinct: ['combinedDutyAct'],
  JournalRequest_maker_checker_distinct: ['combinedDutyAct'],
  RetentionScheduleItem_maker_checker_distinct: ['combinedDutyAct'],
  DataSharingApproval_maker_checker_distinct: ['combinedDutyAct'],
  DataProcessingAgreement_maker_checker_distinct: ['combinedDutyAct'],
  Settlement_maker_checker_distinct: ['combinedDutyAct'],
  CommissionLedgerEntry_maker_checker_distinct: ['combinedDutyAct'],
  Recommendation_maker_checker_distinct: ['combinedDutyAct'],
  AccessRecertificationItem_maker_checker_distinct: [
    'combinedDutyAct',
    'decisionCombinedDutyAct',
  ],
  NeedsAssessment_reviewer_maker_checker_distinct: ['reviewerCombinedDutyAct'],
  NeedsAssessment_approver_maker_checker_distinct: ['approverCombinedDutyAct'],
  NeedsAssessment_reviewer_approver_maker_checker_distinct: [
    'reviewerApproverCombinedDutyAct',
  ],
  Complaint_closure_maker_checker_distinct: ['closureCombinedDutyAct'],
  DataSubjectRequest_closure_maker_checker_distinct: ['closureCombinedDutyAct'],
  IncidentReport_classification_maker_checker_distinct: [
    'classificationCombinedDutyAct',
  ],
  ScreeningMatch_maker_checker_distinct: ['combinedDutyAct'],
};

/** What the scan reads of an act: that it exists, for THIS pair, with its reason. */
export const DECLARED_ACT_SELECT = {
  select: { constraintName: true, reason: true },
} as const;

interface DeclaredActRef {
  constraintName: string;
  reason: string;
}

/** A declared act explains a match only for the pair it was declared for. */
export function explainedByDeclaredAct(
  constraint: string | null,
  row: Record<string, unknown>,
): boolean {
  if (constraint === null) return false;
  const relations =
    DECLARED_ACT_RELATIONS[constraint as MakerCheckerConstraint];
  return relations.some((relation) => {
    const act = row[relation] as DeclaredActRef | null | undefined;
    return (
      act != null &&
      act.constraintName === constraint &&
      act.reason.trim() !== ''
    );
  });
}

/** Label for the one cross-table pair, kept out of the registry above
 * because it needs a `select` that follows the `policy` relation rather
 * than two plain columns — see the header comment. */
export const POLICY_CHECKING_ISSUER_PAIR = {
  entityType: 'PolicyChecking',
  pairLabel: 'issuedByUserId (Policy) / checkedByUserId',
  dbCheckConstraint: null as string | null,
  dormant: false,
  source:
    'ibms-app product decision — Part 3.4 rationale extended app-side; no single-table CHECK can express it',
};

/** Safety-valve cap per pair — these are all workflow/approval tables, not
 * transactional ledgers, so this should never bind; `truncated: true` on a
 * pair means the report is INCOMPLETE for that pair, not clean. */
export const INTERNAL_CONTROLS_SCAN_LIMIT = 20000;

export interface ScannedRow {
  id: string;
  [field: string]: unknown;
}

export interface SelfApprovalViolation {
  entityType: string;
  pairLabel: string;
  entityId: string;
  makerField: string;
  checkerField: string;
  /** The single user id found on both sides. */
  userId: string;
  dbCheckConstraint: string | null;
}

/** Pure: a row is a violation only when BOTH sides are set (a null checker
 * means "not yet decided," never a violation) and they resolve to the SAME
 * user id, and no declared act on the row explains it. This mirrors
 * `DutySegregationService.resolve`'s own condition — this scan is checking
 * that the guard's invariant held, not applying a different rule. */
export function classifyPairRows(
  pair: Pick<
    MakerCheckerPair,
    | 'entityType'
    | 'pairLabel'
    | 'makerField'
    | 'checkerField'
    | 'dbCheckConstraint'
  >,
  rows: ScannedRow[],
): SelfApprovalViolation[] {
  const violations: SelfApprovalViolation[] = [];
  for (const row of rows) {
    const maker = row[pair.makerField];
    const checker = row[pair.checkerField];
    if (
      typeof maker === 'string' &&
      typeof checker === 'string' &&
      maker === checker &&
      !explainedByDeclaredAct(pair.dbCheckConstraint, row)
    ) {
      violations.push({
        entityType: pair.entityType,
        pairLabel: pair.pairLabel,
        entityId: row.id,
        makerField: pair.makerField,
        checkerField: pair.checkerField,
        userId: maker,
        dbCheckConstraint: pair.dbCheckConstraint,
      });
    }
  }
  return violations;
}

export interface PolicyCheckingCrossTableRow {
  id: string;
  checkedByUserId: string | null;
  checkedAt: Date | null;
  policy: {
    issuedByUserId: string | null;
    coverCorrectedByUserId: string | null;
    coverCorrectedAt: Date | null;
  } | null;
  combinedDutyAct: DeclaredActRef | null;
}

/** Pure: the cross-table twin of `classifyPairRows` — same condition
 * (both sides set, both equal, nothing explaining it), just reached through
 * the `policy` relation instead of a second column on the same row. The act
 * is the check's own: one declaration covers one person doing every half of
 * one policy, which is what `PolicyCheckingService.check` accepts it for. */
export function classifyCrossTableRows(
  rows: PolicyCheckingCrossTableRow[],
): SelfApprovalViolation[] {
  const violations: SelfApprovalViolation[] = [];
  for (const row of rows) {
    const checker = row.checkedByUserId;
    const corrected = row.policy?.coverCorrectedAt;
    // Who put the cover right, where this check came after it, and who issued it otherwise.
    const byTheCorrector =
      corrected != null &&
      row.checkedAt !== null &&
      row.checkedAt >= corrected &&
      row.policy?.coverCorrectedByUserId === checker;
    const maker = byTheCorrector
      ? checker
      : (row.policy?.issuedByUserId ?? null);
    if (
      typeof maker === 'string' &&
      typeof checker === 'string' &&
      maker === checker &&
      !explainedByDeclaredAct('PolicyChecking_maker_checker_distinct', {
        combinedDutyAct: row.combinedDutyAct,
      })
    ) {
      violations.push({
        entityType: POLICY_CHECKING_ISSUER_PAIR.entityType,
        pairLabel: POLICY_CHECKING_ISSUER_PAIR.pairLabel,
        entityId: row.id,
        makerField: byTheCorrector
          ? 'coverCorrectedByUserId'
          : 'issuedByUserId',
        checkerField: 'checkedByUserId',
        userId: maker,
        dbCheckConstraint: POLICY_CHECKING_ISSUER_PAIR.dbCheckConstraint,
      });
    }
  }
  return violations;
}

export interface MakerCheckerPairResult {
  entityType: string;
  pairLabel: string;
  rowsChecked: number;
  violations: SelfApprovalViolation[];
  dbCheckConstraint: string | null;
  dormant: boolean;
  truncated: boolean;
  /** Nobody can do this act any more; listed only where the office has records of it. */
  retired?: boolean;
}

export interface InternalControlsAuditReportByPair {
  entityType: string;
  pairLabel: string;
  rowsChecked: number;
  violationCount: number;
  dbCheckConstraint: string | null;
  dormant: boolean;
  truncated: boolean;
}

/**
 * ITEM 1 — the classifier's finding PLUS the colleague's name, resolved by the api through
 * decision 48's resolver.
 *
 * A SEPARATE type rather than a `userName` field on `SelfApprovalViolation`, and the reason is
 * ordering rather than taste: `classifyPairRows` and `classifyCrossTableRows` are PURE and decide
 * whether a row is a violation at all, so the set of user ids to resolve is not known until after
 * they have run. A name field on the classifier's own output would have to be optional, and an
 * optional field is what lets one projection path carry a name while another carries `undefined`.
 * Here the two layers are honestly different: one answers "did one person do both halves", the
 * other answers "who".
 *
 * `userName` is REQUIRED on this view and NULLABLE in value — a violating account can since have
 * been deleted, and `AuditLogEntry_userId_fkey` protects the audit trail's actor, not this scan's.
 * A missing name reports NOTHING, never the uuid.
 */
export type SelfApprovalViolationView = SelfApprovalViolation & {
  userName: string | null;
  /** Module 7 item 17 — the record's own number or its day, in the place of its id. */
  recordName: RecordName;
};

export interface InternalControlsAuditReport {
  generatedAt: string;
  pairsScanned: number;
  totalRowsChecked: number;
  violations: SelfApprovalViolationView[];
  byPair: InternalControlsAuditReportByPair[];
}

/** Pure: aggregates the per-pair scan results into the report shape the
 * controller returns and the audit row summarizes. */
export function buildInternalControlsReport(
  pairResults: MakerCheckerPairResult[],
  now: Date,
  /** Item 1 — resolved by `UserRepository.displayNamesForUserIds` from the violating ids, which is
   * why this is a THIRD parameter rather than a field on the classifier's own output. REQUIRED, so
   * the compiler names every call site. */
  userNames: Map<string, string>,
  recordNames: Map<string, RecordName>,
): InternalControlsAuditReport {
  // A pair whose act was closed for good (239/23) is listed only by an office that has records of it.
  const listed = pairResults.filter((r) => !r.retired || r.rowsChecked > 0);
  return {
    generatedAt: now.toISOString(),
    pairsScanned: listed.length,
    totalRowsChecked: pairResults.reduce((sum, r) => sum + r.rowsChecked, 0),
    violations: pairResults.flatMap((r) =>
      r.violations.map((v) => ({
        ...v,
        userName: userNames.get(v.userId) ?? null,
        recordName: recordNames.get(v.entityId) ?? UNNAMED_RECORD,
      })),
    ),
    byPair: listed.map((r) => ({
      entityType: r.entityType,
      pairLabel: r.pairLabel,
      rowsChecked: r.rowsChecked,
      violationCount: r.violations.length,
      dbCheckConstraint: r.dbCheckConstraint,
      dormant: r.dormant,
      truncated: r.truncated,
    })),
  };
}
