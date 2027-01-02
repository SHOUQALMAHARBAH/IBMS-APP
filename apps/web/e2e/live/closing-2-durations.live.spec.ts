import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { read, shoot as shootInto } from '../support/module-7-live';

/**
 * CLOSING STAGE, SECOND MESSAGE, ITEM 17 (owner decision 137, rules 5 and أ) — the office changes one of its
 * durations on the durations screen, and what it was stays under it with its last day and who changed it.
 * ⛔ No request is intercepted.
 */
const shoot = (page: Page, name: string) =>
  shootInto(page, `durations-${name}`, 'C2');

interface Duration {
  id: string;
  processType: string;
  status: string;
  durationValue: number;
  chain: { durationValue: number; endedByName: string | null }[];
}

test.describe('live — a changed duration is a link in a chain', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(240_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the old figure stays under the new one, with its last day and the name of whoever changed it', async ({
    page,
  }) => {
    const row = async () =>
      (await read<Duration[]>('manager', '/sla/policies')).find(
        (r) => r.processType === 'cheque_due_alert' && r.status === 'ACTIVE',
      )!;
    const before = await row();
    await signInLive(page, 'manager');
    await throughTheRail(page, '/sla-policies');

    const box = page.locator(`[data-sla-duration="${before.id}"]`);
    const line = page.getByRole('row').filter({ has: box });
    const save = line.getByRole('button', { name: 'حفظ', exact: true });
    const chain = page.locator(`[data-sla-chain="${before.id}"]`);

    for (const value of [before.durationValue + 1, before.durationValue]) {
      const was = (await row()).durationValue;
      await box.fill(String(value));
      await save.click();
      await expect.poll(async () => (await row()).durationValue).toBe(value);
      await expect(save).toBeDisabled();
      const newest = chain.getByRole('listitem').first();
      await expect(newest).toContainText('كانت');
      await expect(newest).toContainText('غيّرها');
      const kept = (await row()).chain[0];
      expect(kept.durationValue).toBe(was);
      await expect(newest).toContainText(kept.endedByName!);
    }
    await shoot(page, 'chain');

    await page.reload();
    await settleLive(page);
    await expect(chain).toContainText('كانت');
    expect((await row()).id).toBe(before.id);
  });
});
