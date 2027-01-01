import { expect, test, type Browser, type Page } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { expectAbsentWithin } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { giveMandateReason } from '../support/mandate-reason';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import {
  collectedPortalPolicy,
  invoicesOf,
  shoot,
  stamp,
  transferCard,
  transferredTo,
} from '../support/module-17-live';
import {
  answerOf,
  call,
  LIVE_COMPANY_ONE,
  LIVE_COMPANY_TWO,
  openCompanyTab,
  openIssuedPolicy,
  submitPanel,
} from '../support/module-19-live';
import { addPaper, putInForce } from '../support/module-7-live';

/**
 * MODULE 17, WHAT WAS LEFT OF MODULE 19 (OWNER DECISION 247) — a company sees the transfer made to it and
 * answers, begins a cancellation or a change of a policy it issued, asks a second person of its own, and
 * is reminded of a paper it did not save. On the running system, and ⛔ nothing here intercepts a request.
 */

const ar = (key: TranslationKey) => translate('AR', key);

/** Somebody else, in a browser of his own. */
async function beside(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
  return context.newPage();
}

/** The issued policy as it stands now: read again, with no panel of the last look over the menu. */
async function freshPolicy(page: Page, policyNumber: string) {
  await page.reload();
  await settleLive(page);
  return openIssuedPolicy(page, policyNumber);
}

/** From the issued policy to the form of a notice about it. */
async function beginNotice(page: Page, policyNumber: string) {
  await freshPolicy(page, policyNumber);
  await page.getByTestId('company-notice-new').click();
  const form = page.getByTestId('company-notice-form');
  await expect(form).toBeVisible();
  return form;
}

/** The office's list of notices, at the one about this policy. */
async function atTheOffice(page: Page, policyNumber: string) {
  await throughTheRail(page, '/rfq-gate-replies');
  await page
    .getByRole('tab', { name: ar('m17OnTab') })
    .or(page.locator('[data-tab="notices"]'))
    .first()
    .click();
  const card = page
    .locator('[data-company-notice]')
    .filter({ hasText: policyNumber });
  await expect(card).toBeVisible({ timeout: 30_000 });
  return card;
}

