import { expect, test } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import { ask, read, shoot } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1, procedures 7 and 8 — the owner of a category, and the certificate, on the real api. ⛔ No
 * request is intercepted.
 *
 * ⚠️ NO CERTIFICATE IS ISSUED HERE, and that is the product and not a gap: it comes only after the erasure, and the
 * seven days before an erasure are counted by the database. The whole of it, with its second signer and with an
 * outside party, is proved on a real database by `apps/api/test/closing-1-retention.e2e-spec.ts`.
 */
interface Row {
  id: string;
  recordCategory: string;
  retentionPeriodMonths: number | null;
  ownerDepartment: { id: string } | null;
}

test.describe('live — closing stage 1: retention and destruction', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 3 — the office’s table holds the three categories the standard leaves blank, and one is given its owner', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const rows = await read<Row[]>('compliance', '/retention-schedule');
    for (const category of [
      'SettledClaimFile',
      'ConsentRecord',
      'EmployeeFile',
    ])
      expect(rows.map((row) => row.recordCategory)).toContain(category);

    await signInLive(page, 'compliance');
    await throughTheRail(page, '/retention-disposal');
    const cell = page.locator('[data-category-owner="SettledClaimFile"]');
    await cell.getByRole('button').click();
    const choice = page.getByTestId('owner-department');
    const now = await choice.inputValue();
    const others = choice.locator(
      `option:not([value=""]):not([value="${now}"])`,
    );
    await choice.selectOption(
      (await others.first().getAttribute('value')) ?? now,
    );
    await page.getByTestId('category-owner-save').click();
    await expect(choice).toBeHidden();
    await expect(cell).not.toContainText('لم يُحدَّد');
    await shoot(page, 'retention-owners', 'closing-1');
  });

  test('item 3 — no certificate before the destruction', async () => {
    const waiting = (
      await read<{ id: string; status: string }[]>('dpo', '/disposal-batches')
    ).find(({ status }) => status !== 'EXECUTED' && status !== 'CLOSED');
    expect(
      waiting,
      'a batch of the demo that is not carried out',
    ).toBeDefined();
    expect(
      await ask('dpo', `/disposal-batches/${waiting!.id}/certificate`, {
        answers: [],
      }),
    ).toEqual({ status: 422, code: 'CERTIFICATE_NEEDS_EXECUTED_DISPOSAL' });
  });
});
