import { expect, test } from '@playwright/test';
import { DOMAIN_REFUSAL_SENTENCE } from '../../lib/i18n/domain-refusal';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { expectAbsentWithin } from '../support/anchored';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { giveMandateReason } from '../support/mandate-reason';
import { fillDay, throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  putInForce,
  throughTheScreeningWarning,
} from '../support/module-7-live';
import {
  aPolicyNumber,
  answerOf,
  call,
  LIVE_COMPANY_ONE,
  officeDay,
  openIssuedPolicy,
  openRequestAtCompany,
  openRequestAtOffice,
  picture,
  readyToIssue,
  submitPanel,
  type GateJourney,
} from '../support/module-19-live';

/**
 * MODULE 19, PART 2 — ONE POLICY, FROM THE CUSTOMER'S CHOICE TO THE COMPANY'S MONEY, on the real api.
 *
 * The company issues it, the office sends it back once, the corrected one is received, checked and
 * invoiced, it is changed once, and the company writes down what it received. ⛔ Nothing intercepts a
 * request. Serial: one act, and each step is named after the item it proves.
 */

const ar = (key: TranslationKey) => translate('AR', key);
const says = (code: keyof typeof DOMAIN_REFUSAL_SENTENCE) =>
  ar(DOMAIN_REFUSAL_SENTENCE[code]);

const RETURNED = 'عنوان المستودع في الوثيقة ليس العنوان المطلوب.';

