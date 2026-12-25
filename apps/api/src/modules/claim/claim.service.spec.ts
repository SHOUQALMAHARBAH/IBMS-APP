import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { describe, expect, it, vi } from 'vitest';
import { segregatedOfficeDutySegregation } from '../duty-segregation/duty-segregation.double';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { ClaimService } from './claim.service';
import { ClaimRepository } from '../../repositories/claim.repository';
import type { ClaimFollowRepository } from '../../repositories/claim-follow.repository';
import type { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import type { PolicyRepository } from '../../repositories/policy.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { EncryptionService } from '../security/encryption.service';
import type { LossRatioService } from '../loss-ratio/loss-ratio.service';
import type { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { NotifyClaimDto } from './dto/notify-claim.dto';
import type { RegisterClaimDto } from './dto/register-claim.dto';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

/*
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — THE OFFICE FOLLOWS A CLAIM; IT DOES NOT HANDLE ONE.
 *
 * This file used to walk a claim NOTIFIED → REGISTERED → DOCUMENTATION_IN_PROGRESS →
 * UNDER_ASSESSMENT → APPROVED → SETTLED → CLOSED, with the office registering, assessing,
 * approving and settling it. None of that is the office's work any longer. What is asserted now:
 *
 *   · `notify` creates the claim REPORTED, stamps the responsible employee, and takes the
 *     company's own answering period over the office's;
 *   · the six acts that were the office's (`register`, `recordAdjusterProgress`,
 *     `submitForAssessment`, `decideAssessment`, `recordSettlement`, `secondApproveSettlement`)
 *     each refuse BY NAME and write nothing;
 *   · attaching a paper moves no state; closing follows the light states; the nightly sweep
 *     counts from the day the claim went to the company.
 *
 * The acts that MOVE a followed claim (sent, papers asked, papers complete, the company's
 * decision, telling the customer) live in `ClaimFollowService` and are not this file's subject.
 */

const INCEPTION = new Date('2026-01-01T00:00:00.000Z');
const ENDORSED_AT = new Date('2026-06-01T00:00:00.000Z');
const EXPIRY = new Date('2027-01-01T00:00:00.000Z');

function claims(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'clm-1',
    organizationId: 'org-1',
    email: 'claims@ibms.test',
    roles: ['CLAIMS_OFFICER'],
    roleIds: [],
    sessionId: 's-1',
    ...overrides,
  });
}
/** Sales is scoped to Customers they own — used to exercise the not-visible
 * branch. */
function sales(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sales-9',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 's-9',
    ...overrides,
  });
}

/**
 * The company a claim is with, as `INSURER_IDENTITY_SELECT` returns it. An OFFICE-LOCAL insurer
 * (no registry row), so the name the one resolver answers is this row's own.
 */
const INSURER = {
  id: 'ins-1',
  financialStrengthRating: null,
  insuranceCompany: null,
  insurerMaster: null,
  legalName: 'Test Insurance Co',
  legalNameAr: 'شركة التأمين التجريبية',
  isActive: true,
};

function policyFixture(over: Record<string, unknown> = {}) {
  return {
    id: 'pol-1',
    customerId: 'cus-1',
    insurerId: 'ins-1',
    insurer: INSURER,
    policyNumber: 'POL-1',
    insuranceLine: 'Property All Risks',
    status: 'ACTIVE',
    inceptionDate: INCEPTION,
    expiryDate: EXPIRY as Date | null,
    schedules: [
      { id: 'sched-v1', effectiveFrom: INCEPTION, effectiveTo: null },
    ] as { id: string; effectiveFrom: Date; effectiveTo: Date | null }[],
    ...over,
  };
}

/**
 * ONE whole claim row, as `ClaimRepository.findById` returns it (`CLAIM_INCLUDE`), with every
 * relation module 10 added present and EMPTY. Each test states only what it is about.
 *
 * ⚠️ The older tests each wrote this row out by hand, and each copy was missing the same four
 * relations the moment the follow view started reading them — which is what failed 90 tests at
 * once. One builder, so the next relation is added in one place.
 */
function claimRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'claim-1',
    claimNumber: null,
    insurerClaimReference: null,
    status: 'REPORTED',
    statusBeforeModule10: null,
    classification: 'HIGHLY_CONFIDENTIAL',
    followUpAlertThresholdDays: 9,
    responsePeriodSource: 'OFFICE',
    responsibleUserId: 'clm-1',
    customerId: 'cus-1',
    policyId: 'pol-1',
    lossDate: new Date('2026-03-15T00:00:00.000Z'),
    lossLocation: null,
    causeOfLoss: 'x',
    causeOfLossCode: null,
    estimatedLoss: new Prisma.Decimal('20000'),
    isThirdPartyInvolved: false,
    isLargeClaim: false,
    sentToCompanyOn: null,
    papersCompleteOn: null,
    lateSince: null,
    closedReason: null,
    discardedAt: null,
    discardedByUserId: null,
    discardedReason: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    policy: policyFixture(),
    thirdParty: null,
    adjuster: null,
    documents: [],
    statusHistory: [],
    followUpAlerts: [],
    settlement: null,
    companyDecisions: [],
    customerNotices: [],
    papersEvents: [],
    responsibleChanges: [],
    ...over,
  };
}

/** The `code` of a coded refusal, or a sentence saying what was thrown instead. */
function refusalCodeOf(err: unknown): string {
  if (!(err instanceof UnprocessableEntityException)) {
    return `not a 422: ${String(err)}`;
  }
  const body = err.getResponse();
  if (typeof body === 'object' && body !== null && 'code' in body) {
    return String(body.code);
  }
  return `a 422 with no code: ${JSON.stringify(body)}`;
}

async function refusalCodeOfRejection(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (err) {
    return refusalCodeOf(err);
  }
  return 'did not refuse';
}

interface Opts {
  /** [from, to) windows for the policy's PolicySchedule versions. */
  schedules?: { id: string; effectiveFrom: Date; effectiveTo: Date | null }[];
  expiryDate?: Date | null;
  customerOwner?: string;
  policyMissing?: boolean;
  /** MODULE 10 item 8 — the company's own claim answering period on its agreement in force. */
  agreementClaimResponseDays?: number | null;
  /** The office's durations row «claim_followup_insurer_response»; `null` ⟶ none in force. */
  officePeriod?: { durationValue: number } | null;
}

