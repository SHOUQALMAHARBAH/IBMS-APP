import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_COMPANY_ONE,
  LIVE_COMPANY_TWO,
  LIVE_ORG_SLUG,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
  type LiveActor,
} from '../support/live';
import { fillDay, officeDay } from '../support/module-16-live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * MODULE 19, PART 1 — ONE ACT PER ITEM, for the items the full act
 * (`module-19-portal-full-act.live.spec.ts`) does not reach on its one straight path:
 *
 *   part 0 item 4   the 14 working days are a row of the legal-values register, with its source
 *   part 0 item 5   a mistyped receipt date is corrected with its reason, the earlier date kept
 *   decision 221    the commission switch starts off; the cover-note alert is the office's, 48h
 *   item 9          a company's role screen offers the company's codes only, as new, in «شركتك»
 *   item 11         a decline needs its reason
 *   item 12         consent withdrawn stops any new data from leaving
 *   items 14 · 15   a change after sending is a new version, and an extension is one
 *   item 14         after selection, a change is an amendment with its reason and a new approval
 *   item 17         a written refusal in the portal is a written refusal
 *
 * Against the REAL api on the walk database. A second request is ARRANGED through the product's
 * own routes — the full act already drives those steps on screen — and each item's own act is
 * then driven on the screen of the person who performs it.
 */

const NAME_ONE = 'شركة التأمين التجريبية الأولى (وهمية)';
const NAME_TWO = 'شركة التأمين التجريبية الثانية (وهمية)';
const HELD_REASON = 'لم يوافق العميل';

const day = (offset: number): string =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function apiAs(
  actor: LiveActor,
  orgSlug: string = LIVE_ORG_SLUG,
): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken(actor, orgSlug)}`,
    },
  });
}

async function json<T>(
  res: Awaited<ReturnType<APIRequestContext['get']>>,
  what: string,
): Promise<T> {
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${(await res.text()).slice(0, 300)}`,
  ).toBe(true);
  return (await res.json()) as T;
}

function dateBox(scope: Page | Locator, testId: string): Locator {
  return scope
    .locator(
      `input[data-testid="${testId}"], [data-testid="${testId}"] input[data-date-order]`,
    )
    .first();
}

async function openAtCompany(page: Page, gateId: string, tab?: string) {
  await page.goto(`/company-gate/${gateId}`);
  await settleLive(page);
  await expect(page.getByTestId('company-gate-record')).toBeVisible({
    timeout: 30_000,
  });
  if (tab) await page.locator(`[data-tab="${tab}"]`).click();
}

async function openOfficeRequest(page: Page, rfqId: string) {
  await page.goto(`/rfqs/${rfqId}`);
  await settleLive(page);
  await expect(page.getByTestId('rfq-gate')).toBeVisible({ timeout: 30_000 });
}

interface GateDetail {
  drafts: { id: string; status: string }[];
}

const priceBody = (number: string, premium: string) => ({
  quotationNumber: number,
  premium,
  fees: '20.000',
  taxes: '16.000',
  validUntil: day(20),
});

