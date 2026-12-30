import { describe, expect, it, vi } from 'vitest';
import { segregatedOfficeDutySegregation } from '../duty-segregation/duty-segregation.double';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { DisposalBatchService } from './disposal-batch.service';
import type { DisposalBatchRepository } from '../../repositories/disposal-batch.repository';
import type { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { ErasureRepository } from '../../repositories/erasure.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { ErasureService } from '../record-life/erasure.service';
import type { AuditService } from '../audit/audit.service';

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

const row = (over: Record<string, unknown> = {}) => ({
  id: 'db-1',
  retentionScheduleItemId: 'rsi-1',
  status: 'NOMINATED',
  nominatedByUserId: 'u-manager',
  managerApprovedAt: null,
  managerApprovedByUserId: null,
  dpoApprovedByUserId: null,
  dpoApprovedAt: null,
  method: null,
  executedAt: null,
  slaDueAt: null,
  createdAt: new Date('2026-09-14T00:00:00.000Z'),
  ...over,
});

const item = (over: Record<string, unknown> = {}) => ({
  id: 'i-1',
  customerId: 'c-1',
  customer: { customerNumber: 1, legalName: 'سامر', identityErasedAt: null },
  cancelledAt: null,
  cancelledByUserId: null,
  cancelReason: null,
  executedAt: null,
  oldAuditRowsRemaining: null,
  ...over,
});

const manager = { id: 'u-manager', organizationId: 'org-1' };

function makeService(
  over: {
    repo?: Record<string, unknown>;
    legalHolds?: Record<string, unknown>;
    workflow?: Record<string, unknown>;
    erasures?: Record<string, unknown>;
    erased?: boolean;
    waitsUntil?: Date;
  } = {},
) {
  const repo = {
    createNaming: vi.fn().mockResolvedValue(row()),
    findById: vi.fn().mockResolvedValue(row()),
    findMany: vi.fn().mockResolvedValue([row()]),
    findCertificateByBatchId: vi.fn().mockResolvedValue(null),
    createCertificate: vi.fn().mockResolvedValue({ id: 'cert-1' }),
    ...over.repo,
  };
  const legalHolds = {
    hasActiveHold: vi.fn().mockResolvedValue(false),
    // Batch 5 group 7b — the refusal NAMES the hold now, so the double has to be able to return one.
    // `null` is the no-hold answer, mirroring `findFirst`.
    findActiveHold: vi.fn().mockResolvedValue(null),
    ...over.legalHolds,
  };
  const workflow = {
    transition: vi
      .fn()
      .mockImplementation((params: { toStatus: string }) =>
        Promise.resolve({ id: 'db-1', status: params.toStatus }),
      ),
    ...over.workflow,
  };
  const slaTimer = {
    computeDueAt: vi
      .fn()
      .mockResolvedValue(
        over.waitsUntil ?? new Date('2026-10-14T00:00:00.000Z'),
      ),
    startTimer: vi.fn().mockResolvedValue([{ id: 'sla-1' }]),
    resolve: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // The SHARED double, not a local `mockResolvedValue(null)`: a permissive mock would make this file's
  // own self-approval assertions pass on the mock rather than on the code.
  const dutySegregation = segregatedOfficeDutySegregation();
  const erasures = {
    countNamed: vi.fn().mockResolvedValue(0),
    dueForErasure: vi
      .fn()
      .mockResolvedValue([{ customerId: 'c-1' }, { customerId: 'c-2' }]),
    itemsOf: vi.fn().mockResolvedValue([item()]),
    findItem: vi.fn().mockResolvedValue({ ...item(), disposalBatchId: 'db-1' }),
    cancelItem: vi.fn().mockResolvedValue(true),
    approvedBatchesWithOpenItems: vi.fn().mockResolvedValue([]),
    ...over.erasures,
  };
  const erasure = {
    run: vi.fn().mockResolvedValue({ erased: over.erased ?? true }),
  };
  const users = {
    displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
  };
  const service = new DisposalBatchService(
    repo as unknown as DisposalBatchRepository,
    legalHolds as unknown as LegalHoldRepository,
    workflow as unknown as WorkflowTransitionService,
    slaTimer as unknown as SlaTimerService,
    audit as unknown as AuditService,
    dutySegregation,
    erasure as unknown as ErasureService,
    erasures as unknown as ErasureRepository,
    users as unknown as UserRepository,
  );
  return {
    service,
    repo,
    legalHolds,
    workflow,
    slaTimer,
    audit,
    erasure,
    erasures,
  };
}

describe('DisposalBatchService.nominate', () => {
  it('names the customers and belongs to whoever nominated them', async () => {
    const { service, repo, audit } = makeService();
    const v = await service.nominate(
      { customerIds: ['c-1', 'c-1', 'c-2'] },
      manager,
    );
    expect(v.status).toBe('NOMINATED');
    expect(repo.createNaming).toHaveBeenCalledWith(
      ['c-1', 'c-2'],
      [],
      'u-manager',
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        entityType: 'DisposalBatch',
      }),
    );
  });

  it('refuses a customer who is not due, without saying which one or why', async () => {
    const { service, repo } = makeService();
    const refused = service.nominate({ customerIds: ['c-1', 'c-9'] }, manager);
    await expect(refused).rejects.toMatchObject({
      response: { code: 'CUSTOMER_NOT_DUE_FOR_ERASURE' },
    });
    await expect(refused).rejects.not.toThrow(/c-9/);
    expect(repo.createNaming).not.toHaveBeenCalled();
  });

  // OWNER DECISION 242/1 — a lead who never became a customer is named by the same act.
  it('names leads who are offered today, on the same batch, and says only their ids in the trail', async () => {
    const { service, repo, audit, erasures } = makeService({
      erasures: {
        leadsDueForErasure: vi
          .fn()
          .mockResolvedValue([{ leadId: 'l-1' }, { leadId: 'l-2' }]),
      },
    });
    await service.nominate({ leadIds: ['l-1', 'l-1', 'l-2'] }, manager);
    expect(erasures.countNamed).toHaveBeenCalledWith([], ['l-1', 'l-2']);
    expect(repo.createNaming).toHaveBeenCalledWith(
      [],
      ['l-1', 'l-2'],
      'u-manager',
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        afterValue: expect.objectContaining({
          customerIds: [],
          leadIds: ['l-1', 'l-2'],
        }) as unknown,
      }),
    );
  });

  it('refuses a lead who is not offered, without saying which one or why', async () => {
    const { service, repo } = makeService({
      erasures: {
        leadsDueForErasure: vi.fn().mockResolvedValue([{ leadId: 'l-1' }]),
      },
    });
    const refused = service.nominate({ leadIds: ['l-1', 'l-9'] }, manager);
    await expect(refused).rejects.toMatchObject({
      response: { code: 'LEAD_NOT_DUE_FOR_ERASURE' },
    });
    await expect(refused).rejects.not.toThrow(/l-9/);
    expect(repo.createNaming).not.toHaveBeenCalled();
  });

  it('409s a customer already named in another batch', async () => {
    const { service } = makeService({
      repo: { createNaming: vi.fn().mockRejectedValue(p2002()) },
    });
    await expect(
      service.nominate({ customerIds: ['c-1'] }, manager),
    ).rejects.toMatchObject({
      response: { code: 'DISPOSAL_RECORD_ALREADY_NAMED' },
    });
  });
});

