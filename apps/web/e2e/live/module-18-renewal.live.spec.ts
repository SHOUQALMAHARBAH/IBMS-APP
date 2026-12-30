import { expect, test, type Page } from '@playwright/test';
import { permissionNameAr } from '../../lib/admin/permission-names';
import { formatDate } from '../../lib/i18n/format';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { anchoredAttributes, anchoredTexts } from '../support/anchored';
import { getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { fillDay, throughTheRail } from '../support/module-16-live';
import {
  aContract,
  ask,
  putInForce,
  read,
  send,
  throughAnOpportunity,
} from '../support/module-7-live';
import {
  aRenewalOfItsOwn,
  day,
  openRenewal,
  picture,
  savePanel,
  type LiveRenewal,
} from '../support/module-18-live';

/**
 * MODULE 18 — THE RENEWAL OF POLICIES, one act per numbered item, on the real api. ⛔ Nothing here
 * intercepts a request. An act that writes makes its own policy and its own renewal, opened by the
 * sweep; the demo's renewals are only read.
 */

const STAMP = String(Date.now()).slice(-9);
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const dateAr = (iso: string) => formatDate(iso, 'AR');

interface LiveRecord extends LiveRenewal {
  open: boolean;
  outcome: string | null;
  newPolicy: { id: string } | null;
  request: { state: string; lastDayToRefuse: string | null };
  lawDates: {
    customerNotice: { lastDay: string; figure: number; article: string };
    insurerNotice: { lastDay: string; figure: number; article: string };
  };
}
const recordOf = (id: string) =>
  read<LiveRecord>('manager', `/renewal-cases/${id}`);

/** The end date told by telephone, through the panel the record opens. */
async function tellEndDate(page: Page): Promise<void> {
  const panel = page.getByTestId('renewal-end-notice-panel');
  await fillDay(panel, 'renewal-end-notice-told-on', day(-1));
  await panel
    .getByTestId('renewal-end-notice-channel')
    .selectOption({ label: ar('m10ChPhone') });
  await savePanel(page, 'renewal-end-notice-panel', 'renewal-end-notice-save');
}

test.describe('live — module 18: the renewal of policies', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the full act (items 1, 3, 4, 5, 7 and 8) — the sweep opens a renewal with its opportunity; the end date, the insurer’s dearer notice and its wish are recorded; new quotations are asked for; the new policy is issued and the renewal ends as renewed', async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const own = await aRenewalOfItsOwn(`شركة الأفق للتجارة ${STAMP}1`, {
      endsInDays: 50,
      beganDaysAgo: 100,
    });

    await signInLive(page, 'sales');
    await openRenewal(page, own);
    const facts = page.locator('[data-record-head]');
    await expect(facts).toContainText(own.customer.legalName);
    // Item 1: it was opened WITH its renewal opportunity, and the record leads to it.
    await expect(page.getByTestId('renewal-opportunity')).toHaveAttribute(
      'href',
      `/opportunities/${own.renewal.opportunityId}`,
    );

    // Item 5: the first step is to tell him when his policy ends, whatever he asked for.
    await expect(page.getByTestId('renewal-next-step')).toHaveText(
      ar('m18rStepTellEndDate'),
    );
    await page.getByTestId('renewal-next-step').click();
    await expect(
      page.getByTestId('renewal-end-notice-panel').locator('option'),
    ).not.toContainText([ar('m10ChWhatsapp')]);
    await picture(page, 'record-tell-end-date');
    await tellEndDate(page);
    // Left, come back to, and still there.
    await page.reload();
    await settleLive(page);
    await openTab(page, 'dates');
    await expect(page.getByTestId('renewal-end-date-told')).toContainText(
      dateAr(day(-1)),
    );

    // Item 3: the two dates of the law, each with its article, counted back from the end date.
    const law = (await recordOf(own.renewal.id)).lawDates;
    expect(law.insurerNotice).toMatchObject({ figure: 45, lastDay: day(5) });
    expect(law.customerNotice.figure).toBe(1);
    await expect(page.getByTestId('renewal-law-insurer')).toContainText(
      dateAr(law.insurerNotice.lastDay),
    );
    await expect(page.getByTestId('renewal-law-insurer')).toContainText(
      law.insurerNotice.article,
    );
    await expect(page.getByTestId('renewal-law-customer')).toContainText(
      dateAr(law.customerNotice.lastDay),
    );
    await expect(page.getByTestId('renewal-law-customer')).toContainText(
      law.customerNotice.article,
    );

    // Item 4: the insurer's notice, today, dearer and with a lower limit.
    await page.getByTestId('renewal-insurer-notice-record').click();
    const notice = page.getByTestId('renewal-insurer-notice-panel');
    // Sent empty: refused at its box, and the panel stays.
    await notice.getByTestId('renewal-insurer-notice-save').click();
    await expect(notice).toBeVisible();
    await fillDay(notice, 'renewal-insurer-notice-received-on', day(0));
    await notice
      .getByTestId('renewal-insurer-notice-wishes')
      .selectOption('yes');
    await notice.getByTestId('renewal-insurer-notice-premium').fill('1200.000');
    await notice
      .getByTestId('renewal-insurer-notice-limit-0')
      .fill('40000.000');
    await picture(page, 'record-insurer-notice');
    await savePanel(
      page,
      'renewal-insurer-notice-panel',
      'renewal-insurer-notice-save',
    );
    await expect(page.getByTestId('renewal-insurer-notice')).toContainText(
      ar('m18rInsurerNoticeOnTime'),
    );

    // Item 3 again: the customer is told that the insurer wishes to renew.
    await page.getByTestId('renewal-end-notice-record').click();
    const told = page.getByTestId('renewal-end-notice-panel');
    await told
      .getByTestId('renewal-end-notice-kind')
      .selectOption('INSURER_WISHES_TO_RENEW');
    await fillDay(told, 'renewal-end-notice-told-on', day(0));
    await told
      .getByTestId('renewal-end-notice-channel')
      .selectOption({ label: ar('m10ChEmail') });
    await savePanel(
      page,
      'renewal-end-notice-panel',
      'renewal-end-notice-save',
    );
    await expect(page.getByTestId('renewal-customer-intent')).toContainText(
      ar('m18rIntentToldOnTime'),
    );
    await picture(page, 'record-dates');

    // Item 7: the old terms beside the offered ones; worse terms ask for new quotations, and why.
    await openTab(page, 'terms');
    const worse = page.locator('[data-term-worse="true"]');
    await expect(worse).toHaveCount(2);
    await expect(worse.first()).toContainText(ar('m18rChangeWorse'));
    await expect(page.getByTestId('renewal-remarketing')).toContainText(
      ar('m18kRemarketingNeeded'),
    );
    await expect(page.getByTestId('renewal-chain')).toBeVisible();
    await picture(page, 'record-terms');

    // The renewal opportunity goes the way of any other: three companies, a new policy the day the old one ends.
    const next = {
      inceptionDate: own.renewal.expiryDate.slice(0, 10),
      expiryDate: day(50 + 365),
    };
    const placed = await throughAnOpportunity(
      own.customer,
      own.renewal.opportunityId as string,
      '1100.000',
      next,
    );
    // Placed is not issued: the renewal is not called renewed yet.
    expect((await recordOf(own.renewal.id)).newPolicy).toBeNull();
    await send(
      'placement',
      `/policies/${placed.policyId}/issuance`,
      aContract({ ...next, issuedPremium: '1100.000' }),
    );
    await putInForce(placed.policyId);

    // Item 8: with its new policy issued there is one ending, and it is stated.
    await page.reload();
    await settleLive(page);
    await openTab(page, 'outcome');
    await page.getByTestId('renewal-outcome-record').click();
    await expect(page.getByTestId('renewal-outcome-new-policy')).toBeVisible();
    await savePanel(page, 'renewal-outcome-panel', 'renewal-outcome-save');
    await expect(page.getByTestId('renewal-outcome-word')).toHaveText(
      ar('m18rOutcomeRenewedSame'),
    );
    await picture(page, 'record-renewed');

    const ended = await recordOf(own.renewal.id);
    expect(ended).toMatchObject({
      open: false,
      outcome: 'RENEWED_SAME_INSURER',
    });
    // It left the open list and stands among the ended ones.
    await page.goto(`/renewal-cases?view=ended&customerId=${own.customer.id}`);
    await settleLive(page);
    await expect(
      page.locator(`[data-renewal-open="${own.renewal.id}"]`),
    ).toBeVisible();
  });

  test('item 1 — the sales board counts renewals apart from new business: its renewal premium is no longer always nothing', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const { body } = await getJson<{
      premiumWritten: { newJod: string; renewalJod: string; totalJod: string };
    }>('manager', '/dashboards/sales');
    expect(Number(body.premiumWritten.renewalJod)).toBeGreaterThan(0);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/dashboards/sales');
    const chart = page.getByTestId('dsal-chart-premium');
    await expect(chart).toContainText(ar('dsalRenewal'));
    await picture(page, 'sales-board');
  });

  test('item 2 — a line is given its own period, saved, left and come back to, changed and removed; and the law’s dates of an open renewal do not move with it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const { body } = await getJson<{ items: LiveRenewal[] }>(
      'manager',
      '/renewal-cases/work?view=open&pageSize=1',
    );
    expect(body.items.length, 'no open renewal in the demo').toBe(1);
    const before = (await recordOf(body.items[0].id)).lawDates;

    await signInLive(page, 'manager');
    await throughTheRail(page, '/settings/renewal');
    await expect(page.getByTestId('renewal-window-office-days')).toContainText(
      '90',
    );
    await expect(page.getByTestId('renewal-window-law-note')).toBeVisible();
    await page.getByTestId('renewal-window-new').click();
    const panel = page.getByTestId('renewal-window-panel');
    const line = panel.getByTestId('renewal-window-line');
    const options = await anchoredTexts(line.locator('option'), line);
    const chosen = options.at(-1) as string;
    await line.selectOption({ label: chosen });
    await panel.getByTestId('renewal-window-days').fill('366');
    await panel.getByTestId('renewal-window-save').click();
    await expect(panel.getByTestId('renewal-window-days')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('renewal-window-days').fill('120');
    await picture(page, 'window-line-panel');
    await savePanel(page, 'renewal-window-panel', 'renewal-window-save');

    await page.reload();
    await settleLive(page);
    const row = page.locator('[data-window-line]').filter({ hasText: chosen });
    await expect(row.locator('[data-window-days]')).toHaveText('120');
    await picture(page, 'window');
    expect((await recordOf(body.items[0].id)).lawDates).toEqual(before);

    await row.locator('[data-testid^="renewal-window-edit-"]').click();
    await panel.getByTestId('renewal-window-days').fill('60');
    await savePanel(page, 'renewal-window-panel', 'renewal-window-save');
    await expect(row.locator('[data-window-days]')).toHaveText('60');
    expect((await recordOf(body.items[0].id)).lawDates).toEqual(before);

    await row.locator('[data-testid^="renewal-window-remove-"]').click();
    await page.getByRole('dialog').locator('[data-confirm="true"]').click();
    await expect(page.getByTestId('renewal-window-message')).toHaveText(
      ar('m18wWinRemoved'),
    );
    await expect(row).toBeHidden();
  });

  test('item 4 — a notice that never came is said on the renewal, then recorded late; it is offered to the register of insurers’ violations and recorded there by a person, once', async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const own = await aRenewalOfItsOwn(`شركة النخيل للتجارة ${STAMP}2`, {
      endsInDays: 30,
      beganDaysAgo: 100,
    });
    await signInLive(page, 'sales');
    await openRenewal(page, own);
    await openTab(page, 'dates');
    const state = page.getByTestId('renewal-insurer-notice');
    await expect(state).toContainText(ar('m18rInsurerNoticeNeverCame'));
    await page.getByTestId('renewal-insurer-notice-record').click();
    const notice = page.getByTestId('renewal-insurer-notice-panel');
    await fillDay(notice, 'renewal-insurer-notice-received-on', day(0));
    await notice
      .getByTestId('renewal-insurer-notice-wishes')
      .selectOption('no');
    await savePanel(
      page,
      'renewal-insurer-notice-panel',
      'renewal-insurer-notice-save',
    );
    await expect(state).toContainText(ar('m18rInsurerNoticeLate'));
    await expect(page.getByTestId('renewal-insurer-late-by')).toContainText(
      '15',
    );
    await picture(page, 'record-late-notice');

    const officer = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const desk = await officer.newPage();
    await signInLive(desk, 'compliance');
    await throughTheRail(desk, '/regulator-returns');
    await openTab(desk, 'violations');
    const fault = desk.locator(`[data-renewal-fault="${own.policyId}"]`);
    await expect(fault).toBeVisible();
    await picture(desk, 'violations-from-renewals');
    await desk.getByTestId(`rr-renewal-fault-record-${own.policyId}`).click();
    const panel = desk.getByTestId('rr-violation-panel');
    await expect(panel.getByTestId('rr-violation-from-renewal')).toBeVisible();
    await panel
      .getByTestId('rr-field-event')
      .fill('وصل إشعار التجديد بعد موعده (بيان تجريبي).');
    await fillDay(panel, 'rr-field-knownOn', day(0));
    await picture(desk, 'violation-panel');
    await savePanel(desk, 'rr-violation-panel', 'rr-violation-save');
    await desk.reload();
    await settleLive(desk);
    await openTab(desk, 'violations');
    await expect(desk.getByTestId('rr-violations-list')).toBeVisible();
    await expect(fault).toBeHidden();
    await officer.close();
  });

  test('item 5 — a policy whose renewal has not begun still has its end date told: recorded on the policy’s own page, kept, and WhatsApp is refused by name', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Row {
      id: string;
      status: string;
      expiryDate: string | null;
    }
    const { body } = await getJson<{ items: Row[] }>(
      'sales',
      '/policies?pageSize=100',
    );
    const far = body.items.find(
      (p) =>
        p.status === 'ACTIVE' &&
        p.expiryDate !== null &&
        p.expiryDate.slice(0, 10) > day(120),
    );
    expect(far, 'no policy in force far from its end').toBeDefined();
    await signInLive(page, 'sales');
    await page.goto(`/policies/${far!.id}`);
    await settleLive(page);
    const section = page.getByTestId('policy-end-notices');
    await section.scrollIntoViewIfNeeded();
    await page.getByTestId('policy-end-notice-record').click();
    await tellEndDate(page);
    await page.reload();
    await settleLive(page);
    await expect(section).toContainText(dateAr(day(-1)));
    await expect(section).toContainText(ar('m10ChPhone'));
    await picture(page, 'policy-end-notices');

    const refused = await ask('sales', `/policies/${far!.id}/end-notices`, {
      kind: 'END_DATE',
      toldOn: day(0),
      channel: 'WHATSAPP',
    });
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.code).toBe('RENEWAL_NOTICE_CHANNEL_NOT_APPROVED');
  });

  test('item 6 — a request made in time and not refused within fifteen days of reaching the insurer reads as deemed accepted, with its article, and issues nothing', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const own = await aRenewalOfItsOwn(`شركة الريان للتجارة ${STAMP}3`, {
      endsInDays: 50,
      beganDaysAgo: 100,
    });
    await signInLive(page, 'sales');
    await openRenewal(page, own);
    await openTab(page, 'request');
    const section = page.getByTestId('renewal-request');
    await expect(section).toContainText(ar('m18rRequestNone'));
    await page.getByTestId('renewal-request-record').click();
    const panel = page.getByTestId('renewal-request-panel');
    // The wrong way round is refused and kept.
    await fillDay(panel, 'renewal-request-requested-on', day(-17));
    await fillDay(panel, 'renewal-request-reached-on', day(-18));
    await panel.getByTestId('renewal-request-save').click();
    await expect(panel).toBeVisible();
    await fillDay(panel, 'renewal-request-requested-on', day(-18));
    await fillDay(panel, 'renewal-request-reached-on', day(-17));
    await picture(page, 'record-request-panel');
    await savePanel(page, 'renewal-request-panel', 'renewal-request-save');
    await page.reload();
    await settleLive(page);
    await openTab(page, 'request');
    await expect(section).toContainText(ar('m18rRequestDeemedAccepted'));
    await expect(page.getByTestId('renewal-request-article')).toContainText(
      'المادة ٢٩/ج',
    );
    await expect(
      page.getByTestId('renewal-request-issues-nothing'),
    ).toBeVisible();
    await picture(page, 'record-request');
    const after = await recordOf(own.renewal.id);
    expect(after.request.state).toBe('DEEMED_ACCEPTED');
    expect(after.newPolicy).toBeNull();
    expect(after.open).toBe(true);
  });

  test('item 8 — a lost renewal asks its reason, reaches the retention screen and closes its opportunity; two people ending one renewal at once: one is recorded and the other is told', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const own = await aRenewalOfItsOwn(`شركة السنابل للتجارة ${STAMP}4`, {
      endsInDays: 20,
      beganDaysAgo: 150,
    });
    // An end is never a move of the stage.
    expect(
      (
        await ask('sales', `/renewal-cases/${own.renewal.id}/transition`, {
          toStatus: 'LAPSED',
        })
      ).code,
    ).toBe('RENEWAL_ENDS_BY_ITS_OUTCOME');

    await signInLive(page, 'sales');
    await openRenewal(page, own);
    await openTab(page, 'outcome');
    await page.getByTestId('renewal-outcome-record').click();
    const panel = page.getByTestId('renewal-outcome-panel');
    await panel.getByTestId('renewal-outcome-ending').selectOption('LOST');
    await panel.getByTestId('renewal-outcome-save').click();
    await expect(panel.getByTestId('renewal-outcome-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('renewal-outcome-reason').selectOption('PRICE');
    await panel
      .getByTestId('renewal-outcome-note')
      .fill('وجد سعراً أقل لدى غيرنا (بيان تجريبي).');
    await picture(page, 'record-outcome-panel');
    await savePanel(page, 'renewal-outcome-panel', 'renewal-outcome-save');
    await expect(page.getByTestId('renewal-outcome-word')).toHaveText(
      ar('m18rOutcomeLost'),
    );
    await picture(page, 'record-lost');

    const opportunity = await read<{ status: string }>(
      'sales',
      `/opportunities/${own.renewal.opportunityId}`,
    );
    expect(opportunity.status).toBe('LOST');

    // The retention screen that exists carries him.
    await signInLive(page, 'manager');
    await throughTheRail(page, '/retention-cases');
    await expect(page.locator('main')).toContainText(own.customer.legalName);

    // Two people at once, on a renewal of its own.
    const both = await aRenewalOfItsOwn(`شركة المدار للتجارة ${STAMP}5`, {
      endsInDays: 21,
      beganDaysAgo: 150,
    });
    const answers = await Promise.all(
      (['sales', 'manager'] as const).map((who) =>
        ask(who, `/renewal-cases/${both.renewal.id}/outcome`, {
          outcome: 'NOT_WANTED',
          note: 'لم يعد بحاجة إلى التأمين (بيان تجريبي).',
        }),
      ),
    );
    expect(answers.filter((a) => a.status < 300)).toHaveLength(1);
    expect(
      answers.filter((a) => a.status === 409 || a.status === 422),
    ).toHaveLength(1);
    expect((await recordOf(both.renewal.id)).outcome).toBe('NOT_WANTED');
  });

  test('items 9 and 10 — the work list: nearest end first with its next step, a policy held through another broker stands apart as a date, with no act on it and in no figure', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    // From the home page of whoever holds the code.
    const home = page.locator('[data-queue-records*="renewal_open"]');
    await expect(home).toHaveCount(1);
    await home.scrollIntoViewIfNeeded();
    await picture(page, 'home');
    await home.locator('summary').click();
    const first = home.locator('a[href^="/renewal-cases/"]').first();
    await expect(first).toBeVisible();
    const target = await first.getAttribute('href');

    await throughTheRail(page, '/renewal-cases');
    const steps = page.locator('[data-renewal-step]');
    await expect(steps.first()).toBeVisible();
    const { body } = await getJson<{
      items: LiveRenewal[];
      heldElsewhere: { id: string; endsOn: string }[];
      counts: { open: number };
    }>('manager', '/renewal-cases/work?view=open&pageSize=25');
    const ends = body.items.map((row) => row.daysToEnd);
    expect(ends).toEqual([...ends].sort((a, b) => a - b));
    expect(target).toBe(`/renewal-cases/${body.items[0].id}`);
    const drawn = await anchoredAttributes(
      page.locator('[data-renewal-open]'),
      'data-renewal-open',
      page.locator('main'),
    );
    expect(drawn.slice(0, body.items.length)).toEqual(
      body.items.map((row) => row.id),
    );
    await picture(page, 'list');

    // Item 9.
    expect(
      body.heldElsewhere.length,
      'no held policy in the demo',
    ).toBeGreaterThan(0);
    const held = page.getByTestId('renewal-held-elsewhere');
    await expect(held.locator('[data-held-policy]')).toHaveCount(
      body.heldElsewhere.length,
    );
    await expect(held.getByRole('button')).toHaveCount(0);
    const heldIds = new Set(body.heldElsewhere.map((row) => row.id));
    expect(body.items.some((row) => heldIds.has(row.policyId))).toBe(false);
    const policies = await getJson<{ items: { id: string }[] }>(
      'manager',
      '/policies?pageSize=200',
    );
    expect(policies.body.items.some((p) => heldIds.has(p.id))).toBe(false);
  });

  test('item 10 — the renewal rate per line, per insurer and per employee, and each figure opens exactly the renewals it counts', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/renewal-rate');
    await expect(page.getByTestId('renewal-rate-whole')).toBeVisible();
    await expect(page.locator('[data-rate-known="yes"]')).toBeVisible();
    await picture(page, 'rate');
    const views = page.locator('[role="tab"]');
    for (const by of ['line', 'insurer', 'employee'] as const) {
      await page.goto(`/renewal-rate?by=${by}`);
      await settleLive(page);
      await expect(page.locator(`[data-rate-by="${by}"]`)).toBeVisible();
      const figure = page
        .locator(
          '[data-rate-group] [data-rate-figure] a[href*="/renewal-cases"]',
        )
        .first();
      const counted = Number((await figure.innerText()).replace(/\D/g, ''));
      expect(counted).toBeGreaterThan(0);
      await figure.click();
      await settleLive(page);
      await expect(page.getByTestId('renewal-narrowed')).toBeVisible();
      await expect(page.locator('[data-renewal-open]')).toHaveCount(counted);
    }
    await expect(views.first()).toBeVisible();
  });

  test('item 11 — the renewal of policies and the renewal of the office’s own licence keep their own words', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    for (const path of [
      '/renewal-cases',
      '/renewal-rate',
      '/settings/renewal',
    ]) {
      await throughTheRail(page, path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('main')).not.toContainText('ترخيص المكتب');
      await expect(page.locator('main')).not.toContainText('تجديد الترخيص');
    }
  });

  test('without the codes: no door in the menu, the page names what it needs, and the api refuses', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'claims');
    for (const href of ['/renewal-cases', '/renewal-rate', '/settings/renewal'])
      await expect(
        page.locator(`[data-app-rail] a[href="${href}"]`),
      ).toHaveCount(0);
    await page.goto('/renewal-cases');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(
      permissionNameAr('renewal.read') ?? 'renewal.read',
    );
    await picture(page, 'refused');
    expect((await ask('claims', '/renewal-cases/detect', {})).status).toBe(403);
  });
});
