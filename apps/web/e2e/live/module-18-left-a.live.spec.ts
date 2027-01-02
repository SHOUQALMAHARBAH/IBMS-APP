import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectAbsentWithin,
  expectNone,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import { apiFor, getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { read, send } from '../support/module-7-live';
import { officeDay, throughTheRail } from '../support/module-16-live';

/**
 * MODULE 18, LEFT FROM MODULE 11 (OWNER DECISION 242) — on the real api, and nothing here intercepts a
 * request: a lead who never became a customer is offered for erasure (242/1), and the office's own
 * copy says that its file was deleted when its period ended (242/3). The third thing left, «حدِّث
 * القائمة الآن» with a former customer the act makes itself, is the act «items 2 and 4» of
 * `module-11-record-life.live.spec.ts`.
 *
 * ⚠️ NO LEAD IS ERASED HERE, and that is the product and not a gap: the seven days after the second
 * approval are counted by the database and no office may shorten them. The erasure itself, with the
 * same two people and the same seven days, is proved on a real database by
 * `apps/api/test/module-18-left-a.e2e-spec.ts`.
 *
 * Pictures go to `docs/screens/module-18/` only when `MODULE_18_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-18');
/** Nine digits: it reaches a list and a free text, where a base-36 stamp can spell a Latin word. */
const NINE = String(Date.now()).slice(-9);
/** `DUE_PAGE` of `DisposalPanel.tsx`: how many rows a list of those who are due shows at once. */
const ROWS_A_PAGE = 25;
const LEAD_NOT_OFFERED =
  'أحد العملاء المحتملين المختارين لا يُعرَض للمحو اليوم. حدّث القائمة واختر منها.';

interface DueLead {
  leadId: string;
  fullName: string;
  lastContactOn: string;
}
interface Duration {
  id: string;
  processType: string;
  durationValue: number;
  status: string;
}
interface Batch {
  id: string;
  items: {
    id: string;
    kind: 'CUSTOMER' | 'LEAD';
    leadId: string | null;
    state: string;
  }[];
}
interface OfficeCopies {
  exports: {
    id: string;
    fileDeletedOn: string | null;
    parts: { id: string }[];
  }[];
}

async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        // One that never ends is a mark that pulses, not a panel on its way in.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .every((a) => a.playState !== 'running'),
    );
    if (process.env.MODULE_18_PICTURES === '1') {
      await page.screenshot({
        path: path.join(OUT, `left-a-${name}-${String(width)}.jpg`),
        type: 'jpeg',
        quality: 60,
      });
    }
  }
}

const offered = async (): Promise<DueLead[]> =>
  read<DueLead[]>('manager', '/disposal-batches/due-leads');

async function openBatches(page: Page): Promise<Locator> {
  await openTab(page, 'batches');
  const section = page.getByTestId('due-leads-section');
  await expect(section).toBeVisible({ timeout: 30_000 });
  return section;
}

/**
 * The lead's own row. The list is in the order of the last contact, oldest first, and a lead made now
 * is at its end: the pages are turned to where the api's own list puts him.
 */
async function turnTo(section: Locator, leadId: string): Promise<Locator> {
  const at = (await offered()).findIndex((l) => l.leadId === leadId);
  expect(at, 'the lead is not among those offered').toBeGreaterThanOrEqual(0);
  const row = section.locator(`[data-due-lead="${leadId}"]`);
  for (let turned = 0; turned < Math.floor(at / ROWS_A_PAGE); turned += 1) {
    await section.getByRole('button', { name: 'التالي', exact: true }).click();
  }
  await expect(row).toBeVisible();
  return row;
}

