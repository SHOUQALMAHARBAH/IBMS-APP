import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { getJson } from '../support/broker-relations-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';

/**
 * MODULE 11 — THE AUDIT TRAIL CARRIES NO ADDRESS, AND THE AUDITOR STILL READS IT (OWNER DECISION 240).
 *
 * On the real api, and nothing here intercepts a request: an employee corrects a customer's address on
 * his file; the compliance officer finds the act by the customer's number and opens it; and the log's own
 * answer is read back to see that neither the address nor the reason stands in it.
 *
 * Pictures go to `docs/screens/module-11/` only when `MODULE_11_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-11');
const STAMP = Date.now().toString(36);
const ADDRESS = `عمان، شارع ${STAMP}، بناية 12`;
const REASON = `انتقل العميل إلى مقر جديد ${STAMP}`;

interface Corporate {
  id: string;
  legalName: string;
  customerType: string;
  customerNumber: number;
}

async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== 'running'),
    );
    if (process.env.MODULE_11_PICTURES === '1') {
      await page.screenshot({
        path: path.join(OUT, `live-${name}-${String(width)}.jpg`),
        type: 'jpeg',
        quality: 60,
      });
    }
  }
}

test.describe('live — module 11: the audit trail without names', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a corrected address is found by the customer’s number, read inside the entry, and is nowhere in the log', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    // Asked as the employee who will correct it: he opens the files he is responsible for, and no other.
    const { status, body } = await getJson<{ items: Corporate[] }>(
      'sales',
      '/customers',
    );
    expect(status, 'GET /customers').toBe(200);
    const customer = body.items.find((c) => c.customerType === 'CORPORATE');
    expect(customer, 'no company among the demo customers').toBeDefined();
    const { id, customerNumber } = customer!;

    const employee = await browser.newPage();
    // Whoever corrects a customer's contact holds `customer.update`; the manager does not.
    await signInLive(employee, 'sales');
    await employee.goto(`/customers/${id}`);
    await settleLive(employee);
    await employee.getByTestId('customer-correct-open').click();
    await employee.getByTestId('correct-address').fill(ADDRESS);
    await employee.getByTestId('correct-reason').fill(REASON);
    await employee.getByTestId('customer-correct-submit').click();
    await expect(employee.getByTestId('customer-correct-form')).toBeHidden();
    await employee.close();

    const auditor = await browser.newPage();
    await signInLive(auditor, 'compliance');
    await throughTheRail(auditor, '/audit-trail');
    await auditor.getByLabel('رقم العميل').fill(String(customerNumber));
    const answered = auditor.waitForResponse(
      (r) =>
        r.request().method() === 'GET' &&
        r.url().includes(`customerNumber=${String(customerNumber)}`),
    );
    await auditor.getByRole('button', { name: 'تصفح', exact: true }).click();
    const log = decodeURIComponent(await (await answered).text());
    expect(log).toContain(String(customerNumber));
    expect(log, 'the address stands in the log').not.toContain(STAMP);

    const table = auditor.locator('[data-pipeline-table="audit-log"]');
    await expect(table).toContainText(`العميل رقم ${String(customerNumber)}`);
    await atBothWidths(auditor, 'audit-log');

    // His newest act that changed an address: the one just done.
    const row = table.locator('tr').filter({ hasText: 'العنوان' }).first();
    await row.locator('[data-audit-open]').click();
    const entry = auditor.getByTestId('audit-entry');
    await expect(entry).toContainText(`العميل رقم ${String(customerNumber)}`);
    await expect(
      entry.locator('[data-audit-change="registeredAddress"]'),
    ).toContainText(ADDRESS);
    // The reason itself stands on the correction's own record; the log says that one was written.
    await expect(
      entry.locator('[data-audit-change="hasReason"]'),
    ).toContainText('نعم');
    await atBothWidths(auditor, 'audit-entry');
    await auditor.close();
  });

  test('a number nobody has is said to be nobody’s, and not shown as an empty log', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/audit-trail');
    await page.getByLabel('رقم العميل').fill('99999999');
    await page.getByRole('button', { name: 'تصفح', exact: true }).click();
    await expect(page.locator('[data-audit-empty="number"]')).toContainText(
      '99999999',
    );
  });
});
