import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectAbsentWithin } from './support/anchored';

/*
 * THE REFUSAL SENTENCE, PROVEN AGAINST THE REAL SCREENS.
 *
 * 100 screens each wrote their own refusal and now all of them render one sentence from
 * `lib/i18n/permission-refusal.ts`. 61 existing specs assert that their own screen shows its own code in
 * the new parenthetical form, which proves the conversion reached them; NONE of them proves the SHAPE —
 * that the sentence names the act, names who grants it, and names them by function rather than by role.
 *
 * So the shape is proven once, thoroughly, here, rather than sixty-one times shallowly. That split is
 * deliberate: sixty-one copies of a long expected string is sixty-one places for the wording to drift, and
 * the wording being in ONE place is the whole point of the change.
 *
 * ## The three properties, and why each is asserted separately
 *
 *   1. THE ACT, in the language of the work. This is the half the English never had — every English string
 *      named the code and stopped, which tells a reader the name of the thing they must go and ask somebody
 *      else about and nothing about what they cannot do.
 *
 *   2. THE GRANTOR, so the reader has somewhere to go. Not one of the 100 said who could grant it.
 *
 *   3. THE GRANTOR NAMED BY FUNCTION, NEVER BY ROLE NAME — asserted as an ABSENCE, because that is the only
 *      form that can fail. An office defines its own role names (that is what office-scoped RBAC is for),
 *      so "ask your Office Administrator" is a sentence that can be false in any given office. The absence
 *      assertions below are anchored on the act being visible first: an unhydrated page satisfies every
 *      absence, so without the anchor they would pass on a blank screen.
 *
 * ## Both languages, because they were written independently
 *
 * The acts were not translated from each other — the English carried the code and the Arabic carried the
 * act, so each language was read for the half it actually held and the other half written. A test that
 * only ran in English would leave half the authored text unexercised, on an Arabic-first platform.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'An Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], language = 'EN') {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: language,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

/** Every role name a seeded office uses, in both languages, as the forbidden vocabulary. */
const ROLE_WORDS = [
  'Office Administrator',
  'System',
  'Administrator',
  'Compliance',
  'Manager',
  'Executive',
  'مسؤول المكتب',
  'مدير',
  'الالتزام',
];

test('the refusal names the act, names who grants it, and names them by function', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER']);
  await page.route('http://localhost:4000/payment-channels**', (route) =>
    route.fulfill({
      status: 403,
      json: {code: 'PERMISSION_IS_NOT_HELD',
        message: 'You do not hold a permission required to perform this action',
      },
    }),
  );

  await page.goto('/payment-channels');

  // 1 — THE ACT, in the language of the work rather than of the permission.
  const refusal = page.getByText(
    'view the payment channels an office sends money through',
    { exact: false },
  );
  await expect(refusal).toBeVisible();

  // 2 — THE GRANTOR.
  await expect(
    page.getByText('ask whoever manages permissions in your office', {
      exact: false,
    }),
  ).toBeVisible();

  // 3 — the code ALONGSIDE, in a parenthetical, never as the sentence.
  await expect(
    page.getByText('(payment-channel.read)', { exact: false }),
  ).toBeVisible();

  // 4 — NO ROLE NAME. Anchored on the act above already being visible, so this cannot pass on a page that
  // never rendered. The API's own English message must be absent too: passing it through is the behaviour
  // this whole scheme replaced, and it would satisfy assertion 2 by accident if it ever came back.
  for (const word of ROLE_WORDS) {
    await expect(
      page.getByText(`ask your ${word}`, { exact: false }),
    ).toHaveCount(0);
  }
  await expect(
    page.getByText('You do not hold a permission required', { exact: false }),
  ).toHaveCount(0);
});

test('the Arabic refusal is the Arabic sentence, not a translated English one', async ({
  page,
}) => {
  await mockAuth(page, ['PLACEMENT_TECHNICAL_OFFICER'], 'AR');
  await page.route('http://localhost:4000/payment-channels**', (route) =>
    route.fulfill({
      status: 403,
      json: {code: 'PERMISSION_IS_NOT_HELD',
        message: 'You do not hold a permission required to perform this action',
      },
    }),
  );

  await page.goto('/payment-channels');

  // The act, recovered verbatim from what the Arabic already said — the half the Arabic held all along.
  await expect(
    page.getByText('عرض قنوات الدفع', { exact: false }),
  ).toBeVisible();
  // The grantor, by function. «ممن يدير الصلاحيات في مكتبك» names a job, not a role.
  await expect(
    page.getByText('اطلبها ممن يدير الصلاحيات في مكتبك', { exact: false }),
  ).toBeVisible();
  /*
   * 🔴 OWNER DECISION 127 — THE PARENTHETICAL NAMES THE PERMISSION NOW, IT DOES NOT SPELL ITS CODE.
   *
   * `payment-channel.read` is one of the 59 codes a FAMILY row covers, so its name is composed as
   * «اسم العائلة · الفعل» from annex 144 §٢ and the matrix's own verb word — which is what §٤ of
   * that annex means by «كما تُعرَض في المصفوفة».
   *
   * BOTH DIRECTIONS, because the presence check alone would pass against a sentence carrying the
   * name AND the code. The absence is anchored on the act above already being visible, so it
   * cannot pass on a page that never rendered.
   */
  await expect(
    page.getByText('(وسائل الدفع المعتمَدة · عرض)', { exact: false }),
  ).toBeVisible();
  await expectAbsentWithin(page.locator('main'), (scope) =>
    scope.getByText('payment-channel.read', { exact: false }),
  );
  // And no English leaked into the Arabic rendering — anchored on the Arabic act above.
  await expect(
    page.getByText('ask whoever manages', { exact: false }),
  ).toHaveCount(0);
});

