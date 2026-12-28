import { expect, test, type Page } from '@playwright/test';
import { claimFile, CLAIM_FILE_URL, sentClaim } from './fixtures/claim-file';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { pickByName } from './support/pick';
import { mockSignedIn } from './support/signed-in';

/**
 * WALK 3, PART 2 — rows 3 to 7: a step is checked before it is left, an empty box is told it is
 * empty, a sentence leaves with the value it was about, and a refusal is where the reader is.
 */
const API = 'http://localhost:4000';
const COUNTRIES = [{ code: 'JO', nameAr: 'الأردن', nameEn: 'Jordan' }];
const PICTURES = process.env.MODULE_07_PICTURES === '1';

async function openWizard(page: Page): Promise<void> {
  await mockSignedIn(page, ['customer.create', 'kyc.capture', 'customer.read']);
  await page.route(`${API}/customers/form-lists`, (route) =>
    route.fulfill({ json: { countries: COUNTRIES, legalForms: [] } }),
  );
  await page.route(`${API}/customers/onboarding-draft`, (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? null
          : { updatedAt: '2026-12-28T09:00:00.000Z' },
    }),
  );
  await page.goto('/customers/new');
}

const onStep = (page: Page, step: string) =>
  expect(page.locator(`nav [data-step="${step}"]`)).toHaveAttribute(
    'aria-current',
    'step',
  );

const said = (page: Page, box: string) =>
  page.locator(`[data-field-error="${box}-error"]`);

test('rows 3 and 4 — «التالي», Enter and the strip stop at an empty step, and each box says it is empty', async ({
  page,
}) => {
  await openWizard(page);
  await page.locator('[data-kind-card="INDIVIDUAL"]').click();
  await onStep(page, 'profile');

  await page.getByTestId('wizard-next').click();
  await onStep(page, 'profile');
  await expect(said(page, 'cust-given-name')).toHaveText('أدخل الاسم الأول.');
  await expect(said(page, 'cust-national-id')).toHaveText('أدخل الرقم الوطني.');
  await expect(page.getByText('اختر الجنسية من القائمة.')).toBeVisible();
  await expect(page.locator('#cust-given-name')).toBeFocused();

  await page.locator('nav [data-step="review"]').click();
  await onStep(page, 'profile');
  await page.locator('#cust-email').press('Enter');
  await onStep(page, 'profile');

  // Back is always free, and the strip forward again is checked from there too.
  await page.getByTestId('wizard-previous').click();
  await onStep(page, 'type');
  await page.locator('nav [data-step="documents"]').click();
  await onStep(page, 'profile');
  await expect(said(page, 'cust-given-name')).toBeVisible();
});

test('row 5 — a sentence leaves with the value it was about, and the others stay', async ({
  page,
}) => {
  await openWizard(page);
  await page.locator('[data-kind-card="INDIVIDUAL"]').click();
  await page.getByTestId('wizard-next').click();
  await page.locator('#cust-given-name').fill('سامي');
  await expect(said(page, 'cust-given-name')).toHaveCount(0);
  await expect(said(page, 'cust-family-name')).toBeVisible();
  await expect(page.locator('#cust-given-name')).toBeFocused();
  await pickByName(page.getByTestId('cust-nationality-picker'), 'الأردن');
  await expectAbsentWithin(page.locator('main'), (s) =>
    s.getByText('اختر الجنسية من القائمة.'),
  );

  await page.locator('#cust-family-name').fill('النور');
  await page.locator('#cust-date-of-birth').fill('1988-04-12');
  await page.locator('#cust-national-id').fill('12345');
  await page.locator('#cust-phone').fill('0790000000');
  await page.locator('#cust-email').fill('a@b.test');
  await page.getByTestId('wizard-next').click();
  await onStep(page, 'profile');
  await expect(said(page, 'cust-national-id')).toHaveText(
    'الرقم الوطني للأردني عشرة أرقام.',
  );
  await page.locator('#cust-national-id').fill('9881234321');
  await expect(said(page, 'cust-national-id')).toHaveCount(0);
  await page.getByTestId('wizard-next').click();
  await onStep(page, 'documents');
});

test('row 3 — an owner typed and not added stops the way forward, and says so', async ({
  page,
}) => {
  await openWizard(page);
  await page.locator('[data-kind-card="CORPORATE"]').click();
  await page.locator('#cust-legal-name').fill('شركة النور');
  await page.locator('#cust-registration-number').fill('CR-1');
  await pickByName(page.getByTestId('cust-nationality-picker'), 'الأردن');
  await page.locator('#cust-address').fill('عمّان');
  await page.locator('#cust-nature').fill('تجارة');
  await page.locator('#cust-phone').fill('0790000000');
  await page.locator('#cust-email').fill('a@b.test');
  await page.getByTestId('wizard-next').click();
  await onStep(page, 'ubos');
  await page.locator('#ubo-given-name').fill('ريم');
  await page.getByTestId('wizard-next').click();
  await onStep(page, 'ubos');
  const refusal = page.getByText('كتبت بيانات مالك ولم تُضِفه.');
  await expect(refusal).toBeInViewport();
  await page.locator('#ubo-given-name').fill('');
  await page.getByTestId('wizard-next').click();
  await onStep(page, 'documents');
});

for (const width of [1440, 390]) {
  test(`row 6 — two cards, one press goes on, and no «التالي» on the first step, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openWizard(page);
    await expect(page.locator('[data-kind-card]')).toHaveCount(2);
    await expect(page.getByTestId('wizard-next')).toHaveCount(0);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    if (PICTURES) {
      await page.screenshot({
        path: `../../docs/screens/module-07/wizard-first-step-${width}.jpeg`,
        type: 'jpeg',
        quality: 70,
      });
    }
    await page.locator('nav [data-step="review"]').click();
    await expect(page.getByText('اختر «فرد» أو «شركة» أولاً.')).toBeVisible();
    await page.locator('[data-kind-card="CORPORATE"]').click();
    await onStep(page, 'profile');
    await expect(page.locator('#cust-legal-name')).toBeVisible();
  });
}

test('row 7 — a refusal in a long side panel is brought to the reader and takes the focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await mockSignedIn(page, ['claim.read', 'claim.decision.record']);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ json: claimFile(sentClaim()) }),
  );
  await page.route(`${API}/claims/clm-1/company-decisions`, (route) =>
    route.fulfill({
      status: 409,
      json: { code: 'RECORD_IS_DISCARDED', message: 'discarded' },
    }),
  );
  await page.goto('/claims/clm-1');
  await page
    .getByTestId('claim-next-step')
    .getByTestId('claim-act-decision')
    .click();
  const panel = page.getByTestId('claim-act-panel');
  await panel.getByTestId('claim-field-decision').selectOption('REFUSED');
  await panel
    .getByTestId('claim-field-companyReason')
    .fill('خارج نطاق التغطية');
  const save = panel.locator('button[type="submit"]');
  await save.scrollIntoViewIfNeeded();
  await save.click();
  // This panel draws its own sentence, as a third of them do; the shared panel brings it all the same.
  const refusal = panel.getByTestId('claim-act-error');
  await expect(refusal).toBeFocused();
  await expect(refusal).toBeInViewport();
});
