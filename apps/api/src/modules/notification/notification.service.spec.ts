import type { CompanyNoticeRepository } from '../../repositories/company-notice.repository';
import type { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { describe, expect, it, vi } from 'vitest';
import { NotificationService } from './notification.service';
import type { LegalValueRepository } from '../../repositories/legal-value.repository';
import type { NotificationRepository } from '../../repositories/notification.repository';
import type { PermissionsService } from '../rbac/services/permissions.service';
import type { OrganizationRepository } from '../../repositories/organization.repository';
import type { OwnerTransferRepository } from '../../repositories/owner-transfer.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

/*
 * The gating is the thing worth testing. The counts are one-line Prisma calls;
 * WHO is allowed to see each one is the part that would leak if it were wrong,
 * and "a Sales Officer sees an AML count" is not something a type catches.
 */

function makeService(
  over: {
    counts?: Partial<Record<string, number>>;
    granted?: string[];
    /** OWNER DECISION 131 — codes this office has not decided on yet. */
    markedCodes?: string[];
    /** The office row the mark needs. `null` models an office that cannot be read. */
    office?: { createdAt: Date } | null;
    /** OWNER DECISION 135 — the rows her sentences' slots are filled from. */
    legalValueRows?: { row: unknown; previous: unknown }[];
  } = {},
) {
  const counts = {
    sla: 4,
    claimFollowUp: 3,
    aml: 2,
    screening: 5,
    assigned: 1,
    pendingKyc: 6,
    // OWNER DECISION 167/10 — the three the full walk found missing. Distinct values, so a test
    // asserting a count cannot pass against the wrong source.
    newClaims: 7,
    policiesAwaitingCheck: 8,
    recommendationsAwaitingDisclosure: 9,
    /*
     * OWNER DECISIONS 185/187 — transfers TO this reader they have not acknowledged.
     *
     * 🔴 ZERO BY DEFAULT, unlike every sibling above, and the reason is what made nine tests
     * red when it was 10: this source is an EVENT, not a standing state, so «none» is the
     * ordinary case for almost every reader almost all the time. A nonzero default put an extra
     * item in every existing assertion about which sources a role gets and what the badge totals
     * — and those tests were right: a transfer is not part of the resting shape of the bell.
     *
     * ⟶ The test that is ABOUT it sets its own distinct value.
     */
    transferred: 0,
    /*
     * OWNER DECISION 135 — instrument figures this office has not been told about.
     *
     * 🔴 ZERO BY DEFAULT, for the reason the paragraph above records and which that batch paid
     * nine red tests to learn: this is the SECOND event source, so «none» is the resting state
     * of the bell for every office almost all the time. A nonzero default would put an extra item
     * in every existing assertion about which sources a role gets and what the badge totals.
     */
    legalValueChanges: 0,
    ...over.counts,
  };
  const repo = {
    countOverdueSlaTimers: vi.fn().mockResolvedValue(counts.sla),
    countOpenClaimFollowUps: vi.fn().mockResolvedValue(counts.claimFollowUp),
    countOpenTransactionMonitoringAlerts: vi.fn().mockResolvedValue(counts.aml),
    countPendingScreeningMatches: vi.fn().mockResolvedValue(counts.screening),
    countOpenServiceRequestsAssignedTo: vi
      .fn()
      .mockResolvedValue(counts.assigned),
    countOwnedCustomersPendingKyc: vi.fn().mockResolvedValue(counts.pendingKyc),
    countDeemedAcceptedApplicationsFor: vi.fn().mockResolvedValue(0),
    countCoverNotesEndingFor: vi.fn().mockResolvedValue(0),
    countNewClaims: vi.fn().mockResolvedValue(counts.newClaims),
    countPoliciesAwaitingCheck: vi
      .fn()
      .mockResolvedValue(counts.policiesAwaitingCheck),
    countRecommendationsAwaitingDisclosure: vi
      .fn()
      .mockResolvedValue(counts.recommendationsAwaitingDisclosure),
  };
  const permissions = {
    getCodesForUser: vi.fn().mockResolvedValue(new Set(over.granted ?? [])),
    markedCodesForOffice: vi.fn().mockResolvedValue(over.markedCodes ?? []),
  };
  const organizations = {
    findById: vi
      .fn()
      .mockResolvedValue(
        over.office === undefined
          ? { createdAt: new Date('2026-01-01T00:00:00Z') }
          : over.office,
      ),
  };
  const transfers = {
    countUnacknowledgedFor: vi.fn().mockResolvedValue(counts.transferred),
  };
  /*
   * OWNER DECISION 135's pair, and the two are mocked SEPARATELY on purpose: the service reads
   * the COUNT first and only fetches the LIST when the count is nonzero, which is the property
   * that keeps the badge true while the list is capped at twenty. A single mock serving both
   * could not tell a test whether that order held.
   */
  const legalValues = {
    countUnacknowledgedInstrumentChanges: vi
      .fn()
      .mockResolvedValue(counts.legalValueChanges),
    findUnacknowledgedInstrumentChanges: vi
      .fn()
      .mockResolvedValue(over.legalValueRows ?? []),
  };
  const service = new NotificationService(
    repo as unknown as NotificationRepository,
    permissions as unknown as PermissionsService,
    organizations as unknown as OrganizationRepository,
    transfers as unknown as OwnerTransferRepository,
    legalValues as unknown as LegalValueRepository,
    {
      countNewForCompany: vi.fn().mockResolvedValue(0),
      countAttentionForSender: vi.fn().mockResolvedValue(0),
    } as unknown as InsurerGateRepository,
    {
      draftsToAnswer: () => Promise.resolve(0),
      countWaitingFor: () => Promise.resolve(0),
    } as unknown as CompanyNoticeRepository,
    { actsAfterTheTerm: vi.fn().mockResolvedValue(0) } as never,
    { waitingErasures: vi.fn().mockResolvedValue(0) } as never,
    {
      noticesFor: vi
        .fn()
        .mockResolvedValue({ papers: [], importBatchIds: [], rows: 0 }),
    } as never,
    { forBell: vi.fn().mockResolvedValue([]) } as never,
    { count: vi.fn().mockResolvedValue(0) } as never,
    { count: vi.fn().mockResolvedValue(0) } as never,
    { waitingFor: vi.fn().mockResolvedValue(0) } as never,
    {
      lastEnd: vi.fn().mockResolvedValue(null),
      officeSince: vi.fn().mockResolvedValue(null),
    } as never,
    { findActiveFor: vi.fn().mockResolvedValue(null) } as never,
    { countDue: vi.fn().mockResolvedValue(0) } as never,
    { countWaiting: vi.fn().mockResolvedValue(0) } as never,
    {
      countWaiting: vi.fn().mockResolvedValue(0),
      staffChangesFor: vi.fn().mockResolvedValue([]),
      temporaryOf: vi.fn().mockResolvedValue([]),
    } as never,
    { countReadyToClose: vi.fn().mockResolvedValue(0) } as never,
  );
  return { service, repo, permissions, organizations, transfers, legalValues };
}

const user = (roles: string[]): AuthenticatedUser =>
  withDerivedPermissions({
    id: 'user-1',
    organizationId: 'org-1',
    email: 'a@b.test',
    roleIds: roles.map((r) => `id-${r}`),
    roles,
    sessionId: 'sess-1',
  });

const kinds = (r: { items: { kind: string }[] }) => r.items.map((i) => i.kind);

describe('NotificationService.list', () => {
  it('tells a reader nothing about work they could not already open', async () => {
    // No permissions at all: the two own-desk sources still appear, because
    // they are scoped to this user's own id. Nothing book-wide does.
    const { service, repo } = makeService({ granted: [] });
    const result = await service.list(user(['SALES_RELATIONSHIP_OFFICER']));

    expect(kinds(result)).toEqual([
      'service_request_assigned',
      'customer_pending_kyc',
    ]);
    // Not merely absent from the output — never counted at all. A count of
    // open AML alerts is itself a signal about the book.
    expect(repo.countOpenTransactionMonitoringAlerts).not.toHaveBeenCalled();
    expect(repo.countPendingScreeningMatches).not.toHaveBeenCalled();
    expect(repo.countOpenClaimFollowUps).not.toHaveBeenCalled();
  });

  it('includes a book-wide source only with the permission guarding its screen', async () => {
    const { service, repo } = makeService({ granted: ['aml.alert.open'] });
    const result = await service.list(user(['COMPLIANCE_OFFICER']));

    expect(kinds(result)).toContain('aml_alert');
    expect(kinds(result)).not.toContain('screening_match');
    expect(repo.countOpenTransactionMonitoringAlerts).toHaveBeenCalled();
    expect(repo.countPendingScreeningMatches).not.toHaveBeenCalled();
  });

  it('counts SLA escalations only for targets that name a role the reader holds', async () => {
    const { service, repo } = makeService({
      granted: ['sla-dashboard.view'],
    });
    await service.list(user(['CLAIMS_OFFICER']));

    // Scoped to the reader's own role, not every overdue timer on the book.
    expect(repo.countOverdueSlaTimers).toHaveBeenCalledWith(expect.any(Date), [
      'CLAIMS_OFFICER',
    ]);
  });

  it('skips the SLA source entirely for a role no escalation target names', async () => {
    // EXECUTIVE_MANAGEMENT holds sla-dashboard.view but is not an escalation
    // target, so there is no "your" overdue timer to report. The dashboard
    // still shows them everything — the bell is not the access control.
    const { service, repo } = makeService({ granted: ['sla-dashboard.view'] });
    const result = await service.list(user(['EXECUTIVE_MANAGEMENT']));

    expect(kinds(result)).not.toContain('sla_overdue');
    expect(repo.countOverdueSlaTimers).not.toHaveBeenCalled();
  });

  it('omits a source with nothing in it rather than reporting zero', async () => {
    const { service } = makeService({
      granted: ['aml.alert.open'],
      counts: { aml: 0, assigned: 0, pendingKyc: 0 },
    });
    const result = await service.list(user(['COMPLIANCE_OFFICER']));

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('totals the work, not the sources — the badge reads 4, not 2', async () => {
    /*
     * Decision 229 answer 12: the claim follow-up alert is no longer a source (the office reads
     * ONE line about late claims, on the day home), so its three items and its row left this
     * total — and holding its code brings no item, which is what the last line asserts.
     */
    const { service } = makeService({
      granted: ['aml.alert.open', 'claim.followup.manage'],
      counts: { aml: 2, claimFollowUp: 3, assigned: 2, pendingKyc: 0 },
    });
    const result = await service.list(user(['COMPLIANCE_OFFICER']));

    expect(result.items).toHaveLength(2);
    expect(result.total).toBe(4);
    expect(result.items.map((i) => i.kind)).not.toContain('claim_followup');
  });

  it('never returns anything but a kind, a count, a severity and a link', async () => {
    // The payload deliberately carries no names, no narrative and no ids:
    // reading those rows is a sensitive-data-access event, and a bell that
    // renders on every page load must not be one.
    const { service } = makeService({ granted: ['sanctions.screen'] });
    const result = await service.list(user(['COMPLIANCE_OFFICER']));

    for (const item of result.items) {
      expect(Object.keys(item).sort()).toEqual([
        'count',
        'href',
        'kind',
        'severity',
      ]);
    }
  });
});

/*
 * OWNER DECISION 131 — THE NEW-PERMISSION ITEM.
 *
 * «الصلاحية الجديدة بتنزل معلَّمة بالأخضر إنها جديدة ويوصل إشعار للأدمن، وهو بيقرر لمين يعطيها.»
 *
 * The bell is DERIVED, so "notify the administrator" is not a write: each reader's own request
 * asks whether they hold `role.update` and, if so, what their office has not decided on. The set
 * of people who see this item IS the set of active holders, computed one reader at a time.
 */
/**
 * 🔴 OWNER DECISION 167/10 — THE THREE THE FULL WALK FOUND MISSING.
 *
 * «تنبيهات: المطالبات بكل مطالبة جديدة · مدقّقة الوثائق بكل وثيقة صادرة · الاكتتاب حين تقف توصيته
 * بانتظار إفصاح، بآلية الإشعارات الموجودة».
 *
 * ## WHAT IS WORTH TESTING, AND IT IS NOT THAT A COUNT ARRIVES
 *
 * The mechanism was already built, so the only things that can be wrong are the three decisions
 * this batch made: WHICH permission each is keyed on, that a reader holding none of them is told
 * nothing, and that a zero is OMITTED rather than reported as «0 things to do».
 *
 * ⚠️ AND THE TWO OWN-DESK SOURCES ALWAYS APPEAR — they are scoped to the reader's own id and need
 * no permission. So «nobody else» below means «no other BOOK-WIDE source», which is what the
 * assertions say rather than asserting a bare length.
 */
describe('NotificationService.list — owner decision 167/10, the three new sources', () => {
  const OWN_DESK = ['service_request_assigned', 'customer_pending_kyc'];

  const CASES = [
    {
      kind: 'claim_new',
      permission: 'claim.register',
      count: 7,
      href: '/claims',
      severity: 'action',
    },
    {
      kind: 'policy_awaiting_check',
      permission: 'policy.check',
      count: 8,
      href: '/policies',
      severity: 'action',
    },
    {
      kind: 'recommendation_awaiting_disclosure',
      permission: 'conflict-of-interest.disclose',
      count: 9,
      href: '/opportunities',
      severity: 'warning',
    },
  ] as const;

  for (const c of CASES) {
    it(`${c.kind} reaches a holder of ${c.permission}, and no other book-wide source does`, async () => {
      const { service } = makeService({ granted: [c.permission] });
      const result = await service.list(user(['CLAIMS_OFFICER']));
      const mine = result.items.filter((i) => i.kind === c.kind);
      expect(mine).toHaveLength(1);
      expect(mine[0].count).toBe(c.count);
      expect(mine[0].href).toBe(c.href);
      expect(mine[0].severity).toBe(c.severity);
      /*
       * ⛔ AND NOTHING ELSE BOOK-WIDE CAME WITH IT, which is the one mistake this batch could
       * make: a source keyed on a permission its audience does not actually need would appear
       * here. The own-desk pair is excluded by name rather than by a length, because they are
       * scoped to the reader and not to a code.
       */
      expect(
        kinds(result)
          .filter((k) => !OWN_DESK.includes(k))
          .sort(),
      ).toEqual([c.kind]);
    });
  }

  it('⛔ a reader holding NONE of the three is told nothing about them', async () => {
    // The direction that proves the gating rather than the counts being non-zero.
    const { service } = makeService({ granted: [] });
    const result = await service.list(user(['SALES_RELATIONSHIP_OFFICER']));
    for (const c of CASES) {
      expect(kinds(result)).not.toContain(c.kind);
    }
  });

  it('⛔ and a ZERO is omitted rather than reported as «0 things to do»', async () => {
    const { service } = makeService({
      granted: CASES.map((c) => c.permission),
      counts: {
        newClaims: 0,
        policiesAwaitingCheck: 0,
        recommendationsAwaitingDisclosure: 0,
      },
    });
    const result = await service.list(user(['CLAIMS_OFFICER']));
    for (const c of CASES) {
      expect(kinds(result)).not.toContain(c.kind);
    }
  });

  it('all three together for a reader who holds all three', async () => {
    // Non-vacuity for the per-case tests: each asserts its kind is the only book-wide one, so
    // without this nothing would prove the three can coexist.
    const { service } = makeService({
      granted: CASES.map((c) => c.permission),
    });
    const result = await service.list(user(['CLAIMS_OFFICER']));
    expect(
      kinds(result)
        .filter((k) => !OWN_DESK.includes(k))
        .sort(),
    ).toEqual(CASES.map((c) => c.kind).sort());
  });
});

describe('NotificationService.list — decision 131, a permission the office has not decided on', () => {
  it('reaches a holder of role.update and nobody else', async () => {
    /*
     * The recipient rule, in both directions and in one test because it is ONE rule. `role.update`
     * gates `PUT /roles/:id/permissions` — the matrix — so the people who can act on the mark are
     * exactly the people told about it. A PERMISSION and never a role name, which is decision
     * 131's own requirement and this repository's standing one.
     */
    const withCode = makeService({
      granted: ['role.update'],
      markedCodes: ['legal-value.read'],
    });
    expect(
      kinds(await withCode.service.list(user(['OFFICE_ADMINISTRATOR']))),
    ).toContain('new_permission');

    const without = makeService({
      granted: ['aml.alert.open'],
      markedCodes: ['legal-value.read'],
    });
    expect(
      kinds(await without.service.list(user(['COMPLIANCE_OFFICER']))),
      'a reader who cannot edit the matrix is told about a permission they could not grant',
    ).not.toContain('new_permission');
  });

  it('is omitted entirely when the office has decided on everything', async () => {
    // An empty source is omitted rather than reported as "0 things to do" — this file's own rule.
    const { service } = makeService({
      granted: ['role.update'],
      markedCodes: [],
    });
    expect(
      kinds(await service.list(user(['OFFICE_ADMINISTRATOR']))),
    ).not.toContain('new_permission');
  });

  it('names WHICH permissions and what each controls — the sentence has slots', async () => {
    /*
     * 🔴 THE ONE SOURCE THAT NEEDS MORE THAN A COUNT, and the test says why.
     *
     * Decision 133's ratified sentence is «صلاحية جديدة في النظام: [اسمها]. [شرحها]. تتحكّم في:
     * [الشاشة أو الزر]. لم تُعطَ لأحد بعد — قرّر لمن تعطيها من مصفوفة الصلاحيات.» A count alone
     * would tell an administrator that SOMETHING arrived and not what, which is the one thing the
     * notification exists to prevent.
     */
    const { service } = makeService({
      granted: ['role.update'],
      markedCodes: ['legal-value.read', 'legal-value.declare'],
    });
    const result = await service.list(user(['OFFICE_ADMINISTRATOR']));
    const item = result.items.find((i) => i.kind === 'new_permission');

    expect(item?.count).toBe(2);
    expect(
      item?.href,
      'the link goes to the matrix, which is where the decision is made',
    ).toBe('/settings/roles');
    expect(item?.newPermissions?.map((p) => p.code)).toEqual([
      'legal-value.read',
      'legal-value.declare',
    ]);

    /*
     * AND THE PAYLOAD IS STILL KEYS, NEVER A SENTENCE — the boundary the test above draws, held
     * at the one place it bends. A permission code is catalogue metadata and not customer data,
     * so returning it does not reach the concern that keeps every other source to counts; the
     * NAME and the DESCRIPTION still come from the web's own dictionaries, in both languages.
     */
    for (const notice of item?.newPermissions ?? []) {
      expect(Object.keys(notice).sort()).toEqual(['code', 'routes', 'screen']);
    }
  });

  it('says nothing at all when the office row cannot be read', async () => {
    /*
     * Condition 1 is «arrived after this office was created», so with no office row there is no
     * `createdAt` to compare against and the rule cannot be evaluated. SILENCE is the right
     * answer: a missing nudge is a small loss, and marking every code new would be the noise the
     * mark is designed to avoid.
     */
    const { service, permissions } = makeService({
      granted: ['role.update'],
      markedCodes: ['legal-value.read'],
      office: null,
    });
    expect(
      kinds(await service.list(user(['OFFICE_ADMINISTRATOR']))),
    ).not.toContain('new_permission');
    expect(
      permissions.markedCodesForOffice,
      'the mark was computed even though its precondition could not be read',
    ).not.toHaveBeenCalled();
  });
});

describe('«نقل العميل» in the bell — owner decisions 185 and 187', () => {
  it('reaches a reader who holds NO permission at all, because it is their own desk', async () => {
    /*
     * 🔴 THE GATE IS THE `toUserId` COLUMN, NOT A CODE, and that is the whole reason this source is
     * in the personal-desk block rather than `BOOK_WIDE_SOURCES`. The one code message 66 mints is
     * held by a MANAGER; the readers a book moves TO are officers. Keying this on any permission
     * would mean the only people told about a transfer are the ones who performed it.
     */
    const { service, transfers } = makeService({
      counts: { transferred: 10 },
      granted: [],
    });

    const items = (await service.list(user(['SALES_RELATIONSHIP_OFFICER'])))
      .items;
    const mine = items.filter((i) => i.kind === 'owner_transfer_received');

    expect(mine).toHaveLength(1);
    expect(mine[0].count).toBe(10);
    expect(transfers.countUnacknowledgedFor).toHaveBeenCalledWith('user-1');
    // ⚠️ THE READER'S OWN ID AND NOTHING ELSE — one argument, so there is no shape of call by
    // which this counts somebody else's transfers.
    expect(transfers.countUnacknowledgedFor.mock.calls[0]).toHaveLength(1);
  });

  it('is a WARNING and not an action, because nothing the reader does removes it', async () => {
    const { service } = makeService({
      counts: { transferred: 3 },
      granted: [],
    });

    const row = (
      await service.list(user(['SALES_RELATIONSHIP_OFFICER']))
    ).items.find((i) => i.kind === 'owner_transfer_received');

    expect(row?.severity).toBe('warning');
    /*
     * ⚠️ AND THE href IS HOME. One code moves three record kinds, and this payload is a COUNT —
     * so it cannot say which. Naming `/customers` would send a reader who was handed a LEAD to a
     * list where nothing moved.
     */
    expect(row?.href).toBe('/');
  });

  it('⛔ and is omitted entirely when there is none, like every other source', async () => {
    const { service } = makeService({
      counts: { transferred: 0 },
      granted: [],
    });

    expect(
      kinds(await service.list(user(['SALES_RELATIONSHIP_OFFICER']))),
    ).not.toContain('owner_transfer_received');
  });
});
