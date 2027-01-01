import { expect, request, test } from '@playwright/test';
import {
  LIVE_API_URL,
  liveStackReason,
  providerAccessTokenLive,
  settleLive,
  signInLive,
} from '../support/live';
import {
  A_PDF,
  apiFor,
  fillDate,
  getJson,
} from '../support/broker-relations-live';
import { day } from '../support/claims-live';
import { expectAbsentWithin } from '../support/anchored';
import {
  aDayTheCourseEnded,
  openFromMenu,
  recordCourseInPanel,
  trainingRegister,
  type LiveTrainingPerson,
} from '../support/module-12b-live';

/**
 * MODULE 12 — the training register, correspondence with the Central Bank and the next-day
 * report: ONE ACT PER ITEM, on the real api, in demo office A.
 *
 * Nothing here intercepts a request. Who holds what, read from the permission catalogue:
 *
 *   manager     training.read + training.record · regulator-correspondence.read · audit.daily-report.read
 *   compliance  training.read · regulator-correspondence.record + .read
 *   sales       none of the five
 *
 * ⚠️ The acts run in order and share one database; they are NOT declared serial, so one act
 * failing does not stop the others from reporting. Each act makes the rows it needs.
 */

/** Marks this run's rows, so a second run on the same database finds its own. */
const stamp = String(Date.now()).slice(-7);

const READ_TRAINING = 'يقرأ سجلّ التدريب وساعات كل موظف';
const READ_LETTERS = 'يقرأ مراسلات البنك المركزي';
const READ_DAILY = 'يقرأ تقرير ما فعله الموظفون في اليوم السابق';

interface Letter {
  id: string;
  direction: string;
  referenceNumber: string | null;
  subject: string;
  hasPaper: boolean;
}

interface DailyReport {
  date: string;
  yesterday: string;
  employees: {
    userId: string;
    total: number;
    records: {
      entityType: string;
      acts: { action: string; count: number }[];
    }[];
  }[];
  totalActs: number;
}

/** A person the hours are asked of; otherwise anybody on the register. */
function aPerson(people: LiveTrainingPerson[], skip = 0): LiveTrainingPerson {
  const asked = people.filter((p) => p.asked && p.standing !== null);
  const person = asked[skip] ?? asked[0] ?? people[0];
  expect(person, 'the training register lists nobody').toBeTruthy();
  return person;
}

function personOf(
  people: LiveTrainingPerson[],
  employeeId: string,
): LiveTrainingPerson {
  const person = people.find((p) => p.employeeId === employeeId);
  expect(person, 'the person left the register').toBeTruthy();
  return person as LiveTrainingPerson;
}

