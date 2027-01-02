import { expect, test, type Page } from '@playwright/test';
import { day } from '../support/claims-live';
import { liveStackReason, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  send,
  shoot as shootInto,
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
  trustAccount,
  type MoneyInvoice,
} from '../support/module-8-live';

/**
 * THE CLOSING STAGE, SECOND PART (owner decision 253) — ط٢٣٥: claim money above the insurer's decision stops for a
 * second person · ط٢١٦: the customer's money by insurance, from his file and from finance's own list. ⛔ No request is
 * intercepted. Serial: each act goes on from the last.
 */
const STAMP = String(Date.now()).slice(-9);
const WHY = 'كتبت الشركة أنها أضافت بدل تأخير عن الشهرين';
const shoot = (page: Page, name: string) =>
  shootInto(page, `money-${name}`, 'C2');

let company: LiveCompany;
let policy: PlacedPolicy;
let claimId = '';
let trust = 0;

async function myClaim(page: Page, state: string) {
  await open(page, `/refunds?tab=claims&state=${state}`);
  await page.getByTestId('claim-money-search-box').fill(company.legalName);
  await page.getByTestId('claim-money-search-submit').click();
  const row = page.locator(`[data-claim-money="${claimId}"]`);
  await expect(row).toBeVisible();
  return row;
}

test.describe('live — the money of a claim, and the money of a customer', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    company = await aNewCompany(`شركة حساب العميل ${STAMP} للتجارة`);
    policy = await aPolicyInForce(company, 'المستودع الأول', '1000.000');
    const issued = await send<MoneyInvoice>('finance', '/invoices', {
      policyId: policy.policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(20),
    });
    const invoice = await invoiceOf(issued.id);
    await send('finance', `/invoices/${invoice.id}/receipt`, {
      instalmentId: invoice.instalments[0].id,
      amount: '400.000',
      method: 'bank_transfer',
      reference: `C2-IN-${STAMP}`,
    });
    const claim = await send<{ id: string }>('claims', '/claims', {
      policyId: policy.policyId,
      lossDate: day(-5),
      causeOfLoss: 'ضرر ماء في المستودع (تجريبي)',
      lossLocation: 'عمّان',
      estimatedLoss: '750.000',
    });
    claimId = claim.id;
    const at = `/claims/${claimId}`;
    await send('claims', `${at}/sent`, {
      sentOn: day(-4),
      insurerClaimReference: `C2-${STAMP}`,
      mandateReason: 'وقّع العميل التفويض ورقياً (تجريبي)',
    });
    await send('claims', `${at}/papers-complete`, { completeOn: day(-3) });
    await send('claims', `${at}/company-decisions`, {
      decision: 'APPROVED',
      decidedOn: day(-1),
      approvedAmount: '700.000',
      moneyThroughOffice: true,
    });
    trust = fils((await trustAccount()).trustBalance);
  });

  test('ط٢٣٥ — finance writes 900 for a claim decided at 700: nothing is recorded, and it says whom it waits for', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    const row = await myClaim(page, 'expected');
    await row.locator(`[data-claim-money-receive="${claimId}"]`).click();
    const panel = page.getByTestId('claim-money-panel');
    await panel.getByTestId('claim-money-amount').fill('900.000');
    await expect(panel.locator('[data-claim-above]')).toHaveAttribute(
      'data-claim-above',
      '200.000',
    );
    await panel
      .getByTestId('claim-money-means-reference')
      .fill(`C2-CLAIM-${STAMP}`);
    const mandate = panel.locator('[name="mandateReason"]');
    if (await mandate.isVisible())
      await mandate.fill('وقّع تفويض القبض ورقياً وسيُرفَع (تجريبي)');
    await shoot(page, 'above-asked');
    await saved(page, 'claim-money-panel', 'claim-money-submit');
    const waits = row.locator('[data-claim-above-request="WAITING"]');
    await expect(waits).toBeVisible();
    await expect(row.locator('[data-claim-above-approve]')).toHaveCount(0);
    expect(fils((await trustAccount()).trustBalance)).toBe(trust);
  });

  test('ط١٢١ — the office’s chain has two managers: the second is told whose stage it is, and the first approves his own', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'managerApprover');
    await throughTheRail(page, '/approvals');
    await page.getByRole('tab', { name: /كل الطلبات المنتظرة/ }).click();
    const more = page.getByTestId('approvals-show-all');
    if (await more.isVisible()) await more.click();
    const { items } = await read<{
      items: { entityId: string; askedAt: string }[];
    }>('managerApprover', '/approvals');
    const mine = [...items]
      .sort((a, b) => a.askedAt.localeCompare(b.askedAt))
      .at(-1);
    const card = page.locator(`[data-approval="${mine?.entityId}"]`);
    await expect(card.locator('[data-stage-state="WAITING"]')).toHaveAttribute(
      'data-stage',
      '1',
    );
    await shoot(page, 'chain-first-stage');
    await card.getByTestId(`approval-approve-${mine?.entityId}`).click();
    await expect(card.locator('[data-stage-state="WAITING"]')).toHaveAttribute(
      'data-stage',
      '2',
    );
    // Whoever approved one stage approves no other.
    await expect(
      card.locator('[data-testid^="approval-approve-"]'),
    ).toHaveCount(0);
    await shoot(page, 'chain-second-stage');
  });

  test('ط٢٣٥ — the manager finds it on the home page’s bell list, sees both figures, and approves only with a reason', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    const row = await myClaim(page, 'above');
    await row.locator('[data-claim-above-approve]').click();
    const panel = page.getByTestId('claim-money-panel');
    await expect(panel).toContainText('700.000');
    await expect(panel).toContainText('900.000');
    await panel.getByTestId('claim-above-submit').click();
    await refused(page, panel.getByTestId('claim-above-reason'));
    await panel.getByTestId('claim-above-reason').fill(WHY);
    await shoot(page, 'above-approve');
    await saved(page, 'claim-money-panel', 'claim-above-submit');
    expect(fils((await trustAccount()).trustBalance) - trust).toBe(900_000);
    const recorded = await myClaim(page, 'held');
    await expect(
      recorded.locator('[data-claim-above-request="APPROVED"]'),
    ).toContainText(WHY);
    await shoot(page, 'above-recorded');
  });

  test('ط٢١٦ — finance opens a customer from its own list and sees asked, paid, left and late by insurance', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/client-accounting');
    await page.getByRole('button', { name: company.legalName }).click();
    const panel = page.getByTestId('customer-money-panel');
    const mine = panel.locator(`[data-money-of="${policy.policyId}"]`);
    await expect(mine).toContainText('1,180.000');
    await expect(mine).toContainText('400.000');
    await expect(mine).toContainText('780.000');
    await expect(mine.locator('[data-money-claims]')).toContainText('700.000');
    await shoot(page, 'by-insurance-panel');
  });

  test('ط٢١٦ — and it is in his file, with the same figures the api gives, and one press from his statement', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await open(page, `/customers/${company.id}?pane=money`);
    const all = page.locator('[data-money-of="all"]');
    await expect(all).toContainText('780.000');
    await shoot(page, 'by-insurance-file');
    const { total } = await read<{ total: { money: { left: string }[] } }>(
      'sales',
      `/customer-money/${company.id}`,
    );
    expect(total.money[0].left).toBe('780.000');
    await all.getByRole('link', { name: 'جهّز كشف حساب' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/customer-statements\\?customer=${company.id}`),
    );
  });
});
