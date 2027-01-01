import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { describe, expect, it, vi } from 'vitest';
import type { CustomerRepository } from '../../repositories/customer.repository';
import { segregatedOfficeDutySegregation } from '../duty-segregation/duty-segregation.double';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DsrService } from './dsr.service';
import type { DsrRepository } from '../../repositories/dsr.repository';
import type { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import type { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { AuditService } from '../audit/audit.service';

/** Module 11 — every outcome is recorded with its reason. */
const REASON = 'Answered in writing.';
const MEANS = { verificationMeans: 'His identity card was seen.' };
const TOLD = { noticeSentOn: '2026-09-10', noticeChannel: 'POST' };

const row = (over: Record<string, unknown> = {}) => ({
  id: 'dsr-1',
  customerId: 'cust-1',
  insuredPersonId: null,
  type: 'ACCESS',
  status: 'RECEIVED',
  receivedAt: new Date('2026-09-01T09:00:00.000Z'),
  identityVerifiedAt: null,
  slaDueAt: new Date('2026-09-22T00:00:00.000Z'),
  accessExtensionAppliedAt: null,
  extensionReason: null,
  retentionScheduleReference: null,
  partialFulfilmentJustification: null,
  closedAt: null,
  dpoHandlerUserId: null,
  processedByUserId: null,
  closedByUserId: null,
  rejectionReason: null,
  noOpenRetentionHoldConfirmedAt: null,
  createdAt: new Date('2026-09-01T09:00:00.000Z'),
  serialYear: 2026,
  serialNumber: 14,
  requesterCapacity: 'SELF',
  requesterName: null,
  authorityDocumentId: null,
  otherSubjectKind: null,
  otherSubjectName: null,
  verificationMeans: null,
  verifiedByUserId: null,
  referredToDpoAt: null,
  legalAdviceNote: null,
  extensionNoticeSentOn: null,
  extensionNoticeChannel: null,
  answeredOn: new Date('2026-09-20T00:00:00.000Z'),
  answeredChannel: null,
  answeredByUserId: null,
  ...over,
});

const NOT_ERASED = {
  id: 'cust-1',
  customerNumber: 1,
  legalName: 'a',
  identityErasedAt: null,
};

function makeService(
  over: {
    repo?: Record<string, unknown>;
    legalHolds?: Record<string, unknown>;
    archive?: Record<string, unknown>;
    slaTimer?: Record<string, unknown>;
    customers?: Record<string, unknown>;
  } = {},
) {
  const repo = {
    customerExists: vi.fn().mockResolvedValue(true),
    insuredPersonCustomer: vi.fn().mockResolvedValue('cust-1'),
    insuredPersonNames: vi
      .fn()
      .mockResolvedValue(new Map([['ip-1', 'هدى المثال']])),
    customersNamed: vi
      .fn()
      .mockResolvedValue(
        new Map([
          [
            'cust-1',
            { customerNumber: 50, name: 'سامر المثال', erased: false },
          ],
        ]),
      ),
    userExists: vi.fn().mockResolvedValue(true),
    create: vi.fn().mockResolvedValue(row()),
    findById: vi.fn().mockResolvedValue(row()),
    findMany: vi.fn().mockResolvedValue([]),
    recordHandlerAssignment: vi.fn().mockResolvedValue({ count: 1 }),
    applyExtension: vi.fn().mockResolvedValue({ count: 1 }),
    // Module 11: his identity was erased by a disposal batch, which is what a DELETION marked done
    // needs. The refusal without it is asserted in its own test below.
    customerFile: vi.fn().mockResolvedValue({
      id: 'cust-1',
      customerNumber: 1,
      legalName: 'a',
      identityErasedAt: new Date('2026-09-10T09:00:00.000Z'),
    }),
    // Owner decision 242/7: his copy was downloaded, which is what an ACCESS request marked done
    // needs. The refusals without it are asserted in their own test below.
    copyTakenAt: vi
      .fn()
      .mockResolvedValue(new Date('2026-09-10T09:00:00.000Z')),
    consentsOfSubject: vi.fn().mockResolvedValue([]),
    recordOutcome: vi.fn().mockResolvedValue(undefined),
    ...over.repo,
  };
  // NOTHING IS IN THE BLOCKED RETENTION PHASE (batch 5 group 7c). An EMPTY array is what the real
  // repository returns when none of this subject's records has passed its period — the state every
  // assertion in this file is about, so each still exercises the code rather than the mock. The
  // refusal itself is proven in an api e2e, where the blocked state is constructed for real.
  const archive = {
    blockedCountsForSubject: vi.fn().mockResolvedValue([]),
    ...over.archive,
  };

  const legalHolds = {
    hasActiveHoldForSubject: vi.fn().mockResolvedValue(false),
    ...over.legalHolds,
  };
  const workflow = {
    transition: vi
      .fn()
      .mockImplementation(
        async (params: {
          entityId: string;
          toStatus: string;
          sideEffect?: (r: { id: string; status: string }) => Promise<void>;
        }) => {
          if (params.sideEffect) {
            await params.sideEffect({
              id: params.entityId,
              status: params.toStatus,
            });
          }
          return { id: params.entityId, status: params.toStatus };
        },
      ),
  };
  const slaTimer = {
    computeDueAt: vi.fn().mockReturnValue(new Date('2026-09-22T00:00:00.000Z')),
    startTimer: vi.fn().mockResolvedValue([{ id: 'sla-1' }]),
    resolve: vi.fn().mockResolvedValue({ count: 1 }),
    // The detail read reports the request's clock state, because the pause control lives
    // on the request screen (IMPROVEMENTS § 1.61). A request carries SEVERAL timers, so
    // the default here is the ordinary case: four open, none paused.
    entityClockState: vi.fn().mockResolvedValue({
      open: 4,
      paused: 0,
      pauseReason: null,
      pausedAt: null,
    }),
    pauseForEntity: vi
      .fn()
      .mockResolvedValue({ paused: 4, alreadyPaused: 0, open: 4 }),
    resumeForEntity: vi.fn().mockResolvedValue({ resumed: 4, notPaused: 0 }),
    ...over.slaTimer,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // The correction count the CORRECTION closure gate reads. Defaults to ONE, so every existing test in
  // this file — none of which is about corrections — keeps asserting what it always did. A default of
  // zero would make the new gate refuse every CORRECTION fulfilment here and the failures would look like
  // the gate working rather than the fixture being wrong.
  const customers = {
    countCorrectionsForDsr: vi.fn().mockResolvedValue(1),
    ...over.customers,
  };
  // The SHARED double, not a local `mockResolvedValue(null)`: a permissive mock would make this file's
  // own self-approval assertions pass on the mock rather than on the code.
  const dutySegregation = segregatedOfficeDutySegregation();
  /*
   * 🔴 THE WORKING CALENDAR — owner decision 200. ⚠️ The stub answers the Friday+Saturday week
   * these tests were written against, which is why every figure in this file still holds.
   */
  const calendars = {
    forOffice: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    }),
  };

  const service = new DsrService(
    repo as unknown as DsrRepository,
    legalHolds as unknown as LegalHoldRepository,
    archive as unknown as RetentionArchiveRepository,
    workflow as unknown as WorkflowTransitionService,
    slaTimer as unknown as SlaTimerService,
    audit as unknown as AuditService,
    dutySegregation,
    customers as unknown as CustomerRepository,
    calendars as unknown as WorkingCalendarService,
  );
  return {
    service,
    repo,
    legalHolds,
    archive,
    workflow,
    slaTimer,
    audit,
    customers,
  };
}

describe('DsrService.create (M04)', () => {
  it('422s when neither/both of customerId/insuredPersonId are set', async () => {
    const { service } = makeService();
    await expect(
      service.create(
        {
          type: 'ACCESS',
          requestText: 'A copy of everything you hold about me.',
          intakeChannel: 'WEBSITE_FORM',
        },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      service.create(
        {
          customerId: 'c',
          insuredPersonId: 'i',
          type: 'ACCESS',
          requestText: 'A copy of everything you hold about me.',
          intakeChannel: 'WEBSITE_FORM',
        },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('404s an unknown customer / insuredPerson / dpoHandlerUserId', async () => {
    const notFoundCustomer = makeService({
      repo: { customerExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      notFoundCustomer.service.create(
        {
          customerId: 'nope',
          type: 'ACCESS',
          requestText: 'A copy of everything you hold about me.',
          intakeChannel: 'WEBSITE_FORM',
        },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const notFoundHandler = makeService({
      repo: { userExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      notFoundHandler.service.create(
        {
          customerId: 'cust-1',
          type: 'ACCESS',
          dpoHandlerUserId: 'nope',
          requestText: 'A copy of everything you hold about me.',
          intakeChannel: 'WEBSITE_FORM',
        },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('routes ACCESS/DELETION to dsr_access_deletion and starts an SLA timer, then audits CREATE (sensitive)', async () => {
    const { service, repo, slaTimer, audit } = makeService();
    await service.create(
      {
        customerId: 'cust-1',
        type: 'ACCESS',
        requestText: 'A copy of everything you hold about me.',
        intakeChannel: 'WEBSITE_FORM',
      },
      'u-dpo',
    );
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cust-1', type: 'ACCESS' }),
    );
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'DataSubjectRequest',
        workflowName: 'dsr_access_deletion',
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        isSensitiveDataAccess: true,
      }),
    );
  });

  it('routes CORRECTION/OBJECTION to dsr_correction_objection', async () => {
    const { service, slaTimer } = makeService();
    await service.create(
      {
        customerId: 'cust-1',
        type: 'CORRECTION',
        requestText: 'A copy of everything you hold about me.',
        intakeChannel: 'WEBSITE_FORM',
      },
      'u-dpo',
    );
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({ workflowName: 'dsr_correction_objection' }),
    );
  });
});

describe('DsrService.verifyIdentity (M04)', () => {
  it('RECEIVED -> IDENTITY_VERIFIED, stamping identityVerifiedAt', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'RECEIVED' }))
          .mockResolvedValue(
            row({
              status: 'IDENTITY_VERIFIED',
              identityVerifiedAt: new Date(),
            }),
          ),
      },
    });
    const v = await service.verifyIdentity('dsr-1', MEANS, 'u-dpo');
    expect(workflow.transition.mock.calls[0]?.[0]).toMatchObject({
      toStatus: 'IDENTITY_VERIFIED',
    });
    expect(v.status).toBe('IDENTITY_VERIFIED');
  });

  it('is idempotent if already IDENTITY_VERIFIED', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'IDENTITY_VERIFIED' })),
      },
    });
    const v = await service.verifyIdentity('dsr-1', MEANS, 'u-dpo');
    expect(v.status).toBe('IDENTITY_VERIFIED');
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('a genuinely concurrent double-call is race-safe (engine ConflictException -> reload idempotent)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'RECEIVED' }))
          .mockResolvedValue(row({ status: 'IDENTITY_VERIFIED' })),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    const v = await service.verifyIdentity('dsr-1', MEANS, 'u-dpo');
    expect(v.status).toBe('IDENTITY_VERIFIED');
  });
});

