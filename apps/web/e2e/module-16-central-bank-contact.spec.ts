import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/*
 * LEFT FROM MODULE 12, ITEM 2 (owner decision 236) — the Central Bank's complaints contact: one box
 * on the provider's screen, with its source and date. ⚠️ FIXTURES, NOT THE REAL API; every text here
 * is made up.
 */

const API = 'http://localhost:4000';
const CODE = 'provider.legal-value.declare';

const EARLIER = {
  id: 'cb-1',
  text: 'نص تجريبي أول',
  source: 'مصدر تجريبي',
  sourceDate: '2026-12-01',
  recordedByNameShown: 'نادر الشريف',
  recordedAt: '2026-12-02T09:00:00.000Z',
};

async function open(page: Page, first: object) {
  const posted: unknown[] = [];
  await page.route('**/auth/refresh', (r) =>
    r.fulfill({ status: 200, json: { accessToken: 'x' } }),
  );
  await page.route('**/auth/me', (r) =>
    r.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'operator@ibms.test',
        fullName: 'مشغّل المنصّة',
        languagePreference: 'AR',
        mfaEnabled: false,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        roles: ['PLATFORM_OPERATOR'],
        permissions: [CODE],
      },
    }),
  );
  await page.route(`${API}/notifications`, (r) =>
    r.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route(`${API}/legal-values**`, (r) =>
    r.fulfill({ status: 200, json: [] }),
  );
  await page.route(`${API}/central-bank-complaints-contact`, (r) => {
    if (r.request().method() !== 'POST') {
      return r.fulfill({ status: 200, json: first });
    }
    const body = r.request().postDataJSON() as Record<string, string>;
    posted.push(body);
    const row = {
      ...EARLIER,
      id: 'cb-2',
      ...body,
      recordedAt: '2026-12-28T09:00:00.000Z',
    };
    return r.fulfill({
      status: 201,
      json: { current: row, history: [row, EARLIER] },
    });
  });
  await page.goto('/provider-legal-values');
  return { posted, card: page.locator('[data-central-bank-contact]') };
}

test('while empty the card says nothing is printed; a contact asks its source and date before it is saved', async ({
  page,
}) => {
  const { posted, card } = await open(page, { current: null, history: [] });
  await expect(card.locator('[data-cb-contact="empty"]')).toContainText(
    'فلا يُطبَع في آلية الشكاوى شيء',
  );
  await page.getByTestId('cb-contact-edit').click();
  const panel = page.getByTestId('cb-contact-panel');
  await page.getByTestId('cb-contact-text').fill('نص تجريبي ثانٍ');
  await page.getByTestId('cb-contact-save').click();
  await expect(panel.getByText('أدخل المصدر.')).toBeVisible();
  await expect(panel.getByText('أدخل تاريخ المصدر.')).toBeVisible();
  expect(posted).toEqual([]);

  await page.getByTestId('cb-contact-source').fill('مصدر تجريبي ثانٍ');
  await page.getByTestId('cb-contact-source-date').fill('2026-12-20');
  await page.getByTestId('cb-contact-save').click();
  await expect(card.locator('[data-cb-contact="written"]')).toHaveText(
    'نص تجريبي ثانٍ',
  );
  expect(posted).toEqual([
    {
      text: 'نص تجريبي ثانٍ',
      source: 'مصدر تجريبي ثانٍ',
      sourceDate: '2026-12-20',
    },
  ]);
  await card.getByText('ما كُتب من قبل').click();
  await expect(card.locator('[data-cb-contact-earlier]')).toContainText(
    'نص تجريبي أول',
  );
});

test('@a11y the card and its panel have no serious or critical violations', async ({
  page,
}) => {
  await open(page, { current: EARLIER, history: [EARLIER] });
  await page.getByTestId('cb-contact-edit').click();
  await expect(page.getByTestId('cb-contact-panel')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? '')),
  ).toEqual([]);
});
