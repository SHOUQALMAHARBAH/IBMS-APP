import { describe, expect, it } from 'vitest';
import { ClaimStatus } from '@ibms/db';
import {
  CLAIM_REOPENS_TO,
  allowedNextStatuses,
  isWorkflowTransitionAllowed,
  WORKFLOW_TRANSITIONS,
  WorkflowEntityType,
} from './workflow-transitions.config';

// One row per entity in backlog A.6 / ibms-brain/meta/lex/
// workflow-state-transitions.md's entity list, table-driven so adding a
// twelfth workflow entity without a WORKFLOW_TRANSITIONS entry fails loudly
// here instead of only at the TypeScript Record<Status, ...> level.
const entityTypes: WorkflowEntityType[] = [
  'Opportunity',
  'RFQInsurer',
  'Policy',
  'Endorsement',
  'Claim',
  'Complaint',
  'RenewalCase',
  'Invoice',
  'DataSubjectRequest',
  'IncidentReport',
  'DisposalBatch',
  'Lead',
  'KYCRecord',
  'Customer',
  'NeedsAssessment',
  'InsuranceProgram',
  'CrossSellOpportunity',
  'UpSellRecommendation',
];

describe('WORKFLOW_TRANSITIONS', () => {
  it.each(entityTypes)('%s has a transition map entry', (entityType) => {
    expect(WORKFLOW_TRANSITIONS[entityType]).toBeDefined();
  });

  it.each(entityTypes)(
    '%s: every listed target status is itself a key (no dangling target)',
    (entityType) => {
      const map = WORKFLOW_TRANSITIONS[entityType] as Record<
        string,
        readonly string[]
      >;
      const knownStatuses = new Set(Object.keys(map));
      for (const [from, targets] of Object.entries(map)) {
        for (const target of targets) {
          expect(
            knownStatuses.has(target),
            `${entityType}.${from} lists "${target}" as reachable, but "${target}" is not a key in the map`,
          ).toBe(true);
        }
      }
    },
  );

  it.each(entityTypes)(
    '%s: at least one terminal state exists',
    (entityType) => {
      const map = WORKFLOW_TRANSITIONS[entityType] as Record<
        string,
        readonly string[]
      >;
      const hasTerminal = Object.values(map).some(
        (targets) => targets.length === 0,
      );
      expect(hasTerminal).toBe(true);
    },
  );

  it.each(entityTypes)('%s: no status transitions to itself', (entityType) => {
    const map = WORKFLOW_TRANSITIONS[entityType] as Record<
      string,
      readonly string[]
    >;
    for (const [from, targets] of Object.entries(map)) {
      expect(targets).not.toContain(from);
    }
  });
});

