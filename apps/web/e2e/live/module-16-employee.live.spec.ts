import { expect, test, type Locator, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { A_PDF, apiFor, getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { openDropdown } from '../support/pick';
import { expectNone } from '../support/anchored';
import {
  fillDay,
  officeDay,
  officeStaff,
  throughTheRail,
} from '../support/module-16-live';

/**
 * MODULE 16, PARTS 1 AND 4 — the employee's file and leaving, on the real api.
 *
 * Nothing here intercepts a request. One act per numbered item of the brief; parts 2 and 3 are in
 * `module-16-office.live.spec.ts`. Serial: item 1 records the employee the next six are about.
 */

const STAMP = Date.now().toString(36);
const TITLE = `منسّق وثائق ${STAMP}`;
const TITLE_AGAIN = `منسّق وثائق أول ${STAMP}`;
const FAMILY = `المشي${STAMP}`;
const YEAR = officeDay().slice(0, 4);

let employeeId = '';

async function openFile(page: Page, tab: string): Promise<void> {
  await page.goto(`/employees/${employeeId}?tab=${tab}`);
  await settleLive(page);
}

/** A saved entry closes its panel and says so. */
async function saved(page: Page, panel: Locator): Promise<void> {
  await expect(panel).toBeHidden({ timeout: 30_000 });
  await expect(page.getByTestId('fitness-message')).toBeVisible();
}

test.describe('live — module 16: the employee’s file and leaving', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 1 — the office writes its own job title, changes it, and an employee is recorded with it; the regulated capacity stays a separate box', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/settings/job-titles');

    // Empty first: refused by the form under its own box.
    await page.getByTestId('job-title-new').click();
    const panel = page.getByTestId('job-title-panel');
    await panel.getByTestId('job-title-save').click();
    await expect(panel.getByTestId('job-title-name-ar')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('job-title-name-ar').fill(TITLE);
    await panel.getByTestId('job-title-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    const row = page.locator('[data-job-title]').filter({ hasText: TITLE });
    await expect(row).toHaveCount(1);

    // The same words twice are refused, and what was typed stays.
    await page.getByTestId('job-title-new').click();
    await panel.getByTestId('job-title-name-ar').fill(TITLE);
    await panel.getByTestId('job-title-save').click();
    await expect(panel.getByRole('alert').first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(panel.getByTestId('job-title-name-ar')).toHaveValue(TITLE);
    await panel.getByRole('button', { name: 'إغلاق' }).click();

    await row.locator('[data-testid^="job-title-edit-"]').click();
    await panel.getByTestId('job-title-name-ar').fill(TITLE_AGAIN);
    await panel.getByTestId('job-title-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    await throughTheRail(page, '/employees');
    await page.getByTestId('emp-new').click();
    const form = page.getByTestId('employee-create-form');
    await form.locator('[name="givenName"]').fill('رامي');
    await form.locator('[name="fatherName"]').fill('سليم');
    await form.locator('[name="grandfatherName"]').fill('داود');
    await form.locator('[name="familyName"]').fill(FAMILY);
    await form
      .locator('[name="nationalId"]')
      .fill(`9${String(Date.now()).slice(-9)}`);
    await form
      .getByTestId('employee-job-title')
      .selectOption({ label: TITLE_AGAIN });
    await form.locator('[data-person-field="hireDate"]').fill('2024-02-01');
    await form.locator('button[type="submit"]').last().click();
    await expect(page.getByTestId('emp-created')).toBeVisible({
      timeout: 30_000,
    });

    const mine = (await officeStaff()).people.find((p) =>
      p.fullName.includes(FAMILY),
    );
    expect(mine, 'the employee recorded through the screen').toBeDefined();
    expect(mine!.position).toBe(TITLE_AGAIN);
    expect(
      mine!.capacity,
      'a title says nothing about the capacity',
    ).toBeNull();
    employeeId = mine!.id;
  });

  test('item 2 — the file shows the article’s ladder in its own words, what is missing, and no verdict; qualification and experience with their papers', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openFile(page, 'fitness');
    const file = page.getByTestId('employee-fitness');
    await expect(file.getByTestId('fitness-no-verdict')).toContainText(
      'للبنك المركزي',
    );
    await expect(file.locator('[data-gap="CAPACITY"]')).toBeVisible();

    await file.locator('[data-testid="fitness-open-standing"]').click();
    const standing = page.getByTestId('fitness-standing-panel');
    await standing.getByTestId('fitness-capacity').selectOption('PRACTITIONER');
    await standing.getByTestId('fitness-standing-save').click();
    await saved(page, standing);
    await expect(file.locator('[data-gap="CAPACITY"]')).toBeHidden();

    await file.getByTestId('fitness-open-qualification').click();
    const qualification = page.getByTestId('fitness-qualification-panel');
    await qualification
      .getByTestId('qualification-level')
      .selectOption('BACHELOR');
    await qualification
      .getByTestId('qualification-subject')
      .fill('إدارة التأمين');
    await qualification
      .getByTestId('qualification-issuer')
      .fill('جامعة تجريبية (وهمية)');
    await fillDay(qualification, 'qualification-awarded', '2015-06-20');
    await qualification.getByTestId('qualification-paper').setInputFiles(A_PDF);
    await qualification.getByTestId('qualification-save').click();
    await saved(page, qualification);

    await file.getByTestId('fitness-open-experience').click();
    const experience = page.getByTestId('fitness-experience-panel');
    await experience
      .getByTestId('experience-kind')
      .selectOption('TECHNICAL_WORK');
    await experience
      .getByTestId('experience-employer')
      .fill('شركة تأمين تجريبية (وهمية)');
    await experience.getByTestId('experience-category').selectOption('GENERAL');
    // Wrong first: it ends before it began.
    await fillDay(experience, 'experience-starts', '2016-01-01');
    await fillDay(experience, 'experience-ends', '2015-01-01');
    await experience.getByTestId('experience-save').click();
    await expect(experience).toBeVisible();
    await fillDay(experience, 'experience-ends', '2023-12-31');
    await experience.getByTestId('experience-letter').setInputFiles(A_PDF);
    await experience.getByTestId('experience-save').click();
    await saved(page, experience);

    // Two of the three papers are still missing and the file says which.
    await expect(
      file.locator('[data-gap="EXPERIENCE_JOB_DESCRIPTION"]'),
    ).toBeVisible();
    await expect(
      file.locator('[data-gap="EXPERIENCE_SOCIAL_SECURITY"]'),
    ).toBeVisible();
    await expect(
      file.locator('[data-gap="EXPERIENCE_CERTIFIED_LETTER"]'),
    ).toBeHidden();
    await expect(
      file.locator('[data-ladder-type="GENERAL"]'),
      'the ladder of general insurance',
    ).toBeVisible();

    // Leave and come back: the values are there.
    await openFile(page, 'fitness');
    await expect(file.getByTestId('fitness-qualifications')).toContainText(
      'إدارة التأمين',
    );
    await expect(file.getByTestId('fitness-experiences')).toContainText(
      'شركة تأمين تجريبية',
    );
  });

  test('item 3 — a line with the extra condition asks for its own qualification, and says when none is recorded', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await openFile(page, 'identity');
    // The approval first: a line hangs on it, and a new employee has none.
    const form = page.locator('[data-cbj-approval-form]');
    await form.locator('select[name="status"]').selectOption('CURRENT');
    await page.getByTestId(`cbj-approval-save-${employeeId}`).click();
    await expect(page.locator('[data-cbj-approval-status]')).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTestId(`cbj-approval-add-branch-${employeeId}`).click();
    const panel = page.getByTestId('cbj-branch-panel');
    // The form offers the whole catalogue; the office's own licence may not carry the line.
    const catalogue = await getJson<{ id: string; code: string }[]>(
      'manager',
      '/insurance-lines',
    );
    const special = catalogue.body.find(
      (l) => l.code === 'LIFE_SAVINGS_INVESTMENT',
    );
    expect(special, 'savings and investment is in the catalogue').toBeDefined();
    await panel.getByTestId('cbj-branch-line').selectOption(special!.id);
    await panel.getByTestId('cbj-branch-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    await openFile(page, 'fitness');
    await expect(page.getByTestId('fitness-special-lines')).toContainText(
      'لم يُسجَّل مؤهّل لهذه الفروع',
    );
    await expect(page.locator('[data-gap="SPECIAL_LINES"]')).toBeVisible();
  });

  test('item 4 — a failed exam starts its waiting period; an exemption asks for the article’s reason and its paper', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await openFile(page, 'fitness');
    const file = page.getByTestId('employee-fitness');

    await file.getByTestId('fitness-open-exam').click();
    const panel = page.getByTestId('fitness-exam-panel');
    await panel.getByTestId('exam-outcome').selectOption('FAILED');
    await fillDay(panel, 'exam-applied', officeDay(-60));
    await fillDay(panel, 'exam-happened', officeDay(-10));
    await panel.getByTestId('exam-save').click();
    await saved(page, panel);
    await expect(file.locator('[data-exam-state]')).toBeVisible();
    await expect(file.getByTestId('fitness-exams')).toContainText(
      'لم يجتز الامتحان',
    );

    await file.getByTestId('fitness-open-exam').click();
    await panel.getByTestId('exam-outcome').selectOption('EXEMPT');
    await panel.getByTestId('exam-ground').selectOption({ index: 1 });
    await fillDay(panel, 'exam-happened', officeDay(-2));
    await panel.getByTestId('exam-save').click();
    await expect(panel, 'no exemption without its paper').toBeVisible();
    await panel.getByTestId('exam-paper').setInputFiles(A_PDF);
    await panel.getByTestId('exam-save').click();
    await saved(page, panel);
    await expect(file.getByTestId('fitness-exams')).toContainText(
      'معفى من الامتحان',
    );
    await expect(file.locator('[data-gap="EXAM"]')).toBeHidden();
  });

  test('item 5 — the approval is per line with its own end; what is about to end is listed and blocks nothing', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await openFile(page, 'identity');
    await page.locator('[data-testid^="cbj-branch-edit-"]').first().click();
    const panel = page.getByTestId('cbj-branch-panel');
    await fillDay(panel, 'cbj-branch-approved', '2025-02-02');
    await fillDay(panel, 'cbj-branch-expires', officeDay(20));
    await panel.getByTestId('cbj-branch-paper').setInputFiles(A_PDF);
    await panel.getByTestId('cbj-branch-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.locator('[data-cbj-approval-branches]')).toContainText(
      'يوشك أن ينتهي',
    );

    await throughTheRail(page, '/office-staff');
    await openTab(page, 'expiry');
    await expect(page.getByTestId('os-expiry-list')).toContainText(FAMILY);
  });

  test('item 6 — a line of the other insurance type is recorded only with the article shown, a reason and the acknowledgement', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await openFile(page, 'identity');
    await page.getByTestId(`cbj-approval-add-branch-${employeeId}`).click();
    const panel = page.getByTestId('cbj-branch-panel');
    const line = (await officeStaff()).lines.find(
      (l) => l.category === 'GENERAL' && l.lineKey.startsWith('std:'),
    );
    expect(line, 'a line of general insurance').toBeDefined();
    await panel
      .getByTestId('cbj-branch-line')
      .selectOption(line!.lineKey.slice('std:'.length));
    await panel.getByTestId('cbj-branch-save').click();
    const step = panel.getByTestId('cbj-two-types-step');
    await expect(step).toBeVisible({ timeout: 30_000 });
    await expect(step).toContainText('عدم ممارسة نوعي التأمين معاً');

    await panel.getByTestId('cbj-branch-save').click();
    await expect(step, 'nothing goes without the reason').toBeVisible();
    await panel
      .getByTestId('cbj-two-types-reason')
      .fill('المكتب صغير وهو الوحيد المعتمد اليوم.');
    await panel.getByTestId('cbj-two-types-acknowledge').check();
    await panel.getByTestId('cbj-branch-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('cbj-two-types-declared')).toContainText(
      'المكتب صغير وهو الوحيد المعتمد اليوم.',
    );
  });

  test('item 7 — the yearly declaration of art. 22/و with its date, and residence and full-time work', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await openFile(page, 'fitness');
    const file = page.getByTestId('employee-fitness');
    await expect(file.locator('[data-gap="YEARLY_DECLARATION"]')).toBeVisible();

    await file.getByTestId('fitness-open-declaration').click();
    const panel = page.getByTestId('fitness-declaration-panel');
    await fillDay(panel, 'declaration-on', officeDay());
    await panel.getByTestId('declaration-executive').check();
    await panel.getByTestId('declaration-save').click();
    await expect(
      panel.getByTestId('declaration-note'),
      'a box left empty asks what the work is',
    ).toBeVisible();
    await panel.getByTestId('declaration-broker').check();
    await panel.getByTestId('declaration-save').click();
    await saved(page, panel);
    await expect(file.getByTestId('fitness-declarations')).toContainText(YEAR);
    await expect(file.locator('[data-gap="YEARLY_DECLARATION"]')).toBeHidden();

    await file.getByTestId('fitness-open-standing').click();
    const standing = page.getByTestId('fitness-standing-panel');
    await standing
      .getByTestId('fitness-resides')
      .selectOption({ label: 'نعم' });
    await standing
      .getByTestId('fitness-full-time')
      .selectOption({ label: 'نعم' });
    await standing.getByTestId('fitness-standing-save').click();
    await saved(page, standing);
    await expect(
      file.locator('[data-gap="RESIDENCE_NOT_RECORDED"]'),
    ).toBeHidden();
  });

  test('an entry recorded by mistake is withdrawn with a reason and stays readable', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'manager');
    await openFile(page, 'fitness');
    const entry = page
      .getByTestId('fitness-exams')
      .locator('[data-entry][data-withdrawn="false"]')
      .filter({ hasText: 'لم يجتز' });
    await entry.locator('[data-testid^="fitness-withdraw-"]').click();
    const panel = page.getByTestId('fitness-withdraw-panel');
    await panel
      .getByTestId('fitness-withdraw-reason')
      .fill('سُجّل على موظف آخر بالخطأ.');
    await panel.getByTestId('fitness-withdraw-save').click();
    await saved(page, panel);
    await expect(
      page.getByTestId('fitness-exams').locator('[data-withdrawn="true"]'),
    ).toContainText('سُجّل على موظف آخر بالخطأ.');
  });

  test('item 15 — what is open in a leaver’s name is listed, handed over in one act, and his account closed with it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const { body } = await getJson<{ id: string; email: string }[]>(
      'admin',
      '/admin/users',
    );
    const list = Array.isArray(body)
      ? body
      : ((body as { items: { id: string; email: string }[] }).items ?? []);
    const leaver = list.find((u) => u.email.startsWith('leaver.sample@'));
    expect(leaver, 'the demo leaver').toBeDefined();
    const detail = await getJson<{ employee?: { id: string } }>(
      'admin',
      `/admin/users/${leaver!.id}`,
    );
    const leaverEmployee = detail.body.employee?.id;
    expect(leaverEmployee, 'his employee record').toBeDefined();
    const before = await getJson<{ total: number }>(
      'manager',
      `/employees/${leaverEmployee}/leaving`,
    );
    test.skip(
      before.body.total === 0,
      'the demo leaver was already handed over on this database',
    );

    await signInLive(page, 'manager');
    await page.goto(`/employees/${leaverEmployee}?tab=leaving`);
    await settleLive(page);
    const tab = page.getByTestId('employee-leaving');
    await expect(tab.locator('[data-leaving-kind="customers"]')).toBeVisible();
    await expect(
      tab.locator('[data-leaving-kind="serviceRequests"]'),
    ).toBeVisible();

    await tab.getByTestId('leaving-submit').click();
    await expect(
      tab.getByText('اختر الزميل الذي يستلم الأعمال.'),
    ).toBeVisible();
    const people = await openDropdown(tab.getByTestId('leaving-to'));
    await people.locator('[data-pick-option]').first().click();
    await tab
      .getByTestId('leaving-reason')
      .fill('ينتقل إلى عمل آخر نهاية هذا الشهر.');
    await tab.getByTestId('leaving-close-account').check();
    await tab.getByTestId('leaving-submit').click();
    await expect(tab.getByTestId('leaving-nothing')).toBeVisible({
      timeout: 30_000,
    });
    await expect(tab.getByTestId('leaving-history')).toContainText(
      'ينتقل إلى عمل آخر نهاية هذا الشهر.',
    );
    const after = await getJson<{
      total: number;
      account: { isActive: boolean };
    }>('manager', `/employees/${leaverEmployee}/leaving`);
    expect(after.body.total).toBe(0);
    expect(after.body.account.isActive, 'the account is closed').toBe(false);
  });

  test('without the codes: no door in the menu, the page refuses by the permission’s name, and the api refuses', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'sales');
    await expectNone(
      page.locator('[data-app-rail] a[href="/settings/job-titles"]'),
      page.locator('[data-app-rail]'),
    );
    await page.goto('/settings/job-titles');
    await settleLive(page);
    await expect(page.getByTestId('job-titles-refused')).toContainText(
      'يكتب المسمّيات الوظيفية في المكتب',
    );
    const api = await apiFor('sales');
    try {
      for (const path of [
        `/employees/${employeeId}/fitness`,
        `/employees/${employeeId}/leaving`,
        '/office-staff',
      ]) {
        expect((await api.get(path)).status(), path).toBe(403);
      }
    } finally {
      await api.dispose();
    }
  });
});
