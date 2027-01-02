import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNone, shellPiecesOutsideWindow } from '../support/anchored';
import { A_PDF, apiFor, getJson } from '../support/broker-relations-live';
import {
  liveEmail,
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
  type LiveActor,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { pickByName } from '../support/pick';

/**
 * MODULE 11 — WHAT WAS LEFT FROM MODULE 16 (OWNER DECISION 239), on the real api.
 *
 * Nothing here intercepts a request. The api is asked directly to prepare a record and to prove
 * what was written; every act of the item itself is done on the screen.
 *
 * ⚠️ The employee who leaves is this file's OWN: module 16's act hands over the demo leaver, and
 * an act that took him first would leave that one with nothing to do.
 *
 * Pictures go to `docs/screens/module-11/` only when `MODULE_11_PICTURES=1`.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-11');
const STAMP = Date.now().toString(36);
const FAMILY = `الخلف${STAMP}`;
const TWIN = `التوأم${STAMP}`;
const REASON = 'ينتقل إلى عمل آخر نهاية هذا الشهر.';

let leaver = { employeeId: '', userId: '' };
let requestId = '';

async function send<T>(
  actor: LiveActor,
  route: string,
  data: object,
): Promise<T> {
  const api = await apiFor(actor);
  try {
    const res = await api.post(route, { data });
    const text = await res.text();
    expect(res.status(), `POST ${route}: ${text}`).toBeLessThan(300);
    return (text === '' ? null : JSON.parse(text)) as T;
  } finally {
    await api.dispose();
  }
}
async function read<T>(actor: LiveActor, route: string): Promise<T> {
  const { status, body } = await getJson<T>(actor, route);
  expect(status, `GET ${route}`).toBe(200);
  return body;
}

/** The screen at both widths: nothing off its side, and its picture when pictures are asked for. */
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
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `«${name}» at ${String(width)} is wider than its window`,
    ).toBeLessThanOrEqual(1);
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== 'running'),
    );
    if (process.env.MODULE_11_PICTURES === '1') {
      await page.screenshot({
        path: path.join(OUT, `left-from-16-${name}-${String(width)}.jpg`),
        type: 'jpeg',
        quality: 60,
        fullPage: true,
      });
    }
  }
}

async function openEmployee(page: Page, tab: string): Promise<void> {
  await page.goto(`/employees/${leaver.employeeId}?tab=${tab}`);
  await settleLive(page);
}

