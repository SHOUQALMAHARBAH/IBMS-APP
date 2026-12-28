import { expectAbsentWithin } from './support/anchored';
import { expect, test, type Page, type Route } from '@playwright/test';
import { mockSignedIn } from './support/signed-in';

/** WALK 3 ROW 1 — an act that needs the password again asks for it, then goes on by itself. */
const API = 'http://localhost:4000';

/** Refuses `path` until the password was confirmed, and keeps every body it was sent. */
async function stale(
  page: Page,
  path: string,
  answer: (route: Route) => Promise<void>,
) {
  const seen = { acts: [] as unknown[], confirmations: [] as unknown[] };
  await page.route(`${API}/auth/step-up`, (route) => {
    const body = route.request().postDataJSON() as { password: string };
    seen.confirmations.push(body);
    return body.password === 'right'
      ? route.fulfill({ status: 200, body: '' })
      : route.fulfill({ status: 401, json: { message: 'Invalid password' } });
  });
  await page.route(`${API}${path}`, (route) => {
    seen.acts.push(route.request().postDataJSON());
    const confirmed = (seen.confirmations as { password: string }[]).some(
      (c) => c.password === 'right',
    );
    return confirmed
      ? answer(route)
      : route.fulfill({
          status: 403,
          json: { code: 'STEP_UP_REQUIRED', message: 'x' },
        });
  });
  return seen;
}

const EXPORT = {
  generatedAt: '2026-12-28T08:00:00.000Z',
  periodLabel: '2026-11',
  portfolio: {
    byLine: [],
    byInsurer: [],
    byClientSegment: [],
    byGeography: [],
  },
  market: [],
};

for (const width of [1440, 390]) {
  test(`a wrong password is said, a right one runs the act with what was typed — ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockSignedIn(page, ['planning-export.generate']);
    const seen = await stale(page, '/planning-export', (route) =>
      route.fulfill({ status: 201, json: EXPORT }),
    );
    await page.goto('/planning-export');
    await page.getByLabel('فترة السوق (اختياري)').fill('2026-11');
    await page.getByRole('button', { name: 'إنشاء التصدير' }).click();

    const panel = page.locator('[data-identity="step-up"]');
    await expect(panel).toBeVisible();
    await expect(
      panel.getByText('هذا الفعل يحتاج كلمة مرورك من جديد'),
    ).toBeVisible();
    await panel.getByLabel('كلمة المرور').fill('wrong');
    await panel.getByRole('button', { name: 'تأكيد ومتابعة' }).click();
    await expect(panel.getByRole('alert')).toContainText('تعذّر تأكيد الهوية');
    expect(seen.acts).toHaveLength(1);

    await panel.getByLabel('كلمة المرور').fill('right');
    await panel.getByRole('button', { name: 'تأكيد ومتابعة' }).click();
    await expect(panel).toBeHidden();
    await expect
      .poll(() => seen.acts)
      .toEqual([{ periodLabel: '2026-11' }, { periodLabel: '2026-11' }]);
    await expectAbsentWithin(page.locator('main'), (main) =>
      main.getByText('ليست لديك صلاحية'),
    );
  });
}

test('leaving the panel does nothing, and never says the permission is missing', async ({
  page,
}) => {
  await mockSignedIn(page, ['planning-export.generate']);
  const seen = await stale(page, '/planning-export', (route) =>
    route.fulfill({ status: 201, json: EXPORT }),
  );
  await page.goto('/planning-export');
  await page.getByRole('button', { name: 'إنشاء التصدير' }).click();
  await page
    .locator('[data-identity="step-up"]')
    .getByRole('button', { name: 'إلغاء' })
    .click();
  await expect(
    page.getByText('لم يُنفَّذ شيء، لأنك لم تؤكّد كلمة مرورك'),
  ).toBeVisible();
  await expectAbsentWithin(page.locator('main'), (main) =>
    main.getByText('ليست لديك صلاحية'),
  );
  expect(seen.acts).toHaveLength(1);
});

test('⛔ an act left waiting when its owner signed out is never sent for the next person', async ({
  page,
}) => {
  await mockSignedIn(page, ['planning-export.generate']);
  const seen = await stale(page, '/planning-export', (route) =>
    route.fulfill({ status: 201, json: EXPORT }),
  );
  await page.route(`${API}/auth/logout`, (route) =>
    route.fulfill({ status: 200, json: {} }),
  );
  await page.route(`${API}/auth/login`, (route) =>
    route.fulfill({ json: { accessToken: 'the-next-person' } }),
  );
  await page.clock.install();
  await page.goto('/planning-export');
  await page.getByRole('button', { name: 'إنشاء التصدير' }).click();
  const panel = page.locator('[data-identity="step-up"]');
  await expect(panel).toBeVisible();

  // He walks away, and the idle limit signs him out without loading the page again.
  await page.clock.fastForward('31:00');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('البريد الإلكتروني').fill('next@example.test');
  await page.getByLabel('كلمة المرور').fill('her-own-password');
  await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('main')).toBeVisible();
  await expect(panel).toBeHidden();
  expect(seen).toMatchObject({ acts: [{}], confirmations: [] });
});

test('an account with an authenticator is asked for its code too', async ({
  page,
}) => {
  await mockSignedIn(page, ['planning-export.generate'], 'AR', true);
  const seen = await stale(page, '/planning-export', (route) =>
    route.fulfill({ status: 201, json: EXPORT }),
  );
  await page.goto('/planning-export');
  await page.getByRole('button', { name: 'إنشاء التصدير' }).click();
  const panel = page.locator('[data-identity="step-up"]');
  await panel.getByLabel('كلمة المرور').fill('right');
  await panel.locator('input[name="code"]').fill('123456');
  await panel.getByRole('button', { name: 'تأكيد ومتابعة' }).click();
  await expect(panel).toBeHidden();
  expect(seen.confirmations).toEqual([{ password: 'right', code: '123456' }]);
});