describe('DsrService.start (M04)', () => {
  it('IDENTITY_VERIFIED -> IN_PROGRESS', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'IDENTITY_VERIFIED' }))
          .mockResolvedValue(row({ status: 'IN_PROGRESS' })),
      },
    });
    const v = await service.start('dsr-1', 'u-dpo');
    expect(workflow.transition.mock.calls[0]?.[0]).toMatchObject({
      toStatus: 'IN_PROGRESS',
    });
    expect(v.status).toBe('IN_PROGRESS');
  });

  it('is idempotent if already IN_PROGRESS', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'IN_PROGRESS' })),
      },
    });
    const v = await service.start('dsr-1', 'u-dpo');
    expect(v.status).toBe('IN_PROGRESS');
  });
});

describe('DsrService.assign (M04)', () => {
  it('404s an unknown dpoHandlerUserId', async () => {
    const { service } = makeService({
      repo: { userExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      service.assign('dsr-1', { dpoHandlerUserId: 'nope' }, 'u-dpo'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('422s once processed or closed', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'FULFILLED' })),
      },
    });
    await expect(
      service.assign('dsr-1', { dpoHandlerUserId: 'u-2' }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('records the handler while RECEIVED/IDENTITY_VERIFIED/IN_PROGRESS', async () => {
    const { service, repo } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'IN_PROGRESS' }))
          .mockResolvedValue(
            row({ status: 'IN_PROGRESS', dpoHandlerUserId: 'u-2' }),
          ),
      },
    });
    const v = await service.assign(
      'dsr-1',
      { dpoHandlerUserId: 'u-2' },
      'u-dpo',
    );
    expect(repo.recordHandlerAssignment).toHaveBeenCalledWith(
      'dsr-1',
      'u-2',
      expect.any(Date),
    );
    expect(v.dpoHandlerUserId).toBe('u-2');
  });
});