describe('DisposalBatchService.managerApprove', () => {
  it('transitions NOMINATED -> MANAGER_APPROVED', async () => {
    const { service, workflow } = makeService();
    await service.managerApprove('db-1', 'u-manager');
    expect(workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'MANAGER_APPROVED' }),
    );
  });

  it('re-checks the active Legal Hold at this step too', async () => {
    const { service } = makeService({
      legalHolds: {
        hasActiveHold: vi.fn().mockResolvedValue(true),
        // The hold the refusal names. Its scope and reason are what an officer needs in order to
        // go and ask about it — a boolean refuses and explains nothing.
        findActiveHold: vi.fn().mockResolvedValue({
          id: 'hold-1',
          scope: 'AuditLogEntry for the 2026 CBJ examination',
          reason: 'Requested by the Central Bank examination team.',
          placedAt: new Date('2026-05-01T00:00:00.000Z'),
        }),
      },
    });
    await expect(
      service.managerApprove('db-1', 'u-manager'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('is idempotent if already MANAGER_APPROVED', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'MANAGER_APPROVED' })),
      },
    });
    const v = await service.managerApprove('db-1', 'u-manager');
    expect(v.status).toBe('MANAGER_APPROVED');
    expect(workflow.transition).not.toHaveBeenCalled();
  });
});

