import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  CLAIMS_API,
  CLAIM_FILE_URL,
  claimFile,
  claimsPage,
  decidedClaim,
  sentClaim,
} from './fixtures/claim-file';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/**
 * WALK 3 (28 December 2026) — what the owner and the coordinator saw on the merged system, one
 * test for each row a screen answers. Row 1 is the api's: `brokerage-office-registration`.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

async function signIn(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'walk@ibms.test',
        fullName: 'لينا حداد',
        languagePreference: 'AR',
        mfaEnabled: false,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        department: null,
        organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        roles,
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route('http://localhost:4000/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

test('row 2 — a claim opened again asks for the company’s NEW decision first, and offers no «بلّغ العميل» as the step', async ({
  page,
}) => {
  await signIn(page, ['CLAIMS_OFFICER']);
  const reopened = decidedClaim(
    {},
    {
      nextStep: 'RECORD_NEW_DECISION',
      reopenings: [
        {
          reason: 'وصل ردّ جديد من الشركة بعد اعتراض العميل.',
          closedReason: null,
          closedWithoutTellingCustomer: false,
          reopenedByName: 'لينا حداد',
          reopenedAt: '2026-10-20T10:00:00.000Z',
        },
      ],
    },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(reopened) }),
  );
  await page.goto('/claims/clm-1');
  const step = page.getByTestId('claim-next-step');
  await expect(step).toContainText(ar('m10NextRecordNewDecision'));
  await expect(step).not.toContainText(ar('m10NextTell'));
  // The act beside the sentence is the one it names, and it is on the page once.
  await expect(page.getByTestId('claim-act-correct')).toHaveCount(1);
  await step.getByTestId('claim-act-correct').click();
  await expect(page.getByTestId('claim-act-panel')).toBeVisible();
});

test('row 3 — /screening-matches names the Jordanian list in words, and its introduction names all three lists', async ({
  page,
}) => {
  await signIn(page, ['COMPLIANCE_OFFICER']);
  const row = (id: string, listSource: string) => ({
    id,
    kycRecordId: 'kyc-1',
    customerId: 'cust-1',
    customerLegalName: 'شركة النور',
    customerStatus: 'ACTIVE',
    kycStatus: 'APPROVED',
    isEdd: false,
    subjectName: 'أحمد خالد',
    matchType: 'fuzzy',
    status: 'pending',
    detectedAt: '2026-12-10T00:00:00.000Z',
    reviewedByUserId: null,
    reviewedAt: null,
    reviewReason: null,
    clearanceProposedByUserId: null,
    clearanceProposedAt: null,
    clearanceProposalReason: null,
    listSource,
    listEntryName: 'أحمد خالد',
    listEntryRemarks: null,
    listEntryDelisted: false,
    caseStatus: 'UNDER_REVIEW',
    assignedToUserId: 'user-1',
    assignedAt: '2026-12-11T00:00:00.000Z',
    reviewStartedAt: '2026-12-11T09:00:00.000Z',
    escalatedToUserId: null,
    escalatedAt: null,
    escalationReason: null,
  });
  await page.route('**/screening/matches/pending-count', (route) =>
    route.fulfill({ status: 200, json: { pending: 2, watchlistReady: true } }),
  );
  await page.route('**/screening/reviewers', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/screening/matches?*', (route) =>
    route.fulfill({
      status: 200,
      json: [row('sm-1', 'JO_NATIONAL'), row('sm-2', 'OFAC_SDN (SDGT)')],
    }),
  );
  await page.goto('/screening-matches');
  const main = page.getByRole('main');
  await expect(main).toContainText(ar('m15ListJoNational'));
  await expect(main).toContainText(`${ar('wlSourceOfacSdn')} (SDGT)`);
  await expect(main).not.toContainText('JO_NATIONAL');
  await expect(main).not.toContainText('OFAC_SDN');
  await expect(main).toContainText(ar('smThirdListToo'));
});