describe('DsrService.applyExtension (M04)', () => {
  it('422s for a non-ACCESS type', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            row({ type: 'CORRECTION', status: 'IN_PROGRESS' }),
          ),
      },
    });
    await expect(
      service.applyExtension('dsr-1', { reason: 'r', ...TOLD }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s if already applied (write-once)', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(
          row({
            type: 'ACCESS',
            status: 'IN_PROGRESS',
            accessExtensionAppliedAt: new Date('2026-09-10T00:00:00.000Z'),
          }),
        ),
      },
    });
    await expect(
      service.applyExtension('dsr-1', { reason: 'r', ...TOLD }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s once processed or closed', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ type: 'ACCESS', status: 'REJECTED' })),
      },
    });
    await expect(
      service.applyExtension('dsr-1', { reason: 'r', ...TOLD }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('re-bases slaDueAt forward and resolves+restarts the SLA timer', async () => {
    const { service, repo, slaTimer } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({
              type: 'ACCESS',
              status: 'IN_PROGRESS',
              slaDueAt: new Date('2026-09-22T00:00:00.000Z'),
            }),
          )
          .mockResolvedValue(
            row({
              type: 'ACCESS',
              status: 'IN_PROGRESS',
              slaDueAt: new Date('2026-10-13T00:00:00.000Z'),
              accessExtensionAppliedAt: new Date(),
              extensionReason: 'Complex request needing more records.',
            }),
          ),
      },
    });
    const v = await service.applyExtension(
      'dsr-1',
      { reason: 'Complex request needing more records.', ...TOLD },
      'u-dpo',
    );
    expect(repo.applyExtension).toHaveBeenCalledWith(
      'dsr-1',
      expect.any(Date),
      'Complex request needing more records.',
      expect.any(Date),
      {
        extensionNoticeSentOn: new Date('2026-09-10T00:00:00.000Z'),
        extensionNoticeChannel: 'POST',
      },
    );
    expect(slaTimer.resolve).toHaveBeenCalledWith(
      expect.objectContaining({ workflowName: 'dsr_access_deletion' }),
    );
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({ workflowName: 'dsr_access_deletion' }),
    );
    expect(v.extensionReason).toBe('Complex request needing more records.');
  });

  it('starts the new timer BEFORE resolving the old one, and only resolves if start succeeded (review-fix regression)', async () => {
    const calls: string[] = [];
    const { service, slaTimer } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'IN_PROGRESS' })),
      },
      slaTimer: {
        startTimer: vi.fn().mockImplementation(() => {
          calls.push('start');
          return Promise.resolve([{ id: 'sla-new' }]);
        }),
        resolve: vi.fn().mockImplementation(() => {
          calls.push('resolve');
          return Promise.resolve({ count: 1 });
        }),
      },
    });

    await service.applyExtension('dsr-1', { reason: 'r', ...TOLD }, 'u-dpo');

    expect(calls).toEqual(['start', 'resolve']);
    // resolve() must exclude the row startTimer() just created — the
    // createdBefore cutoff is captured before either call runs.
    const resolveCall = slaTimer.resolve.mock.calls[0]?.[0] as {
      createdBefore?: Date;
    };
    expect(resolveCall.createdBefore).toBeInstanceOf(Date);
  });

  it('never resolves the pre-extension timer if starting the new one failed — leaves the old timer open rather than a silent gap', async () => {
    const { service, slaTimer } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'IN_PROGRESS' })),
      },
      slaTimer: {
        startTimer: vi.fn().mockRejectedValue(new Error('db blip')),
        resolve: vi.fn().mockResolvedValue({ count: 0 }),
      },
    });

    await service.applyExtension('dsr-1', { reason: 'r', ...TOLD }, 'u-dpo');

    expect(slaTimer.resolve).not.toHaveBeenCalled();
  });
});

