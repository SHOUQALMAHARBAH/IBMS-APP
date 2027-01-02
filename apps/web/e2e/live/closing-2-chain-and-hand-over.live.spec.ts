import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
} from '../support/module-7-live';
import { open, refused } from '../support/module-8-live';

/**
 * THE CLOSING STAGE, SECOND PART (owner decision 253) — ط١٢١: the office sets its own chain of approvals · ط١٧٨: an
 * employee's customer in a colleague's hand for an absence, and back. ⛔ No request is intercepted. What an act sets it
 * takes back. (A request that passes two stages is `closing-2-claim-and-customer-money`.)
 */
const STAMP = String(Date.now()).slice(-9);
const CHAIN = 'DataProcessingAgreement_maker_checker_distinct';
const shoot = (page: Page, name: string) => shootInto(page, name, 'C2');

test.describe('live — the chain of approvals, and work handed over', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });
  let company: LiveCompany;
  let handOverId = '';

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    company = await aNewCompany(`شركة الغياب ${STAMP} للتجارة`);
  });

  test('ط١٢١ — the administrator sets one stage by role on the agreements with vendors, and takes it back', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'officeAdmin');
    await throughTheRail(page, '/settings/approval-chains');
    const card = page.locator(`[data-chain="${CHAIN}"]`);
    await expect(
      page.locator(
        '[data-chain="ClaimMoneyAboveDecision_maker_checker_distinct"] ol li',
      ),
    ).toHaveCount(2);
    await shoot(page, 'chains');
    await card.getByTestId(`chain-change-${CHAIN}`).click();
    await page.getByTestId('chain-add').click();
    await page.getByTestId('chain-save').click();
    await refused(page, page.getByTestId('chain-stage-1'));
    await shoot(page, 'chain-form');
    await page.getByTestId('chain-stage-1').selectOption({ index: 1 });
    await page.getByTestId('chain-save').click();
    await expect(card.locator('ol li')).toHaveCount(1);
    await card.getByTestId(`chain-change-${CHAIN}`).click();
    await page.getByTestId('chain-remove-1').click();
    await page.getByTestId('chain-save').click();
    await expect(card.locator('ol')).toHaveCount(0);
  });

  test('ط١٧٨ — an employee hands one customer to a colleague until next week', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/work-hand-overs');
    await page.getByTestId('hand-over-new').click();
    await page.getByTestId('hand-over-save').click();
    await refused(page, page.getByTestId('hand-over-to'));
    const { colleagues } = await read<{
      colleagues: { id: string; name: string }[];
    }>('sales', '/work-hand-overs/options');
    const claims = await read<{ id: string }>('claims', '/auth/me');
    const me = await read<{ id: string }>('manager', '/auth/me');
    expect(colleagues.map((c) => c.id)).toContain(me.id);
    await page.getByTestId('hand-over-to').selectOption(claims.id);
    await page.getByTestId('hand-over-which').selectOption('SOME');
    await fillDay(page, 'hand-over-last-day', officeDay(7));
    await page.getByTestId('hand-over-pick-customers').click();
    await page.keyboard.type(company.legalName);
    await page.getByRole('option', { name: company.legalName }).click();
    await page.keyboard.press('Escape');
    // The claims employee opens no customer's file by his own permissions: said before it is saved.
    const closed = page.getByTestId('hand-over-cannot-open');
    await expect(closed).toContainText('لا تفتح: ');
    await shoot(page, 'hand-over-form');
    await page.getByTestId('hand-over-to').selectOption(me.id);
    await expect(closed).toHaveCount(0);
    await page.getByTestId('hand-over-save').click();
    await expect(page.getByTestId('hand-over-panel')).toHaveCount(0);
    const { given } = await read<{
      given: { id: string; state: string; toName: string }[];
    }>('sales', '/work-hand-overs');
    handOverId = given[0].id;
    await expect(
      page.locator(`[data-hand-over="${handOverId}"]`),
    ).toHaveAttribute('data-state', 'RUNNING');
    await shoot(page, 'hand-over-given');
  });

  test('ط١٧٨ — the colleague finds the customer in his hand and opens it, and when it ends it leaves his hand', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await open(page, '/work-hand-overs');
    await page.getByTestId(`hand-over-records-${handOverId}`).click();
    const work = page.getByTestId(`hand-over-work-${handOverId}`);
    await shoot(page, 'hand-over-received');
    await work.getByRole('link', { name: company.legalName }).click();
    await expect(page).toHaveURL(new RegExp(`/customers/${company.id}`));
    await expect(page.getByText(company.legalName).first()).toBeVisible();
    await send('sales', `/work-hand-overs/${handOverId}/end`, {});
    const { received } = await read<{
      received: { id: string; state: string }[];
    }>('manager', '/work-hand-overs');
    expect(received.find((r) => r.id === handOverId)?.state).toBe('ENDED');
  });
});