describe('DisposalBatchService.dpoApprove', () => {
  it('403s the same user who nominated the batch (maker/checker segregation)', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'MANAGER_APPROVED' })),
      },
    });
    await expect(
      service.dpoApprove('db-1', 'u-manager'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('approves, stamping slaDueAt (30 days from THIS approval) and starting the execution SLA timer', async () => {
    const { service, workflow, slaTimer } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'MANAGER_APPROVED' })),
      },
    });
    await service.dpoApprove('db-1', 'u-dpo');
    expect(workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'DPO_APPROVED' }),
    );
    expect(slaTimer.computeDueAt).toHaveBeenCalledWith(
      'disposal_batch_execution',
      expect.any(Date),
    );
    // the sideEffect callback starts the timer
    const call = workflow.transition.mock.calls[0][0] as {
      data: { dpoApprovedByUserId: string };
      sideEffect: () => Promise<void>;
    };
    expect(call.data.dpoApprovedByUserId).toBe('u-dpo');
    await call.sideEffect();
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'DisposalBatch',
        workflowName: 'disposal_batch_execution',
      }),
    );
  });

  it('re-checks the active Legal Hold at this step too', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ status: 'MANAGER_APPROVED' })),
      },
      legalHolds: {
        hasActiveHold: vi.fn().mockResolvedValue(true),
        // The hold the refusal names. Its scope and reason are what an officer needs in order to
        // go and ask about it — a boolean refuses and explains nothing.
        findActiveHold: vi.fn().mockResolvedValue({
          id: 'hold-1',
          scope: 'AuditLogEntry for the 2026 CBJ examination',
          reason: 'Requested by the Central Bank examination team.',
          placedAt: new Date('2026-05-01T00:00:00.000Z'),
        }),
      },
    });
    await expect(service.dpoApprove('db-1', 'u-dpo')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });
});