describe('DsrService.fulfil (M04)', () => {
  it('422s a CORRECTION fulfil when NO correction was recorded against it — no false closure', async () => {
    // The owner's requirement 4. A CORRECTION request is a statutory right with a ten-working-day clock
    // and a two-person closure, and it could be marked FULFILLED on a staff member's word with nothing
    // able to verify the data changed — and until this week nothing COULD change it (§ 3.14).
    //
    // A closed request with nothing behind it is worse than an open one: the open one is visible, and the
    // falsely closed one is the record a regulator reads.
    const { service, workflow, customers } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            row({ type: 'CORRECTION', status: 'IN_PROGRESS' }),
          ),
      },
      customers: { countCorrectionsForDsr: vi.fn().mockResolvedValue(0) },
    });

    await expect(
      service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(customers.countCorrectionsForDsr).toHaveBeenCalledWith('dsr-1');
    // Nothing moved. Asserted because a refusal that still transitioned would leave the request closed
    // and the refusal cosmetic.
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('allows a CORRECTION fulfil once a correction exists, and asks for no attestation', async () => {
    // A LIVE check rather than a confirmation flag. The DELETION branch uses both, because a hold can
    // exist that the officer must acknowledge; here there is nothing to acknowledge — either a correction
    // was recorded or it was not — and asking for a confirmation would reintroduce the attestation this
    // replaces.
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            row({ type: 'CORRECTION', status: 'IN_PROGRESS' }),
          ),
      },
      customers: { countCorrectionsForDsr: vi.fn().mockResolvedValue(1) },
    });

    await expect(
      service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
    ).resolves.toBeDefined();
    expect(workflow.transition).toHaveBeenCalled();
  });

  it('422s a DELETION fulfil with no confirmNoOpenRetentionHold', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ type: 'DELETION', status: 'IN_PROGRESS' })),
      },
    });
    await expect(
      service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s a DELETION fulfil when an active Legal Hold names this subject, EVEN with confirmNoOpenRetentionHold: true — a live check the attestation cannot override', async () => {
    const { service, legalHolds, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ type: 'DELETION', status: 'IN_PROGRESS' })),
      },
      legalHolds: {
        hasActiveHoldForSubject: vi.fn().mockResolvedValue(true),
      },
    });
    await expect(
      service.fulfil(
        'dsr-1',
        { confirmNoOpenRetentionHold: true, reason: REASON },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(legalHolds.hasActiveHoldForSubject).toHaveBeenCalledWith({
      customerId: 'cust-1',
      insuredPersonId: null,
    });
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('BATCH 5 GROUP 7c — CONDITION 4: refuses a DELETION fulfil while the subject has BLOCKED records, naming the articles', async () => {
    const { service, archive, workflow } = makeService({
      repo: {
        // Still in the office's hands: nothing of his has been erased.
        customerFile: vi.fn().mockResolvedValue(NOT_ERASED),
        findById: vi
          .fn()
          .mockResolvedValue(row({ type: 'DELETION', status: 'IN_PROGRESS' })),
      },
      archive: {
        blockedCountsForSubject: vi
          .fn()
          .mockResolvedValue([
            { recordCategory: 'CommissionLedgerEntry', count: 3 },
          ]),
      },
    });

    await expect(
      service.fulfil(
        'dsr-1',
        { confirmNoOpenRetentionHold: true, reason: REASON },
        'u-dpo',
      ),
    ).rejects.toThrow(/PDPL art 10\/b and art 6\/a/);

    // THE ARTICLES ARE THE OWNER'S OWN, supplied in her brief for this item, and asserted here so a
    // reword cannot quietly turn this into the generic denial she said it must not be. Measured
    // before writing: neither article is cited anywhere else in this tree.
    await expect(
      service.fulfil(
        'dsr-1',
        { confirmNoOpenRetentionHold: true, reason: REASON },
        'u-dpo',
      ),
    ).rejects.toThrow(/CommissionLedgerEntry \(3\)/);

    // AND IT NAMES THE WAY FORWARD. A refusal that reads as a flat denial is how an officer
    // concludes the right does not apply at all; partially-fulfil is the path the Legal Hold
    // refusal beside it already uses.
    await expect(
      service.fulfil(
        'dsr-1',
        { confirmNoOpenRetentionHold: true, reason: REASON },
        'u-dpo',
      ),
    ).rejects.toThrow(/partially-fulfil/);

    // On the screen the officer reads why, by this refusal's own code.
    await expect(
      service.fulfil(
        'dsr-1',
        { confirmNoOpenRetentionHold: true, reason: REASON },
        'u-dpo',
      ),
    ).rejects.toMatchObject({
      response: { code: 'DSR_BLOCKED_RECORDS_STOP_ERASURE' },
    });

    expect(archive.blockedCountsForSubject).toHaveBeenCalledWith({
      customerId: 'cust-1',
      insuredPersonId: null,
    });
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('BATCH 5 GROUP 7c — and the blocked check runs BEFORE the attestation, so the officer is not asked to affirm something the system is about to contradict', async () => {
    const { service, archive } = makeService({
      repo: {
        // Still in the office's hands: nothing of his has been erased.
        customerFile: vi.fn().mockResolvedValue(NOT_ERASED),
        findById: vi
          .fn()
          .mockResolvedValue(row({ type: 'DELETION', status: 'IN_PROGRESS' })),
      },
      archive: {
        blockedCountsForSubject: vi
          .fn()
          .mockResolvedValue([{ recordCategory: 'Receipt', count: 1 }]),
      },
    });

    // NO attestation in the body at all. Both refusals apply; the ORDER decides which is reported,
    // and it must be the one the caller cannot change by editing the request — art. 3/a's own
    // ordering argument, applied here. A test asserting only "it throws" would pass either way,
    // which is why this asserts WHICH sentence comes back.
    await expect(
      service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
    ).rejects.toThrow(/PDPL art 10\/b and art 6\/a/);
    await expect(
      service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
    ).rejects.not.toThrow(/confirmNoOpenRetentionHold/);
    expect(archive.blockedCountsForSubject).toHaveBeenCalled();
  });

  it('BATCH 5 GROUP 7c — and does not consult the archive for a non-DELETION fulfil', async () => {
    const { service, archive } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'FULFILLED' })),
      },
    });
    await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    // The cost assertion, the sibling's own shape: an ACCESS request is not an erasure, so the
    // blocked phase has nothing to say about it and the query must not run.
    expect(archive.blockedCountsForSubject).not.toHaveBeenCalled();
  });

  it('does not consult the Legal Hold register for a non-DELETION fulfil', async () => {
    const { service, legalHolds } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'FULFILLED' })),
      },
    });
    await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    expect(legalHolds.hasActiveHoldForSubject).not.toHaveBeenCalled();
  });

  it('fulfils a DELETION with confirmNoOpenRetentionHold: true', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ type: 'DELETION', status: 'IN_PROGRESS' }),
          )
          .mockResolvedValue(
            row({
              type: 'DELETION',
              status: 'FULFILLED',
              processedByUserId: 'u-dpo',
            }),
          ),
      },
    });
    const v = await service.fulfil(
      'dsr-1',
      { confirmNoOpenRetentionHold: true, reason: REASON },
      'u-dpo',
    );
    // Review-fix regression: the attestation must be PERSISTED (and
    // therefore auditable), not merely checked in-memory and discarded.
    const call = workflow.transition.mock.calls[0]?.[0] as {
      toStatus: string;
      data: {
        processedByUserId: string;
        noOpenRetentionHoldConfirmedAt: unknown;
      };
    };
    expect(call.toStatus).toBe('FULFILLED');
    expect(call.data.processedByUserId).toBe('u-dpo');
    expect(call.data.noOpenRetentionHoldConfirmedAt).toBeInstanceOf(Date);
    expect(v.status).toBe('FULFILLED');
  });

  it('fulfils a non-DELETION type with no confirmation needed, and never stamps the DELETION-only attestation', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'FULFILLED' })),
      },
    });
    const v = await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    expect(v.status).toBe('FULFILLED');
    expect(
      (
        workflow.transition.mock.calls[0]?.[0] as {
          data: Record<string, unknown>;
        }
      ).data,
    ).not.toHaveProperty('noOpenRetentionHoldConfirmedAt');
  });

  it('is idempotent if already FULFILLED', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'FULFILLED' })),
      },
    });
    const v = await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    expect(v.status).toBe('FULFILLED');
  });

  it('a genuinely concurrent double-call is race-safe (engine ConflictException -> reload idempotent)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ type: 'ACCESS', status: 'IN_PROGRESS' }))
          .mockResolvedValue(row({ type: 'ACCESS', status: 'FULFILLED' })),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    const v = await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    expect(v.status).toBe('FULFILLED');
  });
});

