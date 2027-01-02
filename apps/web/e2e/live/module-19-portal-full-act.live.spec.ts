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
  type LiveActor,
} from '../support/live';
import { fillDay, officeDay } from '../support/module-16-live';
import { day } from '../support/claims-live';

/**
 * MODULE 19, PART 1 — THE WHOLE ACT, from the request arriving at the company to the customer's
 * choice reaching it.
 *
 * Against the REAL api on the walk database. One office, three companies:
 *
 *   ONE — on the portal; prices with TWO persons (decision 221/4);
 *   TWO — on the portal; one person prices and approves;
 *   C   — a company this office registered itself: it keeps the DOWNLOAD route (item 8).
 *
 * The screens are driven the way each side's person drives them. The product's own routes are
 * called directly only to ARRANGE what an earlier module owns (the request for quotes, the
 * recommendation the customer decides on) and to read back ids.
 *
 * ⛔ Serial: ONE act in ten steps, each named after the brief's item so the walk can point at it.
 */

const ACCEPTANCE_TEXT = 'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة';
const APOLOGY_TEXT =
  'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة';
const HELD_REASON = 'لم يوافق العميل';
const NAME_ONE = 'شركة التأمين التجريبية الأولى (وهمية)';
const NAME_TWO = 'شركة التأمين التجريبية الثانية (وهمية)';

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

async function openRfq(page: Page, rfqId: string, tab: string) {
  await page.goto(`/rfqs/${rfqId}`);
  await settleLive(page);
  const strip = page.locator(`[data-tab="${tab}"]`);
  await expect(strip, `the «${tab}» tab is not on the request`).toBeVisible({
    timeout: 30_000,
  });
  await strip.click();
  await expect(page.getByTestId(`rfq-${tab}`)).toBeVisible({ timeout: 20_000 });
}

/** The company's own id for the request, read from the company's own list. */
async function gateIdAt(
  actor: LiveActor,
  company: string,
  requestNumber: string,
): Promise<string> {
  const api = await apiAs(actor, company);
  try {
    const rows = await json<{ id: string; requestNumber: string }[]>(
      await api.get('/company-gate/requests'),
      'GET /company-gate/requests',
    );
    const mine = rows.find((row) => row.requestNumber === requestNumber);
    expect(
      mine,
      `${company} was sent ${requestNumber} and does not list it`,
    ).toBeTruthy();
    return mine!.id;
  } finally {
    await api.dispose();
  }
}

async function openAtCompany(page: Page, gateId: string, tab?: string) {
  await page.goto(`/company-gate/${gateId}`);
  await settleLive(page);
  await expect(page.getByTestId('company-gate-record')).toBeVisible({
    timeout: 30_000,
  });
  if (tab) await page.locator(`[data-tab="${tab}"]`).click();
}

/** Fills the company's price form and saves it. */
async function typePrice(
  page: Page,
  price: { number: string; premium: string; fees: string; taxes: string },
) {
  await page.getByTestId('company-gate-price-new').click();
  const form = page.getByTestId('company-gate-price-form');
  await expect(form).toBeVisible({ timeout: 20_000 });
  await form.locator('input[name="quotationNumber"]').fill(price.number);
  await form.locator('input[name="premium"]').fill(price.premium);
  await form.locator('input[name="fees"]').fill(price.fees);
  await form.locator('input[name="taxes"]').fill(price.taxes);
  const until = dateBox(form, 'company-gate-price-valid-until');
  await until.fill(day(30));
  await until.blur();
  await page.getByTestId('company-gate-price-save').click();
  await expect(
    page.getByTestId('company-gate-draft'),
    'the price was not saved — no draft card appeared',
  ).toBeVisible({ timeout: 30_000 });
}

