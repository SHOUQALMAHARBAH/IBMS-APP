import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { apiFor } from '../support/broker-relations-live';
import {
  aMotorPolicy,
  openTab,
  reportThroughTheScreen,
} from '../support/claims-live';
import { LIVE_COMPANY_ONE, liveStackReason, signInLive } from '../support/live';
import { shoot as shootInto } from '../support/module-7-live';
import { open } from '../support/module-8-live';
import { aRequestAt } from '../support/module-19-live';

/**
 * THE CLOSING STAGE, SECOND MESSAGE, ITEM 3 (ط٢٠٢) — what leaves by hand for a company leaves locked,
 * and what opens it is shown once. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `package-${name}`, 'C2');

/** A zip whose every entry is locked with AES, and holds none of `words` in the open. */
async function isLocked(download: Download, words: string[]): Promise<void> {
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const bytes = await readFile(await download.path());
  let entries = 0;
  for (
    let at = bytes.indexOf('PK\x01\x02', 0, 'latin1');
    at >= 0;
    at = bytes.indexOf('PK\x01\x02', at + 4, 'latin1')
  ) {
    entries += 1;
    expect(bytes.readUInt16LE(at + 8) & 1, 'the entry is not locked').toBe(1);
    expect(bytes.readUInt16LE(at + 10), 'not the AES method').toBe(99);
  }
  expect(entries).toBeGreaterThan(0);
  for (const word of words) {
    expect(bytes.includes(Buffer.from(word)), `«${word}» is readable`).toBe(
      false,
    );
  }
}

test.describe('live — a package that leaves by hand is locked', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the package of a request for quotes: a locked file, its word once, and another word the next time', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const name = `شركة الملف المقفل ${STAMP}`;
    const j = await aRequestAt(LIVE_COMPANY_ONE, name);
    await signInLive(page, 'placement');
    await open(page, `/rfqs/${j.rfqId}`);
    await openTab(page, 'insurers');
    const panel = page.getByTestId('rfq-send-readiness');
    // One of the two companies that are not on the portal; the customer agreed to neither yet.
    const card = panel
      .locator('[data-testid^="rfq-readiness-"][data-consent="missing"]')
      .first();
    const id = (await card.getAttribute('data-testid'))!.replace(
      'rfq-readiness-',
      '',
    );
    await panel.getByTestId(`rfq-consent-box-${id}`).check();
    await panel
      .getByTestId(`rfq-consent-channel-${id}`)
      .selectOption('IN_PERSON');
    await panel.getByTestId(`rfq-consent-record-${id}`).click();
    await expect(panel.getByTestId(`rfq-consent-granted-${id}`)).toBeVisible();

    const words: string[] = [];
    for (const turn of ['first', 'second']) {
      const download = page.waitForEvent('download');
      await panel.getByTestId(`rfq-package-${id}`).click();
      await isLocked(await download, [name]);
      const window = page.getByTestId('package-password');
      await expect(window).toContainText('بطريقة أخرى');
      const word = window.getByTestId('package-password-value');
      await expect(word).toHaveText(/^([a-z2-9]{4}-){4}[a-z2-9]{4}$/);
      words.push((await word.textContent())!);
      if (turn === 'first') await shoot(page, 'request');
      await window.getByTestId('package-password-close').click();
      await expect(window).toBeHidden();
      expect(await page.content()).not.toContain(words.at(-1)!);
    }
    expect(words[0]).not.toBe(words[1]);
  });

  test('the papers of a claim leave for the company in one locked file, chosen one by one', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'claims');
    const claimId = await reportThroughTheScreen(
      page,
      await aMotorPolicy(),
      5,
      `ضرر ${STAMP}`,
    );
    const api = await apiFor('claims');
    try {
      for (const title of [`تقرير المرور ${STAMP}`, `صور الضرر ${STAMP}`]) {
        const res = await api.post(`/claims/${claimId}/papers`, {
          multipart: {
            title,
            file: {
              name: 'paper.pdf',
              mimeType: 'application/pdf',
              buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
            },
          },
        });
        expect(res.ok(), await res.text()).toBe(true);
      }
    } finally {
      await api.dispose();
    }
    await open(page, `/claims/${claimId}`);
    await openTab(page, 'papers');
    await page.getByTestId('claim-company-package').click();
    const panel = page.getByTestId('claim-company-package-panel');
    const boxes = panel.locator('[data-claim-package-paper]');
    await expect(boxes).toHaveCount(2);
    await expect(boxes.first()).toBeChecked();
    await shoot(page, 'claim-papers');
    // None chosen is refused under the panel's own head; one is enough.
    await boxes.nth(0).uncheck();
    await boxes.nth(1).uncheck();
    await panel.getByTestId('claim-company-package-go').click();
    await expect(panel.getByRole('alert')).toContainText('اختر ورقة');
    await boxes.nth(1).check();
    const download = page.waitForEvent('download');
    await panel.getByTestId('claim-company-package-go').click();
    await isLocked(await download, [STAMP, '%PDF']);
    await expect(page.getByTestId('package-password-value')).toHaveText(
      /^([a-z2-9]{4}-){4}[a-z2-9]{4}$/,
    );
    await shoot(page, 'claim-word');
    await page.getByTestId('package-password-close').click();
  });
});