describe('DsrService.partiallyFulfil (M04)', () => {
  const DTO = {
    retentionScheduleReference: 'RSI-2026-001',
    partialFulfilmentJustification: '7-year statutory retention still open.',
  };

  it('stamps the reference/justification/processedByUserId', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ type: 'DELETION', status: 'IN_PROGRESS' }),
          )
          .mockResolvedValue(
            row({ type: 'DELETION', status: 'PARTIALLY_FULFILLED', ...DTO }),
          ),
      },
    });
    const v = await service.partiallyFulfil('dsr-1', DTO, 'u-dpo');
    expect(workflow.transition.mock.calls[0]?.[0]).toMatchObject({
      toStatus: 'PARTIALLY_FULFILLED',
      data: { ...DTO, processedByUserId: 'u-dpo' },
    });
    expect(v.status).toBe('PARTIALLY_FULFILLED');
  });

  it('idempotent on a re-call with the same reference/justification; 409 on different', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'PARTIALLY_FULFILLED', ...DTO })),
      },
    });
    const v = await service.partiallyFulfil('dsr-1', DTO, 'u-dpo');
    expect(v.status).toBe('PARTIALLY_FULFILLED');

    await expect(
      service.partiallyFulfil(
        'dsr-1',
        { ...DTO, partialFulfilmentJustification: 'different reasoning' },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('a genuinely concurrent double-call with the SAME payload is race-safe (engine ConflictException -> reload idempotent)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ type: 'DELETION', status: 'IN_PROGRESS' }),
          )
          .mockResolvedValue(
            row({ type: 'DELETION', status: 'PARTIALLY_FULFILLED', ...DTO }),
          ),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    const v = await service.partiallyFulfil('dsr-1', DTO, 'u-dpo');
    expect(v.status).toBe('PARTIALLY_FULFILLED');
  });

  it('a genuinely concurrent double-call with a DIFFERENT payload still throws (does not paper over a real conflict)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ type: 'DELETION', status: 'IN_PROGRESS' }),
          )
          .mockResolvedValue(
            row({ type: 'DELETION', status: 'PARTIALLY_FULFILLED', ...DTO }),
          ),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    await expect(
      service.partiallyFulfil(
        'dsr-1',
        { ...DTO, partialFulfilmentJustification: 'different reasoning' },
        'u-dpo',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('DsrService.reject (M04)', () => {
  it('stamps rejectionReason + processedByUserId', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'RECEIVED' }))
          .mockResolvedValue(
            row({
              status: 'REJECTED',
              rejectionReason: 'Not a valid subject.',
            }),
          ),
      },
    });
    const v = await service.reject(
      'dsr-1',
      { reason: 'Not a valid subject.' },
      'u-dpo',
    );
    expect(workflow.transition.mock.calls[0]?.[0]).toMatchObject({
      toStatus: 'REJECTED',
      data: {
        rejectionReason: 'Not a valid subject.',
        processedByUserId: 'u-dpo',
      },
    });
    expect(v.status).toBe('REJECTED');
  });

  it('idempotent on a re-call with the same reason; 409 on different', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(
          row({
            status: 'REJECTED',
            rejectionReason: 'Not a valid subject.',
          }),
        ),
      },
    });
    const v = await service.reject(
      'dsr-1',
      { reason: 'Not a valid subject.' },
      'u-dpo',
    );
    expect(v.status).toBe('REJECTED');
    await expect(
      service.reject('dsr-1', { reason: 'Another reason.' }, 'u-dpo'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('a genuinely concurrent double-call with the SAME reason is race-safe (engine ConflictException -> reload idempotent)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(row({ status: 'RECEIVED' }))
          .mockResolvedValue(
            row({
              status: 'REJECTED',
              rejectionReason: 'Not a valid subject.',
            }),
          ),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    const v = await service.reject(
      'dsr-1',
      { reason: 'Not a valid subject.' },
      'u-dpo',
    );
    expect(v.status).toBe('REJECTED');
  });
});

