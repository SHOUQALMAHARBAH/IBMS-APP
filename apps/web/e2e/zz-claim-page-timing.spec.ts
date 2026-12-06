import { expect, test } from '@playwright/test';

import { permissionsForRoles } from './fixtures/role-permissions';

/**
 * ⏱️ MESSAGE 68 §3 ROW 9 — HOW LONG DOES THE CLAIM PAGE TAKE, ON A PRODUCTION BUILD?
 *
 * The owner's sheet: *«صفحة المطالبة تأخذ ٥–٧ ثوانٍ: يُقاس على نسخة الإنتاج أولاً»* — the claim
 * page takes 5–7 seconds; measure it on the production build first.
 *
 * ⛔ IT ASSERTS NOTHING ABOUT THE DURATION, BY DESIGN, AND THAT IS THE WHOLE OF ITS SHAPE.
 *
 * A timing assertion would be a gate on the MACHINE: it would go red on a busy CI runner about a
 * page that renders perfectly, which is exactly the class message 68 §3 row 6 was fixing two files
 * over. ⟶ So the only `expect` here is a NON-VACUITY one — that the figures are not zero, which
 * would mean `goto` resolved before anything rendered and the numbers mean nothing. The figures go
 * to the console, and reading them is a person's job.
 *
 * ⚠️ AND IT IS A `.spec.ts` AFTER ALL. The first version was `.measure.ts` so the suite would not
 * collect it — and Playwright has no `testMatch` configured here, so its default collects
 * `*.spec.ts` ONLY and the file could not be run at all without one. A measurement nothing can
 * invoke is worse than a measurement in the suite, and with no duration assertion there is nothing
 * in it for the suite to go red about.
 *
 * ## WHY THE PRODUCTION BUILD IS THE WHOLE INSTRUCTION
 *
 * `npm run dev` compiles a route the first time it is requested. A 5–7 second first paint on the
 * dev server is the COMPILER, measured once per route per server, and says nothing about what a
 * broker waits for. `next start` serves a built bundle. ⟶ So the figure that matters is this one,
 * and «fix only if it is slow there» is the owner's own condition.
 *
 * ## HOW TO RUN IT
 *
 *     cd apps/web && npx playwright test zz-claim-page-timing.spec.ts --reporter=line
 *
 * It prints the claim page's figure beside two sibling list screens, because a number with nothing
 * to compare it against cannot tell «this page is slow» from «this machine is slow».
 */

const ME_BASE = {
  id: 'user-1',
  email: 'claims@ibms.test',
  fullName: 'Claims Officer',
  /*
   * ⚠️ `roleNames` IS HERE BECAUSE `test/home-shell-fixtures.test.ts` DEMANDED IT BY NAME, and it
   * is right to: any spec that can land on `/` with an `/auth/me` fixture the home page cannot read
   * makes the screen render «This page couldn't load», which looks like a broken product rather
   * than a stale mock. This file never visits `/`, and the guard does not try to prove that —
   * matching on «could reach it» rather than «does» is what makes it unable to be out-argued.
   */
  roleNames: [{ ar: 'موظف المطالبات', en: 'Claims Officer' }],
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

/*
 * ⚠️ LOCAL, like every other `mockAuth` in this directory. There are eleven of them and they are
 * not identical — each answers the extra reads ITS screen makes — so a shared one would need to
 * answer every read in the product. This one answers only `/auth/me` and `/auth/refresh`, which is
 * all a TIMING measurement needs: the api reads each page makes are mocked by nobody here, so every
 * screen pays the same (failed) network cost and the comparison stays fair.
 */
async function mockAuth(
  page: import('@playwright/test').Page,
  roles: string[],
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

const SCREENS = ['/claims', '/customers', '/policies'] as const;

test('the claim page, timed against two siblings on a production build', async ({
  page,
}) => {
  // A reader who holds the claims codes, so the page renders its real content rather than a refusal.
  await mockAuth(page, ['CLAIMS_OFFICER', 'BRANCH_DEPARTMENT_MANAGER']);

  const timings: Record<string, number[]> = {};
  for (const screen of SCREENS) {
    timings[screen] = [];
    // THREE RUNS, and the first is reported separately rather than averaged in: it carries the
    // browser's own cold cache for the shared chunks, which every later navigation reuses.
    for (let i = 0; i < 3; i += 1) {
      const started = Date.now();
      await page.goto(screen);
      // Anchored on the SHELL, which is the one thing every screen renders and which a timing
      // measurement can wait for without knowing each page's content.
      await expect(
        page.getByRole('navigation', { name: 'Primary' }),
      ).toBeVisible({ timeout: 30_000 });
      timings[screen].push(Date.now() - started);
    }
  }

  // eslint-disable-next-line no-console
  console.log(
    '\n  CLAIM PAGE TIMING — production build (`next start`), ms to shell paint\n',
  );
  for (const screen of SCREENS) {
    const [cold, ...warm] = timings[screen];
    // eslint-disable-next-line no-console
    console.log(
      '  %s  cold %sms   warm %s',
      screen.padEnd(12),
      String(cold).padStart(5),
      warm.map((t) => `${t}ms`).join(' / '),
    );
  }
  // eslint-disable-next-line no-console
  console.log(
    '\n  ⟶ The owner observed 5–7s. Compare the claim figure with its two siblings: if all three\n' +
      '    are alike, the 5–7s was the DEV compiler and there is nothing on this page to fix.\n',
  );

  // The one assertion, and it is about the measurement rather than the page: a figure of zero
  // would mean `goto` resolved before anything rendered and the numbers are meaningless.
  for (const screen of SCREENS) {
    expect(Math.min(...timings[screen])).toBeGreaterThan(0);
  }
});
