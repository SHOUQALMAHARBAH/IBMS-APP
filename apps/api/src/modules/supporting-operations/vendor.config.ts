/**
 * Process 67 (backlog Part C #67, Domain H) — Procurement — built the
 * FOUNDATIONAL `Vendor` CRUD (name, vendorType) and deliberately left
 * `riskTier`/`annualReviewDueAt`/`terminationDataReturnConfirmedAt`/
 * `accessRevokedAt` untouched. Process 71 (backlog Part C #71, Domain H) —
 * Vendor Management — is what this file's second half builds: those four
 * fields, plus `DataProcessingAgreement`. Same model, same module — #67's
 * own module doc comment already said #71 would extend it rather than
 * build a parallel one.
 *
 * Three checkboxes:
 *
 *   1. Risk tiering (low/medium/high) before any data share or access
 *      grant. There is no "data share" or "access grant" ACTION anywhere
 *      in this codebase to hook a live gate into yet — `DataSharingApproval`
 *      (M08) has zero prior writer (flagged `dormant: true` in
 *      `internal-controls.config.ts`'s `MAKER_CHECKER_REGISTRY`, same as
 *      `DataProcessingAgreement` was before this process), and no model
 *      represents a generic "access grant" at all. This process therefore
 *      builds `computeDataShareReadiness()` as a pure, queryable rule
 *      (`GET /vendors/:id/data-share-readiness`) rather than inventing the
 *      M08 workflow — an honest, forward-compatible gate.
 *
 *      **CORRECTED 2026-11-06 (module 0-c batch 5). This said the rule had
 *      "NO live enforcement call site yet, not a claim that anything is
 *      actually blocked today". It IS enforced, and a data share IS
 *      blocked.** Measured: `data-sharing-approval.service.ts:65` calls
 *      `computeDataShareReadiness()` and lines 76-78 throw
 *      `UnprocessableEntityException` (**422**) when `!readiness.ready`,
 *      naming the reasons. `pdpl.module.ts:68` already recorded this —
 *      it says M08's arrival made `computeDataShareReadiness()` "live for
 *      the first time" — so the codebase contradicted itself in two files
 *      for as long as both stood.
 *
 *      The reasoning is kept because it was right about the SHAPE: this is
 *      still a pure, queryable rule rather than an invented M08 workflow,
 *      and the enforcement lives at the M08 call site rather than in here.
 *      What changed is that the call site now exists.
 *   2. A mandatory DPA for Medium/High tier, additional DPO approval for
 *      High tier before the first share — `DataProcessingAgreement`'s own
 *      doc comment already states this; its maker/checker pair
 *      (`assessedByUserId`/`dpoApprovedByUserId`) already has a DB `CHECK`
 *      constraint (`DataProcessingAgreement_maker_checker_distinct`, added
 *      in the A.5 foundational work) and is already in
 *      `common/maker-checker.util.ts`'s own covered-pairs table — this
 *      process is that pair's first real writer. `dpa.approve` (DPO only)
 *      was already pre-seeded as a DISTINCT permission code from
 *      `vendor.update` — the maker-checker default (two codes), not the
 *      `incident.classify` shared-permission exception.
 *   3. Mandatory annual review + confirmation of data return/destruction on
 *      termination + access revocation within 2 business days.
 *      `vendor_annual_review` was already a registered `SLA_REGISTRY` entry
 *      with zero prior caller (the #60/#61/#66 dormant-SLA-entry shape) —
 *      this process is its first. `vendor_termination_access_revocation`
 *      (2 business days) had NO registry entry at all — a genuine gap, not
 *      a dormant-but-present one; both `pdpl-sla-timers.md`'s lex table and
 *      `sla-registry.config.ts` needed a new row, sourced directly from
 *      this backlog line's own "2 business days" text (the M03 consent-
 *      withdrawal precedent for sourcing an SLA value straight from the
 *      backlog rather than inventing one).
 *
 * No new permission, no migration at the time — `vendor.manage` (since split into four) and `dpa.approve` were
 * both already pre-seeded (Domain H's "seed before code" pattern, broken
 * once by #69, holding again here).
 */

