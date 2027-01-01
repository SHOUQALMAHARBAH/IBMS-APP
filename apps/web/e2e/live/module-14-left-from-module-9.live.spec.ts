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
  LIVE_ORG_SLUG_D,
  liveAccessToken,
  liveStackReason,
  signInLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  ask,
  read,
  send,
  type LiveCompany,
} from '../support/module-7-live';
import {
  invoiceOf,
  open,
  refused,
  saved,
  theLawSays,
  trustAccount,
} from '../support/module-8-live';
import {
  anInsurer,
  aPolicyOf,
  invoiced,
  movementsOf,
  paid,
  prepareSettlement,
  settlementOf,
  total,
  type LiveInsurer,
} from '../support/module-9-live';
import { shoot } from '../support/module-14-live';
import { openDropdown } from '../support/pick';

/**
 * MODULE 14, «LEFT FROM MODULE 9» (owner decision 250) — items 1 to 4 on the real api, and item 7: the three
 * that had been proved on the server alone. ⛔ No request is intercepted. Each act brings its own insurer.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const WHY = 'سُجّل بالخطأ على غير صاحبه (تجريبي)';

let company: LiveCompany;
let seq = 0;
/** A company of one act alone, with a rate for property. */
async function rated(ratePercent = '12.00'): Promise<LiveInsurer> {
  seq += 1;
  const insurer = await anInsurer(
    `Left act ${String(seq)} ${STAMP}`,
    `شركة البقايا ${String(seq)} ${STAMP} للتأمين`,
  );
  await send('manager', '/commission/agreements', {
    insurerId: insurer.id,
    insuranceLine: 'Property All Risks',
    ratePercent,
    vatRatePercent: '16.00',
    effectiveFrom: day(-300),
  });
  return insurer;
}

interface Due {
  id: string;
  occurredOn: string;
  due: {
    dueOn: string | null;
    lawDueOn: string | null;
    agreementDueOn: string | null;
  };
}
interface Paper {
  id: string;
  number: string;
  reference: string | null;
  cancelledOn: string | null;
}
const paperOf = async (reference: string): Promise<Paper> => {
  const { items } = await read<{ items: Paper[] }>(
    'finance',
    '/trust-account/vouchers?pageSize=100',
  );
  const found = items.find((p) => p.reference === reference);
  expect(found, `the paper of ${reference}`).toBeDefined();
  return found!;
};
async function answered<T>(
  api: APIRequestContext,
  what: ReturnType<APIRequestContext['get']>,
): Promise<T> {
  void api;
  const res = await what;
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as T;
}

