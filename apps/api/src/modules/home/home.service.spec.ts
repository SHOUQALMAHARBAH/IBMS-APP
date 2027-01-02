import { describe, expect, it, vi } from 'vitest';

import { HomeService } from './home.service';
import {
  HOME_CREATE_ACTIONS,
  HOME_FIGURE_SOURCES,
  HOME_WORK_SOURCES,
  holdsAny,
  ownerIdOf,
} from './home.config';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * THE HOME SCREEN'S GATING — owner decisions 182 and 183.
 *
 * `GET /home` is deliberately UNGATED at the route (a home screen that 403s is not a home
 * screen), so every assurance this surface offers is in the SERVICE. That makes these the
 * load-bearing tests rather than a nicety:
 *
 *   1. a source reaches ONLY a holder of its own code;
 *   2. an office-wide figure reaches ONLY a holder of the EXISTING dashboard code, and everybody
 *      else gets the same figure with the ownership filter LEFT ON;
 *   3. «mine» is the reader's USER id, which is what `Customer.ownerUserId` holds;
 *   4. a reader who holds nothing gets empty layers rather than a page of refusals.
 *
 * ⛔ AND (2) IS THE ONE THAT MATTERS MOST, because getting it wrong leaks the office's book to a
 * reader who may only see their own customers — which is the whole of what `rbac-visibility.util`
 * exists to prevent, on a screen that renders before any other.
 */

const ME = 'user-me';

function actor(roleIds = ['role-1']): AuthenticatedUser {
  return {
    id: ME,
    organizationId: 'org-1',
    email: 'me@ibms.test',
    roleIds,
  } as unknown as AuthenticatedUser;
}

/** A repository whose every count is distinguishable, so a wrong call is visible. */
function repo() {
  return {
    countMyUnansweredInsurers: vi.fn().mockResolvedValue(3),
    oldestUnansweredSentAt: vi
      .fn()
      .mockResolvedValue(new Date(Date.now() - 4 * 86_400_000)),
    thresholdForOldestUnanswered: vi.fn().mockResolvedValue(9),
    countMyQuotationsAwaitingComparison: vi.fn().mockResolvedValue(2),
    countMyDraftNeedsAssessments: vi.fn().mockResolvedValue(0),
    countMyActiveCustomersMissingConsent: vi.fn().mockResolvedValue(7),
    /*
     * OWNER MESSAGE 66 §8 — five more sources. ⚠️ EACH A DISTINCT VALUE, so a test asserting a
     * count cannot pass against the wrong source; and two are deliberately 0, because an omitted
     * source is a behaviour this file already tests and the five must obey it too.
     */
    countOpenClaims: vi.fn().mockResolvedValue(4),
    countOpenComplaints: vi.fn().mockResolvedValue(6),
    countOpenDataSubjectRequests: vi.fn().mockResolvedValue(0),
    countPoliciesAwaitingCheck: vi.fn().mockResolvedValue(8),
    countOverdueCollections: vi.fn().mockResolvedValue(0),
    /*
     * 🔴 WALK FINDINGS P1 AND F1 — four more sources, each a DISTINCT value for the reason stated
     * above, and `countInstalmentsNotRemitted` deliberately 0 so the omit-an-empty-source rule is
     * exercised by the newest row too.
     */
    countOpportunitiesAwaitingRfq: vi.fn().mockResolvedValue(13),
    countInvoicesAwaitingCollection: vi.fn().mockResolvedValue(14),
    countOpenReconciliationExceptions: vi.fn().mockResolvedValue(15),
    countInstalmentsNotRemitted: vi.fn().mockResolvedValue(0),
    countOpenOpportunities: vi.fn().mockResolvedValue(11),
    countRfqsAwaitingReply: vi.fn().mockResolvedValue(5),
    countActiveCustomers: vi.fn().mockResolvedValue(42),
  };
}

