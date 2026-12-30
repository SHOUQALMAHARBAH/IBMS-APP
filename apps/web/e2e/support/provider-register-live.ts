import { expect, type Page } from '@playwright/test';
import { A_PDF } from './broker-relations-live';
import { settleLive, signInProviderLive } from './live';
import { reveal, revealAndFill } from './wizard';

/** The provider's operator fills the eight steps of the registration and presses the last button. */
export async function registerOnTheProviderScreen(
  page: Page,
  { run, legalNameAr }: { run: string; legalNameAr: string },
): Promise<string> {
  await signInProviderLive(page);
  await page.goto('/provider-register-office');
  await settleLive(page);
  const upper = run.toUpperCase();
  const typed: Record<string, string> = {
    code: `WO${upper}`.slice(0, 40),
    legalNameAr,
    legalName: `Walk Brokerage ${run}`,
    nationalEstablishmentNo: `NO${upper}`,
    commercialRegistrationNo: `CO${upper}`,
    taxNumber: `TO${upper}`,
    licenseNumber: `تجريبي/${run}`,
    licenseIssuedAt: '2026-03-01',
    licenseExpiresAt: '2028-12-31',
    address: 'عمّان، شارع الجامعة',
    phone: '+962790000000',
    email: `office.${run}@example.test`,
    generalManagerName: 'مدير المكتب التجريبي',
    complianceOfficerName: 'مسؤول الامتثال التجريبي',
    complianceOfficerEmail: `compliance.${run}@example.test`,
    piPolicyNumber: `PI${upper}`,
    piCoverageLimit: '250000.000',
    piExpiresAt: '2028-12-31',
    iban: 'JO94CBJO0010000000000131000302',
    subdomain: `wo${run}`,
  };
  for (const [field, value] of Object.entries(typed)) {
    await revealAndFill(page, page.locator(`[data-field="${field}"]`), value);
  }
  for (const field of [
    'legalFormId',
    'licensingAuthorityId',
    'countryId',
    'cityId',
    'bankId',
    'currencyId',
    'piInsurerName',
  ]) {
    const list = page.locator(`[data-field="${field}"]`);
    await reveal(page, list);
    await list.selectOption({ index: 1 });
  }
  const line = page.locator('[data-line]').first();
  await reveal(page, line);
  await line.check();

  // The licence paper is uploaded, and the box says its name once it is stored.
  await reveal(page, page.getByTestId('provider-certificatePaper-choose'));
  await page
    .getByTestId('provider-certificatePaper')
    .setInputFiles({ ...A_PDF, name: 'licence.pdf' });
  await expect(page.getByTestId('provider-certificatePaper-name')).toHaveText(
    'licence.pdf',
    { timeout: 30_000 },
  );

  const submit = page.locator('button[type="submit"]').last();
  await reveal(page, submit);
  const answered = page.waitForResponse(
    (r) =>
      r.url().endsWith('/provider/brokerage-offices') &&
      r.request().method() === 'POST',
  );
  await submit.click();
  const res = await answered;
  expect(res.ok(), `the registration answered ${res.status()}`).toBe(true);
  await expect(page.getByTestId('registered-office')).toContainText(
    legalNameAr,
  );
  return ((await res.json()) as { id: string }).id;
}