test.describe('live — module 11: what was left from module 16', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);

    // One after the other: three at once are three sign-ins of one account with one code.
    const roles = await read<{ id: string; name: string }[]>(
      'admin',
      '/rbac/roles',
    );
    const departments = await read<{ id: string }[]>(
      'admin',
      '/admin/departments',
    );
    const branches = await read<{ id: string }[]>('admin', '/admin/branches');
    const role = roles.find((r) => r.name === 'SALES_RELATIONSHIP_OFFICER');
    expect(role, 'the sales role').toBeDefined();
    const email = `leaver.m11.${STAMP}@office-a.ibms.internal`;
    await send('admin', '/admin/users', {
      email,
      // Nobody signs in as this person: the value is random and kept nowhere.
      password: `${crypto.randomUUID()}aA1!`,
      roleIds: [role!.id],
      departmentId: departments[0].id,
      branchId: branches[0].id,
      languagePreference: 'AR',
      employee: {
        givenName: 'نادر',
        familyName: FAMILY,
        nationalId: liveNationalNumber(),
        position: 'منسّق ملفات',
        hireDate: '2023-04-02',
      },
    });
    const { users } = await read<{
      users: { id: string; email: string; employeeId: string | null }[];
    }>('admin', '/admin/users');
    const made = users.find((u) => u.email === email);
    expect(made?.employeeId, 'the employee who will leave').toBeTruthy();
    leaver = { employeeId: made!.employeeId!, userId: made!.id };
  });

  test('two customers of one name — told apart by number, birth year and the last four; whoever may not read the file sees the numbers alone', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const twins: { id: string; number: string; last: string }[] = [];
    for (const [last, dateOfBirth] of [
      ['4471', '1980-05-01'],
      ['4472', '1991-02-03'],
    ]) {
      const { id } = await send<{ id: string }>('sales', '/customers', {
        customerType: 'INDIVIDUAL',
        givenName: 'سامر',
        familyName: TWIN,
        nationality: 'JO',
        nationalId: `${liveNationalNumber().slice(0, 6)}${last}`,
        dateOfBirth,
        contactPhone: '+962790000048',
        contactEmail: `twin.${last}.${STAMP}@example.test`,
        languagePreference: 'AR',
      });
      const found = await read<{ id: string; customerNumber: number }[]>(
        'sales',
        `/customers/search?q=${encodeURIComponent(TWIN)}`,
      );
      const row = found.find((r) => r.id === id);
      twins.push({ id, number: String(row?.customerNumber), last });
    }
    const [one, two] = twins;
    const option = (id: string) =>
      page.locator(`[data-entity-search-option="${id}"]`);
    const openBox = async (): Promise<Locator> => {
      await throughTheRail(page, '/dsr');
      await page.getByTestId('dsr-new').click();
      return page
        .getByTestId('dsr-form')
        .locator('[data-entity-search-term="dataSubject"]');
    };

    await signInLive(page, 'sales');
    await throughTheRail(page, '/customers');
    const search = page.getByPlaceholder('الاسم أو رقم العميل');
    await search.fill(one.number);
    await search.press('Enter');
    await expect(page.locator(`[data-customer-number="${one.id}"]`)).toHaveText(
      one.number,
      { timeout: 30_000 },
    );
    await search.fill(TWIN);
    await search.press('Enter');
    await expect(page.locator(`[data-customer-number="${two.id}"]`)).toHaveText(
      two.number,
      { timeout: 30_000 },
    );
    await atBothWidths(page, 'customers');

    await page.goto(`/customers/${one.id}`);
    await settleLive(page);
    await expect(page.locator(`[data-customer-number="${one.id}"]`)).toHaveText(
      one.number,
    );

    let box = await openBox();
    await box.fill(TWIN);
    await expect(option(one.id)).toContainText(`العميل رقم ${one.number}`);
    await expect(option(one.id)).toContainText('مواليد 1980');
    await expect(option(one.id)).toContainText(one.last);
    await expect(option(two.id)).toContainText('مواليد 1991');
    await expect(option(two.id)).toContainText(two.last);
    await atBothWidths(page, 'customer-box');

    await page.context().clearCookies();
    await signInLive(page, 'claims');
    box = await openBox();
    await box.fill(TWIN);
    await expect(option(one.id)).toContainText(`العميل رقم ${one.number}`);
    await expect(option(two.id)).toContainText(`العميل رقم ${two.number}`);
    await expect(option(one.id)).not.toContainText('مواليد');
    await expect(option(one.id)).not.toContainText(one.last);

    // For the leaving act: one request over his data, in the name of who is about to leave.
    const request = await send<{ id: string }>('sales', '/dsr', {
      customerId: one.id,
      type: 'ACCESS',
      intakeChannel: 'IN_PERSON',
      requestText: 'يطلب نسخة من بياناته',
    });
    requestId = request.id;
    await send('dpo', `/dsr/${requestId}/assign`, {
      dpoHandlerUserId: leaver.userId,
    });
  });

  test('the employee’s file — the title is emptied, and a paper is added twice to an entry saved without one', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openEmployee(page, 'identity');
    await page.getByTestId('correct-employee-open').click();
    // The office's list takes the place of the written box when it arrives.
    await expect(page.locator('[data-job-title-written]')).toBeHidden();
    await page
      .getByTestId('correct-position')
      .selectOption({ label: 'بلا مسمّى' });
    await page.getByTestId('correct-employee-save').click();
    await expect(page.getByTestId('correct-employee-form')).toBeHidden({
      timeout: 30_000,
    });
    expect(
      (
        await read<{ position: string | null }>(
          'manager',
          `/employees/${leaver.employeeId}`,
        )
      ).position,
    ).toBeNull();

    await openEmployee(page, 'fitness');
    const file = page.getByTestId('employee-fitness');
    await file.getByTestId('fitness-open-qualification').click();
    const panel = page.getByTestId('fitness-qualification-panel');
    await panel.getByTestId('qualification-level').selectOption('BACHELOR');
    await panel.getByTestId('qualification-subject').fill('إدارة التأمين');
    await panel
      .getByTestId('qualification-issuer')
      .fill('جامعة تجريبية (وهمية)');
    await panel.getByTestId('qualification-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(
      file.locator('[data-gap="QUALIFICATION_PAPER"]'),
    ).toBeVisible();

    const add = page.getByTestId('fitness-add-paper-panel');
    for (const round of [1, 2]) {
      await file
        .getByTestId('fitness-qualifications')
        .locator('[data-testid^="fitness-add-paper-"]')
        .click();
      await add.getByTestId('fitness-add-paper-file').setInputFiles(A_PDF);
      await add.getByTestId('fitness-add-paper-save').click();
      await expect(add).toBeHidden({ timeout: 30_000 });
      await expect(
        file
          .getByTestId('fitness-qualifications')
          .locator('[data-testid^="qualification-file-"]'),
      ).toHaveCount(round);
    }
    await expect(file.locator('[data-gap="QUALIFICATION_PAPER"]')).toBeHidden();
    await atBothWidths(page, 'late-paper');
  });

  test('leaving — an obligation and a request over a customer’s data go each to a holder of its permission; the request keeps its days, and the account closes with them', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    expect(requestId, 'the request the first act prepared').not.toBe('');
    await send('compliance', '/compliance-calendar', {
      obligationName: `التزام تجريبي ${STAMP}`,
      ownerUserId: leaver.userId,
      dueDate: '2027-06-30',
    });
    const clock = async () => {
      const { receivedAt, slaDueAt } = await read<{
        receivedAt: string;
        slaDueAt: string;
      }>('dpo', `/dsr/${requestId}`);
      expect(slaDueAt, 'the request has a last day').toBeTruthy();
      return { receivedAt, slaDueAt };
    };
    const before = await clock();

    await signInLive(page, 'manager');
    await openEmployee(page, 'leaving');
    const tab = page.getByTestId('employee-leaving');
    for (const kind of ['calendarItems', 'dataSubjectRequests']) {
      await expect(tab.locator(`[data-leaving-kind="${kind}"]`)).toBeVisible();
    }
    // Pressed empty first: each kind says its colleague is missing.
    await tab.getByTestId('leaving-reason').fill(REASON);
    await tab.getByTestId('leaving-submit').click();
    await expect(tab.locator('#leaving-to-calendarItems-error')).toBeVisible();
    await expect(
      tab.locator('#leaving-to-dataSubjectRequests-error'),
    ).toBeVisible();

    const { users } = await read<{
      users: { id: string; email: string; fullName: string }[];
    }>('admin', '/admin/users');
    const named = (actor: LiveActor) =>
      users.find((u) => u.email === liveEmail(actor))!;
    await pickByName(
      tab.getByTestId('leaving-to-calendarItems'),
      named('compliance').fullName,
    );
    await pickByName(
      tab.getByTestId('leaving-to-dataSubjectRequests'),
      named('dpo').fullName,
    );
    await tab.getByTestId('leaving-close-account').check();
    await atBothWidths(page, 'leaving');
    await tab.getByTestId('leaving-submit').click();
    await expect(tab.getByTestId('leaving-nothing')).toBeVisible({
      timeout: 30_000,
    });
    await expect(tab.getByTestId('leaving-history')).toContainText(REASON);

    const after = await read<{ total: number; account: { isActive: boolean } }>(
      'manager',
      `/employees/${leaver.employeeId}/leaving`,
    );
    expect([after.total, after.account.isActive]).toEqual([0, false]);
    expect(await clock(), 'the request’s days did not move').toEqual(before);
  });

  test('durations — a minimum is said and kept, and the office changes the days of the staff alert', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const rows = await read<
      {
        id: string;
        processType: string;
        durationValue: number;
        status: string;
      }[]
    >('manager', '/sla/policies');
    const row = (processType: string) =>
      rows.find((r) => r.processType === processType && r.status === 'ACTIVE')!;
    const kept = row('refused_import_row');
    const alert = row('staff_approval_expiry_alert');

    await signInLive(page, 'manager');
    await throughTheRail(page, '/sla-policies');
    const save = page
      .locator('main')
      .getByRole('button', { name: 'حفظ', exact: true })
      .and(page.locator(':enabled'));
    await expect(
      page.locator(`[data-sla-duration-floor="${kept.id}"]`),
    ).toContainText('30');
    const box = page.locator(`[data-sla-duration="${kept.id}"]`);
    await box.fill('29');
    await save.click();
    await expect(page.locator('main')).toContainText(
      'هذه المدة يمكن إطالتها ولا يمكن تقصيرها',
    );
    await atBothWidths(page, 'durations');
    await box.fill(String(kept.durationValue));

    const days = page.locator(`[data-sla-duration="${alert.id}"]`);
    for (const value of [alert.durationValue + 1, alert.durationValue]) {
      await days.fill(String(value));
      await save.click();
      await expect
        .poll(
          async () =>
            (
              await read<{ id: string; durationValue: number }[]>(
                'manager',
                '/sla/policies',
              )
            ).find((r) => r.id === alert.id)?.durationValue,
          { timeout: 30_000 },
        )
        .toBe(value);
      // The list is read again after a save, and only then does the next figure stay in its box.
      await expectNone(save, days);
    }
  });

  test('operations that need two people — the settlement of a claim is not among them any more', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'admin');
    await throughTheRail(page, '/settings/roles');
    const table = page.locator('[data-duty-segregation]');
    // Nineteen until module 14 added the cancellation of a voucher and an entry written by hand,
    // and the closing stage a carried premium that the office pays the insurer itself.
    await expect(table).toContainText('اثنتان وعشرون عملية');
    await expect(table.locator('[data-duty-row]')).toHaveCount(22);
    await expectNone(
      table.locator('[data-permission-name="claim.settle.second-approve"]'),
      table,
    );
    await atBothWidths(page, 'two-person-operations');
  });
});
