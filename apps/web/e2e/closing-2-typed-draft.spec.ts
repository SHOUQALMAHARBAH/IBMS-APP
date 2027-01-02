import { expect, test, type Page } from '@playwright/test';

import { permissionsForRoles } from './fixtures/role-permissions';
import { mockEmptyLeadPipeline } from './support/leads-pipeline-fixture';
import { refund, refunds, serve } from './support/money-fixtures';
import { MEANS } from './support/payment-means';

/*
 * OWNER DECISION 253, ط١٥ — what was typed survives a session that ended: the same person, on the same computer,
 * for a day.
 */

const KEY: Record<string, string> = {
  'user-1': Buffer.alloc(32, 7).toString('base64'),
  'user-2': Buffer.alloc(32, 9).toString('base64'),
};
const ROLES = ['SALES_RELATIONSHIP_OFFICER'];

/** Who is signed in now; `null` is a session that is over. */
async function theOffice(page: Page) {
  const now: { user: string | null } = { user: 'user-1' };
  const over = { status: 401, json: { code: 'SESSION_IDLE_TIMEOUT' } };
  await page.route('http://localhost:4000/**', (route) =>
    now.user ? route.fulfill({ status: 404, json: {} }) : route.fulfill(over),
  );
  await mockEmptyLeadPipeline(page);
  await page.route('http://localhost:4000/leads**', (route) =>
    now.user ? route.fallback() : route.fulfill(over),
  );
  await page.route('**/auth/refresh', (route) =>
    now.user
      ? route.fulfill({ status: 200, json: { accessToken: 'token' } })
      : route.fulfill(over),
  );
  await page.route('**/auth/me', (route) =>
    now.user
      ? route.fulfill({
          status: 200,
          json: {
            id: now.user,
            email: 'officer@ibms.test',
            fullName: 'موظف المبيعات',
            languagePreference: 'AR',
            mfaEnabled: true,
            mfaPolicySatisfied: true,
            accessValidUntil: null,
            idleTimeoutMinutes: 15,
            hardLogoutAfterIdleMinutes: 30,
            stepUpFresh: true,
            roles: ROLES,
            roleNames: [],
            permissions: permissionsForRoles(ROLES),
          },
        })
      : route.fulfill(over),
  );
  await page.route('**/auth/draft-key', (route) =>
    now.user
      ? route.fulfill({ status: 200, json: { key: KEY[now.user] } })
      : route.fulfill(over),
  );
  await page.route('**/auth/login', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  return now;
}

const signIn = async (page: Page) => {
  await page.locator('input[type="email"]').fill('officer@ibms.test');
  await page.locator('input[type="password"]').fill('not-a-real-one');
  await page.locator('button[type="submit"]').click();
};
const newLead = (page: Page) =>
  page.getByRole('button', { name: 'عميل محتمل جديد' }).first().click();
const name = (page: Page) => page.locator('#lead-full-name');
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ibms.draft.'))
      .map((k) => localStorage.getItem(k)),
  );

/** He writes a form, goes away, and his press on «save» finds the session over. */
async function theSessionEndsUnderHim(
  page: Page,
  now: { user: string | null },
) {
  await page.goto('/leads');
  await newLead(page);
  await name(page).fill('سناء الخطيب');
  await expect.poll(() => stored(page)).toHaveLength(1);
  now.user = null;
  await page.locator('[role="dialog"] button[type="submit"]').first().click();
  await expect(page).toHaveURL(/\/login/);
}

test('🔴 he is taken to the sign-in by himself, signs in, and finds what he wrote where he wrote it', async ({
  page,
}) => {
  const now = await theOffice(page);
  await theSessionEndsUnderHim(page, now);
  expect(JSON.stringify(await stored(page))).not.toMatch(/سناء|fullName/);

  now.user = 'user-1';
  await signIn(page);
  const left = page.locator('[data-pending-drafts]');
  await expect(left).toContainText('انتهت جلستك وأنت تكتب في');
  await left.locator('[data-draft-go]').click();
  await expect(page).toHaveURL(/\/leads/);
  await expect(left).toContainText('افتح النموذج نفسه');
  await newLead(page);
  await expect(left).toHaveCount(0);
  await page.locator('[data-draft-restore]').click();
  await expect(name(page)).toHaveValue('سناء الخطيب');
  await expect(page.locator('[data-draft-offer]')).toHaveCount(0);
});

test('⛔ a colleague who signs in on the same computer sees nothing of it', async ({
  page,
}) => {
  const now = await theOffice(page);
  await theSessionEndsUnderHim(page, now);
  now.user = 'user-2';
  await page.goto('/leads');
  await newLead(page);
  await expect(name(page)).toBeVisible();
  await expect(page.locator('[data-draft-offer]')).toHaveCount(0);
  await expect(page.locator('[data-pending-drafts]')).toHaveCount(0);
  await expect(name(page)).toHaveValue('');
});

test('he leaves the form by hand, and nothing of it stays', async ({
  page,
}) => {
  await theOffice(page);
  await page.goto('/leads');
  await newLead(page);
  await name(page).fill('سناء الخطيب');
  await expect.poll(() => stored(page)).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect.poll(() => stored(page)).toHaveLength(0);
});

test('after a day it is gone, and nobody is told of it', async ({ page }) => {
  const now = await theOffice(page);
  await theSessionEndsUnderHim(page, now);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('ibms.draft.')) {
        const kept = JSON.parse(localStorage.getItem(k) ?? '{}');
        localStorage.setItem(
          k,
          JSON.stringify({ ...kept, at: kept.at - 25 * 3600_000 }),
        );
      }
  });
  now.user = 'user-1';
  await page.goto('/leads');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => stored(page)).toHaveLength(0);
  await expect(page.locator('[data-pending-drafts]')).toHaveCount(0);
});

test('🔴 what was typed for one row of a list is not offered on the next one', async ({
  page,
}) => {
  await serve(page, {
    '/refunds': refunds([refund(), refund({ id: 'r-2' })]),
    '/money-settings/payment-means': MEANS,
    '/auth/draft-key': { key: KEY['user-1'] },
  });
  await page.goto('/refunds');
  const pay = (id: string) => page.locator(`[data-refund-pay="${id}"]`).click();
  await pay('r-1');
  await page.getByTestId('refund-pay-means').selectOption('bank_transfer');
  await page.getByTestId('refund-pay-means-reference').fill('OUT-50');
  await expect.poll(() => stored(page)).toHaveLength(1);
  await page.reload();

  await pay('r-2');
  await expect(page.getByTestId('refund-pay-means')).toBeVisible();
  await expect(page.locator('[data-draft-offer]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await pay('r-1');
  await expect(page.locator('[data-draft-offer]')).toBeVisible();
});
