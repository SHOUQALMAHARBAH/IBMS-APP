import { describe, expect, it, vi } from 'vitest';
import { segregatedOfficeDutySegregation } from '../duty-segregation/duty-segregation.double';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSharingApprovalService } from './data-sharing-approval.service';
import type { DataSharingApprovalRepository } from '../../repositories/data-sharing-approval.repository';
import type { VendorRepository } from '../../repositories/vendor.repository';
import type { VendorService } from '../supporting-operations/vendor.service';
import {
  computeDataShareReadiness,
  type ActiveDpaSummary,
} from '../supporting-operations/vendor.config';
import type { SlaTimerService } from '../sla/sla-timer.service';
import type { AuditService } from '../audit/audit.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { UserRepository } from '../../repositories/user.repository';
import type { OperationFormService } from '../operation-form/operation-form.service';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'dsa-1',
  vendorId: null,
  description:
    'Claims documents shared with a loss adjuster for a large fire claim.',
  classification: 'CONFIDENTIAL',
  channel: 'ENCRYPTED_EMAIL',
  isRegulatoryChannel: false,
  noSecureChannelReason: null,
  regulatorVerifiedHow: null,
  requestedByUserId: 'u-req',
  approvedByUserId: null,
  slaDueAt: new Date('2026-09-10T00:00:00.000Z'),
  decidedAt: null,
  createdAt: new Date('2026-09-07T00:00:00.000Z'),
  ...over,
});

