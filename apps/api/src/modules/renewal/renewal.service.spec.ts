import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { RenewalService } from './renewal.service';
import type { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { LossRatioService } from '../loss-ratio/loss-ratio.service';
import type { AuditService } from '../audit/audit.service';
import { licensedOffice } from '../compliance-risk/license-gate.double';
import type { LegalValueRepository } from '../../repositories/legal-value.repository';
import type { WorkingCalendarService } from '../calendar/working-calendar.service';
import type { RetentionCaseRepository } from '../../repositories/retention-case.repository';
import type { EndorsementRepository } from '../../repositories/endorsement.repository';
import type { RenewalChainReader } from './renewal-chain.reader';
import { ARTICLE_15_D_LEGAL_VALUE_CODES } from '../compliance-risk/article-15-d.config';

const ACTOR = 'user-1';

function caseRow(over: Record<string, unknown> = {}) {
  return {
    id: 'rc-1',
    policyId: 'pol-1',
    status: 'RENEWAL_DUE',
    leadTimeDays: 90,
    triggeredAt: new Date('2026-09-01T00:00:00.000Z'),
    riskChangedSinceLastRenewal: false,
    insurerTermsWorsened: false,
    retentionEscalatedAt: null,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    statements: [],
    policy: {
      id: 'pol-1',
      customerId: 'cust-1',
      policyNumber: 'POL-0001',
      insuranceLine: 'Property All Risks',
      insurerId: 'ins-1',
      status: 'ACTIVE',
      inceptionDate: new Date('2026-01-01T00:00:00.000Z'),
      expiryDate: new Date('2026-12-31T00:00:00.000Z'),
      issuedPremium: new Prisma.Decimal('1000.000'),
      requestedPremium: new Prisma.Decimal('1000.000'),
      customer: {
        legalName: 'Acme Ltd',
        customerNumber: 41,
        customerType: 'CORPORATE',
        ownerUserId: 'user-owner',
        blockedOn: null,
        identityErasedAt: null,
      },
      insuranceLine_managed: {
        nameEn: 'Property All Risks',
        nameAr: 'جميع أخطار الممتلكات',
        code: 'PROPERTY_ALL_RISKS',
      },
      officeInsuranceLine: null,
      insuranceLineId: 'line-1',
      officeInsuranceLineId: null,
      insurer: {
        id: 'ins-1',
        financialStrengthRating: null,
        insuranceCompany: null,
        insurerMaster: null,
        legalName: 'Sample Insurance',
        legalNameAr: null,
        isActive: true,
      },
      contractContent: null,
      schedules: [],
      endNotices: [],
    },
    lossRatio: null,
    insurerNotices: [],
    opportunity: null,
    renewedPolicy: null,
    responsibleUserId: 'user-owner',
    outcome: null,
    outcomeReason: null,
    outcomeNote: null,
    outcomeAt: null,
    outcomeByUserId: null,
    renewedPolicyId: null,
    notRemarketedReason: null,
    renewalRequestedOn: null,
    requestReachedInsurerOn: null,
    insurerAnswer: null,
    insurerAnsweredOn: null,
    agreedOtherwise: false,
    ...over,
  };
}

/** A renewal opportunity whose policy has already been issued, with one request to `asked`. */
function issuedOpportunity(insurerId: string, asked = 3) {
  return {
    id: 'opp-1',
    status: 'PLACEMENT',
    policy: {
      id: 'pol-2',
      policyNumber: 'POL-0002',
      insurerId,
      status: 'ACTIVE',
      discardedAt: null,
    },
    rfqs: [{ id: 'rfq-1', _count: { insurerSubmissions: asked } }],
  };
}

const CANDIDATE = {
  id: 'pol-1',
  customerId: 'cust-1',
  expiryDate: new Date(),
  insuranceLineId: 'line-1',
  customer: { ownerUserId: 'user-owner' },
};

function makeDeps(over: Record<string, unknown> = {}) {
  const cases = {
    findRenewalCandidates: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({
      id: 'rc-1',
      policyId: 'pol-1',
      status: 'RENEWAL_DUE',
      leadTimeDays: 90,
      riskChangedSinceLastRenewal: false,
      insurerTermsWorsened: false,
      opportunityId: 'opp-1',
    }),
    findWindowLines: vi.fn().mockResolvedValue([]),
    findOpenWithoutOpportunity: vi.fn().mockResolvedValue([]),
    attachOpportunity: vi.fn().mockResolvedValue('opp-9'),
    findWorkPage: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    userNames: vi.fn().mockResolvedValue(new Map()),
    findChain: vi.fn().mockResolvedValue([]),
    findPlacedQuotationTerms: vi.fn().mockResolvedValue(null),
    recordOutcome: vi.fn().mockResolvedValue(true),
    clearOutcome: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(caseRow()),
    findByPolicyId: vi.fn().mockResolvedValue(caseRow()),
    writeStatement: vi.fn().mockResolvedValue({
      id: 'rc-1',
      policyId: 'pol-1',
      status: 'RENEWAL_DUE',
      leadTimeDays: 90,
      riskChangedSinceLastRenewal: true,
      insurerTermsWorsened: false,
    }),
    ...(over.cases as object),
  };
  const workflow = { transition: vi.fn().mockResolvedValue({ id: 'rc-1' }) };
  const sla = {
    startTimer: vi.fn().mockResolvedValue([]),
    resolve: vi.fn().mockResolvedValue(undefined),
    // The office's own window: ninety days from the day asked, as its durations row says.
    computeDueAt: vi
      .fn()
      .mockImplementation((_workflow: string, base: Date) =>
        Promise.resolve(new Date(base.getTime() + 90 * 86_400_000)),
      ),
    ...(over.sla as object),
  };
  const lossRatio = {
    recomputeForPolicy: vi.fn().mockResolvedValue({ recomputed: true }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const legalValues = {
    // Three insurers per request (art. 15/د); every other figure is absent in these tests.
    findInForce: vi.fn().mockImplementation((code: string) =>
      Promise.resolve(
        code === ARTICLE_15_D_LEGAL_VALUE_CODES.minInsurers
          ? {
              numericValue: new Prisma.Decimal(3),
              sourceArticle: 'المادة ١٥/د',
              sourceInstrument: 'CBJ_INSTRUCTIONS_9_2026',
              effectiveFrom: null,
            }
          : null,
      ),
    ),
  };
  const calendars = {
    forOffice: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: [],
      officeHolidays: [],
    }),
  };
  const retention = {
    escalateAndCreateRetentionCase: vi.fn().mockResolvedValue({
      id: 'ret-1',
      customerId: 'cust-1',
      reason: 'lapse_risk',
      status: 'OPEN',
    }),
  };
  const chains = {
    forPolicy: vi.fn().mockResolvedValue({
      consecutiveYears: 1,
      stoppedBy: 'NO_RECORD_BEFORE',
      exemptRenewalsInARow: 0,
      groupMedicalYearsLeft: 3,
      maxYears: 3,
      article: null,
    }),
  };
  const endorsements = {
    sumAppliedPremiumAdjustments: vi
      .fn()
      .mockResolvedValue(new Prisma.Decimal(0)),
  };
  const service = new RenewalService(
    cases as unknown as RenewalCaseRepository,
    workflow as unknown as WorkflowTransitionService,
    sla as unknown as SlaTimerService,
    lossRatio as unknown as LossRatioService,
    audit as unknown as AuditService,
    licensedOffice(),
    legalValues as unknown as LegalValueRepository,
    calendars as unknown as WorkingCalendarService,
    retention as unknown as RetentionCaseRepository,
    endorsements as unknown as EndorsementRepository,
    chains as unknown as RenewalChainReader,
  );
  return { service, cases, workflow, sla, lossRatio, audit, retention };
}

describe('RenewalService.runSweep (Part 3.9 lead-time trigger)', () => {
  it('opens a case per candidate, starts the SLA timer, and triggers the loss-ratio recompute', async () => {
    const deps = makeDeps({
      cases: {
        findRenewalCandidates: vi.fn().mockResolvedValue([CANDIDATE]),
      },
    });
    const result = await deps.service.runSweep(ACTOR);

    expect(result).toMatchObject({ scanned: 1, opened: 1, failed: 0 });
    // The gap IMPROVEMENTS.md §3.6 records: this is the producer both of
    // these consumers were waiting on.
    expect(deps.sla.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'RenewalCase',
        workflowName: 'renewal_workflow_start',
      }),
    );
    expect(deps.lossRatio.recomputeForPolicy).toHaveBeenCalledWith(
      'pol-1',
      { reason: 'renewal-case-opened' },
      ACTOR,
    );
  });

  it('counts a concurrent double-open (P2002) as a skip, not a failure', async () => {
    const deps = makeDeps({
      cases: {
        findRenewalCandidates: vi.fn().mockResolvedValue([CANDIDATE]),
        create: vi.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('dupe', {
            code: 'P2002',
            clientVersion: 'x',
          }),
        ),
      },
    });
    const result = await deps.service.runSweep(ACTOR);
    expect(result).toMatchObject({
      opened: 0,
      skippedAlreadyOpen: 1,
      failed: 0,
    });
  });

  it('isolates a failing row so one bad policy never aborts the sweep', async () => {
    const deps = makeDeps({
      cases: {
        findRenewalCandidates: vi.fn().mockResolvedValue([
          { ...CANDIDATE, id: 'pol-bad' },
          { ...CANDIDATE, id: 'pol-ok' },
        ]),
        create: vi
          .fn()
          .mockRejectedValueOnce(new Error('db blew up'))
          .mockResolvedValue({
            id: 'rc-2',
            policyId: 'pol-ok',
            status: 'RENEWAL_DUE',
            leadTimeDays: 90,
            riskChangedSinceLastRenewal: false,
            insurerTermsWorsened: false,
            opportunityId: 'opp-2',
          }),
      },
    });
    const result = await deps.service.runSweep(ACTOR);
    expect(result).toMatchObject({ scanned: 2, opened: 1, failed: 1 });
  });

  it('still opens the case when the SLA timer fails — the case row is authoritative', async () => {
    const deps = makeDeps({
      cases: {
        findRenewalCandidates: vi.fn().mockResolvedValue([CANDIDATE]),
      },
    });
    deps.sla.startTimer.mockRejectedValueOnce(new Error('sla down'));
    const result = await deps.service.runSweep(ACTOR);
    expect(result.opened).toBe(1);
  });

  it('skips the timer for a policy with no expiry date rather than throwing', async () => {
    const deps = makeDeps({
      cases: {
        findRenewalCandidates: vi
          .fn()
          .mockResolvedValue([{ ...CANDIDATE, expiryDate: null }]),
        findByPolicyId: vi.fn().mockResolvedValue(
          caseRow({
            policy: { ...caseRow().policy, expiryDate: null },
          }),
        ),
      },
    });
    const result = await deps.service.runSweep(ACTOR);
    expect(result.opened).toBe(1);
    expect(deps.sla.startTimer).not.toHaveBeenCalled();
  });
});

