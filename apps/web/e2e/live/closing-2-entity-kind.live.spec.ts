import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import {
  addPaper,
  aNewCompany,
  shoot as shootInto,
} from '../support/module-7-live';
import { open } from '../support/module-8-live';
import { answerOf, call } from '../support/module-19-live';
import { pickByName } from '../support/pick';

/**
 * THE CLOSING STAGE, SECOND MESSAGE, ITEM 4 (ط١٨٥) — a government body, a non-profit and any other
 * entity: each from its own card, asked for its own papers, and never called a company.
 * ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `entity-${name}`, 'C2');

async function startAs(page: Page, kind: string): Promise<void> {
  await open(page, '/customers/new');
  const startNew = page.getByTestId('wizard-start-new');
  const card = page.locator(`[data-kind-card="${kind}"]`);
  await expect(startNew.or(card).first()).toBeVisible();
  if (await startNew.isVisible()) await startNew.click();
  await card.click();
}

async function theBoxesOfAll(page: Page, name: string): Promise<void> {
  await pickByName(
    page.locator('[data-country-field="cust-nationality-picker"]'),
    'الأردن',
  );
  await page.locator('#cust-legal-name').fill(name);
  await page.locator('#cust-address').fill('السلط، الشارع الرئيسي');
  await page.locator('#cust-nature').fill('خدمات عامة');
  await page.locator('#cust-phone').fill('+962790000185');
  await page.locator('#cust-email').fill(`e${STAMP}@example.test`);
}

async function finish(page: Page): Promise<string> {
  await expect(async () => {
    if (await page.getByTestId('wizard-next').isVisible())
      await page.getByTestId('wizard-next').click();
    await expect(page.getByTestId('wizard-finish')).toBeVisible({
      timeout: 500,
    });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId('wizard-finish').click();
  await page.waitForURL(/\/customers\/[0-9a-f-]{36}/, { timeout: 30_000 });
  return page.url().split('/customers/')[1].slice(0, 36);
}

test.describe('live — a customer that is neither a person nor a company', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a government body: no owner and no registration asked, its two papers asked by name, and approved with them', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const name = `بلدية المثال ${STAMP}`;
    await signInLive(page, 'sales');
    await startAs(page, 'GOVERNMENT');
    await expect(page.locator('#cust-registration-number')).toHaveCount(0);
    await expect(page.locator('nav [data-step="ubos"]')).toHaveCount(0);
    await theBoxesOfAll(page, name);
    await shoot(page, 'government-profile');
    await page.getByTestId('wizard-next').click();
    await expect(page.getByTestId('wizard-papers-of-kind')).toContainText(
      'صورة القانون أو القرار الذي أنشأ الجهة',
    );
    await shoot(page, 'government-papers');
    const id = await finish(page);

    const note = page.getByTestId('customer-file-completeness');
    await expect(note).toContainText('المفوَّض بالتوقيع وصفته');
    await expect(note).toContainText('كتاب تفويض بالتوقيع');
    await expect(page.getByTestId('customer-pane-identity')).toContainText(
      'جهة حكومية',
    );
    await shoot(page, 'government-file');

    await page.getByTestId('customer-file-edit').click();
    const panel = page.getByTestId('customer-file-panel');
    await panel
      .getByTestId('file-foundingInstrument')
      .fill('قرار إنشاء البلدية رقم 14 لسنة 1998');
    await panel
      .getByTestId('file-authorizedSignatory')
      .fill('سهى الحوراني، مديرة الدائرة المالية');
    await panel
      .getByTestId('file-relationshipPurpose')
      .fill('تأمين مركبات البلدية');
    await pickByName(
      panel.locator('[data-country-field="file-country"]'),
      'الأردن',
    );
    await shoot(page, 'government-file-panel');
    await page.getByTestId('customer-file-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    // Compliance is told which papers are missing, and nothing about an owner.
    const { items } = await call<{ items: { id: string }[] }>(
      ['compliance'],
      'get',
      `/kyc-records?customerId=${id}`,
    );
    const kycId = items[0].id;
    await call(
      ['compliance'],
      'post',
      `/kyc-records/${kycId}/run-screening`,
      {},
    );
    const decide = () =>
      answerOf<{ params?: { missing?: string } }>(
        ['compliance'],
        'post',
        `/kyc-records/${kycId}/approve`,
        {
          screeningHoldReason: 'راجعتُ نتيجة الفحص يدوياً ولا تطابق مع العميل.',
        },
      );
    const refused = await decide();
    expect([refused.status, refused.code]).toEqual([
      422,
      'KYC_FILE_INCOMPLETE',
    ]);
    expect(refused.body.params?.missing).toBe(
      'FOUNDING_INSTRUMENT\nSIGNATORY_AUTHORISATION',
    );

    for (const kind of ['FOUNDING_INSTRUMENT', 'SIGNATORY_AUTHORISATION']) {
      await open(page, `/customers/${id}?pane=documents`);
      await page.getByTestId('customer-paper-add').click();
      const paper = page.getByTestId('customer-paper-panel');
      await addPaper(paper, 'customer-paper');
      await paper.getByTestId('customer-paper-kind').selectOption(kind);
      await paper.getByTestId('customer-paper-submit').click();
      await expect(paper).toBeHidden({ timeout: 30_000 });
    }
    await shoot(page, 'government-documents');
    await open(page, `/customers/${id}`);
    await expect(note).toContainText('ملف العميل كامل');
    expect((await decide()).status).toBe(201);
  });

  test('a non-profit and another entity say what they are, and the list is narrowed to each', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const society = `جمعية المثال ${STAMP}`;
    const fund = `صندوق المثال ${STAMP}`;
    await signInLive(page, 'sales');
    await startAs(page, 'NON_PROFIT');
    await theBoxesOfAll(page, society);
    await page.locator('#cust-registration-number').fill(`ج-${STAMP}`);
    await shoot(page, 'society-profile');
    await finish(page);
    await expect(page.getByTestId('customer-file-completeness')).toContainText(
      'من أين يأتي مالها',
    );

    await startAs(page, 'OTHER');
    await theBoxesOfAll(page, fund);
    await page.getByTestId('wizard-next').click();
    await expect(page.locator('#cust-what-is-it')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await page.locator('#cust-what-is-it').fill('صندوق تكافل لموظفي مصنع');
    await shoot(page, 'other-profile');
    await finish(page);
    await expect(page.getByTestId('customer-pane-identity')).toContainText(
      'صندوق تكافل لموظفي مصنع',
    );

    await open(page, '/customers');
    for (const [kind, shown, hidden] of [
      ['NON_PROFIT', society, fund],
      ['OTHER', fund, society],
    ]) {
      await page.getByTestId('customers-filter-type').selectOption(kind);
      await expect(page.locator('main')).toContainText(shown);
      await expect(page.locator('main')).not.toContainText(hidden);
      await shoot(page, `list-${kind === 'OTHER' ? 'other' : 'non-profit'}`);
    }
  });

  test('a file opened as a company by mistake becomes what it is, and loses what was only a company’s', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const made = await aNewCompany(`مديرية المثال ${STAMP}`);
    await signInLive(page, 'sales');
    await open(page, `/customers/${made.id}?pane=identity`);
    await page.getByTestId('customer-file-edit').click();
    const panel = page.getByTestId('customer-file-panel');
    await expect(panel.getByTestId('file-capitalAmount')).toBeVisible();
    await panel.locator('select[name="entityKind"]').selectOption('GOVERNMENT');
    await expect(panel.getByTestId('file-capitalAmount')).toHaveCount(0);
    await panel
      .getByTestId('file-foundingInstrument')
      .fill('نظام المديرية رقم 7 لسنة 2001');
    await shoot(page, 'kind-corrected-panel');
    await page.getByTestId('customer-file-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    const pane = page.getByTestId('customer-pane-identity');
    await expect(pane).toContainText('جهة حكومية');
    await expect(pane).not.toContainText('REG-');
    await shoot(page, 'kind-corrected');
  });
});