test.describe('live — module 19 part 1: one request, three companies, from arrival to the customer’s choice', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  const stamp = Date.now().toString(36);
  const numberOne = `Q1-${stamp}`;
  const numberTwo = `Q2-${stamp}`;
  /** A distinctive total so «names no price» has something exact to look for. */
  const price = {
    one: {
      number: numberOne,
      premium: '913.250',
      fees: '21.500',
      taxes: '12.863',
    },
    two: {
      number: numberTwo,
      premium: '987.500',
      fees: '18.250',
      taxes: '14.137',
    },
  };
  let opportunityId = '';
  let rfqId = '';
  let requestNumber = '';
  let nameC = '';
  /** The office's own row ids (`RFQInsurer.id`) for the three companies. */
  let sub = { one: '', two: '', c: '' };
  let gate = { one: '', two: '' };

  test('items 8 · 10 — the office sees each company’s route before sending; two go through the portal on the same consent check, the third keeps the download', async ({
    page,
  }) => {
    test.setTimeout(360_000);

    // ── ARRANGE: a request for quotes to the two demo companies and one local company ───────
    const placement = await apiAs('placement');
    try {
      const ready = await json<{
        items: { id: string; customer: { id: string } }[];
      }>(
        await placement.get('/opportunities?readyForRfq=true&pageSize=50'),
        'GET /opportunities?readyForRfq=true',
      );
      let line = '';
      for (const candidate of ready.items) {
        // The first send is refused for want of the customer's agreement, so he may have given none yet.
        const consents = await json<unknown>(
          await placement.get(
            `/consent-records?customerId=${candidate.customer.id}&granted=true`,
          ),
          'GET /consent-records',
        );
        if (JSON.stringify(consents).includes('"insurerId":"')) continue;
        const lines = await json<{ insuranceLine: string }[]>(
          await placement.get(
            `/rfqs/available-lines?opportunityId=${candidate.id}`,
          ),
          'GET /rfqs/available-lines',
        );
        if (lines.length > 0) {
          opportunityId = candidate.id;
          line = lines[0].insuranceLine;
          break;
        }
      }
      expect(
        opportunityId,
        `none of the ${ready.items.length} opportunities ready for a request has a line without one and a customer who agreed to no company yet`,
      ).not.toBe('');

      const selectable = await json<
        { id: string; name: string; nameAr: string | null }[]
      >(
        await placement.get('/rfqs/selectable-insurers'),
        'GET /rfqs/selectable-insurers',
      );
      const named = (wanted: string) =>
        selectable.find((row) => (row.nameAr ?? row.name).trim() === wanted);
      const one = named(NAME_ONE);
      const two = named(NAME_TWO);
      expect(
        one && two,
        'the two demo insurance companies are not among this office’s companies — the demo seed writes them',
      ).toBeTruthy();
      const local = selectable.find(
        (row) => row.id !== one!.id && row.id !== two!.id,
      );
      expect(local, 'the office has no third company').toBeTruthy();
      nameC = local!.nameAr?.trim() || local!.name;

      const rfq = await json<{ id: string }>(
        await placement.post('/rfqs', {
          data: {
            opportunityId,
            insuranceLine: line,
            insurerIds: [one!.id, two!.id, local!.id],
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
      sub = { one: of(one!.id), two: of(two!.id), c: of(local!.id) };
    } finally {
      await placement.dispose();
    }

    // ── ACT ───────────────────────────────────────────────────────────────────────────────
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'insurers');
    requestNumber =
      /RFQ-\d{4}-\d{6}/.exec(
        (await page.getByTestId('rfq-request-number').textContent()) ?? '',
      )?.[0] ?? '';
    expect(requestNumber, 'the request carries no readable number').not.toBe(
      '',
    );

    // ITEM 8 — the route of each company, BEFORE anything is sent.
    const card = page.getByTestId('rfq-gate');
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card.getByTestId(`rfq-gate-route-${sub.one}`)).toHaveAttribute(
      'data-route',
      'PORTAL',
    );
    await expect(card.getByTestId(`rfq-gate-route-${sub.two}`)).toHaveAttribute(
      'data-route',
      'PORTAL',
    );
    await expect(card.getByTestId(`rfq-gate-route-${sub.c}`)).toHaveAttribute(
      'data-route',
      'DOWNLOAD',
    );
    // A company the office registered itself has no portal to be sent through.
    await expect(card.getByTestId(`rfq-gate-send-${sub.c}`)).toHaveCount(0);

    // ITEM 10 — «the same consent check»: with no agreement for ONE, the portal refuses it in
    // the sentence the download route uses, and nothing has gone.
    await card.getByTestId(`rfq-gate-send-${sub.one}`).click();
    await expect(
      card
        .getByTestId(`rfq-gate-line-${sub.one}`)
        .getByRole('alert')
        .filter({ hasText: HELD_REASON }),
      'a send through the portal with no consent was not refused in the consent sentence',
    ).toBeVisible({ timeout: 20_000 });
    await expect(card.getByTestId(`rfq-gate-state-${sub.one}`)).toHaveCount(0);

    // PART 0 ITEM 1 — …and the PACKAGE is refused on the same check, in the same sentence.
    const panel = page.getByTestId('rfq-send-readiness');
    await panel.getByTestId(`rfq-package-${sub.c}`).click();
    await expect(
      panel.getByRole('alert').filter({ hasText: HELD_REASON }).first(),
      'the package came down for a company the customer has not agreed to',
    ).toBeVisible({ timeout: 20_000 });

    // The customer agrees to each of the three, by name.
    for (const id of [sub.one, sub.two, sub.c]) {
      await panel.getByTestId(`rfq-consent-box-${id}`).check();
      await panel
        .getByTestId(`rfq-consent-channel-${id}`)
        .selectOption('IN_PERSON');
      await panel.getByTestId(`rfq-consent-record-${id}`).click();
      await expect(panel.getByTestId(`rfq-consent-granted-${id}`)).toBeVisible({
        timeout: 20_000,
      });
    }

    // Two through the portal…
    for (const id of [sub.one, sub.two]) {
      await card.getByTestId(`rfq-gate-send-${id}`).click();
      await expect(
        card.getByTestId(`rfq-gate-state-${id}`),
        'the request did not arrive at the company',
      ).toHaveAttribute('data-state', 'NEW', { timeout: 30_000 });
    }
    // …and the third by the route it always had: the file, then the employee's own mark.
    const download = page.waitForEvent('download', { timeout: 30_000 });
    await panel.getByTestId(`rfq-package-${sub.c}`).click();
    // A locked file since the closing stage (ط٢٠٢); what opens it is shown once, over the page.
    expect((await download).suggestedFilename()).toMatch(/\.zip$/);
    await page.getByTestId('package-password-close').click();
    await page.getByTestId(`rfq-mark-sent-${sub.c}`).click();
    await expect(page.getByTestId(`rfq-mark-sent-${sub.c}`)).toBeHidden({
      timeout: 20_000,
    });

    gate = {
      one: await gateIdAt('underwriter', LIVE_COMPANY_ONE, requestNumber),
      two: await gateIdAt('underwriter', LIVE_COMPANY_TWO, requestNumber),
    };
  });

  test('part 0 item 2 · item 10 — the register an inspection reads has three rows for this request, each naming the BOXES that left and its channel', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await page.goto('/data-transfers');
    await settleLive(page);
    const list = page.locator('[data-pipeline="data-transfers"]');
    await expect(list).toBeVisible({ timeout: 30_000 });
    const mine = list.locator('tr', { hasText: requestNumber });
    await expect(mine).toHaveCount(3, { timeout: 20_000 });
    await expect(mine.filter({ hasText: NAME_ONE })).toHaveCount(1);
    await expect(mine.filter({ hasText: NAME_TWO })).toHaveCount(1);
    await expect(mine.filter({ hasText: nameC })).toHaveCount(1);
    // The labels of the boxes, never their values.
    await expect(mine.filter({ hasText: NAME_ONE })).toContainText(
      'الخانات المرسَلة',
    );
  });

  test('items 6 · 10 · 11 · 12 — company ONE sees the request and nothing of the others, reviews it, and asks for a missing box', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });

    // ITEM 10 — it arrived, and the company's own list says so, in Arabic.
    await page.goto('/company-gate');
    await settleLive(page);
    const list = page.locator('[data-pipeline="company-gate-requests"]');
    await expect(list).toBeVisible({ timeout: 30_000 });
    const row = list.locator('tr', { hasText: requestNumber });
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(row.locator('[data-gate-state]')).toHaveText('جديد');

    await openAtCompany(page, gate.one);
    // ITEM 6 — neither the other portal company nor the downloaded one exists on this screen.
    const main = page.locator('main');
    await expect(main).toContainText(requestNumber);
    await expect(main).not.toContainText(NAME_TWO);
    await expect(main).not.toContainText(nameC);

    // ITEM 11 — each move is the person's own act.
    await page.getByTestId('company-gate-move-UNDER_REVIEW').click();
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'قيد المراجعة',
      { timeout: 20_000 },
    );

    // ITEM 12 — «information required» names what is missing and goes back to the office.
    await page.locator('[data-tab="questions"]').click();
    await page.getByTestId('company-gate-ask').click();
    const add = page.getByTestId('company-gate-ask-add');
    await expect(add).toBeVisible({ timeout: 20_000 });
    await add.locator('input[name="itemLabel"]').fill(`سنة البناء ${stamp}`);
    await add.locator('button[type="submit"]').click();
    await expect(page.getByTestId('company-gate-ask-list')).toContainText(
      `سنة البناء ${stamp}`,
    );
    await page.getByTestId('company-gate-ask-send').click();
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'معلومات مطلوبة',
      { timeout: 20_000 },
    );
  });

  test('items 10 · 12 — the employee who sent it is told, answers on the same request, and the answer returns to it', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');

    // Decision 212/أ — the sender's own list of what came back.
    await page.goto('/rfq-gate-replies');
    await settleLive(page);
    const replies = page.locator('[data-pipeline="gate-replies"]');
    await expect(replies).toBeVisible({ timeout: 30_000 });
    await expect(
      replies.locator('tr', { hasText: requestNumber }),
    ).toContainText('معلومات مطلوبة', { timeout: 20_000 });

    await openRfq(page, rfqId, 'insurers');
    const line = page.getByTestId(`rfq-gate-line-${sub.one}`);
    await expect(line).toContainText(`سنة البناء ${stamp}`, {
      timeout: 30_000,
    });
    const form = line.locator('[data-testid^="rfq-gate-answer-form-"]');
    await form
      .locator('input[name^="gate-answer-"]:not([name^="gate-answer-note-"])')
      .first()
      .fill('2011');
    await form.locator('button[type="submit"]').click();
    await expect(
      page.getByTestId(`rfq-gate-state-${sub.one}`),
      'the answer did not return the request to the company',
    ).not.toHaveAttribute('data-state', 'INFORMATION_REQUIRED', {
      timeout: 30_000,
    });
  });

  test('items 13 · 14 — company ONE prepares a price; the office sees nothing of it, and the person who prepared it cannot approve it', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
    await openAtCompany(page, gate.one, 'questions');
    // The answer came back to the SAME request.
    await expect(
      page.locator('[data-gate-question-answered="true"]'),
    ).toContainText('2011', { timeout: 20_000 });

    await page.getByTestId('company-gate-move-UNDERWRITING').click();
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'قيد الاكتتاب',
      { timeout: 20_000 },
    );
    await page.locator('[data-tab="pricing"]').click();
    await typePrice(page, price.one);
    await page.getByTestId('company-gate-draft-submit').click();
    const pane = page.getByTestId('company-gate-pricing');
    await expect(
      pane.locator('[data-draft-status="AWAITING_APPROVAL"]'),
    ).toBeVisible({ timeout: 30_000 });
    // Decision 221/4 — this company chose two persons, and says so to the one who prepared it.
    await expect(pane.locator('[data-draft-segregated]')).toBeVisible();
    await expect(pane.getByTestId('company-gate-draft-approve')).toHaveCount(0);

    // ⛔ «The office sees nothing until the price is approved» — asked of the api, as the office.
    const placement = await apiAs('placement');
    try {
      const seen = await placement.get(`/rfq-gate/rfq-insurers/${sub.one}`);
      const body = await seen.text();
      expect(
        seen.ok(),
        `GET /rfq-gate/rfq-insurers/:id answered ${seen.status()}`,
      ).toBe(true);
      expect(
        body.includes(numberOne) || body.includes(price.one.premium),
        'the office was sent a price nobody at the company has approved',
      ).toBe(false);
    } finally {
      await placement.dispose();
    }
  });

  test('item 14 — a SECOND person approves, and the price reaches the office as the company’s quotation', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await openAtCompany(page, gate.one, 'pricing');
    const pane = page.getByTestId('company-gate-pricing');
    await pane.getByTestId('company-gate-draft-approve').click();
    await expect(pane.getByTestId('company-gate-versions')).toContainText(
      numberOne,
      { timeout: 30_000 },
    );
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'أُرسل العرض',
    );
  });

  test('item 14 — company TWO chose one person: the same person prepares and approves', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_TWO });
    await openAtCompany(page, gate.two);
    // ITEM 6 again, from the other side: company ONE and its price do not exist here.
    const main = page.locator('main');
    await expect(main).not.toContainText(NAME_ONE);
    await page.locator('[data-tab="pricing"]').click();
    await typePrice(page, price.two);
    await page.getByTestId('company-gate-draft-submit').click();
    const pane = page.getByTestId('company-gate-pricing');
    await expect(
      pane.locator('[data-draft-status="AWAITING_APPROVAL"]'),
    ).toBeVisible({ timeout: 30_000 });
    await expect(pane.locator('[data-draft-segregated]')).toHaveCount(0);
    await pane.getByTestId('company-gate-draft-approve').click();
    await expect(pane.getByTestId('company-gate-versions')).toContainText(
      numberTwo,
      { timeout: 30_000 },
    );
    await expect(main).not.toContainText(numberOne);
  });

  test('item 13 — both prices are ordinary quotations in the office, marked as the company’s, not editable, and in the comparison with no retyping', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'quotations');
    const pane = page.getByTestId('rfq-quotations');
    const marks = pane.locator('[data-testid^="quote-from-portal-"]');
    await expect(marks).toHaveCount(2, { timeout: 30_000 });
    // The company's own figures, as it stated them.
    await expect(pane).toContainText(price.one.fees);
    await expect(pane).toContainText(price.two.taxes);
    // ⛔ No «revise» on a quotation the company sent: both chains are the portal's.
    await expect(
      pane.getByRole('button', { name: 'مراجعة (إصدار جديد)' }),
    ).toHaveCount(0);

    await page.locator('[data-tab="comparison"]').click();
    const comparison = page.getByTestId('rfq-comparison');
    await expect(comparison).toBeVisible({ timeout: 20_000 });
    await comparison.getByRole('button', { name: 'بناء المقارنة' }).click();
    const download = comparison.getByRole('button', {
      name: 'تنزيل المقارنة (PDF)',
    });
    await expect(download).toBeVisible({ timeout: 30_000 });
    await expect(comparison).toContainText(NAME_ONE);
    await expect(comparison).toContainText(NAME_TWO);
    const file = page.waitForEvent('download', { timeout: 30_000 });
    await download.click();
    expect((await file).suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('item 16 — after the CUSTOMER agrees, the chosen company receives the acceptance text and the other the apology, and «not selected» names no winner and no price', async ({
    page,
  }) => {
    test.setTimeout(360_000);
    // ARRANGE — the recommendation the customer decides on is another module's own step.
    const placement = await apiAs('placement');
    try {
      const chains = await json<
        { insurerId: string; current: { id: string; premium: string } }[]
      >(await placement.get(`/quotations?rfqId=${rfqId}`), 'GET /quotations');
      expect(
        chains,
        'the two portal prices did not land as quotations',
      ).toHaveLength(2);
      const chosen = chains.find((c) =>
        c.current.premium.startsWith('913.25'),
      )!;
      expect(
        chosen,
        'company ONE’s quotation is not among the office’s',
      ).toBeTruthy();
      const drafted = await json<{ id: string; approvalRequired?: boolean }>(
        await placement.post('/recommendations', {
          data: {
            opportunityId,
            recommendedQuotationId: chosen.current.id,
            rationale: 'أقلّ قسط بين العرضين المستلمين عبر البوابة لهذا الطلب.',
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

    await signInLive(page, 'placement');
    // ⛔ «After the customer agrees, and not when the employee picks»: the recommendation is
    // sent and neither company has been told anything.
    await openRfq(page, rfqId, 'insurers');
    await expect(page.getByTestId(`rfq-gate-state-${sub.one}`)).toHaveAttribute(
      'data-state',
      'QUOTATION_SENT',
      { timeout: 30_000 },
    );
    await expect(page.getByTestId(`rfq-gate-letter-${sub.one}`)).toHaveCount(0);

    await page.goto(`/opportunities/${opportunityId}`);
    await settleLive(page);
    await page.locator('[data-tab="decision"]').click();
    const decision = page.getByTestId('opportunity-pane-decision');
    await expect(decision).toBeVisible({ timeout: 30_000 });
    await decision.locator('#cd-decision').selectOption('ACCEPT');
    await decision.locator('#cd-evidence-ref').fill(`بوابة-${stamp}`);
    await decision.getByRole('button', { name: 'تسجيل قرار العميل' }).click();
    await expect(
      page.getByTestId('follow-up-application'),
      'the customer’s acceptance was not recorded',
    ).toBeVisible({ timeout: 30_000 });

    // Both letters, byte for byte as decision 212 wrote them, each on its own company's line.
    await openRfq(page, rfqId, 'insurers');
    await expect(page.getByTestId(`rfq-gate-letter-${sub.one}`)).toContainText(
      ACCEPTANCE_TEXT,
      { timeout: 30_000 },
    );
    await expect(page.getByTestId(`rfq-gate-letter-${sub.two}`)).toContainText(
      APOLOGY_TEXT,
    );
    await expect(page.getByTestId(`rfq-gate-state-${sub.one}`)).toHaveAttribute(
      'data-state',
      'SELECTED',
    );
    await expect(page.getByTestId(`rfq-gate-state-${sub.two}`)).toHaveAttribute(
      'data-state',
      'NOT_SELECTED',
    );
  });

  test('item 16 — at the company that was not chosen: the apology, its own price, and nothing about who won or for how much', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_TWO });
    await openAtCompany(page, gate.two, 'history');
    const main = page.locator('main');
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'لم يُختَر العرض',
    );
    await expect(main).toContainText(APOLOGY_TEXT, { timeout: 20_000 });
    for (const tab of [
      'request',
      'questions',
      'pricing',
      'application',
      'history',
    ]) {
      await page.locator(`[data-tab="${tab}"]`).click();
      await expect(main, `the «${tab}» tab names the winner`).not.toContainText(
        NAME_ONE,
      );
      await expect(
        main,
        `the «${tab}» tab shows the winner’s price`,
      ).not.toContainText(price.one.premium);
      await expect(main).not.toContainText(numberOne);
    }
  });

  test('item 17 — the formal application reaches the chosen company through the portal, and OPENING it there is the date of receipt', async ({
    page,
    browser,
  }) => {
    test.setTimeout(360_000);
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'insurers');
    const form = page.getByTestId(`rfq-gate-application-form-${sub.one}`);
    await expect(form).toBeVisible({ timeout: 30_000 });
    // The company that was not chosen is offered no application.
    await expect(
      page.getByTestId(`rfq-gate-application-form-${sub.two}`),
    ).toHaveCount(0);
    // Part 2: the policy's period is asked for with the application.
    await fillDay(form, `gate-application-from-${sub.one}`, officeDay(0));
    await fillDay(form, `gate-application-to-${sub.one}`, officeDay(364));
    await form
      .locator(`input[name="gate-application-reference-${sub.one}"]`)
      .fill(`APP-${stamp}`);
    await form.locator('button[type="submit"]').click();
    const sent = page
      .getByTestId(`rfq-gate-line-${sub.one}`)
      .locator('[data-testid^="rfq-gate-application-"]:not(form)')
      .first();
    await expect(sent).toBeVisible({ timeout: 30_000 });
    // Sent, and not yet received: the fourteen working days have not begun.
    await expect(sent).toContainText('لم تفتحه الشركة بعد');

    // The company opens it — in its own session.
    const context = await browser.newContext();
    const company = await context.newPage();
    try {
      await signInLive(company, 'underwriter', { orgSlug: LIVE_COMPANY_ONE });
      await openAtCompany(company, gate.one, 'application');
      const pane = company.getByTestId('company-gate-application');
      await expect(
        pane.locator('[data-gate-application-opened="false"]'),
      ).toBeVisible({ timeout: 20_000 });
      await pane
        .locator('[data-testid^="company-gate-application-open-"]')
        .click();
      await expect(
        pane.locator('[data-gate-application-opened="true"]'),
        'opening the application at the company recorded no receipt',
      ).toBeVisible({ timeout: 30_000 });
      // «A written refusal in the portal is a written refusal» — the answer is offered here.
      await expect(
        pane.locator('[data-testid^="company-gate-application-refuse-"]'),
      ).toBeVisible();
      await pane
        .locator('[data-testid^="company-gate-application-accept-"]')
        .click();
      await expect(pane.locator('[data-response-kind="ACCEPTED"]')).toBeVisible(
        {
          timeout: 30_000,
        },
      );
    } finally {
      await context.close();
    }

    // …and the office's own register of applications carries it, counted from that receipt.
    await page.goto('/insurance-applications');
    await settleLive(page);
    const list = page.locator('[data-pipeline="insurance-applications"]');
    await expect(list).toBeVisible({ timeout: 30_000 });
    const mine = list.locator('tr', { hasText: requestNumber });
    await expect(mine).toHaveCount(1, { timeout: 20_000 });
    await expect(mine).toContainText(NAME_ONE);
    // The company's own answer, given in the portal, is the application's standing here.
    await expect(mine).toContainText('قبلت الشركة');
  });

  test('item 18 — the company’s figures count its own rows only', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await page.goto('/company-gate');
    await settleLive(page);
    await page
      .locator('[data-company-gate-tabs]')
      .getByText('المؤشرات')
      .click();
    const figures = page.getByTestId('company-gate-figures');
    await expect(figures).toBeVisible({ timeout: 30_000 });

    // What the screen shows is what the company's own route answers…
    const api = await apiAs('approver', LIVE_COMPANY_ONE);
    try {
      const mine = await json<{
        received: number;
        responseRatePercent: number | null;
        informationRequestRatePercent: number | null;
      }>(await api.get('/company-gate/figures'), 'GET /company-gate/figures');
      const rows = await json<unknown[]>(
        await api.get('/company-gate/requests'),
        'GET /company-gate/requests',
      );
      // …and «received» is exactly the number of requests THIS company was sent.
      expect(mine.received).toBe(rows.length);
      expect(mine.responseRatePercent).not.toBeNull();
      expect(mine.informationRequestRatePercent).not.toBeNull();
      await expect(figures.locator('[data-figure="received"]')).toContainText(
        String(mine.received),
      );
    } finally {
      await api.dispose();
    }
    for (const name of [
      'response-time',
      'response-rate',
      'information-rate',
      'decline-rate',
    ]) {
      await expect(figures.locator(`[data-figure="${name}"]`)).toBeVisible();
    }
  });
});
