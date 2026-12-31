import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { DOMAIN_REFUSAL_SENTENCE } from '../../lib/i18n/domain-refusal';
import { translate } from '../../lib/i18n/translations';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import {
  aCustomer,
  customersPhone,
  fillStatement,
  giveDigits,
  preparedByRoute,
  sendAndTakeLink,
  shoot,
  stamp,
} from '../support/module-17-live';
import { registerOnTheProviderScreen } from '../support/provider-register-live';

/**
 * MODULE 17 — THE FOUR STANDING CHECKS (OWNER DECISION 237): an old session past the step-up limit; an
 * office registered today from the provider's own screen; an office of combined duties; and the api's log
 * with nothing about a customer in it. On the running system, and nothing here intercepts a request.
 */

async function bearer(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

async function ok<T>(
  asked: Promise<{
    ok(): boolean;
    status(): number;
    text(): Promise<string>;
  }>,
  what: string,
): Promise<T> {
  const res = await asked;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${String(res.status())}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

/** «You lack the permission», about an act its holder just did. */
const neverToldHeLacksOne = (page: Page) =>
  expect(page.locator('main')).not.toContainText(
    translate('AR', DOMAIN_REFUSAL_SENTENCE.PERMISSION_IS_NOT_HELD),
  );

const person = (name: string) => {
  const [givenName, ...family] = name.split(' ');
  const nationalId = liveNationalNumber();
  return {
    digits: nationalId.slice(-4),
    data: {
      customerType: 'INDIVIDUAL',
      givenName,
      familyName: family.join(' '),
      nationalId,
      dateOfBirth: '1979-02-20',
      nationality: 'JO',
      contactPhone: '+962790000173',
      contactEmail: `m17sc.${Date.now().toString(36)}@example.test`,
      languagePreference: 'AR',
    },
  };
};

/** Prepared, sent and handed over on the screen, and read by the customer on a phone of his own. */
async function theWholeOfIt(
  page: Page,
  customer: { id: string; legalName: string },
  digits: string,
  name: string,
): Promise<void> {
  await throughTheRail(page, '/customer-statements');
  await page.getByTestId('statements-new').click();
  const panel = await fillStatement(page, customer);
  await panel.getByTestId('statement-prepare').click();
  await expect(page.getByTestId('statement-sheet')).toContainText(
    customer.legalName,
    { timeout: 40_000 },
  );
  const link = await sendAndTakeLink(page);
  const phone = await customersPhone(page.context().browser()!, link);
  try {
    await giveDigits(phone, digits);
    await expect(phone.getByTestId('statement-sheet')).toContainText(
      customer.legalName,
      { timeout: 40_000 },
    );
  } finally {
    await phone.context().close();
  }
  await page.getByTestId('statement-hand-over-open').click();
  const hand = page.getByTestId('statement-hand-over-panel');
  await hand.getByTestId('statement-hand-over-channel').selectOption('LETTER');
  await fillDay(hand, 'statement-hand-over-day', officeDay());
  await hand.getByTestId('statement-hand-over-save').click();
  await expect(hand).toBeHidden({ timeout: 30_000 });
  await shoot(page, name);
  await neverToldHeLacksOne(page);
}

test.describe('live — module 17: the four standing checks', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('an office registered today on the provider’s screen, of one person with combined duties and on a session past its limit: the statement is prepared, sent, read by its customer and handed over', async ({
    page,
    browser,
  }) => {
    test.setTimeout(900_000);
    const provider = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const office = await signInNewOfficeAdminLive(page, {}, async (o) =>
      registerOnTheProviderScreen(await provider.newPage(), o),
    );
    await provider.close();
    const { data, digits } = person(`ليث المجالي ${stamp()}`);
    const api = await bearer(office.accessToken);
    let customer: { id: string; legalName: string };
    try {
      // ⛔ A new office is born with one role, and it holds none of this module's codes (decision 131).
      const born = await api.get('/customer-statements');
      expect(born.status()).toBe(403);
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'ONE_PERSON',
            nameAr: 'صاحب المكتب',
            nameEn: 'The owner',
            permissionCodes: [
              'customer.create',
              'customer.read',
              'customer-statement.prepare',
              'customer-statement.schedule.manage',
              'customer-message.read',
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
            reason: 'المكتب من شخص واحد، وهو من يقوم بالعمل كلّه.',
          },
        }),
        'PATCH /duty-segregation/mode',
      );
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
      customer = await ok(api.post('/customers', { data }), 'POST /customers');
    } finally {
      await api.dispose();
    }
    // Past the limit: a minute and a little.
    await page.waitForTimeout(65_000);
    await page.reload();
    await settleLive(page);
    // Its first look at the screen: nothing yet, and what to do next.
    await throughTheRail(page, '/customer-statements');
    await expect(page.locator('main')).toContainText(
      translate('AR', 'm17StEmpty'),
      { timeout: 30_000 },
    );
    await shoot(page, 'new-office-no-statements');
    await throughTheRail(page, '/customer-messages');
    await expect(page.locator('main')).toContainText(
      translate('AR', 'm17MsEmptyAll'),
      { timeout: 30_000 },
    );
    await theWholeOfIt(page, customer, digits, 'new-office-statement');
  });

  test('an office of combined duties: its one person prepares, sends and hands over', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const token = await liveAccessToken('manager', LIVE_ORG_SLUG_C);
    const api = await bearer(token);
    const { data, digits } = person(`رنا العبادي ${stamp()}`);
    let customer: { id: string; legalName: string };
    try {
      customer = await ok(api.post('/customers', { data }), 'POST /customers');
    } finally {
      await api.dispose();
    }
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await theWholeOfIt(page, customer, digits, 'one-person-statement');
  });

  test('two people prepare and record at once: each act stands once, and neither is lost', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const him = await aCustomer(`وليد الزعبي ${stamp()}`);
    const id = await preparedByRoute(him.id);
    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const other = await context.newPage();
    try {
      await signInLive(page, 'finance');
      await signInLive(other, 'sales');
      const at = [page, other];
      for (const who of at) {
        await who.goto(`/customer-statements/${id}`);
        await settleLive(who);
        await who.getByTestId('statement-send-open').click();
      }
      await Promise.all(
        at.map((who) => who.getByTestId('statement-send').click()),
      );
      for (const who of at)
        await expect(
          who
            .getByTestId('statement-send-outcome')
            .or(
              who.getByTestId('statement-send-panel').locator('[role="alert"]'),
            )
            .first(),
        ).toBeVisible({ timeout: 40_000 });
      await page.reload();
      await settleLive(page);
      // Every message that was tried has its row, by its own sender; none is still «on its way».
      const reached = page.getByTestId('statement-reached');
      await expect(reached).toContainText(translate('AR', 'm17StStateFailed'));
      await expect(reached).not.toContainText(
        translate('AR', 'm17StStateSending'),
      );
    } finally {
      await context.close();
    }
  });

  test('the api’s log names no customer: not his name, his number, his address, nor the key of his link', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const him = await aCustomer(`شهد القضاة ${stamp()}`);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/customer-statements');
    await page.getByTestId('statements-new').click();
    const panel = await fillStatement(page, him);
    await panel.getByTestId('statement-prepare').click();
    await expect(page.getByTestId('statement-record')).toBeVisible({
      timeout: 40_000,
    });
    const link = await sendAndTakeLink(page);
    const phone = await customersPhone(browser, link);
    try {
      await giveDigits(phone, him.digits);
      await expect(phone.getByTestId('statement-sheet')).toBeVisible({
        timeout: 40_000,
      });
    } finally {
      await phone.context().close();
    }
    for (const [path, box] of [
      ['/customer-statements', 'statements-search'],
      ['/customer-messages', 'messages-search'],
    ]) {
      await throughTheRail(page, path);
      const answered = page.waitForResponse((r) => r.url().includes('q='));
      await page.getByTestId(box).fill(him.legalName);
      await answered;
    }
    const log = readFileSync(
      join(process.env.TMPDIR ?? '/tmp', 'ibms-live-api.log'),
      'utf8',
    );
    // The reads ARE in the log: an empty log would pass for nothing.
    expect(log).toMatch(/\/customer-statements/u);
    expect(log).toMatch(/\/customer-messages/u);
    const readable = decodeURIComponent(
      log.replace(/\+/g, ' ').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'),
    );
    const key = new URL(link).hash.slice(1) || new URL(link).search.slice(1);
    const token = key.split(/[=&]/u).sort((a, b) => b.length - a.length)[0];
    expect(token.length).toBeGreaterThan(20);
    const leaked = [him.legalName, him.phone.slice(1), him.email, token].filter(
      (value) => readable.includes(value),
    );
    expect(leaked.length, 'values about a customer in the api’s log').toBe(0);
  });
});
