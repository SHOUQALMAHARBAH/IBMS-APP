import type {
  Claim,
  ClaimDecision,
  ClaimFile,
  ClaimFollowFacts,
  ClaimNotice,
} from "../../lib/claim/claim-api";

/*
 * MODULE 10 — ONE TYPED CLAIM FIXTURE FOR THE LIGHT FORM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
 *
 * Four specs each carried their own hand-typed claim, and every one of them was in the old shape:
 * `NOTIFIED` / `UNDER_ASSESSMENT`, no `follow`, served from `/claims/:id`. The record page reads
 * `GET /claims/:id/file` now, so each of those fixtures would have had to grow the same forty
 * lines.
 *
 * ⚠️ TYPED AGAINST THE WIRE TYPES, which is the lesson `settlement-duty.spec.ts` recorded: a mock
 * whose shape differs from the endpoint's crashes the component instead of failing an assertion.
 * A builder that returns `Claim` cannot invent a field, and one that omits a required one does not
 * compile.
 *
 * ⛔ THE BUILDERS DO NOT DERIVE ANYTHING. `nextStep` is the SERVER's answer, so a fixture states
 * it — a builder that computed it from the status would be a second implementation of
 * `nextStepFor`, and a test would then pass against the copy.
 */

export const CLAIM_ID = "clm-1";

export function followFacts(over: Partial<ClaimFollowFacts> = {}): ClaimFollowFacts {
  return {
    insurerId: "ins-1",
    insurerLegalName: "Jordan Insurance Company",
    insurerLegalNameAr: "شركة التأمين الأردنية",
    responsible: { userId: "user-1", name: "Lina Haddad" },
    responsibleChanges: [],
    statusBeforeModule10: null,
    sentToCompanyOn: null,
    papersCompleteOn: null,
    papersEvents: [],
    responsePeriodDays: 9,
    responsePeriodSource: "OFFICE",
    late: false,
    lateSince: null,
    daysWaiting: null,
    decisions: [],
    decisionInForce: null,
    notices: [],
    customerToldOfDecisionInForce: false,
    closedReason: null,
    nextStep: "SEND_TO_COMPANY",
    ...over,
  };
}

/** A claim the office has REPORTED and not yet sent — the first light state. */
export function lightClaim(over: Partial<Claim> = {}): Claim {
  return {
    id: CLAIM_ID,
    discard: null,
    policyId: "pol-1",
    customerId: "cust-1",
    customerLegalName: "Acme Trading Co",
    policyNumber: "POL-2026-0451",
    insuranceLine: "Property All Risks",
    claimNumber: "CLM-2026-0007",
    insurerClaimReference: "UN-77120",
    status: "REPORTED",
    lossDate: "2026-09-05",
    lossLocation: "Amman industrial zone",
    causeOfLoss: "Water damage following a burst riser",
    causeOfLossCode: null,
    estimatedLoss: "48000.000",
    isThirdPartyInvolved: false,
    isLargeClaim: false,
    classification: "HIGHLY_CONFIDENTIAL",
    followUpAlertThresholdDays: 7,
    thirdParty: null,
    adjuster: null,
    coverage: {
      scheduleId: "sch-1",
      effectiveFrom: "2026-01-01T00:00:00.000Z",
      effectiveTo: null,
    },
    coverageResolvedAtLossDate: true,
    documents: [],
    documentChecklist: [],
    documentationComplete: false,
    missingMandatoryDocuments: [],
    assessment: {
      surveyCompletedAt: null,
      investigationCompletedAt: null,
      adjusterWorkComplete: false,
      readyForAssessment: false,
      outcome: null,
    },
    followUp: {
      followUpAlerts: [],
      followUpAlertOpen: false,
      followUpAlertThresholdDays: 7,
      awaitingInsurerResponse: false,
      awaitingInsurerSince: null,
    },
    settlement: null,
    closedAt: null,
    statusHistory: [
      {
        fromStatus: null,
        toStatus: "REPORTED",
        changedByUserId: "user-1",
        changedByName: "Lina Haddad",
        changedAt: "2026-09-05T10:00:00.000Z",
      },
    ],
    daysInStage: 3,
    createdAt: "2026-09-05T10:00:00.000Z",
    updatedAt: "2026-09-08T10:00:00.000Z",
    follow: followFacts(),
    ...over,
  };
}

