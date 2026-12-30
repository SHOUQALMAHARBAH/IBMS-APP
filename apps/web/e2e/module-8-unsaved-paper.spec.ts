import { expect, test, type Page } from '@playwright/test';

import { translate, type TranslationKey } from '../lib/i18n/translations';
import {
  choosePaper,
  mockPapers,
  STORED_PAPER_ID,
  type WaitingPaperFixture,
} from './support/paper';
import { mockSignedIn } from './support/signed-in';

/**
 * OWNER DECISION 241/5 — a paper uploaded and not yet saved reminds the employee.
 *
 * The shared paper box carries the four parts, so they are proved here on one form that is a side
 * panel (a customer's «إضافة ورقة»). The page form, the wizard and the long panel on a phone are in
 * the specs that hold those screens' fixtures.
 */
const API = 'http://localhost:4000';
const ar = (key: TranslationKey) => translate('AR', key);

// Hers, byte for byte.
const NOT_SAVED_YET = 'لم تُحفَظ بعد';
const SAVE_WITH_PAPER = 'احفظ مع الورقة';
const USE_IT = 'استعملها';
const DELETE_IT = 'احذفها';

const CUSTOMER = {
  id: 'cust-1',
  customerType: 'INDIVIDUAL',
  legalName: 'سلمى النور',
  ownerUserId: 'user-1',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const FILED = {
  id: 'doc-added',
  category: 'APPLICATION_PROPOSAL',
  classification: 'CONFIDENTIAL',
  fileName: 'جواز.pdf',
  storageRef: 'db:documentContent/doc-added',
  createdAt: '2026-12-28T00:00:00.000Z',
};
const FORM_ADDRESS = '/customers/cust-1?pane=documents';

async function openFile(
  page: Page,
  address = FORM_ADDRESS,
  waiting: readonly WaitingPaperFixture[] = [],
) {
  await mockSignedIn(page, ['customer.360-view.read', 'kyc.capture']);
  const sent: unknown[] = [];
  const rows: unknown[] = [];
  await page.route(`${API}/customers/cust-1**`, (route) =>
    route.fulfill({ json: CUSTOMER }),
  );
  await page.route(`${API}/customers/cust-1/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!path.endsWith('/documents')) return route.fulfill({ json: [] });
    if (route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      rows.push(FILED);
      return route.fulfill({ status: 201, json: FILED });
    }
    return route.fulfill({ json: rows });
  });
  const calls = await mockPapers(page, undefined, waiting);
  await page.goto(address);
  await expect(page.getByTestId('customer-pane-documents')).toBeVisible();
  return { sent, calls };
}

async function openPanelWithPaper(page: Page) {
  const opened = await openFile(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  return { ...opened, panel };
}

test('an uploaded paper says it is not saved yet, and the save button says it saves with the paper', async ({
  page,
}) => {
  await openFile(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  const save = panel.getByTestId('customer-paper-submit');

  // Before a paper: the button's own words, and no mark.
  await expect(save).toHaveText(ar('m7PaperAddSubmit'));
  await expect(panel.locator('[data-paper-unsaved]')).toHaveCount(0);

  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await expect(panel.locator('[data-paper-unsaved]')).toHaveText(NOT_SAVED_YET);
  await expect(save).toHaveText(SAVE_WITH_PAPER);
});

test('the box tells the api which form and which box the paper was chosen in', async ({
  page,
}) => {
  const { calls } = await openPanelWithPaper(page);
  expect(calls.origins).toEqual([
    { formPath: FORM_ADDRESS, boxName: 'paperId' },
  ]);
});

test('saved, the form is left with no question, and opened again its button says its own words', async ({
  page,
}) => {
  const { sent, calls, panel } = await openPanelWithPaper(page);
  await panel.getByTestId('customer-paper-kind').selectOption('OTHER');
  await panel.getByTestId('customer-paper-submit').click();
  await expect(page.getByTestId('customer-paper-open-doc-added')).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('unsaved-paper-leave')).toHaveCount(0);
  expect(sent).toEqual([
    { classification: 'CONFIDENTIAL', kind: 'OTHER', paperId: STORED_PAPER_ID },
  ]);
  expect(calls.removed).toEqual([]);

  await page.getByTestId('customer-paper-add').click();
  await expect(panel.getByTestId('customer-paper-submit')).toHaveText(
    ar('m7PaperAddSubmit'),
  );
});

test('closing the panel with a paper asks; «ابقَ في النموذج» keeps the form and the paper', async ({
  page,
}) => {
  const { calls, panel } = await openPanelWithPaper(page);
  await panel.getByRole('button', { name: ar('commonClose') }).click();

  const question = page.getByTestId('unsaved-paper-leave');
  await expect(question).toContainText(ar('unsavedPaperLeaveHeading'));
  // Three answers, and no fourth.
  await expect(question.getByRole('button')).toHaveText([
    ar('unsavedPaperLeaveStay'),
    ar('unsavedPaperLeaveDelete'),
    ar('unsavedPaperLeaveSave'),
  ]);

  await question
    .getByRole('button', { name: ar('unsavedPaperLeaveStay') })
    .click();
  await expect(question).toHaveCount(0);
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  expect(calls.removed).toEqual([]);

  // Escape is the same question, not a way round it.
  await page.keyboard.press('Escape');
  await expect(question).toBeVisible();
});

test('«اخرج واحذف الورقة» removes the paper from the store and closes the form', async ({
  page,
}) => {
  const { sent, calls, panel } = await openPanelWithPaper(page);
  await panel.getByRole('button', { name: ar('commonClose') }).click();
  await page
    .getByTestId('unsaved-paper-leave')
    .getByRole('button', { name: ar('unsavedPaperLeaveDelete') })
    .click();
  await expect(panel).toBeHidden();
  expect(calls.removed).toEqual([STORED_PAPER_ID]);
  expect(sent).toEqual([]);

  // Opened again, the form is empty: no paper, no mark, its own words.
  await page.getByTestId('customer-paper-add').click();
  await expect(panel.getByTestId('customer-paper-submit')).toHaveText(
    ar('m7PaperAddSubmit'),
  );
  await expect(panel.locator('[data-paper-unsaved]')).toHaveCount(0);
});

test('«احفظ» sends the form the paper stands in, as its own button does', async ({
  page,
}) => {
  const { sent, calls, panel } = await openPanelWithPaper(page);
  // A box still empty is said in the form, and the paper stays.
  await panel.getByRole('button', { name: ar('commonClose') }).click();
  const save = page
    .getByTestId('unsaved-paper-leave')
    .getByRole('button', { name: ar('unsavedPaperLeaveSave'), exact: true });
  await save.click();
  const kind = panel.getByTestId('customer-paper-kind');
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toEqual([]);

  await kind.selectOption('OTHER');
  await panel.getByRole('button', { name: ar('commonClose') }).click();
  await save.click();
  await expect(page.getByTestId('customer-paper-open-doc-added')).toBeVisible();
  await expect(panel).toBeHidden();
  expect(sent).toEqual([
    { classification: 'CONFIDENTIAL', kind: 'OTHER', paperId: STORED_PAPER_ID },
  ]);
  expect(calls.removed).toEqual([]);
});

test('a paper that could not be deleted keeps the reader in the form, and says so', async ({
  page,
}) => {
  const { panel } = await openPanelWithPaper(page);
  await page.route(`${API}/papers/**`, (route) =>
    route.request().method() === 'DELETE'
      ? route.fulfill({ status: 500, json: { message: 'x' } })
      : route.fallback(),
  );
  await panel.getByRole('button', { name: ar('commonClose') }).click();
  const question = page.getByTestId('unsaved-paper-leave');
  await question
    .getByRole('button', { name: ar('unsavedPaperLeaveDelete') })
    .click();
  await expect(question.getByRole('alert')).toContainText(
    ar('unsavedPaperDeleteError'),
  );
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
});

const LEFT_BEHIND: WaitingPaperFixture = {
  id: '7a1f0c0d-0000-4000-8000-0000000000aa',
  fileName: 'هوية-سلمى.pdf',
  boxName: 'paperId',
};
const FROM_THE_BELL = `${FORM_ADDRESS}&unsavedPaper=${LEFT_BEHIND.id}`;

test('the bell opens the same form with the paper offered in its box; «استعملها» puts it there', async ({
  page,
}) => {
  const { sent, calls } = await openFile(page, FROM_THE_BELL, [LEFT_BEHIND]);
  // Nobody pressed «إضافة ورقة»: the panel opened for the paper.
  const panel = page.getByTestId('customer-paper-panel');
  const offer = panel.locator(`[data-paper-offer="${LEFT_BEHIND.id}"]`);
  await expect(offer).toContainText('هوية-سلمى.pdf');
  await expect(offer.getByRole('button')).toHaveText([USE_IT, DELETE_IT]);

  await panel.getByTestId('customer-paper-offer-use').click();
  await expect(panel.getByTestId('customer-paper-name')).toHaveText(
    'هوية-سلمى.pdf',
  );
  await expect(panel.locator('[data-paper-unsaved]')).toHaveText(NOT_SAVED_YET);
  await expect(offer).toHaveCount(0);
  // The address stops naming a paper that was dealt with.
  await expect(page).toHaveURL(/\/customers\/cust-1\?pane=documents$/);
  expect(calls.uploads).toEqual([]);

  await panel.getByTestId('customer-paper-kind').selectOption('OTHER');
  await panel.getByTestId('customer-paper-submit').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        classification: 'CONFIDENTIAL',
        kind: 'OTHER',
        paperId: LEFT_BEHIND.id,
      },
    ]);
});

test('«احذفها» removes the offered paper and leaves the box empty', async ({
  page,
}) => {
  const { calls } = await openFile(page, FROM_THE_BELL, [LEFT_BEHIND]);
  const panel = page.getByTestId('customer-paper-panel');
  await panel.getByTestId('customer-paper-offer-delete').click();
  await expect(
    panel.locator(`[data-paper-offer="${LEFT_BEHIND.id}"]`),
  ).toHaveCount(0);
  expect(calls.removed).toEqual([LEFT_BEHIND.id]);
  await expect(page).toHaveURL(/\/customers\/cust-1\?pane=documents$/);
  await expect(panel.getByTestId('customer-paper-choose')).toBeVisible();
  // Nothing is held, so the panel closes without a question.
  await panel.getByRole('button', { name: ar('commonClose') }).click();
  await expect(panel).toBeHidden();
});

test('a paper that is gone meanwhile is said in words, once, and nothing is offered', async ({
  page,
}) => {
  await openFile(page, FROM_THE_BELL, []);
  const panel = page.getByTestId('customer-paper-panel');
  await expect(panel.locator('[data-paper-gone]')).toHaveText(
    ar('unsavedPaperGone'),
  );
  await expect(panel.locator('[data-paper-offer]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/customers\/cust-1\?pane=documents$/);
});

test('a paper of another box of the form is not offered in this one', async ({
  page,
}) => {
  await openFile(page, FROM_THE_BELL, [
    { ...LEFT_BEHIND, boxName: 'noticePaperId' },
  ]);
  const panel = page.getByTestId('customer-paper-panel');
  await expect(panel.getByTestId('customer-paper-choose')).toBeVisible();
  await expect(panel.locator('[data-paper-offer]')).toHaveCount(0);
  await expect(panel.locator('[data-paper-gone]')).toHaveCount(0);
});

test('the bell has one row for each form, whatever the number of its papers', async ({
  page,
}) => {
  await openFile(page);
  await page.route(`${API}/notifications**`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            kind: 'unsaved_paper_waiting',
            count: 2,
            severity: 'action',
            href: `${FORM_ADDRESS}&unsavedPaper=a&unsavedPaper=b`,
          },
          {
            kind: 'unsaved_paper_deletion_near',
            count: 1,
            severity: 'action',
            href: '/regulatory-compliance?unsavedPaper=c',
          },
        ],
        total: 3,
      },
    }),
  );
  await page.reload();
  await page.getByRole('button', { name: /^الإشعارات/ }).click();
  const list = page.getByRole('group', { name: ar('notifPanelAria') });
  await expect(list.getByRole('button')).toHaveText([
    new RegExp(ar('unsavedPaperNotifWaiting')),
    new RegExp(ar('unsavedPaperNotifDeletion')),
  ]);
});

test('at 390 the save button of the panel is in sight with the paper in it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { panel } = await openPanelWithPaper(page);
  const save = panel.getByTestId('customer-paper-submit');
  await expect(save).toHaveText(SAVE_WITH_PAPER);
  await expect(save).toBeInViewport({ ratio: 1 });
  // The whole of its words, on one phone's width.
  expect(
    await save.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test('the new-customer form offers the paper where the reader stands, and it is in its box at the papers step', async ({
  page,
}) => {
  await mockSignedIn(page, [
    'customer.create',
    'kyc.capture',
    'customer.360-view.read',
  ]);
  const calls = await mockPapers(page, undefined, [LEFT_BEHIND]);
  await page.route(`${API}/customers/**`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(`${API}/customers/duplicate-name-check**`, (route) =>
    route.fulfill({ json: { canonicalKey: 'k', matches: [] } }),
  );
  await page.route(`${API}/customers/onboarding-draft`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            customerType: 'INDIVIDUAL',
            step: 'profile',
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
            documents: [],
            updatedAt: '2026-12-28T00:00:00.000Z',
          },
        })
      : route.fulfill({ json: { saved: true } }),
  );
  await page.goto(`/customers/new?unsavedPaper=${LEFT_BEHIND.id}`);
  const offer = page.locator(`[data-paper-offer="${LEFT_BEHIND.id}"]`);
  await expect(offer).toContainText('هوية-سلمى.pdf');
  await page.getByTestId('wizard-paper-offer-use').click();
  await expect(offer).toHaveCount(0);

  await page.locator('nav [data-step="documents"]').click();
  await expect(page.getByTestId('wizard-paper-name')).toHaveText(
    'هوية-سلمى.pdf',
  );
  await expect(
    page.getByRole('button', { name: SAVE_WITH_PAPER }),
  ).toBeVisible();
  expect(calls.uploads).toEqual([]);
});
