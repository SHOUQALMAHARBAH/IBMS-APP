import { describe, expect, it, vi } from 'vitest';
import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { LeadService } from './lead.service';
import type { LeadRepository } from '../../repositories/lead.repository';
import type { OrganizationRepository } from '../../repositories/organization.repository';
import type { ConsentTextRepository } from '../../repositories/consent-text.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateLeadDto } from './dto/create-lead.dto';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';
import { LEAD_PIPELINE_PAGE_SIZE } from './lead.constants';

function makeUser(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sales-1',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 'session-1',
    ...overrides,
  });
}

function makeDeps(overrides?: { leadStaleAfterDays?: number }) {
  const create = vi
    .fn()
    .mockImplementation((input) =>
      Promise.resolve({ id: 'lead-1', status: 'NEW', ...input }),
    );
  const findById = vi.fn();
  const findMany = vi.fn().mockResolvedValue([]);
  const countMany = vi.fn().mockResolvedValue(0);
  const countByStage = vi.fn().mockResolvedValue({});
  const latestTransitionByLead = vi.fn().mockResolvedValue([]);
  const historyFor = vi.fn().mockResolvedValue([]);
  const recordTransition = vi.fn().mockResolvedValue(undefined);
  const setDisqualificationReason = vi.fn().mockResolvedValue(1);
  const leads = {
    create,
    findById,
    findMany,
    countMany,
    countByStage,
    latestTransitionByLead,
    historyFor,
    recordTransition,
    setDisqualificationReason,
  } as unknown as LeadRepository;

  const displayNamesForUserIds = vi.fn().mockResolvedValue(new Map());
  const users = { displayNamesForUserIds } as unknown as UserRepository;

  const findOrg = vi.fn().mockResolvedValue({
    id: 'org-1',
    leadStaleAfterDays: overrides?.leadStaleAfterDays ?? 10,
  });
  const organizations = {
    findById: findOrg,
  } as unknown as OrganizationRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  /*
   * ⚠️ THE MOCK RUNS THE `sideEffect`, which is the whole reason the stage-history row is
   * testable at all. A mock that merely resolved would leave every assertion about
   * `recordTransition` green against a service that never passed a side effect — the
   * recorded "a pin cannot see a call site" shape, one layer in.
   */
  const transition = vi
    .fn()
    .mockImplementation(
      async (params: { sideEffect?: () => Promise<void> }) => {
        await params.sideEffect?.();
        return { id: 'lead-1', status: 'CONTACTED' };
      },
    );
  const workflow = { transition } as unknown as WorkflowTransitionService;

  const findInForce = vi
    .fn()
    .mockResolvedValue({ id: 'text-3', versionNumber: 3 });
  const consentTexts = { findInForce } as unknown as ConsentTextRepository;

  return {
    service: new LeadService(
      leads,
      users,
      organizations,
      audit,
      workflow,
      consentTexts,
    ),
    mocks: {
      findInForce,
      create,
      findById,
      findMany,
      countMany,
      countByStage,
      latestTransitionByLead,
      historyFor,
      recordTransition,
      setDisqualificationReason,
      displayNamesForUserIds,
      findOrg,
      record,
      transition,
    },
  };
}

const CREATE_DTO: CreateLeadDto = {
  fullName: 'Ahmad Test',
  source: 'referral',
  marketingConsentGranted: false,
};