/** The same claim once it is WITH THE COMPANY: sent, waiting, nothing asked and nothing decided. */
export function sentClaim(
  over: Partial<Claim> = {},
  follow: Partial<ClaimFollowFacts> = {},
): Claim {
  return lightClaim({
    status: "SENT_TO_COMPANY",
    follow: followFacts({
      sentToCompanyOn: "2026-09-08T00:00:00.000Z",
      daysWaiting: 4,
      nextStep: "AWAIT_COMPANY",
      ...follow,
    }),
    ...over,
  });
}

export function decision(over: Partial<ClaimDecision> = {}): ClaimDecision {
  return {
    id: "dec-1",
    decision: "PARTIALLY_APPROVED",
    decidedOn: "2026-09-20T00:00:00.000Z",
    approvedAmount: "31000.000",
    companyReason: "The riser was outside the insured section of the building.",
    hasPaper: false,
    paperFileName: null,
    inForce: true,
    correctsDecisionId: null,
    correctionReason: null,
    recordedByName: "Lina Haddad",
    recordedAt: "2026-09-20T09:00:00.000Z",
    ...over,
  };
}

export function notice(over: Partial<ClaimNotice> = {}): ClaimNotice {
  return {
    id: "ntc-1",
    decisionId: "dec-1",
    toldByName: "Lina Haddad",
    toldAt: "2026-09-21T08:30:00.000Z",
    channel: "PHONE",
    whatWasTold: "The company approved part of the claim and gave its reason.",
    recordedAt: "2026-09-21T08:31:00.000Z",
    ...over,
  };
}

/** The company has decided and nobody has told the customer yet. */
export function decidedClaim(
  over: Partial<Claim> = {},
  follow: Partial<ClaimFollowFacts> = {},
): Claim {
  const d = decision();
  return lightClaim({
    status: "COMPANY_DECIDED",
    follow: followFacts({
      sentToCompanyOn: "2026-09-08T00:00:00.000Z",
      decisions: [d],
      decisionInForce: d,
      customerToldOfDecisionInForce: false,
      nextStep: "TELL_CUSTOMER",
      ...follow,
    }),
    ...over,
  });
}

/** What `GET /claims/:id/file` answers: the claim and everything its record shows. */
export function claimFile(claim: Claim = lightClaim(), over: Partial<ClaimFile> = {}): ClaimFile {
  return {
    claim,
    decisionPeriod: {
      applies: false,
      days: null,
      papersCompleteOn: null,
      lastDay: null,
      daysElapsed: null,
      passed: false,
      sourceReference: null,
    },
    stale: { limitDays: null, isStale: false },
    papers: { lineFamily: "property", required: [], missing: 0, uploaded: [] },
    adjuster: null,
    motorReference: null,
    ...over,
  };
}

/** The list envelope `/claims` answers — `stageCounts` is part of it (owner decision 166's strip). */
export function claimsPage(
  items: Claim[],
  over: {
    total?: number;
    page?: number;
    pageSize?: number;
    stageCounts?: Record<string, number>;
  } = {},
) {
  return {
    items,
    total: over.total ?? items.length,
    page: over.page ?? 0,
    pageSize: over.pageSize ?? 25,
    stageCounts: over.stageCounts ?? {},
  };
}

export const CLAIMS_API = "http://localhost:4000/claims";
export const CLAIM_FILE_URL = `${CLAIMS_API}/${CLAIM_ID}/file`;
