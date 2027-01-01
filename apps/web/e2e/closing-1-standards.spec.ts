import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  overview,
  PAPER,
  readers,
  report,
  standard,
  standards,
  TITLE,
  V2,
} from './support/closing-1-standards-fixtures';
import { API } from './support/money-fixtures';
import { pickByName } from './support/pick';
import { mockSignedIn } from './support/signed-in';

/** CLOSING STAGE 1 — the office's standards and the privacy status report. FIXTURES, not the api. */
const READ = 'office-standard.read';
const MANAGE = 'office-standard.manage';
const REPORT = 'privacy-report.issue';

interface Sent {
  path: string;
  body: unknown;
}

async function arrive(
  page: Page,
  codes: readonly string[],
  address: string,
  { issuedToday = false, conflict = false } = {},
): Promise<Sent[]> {
  const sent: Sent[] = [];
  let read = false;
  const manages = codes.includes(MANAGE);
  await mockSignedIn(page, codes);
  await page.route(
    (url) =>
      url.origin === API &&
      /^\/(office-standards|privacy-report)/.test(url.pathname),
    (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (request.method() === 'POST') {
        sent.push({ path: pathname, body: request.postDataJSON() as unknown });
        if (conflict)
          return route.fulfill({
            status: 409,
            json: {
              statusCode: 409,
              code: 'OFFICE_STANDARD_CHANGED_MEANWHILE',
            },
          });
        if (pathname.endsWith('/acknowledgements')) read = true;
        return route.fulfill({ status: 201, json: { id: report.id } });
      }
      if (pathname.endsWith('/file'))
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF' });
      if (pathname.endsWith('/acknowledgements'))
        return route.fulfill({ json: readers });
      if (pathname === '/office-standards')
        return route.fulfill({ json: standards(manages, read) });
      if (pathname.startsWith('/office-standards/'))
        return route.fulfill({ json: standard(manages, read) });
      if (pathname === '/privacy-report')
        return route.fulfill({
          json: overview(issuedToday ? { current: null, late: false } : {}),
        });
      return route.fulfill({ json: report });
    },
  );
  await page.goto(address);
  return sent;
}
const row = (page: Page, id: string) =>
  page.locator(`[data-pipeline-row="${id}"]`);

test('the bell’s link opens what the reader has not read, and reading it is said once', async ({
  page,
}) => {
  const sent = await arrive(page, [READ], '/office-standards?state=to-read');
  await expect(row(page, PAPER)).toBeVisible();
  await expect(row(page, 'PRIV-STD-01')).toHaveCount(0);
  await expect(page.getByTestId('standards-issue-open')).toHaveCount(0);
  await expect(page.getByTestId('standards-last-review')).toContainText('2026');
  await row(page, PAPER).getByRole('link', { name: TITLE }).click();
  await expect(page.getByTestId('standard-differs')).toBeVisible();
  await expect(
    page.frameLocator('[data-testid="standard-text"]').getByRole('heading'),
  ).toHaveText(TITLE);
  await page.getByTestId('standard-acknowledge').click();
  await expect(page.getByTestId('standard-acknowledge')).toHaveCount(0);
  await expect(page.getByTestId('office-standard')).toContainText('قرأته');
  expect(sent).toEqual([
    {
      path: `/office-standards/${PAPER}/acknowledgements`,
      body: { standardId: V2.id },
    },
  ]);
});

test('whoever manages issues the papers not issued yet, with three people', async ({
  page,
}) => {
  const sent = await arrive(page, [READ, MANAGE], '/office-standards');
  await expect(row(page, PAPER)).toContainText('4 من 9');
  await page.getByTestId('standards-issue-open').click();
  await expect(page.getByTestId('standard-to-issue-PRIV-SOP-06')).toBeChecked();
  await expect(
    page.getByTestId(`standard-to-issue-${PAPER}`),
  ).not.toBeChecked();
  // The people of the last issue are offered again.
  await expect(page.getByTestId('standard-approver-2-name')).toHaveValue(
    'هالة النجار',
  );
  await page.getByTestId('standard-to-issue-PRIV-SOP-06').uncheck();
  await page.getByTestId('standards-issue-save').click();
  await expect(page.getByText('اختر مستنداً واحداً على الأقل.')).toBeVisible();
  await page.getByTestId('standard-to-issue-PRIV-SOP-06').check();
  await page.getByTestId('standard-approver-1-name').fill('نور الزعبي');
  await page.getByTestId('standards-issue-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({
    papers: [{ key: 'PRIV-SOP-06', afterVersion: 0 }],
    approvers: [{}, { name: 'نور الزعبي', title: 'مدير الامتثال' }, {}],
  });
});

