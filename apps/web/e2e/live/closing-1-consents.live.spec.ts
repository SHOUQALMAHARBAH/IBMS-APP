import { expect, test } from '@playwright/test';
import {
  freshCustomers,
  type LiveCustomer,
} from '../support/broker-relations-live';
import { day } from '../support/claims-live';
import { ar, shoot, STAMP } from '../support/closing-1-records-live';
import { liveStackReason, signInLive } from '../support/live';
import { read, send } from '../support/module-7-live';
import { fillDay, throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1, items 3 to 5 — a consent taken back and the customer told (PRIV-SOP-04), what a privacy
 * notice says (PRIV-STD-01 6.5) and a risk accepted until a day (PRIV-SOP-02), on the real api.
 * ⛔ No request is intercepted. Serial.
 */
interface Consent {
  id: string;
  purpose: string;
  isActive: boolean;
  isForTheContract: boolean;
  withdrawalReason: string | null;
  withdrawalToldOn: string | null;
  withdrawalToldChannel: string | null;
}
const RISK = `حقل لا يقبل التشفير في برنامج قديم ${STAMP}`;
let customer: LiveCustomer;

const consents = () =>
  read<Consent[]>('sales', `/consent-records?customerId=${customer.id}`);

test.describe('live — closing stage 1: consents, the notice and an accepted risk', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    [customer] = await freshCustomers(1);
    for (const purpose of ['MARKETING', 'OTHER', 'UNDERWRITING'])
      await send('sales', '/consent-records', {
        customerId: customer.id,
        purpose,
        granted: true,
        channel: 'IN_PERSON',
      });
  });

  test('a customer stops the marketing: his reason is kept, and the day he was told is recorded after it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/consent');
    await page
      .locator('main [data-entity-search-term="dataSubject"]')
      .fill(customer.legalName.trim());
    await page.locator(`[data-entity-search-option="${customer.id}"]`).click();
    await page
      .getByRole('button', { name: ar('consFilterButton'), exact: true })
      .click();
    const row = page
      .locator('main tr')
      .filter({ hasText: customer.legalName.trim() })
      .filter({ hasText: ar('consPurposeOptMarketing') });
    await row
      .getByRole('button', { name: ar('consConfirmWithdrawal') })
      .click();
    await page
      .getByTestId('consent-withdrawal-reason')
      .fill('لا يريد رسائل عروض بعد اليوم.');
    await shoot(page, 'consent-withdraw');
    await page.getByTestId('consent-withdrawal-save').click();
    await expect(page.getByTestId('consent-withdrawal-panel')).toBeHidden();
    await expect(row).toContainText(ar('c1pConsentNotTold'));

    await row.getByRole('button', { name: ar('c1pConsentToldOpen') }).click();
    await fillDay(page, 'consent-told-on', day(0));
    await page.getByTestId('consent-told-channel').selectOption('PHONE');
    await page.getByTestId('consent-withdrawal-save').click();
    await expect(page.getByTestId('consent-withdrawal-panel')).toBeHidden();
    await shoot(page, 'consent-told');
    const kept = (await consents()).find((c) => c.purpose === 'MARKETING');
    expect(kept).toMatchObject({
      isActive: false,
      withdrawalReason: 'لا يريد رسائل عروض بعد اليوم.',
      withdrawalToldOn: day(0),
      withdrawalToldChannel: 'PHONE',
    });
  });

  test('he does not say which one: everything the contract does not need goes, and what it needs stays', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/customers');
    await page.goto(`/customers/${customer.id}?pane=consents`);
    await page.getByTestId('consent-withdraw-all').click();
    await expect(page.getByTestId('consent-all-goes')).toContainText(
      ar('consPurposeOptOther'),
    );
    await expect(page.getByTestId('consent-all-stays')).toContainText(
      ar('consPurposeOptUnderwriting'),
    );
    await page.getByTestId('consent-told-now').check();
    await page.getByTestId('consent-told-channel').selectOption('IN_PERSON');
    await shoot(page, 'consent-withdraw-all');
    await page.getByTestId('consent-withdrawal-save').click();
    await expect(page.getByTestId('consent-withdrawal-panel')).toBeHidden();
    const active = (await consents()).filter((c) => c.isActive);
    // The consent he gave with his file, to reach the insurer, is one the contract needs: it stays too.
    expect(active.map((c) => c.purpose)).toContain('UNDERWRITING');
    expect(active.filter((c) => !c.isForTheContract)).toEqual([]);
  });

  test('a privacy notice is published with three of its five things, and the list names the other two', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/privacy-notices');
    await page.locator('[data-new-notice]').click();
    const panel = page.getByTestId('privacy-notices-panel');
    await panel
      .locator('select[name="touchpoint"]')
      .selectOption('renewal_cross_sell');
    await panel
      .locator('textarea[name="textAr"]')
      .fill(`نصّ تجريبي — نوضّح لك لماذا نجمع بياناتك ومدة حفظها. ${STAMP}`);
    await panel
      .locator('textarea[name="textEn"]')
      .fill(
        `SAMPLE TEXT: why we collect your data and how long we keep it. ${STAMP}`,
      );
    for (const part of ['PURPOSES', 'RETENTION', 'RIGHTS'])
      await panel.getByTestId(`notice-part-${part}`).check();
    await panel.getByRole('button', { name: ar('pnPublishButton') }).click();
    const asked = page.getByTestId('privacy-notice-publish');
    await expect(asked).toContainText(ar('c1pNoticeRecipients'));
    await shoot(page, 'notice-parts');
    const published = page.waitForResponse(
      (r) =>
        r.url().endsWith('/privacy-notices') && r.request().method() === 'POST',
    );
    await asked.getByRole('button', { name: ar('pnPublishButton') }).click();
    const notice = (await (await published).json()) as {
      missingContents: string[];
    };
    expect(notice.missingContents).toEqual(['WHO_WE_ARE', 'RECIPIENTS']);
    await expect(panel).toBeHidden();
    await expect(page.locator('main')).toContainText(ar('c1pNoticeWho'));
  });

  test('a risk that cannot be treated now is accepted until a day with its action, and taken back', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/operational-pi-risk');
    await page.getByTestId('op-new').click();
    await page.getByTestId('op-risk-form').getByRole('textbox').fill(RISK);
    await page
      .getByTestId('op-risk-form')
      .getByRole('button', { name: ar('opLogRiskButton') })
      .click();
    const row = page.locator('main tr').filter({ hasText: RISK });
    await expect(row).toBeVisible();
    await expect(page.getByTestId('op-panel')).toBeHidden();

    await row.getByRole('button', { name: ar('c1pRiskAnswer') }).click();
    await fillDay(page, 'risk-accept-until', day(0));
    await page
      .getByTestId('risk-accept-why')
      .fill('المورّد الجديد قيد التعاقد، والبرنامج الحالي لا يدعم ذلك.');
    await page
      .getByTestId('risk-accept-plan')
      .fill('يُستبدل البرنامج قبل نهاية السنة.');
    await page.getByTestId('risk-accept-save').click();
    await expect(page.getByTestId('op-panel')).toContainText(
      ar('c1pRiskLaterDay'),
    );
    await fillDay(page, 'risk-accept-until', day(60));
    await shoot(page, 'risk-accept');
    await page.getByTestId('risk-accept-save').click();
    await expect(page.getByTestId('op-panel')).toBeHidden();
    await expect(row).toContainText('المورّد الجديد قيد التعاقد');

    await row.getByRole('button', { name: ar('c1pRiskAnswer') }).click();
    await page.getByTestId('risk-accept-withdraw').click();
    await expect(page.getByTestId('op-panel')).toBeHidden();
    await expect(row).not.toContainText('المورّد الجديد قيد التعاقد');
  });
});
