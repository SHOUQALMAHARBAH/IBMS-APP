import { expect, test, type Page } from '@playwright/test';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';
import { openDropdown } from '../support/pick';
import { throughTheRail } from '../support/module-16-live';
import { shoot as shootInto } from '../support/module-7-live';

/**
 * CLOSING STAGE, SECOND MESSAGE, ITEM 15 (ledger ط١٧٥) — the provider stops a bank in the lists every
 * office chooses from; an office is no longer offered it; he starts it again and it is offered again.
 * ⛔ No request is intercepted.
 */
const shoot = (page: Page, name: string) =>
  shootInto(page, `reference-lists-${name}`, 'C2');

test.describe('live — the provider stops a row of a list and starts it again', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a stopped bank leaves the office’s list, and comes back', async ({
    page,
    browser,
  }) => {
    await signInProviderLive(page);
    await throughTheRail(page, '/provider-reference-lists');
    await page.getByLabel('القائمة', { exact: true }).selectOption('banks');
    await settleLive(page);
    // The last one in use: the demo's own channels name the first ones.
    const stop = page.getByRole('button', { name: /^أوقف «/ }).last();
    const bank = /«(.+)»/.exec((await stop.getAttribute('aria-label'))!)![1];

    const office = await (await browser.newContext()).newPage();
    await signInLive(office, 'finance');
    const offers = async () => {
      await throughTheRail(office, '/payment-channels');
      await expect(office).toHaveURL(/\/payment-channels/);
      await office.reload();
      await settleLive(office);
      await office.getByTestId('pc-new').click();
      await openDropdown(office.getByTestId('pc-bank'));
      const banks = office.getByRole('option');
      return anchoredCount(
        office.getByRole('option', { name: bank, exact: true }),
        banks.first(),
      );
    };
    expect(await offers()).toBe(1);

    const confirm = page.getByTestId('reference-row-confirm');
    await stop.click();
    await expect(confirm).toContainText('لن يُختار بعد اليوم في أي مكتب');
    await expect(confirm).toContainText(/السجلات التي تحمله الآن|لا سجل يحمله/);
    await shoot(page, 'confirm');
    await confirm.getByRole('button', { name: 'أوقف', exact: true }).click();
    try {
      await expect(page.getByText(/^أوقفه .+ في .+\.$/).first()).toBeVisible();
      await shoot(page, 'stopped');
      expect(await offers()).toBe(0);
    } finally {
      await page
        .getByRole('button', { name: `أعد تشغيل «${bank}»`, exact: true })
        .click();
      await confirm
        .getByRole('button', { name: 'أعد التشغيل', exact: true })
        .click();
    }
    await expect(
      page.getByRole('button', { name: `أوقف «${bank}»`, exact: true }),
    ).toBeVisible();
    expect(await offers()).toBe(1);
    await office.context().close();
  });
});
