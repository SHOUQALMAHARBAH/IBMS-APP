import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import {
  A_PDF,
  apiFor,
  freshCustomers,
  getJson,
} from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { openOpportunityPane } from '../support/opportunity-pane';
import { openDropdown } from '../support/pick';
import { expectNone } from '../support/anchored';
import {
  fillDay,
  officeDay,
  officeStaff,
  throughTheRail,
  withdrawVacanciesMarked,
  type LiveVacancy,
} from '../support/module-16-live';

/**
 * MODULE 16, PARTS 2 AND 3, AND WHAT WAS LEFT FROM MODULE 12 — on the real api. Nothing here
 * intercepts a request; one act per numbered item of the brief.
 *
 * Serial: item 8 opens the vacancy items 9 and 10 go on with. ⚠️ A vacancy without a matching
 * substitute asks a declaration of every act in the office, so what these acts open is taken down
 * at the end whatever happened.
 */

// Nine digits: a base-36 stamp can hold four letters in a row, which «arabic-ui» reads as a Latin word, and a free text refuses twelve digits in a row.
const STAMP = String(Date.now()).slice(-9);
const MARK = `مشي المديول ${STAMP}`;
const DECLARED = `لا نوقف خدمة العميل بانتظار التعيين ${STAMP}`;
const DECLARED_LATE = `التعيين متأخر والعميل ينتظر شهادته ${STAMP}`;

interface LivePolicy {
  id: string;
  opportunityId: string;
}

let vacancyId = '';

async function openOffice(page: Page, tab: string): Promise<void> {
  await throughTheRail(page, '/office-staff');
  await openTab(page, tab);
  await expect(page.getByTestId('office-staff-body')).toHaveAttribute(
    'data-open-tab',
    tab,
  );
}

async function openVacancyThroughTheScreen(
  page: Page,
  daysAgo: number,
  lineNames: string[],
): Promise<LiveVacancy> {
  await page.getByTestId('os-vacancy-new').click();
  const panel = page.getByTestId('os-vacancy-panel');
  await panel.getByTestId('os-field-post').selectOption('PRACTITIONER');
  await fillDay(panel, 'os-field-vacantSince', officeDay(-daysAgo));
  const lines = await openDropdown(panel.getByTestId('os-field-lines'));
  for (const name of lineNames) {
    const option = lines
      .locator('[data-pick-option]')
      .filter({ hasText: name })
      .first();
    await option.click();
    await expect(option).toHaveAttribute('aria-selected', 'true');
  }
  await panel
    .getByTestId('os-field-reason')
    .fill(`${MARK}: انتقل صاحب المركز قبل ${daysAgo} يوماً.`);
  await panel.getByTestId('os-vacancy-save').click();
  await expect(panel).toBeHidden({ timeout: 30_000 });
  const made = (await officeStaff()).vacancies.find(
    (v) =>
      v.reason.includes(MARK) && v.vacantSince.startsWith(officeDay(-daysAgo)),
  );
  expect(made, 'the vacancy recorded through the screen').toBeDefined();
  return made!;
}

/** Policies whose certificate can be downloaded: each has its schedule. */
async function certifiablePolicies(count: number): Promise<LivePolicy[]> {
  const { status, body } = await getJson<{ items: LivePolicy[] }>(
    'manager',
    '/policies?pageSize=100',
  );
  expect(status, 'GET /policies').toBe(200);
  const found: LivePolicy[] = [];
  for (const policy of body.items) {
    if (found.length === count) break;
    const one = await getJson<{ schedules?: unknown[] }>(
      'manager',
      `/policies/${policy.id}`,
    );
    if ((one.body.schedules ?? []).length > 0) found.push(policy);
  }
  expect(
    found.length,
    'the demo office has too few policies with a schedule',
  ).toBe(count);
  return found;
}

