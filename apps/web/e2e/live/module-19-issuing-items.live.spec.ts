import { expect, test } from '@playwright/test';
import { formatDate } from '../../lib/i18n/format';
import { DOMAIN_REFUSAL_SENTENCE } from '../../lib/i18n/domain-refusal';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { expectAbsentWithin } from '../support/anchored';
import { A_PDF } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { giveMandateReason } from '../support/mandate-reason';
import { fillDay, throughTheRail } from '../support/module-16-live';
import { throughTheScreeningWarning } from '../support/module-7-live';
import { addPaper, putInForce } from '../support/module-7-live';
import {
  answerOf,
  aRequestAt,
  call,
  choose,
  issueByRoute,
  LIVE_COMPANY_ONE,
  LIVE_COMPANY_TWO,
  NAME_ONE,
  officeDay,
  openCompanyTab,
  openIssuedPolicy,
  openRequestAtCompany,
  openRequestAtOffice,
  picture,
  price,
  readyToIssue,
  receiveByRoute,
  submitPanel,
  type GateJourney,
} from '../support/module-19-live';

/**
 * MODULE 19, PART 2 — ONE ACT PER ITEM, for what the full act
 * (`module-19-issuing-full-act.live.spec.ts`) does not reach on its one path. Real api, no interception.
 * What comes BEFORE an item is arranged through the product's own routes; the item is done on the screen.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const says = (code: keyof typeof DOMAIN_REFUSAL_SENTENCE) =>
  ar(DOMAIN_REFUSAL_SENTENCE[code]);
const stamp = () => String(Date.now()).slice(-6);

test.describe('live — module 19 part 2: one act per item', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 3 — no policy before the customer chose this price, nor before the application is accepted', async ({
    page,
  }) => {
    test.setTimeout(360_000);
    const j = await aRequestAt(
      LIVE_COMPANY_ONE,
      `شركة الربيع للتجارة ${stamp()}`,
    );
    await price(j);
    const start = () =>
      answerOf(
        ['approver', j.company],
        'post',
        `/company-gate/requests/${j.requestId}/issuance/start`,
      );
    expect((await start()).status).toBeGreaterThanOrEqual(400);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, j);
    await expect(page.locator('[data-tab="issuance"]')).toHaveCount(0);

    // The customer chose. The company may prepare the policy, and it goes nowhere until its own
    // answer to the application is in.
    await choose(j);
    await page.reload();
    await settleLive(page);
    await openTab(page, 'issuance');
    await page.getByTestId('company-issuance-start').click();
    await expect(
      page.locator('[data-issue-difference="APPLICATION_NOT_SENT"]'),
    ).toBeVisible();
    await expect(page.getByTestId('company-policy-issue')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await picture(page, 'company-not-yet');
  });

  test('item 2 — a price amended after the choice waits for the customer’s agreement, which the office records; only then does it issue', async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const j = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة الينابيع للتجارة ${stamp()}`,
    );
    const at = `/company-gate/requests/${j.requestId}`;
    const drafted = await call<{ drafts: { id: string; status: string }[] }>(
      ['underwriter', j.company],
      'post',
      `${at}/quotation-drafts`,
      {
        quotationNumber: `QA-${stamp()}`,
        premium: '1000.000',
        taxes: '160.000',
        fees: '20.000',
        sumsInsured: [
          { code: j.coverage.sumInsuredKinds[0].code, amount: '900000.000' },
        ],
        limits: { 'لكل حادث': '50000.000' },
        namedPerils: j.coverage.namedPerils.slice(0, 2).map((p) => p.code),
        extensions: [],
        deductible: '500.000',
        validUntil: officeDay(30),
        amendmentReason: 'رُفع التحمّل بعد معاينة المستودع.',
      },
    );
    const draft = drafted.drafts.find((d) => d.status === 'DRAFT')!;
    await call(
      ['underwriter', j.company],
      'post',
      `/company-gate/quotation-drafts/${draft.id}/submit`,
    );
    await call(
      ['approver', j.company],
      'post',
      `/company-gate/quotation-drafts/${draft.id}/approve`,
    );
    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const company = await context.newPage();
    try {
      await signInLive(company, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await openRequestAtCompany(company, j, 'issuance');
      await company.getByTestId('company-issuance-start').click();
      const notAgreed = company.locator(
        '[data-issue-difference="CUSTOMER_HAS_NOT_AGREED"]',
      );
      await expect(notAgreed).toBeVisible();
      await signInLive(page, 'sales');
      const line = await openRequestAtOffice(page, j);
      const waiting = line.getByTestId('gate-amendment-to-agree');
      await expect(waiting).toBeVisible();
      await picture(page, 'office-amendment-to-agree');
      await line.getByTestId('gate-customer-agreed').click();
      await expect(waiting).toHaveCount(0);

      await company.reload();
      await settleLive(company);
      await openTab(company, 'issuance');
      await expect(notAgreed).toHaveCount(0);
      await company.getByTestId('company-policy-fill').click();
      await expect(
        company
          .getByTestId('company-policy-form')
          .locator('[name="deductible"]'),
      ).toHaveValue(/^500/);
    } finally {
      await context.close();
    }
  });

  test('item 6 — a number the company already used is refused, and the sentence says so', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const first = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة المنارة للتجارة ${stamp()}`,
    );
    const { policyNumber } = await issueByRoute(first);
    const second = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة الواحة للتجارة ${stamp()}`,
    );
    await call(
      ['approver', second.company],
      'post',
      `/company-gate/requests/${second.requestId}/issuance/start`,
    );
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openRequestAtCompany(page, second, 'issuance');
    await page.getByTestId('company-policy-fill').click();
    const panel = page.getByTestId('company-policy-panel');
    await panel.locator('[name="policyNumber"]').fill(policyNumber);
    await addPaper(panel, 'company-policy-file');
    await submitPanel(page, 'company-policy-panel', 'company-policy-save');
    // The number is judged when the policy is issued, over every office the company works with.
    await page.getByTestId('company-policy-issue').click();
    await expect(page.locator('main')).toContainText(
      says('GATE_POLICY_NUMBER_ALREADY_USED'),
      { timeout: 30_000 },
    );
    await picture(page, 'company-number-used');
  });

  test('item 4 — a company that declared one person may price and issue alone; and its colleague without the code has no button', async ({
    page,
    browser,
  }) => {
    test.setTimeout(420_000);
    const j = await readyToIssue(
      LIVE_COMPANY_TWO,
      `شركة البيادر للتجارة ${stamp()}`,
    );
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_TWO });
    await openRequestAtCompany(page, j, 'issuance');
    await page.getByTestId('company-issuance-start').click();
    await expect(page.getByTestId('company-policy-fill')).toBeVisible();

    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const other = await context.newPage();
    try {
      await signInLive(other, 'underwriter', { orgSlug: LIVE_COMPANY_TWO });
      await openRequestAtCompany(other, j, 'issuance');
      const pane = other.getByTestId('company-issuance');
      await expect(pane).toBeVisible();
      await expectAbsentWithin(pane, (scope) =>
        scope.getByTestId('company-policy-fill'),
      );
      const refused = await answerOf(
        ['underwriter', LIVE_COMPANY_TWO],
        'post',
        `/company-gate/requests/${j.requestId}/issuance/issue`,
        { savedAt: new Date().toISOString() },
      );
      expect(refused.status).toBe(403);
    } finally {
      await context.close();
    }
  });

  test('item 7 — a cancellation asked for by the office is refused by the company with its reason, and the policy stays as it was', async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const j = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة المروج للتجارة ${stamp()}`,
    );
    const issued = await issueByRoute(j);
    const { policyId } = await receiveByRoute(j, issued.id);
    // A change is asked of a policy in force: the office's own check comes first.
    await putInForce(policyId);
    await signInLive(page, 'placement');
    await page.goto(`/policies/${policyId}`);
    await settleLive(page);
    await page.getByTestId('policy-endorsements-link').click();
    await page.getByTestId('cancellation-open').click();
    const panel = page.getByTestId('cancellation-panel');
    await panel
      .getByTestId('cancellation-reason')
      .fill('باع العميل المستودع ولم يعد يملكه.');
    await fillDay(panel, 'cancellation-date', officeDay(5));
    await giveMandateReason(page, panel);
    await picture(page, 'office-cancellation-form');
    await panel.getByTestId('endorsement-cancel').click();
    await throughTheScreeningWarning(page, panel);
    await expect(panel).toBeHidden({ timeout: 30_000 });
    const main = page.locator('main');
    await main.getByRole('button', { name: ar('m19OiSendChange') }).click();
    await expect(main).toContainText('أُرسل إلى الشركة في', {
      timeout: 30_000,
    });

    const reason = 'على الوثيقة مطالبة مفتوحة لم تُحسم بعد.';
    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const company = await context.newPage();
    try {
      await signInLive(company, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await openCompanyTab(company, 'changes');
      const change = company
        .locator('[data-company-change]')
        .filter({ hasText: issued.policyNumber });
      await change.locator('[data-testid^="company-change-refuse-"]').click();
      const answer = company.getByTestId('company-change-form');
      await answer.getByTestId('company-change-send').click();
      await expect(answer.locator('[name="reason"]')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await answer.locator('[name="reason"]').fill(reason);
      await submitPanel(company, 'company-change-panel', 'company-change-send');
    } finally {
      await context.close();
    }
    await page.reload();
    await settleLive(page);
    await expect(main).toContainText(reason);
    await expect(main).not.toContainText(/cancellation/i);
    await picture(page, 'office-cancellation-refused');
    const { body } = await answerOf<{ status: string }>(
      ['placement'],
      'get',
      `/policies/${policyId}`,
    );
    expect(body.status).not.toMatch(/CANCEL/);
  });

  test('item 9 — the company names the missing papers, the office uploads them; a medical report is opened only by who holds its code, on both sides', async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const j = await aRequestAt(
      LIVE_COMPANY_ONE,
      `شركة الأرز للتجارة ${stamp()}`,
    );
    await call(
      ['underwriter', j.company],
      'post',
      `/company-gate/requests/${j.requestId}/move`,
      { to: 'UNDER_REVIEW' },
    );
    const REPORT = 'تقرير معاينة المستودع';
    const MEDICAL = 'تقرير طبي لأمين المستودع';
    const context = await browser.newContext({
      timezoneId: 'Asia/Amman',
      acceptDownloads: true,
    });
    const company = await context.newPage();
    try {
      await signInLive(company, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
      await openRequestAtCompany(company, j, 'questions');
      await company.getByTestId('company-gate-ask').click();
      const ask = company.getByTestId('company-gate-ask-panel');
      for (const name of [REPORT, MEDICAL]) {
        await ask.locator('[name="itemKind"]').selectOption('DOCUMENT');
        await ask.locator('[name="itemLabel"]').fill(name);
        await ask
          .getByTestId('company-gate-ask-add')
          .locator('button[type="submit"]')
          .click();
        await expect(ask.getByTestId('company-gate-ask-list')).toContainText(
          name,
        );
      }
      await submitPanel(
        company,
        'company-gate-ask-panel',
        'company-gate-ask-send',
      );

      await signInLive(page, 'placement');
      const line = await openRequestAtOffice(page, j);
      const answer = line.locator('[data-testid^="rfq-gate-answer-form-"]');
      const files = answer.locator('input[type="file"]');
      await files.first().setInputFiles({ ...A_PDF, name: 'survey.pdf' });
      await expect(answer).toContainText('survey.pdf');
      await answer
        .locator('input[type="file"]')
        .last()
        .setInputFiles({ ...A_PDF, name: 'medical.pdf' });
      await expect(answer).toContainText('medical.pdf');
      await answer
        .getByLabel(ar('m19OiAnswerPaperMedical', { الورقة: MEDICAL }))
        .check();
      await picture(page, 'office-papers-asked');
      await answer.locator('button[type="submit"]').click();
      const papers = line.locator('[data-gate-papers]');
      await expect(papers).toContainText(REPORT);
      // The employee who sent it holds no code for medical papers: it is named and does not open.
      await expect(papers.locator('[data-gate-paper]')).toHaveCount(2);
      await expect(
        papers.locator('[data-testid^="gate-paper-open-"]'),
      ).toHaveCount(1);
      await picture(page, 'office-papers-sent');

      await company.reload();
      await settleLive(company);
      await openTab(company, 'questions');
      const received = company.locator('[data-company-papers]').first();
      const medical = received.locator('[data-paper-medical="true"]');
      await expect(medical).toContainText(ar('m19CiMedicalClosed'));
      const download = company.waitForEvent('download');
      await received.locator('[data-paper-medical="false"] button').click();
      expect((await download).suggestedFilename()).toMatch(/survey/);
      await picture(company, 'company-papers');
    } finally {
      await context.close();
    }

    // The colleague who holds the code opens it, and the transfer register names both papers.
    const approver = await browser.newContext({
      timezoneId: 'Asia/Amman',
      acceptDownloads: true,
    });
    const reader = await approver.newPage();
    try {
      await signInLive(reader, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await openRequestAtCompany(reader, j, 'questions');
      const download = reader.waitForEvent('download');
      await reader.locator('[data-paper-medical="true"] button').click();
      expect((await download).suggestedFilename()).toMatch(/medical/);
    } finally {
      await approver.close();
    }
    const transfers = await answerOf(
      ['compliance'],
      'get',
      `/data-transfers?customerId=${j.customer.id}`,
    );
    expect(JSON.stringify(transfers.body)).toContain(REPORT);
  });

  test('item 10 — the company writes its own details and rest days, and its offices read them on its file', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const who = ['approver', LIVE_COMPANY_ONE] as [
      'approver',
      typeof LIVE_COMPANY_ONE,
    ];
    const before = await call<Record<string, unknown>>(
      who,
      'get',
      '/company-gate/card',
    );
    const claims = `claims.${stamp()}@example.test`;
    try {
      await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await openCompanyTab(page, 'card');
      const card = page.getByTestId('company-card');
      await card
        .locator('[name="address"]')
        .fill('عمّان، شارع المدينة المنورة');
      await card.locator('[name="claimsEmail"]').fill('not-an-address');
      await card.getByTestId('company-card-save').click();
      await expect(card.locator('[name="claimsEmail"]')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await card.locator('[name="claimsEmail"]').fill(claims);
      await card.getByTestId('company-card-save').click();
      await expect(
        card.getByTestId('company-card-status-outcome'),
      ).toContainText(ar('m19CiCardSaved'));
      await page.reload();
      await settleLive(page);
      await openTab(page, 'card');
      await expect(card.locator('[name="claimsEmail"]')).toHaveValue(claims);
      await picture(page, 'company-card');
      await call(who, 'put', '/company-gate/card', {
        ...pickCard(before),
        address: 'عمّان، شارع المدينة المنورة',
        claimsEmail: claims,
        companyRestDays: [4, 5],
      });

      const insurers = await call<
        { id: string; name: string; nameAr: string | null }[]
      >(['placement'], 'get', '/rfqs/selectable-insurers');
      const mine = insurers.find(
        (i) => (i.nameAr ?? i.name).trim() === NAME_ONE,
      )!;
      const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
      const office = await context.newPage();
      try {
        await signInLive(office, 'officeAdmin');
        await office.goto(`/insurers/${mine.id}`);
        await settleLive(office);
        await openTab(office, 'company');
        const main = office.locator('main');
        await expect(main).toContainText('شارع المدينة المنورة');
        await expect(main).toContainText('الخميس، الجمعة');
        await expect(office.locator('[data-company-card]')).toContainText(
          claims,
        );
        await picture(office, 'office-company-file');
      } finally {
        await context.close();
      }
    } finally {
      await call(who, 'put', '/company-gate/card', pickCard(before));
    }
  });

  test('item 11 — the company’s figures: quotation to policy, issue time, delivery and what is open per office; another company’s are its own', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openCompanyTab(page, 'figures');
    const figures = page.getByTestId('company-policy-figures');
    for (const key of ['quote-to-policy', 'issue-time', 'delivery', 'open']) {
      await expect(figures.locator(`[data-figure="${key}"]`)).toContainText(
        /[0-9]/,
      );
    }
    await expect(figures.getByTestId('company-open-per-office')).toBeVisible();
    await picture(page, 'company-figures');
    const [one, two] = await Promise.all(
      [LIVE_COMPANY_ONE, LIVE_COMPANY_TWO].map((company) =>
        call<{ issued: number }>(
          ['approver', company],
          'get',
          '/company-gate/policy-figures',
        ),
      ),
    );
    const policies = await Promise.all(
      [LIVE_COMPANY_ONE, LIVE_COMPANY_TWO].map((company) =>
        call<{ id: string }[] | { items: { id: string }[] }>(
          ['approver', company],
          'get',
          '/company-gate/policies',
        ),
      ),
    );
    const ids = policies.map((p) =>
      (Array.isArray(p) ? p : p.items).map((row) => row.id),
    );
    expect(ids[0].filter((id) => ids[1].includes(id))).toEqual([]);
    expect(one.issued).toBeGreaterThan(0);
    expect(two.issued).toBeGreaterThan(0);
  });

  test('item 12 — the company sends its renewal notice; it stands on the office’s renewal page as the company’s, with its day, its three figures and its terms, and changes nothing by itself', async ({
    page,
    browser,
  }) => {
    test.setTimeout(600_000);
    const j: GateJourney = await readyToIssue(
      LIVE_COMPANY_ONE,
      `شركة الشروق للتجارة ${stamp()}`,
      { period: { requestedStart: officeDay(0), requestedEnd: officeDay(60) } },
    );
    const issued = await issueByRoute(j);
    const { policyId } = await receiveByRoute(j, issued.id);
    // Only a policy in force is renewed.
    await putInForce(policyId);

    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
    const look = await openIssuedPolicy(page, issued.policyNumber);
    await look.getByTestId('company-renewal-new').click();
    const form = page.getByTestId('company-renewal-form');
    await form.getByTestId('company-renewal-send').click();
    await expect(form.getByTestId('company-renewal-wishes')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await form.getByTestId('company-renewal-wishes').selectOption('yes');
    await form.locator('[name="premium"]').fill('1100.000');
    await form.locator('[name="taxes"]').fill('176.000');
    await form.locator('[name="fees"]').fill('20.000');
    await expect(form.getByTestId('company-renewal-total')).toContainText(
      '1,296.000',
    );
    await picture(page, 'company-renewal-form');
    await form.getByTestId('company-renewal-send').click();
    await expect(look.locator('[data-renewal-notice]')).toBeVisible({
      timeout: 30_000,
    });

    const context = await browser.newContext({ timezoneId: 'Asia/Amman' });
    const office = await context.newPage();
    try {
      await signInLive(office, 'placement');
      await throughTheRail(office, '/renewal-cases');
      await office.getByTestId('renewal-sweep').click();
      await expect(async () => {
        await office.goto(`/renewal-cases?customerId=${j.customer.id}`);
        await expect(office.locator('[data-renewal-open]').first()).toBeVisible(
          { timeout: 10_000 },
        );
      }).toPass({ timeout: 90_000 });
      await office.locator('[data-renewal-open]').first().click();
      await openTab(office, 'dates');
      const notice = office.locator('main');
      await expect(notice).toContainText(formatDate(officeDay(0), 'AR'));
      await expect(
        office.locator('[data-notice-from-company]').first(),
      ).toBeVisible();
      await picture(office, 'office-renewal-from-company');
      await openTab(office, 'terms');
      await expect(notice).toContainText('1,100');
      // The company wrote it: no employee of the office is named for it.
      await expect(
        office.locator('[data-statement-said-by="TERMS_WORSENED"]'),
      ).toContainText('حين وصل إشعار الشركة من بوابتها');
      await picture(office, 'office-renewal-terms');
    } finally {
      await context.close();
    }
    const { body } = await answerOf<{ status: string; expiryDate?: string }>(
      ['placement'],
      'get',
      `/policies/${policyId}`,
    );
    expect(body.status).not.toMatch(/RENEW/);
  });
});

/** What `PUT /company-gate/card` takes, out of what the read answers. */
function pickCard(card: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    [
      'address',
      'phone',
      'email',
      'website',
      'quotationEmail',
      'claimsEmail',
      'companyRestDays',
    ].map((key) => [key, card[key]]),
  );
}
