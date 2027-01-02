import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { dateBox } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { comesDown } from '../support/module-14-live';
import { officeDay, throughTheRail } from '../support/module-16-live';
import { read, shoot } from '../support/module-7-live';

/**
 * CLOSING STAGE 1, «الأدوات» — the table of grades, the office's own standards, the report on privacy, and the
 * line every file carries, on the real api: one act per item. ⛔ No request is intercepted.
 */
const PAPER = 'PRIV-SOP-05';

interface PaperNow {
  inForce: { version: number } | null;
  acknowledgedAt: string | null;
}
const paperNow = (actor: 'dpo' | 'sales') =>
  read<PaperNow>(actor, `/office-standards/${PAPER}`);

/** The text of every sheet of a workbook, read from the file's own parts. */
function sheetsOf(path: string): string {
  const file = readFileSync(path);
  let text = '';
  for (let at = 0; file.readUInt32LE(at) === 0x04034b50;) {
    const packed = file.readUInt16LE(at + 8) === 8;
    const size = file.readUInt32LE(at + 18);
    const nameEnd = at + 30 + file.readUInt16LE(at + 26);
    const start = nameEnd + file.readUInt16LE(at + 28);
    const part = file.subarray(start, start + size);
    if (file.toString('utf8', at + 30, nameEnd).includes('worksheets/'))
      text += (packed ? inflateRawSync(part) : part).toString('utf8');
    at = start + size;
  }
  return text;
}

test.describe('live — closing stage 1: the tools', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('1 and 4 — the manager reads the grade of a field, and the file of the table says its own grade', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await throughTheRail(page, '/field-grades');
    await page.getByTestId('field-grades-search').fill('الرقم الوطني');
    const rows = page.locator('[data-pipeline-row]');
    await expect(rows.first()).toContainText('الرقم الوطني');
    await expect(rows.first()).toContainText('✓');
    await shoot(page, 'tools-field-grades', 'closing-1');
    const download = page.waitForEvent('download');
    await page.getByTestId('field-grades-file').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(sheetsOf(await file.path())).toContain(
      '<oddFooter>&amp;Cمستوى التصنيف: داخلي</oddFooter>',
    );
  });

  test('2 — the data-protection officer issues a paper in the office’s name, and it prints', async ({
    page,
  }) => {
    const before = (await paperNow('dpo')).inForce?.version ?? 0;
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/office-standards');
    await page.locator(`[data-pipeline-row="${PAPER}"] a`).first().click();
    await expect(page.getByTestId('standard-text')).toBeVisible();
    await page.getByTestId('standard-issue-open').click();
    const panel = page.getByTestId('standard-issue-panel');
    await expect(panel.getByTestId('standard-approver-0-name')).toBeVisible();
    await dateBox(panel, 'standard-issued-on').fill(officeDay());
    const people = [
      ['رنا العبدالله', 'مسؤولة حماية البيانات'],
      ['سامر الخطيب', 'مدير الامتثال'],
      ['هالة النجار', 'المديرة العامة'],
    ];
    for (const [i, [name, title]] of people.entries()) {
      await panel.getByTestId(`standard-approver-${i}-name`).fill(name);
      await panel.getByTestId(`standard-approver-${i}-title`).fill(title);
    }
    await panel.getByTestId('standards-issue-save').click();
    await expect(panel).toBeHidden();
    expect((await paperNow('dpo')).inForce?.version).toBe(before + 1);
    await shoot(page, 'tools-standard', 'closing-1');
    expect(await comesDown(page, `standard-print-${before + 1}`)).toMatch(
      /\.pdf$/,
    );
  });

  test('2 — the bell sends an employee to what he has not read, and he says once that he read it', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await page.goto('/office-standards?state=to-read');
    await settleLive(page);
    await page.locator(`[data-pipeline-row="${PAPER}"] a`).first().click();
    await page.getByTestId('standard-acknowledge').click();
    await expect(page.getByTestId('standard-acknowledge')).toHaveCount(0);
    expect((await paperNow('sales')).acknowledgedAt).not.toBeNull();
  });

  test('3 — the report on privacy shows every figure with its target, is issued, and prints', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/privacy-report');
    const now = await read<{ current: object | null }>(
      'dpo',
      '/privacy-report',
    );
    // One report a day: a second run on the same day opens the one it left.
    if (now.current) {
      await expect(
        page.locator('[data-pipeline="privacy-figures"]'),
      ).toBeVisible();
      await shoot(page, 'tools-privacy-report', 'closing-1');
      await page.getByTestId('privacy-report-issue-open').click();
      await page
        .getByTestId('privacy-report-note')
        .fill('أرقام الأشهر الماضية كما هي.');
      await page.getByTestId('privacy-report-issue-save').click();
    } else {
      await page.getByRole('tab', { name: 'التقارير الصادرة' }).click();
      await page.locator('[data-privacy-report] a').first().click();
    }
    await page.waitForURL(/\/privacy-report\/[^/]+$/);
    await expect(
      page.locator('[data-pipeline="privacy-figures"]'),
    ).toBeVisible();
    await shoot(page, 'tools-privacy-report-issued', 'closing-1');
    expect(await comesDown(page, 'privacy-report-print')).toMatch(/\.pdf$/);
  });

  test('5 — a press on the menu while a group above it slides open is not lost', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    const group = (name: string) =>
      page.locator(`[data-nav-group-toggle="${name}"]`);
    const upper = group('navGroupClients');
    const lower = group('navGroupNewBusiness');
    for (const [toggle, open] of [
      [upper, 'false'],
      [lower, 'true'],
    ] as const)
      if ((await toggle.getAttribute('aria-expanded')) !== open)
        await toggle.click();
    await page.waitForTimeout(600);
    const row = page.locator('[data-app-rail] a[href="/prospects"]');
    await expect(row).toBeVisible();
    // The rows slide under the hand: what opens is the row it was on when it went down.
    await page.evaluate(() =>
      document.addEventListener(
        'pointerdown',
        (e) => {
          const under = (e.target as Element).closest('a');
          if (under) document.body.dataset.pressedRow = under.pathname;
        },
        true,
      ),
    );
    await upper.click();
    await row.click({ force: true, delay: 100 });
    const pressed = await page.evaluate(
      () => document.body.dataset.pressedRow ?? '',
    );
    expect(pressed, 'the press was on a row').toMatch(/^\/\w/);
    await expect(page).toHaveURL((url) => url.pathname === pressed);
  });
});
