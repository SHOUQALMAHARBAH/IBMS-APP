import { expect, test, type Locator, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { drawnOrder } from './support/drawn-order';
import { translate } from '../lib/i18n/translations';

/*
 * LEFT FROM MODULE 12 (decision 236): item 1 — what a phone draws in the OLDER lists' tables — and
 * item 6 — the main act of a screen is the main button.
 *
 * ⚠️ `toHaveText` cannot see item 1: the string never changes. So it is asserted on where each
 * character is DRAWN, and the plant takes the repair off the page and shows the old order.
 *
 * ⚠️ FIXTURES, NOT THE REAL API.
 */

const API = 'http://localhost:4000';

const ME = {
  id: 'user-1',
  email: 'demo@ibms.test',
  fullName: 'سامر الخطيب',
  languagePreference: 'AR',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  organizationType: 'BROKERAGE_OFFICE',
};

async function signIn(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, permissions: permissionsForRoles(roles) },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

async function mockCommission(page: Page) {
  await page.route(`${API}/commission/agreements**`, (route) =>
    route.fulfill({
      status: 200,
      json: [
        {
          id: 'ag-1',
          insurerId: 'ins-1',
          insurerName: 'شركة تجريبية للتأمين',
          insuranceLine: 'Property All Risks',
          insuranceLineAr: 'التأمين على الممتلكات ضد كل الأخطار',
          ratePercent: '12.50',
          vatRatePercent: '16.00',
          effectiveFrom: '2026-06-01T00:00:00.000Z',
          effectiveTo: null,
          isOpen: true,
        },
      ],
    }),
  );
  await page.route(`${API}/commission/insurers**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/insurance-lines**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

async function expectPrimary(button: Locator, name: string) {
  await expect(button).toHaveText(name);
  await expect(button).toHaveClass(/\bws-btn-primary\b/);
}

for (const width of [1440, 390]) {
  test(`item 1 — the commission list at ${width}: a rate is drawn «12.50%», its sign on the right`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await signIn(page, ['FINANCE_COLLECTIONS_OFFICER']);
    await mockCommission(page);
    await page.goto('/commission?tab=rates');
    await expect(page.locator('[data-pipeline-row="ag-1"]')).toContainText(
      '12.50%',
    );
    expect(await drawnOrder(page, '12.50%')).toBe('12.50%');
  });
}

test('item 1 — at 390 a date written after its column’s word keeps its order; without the isolation the same cell is drawn backwards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, ['FINANCE_COLLECTIONS_OFFICER']);
  await mockCommission(page);
  await page.goto('/commission?tab=rates');
  const row = page.locator('[data-pipeline-row="ag-1"]');
  await expect(row).toBeVisible();
  // A cell that is the caller's own element, holding a stored day as many of the lists do.
  await row.evaluate((tr) => {
    const td = document.createElement('td');
    td.setAttribute('data-cell-label', 'تاريخ السريان');
    td.innerHTML = '<span>2026-12-27</span>';
    tr.append(td);
  });
  expect(await drawnOrder(page, '2026-12-27')).toBe('2026-12-27');

  await page.addStyleTag({
    content:
      '[data-pipeline-table] td[data-cell-label]::before { unicode-bidi: normal !important; }',
  });
  expect(await drawnOrder(page, '2026-12-27')).toBe('27-12-2026');
});

test('item 1 — at 390 the totals line of an older list says which column each figure is, in the card’s own direction', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, ['FINANCE_COLLECTIONS_OFFICER']);
  await page.route(`${API}/insurer-accounting/differences**`, (route) =>
    route.fulfill({ json: { asOf: '2026-12-28', items: [] } }),
  );
  await page.route(`${API}/insurer-accounting/payables**`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        asOf: '2026-09-03T00:00:00.000Z',
        currency: 'JOD',
        rows: [
          {
            insurerId: 'i-1',
            insurerName: 'شركة تجريبية للتأمين',
            outstandingAmount: '105600.000',
            outstandingCount: 4,
            oldestCollectedAt: '2026-07-15T00:00:00.000Z',
            oldestDaysOutstanding: 50,
            remittedAmount: '20000.000',
            remittedCount: 1,
          },
        ],
        totals: {
          outstandingAmount: '105600.000',
          outstandingCount: 4,
          remittedAmount: '20000.000',
          remittedCount: 1,
          insurerCount: 1,
        },
      },
    }),
  );
  await page.goto('/insurer-accounting');
  const amount = page.locator('[data-pipeline-totals] > td').nth(1);
  await expect(amount).toContainText('105,600.000');
  await expect(amount).toHaveAttribute('data-cell-label', /[\u0600-\u06FF]/);
  await expect(amount).toHaveCSS('direction', 'rtl');
  expect(await drawnOrder(page, '105,600.000')).toBe('105,600.000');
});

test('item 6 — «تسجيل الشكوى» and «احفظ جهة الاتصال» are the main buttons of the complaints screen', async ({
  page,
}) => {
  await signIn(page, ['BRANCH_DEPARTMENT_MANAGER']);
  await page.route(`${API}/complaints**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/complaint-mechanism`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        officeName: 'مكتب تجريبي للوساطة',
        contact: { name: null, phone: null, email: null, address: null },
        contactMissing: true,
        retention: null,
      },
    }),
  );
  await page.goto('/complaints');
  await expectPrimary(
    page.getByTestId('complaint-new'),
    translate('AR', 'complaintsLogButton'),
  );
  await page.getByTestId('complaint-mechanism-edit').click();
  await expectPrimary(
    page.getByTestId('complaint-contact-save'),
    translate('AR', 'm12MechSave'),
  );
});

test('item 6 — «تسجيل الطلب» is the main button of the customer-requests screen', async ({
  page,
}) => {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await page.route(`${API}/service-requests**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto('/service-requests');
  await expectPrimary(
    page.getByTestId('sr-new'),
    translate('AR', 'srLogButton'),
  );
});
