import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { openTab } from '../support/claims-live';
import { apiFor } from '../support/broker-relations-live';

/*
 * MODULE 15 — EVERY NEW OR CHANGED SCREEN AT 1440 AND AT 390 (owner decision 226, items 4 and 6).
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE. Asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-15/` ONLY when `MODULE_15_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-15');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

/** A list of a hundred cards is 22,000 pixels tall on a phone: such a picture is cut here. */
const TALLEST_PICTURE = 4200;

async function shoot(
  page: Page,
  name: string,
  width: string,
  firstScreensOnly = false,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(
    overflow,
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (process.env.MODULE_15_PICTURES === '1') {
    const viewport = page.viewportSize();
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: true,
      // The top of a very long list only — under 300 KB, and the picture's name says what it
      // shows; the rest of the list is more of the same cards.
      ...(firstScreensOnly && viewport
        ? {
            clip: {
              x: 0,
              y: 0,
              width: viewport.width,
              height: TALLEST_PICTURE,
            },
          }
        : {}),
    });
  }
}

/** A side panel slides in: wait until it has stopped inside the window before a picture. */
async function panelSettled(page: Page, testId: string): Promise<void> {
  const panel = page.getByTestId(testId);
  await expect(panel).toBeVisible();
  let last = -1;
  await expect
    .poll(async () => {
      const x = (await panel.boundingBox())?.x ?? -1;
      const still = x >= 0 && x === last;
      last = x;
      return still;
    })
    .toBe(true);
}

async function aCustomerWithAFileId(): Promise<string> {
  const api = await apiFor('compliance');
  try {
    // The office holds some two hundred and fifty customers: read page by page.
    for (let index = 0; index < 8; index += 1) {
      const res = await api.get(
        `/screening-coverage?filter=all&page=${index}&pageSize=100`,
      );
      expect(res.status()).toBe(200);
      const body = (await res.json()) as {
        items: {
          customer: { id: string };
          kycRecordId: string | null;
          kycStatus: string | null;
        }[];
      };
      // Any file that can be screened again: none is approved where the automatic lists have
      // never synchronised.
      const row = body.items.find(
        (r) =>
          r.kycRecordId !== null &&
          ['APPROVED', 'PERIODIC_REVIEW_DUE', 'SCREENING', 'EDD'].includes(
            r.kycStatus ?? '',
          ),
      );
      if (row) return row.customer.id;
      if (body.items.length < 100) break;
    }
    throw new Error('the demo office has no KYC file to show');
  } finally {
    await api.dispose();
  }
}

for (const size of WIDTHS) {
  test.describe(`live — module 15 screens at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('compliance: who is screened and who is not, the reason panel, and the warnings operations left', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/screening-coverage');
      await settleLive(page);
      await expect(
        page.getByTestId('screening-coverage-summary'),
      ).toBeVisible();
      await shoot(page, '01-screening-coverage', size.name);

      await openTab(page, 'all');
      await expect(page.locator('[data-coverage-row]').first()).toBeVisible();
      await shoot(page, '02-screening-coverage-all', size.name);

      await openTab(page, 'warnings');
      await expect(page.getByTestId('operation-warnings-list')).toBeVisible();
      await shoot(page, '03-operation-warnings', size.name);
    });

    test('compliance: the national list — its imports, the upload panel, and how old a list may be', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/watchlist-national');
      await settleLive(page);
      await expect(page.getByTestId('national-imports-list')).toBeVisible();
      await shoot(page, '04-national-list', size.name);

      await page.getByTestId('national-import-new').click();
      await panelSettled(page, 'national-import-panel');
      await shoot(page, '05-national-list-upload', size.name);
      await page.keyboard.press('Escape');

      await openTab(page, 'age');
      await expect(page.locator('[data-list-age-row]').first()).toBeVisible();
      await shoot(page, '06-list-age', size.name);
    });

    test('compliance: one customer’s file — the screening results, the question about public positions and the risk rating', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const customerId = await aCustomerWithAFileId();
      await signInLive(page, 'compliance');
      await page.goto(`/customers/${customerId}?pane=kyc`);
      await settleLive(page);
      await expect(page.getByTestId('screening-results-card')).toBeVisible();
      await expect(page.getByTestId('pep-declaration-card')).toBeVisible();
      await expect(page.getByTestId('risk-rating-card')).toBeVisible();
      await shoot(page, '07-customer-kyc-pane', size.name);

      await page.getByTestId('pep-declare-new').click();
      await panelSettled(page, 'pep-panel');
      await page.getByTestId('pep-answer').selectOption('YES');
      await expect(page.getByTestId('pep-yes-means-edd')).toBeVisible();
      await shoot(page, '08-pep-question', size.name);
      await page.keyboard.press('Escape');

      await page.getByTestId('risk-review-new').click();
      await panelSettled(page, 'risk-review-panel');
      await shoot(page, '09-risk-review', size.name);
    });

    test('compliance: the programme — the officer and deputy, the yearly assessment, and the figures of the instructions', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/aml-program');
      await settleLive(page);
      await expect(page.getByTestId('aml-officers-in-post')).toBeVisible();
      await shoot(page, '10-aml-officers', size.name);

      await openTab(page, 'assessments');
      await expect(page.getByTestId('aml-assessment-next')).toBeVisible();
      await shoot(page, '11-aml-assessments', size.name);

      await openTab(page, 'figures');
      await expect(page.getByTestId('aml-figures-list')).toBeVisible();
      await shoot(page, '12-aml-figures', size.name);
    });

    test('compliance: the register of suspicion reports; and what an employee without the code is shown, with the report panel', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/suspicion-reports');
      await settleLive(page);
      await expect(page.getByTestId('suspicion-list')).toBeVisible();
      await shoot(page, '13-suspicion-register', size.name);

      await signInLive(page, 'sales');
      await page.goto('/suspicion-reports');
      await settleLive(page);
      await expect(
        page.getByTestId('suspicion-register-refused'),
      ).toBeVisible();
      await page.getByTestId('suspicion-report-open').click();
      await panelSettled(page, 'suspicion-report-new');
      await shoot(page, '14-suspicion-report-form', size.name);
    });

    test('compliance: the KYC queue with its hold reasons in Arabic', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/customers/kyc-queue');
      await settleLive(page);
      await expect(page.locator('[data-hold-level]').first()).toBeVisible();
      await shoot(page, '15-kyc-queue-hold-reasons', size.name, true);
    });
  });
}
