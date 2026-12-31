import { readFileSync } from 'node:fs';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
} from '@playwright/test';
import { expectNone } from '../support/anchored';
import { day } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { officeDay, throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  aNewCompany,
  aPolicyToIssue,
  aContract,
  putInForce,
  read,
  send,
  type LiveCompany,
  type PlacedPolicy,
} from '../support/module-7-live';
import {
  aPolicyInForce,
  fils,
  invoiceOf,
  open,
  refused,
  saved,
  theLawSays,
  trustAccount,
} from '../support/module-8-live';
import { holdsAmount, invoiced, paid, shoot } from '../support/module-9-live';

/**
 * MODULE 9 — what was left of module 8 (owner decision 244), and the four situations of decision 237: an
 * old session, an office registered today, an office with combined duties, the api's log.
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

let made: Promise<{ company: LiveCompany; policy: PlacedPolicy }> | null = null;
/** One company with a policy in force, for the acts that need no more. */
const aCompany = () =>
  (made ??= (async () => {
    const company = await aNewCompany(`شركة الأجزاء ${STAMP} للتجارة`);
    return {
      company,
      policy: await aPolicyInForce(company, 'مستودع الأجزاء', '1000.000'),
    };
  })());

test.describe('live — module 9: left from module 8, and decision 237', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(420_000);
    await theLawSays('REMITTANCE_TO_INSURER', 7);
    await theLawSays('CLAIM_MONEY_TO_CUSTOMER', 3);
    await theLawSays('COMMISSION_FROM_INSURER', 7);
  });

  test('left 1 — the kinds of art. 16/ي/٨ stand with their lines from the first day of the office', async ({
    page,
  }) => {
    const { kinds } = await read<{
      kinds: { letter: string | null; lines: { id: string }[] }[];
    }>('finance', '/money-settings/barred-kinds');
    const tied = kinds.filter((k) => k.letter !== null && k.lines.length > 0);
    expect(tied.length).toBeGreaterThanOrEqual(6);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/settings/money');
    await page.getByRole('tab').nth(1).click();
    await expect(page.getByTestId('barred-kinds')).toBeVisible();
    for (const kind of tied)
      await expect(
        page.locator(`[data-barred-kind="${kind.letter}"]`),
      ).not.toContainText('لا فرع مرتبط به');
    await shoot(page, 'the-kinds-and-their-lines');
  });

  test('left 2 — the medical policy of a company for its people is a barred kind though nobody tied it', async ({
    page,
  }) => {
    const { company } = await aCompany();
    const dates = { inceptionDate: day(-1), expiryDate: day(300) };
    const placed = await aPolicyToIssue(
      company,
      'موظفو المستودع',
      '1000.000',
      dates,
      { line: 'Group Medical', answers: { wantsStaffMedicalCover: true } },
    );
    await send(
      'placement',
      `/policies/${placed.policyId}/issuance`,
      aContract(dates),
    );
    await putInForce(placed.policyId);
    const invoice = await invoiced(placed.policyId);
    await signInLive(page, 'finance');
    await open(page, `/invoices/${invoice.id}`);
    const receipt = page.locator(`[data-collection-form="${invoice.id}"]`);
    await receipt.locator('[name="amount"]').fill('1180.000');
    await receipt
      .getByTestId('receipt-means-reference')
      .fill(`M9-MED-${STAMP}`);
    await page.locator(`[data-record-receipt="${invoice.id}"]`).click();
    const declared = receipt.locator('[data-money-declaration]');
    await expect(declared).toBeVisible({ timeout: 30_000 });
    expect((await invoiceOf(invoice.id)).collectedAmount).toBe('0.000');
    await shoot(page, 'group-medical-is-declared');
  });

  test('left 3 · 6 — part of an instalment paid straight to the insurer leaves the rest owed, and the receipt for the rest is printed', async ({
    page,
  }) => {
    const { policy } = await aCompany();
    const { id } = await invoiced(policy.policyId);
    await signInLive(page, 'finance');
    await open(page, `/invoices/${id}`);
    await page.locator('[data-paid-direct="1"]').click();
    const panel = page.getByTestId('direct-payment-panel');
    await panel.getByTestId('direct-payment-amount').fill('');
    await panel.getByTestId('direct-payment-submit').click();
    await refused(page, panel.getByTestId('direct-payment-amount'));
    await panel.getByTestId('direct-payment-amount').fill('400.000');
    await panel.getByTestId('direct-payment-reference').fill(`INS-${STAMP}`);
    await shoot(page, 'part-paid-straight-to-the-insurer');
    await saved(page, 'direct-payment-panel', 'direct-payment-submit');
    expect((await invoiceOf(id)).instalments[0].outstandingAmount).toBe(
      '780.000',
    );
    await paid(id, 1, day(0));
    const now = await invoiceOf(id);
    expect(now.collectedAmount).toBe('780.000');
    // The office sends on what passed through its hands, and no more.
    expect(now.instalments[0].insurerShare.left).toBe('780.000');
    await open(page, `/invoices/${id}`);
    const download = page.waitForEvent('download');
    await page.locator('[data-testid^="voucher-paper-"]').first().click();
    expect(await (await download).failure()).toBeNull();
    await shoot(page, 'invoice-with-its-printed-receipt');
  });

  test('left 4 — claim money in two parts: each has its own day, voucher and hand-over, and what is left stays in sight', async ({
    page,
  }) => {
    const { company, policy } = await aCompany();
    const claim = await send<{ id: string }>('claims', '/claims', {
      policyId: policy.policyId,
      lossDate: day(-5),
      causeOfLoss: 'ضرر ماء في المستودع (تجريبي)',
      lossLocation: 'عمّان',
      estimatedLoss: '750.000',
    });
    const at = `/claims/${claim.id}`;
    await send('claims', `${at}/sent`, {
      sentOn: day(-4),
      insurerClaimReference: `CLM-${STAMP}`,
      mandateReason: 'وقّع العميل التفويض ورقياً (تجريبي)',
    });
    await send('claims', `${at}/papers-complete`, { completeOn: day(-3) });
    await send('claims', `${at}/company-decisions`, {
      decision: 'APPROVED',
      decidedOn: day(-1),
      approvedAmount: '700.000',
      moneyThroughOffice: true,
    });
    await signInLive(page, 'finance');
    const card = page.locator(`[data-claim-money="${claim.id}"]`);
    const panel = page.getByTestId('claim-money-panel');
    for (const [state, amount] of [
      ['expected', '300.000'],
      ['held', '400.000'],
    ]) {
      await open(page, `/refunds?tab=claims&state=${state}`);
      await page.getByTestId('claim-money-search-box').fill(company.legalName);
      await page.getByTestId('claim-money-search-submit').click();
      await card
        .locator(`[data-claim-money-receive="${claim.id}"]`)
        .click({ timeout: 30_000 });
      await panel.locator('[name="amount"]').fill(amount);
      await panel
        .getByTestId('claim-money-means-reference')
        .fill(`M9-CLM-${STAMP}-${amount}`);
      const mandate = panel.locator('[name="mandateReason"]');
      if (await mandate.isVisible())
        await mandate.fill('وقّع تفويض القبض ورقياً وسيُرفَع (تجريبي)');
      await saved(page, 'claim-money-panel', 'claim-money-submit');
      if (state === 'expected') {
        await open(page, '/refunds?tab=claims&state=held');
        await page
          .getByTestId('claim-money-search-box')
          .fill(company.legalName);
        await page.getByTestId('claim-money-search-submit').click();
        await holdsAmount(card.locator('[data-fact="claim-left"]'), '400.000');
      }
    }
    await expect(card.locator('[data-claim-part]')).toHaveCount(2);
    await shoot(page, 'claim-money-in-parts');
    await card.locator('[data-claim-money-hand-over]').first().click();
    await panel
      .getByTestId('hand-over-means-reference')
      .fill(`M9-HAND-${STAMP}`);
    await addPaper(panel, 'claim-money-proof-paper');
    await saved(page, 'claim-money-panel', 'claim-money-submit');
    // The other part still waits for its own hand-over.
    await expect(card.locator('[data-claim-money-hand-over]')).toHaveCount(1);
  });

  test('left 5 — a cheque the office wrote to the insurer comes back: the remittance is owed again and no difference is left to write', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الشيك ${STAMP} للتجارة`);
    const policy = await aPolicyInForce(company, 'مستودع الشيك', '1000.000');
    const { id } = await invoiced(policy.policyId);
    await paid(id, 1, day(-2));
    const [part] = (await invoiceOf(id)).instalments;
    await send('finance', `/invoices/${id}/reconcile`, {
      instalmentId: part.id,
    });
    const before = await trustAccount();
    const number = `97${STAMP.slice(-6)}`;
    const cheque = await send<{ id: string }>('finance', '/cheques', {
      direction: 'OUTGOING',
      chequeNumber: number,
      bankName: 'بنك تجريبي',
      amount: '1180.000',
      dueDate: day(-1),
      occurredOn: day(-1),
      holderName: 'شركة التأمين',
      insurerId: policy.insurerId,
    });
    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-transfers');
    await page
      .locator(`[data-instalment-to-remit="${part.id}"]`)
      .getByRole('checkbox')
      .check();
    await page.locator(`[data-record-transfer="${policy.insurerId}"]`).click();
    const transfer = page.getByTestId('insurer-transfer-panel');
    await transfer.getByTestId('transfer-means').selectOption('cheque');
    await transfer.getByTestId('transfer-means-reference').fill(number);
    await saved(page, 'insurer-transfer-panel', 'record-insurer-transfer');
    expect((await invoiceOf(id)).remittedAmount).toBe('1180.000');

    await throughTheRail(page, '/cheques');
    // Handed over and not cashed yet: it waits at the bank.
    await open(page, `/cheques?state=waiting`);
    const card = page.locator(`[data-cheque="${number}"]`);
    await card.locator('[data-cheque-step="RETURNED"]').click();
    await page.getByTestId('cheque-return-reason').fill('توقيع غير مطابق');
    await shoot(page, 'a-cheque-the-office-wrote-comes-back');
    await saved(page, 'cheque-step-panel', 'cheque-step-submit');
    const after = await invoiceOf(id);
    expect(after.remittedAmount).toBe('0.000');
    expect(after.instalments[0].insurerShare.left).toBe('1180.000');
    expect(fils((await trustAccount()).trustBalance)).toBe(
      fils(before.trustBalance),
    );
    expect(cheque.id).toBeTruthy();
    await throughTheRail(page, '/insurer-transfers');
    await expect(
      page.locator(`[data-instalment-to-remit="${part.id}"]`),
    ).toBeVisible();
  });

  test('decision 237 — an office registered today, with one person: the empty screens say what to do next, and in an old session he records his first rate', async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await apiWith(office.accessToken);
    const insurer = `شركة المكتب الجديد ${STAMP} للتأمين`;
    try {
      // A new office is born with one role that holds none of this module's codes (decision 131).
      const own = await ok<{ permissions: string[] }>(
        api.get('/auth/me'),
        'GET /auth/me',
      );
      expect(own.permissions.filter((p) => p.startsWith('commission'))).toEqual(
        [],
      );
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'COMMISSION_DESK',
            nameAr: 'محاسب العمولة',
            nameEn: 'Commission desk',
            permissionCodes: [
              'commission.calculate',
              'commission.reconcile',
              'commission-rate.manage',
              'commission-rate.read',
              'financial-report.view',
              'insurer.create',
              'insurer.read',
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
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      const lines = await ok<{ id: string; nameEn: string }[]>(
        api.get('/insurance-lines'),
        'GET /insurance-lines',
      );
      await ok(
        api.post('/insurers', {
          data: {
            legalName: `New office insurer ${STAMP}`,
            legalNameAr: insurer,
            structure: 'CONVENTIONAL',
            companyPhone: '+962 6 400 0008',
            companyEmail: `m9new-${STAMP}@example.test`,
            lineIds: lines
              .filter((l) => l.nameEn === 'Property All Risks')
              .map((l) => l.id),
          },
        }),
        'POST /insurers',
      );
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/commission');
    await expect(page.getByTestId('commission-owing-empty')).toBeVisible();
    await shoot(page, 'new-office-no-commission');
    await page.locator('[role="tab"][data-tab="settlements"]').click();
    await expect(
      page.getByTestId('commission-settlements-empty'),
    ).toBeVisible();
    await page.locator('[role="tab"][data-tab="waiting"]').click();
    await expect(
      page.getByTestId('commission-awaiting-rate-empty'),
    ).toBeVisible();

    // From here on the session is older than its limit.
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await page.locator('[role="tab"][data-tab="rates"]').click();
    await page.getByTestId('commission-rate-new').click();
    const form = page.getByTestId('commission-rate-form');
    const box = form.locator('[name="insurerId"]');
    const option = box.locator('option').filter({ hasText: STAMP });
    await expect(option).toBeAttached();
    await box.selectOption((await option.getAttribute('value'))!);
    await form
      .locator('[name="insuranceLine"]')
      .selectOption('PROPERTY_ALL_RISKS');
    await form.locator('[name="ratePercent"]').fill('15');
    await form.locator('input[name="effectiveFrom"]').fill(officeDay(0));
    await form.locator('button[type="submit"]').click();
    await expect(form).toBeHidden({ timeout: 30_000 });
    await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
    await page.reload();
    await settleLive(page);
    await page.locator('[role="tab"][data-tab="rates"]').click();
    await expect(
      page.locator('[data-pipeline="commission-rates"]'),
    ).toContainText('15');
  });

  test('decision 237 — an office of combined duties, in an old session: one person asks for an override and approves it with his reason, and both are on the record', async ({
    page,
  }) => {
    const manager = await apiWith(
      await liveAccessToken('manager', LIVE_ORG_SLUG_C),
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
      // An invoice of the demo whose commission nobody has settled or overridden yet.
      const { items } = await ok<{
        items: { id: string; policyId: string | null }[];
      }>(manager.get('/invoices?pageSize=100'), 'GET /invoices');
      let invoice: string | null = null;
      for (const each of items) {
        if (each.policyId === null) continue;
        const [entry] = await ok<
          { status: string; isManualOverride: boolean }[]
        >(
          manager.get(`/commission/entries?policyId=${each.policyId}`),
          'GET /commission/entries',
        );
        if (entry?.status === 'outstanding' && !entry.isManualOverride) {
          invoice = each.id;
          break;
        }
      }
      expect(
        invoice,
        'a commission of office C still outstanding',
      ).not.toBeNull();
      await set(1);
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
      await open(page, `/invoices/${invoice}`);
      await page.waitForTimeout(65_000);
      await page.getByTestId('commission-override-open').click();
      const panel = page.getByTestId('commission-override-panel');
      await panel.getByTestId('commission-override-amount').fill('90.000');
      await panel
        .getByTestId('commission-override-reason')
        .fill('اتفاق خاص مع الشركة على هذه الوثيقة (تجريبي)');
      await saved(
        page,
        'commission-override-panel',
        'commission-override-submit',
      );
      await page
        .locator('[data-testid^="combined-duty-reason-"]')
        .fill('المكتب من شخص واحد، وراجعت الاتفاق بنفسي');
      await shoot(page, 'an-override-by-one-person');
      await page.getByTestId('commission-override-approve').click();
      await expect(
        page.locator('[data-testid^="combined-duty-commission-"]'),
      ).toBeVisible({ timeout: 30_000 });
      await expectNone(
        page.getByTestId('commission-override-approve'),
        page.getByTestId('policy-commission'),
      );
      await expect(page.locator('main')).not.toContainText('ليست لديك صلاحية');
    } finally {
      await set(was.stepUpMaxAgeMinutes);
      await manager.dispose();
    }
  });

  test('every list of the commission, in each of its states, shows words and never a stored code', async ({
    page,
  }) => {
    // Office C: its one person opens all of them.
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    const found: string[] = [];
    for (const path of [
      '/commission',
      '/commission?series=LIFE',
      '/commission?tab=settlements',
      '/commission?tab=settlements&only=open',
      '/commission?tab=settlements&only=difference',
      '/commission?tab=settlements&only=without-invoice',
      '/commission?tab=settlements&only=credit-note',
      '/commission?tab=ledger',
      '/commission?tab=waiting',
      '/commission?tab=rates',
      '/financial-report',
    ]) {
      await open(page, path);
      const said = await page.locator('main').innerText();
      const codes = said.match(
        /\[object|\bundefined\b|\bNaN\b|\bnull\b|\b[a-z]+(?:_[a-z]+)+\b|\b[A-Z]+(?:_[A-Z]+)+\b|\b(?:EARNED|REVERSED|WAITING|SHORT|OVER|PAID|CLOSED|LATE|DUE|GENERAL|LIFE|MONTHLY|QUARTERLY|outstanding|paid)\b/g,
      );
      if (codes) found.push(`${path}: ${[...new Set(codes)].join(' ')}`);
    }
    expect(found).toEqual([]);
  });

  test('decision 237 — the api’s log names no customer, whoever searches the commission by his policy or his name', async ({
    page,
  }) => {
    const name = `شركة السجل ${STAMP} للتجارة`;
    await aNewCompany(name);
    await signInLive(page, 'finance');
    for (const [path, box] of [
      ['/commission?tab=settlements', 'commission-settlements'],
      ['/commission?tab=ledger', 'commission-ledger'],
    ]) {
      await open(page, path);
      const search = page.getByTestId(`${box}-search-box`);
      const answered = page.waitForResponse((r) => r.url().includes('search='));
      await search.fill(name);
      await search.press('Enter');
      await answered;
    }
    const log = readFileSync(API_LOG, 'utf8');
    expect(log).toContain('/commission/movements');
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    expect(readable.includes(name), 'a customer in the api’s log').toBe(false);
  });
});