describe('DsrService.close (M04) — mandatory DPO sign-off', () => {
  it('422s when not yet processed', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'IN_PROGRESS' })),
      },
    });
    await expect(service.close('dsr-1', 'u-dpo-2')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('422s (fail closed) if processed but has no recorded processor', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            row({ status: 'FULFILLED', processedByUserId: null }),
          ),
      },
    });
    await expect(service.close('dsr-1', 'u-dpo-2')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('403s when the closer is the same DPO officer who processed it', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(
            row({ status: 'FULFILLED', processedByUserId: 'u-dpo-1' }),
          ),
      },
    });
    await expect(service.close('dsr-1', 'u-dpo-1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('422s while the day he was answered is not recorded, whoever closes it', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(
          row({
            status: 'FULFILLED',
            processedByUserId: 'u-dpo-1',
            answeredOn: null,
          }),
        ),
      },
    });
    await expect(service.close('dsr-1', 'u-dpo-2')).rejects.toMatchObject({
      response: { code: 'DSR_CLOSE_NEEDS_THE_ANSWER' },
    });
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('closes by a different DPO officer, stamping closedByUserId + closedAt', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ status: 'FULFILLED', processedByUserId: 'u-dpo-1' }),
          )
          .mockResolvedValue(
            row({
              status: 'CLOSED',
              processedByUserId: 'u-dpo-1',
              closedByUserId: 'u-dpo-2',
            }),
          ),
      },
    });
    const v = await service.close('dsr-1', 'u-dpo-2');
    expect(workflow.transition.mock.calls[0]?.[0]).toMatchObject({
      toStatus: 'CLOSED',
      data: { closedByUserId: 'u-dpo-2' },
    });
    expect(v.status).toBe('CLOSED');
  });

  it('is idempotent if already CLOSED', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(row({ status: 'CLOSED' })) },
    });
    const v = await service.close('dsr-1', 'anyone');
    expect(v.status).toBe('CLOSED');
  });

  it('a genuinely concurrent double-close is race-safe (engine ConflictException -> reload idempotent)', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(
            row({ status: 'FULFILLED', processedByUserId: 'u-dpo-1' }),
          )
          .mockResolvedValue(
            row({
              status: 'CLOSED',
              processedByUserId: 'u-dpo-1',
              closedByUserId: 'u-dpo-2',
            }),
          ),
      },
    });
    workflow.transition = vi
      .fn()
      .mockRejectedValue(new ConflictException('race'));
    const v = await service.close('dsr-1', 'u-dpo-2');
    expect(v.status).toBe('CLOSED');
  });
});

describe('DsrService reads (M04) — audited (sensitive)', () => {
  it('get() writes a READ audit row', async () => {
    const { service, audit } = makeService();
    await service.get('dsr-1', 'u-dpo');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'READ',
        entityType: 'DataSubjectRequest',
        isSensitiveDataAccess: true,
      }),
    );
  });

  it('list() names an insured person, never by an id (module 7 item 17)', async () => {
    const { service } = makeService({
      repo: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            row({ customerId: null, insuredPersonId: 'ip-1' }),
            row({ customerId: 'cust-1', insuredPersonId: null }),
          ]),
      },
    });
    const views = await service.list({}, 'u-dpo');
    expect(views.map((v) => v.insuredPersonName)).toEqual(['هدى المثال', null]);
    expect(views.map((v) => v.customer)).toEqual([
      null,
      { customerNumber: 50, name: 'سامر المثال', erased: false },
    ]);
  });

  it('list() writes a READ audit row and passes filters through', async () => {
    const { service, repo, audit } = makeService({
      repo: { findMany: vi.fn().mockResolvedValue([row()]) },
    });
    await service.list({ customerId: 'cust-1' }, 'u-dpo');
    expect(repo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'cust-1' }),
      expect.any(Number),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'READ', entityId: 'list' }),
    );
  });
});