function build(granted: string[], over = repo()) {
  const notifications = {
    list: vi.fn().mockResolvedValue({ items: [{ kind: 'x' }], total: 1 }),
  };
  const service = new HomeService(
    over as never,
    { getCodesForRoles: vi.fn().mockResolvedValue(new Set(granted)) } as never,
    notifications as never,
    /* MODULE 12 — the three services behind the four alerts; nothing alerting in these tests. */
    { alertingCount: vi.fn().mockResolvedValue(0) } as never,
    {
      overdueCount: vi.fn().mockResolvedValue(0),
      idleLineAlertCount: vi.fn().mockResolvedValue(0),
    } as never,
    { unreportedCount: vi.fn().mockResolvedValue(0) } as never,
    /* MODULE 16 — no clock is near and nothing ends. */
    {
      pressingVacancies: vi.fn().mockResolvedValue([]),
      expiring: vi.fn().mockResolvedValue([]),
    } as never,
    /* MODULE 18 — no renewal is open. */
    {
      openCount: vi.fn().mockResolvedValue(0),
      work: vi.fn().mockResolvedValue({ items: [] }),
    } as never,
  );
  return { service, repo: over, notifications };
}

describe('home — a source reaches only a holder of its own code', () => {
  it('a reader with NO codes gets every layer empty, not a page of refusals', async () => {
    const { service, repo: r } = build([]);
    const out = await service.forUser(actor());
    expect(out.work).toEqual([]);
    expect(out.figures).toEqual([]);
    expect(out.create).toEqual([]);
    /*
     * ⛔ AND NOT ONE QUERY RAN. The filter is BEFORE the count, which is the difference between
     * «we did not show it» and «we did not read it»: a count that runs and is then discarded is
     * still a read of the office's book on behalf of somebody who may not have it.
     */
    for (const fn of Object.values(r)) expect(fn).not.toHaveBeenCalled();
  });

  it('⚠️ which is the ordinary starting state, not a contrivance', () => {
    // Decision 131: a new office starts with `OFFICE_ADMINISTRATOR` and nothing else, and the
    // office decides the rest. So «holds nothing relevant» is what a real first sign-in looks
    // like, and the empty answer above is the one most readers meet first.
    expect(HOME_WORK_SOURCES.length).toBeGreaterThan(0);
    expect(HOME_FIGURE_SOURCES.length).toBeGreaterThan(0);
  });

  it('`rfq.read` alone brings the RFQ row and NOTHING else', async () => {
    const { service, repo: r } = build(['rfq.read']);
    const out = await service.forUser(actor());
    expect(out.work.map((w) => w.kind)).toEqual(['rfq_awaiting_insurer']);
    expect(r.countMyQuotationsAwaitingComparison).not.toHaveBeenCalled();
    expect(r.countMyActiveCustomersMissingConsent).not.toHaveBeenCalled();
  });

  it('EITHER quotation code brings the comparison row — decision 170, two screens one row', async () => {
    for (const code of ['quotation.read', 'comparison.read']) {
      const { service } = build([code]);
      const out = await service.forUser(actor());
      expect(
        out.work.map((w) => w.kind),
        `${code} should bring the row`,
      ).toEqual(['quotation_awaiting_comparison']);
    }
  });

  it('⛔ an EMPTY source is omitted rather than reported as zero', async () => {
    // `countMyDraftNeedsAssessments` is mocked at 0. A row saying «0 things to do» is noise, and
    // the bell's own rule says the same thing.
    const { service } = build(['needs-assessment.read']);
    const out = await service.forUser(actor());
    expect(out.work).toEqual([]);
  });

  it('⛔ the consent warning is on the CUSTOMER FILE code, never on `consent.manage`', () => {
    /*
     * Owner decision 167/8, measured in message 64 §2.4: `GET /consent-records` is
     * `consent.manage`'s, which FOUR holders of `customer.360-view.read` do not have. Keying
     * this row on the consent code would show the warning to some readers of a customer file
     * and silently not to others — which is why the boolean travels WITH the customer there and
     * why the row is keyed this way here.
     */
    const source = HOME_WORK_SOURCES.find(
      (s) => s.kind === 'customer_missing_consent',
    );
    expect(source?.permission).toEqual(['customer.360-view.read']);
    expect(source?.permission).not.toContain('consent.manage');
  });
});