async function pressCertificate(page: Page, policy: LivePolicy): Promise<void> {
  await page.goto(`/opportunities/${policy.opportunityId}`);
  await settleLive(page);
  await openOpportunityPane(page, 'policy');
  await page
    .getByRole('button', { name: 'تنزيل شهادة التأمين (PDF)' })
    .first()
    .click();
}

test.describe('live — module 16: vacant posts, the minimum staff, the data-protection officer', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.afterAll(async () => {
    if ((await liveStackReason()) !== null) return;
    await withdrawVacanciesMarked(MARK);
  });

  test('item 8 — a vacancy says which post, since when, why and who covers; a substitute who lacks one line does not cover, and the line is named', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const staff = await officeStaff();
    // Somebody approved in some lines of general insurance, and one line of it he does not hold.
    const general = staff.lines.filter((l) => l.category === 'GENERAL');
    const person = staff.people.find(
      (p) =>
        p.capacity === 'PRACTITIONER' &&
        p.approvalStatus === 'CURRENT' &&
        general.some((l) => p.lineKeys.includes(l.lineKey)),
    );
    expect(person, 'an approved practitioner of the demo office').toBeDefined();
    const held = general.find((l) => person!.lineKeys.includes(l.lineKey))!;
    const lacks = general.find((l) => !person!.lineKeys.includes(l.lineKey))!;

    await signInLive(page, 'manager');
    await openOffice(page, 'vacancies');

    // Empty first: nothing is sent and the box says it is required.
    await page.getByTestId('os-vacancy-new').click();
    const panel = page.getByTestId('os-vacancy-panel');
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel.getByTestId('os-field-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByRole('button', { name: 'إغلاق' }).click();

    const made = await openVacancyThroughTheScreen(page, 20, [
      held.nameAr,
      lacks.nameAr,
    ]);
    vacancyId = made.id;
    const card = page.locator(`[data-vacancy="${vacancyId}"]`);
    await expect(card).toHaveAttribute('data-covers', 'false');

    await page.getByTestId(`os-act-substitute-${vacancyId}`).click();
    await panel.getByTestId('os-field-substitute').selectOption(person!.id);
    await fillDay(panel, 'os-field-since', officeDay(-5));
    await panel.getByTestId('os-field-paper').setInputFiles(A_PDF);
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    // Named, and still not covering: one line is missing and the card says which.
    await expect(card).toHaveAttribute('data-covers', 'false');
    await expect(page.getByTestId(`os-gap-${vacancyId}`)).toContainText(
      lacks.nameAr,
    );
    await expect(card).toContainText(person!.fullName);
  });

  test('item 9 — the clocks: the notice to the Central Bank with its paper, one extension, and somebody else’s record of the same notice is not overwritten', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openOffice(page, 'vacancies');
    // Twenty days vacant and fourteen to tell the Central Bank: the first term has passed.
    const notice = page.getByTestId(`os-clock-notice-${vacancyId}`);
    await expect(notice).toHaveAttribute('data-clock', 'PASSED');

    const panel = page.getByTestId('os-vacancy-panel');
    await page.getByTestId(`os-act-notice-${vacancyId}`).click();
    await fillDay(panel, 'os-field-noticeOn', officeDay(-2));
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel, 'no notice without its paper').toBeVisible();
    await panel.getByTestId('os-field-paper').setInputFiles(A_PDF);

    // Two people at once: the compliance officer records it while this panel is open.
    const other = await apiFor('compliance');
    try {
      const paper = await other.post('/office-vacancies/papers', {
        multipart: { file: A_PDF },
      });
      expect(paper.status()).toBe(201);
      const { documentId } = (await paper.json()) as { documentId: string };
      const first = await other.post(
        `/office-vacancies/${vacancyId}/central-bank-notice`,
        { data: { on: officeDay(-3), documentId } },
      );
      expect(first.status()).toBe(201);
    } finally {
      await other.dispose();
    }
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel.getByRole('alert').first()).toBeVisible({
      timeout: 30_000,
    });
    await panel.getByRole('button', { name: 'إغلاق' }).click();
    await page.reload();
    await settleLive(page);
    await expect(notice).toHaveAttribute('data-clock', 'DONE_LATE');

    // The extension: thirty-one days is refused by the box, thirty is recorded.
    await page.getByTestId(`os-act-extension-${vacancyId}`).click();
    await fillDay(panel, 'os-field-extensionOn', officeDay(-1));
    await panel.getByTestId('os-field-paper').setInputFiles(A_PDF);
    await panel.getByTestId('os-field-days').fill('31');
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel.getByTestId('os-field-days')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('os-field-days').fill('30');
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId(`os-extension-${vacancyId}`)).toContainText(
      '30',
    );
  });

  test('item 10 — while the post is vacant an act of the office shows art. 22/د, takes a reason and an acknowledgement, goes on and stands in the register; after ninety days it says so and the administrator’s bell counts it', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // A declaration covers five minutes of the same record, so each half has a record of its own.
    const [policy, second] = await certifiablePolicies(2);
    await signInLive(page, 'manager');
    await pressCertificate(page, policy);
    const dialog = page.getByTestId('vacancy-window');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByTestId('vacancy-window-article')).not.toBeEmpty();
    await expect(dialog).toContainText('إصدار شهادة تأمين');
    await expectNone(
      dialog.getByTestId('vacancy-window-after-term'),
      dialog.getByTestId('vacancy-window-posts'),
    );

    // Turning back does nothing, and an unticked box goes nowhere.
    await dialog.getByTestId('vacancy-window-back').click();
    await expect(dialog).toBeHidden();
    await pressCertificate(page, policy);
    await dialog.getByTestId('vacancy-window-reason').fill(DECLARED);
    await dialog.getByTestId('vacancy-window-go').click();
    await expect(
      dialog.getByTestId('vacancy-window-acknowledge'),
    ).toHaveAttribute('aria-invalid', 'true');
    const download = page.waitForEvent('download', { timeout: 60_000 });
    await dialog.getByTestId('vacancy-window-acknowledge').check();
    await dialog.getByTestId('vacancy-window-go').click();
    await download;
    await expect(dialog).toBeHidden();

    // A second vacancy, a hundred days old: the same window says the term has passed.
    const lineName = (await officeStaff()).vacancies.find(
      (v) => v.id === vacancyId,
    )!.lines[0].nameAr;
    await openOffice(page, 'vacancies');
    await openVacancyThroughTheScreen(page, 100, [lineName]);
    await pressCertificate(page, second);
    await expect(dialog.getByTestId('vacancy-window-after-term')).toHaveText(
      'بعد انقضاء المهلة',
      { timeout: 30_000 },
    );
    await dialog.getByTestId('vacancy-window-reason').fill(DECLARED_LATE);
    await dialog.getByTestId('vacancy-window-acknowledge').check();
    const late = page.waitForEvent('download', { timeout: 60_000 });
    await dialog.getByTestId('vacancy-window-go').click();
    await late;

    const register = await getJson<unknown>('compliance', '/declared-acts');
    expect(register.status).toBe(200);
    const text = JSON.stringify(register.body);
    expect(text).toContain(DECLARED);
    expect(text).toContain(DECLARED_LATE);
    expect(text).toContain('بعد انقضاء المهلة');

    const bell = await getJson<unknown>('officeAdmin', '/notifications');
    expect(bell.status).toBe(200);
    expect(JSON.stringify(bell.body)).toContain('staff_acts_after_term');

    // Somebody without the declaration's code cannot go on, whatever he may read.
    const claims = await apiFor('claims');
    try {
      const refused = await claims.post('/office-vacancies/declarations', {
        data: {
          act: 'ISSUE_CERTIFICATE',
          entity: 'Policy',
          entityId: second.id,
          reason: DECLARED,
          acknowledged: true,
        },
      });
      expect(refused.status()).toBe(403);
    } finally {
      await claims.dispose();
    }
  });

  test('item 9 — the post is filled with its paper, and the acts of the office ask nothing more', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await withdrawVacanciesMarked(`${MARK}: انتقل صاحب المركز قبل 100`);
    const [policy] = await certifiablePolicies(1);
    await signInLive(page, 'manager');
    await openOffice(page, 'vacancies');
    const person = (await officeStaff()).people[0];
    const panel = page.getByTestId('os-vacancy-panel');
    await page.getByTestId(`os-act-fill-${vacancyId}`).click();
    await fillDay(panel, 'os-field-filledOn', officeDay());
    await panel.getByTestId('os-field-filled-by').selectOption(person.id);
    await panel.getByTestId('os-field-paper').setInputFiles(A_PDF);
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('os-vacancies-past')).toContainText(
      person.fullName,
    );

    const download = page.waitForEvent('download', { timeout: 60_000 });
    await pressCertificate(page, policy);
    await download;
    await expect(page.getByTestId('vacancy-window')).toBeHidden();
  });

  test('item 11 — the minimum staff and the branches are counted beside what is asked, and a shortfall is declared on the compliance page', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'compliance');
    await openOffice(page, 'staff');
    await expect(page.getByTestId('os-figure-approved')).toContainText(/\d/u);
    await expect(page.getByTestId('os-figure-branches')).toContainText(/\d/u);
    const { body } = await getJson<{
      staff: { approvedShort: number; branchesShort: number };
    }>('compliance', '/office-staff');
    await throughTheRail(page, '/regulatory-compliance');
    const declared = page.getByTestId('staff-declarations');
    // Office A's officer is outside the office and two of his five conditions are not recorded.
    await expect(declared).toContainText('مسؤول حماية البيانات');
    for (const [gap, short] of [
      ['approved', body.staff.approvedShort],
      ['branches', body.staff.branchesShort],
    ] as const) {
      const line = declared.locator(`[data-staff-gap="${gap}"]`);
      if (short > 0) await expect(line).toBeVisible();
      else await expectNone(line, declared);
    }
  });

  test('items 12 and 13 — an outside officer is a name and papers, not an account; what is missing is declared until it is recorded, and each condition has its evidence', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'compliance');
    await openOffice(page, 'officer');
    const tab = page.getByTestId('os-officer');
    await expect(tab).toContainText('سامر النجار');
    const users = await getJson<unknown>('admin', '/admin/users');
    expect(users.status).toBe(200);
    expect(
      JSON.stringify(users.body),
      'no account is made for him',
    ).not.toContain('سامر النجار');

    const panel = page.getByTestId('os-officer-panel');
    const missing = 'إعلام وحدة حماية البيانات غير مسجَّل';
    if (
      await tab.getByTestId('os-officer-gaps').getByText(missing).isVisible()
    ) {
      await tab.getByTestId('os-officer-edit').click();
      await fillDay(panel, 'os-officer-unitNotifiedOn', officeDay(-1));
      await panel.getByTestId('os-officer-unit-notice').setInputFiles(A_PDF);
      await panel.getByTestId('os-officer-save').click();
      await expect(panel).toBeHidden({ timeout: 30_000 });
    }
    await expect(tab).not.toContainText(missing);

    await tab.getByTestId('os-condition-act-NO_CONFLICTING_DUTIES').click();
    await panel.getByTestId('os-condition-met').selectOption('yes');
    await panel
      .getByTestId('os-condition-evidence')
      .fill('إقرار خطي منه بأنه لا يعمل لدى وسيط آخر (تجريبي)');
    await panel.getByTestId('os-condition-paper').setInputFiles(A_PDF);
    await panel.getByTestId('os-officer-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await page.reload();
    await settleLive(page);
    await expect(tab).toContainText('إقرار خطي منه بأنه لا يعمل لدى وسيط آخر');
  });

  test('item 14 — naming the general manager as the officer still asks for the acknowledgement and the written reason first, and changes nothing without them', async () => {
    test.setTimeout(120_000);
    interface Designation {
      generalManagerName: string | null;
      dataProtectionOfficerName: string | null;
      acknowledgedAt: string | null;
    }
    const now = await getJson<Designation>(
      'officeAdmin',
      '/duty-segregation/dpo-designation',
    );
    expect(now.status).toBe(200);
    test.skip(
      now.body.generalManagerName === null || now.body.acknowledgedAt !== null,
      'the demo office has no general manager’s name, or was already asked for this person',
    );
    const api = await apiFor('officeAdmin');
    try {
      const asked = await api.patch('/duty-segregation/dpo-designation', {
        data: { dataProtectionOfficerName: now.body.generalManagerName },
      });
      expect(asked.status(), 'asked for the declaration first').toBe(422);
    } finally {
      await api.dispose();
    }
    const after = await getJson<Designation>(
      'officeAdmin',
      '/duty-segregation/dpo-designation',
    );
    expect(after.body.dataProtectionOfficerName).toBe(
      now.body.dataProtectionOfficerName,
    );
  });
});

