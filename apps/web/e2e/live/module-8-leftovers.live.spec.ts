import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Browser,
} from '@playwright/test';
import { expectNone } from '../support/anchored';
import { apiFor, fillDate } from '../support/broker-relations-live';
import { day } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { giveMandateReason } from '../support/mandate-reason';
import { officeDay, throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  aNewCompany,
  aPolicyToIssue,
  fillIssuance,
  read,
  throughTheScreeningWarning,
} from '../support/module-7-live';
import { open, saved, shoot, refused } from '../support/module-8-live';

/**
 * MODULE 8 — what was left of module 7 (owner decision 241), and the four situations of decision 237:
 * an old session, an office registered today, an office with combined duties, the api's log.
 * ⛔ No request is intercepted. NOT serial: one act that fails does not stop the others.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const API_LOG = `${process.env.TMPDIR ?? '/tmp'}/ibms-live-api.log`;

async function apiWith(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

async function ok<T>(
  answer: ReturnType<APIRequestContext['post']>,
  what: string,
): Promise<T> {
  const res = await answer;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

async function inJordan(browser: Browser) {
  const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
  return { context, page: await context.newPage() };
}

test.describe('live — module 8: left from module 7, and decision 237', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(300_000);
  });

  test('left 3 — once one beneficiary has a share all have one, they come to a hundred, and the policy shows them', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الحصص ${STAMP} للتجارة`);
    const { policyId } = await aPolicyToIssue(company, 'مبنى الحصص');
    await signInLive(page, 'placement');
    await open(page, `/policies/${policyId}`);
    await page.getByTestId('policy-issue-open').click();
    const panel = await fillIssuance(page, {
      number: `POL-M8-${STAMP}`,
      premium: '1000.000',
    });
    await fillDate(panel, 'issue-expiry', day(335));
    await giveMandateReason(page, panel);
    const person = (what: string, n: number) =>
      panel.getByTestId(`party-BENEFICIARY-${what}-${n}`);
    await panel.getByTestId('party-BENEFICIARY-add').click();
    await person('name', 0).fill('هدى المثال');
    await panel.getByTestId('party-BENEFICIARY-add').click();
    await person('name', 1).fill('سعيد المثال');
    await person('share', 0).fill('70');
    const save = panel.locator('[data-policy-issue-submit]');
    await save.click();
    await refused(page, person('share', 1));
    await person('share', 1).fill('20');
    await save.click();
    await refused(page, person('share', 1));
    await expect(panel).toContainText('90');
    await person('share', 1).fill('30');
    await shoot(page, 'shares-of-the-beneficiaries');
    await save.click();
    const check = page.getByTestId('issuance-check');
    await expect(check).toBeVisible({ timeout: 30_000 });
    await page
      .getByTestId('issuance-missingContentReason')
      .fill('الشركة أرسلت الوثيقة قبل العقد الكامل');
    await check.getByRole('button', { name: 'أصدر الوثيقة' }).click();
    await throughTheScreeningWarning(page, panel);
    await open(page, `/policies/${policyId}`);
    await page.locator('[data-tab="contract"]').click();
    const people = page
      .getByTestId('policy-contract')
      .locator('[data-policy-person="BENEFICIARY"]');
    await expect(people.first()).toContainText('70%');
    await expect(people.last()).toContainText('30%');
    await shoot(page, 'shares-on-the-policy');
  });

  test('left 4 — a paper not saved yet says so, leaving asks, and one left behind is offered again in its form', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الورقة ${STAMP} للتجارة`);
    const papers = `/customers/${company.id}?pane=documents`;
    await signInLive(page, 'sales');
    await open(page, papers);
    await page.getByTestId('customer-paper-add').click();
    const panel = page.getByTestId('customer-paper-panel');
    const stored = page.waitForResponse(
      (r) => r.url().endsWith('/papers') && r.request().method() === 'POST',
    );
    await addPaper(panel, 'customer-paper');
    const { id } = (await (await stored).json()) as { id: string };
    await expect(panel.locator('[data-paper-unsaved]')).toHaveText(
      'لم تُحفَظ بعد',
    );
    await expect(panel.getByTestId('customer-paper-submit')).toHaveText(
      'احفظ مع الورقة',
    );
    await shoot(page, 'a-paper-not-saved-yet');

    // Leaving asks, and staying keeps it.
    await page.keyboard.press('Escape');
    const question = page.getByTestId('unsaved-paper-leave');
    await expect(question).toBeVisible();
    await shoot(page, 'leaving-with-a-paper');
    await question.getByRole('button', { name: 'ابقَ في النموذج' }).click();
    await expect(panel.locator('[data-paper-unsaved]')).toBeVisible();

    // The work is cut off: the tab is closed with the browser's own question answered «leave».
    const cut = await page.context().newPage();
    await page.close({ runBeforeUnload: false });

    // The address the bell opens: the same form, with the paper offered in its box.
    await open(cut, `${papers}&unsavedPaper=${id}`);
    const again = cut.getByTestId('customer-paper-panel');
    await expect(again.locator(`[data-paper-offer="${id}"]`)).toBeVisible({
      timeout: 30_000,
    });
    await shoot(cut, 'a-paper-offered-again');
    await again.getByTestId('customer-paper-offer-use').click();
    await again
      .getByTestId('customer-paper-kind')
      .selectOption('COMMERCIAL_REGISTER');
    await saved(cut, 'customer-paper-panel', 'customer-paper-submit');
    await expect(cut.getByTestId('customer-pane-documents')).toContainText(
      'ورقة-تجريبية.pdf',
    );
    // Saved, it is not offered again and no question is asked.
    await open(cut, `${papers}&unsavedPaper=${id}`);
    await expect(
      cut.locator('[data-paper-gone]'),
      'a paper that was saved is not offered',
    ).toBeVisible({ timeout: 30_000 });
    await expectNone(cut.locator('[data-paper-offer]'), cut.locator('main'));
  });

  test('left 5 — the picture of an identity card asks for the number’s own code and a reason; whoever lacks it is told so', async ({
    page,
    browser,
  }) => {
    const sales = await apiFor('sales');
    const { id } = await ok<{ id: string }>(
      sales.post('/customers', {
        data: {
          customerType: 'INDIVIDUAL',
          givenName: 'رامي',
          familyName: `الهوية${STAMP}`,
          nationality: 'JO',
          nationalId: liveNationalNumber(),
          dateOfBirth: '1988-05-02',
          contactPhone: '+962790000088',
          contactEmail: `m8.${STAMP}@example.test`,
          languagePreference: 'AR',
        },
      }),
      'POST /customers',
    );
    await sales.dispose();
    await signInLive(page, 'sales');
    await open(page, `/customers/${id}?pane=documents`);
    await page.getByTestId('customer-paper-add').click();
    const panel = page.getByTestId('customer-paper-panel');
    await addPaper(panel, 'customer-paper');
    await panel
      .getByTestId('customer-paper-kind')
      .selectOption('IDENTITY_CARD');
    await saved(page, 'customer-paper-panel', 'customer-paper-submit');
    await expect(
      page.locator('[data-identity-paper-needs-code]'),
    ).toBeVisible();
    await expectNone(
      page.locator('[data-testid^="customer-paper-open-"]'),
      page.locator('[data-identity-paper-needs-code]'),
    );
    await shoot(page, 'identity-paper-without-the-code');

    const holder = await inJordan(browser);
    try {
      await signInLive(holder.page, 'compliance');
      await open(holder.page, `/customers/${id}?pane=documents`);
      await holder.page
        .locator('[data-testid^="customer-paper-open-"]')
        .click();
      const reason = holder.page.locator(
        '[data-testid^="customer-paper-reason-"]',
      );
      await holder.page
        .locator('[data-testid^="customer-paper-reveal-"]')
        .click();
      await refused(holder.page, reason);
      await reason.fill('مطابقة الهوية مع نموذج اعرف عميلك (تجريبي)');
      await shoot(holder.page, 'identity-paper-asks-for-a-reason');
      const [download] = await Promise.all([
        holder.page.waitForEvent('download'),
        holder.page.locator('[data-testid^="customer-paper-reveal-"]').click(),
      ]);
      expect(
        readFileSync(await download.path())
          .toString('utf8')
          .startsWith('%PDF-'),
      ).toBe(true);
    } finally {
      await holder.context.close();
    }
  });

  test('left 6 — the first step of a new customer: each choice above its description', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await open(page, '/customers/new');
    for (const kind of ['INDIVIDUAL', 'COMPANY', 'GOVERNMENT']) {
      const card = page.locator(`[data-kind-card="${kind}"]`);
      const name = await card.locator('[data-kind-name]').boundingBox();
      const hint = await card.locator('[data-kind-hint]').boundingBox();
      expect(hint!.y, kind).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
    }
    await shoot(page, 'wizard-first-step');
  });

  test('left 7 — what an office’s own figure was before is read on its screen', async ({
    page,
  }) => {
    // The office of one person: no role of the other demo offices holds this code (decision 131).
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await throughTheRail(page, '/office-legal-values');
    await page
      .locator('main tbody tr')
      .first()
      .locator('button, a')
      .first()
      .click();
    await expect(
      page.locator(
        '[data-office-value-history], [data-office-value-history-empty]',
      ),
    ).toBeVisible({ timeout: 30_000 });
    await shoot(page, 'an-offices-figure-and-its-history');
  });

  test('every list of the module, in each of its states, shows words and never a stored code', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // Office C: its one person opens all of them.
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    const found: string[] = [];
    for (const path of [
      '/trust-account',
      '/trust-account?tab=ledger',
      '/trust-account?tab=papers',
      '/trust-account?tab=statements',
      '/trust-account?tab=differences',
      '/cheques',
      '/cheques?state=due',
      '/cheques?state=returned',
      '/cheques?state=done',
      '/unpaid-premiums',
      '/unpaid-premiums?state=waiting',
      '/unpaid-premiums?state=closed',
      '/refunds',
      '/refunds?state=kept',
      '/refunds?state=paid',
      '/refunds?tab=claims',
      '/refunds?tab=claims&state=held',
      '/refunds?tab=claims&state=done',
      '/insurer-transfers',
      '/invoices',
      '/settings/money',
      '/financial-report',
      '/office-records',
    ]) {
      await open(page, path);
      const said = await page.locator('main').innerText();
      const codes = said.match(
        /\[object|\bundefined\b|\bNaN\b|\bnull\b|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:RECEIVED|DEPOSITED|COLLECTED|RETURNED|CASHED|WRITTEN|PENDING|APPLIED|APPROVED|GENERAL|LIFE|cancellation|overpayment|cash|card)\b/g,
      );
      if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — an office registered today, its one person of combined duties and an old session: the account, a receipt, a cheque and a debt closed alone', async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    const debts: { id: string; instalments: { id: string }[] }[] = [];
    try {
      // A new office is born with one role that holds none of this module's codes (decision 131).
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'MONEY_DESK',
            nameAr: 'محاسب المكتب',
            nameEn: 'Money desk',
            permissionCodes: [
              'customer.create',
              'customer.read',
              'client-accounting.read',
              'opening-balance.record',
              'receipt.record',
              'remittance.record',
              'trust-account.read',
              'trust-account.manage',
              'cheque.record',
              'money-settings.manage',
              'uncollected-debt.close.request',
              'uncollected-debt.close.approve',
            ],
          },
        }),
        'POST /rbac/roles',
      );
      await ok(
        api.post(`/admin/users/${office.administratorUserId}/roles`, {
          data: { roleId: role.id },
        }),
        'POST /admin/users/:id/roles',
      );
      await ok(
        api.patch('/duty-segregation/mode', {
          data: {
            mode: 'COMBINED',
            reason: 'موظف واحد في المكتب يقوم بكل الأعمال (تجريبي).',
          },
        }),
        'PATCH /duty-segregation/mode',
      );
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      const customer = await ok<{ id: string }>(
        api.post('/customers', {
          data: {
            customerType: 'CORPORATE',
            legalName: `شركة المكتب الجديد ${STAMP}`,
            registrationNumber: `M8-${STAMP}`,
            registeredAddress: 'عمّان، الأردن',
            natureOfBusiness: 'تجارة عامة',
            nationality: 'JO',
            contactPhone: '+962790000082',
            contactEmail: `m8new.${STAMP}@example.test`,
            languagePreference: 'AR',
          },
        }),
        'POST /customers',
      );
      for (const amount of ['90.000', '30.000'])
        debts.push(
          await ok(
            api.post('/opening-balances', {
              data: {
                customerId: customer.id,
                amount,
                dueDate: officeDay(-20),
                reason: 'رصيد من دفاتر المكتب قبل النظام',
              },
            }),
            'POST /opening-balances',
          ),
        );
      // What a migration gave the offices that existed, this one holds as well: the eleven kinds.
      const kinds = await ok<{ kinds: { letter: string | null }[] }>(
        api.get('/money-settings/barred-kinds'),
        'GET /money-settings/barred-kinds',
      );
      expect(kinds.kinds.filter((k) => k.letter !== null)).toHaveLength(11);
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);

    // Its account, on an empty screen.
    await throughTheRail(page, '/trust-account');
    await expect(page.getByTestId('trust-account-none')).toBeVisible();
    await shoot(page, 'new-office-no-trust-account');
    await page.getByTestId('trust-account-open').first().click();
    const panel = page.getByTestId('trust-account-panel');
    await panel.getByTestId('trust-bank').fill('بنك تجريبي');
    await panel
      .getByTestId('trust-iban')
      .fill('JO00DEMO0000000000000000009237');
    await panel.getByTestId('trust-serves').selectOption('BOTH');
    await saved(page, 'trust-account-panel', 'trust-account-submit');
    await expect(page.locator('main')).toContainText('9237');
    await expect(page.locator('main')).not.toContainText('JO00DEMO');

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await open(page, `/invoices/${debts[0].id}`);
    const receipt = page.locator(`[data-collection-form="${debts[0].id}"]`);
    await receipt.locator('[name="amount"]').fill('90.000');
    await receipt.getByTestId('receipt-means').selectOption('cash');
    await page.locator(`[data-record-receipt="${debts[0].id}"]`).click();
    await expect(page.getByTestId('invoice-movements')).toBeVisible({
      timeout: 30_000,
    });
    await throughTheRail(page, '/trust-account');
    await expect(page.locator('[data-trust-balance]')).toHaveAttribute(
      'data-trust-balance',
      '90.000',
    );

    // The other debt: asked and approved by the one person, with his declaration of both halves.
    await throughTheRail(page, '/unpaid-premiums');
    await page
      .locator(`[data-ask-closure="${debts[1].instalments[0].id}"]`)
      .click();
    await page
      .getByTestId('close-debt-reason')
      .fill('توقّف نشاط العميل ولا عنوان له (تجريبي)');
    await saved(page, 'unpaid-act-panel', 'close-debt-submit');
    await open(page, '/unpaid-premiums?state=waiting');
    await page.locator('[data-closure-approve]').first().click();
    const act = page.getByTestId('unpaid-act-panel');
    await act
      .locator('textarea')
      .last()
      .fill('أنا الموظف الوحيد في المكتب وراجعت الدين بنفسي');
    await shoot(page, 'debt-closed-by-one-person');
    await saved(page, 'unpaid-act-panel', 'closure-decide-submit');
    await open(page, '/unpaid-premiums?state=closed');
    await expect(
      page.locator('[data-testid^="closure-combined-"]').first(),
    ).toBeVisible();
    // The role is said by the name the office gave it.
    await expect(
      page.locator('[data-testid^="closure-combined-"]').first(),
    ).toContainText('محاسب المكتب');
  });

  test('decision 237 — an old session pays a refund: the step-up stands at the approval, so the payment goes on, and nobody is told he lacks the permission', async ({
    page,
  }) => {
    const cacheKeyOffice = LIVE_ORG_SLUG_C;
    const manager = await apiWith(
      await liveAccessToken('manager', cacheKeyOffice),
    );
    const was = (await (await manager.get('/auth/security-config')).json()) as {
      stepUpMaxAgeMinutes: number;
    };
    const set = (minutes: number) =>
      ok(
        manager.put('/auth/security-config', {
          data: { stepUpMaxAgeMinutes: minutes },
        }),
        'PUT /auth/security-config',
      );
    try {
      await set(1);
      await signInLive(page, 'manager', { orgSlug: cacheKeyOffice });
      await throughTheRail(page, '/refunds');
      const pay = page.locator('[data-refund-pay]').first();
      await expect(pay).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(65_000);
      await pay.click();
      const panel = page.getByTestId('refund-panel');
      await panel
        .getByTestId('refund-pay-means-reference')
        .fill(`M8-OLD-${STAMP}`);
      await panel.getByTestId('refund-pay-submit').click();
      await throughTheScreeningWarning(page, panel);
      await expect(page.getByTestId('money-act-done')).toBeVisible();
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
      await shoot(page, 'refund-paid-in-an-old-session');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('decision 237 — the api’s log names no customer, no bank number and no cheque’s holder', async ({
    page,
  }) => {
    const name = `شركة السجل ${STAMP} للتجارة`;
    await aNewCompany(name);
    await signInLive(page, 'finance');
    for (const [path, box] of [
      ['/unpaid-premiums', 'unpaid-premiums'],
      ['/cheques', 'cheques'],
      ['/refunds', 'refunds'],
      ['/trust-account?tab=ledger', 'trust-ledger'],
    ]) {
      await open(page, path);
      const search = page
        .getByTestId(`${box}-search-box`)
        .or(page.locator('main input[type="search"]'))
        .first();
      const answered = page.waitForResponse((r) => r.url().includes('search='));
      await search.fill(name);
      await search.press('Enter');
      await answered;
    }
    const cheque = await read<{ items: { holderName: string }[] }>(
      'finance',
      '/cheques?state=waiting',
    );
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/unpaid-premiums');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    for (const secret of [
      name,
      'JO00DEMO',
      '962790000071',
      ...cheque.items.map((c) => c.holderName),
    ])
      expect(
        readable.includes(secret),
        'something about a customer in the api’s log',
      ).toBe(false);
  });
});
