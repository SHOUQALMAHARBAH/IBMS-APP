import {
  expect,
  request as playwrightRequest,
  test,
  type Page,
} from '@playwright/test';
import { A_PDF } from '../support/broker-relations-live';
import { dateBox, day } from '../support/claims-live';
import {
  LIVE_ORG_SLUG_B,
  liveAccessToken,
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { comesDown } from '../support/module-14-live';
import {
  addPaper,
  aNewCompany,
  ask,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';
import type { LiveCompany, PlacedPolicy } from '../support/module-7-live';
import {
  fils,
  invoiceOf,
  open,
  refused,
  saved,
  theLawSays,
  trustAccount,
} from '../support/module-8-live';
import {
  anInsurer,
  holdsAmount,
  invoiced,
  movementsOf,
  paid,
  type LiveInsurer,
} from '../support/module-9-live';
import {
  aPolicyNotIssued,
  aRate,
  aSignedAgreement,
  figure,
  insurerPaid,
  issuedToday,
  partnerNamed,
  partnersNow,
  shoot,
} from '../support/module-13b-live';

/**
 * MODULE 13 PART 2 — a commission shared with another broker, from the signed agreement to what he gives back,
 * on the real api: one act per numbered item. ⛔ No request is intercepted. Serial: each act goes on from what
 * the one before it left.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const PARTNER = `مكتب الشراكة ${STAMP} للوساطة (وهمي)`;

let company: LiveCompany;
let insurer: LiveInsurer;
let policy: PlacedPolicy;
let agreementId = '';
let partnerId = '';
let settlementId = '';
let officeBBefore = '';

interface Shared {
  id: string;
  policies: { id: string; splitId: string; issued: boolean }[];
}
const agreementsOf = async () =>
  (
    await read<{ items: Shared[] }>(
      'manager',
      `/co-brokerage-agreements?customerId=${company.id}&pageSize=200`,
    )
  ).items;

/** What the neighbouring office reads of every list this module has. */
let tokenOfB: Promise<string> | null = null;
async function officeB(
  path: string,
): Promise<{ status: number; text: string }> {
  const res = await fetch(`${LIVE_API_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${await (tokenOfB ??= liveAccessToken('manager', LIVE_ORG_SLUG_B))}`,
    },
  });
  return { status: res.status, text: await res.text() };
}
const ofOfficeB = async () =>
  [
    await officeB('/partner-shares?series=GENERAL'),
    await officeB('/co-brokerage-agreements?pageSize=200'),
  ]
    .map((r) => {
      expect(r.status).toBe(200);
      return r.text;
    })
    .join('\n');

async function openAgreement(page: Page): Promise<void> {
  await throughTheRail(page, '/co-brokerage');
  await page.locator('[role="tab"][data-tab="complete"]').click();
  await expect(
    page.locator(`[data-co-brokerage="${agreementId}"]`),
  ).toBeVisible();
}