test.describe('live — module 16: what was left from module 12', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('left 3 — an employee’s open customer requests go over in the same list and the same act as his claims', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Holder {
      id: string;
      fullName: string;
      openClaims: number;
      openRequests: number;
    }
    const holders = async () => {
      const { status, body } = await getJson<Holder[]>(
        'manager',
        '/claim-settings/open-claim-holders',
      );
      expect(status, 'the list of whoever holds open work').toBe(200);
      return body;
    };
    const taken = new Set((await holders()).map((h) => h.id));
    const people = await getJson<{ id: string }[]>(
      'manager',
      '/service-requests/assignable-users',
    );
    const free = people.body.find((u) => !taken.has(u.id));
    expect(free, 'somebody with nothing open in his name').toBeDefined();
    const [customer] = await freshCustomers(1);
    const api = await apiFor('manager');
    try {
      const made = await api.post('/service-requests', {
        data: {
          customerId: customer.id,
          requestType: 'copy',
          detail: `طلب تجريبي للتسليم ${STAMP}`,
          assignedToUserId: free!.id,
        },
      });
      expect(made.status()).toBe(201);
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'manager');
    await page.goto('/settings/claims');
    await settleLive(page);
    await openTab(page, 'handover');
    const card = page.getByTestId('claim-settings-handover');
    await card.getByTestId('claim-handover-from').selectOption(free!.id);
    await expect(card).toContainText('الطلبات: 1');
    await card.getByTestId('claim-handover-to').selectOption({ index: 1 });
    await card
      .getByTestId('claim-handover-reason')
      .fill('ترك العمل في المكتب (تجريبي).');
    await card.getByTestId('claim-handover-run').click();
    await expect(page.getByTestId('claim-settings-message')).toContainText(
      'الطلبات: 1',
      { timeout: 30_000 },
    );
    expect(
      (await holders()).some((h) => h.id === free!.id),
      'nothing is left in his name',
    ).toBe(false);
  });

  test('left 4 and 5 — `training.record` has its new name, and no office is shown a permission that does nothing', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const { status, body } = await getJson<unknown>(
      'officeAdmin',
      '/rbac/permissions',
    );
    expect(status).toBe(200);
    const codes = JSON.stringify(body);
    expect(codes).toContain('training.record');
    expect(codes).not.toContain('kyc.review.schedule');
    // The name as somebody without the code reads it.
    await signInLive(page, 'sales');
    await page.goto('/training');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(
      'يسجّل دورة تدريبية لموظف',
    );
  });

  test('left 6 — the main act of the complaints and the customer-requests forms is the main button', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/complaints');
    await page.getByTestId('complaint-new').click();
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'تسجيل الشكوى' }),
    ).toHaveAttribute('data-variant', 'primary');
    await page.keyboard.press('Escape');
    await throughTheRail(page, '/service-requests');
    await page.getByRole('button', { name: /طلب/u }).first().click();
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'تسجيل الطلب' }),
    ).toHaveAttribute('data-variant', 'primary');
  });
});