test('row 4 — a complaint with no category is counted under a word, never under the api’s own key', async ({
  page,
}) => {
  await signIn(page, ['COMPLIANCE_OFFICER']);
  await page.route('http://localhost:4000/dashboards/compliance**', (route) =>
    route.fulfill({
      status: 200,
      json: {
        generatedAt: '2026-12-28T00:00:00.000Z',
        kyc: { byStatus: { DRAFT: 2 } },
        complaints: {
          byStatus: { LOGGED: 1 },
          byCategory: { denied_claim: 2, uncategorized: 3 },
        },
        complianceExceptions: {
          openAmlAlertsCount: 1,
          amlByPatternType: { other: 1 },
          lastSelfApprovalScan: null,
        },
        regulatoryFilings: {
          totalCount: 1,
          submittedCount: 1,
          overdueCount: 0,
          pendingCount: 0,
        },
        dsr: { openCount: 0, byStatus: { RECEIVED: 0 } },
        breachRegister: { openCount: 0, byStatus: { REPORTED: 0 } },
        dpiaBacklog: { pendingReviewCount: 0, byOutcome: { AUTO_APPROVED: 0 } },
      },
    }),
  );
  await page.goto('/dashboards/compliance');
  const chart = page.getByTestId('dcmp-chart-complaint-category');
  await expect(chart).toContainText(ar('dcmpCategoryNone'));
  await expect(chart).not.toContainText('uncategorized');
});

test('row 4, the sweep — /dashboards/policy names the insurance line in Arabic in its chart and its table', async ({
  page,
}) => {
  await signIn(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.route('http://localhost:4000/dashboards/policy**', (route) =>
    route.fulfill({
      status: 200,
      json: {
        generatedAt: '2026-12-28T00:00:00.000Z',
        metricScope: {
          activePoliciesCount: 'asOf',
          expiringPoliciesCount: 'asOf',
          newPoliciesIssuedCount: 'period',
          cancelledPolicies: 'period',
        },
        periodLabel: '2026-12',
        periodStart: '2026-12-01T00:00:00.000Z',
        periodEnd: '2027-01-01T00:00:00.000Z',
        renewalWindowDays: 90,
        activePoliciesCount: 4,
        expiringPoliciesCount: 1,
        newPoliciesIssuedCount: 1,
        cancelledPolicies: [
          {
            policyId: 'pol-1',
            policyNumber: 'POL-2026-001',
            customerName: 'شركة اليرموك',
            insuranceLine: 'Motor Fleet',
            insuranceLineAr: 'أسطول المركبات',
            reason: 'باع العميل المركبة.',
            cancelledAt: '2026-12-15T00:00:00.000Z',
          },
        ],
      },
    }),
  );
  await page.goto('/dashboards/policy');
  const main = page.getByRole('main');
  await expect(page.getByTestId('dpol-chart-cancel-line')).toContainText(
    'أسطول المركبات',
  );
  await expect(main).not.toContainText('Motor Fleet');
});

for (const width of [1440, 1280]) {
  test(`row 5 — on /claims at ${String(width)} a policy number stays on one line and a customer's name on two at most`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, ['CLAIMS_OFFICER']);
    const claim = sentClaim(
      {
        customerLegalName: 'شركة النخبة لتكنولوجيا المعلومات',
        policyNumber: 'POL-A-2026-0397',
        insurerClaimReference: 'INS-REF-1798844562350-669',
        money: {
          claimed: '127045.000',
          agreed: '127045.000',
          received: '100000.000',
          left: '27045.000',
          aboveClaimed: false,
        },
      },
      { late: true, lateSince: '2026-09-19T00:00:00.000Z', daysWaiting: 178 },
    );
    await page.route(`${CLAIMS_API}**`, (route) =>
      route.fulfill({
        status: 200,
        json: claimsPage([claim], { stageCounts: { SENT_TO_COMPANY: 1 } }),
      }),
    );
    await page.goto('/claims');
    const cells = page.locator('[data-pipeline-row] td');
    await expect(cells.nth(3)).toContainText('POL-A-2026-0397');
    /** How many lines the text of a cell is drawn on. */
    const lines = (index: number) =>
      cells.nth(index).evaluate((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        // Two pieces of one line overlap in height; two lines do not.
        const rects = [...range.getClientRects()]
          .filter((r) => r.width > 0 && r.height > 0)
          .sort((x, y) => x.top - y.top);
        let count = 0;
        let bottom = -Infinity;
        for (const r of rects) {
          if (r.top + r.height / 2 >= bottom) {
            count += 1;
            bottom = r.bottom;
          }
        }
        return count;
      });
    expect(await lines(3)).toBe(1);
    expect(await lines(2)).toBeLessThanOrEqual(2);
    // And the room was found inside the list: nothing slides sideways.
    const overflow = await page
      .locator('[data-pipeline-table]')
      .evaluate((table) => {
        const box = table.parentElement as HTMLElement;
        return box.scrollWidth - box.clientWidth;
      });
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