test.describe('live — module 19 part 2: one policy, from the choice to the money', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  const number = aPolicyNumber();
  let j: GateJourney;
  let policyId = '';

  test('items 1 · 4 — the company starts from the chosen price: every figure is already there, and the request says it is being issued', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    j = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة السنابل للتجارة ${String(Date.now()).slice(-6)}`,
    );
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, j, 'issuance');
    const pane = page.getByTestId('company-issuance');
    await picture(page, 'company-before-start');
    await pane.getByTestId('company-issuance-start').click();
    await expect(pane.getByTestId('company-issuance-draft')).toBeVisible();
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'قيد إصدار الوثيقة',
    );

    await pane.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await expect(form.locator('[name="premium"]')).toHaveValue(/^1000/);
    await expect(form.locator('[name="taxes"]')).toHaveValue(/^160/);
    await expect(form.locator('[name="fees"]')).toHaveValue(/^20/);
    await expect(form.getByTestId('company-policy-total')).toContainText(
      '1,180.000',
    );
    await expect(form.locator('[name^="limitName-"]').first()).toHaveValue(
      'لكل حادث',
    );
    await expect(form.locator('[name="deductible"]')).toHaveValue(/^250/);
    await picture(page, 'company-policy-form');

    // ITEM 2 — one figure away from the price the customer agreed to, saved, and it stops the issue.
    await form.locator('[name="policyNumber"]').fill(number);
    await form.locator('[name="deductible"]').fill('500.000');
    await addPaper(form, 'company-policy-file');
    await submitPanel(page, 'company-policy-panel', 'company-policy-save');
  });

  test('item 2 — a difference from the quotation is shown beside it and the policy does not go out, on the screen or by the route', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, j, 'issuance');
    const pane = page.getByTestId('company-issuance');
    const difference = pane.locator('[data-issue-difference]').first();
    await expect(difference).toContainText('250.000');
    await expect(difference).toContainText('500.000');
    const issue = pane.getByTestId('company-policy-issue');
    await expect(issue).toHaveAttribute('aria-disabled', 'true');
    await expect(pane.locator('[data-issue-note]')).toHaveText(
      ar('m19CiOffStops'),
    );
    await picture(page, 'company-difference');

    const at = `/company-gate/requests/${j.requestId}/issuance`;
    const { savedAt } = await call<{ savedAt: string }>(
      ['approver', j.company],
      'get',
      at,
    );
    const refused = await answerOf(
      ['approver', j.company],
      'post',
      `${at}/issue`,
      { savedAt },
    );
    expect(refused).toMatchObject({
      status: 422,
      code: 'GATE_POLICY_DIFFERS_FROM_THE_QUOTATION',
    });

    // Put back as it was agreed, saved, left and opened again: the value is there.
    await pane.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await expect(form.locator('[name="policyNumber"]')).toHaveValue(number);
    await form.locator('[name="deductible"]').fill('250.000');
    await submitPanel(page, 'company-policy-panel', 'company-policy-save');
    await expect(pane.locator('[data-issue-difference]')).toHaveCount(0);
    await page.reload();
    await settleLive(page);
    await openTab(page, 'issuance');
    await expect(issue).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('items 3 · 4 · 6 — another person than the one who priced issues it; it reaches the office with the time it arrived', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, j, 'issuance');
    await page.getByTestId('company-policy-issue').click();
    const version = page.locator('[data-company-policy-version="1"]');
    await expect(version).toContainText(number);
    await expect(version).toHaveAttribute(
      'data-company-policy-standing',
      'ARRIVED',
    );
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'أُرسلت الوثيقة إلى المكتب',
    );
    await picture(page, 'company-issued');

    // ITEM 1 — each move with who and when, in the request's own history.
    await openTab(page, 'history');
    const events = page.getByTestId('company-gate-events');
    for (const state of [
      'ISSUANCE_PENDING',
      'POLICY_ISSUED',
      'SENT_TO_BROKER',
    ]) {
      await expect(
        events.locator(`[data-gate-event="${state}"]`),
        `no «${state}» in the history`,
      ).toHaveCount(1);
    }
  });

  test('item 5 — the office reads what the company stated, edits none of it, and sends the mistake back with its reason', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'placement');
    const line = await openRequestAtOffice(page, j);
    const part = line.getByTestId(`gate-issuance-${j.submissionId}`);
    await expect(part.getByTestId('gate-policy-arrived')).toBeVisible();
    await part.getByTestId('gate-show-policy').click();
    await expect(part).toContainText(number);
    await expect(part.getByTestId('due-to-company')).toContainText('1,180.000');
    // No box to type in stands beside what the company stated.
    await expectAbsentWithin(part, (scope) =>
      scope.locator('input, textarea, select'),
    );
    await picture(page, 'office-policy-arrived');

    await part.getByTestId('gate-return').click();
    const panel = page.getByTestId('gate-return-panel');
    // Sent empty first: it is asked for, and nothing goes.
    await panel.getByTestId('gate-return-submit').click();
    await expect(panel.locator('[name="returnReason"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.locator('[name="returnReason"]').fill(RETURNED);
    await submitPanel(page, 'gate-return-panel', 'gate-return-submit');
    await expect(part.getByTestId('gate-policy-returned')).toContainText(
      RETURNED,
    );
  });

  test('item 5 — the company reads the reason, corrects the same policy under the same number, and sends it again', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, j, 'issuance');
    const pane = page.getByTestId('company-issuance');
    await expect(pane.locator('[data-policy-returned]').first()).toContainText(
      RETURNED,
    );
    await pane.getByTestId('company-policy-fill').click();
    const form = page.getByTestId('company-policy-form');
    await expect(form.locator('[name="policyNumber"]')).toHaveValue(number);
    await form
      .locator('[name="correctionNote"]')
      .fill('صُحّح عنوان المستودع كما طلبه المكتب.');
    await form
      .locator('[name="subjectMatter"]')
      .fill('بضاعة مستودع في منطقة ماركا، عمّان');
    // A corrected policy is a new paper: the first version's file stays with the first version.
    await addPaper(form, 'company-policy-file');
    await submitPanel(page, 'company-policy-panel', 'company-policy-save');
    await pane.getByTestId('company-policy-issue').click();
    await expect(
      page.locator('[data-company-policy-version="2"]'),
    ).toHaveAttribute('data-company-policy-standing', 'ARRIVED');
    await picture(page, 'company-corrected');
  });

  test('items 1 · 5 — the office receives it: an ordinary policy with its file and its invoice of three figures, nothing typed again', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    const line = await openRequestAtOffice(page, j);
    const part = line.getByTestId(`gate-issuance-${j.submissionId}`);
    await part.getByTestId('gate-receive').click();
    const panel = page.getByTestId('gate-receive-panel');
    const missing = panel.locator('[name="missingContentReason"]');
    if (await missing.isVisible())
      await missing.fill('طُلبت البيانات الناقصة من الشركة هاتفياً.');
    await giveMandateReason(page, panel);
    await picture(page, 'office-receive');
    await panel.getByTestId('gate-receive-submit').click();
    await throughTheScreeningWarning(page, panel);
    await expect(part.getByTestId('gate-policy-received')).toBeVisible();
    await expect(
      line.getByTestId(`rfq-gate-state-${j.submissionId}`),
    ).toHaveAttribute('data-state', 'COMPLETED');
    await expect(
      part.getByTestId('gate-issuance-said'),
      'the invoice did not follow the policy',
    ).toHaveText(ar('m19OiReceiveSaved'));

    await part.getByRole('link', { name: ar('m19OiOpenPolicy') }).click();
    await expect(page.getByTestId('policy-from-company')).toBeVisible();
    policyId = page.url().split('/policies/')[1].split(/[?#]/)[0];
    const main = page.locator('main');
    await expect(main).toContainText(number);
    await openTab(page, 'stated');
    await expect(page.getByTestId('policy-stated')).toContainText('250.000');
    await picture(page, 'office-policy-page');

    const { items } = await call<{
      items: {
        policyId: string;
        premiumAmount: string;
        taxAmount: string;
        feesAmount: string;
        totalAmount: string;
      }[];
    }>(['finance'], 'get', `/invoices?customerId=${j.customer.id}`);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ policyId });
    expect(
      [
        items[0].premiumAmount,
        items[0].taxAmount,
        items[0].feesAmount,
        items[0].totalAmount,
      ].map(Number),
    ).toEqual([1000, 160, 20, 1180]);
  });

  test('item 5 — the office’s own check runs against the quotation by another person, and the policy comes into force', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await putInForce(policyId);
    await signInLive(page, 'policyCheck');
    await throughTheRail(page, '/policies');
    await page.goto(`/policies/${policyId}`);
    await settleLive(page);
    await openTab(page, 'checking');
    await expect(page.getByTestId('policy-checking')).toBeVisible();
    await picture(page, 'office-policy-checked');
  });

  test('item 7 — a change is asked for in the office, waits for the company, and lands with the company’s own figures', async ({
    page,
    browser,
  }) => {
    test.setTimeout(420_000);
    await signInLive(page, 'placement');
    await page.goto(`/policies/${policyId}`);
    await settleLive(page);
    await page.getByTestId('policy-endorsements-link').click();
    await page.getByTestId('endorsement-open').click();
    const panel = page.getByTestId('endorsement-panel');
    await panel
      .getByTestId('endorsement-change-type')
      .selectOption('sum_insured_increase');
    await panel.locator('[name="premiumAmount"]').fill('100.000');
    await fillDay(panel, 'endorsement-effective-from', officeDay(1));
    await picture(page, 'office-endorsement-form');
    await giveMandateReason(page, panel);
    await panel.locator('button[type="submit"]').click();
    await throughTheScreeningWarning(page, panel);
    await expect(panel).toBeHidden({ timeout: 30_000 });
    const endorsements = page.locator('main');
    await endorsements
      .getByRole('button', { name: ar('m19OiSendChange') })
      .click();
    await expect(endorsements).toContainText('أُرسل إلى الشركة في', {
      timeout: 30_000,
    });

    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const company = await context.newPage();
    try {
      await signInLive(company, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await throughTheRail(company, '/company-gate');
      await openTab(company, 'changes');
      const change = company
        .locator('[data-company-change]')
        .filter({ hasText: number });
      await expect(change).toHaveCount(1);
      await expect(change).not.toContainText('100.000');
      await picture(company, 'company-changes');
      await change.locator('[data-testid^="company-change-confirm-"]').click();
      const answer = company.getByTestId('company-change-form');
      await answer.locator('[name="endorsementNumber"]').fill('E-1');
      await fillDay(answer, 'company-change-issued-on', officeDay(0));
      await answer.locator('[name="premium"]').fill('90.000');
      await answer.locator('[name="taxes"]').fill('14.400');
      await answer.locator('[name="fees"]').fill('2.000');
      await expect(answer.getByTestId('company-change-total')).toContainText(
        '106.400',
      );
      await addPaper(answer, 'company-change-file');
      await picture(company, 'company-change-answer');
      await submitPanel(company, 'company-change-panel', 'company-change-send');
    } finally {
      await context.close();
    }

    await page.reload();
    await settleLive(page);
    const landed = page.locator('[data-gate-change]').first();
    await expect(landed).toContainText('E-1');
    await expect(landed).toContainText('106.400');
    await picture(page, 'office-change-answered');
  });

  test('item 8 — the company’s book: what is due to it, gross and with the change; a receipt it writes down, and no word of commission', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    const look = await openIssuedPolicy(page, number);
    // 1,180 + 106.400.
    await expect(look).toContainText('1,286.400');
    await look.getByTestId('company-receipt-new').click();
    const form = page.getByTestId('company-receipt-form');
    await form.getByTestId('company-receipt-save').click();
    await expect(form.locator('[name="amount"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await form.locator('[name="amount"]').fill('5000.000');
    await fillDay(form, 'company-receipt-day', officeDay(0));
    await form.locator('[name="reference"]').fill('RC-1');
    await form.getByTestId('company-receipt-save').click();
    await expect(page.getByRole('dialog')).toContainText(
      says('GATE_RECEIPT_ABOVE_WHAT_IS_DUE'),
    );
    await form.locator('[name="amount"]').fill('1000.000');
    await form.getByTestId('company-receipt-save').click();
    await expect(look).toContainText('286.400');
    await picture(page, 'company-issued-policy');

    const { body } = await answerOf(
      ['approver', LIVE_COMPANY_ONE],
      'get',
      '/company-gate/policies',
    );
    expect(JSON.stringify(body)).not.toMatch(/commission|invoice|collected/i);
    const office = await answerOf(
      ['placement'],
      'get',
      `/rfq-gate/office-policies/${policyId}`,
    );
    expect(JSON.stringify(office.body)).not.toMatch(/RC-1|receipt/i);
  });
});