function makeDeps(opts: Opts = {}) {
  const schedules = opts.schedules ?? [
    { id: 'sched-v1', effectiveFrom: INCEPTION, effectiveTo: ENDORSED_AT },
    { id: 'sched-v2', effectiveFrom: ENDORSED_AT, effectiveTo: null },
  ];
  const expiryDate = opts.expiryDate === undefined ? EXPIRY : opts.expiryDate;

  const policyRow = policyFixture({ expiryDate, schedules });

  const stored: Record<string, unknown>[] = [];
  // Mutable claim state the engine mock advances, so a follow-up `findById`
  // reflects it (matching the real atomic writes).
  const claimState = {
    status: 'REPORTED' as string,
    statusBeforeModule10: null as string | null,
    history: [] as Record<string, unknown>[],
    documents: [] as Record<string, unknown>[],
    followUpAlerts: [] as Record<string, unknown>[],
    settlement: null as Record<string, unknown> | null,
    companyDecisions: [] as Record<string, unknown>[],
    closedReason: null as string | null,
    discardedAt: null as Date | null,
    discardedByUserId: null as string | null,
    discardedReason: null as string | null,
  };

  const claimRepo = {
    createNotification: vi
      .fn()
      .mockImplementation(
        (
          claim: Record<string, unknown>,
          tp: Record<string, unknown> | null,
        ) => {
          const row = {
            id: 'claim-1',
            classification: 'HIGHLY_CONFIDENTIAL',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...claim,
          };
          stored.push(row);
          // The real repository writes the opening history row with `toStatus: created.status`,
          // and the schema default is REPORTED from module 10 on.
          claimState.history.push({
            fromStatus: null,
            toStatus: 'REPORTED',
            changedByUserId: claim.notifiedByUserId,
            changedAt: new Date(),
          });
          return Promise.resolve({
            claim: { ...row, status: 'REPORTED' },
            thirdParty: tp
              ? {
                  id: tp.id,
                  claimId: 'claim-1',
                  fullName: tp.fullName ?? null,
                  contactDetailsEnc: tp.contactDetailsEnc ?? null,
                  subrogationRecoveryFlag: tp.subrogationRecoveryFlag ?? false,
                }
              : null,
          });
        },
      ),
    attachDocuments: vi.fn().mockImplementation(
      (
        claimId: string,
        docs: {
          docType: string;
          classification: string;
          fileName: string;
          storageRef: string;
          uploadedByUserId: string;
        }[],
      ) => {
        const created = docs.map((doc, i) => {
          const document = {
            id: `doc-${claimState.documents.length + i + 1}`,
            category: 'CLAIM',
            classification: doc.classification,
            fileName: doc.fileName,
            storageRef: doc.storageRef,
            versionNumber: 1,
            uploadedByUserId: doc.uploadedByUserId,
            createdAt: new Date(),
          };
          const link = {
            id: `cd-${claimState.documents.length + i + 1}`,
            claimId,
            documentId: document.id,
            docType: doc.docType,
            document,
          };
          claimState.documents.push(link);
          return link;
        });
        return Promise.resolve(created);
      },
    ),
    recordStatusHistory: vi
      .fn()
      .mockImplementation(
        (input: {
          claimId: string;
          fromStatus: string;
          toStatus: string;
          changedByUserId: string;
        }) => {
          if (claimState.history.every((h) => h.toStatus !== input.toStatus)) {
            claimState.history.push({
              fromStatus: input.fromStatus,
              toStatus: input.toStatus,
              changedByUserId: input.changedByUserId,
              changedAt: new Date(),
            });
          }
          return Promise.resolve(undefined);
        },
      ),
    findById: vi.fn().mockImplementation(() => {
      const row = stored[stored.length - 1];
      if (!row) return Promise.resolve(null);
      return Promise.resolve(
        claimRow({
          ...row,
          status: claimState.status,
          statusBeforeModule10: claimState.statusBeforeModule10,
          closedReason: claimState.closedReason,
          discardedAt: claimState.discardedAt,
          discardedByUserId: claimState.discardedByUserId,
          discardedReason: claimState.discardedReason,
          policy: policyRow,
          thirdParty: row.isThirdPartyInvolved
            ? {
                id: 'tp-1',
                fullName: 'Third Party',
                contactDetailsEnc: 'enc:xxx',
                subrogationRecoveryFlag: false,
              }
            : null,
          documents: claimState.documents,
          followUpAlerts: claimState.followUpAlerts,
          settlement: claimState.settlement,
          companyDecisions: claimState.companyDecisions,
          statusHistory: claimState.history,
        }),
      );
    }),
    findManyByPolicyId: vi.fn().mockResolvedValue([]),
    findManyByCustomerId: vi.fn().mockResolvedValue([]),
    findManyForActor: vi.fn().mockResolvedValue([]),
    countForActor: vi.fn().mockResolvedValue(0),
    // MESSAGE 66 §4 — owner decision 166's strip needs a count per stage.
    countByStatusForActor: vi.fn().mockResolvedValue({}),
    /*
     * MODULE 10 — THE WRITERS THE OFFICE NO LONGER REACHES. The repository still carries them
     * (the rows they wrote stay readable), and they are mocked here for ONE reason: so that a
     * test can assert the closed methods call NONE of them. A method missing from this object
     * would make «was not called» pass because there was nothing to call.
     */
    recordRegistration: vi.fn(),
    recordAdjusterProgress: vi.fn(),
    createSettlement: vi.fn(),
    recordSettlementSecondApproval: vi.fn(),
    confirmSettlementPayment: vi.fn(),
    // Process 27 — the follow-up sweep. Default: nothing to do.
    findClaimsAwaitingInsurerResponse: vi.fn().mockResolvedValue([]),
    findOpenFollowUpAlertsForRespondedClaims: vi.fn().mockResolvedValue([]),
    raiseFollowUpAlert: vi.fn().mockImplementation((claimId: string) =>
      Promise.resolve({
        created: true,
        alert: {
          id: `fa-${claimId}`,
          claimId,
          triggeredAt: new Date(),
          resolvedAt: null,
        },
      }),
    ),
    resolveFollowUpAlert: vi.fn().mockResolvedValue(1),
    // The discard's status-conditional write: one winner.
    discard: vi
      .fn()
      .mockImplementation(
        (
          _id: string,
          input: { discardedByUserId: string; discardedReason: string },
        ) => {
          if (claimState.discardedAt !== null) {
            return Promise.resolve({ discarded: false });
          }
          claimState.discardedAt = new Date();
          claimState.discardedByUserId = input.discardedByUserId;
          claimState.discardedReason = input.discardedReason.trim();
          return Promise.resolve({ discarded: true });
        },
      ),
  };

  const policyRepo = {
    findById: vi.fn().mockResolvedValue(opts.policyMissing ? null : policyRow),
  };

  const customerRepo = {
    findById: vi.fn().mockResolvedValue({
      id: 'cus-1',
      ownerUserId: opts.customerOwner ?? 'clm-1',
    }),
  };

  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const encryption = {
    encrypt: vi.fn().mockResolvedValue('enc:xxx'),
    decrypt: vi.fn(),
  };
  // Process 29 — the Loss Ratio recompute a closure triggers. Default: the
  // policy has no RenewalCase, so it is a no-op.
  const lossRatio = {
    recomputeForPolicy: vi
      .fn()
      .mockResolvedValue({ recomputed: false, reason: 'no-renewal-case' }),
  };
  // The workflow engine — moves the claim's in-memory status + persists the
  // transition `data` scalars so a follow-up `findById` reflects the atomic
  // write the real engine performs.
  const workflow = {
    transition: vi
      .fn()
      .mockImplementation(
        (p: { toStatus: string; data?: Record<string, unknown> }) => {
          claimState.status = p.toStatus;
          if (p.data && 'closedReason' in p.data) {
            claimState.closedReason = p.data.closedReason as string | null;
          }
          return Promise.resolve({ id: 'claim-1', status: p.toStatus });
        },
      ),
  };

  // The SHARED double, not a local `mockResolvedValue(null)`. MODULE 10 — no method of this
  // service reaches it any longer (the settlement's second approval was the one caller); it is
  // still a constructor parameter, so it is still handed in.
  const dutySegregation = segregatedOfficeDutySegregation();

  // NOTHING IS IN THE BLOCKED RETENTION PHASE (batch 5 group 7c). MODULE 10 — likewise no longer
  // read by this service: the one write it stood in front of is closed.
  const archive = {
    blockedExclusionFor: vi.fn().mockResolvedValue(null),
  };

  const users = {
    displayNamesForUserIds: vi
      .fn()
      .mockResolvedValue(new Map<string, string>()),
  };

  /*
   * 🔴 THE WORKING CALENDAR — owner decision 200, message 73 row 13. A sweep resolves whose
   * working days it is counting on before it computes a deadline.
   *
   * ⚠️ THE STUB ANSWERS THE WEEK THESE TESTS WERE WRITTEN AGAINST (Friday+Saturday, no holidays),
   * which is why every figure in this file still holds: what changed is that the week is now a
   * question the product asks rather than a constant it assumed.
   */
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

  /*
   * MODULE 10 item 8 — the two sources of a new claim's answering period. By DEFAULT the company's
   * agreement names none and the office's durations row says 9: the state every test that is not
   * about the period runs in.
   */
  const follow = {
    agreementClaimResponseDays: vi
      .fn()
      .mockResolvedValue(opts.agreementClaimResponseDays ?? null),
    markLate: vi.fn().mockResolvedValue(undefined),
  };
  const slaPolicies = {
    findActiveFor: vi
      .fn()
      .mockResolvedValue(
        opts.officePeriod === undefined
          ? { durationValue: 9 }
          : opts.officePeriod,
      ),
  };

  const service = new ClaimService(
    claimRepo as unknown as ClaimRepository,
    policyRepo as unknown as PolicyRepository,
    customerRepo as unknown as CustomerRepository,
    audit as unknown as AuditService,
    workflow as unknown as WorkflowTransitionService,
    encryption as unknown as EncryptionService,
    lossRatio as unknown as LossRatioService,
    dutySegregation,
    archive as unknown as RetentionArchiveRepository,
    /*
     * ⚠️ MESSAGE 66 §4 — resolving «who moved this claim» into a NAME for the stage trail. An
     * EMPTY map by default, which is the honest stub: every assertion in this file is about a
     * refusal, a figure or a transition, and none is about a name, so a stub that invented one
     * would make `changedByName` look resolved where the service had not been asked to resolve
     * it. `claims.spec.ts` (Playwright) is where the name on the screen is asserted.
     */
    users as unknown as UserRepository,
    calendars as unknown as WorkingCalendarService,
    follow as unknown as ClaimFollowRepository,
    slaPolicies as unknown as SlaPolicyRepository,
  );

  /** Every hand-built collaborator, for «NOTHING was touched» assertions. */
  const collaborators: Record<string, Record<string, unknown>> = {
    claimRepo,
    policyRepo,
    customerRepo,
    audit,
    workflow,
    encryption,
    lossRatio,
    archive,
    users,
    calendars,
    follow,
    slaPolicies,
  };

  return {
    service,
    claimRepo,
    policyRepo,
    customerRepo,
    audit,
    workflow,
    encryption,
    lossRatio,
    claimState,
    archive,
    calendars,
    follow,
    slaPolicies,
    collaborators,
  };
}

type Deps = ReturnType<typeof makeDeps>;

/** Forget every call made so far, on every collaborator — implementations kept. */
function forgetCalls(deps: Deps): void {
  for (const collaborator of Object.values(deps.collaborators)) {
    for (const member of Object.values(collaborator)) {
      if (vi.isMockFunction(member)) member.mockClear();
    }
  }
}

/** The names of every collaborator method that was called — `[]` means nothing was touched. */
function touched(deps: Deps): string[] {
  const out: string[] = [];
  for (const [name, collaborator] of Object.entries(deps.collaborators)) {
    for (const [method, member] of Object.entries(collaborator)) {
      if (vi.isMockFunction(member) && member.mock.calls.length > 0) {
        out.push(`${name}.${method}`);
      }
    }
  }
  return out;
}

/** A claim reported through the real `notify`, then put in `status` — every call forgotten. */
async function claimIn(status: string, opts: Opts = {}): Promise<Deps> {
  const deps = makeDeps(opts);
  await deps.service.notify({ ...BASE_DTO }, claims());
  deps.claimState.status = status;
  forgetCalls(deps);
  return deps;
}

const BASE_DTO: NotifyClaimDto = {
  policyId: 'pol-1',
  lossDate: '2026-03-15',
  causeOfLoss: 'Storm damage to the warehouse roof.',
  lossLocation: 'Unit 4, Sahab Industrial Estate',
  estimatedLoss: '20000.000',
};

