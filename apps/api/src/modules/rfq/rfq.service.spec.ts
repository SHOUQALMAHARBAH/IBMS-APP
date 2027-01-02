import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import type { UserRepository } from '../../repositories/user.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { describe, expect, it, vi } from 'vitest';
import type { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { CustomerFileAnchorService } from './customer-file-anchor.service';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { RfqService } from './rfq.service';
import type { RenewalChainReader } from '../renewal/renewal-chain.reader';
import type { RfqRepository } from '../../repositories/rfq.repository';
import type { OpportunityRepository } from '../../repositories/opportunity.repository';
import type { InsuranceProgramRepository } from '../../repositories/insurance-program.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';
import { licensedOffice } from '../compliance-risk/license-gate.double';
import type { Article15DService } from '../compliance-risk/article-15-d.service';
import type { PermissionsService } from '../rbac/services/permissions.service';
import { BranchStampService } from '../../common/branch-stamp.service';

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

/** A Sales/Relationship Officer: holds `rfq.read` and NOT `customer-file.all-owners.read`, so
 *  the book-wide list pins them to the customers they own. The other half of the scoping rule. */
function sales(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sls-1',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 'session-2',
    ...overrides,
  });
}

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

const RFQ_ROW = {
  id: 'rfq-1',
  opportunityId: 'opp-1',
  insuranceLine: 'Property All Risks',
  issuedAt: new Date(),
  followUpThresholdDays: 9,
  issuedByUserId: 'plc-1',
  insurerSubmissions: [
    {
      id: 'sub-1',
      rfqId: 'rfq-1',
      insurerId: 'ins-1',
      status: 'SENT',
      sentAt: new Date(),
      respondedAt: null,
      followUpAlertSentAt: null,
      insurer: {
        id: 'ins-1',
        name: 'Insurer One',
        nameAr: null,
        financialStrengthRating: null,
      },
    },
  ],
};

/**
 * 🔴 OWNER DECISION 150 RULING 1 — A LIST ROW, WHICH IS NOT THE DETAIL ROW.
 *
 * ⛔ The `opportunity` join is on the LIST fixture only, and deliberately: `findRfqById` does
 * not include it, and a shared fixture carrying it would let `rfqForWire` spread a raw join
 * onto the detail wire in the test while the real code does not — a fixture agreeing with a
 * defect rather than with the product.
 */
const RFQ_LIST_ROW = {
  ...RFQ_ROW,
  opportunity: { customer: { id: 'cust-1', legalName: 'Acme Trading' } },
};