function makeService(
  over: {
    repo?: Record<string, unknown>;
    vendors?: Record<string, unknown>;
    dpas?: Record<string, unknown>;
    slaTimer?: Record<string, unknown>;
  } = {},
) {
  const repo = {
    create: vi.fn().mockResolvedValue(row()),
    findById: vi.fn().mockResolvedValue(row()),
    findMany: vi.fn().mockResolvedValue([row()]),
    approve: vi.fn().mockResolvedValue({ count: 1 }),
    decline: vi.fn().mockResolvedValue({ count: 1 }),
    ...over.repo,
  };
  const vendors = {
    findById: vi.fn().mockResolvedValue({ id: 'vendor-1', riskTier: 'low' }),
    ...over.vendors,
  };
  const dpas = {
    findActiveByVendorId: vi.fn().mockResolvedValue(null),
    ...over.dpas,
  };
  const vendorRules = {
    dataShareReadiness: async (id: string) =>
      computeDataShareReadiness(
        {
          terminationDataReturnConfirmedAt: null,
          ...((await vendors.findById(id)) as {
            id: string;
            riskTier: string | null;
          }),
        },
        (await dpas.findActiveByVendorId(id)) as ActiveDpaSummary | null,
        null,
      ),
  };
  const slaTimer = {
    computeDueAt: vi.fn().mockReturnValue(new Date('2026-09-10T00:00:00.000Z')),
    startTimer: vi.fn().mockResolvedValue([{ id: 'sla-1' }]),
    resolve: vi.fn().mockResolvedValue({ count: 1 }),
    ...over.slaTimer,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // The SHARED double, not a local `mockResolvedValue(null)`: a permissive mock would make this file's
  // own self-approval assertions pass on the mock rather than on the code.
  const dutySegregation = segregatedOfficeDutySegregation();

  const prisma = {
    client: { $transaction: (act: (tx: object) => unknown) => act({}) },
  };
  // The form is written for real in `closing-1-sharing.e2e-spec.ts`; here the request has none yet.
  const forms = {
    prepare: vi.fn().mockResolvedValue({ id: 'form-1', says: new Map() }),
    refuseEmpty: vi.fn(),
    write: vi.fn().mockResolvedValue(undefined),
    ofRecords: vi.fn().mockResolvedValue([]),
  };
  const users = {
    displayNameForUserId: vi.fn().mockResolvedValue('موظف'),
    displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
  };

  const service = new DataSharingApprovalService(
    prisma as unknown as PrismaService,
    repo as unknown as DataSharingApprovalRepository,
    vendors as unknown as VendorRepository,
    vendorRules as unknown as VendorService,
    forms as unknown as OperationFormService,
    users as unknown as UserRepository,
    slaTimer as unknown as SlaTimerService,
    audit as unknown as AuditService,
    dutySegregation,
  );
  return { service, repo, vendors, dpas, slaTimer, audit };
}

const baseDto = {
  answers: [],
  classification: 'CONFIDENTIAL' as const,
  channel: 'ENCRYPTED_EMAIL' as const,
};

describe('DataSharingApprovalService.create', () => {
  it('rejects an insecure channel for CONFIDENTIAL data before touching the repo', async () => {
    const { service, repo } = makeService();
    await expect(
      service.create({ ...baseDto, channel: 'UNENCRYPTED_EMAIL' }, 'u-req'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('with no vendorId, skips the readiness check entirely and creates', async () => {
    const { service, repo, vendors, slaTimer } = makeService();
    const v = await service.create(baseDto, 'u-req');
    expect(vendors.findById).not.toHaveBeenCalled();
    expect(v.requestedByUserId).toBe('u-req');
    expect(repo.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ vendorId: null, requestedByUserId: 'u-req' }),
    );
    expect(slaTimer.startTimer).toHaveBeenCalledWith(
      expect.objectContaining({ workflowName: 'data_sharing_decision' }),
    );
  });

  it('404s an unknown vendorId', async () => {
    const { service } = makeService({
      vendors: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.create({ ...baseDto, vendorId: 'nope' }, 'u-req'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('422s when the vendor is not data-share-ready (Medium tier, no DPA)', async () => {
    const { service } = makeService({
      vendors: {
        findById: vi.fn().mockResolvedValue({ id: 'v-1', riskTier: 'medium' }),
      },
    });
    await expect(
      service.create({ ...baseDto, vendorId: 'v-1' }, 'u-req'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  /**
   * 🔴 OWNER DECISION 167/14 — A VENDOR CANNOT BE CHOSEN FOR A DATA SHARE UNTIL THE DATA
   * PROTECTION OFFICER HAS APPROVED, AND THE PAIR IS WHAT MAKES THAT AN ASSERTION.
   *
   * The refusal alone proves nothing: a vendor nobody can ever choose satisfies it just as
   * well as one gated on the approval. So the second half drives the SAME vendor through
   * with the approval recorded and requires the request to be created.
   *
   * ⛔ On the LOW tier deliberately — the tier that was ready with nothing on file before the
   * ruling, and therefore the one where a reverted rule still reads green on `medium`.
   */
  it('422s a Low-tier vendor whose DPA is signed but not DPO-approved', async () => {
    const { service, dpas } = makeService({
      vendors: {
        findById: vi.fn().mockResolvedValue({ id: 'v-1', riskTier: 'low' }),
      },
      dpas: {
        findActiveByVendorId: vi.fn().mockResolvedValue({
          id: 'dpa-1',
          signedAt: new Date('2026-11-01T00:00:00.000Z'),
          dpoApprovedByUserId: null,
        }),
      },
    });
    await expect(
      service.create({ ...baseDto, vendorId: 'v-1' }, 'u-req'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    // The readiness check really ran — not short-circuited somewhere earlier.
    expect(dpas.findActiveByVendorId).toHaveBeenCalledWith('v-1');
  });

  it('creates the request for that same Low-tier vendor once the DPO has approved', async () => {
    const { service, repo } = makeService({
      vendors: {
        findById: vi.fn().mockResolvedValue({ id: 'v-1', riskTier: 'low' }),
      },
      dpas: {
        findActiveByVendorId: vi.fn().mockResolvedValue({
          id: 'dpa-1',
          signedAt: new Date('2026-11-01T00:00:00.000Z'),
          dpoApprovedByUserId: 'dpo-1',
        }),
      },
    });
    await service.create({ ...baseDto, vendorId: 'v-1' }, 'u-req');
    expect(repo.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ vendorId: 'v-1' }),
    );
  });

  it('skips the vendor-readiness check for a regulatory channel even when the vendor is not ready', async () => {
    const { service, repo, dpas } = makeService({
      vendors: {
        findById: vi.fn().mockResolvedValue({ id: 'v-1', riskTier: 'high' }),
      },
    });
    await service.create(
      {
        ...baseDto,
        vendorId: 'v-1',
        channel: 'CBJ_REGULATORY_PORTAL',
        isRegulatoryChannel: true,
      },
      'u-req',
    );
    expect(dpas.findActiveByVendorId).not.toHaveBeenCalled();
    expect(repo.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ vendorId: 'v-1', isRegulatoryChannel: true }),
    );
  });

  it('computes slaDueAt via the regulatory-channel-aware SLA lookup', async () => {
    const { service, slaTimer } = makeService();
    await service.create(
      {
        ...baseDto,
        isRegulatoryChannel: true,
        regulatorVerifiedHow: 'كتاب رسمي بالبريد',
      },
      'u-req',
    );
    expect(slaTimer.computeDueAt).toHaveBeenCalledWith(
      'data_sharing_decision',
      expect.any(Date),
      { regulatoryChannel: true },
    );
  });
});

describe('DataSharingApprovalService.approve/decline', () => {
  it('403s a same-actor approval attempt', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(row({ requestedByUserId: 'u-req' })),
      },
    });
    await expect(service.approve('dsa-1', {}, 'u-req')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('approves, stamping approvedByUserId and resolving the SLA timer', async () => {
    const { service, repo, slaTimer } = makeService();
    const v = await service.approve('dsa-1', {}, 'u-dpo');
    expect(repo.approve).toHaveBeenCalledWith(
      expect.anything(),
      'dsa-1',
      'u-dpo',
      expect.any(Date),
      // The combined-duty escape column: null on the ordinary two-person path, which is what would catch a
      // call site that started sending an act id when the approver differs from the requester.
      null,
      'ENCRYPTED_EMAIL',
    );
    expect(slaTimer.resolve).toHaveBeenCalledWith(
      expect.objectContaining({ workflowName: 'data_sharing_decision' }),
    );
    expect(v).toBeDefined();
  });

  it('422s approving an already-decided request', async () => {
    const { service } = makeService({
      repo: { approve: vi.fn().mockResolvedValue({ count: 0 }) },
    });
    await expect(service.approve('dsa-1', {}, 'u-dpo')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('declines, leaving approvedByUserId untouched, and resolves the SLA timer', async () => {
    const { service, repo, slaTimer } = makeService();
    await service.decline('dsa-1', 'لا ضرورة للمشاركة', 'u-dpo');
    expect(repo.decline).toHaveBeenCalledWith(
      expect.anything(),
      'dsa-1',
      expect.any(Date),
    );
    expect(slaTimer.resolve).toHaveBeenCalled();
  });

  it('422s declining an already-decided request', async () => {
    const { service } = makeService({
      repo: { decline: vi.fn().mockResolvedValue({ count: 0 }) },
    });
    await expect(
      service.decline('dsa-1', 'لا ضرورة للمشاركة', 'u-dpo'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

describe('DataSharingApprovalService.get/list', () => {
  it('404s an unknown id', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.get('nope', 'u-dpo')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lists, forwarding filters', async () => {
    const { service, repo } = makeService();
    await service.list({ vendorId: 'v-1', pendingOnly: true }, 'u-dpo');
    expect(repo.findMany).toHaveBeenCalledWith(
      { vendorId: 'v-1', classification: undefined, pendingOnly: true },
      expect.any(Number),
    );
  });
});