/** The exact 7-value set from `Vendor.vendorType`'s own schema doc comment
 * — validated here so a caller can't write an arbitrary string into a
 * column with no DB-level enum. `'other'` is the value #67's own
 * procurement use case maps to (non-insurance operational vendors);
 * the other six are #71's/Part D's insurance-side and outsourced-function
 * vendor types. */
export const VENDOR_TYPES = [
  'insurer',
  'reinsurer',
  'loss_adjuster',
  'it_cloud',
  'printing_archiving',
  'marketing_call_centre',
  'other',
] as const;

export type VendorType = (typeof VENDOR_TYPES)[number];

/** The exact 3-value set from `Vendor.riskTier`'s own schema doc comment. */
export const RISK_TIERS = ['low', 'medium', 'high'] as const;
export type RiskTier = (typeof RISK_TIERS)[number];

/**
 * PRIV-STD-04, annex B — the tier the standard proposes from what the party does. Two where it writes
 * «متوسطة–مرتفعة». A proposal: the office sets another where it knows better.
 */
export const VENDOR_SUGGESTED_TIERS: Readonly<
  Record<VendorType, readonly RiskTier[]>
> = {
  insurer: ['medium', 'high'],
  reinsurer: ['high'],
  it_cloud: ['high'],
  loss_adjuster: ['high'],
  printing_archiving: ['medium'],
  marketing_call_centre: ['medium'],
  other: ['low'],
};

/** PRIV-STD-04, annex A — what an agreement holds. The last one only where data leaves Jordan. */
export const AGREEMENT_CLAUSES = [
  'PURPOSE_AND_SCOPE',
  'SECURITY_MEASURES',
  'BREACH_NOTICE',
  'SUB_PROCESSORS',
  'EVIDENCE_OF_COMPLIANCE',
  'RETURN_OR_DESTROY',
  'CROSS_BORDER_TERMS',
] as const;
export type AgreementClause = (typeof AGREEMENT_CLAUSES)[number];

/** Not asked of a party known to keep the data in Jordan; not known is asked. */
export const missingClauses = (
  clauses: readonly string[],
  crossBorderTransfer: boolean | null,
): AgreementClause[] =>
  AGREEMENT_CLAUSES.filter(
    (c) =>
      !clauses.includes(c) &&
      (c !== 'CROSS_BORDER_TERMS' || crossBorderTransfer !== false),
  );

/** PRIV-STD-03, annex B — what is checked of a party before it is given anything to destroy. */
export const DISPOSAL_CHECKS = [
  'CERTIFICATE_PER_BATCH',
  'METHOD_FITS_GRADE',
  'CUSTODY_RECORDS',
  'SIGNS_CONFIDENTIALITY',
] as const;
export type DisposalCheck = (typeof DISPOSAL_CHECKS)[number];

/** PRIV-FRM-07, part five. `MORE_INFORMATION` leaves the paper open and with the office. */
export const ASSESSMENT_DECISIONS = [
  'APPROVED',
  'REFUSED',
  'MORE_INFORMATION',
] as const;
export type AssessmentDecision = (typeof ASSESSMENT_DECISIONS)[number];

/** Acts that ask for another person and are no pair of the maker/checker registry. */
export const VENDOR_ASSESSMENT_ACT = 'VendorAssessment_decided_by_another';
export const SUB_PROCESSOR_ACT = 'VendorSubProcessor_approved_by_another';

export const VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW = 'vendor_annual_review';
export const VENDOR_TERMINATION_ACCESS_REVOCATION_SLA_WORKFLOW =
  'vendor_termination_access_revocation';

/**
 * Medium and High tier both require a DPA on file before the first data
 * share (Part 7.5 / M07); Low tier does not.
 *
 * ⚠️ STILL TIER-DEPENDENT, AND IT IS NO LONGER WHAT GATES A DATA SHARE.
 * `computeDataShareReadiness` stopped calling this when owner decision 167/14
 * made the requirement tier-independent (see below). It is kept because it has
 * a SECOND, unrelated caller — `vendor.service.ts` reads it to decide whether
 * setting a tier must also open an annual-review deadline — so its meaning is
 * the annual-review one now, and widening it would move a cadence nobody ruled
 * on.
 */
