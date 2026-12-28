import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
} from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { openDropdown } from '../support/pick';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';

/**
 * MODULE 16 — THE FOUR CHECKS OF 28 DECEMBER, asked of every module from now on. Each hid a fault
 * that more than three hundred green acts did not show:
 *
 *   an office registered TODAY, not one that existed when a migration ran;
 *   an OLD session — the act is done after the step-up limit has passed;
 *   an office that declared COMBINED duties, with one person;
 *   the api's own LOG — nothing about a customer in it, addresses included.
 *
 * On the real api, and nothing here intercepts a request.
 */

const STAMP = Date.now().toString(36);

async function bearer(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

/** The answer, or the failure with what the api said. */
async function ok<T>(
  answer: ReturnType<APIRequestContext['post']>,
  what: string,
): Promise<T> {
  const res = await answer;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

test.describe('live — module 16: the four checks of 28 December', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('an office registered today, one person, combined duties, an old session: titles, a vacancy and the officer are recorded through the screens', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await bearer(office.accessToken);
    let selfEmployeeId = '';
    try {
      // A new office is born with one role that holds none of this module's codes: its only person
      // builds a role from the matrix and takes it, which is what a real one does first.
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'SOLE_PERSON',
            nameAr: 'صاحب المكتب',
            nameEn: 'Sole person',
            permissionCodes: [
              'job-title.manage',
              'employee.read',
              'employee.create',
              'employee.update',
              'employee.fitness.read',
              'employee.fitness.manage',
              'employee.hand-over',
              'office-vacancy.read',
              'office-vacancy.manage',
              'declared-act.staff-vacancy.declare',
              'dpo-officer.read',
              'dpo-officer.manage',
              'retention-schedule.read',
              'internal-controls.view',
            ],
          },
        }),
        'POST /rbac/roles',
      );
      await ok(
        api.post(`/admin/users/${office.administratorUserId}/roles`, {
          data: { roleId: role.id },
        }),
        'POST /admin/users/:id/roles',
      );
      await ok(
        api.patch('/duty-segregation/mode', {
          data: {
            mode: 'COMBINED',
            reason: 'موظف واحد في المكتب يقوم بكل الأعمال (تجريبي).',
          },
        }),
        'PATCH /duty-segregation/mode',
      );
      // One minute, so the session of this act is old while the act is done.
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      const self = await ok<{ id: string }>(
        api.post('/employees', {
          data: {
            givenName: 'لارا',
            familyName: `المكتب${STAMP}`,
            nationalId: `98${String(Date.now()).slice(-8)}`,
            position: 'صاحبة المكتب',
            hireDate: officeDay(-1),
            userId: office.administratorUserId,
          },
        }),
        'POST /employees',
      );
      selfEmployeeId = self.id;

      // What a migration gave to the offices that existed, a new office holds as well.
      const table = await ok<unknown>(
        api.get('/retention-schedule'),
        'GET /retention-schedule',
      );
      expect(JSON.stringify(table)).toContain('الشكاوى');
    } finally {
      await api.dispose();
    }

    const signedInAt = Date.now();
    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);

    await page.reload();
    await settleLive(page);

    // Its own job title, on an empty list.
    await throughTheRail(page, '/settings/job-titles');
    await page.getByTestId('job-title-new').click();
    const titlePanel = page.getByTestId('job-title-panel');
    await titlePanel.getByTestId('job-title-name-ar').fill('مدير المكتب');
    await titlePanel.getByTestId('job-title-save').click();
    await expect(titlePanel).toBeHidden({ timeout: 30_000 });
    await expect(
      page.locator('[data-job-title]').filter({ hasText: 'مدير المكتب' }),
    ).toHaveCount(1);

    // The minimum staff is counted for an office that has one person.
    await throughTheRail(page, '/office-staff');
    await openTab(page, 'staff');
    await expect(page.getByTestId('os-figure-approved')).toContainText(/\d/u);

    // Its first vacancy, with the clocks the register gives every office.
    await openTab(page, 'vacancies');
    await page.getByTestId('os-vacancy-new').click();
    const panel = page.getByTestId('os-vacancy-panel');
    await panel.getByTestId('os-field-post').selectOption('BUSINESS_MANAGER');
    await fillDay(panel, 'os-field-vacantSince', officeDay(-3));
    const lines = await openDropdown(panel.getByTestId('os-field-lines'));
    await lines.locator('[data-pick-option]').first().click();
    await panel
      .getByTestId('os-field-reason')
      .fill('لم يُعيَّن مدير للأعمال التأمينية بعد (تجريبي).');
    await panel.getByTestId('os-vacancy-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(page.locator('[data-vacancy]')).toHaveCount(1);

    // Its officer, who is the one person himself.
    await openTab(page, 'officer');
    await page.getByTestId('os-officer-new').click();
    const officer = page.getByTestId('os-officer-panel');
    await officer.getByTestId('os-officer-placement').selectOption('OUTSIDE');
    await officer.getByTestId('os-officer-fullName').fill('رنا الخالدي');
    await fillDay(officer, 'os-officer-startedOn', officeDay(-1));
    await officer.getByTestId('os-officer-save').click();
    await expect(officer).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('os-officer-gaps')).toBeVisible();

    // Saved, left and come back to.
    await page.reload();
    await settleLive(page);
    await expect(page.getByTestId('os-officer')).toContainText('رنا الخالدي');

    // And the only person cannot leave the office with nobody able to sign in.
    await page.goto(`/employees/${selfEmployeeId}?tab=leaving`);
    await settleLive(page);
    const leaving = page.getByTestId('employee-leaving');
    await expect(leaving).toBeVisible();
    const again = await bearer(office.accessToken);
    try {
      const refused = await again.post(
        `/employees/${selfEmployeeId}/leaving/hand-over`,
        {
          data: {
            toUserId: office.administratorUserId,
            reason: 'لا أحد غيره في المكتب.',
            closeAccount: true,
          },
        },
      );
      expect(refused.ok(), 'the last administrator left').toBe(false);
    } finally {
      await again.dispose();
    }
  });

  test('an office that declared combined duties: what it declared is counted as declared, and is not a violation', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const api = await bearer(await liveAccessToken('manager', LIVE_ORG_SLUG_C));
    try {
      const declared = await ok<{ rows: unknown[] }>(
        api.get('/internal-controls/combined-duty-acts'),
        'GET combined-duty-acts',
      );
      // One person did both halves of everything here: a pass over an empty register is none.
      expect(declared.rows.length).toBeGreaterThan(10);
      const audit = await ok<{ violations: unknown[] }>(
        api.get('/internal-controls/self-approval-audit'),
        'GET self-approval-audit',
      );
      expect(audit.violations).toEqual([]);
    } finally {
      await api.dispose();
    }
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await throughTheRail(page, '/internal-controls');
    await openTab(page, 'declared');
    await expect(page.getByTestId('declared-acts')).toBeVisible();
    await expect(page.getByTestId('declared-row').first()).toBeVisible();
  });

  test('the api’s log names no customer: not his name, his number, his e-mail or his telephone, whatever was typed into a search', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Row {
      id: string;
      legalName: string;
      contactPhone?: string | null;
      contactEmail?: string | null;
    }
    const { body } = await getJson<{ items: Row[] }>(
      'sales',
      '/customers?pageSize=100',
    );
    expect(body.items.length).toBeGreaterThan(5);
    const [first] = body.items;
    const mark = `باحث${STAMP}`;

    // Typed on the screen, and in the shapes an employee types.
    await signInLive(page, 'sales');
    await throughTheRail(page, '/customers');
    for (const typed of [
      first.legalName,
      mark,
      '9907654321',
      '+962799000111',
      'nobody.here@example.test',
    ]) {
      const box = page.locator('main input[name="search"]').first();
      await box.fill(typed);
      const answered = page.waitForResponse(
        (r) =>
          r.url().includes('/customers?') && r.request().method() === 'GET',
      );
      await box.press('Enter');
      await answered;
    }

    const log = readFileSync(
      join(process.env.TMPDIR ?? '/tmp', 'ibms-live-api.log'),
      'utf8',
    );
    // The searches ARE in the log, by their path: an empty log would pass for nothing.
    expect(log).toMatch(/\/customers\?[a-zA-Z&=0-9]*search/u);
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    const leaked = [
      ...body.items.flatMap((c) => [
        c.legalName,
        c.contactPhone ?? '',
        c.contactEmail ?? '',
      ]),
      mark,
      '9907654321',
      '962799000111',
      'nobody.here@example.test',
    ].filter((value) => value.length > 5 && readable.includes(value));
    expect(leaked.length, 'values about a customer in the api’s log').toBe(0);
  });
});