test.describe('live — module 13 part 2: a commission shared with another broker', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    await theLawSays('COMMISSION_FROM_INSURER', 7);
    officeBBefore = await ofOfficeB();
    insurer = await anInsurer(
      `Shared commission ${STAMP}`,
      `شركة العمولة المشتركة ${STAMP} للتأمين`,
    );
    await aRate(insurer);
    company = await aNewCompany(`شركة الشراكة ${STAMP} للتجارة`);
    policy = await aPolicyNotIssued(company, insurer, 'مستودع الشراكة');
  });

  test('items 1 · 4 — the manager records the signed agreement: two percentages that do not come to a hundred are refused by name, and the policy it shares is chosen from a list', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/co-brokerage');
    await page.getByTestId('co-brokerage-new').click();
    const panel = page.getByTestId('co-brokerage-panel');
    await panel.locator('[data-entity-search-term="customer"]').fill(STAMP);
    await page.locator(`[data-entity-search-option="${company.id}"]`).click();
    await panel.getByTestId('co-insurer').selectOption(insurer.id);
    await panel.getByTestId('co-subject').fill('وثيقة الممتلكات المشتركة');
    await panel.getByTestId('co-other-broker').fill(PARTNER);
    await panel.getByTestId('co-licence-number').fill(`LIC-${STAMP}`);
    await dateBox(panel, 'co-licence-expires').fill(day(200));
    for (const key of ['customerConsent', 'insurerConsent', 'signedAgreement'])
      await panel.getByTestId(`co-file-${key}`).setInputFiles(A_PDF);
    await dateBox(panel, 'co-signed-on').fill(day(-1));
    await panel.getByTestId('co-our-share').fill('60');
    await panel.getByTestId('co-their-share').fill('50');
    await panel.getByTestId('co-save').click();
    await expect(panel).toContainText('النسبتان معاً مئة بالمئة');
    await shoot(page, 'percentages-refused');
    await panel.getByTestId('co-their-share').fill('40');
    await panel.getByTestId('co-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    [{ id: agreementId }] = await agreementsOf();

    // Leave and come back: the split and its day are there.
    await open(page, '/');
    await openAgreement(page);
    const card = page.locator(`[data-co-brokerage="${agreementId}"]`);
    await expect(card.locator(`[data-split="${agreementId}"]`)).toContainText(
      /60٪.*40٪/,
    );
    await page.getByTestId(`share-policy-${agreementId}`).click();
    const choose = page.getByTestId('share-policy-panel');
    await choose.getByTestId('share-policy-submit').click();
    await refused(page, choose.getByTestId('share-policy-choice'));
    await choose
      .getByTestId('share-policy-choice')
      .selectOption(policy.policyId);
    await shoot(page, 'choose-the-policy');
    await saved(page, 'share-policy-panel', 'share-policy-submit');
    const row = card.locator(`[data-shared-policy="${policy.policyId}"]`);
    await expect(row).toHaveAttribute('data-issued', 'false');

    // Before it is issued the policy may be taken off, and shared again.
    await page.getByTestId(`shared-policy-withdraw-${policy.policyId}`).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'نعم، أزِلها' })
      .click();
    await expect(row).toBeHidden();
    await page.getByTestId(`share-policy-${agreementId}`).click();
    await choose
      .getByTestId('share-policy-choice')
      .selectOption(policy.policyId);
    await saved(page, 'share-policy-panel', 'share-policy-submit');
    await expect(row).toBeVisible();
    partnerId = (await partnerNamed(PARTNER)).partner.id;
  });

  test('item 4 — once the policy is issued the split is fixed: its boxes are closed, the api refuses a change and a withdrawal, and only an agreement signed later is taken', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await issuedToday(policy.policyId);
    await signInLive(page, 'manager');
    await openAgreement(page);
    const card = page.locator(`[data-co-brokerage="${agreementId}"]`);
    await expect(
      card.locator(`[data-shared-policy="${policy.policyId}"]`),
    ).toHaveAttribute('data-issued', 'true');
    await expect(
      page.getByTestId(`shared-policy-withdraw-${policy.policyId}`),
    ).toBeHidden();
    await shoot(page, 'agreement-with-its-policy');
    await page.getByTestId(`co-complete-${agreementId}`).click();
    for (const box of ['co-our-share', 'co-their-share'])
      await expect(page.getByTestId(box)).toBeDisabled();
    await shoot(page, 'a-split-that-is-fixed');

    const [now] = await agreementsOf();
    const at = `/co-brokerage-agreements/${agreementId}/policies`;
    expect(
      (await ask('manager', `${at}/${now.policies[0].splitId}/withdraw`, {}))
        .code,
    ).toBe('CO_BROKERAGE_POLICY_IS_ISSUED');
    const sameDay = await aSignedAgreement(company, insurer, PARTNER, {
      ours: '70',
      theirs: '30',
    });
    expect(
      (
        await ask('manager', `/co-brokerage-agreements/${sameDay}/policies`, {
          policyId: policy.policyId,
        })
      ).code,
    ).toBe('CO_BROKERAGE_NEEDS_A_LATER_AGREEMENT');
  });

  test('items 1 · 2 — the insurer owes the office the whole commission; the partner is owed his part of each payment as it comes, and the same account is on the policy and on his page', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const invoice = await invoiced(policy.policyId);
    await paid(invoice.id, 1, day(0));
    const [earned] = await movementsOf(insurer.id);
    expect([earned.netAmount, earned.taxAmount]).toEqual(['120.000', '19.200']);
    // Earned and not received: nothing is owed to him yet.
    expect((await partnerNamed(PARTNER)).owed).toBe('0.000');

    await signInLive(page, 'finance');
    await open(page, `/commission/insurers/${insurer.id}`);
    await holdsAmount(
      page.locator(`[data-statement-row="${earned.id}"]`),
      '139.200',
    );
    settlementId = (
      await send<{ id: string }>('finance', '/commission/settlements', {
        series: 'GENERAL',
        insurerId: insurer.id,
        day: day(0),
        expected: '139.200',
      })
    ).id;
    await insurerPaid(settlementId, '69.600', `M13-A-${STAMP}`);
    expect((await partnerNamed(PARTNER)).owed).toBe('24.000');

    await throughTheRail(page, '/partner-shares');
    const card = page.locator(`[data-partner="${partnerId}"]`);
    await holdsAmount(card.locator('[data-fact="left"]'), '24.000');
    await shoot(page, 'what-each-partner-is-owed');
    await card.getByRole('link').click();
    await expect(page.getByTestId('partner-statement')).toBeVisible();
    await holdsAmount(figure(page, 'received'), '60.000');
    await holdsAmount(figure(page, 'office'), '36.000');

    await insurerPaid(settlementId, '69.600', `M13-B-${STAMP}`);
    await page.reload();
    await settleLive(page);
    await holdsAmount(figure(page, 'owed'), '48.000');
    await expect(page.locator('[data-kind="DUE"]')).toHaveCount(2);
    await shoot(page, 'statement-of-a-partner');

    // Owner decision 252/15 — every report of commission says how much of it is his and how much the office's.
    for (const address of [
      '/commission',
      `/commission/insurers/${insurer.id}`,
    ]) {
      await open(page, address);
      const figures = address.endsWith(insurer.id)
        ? page.locator('[data-commission-totals]')
        : page.locator(`[data-insurer-owing="${insurer.id}"]`);
      await holdsAmount(figures.locator('[data-fact="whole"]'), '120.000');
      await holdsAmount(figures.locator('[data-fact="partner"]'), '48.000');
      await holdsAmount(figures.locator('[data-fact="office"]'), '72.000');
    }
    await shootInto(page, 'share-in-the-statement', 'C1');
    const { commission } = await read<{
      commission: {
        netEarned: string;
        partnerShare: string;
        officeNet: string;
        byInsurer: {
          insurerId: string;
          partnerShare: string;
          officeNet: string;
        }[];
      };
    }>('finance', '/financial-report/summary');
    expect(
      commission.byInsurer.find((i) => i.insurerId === insurer.id),
    ).toMatchObject({ partnerShare: '48.000', officeNet: '72.000' });
    expect(fils(commission.partnerShare) + fils(commission.officeNet)).toBe(
      fils(commission.netEarned),
    );
    await open(page, '/financial-report');
    await expect(page.locator('main')).toContainText('حصة الشريك');
    await expect(page.locator('main')).toContainText('صافي المكتب');
    await shootInto(page, 'share-in-the-financial-report', 'C1');

    await open(page, `/invoices/${invoice.id}`);
    const shared = page.getByTestId('shared-commission');
    await expect(shared).toContainText(PARTNER);
    await holdsAmount(shared.locator('[data-fact="partner"]'), '48.000');
    // The manager reads the same on the policy itself.
    await signInLive(page, 'manager');
    await open(page, `/policies/${policy.policyId}`);
    await holdsAmount(
      page.getByTestId('shared-commission').locator('[data-fact="partner"]'),
      '48.000',
    );
    await shoot(page, 'on-the-policy');
  });

  test('item 2 — finance pays him from the office’s own money on a numbered voucher, with the invoice he issued; more than is left is refused, and two presses at once pay once', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const trust = (await trustAccount()).trustBalance;
    await signInLive(page, 'finance');
    // The bell says it too, and leads to the same list.
    await open(page, '/');
    await expect(page.locator('main')).toContainText('وسطاء شركاء لهم حصة');
    await open(page, `/partner-shares/${partnerId}`);
    await page.getByTestId('partner-pay-open').click();
    const panel = page.getByTestId('partner-panel');
    const amount = panel.getByTestId('partner-amount');
    await amount.fill('');
    await panel.getByTestId('partner-money-submit').click();
    await refused(page, amount);
    await amount.fill('900');
    await panel.getByTestId('partner-means').selectOption('bank_transfer');
    await panel.getByTestId('partner-means-reference').fill(`M13-P-${STAMP}`);
    await panel.getByTestId('partner-money-submit').click();
    await expect(panel).toContainText('والمبلغ الذي كتبته أكبر منه');
    await amount.fill('10.000');
    await panel.getByTestId('partner-has-invoice').check();
    await panel.getByTestId('partner-invoice-number').fill(`EINV-${STAMP}`);
    await panel.locator('input[name="invoiceIssuedOn"]').fill(day(0));
    await panel.getByTestId('partner-invoice-tax').fill('1.600');
    await addPaper(panel, 'partner-invoice-file');
    await shoot(page, 'a-payment-with-his-invoice');
    await saved(page, 'partner-panel', 'partner-money-submit');

    await page.reload();
    await settleLive(page);
    // The invoice's tax adds nothing to his share.
    await holdsAmount(figure(page, 'paid'), '10.000');
    const line = page.locator('[data-kind="PARTNER_SHARE_PAID"]');
    await expect(line).toContainText(`EINV-${STAMP}`);
    await comesDown(
      page,
      (await line
        .locator('[data-testid^="voucher-paper-"]')
        .getAttribute('data-testid'))!,
    );
    await comesDown(
      page,
      (await line
        .locator('[data-testid^="partner-invoice-open-"]')
        .getAttribute('data-testid'))!,
    );
    expect((await trustAccount()).trustBalance, 'no customer’s money').toBe(
      trust,
    );

    // Two people press at once for the whole of what is left.
    const pay = (reference: string) =>
      ask('finance', `/partner-shares/partners/${partnerId}/payments`, {
        series: 'GENERAL',
        amount: '30.000',
        occurredOn: day(0),
        means: 'bank_transfer',
        reference,
      });
    const both = await Promise.all([
      pay(`M13-X-${STAMP}`),
      pay(`M13-Y-${STAMP}`),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(both.find((r) => r.status === 422)!.code).toBe(
      'PARTNER_SHARE_MORE_THAN_OWED',
    );
    expect((await partnerNamed(PARTNER)).left).toBe('8.000');

    // The second payment had no invoice; it is recorded when it comes.
    await page.reload();
    await settleLive(page);
    await page
      .locator('[data-testid^="partner-invoice-record-"]')
      .first()
      .click();
    await panel.getByTestId('partner-invoice-submit').click();
    await refused(page, panel.getByTestId('partner-invoice-number'));
    await panel.getByTestId('partner-invoice-number').fill(`EINV2-${STAMP}`);
    await panel.locator('input[name="invoiceIssuedOn"]').fill(day(0));
    await saved(page, 'partner-panel', 'partner-invoice-submit');
    await expect(
      page.locator(`[data-partner-invoice="EINV2-${STAMP}"]`),
    ).toBeVisible();
    await page.getByTestId('partner-tax-number-open').click();
    await panel.getByTestId('partner-tax-number').fill('100200300');
    await saved(page, 'partner-panel', 'partner-tax-number-submit');
    await expect(page.locator('main')).toContainText('100200300');
  });

  test('item 2 — he is paid the rest by a cheque written to him on the cheques screen', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await open(page, '/cheques');
    await page.getByTestId('cheque-record-out').click();
    const cheque = page.getByTestId('cheque-panel');
    await cheque.getByTestId('cheque-payee').selectOption('partner');
    await cheque.getByTestId('cheque-partner').selectOption(partnerId);
    await cheque.getByTestId('cheque-number').fill(`7${STAMP.slice(-6)}`);
    await cheque.getByTestId('cheque-bank').fill('البنك التجريبي');
    await cheque.getByTestId('cheque-amount').fill('8.000');
    await cheque.locator('input[name="dueDate"]').fill(day(0));
    await cheque.getByTestId('cheque-holder').fill(PARTNER);
    await shoot(page, 'a-cheque-to-a-partner');
    await saved(page, 'cheque-panel', 'cheque-submit');

    await open(page, `/partner-shares/${partnerId}`);
    await page.getByTestId('partner-pay-open').click();
    const panel = page.getByTestId('partner-panel');
    await panel.getByTestId('partner-means').selectOption('cheque');
    await panel
      .getByTestId('partner-means-reference')
      .fill(`7${STAMP.slice(-6)}`);
    await saved(page, 'partner-panel', 'partner-money-submit');
    await expect(page.getByTestId('partner-pay-open')).toBeHidden();
    expect((await partnerNamed(PARTNER)).left).toBe('0.000');
    // His paper is on the trust account's list of papers, under his name.
    await open(page, '/trust-account?tab=papers');
    await expect(page.locator('main')).toContainText(PARTNER);
  });

  test('item 2 — a reduction takes back both shares: a line beside the first, and he gives the office back what he was paid too much', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const asked = await send<{ id: string }>(
      'placement',
      `/policies/${policy.policyId}/endorsements`,
      {
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAmount: '250.000',
        effectiveFrom: day(0),
        mandateReason: 'وقّع العميل الطلب ورقياً (تجريبي)',
      },
    );
    const at = `/endorsements/${asked.id}`;
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/advance`, {});
    await send('placement', `${at}/calculate-adjustment`, {});
    await send('placement', `${at}/apply`, {
      screeningWarningReason: 'القوائم غير محدَّثة على جهاز المشية',
    });
    // 250 of the premium went back: 30 of the commission, 12 of his share and 18 of the office's.
    await signInLive(page, 'finance');
    await open(page, `/partner-shares/${partnerId}`);
    const back = page.locator('[data-kind="REVERSED"]');
    await holdsAmount(back, '12.000');
    await expect(page.locator('[data-kind="DUE"]')).toHaveCount(2);
    await holdsAmount(figure(page, 'received'), '90.000');
    await holdsAmount(figure(page, 'office'), '54.000');
    await shoot(page, 'he-gives-back');
    await page.getByTestId('partner-given-back-open').click();
    const panel = page.getByTestId('partner-panel');
    await expect(panel.getByTestId('partner-amount')).toHaveValue('12.000');
    await panel.getByTestId('partner-means').selectOption('bank_transfer');
    await panel.getByTestId('partner-means-reference').fill(`M13-G-${STAMP}`);
    await saved(page, 'partner-panel', 'partner-money-submit');
    await expect(
      page.locator('[data-kind="PARTNER_SHARE_GIVEN_BACK"]'),
    ).toBeVisible();
    const now = await partnerNamed(PARTNER);
    expect([now.owed, now.paid, now.left, now.toGiveBack]).toEqual([
      '36.000',
      '36.000',
      '0.000',
      '0.000',
    ]);
    // The premium itself and the insurer's share of it are what they were.
    expect(
      (
        await invoiceOf(
          (
            await read<{ items: { id: string }[] }>(
              'finance',
              `/invoices?policyId=${policy.policyId}`,
            )
          ).items[0].id,
        )
      ).totalAmount,
    ).toBe('1180.000');
  });

  test('item 5 — his statement comes down as Excel and PDF, and a policy the customer holds through another broker is nowhere on it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const held = `HELD-${STAMP}`;
    const choices = await read<{
      choices: { lines: { id: string }[] };
    }>('manager', '/broker-moves');
    await send('manager', '/broker-moves/held-policies', {
      customerId: company.id,
      insurerId: insurer.id,
      lineId: choices.choices.lines[0].id,
      policyNumber: held,
      endsOn: day(200),
    });
    await signInLive(page, 'finance');
    await open(page, `/partner-shares/${partnerId}`);
    await expect(page.locator('[data-partner-line]').first()).toBeVisible();
    for (const format of ['xlsx', 'pdf'])
      expect(await comesDown(page, `partner-statement-${format}`)).toMatch(
        new RegExp(`\\.${format}$`),
      );
    await expect(page.locator('main')).not.toContainText(held);
    const said = JSON.stringify([
      await partnersNow(),
      await read(
        'finance',
        `/partner-shares/partners/${partnerId}?series=GENERAL&pageSize=100`,
      ),
      await movementsOf(insurer.id),
    ]);
    expect(said).toContain(PARTNER);
    expect(said).not.toContain(held);
  });

  test('item 4 — a new agreement signed today governs what comes from today, today’s own money among it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const later = await aSignedAgreement(company, insurer, PARTNER, {
      signedOn: day(0),
      ours: '70',
      theirs: '30',
    });
    await signInLive(page, 'manager');
    await throughTheRail(page, '/co-brokerage');
    await page.locator('[role="tab"][data-tab="complete"]').click();
    await page.getByTestId(`share-policy-${later}`).click();
    const choose = page.getByTestId('share-policy-panel');
    await choose
      .getByTestId('share-policy-choice')
      .selectOption(policy.policyId);
    await expect(choose.getByTestId('share-policy-already')).toBeVisible();
    await shoot(page, 'a-later-agreement');
    await saved(page, 'share-policy-panel', 'share-policy-submit');
    await open(page, `/policies/${policy.policyId}`);
    const card = page.getByTestId('shared-commission');
    await expect(card.locator('[data-split]')).toHaveCount(2);
    await expect(card).toContainText('لما يُقبض من');
    // All of it came today, so it is under today’s agreement: 30 of a hundred of 90. What came on a day before
    // keeps the first one: `module-13-partner-share.e2e-spec.ts` in the api, which can write earlier days.
    await holdsAmount(card.locator('[data-fact="partner"]'), '27.000');
  });

  test('item 3 — nothing crosses to another office: its lists are what they were, his page and his papers are not there, and it writes its own income in its own books', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    tokenOfB = null;
    expect(await ofOfficeB(), 'office B reads what it read before').toBe(
      officeBBefore,
    );
    expect(officeBBefore).not.toContain(STAMP);
    for (const path of [
      `/partner-shares/partners/${partnerId}?series=GENERAL`,
      `/partner-shares/partners/${partnerId}/file?series=GENERAL&format=pdf`,
      `/partner-shares/policies/${policy.policyId}`,
      `/co-brokerage-agreements/${agreementId}/policies`,
    ])
      expect((await officeB(path)).status, path).toBe(404);
    expect((await officeB('/ledger/entries?pageSize=100')).text).not.toContain(
      STAMP,
    );
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_B });
    await open(page, `/partner-shares/${partnerId}`);
    await expect(page.locator('main')).not.toContainText(STAMP);
    await expect(page.locator('[data-partner-line]')).toBeHidden();
    await shoot(page, 'another-office-sees-nothing');

    // What a partner on this platform does instead: his own people write his income in his own ledger.
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${await liveAccessToken('finance', LIVE_ORG_SLUG_B)}`,
      },
    });
    const accounts = async () =>
      (
        (await (await api.get('/ledger/accounts')).json()) as {
          items: { id: string; code: string }[];
        }
      ).items;
    const have = await accounts();
    for (const [code, nameAr, kind] of [
      ['1', 'حساب المكتب في البنك', 'ASSET'],
      ['4', 'عمولات الوساطة المشتركة', 'INCOME'],
    ])
      if (!have.some((a) => a.code === code)) {
        const made = await api.post('/ledger/accounts', {
          data: { code, nameAr, kind },
        });
        expect(made.ok(), await made.text()).toBe(true);
      }
    const of = (await accounts()).reduce<Record<string, string>>(
      (all, a) => ({ ...all, [a.code]: a.id }),
      {},
    );
    await api.dispose();
    const said = `حصتنا من عمولة مشتركة ${STAMP}`;
    await signInLive(page, 'finance', { orgSlug: LIVE_ORG_SLUG_B });
    await open(page, '/ledger?tab=requests');
    await page.getByTestId('ledger-write-entry').click();
    const panel = page.getByTestId('ledger-request-panel');
    await panel.getByTestId('ledger-entry-series').selectOption('GENERAL');
    await panel.getByTestId('ledger-entry-day').fill(day(0));
    await panel.getByTestId('ledger-entry-description').fill(said);
    await panel.getByTestId('entry-account-1').selectOption(of['1']!);
    await panel.getByTestId('entry-debit-1').fill('48');
    await panel.getByTestId('entry-account-2').selectOption(of['4']!);
    await panel.getByTestId('entry-credit-2').fill('48');
    await saved(page, 'ledger-request-panel', 'ledger-entry-submit');
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_B });
    await open(page, '/ledger?tab=requests');
    const his = page.locator('[data-ledger-request]').filter({ hasText: said });
    await his.locator('[data-decide="APPROVED"]').click();
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    expect((await officeB('/ledger/entries?pageSize=100')).text).toContain(
      said,
    );
    expect(
      JSON.stringify(
        await read<unknown>('manager', '/ledger/entries?pageSize=100'),
      ),
      'and his entry is not in this office’s books',
    ).not.toContain(said);
    await shoot(page, 'a-partner-writes-his-own-income');
  });

  test('who sees what is the permission’s alone: the manager reads and has no act, and an employee without the code has neither the door nor the page', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/partner-shares');
    await page
      .locator(`[data-partner="${partnerId}"]`)
      .getByRole('link')
      .click();
    await expect(page.locator('[data-partner-line]').first()).toBeVisible();
    for (const act of [
      'partner-pay-open',
      'partner-given-back-open',
      'partner-tax-number-open',
    ])
      await expect(page.getByTestId(act)).toBeHidden();
    await signInLive(page, 'claims');
    await expect(
      page.locator('[data-app-rail] a[href="/partner-shares"]'),
    ).toBeHidden();
    await open(page, '/partner-shares');
    await expect(page.getByTestId('partner-shares-refused')).toBeVisible();
    await shoot(page, 'without-the-permission');
  });
});
