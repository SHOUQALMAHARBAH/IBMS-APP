import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { A_PDF } from '../support/broker-relations-live';
import {
  liveStackReason,
  settleLive,
  signInLive,
  type LiveActor,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { ask, read, shoot as shootInto } from '../support/module-7-live';
import { open, saved } from '../support/module-8-live';

/**
 * CLOSING STAGE 1 — «نماذج المكتب» on the real api, as the office manager from the menu: a badly formatted paper
 * brought in, checked line by line, switched on, offered beside the original, and the original brought back.
 * ⛔ No request is intercepted. Serial: each act goes on from what the one before it left.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const NAME = `طلب تأمين معدات ${STAMP}`;
const SCAN = `نموذج ممسوح ${STAMP}`;
const LINE = 'تأمين السفر';
const invented = (name: string) =>
  join(__dirname, `../../../api/test/fixtures/invented-forms/${name}.docx`);
const shoot = (page: Page, name: string) =>
  shootInto(page, `office-forms-${name}`, 'CLOSING_1');

interface Choice {
  nameAr: string;
  kinds: { kind: string; forms: { name: string; paperOnly: boolean }[] }[];
}
/** What the sales employee is offered for a new travel policy. */
const offered = async (): Promise<string[]> =>
  (await read<Choice[]>('sales', '/application-forms/choices'))
    .find((line) => line.nameAr === LINE)!
    .kinds.find((k) => k.kind === 'NEW')!
    .forms.map((f) => f.name);

async function forms(page: Page, actor: LiveActor = 'manager') {
  await signInLive(page, actor);
  await throughTheRail(page, '/settings/forms');
  await expect(page.locator('[data-form]').first()).toBeVisible();
}
const formRow = (page: Page, name: string) =>
  page.locator('[data-form]').filter({ hasText: name });
const line = (page: Page, key: string) => page.locator(`[data-line="${key}"]`);

async function fillNew(page: Page, name: string): Promise<Locator> {
  await page.getByTestId('office-form-new').click();
  const panel = page.getByTestId('office-form-new-panel');
  await panel.getByTestId('office-form-name').fill(name);
  return panel;
}
async function switchOn(page: Page) {
  await page.getByTestId('office-form-switch-on').click();
  await page
    .getByTestId('office-form-switch-on-dialog')
    .getByRole('button', { name: 'شغّل النموذج' })
    .click();
  await expect(page).toHaveURL(/\?done=on$/, { timeout: 30_000 });
  await expect(page.getByTestId('office-form-done')).toBeVisible();
}
/** The panel of one cell of the tie table. */
async function openPlace(page: Page): Promise<Locator> {
  await open(page, '/settings/forms?tab=uses');
  await page.getByTestId('office-form-line-search').fill(LINE);
  await page
    .locator(`[data-line="${LINE}"] [data-kind="NEW"]`)
    .getByRole('button')
    .click();
  const panel = page.getByTestId('office-form-use-panel');
  await expect(panel).toBeVisible();
  return panel;
}

test.describe('live — the office’s own forms', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a badly formatted Word form comes in, and is refused while its marks wait', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await forms(page);
    await shoot(page, 'list');
    const panel = await fillNew(page, NAME);
    await panel
      .getByTestId('office-form-file')
      .setInputFiles(invented('badly-formatted'));
    await panel.getByTestId('office-form-new-submit').click();
    await expect(page).toHaveURL(/\/versions\//, { timeout: 60_000 });
    await expect(page.getByTestId('office-form-marks')).toContainText('5');
    const paper = page.frameLocator('[data-testid="office-form-paper"]');
    await expect(paper.locator('[data-waits]').first()).toBeVisible();
    await page.getByTestId('office-form-switch-on').click();
    await expect(page.getByTestId('office-form-waits')).toContainText('بقي: 5');
    await shoot(page, 'refused-to-switch-on');
    // The system itself refuses too, whatever a screen says.
    const version = page.url().split('/versions/')[1];
    const { stamp } = await read<{ stamp: string }>(
      'manager',
      `/office-forms/versions/${version}`,
    );
    expect(
      await ask('manager', `/office-forms/versions/${version}/activate`, {
        stamp,
      }),
    ).toMatchObject({ status: 409, code: 'OFFICE_FORM_HAS_OPEN_MARKS' });
  });

  test('every mark is answered, the form is saved, and it is switched on', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await forms(page);
    await formRow(page, NAME).locator('[data-waits]').click();
    await settleLive(page);
    await page.getByTestId('office-form-next-mark').click();
    for (const [key, answer] of [
      ['f004', 'c1fDoubtIsField'],
      ['f005', 'c1fDoubtIsField'],
      ['f006', 'c1fDoubtFine'],
      ['f007', 'c1fDoubtFine'],
      ['f015', 'c1fDoubtFine'],
    ]) {
      const now = line(page, key);
      await now.locator(`[data-answer="${answer}"]`).click();
      if (key !== 'f015') await now.getByTestId('doubt-next').click();
    }
    await line(page, 'f005').locator('[data-line-face]').click();
    await line(page, 'f005').getByTestId('line-type').selectOption('YES_NO');
    await page.getByTestId('office-form-save').click();
    await expect(page.getByTestId('office-form-saved')).toBeVisible();
    await page.reload();
    await settleLive(page);
    await expect(page.getByTestId('office-form-marks')).toContainText(
      'لا شيء ينتظر جوابك',
    );
    await expect(line(page, 'f005')).toContainText('نعم أو لا');
    await shoot(page, 'review');
    await switchOn(page);
  });

  test('it is offered beside the original, and the original is brought back alone', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const before = await offered();
    await signInLive(page, 'manager');
    let panel = await openPlace(page);
    await panel
      .getByTestId('office-form-use-add')
      .selectOption({ label: NAME });
    await expect(panel.locator('[data-state="BESIDE"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await shoot(page, 'tie');
    await saved(page, 'office-form-use-panel', 'office-form-use-submit');
    await expect(page.getByTestId('office-form-use-saved')).toBeVisible();
    expect(await offered()).toEqual(expect.arrayContaining([...before, NAME]));
    panel = await openPlace(page);
    await panel.getByTestId('office-form-use-original').click();
    await saved(page, 'office-form-use-panel', 'office-form-use-submit');
    await expect(page.getByTestId('office-form-use-saved')).toBeVisible();
    expect(await offered()).toEqual(['نموذج طلب التأمين العام']);
  });

  test('a form that came with the system is reworded as a new version, and the earlier one keeps its words', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await forms(page);
    await formRow(page, 'نموذج طلب تأمين الحياة').getByRole('link').click();
    await settleLive(page);
    const older = page.locator('[data-version]').first();
    const number = Number(await older.getAttribute('data-version'));
    await page.getByTestId('office-form-new-version').click();
    await page.getByTestId('office-form-version-submit').click();
    await expect(page).toHaveURL(/\/versions\//, { timeout: 60_000 });
    await line(page, 'f001').locator('[data-line-face]').click();
    await line(page, 'f001')
      .getByTestId('line-label')
      .fill(`رقم الطلب (${STAMP})`);
    await switchOn(page);
    await expect(page.locator(`[data-version="${number + 1}"]`)).toContainText(
      'مستعملة',
    );
    const earlier = page.locator(`[data-version="${number}"]`);
    await expect(earlier).toContainText('سابقة');
    await earlier.getByRole('link', { name: 'اعرض خاناتها' }).click();
    await expect(line(page, 'f001')).toBeVisible();
    await expect(line(page, 'f001')).not.toContainText(STAMP);
  });

  test('a scan is told apart before the press and kept as a paper; macros are refused by their reason', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await forms(page);
    let panel = await fillNew(page, `نموذج بأوامر ${STAMP}`);
    await panel
      .getByTestId('office-form-file')
      .setInputFiles(invented('with-macros'));
    await panel.getByTestId('office-form-new-submit').click();
    await expect(panel).toContainText('وحدات ماكرو', { timeout: 30_000 });
    await open(page, '/settings/forms');
    await expect(formRow(page, `نموذج بأوامر ${STAMP}`)).toHaveCount(0);
    panel = await fillNew(page, SCAN);
    await panel.getByTestId('office-form-file').setInputFiles(A_PDF);
    await expect(panel.getByTestId('office-form-scan')).toBeVisible();
    await shoot(page, 'upload-pdf');
    await panel.getByTestId('office-form-new-submit').click();
    await expect(page).toHaveURL(/\/versions\//, { timeout: 60_000 });
    await expect(page.getByTestId('office-form-paper-only')).toBeVisible();
    await switchOn(page);
  });

  test('whoever does not hold the code has no door to it, and is told so at its address', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await expect(
      page.locator('[data-app-rail] a[href="/settings/forms"]'),
    ).toHaveCount(0);
    await open(page, '/settings/forms');
    await expect(page.getByTestId('office-forms-refused')).toBeVisible();
    expect(
      (await ask('sales', '/office-forms/built', { name: 'x' })).status,
    ).toBe(403);
  });
});
