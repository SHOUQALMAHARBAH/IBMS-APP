import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';

/**
 * MODULE 6's TWO NEW SCREENS, ON FIXTURES — their SHAPE and their four states.
 *
 * ⛔ THIS FILE PROVES NOTHING ABOUT DATA. Owner decision 206: a row closes on the coordinator's
 * walk, and what proves the product is `e2e/live/module-6-*.live.spec.ts`, against the real api
 * with no `page.route`. What is held here is what a fixture CAN hold: each screen draws its
 * rows, its empty sentence and its permission refusal, and has no serious accessibility fault.
 */
const ME_BASE = {
  id: 'user-1',
  email: 'compliance@ibms.test',
  fullName: 'Compliance Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

const TRANSFERS = [
  {
    id: 'dt-1',
    sentAt: '2026-12-20T09:15:00.000Z',
    sentByUserId: 'user-9',
    sentByName: 'Placement Officer',
    channel: 'DOWNLOADED_BY_EMPLOYEE',
    purpose: 'SHARING_WITH_INSURER',
    dataCategories: ['IDENTITY', 'CONTACT'],
    insurer: { id: 'ins-1', legalName: 'Acme Insurance', legalNameAr: null },
    customer: { id: 'cust-1', legalName: 'Northwind Trading' },
    consent: {
      id: 'consent-1',
      channel: 'IN_PERSON',
      consentTextVersion: '3',
      grantedAt: '2026-12-19T08:00:00.000Z',
    },
    rfq: { id: 'rfq-1', requestNumber: 'RFQ-2026-000041' },
  },
];

const APPLICATIONS = [
  {
    id: 'app-1',
    quotationId: 'q-1',
    opportunityId: 'opp-1',
    rfqId: 'rfq-1',
    requestNumber: 'RFQ-2026-000041',
    applicationReference: 'APP-77',
    receivedByInsurerOn: '2026-11-01T00:00:00.000Z',
    insurer: { id: 'ins-1', legalName: 'Acme Insurance', legalNameAr: null },
    customer: { id: 'cust-1', legalName: 'Northwind Trading' },
    article: 'Insurance Contracts Law No. 11 of 2026, art. 4/b',
    workingDays: 14,
    state: 'DEEMED_ACCEPTED',
    lastDayToRefuse: '2026-11-19',
    lateOrUnwrittenRefusal: null,
    responses: [],
    createdAt: '2026-11-01T10:00:00.000Z',
  },
];

const COVER_NOTES = [
  {
    id: 'cn-1',
    quotationId: 'q-1',
    opportunityId: 'opp-1',
    requestNumber: 'RFQ-2026-000041',
    coverNoteNumber: 'CN-5521',
    startsAt: '2026-12-20T08:30:00.000Z',
    endsAt: '2027-01-19T08:30:00.000Z',
    standing: 'IN_FORCE',
    fileName: 'cover.pdf',
    insurer: { legalName: 'Acme Insurance', legalNameAr: null },
    customer: { id: 'cust-1', legalName: 'Northwind Trading' },
    hasPolicy: false,
  },
];

async function mockLists(
  page: Page,
  opts: { transfers?: unknown; applications?: unknown; notes?: unknown } = {},
) {
  await page.route('http://localhost:4000/data-transfers**', (route) =>
    route.fulfill({ status: 200, json: opts.transfers ?? TRANSFERS }),
  );
  await page.route('http://localhost:4000/insurance-applications**', (route) =>
    route.fulfill({ status: 200, json: opts.applications ?? APPLICATIONS }),
  );
  await page.route('http://localhost:4000/cover-notes**', (route) =>
    route.fulfill({ status: 200, json: opts.notes ?? COVER_NOTES }),
  );
}

test.describe('/data-transfers — the register an inspection reads', () => {
  test('lists a send with its recipient, request, consent and sender', async ({
    page,
  }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockLists(page);
    await page.goto('/data-transfers');

    await expect(
      page.getByRole('heading', { name: 'Data transfer register' }),
    ).toBeVisible();
    const list = page.locator('[data-pipeline="data-transfers"]');
    await expect(list).toBeVisible();
    await expect(list.getByText('Northwind Trading')).toBeVisible();
    await expect(list.getByText('Acme Insurance')).toBeVisible();
    await expect(list.getByText('RFQ-2026-000041')).toBeVisible();
    await expect(list.getByText('Placement Officer')).toBeVisible();
  });

  test('module 19 part 0 item 2 — a send shows the LABELS of the boxes that left; an older row shows its categories as before', async ({
    page,
  }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockLists(page, {
      transfers: [
        // Written before the labels existed: no `sentBoxLabels` on the wire at all.
        TRANSFERS[0],
        {
          ...TRANSFERS[0],
          id: 'dt-2',
          rfq: { id: 'rfq-2', requestNumber: 'RFQ-2026-000042' },
          sentBoxLabels: ['اسم المؤمن له', 'رقم الهاتف'],
        },
      ],
    });
    await page.goto('/data-transfers');
    const list = page.locator('[data-pipeline="data-transfers"]');
    await expect(list.getByText('What was sent')).toBeVisible();
    await expect(
      list.getByText('Boxes sent (2): اسم المؤمن له، رقم الهاتف'),
    ).toBeVisible();
    // The old row is untouched: its two categories, in words.
    await expect(list.getByText('RFQ-2026-000041')).toBeVisible();
    await expect(list.getByText(/Identity/)).toHaveCount(1);
  });

  test('says so when nothing has been sent', async ({ page }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockLists(page, { transfers: [] });
    await page.goto('/data-transfers');
    await expect(
      page.getByText('No request has been sent to an insurance company yet.'),
    ).toBeVisible();
  });

  test('a reader without the code is told which permission, not shown an empty list', async ({
    page,
  }) => {
    await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await page.route('http://localhost:4000/data-transfers**', (route) =>
      route.fulfill({ status: 403, json: { code: 'PERMISSION_IS_NOT_HELD', message: 'no' } }),
    );
    await page.goto('/data-transfers');
    await expect(
      page.getByText('(data-transfer.read)', { exact: false }),
    ).toBeVisible();
  });

  test('has no serious/critical accessibility violations @a11y', async ({
    page,
  }) => {
    await mockAuth(page, ['COMPLIANCE_OFFICER']);
    await mockLists(page);
    await page.goto('/data-transfers');
    await expect(page.locator('[data-pipeline="data-transfers"]')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
});

test.describe('/insurance-applications — applications and cover notes', () => {
  test('shows the application’s deemed acceptance, then the cover note on its own tab', async ({
    page,
  }) => {
    await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await mockLists(page);
    await page.goto('/insurance-applications?tab=applications');

    await expect(
      page.getByRole('heading', {
        name: 'Insurance applications & cover notes',
      }),
    ).toBeVisible();
    const applications = page.locator('[data-pipeline="insurance-applications"]');
    await expect(applications).toBeVisible();
    await expect(applications.getByText('RFQ-2026-000041')).toBeVisible();
    await expect(applications.getByText('Deemed accepted')).toBeVisible();

    await page.getByRole('tab', { name: /Cover notes/ }).click();
    const notes = page.locator('[data-pipeline="cover-notes"]');
    await expect(notes).toBeVisible();
    await expect(notes.getByText('CN-5521')).toBeVisible();
    await expect(notes.getByText('In force')).toBeVisible();
  });

  test('says so when no application is recorded', async ({ page }) => {
    await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await mockLists(page, { applications: [], notes: [] });
    await page.goto('/insurance-applications?tab=applications');
    await expect(
      page.getByText('No insurance applications recorded.'),
    ).toBeVisible();
  });

  test('has no serious/critical accessibility violations @a11y', async ({
    page,
  }) => {
    await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
    await mockLists(page);
    await page.goto('/insurance-applications?tab=applications');
    await expect(page.locator('[data-pipeline="insurance-applications"]')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
});