describe('LeadService', () => {
  describe('create', () => {
    it('owns the lead as the creating user and writes a CREATE audit row', async () => {
      const { service, mocks } = makeDeps();

      const lead = await service.create(CREATE_DTO, 'sales-1');

      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: 'Ahmad Test',
          ownerUserId: 'sales-1',
        }),
      );
      expect(lead.ownerUserId).toBe('sales-1');
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'sales-1',
          action: 'CREATE',
          entityType: 'Lead',
          entityId: 'lead-1',
        }),
      );
    });

    it('never accepts marketing consent unticked-by-default as a fallback (Part 6.3 — the caller must say)', async () => {
      const { service, mocks } = makeDeps();

      await service.create(
        { ...CREATE_DTO, marketingConsentGranted: true },
        'sales-1',
      );

      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ marketingConsentGranted: true }),
      );
    });

    it('points the consent at the version in force, whoever asks (owner decision 189/1)', async () => {
      const { service, mocks } = makeDeps();

      await service.create(CREATE_DTO, 'sales-1');

      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          consentText: { id: 'text-3', versionNumber: 3 },
          consentChannel: null,
        }),
      );
    });

    it('with no published text: an agreement is refused by name, and the lead without one is taken', async () => {
      const { service, mocks } = makeDeps();
      mocks.findInForce.mockResolvedValue(null);

      await expect(
        service.create(
          { ...CREATE_DTO, marketingConsentGranted: true },
          'sales-1',
        ),
      ).rejects.toMatchObject({
        response: { code: 'CONSENT_TEXT_NOT_PUBLISHED' },
      });
      expect(mocks.create).not.toHaveBeenCalled();

      await service.create(CREATE_DTO, 'sales-1');
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ consentText: null }),
      );
    });
  });

  describe('list', () => {
    it('forces a Sales Officer to their own pipeline even if they ask for another owner', async () => {
      const { service, mocks } = makeDeps();
      const salesUser = makeUser({ id: 'sales-1' });

      await service.list({ ownerUserId: 'sales-2' }, salesUser);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: 'sales-1' }),
        expect.objectContaining({ take: LEAD_PIPELINE_PAGE_SIZE }),
      );
    });

    it('lets a Branch/Department Manager see any owner', async () => {
      const { service, mocks } = makeDeps();
      const manager = makeUser({
        id: 'manager-1',
        roles: ['BRANCH_DEPARTMENT_MANAGER'],
      });

      await service.list({ ownerUserId: 'sales-2' }, manager);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: 'sales-2' }),
        expect.objectContaining({ take: LEAD_PIPELINE_PAGE_SIZE }),
      );
    });

    it('lets a Manager see every owner when none is specified', async () => {
      const { service, mocks } = makeDeps();
      const manager = makeUser({
        id: 'manager-1',
        roles: ['BRANCH_DEPARTMENT_MANAGER'],
      });

      await service.list({}, manager);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: undefined }),
        expect.objectContaining({ take: LEAD_PIPELINE_PAGE_SIZE }),
      );
    });
  });

  describe('transition', () => {
    it('throws NotFoundException for a missing lead', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue(null);

      await expect(
        service.transition('lead-1', 'CONTACTED', { id: 'sales-1' }),
      ).rejects.toThrow(NotFoundException);
    });

    it("rejects transitioning another officer's lead with the same NotFoundException as a missing one (never ForbiddenException, so the response can't be used as an existence oracle)", async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'lead-1',
        ownerUserId: 'sales-2',
        status: 'NEW',
      });

      await expect(
        service.transition('lead-1', 'CONTACTED', { id: 'sales-1' }),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('delegates to WorkflowTransitionService for the owner, stamping firstContactAt on the move into CONTACTED', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'lead-1',
        ownerUserId: 'sales-1',
        status: 'NEW',
      });

      const result = await service.transition('lead-1', 'CONTACTED', {
        id: 'sales-1',
      });

      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'Lead',
          entityId: 'lead-1',
          toStatus: 'CONTACTED',
          actorUserId: 'sales-1',
        }),
      );
      const [[call]] = mocks.transition.mock.calls as [
        [{ data?: { firstContactAt?: Date } }],
      ];
      expect(call.data?.firstContactAt).toBeInstanceOf(Date);
      expect(result).toEqual({ id: 'lead-1', status: 'CONTACTED' });
    });

    it('rejects a direct move to CONVERTED_TO_PROSPECT — that move must go through POST /prospects instead', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'lead-1',
        ownerUserId: 'sales-1',
        status: 'QUALIFIED',
      });

      await expect(
        service.transition('lead-1', 'CONVERTED_TO_PROSPECT', {
          id: 'sales-1',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('does not stamp firstContactAt on a move that is not into CONTACTED', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'lead-1',
        ownerUserId: 'sales-1',
        status: 'CONTACTED',
      });

      await service.transition('lead-1', 'QUALIFIED', { id: 'sales-1' });

      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ toStatus: 'QUALIFIED', data: undefined }),
      );
    });
  });
});
