import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { officeStaff } from '../support/module-16-live';

/*
 * MODULE 16 — JOB TITLES, THE EMPLOYEE'S FILE, THE VACANT POSTS, THE OFFICER AND THE SCREENS WHAT
 * WAS LEFT FROM MODULE 12 CHANGED, AT 1440 AND AT 390.
 *
 * Asserted on every run: each screen is drawn and nothing runs off its side. The picture itself is
 * written to `docs/screens/module-16/` only when `MODULE_16_PICTURES=1`.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-16');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

/** A long page is very tall on a phone: such a picture is cut here. */
const TALLEST_PICTURE = 3600;

async function shoot(page: Page, name: string, width: string): Promise<void> {
  const [overflow, tall] = await page.evaluate(() => [
    document.documentElement.scrollWidth - window.innerWidth,
    document.documentElement.scrollHeight,
  ]);
  expect(
    overflow,
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (process.env.MODULE_16_PICTURES !== '1') return;
  // A tab's underline and a panel move for 320 ms, and a tab reads its own list: wait for both.
  await settleLive(page);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  await page.screenshot({
    path: path.join(OUT, `${name}-${width}.jpg`),
    type: 'jpeg',
    quality: 60,
    fullPage: true,
    ...(tall > TALLEST_PICTURE
      ? {
          clip: {
            x: 0,
            y: 0,
            width: page.viewportSize()!.width,
            height: TALLEST_PICTURE,
          },
        }
      : {}),
  });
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

interface FileView {
  standing?: { worksFullTime?: boolean | null } | null;
}

for (const size of WIDTHS) {
  test.describe(`live — module 16 screens (job titles, an employee’s file, vacant posts, the officer) at ${size.name}`, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      timezoneId: 'Asia/Amman',
    });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('manager: job titles, one employee’s file and his approvals', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      // The demo employee whose file is complete: approved in general insurance, a practitioner.
      let id = '';
      for (const person of (await officeStaff()).people) {
        if (person.capacity !== 'PRACTITIONER') continue;
        const { body } = await getJson<FileView>(
          'manager',
          `/employees/${person.id}/fitness`,
        );
        if (JSON.stringify(body).includes('الخبرة') || id === '')
          id = person.id;
        if (JSON.stringify(body).includes('إدارة المخاطر والتأمين')) {
          id = person.id;
          break;
        }
      }
      expect(id, 'a practitioner with a file').not.toBe('');

      await signInLive(page, 'manager');
      await page.goto('/settings/job-titles');
      await settleLive(page);
      await shoot(page, '01-job-titles', size.name);
      await page.getByTestId('job-title-new').click();
      await panelSettled(page, 'job-title-panel');
      await shoot(page, '02-job-title-new', size.name);

      await page.goto(`/employees/${id}?tab=fitness`);
      await settleLive(page);
      await expect(page.getByTestId('employee-fitness')).toBeVisible();
      await shoot(page, '03-employee-fitness', size.name);
      await page.locator('[data-testid="fitness-open-standing"]').click();
      await panelSettled(page, 'fitness-standing-panel');
      await shoot(page, '04-employee-standing', size.name);
      await page.keyboard.press('Escape');

      await openTab(page, 'identity');
      await shoot(page, '05-employee-approval', size.name);
      // Leaving is shown for somebody who has work in his name, not for an empty file.
      let busy = '';
      for (const person of (await officeStaff()).people) {
        const { body } = await getJson<{ total: number }>(
          'manager',
          `/employees/${person.id}/leaving`,
        );
        if (body.total > 0 && body.total < 40) busy = person.id;
        if (busy !== '') break;
      }
      expect(busy, 'an employee with open work').not.toBe('');
      await page.goto(`/employees/${busy}?tab=leaving`);
      await settleLive(page);
      await shoot(page, '06-employee-leaving', size.name);
    });

    test('manager: the staff of the office, the vacant posts, what is about to end, the officer', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'manager');
      await page.goto('/office-staff');
      await settleLive(page);
      const body = page.getByTestId('office-staff-body');
      for (const [tab, name] of [
        ['staff', '07-office-staff'],
        ['vacancies', '08-vacancies'],
        ['expiry', '09-about-to-end'],
        ['officer', '10-privacy-officer'],
      ] as const) {
        await openTab(page, tab);
        await expect(body).toHaveAttribute('data-open-tab', tab);
        await shoot(page, name, size.name);
      }
      await openTab(page, 'vacancies');
      await page.getByTestId('os-vacancy-new').click();
      await panelSettled(page, 'os-vacancy-panel');
      await shoot(page, '11-vacancy-new', size.name);
    });

    test('compliance: what the office declares it lacks, and the declared acts', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'compliance');
      await page.goto('/regulatory-compliance');
      await settleLive(page);
      await expect(page.getByTestId('staff-declarations')).toBeVisible();
      await shoot(page, '12-compliance', size.name);
      await page.goto('/declared-acts');
      await settleLive(page);
      await shoot(page, '13-declared-acts', size.name);
    });

    test('manager: a leaver’s claims and customer requests in one list, and the day home', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'manager');
      await shoot(page, '14-day-home', size.name);
      await page.goto('/settings/claims');
      await settleLive(page);
      await openTab(page, 'handover');
      await shoot(page, '15-claims-hand-over', size.name);
    });
  });
}
