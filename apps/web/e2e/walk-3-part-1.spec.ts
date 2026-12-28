import { expect, test, type Page } from '@playwright/test';
import {
  decidedClaim,
  decision,
  claimFile,
  CLAIM_FILE_URL,
  sentClaim,
} from './fixtures/claim-file';
import {
  anchoredEvaluateAll,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { mockSignedIn } from './support/signed-in';

/**
 * WALK 3 — the rows a browser is needed to see. The step-up is `step-up.spec.ts`, the React
 * warnings `react-warnings.test.tsx`, and the papers `papers.spec.ts`.
 */
const API = 'http://localhost:4000';
const PICTURES = process.env.MODULE_07_PICTURES === '1';

test('row 4 — a decision asks for the mandate only when the money passes through the office', async ({
  page,
}) => {
  await mockSignedIn(page, ['claim.read', 'claim.decision.record']);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ json: claimFile(sentClaim()) }),
  );
  const asked: string[] = [];
  await page.route(`${API}/mandates/**`, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ json: { needsReason: true } });
  });
  await page.goto('/claims/clm-1');
  await page
    .getByTestId('claim-next-step')
    .getByTestId('claim-act-decision')
    .click();
  const panel = page.getByTestId('claim-act-panel');
  const route = panel.getByTestId('claim-field-moneyRoute');
  await route.selectOption('customer');
  await expect(route).toHaveValue('customer');
  expect(asked).toEqual([]);
  await route.selectOption('office');
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  // A refusal brings no money, so the question goes with the amount.
  await panel.getByTestId('claim-field-decision').selectOption('REFUSED');
  await expect(route).toHaveCount(0);
});

test('row 4 — the way the money goes is read on the decision', async ({
  page,
}) => {
  await mockSignedIn(page, ['claim.read']);
  const paid = { ...decision(), moneyThroughOffice: false };
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({
      json: claimFile(
        decidedClaim({}, { decisions: [paid], decisionInForce: paid }),
      ),
    }),
  );
  await page.goto('/claims/clm-1');
  await expect(
    page.getByTestId('claim-decision').locator('[data-claim-money-route]'),
  ).toHaveText('الشركة تدفع للعميل مباشرة');
});

test('row 6 — before the button is pressed the page says what to do, and draws no loading', async ({
  page,
}) => {
  await mockSignedIn(page, ['planning-export.generate']);
  await page.goto('/planning-export');
  await expect(page.locator('[data-pex-empty]')).toContainText('اضغط');
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
});

// ─── Row 7 — the customer's nineteen tabs ───────────────────────────────────────────────────

const EVERY_TAB = [
  'customer.360-view.read',
  'customer.disability.manage',
  'consent.manage',
  'dsr.log',
  'mandate.read',
  'policy.read',
  'claim.read',
  'client-accounting.read',
  'complaint.log',
  'kyc.capture',
  'needs-assessment.capture',
  'risk-survey.capture',
  'insurance-program.read',
  'opportunity.read',
  'cross-sell.read',
  'up-sell.read',
];

async function openCustomer(page: Page) {
  await mockSignedIn(page, EVERY_TAB, 'AR', true);
  await page.route(`${API}/customers/cust-1**`, (route) =>
    route.fulfill({
      json: {
        id: 'cust-1',
        customerType: 'INDIVIDUAL',
        legalName: 'سلمى عبدالرحمن النور',
        status: 'ACTIVE',
        nationality: 'JO',
        country: 'JO',
        dateOfBirth: '1990-04-12',
        languagePreference: 'AR',
        ownerUserId: 'user-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    }),
  );
  await page.route(`${API}/customers/cust-1/**`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto('/customers/cust-1');
  await expect(page.getByRole('tab').first()).toBeVisible();
}

test('row 7 — at 1440 every tab is on the screen, grouped, and nothing slides', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCustomer(page);
  const tabs = await anchoredEvaluateAll(
    page.locator('[data-tab-groups] [role="tab"]'),
    (nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return {
          key: node.getAttribute('data-tab'),
          inside: box.width > 0 && box.left >= 0 && box.right <= innerWidth,
        };
      }),
  );
  expect(tabs.length).toBeGreaterThanOrEqual(15);
  expect(tabs.filter((tab) => !tab.inside)).toEqual([]);
  // The identity is the first pane and opens with the identity itself.
  expect(tabs[0].key).toBe('identity');
  const sliding = await page
    .locator('[data-tab-group-list]')
    .evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(sliding).toBeLessThanOrEqual(0);
  if (PICTURES)
    await page.screenshot({
      path: '../../docs/screens/module-07/customer-tabs-1440.jpeg',
      type: 'jpeg',
      quality: 70,
    });
});

test('row 7 — on a phone any tab is two presses away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCustomer(page);
  expect(await shellPiecesOutsideWindow(page)).toEqual([]);
  await expect(page.locator('[data-tab="claims"]')).toBeHidden();
  await page
    .locator('[data-tab-group-open]', { hasText: 'الوثائق والمطالبات' })
    .click();
  await expect(page.locator('[data-tab="claims"]')).toBeInViewport();
  if (PICTURES)
    await page.screenshot({
      fullPage: true,
      clip: { x: 0, y: 330, width: 390, height: 700 },
      path: '../../docs/screens/module-07/customer-tabs-390.jpeg',
      type: 'jpeg',
      quality: 70,
    });
  await page.locator('[data-tab="claims"]').click();
  await expect(page.locator('[data-tab="claims"]')).toHaveAttribute(
    'aria-selected',
    'true',
  );
});