function makeDeps() {
  const createRfq = vi
    .fn()
    .mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({
        id: 'rfq-1',
        issuedAt: new Date(),
        followUpThresholdDays: 9,
        ...input,
      }),
    );
  const findRfqById = vi.fn().mockResolvedValue({ ...RFQ_ROW });
  const findRfqsByOpportunityId = vi
    .fn()
    .mockResolvedValue([{ ...RFQ_LIST_ROW }]);
  const findRfqsByCustomerId = vi.fn().mockResolvedValue([{ ...RFQ_LIST_ROW }]);
  const findManyForActor = vi.fn().mockResolvedValue([{ ...RFQ_LIST_ROW }]);
  const countForActor = vi.fn().mockResolvedValue(1);
  const findRfqByOpportunityAndLine = vi.fn().mockResolvedValue(null);
  const createInsurerSubmission = vi.fn().mockResolvedValue({ id: 'sub-x' });
  const findInsurerSubmissionById = vi.fn().mockResolvedValue({
    id: 'sub-1',
    rfqId: 'rfq-1',
    insurerId: 'ins-1',
    status: 'SENT',
    sentAt: new Date(),
    respondedAt: null,
    followUpAlertSentAt: null,
    insurer: {
      id: 'ins-1',
      name: 'Insurer One',
      nameAr: null,
      financialStrengthRating: null,
    },
    rfq: {
      id: 'rfq-1',
      opportunityId: 'opp-1',
      opportunity: { id: 'opp-1', customerId: 'cust-1' },
    },
  });
  const findExistingShortlistInsurerIds = vi.fn().mockResolvedValue([]);
  const stampFollowUpAlert = vi.fn().mockResolvedValue(1);
  const findOpenSubmissionsForFollowUp = vi.fn().mockResolvedValue([]);
  const findCurrentQuotationKeys = vi.fn().mockResolvedValue([]);
  const findSelectableInsurers = vi.fn().mockResolvedValue([]);
  // `countInsurersByIds` became `classifyInsurersByIds` when deactivation started
  // being enforced: the guard has to tell an UNKNOWN id from a DEACTIVATED one,
  // because they mean different things to whoever hits them. Default here is "every
  // id is a live insurer", which is what every test that is not about insurer
  // status expects.
  const classifyInsurersByIds = vi
    .fn()
    .mockImplementation((ids: string[]) =>
      Promise.resolve({ activeIds: [...ids], inactiveIds: [], unknownIds: [] }),
    );
  // Mirrors Prisma's default-fill: an undefined `sentAt` in `data` becomes
  // now() on the persisted row.
  const createCommunication = vi
    .fn()
    .mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({
        id: 'comm-1',
        createdAt: new Date(),
        ...input,
        sentAt: (input.sentAt as Date | undefined) ?? new Date(),
      }),
    );
  const findCommunicationsByRfqId = vi.fn().mockResolvedValue([]);
  /*
   * MODULE 6 — what each company's line starts on, and the consent a send relies on. The
   * defaults are the QUIET state (no agreement names a response time, no form is mapped, and the
   * customer has agreed to every company asked about) so the tests above keep meaning what they
   * meant; each new rule's own tests below override them.
   */
  const agreementTermsFor = vi.fn().mockResolvedValue(new Map());
  const currentFormTemplateIds = vi.fn().mockResolvedValue(new Map());
  const currentGeneralFormIds = vi.fn().mockResolvedValue(new Map());
  const activeDisclosureConsents = vi
    .fn()
    .mockImplementation((_customerId: string, insurerIds: string[]) =>
      Promise.resolve(
        new Map(
          insurerIds.map((id) => [
            id,
            {
              id: `consent-${id}`,
              channel: 'IN_PERSON',
              consentTextVersion: 'v1',
              grantedAt: new Date('2027-01-01T00:00:00.000Z'),
            },
          ]),
        ),
      ),
    );
  const rfqs = {
    agreementTermsFor,
    currentFormTemplateIds,
    currentGeneralFormIds,
    activeDisclosureConsents,
    createRfq,
    findRfqById,
    findRfqsByOpportunityId,
    findRfqsByCustomerId,
    findManyForActor,
    countForActor,
    findRfqByOpportunityAndLine,
    createInsurerSubmission,
    findInsurerSubmissionById,
    findExistingShortlistInsurerIds,
    stampFollowUpAlert,
    findOpenSubmissionsForFollowUp,
    findCurrentQuotationKeys,
    findSelectableInsurers,
    classifyInsurersByIds,
    createCommunication,
    findCommunicationsByRfqId,
  } as unknown as RfqRepository;

  const findOpportunityById = vi.fn().mockResolvedValue({
    id: 'opp-1',
    customerId: 'cust-1',
    status: 'NEEDS_CONFIRMED',
    insuranceProgramId: 'prog-1',
  });
  const opportunities = {
    findById: findOpportunityById,
  } as unknown as OpportunityRepository;

  const findProgramById = vi.fn().mockResolvedValue({
    id: 'prog-1',
    lines: [
      { insuranceLine: 'Property All Risks' },
      { insuranceLine: 'Business Interruption' },
    ],
  });
  const programs = {
    findById: findProgramById,
  } as unknown as InsuranceProgramRepository;

  const findCustomerById = vi
    .fn()
    .mockResolvedValue({ id: 'cust-1', ownerUserId: 'sales-1' });
  const customers = {
    findById: findCustomerById,
  } as unknown as CustomerRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  const resolveAnchor = vi.fn().mockResolvedValue(null);

  const transition = vi
    .fn()
    .mockResolvedValue({ id: 'opp-1', status: 'RFQ_ISSUED' });
  const workflow = { transition } as unknown as WorkflowTransitionService;

  /*
   * 🔴 THE WORKING CALENDAR — owner decision 200, message 73 row 13. A sweep resolves whose
   * working days it is counting on before it computes a deadline.
   *
   * ⚠️ THE STUB ANSWERS THE WEEK THESE TESTS WERE WRITTEN AGAINST (Friday+Saturday, no holidays),
   * which is why every figure in this file still holds: what changed is that the week is now a
   * question the product asks rather than a constant it assumed.
   */
  /*
   * MODULE 5, OWNER DECISION 211 ANSWER 5. The durations row a request with no figure of its own
   * starts on. Seven and not nine ON PURPOSE: the schema default this replaces was nine, so a
   * double answering nine could not tell «read from the row» from «the old default came back».
   */
  const findActiveSlaPolicy = vi
    .fn()
    .mockResolvedValue({ durationValue: 7, durationUnit: 'BUSINESS_DAYS' });
  const slaPolicies = { findActiveFor: findActiveSlaPolicy };

  const calendars = {
    forOffice: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    }),
    forCounterparty: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    }),
  };

  return {
    resolveAnchor,

    service: new RfqService(
      rfqs,
      opportunities,
      programs,
      customers,
      audit,
      workflow,
      // Module 0 item (h). Resolves GENERAL for every line, so these tests stay about the RFQ: the
      // actors carry no role scope, which reads as unrestricted whatever the category.
      {
        findCategory: vi.fn().mockResolvedValue('GENERAL'),
        // Art. 15/d decides its exemptions against the STANDARD line's own code. NULL here, so
        // `availableExemptions` offers only the two that are ungated by line -- which keeps
        // every test in this file about the RFQ rather than about the article.
        findStandardCode: vi.fn().mockResolvedValue(null),
      } as unknown as InsuranceLineRepository,
      // DOOR FOUR. Resolves NO anchor, which is the NON-WIDENING value: every test in this file
      // keeps the behaviour it had, and a test that wants an anchored read says so by overriding
      // this. The real refusal is proven over HTTP in `rfq-oversight-read.e2e-spec.ts`, because a
      // mock cannot refuse you — the lesson from the five screening routes whose precondition only
      // an api e2e could see.
      {
        resolve: resolveAnchor,
      } as unknown as CustomerFileAnchorService,
      licensedOffice(),
      /*
       * ART. 15/d. Records NOTHING and refuses nothing, which is the NON-WIDENING value for a
       * file whose tests are about the RFQ: every request here reaches the shortlist it asked
       * for, exactly as before this service existed. The article's own behaviour is proven over
       * HTTP in `article-15-d.e2e-spec.ts`, because a mock cannot refuse you -- the recorded
       * lesson from the five screening routes whose precondition only an api e2e could see.
       */
      {
        evaluate: vi.fn().mockResolvedValue({ kind: 'nothing' }),
        apply: vi.fn().mockResolvedValue(null),
        // `get` reads these onto the record. NULL / empty is the state of 84.3% of requests --
        // the ones that reached three insurers and rest on nothing.
        findExemptionForRfq: vi.fn().mockResolvedValue(null),
        findAlertsForRfq: vi.fn().mockResolvedValue([]),
      } as unknown as Article15DService,
      /* No codes granted. These actors are not making declarations, and a stub that granted
       * everything would hide the one refusal that matters. */
      {
        getCodesForRoles: vi.fn().mockResolvedValue(new Set<string>()),
      } as unknown as PermissionsService,
      /*
       * 🔴 OWNER DECISION 124 — the branch stamp.
       *
       * ⚠️ RETURNS `null`, WHICH IS THE PRODUCT'S REAL STATE: measured on dev, 0 of 41 employees
       * carry a branch. So this double is not a convenience — it is what `BranchStampService`
       * actually answers today for every actor, and `branch-stamp.spec.ts` is where the stamped
       * case is asserted.
       */
      {
        forActor: () => Promise.resolve(null),
      } as unknown as BranchStampService,
      calendars as unknown as WorkingCalendarService,
      slaPolicies as unknown as SlaPolicyRepository,
      {
        displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
      } as unknown as UserRepository,
      // Module 18 item 7 — NULL: no opportunity in this file is the renewal of a policy, so
      // art. 15/d is asked exactly what it was asked before.
      {
        forOpportunity: vi.fn().mockResolvedValue(null),
      } as unknown as RenewalChainReader,
    ),
    mocks: {
      /* Module 5, owner decision 211 answer 5: the office's general quote-response row. */
      findActiveSlaPolicy,
      agreementTermsFor,
      currentFormTemplateIds,
      currentGeneralFormIds,
      activeDisclosureConsents,
      createRfq,
      findRfqById,
      findRfqsByOpportunityId,
      findRfqsByCustomerId,
      findManyForActor,
      countForActor,
      findRfqByOpportunityAndLine,
      createInsurerSubmission,
      findInsurerSubmissionById,
      findExistingShortlistInsurerIds,
      stampFollowUpAlert,
      findOpenSubmissionsForFollowUp,
      findCurrentQuotationKeys,
      findSelectableInsurers,
      classifyInsurersByIds,
      createCommunication,
      findCommunicationsByRfqId,
      findOpportunityById,
      findProgramById,
      findCustomerById,
      record,
      transition,
      /* Row 13's insurer-week proof reaches in here: one RFQ, several companies, a week each. */
      calendars,
    },
  };
}