test.describe('live — module 17: what was left of the insurer’s portal', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(480_000);
  });

  test('left 1 — the company sends a notice of cancellation; the office answers it with a reason, then records a second one with nothing typed again, and no money moves by itself', async ({
    page,
    browser,
  }) => {
    const made = await collectedPortalPolicy(
      LIVE_COMPANY_ONE,
      `شركة الينبوع ${stamp()} للتجارة`,
    );
    // A cancellation is recorded on a policy in force: checked, delivered and received first.
    await putInForce(made.policyId);
    const money = () => invoicesOf(made.journey.customer.id);
    const before = await money();
    const office = await beside(browser);
    try {
      await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      const form = await beginNotice(page, made.policyNumber);
      // Sent empty: every box says it is missing.
      await page.getByTestId('company-notice-send').click();
      await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
      await shoot(page, 'company-notice-refused');
      const fillCancellation = async (reason: string, from: string) => {
        await page
          .getByTestId('company-notice-kind')
          .selectOption('cancellation');
        await page.getByTestId('company-notice-basis').selectOption('pro_rata');
        await fillDay(page, 'company-notice-from', from);
        await page.getByTestId('company-notice-reason').fill(reason);
        await form.locator('[name="premium"]').fill('100.000');
        await form.locator('[name="taxes"]').fill('16.000');
        await form.locator('[name="fees"]').fill('2.000');
      };
      // A day outside the policy's own period is refused, and what was typed stays.
      await fillCancellation('لم تُنفَّذ توصيات المعاينة', officeDay(900));
      await addPaper(form, 'company-notice-file');
      await page.getByTestId('company-notice-send').click();
      await expect(page.getByRole('dialog')).toContainText(
        ar('drGateCompanyNoticeOutsideThePeriod'),
        { timeout: 20_000 },
      );
      await expect(page.getByTestId('company-notice-reason')).toHaveValue(
        'لم تُنفَّذ توصيات المعاينة',
      );
      await fillDay(page, 'company-notice-from', officeDay(30));
      await expect(page.getByTestId('company-notice-total')).toContainText(
        '118.000',
      );
      await shoot(page, 'company-notice');
      await page.getByTestId('company-notice-send').click();
      await expect(page.getByTestId('company-policy-look')).toContainText(
        ar('m17CnStateSent'),
        { timeout: 30_000 },
      );
      await shoot(page, 'company-notice-sent');

      // In the office: the bell, the list from the menu, and an answer with a reason.
      await signInLive(office, 'placement');
      const card = await atTheOffice(office, made.policyNumber);
      await expect(card).toContainText('118.000');
      await expect(card).toContainText('لم تُنفَّذ توصيات المعاينة');
      await shoot(office, 'office-company-notices');
      const { items } = await call<{ items: { kind: string }[] }>(
        ['placement'],
        'get',
        '/notifications',
      );
      expect(items.map((item) => item.kind)).toContain('company_notice_new');
      expect(await money(), 'a notice moves no money').toEqual(before);
      await card.locator('[data-testid^="notice-decline-"]').click();
      const answer = office.getByTestId('notice-panel');
      await answer.getByTestId('notice-send').click();
      await expect(answer.getByTestId('notice-decline-reason')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await answer
        .getByTestId('notice-decline-reason')
        .fill('نُفّذت التوصيات، وأُرسل محضرها إلى الشركة.');
      await submitPanel(office, 'notice-panel', 'notice-send');
      // It left what waits for an answer, and stands under what was answered.
      await expect(card).toHaveCount(0);
      await office
        .getByTestId('notice-states')
        .locator('[data-state="DECLINED"]')
        .click();
      await expect(card).toContainText(ar('m17OnDeclined'));

      // The company reads the answer, and begins another.
      await freshPolicy(page, made.policyNumber);
      await expect(page.getByTestId('company-policy-look')).toContainText(
        'نُفّذت التوصيات',
      );
      await page.getByTestId('company-notice-new').click();
      await fillCancellation('تغيّر نشاط العميل بلا إشعار', officeDay(20));
      await addPaper(form, 'company-notice-file');
      await page.getByTestId('company-notice-send').click();
      await expect(page.getByTestId('company-policy-look')).toContainText(
        ar('m17CnStateSent'),
        { timeout: 30_000 },
      );

      // This time it is recorded from the policy's own page, as the company wrote it.
      await office.goto(`/policies/${made.policyId}`);
      await settleLive(office);
      const onPolicy = office.getByTestId('policy-company-notices');
      if (!(await onPolicy.isVisible()))
        await office.locator('[data-tab="stated"]').click();
      await expect(onPolicy).toBeVisible({ timeout: 30_000 });
      await onPolicy.locator('[data-testid^="notice-record-"]').click();
      const record = office.getByTestId('notice-panel');
      await giveMandateReason(office, record);
      // Nothing of the company's is asked for again.
      await expectAbsentWithin(record, (at) =>
        at.locator('input:not([type="hidden"])'),
      );
      await shoot(office, 'office-records-a-notice');
      await submitPanel(office, 'notice-panel', 'notice-send');
      await expect(onPolicy).toContainText(ar('m17OnRecorded'));
      expect(await money(), 'recording follows its usual steps').toEqual(
        before,
      );
      const recorded = await call<unknown>(
        ['placement'],
        'get',
        `/policies/${made.policyId}/endorsements`,
      );
      expect(JSON.stringify(recorded)).toContain('تغيّر نشاط العميل بلا إشعار');
    } finally {
      await office.context().close();
    }
  });

  test('left 2 — the company sees the transfer made to it and nothing else of the office’s money; says it differs, and the office’s list holds it; confirms, and it becomes its receipts', async ({
    page,
    browser,
  }) => {
    const made = await collectedPortalPolicy(
      LIVE_COMPANY_ONE,
      `شركة الواحة ${stamp()} للتجارة`,
    );
    const reference = `TRF-${stamp()}-${made.policyId.slice(0, 4)}`;
    await transferredTo(made.part, reference);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openCompanyTab(page, 'transfers');
    const card = transferCard(page, reference);
    await expect(card).toHaveAttribute('data-transfer-state', 'SENT', {
      timeout: 30_000,
    });
    // The policy and the instalment, in premium, tax and fees. ⛔ Neither the customer's payment nor a commission.
    await expect(card).toContainText(made.policyNumber);
    for (const figure of ['1,000.000', '160.000', '20.000', '1,180.000'])
      await expect(card).toContainText(figure);
    await expect(card).not.toContainText(made.customerPaid);
    await expect(card).not.toContainText('عمولة');
    await shoot(page, 'company-transfers');

    // It differs: sent empty first, then with what arrived.
    await card.locator('[data-transfer-differs]').click();
    const panel = page.getByTestId('transfer-answer-panel');
    await panel.getByTestId('transfer-answer-submit').click();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();
    await panel.locator('[name="arrivedAmount"]').fill('1160.000');
    await panel
      .getByTestId('transfer-note')
      .fill(`نقصت رسوم الإصدار في ${reference}`);
    await shoot(page, 'transfer-differs');
    await submitPanel(page, 'transfer-answer-panel', 'transfer-answer-submit');
    await expect(card).toHaveAttribute('data-transfer-state', 'DIFFERS');

    const office = await beside(browser);
    try {
      await signInLive(office, 'finance');
      await throughTheRail(office, '/insurer-transfers');
      await office.locator('[data-tab="sent"]').click();
      const sent = transferCard(office, reference);
      await expect(sent).toHaveAttribute('data-transfer-state', 'DIFFERS', {
        timeout: 30_000,
      });
      await expect(sent).toContainText('نقصت رسوم الإصدار');
      await shoot(office, 'office-transfers');
      await office.goto('/trust-account?tab=differences');
      await settleLive(office);
      const difference = office
        .locator('main article, main li, main tr')
        .filter({ hasText: reference })
        .first();
      await expect(difference).toBeVisible({ timeout: 30_000 });
      await expect(difference).toContainText(ar('m17DiffInsurerSays'));
      await shoot(office, 'office-differences');

      // The day it arrived: one still to come is refused.
      await card.locator('[data-confirm-transfer]').click();
      await fillDay(panel, 'transfer-arrived-on', officeDay(3));
      await panel.getByTestId('transfer-answer-submit').click();
      await expect(
        panel.locator('[aria-invalid="true"], [role="alert"]').first(),
      ).toBeVisible();
      await fillDay(panel, 'transfer-arrived-on', officeDay());
      await submitPanel(
        page,
        'transfer-answer-panel',
        'transfer-answer-submit',
      );
      await expect(card).toHaveAttribute('data-transfer-state', 'CONFIRMED');

      // Its own receipt, with nothing typed again; and the difference waits for a person all the same.
      const look = await freshPolicy(page, made.policyNumber);
      await expect(look.locator('[data-company-receipt]')).toContainText(
        '1,180.000',
      );
      await expect(look).toContainText(ar('m17TrWithTransfer'));
      await office.reload();
      await settleLive(office);
      await expect(difference).toBeVisible({ timeout: 30_000 });
    } finally {
      await office.context().close();
    }

    // Another company reads none of it, and nobody at a company reaches the office's own money.
    const other = await call<{ items: { reference: string }[] }>(
      ['approver', LIVE_COMPANY_TWO],
      'get',
      '/company-gate/transfers',
    );
    expect(other.items.map((t) => t.reference)).not.toContain(reference);
    for (const url of [
      `/invoices/${made.invoiceId}`,
      '/insurer-transfers',
      '/trust-account',
      '/commissions',
    ]) {
      const refused = await answerOf(
        ['approver', LIVE_COMPANY_ONE],
        'get',
        url,
      );
      expect([403, 404], url).toContain(refused.status);
    }
  });

  test('left 2, again — the cheque that paid the transfer comes back: the company reads it with its day, what it had confirmed is withdrawn, and the second payment is a new transfer', async ({
    page,
    browser,
  }) => {
    const made = await collectedPortalPolicy(
      LIVE_COMPANY_ONE,
      `شركة السنديان ${stamp()} للتجارة`,
    );
    const { insurerId } = await call<{ insurerId: string }>(
      ['placement'],
      'get',
      `/policies/${made.policyId}`,
    );
    const number = `17${stamp().slice(-6)}`;
    await call(['finance'], 'post', '/cheques', {
      direction: 'OUTGOING',
      chequeNumber: number,
      bankName: 'بنك تجريبي',
      amount: '1180.000',
      dueDate: officeDay(),
      occurredOn: officeDay(),
      holderName: 'شركة التأمين',
      insurerId,
    });
    await transferredTo(made.part, number, 'cheque');
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openCompanyTab(page, 'transfers');
    const card = transferCard(page, number);
    await card.locator('[data-confirm-transfer]').click({ timeout: 30_000 });
    await fillDay(
      page.getByTestId('transfer-answer-panel'),
      'transfer-arrived-on',
      officeDay(),
    );
    await submitPanel(page, 'transfer-answer-panel', 'transfer-answer-submit');
    await expect(card).toHaveAttribute('data-transfer-state', 'CONFIRMED');

    const office = await beside(browser);
    try {
      await signInLive(office, 'finance');
      await throughTheRail(office, '/cheques');
      await office.goto('/cheques?state=waiting');
      await settleLive(office);
      await office
        .locator(`[data-cheque="${number}"] [data-cheque-step="RETURNED"]`)
        .click({ timeout: 30_000 });
      await office.getByTestId('cheque-return-reason').fill('توقيع غير مطابق');
      await submitPanel(office, 'cheque-step-panel', 'cheque-step-submit');

      await page.reload();
      await settleLive(page);
      await openCompanyTab(page, 'transfers');
      await expect(card).toHaveAttribute('data-transfer-state', 'RETURNED', {
        timeout: 30_000,
      });
      await expect(card).toContainText(ar('m17TrReturned'));
      await expect(card.locator('[data-confirm-transfer]')).toHaveCount(0);
      await expect(card.locator('[data-transfer-differs]')).toHaveCount(0);
      await shoot(page, 'company-transfer-came-back');
      const look = await freshPolicy(page, made.policyNumber);
      await expect(look).toContainText('رجع الشيك الذي دُفع به التحويل.');

      // The office pays again: another transfer, waiting for its own answer.
      const again = `TRF-${number}`;
      await transferredTo(made.part, again);
      await page.reload();
      await settleLive(page);
      await openCompanyTab(page, 'transfers');
      await expect(transferCard(page, again)).toHaveAttribute(
        'data-transfer-state',
        'SENT',
        { timeout: 30_000 },
      );

      // And the office finds that it wrote this one by mistake (module 14), after the company confirmed it.
      await transferCard(page, again)
        .locator('[data-confirm-transfer]')
        .click({ timeout: 30_000 });
      await fillDay(
        page.getByTestId('transfer-answer-panel'),
        'transfer-arrived-on',
        officeDay(),
      );
      await submitPanel(
        page,
        'transfer-answer-panel',
        'transfer-answer-submit',
      );
      await expect(transferCard(page, again)).toHaveAttribute(
        'data-transfer-state',
        'CONFIRMED',
      );
      const papers = await call<{ items: { id: string; reference: string }[] }>(
        ['finance'],
        'get',
        '/trust-account/vouchers?pageSize=100',
      );
      const asked = await call<{ id: string }>(
        ['finance'],
        'post',
        `/trust-account/vouchers/${papers.items.find((p) => p.reference === again)!.id}/cancellation`,
        { reason: 'كُتب هذا السند بالخطأ (تجريبي)' },
      );
      // The second person reads that the company said it arrived, before he answers.
      await signInLive(office, 'manager');
      await office.goto('/trust-account?tab=cancellations');
      await expect(
        office.getByText('أكّدت شركة التأمين على بوابتها').first(),
      ).toBeVisible({ timeout: 30_000 });
      await shoot(office, 'cancelling-a-transfer-its-insurer-confirmed');
      await call(
        ['manager'],
        'post',
        `/trust-account/voucher-cancellations/${asked.id}/decision`,
        { decision: 'APPROVED' },
      );
      // No cheque came back with it.
      await page.reload();
      await settleLive(page);
      await openCompanyTab(page, 'transfers');
      const cancelled = transferCard(page, again);
      await expect(cancelled).toContainText('ألغى المكتب هذا التحويل', {
        timeout: 30_000,
      });
      await expect(cancelled).not.toContainText(ar('m17TrReturned'));
      await expect(cancelled.locator('[data-confirm-transfer]')).toHaveCount(0);
      await shoot(page, 'company-transfer-cancelled');
    } finally {
      await office.context().close();
    }
  });

  test('left 4 — a paper the company uploaded and did not save: leaving asks, and it is offered again in its form', async ({
    page,
  }) => {
    const made = await collectedPortalPolicy(
      LIVE_COMPANY_ONE,
      `شركة الربيع ${stamp()} للتجارة`,
    );
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    const form = await beginNotice(page, made.policyNumber);
    const stored = page.waitForResponse(
      (r) => r.url().endsWith('/papers') && r.request().method() === 'POST',
    );
    await addPaper(form, 'company-notice-file');
    const { id } = (await (await stored).json()) as { id: string };
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unsaved-paper-leave')).toBeVisible();
    const again = await page.context().newPage();
    await page.close({ runBeforeUnload: false });
    await again.goto(
      `/company-gate?pane=policies&policy=${made.gatePolicyId}&unsavedPaper=${id}`,
    );
    await settleLive(again);
    await expect(again.locator(`[data-paper-offer="${id}"]`)).toBeVisible({
      timeout: 30_000,
    });
    await shoot(again, 'company-paper-offered-again');
  });

  test('left 5 — a second person for a change or a cancellation is the company’s own setting, off until it says so; then the writer cannot confirm his own, a colleague returns one and confirms another', async ({
    page,
    browser,
  }) => {
    const company = LIVE_COMPANY_TWO;
    const [first, second] = [
      await collectedPortalPolicy(company, `شركة الديار ${stamp()} للتجارة`),
      await collectedPortalPolicy(company, `شركة المنار ${stamp()} للتجارة`),
    ];
    const mode = (to?: 'SEGREGATED' | 'COMBINED') =>
      to
        ? call(['approver', company], 'post', '/company-gate/change-mode', {
            mode: to,
          })
        : call<{ mode: string } | null>(
            ['approver', company],
            'get',
            '/company-gate/change-mode',
          );
    expect(((await mode()) as { mode: string } | null)?.mode).not.toBe(
      'SEGREGATED',
    );
    // The company's own administrator gives his colleague the approver's role for this act, and takes it back.
    const { users: people } = await call<{
      users: {
        id: string;
        email: string;
        roles: { id: string; name: string }[];
      }[];
    }>(['admin', company], 'get', '/admin/users');
    const colleague = people.find((u) =>
      u.email.startsWith('demo.underwriter'),
    )!;
    const role = people
      .find((u) => u.email.startsWith('demo.approver'))!
      .roles.find((r) => r.name === 'DEMO_PRICING_APPROVER')!;
    const roles = `/admin/users/${colleague.id}/roles`;
    const secondPerson = await beside(browser);
    const send = async (policyNumber: string, reason: string) => {
      const form = await beginNotice(page, policyNumber);
      await page
        .getByTestId('company-notice-kind')
        .selectOption('cancellation');
      await page.getByTestId('company-notice-basis').selectOption('pro_rata');
      await fillDay(page, 'company-notice-from', officeDay(25));
      await page.getByTestId('company-notice-reason').fill(reason);
      await form.locator('[name="premium"]').fill('50.000');
      await addPaper(form, 'company-notice-file');
      await page.getByTestId('company-notice-send').click();
      await expect(page.locator('main')).toContainText(ar('m17CnWaitsSecond'), {
        timeout: 30_000,
      });
    };
    await call(['admin', company], 'post', roles, { roleId: role.id });
    try {
      await signInLive(page, 'approver', { orgSlug: company });
      await openCompanyTab(page, 'pricing');
      const card = page.getByTestId('company-gate-change-mode');
      await expect(card).toContainText(ar('m17CmCombined'));
      await card.locator('select[name="mode"]').selectOption('SEGREGATED');
      await card.locator('button[type="submit"]').click();
      await expect(card.getByRole('status')).toContainText(ar('m19CoPmSaved'), {
        timeout: 30_000,
      });
      await shoot(page, 'company-second-person-setting');

      const [wrong, right] = [
        `سبب يحتاج تصحيحاً ${stamp()}`,
        `طلب المؤمَّن له الإلغاء ${stamp()}`,
      ];
      await send(first.policyNumber, wrong);
      await send(second.policyNumber, right);
      await page.reload();
      await settleLive(page);
      await openCompanyTab(page, 'changes');
      const mine = page
        .locator('[data-change-draft]')
        .filter({ hasText: right });
      await expect(mine).toContainText(ar('m17SpMine'));
      await expectAbsentWithin(mine, (at) =>
        at.locator('[data-testid^="change-draft-confirm-"]'),
      );
      await shoot(page, 'company-second-person-writer');

      await signInLive(secondPerson, 'underwriter', { orgSlug: company });
      await openCompanyTab(secondPerson, 'changes');
      const draft = (reason: string) =>
        secondPerson.locator('[data-change-draft]').filter({ hasText: reason });
      await expect(draft(wrong)).toBeVisible({ timeout: 30_000 });
      await shoot(secondPerson, 'company-second-person');
      await draft(wrong)
        .locator('[data-testid^="change-draft-return-"]')
        .first()
        .click();
      await secondPerson
        .getByTestId('change-draft-return-reason')
        .fill('السبب لا يطابق كتاب المؤمَّن له.');
      await secondPerson
        .getByTestId('change-draft-return-form')
        .locator('button[type="submit"]')
        .click();
      await expect(
        secondPerson.getByTestId('company-change-drafts'),
      ).toContainText(ar('m17SpGaveBack'), { timeout: 30_000 });
      await draft(right)
        .locator('[data-testid^="change-draft-confirm-"]')
        .click();
      await expect(
        secondPerson.getByTestId('company-change-drafts'),
      ).toContainText(ar('m17SpConfirmed'), { timeout: 30_000 });

      // Only the confirmed one reached the office.
      const reached = await call<{
        items: { reason: string; policy: { id: string } }[];
      }>(['placement'], 'get', '/rfq-gate/company-notices');
      const reasons = reached.items.map((n) => n.reason);
      expect(reasons).toContain(right);
      expect(reasons).not.toContain(wrong);
      // And the writer reads why his was returned.
      await page.reload();
      await settleLive(page);
      await openCompanyTab(page, 'changes');
      const returned = page
        .locator('[data-change-draft]')
        .filter({ hasText: wrong });
      await expect(returned).toContainText('لا يطابق كتاب المؤمَّن له');
      await returned.locator('[data-testid^="change-draft-seen-"]').click();
      await expect(returned).toHaveCount(0, { timeout: 30_000 });
    } finally {
      await call(['admin', company], 'post', `${roles}/revoke`, {
        roleId: role.id,
      });
      await mode('COMBINED');
      await secondPerson.context().close();
    }
  });

  test('without the codes: a colleague at the company has neither the transfers nor the notice, an office employee without them is told what is missing', async ({
    page,
    browser,
  }) => {
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
    await throughTheRail(page, '/company-gate');
    await expect(page.locator('[data-tab="requests"]')).toBeVisible({
      timeout: 30_000,
    });
    await expectAbsentWithin(page.locator('main'), (at) =>
      at.locator('[data-tab="transfers"], [data-testid="company-notice-new"]'),
    );
    const refused = await answerOf(
      ['underwriter', LIVE_COMPANY_ONE],
      'get',
      '/company-gate/transfers',
    );
    expect(refused.status).toBe(403);
    const office = await beside(browser);
    try {
      await signInLive(office, 'claims');
      await office.goto('/insurer-transfers');
      await expect(office.getByTestId('insurer-transfers-refused')).toBeVisible(
        { timeout: 30_000 },
      );
      const notices = await answerOf(
        ['finance'],
        'post',
        '/rfq-gate/company-notices/00000000-0000-0000-0000-000000000000/decline',
        { reason: 'لا يحمل الصلاحية' },
      );
      expect([403, 404]).toContain(notices.status);
    } finally {
      await office.context().close();
    }
  });
});
