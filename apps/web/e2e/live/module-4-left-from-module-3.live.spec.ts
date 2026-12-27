/**
 * WHAT WAS LEFT OF MODULE 3 (module 4's brief, «Left from module 3») — on the real api, one act each.
 *
 *   1   two pages opened at once, and nobody is signed out
 *   2   a date and a phone number inside an Arabic sentence are read in their own order
 *   3   Jordan is first and the list is closed until pressed
 *   4   every required box is starred
 *   5   «+ تهيئة عميل جديد» is the main button
 *   6   a second customer with the same national number is refused
 *   7   ten digits, said on the screen
 *   9   the data-subject request is chosen from a list
 *
 * Item 8 (several kinds of disability) is `module-3-disability.live.spec.ts`; item 11 (two late
 * claims) is «decision 229» in `module-10-claims-items.live.spec.ts`; item 10 is not a screen.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { apiFor } from '../support/broker-relations-live';
import { openDropdown } from '../support/pick';

/** The characters of an element's text in the order the eye meets them, left to right. */
async function drawnOrder(page: Page, text: string): Promise<string> {
  return page.evaluate((wanted) => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const at = node.data.indexOf(wanted);
      if (at === -1) continue;
      const range = document.createRange();
      const seen = [...wanted].map((char, i) => {
        range.setStart(node, at + i);
        range.setEnd(node, at + i + 1);
        return { char, x: range.getBoundingClientRect().left };
      });
      if (seen.every((s) => s.x === 0)) continue;
      return seen
        .sort((a, b) => a.x - b.x)
        .map((s) => s.char)
        .join('');
    }
    return 'not on the page';
  }, text);
}

async function openIndividual(page: Page): Promise<void> {
  await page.goto('/customers/new');
  await settleLive(page);
  const fresh = page.getByTestId('wizard-start-new');
  const choice = page.getByRole('button', { name: 'فرد', exact: true });
  await expect(fresh.or(choice).first()).toBeVisible();
  if (await fresh.isVisible()) await fresh.click();
  await choice.click();
  await expect(page.locator('#cust-given-name')).toBeVisible();
}