test.describe('live — module 12: training, Central Bank correspondence, the next-day report', () => {
  // The person who uses it is in Jordan: at midnight there, the year on the screen is the new one.
  test.use({ timezoneId: 'Asia/Amman' });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 6 — one training register: a course with its certificate is recorded for a person, read again, opened and withdrawn with a reason; a reader records nothing and a role without the code is refused by name', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const before = await trainingRegister('manager');
    const person = aPerson(before.people);
    const title = `دورة مكافحة غسل الأموال ${stamp} (وهمية)`;

    await signInLive(page, 'manager');
    await openFromMenu(page, '/training');
    await expect(page.getByTestId('training-list')).toBeVisible();

    // Empty: the save is refused by the form itself and the panel stays.
    await page.getByTestId('training-new').click();
    const panel = page.getByTestId('training-panel');
    await expect(panel).toBeVisible();
    await panel.getByTestId('training-save').click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();

    await recordCourseInPanel(page, panel, {
      employeeId: person.employeeId,
      fullName: person.fullName,
      kind: 'AML',
      title,
      hours: '2',
      endsOn: aDayTheCourseEnded(before),
      withCertificate: true,
    });

    const after = await trainingRegister('manager');
    const course = personOf(after.people, person.employeeId).courses.find(
      (c) => c.title === title,
    );
    expect(course, 'the course is not on the person’s record').toBeTruthy();
    const courseId = course!.id;
    expect(course!.kind).toBe('AML');
    expect(course!.hasCertificate).toBe(true);

    // The person's own list: the course, with its kind in words.
    const openPerson = page.getByTestId(`training-open-${person.employeeId}`);
    await openPerson.click();
    await expect(panel).toBeVisible();
    const row = panel.locator(`[data-course="${courseId}"]`);
    await expect(row).toContainText(title);
    await expect(row.locator('[data-course-kind]')).toHaveText(
      'مكافحة غسل الأموال',
    );
    await expect(row).toHaveAttribute('data-withdrawn', 'false');

    // The certificate opens: the stored file comes back.
    const download = page.waitForEvent('download');
    await panel.getByTestId(`course-certificate-${courseId}`).click();
    expect((await download).suggestedFilename()).not.toBe('');

    // Leave and come back: it is still there.
    await page.reload();
    await settleLive(page);
    await openPerson.click();
    await expect(row).toContainText(title);

    // Withdrawn with a written reason; the row stays and says so.
    const reason = `سُجِّلت مرتين بالخطأ ${stamp}`;
    await panel.getByTestId(`course-withdraw-${courseId}`).click();
    await expect(panel.getByTestId('course-withdraw-form')).toBeVisible();
    await panel.getByTestId('course-withdraw-reason').fill(reason);
    await panel.getByTestId('course-withdraw-confirm').click();
    await expect(panel.getByTestId('training-panel-message')).toBeVisible({
      timeout: 30_000,
    });
    await expect(row).toHaveAttribute('data-withdrawn', 'true');
    await expect(row.locator('[data-course-withdrawal]')).toContainText(reason);
    const withdrawn = personOf(
      (await trainingRegister('manager')).people,
      person.employeeId,
    ).courses.find((c) => c.id === courseId);
    expect(withdrawn?.withdrawn?.reason).toBe(reason);

    // Compliance reads the register and is offered no way to record.
    await signInLive(page, 'compliance');
    await openFromMenu(page, '/training');
    await expect(page.getByTestId('training-list')).toBeVisible();
    await expect(
      page.locator(`[data-training-person="${person.employeeId}"]`),
    ).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('training-new'),
    );
    const asCompliance = await apiFor('compliance');
    try {
      const res = await asCompliance.post('/training/courses', {
        multipart: {
          employeeId: person.employeeId,
          kind: 'PROFESSIONAL',
          title: `لا تُسجَّل ${stamp}`,
          endsOn: aDayTheCourseEnded(before),
          hours: '1',
        },
      });
      expect(res.status(), 'a reader recorded a course').toBe(403);
    } finally {
      await asCompliance.dispose();
    }

    // Sales holds neither code: no door in the menu, and the screen names the permission.
    await signInLive(page, 'sales');
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    await expect(rail.locator('a[href="/training"]')).toHaveCount(0);
    await page.goto('/training');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(READ_TRAINING);
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('training-list'),
    );
    expect((await getJson<unknown>('sales', '/training')).status).toBe(403);
  });

  test('item 7 — fifteen hours a calendar year: the figure and its article are on the screen, a person’s hours left are shown, recording hours moves them by exactly that much, and the year box shows another year', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const before = await trainingRegister('manager');
    test.skip(
      before.figure === null,
      'this database holds no legal-values row for the yearly training hours in force this year',
    );
    // Somebody who still owes at least the hours recorded below, so «left» moves by all of them.
    const HOURS = 2;
    const person =
      before.people.find(
        (p) => p.asked && p.standing !== null && p.standing.left >= HOURS,
      ) ?? aPerson(before.people, 1);
    const was = person.standing;
    expect(was, 'the person has no standing for this year').not.toBeNull();

    await signInLive(page, 'manager');
    await page.goto('/training');
    await settleLive(page);

    // The figure, with the article it comes from.
    const figure = page.locator('[data-training-figure]');
    await expect(figure).toContainText(String(before.figure!.value));
    if (before.figure!.article !== null) {
      await expect(figure).toContainText(before.figure!.article);
    }
    expect(was!.required).toBe(before.figure!.value);

    const card = page.locator(`[data-training-person="${person.employeeId}"]`);
    const hoursLine = card.locator('[data-training-hours]');
    if (Number.isInteger(was!.left)) {
      await expect(hoursLine).toContainText(`والباقي ${was!.left}`);
    }

    await page.getByTestId('training-new').click();
    const panel = page.getByTestId('training-panel');
    await expect(panel).toBeVisible();
    await recordCourseInPanel(page, panel, {
      employeeId: person.employeeId,
      fullName: person.fullName,
      kind: 'PROFESSIONAL',
      title: `دورة مهنية ${stamp} (وهمية)`,
      hours: String(HOURS),
      endsOn: aDayTheCourseEnded(before),
      withCertificate: false,
    });

    const now = personOf(
      (await trainingRegister('manager', before.year)).people,
      person.employeeId,
    ).standing;
    expect(now, 'the standing disappeared').not.toBeNull();
    expect(now!.done).toBeCloseTo(was!.done + HOURS, 2);
    expect(now!.left).toBeCloseTo(Math.max(0, was!.left - HOURS), 2);
    if (Number.isInteger(now!.left)) {
      await expect(hoursLine).toContainText(`والباقي ${now!.left}`);
    }

    // Another year: the screen shows what the api answers for it, and the course is not in it.
    const lastYear = before.year - 1;
    const then = await trainingRegister('manager', lastYear);
    expect(then.year).toBe(lastYear);
    await page.getByTestId('training-year').selectOption(String(lastYear));
    await settleLive(page);
    await expect(page.getByTestId('training-year')).toHaveValue(
      String(lastYear),
    );
    if (then.figure === null) {
      await expect(page.getByTestId('training-no-figure')).toBeVisible();
    } else {
      await expect(page.locator('[data-training-figure]')).toContainText(
        String(then.figure.value),
      );
    }
    const thenPerson = then.people.find(
      (p) => p.employeeId === person.employeeId,
    );
    if (thenPerson?.standing && Number.isInteger(thenPerson.standing.left)) {
      await expect(hoursLine).toContainText(
        `والباقي ${thenPerson.standing.left}`,
      );
    }
  });

  test('item 13 — correspondence, two codes: compliance files a letter with its paper and it opens; the manager reads and files nothing; sales is refused by name; the platform operator reaches none of it', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const reference = `تجريبي/12/${stamp}`;
    const subject = `كتاب تجريبي من البنك المركزي ${stamp} (وهمي)`;

    await signInLive(page, 'compliance');
    await openFromMenu(page, '/regulator-correspondence');
    await expect(page.getByTestId('letters-body')).toBeVisible();

    await page.getByTestId('letter-new').click();
    const panel = page.getByTestId('letter-panel');
    await expect(panel).toBeVisible();
    // Empty: refused by the form itself.
    await panel.getByTestId('letter-save').click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();

    await panel.getByTestId('letter-field-direction').selectOption('RECEIVED');
    await fillDate(panel, 'letter-field-letterDate', day(-3));
    await panel.getByTestId('letter-field-referenceNumber').fill(reference);
    await panel.getByTestId('letter-field-subject').fill(subject);
    await panel
      .getByTestId('letter-field-summary')
      .fill('ملخّص تجريبي لما ورد في الكتاب.');
    await panel.getByTestId('letter-field-file').setInputFiles(A_PDF);
    await panel.getByTestId('letter-save').click();
    await expect(page.getByTestId('letters-message')).toBeVisible({
      timeout: 30_000,
    });
    await expect(panel).toBeHidden();

    const letters = await getJson<Letter[]>(
      'compliance',
      '/regulator-correspondence',
    );
    expect(letters.status).toBe(200);
    const letter = letters.body.find((l) => l.referenceNumber === reference);
    expect(letter, 'the letter is not in the register').toBeTruthy();
    expect(letter!.hasPaper).toBe(true);
    const row = page.locator(`[data-letter="${letter!.id}"]`);
    await expect(row).toContainText(subject);
    await expect(row.locator('[data-letter-reference]')).toContainText(
      reference,
    );

    const download = page.waitForEvent('download');
    await page.getByTestId(`letter-paper-${letter!.id}`).click();
    expect((await download).suggestedFilename()).not.toBe('');

    // The manager holds the reading code only.
    await signInLive(page, 'manager');
    await openFromMenu(page, '/regulator-correspondence');
    await expect(row).toContainText(subject);
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('letter-new'),
    );
    const asManager = await apiFor('manager');
    try {
      const res = await asManager.post('/regulator-correspondence', {
        multipart: {
          direction: 'SENT',
          letterDate: day(-3),
          subject: `لا تُسجَّل ${stamp}`,
        },
      });
      expect(res.status(), 'a reader filed a letter').toBe(403);
    } finally {
      await asManager.dispose();
    }

    // Sales holds neither: no door, and the screen names the permission.
    await signInLive(page, 'sales');
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    await expect(
      rail.locator('a[href="/regulator-correspondence"]'),
    ).toHaveCount(0);
    await page.goto('/regulator-correspondence');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(READ_LETTERS);
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('letters-list'),
    );
    expect(
      (await getJson<unknown>('sales', '/regulator-correspondence')).status,
    ).toBe(403);

    // The platform operator: the route answers nothing of this office.
    const operator = await request.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await providerAccessTokenLive()}`,
      },
    });
    try {
      const register = await operator.get('/regulator-correspondence');
      if (register.status() === 200) {
        expect(JSON.stringify(await register.json())).not.toContain(reference);
      } else {
        expect(register.status()).toBeGreaterThanOrEqual(400);
      }
      const paper = await operator.get(
        `/regulator-correspondence/${letter!.id}/paper`,
      );
      expect(
        paper.status(),
        'the platform operator opened an office’s letter',
      ).toBeGreaterThanOrEqual(400);
    } finally {
      await operator.dispose();
    }
  });

  test('item 14 — the next-day report: the manager reads what each employee did yesterday, grouped by record, with no before/after value and no suspicion record; today is refused; sales is refused by name', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openFromMenu(page, '/daily-activity-report');
    await expect(page.getByTestId('daily-body')).toBeVisible();

    const answer = await getJson<DailyReport>(
      'manager',
      '/daily-activity-report',
    );
    expect(answer.status).toBe(200);
    const report = answer.body;
    // With no day asked for, the report is yesterday's.
    expect(report.date).toBe(report.yesterday);
    await expect(page.getByTestId('daily-day-line')).toBeVisible();

    // ⛔ Nothing of what changed, and nothing of a suspicion report, is on the wire.
    const wire = JSON.stringify(report);
    expect(wire).not.toMatch(/beforeValue|afterValue|"before"|"after"/);
    expect(wire).not.toContain('SuspicionReport');

    if (report.employees.length === 0) {
      // A walk database seeded today has no act dated yesterday: the screen says the day is empty.
      test.info().annotations.push({
        type: 'not proved on this database',
        description:
          'no act is dated yesterday, so the grouping by employee and record was not drawn',
      });
      await expect(page.getByTestId('daily-empty')).toBeVisible();
    } else {
      await expect(page.getByTestId('daily-list')).toBeVisible();
      const first = report.employees[0];
      const card = page.locator(`[data-daily-employee="${first.userId}"]`);
      await expect(card).toBeVisible();
      await expect(card.locator('[data-daily-totals]')).toContainText(
        String(first.total),
      );
      const group = first.records[0];
      if (group) {
        const record = card
          .locator(`[data-daily-record="${group.entityType}"]`)
          .first();
        await expect(record.locator('[data-daily-record-name]')).toBeVisible();
        await expect(
          record
            .locator(`[data-daily-acts] [data-act="${group.acts[0].action}"]`)
            .first(),
        ).toBeVisible();
        await expect(record.locator('[data-daily-times]')).toBeVisible();
      }
      await expectAbsentWithin(page.getByTestId('daily-list'), (scope) =>
        scope.locator('[data-daily-record="SuspicionReport"]'),
      );
    }

    // A day that has not ended is refused by name; the day before yesterday is answered.
    const today = await getJson<{ code?: string }>(
      'manager',
      `/daily-activity-report?date=${day(1)}`,
    );
    expect(today.status).toBe(422);
    expect(today.body.code).toBe('DAILY_REPORT_DAY_NOT_OVER');
    const earlier = new Date(`${report.yesterday}T00:00:00Z`);
    earlier.setUTCDate(earlier.getUTCDate() - 1);
    const earlierDay = earlier.toISOString().slice(0, 10);
    const older = await getJson<DailyReport>(
      'manager',
      `/daily-activity-report?date=${earlierDay}`,
    );
    expect(older.status).toBe(200);
    expect(older.body.date).toBe(earlierDay);
    await fillDate(page, 'daily-date', earlierDay);
    await settleLive(page);
    await expect(page.getByTestId('daily-body')).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('daily-error'),
    );

    // Sales does not hold the code: no door, and the screen names the permission.
    await signInLive(page, 'sales');
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    await expect(rail.locator('a[href="/daily-activity-report"]')).toHaveCount(
      0,
    );
    await page.goto('/daily-activity-report');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(READ_DAILY);
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('daily-body'),
    );
    expect(
      (await getJson<unknown>('sales', '/daily-activity-report')).status,
    ).toBe(403);
  });
});