describe('DisposalBatchService.execute', () => {
  const approved = {
    findById: vi.fn().mockResolvedValue(
      row({
        status: 'DPO_APPROVED',
        dpoApprovedAt: new Date('2026-10-01T00:00:00.000Z'),
      }),
    ),
  };
  const after = {
    itemsOf: vi
      .fn()
      .mockResolvedValueOnce([item()])
      .mockResolvedValueOnce([item()])
      .mockResolvedValue([item({ executedAt: new Date() })]),
  };

  it('erases every open record and then moves the batch', async () => {
    const { service, workflow, erasure, slaTimer } = makeService({
      repo: approved,
      erasures: after,
    });
    await service.execute('db-1', 'u-dpo');
    expect(erasure.run).toHaveBeenCalledWith('CUSTOMER', 'i-1');
    const call = workflow.transition.mock.calls[0][0] as {
      toStatus: string;
      data: { method: string };
      sideEffect: () => Promise<void>;
    };
    expect(call.toStatus).toBe('EXECUTED');
    expect(call.data.method).toBe('identity_erased_in_system');
    await call.sideEffect();
    expect(slaTimer.resolve).toHaveBeenCalled();
  });

  // OWNER DECISION 242/1 — a lead's line goes to the function's LEAD case, a customer's to CUSTOMER.
  it('runs a lead’s line as the LEAD case and writes his id, never a customer’s, in the trail', async () => {
    const leadLine = () =>
      item({
        id: 'i-2',
        customerId: null,
        customer: null,
        leadId: 'l-1',
        lead: { fullName: 'سامر', identityErasedAt: null },
      });
    const { service, erasure, audit } = makeService({
      repo: approved,
      erasures: {
        itemsOf: vi
          .fn()
          .mockResolvedValueOnce([item(), leadLine()])
          .mockResolvedValueOnce([item(), leadLine()])
          .mockResolvedValue([
            item({ executedAt: new Date() }),
            { ...leadLine(), executedAt: new Date() },
          ]),
      },
    });
    await service.execute('db-1', 'u-dpo');
    expect(erasure.run.mock.calls).toEqual([
      ['CUSTOMER', 'i-1'],
      ['LEAD', 'i-2'],
    ]);
    const said = audit.record.mock.calls
      .map(([call]) => call as { entityId: string; afterValue: unknown })
      .filter((call) => call.entityId === 'i-2');
    expect(said.map((call) => call.afterValue)).toEqual([
      expect.objectContaining({ leadId: 'l-1' }),
    ]);
    expect(JSON.stringify(said)).not.toContain('سامر');
  });

  it('erases nothing while the days to change one’s mind run', async () => {
    const { service, erasure } = makeService({
      repo: approved,
      waitsUntil: new Date(Date.now() + 60_000),
    });
    await expect(service.execute('db-1', 'u-dpo')).rejects.toMatchObject({
      response: { code: 'DISPOSAL_IS_WAITING' },
    });
    expect(erasure.run).not.toHaveBeenCalled();
  });

  it('leaves the batch where it is when the database refuses a record', async () => {
    const { service, workflow } = makeService({
      repo: approved,
      erased: false,
    });
    const v = await service.execute('db-1', 'u-dpo');
    expect(v.status).toBe('DPO_APPROVED');
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('refuses a batch from before the change, which names nobody', async () => {
    const { service } = makeService({
      repo: approved,
      erasures: { itemsOf: vi.fn().mockResolvedValue([]) },
    });
    await expect(service.execute('db-1', 'u-dpo')).rejects.toMatchObject({
      response: { code: 'DISPOSAL_NAMES_NO_RECORD' },
    });
  });

  it('refuses a batch without both approvals', async () => {
    const { service } = makeService();
    await expect(service.execute('db-1', 'u-dpo')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('DisposalBatchService.cancelItem', () => {
  it('takes one record out with its reason', async () => {
    const { service, erasures, audit } = makeService();
    await service.cancelItem('db-1', 'i-1', 'عاد العميل إلى المكتب', 'u-dpo');
    expect(erasures.cancelItem).toHaveBeenCalledWith(
      'i-1',
      'u-dpo',
      'عاد العميل إلى المكتب',
    );
    expect(audit.record).toHaveBeenCalled();
  });

  it('409s a record already erased or cancelled, and 404s one of another batch', async () => {
    const settled = makeService({
      erasures: { cancelItem: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      settled.service.cancelItem('db-1', 'i-1', 'سبب مكتوب هنا', 'u-dpo'),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      settled.service.cancelItem('db-2', 'i-1', 'سبب مكتوب هنا', 'u-dpo'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('DisposalBatchService.issueCertificate', () => {
  it('issues a certificate once EXECUTED', async () => {
    const { service, repo } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'EXECUTED' })),
      },
    });
    await service.issueCertificate('db-1', 'u-dpo');
    expect(repo.createCertificate).toHaveBeenCalledWith({
      disposalBatchId: 'db-1',
      issuedByUserId: 'u-dpo',
    });
  });

  it('422s issuing a certificate before EXECUTED', async () => {
    const { service, repo } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'DPO_APPROVED' })),
      },
    });
    await expect(
      service.issueCertificate('db-1', 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.createCertificate).not.toHaveBeenCalled();
  });

  it('409s a duplicate certificate for the same batch', async () => {
    const { service } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'EXECUTED' })),
        createCertificate: vi.fn().mockRejectedValue(p2002()),
      },
    });
    await expect(
      service.issueCertificate('db-1', 'u-dpo'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('DisposalBatchService.close', () => {
  it('422s closing without a Certificate of Destruction attached', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'EXECUTED' })),
      },
    });
    await expect(service.close('db-1', 'u-dpo')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(workflow.transition).not.toHaveBeenCalled();
  });

  it('closes once a certificate is attached', async () => {
    const { service, workflow } = makeService({
      repo: {
        findById: vi.fn().mockResolvedValue(row({ status: 'EXECUTED' })),
        findCertificateByBatchId: vi.fn().mockResolvedValue({ id: 'cert-1' }),
      },
    });
    await service.close('db-1', 'u-dpo');
    expect(workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'CLOSED' }),
    );
  });

  it('is idempotent if already CLOSED', async () => {
    const { service, workflow } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(row({ status: 'CLOSED' })) },
    });
    const v = await service.close('db-1', 'u-dpo');
    expect(v.status).toBe('CLOSED');
    expect(workflow.transition).not.toHaveBeenCalled();
  });
});

describe('DisposalBatchService reads', () => {
  it('lists batches with filters passed through', async () => {
    const { service, repo } = makeService();
    await service.list({ retentionScheduleItemId: 'rsi-1' });
    expect(repo.findMany).toHaveBeenCalledWith({
      retentionScheduleItemId: 'rsi-1',
      status: undefined,
    });
  });

  it('404s an unknown batch on get', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.get('nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
