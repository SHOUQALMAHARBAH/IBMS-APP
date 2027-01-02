import { expect, test, type Page } from '@playwright/test';
import { day } from '../support/claims-live';
import { liveStackReason, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';

/**
 * CLOSING STAGE, SECOND MESSAGE, ITEM 18 (owner decision 200/5) — the office declares a holiday, and every
 * deadline that begins after it and runs through it says «المهلة امتدّت بعطلة أعلنها المكتب» beside its day.
 * ⛔ No request is intercepted. The holiday is ended when the act is over, as the screen ends one.
 */
const SENTENCE = 'المهلة امتدّت بعطلة أعلنها المكتب';
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `holiday-${name}`, 'C2');

test.describe('live — a deadline moved by the office’s own holiday says so', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the sentence stands beside the deadline that moved, and not beside the one from before the holiday', async ({
    page,
  }) => {
    const customer = await aNewCompany(`شركة المهلة ${STAMP} للتجارة`);
    const ask = () =>
      send<{ id: string }>('manager', '/service-requests', {
        customerId: customer.id,
        requestType: 'certificate',
        detail: 'شهادة تأمين للمالك (تجريبي)',
      });
    const before = await ask();
    const declared = await send<{ id: string }>(
      'manager',
      '/calendar/holidays',
      {
        startsOn: day(1),
        endsOn: day(4),
        nameAr: `عطلة المكتب ${STAMP}`,
      },
    );
    try {
      const after = await ask();
      const marked = async (id: string) =>
        (
          await read<{ sla: { extendedByOfficeHoliday: boolean } }>(
            'manager',
            `/service-requests/${id}`,
          )
        ).sla.extendedByOfficeHoliday;
      expect([await marked(before.id), await marked(after.id)]).toEqual([
        false,
        true,
      ]);

      await signInLive(page, 'manager');
      await throughTheRail(page, '/service-requests');
      const rows = page
        .locator('main')
        .getByRole('row')
        .filter({ hasText: customer.legalName });
      await expect(rows).toHaveCount(2);
      await expect(rows.filter({ hasText: SENTENCE })).toHaveCount(1);
      await shoot(page, 'service-requests');
    } finally {
      await send('manager', `/calendar/holidays/${declared.id}/end`, {
        reason: 'انتهى الغرض من العطلة التجريبية',
      });
    }
  });
});