describe('RenewalService.transition', () => {
  it('moves the status ONLY through the workflow engine', async () => {
    const deps = makeDeps();
    await deps.service.transition('rc-1', 'IN_PROGRESS', ACTOR);
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'RenewalCase',
        entityId: 'rc-1',
        toStatus: 'IN_PROGRESS',
      }),
    );
  });

  it('is idempotent when the case is already in the target status', async () => {
    const deps = makeDeps();
    await deps.service.transition('rc-1', 'RENEWAL_DUE', ACTOR);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('module 18 item 8: refuses to END a renewal by moving its stage — it ends by its outcome', async () => {
    const deps = makeDeps();
    for (const end of ['RENEWED', 'LAPSED', 'CANCELLED'] as const) {
      await expect(
        deps.service.transition('rc-1', end, ACTOR),
      ).rejects.toMatchObject({
        response: { code: 'RENEWAL_ENDS_BY_ITS_OUTCOME' },
      });
    }
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('leaves the timer open while the case is still live work', async () => {
    const deps = makeDeps();
    await deps.service.transition('rc-1', 'QUOTES_OBTAINED', ACTOR);
    expect(deps.sla.resolve).not.toHaveBeenCalled();
  });

  it('404s an unknown case', async () => {
    const deps = makeDeps({
      cases: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.transition('nope', 'IN_PROGRESS', ACTOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('RenewalService.setFlags', () => {
  it('records the re-marketing trigger with a before/after audit row', async () => {
    const deps = makeDeps();
    await deps.service.setFlags(
      'rc-1',
      { riskChangedSinceLastRenewal: true },
      ACTOR,
    );
    expect(deps.cases.writeStatement).toHaveBeenCalledWith(
      'rc-1',
      { kind: 'RISK_CHANGED', act: 'STATED', byUserId: ACTOR },
      expect.arrayContaining(['RENEWAL_DUE', 'IN_PROGRESS']),
    );
    expect(deps.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'RenewalCase',
        action: 'UPDATE',
      }),
    );
  });

  it('422s when neither flag is supplied', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.setFlags('rc-1', {}, ACTOR),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('OWNER DECISION 243/3 — «false» is refused by name: a statement is withdrawn with its reason, never switched off', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.setFlags(
        'rc-1',
        { riskChangedSinceLastRenewal: true, insurerTermsWorsened: false },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_STATEMENT_IS_WITHDRAWN_WITH_A_REASON' },
    });
    expect(deps.cases.writeStatement).not.toHaveBeenCalled();
  });

  it('what is stated already is not stated twice', async () => {
    const deps = makeDeps({
      cases: {
        findById: vi
          .fn()
          .mockResolvedValue(caseRow({ insurerTermsWorsened: true })),
      },
    });
    await deps.service.setFlags('rc-1', { insurerTermsWorsened: true }, ACTOR);
    expect(deps.cases.writeStatement).not.toHaveBeenCalled();
  });

  it('a renewal that ended between the read and the write says so, instead of answering as if it was stated', async () => {
    const deps = makeDeps({
      cases: {
        writeStatement: vi.fn().mockResolvedValue(null),
        findById: vi
          .fn()
          .mockResolvedValueOnce(caseRow())
          .mockResolvedValue(caseRow({ status: 'LAPSED' })),
      },
    });
    await expect(
      deps.service.setFlags('rc-1', { insurerTermsWorsened: true }, ACTOR),
    ).rejects.toMatchObject({ response: { code: 'RENEWAL_CASE_IS_CLOSED' } });
  });

  it('422s once the case has concluded — a closed renewal is not re-marketed', async () => {
    const deps = makeDeps({
      cases: {
        findById: vi.fn().mockResolvedValue(caseRow({ status: 'RENEWED' })),
      },
    });
    await expect(
      deps.service.setFlags('rc-1', { insurerTermsWorsened: true }, ACTOR),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

describe('RenewalService.runSweep — module 18', () => {
  it("item 1: the case is opened WITH its renewal opportunity, for the customer's own employee", async () => {
    const deps = makeDeps({
      cases: { findRenewalCandidates: vi.fn().mockResolvedValue([CANDIDATE]) },
    });
    await deps.service.runSweep(ACTOR);
    expect(deps.cases.create).toHaveBeenCalledWith(
      expect.objectContaining({
        policyId: 'pol-1',
        customerId: 'cust-1',
        responsibleUserId: 'user-owner',
        actorUserId: ACTOR,
      }),
    );
    // And the opportunity has its own audit row: ids and the flag, no name.
    expect(deps.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'Opportunity',
        entityId: 'opp-1',
        afterValue: expect.objectContaining({ isRenewal: true }) as unknown,
      }),
    );
  });

  it('item 2: a line the office named keeps ITS days on the case, and the others the office-wide ones', async () => {
    const deps = makeDeps({
      cases: {
        findWindowLines: vi
          .fn()
          .mockResolvedValue([
            { insuranceLineId: 'line-1', daysBeforeEnd: 45 },
          ]),
        findRenewalCandidates: vi
          .fn()
          .mockResolvedValue([
            CANDIDATE,
            { ...CANDIDATE, id: 'pol-2', insuranceLineId: 'line-2' },
          ]),
      },
    });
    await deps.service.runSweep(ACTOR);
    const [[window]] = deps.cases.findRenewalCandidates.mock
      .calls as unknown as [[{ perLine: { insuranceLineId: string }[] }]];
    expect(window.perLine).toHaveLength(1);
    expect(window.perLine[0].insuranceLineId).toBe('line-1');
    const days = deps.cases.create.mock.calls.map(
      (call: unknown[]) => (call[0] as { leadTimeDays: number }).leadTimeDays,
    );
    expect(days).toEqual([45, 90]);
  });

  it('item 2: with no window in force for the office nothing is opened — no figure of the code stands in', async () => {
    const deps = makeDeps({
      sla: {
        computeDueAt: vi
          .fn()
          .mockRejectedValue(new Error('SLA_POLICY_NOT_IN_FORCE')),
      },
    });
    const result = await deps.service.runSweep(ACTOR);
    expect(deps.cases.findRenewalCandidates).not.toHaveBeenCalled();
    expect(result.opened).toBe(0);
  });

  it('item 1: an open case older than module 18 gets the renewal opportunity it never had', async () => {
    const deps = makeDeps({
      cases: {
        findOpenWithoutOpportunity: vi.fn().mockResolvedValue([
          {
            id: 'rc-old',
            policy: { customerId: 'cust-1', customer: { ownerUserId: null } },
          },
        ]),
      },
    });
    const result = await deps.service.runSweep(ACTOR);
    expect(deps.cases.attachOpportunity).toHaveBeenCalledWith(
      expect.objectContaining({
        renewalCaseId: 'rc-old',
        customerId: 'cust-1',
      }),
    );
    expect(result.opportunitiesAttached).toBe(1);
  });
});

describe('RenewalService.recordOutcome (module 18 item 8)', () => {
  it('renewed with the SAME insurer is read off the issued policy, never typed', async () => {
    const deps = makeDeps({
      cases: {
        findById: vi
          .fn()
          .mockResolvedValue(
            caseRow({ opportunity: issuedOpportunity('ins-1') }),
          ),
      },
    });
    await deps.service.recordOutcome('rc-1', { outcome: 'RENEWED' }, ACTOR);
    expect(deps.cases.recordOutcome).toHaveBeenCalledWith(
      'rc-1',
      expect.objectContaining({
        outcome: 'RENEWED_SAME_INSURER',
        renewedPolicyId: 'pol-2',
        outcomeReason: null,
      }),
    );
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'RENEWED' }),
    );
    expect(deps.sla.resolve).toHaveBeenCalled();
  });

  it("renewed with ANOTHER insurer where the issued policy is another company's", async () => {
    const deps = makeDeps({
      cases: {
        findById: vi
          .fn()
          .mockResolvedValue(
            caseRow({ opportunity: issuedOpportunity('ins-2') }),
          ),
      },
    });
    await deps.service.recordOutcome('rc-1', { outcome: 'RENEWED' }, ACTOR);
    expect(deps.cases.recordOutcome).toHaveBeenCalledWith(
      'rc-1',
      expect.objectContaining({ outcome: 'RENEWED_OTHER_INSURER' }),
    );
  });

  it('refuses «renewed» while no policy has been issued for the renewal — it issues nothing itself', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.recordOutcome('rc-1', { outcome: 'RENEWED' }, ACTOR),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_HAS_NO_NEW_POLICY' },
    });
    expect(deps.cases.recordOutcome).not.toHaveBeenCalled();
  });

  it('item 7: worse terms renewed with fewer than three insurers asked need the written reason — two is refused, three is not', async () => {
    const worse = (asked: number) =>
      makeDeps({
        cases: {
          findById: vi.fn().mockResolvedValue(
            caseRow({
              insurerTermsWorsened: true,
              opportunity: issuedOpportunity('ins-1', asked),
            }),
          ),
        },
      });
    const two = worse(2);
    await expect(
      two.service.recordOutcome('rc-1', { outcome: 'RENEWED' }, ACTOR),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_NEEDS_REASON_FOR_NO_NEW_QUOTATIONS' },
    });
    await two.service.recordOutcome(
      'rc-1',
      {
        outcome: 'RENEWED',
        notRemarketedReason: 'العميل طلب البقاء مع الشركة نفسها كتابةً',
      },
      ACTOR,
    );
    expect(two.cases.recordOutcome).toHaveBeenCalledWith(
      'rc-1',
      expect.objectContaining({
        notRemarketedReason: 'العميل طلب البقاء مع الشركة نفسها كتابةً',
      }),
    );
    const three = worse(3);
    await three.service.recordOutcome('rc-1', { outcome: 'RENEWED' }, ACTOR);
    expect(three.cases.recordOutcome).toHaveBeenCalledWith(
      'rc-1',
      expect.objectContaining({ notRemarketedReason: null }),
    );
  });

  it('a lost renewal needs its reason, and goes to the retention screen at once', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.recordOutcome('rc-1', { outcome: 'LOST' }, ACTOR),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_LOST_NEEDS_A_REASON' },
    });
    await deps.service.recordOutcome(
      'rc-1',
      { outcome: 'LOST', reason: 'PRICE' },
      ACTOR,
    );
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'LAPSED' }),
    );
    expect(deps.retention.escalateAndCreateRetentionCase).toHaveBeenCalledWith(
      expect.objectContaining({
        renewalCaseId: 'rc-1',
        customerId: 'cust-1',
        reason: 'lapse_risk',
      }),
    );
  });

  it('«another reason» is refused without the words that say which', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.recordOutcome(
        'rc-1',
        { outcome: 'LOST', reason: 'OTHER' },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_LOST_OTHER_NEEDS_A_NOTE' },
    });
  });

  it('«not wanted» closes the case and opens no retention case', async () => {
    const deps = makeDeps();
    await deps.service.recordOutcome('rc-1', { outcome: 'NOT_WANTED' }, ACTOR);
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'CANCELLED' }),
    );
    expect(
      deps.retention.escalateAndCreateRetentionCase,
    ).not.toHaveBeenCalled();
  });

  it('an outcome is recorded once: a second one, and the loser of two at once, are both told so', async () => {
    const already = makeDeps({
      cases: {
        findById: vi
          .fn()
          .mockResolvedValue(caseRow({ status: 'LAPSED', outcome: 'LOST' })),
      },
    });
    await expect(
      already.service.recordOutcome('rc-1', { outcome: 'NOT_WANTED' }, ACTOR),
    ).rejects.toBeInstanceOf(ConflictException);

    const raced = makeDeps({
      cases: { recordOutcome: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      raced.service.recordOutcome('rc-1', { outcome: 'NOT_WANTED' }, ACTOR),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_OUTCOME_ALREADY_RECORDED' },
    });
    expect(raced.workflow.transition).not.toHaveBeenCalled();
  });

  it("the audit row of an outcome carries the reason's CODE and nothing a person typed", async () => {
    const deps = makeDeps();
    await deps.service.recordOutcome(
      'rc-1',
      {
        outcome: 'LOST',
        reason: 'OTHER',
        note: 'سافر العميل خارج البلاد نهائياً',
      },
      ACTOR,
    );
    const rows = JSON.stringify(deps.audit.record.mock.calls);
    expect(rows).toContain('"outcomeReason":"OTHER"');
    expect(rows).not.toContain('سافر');
    expect(rows).not.toContain('Acme');
  });
});