test('ANY ONE of several codes — a route guard, which ORs them', async ({
  page,
}) => {
  // `GET /customers/kyc-records` declares ('kyc.capture', 'kyc.approve') and `PermissionsGuard` is
  // `required.some`, so holding EITHER is enough. The sentence has to say so: a reader told they need both
  // asks for a grant they do not need.
  await mockAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
  // The exact URL, with no `**`: `kyc-queue-duty.spec.ts` records why — a wildcard here also catches
  // `/kyc-records/:id/submit` and every other action route. The controller carries no prefix, so the path
  // is `/kyc-records` and not `/customers/kyc-records` as the route's own file layout suggests.
  /* 🔴 THE GLOB TAKES A QUERY — row 29 (walk finding L11) made the queue page: it sends
     `?needsWork=…&page=…` now, so a pattern ending at the path stopped intercepting and the
     403 this test exists to read never fired. */
  await page.route('http://localhost:4000/kyc-records**', (route) =>
    route.fulfill({
      status: 403,
      json: {code: 'PERMISSION_IS_NOT_HELD',
        message: 'You do not hold a permission required to perform this action',
      },
    }),
  );

  await page.goto('/customers/kyc-queue');

  /*
   * SCOPED TO THE LOAD-ERROR ELEMENT, because TWO alerts on this screen contain "work the KYC
   * queue": this refusal and the reduced-capability note above it, which names the same act by
   * design. A page-wide `getByText` matched both and resolved by RENDER RACE — it passed until an
   * unrelated change shifted the timing, then failed roughly two runs in three.
   *
   * Scoping is the fix; loosening the text would have let it pass against the wrong element, which
   * is the same mistake IMPROVEMENTS § 1.85 records on `/settings/roles`.
   */
  const refusal = page.locator('[data-kyc-load-error]');
  await expect(refusal).toContainText('work the KYC queue');
  await expect(refusal).toContainText('any one of these permissions grants it');
  await expect(refusal).toContainText('(kyc.capture, kyc.approve)');
  // The opposite claim must NOT be on the page — anchored on the act being visible above.
  await expect(
    page.getByText('needs all of these permissions', { exact: false }),
  ).toHaveCount(0);
});

test('ALL of several codes — a screen that loads them together', async ({
  page,
}) => {
  // The opposite case, and the one that makes the two functions worth having. Its reader needs BOTH
  // codes to see this screen whole, so phrasing it "any one of these" — the rule that is true at the
  // route guard — would tell somebody holding `employee-performance.view` that they already qualify,
  // when one panel would still be missing.
  //
  // ITEM 8 CORRECTED THIS TEST'S PREMISE AND ITS MOCK. The comment here used to say the screen
  // "closes entirely if EITHER refuses", which was true and is the defect item 8 removed: each panel
  // now renders what resolved, and the all-of refusal belongs to the reader who holds NEITHER code.
  // FINANCE_COLLECTIONS_OFFICER is exactly that reader — measured, it holds neither
  // `insurer-performance.view` nor `employee-performance.view`, both of which are
  // BRANCH_DEPARTMENT_MANAGER and EXECUTIVE_MANAGEMENT only — so refusing ONE read was never
  // faithful to what this actor really gets. It was indistinguishable from refusing both only while
  // `Promise.all` collapsed them.
  await mockAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
  for (const path of [
    'http://localhost:4000/insurer-performance**',
    'http://localhost:4000/employee-performance**',
  ]) {
    await page.route(path, (route) =>
      route.fulfill({
        status: 403,
        json: {code: 'PERMISSION_IS_NOT_HELD',
          message:
            'You do not hold a permission required to perform this action',
        },
      }),
    );
  }

  await page.goto('/dashboards/insurer-employee-performance');

  await expect(
    page.getByText('view the insurer and employee performance dashboard', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText('needs all of these permissions', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText('(insurer-performance.view, employee-performance.view)', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText('any one of these permissions grants it', { exact: false }),
  ).toHaveCount(0);
});
