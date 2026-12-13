import { expect, test } from '@playwright/test';
import { expectNone } from './support/anchored';
import AxeBuilder from '@axe-core/playwright';
import { waitForEntrance } from './support/entrance';

// These four screens render pre-authentication, so there is no
// `user.languagePreference` to read and `LanguageProvider` falls back to the
// schema default — Arabic. Until this pass they were hard-coded English, so
// the assertions below passed by accident; they now pin the language the way
// the authenticated specs do (which force EN through their /auth/me mock).
// The Arabic default itself is asserted separately, at the end of this file.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ibms.languagePreference', 'EN');
  });
});

test('renders the sign-in form', async ({ page }) => {
  await page.goto('/login');
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});

test("the brand panel says what the product is, in the reader's own language", async ({
  page,
}) => {
  /*
   * ⟶ RE-POINTED AT THE BOARD'S OWN TWO LINES, CLAIM INTACT -- owner decision 199 ruling 1.
   *
   * This asserted `BrandPitch`: a headline and three capability chips, which message 70 kept over
   * `Login.dc.html` on the stated grounds that the brand pack arrived AFTER the board. Ruling 1
   * settles it the other way -- the board IS the later source, the owner approved it as «شكل كل
   * شاشة», and the slot the pitch filled is where it puts «وسيط 360» and its tagline.
   *
   * ⚠️ THE CLAIM IS UNCHANGED AND IS THE REASON THIS TEST EXISTS: the failure it guards is not a
   * missing element but a HALF-TRANSLATED one -- a key present in EN and absent in AR renders as
   * its own key name, on the first screen a client sees. So both languages are still read.
   *
   * ⚠️ AND IT READS THE PANEL BY LOCATOR rather than by `getByText` alone, because the whole dark
   * half is `aria-hidden` as the board has it -- decorative, plus a restatement of the name the
   * form half already carries in its heading.
   */
  const panel = () => page.locator('section[aria-hidden="true"]').first();

  await page.goto('/login');
  await expect(panel()).toContainText(
    'Running the brokerage office, from the first client to settlement',
  );
  await expect(panel()).toContainText('وسيط 360');

  await page.addInitScript(() => {
    localStorage.setItem('ibms.languagePreference', 'AR');
  });
  await page.goto('/login');
  await expect(panel()).toContainText(
    'إدارة مكتب الوساطة، من العميل الأول حتى التسوية',
  );

  /*
   * ⛔ AND THE PITCH IS ASSERTED GONE, anchored on the tagline above. Without this the test would
   * pass against a panel carrying BOTH, which is the composition the board does not have.
   */
  await expectNone(
    page.getByText('تحوّل رقميّ، بامتثال كامل.'),
    page.getByRole('main'),
  );
});

test('shows her sentence on invalid credentials, and NOT «your session has ended»', async ({
  page,
}) => {
  await page.route('**/auth/login', (route) =>
    route.fulfill({
      status: 401,
      json: { message: 'Invalid email or password' },
    }),
  );
  await page.goto('/login');
  await page.getByLabel('Email').fill('someone@ibms.test');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // `getByRole("alert")` also matches Next.js's route-announcer div — scope
  // to the form's own error paragraph instead.
  /*
   * 🔴 CORRECTED BY OWNER DECISION 172, AND IT CAUGHT A DEFECT THIS BATCH INTRODUCED.
   *
   * It asserted the api's «Invalid email or password» was on the sign-in screen. ⟶ Her #32
   * «حدث خطأ ما — حاول مرة أخرى.» replaces it, which `authGenericError` already was.
   *
   * 🔴 AND THE FIRST ATTEMPT PRINTED HER #34 «انتهت جلستك. ادخل مرة أخرى.» — «your session has
   * ended, sign in again» — TO SOMEBODY WHO WAS SIGNING IN. `refusalSentence` answers every 401
   * with #34, which is right on an authenticated screen and nonsense on this one: #34's unstated
   * precondition is that a session EXISTED. ⟶ `authErrorText` is what the five credential screens
   * call, and this test is what found it.
   *
   * ⚠️ The loss is real and reported: «invalid email or password» names which half to re-check, and
   * her table has no sentence for it, so #32 is what her own ruling prescribes.
   */
  await expect(page.locator('main [role="alert"]')).toHaveText(
    'Something went wrong — try again.',
  );
});

test('switches to the MFA challenge step when the server requires it', async ({
  page,
}) => {
  await page.route('**/auth/login', (route) =>
    route.fulfill({
      status: 200,
      json: { mfaRequired: true, mfaChallengeToken: 'fake-challenge-token' },
    }),
  );
  await page.goto('/login');
  await page.getByLabel('Email').fill('someone@ibms.test');
  await page.getByLabel('Password').fill('Correct-Horse-9-Battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Authentication code')).toBeVisible();
});

test('login page has no serious/critical accessibility violations @a11y', async ({
  page,
}) => {
  await page.goto('/login');
  await waitForEntrance(page);
  const results = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(seriousOrCritical).toEqual([]);
});

test('every field is reachable via keyboard alone', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').focus();
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
});

// The pre-authentication default. Until this pass the sign-in screen was
// hard-coded English, so an Arabic-preferring user met an English form before
// they had any way to switch — and no test could tell, because there was
// nothing else for it to render. `dir="rtl"` is asserted alongside the copy:
// translated text in a left-to-right document is only half the job.
test('renders in Arabic with RTL direction when no preference is stored', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.removeItem('ibms.languagePreference');
  });
  await page.goto('/login');

  await expect(
    page.getByRole('heading', { name: 'أهلاً بعودتك' }),
  ).toBeVisible();
  await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  // The English it used to show, and must not any more.
  await expect(
    page.getByRole('heading', { name: 'Welcome back', exact: true }),
  ).toHaveCount(0);
});