test.describe('live — module 18, left from module 11: a lead offered for erasure, and the office’s own copy at the end of its period', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a lead who never became a customer is offered only once the office’s own period has passed, is named in a request that says he is a lead, is refused in words when he is no longer offered, and is taken out again with a reason', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    /*
     * HOW A LEAD MADE NOW COMES DUE, THROUGH THE PRODUCT ALONE. The office's own durations row
     * «lead_erasure_offer» is a year and has no floor: the durations screen takes zero in its box, and
     * the same route that screen saves through is asked here. It is put back in the `finally`.
     * ⚠️ OWNER DECISION 137 rule أ — a lead goes by the period of the day his last contact was: one made
     * before the change keeps the year, so the two of this act are made after it, and a contact made
     * after the year is back takes a lead off the list.
     */
    const period = (await read<Duration[]>('manager', '/sla/policies')).find(
      (r) => r.processType === 'lead_erasure_offer' && r.status === 'ACTIVE',
    );
    expect(
      period,
      'the office has no row in force for the lead-erasure period',
    ).toBeDefined();
    const setPeriod = (durationValue: number) =>
      send(
        'manager',
        `/sla/policies/${period!.id}`,
        { durationValue },
        'patch',
      );

    // Digits that touch a letter: a name is not read as a date and is drawn as it was typed.
    const lead = async (given: string, mark: 'a' | 'b' | 'c', phone: string) => {
      const fullName = `${given} المحتمل${NINE}`;
      const { id } = await send<{ id: string }>('sales', '/leads', {
        fullName,
        source: 'referral',
        contactPhone: phone,
        contactEmail: `lead.${mark}.${NINE}@example.test`,
        marketingConsentGranted: false,
      });
      return { id, fullName };
    };
    const before = await lead('رامي', 'c', `+96277${NINE.slice(2)}`);
    const offeredIds = async () => (await offered()).map((l) => l.leadId);

    // The other side of the boundary: with the office's period as it stands, he is not offered.
    expect(
      period!.durationValue,
      'a run that was stopped left the office’s lead-erasure period at zero: put it back on the durations screen (a year unless the office chose otherwise)',
    ).toBeGreaterThan(0);
    expect(await offeredIds()).not.toContain(before.id);
    /** A contact: his stage moves, so his silence begins again. */
    const contacted = (id: string) =>
      send('sales', `/leads/${id}/transition`, { toStatus: 'CONTACTED' });

    try {
      await setPeriod(0);
      const named = await lead('سامي', 'a', `+96279${NINE.slice(2)}`);
      const refused = await lead('هدى', 'b', `+96278${NINE.slice(2)}`);
      await expect
        .poll(offeredIds, {
          timeout: 30_000,
          message:
            'a lead made now is not offered with the office’s period at zero — an order of a court that names nobody stops every erasure of the office',
        })
        .toEqual(expect.arrayContaining([named.id, refused.id]));
      // His silence began while the period was a year.
      expect(await offeredIds()).not.toContain(before.id);

      await signInLive(page, 'manager');
      await throughTheRail(page, '/retention-disposal');
      let section = await openBatches(page);
      const row = await turnTo(section, named.id);
      await expect(row).toContainText(named.fullName);
      await atBothWidths(page, 'leads-due');
      await row.getByRole('checkbox').check();
      await page.getByTestId('nominate-leads-for-erasure-trigger').click();
      await page
        .getByTestId('nominate-leads-for-erasure')
        .getByRole('button', { name: 'رشّح', exact: true })
        .click();

      // The request says of its line that it names a lead, and its title counts leads apart.
      const line = page.locator(
        `[data-disposal-lead="${named.id}"][data-state="OPEN"]`,
      );
      await expect(line).toBeVisible({ timeout: 30_000 });
      await expect(line).toHaveAttribute('data-kind', 'LEAD');
      await expect(line).toContainText(`عميل محتمل · ${named.fullName}`);
      const card = page.locator('[data-disposal-batch]').filter({ has: line });
      await expect(card).toContainText('العملاء المحتملون');
      await atBothWidths(page, 'lead-in-a-request');

      // Read again from the api: he is still named, and he is offered to nobody a second time.
      await page.reload();
      await settleLive(page);
      section = await openBatches(page);
      await expect(line).toContainText(`عميل محتمل · ${named.fullName}`);
      expect(await offeredIds()).not.toContain(named.id);

      // The second lead is chosen while he is offered; a colleague reaches him before the press.
      const late = await turnTo(section, refused.id);
      await late.getByRole('checkbox').check();
      await setPeriod(period!.durationValue);
      await contacted(refused.id);
      await page.getByTestId('nominate-leads-for-erasure-trigger').click();
      await page
        .getByTestId('nominate-leads-for-erasure')
        .getByRole('button', { name: 'رشّح', exact: true })
        .click();
      await expect(section).toContainText(LEAD_NOT_OFFERED);
      await atBothWidths(page, 'lead-not-offered');
      // Nothing was written for him: no request names him, and the list read again does not hold him.
      const batches = await read<Batch[]>('manager', '/disposal-batches');
      expect(
        batches.flatMap((b) => b.items).filter((i) => i.leadId === refused.id),
      ).toEqual([]);
      await page.reload();
      await settleLive(page);
      await openTab(page, 'batches');
      await expect(line).toBeVisible({ timeout: 30_000 });
      // The list of leads is drawn — its rows or its empty sentence — before he is looked for in it.
      await expect(
        page
          .getByTestId('due-leads-section')
          .or(page.getByTestId('due-leads-none')),
      ).toBeVisible({ timeout: 30_000 });
      await expectNone(
        page.locator(`[data-due-lead="${refused.id}"]`),
        page.locator('main'),
      );
      expect(await offeredIds()).not.toContain(refused.id);

      // Whoever named him takes him out again, and says why; his record stays as it is.
      const item = batches
        .flatMap((b) => b.items)
        .find((i) => i.leadId === named.id && i.state === 'OPEN');
      expect(item, 'the line that names the lead').toBeDefined();
      await page.getByTestId(`cancel-erasure-lead-${item!.id}`).click();
      const cancel = page.getByTestId('cancel-erasure-panel');
      await expect(cancel).toContainText('إخراج عميل محتمل من طلب المحو');
      await atBothWidths(page, 'lead-taken-out');
      await cancel
        .getByTestId('cancel-erasure-reason')
        .fill(`طلب أن تبقى بياناته عندنا ${NINE}`);
      await cancel.getByTestId('cancel-erasure-submit').click();
      const out = page
        .locator(`[data-disposal-lead="${named.id}"][data-state="CANCELLED"]`)
        .filter({ hasText: NINE });
      await expect(out).toBeVisible({ timeout: 30_000 });
      await page.reload();
      await settleLive(page);
      await openTab(page, 'batches');
      await expect(out).toBeVisible({ timeout: 30_000 });
      // He was not erased and is a lead as he was.
      const { status } = await getJson('sales', `/leads/${named.id}`);
      expect(status, 'GET /leads/:id for the lead taken out').toBe(200);
      await contacted(named.id);
    } finally {
      const now = (await read<Duration[]>('manager', '/sla/policies')).find(
        (r) => r.id === period!.id,
      );
      if (now && now.durationValue !== period!.durationValue) {
        await setPeriod(period!.durationValue);
      }
    }
  });

  test('a copy of the office’s data whose period ended says that its file was deleted and on which day, keeps its line, and offers nothing to download', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    /*
     * ⚠️ THE FILE IS DELETED BY THE NIGHTLY JOB AND BY NOTHING ELSE: no route runs that sweep, a copy
     * lives one day at the least, and its last day cannot be moved. So this act cannot make its own
     * copy and wait: it reads a copy the office already holds whose file the night deleted, and says
     * so when there is none — on a database built today there cannot be one.
     */
    const copies = await read<OfficeCopies>('manager', '/office-data-exports');
    const deleted = copies.exports.find((c) => c.fileDeletedOn !== null);
    test.skip(
      deleted === undefined,
      `no copy of this office has passed its last day yet (asked on ${officeDay()}): a copy is deleted the night after its last day, and no route runs that night's work`,
    );

    await signInLive(page, 'manager');
    await throughTheRail(page, '/settings/office-copy');
    const card = page.locator(`[data-office-copy="${deleted!.id}"]`);
    const says = async () => {
      await expect(card).toHaveAttribute('data-copy-state', 'DELETED', {
        timeout: 30_000,
      });
      await expect(card).toContainText('حُذف ملفها');
      await expect(card.getByTestId('office-copy-file-deleted')).toContainText(
        'أُخذت هذه النسخة، وحُذف ملفها في',
      );
      await expect(card.getByTestId('office-copy-file-deleted')).toContainText(
        'لانتهاء مدّتها',
      );
      // The line stays and no part of it is offered.
      await expectAbsentWithin(card, (s) => s.locator('[data-copy-part]'));
    };
    await says();
    await atBothWidths(page, 'office-copy-file-deleted');
    await page.reload();
    await settleLive(page);
    await says();

    // Asked of the route itself, a part of it answers with the refusal of this case and no other.
    const [part] = deleted!.parts;
    if (part) {
      const api = await apiFor('manager');
      try {
        const res = await api.get(
          `/office-data-exports/${deleted!.id}/parts/${part.id}`,
        );
        expect(res.status(), 'a part of a deleted copy').toBe(422);
        const body = (await res.json()) as { code?: string };
        expect(body.code).toBe('OFFICE_EXPORT_FILE_DELETED_AT_END_OF_PERIOD');
      } finally {
        await api.dispose();
      }
    }
  });
});