describe('RenewalService.recordEndNotice (module 18 item 5)', () => {
  const policy = {
    id: 'pol-1',
    expiryDate: new Date('2026-12-31'),
    discardedAt: null,
  };

  it('refuses WhatsApp by name — it is not an approved way of telling a customer', async () => {
    const deps = makeDeps({
      cases: { findPolicyForEndNotice: vi.fn().mockResolvedValue(policy) },
    });
    await expect(
      deps.service.recordEndNotice(
        'pol-1',
        { kind: 'END_DATE', toldOn: '2026-01-05', channel: 'WHATSAPP' },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_NOTICE_CHANNEL_NOT_APPROVED' },
    });
  });

  it('refuses a policy with no end date: there is no date he could have been told', async () => {
    const deps = makeDeps({
      cases: {
        findPolicyForEndNotice: vi
          .fn()
          .mockResolvedValue({ ...policy, expiryDate: null }),
      },
    });
    await expect(
      deps.service.recordEndNotice(
        'pol-1',
        { kind: 'END_DATE', toldOn: '2026-01-05', channel: 'PHONE' },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      response: { code: 'POLICY_HAS_NO_END_DATE_TO_TELL' },
    });
  });

  it('refuses «the insurer wishes to renew» while no such notice from the insurer is recorded', async () => {
    const deps = makeDeps({
      cases: { findPolicyForEndNotice: vi.fn().mockResolvedValue(policy) },
    });
    await expect(
      deps.service.recordEndNotice(
        'pol-1',
        {
          kind: 'INSURER_WISHES_TO_RENEW',
          toldOn: '2026-01-05',
          channel: 'PHONE',
        },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      response: { code: 'RENEWAL_INTENT_NOT_RECEIVED_YET' },
    });
  });
});

describe('RenewalService.get — the group-medical exemption (module 18 item 7)', () => {
  const leftOn = async (code: string) => {
    const row = caseRow();
    const deps = makeDeps({
      cases: {
        findById: vi.fn().mockResolvedValue({
          ...row,
          policy: {
            ...row.policy,
            insuranceLine_managed: { nameEn: 'x', nameAr: 'x', code },
          },
        }),
      },
    });
    return (await deps.service.get('rc-1')).chain.groupMedicalYearsLeft;
  };

  it('says how many of its years are left on the medical line, and nothing about them on a motor one', async () => {
    expect(await leftOn('MEDICAL_HEALTH')).toBe(3);
    expect(await leftOn('MOTOR_COMPREHENSIVE')).toBeNull();
  });
});
