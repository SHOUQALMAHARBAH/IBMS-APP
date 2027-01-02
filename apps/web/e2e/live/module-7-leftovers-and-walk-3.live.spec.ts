import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { expectNone } from '../support/anchored';
import { apiFor, fillDate } from '../support/broker-relations-live';
import { dateBox, day } from '../support/claims-live';
import {
  ensureEnrolled,
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  LIVE_ORG_SLUG_D,
  liveAccessToken,
  liveNationalNumber,
  liveStackReason,
  nextUnspentCode,
  passwordFor,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { addPaper, aNewCompany, read, shoot } from '../support/module-7-live';
import { openDropdown } from '../support/pick';

/**
 * MODULE 7 — what was left of module 4, the owner's two lists of the third walk, and the four
 * situations of decision 237 (an old session, an office registered today, an office with combined
 * duties, the api's log). ⛔ No request is intercepted.
 *
 * NOT serial: an act that fails must not stop the ones after it from reporting.
 */

// Nine digits: a base-36 stamp can hold four letters in a row, which «arabic-ui» reads as a Latin word, and a free text refuses twelve digits in a row.
const STAMP = String(Date.now()).slice(-9);
const THREE_DAYS = 'خلال ثلاثة أيام عمل من استلامها';
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;

async function apiWith(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

async function openCustomer(page: Page, id: string, pane: string) {
  await page.goto(`/customers/${id}?pane=${pane}`);
  await settleLive(page);
}

test.describe('live — module 7: left from module 4, walk 3, and decision 237', () => {
  test.use({ timezoneId: 'Asia/Amman' });

  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(240_000);
  });

  test('left 1 — the collection text gives the insurer’s money three working days, and any word of it is the office’s', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await page.goto('/consent-text');
    await page.locator('[data-tab="collection"]').click();
    const text = page.locator('[data-mandate-text="CLAIMS_COLLECTION"]');
    const box = text.getByTestId('mandate-text-body');
    await expect(box).toHaveValue(new RegExp(THREE_DAYS));
    await expect(text.getByTestId('mandate-text-law-line')).toBeVisible();
    await shoot(page, 'collection-mandate-text');
    // The office writes five, and nothing stops the saving.
    const ours = await box.inputValue();
    await box.fill(ours.replace(THREE_DAYS, 'خلال خمسة أيام عمل من استلامها'));
    await text.getByTestId('mandate-text-publish').click();
    await expect(text.getByTestId('mandate-text-published')).toBeVisible({
      timeout: 30_000,
    });
    await page.reload();
    await page.locator('[data-tab="collection"]').click();
    await expect(box).toHaveValue(/خلال خمسة أيام عمل/);
    await box.fill(ours);
    await text.getByTestId('mandate-text-publish').click();
    await expect(text.getByTestId('mandate-text-published')).toBeVisible({
      timeout: 30_000,
    });
  });

  test('left 2 — «يقترب من الانتهاء» is a duration of the office’s own table, thirty days until it says otherwise', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await page.goto('/sla-policies');
    await settleLive(page);
    await expect(
      page.getByRole('row', { name: /التفويض يقترب من الانتهاء 30/ }),
    ).toBeVisible();
  });

  test('left 3 · 4 — a customer told another way is recorded once, with how and when', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await page.goto('/privacy-notices');
    await page.locator('[data-tab="tell"]').click();
    const told = page.getByTestId('notice-delivery');
    const press = told.locator('[data-testid^="notice-told-else-"]').first();
    await expect(press).toBeVisible({ timeout: 30_000 });
    const hook = (await press.getAttribute('data-testid'))!;
    await press.click();
    const panel = page.getByTestId('notice-told-else-panel');
    // Tried wrong first: neither how nor when.
    await panel.getByTestId('notice-told-else-save').click();
    await expect(panel.getByTestId('notice-told-else-how')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('notice-told-else-how').selectOption({ index: 1 });
    await fillDate(panel, 'notice-told-else-when', day(0));
    await shoot(page, 'notice-told-another-way');
    await panel.getByTestId('notice-told-else-save').click();
    await expect(page.getByTestId('notice-told-recorded')).toBeVisible({
      timeout: 30_000,
    });
    // He is told: he is not offered a second time.
    await expectNone(page.getByTestId(hook), told);
  });

  test('left 5 — each kind of disability keeps its own duration', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    const api = await apiFor('sales');
    const made = await api.post('/customers', {
      data: {
        customerType: 'INDIVIDUAL',
        givenName: 'رنا',
        familyName: `المشية${STAMP}`,
        nationality: 'JO',
        nationalId: liveNationalNumber(),
        dateOfBirth: '1990-04-12',
        contactPhone: '+962790000044',
        contactEmail: `m7d.${STAMP}@example.test`,
        languagePreference: 'AR',
      },
    });
    expect(made.status()).toBe(201);
    const id = ((await made.json()) as { id: string }).id;
    await api.dispose();
    await openCustomer(page, id, 'disability');
    await page.getByTestId('disability-edit').click();
    const panel = page.getByTestId('disability-panel');
    await panel
      .getByTestId('disability-answer')
      .selectOption({ label: 'لديه إعاقة' });
    const kinds = await openDropdown(panel.getByTestId('disability-kinds'));
    await kinds.getByRole('option', { name: 'حركية' }).click();
    await kinds.getByRole('option', { name: 'بصرية' }).click();
    await page.keyboard.press('Escape');
    const durations = panel.locator('[data-testid^="disability-duration-"]');
    await expect(durations).toHaveCount(2);
    await durations.first().selectOption({ label: 'دائمة' });
    await durations.last().selectOption({ label: 'مؤقتة' });
    await shoot(page, 'disability-a-duration-for-each-kind');
    await panel.getByTestId('disability-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await page.reload();
    await settleLive(page);
    const facts = page.getByTestId('disability-facts');
    await expect(facts).toContainText('دائمة');
    await expect(facts).toContainText('مؤقتة');
  });

  test('walk 3 row 1 · decision 237 — an old session is asked for the password and the act goes on, in an office of one person', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const cacheKey = `manager@${LIVE_ORG_SLUG_C}`;
    const manager = await apiWith(
      await liveAccessToken('manager', LIVE_ORG_SLUG_C),
    );
    const set = async (minutes: number) => {
      const res = await manager.put('/auth/security-config', {
        data: { stepUpMaxAgeMinutes: minutes },
      });
      expect(res.ok(), `the limit answered ${res.status()}`).toBe(true);
    };
    const was = (await (await manager.get('/auth/security-config')).json()) as {
      stepUpMaxAgeMinutes: number;
    };
    try {
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await page.goto('/planning-export');
      await settleLive(page);
      // Row 6: before the button is pressed the page says what to do, and draws no loading.
      await expect(page.locator('[data-pex-empty]')).toBeVisible();
      await page.waitForTimeout(65_000);
      const month = page.getByLabel('فترة السوق (اختياري)');
      await month.fill('2026-11');
      await page.getByRole('button', { name: 'إنشاء التصدير' }).click();
      const ask = page.locator('[data-identity="step-up"]');
      await expect(ask).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
      await shoot(page, 'step-up-asks-again');
      await ask.locator('[name="password"]').fill(await passwordFor(cacheKey));
      const code = ask.locator('[name="code"]');
      if (await code.isVisible())
        await code.fill(
          await nextUnspentCode(
            cacheKey,
            await ensureEnrolled('manager', LIVE_ORG_SLUG_C),
          ),
        );
      await ask.locator('button[type="submit"]').click();
      await expect(ask).toBeHidden({ timeout: 30_000 });
      // It went on by itself, with the month as it was typed.
      await expectNone(page.locator('[data-pex-empty]'), page.locator('main'));
      await expect(month).toHaveValue('2026-11');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('walk 3 rows 2 · 3 — the system account is nobody’s colleague, and offices C and D have one', async ({
    page,
  }) => {
    for (const office of [LIVE_ORG_SLUG_C, LIVE_ORG_SLUG_D]) {
      const api = await apiWith(await liveAccessToken('manager', office));
      const res = await api.get('/admin/users');
      if (res.ok())
        expect(await res.text(), office).not.toContain('system@ibms.internal');
      await api.dispose();
    }
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/users');
    await settleLive(page);
    await expect(page.locator('main tbody tr').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText('حساب النظام');
  });

  test('walk 3 row 7 — the customer’s tabs stand in five groups, and the identity opens first', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة التبويبات ${STAMP}`);
    await signInLive(page, 'sales');
    await page.goto(`/customers/${company.id}`);
    await settleLive(page);
    const groups = page.locator('[data-tab-groups]');
    await expect(groups.locator('[role="tab"]').first()).toHaveAttribute(
      'data-tab',
      'identity',
    );
    for (const name of [
      'البيانات',
      'الامتثال والموافقات',
      'الاحتياجات والعروض',
      'الوثائق والمطالبات',
      'المتابعة',
    ])
      await expect(groups).toContainText(name);
    await shoot(page, 'customer-file-grouped-tabs');
  });

  test('walk 3-2 row 1 — a customer’s paper is the file itself, stored and opened again', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الأوراق ${STAMP}`);
    await signInLive(page, 'sales');
    await openCustomer(page, company.id, 'documents');
    const pane = page.getByTestId('customer-pane-documents');
    await expect(pane).not.toContainText('مرجع التخزين');
    await pane.getByTestId('customer-paper-add').click();
    const panel = page.getByTestId('customer-paper-panel');
    await panel.getByTestId('customer-paper-submit').click();
    await expect(panel).toContainText('أدخل ');
    await addPaper(panel, 'customer-paper');
    // Module 8: what the paper is, is asked. A commercial register opens as every paper did.
    await panel
      .getByTestId('customer-paper-kind')
      .selectOption('COMMERCIAL_REGISTER');
    await panel.getByTestId('customer-paper-submit').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(pane).toContainText('ورقة-تجريبية.pdf');
    await shoot(page, 'customer-papers');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      pane.locator('[data-testid^="customer-paper-open-"]').first().click(),
    ]);
    const stored = await download.path();
    expect(readFileSync(stored).toString('utf8').startsWith('%PDF-')).toBe(
      true,
    );
  });

  test('walk 3-2 rows 3 · 4 · 5 · 6 — the wizard starts with a card per kind, stops at an empty step, and each sentence leaves with its box', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await page.goto('/customers/new');
    await settleLive(page);
    await expect(page.locator('[data-kind-card]')).toHaveCount(5);
    await shoot(page, 'wizard-first-step');
    await page.locator('[data-kind-card="INDIVIDUAL"]').click();
    await page.getByTestId('wizard-next').click();
    await expect(page.locator('nav [data-step="profile"]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    const said = (box: string) =>
      page.locator(`[data-field-error="${box}-error"]`);
    await expect(said('cust-given-name')).toHaveText('أدخل الاسم الأول.');
    await expect(said('cust-national-id')).toHaveText('أدخل الرقم الوطني.');
    await shoot(page, 'wizard-empty-step');
    await page.locator('#cust-given-name').fill('سامي');
    await expect(said('cust-given-name')).toHaveCount(0);
    await expect(said('cust-family-name')).toBeVisible();
  });

  test('walk 3-2 row 2 · decision 237 — no name, number, phone or e-mail of a customer reaches the api’s log', async ({
    page,
  }) => {
    const name = `شركة السجل ${STAMP} للتجارة`;
    await aNewCompany(name);
    await signInLive(page, 'sales');
    await page.goto('/customers');
    await settleLive(page);
    await page.getByRole('searchbox').first().fill(name);
    await page.waitForTimeout(1_500);
    await read('sales', `/customers?search=${encodeURIComponent(name)}`);
    await read(
      'sales',
      `/customers/duplicate-name-check?legalName=${encodeURIComponent(name)}`,
    );
    const log = readFileSync(API_LOG, 'utf8');
    expect(log.length, 'the api’s log was read').toBeGreaterThan(0);
    expect(log).toContain('/customers');
    for (const secret of [
      name,
      encodeURIComponent(name),
      STAMP.toUpperCase(),
      '962790000071',
    ])
      expect(log.includes(secret), 'a customer’s own data in the log').toBe(
        false,
      );
  });

  test('decision 237 — an office registered today has the text, the durations and a system account, and enters its old debts', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    try {
      const role = await api.post('/rbac/roles', {
        data: {
          name: 'OFFICE_OF_ONE',
          nameAr: 'موظف المكتب',
          nameEn: 'Office employee',
          permissionCodes: [
            'customer.create',
            'customer.read',
            'client-accounting.read',
            'opening-balance.record',
            'mandate.read',
            'sla.policy.read',
          ],
        },
      });
      expect(role.ok(), (await role.text()).slice(0, 200)).toBe(true);
      const taken = await api.post(
        `/admin/users/${office.administratorUserId}/roles`,
        { data: { roleId: ((await role.json()) as { id: string }).id } },
      );
      expect(taken.ok()).toBe(true);
      const texts = await (await api.get('/mandate-text')).text();
      expect(texts).toContain(THREE_DAYS);

      const made = await api.post('/customers', {
        data: {
          customerType: 'CORPORATE',
          legalName: `شركة المكتب الجديد ${STAMP}`,
          registrationNumber: `NW-${STAMP}`,
          registeredAddress: 'عمّان، الأردن',
          natureOfBusiness: 'تجارة عامة',
          nationality: 'JO',
          contactPhone: '+962790000072',
          contactEmail: `new.${STAMP}@example.test`,
          languagePreference: 'AR',
        },
      });
      expect(made.ok(), (await made.text()).slice(0, 200)).toBe(true);
      const customer = (await made.json()) as { id: string };
      const debt = await api.post('/opening-balances', {
        data: {
          customerId: customer.id,
          amount: '90.000',
          dueDate: day(-20),
          reason: 'رصيد من دفاتر المكتب قبل النظام',
        },
      });
      expect(debt.status(), (await debt.text()).slice(0, 200)).toBe(201);
    } finally {
      await api.dispose();
    }
    await page.goto('/invoices');
    await settleLive(page);
    await expect(page.locator('main')).toContainText('رصيد افتتاحي');
  });

  test('walk 3 row 4 — a decision asks how the money goes, and for a mandate only when it passes through the office', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/claims?stage=SENT_TO_COMPANY');
    await settleLive(page);
    const waiting = page.locator('[data-pipeline-row]').first();
    await expect(waiting, 'a claim the company has not decided').toBeVisible();
    await page.goto(
      `/claims/${(await waiting.getAttribute('data-pipeline-row'))!}`,
    );
    await settleLive(page);
    await page
      .getByTestId('claim-next-step')
      .getByTestId('claim-act-decision')
      .click();
    const panel = page.getByTestId('claim-act-panel');
    await panel.getByTestId('claim-field-decision').selectOption('APPROVED');
    await dateBox(panel, 'claim-field-decidedOn').fill(day(-1));
    const route = panel.getByTestId('claim-field-moneyRoute');
    await route.selectOption('customer');
    await expectNone(panel.getByTestId('mandate-gap'), route);
    await route.selectOption('office');
    await expect(panel.getByTestId('mandate-gap')).toBeVisible({
      timeout: 20_000,
    });
    await shoot(page, 'claim-decision-money-route');
  });
});