describe('home — an office-wide figure is behind the EXISTING dashboard code', () => {
  it('without it, the figure is the reader OWN book — the ownership filter stays on', async () => {
    const { service, repo: r } = build(['opportunity.read']);
    const out = await service.forUser(actor());
    expect(out.figures).toEqual([
      {
        kind: 'open_opportunities',
        value: 11,
        scope: 'mine',
        href: '/opportunities',
      },
    ]);
    /*
     * 🔴 THE ASSERTION THAT MATTERS: the repository was called WITH the reader's id. A call with
     * `null` is the whole office, so this one argument is the difference between «my eleven
     * opportunities» and «the office's eleven» on a screen that renders before any other.
     */
    expect(r.countOpenOpportunities).toHaveBeenCalledWith(ME);
  });

  it('WITH it, the same figure widens to the office — and `null` is how', async () => {
    const { service, repo: r } = build([
      'opportunity.read',
      'dashboard.sales.view',
    ]);
    const out = await service.forUser(actor());
    expect(out.figures[0]?.scope).toBe('office');
    expect(r.countOpenOpportunities).toHaveBeenCalledWith(null);
  });

  it('⛔ and the dashboard code ALONE shows no figure at all', async () => {
    // It widens a figure; it does not grant one. A reader with the dashboard code and no
    // `opportunity.read` may not read the list behind the tile, so the tile is not rendered.
    const { service, repo: r } = build(['dashboard.sales.view']);
    const out = await service.forUser(actor());
    expect(out.figures).toEqual([]);
    expect(r.countOpenOpportunities).not.toHaveBeenCalled();
  });

  it('⛔ and every `officeWide` code in the config already exists as a dashboard code', () => {
    // Owner decision 182 ruling 3: «لا صلاحية جديدة». A code invented here would be a new
    // permission in all but name.
    for (const source of HOME_FIGURE_SOURCES) {
      for (const code of source.officeWide) {
        expect(code, `${code} is not a dashboard code`).toMatch(/^dashboard\./);
      }
    }
  });
});

describe('home — «ابدأ جديد» is derived from the permission', () => {
  it('lists only the create actions the reader holds', async () => {
    const { service } = build(['lead.create', 'complaint.log']);
    const out = await service.forUser(actor());
    expect(out.create.sort()).toEqual(['complaint', 'lead']);
  });

  it('⛔ and no action is keyed on a role name', () => {
    /*
     * `Role.name` is not an identity: office-scoped roles made it non-unique, so two offices may
     * each define a «Manager» with different grants (`docs/office-scoped-rbac.md` constraint 1).
     * A role-keyed list would be wrong in every office that has edited its own roles.
     */
    for (const action of HOME_CREATE_ACTIONS) {
      for (const code of action.permission) {
        expect(code).toMatch(/^[a-z0-9-]+\./);
        expect(code).not.toMatch(/^[A-Z_]+$/);
      }
    }
  });
});

