import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from './support/anchored';
import {
  choosePaper,
  mockPapers,
  mockSlowPapers,
  STORED_PAPER_ID,
} from './support/paper';
import { mockSignedIn } from './support/signed-in';

/**
 * WALK 3, PART 2, ROW 1 — a paper is uploaded, on every screen that used to ask for a typed
 * «مرجع التخزين». The provider's two forms and issuance carry their own in their own files.
 */
const API = 'http://localhost:4000';
const NOT_STORED = 'لا ملف محفوظ لهذه الورقة';

const STORED = {
  id: 'doc-new',
  category: 'APPLICATION_PROPOSAL',
  classification: 'HIGHLY_CONFIDENTIAL',
  fileName: 'هوية-سلمى.pdf',
  storageRef: 'db:documentContent/doc-new',
  createdAt: '2026-12-28T00:00:00.000Z',
};
const TYPED = {
  ...STORED,
  id: 'doc-old',
  fileName: 'old.pdf',
  storageRef: 'خزانة 4',
};

const CUSTOMER = {
  id: 'cust-1',
  customerType: 'INDIVIDUAL',
  legalName: 'سلمى النور',
  ownerUserId: 'user-1',
  createdAt: '2026-01-01T00:00:00.000Z',
};

async function openPapers(page: Page, permissions: string[]) {
  await mockSignedIn(page, permissions);
  const rows = [STORED, TYPED];
  await page.route(`${API}/customers/cust-1**`, (route) =>
    route.fulfill({ json: CUSTOMER }),
  );
  await page.route(`${API}/customers/cust-1/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/content'))
      return route.fulfill({
        contentType: 'application/pdf',
        body: '%PDF-1.4',
      });
    if (!path.endsWith('/documents')) return route.fulfill({ json: [] });
    if (route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      rows.push({ ...STORED, id: 'doc-added', fileName: 'جواز.pdf' });
      return route.fulfill({ status: 201, json: rows[2] });
    }
    return route.fulfill({ json: rows });
  });
  const sent: unknown[] = [];
  await page.goto('/customers/cust-1?pane=documents');
  await expect(page.getByTestId('customer-pane-documents')).toBeVisible();
  return sent;
}

test('a customer’s paper opens from his file, and an old row says there is none', async ({
  page,
}) => {
  await openPapers(page, ['customer.360-view.read']);
  const pane = page.getByTestId('customer-pane-documents');
  const asked = page.waitForRequest(/documents\/doc-new\/content/);
  await pane.getByTestId('customer-paper-open-doc-new').click();
  await asked;
  await expect(pane.locator('[data-paper-not-stored="doc-old"]')).toContainText(
    NOT_STORED,
  );
  await expect(pane).not.toContainText('خزانة 4');
  // A reader who does not take KYC is offered no upload.
  await expect(page.getByTestId('customer-paper-add')).toHaveCount(0);
});

test('one is added from the file: uploaded on choosing, then filed by its id', async ({
  page,
}) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  const calls = await mockPapers(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');

  // Nothing chosen: the box says so and nothing is sent.
  await panel.getByTestId('customer-paper-submit').click();
  await expect(panel.getByRole('alert')).toContainText('الورقة');
  expect(sent).toEqual([]);

  await choosePaper(panel, 'customer-paper', 'خطأ.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('خطأ.pdf');
  // Another one replaces it, and the first is not left behind.
  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  await expect.poll(() => calls.removed).toEqual([STORED_PAPER_ID]);

  await panel.getByTestId('customer-paper-submit').click();
  await expect(page.getByTestId('customer-paper-open-doc-added')).toBeVisible();
  expect(sent).toEqual([
    {
      classification: 'CONFIDENTIAL',
      paperId: STORED_PAPER_ID.replace(/1$/, '2'),
    },
  ]);
});

test('a refused file is said under its box, and the act waits for one that is stored', async ({
  page,
}) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  await mockPapers(page, () => ({
    status: 422,
    json: { code: 'RECORD_PAPER_NOT_PDF_OR_IMAGE', message: 'x' },
  }));
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  await choosePaper(panel, 'customer-paper');
  await expect(panel.getByRole('alert')).toBeVisible();
  await panel.getByTestId('customer-paper-submit').click();
  await expect(panel.getByRole('alert').first()).toBeVisible();
  expect(sent).toEqual([]);
});

test('a form waits for the file that is still on its way', async ({ page }) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  const arrive = await mockSlowPapers(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await panel.getByTestId('customer-paper-submit').click();
  await expect(panel.getByRole('alert')).toContainText(
    'ما زال الملف يُرفَع. انتظر حتى يكتمل رفعه.',
  );
  expect(sent).toEqual([]);
  await arrive('جواز.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  await panel.getByTestId('customer-paper-submit').click();
  await expect.poll(() => sent).toHaveLength(1);
});

for (const width of [1440, 390]) {
  test(`the papers and their panel stay inside the window at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPapers(page, ['customer.360-view.read', 'kyc.capture']);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    await page.getByTestId('customer-paper-add').click();
    const button = page.getByTestId('customer-paper-choose');
    await expect(button).toBeInViewport();
  });
}

test('the wizard uploads the paper; a draft’s old row says it holds none and is not sent', async ({
  page,
}) => {
  await mockSignedIn(page, [
    'customer.create',
    'kyc.capture',
    'customer.360-view.read',
  ]);
  const calls = await mockPapers(page);
  const sent: unknown[] = [];
  await page.route(`${API}/customers/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/documents') && route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: STORED });
    }
    if (path.endsWith('/kyc'))
      return route.fulfill({ status: 201, json: { id: 'kyc-1' } });
    return route.fulfill({ json: [] });
  });
  await page.route(`${API}/customers`, (route) =>
    route.fulfill({ status: 201, json: CUSTOMER }),
  );
  await page.route(`${API}/kyc-records/**`, (route) =>
    route.fulfill({ status: 201, json: { id: 'kyc-1' } }),
  );
  await page.route(`${API}/customers/duplicate-name-check**`, (route) =>
    route.fulfill({ json: { canonicalKey: 'k', matches: [] } }),
  );
  await page.route(`${API}/customers/onboarding-draft`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            customerType: 'INDIVIDUAL',
            step: 'documents',
            profile: {
              givenName: 'سلمى',
              familyName: 'النور',
              nationalId: '9901012345',
              dateOfBirth: '1990-01-01',
              nationality: 'JO',
              contactPhone: '+962790000000',
              contactEmail: 'salma@example.test',
              languagePreference: 'AR',
            },
            ubos: [],
            documents: [
              { fileName: 'قديم.pdf', classification: 'CONFIDENTIAL' },
            ],
            updatedAt: '2026-12-28T00:00:00.000Z',
          },
        })
      : route.fulfill({ json: { discarded: true } }),
  );

  await page.goto('/customers/new');
  await expect(page.locator('[data-draft-paper-lost="0"]')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('مرجع التخزين');
  await choosePaper(page, 'wizard-paper', 'هوية.pdf');
  await expect(page.getByTestId('wizard-paper-name')).toHaveText('هوية.pdf');
  await page.getByRole('button', { name: 'إرفاق مستند' }).click();
  await expect(page.locator('main')).toContainText('هوية.pdf');
  expect(calls.uploads).toHaveLength(1);

  await page.locator('nav [data-step="review"]').click();
  await page.getByTestId('wizard-finish').click();
  await expect
    .poll(() => sent)
    .toEqual([{ classification: 'CONFIDENTIAL', paperId: STORED_PAPER_ID }]);
});
