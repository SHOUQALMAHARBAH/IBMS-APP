import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { OpportunityService } from './opportunity.service';
import type { OpportunityRepository } from '../../repositories/opportunity.repository';
import type { InsuranceProgramRepository } from '../../repositories/insurance-program.repository';
import type { RiskProfileRepository } from '../../repositories/risk-profile.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

/** A Sales/Relationship Officer: holds the read code and NOT `customer-file.all-owners.read`,
 *  so the book-wide list pins them to the customers they own. The other half of the rule. */
function salesOfficer(
  overrides?: Partial<AuthenticatedUser>,
): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sls-1',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 'session-sales',
    ...overrides,
  });
}

function placement(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'plc-1',
    organizationId: 'org-1',
    email: 'placement@ibms.test',
    roles: ['PLACEMENT_TECHNICAL_OFFICER'],
    roleIds: [],
    sessionId: 'session-1',
    ...overrides,
  });
}

function makeDeps() {
  const createOpportunity = vi
    .fn()
    .mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({
        id: 'opp-1',
        status: 'NEEDS_CONFIRMED',
        isRenewal: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...input,
      }),
    );
  const findOpportunityById = vi.fn().mockResolvedValue({
    id: 'opp-1',
    customerId: 'cust-1',
    insuranceProgramId: 'prog-1',
    status: 'NEEDS_CONFIRMED',
    isRenewal: false,
    createdByUserId: 'plc-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  /*
   * 🔴 OWNER DECISION 163 RULING 1 — the DETAIL read, which carries the two names its title is
   * made of. A separate stub rather than a wider `findById`: that one has ten callers across
   * seven modules, none of which renders a title.
   */
  const findOpportunityByIdWithNames = vi.fn().mockResolvedValue({
    id: 'opp-1',
    customerId: 'cust-1',
    insuranceProgramId: 'prog-1',
    status: 'NEEDS_CONFIRMED',
    isRenewal: false,
    createdByUserId: 'plc-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    customer: { id: 'cust-1', legalName: 'Acme Trading' },
    insuranceProgram: {
      id: 'prog-1',
      riskProfile: { siteLabel: 'Head office' },
    },
  });
  const findManyByCustomerId = vi.fn().mockResolvedValue([]);
  const findManyForActor = vi.fn().mockResolvedValue([]);
  const countForActor = vi.fn().mockResolvedValue(0);
  const findManyByInsuranceProgramId = vi.fn().mockResolvedValue([]);
  const updateTargetPremiumThreshold = vi
    .fn()
    .mockImplementation((id: string, targetPremiumThreshold: unknown) =>
      Promise.resolve({
        id,
        customerId: 'cust-1',
        insuranceProgramId: 'prog-1',
        status: 'COMPARISON_BUILT',
        isRenewal: false,
        targetPremiumThreshold,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
  const opportunities = {
    create: createOpportunity,
    findById: findOpportunityById,
    findByIdWithNames: findOpportunityByIdWithNames,
    findManyByCustomerId,
    findManyForActor,
    countForActor,
    findManyByInsuranceProgramId,
    updateTargetPremiumThreshold,
  } as unknown as OpportunityRepository;

  const findProgramById = vi.fn().mockResolvedValue({
    id: 'prog-1',
    riskProfileId: 'rp-1',
    status: 'FINALIZED',
  });
  const programs = {
    findById: findProgramById,
  } as unknown as InsuranceProgramRepository;

  const findRiskProfileById = vi
    .fn()
    .mockResolvedValue({ id: 'rp-1', customerId: 'cust-1' });
  const riskProfiles = {
    findById: findRiskProfileById,
  } as unknown as RiskProfileRepository;

  const findCustomerById = vi
    .fn()
    .mockResolvedValue({ id: 'cust-1', ownerUserId: 'sales-1' });
  const customers = {
    findById: findCustomerById,
  } as unknown as CustomerRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  return {
    service: new OpportunityService(
      opportunities,
      programs,
      riskProfiles,
      customers,
      audit,
      /*
       * Owner decision 183 ruling 2 — the responsible employee's NAME.
       * ⚠️ An empty Map, not undefined: `withOwnerNames` calls `.get()` on the result, and a
       * stub returning undefined would throw inside `list()` and read as a product defect.
       */
      {
        displayNamesForUserIds: () =>
          Promise.resolve(new Map<string, string>()),
        displayNameForUserId: () => Promise.resolve(null),
      } as unknown as UserRepository,
    ),
    mocks: {
      createOpportunity,
      findOpportunityById,
      findByIdWithNames: findOpportunityByIdWithNames,
      findManyByCustomerId,
      findManyForActor,
      countForActor,
      findManyByInsuranceProgramId,
      updateTargetPremiumThreshold,
      findProgramById,
      findRiskProfileById,
      findCustomerById,
      record,
    },
  };
}

describe('OpportunityService', () => {
  describe('create', () => {
    it('creates a NEEDS_CONFIRMED Opportunity from a FINALIZED programme and audits CREATE', async () => {
      const { service, mocks } = makeDeps();
      const view = await service.create(
        { insuranceProgramId: 'prog-1' },
        placement(),
      );

      expect(mocks.createOpportunity).toHaveBeenCalledWith({
        customerId: 'cust-1',
        insuranceProgramId: 'prog-1',
        createdByUserId: 'plc-1',
      });
      expect(view.status).toBe('NEEDS_CONFIRMED');
      expect(view.context.customerId).toBe('cust-1');
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'Opportunity',
        }),
      );
    });

    it('404s a missing Insurance Program', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProgramById.mockResolvedValue(null);
      await expect(
        service.create({ insuranceProgramId: 'prog-x' }, placement()),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.createOpportunity).not.toHaveBeenCalled();
    });

    it('refuses a programme that is not FINALIZED', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProgramById.mockResolvedValue({
        id: 'prog-1',
        riskProfileId: 'rp-1',
        status: 'DRAFT',
      });
      await expect(
        service.create({ insuranceProgramId: 'prog-1' }, placement()),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.createOpportunity).not.toHaveBeenCalled();
    });

    it('refuses a second live Opportunity for the same programme', async () => {
      const { service, mocks } = makeDeps();
      mocks.findManyByInsuranceProgramId.mockResolvedValue([
        { id: 'opp-0', status: 'RFQ_ISSUED' },
      ]);
      await expect(
        service.create({ insuranceProgramId: 'prog-1' }, placement()),
      ).rejects.toThrow(ConflictException);
      expect(mocks.createOpportunity).not.toHaveBeenCalled();
    });

    it('allows a fresh Opportunity once the previous one is CLOSED_LOST', async () => {
      const { service, mocks } = makeDeps();
      mocks.findManyByInsuranceProgramId.mockResolvedValue([
        { id: 'opp-0', status: 'CLOSED_LOST' },
      ]);
      await service.create({ insuranceProgramId: 'prog-1' }, placement());
      expect(mocks.createOpportunity).toHaveBeenCalled();
    });

    it('maps the partial-unique-index violation from a concurrent create to a 409', async () => {
      const { service, mocks } = makeDeps();
      mocks.createOpportunity.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(
        service.create({ insuranceProgramId: 'prog-1' }, placement()),
      ).rejects.toThrow(ConflictException);
    });

    it('hides a programme on a customer the caller cannot see behind a 404', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.create(
          { insuranceProgramId: 'prog-1' },
          placement({ id: 'sales-1', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('still returns the Opportunity when the audit write fails', async () => {
      const { service, mocks } = makeDeps();
      mocks.record.mockRejectedValueOnce(new Error('audit down'));
      const view = await service.create(
        { insuranceProgramId: 'prog-1' },
        placement(),
      );
      expect(view.id).toBe('opp-1');
    });
  });

  describe('get / list', () => {
    it('get returns the Opportunity with its context', async () => {
      const { service } = makeDeps();
      const view = await service.get('opp-1', placement());
      expect(view.context.insuranceProgramId).toBe('prog-1');
      expect(view.context.customerId).toBe('cust-1');
      /*
       * 🔴 OWNER DECISION 163 RULING 1 — the two NAMES the title is made of, where the screen
       * printed eight characters of a uuid.
       */
      expect(view.context.customerLegalName).toBe('Acme Trading');
      expect(view.context.insuranceProgramName).toBe('Head office');
      // ⛔ AND THE TWO JOINS ARE NOT ON THE WIRE. The raw-join-as-payload shape left the RFQ's
      // insurer column blank for months (message 45 §2); both are flattened and stripped.
      expect(view).not.toHaveProperty('customer');
      expect(view).not.toHaveProperty('insuranceProgram');
    });

    /* A renewal opportunity has no programme, so there is no programme name to print. Asserted
     * because the screen's link branch depends on exactly this pairing. */
    it('sends a null programme name when there is no programme', async () => {
      const { service, mocks } = makeDeps();
      mocks.findByIdWithNames.mockResolvedValueOnce({
        id: 'opp-2',
        customerId: 'cust-1',
        insuranceProgramId: null,
        status: 'NEEDS_CONFIRMED',
        isRenewal: true,
        createdByUserId: 'plc-1',
        createdAt: new Date(),
        updatedAt: new Date(),
        customer: { id: 'cust-1', legalName: 'Acme Trading' },
        insuranceProgram: null,
      });
      const view = await service.get('opp-2', placement());
      expect(view.context.insuranceProgramName).toBeNull();
      expect(view.context.customerLegalName).toBe('Acme Trading');
    });

    it('list resolves visibility against the customer then returns its opportunities', async () => {
      const { service, mocks } = makeDeps();
      await service.list({ customerId: 'cust-1' }, placement());
      expect(mocks.findCustomerById).toHaveBeenCalledWith('cust-1');
      expect(mocks.findManyByCustomerId).toHaveBeenCalledWith('cust-1');
    });

    /*
     * 🔴 OWNER DECISION 150 RULING 1 — THE BOOK-WIDE BRANCH, AND ITS SCOPING RULE.
     *
     * ⚠️ BOTH DIRECTIONS, because a filter that silently passed `null` for everyone would pass
     * the first test alone — and that is the exact shape of a cross-owner leak.
     */
    it('lists the whole book for a caller who may reach any customer file', async () => {
      const { service, mocks } = makeDeps();
      await service.list({}, placement());
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: null }),
        expect.anything(),
      );
    });

    it('pins a caller without that code to the customers they own', async () => {
      const { service, mocks } = makeDeps();
      await service.list({}, salesOfficer());
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: salesOfficer().id }),
        expect.anything(),
      );
    });

    /* AND THE SEARCH TERM REACHES THE QUERY. ⛔ A list narrowed after the read would let the
     * page size decide what the caller cannot see — the recorded `DpoWorkspaceService` defect
     * — so the term has to be part of the filter the repository receives. */
    it('passes the search term into the query rather than filtering afterwards', async () => {
      const { service, mocks } = makeDeps();
      await service.list({ search: 'Acme' }, placement());
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Acme' }),
        expect.anything(),
      );
    });

    it('404s a get on an opportunity the caller cannot see', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.get(
          'opp-1',
          placement({ id: 'sales-1', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('setTargetPremiumThreshold', () => {
    const manager = placement({
      id: 'mgr-1',
      roles: ['BRANCH_DEPARTMENT_MANAGER'],
    });

    it('quantizes and stores a threshold, and audits UPDATE', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'COMPARISON_BUILT',
        isRenewal: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await service.setTargetPremiumThreshold(
        'opp-1',
        { targetPremiumThreshold: '250000.5' },
        manager,
      );
      const [, value] = mocks.updateTargetPremiumThreshold.mock.calls[0] as [
        string,
        Prisma.Decimal,
      ];
      expect(value.toFixed(3)).toBe('250000.500');
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'Opportunity',
        }),
      );
    });

    it('clears the threshold on null', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'RFQ_ISSUED',
        isRenewal: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await service.setTargetPremiumThreshold(
        'opp-1',
        { targetPremiumThreshold: null },
        manager,
      );
      expect(mocks.updateTargetPremiumThreshold).toHaveBeenCalledWith(
        'opp-1',
        null,
      );
    });

    it('422s once the Opportunity is past SENT_TO_CLIENT', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'SENT_TO_CLIENT',
        isRenewal: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await expect(
        service.setTargetPremiumThreshold(
          'opp-1',
          { targetPremiumThreshold: '1000.000' },
          manager,
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.updateTargetPremiumThreshold).not.toHaveBeenCalled();
    });

    it('422s a negative threshold', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'COMPARISON_BUILT',
        isRenewal: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await expect(
        service.setTargetPremiumThreshold(
          'opp-1',
          { targetPremiumThreshold: '-1.000' },
          manager,
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('404s an opportunity the caller cannot see', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.setTargetPremiumThreshold(
          'opp-1',
          { targetPremiumThreshold: '1000.000' },
          placement({ id: 'sales-1', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
