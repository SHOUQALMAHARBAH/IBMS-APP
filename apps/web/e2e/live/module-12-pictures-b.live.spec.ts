import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { aPersonWithACourse } from '../support/module-12b-live';

/*
 * MODULE 12 — THE TRAINING REGISTER, THE CENTRAL BANK CORRESPONDENCE AND THE NEXT-DAY REPORT AT
 * 1440 AND AT 390.
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE. Asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-12/` ONLY when `MODULE_12_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-12');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

/** A register of every employee is very tall on a phone: such a picture is cut here. */
const TALLEST_PICTURE = 4200;

async function shoot(
  page: Page,
  name: string,
  width: string,
  firstScreensOnly = false,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(
    overflow,
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (process.env.MODULE_12_PICTURES === '1') {
    const viewport = page.viewportSize();
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: true,
      // The top of a very long list only — under 300 KB, and the rest is more of the same cards.
      ...(firstScreensOnly && viewport
        ? {
            clip: {
              x: 0,
              y: 0,
              width: viewport.width,
              height: TALLEST_PICTURE,
            },
          }
        : {}),
    });
  }
}

/** A side panel slides in: wait until it has stopped inside the window before a picture. */
async function panelSettled(page: Page, testId: string): Promise<void> {
  const panel = page.getByTestId(testId);
  await expect(panel).toBeVisible();
  let last = -1;
  await expect
    .poll(async () => {
      const x = (await panel.boundingBox())?.x ?? -1;
      const still = x >= 0 && x === last;
      last = x;
      return still;
    })
    .toBe(true);
}

for (const size of WIDTHS) {
  test.describe(`live — module 12 screens (training, correspondence, the next-day report) at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('manager: the training register, one person’s courses, and the panel that records a course', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const person = await aPersonWithACourse();
      await signInLive(page, 'manager');
      await page.goto('/training');
      await settleLive(page);
      await expect(page.getByTestId('training-list')).toBeVisible();
      await expect(page.locator('[data-training-figure]')).toBeVisible();
      await shoot(page, 'b-01-training-register', size.name, true);

      await page.getByTestId(`training-open-${person.employeeId}`).click();
      await panelSettled(page, 'training-panel');
      await expect(page.getByTestId('training-courses')).toBeVisible();
      await expect(page.locator('[data-course-kind]').first()).toBeVisible();
      await shoot(page, 'b-02-training-person-courses', size.name, true);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('training-panel')).toBeHidden();

      await page.getByTestId('training-new').click();
      await panelSettled(page, 'training-panel');
      await expect(page.getByTestId('training-save')).toBeVisible();
      await shoot(page, 'b-03-training-record-panel', size.name, true);
    });

    test('compliance: the register of correspondence with the Central Bank, and the panel that files a letter', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/regulator-correspondence');
      await settleLive(page);
      await expect(page.getByTestId('letters-body')).toBeVisible();
      // The demo seed files two letters; a database without them shows the empty register.
      await expect(
        page.getByTestId('letters-list').or(page.getByTestId('letters-empty')),
      ).toBeVisible();
      await shoot(page, 'b-04-regulator-correspondence', size.name);

      await page.getByTestId('letter-new').click();
      await panelSettled(page, 'letter-panel');
      await shoot(page, 'b-05-regulator-correspondence-panel', size.name);
    });

    test('manager: the next-day report; and what an employee without the code is shown', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'manager');
      await page.goto('/daily-activity-report');
      await settleLive(page);
      await expect(page.getByTestId('daily-day-line')).toBeVisible();
      // Yesterday's acts where the database has any; the empty day otherwise.
      await expect(
        page.getByTestId('daily-list').or(page.getByTestId('daily-empty')),
      ).toBeVisible();
      await shoot(page, 'b-06-daily-activity-report', size.name, true);

      await signInLive(page, 'sales');
      await page.goto('/daily-activity-report');
      await settleLive(page);
      await expect(page.locator('main')).toContainText(
        'يقرأ تقرير ما فعله الموظفون في اليوم السابق',
      );
      await shoot(page, 'b-07-daily-activity-report-refused', size.name);
    });
  });
}
