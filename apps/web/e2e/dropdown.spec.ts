import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { permissionsForRoles } from './fixtures/role-permissions';
import { openDropdown, pickByName } from './support/pick';

/**
 * EVERY DROP-DOWN IS ONE LIST WITH A SEARCH BOX — the owner's request of 27 December 2026: a closed
 * box, a list that opens under it, a search that filters as she types, no radio marks.
 */
const names = new Intl.DisplayNames(['ar'], { type: 'region' });
const COUNTRIES =
  'JO AF AL DZ AT AU BH BE BR CA CN CY EG FR DE GR IN IQ IT JP KW LB LY MA NL NO OM PK PS QA SA SD SE SY TN TR AE GB US YE'
    .split(' ')
    .map((code) => ({ code, nameAr: names.of(code) ?? code, nameEn: code }));
const API = 'http://localhost:4000';
const LISTS = {
  countries: COUNTRIES,
  legalForms: [
    {
      code: 'LIMITED_LIABILITY',
      nameAr: 'شركة ذات مسؤولية محدودة',
      nameEn: 'Limited liability company',
    },
  ],
};

const PERSON = {
  id: 'cust-1',
  prospectId: null,
  customerType: 'INDIVIDUAL',
  legalName: 'كريم الشامي',
  givenName: 'كريم',
  fatherName: null,
  grandfatherName: null,
  familyName: 'الشامي',
  dateOfBirth: '1988-02-29',
  nationality: 'EG',
  nationalityNameAr: 'مصر',
  country: null,
  countryNameAr: null,
  registrationNumber: null,
  taxRegistrationNumber: null,
  registeredAddress: null,
  natureOfBusiness: null,
  languagePreference: 'AR',
  status: 'PENDING_KYC',
  classification: 'CONFIDENTIAL',
  ownerUserId: 'user-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  nationalId: null,
  passportNumber: '******4411',
  contactPhone: '***-7890',
  contactEmail: '***@example.test',
  missingFields: [
    { field: 'placeOfBirth', owner: null },
    { field: 'relationshipPurpose', owner: null },
  ],
};

const COMPANY = {
  ...PERSON,
  customerType: 'CORPORATE',
  legalName: 'شركة المنارة',
  givenName: null,
  familyName: null,
  dateOfBirth: null,
  nationality: 'JO',
  nationalityNameAr: 'الأردن',
  passportNumber: null,
  registrationNumber: 'REG-4471',
  capitalAmount: '50000.000',
  legalFormNameAr: 'شركة ذات مسؤولية محدودة',
  seniorManagementNames: ['سامي حداد', 'رنا عودة'],
  missingFields: [{ field: 'address', owner: 'ليلى حداد' }],
};

async function signIn(page: Page, roles: string[]) {
  // Everything not named by a test answers with an empty list, so no read is left hanging.
  await page.route(`${API}/**`, (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'sales@ibms.test',
        fullName: 'موظف المبيعات',
        languagePreference: 'AR',
        mfaEnabled: true,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        organizationType: 'BROKERAGE',
        organizationName: { ar: 'مكتب ناصر', en: 'Nasser' },
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route(`${API}/customers/form-lists`, (route) =>
    route.fulfill({ status: 200, json: LISTS }),
  );
}

async function mockFile(page: Page, customer: unknown) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const record = (page_: Page, url: string, answer: unknown, status = 200) =>
    page_.route(url, (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, json: answer });
      }
      sent.push({
        url: new URL(route.request().url()).pathname,
        body: route.request().postDataJSON() as Record<string, unknown>,
      });
      return route.fulfill({ status, json: customer });
    });
  await record(page, `${API}/customers/cust-1`, customer);
  await record(page, `${API}/customers/cust-1/file-details`, customer);
  return sent;
}

async function openInsured(page: Page) {
  await signIn(page, ['SALES_RELATIONSHIP_OFFICER']);
  await mockFile(page, COMPANY);
  await page.goto('/customers/cust-1?pane=insured');
  await page.getByTestId('insured-new').click();
  return page.getByTestId('insured-panel');
}

