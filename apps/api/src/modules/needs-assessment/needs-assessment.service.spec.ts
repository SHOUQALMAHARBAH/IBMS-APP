import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { CoverageLineNamesRepository } from '../../repositories/coverage-line-names.repository';
import type { UserRepository } from '../../repositories/user.repository';
import {
  combinedOfficeDutySegregation,
  segregatedOfficeDutySegregation,
} from '../duty-segregation/duty-segregation.double';
import type { ApplicationCarryService } from '../office-form/application-carry.service';
import { NeedsAssessmentService } from './needs-assessment.service';
import { questionsFor, type CustomerKind } from './needs-assessment.config';
import { systemItems } from './questionnaire.config';
import type { NeedsQuestionnaireRepository } from '../../repositories/needs-questionnaire.repository';
import type { OrganizationRepository } from '../../repositories/organization.repository';
import type { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { NeedsAssessmentRepository } from '../../repositories/needs-assessment.repository';
import type { RiskProfileRepository } from '../../repositories/risk-profile.repository';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

function answers(overrides: Record<string, boolean | number> = {}) {
  const base: Record<string, boolean | number> = {};
  for (const q of questionsFor('CORPORATE')) {
    base[q.id] = q.type === 'number' ? 0 : false;
  }
  return { ...base, ...overrides };
}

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

const MANAGER = makeUser({
  id: 'manager-1',
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
});

function makeDeps(duty?: DutySegregationService) {
  const createAssessment = vi
    .fn()
    .mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({
        id: 'na-1',
        status: 'DRAFT',
        reviewedByUserId: null,
        approvedByUserId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...input,
      }),
    );
  const findAssessmentById = vi.fn();
  const findManyAssessments = vi.fn().mockResolvedValue([]);
  const updateQuestionnaire = vi
    .fn()
    .mockImplementation((id: string, data: Record<string, unknown>) =>
      Promise.resolve({ id, status: 'DRAFT', ...data }),
    );
  const assessments = {
    create: createAssessment,
    findById: findAssessmentById,
    findMany: findManyAssessments,
    updateQuestionnaire,
  } as unknown as NeedsAssessmentRepository;

  const findRiskProfileById = vi.fn().mockResolvedValue({
    id: 'rp-1',
    customerId: 'cust-1',
  });
  const riskProfiles = {
    findById: findRiskProfileById,
  } as unknown as RiskProfileRepository;

  const findCustomerById = vi.fn().mockResolvedValue({
    id: 'cust-1',
    ownerUserId: 'sales-1',
  });
  const customers = {
    findById: findCustomerById,
  } as unknown as CustomerRepository;

  // An office that never touched its questionnaire: the system's questions, as its first version.
  const questionnaires = {
    current: vi.fn((customerKind: CustomerKind) =>
      Promise.resolve({
        id: 'q-0',
        customerKind,
        number: 0,
        questions: systemItems(customerKind),
      }),
    ),
    findById: vi.fn().mockResolvedValue(null),
  } as unknown as NeedsQuestionnaireRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  const transition = vi
    .fn()
    .mockResolvedValue({ id: 'na-1', status: 'PENDING_REVIEW' });
  const workflow = { transition } as unknown as WorkflowTransitionService;
  // The SHARED double, not a local `mockResolvedValue(null)`: a permissive mock would make the
  // self-approval tests below pass on the mock rather than on the code.
  // Decision 193 ruling 1 — the combined path has to be reachable from a unit test now, because
  // `approve` resolves TWO pairs and the second one's whole subject is a manager doing both
  // manager halves. ⛔ The default stays the SEGREGATED double, so every existing test is
  // unchanged and a permissive mock cannot creep in as the default.
  const dutySegregation = duty ?? segregatedOfficeDutySegregation();

  // Decision 48's resolver. A MAP, and deliberately one that does NOT hold every id the
  // tests pass: a double returning a name for everything could not tell a resolved name
  // from the `?? uuid` fallback this change exists to remove.
  const displayNamesForUserIds = vi.fn((ids: (string | null)[]) => {
    const known = new Map([['manager-1', 'Ahmad Al-Test']]);
    return Promise.resolve(
      new Map(
        ids
          .filter((id): id is string => id !== null && known.has(id))
          .map((id) => [id, known.get(id)!] as const),
      ),
    );
  });
  const users = { displayNamesForUserIds } as unknown as UserRepository;
  /*
   * Contents §ج row ٢١ — the recommended cover's Arabic names.
   *
   * A PARTIAL map, for the same reason the name resolver above is partial: a double that answered
   * for every line could not tell a resolved Arabic name from the English fallback this change
   * exists to produce. «Property All Risks (Fire)» has one here; «Group Medical» deliberately
   * does not.
   */
  const coverageNamesArFor = vi.fn((lines: readonly string[]) => {
    const known: Record<string, string> = {
      'Property All Risks (Fire)': 'تأمين جميع أخطار الممتلكات',
    };
    return Promise.resolve(
      Object.fromEntries(
        lines.filter((l) => known[l]).map((l) => [l, known[l]]),
      ),
    );
  });
  const coverageLineNames = {
    namesArFor: coverageNamesArFor,
  } as unknown as CoverageLineNamesRepository;

  const forNeedsAssessment = vi.fn().mockResolvedValue(null);

  return {
    service: new NeedsAssessmentService(
      assessments,
      riskProfiles,
      customers,
      audit,
      workflow,
      dutySegregation,
      { forNeedsAssessment } as unknown as ApplicationCarryService,
      users,
      coverageLineNames,
      questionnaires,
      {} as PdfRendererService,
      {} as OrganizationRepository,
    ),
    mocks: {
      displayNamesForUserIds,
      coverageNamesArFor,
      createAssessment,
      findAssessmentById,
      findManyAssessments,
      updateQuestionnaire,
      findRiskProfileById,
      findCustomerById,
      record,
      transition,
    },
  };
}