test.describe('live — module 19 part 1: one act per item', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  const stamp = Date.now().toString(36);
  let opportunityId = '';
  let customerId = '';
  let rfqId = '';
  let requestNumber = '';
  let sub = { one: '', two: '' };
  const gate = { one: '', two: '' };
  let consentTwo = '';

  /* ── the items that need no request ──────────────────────────────────────────────────── */

  test('part 0 item 4 — the fourteen working days are a row of the legal-values register, with the law’s name, its Gazette source, and an article page that is said to be unrecorded', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInProviderLive(page);
    await page.goto('/provider-legal-values');
    await settleLive(page);
    const row = page.locator('tbody tr').filter({
      hasText: 'مهلةُ ردِّ الشركةِ على طلبِ التأمينِ قبل اعتبارِه مقبولاً',
    });
    await expect(
      row.first(),
      'the register has no row for the deemed-acceptance period',
    ).toBeVisible({ timeout: 30_000 });
    await expect(row.first()).toContainText('المادة ٤/ب');
    await expect(row.first()).toContainText('العدد 6048');
    await expect(row.first()).toContainText('1878');
    // ⛔ Not guessed: the page of article 4 itself is said to be unrecorded.
    await expect(row.first()).toContainText('صفحة المادة 4 نفسها لم تُسجَّل');
  });

  test('decision 221 — the commission on the customer’s paper starts OFF, and the cover-note alert is the office’s own number, 48 hours until it says otherwise', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/duty-segregation');
    await settleLive(page);
    const card = page.getByTestId('decision-221-settings');
    await expect(card).toBeVisible({ timeout: 30_000 });
    const commission = card.getByTestId('show-commission-on-customer-paper');
    await expect(
      commission,
      'the commission switch is on in a demo office — decision 221/1 starts it off',
    ).not.toBeChecked();
    const hours = card.getByTestId('cover-note-alert-hours-input');
    await expect(hours).toHaveValue('48');

    // The office's own: it changes it, and the change is kept.
    await hours.fill('36');
    await card.getByTestId('decision-221-settings-save').click();
    await expect(card.getByTestId('decision-221-settings-saved')).toBeVisible({
      timeout: 20_000,
    });
    await page.reload();
    await settleLive(page);
    await expect(page.getByTestId('cover-note-alert-hours-input')).toHaveValue(
      '36',
      { timeout: 30_000 },
    );
    // Put back, so the act can be walked twice.
    await page.getByTestId('cover-note-alert-hours-input').fill('48');
    await page.getByTestId('decision-221-settings-save').click();
    await expect(page.getByTestId('decision-221-settings-saved')).toBeVisible({
      timeout: 20_000,
    });
    // ⛔ The switch was never touched by this act: still off.
    await expect(
      page.getByTestId('show-commission-on-customer-paper'),
    ).not.toBeChecked();
  });

  test('item 9 — a company’s role screen offers the company’s codes only, the new ones marked new, and its screens say «شركتك»', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'admin', { orgSlug: LIVE_COMPANY_ONE });
    await page.goto('/settings/roles');
    await settleLive(page);
    const main = page.locator('main');
    await expect(main).toContainText('مكتتب (تجريبي)', { timeout: 30_000 });
    // «شركتك», not «مكتبك» — on the screen a company's administrator reads.
    await expect(main).not.toContainText('مكتبك');
    await expect(main).not.toContainText('المكتب');

    await page.locator('[data-access-create="roles"]').click();
    const panel = page.locator('[data-testid="role-create-panel"]');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const offered = (
      await anchoredAttributes(
        panel.locator('input[data-code]'),
        'data-code',
        // The modules are folded, so a checkbox is not a visible anchor; the module list is.
        panel.locator('[data-module]').first(),
      )
    ).map((code) => code ?? '');
    expect(offered.length, 'the matrix offered no code').toBeGreaterThan(0);

    // The seven the portal added are all there…
    for (const code of [
      'gate.request.read',
      'gate.request.handle',
      'gate.quotation.prepare',
      'gate.quotation.approve',
      'gate.application.handle',
      'gate.figures.read',
      'gate.pricing-mode.declare',
    ]) {
      expect(offered, `the company is not offered ${code}`).toContain(code);
    }
    // …and ⛔ NOT ONE of the broker's — the screen offered every code before this module.
    for (const code of [
      'rfq.create',
      'rfq.insurer.update',
      'quotation.capture',
      'customer.create',
      'claim.notify',
      'commission.read',
      'insurer.create',
      'data-transfer.read',
    ]) {
      expect(
        offered,
        `a company is offered the broker’s ${code}`,
      ).not.toContain(code);
    }
    /*
     * «The new codes appear there as new» is decision 131's rule, and its first clause is that the
     * code ARRIVED AFTER the organization was created. On a walk database every company is
     * created after the seven codes, so no live act can show the green mark here — the rule
     * itself is pinned in `new-permission-mark.config.spec.ts`, and that the seven are offered to
     * a company at all is the assertion above.
     */
    await expect(panel).not.toContainText('مكتبك');
  });

  /* ── a second request, arranged through the product's own routes ─────────────────────── */

  test('arrange — a request goes to both portal companies', async () => {
    test.setTimeout(240_000);
    const placement = await apiAs('placement');
    try {
      const ready = await json<{ items: { id: string; customerId: string }[] }>(
        await placement.get('/opportunities?readyForRfq=true&pageSize=50'),
        'GET /opportunities?readyForRfq=true',
      );
      let line = '';
      for (const candidate of ready.items) {
        const lines = await json<{ insuranceLine: string }[]>(
          await placement.get(
            `/rfqs/available-lines?opportunityId=${candidate.id}`,
          ),
          'GET /rfqs/available-lines',
        );
        if (lines.length > 0) {
          opportunityId = candidate.id;
          customerId = candidate.customerId;
          line = lines[0].insuranceLine;
          break;
        }
      }
      expect(opportunityId, 'no opportunity is ready for a request').not.toBe(
        '',
      );
      const selectable = await json<
        { id: string; name: string; nameAr: string | null }[]
      >(
        await placement.get('/rfqs/selectable-insurers'),
        'GET /rfqs/selectable-insurers',
      );
      const named = (wanted: string) =>
        selectable.find((row) => (row.nameAr ?? row.name).trim() === wanted)!;
      const one = named(NAME_ONE);
      const two = named(NAME_TWO);
      expect(
        one && two,
        'the demo companies are not this office’s',
      ).toBeTruthy();

      // Fewer than three companies: art. 15/d asks for the reason, and it is kept.
      // A third company keeps the request at three, so art. 15/d asks nothing of this act; it
      // is one the office registered itself, and it is simply never sent to here.
      const third = selectable.find(
        (row) => row.id !== one.id && row.id !== two.id,
      );
      expect(third, 'the office has no third company').toBeTruthy();
      const rfq = await json<{ id: string }>(
        await placement.post('/rfqs', {
          data: {
            opportunityId,
            insuranceLine: line,
            insurerIds: [one.id, two.id, third!.id],
          },
        }),
        'POST /rfqs',
      );
      rfqId = rfq.id;
      const view = await json<{
        lines: { submissionId: string; insurerId: string }[];
      }>(
        await placement.get(`/rfqs/${rfqId}/send-readiness`),
        'GET /rfqs/:id/send-readiness',
      );
      const of = (insurerId: string) =>
        view.lines.find((l) => l.insurerId === insurerId)!.submissionId;
      sub = { one: of(one.id), two: of(two.id) };

      for (const insurer of [one, two]) {
        const consent = await json<{ id: string }>(
          await placement.post('/consent-records', {
            data: {
              customerId,
              insurerId: insurer.id,
              purpose: 'SHARING_WITH_INSURER',
              granted: true,
              channel: 'IN_PERSON',
            },
          }),
          'POST /consent-records',
        );
        if (insurer.id === two.id) consentTwo = consent.id;
      }
      for (const id of [sub.one, sub.two]) {
        await json(
          await placement.post(`/rfq-gate/rfq-insurers/${id}/send`),
          'POST /rfq-gate/rfq-insurers/:id/send',
        );
      }
      const mine = await json<{ requestNumber: string }>(
        await placement.get(`/rfqs/${rfqId}`),
        'GET /rfqs/:id',
      );
      requestNumber = mine.requestNumber;
    } finally {
      await placement.dispose();
    }

    for (const [key, company] of [
      ['one', LIVE_COMPANY_ONE],
      ['two', LIVE_COMPANY_TWO],
    ] as const) {
      const api = await apiAs('underwriter', company);
      try {
        const rows = await json<{ id: string; requestNumber: string }[]>(
          await api.get('/company-gate/requests'),
          'GET /company-gate/requests',
        );
        gate[key] = rows.find((r) => r.requestNumber === requestNumber)!.id;
      } finally {
        await api.dispose();
      }
    }
    expect(
      gate.one && gate.two,
      'the request did not reach both companies',
    ).toBeTruthy();
  });

  test('item 12 — consent withdrawn stops any new data from leaving: the office’s answer is refused, and what was sent stays recorded', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // Company TWO asks for a box; then the customer withdraws his agreement for that company.
    const company = await apiAs('underwriter', LIVE_COMPANY_TWO);
    try {
      await json(
        await company.post(
          `/company-gate/requests/${gate.two}/information-requests`,
          { data: { items: [{ kind: 'BOX', label: `عدد الطوابق ${stamp}` }] } },
        ),
        'POST information-requests',
      );
    } finally {
      await company.dispose();
    }
    const placement = await apiAs('placement');
    try {
      await json(
        await placement.post(
          `/consent-records/${consentTwo}/confirm-withdrawal`,
        ),
        'POST /consent-records/:id/confirm-withdrawal',
      );
    } finally {
      await placement.dispose();
    }

    await signInLive(page, 'placement');
    await openOfficeRequest(page, rfqId);
    const line = page.getByTestId(`rfq-gate-line-${sub.two}`);
    await expect(line).toContainText(`عدد الطوابق ${stamp}`, {
      timeout: 30_000,
    });
    const form = line.locator('[data-testid^="rfq-gate-answer-form-"]');
    await form
      .locator('input[name^="gate-answer-"]:not([name^="gate-answer-note-"])')
      .first()
      .fill('4');
    await form.locator('button[type="submit"]').click();
    await expect(
      line.getByRole('alert').filter({ hasText: HELD_REASON }),
      'the answer left for a company whose consent was withdrawn',
    ).toBeVisible({ timeout: 20_000 });
    // Still waiting: nothing went.
    await expect(page.getByTestId(`rfq-gate-state-${sub.two}`)).toHaveAttribute(
      'data-state',
      'INFORMATION_REQUIRED',
    );

    // …and the row of the ORIGINAL send is still in the register an inspection reads.
    const compliance = await apiAs('compliance');
    try {
      const body = await (await compliance.get('/data-transfers')).text();
      expect(body).toContain(requestNumber);
    } finally {
      await compliance.dispose();
    }
  });

  test('item 11 — a decline needs its reason, and the office reads it', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_TWO });
    await openAtCompany(page, gate.two);
    await page.getByTestId('company-gate-decline').click();
    const panel = page.getByTestId('company-gate-decline-panel');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const form = page.getByTestId('company-gate-decline-form');
    // With no reason: refused in the product's own required-field sentence, and nothing moved.
    await form.locator('button[type="submit"]').click();
    await expect(
      form.getByRole('alert').filter({ hasText: 'أدخل سبب الاعتذار.' }),
      'an empty reason was not refused in the form’s own sentence',
    ).toBeVisible({ timeout: 10_000 });
    await expect(panel).toBeVisible();
    const reason = `خارج شهيّة الاكتتاب لهذا الخطر ${stamp}`;
    await form.locator('[name="declineReason"]').fill(reason);
    await form.locator('button[type="submit"]').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'اعتذرت الشركة',
      { timeout: 20_000 },
    );
    // Who and when: the move is a row of the request's history.
    await page.locator('[data-tab="history"]').click();
    await expect(page.getByTestId('company-gate-events')).toContainText(reason);

    const context = await browser.newContext();
    const office = await context.newPage();
    try {
      await signInLive(office, 'placement');
      await openOfficeRequest(office, rfqId);
      await expect(
        office.getByTestId(`rfq-gate-state-${sub.two}`),
      ).toHaveAttribute('data-state', 'DECLINED', { timeout: 30_000 });
      await expect(
        office.getByTestId(`rfq-gate-line-${sub.two}`),
      ).toContainText(reason);
    } finally {
      await context.close();
    }
  });

  test('items 14 · 15 — after sending, an extension is a NEW version approved again, and the old one stays', async ({
    page,
    browser,
  }) => {
    test.setTimeout(360_000);
    // ARRANGE — company ONE's first price, prepared and approved by two persons (the full act
    // drives those two steps on screen).
    const first = `X1-${stamp}`;
    const preparer = await apiAs('underwriter', LIVE_COMPANY_ONE);
    const approver = await apiAs('approver', LIVE_COMPANY_ONE);
    try {
      const made = await json<GateDetail>(
        await preparer.post(
          `/company-gate/requests/${gate.one}/quotation-drafts`,
          { data: priceBody(first, '1040.000') },
        ),
        'POST quotation-drafts',
      );
      const draft = made.drafts.find((d) => d.status === 'DRAFT')!;
      await json(
        await preparer.post(
          `/company-gate/quotation-drafts/${draft.id}/submit`,
        ),
        'POST submit',
      );
      await json(
        await approver.post(
          `/company-gate/quotation-drafts/${draft.id}/approve`,
        ),
        'POST approve',
      );
    } finally {
      await preparer.dispose();
      await approver.dispose();
    }

    // ACT — the extension, by the person who prices.
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
    await openAtCompany(page, gate.one, 'pricing');
    const pane = page.getByTestId('company-gate-pricing');
    await expect(pane.locator('[data-gate-version]')).toHaveCount(1, {
      timeout: 30_000,
    });
    await pane.getByTestId('company-gate-price-extend').click();
    const form = page.getByTestId('company-gate-extend-form');
    await expect(form).toBeVisible({ timeout: 20_000 });
    const until = dateBox(form, 'company-gate-extend-until');
    await until.fill(day(60));
    await until.blur();
    await form.locator('button[type="submit"]').click();
    const draft = pane.locator('[data-draft-kind="EXTENSION"]');
    await expect(
      draft,
      'the extension did not become a new price awaiting its own approval',
    ).toBeVisible({ timeout: 30_000 });
    if (await pane.getByTestId('company-gate-draft-submit').isVisible()) {
      await pane.getByTestId('company-gate-draft-submit').click();
    }
    await expect(
      pane.locator('[data-draft-status="AWAITING_APPROVAL"]'),
    ).toBeVisible({ timeout: 30_000 });
    // Still ONE version sent: the office has not been shown the unapproved extension.
    await expect(pane.locator('[data-gate-version]')).toHaveCount(1);

    const context = await browser.newContext();
    const second = await context.newPage();
    try {
      await signInLive(second, 'approver', { orgSlug: LIVE_COMPANY_ONE });
      await openAtCompany(second, gate.one, 'pricing');
      const theirs = second.getByTestId('company-gate-pricing');
      await theirs.getByTestId('company-gate-draft-approve').click();
      // Two versions now, and the first is still one of them.
      await expect(theirs.locator('[data-gate-version]')).toHaveCount(2, {
        timeout: 30_000,
      });
      await expect(theirs.getByTestId('company-gate-versions')).toContainText(
        first,
      );
    } finally {
      await context.close();
    }

    // The office's chain for this company carries both, the old one kept.
    const placement = await apiAs('placement');
    try {
      const chains = await json<{ versions: unknown[] }[]>(
        await placement.get(`/quotations?rfqId=${rfqId}`),
        'GET /quotations',
      );
      expect(chains).toHaveLength(1);
      expect(chains[0].versions).toHaveLength(2);
    } finally {
      await placement.dispose();
    }
  });

  test('item 14 — after the customer’s selection, a change is an AMENDMENT: it asks for its reason and goes to approval again', async ({
    page,
  }) => {
    test.setTimeout(360_000);
    // ARRANGE — the customer chooses company ONE (the full act drives this on screen).
    const placement = await apiAs('placement');
    try {
      const chains = await json<{ current: { id: string } }[]>(
        await placement.get(`/quotations?rfqId=${rfqId}`),
        'GET /quotations',
      );
      // A recommendation is drafted over a comparison, so one is built first.
      await json(
        await placement.post('/comparison-matrices', { data: { rfqId } }),
        'POST /comparison-matrices',
      );
      const drafted = await json<{ id: string; approvalRequired?: boolean }>(
        await placement.post('/recommendations', {
          data: {
            opportunityId,
            recommendedQuotationId: chains[0].current.id,
            rationale:
              'العرض الوحيد المستلم لهذا الطلب بعد اعتذار الشركة الأخرى.',
            rationaleFactors: {
              coverage: { code: 'WIDER_COVER' },
              price: { code: 'LOWEST_COMPARABLE' },
              financialStrength: { code: 'RATED_STRONGEST' },
              claimsService: { code: 'SETTLES_PROMPTLY' },
              deductible: { code: 'LOWEST_OFFERED' },
              policyConditions: { code: 'FEWER_WARRANTIES' },
            },
          },
        }),
        'POST /recommendations',
      );
      if (drafted.approvalRequired) {
        const manager = await apiAs('manager');
        try {
          await json(
            await manager.post(`/recommendations/${drafted.id}/approve`, {
              data: {},
            }),
            'POST /recommendations/:id/approve',
          );
        } finally {
          await manager.dispose();
        }
      }
      await json(
        await placement.post(`/recommendations/${drafted.id}/send`),
        'POST /recommendations/:id/send',
      );
    } finally {
      await placement.dispose();
    }
    const office = await page.context().browser()!.newContext();
    const officePage = await office.newPage();
    try {
      await signInLive(officePage, 'placement');
      await officePage.goto(`/opportunities/${opportunityId}`);
      await settleLive(officePage);
      await officePage.locator('[data-tab="decision"]').click();
      const decision = officePage.getByTestId('opportunity-pane-decision');
      await expect(decision).toBeVisible({ timeout: 30_000 });
      await decision.locator('#cd-decision').selectOption('ACCEPT');
      await decision.locator('#cd-evidence-ref').fill(`بنود-${stamp}`);
      await decision.getByRole('button', { name: 'تسجيل قرار العميل' }).click();
      await expect(officePage.getByTestId('follow-up-application')).toBeVisible(
        {
          timeout: 30_000,
        },
      );
    } finally {
      await office.close();
    }

    // ACT — at the company: the request is «selected», and a change is an amendment.
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
    await openAtCompany(page, gate.one, 'pricing');
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'تمّ اختيار العرض',
      { timeout: 30_000 },
    );
    const pane = page.getByTestId('company-gate-pricing');
    await pane.getByTestId('company-gate-price-new').click();
    const form = page.getByTestId('company-gate-price-form');
    await expect(form).toBeVisible({ timeout: 20_000 });
    const reason = form.locator('[name="amendmentReason"]');
    await expect(
      reason,
      'a change after selection did not ask for the reason of the amendment',
    ).toBeVisible();
    await form.locator('input[name="premium"]').fill('1035.000');
    // Without its reason it is not saved.
    await page.getByTestId('company-gate-price-save').click();
    await expect(pane.locator('[data-draft-kind="AMENDMENT"]')).toHaveCount(0);
    await reason.fill(`تصحيح القسط بعد مراجعة مبلغ التأمين ${stamp}`);
    await page.getByTestId('company-gate-price-save').click();
    const draft = pane.locator('[data-draft-kind="AMENDMENT"]');
    await expect(draft).toBeVisible({ timeout: 30_000 });
    // «…and a new approval»: nothing reaches the office from the person who prepared it.
    await expect(pane.getByTestId('company-gate-draft-approve')).toHaveCount(0);
    await expect(pane.locator('[data-gate-version]')).toHaveCount(2);
  });

  test('item 17 — a written refusal in the portal is a written refusal, with its reason, on the office’s application', async ({
    page,
    browser,
  }) => {
    test.setTimeout(360_000);
    await signInLive(page, 'placement');
    await openOfficeRequest(page, rfqId);
    const form = page.getByTestId(`rfq-gate-application-form-${sub.one}`);
    await expect(form).toBeVisible({ timeout: 30_000 });
    // Part 2: the policy's period is asked for with the application.
    await fillDay(form, `gate-application-from-${sub.one}`, officeDay(0));
    await fillDay(form, `gate-application-to-${sub.one}`, officeDay(364));
    await form
      .locator(`input[name="gate-application-reference-${sub.one}"]`)
      .fill(`REF-${stamp}`);
    await form.locator('button[type="submit"]').click();
    await expect(page.getByTestId(`rfq-gate-line-${sub.one}`)).toContainText(
      'لم تفتحه الشركة بعد',
      { timeout: 30_000 },
    );

    const reason = `الخطر خارج حدود إعادة التأمين المتاحة ${stamp}`;
    const context = await browser.newContext();
    const company = await context.newPage();
    try {
      await signInLive(company, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
      await openAtCompany(company, gate.one, 'application');
      const pane = company.getByTestId('company-gate-application');
      await pane
        .locator('[data-testid^="company-gate-application-open-"]')
        .click();
      await expect(
        pane.locator('[data-gate-application-opened="true"]'),
      ).toBeVisible({ timeout: 30_000 });
      await pane
        .locator('[data-testid^="company-gate-application-refuse-"]')
        .click();
      const refuse = company.getByTestId('company-gate-refuse-form');
      await expect(refuse).toBeVisible({ timeout: 20_000 });
      await refuse.locator('[name="refusalReason"]').fill(reason);
      await refuse.locator('button[type="submit"]').click();
      await expect(pane.locator('[data-response-kind="REFUSED"]')).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await context.close();
    }

    // The office reads the refusal, in writing and with its reason, on the company's line…
    await openOfficeRequest(page, rfqId);
    await expect(
      page.getByTestId(`rfq-gate-line-${sub.one}`),
      'the refusal written in the portal did not reach the office with its reason',
    ).toContainText(reason, { timeout: 30_000 });
    // …and it is an answer on the office's OWN application, beside its standing.
    await page.goto(`/opportunities/${opportunityId}`);
    await settleLive(page);
    await page.locator('[data-tab="decision"]').click();
    const followUp = page.getByTestId('placement-follow-up');
    await expect(followUp).toBeVisible({ timeout: 30_000 });
    await expect(
      followUp.locator('[data-testid^="application-responses-"]'),
      'the refusal written in the portal is not on the office’s application',
    ).toContainText('رفض', { timeout: 30_000 });
  });

  test('part 0 item 5 — a mistyped receipt date is corrected with a written reason; the earlier date and who changed it stay', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'placement');
    await page.goto(`/opportunities/${opportunityId}`);
    await settleLive(page);
    await page.locator('[data-tab="decision"]').click();
    const followUp = page.getByTestId('placement-follow-up');
    await expect(followUp).toBeVisible({ timeout: 30_000 });
    await followUp
      .locator('[data-testid^="application-correct-date-"]')
      .click();
    const panel = page.getByTestId('application-correction-panel');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const date = dateBox(panel, 'application-correction-date');
    await date.fill(day(-3));
    await date.blur();
    const reason = `أُدخل تاريخ الاستلام خطأً بيوم الإرسال ${stamp}`;
    await panel.getByTestId('application-correction-reason').fill(reason);
    await panel.getByTestId('application-correction-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    const kept = followUp.locator('[data-testid^="application-corrections-"]');
    await expect(
      kept,
      'the correction left no row beside the application',
    ).toContainText(reason, { timeout: 30_000 });
    // The date as first recorded is still said.
    await expect(
      followUp.locator('[data-testid^="application-first-recorded-"]'),
    ).toBeVisible();
  });

  test('item 3 — a receipt before the law applies (4/8/2026) is recorded, counts no period and is never deemed accepted: on the application and in the list', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    await page.goto(`/opportunities/${opportunityId}`);
    await settleLive(page);
    await page.locator('[data-tab="decision"]').click();
    const followUp = page.getByTestId('placement-follow-up');
    await expect(followUp).toBeVisible({ timeout: 30_000 });
    const panel = page.getByTestId('application-correction-panel');

    // The company's answer recorded earlier in this file is withdrawn first, with its reason:
    // «before the law» is the state of an application NOBODY has answered.
    const withdraw = followUp.locator('[data-testid^="application-withdraw-"]');
    // The refusal the company wrote in the portal (the act before last) is on this application:
    // wait for its button, or the count below is taken of a block that has not drawn yet.
    await expect(withdraw.first()).toBeVisible({ timeout: 30_000 });
    for (
      let left = await anchoredCount(withdraw, followUp);
      left > 0;
      left -= 1
    ) {
      await withdraw.first().click();
      await expect(panel).toBeVisible({ timeout: 20_000 });
      await panel
        .getByTestId('application-correction-reason')
        .fill(`سُجّل ردّ الشركة على طلب آخر خطأً ${stamp}`);
      await panel.getByTestId('application-correction-save').click();
      await expect(panel).toBeHidden({ timeout: 20_000 });
      await expect(withdraw).toHaveCount(left - 1, { timeout: 20_000 });
    }

    // The receipt date the company really had it on: three weeks BEFORE the law applies.
    await followUp
      .locator('[data-testid^="application-correct-date-"]')
      .click();
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const date = dateBox(panel, 'application-correction-date');
    await date.fill('2026-07-14');
    await date.blur();
    await panel
      .getByTestId('application-correction-reason')
      .fill(`استلمت الشركة الطلب في تموز قبل سريان القانون ${stamp}`);
    await panel.getByTestId('application-correction-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    const standing = followUp.locator('[data-application-state]').first();
    await expect(standing).toHaveAttribute(
      'data-application-state',
      'BEFORE_THE_LAW',
      { timeout: 30_000 },
    );
    await expect(standing).toContainText('قبل سريان القانون');
    await expect(standing).toContainText('لا مدّة تُحسب لهذا الطلب');
    const explain = standing.locator(
      '[data-testid^="application-before-law-"]',
    );
    await expect(explain).toContainText('2026');
    await expect(explain).toContainText('ولا يُعَدّ مقبولاً حكماً');
    // ⛔ Never deemed, and never the year a null date prints as.
    await expect(
      standing.locator('[data-testid^="application-deemed-"]'),
    ).toHaveCount(0);
    await expect(standing).not.toContainText('1970');

    // The same application in the office's list.
    await page.goto('/insurance-applications');
    await settleLive(page);
    const list = page.locator('[data-pipeline="insurance-applications"]');
    await expect(list).toBeVisible({ timeout: 30_000 });
    const row = list.locator('tr', { hasText: 'قبل سريان القانون' }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row).toContainText('لا مدّة تُحسب لهذا الطلب');
    await expect(list).not.toContainText('1970');
  });
});