for (const width of [1440, 390]) {
  test(`the list opens under its box, filters as she types and closes on the choice at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const panel = await openInsured(page);
    const country = panel.getByTestId('insured-nationality');
    const box = country.locator('[data-pick-open]');
    await expect(box).toHaveText('اختر');
    await expect(country.locator('[data-dropdown-panel]')).toBeHidden();

    const list = await openDropdown(country);
    await expect(list.getByRole('option')).toHaveCount(COUNTRIES.length);
    // The box itself is where she types, and there is no second box in the list.
    await expect(list.locator('input')).toHaveCount(0);
    const typing = (await country.locator('[data-pick-search]').boundingBox())!;
    const at = (await box.boundingBox())!;
    expect(typing.y).toBeGreaterThanOrEqual(at.y);
    expect(typing.y + typing.height).toBeLessThanOrEqual(at.y + at.height);
    // Inside the window, whole, and attached to its box.
    const [l, b] = [await list.boundingBox(), await box.boundingBox()];
    expect(l!.x).toBeGreaterThanOrEqual(0);
    expect(l!.x + l!.width).toBeLessThanOrEqual(width);
    expect(l!.y).toBeGreaterThanOrEqual(0);
    expect(l!.y + l!.height).toBeLessThanOrEqual(900);
    expect(
      Math.min(
        Math.abs(l!.y - b!.y - b!.height),
        Math.abs(b!.y - l!.y - l!.height),
      ),
    ).toBeLessThan(8);
    if (process.env.DROPDOWN_PICTURES)
      await page.screenshot({
        path: `${process.env.DROPDOWN_PICTURES}/list-${width}.jpg`,
        quality: 80,
      });

    await country.locator('[data-pick-search]').fill('امار');
    await expect(list.getByRole('option')).toHaveCount(1);
    if (process.env.DROPDOWN_PICTURES)
      await page.screenshot({
        path: `${process.env.DROPDOWN_PICTURES}/search-${width}.jpg`,
        quality: 80,
      });
    await list.getByRole('option').click();
    await expect(list).toBeHidden();
    await expect(box).toContainText('الإمارات');
    if (process.env.DROPDOWN_PICTURES)
      await page.screenshot({
        path: `${process.env.DROPDOWN_PICTURES}/closed-${width}.jpg`,
        quality: 80,
      });
  });
}

test('a list written as a `<select>` is the same list, by hand and by keyboard', async ({
  page,
}) => {
  const panel = await openInsured(page);
  const role = panel.locator('select[name="role"]');
  const box = panel
    .locator('[data-dropdown]')
    .filter({ has: page.locator('select[name="role"]') });
  const list = await openDropdown(box);
  await expect(box.locator('[data-pick-search]')).toBeFocused();
  await list.getByRole('option').last().click();
  const last = await role.inputValue();
  expect(last).not.toBe('');
  await expect(list).toBeHidden();

  // The keyboard: the box, the arrow, Enter — and Escape closes the list, not the panel.
  await expect(role).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(list).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  expect(await role.inputValue()).not.toBe(last);
  await page.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(panel).toBeVisible();
});

test('nothing matching is said in words, and a press outside closes the list unchanged', async ({
  page,
}) => {
  const panel = await openInsured(page);
  const country = panel.getByTestId('insured-nationality');
  await pickByName(country, 'مصر');
  const list = await openDropdown(country);
  await expect(list.locator('[aria-selected="true"]')).toContainText('مصر');
  await country.locator('[data-pick-search]').fill('لاشيء');
  await expect(list.locator('[data-pick-empty]')).toBeVisible();
  await panel.getByRole('heading').first().click();
  await expect(list).toBeHidden();
  await expect(country.locator('[data-pick-open]')).toContainText('مصر');
});

test('an unanswered required list is refused by name, and an open one is accessible', async ({
  page,
}) => {
  const panel = await openInsured(page);
  await page.getByTestId('insured-save').click();
  await expect(
    panel.getByTestId('insured-nationality').locator('[data-pick-open]'),
  ).toHaveAttribute('aria-invalid', 'true');
  await openDropdown(panel.getByTestId('insured-nationality'));
  const found = await new AxeBuilder({ page })
    .include('[data-testid="insured-panel"]')
    .analyze();
  expect(
    found.violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    ),
  ).toEqual([]);
});