describe('NeedsAssessmentService', () => {
  describe('create', () => {
    it('derives the coverage list from the answers and stamps the capturer', async () => {
      const { service, mocks } = makeDeps();
      const result = await service.create(
        {
          riskProfileId: 'rp-1',
          questionnaireAnswers: answers({
            ownsOrLeasesPremises: true,
            employeeCount: 4,
          }),
        },
        makeUser(),
      );
      expect(mocks.createAssessment).toHaveBeenCalledWith(
        expect.objectContaining({
          riskProfileId: 'rp-1',
          createdByUserId: 'sales-1',
          recommendedCoverageLines: [
            'Property All Risks (Fire)',
            'Workers Compensation',
          ],
        }),
      );
      expect(result.status).toBe('DRAFT');
    });

    it('rejects an invalid questionnaire before writing anything', async () => {
      const { service, mocks } = makeDeps();
      await expect(
        service.create(
          {
            riskProfileId: 'rp-1',
            questionnaireAnswers: { ownsOrLeasesPremises: 'yes' },
          },
          makeUser(),
        ),
      ).rejects.toThrow(BadRequestException);
      expect(mocks.createAssessment).not.toHaveBeenCalled();
    });

    it("hides another officer's risk profile behind the same NotFoundException as a missing one", async () => {
      const { service, mocks } = makeDeps();
      mocks.findCustomerById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });
      await expect(
        service.create(
          { riskProfileId: 'rp-1', questionnaireAnswers: answers() },
          makeUser(),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.createAssessment).not.toHaveBeenCalled();
    });

    it('still returns the created assessment when the audit write fails', async () => {
      const { service, mocks } = makeDeps();
      mocks.record.mockRejectedValueOnce(new Error('audit down'));
      const result = await service.create(
        { riskProfileId: 'rp-1', questionnaireAnswers: answers() },
        makeUser(),
      );
      expect(result.id).toBe('na-1');
    });
  });

  describe('update', () => {
    it('re-derives the coverage list and only touches a DRAFT assessment', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'DRAFT',
        createdByUserId: 'sales-1',
      });
      await service.update(
        'na-1',
        { questionnaireAnswers: answers({ operatesVehicleFleet: true }) },
        makeUser(),
      );
      expect(mocks.updateQuestionnaire).toHaveBeenCalledWith(
        'na-1',
        expect.objectContaining({
          recommendedCoverageLines: ['Motor Fleet'],
        }),
      );
    });

    it('rejects an edit once the assessment has left DRAFT', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'sales-1',
      });
      await expect(
        service.update('na-1', { questionnaireAnswers: answers() }, makeUser()),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('rejects an edit by anyone other than the capturer (even a cross-owner viewer)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'DRAFT',
        createdByUserId: 'sales-1',
      });
      await expect(
        service.update('na-1', { questionnaireAnswers: answers() }, MANAGER),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('submit', () => {
    it('moves a DRAFT assessment to PENDING_REVIEW for its capturer', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'DRAFT',
        createdByUserId: 'sales-1',
      });
      await service.submit('na-1', makeUser());
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: 'NeedsAssessment',
          toStatus: 'PENDING_REVIEW',
          actorUserId: 'sales-1',
        }),
      );
    });

    it("won't let a different officer submit someone else's draft", async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'DRAFT',
        createdByUserId: 'sales-2',
      });
      await expect(
        service.submit('na-1', makeUser({ id: 'sales-1' })),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.transition).not.toHaveBeenCalled();
    });
  });

  describe('review / approve — maker/checker', () => {
    it('rejects a review by the same user who captured the assessment', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'manager-1',
      });
      await expect(service.review('na-1', undefined, MANAGER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    /*
     * WHO REVIEWED, BY NAME — and these three assertions exist because the spec PASSED the
     * moment `withNames` landed, asserting nothing about it. That is the recorded failure:
     * a spec that reads one unrelated field cannot see a new projection, so the assertion
     * goes in the same commit as the service change.
     *
     * The owner read `reviewedByUserId` as a uuid under «راجعه»; the middle test is the one
     * that matters, because a double returning a name for every id could not tell a
     * resolved name from the `?? uuid` fallback this change removes.
     */
    it('resolves the reviewer to a NAME, through decision 48 resolver', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'sales-1',
        reviewedByUserId: 'manager-1',
        approvedByUserId: null,
      });
      const out = await service.review('na-1', undefined, MANAGER);
      expect(out.reviewedByName).toBe('Ahmad Al-Test');
      expect(out.approvedByName).toBeNull();
    });

    it('reports NO NAME, never the uuid, for an id the resolver cannot resolve', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'sales-1',
        reviewedByUserId: 'a-user-who-no-longer-resolves',
        approvedByUserId: null,
      });
      const out = await service.review('na-1', undefined, MANAGER);
      // NULL — and emphatically not the id, which is the whole defect.
      expect(out.reviewedByName).toBeNull();
      expect(out.reviewedByName).not.toBe('a-user-who-no-longer-resolves');
    });

    it('resolves a LIST in ONE query, not one per row', async () => {
      const { service, mocks } = makeDeps();
      mocks.findManyAssessments.mockResolvedValue([
        {
          recommendedCoverageLines: [],
          id: 'na-1',
          reviewedByUserId: 'manager-1',
          approvedByUserId: null,
        },
        {
          id: 'na-2',
          recommendedCoverageLines: [],
          reviewedByUserId: 'manager-1',
          approvedByUserId: 'manager-1',
        },
        {
          recommendedCoverageLines: [],
          id: 'na-3',
          reviewedByUserId: null,
          approvedByUserId: null,
        },
      ]);
      const rows = await service.list({}, MANAGER);
      expect(rows.map((r) => r.reviewedByName)).toEqual([
        'Ahmad Al-Test',
        'Ahmad Al-Test',
        null,
      ]);
      // ONE call for three rows and five ids. Per-row resolution would be three.
      expect(mocks.displayNamesForUserIds).toHaveBeenCalledTimes(1);
    });

    it('stamps reviewedByUserId through the transition on a valid review', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'sales-1',
      });
      await service.review('na-1', undefined, MANAGER);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: 'REVIEWED',
          data: {
            reviewedByUserId: 'manager-1',
            reviewerCombinedDutyActId: null,
          },
        }),
      );
    });

    it('rejects an approval by the capturer and stamps approvedByUserId otherwise', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        createdByUserId: 'manager-1',
      });
      await expect(service.approve('na-1', undefined, MANAGER)).rejects.toThrow(
        ForbiddenException,
      );

      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        createdByUserId: 'sales-1',
      });
      await service.approve('na-1', undefined, MANAGER);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: 'APPROVED',
          data: {
            approvedByUserId: 'manager-1',
            approverCombinedDutyActId: null,
            // Decision 193 ruling 1 — the third pair's escape column. Null here because this
            // fixture records no reviewer at all, which is the «no second half to be the same
            // person as» case the service writes out explicitly.
            reviewerApproverCombinedDutyActId: null,
          },
        }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'APPROVE' }),
      );
    });

    /*
     * 🔴 OWNER DECISION 193 RULING 1 — THE REVIEWER AND THE APPROVER, WHICH NOTHING SEPARATED
     * UNTIL THIS BATCH.
     *
     * The three tests below are the ruling's two halves plus the case that proves the first two
     * are about the RIGHT pair: in a SEGREGATED office a manager cannot approve their own review;
     * in a COMBINED one they may, with a reason, and the act lands in the third column; and a
     * DIFFERENT manager approving writes no act at all, which is what makes the first two
     * assertions about this pair rather than about the service refusing everything.
     */
    it('193/1 — a SEGREGATED office refuses the reviewer approving their own review', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        // ⚠️ The capturer is somebody else, so the OTHER two pairs are satisfied and the only
        // thing that can refuse here is the reviewer/approver pair this ruling adds.
        createdByUserId: 'sales-1',
        reviewedByUserId: 'manager-1',
      });
      await expect(service.approve('na-1', undefined, MANAGER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mocks.transition).not.toHaveBeenCalled();
    });

    it('193/1 — a COMBINED office allows it with a reason, and the act lands in its OWN column', async () => {
      const { service, mocks } = makeDeps(
        combinedOfficeDutySegregation('act-reviewer-approver'),
      );
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        createdByUserId: 'sales-1',
        reviewedByUserId: 'manager-1',
      });
      await service.approve(
        'na-1',
        { combinedDutyReason: 'The only other manager is on leave this week.' },
        MANAGER,
      );
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: 'APPROVED',
          data: {
            approvedByUserId: 'manager-1',
            // ⛔ NULL on the capturer pair — that pair is satisfied, so declaring it would be
            // recording an act nobody performed. The two columns are what keep the self-approval
            // report able to say WHICH two halves one person did.
            approverCombinedDutyActId: null,
            reviewerApproverCombinedDutyActId: 'act-reviewer-approver',
          },
        }),
      );
    });

    it('193/1 — a DIFFERENT manager approving writes no act at all', async () => {
      // THE NON-VACUITY HALF. Without this, both tests above would pass against a service that
      // declared an act on every approval, which is the opposite of what the ruling says.
      const { service, mocks } = makeDeps(
        combinedOfficeDutySegregation('act-reviewer-approver'),
      );
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        createdByUserId: 'sales-1',
        reviewedByUserId: 'manager-2',
      });
      await service.approve('na-1', undefined, MANAGER);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            approvedByUserId: 'manager-1',
            approverCombinedDutyActId: null,
            reviewerApproverCombinedDutyActId: null,
          },
        }),
      );
    });
  });

  describe('returnToDraft / reject', () => {
    it('requires a reason to return an assessment for changes and clears the stale review', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'REVIEWED',
        createdByUserId: 'sales-1',
      });
      await expect(
        service.returnToDraft('na-1', '  ', MANAGER),
      ).rejects.toThrow(BadRequestException);

      await service.returnToDraft('na-1', 'coverage list looks wrong', MANAGER);
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: 'DRAFT',
          data: { reviewedByUserId: null },
        }),
      );
    });

    it('requires a reason to reject and enforces maker/checker', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'manager-1',
      });
      await expect(
        service.reject('na-1', { reason: 'not proceeding' }, MANAGER),
      ).rejects.toThrow(ForbiddenException);

      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        status: 'PENDING_REVIEW',
        createdByUserId: 'sales-1',
      });
      await expect(
        service.reject('na-1', { reason: '' }, MANAGER),
      ).rejects.toThrow(BadRequestException);

      await service.reject(
        'na-1',
        { reason: 'client not proceeding' },
        MANAGER,
      );
      expect(mocks.transition).toHaveBeenCalledWith(
        expect.objectContaining({ toStatus: 'REJECTED' }),
      );
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REJECT' }),
      );
    });
  });

  describe('list', () => {
    it('scopes a Sales Officer to their own captured assessments', async () => {
      const { service, mocks } = makeDeps();
      await service.list({}, makeUser({ id: 'sales-1' }));
      expect(mocks.findManyAssessments).toHaveBeenCalledWith({
        riskProfileId: undefined,
        status: undefined,
        createdByUserId: 'sales-1',
      });
    });

    it('lets a Manager see every capturer', async () => {
      const { service, mocks } = makeDeps();
      await service.list({ status: 'PENDING_REVIEW' }, MANAGER);
      expect(mocks.findManyAssessments).toHaveBeenCalledWith({
        riskProfileId: undefined,
        status: 'PENDING_REVIEW',
        createdByUserId: undefined,
      });
    });
  });

  describe('get', () => {
    /**
     * 🔴 CONTENTS §ج ROW ٢١ — THE RECOMMENDED COVER'S ARABIC NAMES TRAVEL WITH THE RECORD.
     *
     * The screen cannot resolve them: `GET /insurance-lines` is gated on five permissions and
     * `needs-assessment.read` is not one of them (measured, message 45 §2). ⛔ And the thirteen
     * coverage-line strings are NOT the catalogue's vocabulary — 7 of them differ from its
     * `nameEn` deliberately, so a name lookup on the stored string would answer for six and
     * silently miss seven.
     *
     * NON-VACUOUS BY ITS FIXTURE, which is the point: the double answers for «Property All Risks
     * (Fire)» and deliberately NOT for «Group Medical». So this asserts BOTH directions in one
     * test — the resolved name present, and the unresolved line ABSENT from the map rather than
     * present with an empty string. An empty string renders as nothing on screen, which is
     * decision 148's own defect; absent means the screen shows the English it stored.
     */
    it('contents §ج row ٢١ — carries the recommended cover Arabic names, and omits the lines that have none', async () => {
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [
          'Property All Risks (Fire)',
          'Group Medical',
        ],
        status: 'APPROVED',
        createdByUserId: 'sales-1',
        reviewedByUserId: null,
        approvedByUserId: null,
      });

      const row = await service.get('na-1', MANAGER);

      expect(row.recommendedCoverageLineNamesAr).toEqual({
        'Property All Risks (Fire)': 'تأمين جميع أخطار الممتلكات',
      });
      // The line with no Arabic name is ABSENT, never an empty string.
      expect('Group Medical' in row.recommendedCoverageLineNamesAr).toBe(false);
      // ⛔ And the stored strings are untouched beside it — the English is what the screen falls
      // back to, so losing it would make the unresolved line render as nothing.
      expect(row.recommendedCoverageLines).toEqual([
        'Property All Risks (Fire)',
        'Group Medical',
      ]);
    });

    /**
     * ⚠️ ONE QUERY FOR THE WHOLE PAGE, NOT ONE PER ROW — the rule the reviewer/approver names
     * beside it already follow, asserted for this resolver too. A per-row lookup would be one
     * query per assessment on a register.
     */
    it('contents §ج row ٢١ — resolves a LIST of assessments in ONE query', async () => {
      const { service, mocks } = makeDeps();
      mocks.findManyAssessments.mockResolvedValue([
        {
          id: 'na-1',
          recommendedCoverageLines: ['Property All Risks (Fire)'],
          reviewedByUserId: null,
          approvedByUserId: null,
        },
        {
          id: 'na-2',
          recommendedCoverageLines: ['Group Medical'],
          reviewedByUserId: null,
          approvedByUserId: null,
        },
        {
          id: 'na-3',
          recommendedCoverageLines: ['Property All Risks (Fire)'],
          reviewedByUserId: null,
          approvedByUserId: null,
        },
      ]);

      const rows = await service.list({}, MANAGER);

      expect(mocks.coverageNamesArFor).toHaveBeenCalledTimes(1);
      // And each row got only ITS OWN lines' names — na-2 recommends a line with no Arabic name,
      // so its map is empty rather than carrying na-1's.
      expect(rows.map((r) => r.recommendedCoverageLineNamesAr)).toEqual([
        { 'Property All Risks (Fire)': 'تأمين جميع أخطار الممتلكات' },
        {},
        { 'Property All Risks (Fire)': 'تأمين جميع أخطار الممتلكات' },
      ]);
    });

    it("resolves customerId off the parent Risk Profile (Part D §5.1 touchpoint #3's consent-capture control needs it)", async () => {
      /*
       * 🔴 CHANGED 2026-11-17 (§W4) — THE SECOND READ IS GONE, AND THAT IS THE FIX.
       *
       * This used to assert `findRiskProfileById` was called: `get()` fetched the risk profile
       * AGAIN to graft `customerId` on. That is exactly why the DETAIL route had a customerId
       * and the LIST route did not — every list item carried `undefined` behind a web type
       * promising a string, which is the same declared-but-not-sent class as §W3's blank
       * insurer column.
       *
       * ⟶ The join is in the repository's include now, so both routes answer from ONE read.
       *   The assertion is therefore on the ANSWER rather than on the second query, and it
       *   would fail if the include were removed — which the old one would not have.
       */
      const { service, mocks } = makeDeps();
      mocks.findAssessmentById.mockResolvedValue({
        id: 'na-1',
        recommendedCoverageLines: [],
        riskProfileId: 'rp-1',
        createdByUserId: 'sales-1',
        status: 'DRAFT',
        riskProfile: {
          customerId: 'cust-1',
          customer: { id: 'cust-1', legalName: 'Acme Trading Co' },
        },
      });
      const result = await service.get('na-1', makeUser({ id: 'sales-1' }));
      expect(result.customerId).toBe('cust-1');
      // §W4 — and the NAME travels with it, which is what the list card renders.
      expect(result.customer?.legalName).toBe('Acme Trading Co');
      // ⛔ And the raw join is NOT on the wire beside the two flat fields.
      expect(Object.keys(result)).not.toContain('riskProfile');
      // The second read is gone: one query answers both routes.
      expect(mocks.findRiskProfileById).not.toHaveBeenCalled();
    });
  });
});