test.describe('live — left from module 3', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(180_000);
  });

  test('item 1 — four pages opened in the same moment, and every one of them stays signed in', async ({
    page,
    context,
  }) => {
    await signInLive(page, 'sales');
    const pages = await Promise.all(
      Array.from({ length: 4 }, () => context.newPage()),
    );
    await Promise.all(
      pages.map((tab, n) => tab.goto(n % 2 ? '/customers' : '/leads')),
    );
    for (const tab of pages) {
      await expect(tab.locator('[data-pipeline]').first()).toBeVisible({
        timeout: 30_000,
      });
      expect(new URL(tab.url()).pathname).not.toBe('/login');
    }
    // And afterwards: the session those four renewed together still renews.
    await page.reload();
    await expect(page.locator('[data-app-navbar]')).toBeVisible({
      timeout: 30_000,
    });
  });

  test('items 3 · 4 · 5 · 7 — the main button, the stars, Jordan first in a closed list, and ten digits', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await page.goto('/customers');
    await settleLive(page);
    const start = page.getByRole('button', { name: 'تهيئة عميل جديد' });
    await expect(start).toHaveAttribute('data-variant', 'primary');

    await openIndividual(page);
    for (const id of [
      'cust-given-name',
      'cust-family-name',
      'cust-date-of-birth',
      'cust-national-id',
      'cust-phone',
      'cust-email',
    ])
      await expect(
        page
          .locator('form div', { has: page.locator(`#${id}`) })
          .last()
          .getByText('*', { exact: true }),
        `${id} carries no star`,
      ).toBeVisible();

    const nationality = page.locator(
      '[data-country-field="cust-nationality-picker"]',
    );
    await expect(nationality.locator('[data-dropdown-panel]')).toBeHidden();
    const countries = await openDropdown(nationality);
    await expect(countries.locator('[data-pick-option]').first()).toHaveText(
      'الأردن',
    );
    await countries.locator('[data-pick-option]').first().click();

    await page.locator('#cust-given-name').fill('ليلى');
    await page.locator('#cust-family-name').fill('الطراونة');
    await page.locator('#cust-date-of-birth').fill('1991-02-03');
    await page.locator('#cust-phone').fill('+962790000045');
    await page.locator('#cust-email').fill('nine@example.test');
    await page.locator('#cust-national-id').fill('991234567');
    // Said the moment the box is left, and the file is not opened with it.
    await page.locator('#cust-national-id').blur();
    await expect(page.locator('form')).toContainText('عشرة أرقام');
    await expect(page.locator('#cust-national-id')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  test('item 6 — the same national number a second time is refused by the name of the customer who holds it', async ({
    page,
  }) => {
    const nationalId = liveNationalNumber();
    const api = await apiFor('sales');
    const body = (familyName: string) => ({
      customerType: 'INDIVIDUAL',
      givenName: 'هبة',
      familyName,
      nationality: 'JO',
      nationalId,
      dateOfBirth: '1985-05-05',
      contactPhone: '+962790000046',
      contactEmail: `dup.${nationalId}@example.test`,
      languagePreference: 'AR',
    });
    const first = await api.post('/customers', { data: body('الأولى') });
    expect(first.status(), await first.text()).toBe(201);
    const holder = ((await first.json()) as { legalName: string }).legalName;
    await api.dispose();

    await signInLive(page, 'sales');
    await openIndividual(page);
    const nationality = page.locator(
      '[data-country-field="cust-nationality-picker"]',
    );
    await (
      await openDropdown(nationality)
    )
      .locator('[data-pick-option]')
      .first()
      .click();
    await page.locator('#cust-given-name').fill('هبة');
    await page.locator('#cust-family-name').fill('الثانية');
    await page.locator('#cust-date-of-birth').fill('1985-05-05');
    await page.locator('#cust-phone').fill('+962790000047');
    await page.locator('#cust-email').fill('second@example.test');
    await page.locator('#cust-national-id').fill(nationalId);
    const refusal = page.getByText('الرقم الوطني هذا مسجَّل على عميل آخر');
    await expect(async () => {
      if (await page.getByTestId('wizard-finish').isVisible())
        await page.getByTestId('wizard-finish').click();
      else if (await page.getByTestId('wizard-next').isVisible())
        await page.getByTestId('wizard-next').click();
      await expect(refusal.first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 40_000 });
    await expect(refusal.first()).toContainText(holder);
    await expect(page).toHaveURL(/\/customers\/new/);
  });

  test('items 2 · 9 — the request a correction answers is chosen from a list, and the phone number is read in its own order', async ({
    page,
  }) => {
    const nationalId = liveNationalNumber();
    const sales = await apiFor('sales');
    const made = await sales.post('/customers', {
      data: {
        customerType: 'INDIVIDUAL',
        givenName: 'منى',
        familyName: 'الحوراني',
        nationality: 'JO',
        nationalId,
        dateOfBirth: '1987-07-07',
        contactPhone: '+962790000048',
        contactEmail: `dsr.${nationalId}@example.test`,
        languagePreference: 'AR',
      },
    });
    expect(made.status(), await made.text()).toBe(201);
    const id = ((await made.json()) as { id: string }).id;
    await sales.dispose();
    const dpo = await apiFor('dpo');
    const asked = await dpo.post('/dsr', {
      data: {
        customerId: id,
        type: 'CORRECTION',
        requestText: 'رقم هاتفي في ملفي قديم، أرجو تصحيحه',
        intakeChannel: 'WEBSITE_FORM',
      },
    });
    expect(asked.status(), await asked.text()).toBe(201);
    await dpo.dispose();

    await signInLive(page, 'sales');
    await page.goto(`/customers/${id}`);
    await settleLive(page);
    await page.getByTestId('customer-correct-open').click();
    const request = page.getByTestId('correct-dsr');
    await request.selectOption({ index: 1 });
    await page.getByTestId('correct-phone').fill('+962790000049');
    await page.getByTestId('correct-reason').fill('طلب العميل تصحيح رقم هاتفه');
    await page.getByTestId('customer-correct-submit').click();
    await expect(page.getByTestId('customer-correct-form')).toBeHidden({
      timeout: 20_000,
    });

    await openIndividual(page);
    expect(await drawnOrder(page, '+962')).toBe('+962');
  });
});
