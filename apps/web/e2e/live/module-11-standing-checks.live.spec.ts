import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
  signInProviderLive,
} from '../support/live';
import { A_PDF, getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { officeDay, throughTheRail } from '../support/module-16-live';
import { reveal, revealAndFill } from '../support/wizard';
import { identityPanel, proveIdentity } from '../support/module-11-identity';

/**
 * MODULE 11 — THE FOUR STANDING CHECKS (OWNER DECISION 237):
 *
 *   an office registered TODAY, on the provider's own screen;
 *   an OLD session — an erasure is approved after the limit for the second proof has passed;
 *   an office that declared COMBINED duties, with one person;
 *   the api's own LOG — nothing about a customer in it.
 *
 * On the real api, and nothing here intercepts a request. The first act carries the second and the
 * third too: a new office has one person, and his session is old by the time he approves.
 */

const STAMP = Date.now().toString(36);
const SOLE_REASON = 'موظف واحد في المكتب يقوم بكل الأعمال (تجريبي).';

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

/** The provider's operator fills the eight steps of the registration and presses the last button. */
async function registerOnTheProviderScreen(
  page: Page,
  { run, legalNameAr }: { run: string; legalNameAr: string },
): Promise<string> {
  await signInProviderLive(page);
  await page.goto('/provider-register-office');
  await settleLive(page);
  const upper = run.toUpperCase();
  const typed: Record<string, string> = {
    code: `WO${upper}`.slice(0, 40),
    legalNameAr,
    legalName: `Walk Brokerage ${run}`,
    nationalEstablishmentNo: `NO${upper}`,
    commercialRegistrationNo: `CO${upper}`,
    taxNumber: `TO${upper}`,
    licenseNumber: `تجريبي/${run}`,
    licenseIssuedAt: '2026-03-01',
    licenseExpiresAt: '2028-12-31',
    address: 'عمّان، شارع الجامعة',
    phone: '+962790000000',
    email: `office.${run}@example.test`,
    generalManagerName: 'مدير المكتب التجريبي',
    complianceOfficerName: 'مسؤول الامتثال التجريبي',
    complianceOfficerEmail: `compliance.${run}@example.test`,
    piPolicyNumber: `PI${upper}`,
    piCoverageLimit: '250000.000',
    piExpiresAt: '2028-12-31',
    iban: 'JO94CBJO0010000000000131000302',
    subdomain: `wo${run}`,
  };
  for (const [field, value] of Object.entries(typed)) {
    await revealAndFill(page, page.locator(`[data-field="${field}"]`), value);
  }
  for (const field of [
    'legalFormId',
    'licensingAuthorityId',
    'countryId',
    'cityId',
    'bankId',
    'currencyId',
    'piInsurerName',
  ]) {
    const list = page.locator(`[data-field="${field}"]`);
    await reveal(page, list);
    await list.selectOption({ index: 1 });
  }
  const line = page.locator('[data-line]').first();
  await reveal(page, line);
  await line.check();

  // The licence paper is uploaded, and the box says its name once it is stored.
  await reveal(page, page.getByTestId('provider-certificatePaper-choose'));
  await page
    .getByTestId('provider-certificatePaper')
    .setInputFiles({ ...A_PDF, name: 'licence.pdf' });
  await expect(page.getByTestId('provider-certificatePaper-name')).toHaveText(
    'licence.pdf',
    { timeout: 30_000 },
  );

  const submit = page.locator('button[type="submit"]').last();
  await reveal(page, submit);
  const answered = page.waitForResponse(
    (r) =>
      r.url().endsWith('/provider/brokerage-offices') &&
      r.request().method() === 'POST',
  );
  await submit.click();
  const res = await answered;
  expect(res.ok(), `the registration answered ${res.status()}`).toBe(true);
  await expect(page.getByTestId('registered-office')).toContainText(
    legalNameAr,
  );
  return ((await res.json()) as { id: string }).id;
}

test.describe('live — module 11: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('an office registered today on the provider’s screen, one person, combined duties, an old session: numbered customers, the nine records, and an erasure approved', async ({
    page,
    browser,
  }) => {
    test.setTimeout(600_000);
    const provider = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const office = await signInNewOfficeAdminLive(page, {}, async (o) =>
      registerOnTheProviderScreen(await provider.newPage(), o),
    );
    await provider.close();

    const api = await bearer(office.accessToken);
    const gone = `الراحل${STAMP}`;
    let goneNumber = 0;
    try {
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'SOLE_PERSON',
            nameAr: 'صاحب المكتب',
            nameEn: 'Sole person',
            permissionCodes: [
              'customer.create',
              'customer.read',
              'customer.360-view.read',
              'broker-move.read',
              'broker-move.manage',
              'retention-schedule.read',
              'retention-schedule.update',
              'retention-schedule.confirm',
              'retention.archive.retrieve',
              'retention.dispose.nominate',
              'retention.dispose.approve',
              'sla.policy.read',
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
          data: { mode: 'COMBINED', reason: SOLE_REASON },
        }),
        'PATCH /duty-segregation/mode',
      );
      // One minute, so the session of this act is old while the act is done.
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );

      // The first two customers of the office, created at the same moment: 1 and 2, never one number.
      const create = (familyName: string, email: string) =>
        ok<{ id: string; customerNumber: number }>(
          api.post('/customers', {
            data: {
              customerType: 'INDIVIDUAL',
              givenName: 'سامر',
              familyName,
              nationality: 'JO',
              nationalId: liveNationalNumber(),
              dateOfBirth: '1981-05-01',
              contactPhone: '+962790000048',
              contactEmail: email,
              languagePreference: 'AR',
            },
          }),
          'POST /customers',
        );
      const [left, stays] = await Promise.all([
        create(gone, `gone.${STAMP}@example.test`),
        create(`الباقي${STAMP}`, `stays.${STAMP}@example.test`),
      ]);
      expect([left.customerNumber, stays.customerNumber].sort()).toEqual([
        1, 2,
      ]);
      goneNumber = left.customerNumber;

      // What a migration gave to the offices that existed, a new office holds as well.
      const table = await ok<{ id: string; recordCategory: string }[]>(
        api.get('/retention-schedule'),
        'GET /retention-schedule',
      );
      for (const category of ['CustomerFile', 'KYCRecord']) {
        const row = table.find((r) => r.recordCategory === category);
        expect(row, `a new office has no row for ${category}`).toBeDefined();
        await ok(
          api.patch(`/retention-schedule/${row!.id}`, {
            data: { retentionPeriodMonths: 60 },
          }),
          'PATCH /retention-schedule/:id',
        );
        await ok(
          api.post(`/retention-schedule/${row!.id}/confirm`, {
            data: { combinedDutyReason: SOLE_REASON },
          }),
          'POST /retention-schedule/:id/confirm',
        );
      }
      const durations = JSON.stringify(
        await ok(api.get('/sla/policies'), 'GET /sla/policies'),
      );
      for (const code of [
        'SLA-ERASURE-CANCELLATION-WINDOW',
        'SLA-UNATTACHED-PAPER',
      ])
        expect(durations).toContain(code);

      const lines = await ok<{ id: string }[]>(
        api.get('/insurance-lines'),
        'GET /insurance-lines',
      );
      await ok(
        api.post('/broker-moves/departures', {
          multipart: {
            customerId: left.id,
            lineIds: lines[0].id,
            leftOn: officeDay(-7 * 365),
            note: 'انتقل إلى وسيط آخر قبل سنوات (تجريبي).',
          },
        }),
        'POST /broker-moves/departures',
      );
    } finally {
      await api.dispose();
    }

    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/office-records');
    await expect(page.locator('[data-nine-record]')).toHaveCount(9);

    await throughTheRail(page, '/retention-disposal');
    await openTab(page, 'batches');
    const due = page.locator(`[data-due-customer="${String(goneNumber)}"]`);
    await expect(due).toContainText(gone);
    await due.getByRole('checkbox').check();
    await page.getByTestId('nominate-for-erasure-trigger').click();
    await page
      .getByTestId('nominate-for-erasure')
      .getByRole('button', { name: 'رشّح', exact: true })
      .click();
    const card = page.getByTestId('disposal-batches').locator('> li').first();
    await card.getByRole('button', { name: 'اعتماد المدير' }).click();
    const declared = card.locator('[data-testid^="combined-duty-reason-"]');
    await declared.fill(SOLE_REASON);

    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await card.locator('[data-testid$="-trigger"]').click();
    await page.getByRole('dialog').locator('[data-confirm="true"]').click();
    // The session is old: he is asked who he is, and the same approval goes on.
    await expect(identityPanel(page)).toBeVisible({ timeout: 30_000 });
    await proveIdentity(page, await office.secondProof());
    await expect(card.locator('[data-testid^="batch-waiting-"]')).toBeVisible({
      timeout: 30_000,
    });
    // One person did both halves, and the request says so.
    await expect(
      card.locator('[data-testid^="combined-duty-disposal-"]'),
    ).toContainText(SOLE_REASON);

    // Saved, left and come back to.
    await page.reload();
    await settleLive(page);
    await openTab(page, 'batches');
    await expect(page.locator('[data-testid^="batch-waiting-"]')).toBeVisible();
  });

  test('the demo office of combined duties: its batches say one person did both halves', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    interface Batch {
      id: string;
      dpoApprovedAt: string | null;
      combinedDutyAct: unknown;
    }
    const api = await bearer(await liveAccessToken('manager', LIVE_ORG_SLUG_C));
    let approved: Batch[] = [];
    try {
      approved = (
        await ok<Batch[]>(api.get('/disposal-batches'), 'GET /disposal-batches')
      ).filter((b) => b.dpoApprovedAt !== null);
    } finally {
      await api.dispose();
    }
    expect(approved.length, 'no approved batch in office C').toBeGreaterThan(0);
    expect(approved.every((b) => b.combinedDutyAct !== null)).toBe(true);
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await throughTheRail(page, '/retention-disposal');
    await openTab(page, 'batches');
    await expect(
      page.getByTestId(`combined-duty-disposal-${approved[0].id}`),
    ).toBeVisible();
  });

  test('the api’s log names no customer, whatever this module’s screens search for', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Row {
      legalName: string;
      contactPhone?: string | null;
      contactEmail?: string | null;
    }
    const { body } = await getJson<{ items: Row[] }>(
      'manager',
      '/customers?pageSize=100',
    );
    expect(body.items.length).toBeGreaterThan(5);
    const mark = `باحث${STAMP}`;

    await signInLive(page, 'compliance');
    await throughTheRail(page, '/retention-disposal');
    await openTab(page, 'blocked');
    for (const typed of [body.items[0].legalName, mark, '9907654321']) {
      const answered = page.waitForResponse((r) =>
        r.url().includes('/blocked-records?'),
      );
      await page.getByTestId('blocked-search').fill(typed);
      await answered;
    }

    const log = readFileSync(
      join(process.env.TMPDIR ?? '/tmp', 'ibms-live-api.log'),
      'utf8',
    );
    // The searches ARE in the log, by their path: an empty log would pass for nothing.
    expect(log).toMatch(/\/blocked-records\?[a-zA-Z&=0-9]*search/u);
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
    ].filter((value) => value.length > 5 && readable.includes(value));
    expect(leaked.length, 'values about a customer in the api’s log').toBe(0);
  });
});