const CREATE_DTO = {
  opportunityId: 'opp-1',
  insuranceLine: 'Property All Risks',
  insurerIds: ['ins-1', 'ins-2'],
};

describe('RfqService', () => {
  describe('createRfq', () => {
    it('creates a SENT submission per shortlisted insurer, audits CREATE first, and moves the Opportunity to RFQ_ISSUED', async () => {
      const { service, mocks } = makeDeps();
      const order: string[] = [];
      mocks.record.mockImplementation(() => {
        order.push('audit');
        return Promise.resolve(undefined);
      });
      mocks.createInsurerSubmission.mockImplementation(() => {
        order.push('submission');
        return Promise.resolve({ id: 'sub-x' });
      });

      await service.createRfq(CREATE_DTO, placement());

      expect(mocks.createRfq).toHaveBeenCalledWith(
        expect.objectContaining({
          opportunityId: 'opp-1',
          insuranceLine: 'Property All Risks',
          issuedByUserId: 'plc-1',
        }),
      );
      expect(mocks.createInsurerSubmission).toHaveBeenCalledTimes(2);
      expect(order).toEqual(['audit', 'submission', 'submission']);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'Opportunity',
          toStatus: 'RFQ_ISSUED',
          actorUserId: 'plc-1',
        }),
      );
    });

    /*
     * 🔴 MODULE 5, OWNER DECISION 211 ANSWER 5 — THE NINE LEFT THE SCHEMA.
     *
     * «يبقى ٩، ويخرج من الكود إلى جدول المُدد، ولا يُسمّى قانونياً.» The follow-up period a new
     * request starts on is the office's row in the durations table. The double answers SEVEN, on
     * purpose: the default this replaces was nine, so a nine here could not tell «read from the
     * row» from «the old default came back».
     */
    /*
     * 🔴 MODULE 6 ITEM 4 (owner decision 211) — each company's OWN response time replaces the
     * office's general figure FOR THAT COMPANY.
     */
    describe("each company's line starts on its own response time", () => {
      it('three companies, three numbers: two from their agreements, one falling to the request', async () => {
        const { service, mocks } = makeDeps();
        mocks.agreementTermsFor.mockResolvedValue(
          new Map([
            [
              'ins-1',
              { quoteResponseDays: 3, suspended: false, suspensionNote: null },
            ],
            [
              'ins-2',
              { quoteResponseDays: 14, suspended: true, suspensionNote: 'x' },
            ],
            // ins-3's agreement names no response time.
            [
              'ins-3',
              {
                quoteResponseDays: null,
                suspended: false,
                suspensionNote: null,
              },
            ],
          ]),
        );
        await service.createRfq(
          { ...CREATE_DTO, insurerIds: ['ins-1', 'ins-2', 'ins-3'] },
          placement(),
        );
        const byInsurer = Object.fromEntries(
          mocks.createInsurerSubmission.mock.calls.map((call) => [
            call[1] as string,
            (call[2] as { followUpThresholdDays: number })
              .followUpThresholdDays,
          ]),
        );
        expect(byInsurer).toEqual({ 'ins-1': 3, 'ins-2': 14, 'ins-3': 9 });
      });

      it('⛔ a SUSPENDED agreement does not stop the company being put on the request (decision 217: it warns)', async () => {
        const { service, mocks } = makeDeps();
        mocks.agreementTermsFor.mockResolvedValue(
          new Map([
            [
              'ins-1',
              { quoteResponseDays: 5, suspended: true, suspensionNote: 'x' },
            ],
          ]),
        );
        await service.createRfq(CREATE_DTO, placement());
        expect(mocks.createInsurerSubmission).toHaveBeenCalled();
      });

      it('pins the form version the company has for this line, at the moment it is put on the request', async () => {
        const { service, mocks } = makeDeps();
        mocks.currentFormTemplateIds.mockResolvedValue(
          new Map([['ins-1', 'template-v2']]),
        );
        await service.createRfq(CREATE_DTO, placement());
        expect(mocks.createInsurerSubmission).toHaveBeenCalledWith(
          expect.anything(),
          'ins-1',
          expect.objectContaining({ formTemplateId: 'template-v2' }),
        );
      });

      it('begins on the general form only where the office has none of its own for the company', async () => {
        const { service, mocks } = makeDeps();
        mocks.currentGeneralFormIds.mockResolvedValue(
          new Map([['ins-1', 'general-v3']]),
        );
        await service.createRfq(CREATE_DTO, placement());
        expect(mocks.createInsurerSubmission).toHaveBeenCalledWith(
          expect.anything(),
          'ins-1',
          expect.objectContaining({
            formTemplateId: null,
            generalFormTemplateId: 'general-v3',
          }),
        );
        mocks.currentGeneralFormIds.mockClear();
        mocks.currentFormTemplateIds.mockResolvedValue(
          new Map(CREATE_DTO.insurerIds.map((id) => [id, 'office-v1'])),
        );
        await service.createRfq(CREATE_DTO, placement());
        expect(mocks.currentGeneralFormIds.mock.calls[0][0]).toEqual([]);
      });
    });

    describe('the follow-up period comes from the durations table, never from a number here', () => {
      it("starts a request that names no figure on the office's row in force", async () => {
        const { service, mocks } = makeDeps();
        await service.createRfq(CREATE_DTO, placement());
        expect(mocks.findActiveSlaPolicy).toHaveBeenCalledWith(
          'rfq_quote_response',
          null,
        );
        expect(mocks.createRfq).toHaveBeenCalledWith(
          expect.objectContaining({ followUpThresholdDays: 7 }),
        );
      });

      it('a figure the request names wins, and the table is not even read', async () => {
        const { service, mocks } = makeDeps();
        await service.createRfq(
          { ...CREATE_DTO, followUpThresholdDays: 4 },
          placement(),
        );
        expect(mocks.createRfq).toHaveBeenCalledWith(
          expect.objectContaining({ followUpThresholdDays: 4 }),
        );
        expect(mocks.findActiveSlaPolicy).not.toHaveBeenCalled();
      });

      it('⛔ REFUSES BY CODE when the office holds no row — and writes no request', async () => {
        const { service, mocks } = makeDeps();
        mocks.findActiveSlaPolicy.mockResolvedValue(null);
        await expect(
          service.createRfq(CREATE_DTO, placement()),
        ).rejects.toMatchObject({
          response: { code: 'SLA_POLICY_NOT_IN_FORCE' },
        });
        expect(mocks.createRfq).not.toHaveBeenCalled();
      });

      it('⛔ and refuses a row that is not in WORKING DAYS rather than read its number as days', async () => {
        const { service, mocks } = makeDeps();
        mocks.findActiveSlaPolicy.mockResolvedValue({
          durationValue: 2,
          durationUnit: 'MONTHS',
        });
        await expect(
          service.createRfq(CREATE_DTO, placement()),
        ).rejects.toMatchObject({
          response: { code: 'SLA_POLICY_NOT_IN_FORCE' },
        });
        expect(mocks.createRfq).not.toHaveBeenCalled();
      });

      it('the service source carries no literal nine for it (comments stripped)', () => {
        const source = readFileSync(join(__dirname, 'rfq.service.ts'), 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '');
        // The scan is on the real file: the resolver is declared in what is left.
        expect(source).toContain('followUpThresholdFor');
        expect(source).not.toMatch(/followUpThresholdDays\s*(\?\?|\|\|)\s*\d/);
        expect(source).not.toMatch(/followUpThresholdDays:\s*\d/);
      });
    });

    it('does not transition an Opportunity already in RFQ_ISSUED', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'RFQ_ISSUED',
        insuranceProgramId: 'prog-1',
      });
      await service.createRfq(
        { ...CREATE_DTO, insuranceLine: 'Business Interruption' },
        placement(),
      );
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('rejects an insuranceLine that is not on the designed programme', async () => {
      const { service, mocks } = makeDeps();
      await expect(
        service.createRfq(
          { ...CREATE_DTO, insuranceLine: 'Propery All Risks' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.createRfq).not.toHaveBeenCalled();
    });

    it('does not fail the RFQ when the Opportunity transition throws (already committed)', async () => {
      const { service, mocks } = makeDeps();
      mocks.transition.mockRejectedValueOnce(
        new ConflictException('status changed concurrently'),
      );
      const rfq = await service.createRfq(CREATE_DTO, placement());
      expect(rfq.id).toBe('rfq-1');
    });

    it('rejects an unknown insurer with a 422', async () => {
      const { service, mocks } = makeDeps();
      mocks.classifyInsurersByIds.mockResolvedValue({
        activeIds: ['ins-1'],
        inactiveIds: [],
        unknownIds: ['ins-2'],
      });
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.createRfq).not.toHaveBeenCalled();
    });

    it('rejects a DEACTIVATED insurer with a 422 that says so, not "does not exist"', async () => {
      // The reason the repository method changed shape. An unknown id is a client
      // bug; a deactivated insurer is a decision the office made and can undo, and
      // reporting the second as the first sends someone hunting a bug that is not
      // there. Asserted on the MESSAGE, because the status code is the same.
      const { service, mocks } = makeDeps();
      mocks.classifyInsurersByIds.mockResolvedValue({
        activeIds: ['ins-1'],
        inactiveIds: ['ins-2'],
        unknownIds: [],
      });
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        /deactivated insurer \(ins-2\)/,
      );
      expect(mocks.createRfq).not.toHaveBeenCalled();
    });

    it('rejects an Opportunity that is past the RFQ stage', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue({
        id: 'opp-1',
        customerId: 'cust-1',
        status: 'PLACEMENT',
      });
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('409s a duplicate (opportunity, line) via the pre-check', async () => {
      const { service, mocks } = makeDeps();
      mocks.findRfqByOpportunityAndLine.mockResolvedValue({ id: 'rfq-0' });
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        ConflictException,
      );
      expect(mocks.createRfq).not.toHaveBeenCalled();
    });

    it('maps the @@unique violation from a concurrent create to a 409', async () => {
      const { service, mocks } = makeDeps();
      mocks.createRfq.mockRejectedValueOnce(p2002());
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        ConflictException,
      );
    });

    it('tolerates a duplicate insurer row (P2002) during the shortlist insert', async () => {
      const { service, mocks } = makeDeps();
      mocks.createInsurerSubmission
        .mockResolvedValueOnce({ id: 'sub-a' })
        .mockRejectedValueOnce(p2002());
      const rfq = await service.createRfq(CREATE_DTO, placement());
      expect(rfq.id).toBe('rfq-1');
    });

    it('404s a missing Opportunity', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpportunityById.mockResolvedValue(null);
      await expect(service.createRfq(CREATE_DTO, placement())).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('addInsurers', () => {
    it('adds only insurers not already on the shortlist and audits the added ids', async () => {
      const { service, mocks } = makeDeps();
      mocks.findExistingShortlistInsurerIds.mockResolvedValue(['ins-1']);
      await service.addInsurers(
        'rfq-1',
        { insurerIds: ['ins-1', 'ins-2'] },
        placement(),
      );
      expect(mocks.createInsurerSubmission).toHaveBeenCalledTimes(1);
      expect(mocks.createInsurerSubmission).toHaveBeenCalledWith(
        'rfq-1',
        'ins-2',
        expect.objectContaining({ formTemplateId: null }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'RFQ',
          afterValue: { addedShortlistInsurerIds: ['ins-2'] },
        }),
      );
    });

    it('does not write an audit row when every id was already on the shortlist', async () => {
      const { service, mocks } = makeDeps();
      mocks.findExistingShortlistInsurerIds.mockResolvedValue([
        'ins-1',
        'ins-2',
      ]);
      await service.addInsurers(
        'rfq-1',
        { insurerIds: ['ins-1', 'ins-2'] },
        placement(),
      );
      expect(mocks.createInsurerSubmission).not.toHaveBeenCalled();
      expect(mocks.record).not.toHaveBeenCalled();
    });
  });

  describe('markInsurerSent — owner decision 167/11', () => {
    /*
     * 🔴 OWNER DECISION 218 RULING 3 — «شركةٌ لم يوافق العميلُ عليها لا تستلمُ بياناتِه».
     */
    describe('the consent hold and the transfer row — module 6 items 2 and 3', () => {
      it('REFUSES the send, by name, when the customer has not agreed to THIS company — and moves nothing', async () => {
        const { service, mocks } = makeDeps();
        mocks.activeDisclosureConsents.mockResolvedValue(new Map());
        await expect(
          service.markInsurerSent('sub-1', placement()),
        ).rejects.toMatchObject({
          response: { code: 'RFQ_SEND_HELD_NO_CONSENT' },
        });
        expect(mocks.transition).not.toHaveBeenCalled();
        expect(mocks.record).not.toHaveBeenCalled();
      });

      it('asks for the consent of THIS customer and THIS company, by id — never «any sharing consent»', async () => {
        const { service, mocks } = makeDeps();
        await service.markInsurerSent('sub-1', placement());
        expect(mocks.activeDisclosureConsents).toHaveBeenCalledWith('cust-1', [
          'ins-1',
        ]);
      });

      it('agreement for ONE company never covers another: of three, only the one agreed to is sent', async () => {
        const { service, mocks } = makeDeps();
        // The customer agreed to company B and to nobody else.
        mocks.activeDisclosureConsents.mockImplementation(
          (_customer: string, insurerIds: string[]) =>
            Promise.resolve(
              new Map(
                insurerIds
                  .filter((id) => id === 'ins-B')
                  .map((id) => [
                    id,
                    {
                      id: 'consent-B',
                      channel: 'PHONE',
                      consentTextVersion: 'v3',
                      grantedAt: new Date(),
                    },
                  ]),
              ),
            ),
        );
        const line = (insurerId: string) => ({
          id: `sub-${insurerId}`,
          rfqId: 'rfq-1',
          insurerId,
          status: 'READY_TO_SEND',
          insurer: { id: insurerId, name: insurerId, nameAr: null },
          rfq: {
            id: 'rfq-1',
            opportunityId: 'opp-1',
            opportunity: { id: 'opp-1', customerId: 'cust-1' },
          },
        });
        const outcome: Record<string, string> = {};
        for (const insurerId of ['ins-A', 'ins-B', 'ins-C']) {
          mocks.findInsurerSubmissionById.mockResolvedValue(line(insurerId));
          try {
            await service.markInsurerSent(`sub-${insurerId}`, placement());
            outcome[insurerId] = 'sent';
          } catch (err) {
            outcome[insurerId] = (
              err as { response: { code: string } }
            ).response.code;
          }
        }
        expect(outcome).toEqual({
          'ins-A': 'RFQ_SEND_HELD_NO_CONSENT',
          'ins-B': 'sent',
          'ins-C': 'RFQ_SEND_HELD_NO_CONSENT',
        });
        expect(mocks.transition).toHaveBeenCalledTimes(1);
      });

      it('writes the transfer row INSIDE the transition — recipient, purpose, consent, categories, who, when', async () => {
        const { service, mocks } = makeDeps();
        await service.markInsurerSent('sub-1', placement());
        const call = mocks.transition.mock.calls[0]?.[0] as {
          data: { sentAt: Date; sendChannel: string };
          inTransaction: (tx: unknown) => Promise<void>;
        };
        const create = vi.fn().mockResolvedValue({});
        await call.inTransaction({ dataTransferRecord: { create } });
        const row = (
          create.mock.calls[0]?.[0] as { data: Record<string, unknown> }
        ).data;
        expect(row).toMatchObject({
          rfqInsurerId: 'sub-1',
          insurerId: 'ins-1',
          customerId: 'cust-1',
          purpose: 'SHARING_WITH_INSURER',
          consentRecordId: 'consent-ins-1',
          channel: 'DOWNLOADED_BY_EMPLOYEE',
          sentByUserId: placement().id,
        });
        expect(row.dataCategories).toEqual([
          'IDENTITY',
          'CONTACT',
          'INSURANCE_REQUIREMENT',
          'RISK_DESCRIPTION',
        ]);
        // ONE instant: the row's «when» is the line's own send time, not a second clock.
        expect(row.sentAt).toBe(call.data.sentAt);
        expect(call.data.sendChannel).toBe('DOWNLOADED_BY_EMPLOYEE');
      });
    });

    it('moves ONE company to SENT and stamps the send time in the SAME write', async () => {
      const { service, mocks } = makeDeps();
      await service.markInsurerSent('sub-1', placement());

      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'RFQInsurer',
          entityId: 'sub-1',
          toStatus: 'SENT',
        }),
      );
      /*
       * ⛔ ONE WRITE, NOT TWO. Two would leave a window in which the row reads SENT with no send
       * time — and the follow-up sweep selects on STATUS, so it would pick that row up and have
       * no clock to run. Asserted on the engine's `data` passthrough, which is the mechanism that
       * makes the pair atomic.
       */
      const call = mocks.transition.mock.calls[0]?.[0] as {
        data?: { sentAt?: unknown };
      };
      expect(call.data?.sentAt).toBeInstanceOf(Date);
    });

    it('audits the act, and records THAT a send time was stamped rather than the time', async () => {
      const { service, mocks } = makeDeps();
      await service.markInsurerSent('sub-1', placement());
      // The shape this file already uses for an audit assertion — a typed read of the call
      // argument rather than a nested `objectContaining`, which lints as an unsafe `any`.
      const auditArg = mocks.record.mock.calls[0]?.[0] as {
        action: string;
        entityType: string;
        entityId: string;
        afterValue: { status: string; sentAtRecorded: boolean };
      };
      expect(auditArg.action).toBe('UPDATE');
      expect(auditArg.entityType).toBe('RFQInsurer');
      expect(auditArg.entityId).toBe('sub-1');
      expect(auditArg.afterValue.status).toBe('SENT');
      // ⛔ THAT a send time was stamped, never the time itself. The instant is on the row, which
      // is where a reader and a report both read it; an audit row that carried it too would be a
      // second copy of a figure the follow-up clock measures from.
      expect(auditArg.afterValue.sentAtRecorded).toBe(true);
    });

    it('404s a submission that does not exist', async () => {
      const { service, mocks } = makeDeps();
      mocks.findInsurerSubmissionById.mockResolvedValue(null);
      await expect(
        service.markInsurerSent('nope', placement()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mocks.transition).not.toHaveBeenCalled();
    });
  });

  describe('transitionInsurer', () => {
    it('stamps respondedAt for QUOTED and drives the workflow engine', async () => {
      const { service, mocks } = makeDeps();
      await service.transitionInsurer(
        'sub-1',
        { toStatus: 'QUOTED' },
        placement(),
      );
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'RFQInsurer',
          entityId: 'sub-1',
          toStatus: 'QUOTED',
        }),
      );
      const call = mocks.transition.mock.calls[0]?.[0] as {
        data?: { respondedAt?: unknown };
      };
      expect(call.data?.respondedAt).toBeInstanceOf(Date);
    });

    it('does not stamp respondedAt for VIEWED', async () => {
      const { service, mocks } = makeDeps();
      await service.transitionInsurer(
        'sub-1',
        { toStatus: 'VIEWED' },
        placement(),
      );
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ toStatus: 'VIEWED', data: undefined }),
      );
    });

    it('surfaces an illegal move rejected by the engine', async () => {
      const { service, mocks } = makeDeps();
      mocks.transition.mockRejectedValueOnce(
        new UnprocessableEntityException('cannot transition'),
      );
      await expect(
        service.transitionInsurer('sub-1', { toStatus: 'QUOTED' }, placement()),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('404s a submission on a customer the caller cannot see', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.transitionInsurer(
          'sub-1',
          { toStatus: 'QUOTED' },
          placement({ id: 'sales-1', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('list', () => {
    it('refuses BOTH filters at once — two questions, and answering one silently is worse', async () => {
      const { service } = makeDeps();
      await expect(
        service.list(
          { opportunityId: 'opp-1', customerId: 'cust-1' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    /*
     * 🔴 OWNER DECISION 150 RULING 1 — "neither" USED TO BE A 422 AND IS THE BOOK NOW.
     *
     * ⚠️ `placement()` holds `customer-file.all-owners.read`, so the owner filter is `null` —
     * and that is asserted rather than left implicit, because it is the whole scoping rule.
     */
    it('lists the whole book for a caller who may reach any customer file', async () => {
      const { service, mocks } = makeDeps();
      const page = await service.list({}, placement());
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: null }),
        expect.anything(),
      );
      expect(page.items).toHaveLength(1);
      expect(page.total).toBe(1);
    });

    /* THE OTHER DIRECTION, and it is the half that matters: a caller WITHOUT that code is
     * pinned to their own customers, IN THE QUERY. Without this, a filter that silently passed
     * `null` for everyone would pass the test above. */
    it('pins a caller without it to the customers they own', async () => {
      const { service, mocks } = makeDeps();
      await service.list({}, sales());
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: sales().id }),
        expect.anything(),
      );
    });

    it('lists by opportunity after a visibility check', async () => {
      const { service, mocks } = makeDeps();
      await service.list({ opportunityId: 'opp-1' }, placement());
      expect(mocks.findRfqsByOpportunityId).toHaveBeenCalledWith('opp-1');
    });

    /* AND THE CUSTOMER TRAVELS WITH THE ROW while the raw join does NOT — the shape message 45
     * §2 measured, where a join spread onto the wire printed an empty cell. */
    it('lifts the customer onto the row and leaves the join behind', async () => {
      const { service } = makeDeps();
      const page = await service.list({ opportunityId: 'opp-1' }, placement());
      expect(page.items[0].customer).toEqual({
        id: 'cust-1',
        legalName: 'Acme Trading',
      });
      expect(page.items[0]).not.toHaveProperty('opportunity');
    });
  });

  describe('runFollowUpScan', () => {
    const OLD_SENT = new Date('2020-01-06T09:00:00Z');

    function dueRow(overrides?: Record<string, unknown>) {
      return {
        id: 'sub-1',
        rfqId: 'rfq-1',
        insurerId: 'ins-1',
        status: 'SENT',
        sentAt: OLD_SENT,
        followUpAlertSentAt: null,
        rfq: { id: 'rfq-1', followUpThresholdDays: 9 },
        ...overrides,
      };
    }

    /*
     * 🔴 OWNER DECISION 167/11 — A CANDIDATE WITH NO SEND TIME HAS NO CLOCK TO RUN.
     *
     * `findOpenSubmissionsForFollowUp` selects SENT/VIEWED, so a READY_TO_SEND row cannot reach
     * the sweep today and `notSentYet` is expected to be zero forever. This test constructs the
     * state anyway, and that is deliberate: `sentAt` is nullable now, and the figure exists so
     * that a future widening of that selection SHOWS rather than silently alerting on quote
     * requests that never left the office.
     *
     * ⚠️ So this is the non-vacuity proof for a counter whose honest value is always 0 — without
     * it, `notSentYet: 0` in the six shapes below would be satisfied by a branch that cannot run.
     */
    it('counts a candidate with NO send time and runs no clock on it', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ sentAt: null }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result.notSentYet).toBe(1);
      expect(result.due).toBe(0);
      expect(result.alerted).toBe(0);
      // ⛔ Nothing was stamped and nothing was moved. A sweep that alerted here would be telling
      // an officer an insurer had gone silent on a request nobody had sent them.
      expect(mocks.stampFollowUpAlert).not.toHaveBeenCalled();
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('stamps + audits + auto-advances an over-threshold open submission', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([dueRow()]);
      mocks.transition.mockResolvedValue({
        id: 'sub-1',
        status: 'NO_RESPONSE',
      });

      const result = await service.runFollowUpScan('system-1');

      expect(result).toEqual({
        candidates: 1,
        due: 1,
        alerted: 1,
        autoNoResponse: 1,
        transitionSkipped: 0,
        skippedQuoted: 0,
        notSentYet: 0,
        failed: 0,
      });
      expect(mocks.stampFollowUpAlert).toHaveBeenCalledWith(
        'sub-1',
        expect.any(Date),
      );
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'RFQInsurer',
          entityId: 'sub-1',
          toStatus: 'NO_RESPONSE',
          actorUserId: 'system-1',
        }),
      );
      // respondedAt is NOT stamped by an auto-NO_RESPONSE move.
      const call = mocks.transition.mock.calls[0]?.[0] as {
        data?: unknown;
      };
      expect(call.data).toBeUndefined();
      const auditArg = mocks.record.mock.calls[0]?.[0] as {
        action: string;
        entityType: string;
        entityId: string;
        afterValue: { followUpAlert: boolean };
      };
      expect(auditArg.action).toBe('UPDATE');
      expect(auditArg.entityType).toBe('RFQInsurer');
      expect(auditArg.entityId).toBe('sub-1');
      expect(auditArg.afterValue.followUpAlert).toBe(true);
    });

    /*
     * ======================================================================================
     * ROW 13's SECOND PROOF - OWNER DECISION 200 RULING 2
     * ======================================================================================
     *
     * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب»*, and
     * her own gloss on the awkward half: *«ايمتى بترد حتى ولو هما مختلقين بس بنحسب ع كل منظمة
     * ايمتى بتعطل»*.
     *
     * 🔴 THIS IS THE CASE THAT CANNOT BE FAKED BY A BETTER CONSTANT. One quote request goes to
     * several companies on the same day with the same grace window, and they do not run out on
     * the same date - so no single week, however correct, answers this sweep. Before row 13 both
     * rows below were measured on a hard-coded Friday+Saturday and both would have been chased.
     *
     * The arithmetic, written out because a wrong one here would pass as a product defect:
     *   sent Sunday 3 January 2027, 09:00, three working days each.
     *   - `ins-friday` rests Friday+Saturday -> Mon 4, Tue 5, Wed 6. Its window ran out Wed 6.
     *   - `ins-sunday` rests Sunday+Monday   -> Tue 5, Wed 6, Thu 7. Its window runs to Thu 7.
     *   now = Wednesday 6 January, 12:00. One is silent; the other still has a day.
     *
     * ⛔ And the one NOT chased is the point: a sweep that alerted on both would be telling an
     * officer a company had gone quiet during a window it is still inside.
     */
    it('counts every reply window on the COMPANY own week - decision 200 ruling 2', async () => {
      const { service, mocks } = makeDeps();
      const SENT = new Date('2027-01-03T09:00:00Z');

      mocks.calendars.forCounterparty.mockImplementation(
        (insurerId: string | null) =>
          Promise.resolve({
            // Sunday+Monday for the one company that rests then; Friday+Saturday for the other.
            restDays: insurerId === 'ins-sunday' ? [0, 1] : [5, 6],
            officialHolidays: new Set<string>(),
            officeHolidays: [],
          }),
      );
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        // ⚠️ THE THRESHOLD IS SAID HERE rather than taken from `dueRow`, whose default is nine —
        // the first version of this test inherited that and both rows read «not due», which is a
        // true figure about a window that had not run out and proves nothing about the week.
        dueRow({
          id: 'sub-friday',
          insurerId: 'ins-friday',
          sentAt: SENT,
          rfq: { id: 'rfq-1', followUpThresholdDays: 3 },
        }),
        dueRow({
          id: 'sub-sunday',
          insurerId: 'ins-sunday',
          sentAt: SENT,
          rfq: { id: 'rfq-1', followUpThresholdDays: 3 },
        }),
      ]);
      mocks.transition.mockResolvedValue({
        id: 'sub-friday',
        status: 'NO_RESPONSE',
      });

      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date('2027-01-06T12:00:00Z'));
        const result = await service.runFollowUpScan('system-1');

        expect(result.candidates).toBe(2);
        expect(result.due).toBe(1);
        expect(result.alerted).toBe(1);
      } finally {
        vi.useRealTimers();
      }

      // AND IT IS THE RIGHT ONE OF THE TWO. A `due: 1` alone is satisfied by chasing the company
      // that still has a day and leaving the silent one alone, which is the same figure and the
      // opposite product.
      expect(mocks.stampFollowUpAlert).toHaveBeenCalledTimes(1);
      expect(mocks.stampFollowUpAlert).toHaveBeenCalledWith(
        'sub-friday',
        expect.any(Date),
      );
      expect(mocks.transition).toHaveBeenCalledTimes(1);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ entityId: 'sub-friday' }),
      );

      // ⚠️ AND THE WEEK WAS ASKED PER COMPANY rather than once for the sweep - which is the half a
      // passing pair of figures would not notice if the resolve moved out of the loop.
      expect(mocks.calendars.forCounterparty).toHaveBeenCalledTimes(2);
      expect(mocks.calendars.forCounterparty).toHaveBeenCalledWith(
        'ins-friday',
        expect.any(Date),
      );
      expect(mocks.calendars.forCounterparty).toHaveBeenCalledWith(
        'ins-sunday',
        expect.any(Date),
      );
    });

    it('auto-advances a VIEWED submission too', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ status: 'VIEWED' }),
      ]);
      const result = await service.runFollowUpScan('system-1');
      expect(result.autoNoResponse).toBe(1);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ toStatus: 'NO_RESPONSE' }),
      );
    });

    it('counts a concurrent insurer response as transitionSkipped, not failed', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ id: 'sub-1' }),
        dueRow({ id: 'sub-2' }),
      ]);
      mocks.transition
        .mockRejectedValueOnce(new ConflictException('status changed'))
        .mockResolvedValueOnce({ id: 'sub-2', status: 'NO_RESPONSE' });

      const result = await service.runFollowUpScan('system-1');

      expect(result).toEqual({
        candidates: 2,
        due: 2,
        alerted: 2,
        autoNoResponse: 1,
        transitionSkipped: 1,
        skippedQuoted: 0,
        notSentYet: 0,
        failed: 0,
      });
    });

    it('treats an illegal-move 422 from a terminal state as transitionSkipped', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([dueRow()]);
      mocks.transition.mockRejectedValue(
        new UnprocessableEntityException('cannot transition from QUOTED'),
      );
      const result = await service.runFollowUpScan('system-1');
      expect(result.transitionSkipped).toBe(1);
      expect(result.failed).toBe(0);
    });

    it('still auto-advances when another sweep stamped the alert first (count 0)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([dueRow()]);
      mocks.stampFollowUpAlert.mockResolvedValue(0);
      const result = await service.runFollowUpScan('system-1');
      expect(result).toEqual({
        candidates: 1,
        due: 1,
        alerted: 0,
        autoNoResponse: 1,
        transitionSkipped: 0,
        skippedQuoted: 0,
        notSentYet: 0,
        failed: 0,
      });
      expect(mocks.record).not.toHaveBeenCalled();
    });

    it('skips a submission that has not yet cleared its threshold', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ sentAt: new Date() }),
      ]);
      const result = await service.runFollowUpScan('system-1');
      expect(result).toEqual({
        candidates: 1,
        due: 0,
        alerted: 0,
        autoNoResponse: 0,
        transitionSkipped: 0,
        skippedQuoted: 0,
        notSentYet: 0,
        failed: 0,
      });
      expect(mocks.stampFollowUpAlert).not.toHaveBeenCalled();
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('isolates a row that throws unexpectedly and keeps going', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ id: 'sub-1' }),
        dueRow({ id: 'sub-2' }),
      ]);
      mocks.stampFollowUpAlert
        .mockRejectedValueOnce(new Error('db blip'))
        .mockResolvedValueOnce(1);
      const result = await service.runFollowUpScan('system-1');
      expect(result).toEqual({
        candidates: 2,
        due: 2,
        alerted: 1,
        autoNoResponse: 1,
        transitionSkipped: 0,
        skippedQuoted: 0,
        notSentYet: 0,
        failed: 1,
      });
    });

    it('drops a submission whose insurer already has a current Quotation — not due, counted skippedQuoted', async () => {
      const { service, mocks } = makeDeps();
      mocks.findOpenSubmissionsForFollowUp.mockResolvedValue([
        dueRow({ id: 'sub-1', rfqId: 'rfq-1', insurerId: 'ins-1' }),
        dueRow({ id: 'sub-2', rfqId: 'rfq-1', insurerId: 'ins-2' }),
      ]);
      // ins-1 quoted (best-effort RFQInsurer -> QUOTED failed, so still SENT);
      // ins-2 is genuinely silent.
      mocks.findCurrentQuotationKeys.mockResolvedValue([
        { rfqId: 'rfq-1', insurerId: 'ins-1' },
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(mocks.findCurrentQuotationKeys).toHaveBeenCalledWith(['rfq-1']);
      expect(result).toEqual({
        candidates: 2,
        due: 1,
        alerted: 1,
        autoNoResponse: 1,
        transitionSkipped: 0,
        skippedQuoted: 1,
        notSentYet: 0,
        failed: 0,
      });
      // Only the silent ins-2 submission was touched.
      expect(mocks.stampFollowUpAlert).toHaveBeenCalledTimes(1);
      expect(mocks.stampFollowUpAlert).toHaveBeenCalledWith(
        'sub-2',
        expect.any(Date),
      );
      expect(mocks.transition).toHaveBeenCalledTimes(1);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ entityId: 'sub-2', toStatus: 'NO_RESPONSE' }),
      );
    });
  });

  describe('logCommunication', () => {
    const COMM_DTO = {
      direction: 'INBOUND' as const,
      channel: 'EMAIL' as const,
      body: 'Please send 3 years of loss history for site 2.',
    };

    it('creates the row, backfills customerId, and audits metadata only (no body)', async () => {
      const { service, mocks } = makeDeps();

      await service.logCommunication('rfq-1', COMM_DTO, placement());

      expect(mocks.createCommunication).toHaveBeenCalledWith(
        expect.objectContaining({
          rfqId: 'rfq-1',
          customerId: 'cust-1',
          direction: 'INBOUND',
          channel: 'EMAIL',
          body: 'Please send 3 years of loss history for site 2.',
          loggedByUserId: 'plc-1',
        }),
      );
      const auditArg = mocks.record.mock.calls[0]?.[0] as {
        action: string;
        entityType: string;
        afterValue: Record<string, unknown>;
      };
      expect(auditArg.action).toBe('CREATE');
      expect(auditArg.entityType).toBe('RfqCommunication');
      expect(auditArg.afterValue).toMatchObject({
        rfqId: 'rfq-1',
        rfqInsurerId: null,
        direction: 'INBOUND',
        channel: 'EMAIL',
      });
      // Free text never enters the audit row — no `subject`, no `body`.
      expect(auditArg.afterValue).not.toHaveProperty('subject');
      expect(auditArg.afterValue).not.toHaveProperty('body');
      expect(JSON.stringify(auditArg.afterValue)).not.toContain('loss history');
    });

    it('accepts an OUTBOUND exchange', async () => {
      const { service, mocks } = makeDeps();
      await service.logCommunication(
        'rfq-1',
        { ...COMM_DTO, direction: 'OUTBOUND' },
        placement(),
      );
      expect(mocks.createCommunication).toHaveBeenCalledWith(
        expect.objectContaining({ direction: 'OUTBOUND' }),
      );
    });

    it('422s an rfqInsurerId that is not on this RFQ', async () => {
      const { service, mocks } = makeDeps();
      await expect(
        service.logCommunication(
          'rfq-1',
          { ...COMM_DTO, rfqInsurerId: 'sub-999' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.createCommunication).not.toHaveBeenCalled();
    });

    it('accepts an rfqInsurerId that IS on this RFQ', async () => {
      const { service, mocks } = makeDeps();
      await service.logCommunication(
        'rfq-1',
        { ...COMM_DTO, rfqInsurerId: 'sub-1' },
        placement(),
      );
      expect(mocks.createCommunication).toHaveBeenCalledWith(
        expect.objectContaining({ rfqInsurerId: 'sub-1' }),
      );
    });

    it('422s an offset-less datetime occurredAt', async () => {
      const { service, mocks } = makeDeps();
      await expect(
        service.logCommunication(
          'rfq-1',
          { ...COMM_DTO, occurredAt: '2026-01-15T09:30:00' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.createCommunication).not.toHaveBeenCalled();
    });

    it('422s a future occurredAt', async () => {
      const { service } = makeDeps();
      const future = new Date(Date.now() + 3 * 3600_000).toISOString();
      await expect(
        service.logCommunication(
          'rfq-1',
          { ...COMM_DTO, occurredAt: future },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('passes a valid backdated occurredAt through as sentAt', async () => {
      const { service, mocks } = makeDeps();
      await service.logCommunication(
        'rfq-1',
        { ...COMM_DTO, occurredAt: '2026-01-15T09:30:00.000Z' },
        placement(),
      );
      expect(mocks.createCommunication).toHaveBeenCalledWith(
        expect.objectContaining({
          sentAt: new Date('2026-01-15T09:30:00.000Z'),
        }),
      );
    });

    it('404s an RFQ on a customer the caller cannot see', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.logCommunication(
          'rfq-1',
          COMM_DTO,
          placement({ id: 'sales-1', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('listCommunications', () => {
    it('returns the RFQ correspondence after a visibility check', async () => {
      const { service, mocks } = makeDeps();
      mocks.findCommunicationsByRfqId.mockResolvedValue([{ id: 'comm-1' }]);
      const rows = await service.listCommunications('rfq-1', placement());
      expect(rows).toEqual([{ id: 'comm-1' }]);
      expect(mocks.findCommunicationsByRfqId).toHaveBeenCalledWith('rfq-1');
    });

    it('404s when the RFQ is not visible', async () => {
      const { service, mocks } = makeDeps();
      mocks.findRfqById.mockResolvedValue(null);
      await expect(
        service.listCommunications('rfq-1', placement()),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('get', () => {
    it("resolves opportunity.customerId off the parent Opportunity (Part D §5.1 touchpoint #4's consent-capture control needs it — RFQ itself has no direct customerId)", async () => {
      const { service } = makeDeps();
      const result = await service.get('rfq-1', placement());
      expect(result.opportunity.customerId).toBe('cust-1');
    });
  });
});
