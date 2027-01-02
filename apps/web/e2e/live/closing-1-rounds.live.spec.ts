import { expect, test, type Page } from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_B,
  liveAccessToken,
  liveEmail,
  liveStackReason,
  signInLive,
} from '../support/live';
import type { LiveActor } from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import { read, send, shoot as shootInto } from '../support/module-7-live';
import { openDropdown } from '../support/pick';

/**
 * CLOSING STAGE 1 — what the office repeats for its privacy programme, and who may do what in it: one act per
 * numbered item, each as the role that holds its code and from its own menu. ⛔ No request is intercepted.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const FAMILY = `المناصير ${STAMP}`;

const shoot = (page: Page, name: string) =>
  shootInto(page, name, 'closing-1');

interface LiveUser {
  id: string;
  email: string;
  employeeId: string | null;
}
async function everyUser(): Promise<LiveUser[]> {
  const all: LiveUser[] = [];
  for (let page = 0; ; page += 1) {
    const { users, total } = await read<{ users: LiveUser[]; total: number }>(
      'admin',
      `/admin/users?page=${page}`,
    );
    all.push(...users);
    if (users.length === 0 || all.length >= total) return all;
  }
}
let departmentId = '';
let salesEmployeeId = '';

test.describe.serial('closing stage 1, the rounds and the access', () => {
  test.beforeAll(async () => {
    test.setTimeout(180_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, reason ?? '');

    // A manager asks for the employees of his own department, and the demo's manager has none recorded.
    const users = await everyUser();
    const employeeOf = (actor: LiveActor) => {
      const found = users.find((u) => u.email === liveEmail(actor));
      expect(found?.employeeId, `the HR record of ${actor}`).toBeTruthy();
      return found!.employeeId!;
    };
    const departments = await read<{ id: string }[]>(
      'admin',
      '/admin/departments',
    );
    departmentId = departments[0]!.id;
    salesEmployeeId = employeeOf('sales');
    for (const id of [employeeOf('manager'), salesEmployeeId]) {
      await send('admin', `/employees/${id}`, { departmentId }, 'patch');
    }
  });

  test('item 1 — a round with a fault is recorded, and stands in its history', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/privacy-rounds');
    const round = page.locator('[data-round="CABINET_INSPECTION"]');
    await expect(round).toContainText('خزائن');
    await round.getByTestId('round-record-CABINET_INSPECTION').click();
    const panel = page.getByTestId('round-panel');
    await panel.getByTestId('check-result').selectOption('FAULT_FOUND');
    await panel
      .getByTestId('check-note')
      .fill(`خزانة المطالبات بلا قفل ${STAMP}`);
    await panel.getByTestId('round-action').fill('رُكّب قفل جديد');
    await panel.getByTestId('round-save').click();
    await expect(page.getByTestId('round-saved')).toBeVisible();
    await expect(round).toContainText('فيها خلل');
    await shoot(page, 'rounds');
    await round.getByTestId('round-history-CABINET_INSPECTION').click();
    await expect(page.getByTestId('round-history')).toContainText(STAMP);
    await shoot(page, 'rounds-history');
  });

  test('item 2 — a sample is drawn, and what it picked is checked', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/privacy-rounds');
    await page.getByRole('tab', { name: 'عيّنة النماذج' }).click();
    await expect(page.getByTestId('sample-question')).toContainText(
      'لا تقل عن 5 نماذج',
    );
    await page.getByRole('tab', { name: 'عيّنة المشاركة' }).click();
    const before = await read<{ mayDraw: boolean }>(
      'dpo',
      '/privacy-rounds/samples?kind=DATA_SHARES&page=0',
    );
    // A second run on one database finds this period's sample drawn already.
    if (before.mayDraw) await page.getByTestId('sample-draw').click();
    const sample = page.locator('[data-sample]').first();
    await expect(sample).toBeVisible();
    await expect(page.getByTestId('sample-draw')).toBeHidden();
    const check = sample.getByRole('button', { name: 'افحص' }).first();
    await check.click();
    const panel = page.getByTestId('sample-check-panel');
    await panel.getByTestId('check-result').selectOption('IN_ORDER');
    await panel.getByTestId('sample-check-save').click();
    await expect(panel).toBeHidden();
    await expect(sample).toContainText('فحصها');
    await expect(page.getByTestId('sample-clean')).toContainText('%');
    await shoot(page, 'rounds-sample');
  });

  test('item 3 — a permission is given until a day, reaches its person’s bell, and is ended', async ({
    page,
    browser,
  }) => {
    await signInLive(page, 'admin');
    await throughTheRail(page, '/access-requests');
    await page.getByRole('tab', { name: 'الصلاحيات المؤقتة' }).click();
    await page.getByTestId('temporary-give').click();
    const panel = page.getByTestId('temporary-give-panel');
    const sales = (await everyUser()).find(
      (u) => u.email === liveEmail('sales'),
    )!;
    await panel.getByTestId('temporary-person').selectOption(sales.id);
    const list = await openDropdown(panel.getByTestId('access-permissions'));
    await list.locator('[data-pick-option="invoice.cancel"]').click();
    await page.keyboard.press('Escape');
    await fillDay(panel, 'access-until', officeDay(7));
    await panel.getByTestId('access-reason').fill(`تغطية غياب زميل ${STAMP}`);
    await shoot(page, 'access-temporary-give');
    await panel.getByTestId('temporary-give-save').click();
    await expect(page.getByTestId('temporary-given')).toBeVisible();

    const other = await browser.newContext();
    try {
      const hers = await other.newPage();
      await signInLive(hers, 'sales');
      await hers.getByRole('button', { name: /^الإشعارات/ }).click();
      await expect(
        hers.getByTestId('notif-temporary-invoice.cancel'),
      ).toContainText('حتى');
    } finally {
      await other.close();
    }

    const row = page.locator('[data-temporary]', { hasText: STAMP });
    await row.getByRole('button', { name: 'أنهِها الآن' }).click();
    await page
      .getByTestId('temporary-end-dialog')
      .getByRole('button', { name: 'أنهِها الآن' })
      .click();
    await expect(row).toContainText('أنهاها');
    await shoot(page, 'access-temporary');
  });

  test('item 4 — a manager asks from the employee’s page, and whoever manages the users gives it', async ({
    page,
    browser,
  }) => {
    await signInLive(page, 'manager');
    await page.goto(`/employees/${salesEmployeeId}`);
    await page.getByTestId('employee-ask-access').click();
    const panel = page.getByTestId('access-ask-panel');
    await expect(panel.getByTestId('access-employee')).toHaveValue(
      salesEmployeeId,
    );
    await panel.getByTestId('access-what').selectOption('PERMISSIONS');
    const list = await openDropdown(panel.getByTestId('access-permissions'));
    await list.locator('[data-pick-option="claim.followup.manage"]').click();
    await page.keyboard.press('Escape');
    await fillDay(panel, 'access-until', officeDay(5));
    await panel.getByTestId('access-reason').fill(`متابعة مطالبتين ${STAMP}`);
    await shoot(page, 'access-ask');
    await panel.getByTestId('access-ask-save').click();
    await expect(page.getByTestId('access-request-sent')).toBeVisible();

    const other = await browser.newContext();
    try {
      const admins = await other.newPage();
      await signInLive(admins, 'admin');
      await throughTheRail(admins, '/access-requests');
      const request = admins.locator('[data-request]', { hasText: STAMP });
      await request.getByRole('button', { name: 'أعطه ما طُلب' }).click();
      await admins.getByTestId('access-answer-save').click();
      await expect(request).toBeHidden();
    } finally {
      await other.close();
    }
    await page.reload();
    await page.getByRole('tab', { name: /^أُعطي/ }).click();
    await expect(
      page.locator('[data-request]', { hasText: STAMP }),
    ).toContainText('أجاب');
  });

  test('item 4 — an employee recorded today waits for his access until somebody looks', async ({
    page,
  }) => {
    await send('admin', '/employees', {
      givenName: 'خالد',
      fatherName: 'سليم',
      grandfatherName: 'داود',
      familyName: FAMILY,
      nationalId: `9${STAMP}`,
      position: 'موظف مبيعات',
      departmentId,
      hireDate: officeDay(0),
    });
    await signInLive(page, 'admin');
    await throughTheRail(page, '/access-requests');
    await page.getByRole('tab', { name: 'موظفون ينتظرون صلاحياتهم' }).click();
    const person = page.locator('[data-staff-change]', { hasText: FAMILY });
    await expect(person).toContainText('انضمّ إلى');
    await expect(
      person.getByRole('link', { name: 'افتح له حساباً' }),
    ).toBeVisible();
    await shoot(page, 'access-waiting');
    await person.getByRole('button', { name: 'صلاحياته كما يجب' }).click();
    await expect(person).toBeHidden();
  });

  // ⚠️ OFFICE B: the reviewers of the first office are accounts of `db:seed`, which no act signs in as.
  test('item 5 — a review is closed once every person in it is decided on', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const call = async <T>(
      actor: LiveActor,
      method: 'GET' | 'POST',
      path: string,
      body?: object,
    ) => {
      const res = await page.request.fetch(`${LIVE_API_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${await liveAccessToken(actor, LIVE_ORG_SLUG_B)}`,
        },
        ...(body ? { data: body } : {}),
      });
      return (await res.json()) as T;
    };
    const cycle = await call<{ id: string }>(
      'admin',
      'POST',
      '/access-recertification/cycles',
      { cycleLabel: `مراجعة ${STAMP}` },
    );
    const early = await call<{ code: string }>(
      'dpo',
      'POST',
      `/access-recertification/cycles/${cycle.id}/close`,
      {},
    );
    expect(early.code).toBe('ACCESS_REVIEW_HAS_OPEN_ITEMS');

    await signInLive(page, 'dpo', { orgSlug: LIVE_ORG_SLUG_B });
    await throughTheRail(page, '/access-recertification');
    const card = page.locator(`[data-cycle="${cycle.id}"]`);
    await expect(card).toContainText('لم يُقرَّر بعد في');
    await expect(
      card.getByRole('button', { name: 'أقفل الدورة' }),
    ).toBeHidden();

    for (const reviewer of [
      'manager',
      'managerApprover',
      'compliance',
    ] as const) {
      const items = await call<
        { id: string; cycleId: string; decision: string | null }[]
      >(reviewer, 'GET', '/access-recertification/items');
      for (const item of items) {
        if (item.cycleId !== cycle.id || item.decision) continue;
        await call(
          reviewer,
          'POST',
          `/access-recertification/items/${item.id}/decision`,
          { decision: 'confirmed' },
        );
      }
    }

    await page.reload();
    await card.getByRole('button', { name: 'أقفل الدورة' }).click();
    const panel = page.getByTestId('cycle-close-panel');
    await panel.getByTestId('cycle-summary').fill('لم يتغيّر شيء');
    await shoot(page, 'access-review-close');
    await panel.getByTestId('cycle-close-save').click();
    await expect(card).toContainText('مقفلة');
    await expect(card).toContainText('لم يتغيّر شيء');
  });
});