test('a refusal stands in the panel, and an empty name is named', async ({
  page,
}) => {
  await arrive(page, [READ, MANAGE], `/office-standards/${PAPER}`, {
    conflict: true,
  });
  await page.getByTestId('standard-issue-open').click();
  const panel = page.getByTestId('standard-issue-panel');
  await panel.getByTestId('standard-approver-0-name').fill('');
  await panel.getByTestId('standards-issue-save').click();
  await expect(panel.getByTestId('standard-approver-0-name')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByTestId('standard-approver-0-name').fill('نور الزعبي');
  await panel.getByTestId('standards-issue-save').click();
  await expect(panel.getByRole('alert').first()).toContainText(
    'أصدر زميل لك نسخة جديدة',
  );
});

test('who read which version, and each version printed by itself', async ({
  page,
}) => {
  await arrive(page, [MANAGE], `/office-standards/${PAPER}`);
  await expect(page.getByTestId('standard-text')).toBeVisible();
  // He follows who read it and is not asked to read.
  await expect(page.getByTestId('standard-acknowledge')).toHaveCount(0);
  await page.getByRole('tab', { name: 'من قرأه' }).click();
  await expect(page.locator('[data-standard-reader="true"]')).toHaveCount(1);
  await expect(page.locator('[data-standard-reader="false"]')).toHaveCount(2);
  await page.getByRole('tab', { name: 'الإصدارات' }).click();
  const download = page.waitForEvent('download');
  await page
    .locator('[data-standard-version="1"]')
    .getByTestId('standard-print-1')
    .click();
  expect((await download).suggestedFilename()).toContain('1.0');
});

test('every figure has its target, none reads 0% of nothing, and each opens its list', async ({
  page,
}) => {
  await arrive(page, [REPORT, 'dsr.log'], '/privacy-report');
  await expect(page.getByTestId('privacy-report-due')).toHaveAttribute(
    'data-late',
    'true',
  );
  await expect(row(page, 'requestsInTime')).toContainText('66.7% (2 من 3)');
  await expect(row(page, 'requestsInTime')).toContainText('دون المستهدف');
  await expect(row(page, 'rootCauseWritten')).toContainText(
    'لا توجد حالات بعد',
  );
  await expect(row(page, 'encryptedStores')).toContainText(
    'لا يُحسب من النظام',
  );
  await page.getByTestId('pipeline-stage-MET').click();
  await expect(row(page, 'hoursToContain')).toContainText('3.5 ساعة');
  await expect(row(page, 'requestsInTime')).toHaveCount(0);
  // He may not open the incidents, so their name is no link.
  await expect(row(page, 'hoursToContain').getByRole('link')).toHaveCount(0);
  await page.getByTestId('pipeline-stage-ALL').click();
  await pickByName(
    page.getByTestId('privacy-figures-paper'),
    'إجراء تخزين البيانات',
  );
  await expect(row(page, 'encryptedStores')).toBeVisible();
  await expect(row(page, 'hoursToContain')).toHaveCount(0);
});

test('a report is issued with a note, and opens as it was kept', async ({
  page,
}) => {
  const sent = await arrive(page, [REPORT], '/privacy-report');
  await page.getByTestId('privacy-report-issue-open').click();
  await page.getByTestId('privacy-report-note').fill('ملاحظة');
  await page.getByTestId('privacy-report-issue-save').click();
  await expect(page.getByTestId('privacy-report-issued')).toContainText(
    'رنا العبدالله',
  );
  expect(sent).toEqual([{ path: '/privacy-report', body: { note: 'ملاحظة' } }]);
  const download = page.waitForEvent('download');
  await page.getByTestId('privacy-report-print').click();
  expect((await download).suggestedFilename()).toContain('.pdf');
});

test('on the day of a report there is nothing to issue, and the earlier ones stay', async ({
  page,
}) => {
  await arrive(page, [REPORT], '/privacy-report', { issuedToday: true });
  await expect(page.locator('main')).toContainText('صدر تقرير اليوم');
  await expect(page.getByTestId('privacy-report-issue-open')).toHaveCount(0);
  await page.getByRole('tab', { name: 'التقارير الصادرة' }).click();
  await expect(
    page.locator('[data-privacy-report]').getByRole('link'),
  ).toHaveAttribute('href', `/privacy-report/${report.id}`);
});

test('whoever may not is told so', async ({ page }) => {
  await arrive(page, ['customer.read'], '/office-standards');
  await expect(page.getByTestId('office-standards-refused')).toBeVisible();
  await page.goto('/privacy-report');
  await expect(page.getByTestId('privacy-report-refused')).toBeVisible();
});

const DRAWN = [
  [
    'standards',
    '/office-standards',
    '[data-pipeline="office-standards"]',
    null,
  ],
  [
    'standards-issue',
    '/office-standards',
    '[data-testid="standards-issue-open"]',
    'standards-issue-open',
  ],
  [
    'standard',
    '/office-standards/PRIV-SOP-05',
    '[data-testid="standard-text"]',
    null,
  ],
  [
    'privacy-report',
    '/privacy-report',
    '[data-pipeline="privacy-figures"]',
    null,
  ],
  [
    'privacy-report-issue',
    '/privacy-report',
    '[data-testid="privacy-report-issue-open"]',
    'privacy-report-issue-open',
  ],
  [
    'privacy-report-issued',
    '/privacy-report/report-1',
    '[data-testid="privacy-report-issued"]',
    null,
  ],
] as const;
for (const [name, address, waitFor, press] of DRAWN)
  test(`drawn at both widths, and read by the machine: ${name}`, async ({
    page,
  }) => {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await arrive(page, [READ, MANAGE, REPORT, 'dsr.log'], address);
      await expect(page.locator(waitFor)).toBeVisible();
      if (press) await page.getByTestId(press).click();
      const pictures = process.env.PICTURES;
      if (pictures) {
        // A frame under the fold is not drawn in a picture of the whole page until it has been seen.
        await page
          .locator('iframe')
          .scrollIntoViewIfNeeded({ timeout: 300 })
          .catch(() => undefined);
        await page.waitForTimeout(800);
        await page.screenshot({
          path: `${pictures}/${name}-${width}.png`,
          fullPage: true,
        });
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    }
    // The paper runs no script, and the machine reads a frame only through one: it waits there for ever.
    await page.evaluate(() => document.querySelector('iframe')?.remove());
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