test.describe('live — module 14: left from module 9', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeEach(async () => {
    test.setTimeout(420_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    await theLawSays('REMITTANCE_TO_INSURER', 7);
    await theLawSays('COMMISSION_FROM_INSURER', 7);
    company ??= await aNewCompany(`شركة البقايا ${STAMP} للتجارة`);
  });

  test('left 1 — an endorsement that raised the premium by 100 is on the office’s list, gets an invoice of its own, and earns its own commission', async ({
    page,
  }) => {
    const insurer = await rated();
    const placed = await aPolicyOf(company, insurer, 'موقع الزيادة', day(-20));
    const first = await invoiced(placed.policyId);
    await paid(first.id, 1, day(-1));
    const raised = await send<{ id: string }>(
      'placement',
      `/policies/${placed.policyId}/endorsements`,
      {
        type: 'POSITIVE',
        changeType: 'add_vehicle',
        premiumAmount: '100.000',
        effectiveFrom: day(-1),
        mandateReason: 'وقّع العميل الطلب ورقياً (تجريبي)',
      },
    );
    const at = `/endorsements/${raised.id}`;
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/calculate-adjustment`, {});
    await send('placement', `${at}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });

    await signInLive(page, 'finance');
    await throughTheRail(page, '/invoices');
    await expect(page.getByTestId('endorsements-to-invoice')).toBeVisible();
    await page.getByTestId('invoice-new').click();
    const panel = page.getByTestId('invoice-issue-panel');
    const list = await openDropdown(panel.getByTestId('invoice-issue-policy'));
    await list.locator(`[data-pick-option="${raised.id}"]`).click();
    await expect(panel.getByTestId('invoice-issue-premium')).toContainText(
      '100.000',
    );
    const money = panel.locator('input[inputmode="decimal"]');
    await money.nth(0).fill('16.000');
    await money.nth(1).fill('2.000');
    await panel.locator('[name="dueDate"]').first().fill(day(20));
    await shoot(page, 'an-endorsement-is-billed');
    await saved(page, 'invoice-issue-panel', 'finance-issue-invoice');
    const { items } = await read<{ items: { id: string }[] }>(
      'finance',
      `/invoices?customerId=${company.id}`,
    );
    const more = items.find((i) => i.id !== first.id)!;
    expect((await invoiceOf(more.id)).totalAmount).toBe('118.000');
    expect((await invoiceOf(first.id)).totalAmount).toBe('1180.000');
    await paid(more.id, 1, day(0));
    expect(
      (await movementsOf(insurer.id)).map((m) => m.netAmount).sort(),
    ).toEqual(['12.000', '120.000']);
    await open(page, `/invoices/${more.id}`);
    await shoot(page, 'the-invoice-of-an-endorsement');
  });

  test('left 2 — a premium the insurer took off the commission and the customer paid afterwards goes to the office’s own money, once, and never to the insurer', async ({
    page,
  }) => {
    const insurer = await rated();
    const earned = await aPolicyOf(company, insurer, 'موقع العمولة', day(-20));
    await paid((await invoiced(earned.policyId)).id, 1, day(-2));
    const other = await aPolicyOf(company, insurer, 'موقع المقاصة', day(-19));
    const made = await invoiced(other.policyId, ['50.000', '1130.000']);
    const [part] = (await invoiceOf(made.id)).instalments;
    await send('finance', `/unpaid-premiums/${part.id}/carrying`, {
      way: 'SET_AGAINST_COMMISSION',
      occurredOn: day(0),
      declarationReason: 'اتفقنا مع الشركة أن يُخصَم القسط من عمولتنا (تجريبي)',
      declarationAcknowledged: true,
    });
    await paid(made.id, 1, day(0));
    await send('finance', `/invoices/${made.id}/reconcile`, {
      instalmentId: part.id,
    });
    const before = Number((await trustAccount()).trustBalance);

    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-transfers');
    const card = page.getByTestId('premiums-for-office');
    await card.locator(`[data-take-to-office="${part.id}"]`).click();
    const panel = page.getByTestId('premium-to-office-panel');
    await panel.getByTestId('premium-to-office-submit').click();
    await refused(page, panel.locator('[name="reference"]'));
    await panel
      .getByTestId('premium-to-office-reference')
      .fill(`M14-OWN-${STAMP}`);
    await shoot(page, 'a-premium-that-is-the-offices');
    await saved(page, 'premium-to-office-panel', 'premium-to-office-submit');
    expect(before - Number((await trustAccount()).trustBalance)).toBeCloseTo(
      50,
      3,
    );
    expect(
      (
        await ask('finance', `/invoices/${made.id}/remittance`, {
          instalmentId: part.id,
          transferredOn: day(0),
          reference: `M14-NO-${STAMP}`,
        })
      ).status,
      'it never goes to the insurer after that',
    ).toBeGreaterThanOrEqual(400);
  });

  test('left 3 — a settlement the insurer paid nothing of is withdrawn with a reason: its commissions are free and it keeps its number', async ({
    page,
  }) => {
    const insurer = await rated();
    const placed = await aPolicyOf(company, insurer, 'موقع التسوية', day(-20));
    await paid((await invoiced(placed.policyId)).id, 1, day(-2));
    await signInLive(page, 'finance');
    const id = await prepareSettlement(page, insurer);
    await page.getByTestId('commission-withdraw-open').click();
    const panel = page.getByTestId('commission-settlement-act');
    await panel.getByTestId('commission-close-submit').click();
    await refused(page, panel.locator('[name="reason"]'));
    await panel.getByTestId('commission-close-reason').fill(WHY);
    await shoot(page, 'a-settlement-is-withdrawn');
    await saved(page, 'commission-settlement-act', 'commission-close-submit');
    await expect(page.locator('[data-settlement-withdrawn]')).toContainText(
      WHY,
    );
    await shoot(page, 'a-withdrawn-settlement');
    const again = await prepareSettlement(page, insurer);
    expect(again).not.toBe(id);
    expect((await settlementOf(again)).netAmount).toBe('120.000');
  });

  test('left 4 — a voucher is cancelled by two people: asked for with a reason, approved by another, and it keeps its number', async ({
    page,
  }) => {
    const insurer = await rated();
    const placed = await aPolicyOf(company, insurer, 'موقع السند', day(-20));
    const made = await invoiced(placed.policyId);
    await paid(made.id, 1, day(0));
    const reference = `M9-IN-${made.id.slice(0, 8)}-1`;
    const paper = await paperOf(reference);

    await signInLive(page, 'finance');
    await open(page, '/trust-account?tab=papers');
    const button = page.locator(`[data-ask-cancel="${paper.number}"]`).first();
    await button.click();
    const ask1 = page.getByTestId('voucher-cancel-panel');
    await ask1.getByTestId('voucher-cancel-submit').click();
    await refused(page, ask1.locator('[name="reason"]'));
    await ask1.getByTestId('voucher-cancel-reason').fill(WHY);
    await shoot(page, 'a-voucher-is-asked-to-be-cancelled');
    await saved(page, 'voucher-cancel-panel', 'voucher-cancel-submit');

    await signInLive(page, 'manager');
    await open(page, '/trust-account?tab=cancellations');
    await page
      .locator(`[data-cancellation="${paper.number}"] [data-decide="APPROVED"]`)
      .first()
      .click();
    await shoot(page, 'a-cancelled-voucher-is-approved');
    await saved(
      page,
      'cancellation-decision-panel',
      'cancellation-decide-submit',
    );
    const now = await paperOf(reference);
    expect(now.number).toBe(paper.number);
    expect(now.cancelledOn).not.toBeNull();
    expect((await invoiceOf(made.id)).instalments[0].outstandingAmount).toBe(
      '1180.000',
    );
    expect(
      total((await movementsOf(insurer.id)).map((m) => m.netAmount)),
      'and its commission goes back',
    ).toBe('0.000');
  });

  test('left 4 and item 9 — a cancelled receipt is owed again on the customer’s own statement, opened from the ledger’s reports', async ({
    page,
  }) => {
    const insurer = await rated();
    const his = await aNewCompany(`شركة الإيصال ${STAMP} للتجارة`);
    const placed = await aPolicyOf(his, insurer, 'موقع الإيصال', day(-20));
    const made = await invoiced(placed.policyId);
    await paid(made.id, 1, day(0));
    const paper = await paperOf(`M9-IN-${made.id.slice(0, 8)}-1`);
    const asked = await send<{ id: string }>(
      'finance',
      `/trust-account/vouchers/${paper.id}/cancellation`,
      { reason: WHY },
    );
    await send(
      'manager',
      `/trust-account/voucher-cancellations/${asked.id}/decision`,
      { decision: 'APPROVED' },
    );
    const { id } = await send<{ id: string }>(
      'finance',
      '/customer-statements',
      { customerId: his.id, from: day(-30), to: day(0) },
    );

    await signInLive(page, 'finance');
    await open(page, '/ledger/reports?tab=insurer');
    await page.getByRole('link', { name: 'كشف حساب عميل' }).click();
    await page.waitForURL(/\/customer-statements$/u);
    await open(page, `/customer-statements/${id}`);
    const sheet = page.getByTestId('statement-sheet');
    await expect(sheet).toContainText('أُلغي هذا الإيصال وعاد مبلغه عليك', {
      timeout: 30_000,
    });
    const line = (label: string) =>
      page
        .locator('[data-statement-summary] tr')
        .filter({ hasText: label })
        .locator('td')
        .first();
    await expect(
      line('إيصالات أُلغيت خلال الفترة وعادت مبالغها عليك'),
    ).toContainText('1,180.000');
    await expect(line('الباقي عليك في آخر الفترة')).toContainText('1,180.000');
    await shoot(page, 'a-cancelled-receipt-on-the-customers-statement');
  });

  test('left 7 — a suspended licence: commission on a policy made before it is still earned and still asked for', async ({
    page,
  }) => {
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await liveAccessToken('manager', LIVE_ORG_SLUG_D)}`,
      },
    });
    try {
      // The demo's fourth office: three policies made before its licence was suspended.
      const { items } = await answered<{
        items: {
          id: string;
          insurerId: string;
          insuranceLine: string;
          insurer?: { id: string };
        }[];
      }>(api, api.get('/invoices/policies-to-invoice?pageSize=50'));
      expect(items.length, 'a policy with no invoice yet').toBeGreaterThan(0);
      // Group medical is a premium the broker does not receive (art. 16/ي/٨): one of the others.
      const policy = items.find((p) => !p.insuranceLine.includes('Medical'))!;
      const full = await answered<{
        insurerId: string;
        insuranceLine: string;
        insurer: { name: string; nameAr: string | null };
      }>(api, api.get(`/policies/${policy.id}`));
      const rate = await api.post('/commission/agreements', {
        data: {
          insurerId: full.insurerId,
          insuranceLine: full.insuranceLine,
          ratePercent: '12.00',
          vatRatePercent: '16.00',
          effectiveFrom: day(-900),
        },
      });
      expect([201, 409, 422]).toContain(rate.status());
      const invoice = await answered<{
        id: string;
        instalments: { id: string; amount: string }[];
      }>(
        api,
        api.post('/invoices', {
          data: {
            policyId: policy.id,
            taxAmount: '160.000',
            feesAmount: '20.000',
            dueDate: day(0),
          },
        }),
      );
      await answered(
        api,
        api.post(`/invoices/${invoice.id}/receipt`, {
          data: {
            instalmentId: invoice.instalments[0].id,
            amount: '1180.000',
            method: 'bank_transfer',
            reference: `M14-D-${STAMP}`,
            receivedAt: day(0),
          },
        }),
      );
      await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_D });
      await open(page, `/commission/insurers/${full.insurerId}`);
      await expect(page.locator('[data-statement-row]').first()).toBeVisible();
      await expect(
        page.locator('[data-fact="left"]').first(),
      ).not.toContainText(/^0\.000$/);
      await shoot(page, 'commission-of-a-suspended-office');
      const id = await prepareSettlement(page, {
        id: full.insurerId,
        nameAr: full.insurer.nameAr ?? full.insurer.name,
      });
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      await api.dispose();
    }
  });

  test('left 7 — a life annuity owes nothing before its ten free-look days end, and says which day that is', async ({
    page,
  }) => {
    const { items } = await read<{
      items: { id: string; policyNumber: string | null }[];
    }>('finance', '/invoices/policies-to-invoice?pageSize=200');
    const annuity = items.find((p) => p.policyNumber === 'ANN-DEMO-0001');
    const policies = await read<{ items: { id: string; insurerId: string }[] }>(
      'placement',
      '/policies?search=ANN-DEMO-0001',
    );
    const [policy] = policies.items;
    expect(policy, 'the annuity of the demo').toBeDefined();
    if (annuity) {
      await send('finance', '/invoices', {
        policyId: annuity.id,
        taxAmount: '0.000',
        feesAmount: '0.000',
        dueDate: day(0),
      });
    }
    // Art. 16/ي/٨: the broker does not receive this premium. The customer pays the insurer, and that is recorded.
    const [invoice] = (
      await read<{
        items: { id: string }[];
      }>('finance', `/invoices?policyId=${policy.id}`)
    ).items;
    for (const part of (await invoiceOf(invoice.id)).instalments) {
      if (Number(part.outstandingAmount) === 0) continue;
      await send('finance', `/unpaid-premiums/${part.id}/direct-payment`, {
        paidOn: day(0),
        reference: 'ANN-DEMO-0001-1',
      });
    }
    const { insurerId } = await read<{ insurerId: string }>(
      'placement',
      `/policies/${policy.id}`,
    );
    await signInLive(page, 'finance');
    await open(page, `/commission/insurers/${insurerId}?series=LIFE`);
    const freeLook = page.locator('[data-free-look]').first();
    await expect(freeLook).toBeVisible();
    const ends = (await freeLook.getAttribute('data-free-look'))!;
    await expect(freeLook).toContainText('10');
    await shoot(page, 'a-life-annuity-in-its-free-look');
    if (ends >= day(0)) {
      const draft = await read<{
        canBeMade: boolean;
        waitingForFreeLook: { policy: { id: string } }[];
      }>(
        'finance',
        `/commission/settlements/draft?series=LIFE&insurerId=${insurerId}&day=${day(0)}`,
      );
      expect(draft.waitingForFreeLook.map((w) => w.policy.id)).toContain(
        policy.id,
      );
    }
  });

  test('left 7 — a period the agreement makes shorter than the law’s is the one that counts, and a longer one does not move the law’s day', async ({
    page,
  }) => {
    const insurer = await rated();
    const placed = await aPolicyOf(company, insurer, 'موقع المدة', day(-90));
    await paid((await invoiced(placed.policyId)).id, 1, day(-70));
    const dueNow = async () =>
      (await movementsOf(insurer.id))[0] as unknown as Due;
    const { due: law } = await dueNow();
    expect(law.dueOn).toBe(law.lawDueOn);

    await signInLive(page, 'manager');
    const agree = async (days: string) => {
      await open(page, `/insurers/${insurer.id}`);
      await page.locator('[data-record-tabs] [data-tab="agreement"]').click();
      await page.locator('[data-agreement-open]').click();
      const panel = page.getByTestId('insurer-agreement-panel');
      await panel.locator('[name="commissionPaymentDays"]').fill(days);
      await panel
        .locator('select[name="commissionSettlementCycle"]')
        .selectOption('MONTHLY');
      await panel.locator('[data-agreement-save]').click();
      await expect(panel).toBeHidden({ timeout: 30_000 });
    };
    await agree('2');
    const { due: shorter } = await dueNow();
    expect(shorter.lawDueOn).toBe(law.lawDueOn);
    expect(shorter.dueOn).toBe(shorter.agreementDueOn);
    expect(shorter.dueOn! < law.dueOn!).toBe(true);
    await signInLive(page, 'finance');
    await open(page, `/commission/insurers/${insurer.id}`);
    await expect(page.locator('[data-statement-row]').first()).toBeVisible();
    await shoot(page, 'a-shorter-agreed-period');

    await signInLive(page, 'manager');
    await agree('90');
    expect((await dueNow()).due.dueOn).toBe(law.lawDueOn);
    await expectNone(
      page.getByTestId('insurer-agreement-panel'),
      page.locator('main'),
    );
  });
});
