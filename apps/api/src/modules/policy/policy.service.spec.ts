import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { DEFAULT_PAGE_SIZE } from '../../common/pagination';
import { PolicyService } from './policy.service';
import type { PolicyRepository } from '../../repositories/policy.repository';
import type { OpportunityRepository } from '../../repositories/opportunity.repository';
import type { RecommendationRepository } from '../../repositories/recommendation.repository';
import type { ClientDecisionRepository } from '../../repositories/client-decision.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import type { RegulatoryActionRepository } from '../../repositories/regulatory-action.repository';
import type { RegulatoryActRow } from '../compliance-risk/license-standing.config';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PlacePolicyDto } from './dto/place-policy.dto';
import type { RecordPolicyIssuanceDto } from './dto/record-policy-issuance.dto';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';
import type { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import type { UserRepository } from '../../repositories/user.repository';
import { instrumentLegalValues } from '../compliance-risk/legal-figures.double';
import type { PolicyContractService } from './policy-contract.service';
import { BranchStampService } from '../../common/branch-stamp.service';

function placement(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'plc-1',
    organizationId: 'org-1',
    email: 'plc@ibms.test',
    roles: ['PLACEMENT_TECHNICAL_OFFICER'],
    roleIds: [],
    sessionId: 'session-1',
    ...overrides,
  });
}

/** A Sales officer does not hold `policy.all-owners.read`, so visibility
 * is scoped to Customers they own — used to exercise the not-visible branch
 * (a Placement officer can reach the whole book). */