export function dpaRequiredForTier(tier: RiskTier): boolean {
  return tier === 'medium' || tier === 'high';
}

/**
 * 🔴 OWNER DECISION 167/14 — A VENDOR IS «جاهز لمشاركة البيانات» ONLY AFTER THE DATA
 * PROTECTION OFFICER HAS APPROVED, AND THAT IS NOT A PROPERTY OF ITS RISK TIER.
 *
 * This used to be `dpoApprovalRequiredForTier(tier) => tier === 'high'`, nested inside
 * the `dpaRequiredForTier(tier)` branch. Measured before the change, that left two of
 * the three tiers ready with nobody from the privacy function having looked:
 *
 *   low     ready with NO DPA and NO approval      <-- `dpaRequiredForTier` false
 *   medium  ready with a signed DPA, NO approval   <-- `dpoApprovalRequiredForTier` false
 *   high    ready only once DPO-approved
 *
 * Her ruling is unqualified — «المورّد جاهز لمشاركة البيانات فقط بعد اعتماد مسؤول حماية
 * البيانات» — so the tier argument fell away entirely rather than gaining two more values.
 * A predicate whose every input returns the same answer is not a predicate, which is why
 * the old function is GONE rather than rewritten to `return true`.
 *
 * ⚠️ AND IT CARRIES A STATED CONSEQUENCE, BECAUSE THE APPROVAL HAS ONLY ONE HOME.
 * `dpoApprovedByUserId` is a column on `DataProcessingAgreement` and there is nowhere
 * else in the schema to record a DPO's approval of a vendor. So requiring the approval
 * necessarily requires a DPA to carry it — for a LOW tier too, which previously needed
 * none. That is a widening beyond the literal words of the ruling and it is deliberate:
 * the alternative is "require the approval only where a DPA happens to exist", which
 * leaves a low-tier vendor with no DPA ready with no approval and contradicts the ruling
 * outright.
 *
 * It is narrower than it sounds. This function gates ONE thing — a data share
 * (`data-sharing-approval.service.ts` turns `ready: false` into a 422) — so a vendor
 * nobody sends personal data to is never measured against it. A vendor somebody DOES
 * send personal data to is a processor, and a processor with no agreement and no sign-off
 * is the case M07 exists for.
 */
export const DPO_APPROVAL_REQUIRED_FOR_EVERY_TIER = true;

/**
 * ITEM 4(a) — THE DPA REGISTER NAMES THE TWO PEOPLE, through decision 48's resolver.
 *
 * `/vendors/[id]` reported WHETHER a Data Processing Agreement was approved and never BY WHOM.
 * That is the register question: a DPA is what makes a third party lawful to send personal data
 * to at all, and its approval is a maker/checker decision with a database CHECK behind it — so
 * "approved" with nobody's name on it is the half that cannot be audited.
 *
 * BOTH SIDES, not only the approver, because the pair is the control: one person assesses the
 * processor and a DIFFERENT person DPO-approves the agreement, and a reader cannot see that two
 * people were involved from one name. One resolve covers both ids.
 *
 * NAMES ARE NULLABLE AND A MISSING ONE IS NEVER THE UUID. `assessedByUserId` is itself nullable on
 * the model, and either account can since have been deleted — `DataProcessingAgreement` carries no
 * FK to `User` for them (96 of 115 `*UserId` columns in this schema do not, register entry 127).
 *
 * AND THIS MOVES NO BUDGET, which is worth stating where somebody will look for the change:
 * `rendered-identifiers.py` counts `/vendors/[id]`'s `dpoApprovedByUserId` because the detector
 * matches the identifier on a line, and that line is a PRESENCE TEST gating the approve control —
 * no uuid ever reached a reader there. Register entry 134. Taking the row off the count would mean
 * loosening the detector toward false negatives, which is the trade refused on the four-states
 * budgets.
 */
export interface DpaActorNames {
  assessedByName: string | null;
  dpoApprovedByName: string | null;
  /** Of a signed one: the clauses of annex A it does not hold. */
  missingClauses: AgreementClause[];
}

export interface ActiveDpaSummary {
  id: string;
  signedAt: Date | null;
  dpoApprovedByUserId: string | null;
}