describe('isWorkflowTransitionAllowed', () => {
  // Spot checks against the cited sources in workflow-transitions.config.ts,
  // not a restatement of the whole map — the completeness/no-dangling-target
  // tests above already cover full-map shape.
  it('allows Opportunity NEEDS_CONFIRMED -> RFQ_ISSUED (policy-lifecycle.md)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'Opportunity',
        'NEEDS_CONFIRMED',
        'RFQ_ISSUED',
      ),
    ).toBe(true);
  });

  it('rejects Opportunity NEEDS_CONFIRMED -> PLACEMENT (skips the whole flow)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'Opportunity',
        'NEEDS_CONFIRMED',
        'PLACEMENT',
      ),
    ).toBe(false);
  });

  it('allows Opportunity RENEGOTIATE -> RFQ_ISSUED (loops back to re-market)', () => {
    expect(
      isWorkflowTransitionAllowed('Opportunity', 'RENEGOTIATE', 'RFQ_ISSUED'),
    ).toBe(true);
  });

  it('rejects any move out of a terminal Opportunity status', () => {
    expect(
      isWorkflowTransitionAllowed('Opportunity', 'PLACEMENT', 'CLOSED_LOST'),
    ).toBe(false);
  });

  it('allows Policy DISCREPANCY -> CHECKING_IN_PROGRESS (re-check loop, policy-lifecycle.md)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'Policy',
        'DISCREPANCY',
        'CHECKING_IN_PROGRESS',
      ),
    ).toBe(true);
  });

  it('rejects Policy DISCREPANCY -> DELIVERED (a discrepancy blocks delivery)', () => {
    expect(
      isWorkflowTransitionAllowed('Policy', 'DISCREPANCY', 'DELIVERED'),
    ).toBe(false);
  });

  /*
   * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — THE LIGHT CLAIM STATES. The office follows a claim; it does
   * not assess, approve or settle one.
   *
   *   reported → sent to the company ⇄ company asked for papers → company decided ⇄ customer told → closed
   *
   * Asserted as the WHOLE map, so an edge added or dropped fails here by name rather than being
   * found by whichever service test happens to walk it.
   */
  describe('Claim — the light states (module 10, «قرارات ٩ تشرين الأول» رقم ٤٣)', () => {
    const ALLOWED: readonly (readonly [ClaimStatus, ClaimStatus])[] = [
      ['REPORTED', 'SENT_TO_COMPANY'],
      ['REPORTED', 'CLOSED'],
      ['SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS'],
      ['SENT_TO_COMPANY', 'COMPANY_DECIDED'],
      ['SENT_TO_COMPANY', 'CLOSED'],
      ['COMPANY_ASKED_FOR_PAPERS', 'SENT_TO_COMPANY'],
      ['COMPANY_ASKED_FOR_PAPERS', 'COMPANY_DECIDED'],
      ['COMPANY_ASKED_FOR_PAPERS', 'CLOSED'],
      ['COMPANY_DECIDED', 'CUSTOMER_TOLD'],
      ['COMPANY_DECIDED', 'CLOSED'],
      ['CUSTOMER_TOLD', 'COMPANY_DECIDED'],
      ['CUSTOMER_TOLD', 'CLOSED'],
      // Decision 231 — a closed claim is opened again, to where its follow-up had reached.
      ['CLOSED', 'COMPANY_DECIDED'],
      ['CLOSED', 'SENT_TO_COMPANY'],
      ['CLOSED', 'REPORTED'],
    ];
    const RETIRED: readonly ClaimStatus[] = [
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'DECLINED',
      'SETTLED',
    ];

    it.each(ALLOWED)('allows Claim %s -> %s', (from, to) => {
      expect(isWorkflowTransitionAllowed('Claim', from, to)).toBe(true);
    });

    it('and allows NOTHING else — every other pair of claim statuses is refused', () => {
      const allowed = new Set(ALLOWED.map(([from, to]) => `${from}>${to}`));
      const all = Object.values(ClaimStatus);
      const granted: string[] = [];
      for (const from of all) {
        for (const to of all) {
          if (isWorkflowTransitionAllowed('Claim', from, to)) {
            granted.push(`${from}>${to}`);
          }
        }
      }
      expect(granted.sort()).toEqual([...allowed].sort());
    });

    it('allows Claim COMPANY_DECIDED -> CLOSED — decision 229/5: the service opens it only with a written reason and «could not be reached»', () => {
      expect(
        isWorkflowTransitionAllowed('Claim', 'COMPANY_DECIDED', 'CLOSED'),
      ).toBe(true);
    });

    it('refuses Claim REPORTED -> COMPANY_DECIDED (a company cannot decide a claim it was never sent)', () => {
      expect(
        isWorkflowTransitionAllowed('Claim', 'REPORTED', 'COMPANY_DECIDED'),
      ).toBe(false);
    });

    it('CLOSED leads only BACK — to where a reopening returns a claim (decision 231) — and to nothing else', () => {
      expect(WORKFLOW_TRANSITIONS.Claim.CLOSED).toEqual([
        'COMPANY_DECIDED',
        'SENT_TO_COMPANY',
        'REPORTED',
      ]);
      expect(WORKFLOW_TRANSITIONS.Claim.CLOSED).toEqual([...CLAIM_REOPENS_TO]);
      expect(
        isWorkflowTransitionAllowed('Claim', 'CLOSED', 'CUSTOMER_TOLD'),
      ).toBe(false);
    });

    it.each(RETIRED)(
      'the older word %s leads nowhere — a row somehow left on it cannot move by any route',
      (old) => {
        expect(WORKFLOW_TRANSITIONS.Claim[old]).toEqual([]);
        for (const to of Object.values(ClaimStatus)) {
          expect(isWorkflowTransitionAllowed('Claim', old, to)).toBe(false);
        }
      },
    );

    it('and no light state leads INTO an older word', () => {
      const targets = Object.values(WORKFLOW_TRANSITIONS.Claim).flat();
      expect(targets.filter((t) => RETIRED.includes(t))).toEqual([]);
    });
  });

  it('allows DataSubjectRequest IN_PROGRESS -> PARTIALLY_FULFILLED (M04 open-retention-flag rule)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'DataSubjectRequest',
        'IN_PROGRESS',
        'PARTIALLY_FULFILLED',
      ),
    ).toBe(true);
  });

  it('rejects DataSubjectRequest RECEIVED -> FULFILLED (skips identity verification)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'DataSubjectRequest',
        'RECEIVED',
        'FULFILLED',
      ),
    ).toBe(false);
  });

  it('follows IncidentReport in order, with the one branch of PRIV-SOP-09 exception 1', () => {
    const chain: Array<
      Parameters<typeof isWorkflowTransitionAllowed<'IncidentReport'>>[1]
    > = [
      'REPORTED',
      'CONTAINED',
      'IMPACT_ASSESSED',
      'CLASSIFIED',
      'NOTIFIED',
      'RECOVERED',
      'CLOSED',
    ];
    for (let i = 0; i < chain.length - 1; i++) {
      expect(
        isWorkflowTransitionAllowed('IncidentReport', chain[i], chain[i + 1]),
      ).toBe(true);
    }
    expect(
      isWorkflowTransitionAllowed('IncidentReport', 'REPORTED', 'CLASSIFIED'),
    ).toBe(false);
    expect(
      isWorkflowTransitionAllowed('IncidentReport', 'CLASSIFIED', 'RECOVERED'),
    ).toBe(true);
    expect(
      isWorkflowTransitionAllowed('IncidentReport', 'CLASSIFIED', 'CLOSED'),
    ).toBe(false);
  });

  it('follows DisposalBatch strictly linearly (M06 dual-control chain)', () => {
    const chain: Array<
      Parameters<typeof isWorkflowTransitionAllowed<'DisposalBatch'>>[1]
    > = ['NOMINATED', 'MANAGER_APPROVED', 'DPO_APPROVED', 'EXECUTED', 'CLOSED'];
    for (let i = 0; i < chain.length - 1; i++) {
      expect(
        isWorkflowTransitionAllowed('DisposalBatch', chain[i], chain[i + 1]),
      ).toBe(true);
    }
    expect(
      isWorkflowTransitionAllowed('DisposalBatch', 'NOMINATED', 'DPO_APPROVED'),
    ).toBe(false);
  });

  it('allows Lead NEW -> CONTACTED -> QUALIFIED -> CONVERTED_TO_PROSPECT (backlog Part C #1, verbatim)', () => {
    const chain: Array<
      Parameters<typeof isWorkflowTransitionAllowed<'Lead'>>[1]
    > = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED_TO_PROSPECT'];
    for (let i = 0; i < chain.length - 1; i++) {
      expect(isWorkflowTransitionAllowed('Lead', chain[i], chain[i + 1])).toBe(
        true,
      );
    }
  });

  it('allows a Lead to be disqualified right after first contact, not only once qualified', () => {
    expect(isWorkflowTransitionAllowed('Lead', 'NEW', 'DISQUALIFIED')).toBe(
      true,
    );
    expect(
      isWorkflowTransitionAllowed('Lead', 'CONTACTED', 'DISQUALIFIED'),
    ).toBe(true);
  });

  it('rejects Lead NEW -> QUALIFIED (skips CONTACTED)', () => {
    expect(isWorkflowTransitionAllowed('Lead', 'NEW', 'QUALIFIED')).toBe(false);
  });

  it('rejects any move out of a terminal Lead status', () => {
    expect(
      isWorkflowTransitionAllowed(
        'Lead',
        'CONVERTED_TO_PROSPECT',
        'DISQUALIFIED',
      ),
    ).toBe(false);
  });

  it('follows the KYCRecord model comment chain (backlog Part C #3-4, verbatim)', () => {
    const chain: Array<
      Parameters<typeof isWorkflowTransitionAllowed<'KYCRecord'>>[1]
    > = [
      'DRAFT',
      'SUBMITTED',
      'SCREENING',
      'EDD',
      'COMPLIANCE_REVIEW',
      'APPROVED',
      'PERIODIC_REVIEW_DUE',
    ];
    for (let i = 0; i < chain.length - 1; i++) {
      expect(
        isWorkflowTransitionAllowed('KYCRecord', chain[i], chain[i + 1]),
      ).toBe(true);
    }
  });

  it('allows KYCRecord SCREENING -> COMPLIANCE_REVIEW directly (no EDD needed on a clear result)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'KYCRecord',
        'SCREENING',
        'COMPLIANCE_REVIEW',
      ),
    ).toBe(true);
  });

  it('rejects KYCRecord DRAFT -> SCREENING (skips SUBMITTED)', () => {
    expect(isWorkflowTransitionAllowed('KYCRecord', 'DRAFT', 'SCREENING')).toBe(
      false,
    );
  });

  it('rejects any move out of a terminal KYCRecord status', () => {
    expect(isWorkflowTransitionAllowed('KYCRecord', 'REJECTED', 'DRAFT')).toBe(
      false,
    );
  });

  it('allows Customer PENDING_KYC -> ACTIVE (the sole legal activation move)', () => {
    expect(
      isWorkflowTransitionAllowed('Customer', 'PENDING_KYC', 'ACTIVE'),
    ).toBe(true);
  });

  it('rejects Customer PENDING_KYC -> SUSPENDED (cannot suspend before activation)', () => {
    expect(
      isWorkflowTransitionAllowed('Customer', 'PENDING_KYC', 'SUSPENDED'),
    ).toBe(false);
  });

  it('allows NeedsAssessment DRAFT -> PENDING_REVIEW -> REVIEWED -> APPROVED (backlog Part C #5)', () => {
    const chain: Array<
      Parameters<typeof isWorkflowTransitionAllowed<'NeedsAssessment'>>[1]
    > = ['DRAFT', 'PENDING_REVIEW', 'REVIEWED', 'APPROVED'];
    for (let i = 0; i < chain.length - 1; i++) {
      expect(
        isWorkflowTransitionAllowed('NeedsAssessment', chain[i], chain[i + 1]),
      ).toBe(true);
    }
  });

  it('rejects NeedsAssessment DRAFT -> REVIEWED (skips the review submission)', () => {
    expect(
      isWorkflowTransitionAllowed('NeedsAssessment', 'DRAFT', 'REVIEWED'),
    ).toBe(false);
  });

  it('rejects NeedsAssessment PENDING_REVIEW -> APPROVED (a review must be recorded first)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'NeedsAssessment',
        'PENDING_REVIEW',
        'APPROVED',
      ),
    ).toBe(false);
  });

  it('lets a manager bounce a NeedsAssessment back to DRAFT from either review stage', () => {
    expect(
      isWorkflowTransitionAllowed('NeedsAssessment', 'PENDING_REVIEW', 'DRAFT'),
    ).toBe(true);
    expect(
      isWorkflowTransitionAllowed('NeedsAssessment', 'REVIEWED', 'DRAFT'),
    ).toBe(true);
  });

  it('rejects any move out of a terminal NeedsAssessment status', () => {
    expect(
      isWorkflowTransitionAllowed('NeedsAssessment', 'APPROVED', 'DRAFT'),
    ).toBe(false);
    expect(
      isWorkflowTransitionAllowed('NeedsAssessment', 'REJECTED', 'DRAFT'),
    ).toBe(false);
  });

  it('allows InsuranceProgram DRAFT -> FINALIZED and back (reopen) (backlog Part C #7)', () => {
    expect(
      isWorkflowTransitionAllowed('InsuranceProgram', 'DRAFT', 'FINALIZED'),
    ).toBe(true);
    expect(
      isWorkflowTransitionAllowed('InsuranceProgram', 'FINALIZED', 'DRAFT'),
    ).toBe(true);
  });

  it('rejects any move out of a SUPERSEDED InsuranceProgram (terminal)', () => {
    expect(
      isWorkflowTransitionAllowed('InsuranceProgram', 'SUPERSEDED', 'DRAFT'),
    ).toBe(false);
    expect(
      isWorkflowTransitionAllowed(
        'InsuranceProgram',
        'SUPERSEDED',
        'FINALIZED',
      ),
    ).toBe(false);
  });

  it('allows CrossSellOpportunity OPEN -> CONVERTED and OPEN -> DISMISSED (backlog Part C #8)', () => {
    expect(
      isWorkflowTransitionAllowed('CrossSellOpportunity', 'OPEN', 'CONVERTED'),
    ).toBe(true);
    expect(
      isWorkflowTransitionAllowed('CrossSellOpportunity', 'OPEN', 'DISMISSED'),
    ).toBe(true);
  });

  it('rejects any move out of a resolved CrossSellOpportunity (both non-OPEN states terminal)', () => {
    expect(
      isWorkflowTransitionAllowed(
        'CrossSellOpportunity',
        'CONVERTED',
        'DISMISSED',
      ),
    ).toBe(false);
    expect(
      isWorkflowTransitionAllowed('CrossSellOpportunity', 'DISMISSED', 'OPEN'),
    ).toBe(false);
  });

  it('allows UpSellRecommendation OPEN -> CONVERTED and OPEN -> DISMISSED (backlog Part C #9)', () => {
    expect(
      isWorkflowTransitionAllowed('UpSellRecommendation', 'OPEN', 'CONVERTED'),
    ).toBe(true);
    expect(
      isWorkflowTransitionAllowed('UpSellRecommendation', 'OPEN', 'DISMISSED'),
    ).toBe(true);
  });

  it('rejects any move out of a resolved UpSellRecommendation (both non-OPEN states terminal)', () => {
    expect(
      isWorkflowTransitionAllowed('UpSellRecommendation', 'CONVERTED', 'OPEN'),
    ).toBe(false);
    expect(
      isWorkflowTransitionAllowed(
        'UpSellRecommendation',
        'DISMISSED',
        'CONVERTED',
      ),
    ).toBe(false);
  });
});

describe('allowedNextStatuses', () => {
  it('returns an empty array for a terminal status', () => {
    expect(allowedNextStatuses('Opportunity', 'PLACEMENT')).toEqual([]);
  });

  it('returns the configured targets for a non-terminal status', () => {
    expect(allowedNextStatuses('DisposalBatch', 'NOMINATED')).toEqual([
      'MANAGER_APPROVED',
    ]);
  });
});
