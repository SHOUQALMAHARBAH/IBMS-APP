/**
 * MODULE 3 ITEM 0, AS AN ACT — an individual answers their own eight questions (owner decision 214
 * row 13), on the real screen, and the answers are there when somebody comes back.
 *
 * ⚠️ The act that stood here could only ask the api whether an individual was REFUSED, because the
 * questions were not written yet. It said it would fail on the day they were.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  LIVE_API_URL,
  liveAccessToken,
  liveNationalNumber,
  liveStackReason,
  signInLive,
} from '../support/live';
import { expectAbsentWithin } from '../support/anchored';

test.describe('live — an individual is asked their own questions', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  const question = (page: Page, id: string) =>
    page.locator(`[data-question="${id}"]`);
  const answer = (page: Page, id: string, value: string) =>
    question(page, id).locator(`[data-answer="${value}"]`);

  test('the eight are asked, a missing one is named, and the answers come back', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const token = await liveAccessToken('sales');
    const api = async (path: string, data: unknown) => {
      const res = await page.request.post(`${LIVE_API_URL}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        data,
      });
      expect(res.status(), `${path}: ${await res.text()}`).toBe(201);
      return ((await res.json()) as { id: string }).id;
    };
    const customerId = await api('/customers', {
      customerType: 'INDIVIDUAL',
      givenName: 'رنا',
      familyName: `تجربة ${Date.now()}`,
      nationalId: liveNationalNumber(),
      contactPhone: '+962790001122',
      contactEmail: 'rana.trial@example.test',
      languagePreference: 'AR',
      dateOfBirth: '1990-01-11',
      nationality: 'JO',
    });
    await api('/risk-profiles', { customerId, siteLabel: 'المنزل' });

    await signInLive(page, 'sales');
    await page.goto(`/needs-assessments/new?customerId=${customerId}`);
    const profile = page.locator('#rp-select');
    await expect(profile).toBeVisible();
    await profile.selectOption({ label: 'المنزل' });

    const form = page.getByTestId('needs-questionnaire');
    await expect(question(page, 'wantsToInsure')).toContainText(
      'ما الذي تريد تأمينه؟',
    );
    // Not one of the thirteen, and not the two questions nobody has a reason to be asked yet.
    for (const id of ['employeeCount', 'vehicleTypeAndYear', 'homeOwnership'])
      await expectAbsentWithin(form, (scope) =>
        scope.locator(`[data-question="${id}"]`),
      );

    const save = form.locator('button[type="submit"]');
    await save.click();
    await expect(question(page, 'wantsToInsure')).toContainText(
      'أجب عن هذا السؤال.',
    );

    await answer(page, 'wantsToInsure', 'vehicle').check();
    await answer(page, 'wantsToInsure', 'home').check();
    await answer(page, 'whoIsCovered', 'customer').check();
    await answer(page, 'whoIsCovered', 'children').check();
    await question(page, 'vehicleTypeAndYear')
      .locator('input')
      .fill('كيا سبورتاج، 2019');
    await answer(page, 'homeOwnership', 'owned').check();
    await page.locator('#q-homeApproximateValue').fill('85000');
    await answer(page, 'hasCurrentInsurance', 'no').check();
    await answer(page, 'claimedInLastThreeYears', 'no').check();
    await answer(page, 'travelsRegularly', 'yes').check();
    await answer(page, 'wantsRegularIncome', 'no').check();
    await save.click();

    await expect(page).toHaveURL(/\/needs-assessments\/[0-9a-f-]{36}/);
    await page.reload();
    const kept = page.getByTestId('assessment-answers');
    await expect(kept).toContainText('مركبة، منزل');
    await expect(kept).toContainText('كيا سبورتاج، 2019');
    await expect(kept).toContainText('ملك');
    // The budget was left empty, and the page says so rather than showing a zero.
    await expect(kept).toContainText('لم يُجب');
  });
});
