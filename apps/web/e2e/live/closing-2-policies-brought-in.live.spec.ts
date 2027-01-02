import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { expectAbsentWithin } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { ask, read, shoot as shootInto } from '../support/module-7-live';
import { openDropdown } from '../support/pick';

/**
 * CLOSING STAGE, SECOND MESSAGE, ITEM 19 (owner decision 213/2) — an office that had policies before the system
 * brings them in with its customers: the wrong row says why, the right ones are asked for together, a second
 * person creates them, and each takes its cover from its own page. ⛔ No invoice, and no request is intercepted.
 */
const shoot = (page: Page, name: string) =>
  shootInto(page, `brought-in-${name}`, 'C2');
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const TAG = `${Array.from(randomBytes(5), (b) => LETTERS[b % LETTERS.length]).join('')} ${String(Date.now()).slice(-7)}`;
const NUMBER = TAG.slice(-7);
const FILE = path.join(
  mkdtempSync(path.join(tmpdir(), 'ibms-policies-')),
  'عملاء ووثائق.xlsx',
);

test.describe.configure({ mode: 'serial' });
test.describe('live — the policies in force of the import file', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  let report = '';
  let policyId = '';

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    execFileSync(
      'npx',
      ['tsx', 'test/utils/write-policies-import-file.ts', TAG, FILE],
      { cwd: path.resolve(__dirname, '../../../api') },
    );
  });
  test.beforeEach(() => {
    test.setTimeout(240_000);
  });

  test('the administrator brings the file in, sees every policy, leaves one out and asks for the rest', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/customer-import');
    await settleLive(page);
    await page.getByTestId('import-new').click();
    const panel = page.getByTestId('import-panel');
    await panel.getByTestId('import-file').setInputFiles(FILE);
    await panel.getByTestId('import-submit').click();
    await page.waitForURL(/customer-import\/[0-9a-f-]{36}/, {
      timeout: 90_000,
    });
    await expect(page.getByTestId('import-headline')).toHaveText(
      'دخل 1 من 1، ورُفض 0.',
      { timeout: 120_000 },
    );
    report = page.url();

    await page.getByRole('tab', { name: 'الوثائق السارية' }).click();
    await expect(page.getByTestId('brought-in-ready')).toContainText(
      'وثائق جاهزة: 3',
    );
    await expect(page.locator('[data-import-row]')).toContainText(
      'لا يوجد عميل بهذا الاسم أو الرقم',
    );
    await shoot(page, 'ready');

    const row = page
      .locator('[data-brought-in]')
      .filter({ hasText: `OLD-${NUMBER}-3` });
    await row.getByTestId('brought-in-leave-out').click();
    await page
      .getByTestId('brought-in-leave-out-confirm')
      .getByRole('button', { name: 'لا تُدخلها' })
      .click();
    await expect(row).toContainText('لم تدخل');

    await page.getByTestId('brought-in-ask').click();
    const confirm = page.getByTestId('brought-in-ask-confirm');
    await expect(confirm).toContainText('451.000');
    await confirm.getByRole('button', { name: 'اطلب إنشاء الوثائق' }).click();
    await expect(
      page.locator('[data-brought-in-request="WAITING"]'),
    ).toBeVisible();
    // ⛔ Nothing is a policy before the second person.
    const found = await read<{ items: unknown[] }>(
      'manager',
      `/policies?policyNumber=OLD-${NUMBER}-1`,
    );
    expect(JSON.stringify(found)).not.toContain(`OLD-${NUMBER}-1`);
  });

  test('who checks policies learns of it from what waits for him, sees them, and creates them together', async ({
    page,
  }) => {
    await signInLive(page, 'policyCheck');
    await page.goto('/approvals');
    await settleLive(page);
    await page
      .locator(`a[href^="${new URL(report).pathname}"]`)
      .first()
      .click();
    await expect(
      page.locator('[data-brought-in-request="WAITING"]'),
    ).toBeVisible();
    // A refused row of a customer is not his to read.
    await expect(page.getByRole('tab')).toHaveCount(1);
    await shoot(page, 'second-person');
    await page.getByTestId('brought-in-approve').click();
    await page.getByTestId('brought-in-answer').click();
    await expect(page.getByTestId('brought-in-message')).toContainText(
      'أُنشئت 2',
    );
    const link = page.getByRole('link', {
      name: new RegExp(`OLD-${NUMBER}-1`),
    });
    policyId = (await link.getAttribute('href'))!.split('/').pop()!;
    await shoot(page, 'created');
  });

  test('its cover is written once from its own page, and it has no invoice', async ({
    page,
  }) => {
    await signInLive(page, 'placement');
    await page.goto(`/policies/${policyId}`);
    await settleLive(page);
    const block = page.getByTestId('policy-brought-in');
    await expect(block).toContainText('كانت هذه الوثيقة سارية قبل النظام');
    await shoot(page, 'policy');
    await block.getByTestId('correct-cover-open').click();
    const panel = page.getByRole('dialog');
    await panel.locator('#iss-limits-name-0').fill('لكل حادث');
    await panel.locator('#iss-limits-value-0').fill('5000.000');
    const kinds = await openDropdown(panel.getByTestId('iss-sum-kind-0'));
    await kinds.locator('[data-pick-option]').first().click();
    await panel.locator('#iss-sumsInsured-value-0').fill('20000.000');
    await shoot(page, 'cover-panel');
    await panel.getByTestId('correct-cover-submit').click();
    await expect(panel).toBeHidden();
    await expectAbsentWithin(block, (s) => s.getByTestId('correct-cover-open'));
    // A change of it is asked for here: it came from no opportunity.
    await page.getByRole('tab', { name: 'الملحقات' }).click();
    await expect(page.getByTestId('endorsement-open')).toBeVisible();

    const refused = await ask('finance', '/invoices', {
      policyId,
      taxAmount: '0',
      dueDate: '2099-01-01',
    });
    expect(refused).toEqual({
      status: 409,
      code: 'INVOICE_POLICY_WAS_BROUGHT_IN',
    });
  });
});
