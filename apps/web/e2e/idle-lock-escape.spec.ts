import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';

/**
 * 🔴 OWNER WALK FINDING 1 — THE LOCKED SCREEN COULD NOT BE ESCAPED, AND HER CODE WAS NEVER WRONG.
 *
 * Her sentence: *«لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما
 * بخليني ادخل الا اعمل تسجيل خروج و اسجل كمان مرة. فاهم كيف يعني مش شغالة.»*
 *
 * The api half was built and pinned: `POST /auth/step-up` is the ONE handler reachable on a
 * locked session, and `resume-locked-session.inventory.spec.ts` asserts that set exactly. ⚠️ **And
 * the SCREEN that calls it had no e2e at all** — which is how the web half shipped broken while
 * the api half was held by a spec.
 *
 * ## WHAT ACTUALLY HAPPENED TO HER
 *
 * `SessionService.validateAndTouch` can refuse in FOUR ways, and the overlay tested for ONE:
 *
 *   - either ceiling elapsing **revokes the row** and throws `SESSION_IDLE_TIMEOUT` — ONCE;
 *   - from the next request onward that row is `revokedAt`, so step-up answers `SESSION_REVOKED`.
 *
 * ⟶ So the FIRST refusal was handled and every one after it was not. The overlay rendered
 *   `SESSION_REVOKED` as a generic «could not unlock», kept her on the locked card, and offered
 *   no way out but signing out — exactly her sentence, and her password and code were right the
 *   whole time.
 *
 * ## WHY THE TESTS BELOW ARE THE SHAPE THEY ARE
 *
 * ⛔ The first one drives the REFUSAL THAT MEANS THE SESSION IS OVER and asserts the reader
 * reaches `/login`. The second drives a WRONG CODE and asserts they STAY — because a fix that
 * threw everybody to sign-in on any error would pass the first test and be a worse product than
 * the bug.
 */

const ME = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Verification Officer',
  languagePreference: 'EN',
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  /*
   * ⚠️ ZERO, which is what makes this driveable at all. `useIdleTimer` checks every 5s and locks
   * once `idleMinutes >= idleTimeoutMinutes`, so 0 locks on the first tick. The hard-logout
   * threshold is held far away, because that path signs the reader out on its own and would hide
   * the one being tested.
   */
  idleTimeoutMinutes: 0,
  hardLogoutAfterIdleMinutes: 999,
  stepUpFresh: true,
  roleNames: [{ ar: 'موظف', en: 'Officer' }],
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
};

async function signedIn(page: Page): Promise<void> {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME,
        roles: ['SALES_RELATIONSHIP_OFFICER'],
        permissions: permissionsForRoles(['SALES_RELATIONSHIP_OFFICER']),
      },
    }),
  );
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route('**/auth/heartbeat', (route) =>
    route.fulfill({ status: 200, json: {} }),
  );
  await page.route('**/auth/logout', (route) =>
    route.fulfill({ status: 200, json: {} }),
  );
}

/** The locked card, which takes up to one 5-second tick to appear. */
async function waitForTheLock(page: Page) {
  const card = page.getByRole('dialog', { name: /Session locked|الجلسة مقفلة/ });
  await expect(card).toBeVisible({ timeout: 15_000 });
  return card;
}

async function enterCredentials(page: Page): Promise<void> {
  await page.getByLabel(/Password|كلمة المرور/).first().fill('correct-horse');
  /*
   * ⚠️ `CodeInput` is a six-box control, so the code is TYPED rather than filled: a `fill` on the
   * first box puts all six characters in one box and the form submits a one-digit code.
   */
  await page.getByLabel(/code|الرمز/i).first().click();
  await page.keyboard.type('123456');
}

test('a step-up refused because the session is OVER sends the reader to sign-in', async ({
  page,
}) => {
  await signedIn(page);
  /*
   * 🔴 `SESSION_REVOKED`, WHICH IS THE CODE SHE ACTUALLY MET. The first refusal of an expired
   * session is `SESSION_IDLE_TIMEOUT` and it also REVOKES the row; every attempt after that gets
   * this one. The overlay used to test only for the first, so the second attempt onward was a
   * dead end.
   */
  await page.route('**/auth/step-up', (route) =>
    route.fulfill({
      status: 401,
      json: { code: 'SESSION_REVOKED', message: 'This session has been signed out.' },
    }),
  );

  await page.goto('/');
  await waitForTheLock(page);
  await enterCredentials(page);
  await page.getByRole('button', { name: /Unlock|فتح|متابعة/ }).click();

  // ⛔ THE WHOLE POINT: she gets OUT, without having to find the sign-out control herself.
  await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
});

test('⛔ but a WRONG CODE leaves the reader on the locked card, where they can try again', async ({
  page,
}) => {
  await signedIn(page);
  /*
   * ⚠️ THE NON-VACUITY HALF, and it is not decoration. A fix that sent the reader to sign-in on
   * ANY error would satisfy the test above and be worse than the defect: one mistyped digit would
   * throw somebody out of a session that is perfectly alive. This is the case that must NOT
   * navigate.
   */
  await page.route('**/auth/step-up', (route) =>
    route.fulfill({
      status: 401,
      json: { code: 'INVALID_CREDENTIALS', message: 'Wrong password or code.' },
    }),
  );

  await page.goto('/');
  const card = await waitForTheLock(page);
  await enterCredentials(page);
  await page.getByRole('button', { name: /Unlock|فتح|متابعة/ }).click();

  // The card is still there, and the URL has not moved.
  await expect(card).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);
});