function sales(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sales-2',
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

const PLACE_DTO: PlacePolicyDto = {
  opportunityId: 'opp-1',
  inceptionDate: '2026-10-01',
};

const SINCE = new Date('2026-10-01T00:00:00Z');

const ISSUANCE_DTO = {
  policyNumber: 'POL-2026-001',
  expiryDate: '2027-10-01',
  issuedPremium: '119000.000',
  schedule: {
    limits: { buildings: '5000000' },
    sumsInsured: { total: '5000000' },
  },
  documents: [
    {
      category: 'POLICY',
      classification: 'CONFIDENTIAL',
      paperId: 'paper-1',
    },
  ],
} as unknown as RecordPolicyIssuanceDto;

interface Opts {
  policyStatus?: string;
  existingPolicy?: unknown;
  decision?: unknown; // undefined -> ACCEPT; null -> none
  /**
   * MESSAGE 60 §1 — what `findAcceptedCoverageForOpportunity` answers. `undefined` -> null, which
   * is the state the dev database is in on every row; an object -> that agreed coverage.
   */
  acceptedCoverage?: { limits: unknown } | null;
  scheduleOpen?: boolean;
  transitionRejects?: boolean;
  artifactsReject?: boolean;
  customerOwner?: string;
  // Module 0 item (c) INVERTED THIS DEFAULT, and the inversion is the point.
  //
  // It used to be: undefined -> no BrokerLicense configured -> NOT BLOCKED. That is what let every
  // other `place` test here run without thinking about the licence, and it is exactly the hole the
  // item closes — practising with no licence on record is a ground for administrative sanction
  // (CBJ Instructions No. 9 of 2026, art. 21/a/9).
  //
  // Now: undefined -> a VALID current term, so these tests still exercise what they are about;
  // `null` -> the office holds NO term, which the gate refuses; an object -> that term.
  brokerLicense?: {
    licenseNumber: string;
    expiresAt: Date;
    // Module 0 item (d) — the renewal-pending rule (the owner's decision, not art. 11). Needed
    // here because the gate's answer for an EXPIRED term now depends on whether a renewal
    // application was filed on time.
    renewalRequestedAt?: Date | null;
    // The term's own issue date. `foldActs` ignores an act that predates it — which is how a
    // re-licensed office is expressible at all — so a test about a recorded act has to set it.
    issuedAt?: Date | null;
    /*
     * 🔴 OWNER DECISION 128's conditions 2 and 3. Past the printed expiry a filing DATE
     * opens nothing on its own — «الإثبات يفتح، لا التاريخ» — so a test that expects an
     * expired office to PROCEED has to state the proof and the declaration too.
     *
     * ⚠️ OPTIONAL, so every fixture that predates the decision compiles unchanged and reads as
     * «no proof». That is the non-widening direction: absent must never mean permitted.
     */
    renewalProofDocumentId?: string | null;
    renewalReferenceNumber?: string | null;
    renewalDeclaration?: { id: string } | null;
  } | null;
  /**
   * Recorded `RegulatoryAction` rows, defaulting to NONE — the state every test here but two is
   * about.
   *
   * MODULE 0-ب, THE LICENCE: these replaced `BrokerLicense.status`. They are fed to the REAL
   * `LicenseGateService` rather than to a refusing double, so a test about "a recorded suspension
   * outranks a timely filing" runs the whole six-state derivation and asserts the shipped ordering.
   */
  regulatoryActs?: RegulatoryActRow[];
  // Insurer management — `false` exercises the deactivated-insurer refusal, `null`
  // an insurer that does not exist. Defaults to active.
  insurerActive?: boolean | null;
}

function makeDeps(opts: Opts = {}) {
  const state = {
    status: opts.policyStatus ?? 'PLACEMENT_CONFIRMED',
    policyNumber: null as string | null,
    issuedPremium: null as Prisma.Decimal | null,
    schedules: (opts.scheduleOpen
      ? [{ id: 'sch-0', effectiveFrom: SINCE, effectiveTo: null }]
      : []) as { id: string; effectiveFrom: Date; effectiveTo: Date | null }[],
  };

  const policyRow = () => ({
    id: 'pol-1',
    opportunityId: 'opp-1',
    customerId: 'cust-1',
    insurerId: 'ins-1',
    insurer: {
      id: 'ins-1',
      financialStrengthRating: null,
      insurerMaster: { legalName: 'Insurer 1', legalNameAr: null },
    },
    policyNumber: state.policyNumber,
    insuranceLine: 'Property All Risks',
    status: state.status,
    inceptionDate: new Date('2026-10-01T00:00:00Z'),
    expiryDate: null,
    requestedPremium: new Prisma.Decimal('120000'),
    issuedPremium: state.issuedPremium,
    currency: 'JOD',
    placedByUserId: 'plc-1',
    issuedByUserId: state.issuedPremium ? 'plc-1' : null,
    schedules: state.schedules,
    documents: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const create = vi
    .fn()
    .mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({ id: 'pol-1', status: 'PLACEMENT_CONFIRMED', ...input }),
    );
  const findById = vi
    .fn()
    .mockImplementation(() => Promise.resolve(policyRow()));
  const findByOpportunityId = vi
    .fn()
    .mockResolvedValue(opts.existingPolicy ?? null);
  const findManyByCustomerId = vi.fn().mockResolvedValue([policyRow()]);
  // Insurer management — `place()` refuses an insurer the office has deactivated,
  // reading the flag off the recommendation's own quote (the real
  // `RECOMMENDATION_INCLUDE` loads it through `INSURER_IDENTITY_SELECT`). Defaults
  // to active; `null` models an insurer the include did not resolve, which must NOT
  // be treated as deactivated.
  const quotedInsurer =
    opts.insurerActive === null
      ? null
      : {
          id: 'ins-1',
          name: 'Sample Insurer',
          nameAr: null,
          financialStrengthRating: null,
          isActive: opts.insurerActive ?? true,
        };
  const findManyForActor = vi.fn().mockResolvedValue([policyRow()]);
  const countForActor = vi.fn().mockResolvedValue(1);
  const createIssuanceArtifacts = vi
    .fn()
    .mockImplementation(
      (
        policyId: string,
        schedule: Record<string, unknown>,
        docs: Record<string, unknown>[],
      ) => {
        if (opts.artifactsReject) return Promise.reject(p2002());
        const s = {
          id: 'sch-1',
          policyId,
          effectiveFrom: schedule.effectiveFrom,
          effectiveTo: null,
          limits: schedule.limits,
          sumsInsured: schedule.sumsInsured,
          namedPerils: schedule.namedPerils,
          extensions: schedule.extensions,
          sourceEndorsementId: null,
          createdAt: new Date(),
        };
        state.schedules = [
          { id: 'sch-1', effectiveFrom: SINCE, effectiveTo: null },
        ];
        return Promise.resolve({
          schedule: s,
          documents: docs.map((d, i) => ({
            id: `doc-${i}`,
            policyId,
            ...d,
            versionNumber: 1,
            previousVersionId: null,
            createdAt: new Date(),
          })),
        });
      },
    );
  const attachDocuments = vi
    .fn()
    .mockImplementation((policyId: string, docs: Record<string, unknown>[]) =>
      Promise.resolve(
        docs.map((d, i) => ({
          id: `doc-${i}`,
          policyId,
          ...d,
          versionNumber: 1,
          previousVersionId: null,
          createdAt: new Date(),
        })),
      ),
    );
  const policies = {
    create,
    findById,
    findByOpportunityId,
    findManyByCustomerId,
    findManyForActor,
    countForActor,
    createIssuanceArtifacts,
    attachDocuments,
    // Module 19 — nothing in this file came from the company through the portal.
    arrivedFromTheCompany: vi.fn().mockResolvedValue(false),
  } as unknown as PolicyRepository;

  const findOpportunityById = vi.fn().mockResolvedValue({
    id: 'opp-1',
    customerId: 'cust-1',
    status: 'PLACEMENT',
  });
  const opportunities = {
    findById: findOpportunityById,
  } as unknown as OpportunityRepository;

  const findRecommendationByOpportunityId = vi.fn().mockResolvedValue({
    id: 'rec-1',
    sentToClientAt: new Date(),
    recommendedQuotation: {
      id: 'q-1',
      insurerId: 'ins-1',
      // The real `RECOMMENDATION_INCLUDE` loads the insurer through
      // `INSURER_IDENTITY_SELECT`, which carries `isActive`. The mock has to as
      // well, or the placement guard reads `undefined` and the test proves nothing
      // about it either way.
      insurer: quotedInsurer,
      premium: new Prisma.Decimal('120000'),
      currency: 'JOD',
      rfq: {
        id: 'rfq-1',
        insuranceLine: 'Property All Risks',
        opportunityId: 'opp-1',
      },
    },
  });
  /*
   * MESSAGE 60 §1 — the AGREED coverage the policy quality check's form prefills from.
   *
   * `null` by default, which is the state 225 of 225 quotations on the dev database are in:
   * `Quotation.limits` is accepted by the capture DTO and never filled by the seed. A mock that
   * returned figures by default would make every test in this file exercise a branch almost no
   * real row reaches.
   */
  const findAcceptedCoverageForOpportunity = vi
    .fn()
    .mockResolvedValue(
      opts.acceptedCoverage === undefined ? null : opts.acceptedCoverage,
    );
  const recommendations = {
    findByOpportunityId: findRecommendationByOpportunityId,
    findAcceptedCoverageForOpportunity,
    findAmendedQuotation: vi.fn().mockResolvedValue(null),
  } as unknown as RecommendationRepository;

  const findClientDecisionByOpportunityId = vi
    .fn()
    .mockResolvedValue(
      opts.decision === undefined ? { decision: 'ACCEPT' } : opts.decision,
    );
  const clientDecisions = {
    findByOpportunityId: findClientDecisionByOpportunityId,
  } as unknown as ClientDecisionRepository;

  const findCustomerById = vi.fn().mockResolvedValue({
    id: 'cust-1',
    ownerUserId: opts.customerOwner ?? 'plc-1',
  });
  const customers = {
    findById: findCustomerById,
    // Read only for an imported customer (module 3 item 8).
    findUbosByCustomerId: vi.fn().mockResolvedValue([]),
    paperKindsOf: vi.fn().mockResolvedValue([]),
  } as unknown as CustomerRepository;

  // A VALID term unless the test says otherwise. `null` is the explicit "this office holds no
  // licence" case; `undefined` gets this.
  const defaultTerm = {
    id: 'term-default',
    licenseNumber: 'CBJ-TEST-001',
    expiresAt: new Date('2099-01-01T00:00:00.000Z'),
    certificateDocumentId: 'doc-certificate-1',
    renewalRequestedAt: null,
  };
  const licenseTerms =
    opts.brokerLicense === null
      ? []
      : [{ ...defaultTerm, ...(opts.brokerLicense ?? {}) }];
  const findLicenseTerms = vi.fn().mockResolvedValue(licenseTerms);
  const brokerLicenses = {
    findTerms: findLicenseTerms,
  } as unknown as BrokerLicenseRepository;

  /*
   * THE REAL GATE, over this file's own licence mock — not a permissive double.
   *
   * `LicenseGateService` is where the licence answer now lives, and the two tests below
   * ("REFUSES placement when the office holds no licence term", "never creates a Policy … and cites
   * the regulation") exist to prove the refusal. A mock that resolved would make both pass on the
   * mock rather than the code — the `duty-segregation.double.ts` lesson, where fifteen hand-written
   * mocks would have broken fifteen self-approval assertions silently.
   *
   * So the real service is constructed over the mocked repositories. It is strictly STRONGER than
   * what it replaces: the old private gate read `pickCurrentTerm` + `isBrokerLicenseCurrentlyLapsed`
   * and knew nothing about a suspension, while this runs the whole six-state derivation.
   *
   * No regulatory acts, which is the state every test in this file is about — and the one case that
   * is NOT (a recorded suspension) has its own e2e, where the act is created for real.
   */
  const licenseGate = new LicenseGateService(
    brokerLicenses,
    {
      /*
       * THE ACTS, defaulting to none — which is the state every test in this file but two is about.
       *
       * They are fed through the REAL repository shape rather than by swapping in a refusing double,
       * so a test about "a recorded suspension outranks a timely filing" runs the whole six-state
       * derivation and is asserting the shipped ordering. A double would assert the double.
       */
      /*
       * `scopeLines` is defaulted in HERE rather than in every fixture, because the repository's real
       * contract is an act with its art. 21/b/5 scope lines already attached (one query, so a second
       * read cannot disagree). Empty means the WHOLE licence, which is what every act in this file
       * means — a defensive `?? []` inside the gate instead would make a genuinely missed `include`
       * read as office-wide, and that is the widening direction.
       */
      findAll: vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            (opts.regulatoryActs ?? []).map((a) => ({ scopeLines: [], ...a })),
          ),
        ),
    } as unknown as RegulatoryActionRepository,
    // OWNER DECISION 123 — art. 11's span and art. 14/c's limit are `LegalValue` rows now. The
    // double answers with the INSTRUMENT's own figures, so every licence assertion in this file
    // keeps running against the real law rather than against a figure invented here.
    instrumentLegalValues(),
  );

  const record = vi
    .fn<
      (input: {
        userId: string;
        action: string;
        entityType: string;
        entityId: string;
      }) => Promise<void>
    >()
    .mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  const transition = vi
    .fn<
      (p: {
        toStatus: string;
        data?: Record<string, unknown>;
      }) => Promise<unknown>
    >()
    .mockImplementation((p) => {
      if (opts.transitionRejects) {
        return Promise.reject(
          new ConflictException('status changed concurrently'),
        );
      }
      state.status = p.toStatus;
      if (p.data?.policyNumber)
        state.policyNumber = p.data.policyNumber as string;
      if (p.data?.issuedPremium)
        state.issuedPremium = p.data.issuedPremium as Prisma.Decimal;
      return Promise.resolve({ id: 'pol-1', status: p.toStatus });
    });
  const workflow = {
    transition,
  } as unknown as WorkflowTransitionService;

  return {
    service: new PolicyService(
      policies,
      opportunities,
      recommendations,
      clientDecisions,
      customers,
      audit,
      workflow,
      // Module 0 item (h). Resolves GENERAL for every line, so these tests stay about PLACEMENT:
      // the actors here carry no role scope, which `withinRoleScope` reads as unrestricted whatever
      // the category — and a mock returning `undefined` would make the scope check throw rather
      // than pass, which is how a missing mock method reads as a broken feature.
      {
        findCategory: vi.fn().mockResolvedValue('GENERAL'),
      } as unknown as InsuranceLineRepository,
      licenseGate,
      // DECISION 153 §٢ row ٧ — the checker's display name. An EMPTY map rather than
      // `undefined`: a mock that threw would make an unchecked policy look like a broken
      // feature, and every policy in this file is presented before anyone has checked it.
      {
        displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
      } as unknown as UserRepository,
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
      // Module 7 — what a contract contains and what it resembles is `policy-issuance-rules.e2e-spec.ts`.
      {
        read: () => Promise.resolve({ content: {}, parties: [] }),
        prepare: () => Promise.resolve({ declarations: [] }),
        view: () => Promise.resolve({ content: null, parties: [] }),
        exactDuplicate: (number: string) =>
          new ConflictException(`${number} is an exact duplicate`),
      } as unknown as PolicyContractService,
    ),
    state,
    mocks: {
      create,
      findById,
      findByOpportunityId,
      findManyByCustomerId,
      findManyForActor,
      countForActor,
      createIssuanceArtifacts,
      attachDocuments,
      findOpportunityById,
      findRecommendationByOpportunityId,
      findAcceptedCoverageForOpportunity,
      findClientDecisionByOpportunityId,
      findCustomerById,
      findLicenseTerms,
      record,
      transition,
    },
  };
}