/** The pause routes take the whole session, not a bare id — the act is attributed. */
const actor = (id: string) =>
  ({
    id,
    roles: [],
    roleIds: [],
    permissions: [],
  }) as unknown as AuthenticatedUser;
const closedDsrRow = () =>
  row({ closedAt: new Date('2026-09-01T00:00:00.000Z') });

describe("DsrService — stopping the request's clock (IMPROVEMENTS § 1.61)", () => {
  /*
   * The control lives on the REQUEST, not on the deadlines dashboard, because the Data
   * Protection Officer holds `sla.timer.pause` and NOT `sla-dashboard.view` — so for the
   * one role whose own statutory clocks are the likeliest thing anybody would legitimately
   * pause, the capability was unreachable. The owner's decision was to move the control
   * rather than hand that role the whole office's dashboard.
   */

  it('stops EVERY open clock on the request, not one of them', async () => {
    // A request carries several timers — measured, four: two escalation stages and a
    // second pair once an extension re-bases the deadline. Pausing one leaves the others
    // running and the request still escalates, which looks exactly like a control that
    // worked.
    const { service, slaTimer } = makeService();

    const result = await service.pauseSla(
      'dsr-1',
      'Waiting for the identity documents the subject was asked for',
      actor('dpo-1'),
    );

    expect(slaTimer.pauseForEntity).toHaveBeenCalledWith(
      'DataSubjectRequest',
      'dsr-1',
      'Waiting for the identity documents the subject was asked for',
      'dpo-1',
    );
    expect(result.paused).toBe(4);
  });

  it('refuses a request with no running clock rather than reporting success', async () => {
    // "Nothing to pause" and "paused" must not look the same to somebody who pressed a
    // button to stop a statutory deadline.
    const { service } = makeService({
      slaTimer: {
        pauseForEntity: vi
          .fn()
          .mockResolvedValue({ paused: 0, alreadyPaused: 0, open: 0 }),
      },
    });

    await expect(
      service.pauseSla('dsr-1', 'A stated reason, long enough', actor('dpo-1')),
    ).rejects.toThrow(/no running clock/i);
  });

  it('refuses to pause a CLOSED request', async () => {
    // Its clock has already stopped. Accepting this would record a pause on a deadline
    // that no longer runs, and the stated reason would describe nothing.
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(closedDsrRow()) },
    });

    await expect(
      service.pauseSla('dsr-1', 'A stated reason, long enough', actor('dpo-1')),
    ).rejects.toThrow(/closed/i);
  });

  it('resumes every paused clock on the request', async () => {
    const { service, slaTimer } = makeService();
    const result = await service.resumeSla('dsr-1', actor('dpo-1'));
    expect(slaTimer.resumeForEntity).toHaveBeenCalledWith(
      'DataSubjectRequest',
      'dsr-1',
      'dpo-1',
    );
    expect(result.resumed).toBe(4);
  });

  it('reports the clock state on the detail read, as COUNTS', async () => {
    // "Two of four paused" is a real state — an extension can add a timer after a pause —
    // and a boolean would round it to "paused" or "running" and be wrong about the rest.
    const { service } = makeService({
      slaTimer: {
        entityClockState: vi.fn().mockResolvedValue({
          open: 4,
          paused: 2,
          pauseReason: 'Awaiting documents',
          pausedAt: '2026-09-28T00:00:00.000Z',
        }),
      },
    });

    const view = await service.get('dsr-1', 'dpo-1');
    expect(view.slaClock).toEqual({
      open: 4,
      paused: 2,
      pauseReason: 'Awaiting documents',
      pausedAt: '2026-09-28T00:00:00.000Z',
    });
  });
});