describe('ClaimService.notify', () => {
  it('creates a claim at REPORTED and resolves coverage to the schedule version in force on the loss date', async () => {
    const { service, claimRepo, audit, workflow } = makeDeps();

    const view = await service.notify({ ...BASE_DTO }, claims());

    expect(view.status).toBe('REPORTED');
    expect(view.estimatedLoss).toBe('20000.000');
    expect(view.isThirdPartyInvolved).toBe(false);
    expect(view.isLargeClaim).toBe(false);
    expect(view.coverage?.scheduleId).toBe('sched-v1'); // NOT the current v2
    expect(view.coverageResolvedAtLossDate).toBe(true);
    expect(view.statusHistory).toHaveLength(1);
    expect(view.statusHistory[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'REPORTED',
      changedByUserId: 'clm-1',
    });
    // Initial creation — the schema default, never an engine transition.
    expect(workflow.transition).not.toHaveBeenCalled();

    const created = claimRepo.createNotification.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(created.notifiedByUserId).toBe('clm-1');
    expect((created.estimatedLoss as Prisma.Decimal).toString()).toBe('20000');

    const claimAudit = audit.record.mock.calls.find(
      (c) => (c[0] as { entityType: string }).entityType === 'Claim',
    );
    expect(claimAudit).toBeDefined();
    expect(
      (claimAudit?.[0] as { afterValue: Record<string, unknown> }).afterValue,
    ).toMatchObject({ coverageScheduleId: 'sched-v1', status: 'REPORTED' });
  });

  it('resolves a loss after the endorsement to the current open version', async () => {
    const { service, claimRepo } = makeDeps();
    // after ENDORSED_AT (2026-06-01), before "today"
    const view = await service.notify(
      { ...BASE_DTO, lossDate: '2026-07-15' },
      claims(),
    );
    expect(view.coverage?.scheduleId).toBe('sched-v2');
    expect(claimRepo.createNotification).toHaveBeenCalledOnce();
  });

  it('flags a large claim at or above the drafted threshold', async () => {
    const { service } = makeDeps();
    const view = await service.notify(
      { ...BASE_DTO, estimatedLoss: '25000.000' },
      claims(),
    );
    expect(view.isLargeClaim).toBe(true);
  });

  it('422 when the loss predates cover inception', async () => {
    const { service, claimRepo } = makeDeps();
    await expect(
      service.notify({ ...BASE_DTO, lossDate: '2025-12-15' }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(claimRepo.createNotification).not.toHaveBeenCalled();
  });

  it('422 when the loss is on or after the policy expiry (open schedule row notwithstanding)', async () => {
    const { service } = makeDeps();
    await expect(
      service.notify({ ...BASE_DTO, lossDate: '2027-02-01' }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422 when the policy has not been issued (no schedule)', async () => {
    const { service } = makeDeps({ schedules: [] });
    await expect(
      service.notify({ ...BASE_DTO }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422 when the estimated loss is zero', async () => {
    const { service } = makeDeps();
    await expect(
      service.notify({ ...BASE_DTO, estimatedLoss: '0' }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422 when the loss date is in the future', async () => {
    const { service } = makeDeps();
    await expect(
      service.notify({ ...BASE_DTO, lossDate: '2999-01-01' }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('records a third party: encrypts the contact details and audits the child row', async () => {
    const { service, claimRepo, encryption, audit } = makeDeps();
    const view = await service.notify(
      {
        ...BASE_DTO,
        isThirdPartyInvolved: true,
        thirdParty: {
          fullName: 'Ms Rana Odeh',
          contactDetails: '+962 7 9000 0000',
          subrogationRecoveryFlag: true,
        },
      },
      claims(),
    );
    expect(view.isThirdPartyInvolved).toBe(true);
    expect(view.thirdParty?.fullName).toBe('Third Party');
    expect(encryption.encrypt).toHaveBeenCalledOnce();
    const tpArg = claimRepo.createNotification.mock.calls[0][1] as Record<
      string,
      unknown
    >;
    expect(tpArg.contactDetailsEnc).toBe('enc:xxx');
    expect(tpArg.subrogationRecoveryFlag).toBe(true);
    const tpAudit = audit.record.mock.calls.find(
      (c) =>
        (c[0] as { entityType: string }).entityType === 'ThirdPartyClaimant',
    );
    expect(tpAudit).toBeDefined();
    expect(
      (tpAudit?.[0] as { afterValue: Record<string, unknown> }).afterValue,
    ).toMatchObject({ hasContactDetails: true, subrogationRecoveryFlag: true });
    // the plaintext never reaches the audit trail
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('Rana Odeh');
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('7 9000');
  });

  it('422 when thirdParty details are supplied without the involvement flag', async () => {
    const { service } = makeDeps();
    await expect(
      service.notify(
        {
          ...BASE_DTO,
          thirdParty: { fullName: 'Someone' },
        },
        claims(),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('does not encrypt anything when the third party has no contact details', async () => {
    const { service, encryption, claimRepo } = makeDeps();
    await service.notify({ ...BASE_DTO, isThirdPartyInvolved: true }, claims());
    expect(encryption.encrypt).not.toHaveBeenCalled();
    const tpArg = claimRepo.createNotification.mock.calls[0][1] as Record<
      string,
      unknown
    >;
    expect(tpArg.contactDetailsEnc).toBeNull();
  });

  it('NotFound when the caller cannot see the policy owner', async () => {
    const { service } = makeDeps({ customerOwner: 'someone-else' });
    await expect(
      service.notify({ ...BASE_DTO }, sales()),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  /*
   * MODULE 10 item 7 (decision 223/3) — THE RESPONSIBLE EMPLOYEE IS THE ONE WHO REPORTED IT, until
   * someone holding the code passes it on with a reason.
   */
  it('stamps the reporting employee as the responsible one', async () => {
    const { service, claimRepo } = makeDeps();

    const view = await service.notify({ ...BASE_DTO }, claims());

    const created = claimRepo.createNotification.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(created.responsibleUserId).toBe('clm-1');
    expect(view.follow.responsible).toEqual({ userId: 'clm-1', name: null });
    expect(view.follow.responsibleChanges).toEqual([]);
  });

  it('and it is the ACTOR, not the customer’s owner or a fixed account', async () => {
    // A sales officer reporting a claim on a customer they own is responsible for it — the
    // claims officer is not stamped by default.
    const { service, claimRepo } = makeDeps({ customerOwner: 'sales-9' });

    await service.notify({ ...BASE_DTO }, sales());

    const created = claimRepo.createNotification.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(created.responsibleUserId).toBe('sales-9');
    expect(created.notifiedByUserId).toBe('sales-9');
  });

  /*
   * MODULE 10 item 8 — THE PERIOD A NEW CLAIM BEGINS WITH, AND WHOSE IT IS. The company's own
   * (`InsurerAgreement.claimResponseDays`) where its agreement in force carries one; otherwise the
   * office's durations row. ⛔ No figure lives in the code.
   */
  describe('the company’s answering period (module 10 item 8)', () => {
    it('takes the company’s agreement period OVER the office’s', async () => {
      const { service, claimRepo, follow, slaPolicies } = makeDeps({
        agreementClaimResponseDays: 5,
        officePeriod: { durationValue: 12 },
      });

      const view = await service.notify({ ...BASE_DTO }, claims());

      // Asked for THIS policy's company, by id.
      expect(follow.agreementClaimResponseDays).toHaveBeenCalledWith('ins-1');
      const created = claimRepo.createNotification.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(created.followUpAlertThresholdDays).toBe(5);
      expect(created.responsePeriodSource).toBe('AGREEMENT');
      // The office's row is not even read: the company's own figure settled it.
      expect(slaPolicies.findActiveFor).not.toHaveBeenCalled();
      expect(view.followUpAlertThresholdDays).toBe(5);
      expect(view.follow.responsePeriodDays).toBe(5);
      expect(view.follow.responsePeriodSource).toBe('AGREEMENT');
    });

    it('takes the office’s period when the company’s agreement names none', async () => {
      const { service, claimRepo, slaPolicies } = makeDeps({
        agreementClaimResponseDays: null,
        officePeriod: { durationValue: 12 },
      });

      const view = await service.notify({ ...BASE_DTO }, claims());

      // The durations row «claim follow-up: the company has not answered», whole-process.
      expect(slaPolicies.findActiveFor).toHaveBeenCalledWith(
        'claim_followup_insurer_response',
        null,
      );
      const created = claimRepo.createNotification.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(created.followUpAlertThresholdDays).toBe(12);
      expect(created.responsePeriodSource).toBe('OFFICE');
      expect(view.follow.responsePeriodDays).toBe(12);
      expect(view.follow.responsePeriodSource).toBe('OFFICE');
    });

    it('an agreement period below one day is not a period — the office’s is used', async () => {
      const { service, claimRepo } = makeDeps({
        agreementClaimResponseDays: 0,
        officePeriod: { durationValue: 12 },
      });

      await service.notify({ ...BASE_DTO }, claims());

      const created = claimRepo.createNotification.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(created.followUpAlertThresholdDays).toBe(12);
      expect(created.responsePeriodSource).toBe('OFFICE');
    });

    it('refuses SLA_POLICY_NOT_IN_FORCE when NEITHER names one — and creates nothing', async () => {
      const { service, claimRepo, audit } = makeDeps({
        agreementClaimResponseDays: null,
        officePeriod: null,
      });

      expect(
        await refusalCodeOfRejection(service.notify({ ...BASE_DTO }, claims())),
      ).toBe('SLA_POLICY_NOT_IN_FORCE');

      // ⛔ No fall-back figure in the code: with no period there is no claim.
      expect(claimRepo.createNotification).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('and a company’s own period needs no office row at all', async () => {
      const { service, claimRepo } = makeDeps({
        agreementClaimResponseDays: 7,
        officePeriod: null,
      });

      await service.notify({ ...BASE_DTO }, claims());

      const created = claimRepo.createNotification.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(created.followUpAlertThresholdDays).toBe(7);
      expect(created.responsePeriodSource).toBe('AGREEMENT');
    });
  });

  it('the new claim’s follow facts: with which company, nothing sent, next step «send to the company»', async () => {
    const { service } = makeDeps();

    const view = await service.notify({ ...BASE_DTO }, claims());

    expect(view.follow).toMatchObject({
      insurerId: 'ins-1',
      insurerLegalName: 'Test Insurance Co',
      insurerLegalNameAr: 'شركة التأمين التجريبية',
      statusBeforeModule10: null,
      sentToCompanyOn: null,
      papersCompleteOn: null,
      late: false,
      lateSince: null,
      daysWaiting: null,
      decisions: [],
      decisionInForce: null,
      notices: [],
      customerToldOfDecisionInForce: false,
      closedReason: null,
      nextStep: 'SEND_TO_COMPANY',
    });
  });
});

describe('ClaimService reads', () => {
  it('get: coverageResolvedAtLossDate is false (not an error) when the policy was cancelled forward after notification', async () => {
    // policy schedule now closes at 2026-05-01; the claim's loss is 2026-06-10
    const { service, claimRepo } = makeDeps();
    // notify while cover was open
    await service.notify({ ...BASE_DTO, lossDate: '2026-06-10' }, claims());
    // simulate a later cancellation closing the only version before the loss
    claimRepo.findById.mockImplementationOnce(() =>
      Promise.resolve(
        claimRow({
          lossDate: new Date('2026-06-10T00:00:00.000Z'),
          policy: policyFixture({
            status: 'CANCELLED',
            schedules: [
              {
                id: 'sched-v1',
                effectiveFrom: INCEPTION,
                effectiveTo: new Date('2026-05-01T00:00:00.000Z'),
              },
            ],
          }),
        }),
      ),
    );
    const view = await service.get('claim-1', claims());
    expect(view.coverage).toBeNull();
    expect(view.coverageResolvedAtLossDate).toBe(false);
  });

  it('list: 422 when BOTH scopes are given — they are different questions', async () => {
    const { service } = makeDeps();
    await expect(
      service.list({ policyId: 'pol-1', customerId: 'cus-1' }, claims()),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('list by policyId enforces policy visibility then returns rows', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({ policyId: 'pol-1' }, claims());
    expect(claimRepo.findManyByPolicyId).toHaveBeenCalledWith('pol-1');
  });

  it('list with NO scope is the queue, not a 422 — the gap this closes', async () => {
    // It used to throw here, which is precisely why a CLAIMS_OFFICER had no
    // screen: there was no way to ask "what claims am I responsible for".
    const { service, claimRepo } = makeDeps();
    const page = await service.list({}, claims());
    expect(claimRepo.findManyForActor).toHaveBeenCalled();
    expect(page).toMatchObject({ items: [], total: 0, page: 0 });
  });

  it('queue: a cross-owner role reaches the whole book (ownerUserId null)', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({}, claims({ roles: ['CLAIMS_OFFICER'] }));
    expect(claimRepo.findManyForActor).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUserId: null }),
      expect.anything(),
    );
  });

  it('queue: any other role is pinned to customers it owns', async () => {
    // The visibility rule is the SAME one the scoped branches enforce per row;
    // expressing it as a query filter is what makes it safe to paginate.
    const { service, claimRepo } = makeDeps();
    await service.list(
      {},
      claims({ id: 'sales-9', roles: ['SALES_RELATIONSHIP_OFFICER'] }),
    );
    expect(claimRepo.findManyForActor).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUserId: 'sales-9' }),
      expect.anything(),
    );
  });

  it('queue: the count runs on the same filter as the page', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({ status: 'SETTLED', alertOpen: 'true' }, claims());
    const [pageFilter] = claimRepo.findManyForActor.mock.calls[0] as [
      Record<string, unknown>,
    ];
    const [countFilter] = claimRepo.countForActor.mock.calls[0] as [
      Record<string, unknown>,
    ];
    expect(countFilter).toEqual(pageFilter);
    expect(pageFilter).toMatchObject({ status: 'SETTLED', alertOpen: true });
  });

  it('queue: alertOpen is only true for the literal string "true"', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({ alertOpen: 'false' }, claims());
    expect(claimRepo.findManyForActor).toHaveBeenCalledWith(
      expect.objectContaining({ alertOpen: false }),
      expect.anything(),
    );
  });

  it('queue: the audit row names the SCOPE and carries no claim content', async () => {
    const { service, audit } = makeDeps();
    audit.record.mockClear();
    await service.list({}, claims());
    const read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    )?.[0] as { entityId: string; afterValue: Record<string, unknown> };
    expect(read.entityId).toBe('queue:book-wide');
    expect(read.afterValue).toMatchObject({ view: 'claims-queue' });
    // ids and counts only — never a cause of loss or a claimant name.
    expect(JSON.stringify(read.afterValue)).not.toMatch(
      /causeOfLoss|lossLocation/,
    );
  });

  it('the scoped branches return the SAME envelope as the queue', async () => {
    const { service } = makeDeps();
    const scoped = await service.list({ policyId: 'pol-1' }, claims());
    expect(scoped).toMatchObject({ items: [], total: 0 });
    expect(Array.isArray(scoped.items)).toBe(true);
  });

  it('get: records a sensitive-data-access READ audit (ids only, no claim content)', async () => {
    const { service, audit } = makeDeps();
    await service.notify({ ...BASE_DTO }, claims());
    audit.record.mockClear();
    await service.get('claim-1', claims());
    const read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    );
    expect(read).toBeDefined();
    const entry = read?.[0] as {
      entityType: string;
      isSensitiveDataAccess: boolean;
      afterValue: Record<string, unknown>;
    };
    expect(entry.entityType).toBe('Claim');
    expect(entry.isSensitiveDataAccess).toBe(true);
    expect(entry.afterValue).toEqual({
      claimId: 'claim-1',
      policyId: 'pol-1',
      customerId: 'cus-1',
    });
    // no free text
    expect(JSON.stringify(entry.afterValue)).not.toMatch(
      /storm|warehouse|Sahab/i,
    );
  });

  it('list: flags the READ sensitive only when it returned a claim', async () => {
    const { service, claimRepo, audit } = makeDeps();

    await service.list({ policyId: 'pol-1' }, claims()); // findManyByPolicyId -> []
    let read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    );
    expect(
      (read?.[0] as { isSensitiveDataAccess: boolean }).isSensitiveDataAccess,
    ).toBe(false);
    expect((read?.[0] as { entityType: string }).entityType).toBe('Policy');

    audit.record.mockClear();
    const row = (id: string) =>
      claimRow({ id, estimatedLoss: new Prisma.Decimal('1000') });
    claimRepo.findManyByCustomerId.mockResolvedValueOnce([
      row('claim-a'),
      row('claim-b'),
    ]);
    await service.list({ customerId: 'cus-1' }, claims());
    read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    );
    const entry = read?.[0] as {
      entityType: string;
      isSensitiveDataAccess: boolean;
      afterValue: { count: number; claimIds: string[] };
    };
    expect(entry.entityType).toBe('Customer');
    expect(entry.isSensitiveDataAccess).toBe(true);
    expect(entry.afterValue.count).toBe(2);
    expect(entry.afterValue.claimIds).toEqual(['claim-a', 'claim-b']);
  });

  /*
   * MODULE 10 — «كل المفتوحين» IS THE FIVE LIGHT STATES BEFORE CLOSED. The queue's default stage
   * hands the repository that set; none of the eight older words is in it, because no claim is
   * in one.
   */
  it('queue: the default stage is every OPEN light state — and no older word', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({}, claims());
    const [filter] = claimRepo.findManyForActor.mock.calls[0] as [
      { statusIn?: string[] },
    ];
    expect(filter.statusIn).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_ASKED_FOR_PAPERS',
      'COMPANY_DECIDED',
      'CUSTOMER_TOLD',
    ]);
  });

  it('queue: a named stage filters to that one state', async () => {
    const { service, claimRepo } = makeDeps();
    await service.list({ stage: 'COMPANY_DECIDED' }, claims());
    const [filter] = claimRepo.findManyForActor.mock.calls[0] as [
      { statusIn?: string[]; status?: string },
    ];
    expect(filter.status).toBe('COMPANY_DECIDED');
    expect(filter.statusIn).toBeUndefined();
  });

  it('queue: every user a page of claims names is resolved in ONE lookup — the responsible employee included', async () => {
    const { service, claimRepo, collaborators } = makeDeps();
    claimRepo.findManyForActor.mockResolvedValueOnce([
      claimRow({
        id: 'claim-a',
        responsibleUserId: 'emp-7',
        statusHistory: [
          {
            fromStatus: null,
            toStatus: 'REPORTED',
            changedByUserId: 'emp-3',
            changedAt: new Date(),
          },
        ],
      }),
      claimRow({ id: 'claim-b', responsibleUserId: 'emp-8' }),
    ]);
    const lookup = collaborators.users.displayNamesForUserIds as ReturnType<
      typeof vi.fn
    >;
    lookup.mockResolvedValueOnce(
      new Map([
        ['emp-7', 'Layla Haddad'],
        ['emp-3', 'Omar Nasser'],
      ]),
    );

    const page = await service.list({}, claims());

    expect(lookup).toHaveBeenCalledOnce();
    expect([...(lookup.mock.calls[0][0] as string[])].sort()).toEqual([
      'emp-3',
      'emp-7',
      'emp-8',
    ]);
    expect(page.items[0].follow.responsible).toEqual({
      userId: 'emp-7',
      name: 'Layla Haddad',
    });
    expect(page.items[0].statusHistory[0].changedByName).toBe('Omar Nasser');
    // A user the lookup did not return is `null`, never an id standing in for a name.
    expect(page.items[1].follow.responsible).toEqual({
      userId: 'emp-8',
      name: null,
    });
  });

  /*
   * MODULE 10 — A CLAIM SETTLED BEFORE THE CHANGE. The migration mapped it to «company decided»
   * and kept the word it had; its settlement stays READABLE, and no decision «as it arrived» is on
   * record — so the next step is to record one, not to tell the customer of a decision nobody
   * wrote down.
   */
  it('get: a claim settled before module 10 keeps its settlement readable, and asks for the decision as it arrived', async () => {
    const { service, claimRepo } = makeDeps();
    claimRepo.findById.mockResolvedValueOnce(
      claimRow({
        status: 'COMPANY_DECIDED',
        statusBeforeModule10: 'SETTLED',
        responsibleUserId: null,
        responsePeriodSource: null,
        settlement: {
          id: 'settlement-1',
          claimId: 'claim-1',
          estimatedLoss: new Prisma.Decimal('20000'),
          approvedAmount: new Prisma.Decimal('17500'),
          deductible: new Prisma.Decimal('2500'),
          netSettlement: new Prisma.Decimal('15000'),
          brokerProcessedPayment: false,
          approvedByUserId: 'clm-1',
          secondApproverUserId: null,
          combinedDutyAct: null,
          clientPaymentConfirmedAt: null,
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
        },
      }),
    );

    const view = await service.get('claim-1', claims());

    expect(view.status).toBe('COMPANY_DECIDED');
    expect(view.settlement).toMatchObject({
      approvedAmount: '17500.000',
      deductible: '2500.000',
      netSettlement: '15000.000',
    });
    expect(view.follow.statusBeforeModule10).toBe('SETTLED');
    // Nobody is guessed: a claim from before the change names no responsible employee.
    expect(view.follow.responsible).toBeNull();
    expect(view.follow.responsePeriodSource).toBeNull();
    expect(view.follow.decisionInForce).toBeNull();
    expect(view.follow.nextStep).toBe('RECORD_DECISION_AS_ARRIVED');
  });

  it('get: while the company holds the claim, the view counts the days since it was sent and says whether it is late', async () => {
    const { service, claimRepo } = makeDeps();
    const sent = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000);
    const lateSince = new Date(Date.now() - 24 * 60 * 60 * 1000);
    claimRepo.findById.mockResolvedValue(
      claimRow({
        status: 'SENT_TO_COMPANY',
        sentToCompanyOn: sent,
        lateSince,
      }),
    );

    const view = await service.get('claim-1', claims());

    expect(view.follow.daysWaiting).toBe(12);
    expect(view.follow.late).toBe(true);
    expect(view.follow.lateSince).toEqual(lateSince);
    expect(view.follow.nextStep).toBe('AWAIT_COMPANY');
    expect(view.followUp.awaitingInsurerResponse).toBe(true);
  });

  it('get: a company that ASKED FOR PAPERS has answered — the claim is not «late», whatever the stamp says', async () => {
    const { service, claimRepo } = makeDeps();
    claimRepo.findById.mockResolvedValue(
      claimRow({
        status: 'COMPANY_ASKED_FOR_PAPERS',
        sentToCompanyOn: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        lateSince: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      }),
    );

    const view = await service.get('claim-1', claims());

    expect(view.follow.late).toBe(false);
    expect(view.follow.nextStep).toBe('COMPLETE_PAPERS');
    expect(view.followUp.awaitingInsurerResponse).toBe(false);
  });
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — THE SIX ACTS THAT ARE NO LONGER THE OFFICE'S WORK
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * «المطالبات مش شغل الوسيط». Registering a claim as a step of its own, recording the adjuster's
 * survey, submitting for assessment, deciding the assessment, recording a settlement and giving it
 * a second approval: each method stays DECLARED so the refusal has a name and the retired
 * permission code still gates something real, and each one ONLY THROWS.
 *
 * ⛔ «Only throws» is asserted as NOTHING TOUCHED — not one call on any collaborator: no read of
 * the claim, no repository write, no engine transition, no audit row. A refusal that first loaded
 * the claim would be an existence oracle for a route that does nothing; one that wrote an audit
 * row would be a write.
 *
 * These replace the 50 tests of the three old groups (`register`, «assessment (Process 26)»,
 * «settlement (Process 28)»), which described the behaviour this decision removed.
 */
describe('MODULE 10 — the six closed acts refuse by name and write nothing', () => {
  const REGISTER_DTO: RegisterClaimDto = {
    insurerClaimReference: 'INS-CLM-2026-0042',
    adjuster: { name: 'Cunningham Lindsey', firm: 'CL Loss Adjusters' },
  };

  type ClosedAct = (service: ClaimService, actor: AuthenticatedUser) => unknown;

  const CLOSED: readonly (readonly [string, string, ClosedAct])[] = [
    [
      'register',
      'CLAIM_REGISTRATION_REPLACED_BY_SEND',
      (s, a) => s.register('claim-1', { ...REGISTER_DTO }, a),
    ],
    [
      'recordAdjusterProgress',
      'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      (s, a) =>
        s.recordAdjusterProgress(
          'claim-1',
          { surveyCompletedAt: '2026-04-01T00:00:00.000Z' },
          a,
        ),
    ],
    [
      'submitForAssessment',
      'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      (s, a) => s.submitForAssessment('claim-1', a),
    ],
    [
      'decideAssessment',
      'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      (s, a) => s.decideAssessment('claim-1', { outcome: 'APPROVED' }, a),
    ],
    [
      'recordSettlement',
      'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
      (s, a) =>
        s.recordSettlement(
          'claim-1',
          { approvedAmount: '17500.000', deductible: '2500.000' },
          a,
        ),
    ],
    [
      'secondApproveSettlement',
      'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
      (s, a) => s.secondApproveSettlement('claim-1', a),
    ],
  ];

  /** Run a closed act and return what it threw — synchronously or as a rejection. */
  async function thrownBy(run: () => unknown): Promise<unknown> {
    try {
      await run();
    } catch (err) {
      return err;
    }
    return undefined;
  }

  it('there are exactly six, and the list above names each', () => {
    // Non-vacuity for the `it.each` blocks below: a row deleted from the table would otherwise
    // leave a closed act unasserted while the file still read as complete.
    expect(CLOSED.map(([name]) => name).sort()).toEqual([
      'decideAssessment',
      'recordAdjusterProgress',
      'recordSettlement',
      'register',
      'secondApproveSettlement',
      'submitForAssessment',
    ]);
  });

  it('non-vacuity: «nothing touched» CAN fail — a real act is seen by the same reading', async () => {
    // Without this, `touched()` returning `[]` for every act could be a helper that sees nothing.
    const deps = makeDeps();
    await deps.service.notify({ ...BASE_DTO }, claims());
    expect(touched(deps)).toEqual(
      expect.arrayContaining([
        'claimRepo.createNotification',
        'claimRepo.findById',
        'audit.record',
      ]),
    );
    forgetCalls(deps);
    expect(touched(deps)).toEqual([]);
  });

  it.each(CLOSED)(
    '%s refuses with %s (a 422 carrying the code and a sentence)',
    async (_name, code, act) => {
      const deps = await claimIn('REPORTED');

      const err = await thrownBy(() => act(deps.service, claims()));

      expect(err).toBeInstanceOf(UnprocessableEntityException);
      expect(refusalCodeOf(err)).toBe(code);
      const body = (err as UnprocessableEntityException).getResponse() as {
        message: string;
      };
      // The sentence says WHY, by the decision's number — a reader of the log can find the ruling.
      expect(body.message).toContain('«قرارات ٩ تشرين الأول» رقم ٤٣');
    },
  );

  it.each(CLOSED)(
    '%s writes NOTHING — no read, no repository write, no transition, no audit row',
    async (_name, _code, act) => {
      const deps = await claimIn('REPORTED');

      await thrownBy(() => act(deps.service, claims()));

      expect(touched(deps)).toEqual([]);
      // And the claim is exactly where it was.
      expect(deps.claimState.status).toBe('REPORTED');
      expect(deps.claimState.settlement).toBeNull();
      expect(deps.claimState.history.map((h) => h.toStatus)).toEqual([
        'REPORTED',
      ]);
    },
  );

  /*
   * In EVERY state, the older words included. A claim the migration somehow left on an old word
   * must not find one of these six still willing to move it — the old `settleCore` would have
   * taken an APPROVED claim to SETTLED.
   */
  it.each([
    'REPORTED',
    'SENT_TO_COMPANY',
    'COMPANY_ASKED_FOR_PAPERS',
    'COMPANY_DECIDED',
    'CUSTOMER_TOLD',
    'CLOSED',
    'NOTIFIED',
    'REGISTERED',
    'DOCUMENTATION_IN_PROGRESS',
    'UNDER_ASSESSMENT',
    'APPROVED',
    'PARTIALLY_APPROVED',
    'DECLINED',
    'SETTLED',
  ])('all six refuse a claim in %s, and touch nothing', async (status) => {
    const deps = await claimIn(status);
    for (const [name, code, act] of CLOSED) {
      const err = await thrownBy(() => act(deps.service, claims()));
      expect(refusalCodeOf(err), name).toBe(code);
    }
    expect(touched(deps)).toEqual([]);
    expect(deps.claimState.status).toBe(status);
  });

  it.each(CLOSED)(
    '%s gives the SAME refusal to a caller who cannot see the claim, and for a claim that does not exist',
    async (_name, code, act) => {
      // The old methods answered 404 here, after loading the claim. A closed act loads nothing, so
      // it cannot tell a hidden claim from a missing one from a visible one — no existence oracle.
      const hidden = await claimIn('REPORTED', {
        customerOwner: 'someone-else',
      });
      expect(
        refusalCodeOf(await thrownBy(() => act(hidden.service, sales()))),
      ).toBe(code);
      expect(touched(hidden)).toEqual([]);

      const empty = makeDeps(); // nothing was ever notified
      expect(
        refusalCodeOf(await thrownBy(() => act(empty.service, claims()))),
      ).toBe(code);
      expect(touched(empty)).toEqual([]);
    },
  );

  it('secondApproveSettlement refuses the same way WITH a combined-duty reason — a reason opens nothing', async () => {
    const deps = await claimIn('COMPANY_DECIDED');
    const err = await thrownBy(() =>
      deps.service.secondApproveSettlement(
        'claim-1',
        claims({ id: 'mgr-1', roles: ['BRANCH_DEPARTMENT_MANAGER'] }),
        'I am the only approver in this office today.',
      ),
    );
    expect(refusalCodeOf(err)).toBe('CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK');
    expect(touched(deps)).toEqual([]);
  });
});

describe('ClaimService.attachDocuments', () => {
  const PHOTO = {
    docType: 'photo' as const,
    classification: 'CONFIDENTIAL' as const,
    fileName: 'site-1.jpg',
    storageRef: 's3://claims/site-1.jpg',
  };

  /*
   * MODULE 10 — a paper may be noted from the day the claim is reported: the customer often
   * brings papers before the office sends anything. So the starting point is a REPORTED claim,
   * where it used to be a REGISTERED one.
   */
  it('files the documents on a claim that is only REPORTED, and audits each ClaimDocument (no fileName/storageRef)', async () => {
    const { service, claimRepo, audit } = await claimIn('REPORTED');

    const view = await service.attachDocuments(
      'claim-1',
      { documents: [{ ...PHOTO }, { ...PHOTO, docType: 'claim_form' }] },
      claims(),
    );

    expect(claimRepo.attachDocuments).toHaveBeenCalledOnce();
    expect(view.documents.map((d) => d.docType)).toEqual([
      'photo',
      'claim_form',
    ]);

    const docAudits = audit.record.mock.calls.filter(
      (c) => (c[0] as { entityType: string }).entityType === 'ClaimDocument',
    );
    expect(docAudits).toHaveLength(2);
    expect(JSON.stringify(docAudits)).not.toContain('site-1.jpg');
    expect(JSON.stringify(docAudits)).not.toContain('s3://');
  });

  /*
   * ⛔ ATTACHING A PAPER MOVES NO STATE. «Papers complete» is its own recorded date, written by a
   * person who knows the company holds them all (item 9). The old first-attach advance
   * (REGISTERED → DOCUMENTATION_IN_PROGRESS) is gone, and so is its history backfill.
   */
  it.each([
    'REPORTED',
    'SENT_TO_COMPANY',
    'COMPANY_ASKED_FOR_PAPERS',
    'COMPANY_DECIDED',
    'CUSTOMER_TOLD',
  ])(
    'attaching to a %s claim files the paper and moves NO state',
    async (status) => {
      const { service, claimRepo, workflow, claimState } =
        await claimIn(status);

      const view = await service.attachDocuments(
        'claim-1',
        { documents: [{ ...PHOTO }] },
        claims(),
      );

      expect(view.documents).toHaveLength(1);
      expect(view.status).toBe(status);
      expect(claimState.status).toBe(status);
      expect(workflow.transition).not.toHaveBeenCalled();
      expect(claimRepo.recordStatusHistory).not.toHaveBeenCalled();
      expect(view.statusHistory.map((h) => h.toStatus)).toEqual(['REPORTED']);
    },
  );

  it('and a SECOND attach moves none either', async () => {
    const { service, workflow, claimRepo } = await claimIn('SENT_TO_COMPANY');
    await service.attachDocuments(
      'claim-1',
      { documents: [{ ...PHOTO }] },
      claims(),
    );
    const view = await service.attachDocuments(
      'claim-1',
      { documents: [{ ...PHOTO, docType: 'invoice', fileName: 'inv.pdf' }] },
      claims(),
    );
    expect(view.documents).toHaveLength(2);
    expect(view.status).toBe('SENT_TO_COMPANY');
    expect(workflow.transition).not.toHaveBeenCalled();
    expect(claimRepo.recordStatusHistory).not.toHaveBeenCalled();
  });

  it('refuses a CLOSED claim with CLAIM_CLOSED_TAKES_NO_CHANGE and files nothing', async () => {
    const { service, claimRepo, audit } = await claimIn('CLOSED');

    expect(
      await refusalCodeOfRejection(
        service.attachDocuments(
          'claim-1',
          { documents: [{ ...PHOTO }] },
          claims(),
        ),
      ),
    ).toBe('CLAIM_CLOSED_TAKES_NO_CHANGE');

    expect(claimRepo.attachDocuments).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('computes the mandatory checklist per claim type (property line here) and documentationComplete', async () => {
    const { service } = await claimIn('REPORTED');
    // property line (BASE_DTO policy) -> mandatory: claim_form, photo, repair_estimate
    let view = await service.attachDocuments(
      'claim-1',
      {
        documents: [
          { ...PHOTO, docType: 'claim_form', fileName: 'form.pdf' },
          { ...PHOTO },
        ],
      },
      claims(),
    );
    expect(view.missingMandatoryDocuments).toEqual(['repair_estimate']);
    expect(view.documentationComplete).toBe(false);

    view = await service.attachDocuments(
      'claim-1',
      {
        documents: [
          { ...PHOTO, docType: 'repair_estimate', fileName: 'quote.pdf' },
        ],
      },
      claims(),
    );
    expect(view.missingMandatoryDocuments).toEqual([]);
    expect(view.documentationComplete).toBe(true);
  });

  it('422s a medical_report that is not HIGHLY_CONFIDENTIAL', async () => {
    const { service, claimRepo } = await claimIn('REPORTED');
    expect(
      await refusalCodeOfRejection(
        service.attachDocuments(
          'claim-1',
          {
            documents: [
              {
                ...PHOTO,
                docType: 'medical_report',
                classification: 'CONFIDENTIAL',
              },
            ],
          },
          claims(),
        ),
      ),
    ).toBe('CLAIM_MEDICAL_REPORT_NEEDS_TOP_CLASSIFICATION');
    expect(claimRepo.attachDocuments).not.toHaveBeenCalled();
  });

  it('accepts a HIGHLY_CONFIDENTIAL medical_report', async () => {
    const { service } = await claimIn('REPORTED');
    const view = await service.attachDocuments(
      'claim-1',
      {
        documents: [
          {
            ...PHOTO,
            docType: 'medical_report',
            classification: 'HIGHLY_CONFIDENTIAL',
          },
        ],
      },
      claims(),
    );
    expect(view.documents[0].docType).toBe('medical_report');
    expect(view.documents[0].classification).toBe('HIGHLY_CONFIDENTIAL');
  });

  it('404s an attach by a caller who cannot see the claim', async () => {
    // Claims Officer (cross-owner) sets the claim up; a Sales officer who does
    // NOT own the customer cannot see it.
    const { service, claimRepo } = await claimIn('REPORTED', {
      customerOwner: 'someone-else',
    });
    await expect(
      service.attachDocuments(
        'claim-1',
        { documents: [{ ...PHOTO }] },
        sales(),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(claimRepo.attachDocuments).not.toHaveBeenCalled();
  });

  it('records a sensitive-data-access READ audit on the attach (ids only, no fileName / claim content)', async () => {
    const { service, audit } = await claimIn('REPORTED');

    await service.attachDocuments(
      'claim-1',
      { documents: [{ ...PHOTO }] },
      claims(),
    );

    const read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    );
    expect(read).toBeDefined();
    const entry = read?.[0] as {
      entityType: string;
      isSensitiveDataAccess: boolean;
      afterValue: Record<string, unknown>;
    };
    expect(entry.entityType).toBe('Claim');
    expect(entry.isSensitiveDataAccess).toBe(true);
    expect(entry.afterValue).toEqual({
      view: 'claim-attach-documents',
      claimId: 'claim-1',
      documentsFiled: 1,
    });
    expect(JSON.stringify(entry.afterValue)).not.toContain('site-1.jpg');
  });
});

describe('ClaimService follow-up (Process 27)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const LONG_AGO = new Date(Date.now() - 40 * DAY);
  const LONGER_AGO = new Date(Date.now() - 60 * DAY);
  const RECENTLY = new Date(Date.now() - 60 * 1000);

  /**
   * A bare «sent to the company» row for the sweep's candidate list — sent forty days ago, with
   * a nine-working-day period, so it is DUE unless a test says otherwise.
   */
  const awaitingRow = (over: Partial<Record<string, unknown>> = {}) => ({
    id: 'claim-1',
    status: 'SENT_TO_COMPANY',
    followUpAlertThresholdDays: 9,
    createdAt: LONG_AGO,
    sentToCompanyOn: LONG_AGO as Date | null,
    papersCompleteOn: null as Date | null,
    policy: { insurerId: 'ins-1' },
    statusHistory: [
      { toStatus: 'REPORTED', changedAt: LONG_AGO },
      { toStatus: 'SENT_TO_COMPANY', changedAt: LONG_AGO },
    ],
    followUpAlerts: [] as { id: string }[],
    ...over,
  });

  /** The clock start the sweep recorded on the alert it raised (`registeredAt` in the snapshot). */
  function clockStartAudited(audit: Deps['audit']): unknown {
    const created = audit.record.mock.calls.find(
      (c) =>
        (c[0] as { entityType: string }).entityType === 'ClaimFollowUpAlert',
    );
    return (created?.[0] as { afterValue: Record<string, unknown> } | undefined)
      ?.afterValue.registeredAt;
  }

  describe('runFollowUpScan', () => {
    it('raises an alert for a due claim with none open, and audits it', async () => {
      const { service, claimRepo, audit } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow(),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ awaiting: 1, due: 1, raised: 1 });
      expect(claimRepo.raiseFollowUpAlert).toHaveBeenCalledWith(
        'claim-1',
        expect.any(Date),
      );
      const created = audit.record.mock.calls.find(
        (c) =>
          (c[0] as { entityType: string }).entityType === 'ClaimFollowUpAlert',
      );
      expect(created).toBeDefined();
      expect(
        (
          created?.[0] as {
            action: string;
            afterValue: Record<string, unknown>;
          }
        ).action,
      ).toBe('CREATE');
      expect(
        (created?.[0] as { afterValue: Record<string, unknown> }).afterValue,
      ).toMatchObject({ claimId: 'claim-1', thresholdDays: 9 });
      expect((created?.[0] as { userId: string }).userId).toBe('system-1');
    });

    /*
     * MODULE 10 item 8 — «لم يتم الرد في الوقت المحدد». The clock starts the day the claim WENT
     * TO THE COMPANY, and starts again the day the company held the papers it had asked for.
     */
    it('marks the claim late, once per due claim, counting from sentToCompanyOn', async () => {
      const { service, claimRepo, follow, audit } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow(),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 1 });
      expect(follow.markLate).toHaveBeenCalledOnce();
      expect(follow.markLate).toHaveBeenCalledWith('claim-1', expect.any(Date));
      // The alert's own record says which day the count began on.
      expect(clockStartAudited(audit)).toBe(LONG_AGO.toISOString());
    });

    it('counts from the day it was SENT, not from the day the claim was reported', async () => {
      // Reported forty days ago and sent a minute ago: the company has had a minute.
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ createdAt: LONG_AGO, sentToCompanyOn: RECENTLY }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ awaiting: 1, due: 0, raised: 0 });
      expect(follow.markLate).not.toHaveBeenCalled();
      expect(claimRepo.raiseFollowUpAlert).not.toHaveBeenCalled();
    });

    it('starts the count AGAIN from papersCompleteOn when that is later — a claim sent long ago is not late the day its papers are completed', async () => {
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ sentToCompanyOn: LONG_AGO, papersCompleteOn: RECENTLY }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 0, raised: 0 });
      expect(follow.markLate).not.toHaveBeenCalled();
    });

    it('and marks it late from papersCompleteOn once THAT period has run out', async () => {
      const { service, claimRepo, follow, audit } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({
          sentToCompanyOn: LONGER_AGO,
          papersCompleteOn: LONG_AGO,
        }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 1, raised: 1 });
      expect(follow.markLate).toHaveBeenCalledWith('claim-1', expect.any(Date));
      // The LATER of the two is the one recorded as the start — not the day it was sent.
      expect(clockStartAudited(audit)).toBe(LONG_AGO.toISOString());
    });

    it('a papers-complete date EARLIER than the send does not move the clock back', async () => {
      // Papers handed over, then the claim sent a minute ago: the later date is the send.
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ sentToCompanyOn: RECENTLY, papersCompleteOn: LONG_AGO }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 0 });
      expect(follow.markLate).not.toHaveBeenCalled();
    });

    it('with no sentToCompanyOn it falls back to the SENT_TO_COMPANY history row, then to the claim’s creation', async () => {
      const { service, claimRepo, follow } = makeDeps();
      // The history row is recent ⟶ not due, though the claim itself is forty days old.
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({
          sentToCompanyOn: null,
          statusHistory: [
            { toStatus: 'REPORTED', changedAt: LONG_AGO },
            { toStatus: 'SENT_TO_COMPANY', changedAt: RECENTLY },
          ],
        }),
      ]);
      expect(await service.runFollowUpScan('system-1')).toMatchObject({
        due: 0,
      });
      expect(follow.markLate).not.toHaveBeenCalled();

      // Neither the date nor the history row ⟶ the claim's earliest known instant (fires EARLIER,
      // the safe direction for a chase).
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({
          sentToCompanyOn: null,
          statusHistory: [{ toStatus: 'REPORTED', changedAt: LONG_AGO }],
        }),
      ]);
      expect(await service.runFollowUpScan('system-1')).toMatchObject({
        due: 1,
        raised: 1,
      });
      expect(follow.markLate).toHaveBeenCalledWith('claim-1', expect.any(Date));
    });

    it('counts on the working days of THAT claim’s company (decision 200)', async () => {
      const { service, claimRepo, calendars } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ policy: { insurerId: 'ins-77' } }),
      ]);

      await service.runFollowUpScan('system-1');

      expect(calendars.forCounterparty).toHaveBeenCalledWith(
        'ins-77',
        expect.any(Date),
      );
    });

    it('warns when the candidate set hits FOLLOWUP_SWEEP_LIMIT (review MINOR)', async () => {
      const { service, claimRepo } = makeDeps();
      const warn = vi
        .spyOn(
          (service as unknown as { logger: { warn: (m: string) => void } })
            .logger,
          'warn',
        )
        .mockImplementation(() => undefined);
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue(
        Array.from({ length: ClaimRepository.FOLLOWUP_SWEEP_LIMIT }, (_, i) =>
          awaitingRow({ id: `c-${i}`, followUpAlerts: [{ id: 'x' }] }),
        ),
      );

      await service.runFollowUpScan('system-1');

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('row cap'));
    });

    it('does not raise for a claim still within its period, and does not mark it late', async () => {
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ sentToCompanyOn: RECENTLY }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 0, raised: 0 });
      expect(claimRepo.raiseFollowUpAlert).not.toHaveBeenCalled();
      expect(follow.markLate).not.toHaveBeenCalled();
    });

    it('skips a due claim that already has an open alert — but still marks it late', async () => {
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ followUpAlerts: [{ id: 'fa-existing' }] }),
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({
        due: 1,
        raised: 0,
        skippedAlreadyAlerted: 1,
      });
      expect(claimRepo.raiseFollowUpAlert).not.toHaveBeenCalled();
      // The stamp is what puts a late claim first on the list; an alert raised on an earlier
      // night does not excuse it.
      expect(follow.markLate).toHaveBeenCalledWith('claim-1', expect.any(Date));
    });

    it('counts a P2002 loss (concurrent sweep) as skippedAlreadyAlerted, not failed', async () => {
      const { service, claimRepo } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow(),
      ]);
      claimRepo.raiseFollowUpAlert.mockResolvedValue({
        created: false,
        alert: null,
      });

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({
        raised: 0,
        skippedAlreadyAlerted: 1,
        failed: 0,
      });
    });

    it('auto-resolves an open alert whose claim the company has since answered', async () => {
      const { service, claimRepo, audit } = makeDeps();
      claimRepo.findOpenFollowUpAlertsForRespondedClaims.mockResolvedValue([
        {
          id: 'fa-1',
          claimId: 'claim-1',
          triggeredAt: LONG_AGO,
          resolvedAt: null,
          claim: { id: 'claim-1', status: 'COMPANY_DECIDED' },
        },
      ]);

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ autoResolved: 1 });
      expect(claimRepo.resolveFollowUpAlert).toHaveBeenCalledWith(
        'fa-1',
        expect.any(Date),
      );
      const upd = audit.record.mock.calls.find(
        (c) =>
          (c[0] as { entityType: string }).entityType === 'ClaimFollowUpAlert',
      );
      expect(
        (upd?.[0] as { action: string; afterValue: Record<string, unknown> })
          .action,
      ).toBe('UPDATE');
      expect(
        (upd?.[0] as { afterValue: Record<string, unknown> }).afterValue,
      ).toMatchObject({ resolvedBy: 'sweep' });
    });

    it('per-row isolation: one row that throws does not abandon the rest', async () => {
      const { service, claimRepo } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ id: 'bad' }),
        awaitingRow({ id: 'good' }),
      ]);
      claimRepo.raiseFollowUpAlert.mockImplementation((claimId: string) => {
        if (claimId === 'bad') return Promise.reject(new Error('db blip'));
        return Promise.resolve({
          created: true,
          alert: {
            id: 'fa-good',
            claimId,
            triggeredAt: new Date(),
            resolvedAt: null,
          },
        });
      });

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ raised: 1, failed: 1 });
    });

    it('per-row isolation holds for the lateness stamp too: a markLate that throws fails ONE row', async () => {
      const { service, claimRepo, follow } = makeDeps();
      claimRepo.findClaimsAwaitingInsurerResponse.mockResolvedValue([
        awaitingRow({ id: 'bad' }),
        awaitingRow({ id: 'good' }),
      ]);
      follow.markLate.mockImplementation((claimId: string) =>
        claimId === 'bad'
          ? Promise.reject(new Error('db blip'))
          : Promise.resolve(undefined),
      );

      const result = await service.runFollowUpScan('system-1');

      expect(result).toMatchObject({ due: 2, raised: 1, failed: 1 });
      expect(claimRepo.raiseFollowUpAlert).toHaveBeenCalledTimes(1);
      expect(claimRepo.raiseFollowUpAlert).toHaveBeenCalledWith(
        'good',
        expect.any(Date),
      );
    });
  });

  describe('resolveFollowUpAlert', () => {
    const sentClaim = (alert: Record<string, unknown>) =>
      claimRow({
        status: 'SENT_TO_COMPANY',
        sentToCompanyOn: new Date(),
        followUpAlerts: [alert],
        statusHistory: [
          {
            fromStatus: 'REPORTED',
            toStatus: 'SENT_TO_COMPANY',
            changedByUserId: 'clm-1',
            changedAt: new Date(),
          },
        ],
      });

    async function claimWithOpenAlert() {
      const deps = makeDeps();
      await deps.service.notify({ ...BASE_DTO }, claims());
      const alert = { id: 'fa-1', triggeredAt: new Date(), resolvedAt: null };
      deps.claimRepo.findById.mockImplementation(() =>
        Promise.resolve(sentClaim(alert)),
      );
      return deps;
    }

    it('resolves an open alert and audits it (resolvedBy: manual) — the claim’s own state is not touched', async () => {
      const { service, claimRepo, audit, workflow } =
        await claimWithOpenAlert();
      audit.record.mockClear();

      const view = await service.resolveFollowUpAlert(
        'claim-1',
        'fa-1',
        claims(),
      );

      expect(claimRepo.resolveFollowUpAlert).toHaveBeenCalledWith(
        'fa-1',
        expect.any(Date),
      );
      const upd = audit.record.mock.calls.find(
        (c) =>
          (c[0] as { entityType: string }).entityType === 'ClaimFollowUpAlert',
      );
      expect(
        (upd?.[0] as { afterValue: Record<string, unknown> }).afterValue,
      ).toMatchObject({ resolvedBy: 'manual', claimId: 'claim-1' });
      expect(workflow.transition).not.toHaveBeenCalled();
      expect(view.status).toBe('SENT_TO_COMPANY');
    });

    it('404s an alert id that is not on this claim', async () => {
      const { service } = await claimWithOpenAlert();
      await expect(
        service.resolveFollowUpAlert('claim-1', 'fa-other', claims()),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('is an idempotent no-op when the alert is already resolved', async () => {
      const { service, claimRepo } = await claimWithOpenAlert();
      claimRepo.findById.mockImplementation(() =>
        Promise.resolve(
          sentClaim({
            id: 'fa-1',
            triggeredAt: new Date(),
            resolvedAt: new Date(),
          }),
        ),
      );

      await service.resolveFollowUpAlert('claim-1', 'fa-1', claims());
      expect(claimRepo.resolveFollowUpAlert).not.toHaveBeenCalled();
    });

    it('404s a caller who cannot see the claim', async () => {
      const { service } = makeDeps({ customerOwner: 'someone-else' });
      await service.notify({ ...BASE_DTO }, claims());
      await expect(
        service.resolveFollowUpAlert('claim-1', 'fa-1', sales()),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

/*
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — CLOSING A FOLLOWED CLAIM.
 *
 *   · «customer told» → closed, with nothing more to say;
 *   · «company decided» → REFUSED: the customer is told first, and that telling is stamped;
 *   · reported / sent / papers asked → closed only with a WRITTEN REASON of at least ten
 *     characters — a customer withdraws a claim, or it was reported by mistake after it went out.
 *
 * ⛔ No payment is confirmed here any longer: money passing through the office is module 8.
 */
describe('ClaimService closure (Process 29)', () => {
  const REASON = 'The customer withdrew the claim in writing.';

  describe('from «customer told»', () => {
    it('closes with nothing more to say: drives -> CLOSED through the engine, writes the history row, and triggers the Loss Ratio recompute', async () => {
      const { service, workflow, claimRepo, lossRatio } =
        await claimIn('CUSTOMER_TOLD');

      const view = await service.closeClaim('claim-1', {}, claims());

      expect(view.status).toBe('CLOSED');
      expect(view.closedAt).not.toBeNull();
      expect(view.follow.nextStep).toBeNull();
      expect(view.follow.closedReason).toBeNull();
      expect(workflow.transition).toHaveBeenCalledOnce();
      expect(workflow.transition).toHaveBeenCalledWith({
        entityType: 'Claim',
        entityId: 'claim-1',
        toStatus: 'CLOSED',
        actorUserId: 'clm-1',
        // Closing clears the lateness stamp in the SAME write: a closed claim is late to nobody.
        data: { closedReason: null, lateSince: null },
      });
      expect(claimRepo.recordStatusHistory).toHaveBeenCalledWith({
        claimId: 'claim-1',
        fromStatus: 'CUSTOMER_TOLD',
        toStatus: 'CLOSED',
        changedByUserId: 'clm-1',
      });
      expect(lossRatio.recomputeForPolicy).toHaveBeenCalledTimes(1);
      expect(lossRatio.recomputeForPolicy).toHaveBeenCalledWith(
        'pol-1',
        { reason: 'claim-closed', claimId: 'claim-1' },
        'clm-1',
      );
    });

    it('and a reason offered anyway is kept, trimmed', async () => {
      const { service, workflow } = await claimIn('CUSTOMER_TOLD');

      const view = await service.closeClaim(
        'claim-1',
        { reason: `  ${REASON}  ` },
        claims(),
      );

      expect(workflow.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: 'CLOSED',
          data: { closedReason: REASON, lateSince: null },
        }),
      );
      expect(view.follow.closedReason).toBe(REASON);
    });

    it('a reason shorter than the floor does not stop it — the floor is for a claim nobody decided', async () => {
      const { service, workflow } = await claimIn('CUSTOMER_TOLD');
      const view = await service.closeClaim(
        'claim-1',
        { reason: 'done' },
        claims(),
      );
      expect(view.status).toBe('CLOSED');
      expect(workflow.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { closedReason: 'done', lateSince: null },
        }),
      );
    });
  });

  describe('from «company decided»', () => {
    it('is REFUSED with CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD — the customer is told first', async () => {
      const { service, workflow, claimRepo, lossRatio, claimState } =
        await claimIn('COMPANY_DECIDED');

      expect(
        await refusalCodeOfRejection(
          service.closeClaim('claim-1', {}, claims()),
        ),
      ).toBe('CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD');

      expect(workflow.transition).not.toHaveBeenCalled();
      expect(claimRepo.recordStatusHistory).not.toHaveBeenCalled();
      expect(lossRatio.recomputeForPolicy).not.toHaveBeenCalled();
      expect(claimState.status).toBe('COMPANY_DECIDED');
    });

    it('⛔ and a written reason does NOT open it — a reason is not a substitute for telling the customer', async () => {
      const { service, workflow, claimState } =
        await claimIn('COMPANY_DECIDED');

      expect(
        await refusalCodeOfRejection(
          service.closeClaim('claim-1', { reason: REASON }, claims()),
        ),
      ).toBe('CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD');

      expect(workflow.transition).not.toHaveBeenCalled();
      expect(claimState.status).toBe('COMPANY_DECIDED');
    });
  });

  describe.each(['REPORTED', 'SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS'])(
    'from %s — a claim the company has not decided',
    (status) => {
      it('is REFUSED with CLAIM_CLOSURE_NEEDS_REASON when no reason is written', async () => {
        const { service, workflow, lossRatio, claimState } =
          await claimIn(status);

        expect(
          await refusalCodeOfRejection(
            service.closeClaim('claim-1', {}, claims()),
          ),
        ).toBe('CLAIM_CLOSURE_NEEDS_REASON');

        expect(workflow.transition).not.toHaveBeenCalled();
        expect(lossRatio.recomputeForPolicy).not.toHaveBeenCalled();
        expect(claimState.status).toBe(status);
      });

      it.each([
        ['nine characters', '123456789'],
        ['ten characters only once padded with spaces', '  1234567  '],
        ['spaces alone', '              '],
      ])('is REFUSED on a reason of %s', async (_label, reason) => {
        const { service, workflow } = await claimIn(status);

        expect(
          await refusalCodeOfRejection(
            service.closeClaim('claim-1', { reason }, claims()),
          ),
        ).toBe('CLAIM_CLOSURE_NEEDS_REASON');
        expect(workflow.transition).not.toHaveBeenCalled();
      });

      it('closes with a written reason, and hands the reason to the engine as closedReason', async () => {
        const { service, workflow, claimRepo, lossRatio } =
          await claimIn(status);

        const view = await service.closeClaim(
          'claim-1',
          { reason: `  ${REASON} ` },
          claims(),
        );

        expect(view.status).toBe('CLOSED');
        expect(view.closedAt).not.toBeNull();
        expect(view.follow.closedReason).toBe(REASON);
        expect(workflow.transition).toHaveBeenCalledWith({
          entityType: 'Claim',
          entityId: 'claim-1',
          toStatus: 'CLOSED',
          actorUserId: 'clm-1',
          data: { closedReason: REASON, lateSince: null },
        });
        expect(claimRepo.recordStatusHistory).toHaveBeenCalledWith(
          expect.objectContaining({ fromStatus: status, toStatus: 'CLOSED' }),
        );
        expect(lossRatio.recomputeForPolicy).toHaveBeenCalledTimes(1);
      });

      it('closes on a reason of EXACTLY ten characters — the boundary', async () => {
        const { service } = await claimIn(status);
        const view = await service.closeClaim(
          'claim-1',
          { reason: '1234567890' },
          claims(),
        );
        expect(view.status).toBe('CLOSED');
        expect(view.follow.closedReason).toBe('1234567890');
      });
    },
  );

  it('⛔ confirms no payment: a clientPaymentConfirmedAt sent by an old client is not acted on', async () => {
    // The DTO still carries the field. Nothing is stamped on a settlement any longer — money
    // passing through the office is module 8.
    const { service, claimRepo, audit } = await claimIn('CUSTOMER_TOLD');

    const view = await service.closeClaim(
      'claim-1',
      { clientPaymentConfirmedAt: '2026-08-15T00:00:00.000Z' },
      claims(),
    );

    expect(view.status).toBe('CLOSED');
    expect(claimRepo.confirmSettlementPayment).not.toHaveBeenCalled();
    expect(
      audit.record.mock.calls.filter(
        (c) => (c[0] as { entityType: string }).entityType === 'Settlement',
      ),
    ).toEqual([]);
  });

  it('an already-CLOSED claim is a 200 no-op and does NOT re-fire the recompute', async () => {
    const { service, workflow, lossRatio } = await claimIn('CUSTOMER_TOLD');
    await service.closeClaim('claim-1', {}, claims());
    workflow.transition.mockClear();
    lossRatio.recomputeForPolicy.mockClear();

    const again = await service.closeClaim(
      'claim-1',
      { reason: REASON },
      claims(),
    );

    expect(again.status).toBe('CLOSED');
    expect(workflow.transition).not.toHaveBeenCalled();
    expect(lossRatio.recomputeForPolicy).not.toHaveBeenCalled();
    // The reason of the close that happened stands; a later one does not overwrite it.
    expect(again.follow.closedReason).toBeNull();
  });

  it('a close that LOST a race to another close is normalised to a no-op: no error, the history row backfilled, no second recompute', async () => {
    const { service, workflow, claimRepo, lossRatio, claimState } =
      await claimIn('CUSTOMER_TOLD');
    // A concurrent close won between our read and our transition: the engine refuses, and the
    // claim is CLOSED when we look again.
    workflow.transition.mockImplementationOnce(() => {
      claimState.status = 'CLOSED';
      return Promise.reject(
        new UnprocessableEntityException(
          'Claim claim-1: already in status CLOSED',
        ),
      );
    });

    const view = await service.closeClaim('claim-1', {}, claims());

    expect(view.status).toBe('CLOSED');
    expect(claimRepo.recordStatusHistory).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'CLOSED' }),
    );
    // Only the call that actually closed the claim fires the recompute.
    expect(lossRatio.recomputeForPolicy).not.toHaveBeenCalled();
  });

  it('an engine refusal that is NOT a lost race surfaces — it is not swallowed', async () => {
    const { service, workflow, claimState } = await claimIn('CUSTOMER_TOLD');
    workflow.transition.mockRejectedValueOnce(new Error('engine down'));

    await expect(service.closeClaim('claim-1', {}, claims())).rejects.toThrow(
      'engine down',
    );
    expect(claimState.status).toBe('CUSTOMER_TOLD');
  });

  it('404 for a caller who cannot see the claim', async () => {
    const deps = await claimIn('CUSTOMER_TOLD', {
      customerOwner: 'someone-else',
    });
    await expect(
      deps.service.closeClaim('claim-1', {}, sales()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('still closes the claim if the Loss Ratio recompute throws (best-effort)', async () => {
    const { service, lossRatio } = await claimIn('CUSTOMER_TOLD');
    lossRatio.recomputeForPolicy.mockRejectedValueOnce(new Error('boom'));
    const view = await service.closeClaim('claim-1', {}, claims());
    expect(view.status).toBe('CLOSED');
  });

  it('records a sensitive-data-access READ for the view it returns', async () => {
    const { service, audit } = await claimIn('CUSTOMER_TOLD');
    await service.closeClaim('claim-1', {}, claims());
    const read = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'READ',
    )?.[0] as { isSensitiveDataAccess: boolean; afterValue: unknown };
    expect(read.isSensitiveDataAccess).toBe(true);
    expect(read.afterValue).toEqual({
      view: 'claim-closure',
      claimId: 'claim-1',
    });
  });
});

/*
 * DISCARD — «raised in error». MODULE 10: a claim is discardable while it is REPORTED — told to
 * the office and not yet sent to the company — where the word for that moment used to be
 * NOTIFIED. Once it has gone out there is a claim in somebody else's system, and it is closed
 * with a reason instead.
 */
describe('ClaimService.discard', () => {
  const WHY = 'Raised against the wrong policy; the customer has two.';

  it('discards a REPORTED claim: the record stays, marked with who and why, and an audit row says so', async () => {
    const { service, claimRepo, audit, workflow } = await claimIn('REPORTED');

    const view = await service.discard('claim-1', { reason: WHY }, claims());

    expect(claimRepo.discard).toHaveBeenCalledWith('claim-1', {
      discardedByUserId: 'clm-1',
      discardedReason: WHY,
    });
    expect(view.discard).toMatchObject({ byUserId: 'clm-1', reason: WHY });
    // A discard is not a state: the claim stays REPORTED and the engine is not asked.
    expect(view.status).toBe('REPORTED');
    expect(workflow.transition).not.toHaveBeenCalled();
    const row = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'DISCARD',
    )?.[0] as { beforeValue: unknown; afterValue: unknown };
    expect(row.beforeValue).toEqual({ status: 'REPORTED' });
    expect(row.afterValue).toEqual({ discardedReason: WHY });
  });

  it.each([
    'SENT_TO_COMPANY',
    'COMPANY_ASKED_FOR_PAPERS',
    'COMPANY_DECIDED',
    'CUSTOMER_TOLD',
    'CLOSED',
    // The old word for the discardable moment is no longer one: no claim is in it.
    'NOTIFIED',
  ])('refuses to discard a claim in %s, and writes nothing', async (status) => {
    const { service, claimRepo, audit } = await claimIn(status);

    expect(
      await refusalCodeOfRejection(
        service.discard('claim-1', { reason: WHY }, claims()),
      ),
    ).toBe('DISCARD_RECORD_IS_COMMITTED');

    expect(claimRepo.discard).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('409s a second discard — a discard is terminal', async () => {
    const { service } = await claimIn('REPORTED');
    await service.discard('claim-1', { reason: WHY }, claims());
    await expect(
      service.discard('claim-1', { reason: WHY }, claims()),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('404s a caller who cannot see the claim — a permission to discard is not a permission to discover', async () => {
    const { service, claimRepo } = await claimIn('REPORTED', {
      customerOwner: 'someone-else',
    });
    await expect(
      service.discard('claim-1', { reason: WHY }, sales()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(claimRepo.discard).not.toHaveBeenCalled();
  });
});