/**
 * 🔴 OWNER DECISION 178/180 — WHY THIS IS A CLOSED UNION OF CODES AND NOT A LIST OF SENTENCES.
 *
 * `reasons: string[]` held ENGLISH PROSE, and `/vendors/[id]` rendered it through
 * `vendNotReadyWithReasons: 'غير جاهز: {reasons}'` — an Arabic frame around the api's own English,
 * on a screen a broker reads. ⚠️ AND `check:error-sentences` READ ZERO FOR IT: that census hunts
 * `.message` reads, and these ride a **200 BODY**, so decision 172's budget of zero was true of
 * `.message` and not of the product. Message 63 reported it; this is the repair.
 *
 * ⛔ The CODE travels and the Arabic lives in the web dictionary (decision 172). A union rather
 * than free strings, so adding a reason without a sentence is a COMPILE error on the web side
 * rather than a sentence nobody wrote appearing on a screen.
 */
export const DATA_SHARE_NOT_READY_REASONS = [
  'VENDOR_TERMINATED',
  'VENDOR_ASSESSMENT_REFUSED',
  'RISK_TIER_NOT_ASSIGNED',
  'NO_SIGNED_DPA',
  'DPO_HAS_NOT_APPROVED',
] as const;
export type DataShareNotReadyReason =
  (typeof DATA_SHARE_NOT_READY_REASONS)[number];

export interface DataShareReadiness {
  vendorId: string;
  riskTier: RiskTier | null;
  ready: boolean;
  /**
   * ⛔ CODES, never prose. See `DATA_SHARE_NOT_READY_REASONS`.
   *
   * ⚠️ The field KEPT ITS NAME deliberately. Renaming it to `reasonCodes` would have been a
   * clearer field and a worse change: `data-sharing-approval.service.ts` builds its 422 message
   * from it and the web screen renders it, and a rename makes both of those a compile error that
   * somebody fixes by reaching for `.toString()`. The TYPE is what changed, and the type is what
   * the compiler checks.
   */
  reasons: DataShareNotReadyReason[];
}

/** Pure: backlog #71's checkbox 1, "risk tiering ... before any data share
 * or access grant" — a queryable readiness computation. It is PURE; the
 * refusal is the caller's. `data-sharing-approval.service.ts:76` turns a
 * `ready: false` into a 422, so this IS enforced — corrected 2026-11-06,
 * having said "not a live gate ... no live call site exists yet".
 * `activeDpa` is the vendor's own currently-signed, unexpired
 * `DataProcessingAgreement` (or `null` if none) — resolving which DPA
 * counts as "active" is the repository's job
 * (`findActiveByVendorId`), not this function's. */
export function computeDataShareReadiness(
  vendor: {
    id: string;
    riskTier: string | null;
    terminationDataReturnConfirmedAt: Date | null;
  },
  activeDpa: ActiveDpaSummary | null,
  lastDecision: AssessmentDecision | null,
): DataShareReadiness {
  const vendorId = vendor.id;
  const reasons: DataShareNotReadyReason[] = [];
  const tier = vendor.riskTier as RiskTier | null;

  // The relationship is over: no agreement it once signed makes another share lawful.
  if (vendor.terminationDataReturnConfirmedAt) {
    reasons.push('VENDOR_TERMINATED');
    return { vendorId, riskTier: tier, ready: false, reasons };
  }
  if (lastDecision === 'REFUSED') reasons.push('VENDOR_ASSESSMENT_REFUSED');

  if (!tier) {
    reasons.push('RISK_TIER_NOT_ASSIGNED');
    return { vendorId, riskTier: tier, ready: false, reasons };
  }

  // 🔴 OWNER DECISION 167/14 — no tier branch. See
  // `DPO_APPROVAL_REQUIRED_FOR_EVERY_TIER` above for the measurement this replaced and
  // for why requiring the approval also requires the agreement that carries it.
  if (!activeDpa || !activeDpa.signedAt) {
    reasons.push('NO_SIGNED_DPA');
  } else if (!activeDpa.dpoApprovedByUserId) {
    reasons.push('DPO_HAS_NOT_APPROVED');
  }

  return { vendorId, riskTier: tier, ready: reasons.length === 0, reasons };
}