describe('PolicyService', () => {
  describe('place', () => {
    it('creates the policy from the accepted recommendation and audits CREATE', async () => {
      const { service, mocks } = makeDeps();

      const view = await service.place(PLACE_DTO, placement());

      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          opportunityId: 'opp-1',
          customerId: 'cust-1',
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          currency: 'JOD',
          placedByUserId: 'plc-1',
        }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'Policy' }),
      );
      expect(view.status).toBe('PLACEMENT_CONFIRMED');
      // requested premium taken from the recommended quotation, fils-quantized
      expect(view.requestedPremium).toBe('120000.000');
      expect(view.premiumVariance).toBeNull();
    });

    it('refuses a customer brought in from a file whose own file is still incomplete, and names what it lacks', async () => {
      const incomplete = {
        id: 'cust-1',
        ownerUserId: 'plc-1',
        customerType: 'INDIVIDUAL',
        nationality: 'JO',
      };
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        ...incomplete,
        source: 'LEGACY_IMPORT',
      });
      const refused = await service
        .place(PLACE_DTO, placement())
        .catch((err: UnprocessableEntityException) => err.getResponse());
      expect(refused).toMatchObject({
        code: 'POLICY_IMPORTED_FILE_INCOMPLETE',
        params: {
          missing: expect.stringContaining('relationshipPurpose') as string,
        },
      });
      expect(mocks.create).not.toHaveBeenCalled();

      // The same file on a customer registered here is asked for at KYC approval, not here.
      mocks.findCustomerById.mockResolvedValue({
        ...incomplete,
        source: 'PLATFORM',
      });
      await service.place(PLACE_DTO, placement());
      expect(mocks.create).toHaveBeenCalledTimes(1);
    });

    // Process 51 (backlog Part C #51's first checkbox) — the license gate.
    //
    // REPOINTED by Module 0 item (c). This test used to be named "proceeds when no BrokerLicense
    // record is configured (not an oversight — see assertLicenseNotLapsed)" and asserted that a
    // Policy WAS created. It encoded the old behaviour as intended, and the behaviour reversed:
    // absence now BLOCKS. Renamed rather than edited in place so the reversal is legible to a
    // reader who remembers the old assertion.
    it('REFUSES placement when the office holds no licence term — this used to proceed', async () => {
      const { service, mocks } = makeDeps({ brokerLicense: null });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.findLicenseTerms).toHaveBeenCalled();
    });

    it('never creates a Policy when the office holds no licence term, and cites the regulation', async () => {
      // A SEPARATE behaviour from the refusal above, and the one that matters on the record: the
      // gate could 422 and still have written a row, and a refusal that does not say WHY sends
      // Compliance looking for a system fault instead of a missing licence. Mirrors the two
      // lapsed-licence tests below, which assert the same pair.
      const { service, mocks } = makeDeps({ brokerLicense: null });
      // RE-POINTED by the licence batch, with the change stated rather than relaxed. The old
      // regex was `/holds no CBJ broker license term on record/`; the refusal is now built by
      // `LicenseGateService.refusal`, which NAMES THE ACT first and spells it "licence" in prose
      // (the model keeps `BrokerLicense`). The substance asserted is unchanged and one clause is
      // ADDED, because naming the act is what the one-gate change is for: a reader refused at a
      // certificate must not have to guess which of six acts was blocked.
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        /Placing new business is blocked/,
      );
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        /holds no CBJ broker licence term on record/,
      );
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        /art\. 21\/a\/9/,
      );
      // AND IT SAYS WHAT IS NOT AFFECTED — ز.٢. An over-wide block is the worse defect, so the
      // refusal itself carries the limit rather than leaving a reader to infer it.
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        /work on existing business/,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('proceeds when the office holds a valid term', async () => {
      const { service, mocks } = makeDeps();
      await service.place(PLACE_DTO, placement());
      expect(mocks.findLicenseTerms).toHaveBeenCalled();
      expect(mocks.create).toHaveBeenCalled();
    });

    it('proceeds when the license is active and not yet expired', async () => {
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-1',
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
      });
      await service.place(PLACE_DTO, placement());
      expect(mocks.create).toHaveBeenCalled();
    });

    it('422s and never creates a Policy when the license expiresAt has passed, even if status still reads active', async () => {
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-1',
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    /*
     * RE-POINTED. This marked the term `status: 'lapsed'` with a year still to run and asserted a
     * 422 — the manual marker outranking a perfectly current term.
     *
     * The column is gone and the FACT it stood in for is now a row: a recorded CBJ SUSPENSION. So
     * the same thing is asserted through the act, which is both honest and stronger — the marker
     * carried no basis, no date and no reference, while this one is citable.
     */
    it('422s when a recorded CBJ SUSPENSION stands against an otherwise current term', async () => {
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-1',
          issuedAt: new Date('2020-01-01T00:00:00.000Z'),
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
        regulatoryActs: [
          {
            kind: 'SUSPENSION',
            basis: 'SANCTION',
            effectiveFrom: new Date('2020-06-01T00:00:00.000Z'),
            suspendedUntil: null,
            decisionRef: 'CBJ/2020/55',
            // Required since the fold became a TOTAL order: `effectiveFrom` is a DATE, so two acts
            // on one day need `recordedAt` to settle which is later. See
            // `license-standing.config.spec.ts`'s own order tests.
            recordedAt: new Date('2020-06-01T09:00:00.000Z'),
            id: 'act-suspension-1',
          },
        ],
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    // Module 0 item (d) — the renewal-pending rule. The OWNER'S DECISION, not art. 11: that
    // article is one sentence about a 45-day filing deadline and contains no extension.
    // See `RENEWAL_PENDING_RULE_BASIS` in broker-license.config.ts.
    /*
     * 🔴 REWRITTEN BY OWNER DECISION 128, 2026-11-16. The old fixture carried a filing DATE and
     * nothing else, and asserted the placement proceeded — which is exactly the defect that
     * decision names: «الإثبات يفتح، لا التاريخ». Four conditions now open issuance past expiry,
     * and this fixture states all four.
     */
    it('PROCEEDS past expiry when the renewal is genuinely under study (all four conditions)', async () => {
      // After the printed expiry an office whose renewal is under study stays valid until the
      // decision issues. Blocking it would refuse business the regulation permits — an error
      // running against the brokerage, the same direction as the empty holiday calendar.
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-TEST-001',
          expiresAt: new Date('2020-12-31T00:00:00.000Z'),
          // 45 calendar days before that expiry, i.e. exactly on art. 11's deadline.
          renewalRequestedAt: new Date('2020-11-16T00:00:00.000Z'),
          renewalProofDocumentId: 'doc-proof-1',
          renewalReferenceNumber: 'CBJ/IN/2020/1180',
          renewalDeclaration: { id: 'decl-1' },
        },
      });
      await service.place(PLACE_DTO, placement());
      expect(mocks.create).toHaveBeenCalled();
    });

    it('🔴 and BLOCKS past expiry when only the DATE is there — OWNER DECISION 128', async () => {
      /*
       * The half that makes the test above mean something, and it is the decision itself: before
       * 2026-11-16 this case PROCEEDED. A placement is one of the six gated issuance acts, so an
       * office with a date in a field and no proof was placing business on an expired licence.
       */
      const { service } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-TEST-001',
          expiresAt: new Date('2020-12-31T00:00:00.000Z'),
          renewalRequestedAt: new Date('2020-11-16T00:00:00.000Z'),
        },
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow();
    });

    it('still BLOCKS past expiry when the application was filed LATE', async () => {
      // The other half. Without it the test above would pass against an implementation that
      // treated ANY recorded application as an extension, which is not what the rule says.
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-TEST-001',
          expiresAt: new Date('2020-12-31T00:00:00.000Z'),
          renewalRequestedAt: new Date('2020-12-20T00:00:00.000Z'),
        },
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('still BLOCKS when a RECORDED SUSPENSION stands, even with a timely application', async () => {
      /*
       * A CBJ suspension is not cured by having applied for renewal. RE-POINTED from the manual
       * marker to the act, and the test's own hard-won property is KEPT: the expiry is in the PAST
       * and the filing is timely, because that is the only combination where the ordering decides
       * the answer.
       *
       * The original note is worth preserving — its first version used a 2099 expiry and was
       * INSENSITIVE to the thing it claims to be about, so planting the inversion left it green
       * while its sibling died. With the term expired and filed on time, the renewal-pending rule
       * says "may practise" and only the act's precedence produces the refusal.
       */
      const { service, mocks } = makeDeps({
        brokerLicense: {
          licenseNumber: 'CBJ-TEST-001',
          issuedAt: new Date('2017-12-31T00:00:00.000Z'),
          expiresAt: new Date('2020-12-31T00:00:00.000Z'),
          renewalRequestedAt: new Date('2020-11-16T00:00:00.000Z'),
        },
        regulatoryActs: [
          {
            kind: 'SUSPENSION',
            basis: 'SANCTION',
            // AFTER the term's issue, or `foldActs` correctly ignores it — an act predating the
            // current term does not bite, which is how a re-licensed office is expressible.
            effectiveFrom: new Date('2020-10-01T00:00:00.000Z'),
            suspendedUntil: null,
            decisionRef: 'CBJ/2020/56',
            recordedAt: new Date('2020-10-01T09:00:00.000Z'),
            id: 'act-suspension-2',
          },
        ],
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('422 when the Opportunity has no ACCEPT client decision', async () => {
      const { service } = makeDeps({ decision: null });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('422 when the client decision is not ACCEPT', async () => {
      const { service } = makeDeps({ decision: { decision: 'REJECT' } });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('409 when a Policy already exists (pre-check)', async () => {
      const { service, mocks } = makeDeps({
        existingPolicy: { id: 'pol-existing', policyNumber: 'POL-9' },
      });
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        ConflictException,
      );
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('409 when the unique index rejects a concurrent insert', async () => {
      const { service, mocks } = makeDeps();
      mocks.create.mockRejectedValueOnce(p2002());
      await expect(service.place(PLACE_DTO, placement())).rejects.toThrow(
        ConflictException,
      );
    });

    it('422 when expiryDate is not after inceptionDate', async () => {
      const { service } = makeDeps();
      await expect(
        service.place(
          {
            opportunityId: 'opp-1',
            inceptionDate: '2026-10-01',
            expiryDate: '2026-09-01',
          },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('422 when the insurer has been DEACTIVATED, and the policy is not created', async () => {
      // Insurer management. Placement is where the decision bites: it is the moment
      // the office commits money and obligation, and the insurer can be deactivated
      // AFTER it quoted and after the client accepted — the case the RFQ shortlist
      // guard cannot cover.
      //
      // The message names the insurer and says existing policies are unaffected,
      // because whoever hits this needs to know deactivation broke nothing already
      // placed.
      const { service, mocks } = makeDeps({ insurerActive: false });
      await expect(
        service.place(
          { opportunityId: 'opp-1', inceptionDate: '2026-10-01' },
          placement(),
        ),
      ).rejects.toThrow(/deactivated insurer/);
      expect(
        mocks.create,
        'a refused placement must not write a Policy',
      ).not.toHaveBeenCalled();
    });

    it('proceeds when the insurer row is missing rather than inactive', async () => {
      // `null` means the insurer does not exist, which is a different problem and
      // not this guard's to report — the FK would refuse the write, and inventing a
      // second "insurer not found" path here would duplicate that badly. Asserted so
      // the `=== false` comparison is deliberate rather than a loose falsy check: a
      // truthiness test would refuse this case too.
      const { service } = makeDeps({ insurerActive: null });
      await expect(
        service.place(
          { opportunityId: 'opp-1', inceptionDate: '2026-10-01' },
          placement(),
        ),
      ).resolves.toBeDefined();
    });

    it('404 (no oracle) when the Opportunity customer is not visible to the caller', async () => {
      const { service } = makeDeps({ customerOwner: 'someone-else' });
      await expect(service.place(PLACE_DTO, sales())).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('recordIssuance', () => {
    it('transitions PLACEMENT_CONFIRMED -> ISSUED with the issued scalars as data, then creates the schedule + documents', async () => {
      const { service, mocks, state } = makeDeps();

      const view = await service.recordIssuance(
        'pol-1',
        ISSUANCE_DTO,
        placement(),
      );

      // the status flip is the engine's transition call; the issued scalars
      // ride the SAME call as its `data` (one atomic, engine-audited write) —
      // the view assertions below confirm they actually persisted.
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'Policy',
          entityId: 'pol-1',
          toStatus: 'ISSUED',
        }),
      );
      expect(mocks.createIssuanceArtifacts).toHaveBeenCalledTimes(1);
      expect(state.status).toBe('ISSUED');
      // audit: the issuance UPDATE + the schedule CREATE + one document CREATE
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'Policy' }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'PolicySchedule',
        }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'Document' }),
      );
      expect(view.status).toBe('ISSUED');
      expect(view.issuedPremium).toBe('119000.000');
      expect(view.premiumVariance).toBe('-1000.000');
      expect(view.issuanceComplete).toBe(true);
    });

    it('422 when the issued premium is negative', async () => {
      const { service } = makeDeps();
      await expect(
        service.recordIssuance(
          'pol-1',
          { ...ISSUANCE_DTO, issuedPremium: '-5' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it.each([
      ['a zero premium', { issuedPremium: '0.000' }, 'POLICY_PREMIUM_ZERO'],
      ['no last day', { expiryDate: undefined }, 'POLICY_PERIOD_REQUIRED'],
    ])('refuses %s before anything moves', async (_name, change, code) => {
      const { service, mocks } = makeDeps();
      await expect(
        service.recordIssuance(
          'pol-1',
          { ...ISSUANCE_DTO, ...change },
          placement(),
        ),
      ).rejects.toMatchObject({ response: { code } });
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('422 when limits is an empty object', async () => {
      const { service } = makeDeps();
      await expect(
        service.recordIssuance(
          'pol-1',
          {
            ...ISSUANCE_DTO,
            schedule: { limits: {}, sumsInsured: { total: '1' } },
          },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('422 when an inception-date override is pushed past the policy period already stored (no expiry override)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'pol-1',
        opportunityId: 'opp-1',
        customerId: 'cust-1',
        insurerId: 'ins-1',
        insurer: {
          id: 'ins-1',
          financialStrengthRating: null,
          insurerMaster: { legalName: 'Insurer 1', legalNameAr: null },
        },
        policyNumber: null,
        insuranceLine: 'Property All Risks',
        status: 'PLACEMENT_CONFIRMED',
        inceptionDate: new Date('2026-10-01T00:00:00Z'),
        expiryDate: new Date('2027-10-01T00:00:00Z'),
        requestedPremium: new Prisma.Decimal('120000'),
        issuedPremium: null,
        currency: 'JOD',
        placedByUserId: 'plc-1',
        issuedByUserId: null,
        schedules: [],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await expect(
        service.recordIssuance(
          'pol-1',
          { ...ISSUANCE_DTO, inceptionDate: '2028-01-01' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('422 when the policy is past PLACEMENT_CONFIRMED and not a resumable partial issuance', async () => {
      const { service, mocks } = makeDeps({ policyStatus: 'VERIFIED' });
      await expect(
        service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.transition).not.toHaveBeenCalled();
      expect(mocks.createIssuanceArtifacts).not.toHaveBeenCalled();
    });

    it('resumes a partially-completed issuance (ISSUED, no open schedule, matching payload) without re-transitioning', async () => {
      const { service, mocks } = makeDeps({ policyStatus: 'ISSUED' });
      // the prior attempt persisted the scalars
      mocks.findById.mockResolvedValue({
        id: 'pol-1',
        opportunityId: 'opp-1',
        customerId: 'cust-1',
        insurerId: 'ins-1',
        insurer: {
          id: 'ins-1',
          financialStrengthRating: null,
          insurerMaster: { legalName: 'Insurer 1', legalNameAr: null },
        },
        policyNumber: 'POL-2026-001',
        insuranceLine: 'Property All Risks',
        status: 'ISSUED',
        inceptionDate: new Date('2026-10-01T00:00:00Z'),
        expiryDate: null,
        requestedPremium: new Prisma.Decimal('120000'),
        issuedPremium: new Prisma.Decimal('119000.000'),
        currency: 'JOD',
        placedByUserId: 'plc-1',
        issuedByUserId: 'plc-1',
        schedules: [],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.recordIssuance('pol-1', ISSUANCE_DTO, placement());

      expect(mocks.transition).not.toHaveBeenCalled();
      expect(mocks.createIssuanceArtifacts).toHaveBeenCalledTimes(1);
    });

    it('422 (not a resume) when the policy is ISSUED with no open schedule but the retry payload does not match the recorded issuance', async () => {
      const issuedRow = (over: Record<string, unknown>) => ({
        id: 'pol-1',
        opportunityId: 'opp-1',
        customerId: 'cust-1',
        insurerId: 'ins-1',
        insurer: {
          id: 'ins-1',
          financialStrengthRating: null,
          insurerMaster: { legalName: 'Insurer 1', legalNameAr: null },
        },
        policyNumber: 'POL-2026-001',
        insuranceLine: 'Property All Risks',
        status: 'ISSUED',
        inceptionDate: new Date('2026-10-01T00:00:00Z'),
        expiryDate: null,
        requestedPremium: new Prisma.Decimal('120000'),
        issuedPremium: new Prisma.Decimal('119000.000'),
        currency: 'JOD',
        placedByUserId: 'plc-1',
        issuedByUserId: 'plc-1',
        schedules: [],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...over,
      });

      // wrong policy number
      const a = makeDeps({ policyStatus: 'ISSUED' });
      a.mocks.findById.mockResolvedValue(
        issuedRow({ policyNumber: 'POL-OTHER' }),
      );
      await expect(
        a.service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(a.mocks.transition).not.toHaveBeenCalled();
      expect(a.mocks.createIssuanceArtifacts).not.toHaveBeenCalled();

      // wrong issued premium
      const b = makeDeps({ policyStatus: 'ISSUED' });
      b.mocks.findById.mockResolvedValue(
        issuedRow({ issuedPremium: new Prisma.Decimal('100000.000') }),
      );
      await expect(
        b.service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(b.mocks.createIssuanceArtifacts).not.toHaveBeenCalled();
    });

    it('409 when the workflow transition loses the race (concurrent issuance)', async () => {
      const { service, mocks } = makeDeps({ transitionRejects: true });
      await expect(
        service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(ConflictException);
      expect(mocks.createIssuanceArtifacts).not.toHaveBeenCalled();
    });

    it('409 when the artefact transaction hits the one-open-schedule partial unique index', async () => {
      const { service } = makeDeps({ artifactsReject: true });
      await expect(
        service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(ConflictException);
    });

    it('maps a policyNumber unique violation on the transition to 409', async () => {
      const { service, mocks } = makeDeps();
      mocks.transition.mockRejectedValueOnce(p2002());
      await expect(
        service.recordIssuance('pol-1', ISSUANCE_DTO, placement()),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('attachDocuments', () => {
    it('creates the documents and audits one CREATE Document each', async () => {
      const { service, mocks } = makeDeps();
      await service.attachDocuments(
        'pol-1',
        {
          documents: [
            {
              category: 'INVOICE',
              classification: 'CONFIDENTIAL',
              paperId: 'paper-1',
            },
          ],
        },
        placement(),
      );
      expect(mocks.attachDocuments).toHaveBeenCalledTimes(1);
      expect(
        mocks.record.mock.calls.filter(
          (c) => c[0].entityType === 'Document' && c[0].action === 'CREATE',
        ),
      ).toHaveLength(1);
    });
  });

  describe('list / get', () => {
    it('with no scope, returns the book-wide list filtered to the caller', async () => {
      // This replaces an older test that asserted a 422 here. Refusing an
      // unscoped list left the Policy Checking Officer — whose whole job is
      // Process 20 QC — with no way to reach a policy it had not already been
      // handed the id for. The refusal for BOTH scopes at once is unchanged
      // and still covered by the test below.
      const { service, mocks } = makeDeps();

      const result = await service.list({}, placement());
      expect(result.items).toHaveLength(1);
      // The count is the whole matching set, not this page — it is what the
      // page control renders "of N" from.
      expect(result.total).toBe(1);
      expect(result.page).toBe(0);
      expect(result.pageSize).toBe(DEFAULT_PAGE_SIZE);

      // Placement works the whole book, so no owner filter is applied.
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        { ownerUserId: null, status: undefined, search: undefined },
        {
          take: DEFAULT_PAGE_SIZE,
          skip: 0,
          page: 0,
          pageSize: DEFAULT_PAGE_SIZE,
        },
      );
      // The count runs on the SAME filter, so "of N" can never contradict the
      // rows on screen.
      expect(mocks.countForActor).toHaveBeenCalledWith({
        ownerUserId: null,
        status: undefined,
        search: undefined,
      });
    });

    it('pins an owner-limited caller to its own book, and passes the filters through', async () => {
      const { service, mocks } = makeDeps();

      // `sales({ id })`, not `{ ...placement(), roles: [...] }`. Overriding the
      // roles on an already-built actor no longer changes what it can see:
      // Phase 2 resolves cross-owner visibility from `permissions`, which the
      // fixture derives from the roles it was BUILT with. Spreading a Placement
      // officer and relabelling its roles would keep Placement's reach and turn
      // this into a cross-owner test that still passed its own assertion.
      await service.list(
        { status: 'ISSUED', search: 'Rawabi' },
        sales({ id: 'sales-1' }),
      );

      // The visibility rule reaches the repository as a QUERY filter — if it
      // were applied to the rows afterwards, the page window would silently
      // decide what this caller cannot see.
      expect(mocks.findManyForActor).toHaveBeenCalledWith(
        { ownerUserId: 'sales-1', status: 'ISSUED', search: 'Rawabi' },
        {
          take: DEFAULT_PAGE_SIZE,
          skip: 0,
          page: 0,
          pageSize: DEFAULT_PAGE_SIZE,
        },
      );
    });

    it('422 when both scopes are provided', async () => {
      const { service } = makeDeps();
      await expect(
        service.list(
          { opportunityId: 'opp-1', customerId: 'cust-1' },
          placement(),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('returns [] for an opportunity scope with no policy yet', async () => {
      const { service, mocks } = makeDeps();
      mocks.findByOpportunityId.mockResolvedValue(null);
      const result = await service.list(
        { opportunityId: 'opp-1' },
        placement(),
      );
      expect(result.items).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('returns the policy for an opportunity scope', async () => {
      const { service, mocks } = makeDeps();
      mocks.findByOpportunityId.mockResolvedValue({
        id: 'pol-1',
        opportunityId: 'opp-1',
        customerId: 'cust-1',
        insurerId: 'ins-1',
        insurer: {
          id: 'ins-1',
          financialStrengthRating: null,
          insurerMaster: { legalName: 'Insurer 1', legalNameAr: null },
        },
        policyNumber: null,
        insuranceLine: 'Property All Risks',
        status: 'PLACEMENT_CONFIRMED',
        inceptionDate: new Date('2026-10-01T00:00:00Z'),
        expiryDate: null,
        requestedPremium: new Prisma.Decimal('120000'),
        issuedPremium: null,
        currency: 'JOD',
        placedByUserId: 'plc-1',
        issuedByUserId: null,
        schedules: [],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const [view] = (
        await service.list({ opportunityId: 'opp-1' }, placement())
      ).items;
      expect(view.id).toBe('pol-1');
      expect(view.issuanceComplete).toBe(false);
    });

    it('resolves customer visibility before a customer-scoped list', async () => {
      const { service, mocks } = makeDeps();
      await service.list({ customerId: 'cust-1' }, placement());
      expect(mocks.findCustomerById).toHaveBeenCalledWith('cust-1');
      expect(mocks.findManyByCustomerId).toHaveBeenCalledWith('cust-1');
    });

    it('get 404s a policy the caller cannot see', async () => {
      const { service } = makeDeps({ customerOwner: 'someone-else' });
      await expect(service.get('pol-1', sales())).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  /*
   * MESSAGE 60 §1 — THE DETAIL READ CARRIES THE COVERAGE THE CLIENT AGREED TO.
   *
   * The policy quality check's form prefills its `limits` rows from the accepted quotation, and it
   * cannot fetch them itself: `GET /recommendations` is gated on `recommendation.read`, held by four
   * roles, and POLICY_CHECKING_OFFICER — the one role whose entire job is this check — is not among
   * them. So the figures travel WITH the policy. Owner decision 170's shape.
   */
  describe('getDetail — the agreed coverage travels with the policy', () => {
    it('resolves the quotation coverage CODES into the words the check form shows (decision 175)', async () => {
      const { service } = makeDeps({
        acceptedCoverage: {
          limits: null,
          quotedSumsInsured: [{ code: 'BUILDINGS', amount: '250000.000' }],
          quotedNamedPerils: ['FIRE', 'THEFT'],
          quotedExtensions: ['DEBRIS_REMOVAL'],
        } as never,
      });
      const view = await service.getDetail('pol-1', placement());
      expect(view.acceptedCoverage?.quoted).toEqual({
        sumsInsured: [{ name: 'المباني', amount: '250000.000' }],
        namedPerils: ['حريق', 'سرقة'],
        extensions: ['إزالة الأنقاض'],
      });
    });

    it('sends the accepted quotation limits, read for THIS policy opportunity', async () => {
      const { service, mocks } = makeDeps({
        acceptedCoverage: { limits: { 'لكل حادث': '63484.000' } },
      });

      const view = await service.getDetail('pol-1', placement());

      // Module 6 item 8: the accepted quotation's own coverage travels too, AS WORDS. This
      // fixture's quotation carried none, and «none» arrives as three empty lists — never absent.
      expect(view.acceptedCoverage).toEqual({
        limits: { 'لكل حادث': '63484.000' },
        sumsInsuredBasis: undefined,
        quoted: { sumsInsured: [], namedPerils: [], extensions: [] },
      });
      expect(mocks.findAcceptedCoverageForOpportunity).toHaveBeenCalledWith(
        'opp-1',
      );
    });

    it('sends null where no agreed figures are on record — the state 225 of 225 dev quotations are in', async () => {
      // ⛔ NOT an empty object. "No agreed figures on record" and "an agreement that listed no
      // limits" are different states and the form distinguishes them.
      const { service } = makeDeps();
      expect(
        (await service.getDetail('pol-1', placement())).acceptedCoverage,
      ).toBeNull();
    });

    it('still carries everything the plain view carries — it ADDS a field and replaces nothing', async () => {
      const { service } = makeDeps();
      const plain = await service.get('pol-1', placement());
      const detail = await service.getDetail('pol-1', placement());

      /*
       * THE KEY SET, not the values — and the first version of this test compared the values and
       * failed, which is why the distinction is written down.
       *
       * `policyRow()` stamps `createdAt: new Date()` on every call, so two independent reads of the
       * same fixture differ by a millisecond and a deep comparison reports a payload change that is
       * really a clock tick. The CLAIM being made here is structural anyway: a detail read that
       * quietly reshaped or dropped a field would break every screen reading the policy, and
       * `GET /policies/:id` is the only read `/policies/[id]` makes.
       */
      expect(Object.keys(detail).sort()).toEqual(
        [...Object.keys(plain), 'acceptedCoverage', 'contract'].sort(),
      );

      // And the identity fields really are the same record, which is what makes the key comparison
      // above a comparison of two views of ONE policy rather than of two unrelated objects.
      expect(detail.id).toBe(plain.id);
      expect(detail.opportunityId).toBe(plain.opportunityId);
      expect(detail.status).toBe(plain.status);
      expect(detail.checking).toEqual(plain.checking);
    });

    it('⛔ enforces visibility BEFORE reading the agreed figures', async () => {
      /*
       * The order matters: the agreed coverage is a policy's own commercial terms, so a caller who
       * cannot see the policy must not reach them. `loadVisible` runs first and throws, and the
       * assertion is that the recommendation read never happened — not merely that the call
       * rejected, which it would even if the figures had been fetched first and thrown away.
       */
      const { service, mocks } = makeDeps({ customerOwner: 'someone-else' });
      await expect(service.getDetail('pol-1', sales())).rejects.toThrow(
        NotFoundException,
      );
      expect(mocks.findAcceptedCoverageForOpportunity).not.toHaveBeenCalled();
    });
  });
});
