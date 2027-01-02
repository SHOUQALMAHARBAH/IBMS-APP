import { expect, test, type Page } from '@playwright/test';
import {
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import {
  aNewCompany,
  read,
  shoot as shootInto,
  type LiveCompany,
} from '../support/module-7-live';

/**
 * THE CLOSING STAGE, ITEM 8 (owner decision 252 item 2) — one box above every screen: a customer, a policy, a claim,
 * an invoice, a request or an application, by a name or a number. ⛔ No request is intercepted.
 */
const shoot = (page: Page, name: string) =>
  shootInto(page, `search-${name}`, 'C1');
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const word = Array.from(
  { length: 7 },
  () => LETTERS[Math.floor(Math.random() * LETTERS.length)],
).join('');
const NAME = `شركة أنوار ${word} المحدودة`;
let company: LiveCompany;

test.describe.serial('live — one search above every screen', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a name typed loosely finds its customer from any screen, and the keyboard opens it', async ({
    page,
  }) => {
    company = await aNewCompany(NAME);
    const addresses: string[] = [];
    page.on('request', (request) => addresses.push(request.url()));
    await signInLive(page, 'sales');
    for (const screen of ['/', '/opportunities']) {
      await page.goto(screen);
      await settleLive(page);
      await expect(page.getByTestId('office-search')).toBeVisible();
    }
    const box = page.getByTestId('office-search');
    await box.fill('شر');
    await expect(page.getByTestId('office-search-word')).toContainText(
      'ثلاثة أحرف',
    );
    await box.fill(`${word} انوار`);
    const found = page.getByTestId('office-search-found');
    const row = found.locator('[data-found-kind="CUSTOMER"]');
    await expect(row).toContainText(NAME);
    await expect(row).toContainText('عميل');
    await shoot(page, 'found');
    await box.press('ArrowDown');
    await box.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/customers/${company.id}$`));
    // ⛔ The name went in the body: no address of the api carried it.
    const sent = addresses.filter((a) => a.startsWith(LIVE_API_URL));
    expect(sent.some((a) => a.endsWith('/office-search'))).toBe(true);
    expect(sent.filter((a) => decodeURIComponent(a).includes(word))).toEqual(
      [],
    );
  });

  test('a policy and a claim are found by their numbers, an invoice by finance, and each opens', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { items: policies } = await read<{
      items: { id: string; policyNumber: string | null }[];
    }>('manager', '/policies?status=ACTIVE&page=0&pageSize=5');
    const policy = policies.find((p) => p.policyNumber)!;
    await signInLive(page, 'manager');
    const box = page.getByTestId('office-search');
    await box.fill(policy.policyNumber!);
    await page
      .locator('[data-found-kind="POLICY"]', { hasText: policy.policyNumber! })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/policies/${policy.id}$`));
    const { items: claims } = await read<{
      items: {
        id: string;
        claimNumber: string | null;
        insurerClaimReference: string | null;
      }[];
    }>('manager', '/claims');
    // A claim goes by its own number, or by the company's where it has none.
    const numberOf = (c: (typeof claims)[number]) =>
      c.claimNumber ?? c.insurerClaimReference;
    const claim = claims.find(numberOf)!;
    await box.fill(numberOf(claim)!);
    await page
      .locator('[data-found-kind="CLAIM"]', { hasText: numberOf(claim)! })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/claims/${claim.id}$`));
  });

  test('⛔ finance finds invoices and no customer’s file; a national number finds nobody', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    const { items } = await read<{
      items: {
        id: string;
        invoiceNumber: { year: number; sequence: number } | null;
      }[];
    }>('finance', '/invoices?page=0&pageSize=20');
    const invoice = items.find((i) => i.invoiceNumber)!;
    const { year, sequence } = invoice.invoiceNumber!;
    const box = page.getByTestId('office-search');
    await box.fill(`${year}/${sequence}`);
    const found = page.getByTestId('office-search-found');
    await expect(
      found.locator('[data-found-kind="INVOICE"]').first(),
    ).toBeVisible();
    await box.fill(word);
    await expect(page.getByTestId('office-search-word')).toContainText(
      'لا نتيجة',
    );
    await box.fill('9871234560');
    await expect(page.getByTestId('office-search-word')).toContainText(
      'لا يُبحث من هنا بالرقم الوطني',
    );
    await shoot(page, 'national-number');
  });
});