describe('module 11 item 12 — an outcome is what was done, with its reason', () => {
  const codeOf = async (act: Promise<unknown>): Promise<string> => {
    const thrown: unknown = await act.then(
      () => null,
      (e: unknown) => e,
    );
    const body = (
      thrown as { getResponse?: () => { code?: string } } | null
    )?.getResponse?.();
    return body?.code ?? `no refusal: ${String(thrown)}`;
  };
  const at = (day: string) => new Date(`2026-09-${day}T09:00:00.000Z`);
  const consent = (over: Record<string, unknown> = {}) => ({
    id: 'c-1',
    purpose: 'MARKETING',
    isMarketing: true,
    granted: true,
    grantedAt: at('01'),
    withdrawnAt: null,
    ...over,
  });
  const inProgress = (type: string, repo: Record<string, unknown> = {}) =>
    makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ type, status: 'IN_PROGRESS' })),
        ...repo,
      },
    });

  it('refuses each of the three outcomes at nine characters and takes ten', async () => {
    const nine = 'ninechars';
    const { service, workflow } = inProgress('ACCESS');
    expect(
      await codeOf(service.fulfil('dsr-1', { reason: nine }, 'u-dpo')),
    ).toBe('DSR_OUTCOME_NEEDS_A_REASON');
    expect(await codeOf(service.fulfil('dsr-1', {}, 'u-dpo'))).toBe(
      'DSR_OUTCOME_NEEDS_A_REASON',
    );
    expect(
      await codeOf(
        service.partiallyFulfil(
          'dsr-1',
          {
            retentionScheduleReference: 'r',
            partialFulfilmentJustification: nine,
          },
          'u-dpo',
        ),
      ),
    ).toBe('DSR_OUTCOME_NEEDS_A_REASON');
    expect(
      await codeOf(service.reject('dsr-1', { reason: nine }, 'u-dpo')),
    ).toBe('DSR_OUTCOME_NEEDS_A_REASON');
    expect(workflow.transition).not.toHaveBeenCalled();

    await service.fulfil('dsr-1', { reason: `${nine}.` }, 'u-dpo');
    expect(workflow.transition).toHaveBeenCalledTimes(1);
  });

  it('writes the outcome inside the transition, naming only what is recorded as done', async () => {
    const { service, repo, workflow } = inProgress('ACCESS', {
      copyTakenAt: vi.fn().mockResolvedValue(at('05')),
    });
    await service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    const { inTransaction } = workflow.transition.mock.calls[0]?.[0] as {
      inTransaction: (tx: unknown) => Promise<void>;
    };
    const tx = {};
    await inTransaction(tx);
    expect(repo.recordOutcome).toHaveBeenCalledWith(tx, {
      dsrId: 'dsr-1',
      outcome: 'DONE',
      reason: REASON,
      touched: ['COPY_GIVEN'],
      recordedByUserId: 'u-dpo',
    });
  });

  it('a DELETION is not «done» while his file stands', async () => {
    const { service, workflow } = inProgress('DELETION', {
      customerFile: vi.fn().mockResolvedValue(NOT_ERASED),
    });
    expect(
      await codeOf(
        service.fulfil(
          'dsr-1',
          { confirmNoOpenRetentionHold: true, reason: REASON },
          'u-dpo',
        ),
      ),
    ).toBe('DSR_ERASURE_NOT_DONE_YET');
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it.each(['OBJECTION', 'RESTRICTION'])(
    '%s is refused while a marketing consent stands, and taken once it is withdrawn',
    async (type) => {
      const stands = inProgress(type, {
        consentsOfSubject: vi.fn().mockResolvedValue([consent()]),
      });
      expect(
        await codeOf(
          stands.service.fulfil('dsr-1', { reason: REASON }, 'u-dpo'),
        ),
      ).toBe('DSR_MARKETING_CONSENT_STANDS');

      const ended = inProgress(type, {
        consentsOfSubject: vi
          .fn()
          .mockResolvedValue([consent({ withdrawnAt: at('02') })]),
      });
      await ended.service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
      expect(ended.workflow.transition).toHaveBeenCalled();
    },
  );

  it('a withdrawal needs a consent withdrawn since the request arrived', async () => {
    const before = inProgress('CONSENT_WITHDRAWAL', {
      consentsOfSubject: vi
        .fn()
        // One millisecond before it was received.
        .mockResolvedValue([
          consent({ withdrawnAt: new Date(at('01').getTime() - 1) }),
        ]),
    });
    expect(
      await codeOf(before.service.fulfil('dsr-1', { reason: REASON }, 'u-dpo')),
    ).toBe('DSR_NO_CONSENT_WITHDRAWN');

    const since = inProgress('CONSENT_WITHDRAWAL', {
      consentsOfSubject: vi
        .fn()
        .mockResolvedValue([consent({ withdrawnAt: at('01') })]),
    });
    await since.service.fulfil('dsr-1', { reason: REASON }, 'u-dpo');
    expect(since.workflow.transition).toHaveBeenCalled();
  });

  it('OWNER DECISION 242/7 — a copy is done after it was downloaded, or with how it was handed over', async () => {
    const notTaken = { copyTakenAt: vi.fn().mockResolvedValue(null) };
    const nine = 'ninechars';
    const dto = (copyHandedOverNote?: string) => ({
      reason: REASON,
      copyHandedOverNote,
    });

    // A customer's request: no download and no line is refused; nine characters are, ten are taken.
    const customer = inProgress('ACCESS', notTaken);
    expect(await codeOf(customer.service.fulfil('dsr-1', dto(), 'u-dpo'))).toBe(
      'DSR_COPY_NOT_YET_HANDED_OVER',
    );
    expect(
      await codeOf(customer.service.fulfil('dsr-1', dto(nine), 'u-dpo')),
    ).toBe('DSR_COPY_HAND_OVER_NOTE_TOO_SHORT');
    expect(customer.workflow.transition).not.toHaveBeenCalled();
    await customer.service.fulfil('dsr-1', dto(`${nine}.`), 'u-dpo');
    expect(
      (
        customer.workflow.transition.mock.calls[0]?.[0] as {
          data: Record<string, unknown>;
        }
      ).data,
    ).toMatchObject({ copyHandedOverNote: `${nine}.` });

    // Downloaded: done with no line, and none is written.
    const taken = inProgress('ACCESS');
    await taken.service.fulfil('dsr-1', dto(), 'u-dpo');
    expect(
      (
        taken.workflow.transition.mock.calls[0]?.[0] as {
          data: Record<string, unknown>;
        }
      ).data,
    ).not.toHaveProperty('copyHandedOverNote');

    // An insured person's: nothing is downloaded here, so the line is what is asked for.
    const insured = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(
          row({
            status: 'IN_PROGRESS',
            customerId: null,
            insuredPersonId: 'ip-1',
          }),
        ),
      },
    });
    expect(await codeOf(insured.service.fulfil('dsr-1', dto(), 'u-dpo'))).toBe(
      'DSR_COPY_HAND_OVER_NOT_WRITTEN',
    );
    expect(insured.repo.copyTakenAt).not.toHaveBeenCalled();
    await insured.service.fulfil('dsr-1', dto(`${nine}.`), 'u-dpo');
    expect(insured.workflow.transition).toHaveBeenCalledTimes(1);

    // Another kind of request has no copy: the line is refused, and without it nothing is asked.
    const other = inProgress('RESTRICTION', notTaken);
    expect(
      await codeOf(other.service.fulfil('dsr-1', dto(`${nine}.`), 'u-dpo')),
    ).toBe('DSR_COPY_NOTE_IS_FOR_ACCESS_ONLY');
  });
});