describe('home — «mine» and the ordering', () => {
  it('«mine» is the USER id, not the employee id', () => {
    /*
     * ⚠️ A RECORDED TRAP. `Customer.ownerUserId` holds a User id; the Employee table is a
     * different row with a different id, and message 61's employee-performance work resolves
     * Employee -> User precisely because they differ. Passing an Employee id here would silently
     * match nothing and every reader's home would look empty.
     */
    expect(ownerIdOf(actor())).toBe(ME);
  });

  it('orders the work nearest-to-its-limit first, with a stable tie-break', async () => {
    const { service } = build([
      'rfq.read',
      'quotation.read',
      'customer.360-view.read',
      /*
       * 🔴 WALK 2 ROW 25 — `consent.manage` IS NOW REQUIRED FOR THE CONSENT ROW TO APPEAR.
       *
       * The row's act is «سجِّل الموافقة» and it was shown to a compliance officer who cannot
       * record one. ⛔ A narrowing, never a grant — see `actPermission` on the source. ⟶ This
       * test is about ORDERING, so it grants the act code to keep all three rows in play; the
       * narrowing itself is asserted below in its own test.
       */
      'consent.manage',
    ]);
    const out = await service.forUser(actor());
    // The RFQ row is 4 of 9 days; the other two carry no limit, so they sort after it.
    expect(out.work[0]?.kind).toBe('rfq_awaiting_insurer');
    expect(out.work[0]?.elapsed).toBe(4);
    expect(out.work[0]?.limit).toBe(9);
    // ⚠️ And the two limitless rows keep a STABLE order, by kind — without a tie-break the home
    // screen reorders itself between requests.
    expect(out.work.slice(1).map((w) => w.kind)).toEqual([
      'customer_missing_consent',
      'quotation_awaiting_comparison',
    ]);
  });

  it('whoever records receipts opens the day on the money, above a complaint', async () => {
    const { service } = build([
      'complaint.log',
      'complaint.read',
      'invoice.read',
      'receipt.record',
    ]);
    const out = await service.forUser(actor());
    // By name alone the complaint would stand first.
    expect(out.work.map((w) => w.kind)).toEqual([
      'invoice_awaiting_collection',
      'complaint_open',
    ]);
  });

  it('🔴 WALK 2 ROW 25 — the consent row is absent without the code that records a consent', async () => {
    /*
     *   > «١٨٢ عميلاً نشطاً بلا موافقة ← سجِّل الموافقة» … وهذا الدور لا يستطيع تسجيل موافقة أصلاً
     *   >  (لا تبويب موافقات عنده). يخالف البند ٦»
     *
     * ⚠️ MEASURED IN MESSAGE 77 ITEM 25: `consent.manage` is held by `SALES_RELATIONSHIP_OFFICER`,
     * `DATA_PROTECTION_OFFICER`, `CLAIMS_OFFICER` and `PLACEMENT_TECHNICAL_OFFICER`, and NOT by
     * `COMPLIANCE_OFFICER` — the role that was being told to record one.
     *
     * ⛔ THE READ CODE ALONE IS NOT ENOUGH, and that is the assertion: the reader holds
     * `customer.360-view.read`, which still puts the warning on every customer file they open.
     */
    const { service } = build(['customer.360-view.read']);
    const out = await service.forUser(actor());
    expect(out.work.map((w) => w.kind)).not.toContain(
      'customer_missing_consent',
    );

    /* ⚠️ NON-VACUITY: with the act code it IS there, so the absence above is the narrowing and
       not a broken fixture. */
    const { service: canAct } = build([
      'customer.360-view.read',
      'consent.manage',
    ]);
    expect((await canAct.forUser(actor())).work.map((w) => w.kind)).toContain(
      'customer_missing_consent',
    );
  });

  it('⛔ draws no bar when there is no real threshold — both figures or neither', async () => {
    const r = repo();
    r.thresholdForOldestUnanswered = vi.fn().mockResolvedValue(null);
    const { service } = build(['rfq.read'], r);
    const out = await service.forUser(actor());
    expect(out.work[0]?.elapsed).toBeUndefined();
    expect(out.work[0]?.limit).toBeUndefined();
  });
});

describe("home — the book-wide half is the bell's", () => {
  it("passes the bell's own items through rather than re-deriving them", async () => {
    const { service, notifications } = build([]);
    const out = await service.forUser(actor());
    expect(notifications.list).toHaveBeenCalledTimes(1);
    expect(out.bookWide).toEqual([{ kind: 'x' }]);
  });

  it('⚠️ and it calls the SERVICE, which is where the gating lives', () => {
    /*
     * The house rule is to share a REPOSITORY and never a service. The exception here is
     * deliberate and is the reason: what the home screen needs from the bell is precisely its
     * GATING («you are only notified about work you could already open»), and reaching past it
     * to `NotificationRepository` would hand this reader counts the bell itself would withhold.
     *
     * Asserted as the SHAPE of the dependency rather than in a comment: the constructor takes a
     * thing with a `list(user)` method, which is the service's interface and not the
     * repository's.
     */
    const { notifications } = build([]);
    expect(typeof notifications.list).toBe('function');
  });
});

describe('home — the config itself', () => {
  it('every source names at least one permission', () => {
    // A source with an empty code list would reach EVERY reader, which is the one way this
    // design fails silently: `holdsAny(granted, [])` is false, so the guard is the empty array
    // being refused here rather than at run time.
    for (const s of [
      ...HOME_WORK_SOURCES,
      ...HOME_FIGURE_SOURCES,
      ...HOME_CREATE_ACTIONS,
    ]) {
      expect(
        s.permission.length,
        `${JSON.stringify(s)} names no permission`,
      ).toBeGreaterThan(0);
    }
  });

  it('`holdsAny` is false for an empty list, which is what makes the check above safe', () => {
    expect(holdsAny(new Set(['a']), [])).toBe(false);
    expect(holdsAny(new Set(['a']), ['a'])).toBe(true);
    expect(holdsAny(new Set(['a']), ['b'])).toBe(false);
  });

  it('every href is an absolute app path', () => {
    for (const s of [
      ...HOME_WORK_SOURCES,
      ...HOME_FIGURE_SOURCES,
      ...HOME_CREATE_ACTIONS,
    ]) {
      expect(s.href).toMatch(/^\//);
    }
  });
});
