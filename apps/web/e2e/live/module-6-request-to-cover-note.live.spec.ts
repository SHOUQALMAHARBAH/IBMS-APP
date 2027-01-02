import { giveMandateReason } from '../support/mandate-reason';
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
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  type LiveActor,
} from '../support/live';
import { anchoredCount } from '../support/anchored';
import { openDropdown } from '../support/pick';
import { day } from '../support/claims-live';

/**
 * MODULE 6 — THE WHOLE ACT, from the request for quotes to the cover note.
 *
 * Against the REAL api on the walk database. The screens are driven the way an employee drives
 * them; the product's own routes are called directly only to ARRANGE what an earlier module owns
 * (each company's agreement, the recommendation the customer decides on) and to read back ids.
 *
 * One request, three companies:
 *   • three response times, one per company, each from that company's own agreement
 *     (decision 211) — and a suspended agreement that WARNS and blocks nothing (decision 217);
 *   • the customer's consent is taken per company, BY NAME, from one unticked box each
 *     (decision 218/2); the company without it is HELD and the other two go (218/3);
 *   • every send is one row in the register an inspection reads — two rows, not three;
 *   • the company's form is filled inside the request and the package comes down as a file;
 *   • quotations carry sums insured, perils and extensions from lists (decision 175), and a
 *     validity that has ENDED warns, takes the company's confirmation, and never blocks (218/4);
 *   • the comparison is its own document;
 *   • the customer's choice, then the formal application counted from the company's RECEIPT —
 *     fourteen working days, «مقبول حكماً», issuing nothing (218/7);
 *   • the two letters carry decision 212's sentences, only after the customer agreed;
 *   • the cover note belongs to the accepted quotation, by hour and minute, before any policy.
 *
 * ⛔ Serial, and the later steps read ids the earlier ones wrote: this is ONE act in nine steps,
 * not nine tests. Each step is named after the brief's item so the walk can point at it.
 */

const ACCEPTANCE_TEXT = 'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة';
const APOLOGY_TEXT =
  'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة';
const ARTICLE = 'قانون عقود التأمين رقم (11) لسنة 2026، المادة 4/ب';
const HELD_REASON = 'لم يوافق العميل';

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1',
);

interface ReadinessLine {
  submissionId: string;
  insurerId: string;
  followUpThresholdDays: number;
  thresholdSource: 'INSURER_AGREEMENT' | 'RFQ';
  agreementSuspended: boolean;
  consent: { id: string } | null;
  formSource: string;
}

/** `YYYY-MM-DDTHH:mm`, the value a date-and-time box takes. */
const minute = (offsetHours: number): string =>
  new Date(Date.now() + offsetHours * 3_600_000).toISOString().slice(0, 16);

async function apiAs(actor: LiveActor): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken(actor)}`,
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

/** The product's own date box, by the test id its `DateField` was given. */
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

async function openDecisionPane(page: Page, opportunityId: string) {
  await page.goto(`/opportunities/${opportunityId}`);
  await settleLive(page);
  const tab = page.locator('[data-tab="decision"]');
  await expect(tab).toBeVisible({ timeout: 30_000 });
  await tab.click();
  await expect(page.getByTestId('opportunity-pane-decision')).toBeVisible({
    timeout: 20_000,
  });
}

test.describe('live — module 6: one request for quotes, from three companies to the cover note', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  const stamp = Date.now().toString(36);
  const suspendReason = `بانتظار تجديد الاتفاقية ${stamp}`;
  /** A · B · C — B's agreement is suspended; C is the company the customer has not agreed to. */
  const company: { id: string; name: string; days: number }[] = [];
  let opportunityId = '';
  let rfqId = '';
  let requestNumber = '';
  let sub: { a: string; b: string; c: string } = { a: '', b: '', c: '' };
  let quote: { a: string; b: string } = { a: '', b: '' };

  const readiness = async (
    api: APIRequestContext,
  ): Promise<Map<string, ReadinessLine>> => {
    const view = await json<{ lines: ReadinessLine[] }>(
      await api.get(`/rfqs/${rfqId}/send-readiness`),
      'GET /rfqs/:id/send-readiness',
    );
    return new Map(view.lines.map((l) => [l.insurerId, l]));
  };

  test('items 4 · 7 · 11 — three companies with three response times, a readable request number, and a suspended agreement that only warns', async ({
    page,
  }) => {
    test.setTimeout(300_000);

    // ── ARRANGE: an opportunity ready for a request, and three companies ──────────────────
    const placement = await apiAs('placement');
    const manager = await apiAs('manager');
    const consentReader = await apiAs('dpo');
    try {
      const ready = await json<{ items: { id: string; customerId: string }[] }>(
        await placement.get('/opportunities?readyForRfq=true&pageSize=50'),
        'GET /opportunities?readyForRfq=true',
      );
      let line = '';
      for (const candidate of ready.items) {
        // The act starts from a customer who has agreed to no company yet; another act may have
        // taken the consent of any of these.
        const consents = await json<{ insurerId: string | null }[]>(
          await consentReader.get(
            `/consent-records?customerId=${candidate.customerId}`,
          ),
          'GET /consent-records',
        );
        if (consents.some((c) => c.insurerId !== null)) continue;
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
        `none of the ${ready.items.length} opportunities ready for a request has a line without one — the demo seed leaves at least one`,
      ).not.toBe('');

      const selectable = await json<
        { id: string; name: string; nameAr: string | null }[]
      >(
        await placement.get('/rfqs/selectable-insurers'),
        'GET /rfqs/selectable-insurers',
      );
      expect(
        selectable.length,
        `the office has ${selectable.length} companies to choose from; this act needs 3`,
      ).toBeGreaterThanOrEqual(3);
      // The LAST three: the first four files are other acts' fixtures (module 5's agreement
      // acts record their own terms on them).
      const days = [4, 12, 7];
      for (const [i, row] of selectable.slice(-3).entries()) {
        company.push({
          id: row.id,
          name: row.nameAr?.trim() || row.name,
          days: days[i],
        });
        // Each company's own response time, on its own agreement (decision 211).
        await json(
          await manager.post(`/insurers/${row.id}/agreement`, {
            data: { quoteResponseDays: days[i] },
          }),
          'POST /insurers/:id/agreement',
        );
      }
      // Decision 217: B's agreement is suspended. Lifted again in the last step.
      // A run that stopped half way left it suspended: that one is lifted first (and a refusal
      // because there is nothing to lift is not looked at).
      await manager.post(
        `/insurers/${company[1].id}/agreement/lift-suspension`,
        {
          data: { reason: `رفع تعليق من مشية سابقة ${stamp}` },
        },
      );
      await json(
        await manager.post(`/insurers/${company[1].id}/agreement/suspend`, {
          data: { reason: suspendReason },
        }),
        'POST /insurers/:id/agreement/suspend',
      );

      // ── ACT: the employee creates the request on the screen ─────────────────────────────
      await signInLive(page, 'placement');
      await page.goto(`/rfqs/new?opportunityId=${opportunityId}`);
      await settleLive(page);
      const lineSelect = page.locator('#insuranceLine');
      await expect(lineSelect).toBeVisible({ timeout: 30_000 });
      await lineSelect.selectOption(line);

      const tick = (name: string) =>
        page
          .locator('label')
          .filter({ has: page.locator('bdi', { hasText: name }) })
          .locator('input[type="checkbox"]')
          .first();
      await tick(company[0].name).check();
      await tick(company[1].name).check();
      // ITEM 7 — with TWO companies the art. 15/د question is on the screen: fewer than three
      // is DECLARED here, never blocked (the exemptions are art. 15/د; «أقل من ثلاث شركات خلال
      // العام» is art. 15/م and is not what this window asks).
      const question = page.locator('[data-article-15-d="question"]');
      await expect(
        question,
        'two companies chosen and the art. 15/د question did not appear',
      ).toBeVisible({ timeout: 20_000 });
      await expect(question).toContainText('لأقل من ثلاث شركات تأمين');
      // …and with the THIRD it has nothing left to ask.
      await tick(company[2].name).check();
      await expect(question).toBeHidden({ timeout: 20_000 });

      await giveMandateReason(page);
      await page.getByRole('button', { name: 'إنشاء طلب عرض الأسعار' }).click();
      await page.waitForURL(/\/rfqs\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      rfqId = page.url().split('/').pop()!;
      await settleLive(page);

      // ITEM 11 — a unique, readable request number, on the request itself.
      const number = page.getByTestId('rfq-request-number');
      await expect(number).toBeVisible({ timeout: 20_000 });
      requestNumber =
        /RFQ-\d{4}-\d{6}/.exec((await number.textContent()) ?? '')?.[0] ?? '';
      expect(
        requestNumber,
        'the request carries no number of the readable shape',
      ).not.toBe('');

      // ITEM 4 — each company's own figure, on its own line, from its own agreement.
      const lines = await readiness(placement);
      sub = {
        a: lines.get(company[0].id)!.submissionId,
        b: lines.get(company[1].id)!.submissionId,
        c: lines.get(company[2].id)!.submissionId,
      };
      const panel = page.getByTestId('rfq-send-readiness');
      await expect(panel).toBeVisible({ timeout: 20_000 });
      for (const [i, id] of [sub.a, sub.b, sub.c].entries()) {
        const shown = panel.getByTestId(`rfq-threshold-${id}`);
        await expect(shown).toContainText(String(company[i].days));
        await expect(shown).toContainText('اتفاقية');
        expect(lines.get(company[i].id)!.thresholdSource).toBe(
          'INSURER_AGREEMENT',
        );
      }
      // Decision 217 — B's suspension is said here, with its reason, and nothing is disabled.
      const warning = panel.getByTestId(`rfq-suspended-${sub.b}`);
      await expect(warning).toBeVisible();
      await expect(warning).toContainText(suspendReason);
      await expect(page.getByTestId(`rfq-mark-sent-${sub.b}`)).toBeEnabled();
    } finally {
      await placement.dispose();
      await consentReader.dispose();
      await manager.dispose();
    }
  });

  test('items 5 · 6 — the company’s form is filled inside the request, and the package comes down as a file', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'insurers');
    const panel = page.getByTestId('rfq-send-readiness');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    await panel.getByTestId(`rfq-form-open-${sub.a}`).click();
    const form = page.getByTestId('rfq-form-panel');
    await expect(form).toBeVisible({ timeout: 20_000 });
    // ⚠️ BEFORE THE SEND, which is why this step comes second: once a company has been sent
    // to, its answers are what it received and the panel opens read-only.
    // These demo companies have no form of their own, so each gets the OFFICE's form — and the
    // line says which of the three sources it is. (A company WITH a form shows the version the
    // request began on; that pin is api e2e `module-6.e2e-spec.ts`.)
    await expect(panel.getByTestId(`rfq-form-source-${sub.a}`)).toBeVisible();
    // Filled from what the system already knows: at least one box arrives with a value…
    const boxes = form.locator('[data-testid^="rfq-form-field-"]');
    await expect(boxes.first()).toBeVisible({ timeout: 20_000 });
    const total = await anchoredCount(boxes, boxes.first());
    let prefilled = 0;
    let completed = false;
    for (let i = 0; i < total; i += 1) {
      const box = boxes.nth(i);
      const tag = await box.evaluate((el) => el.tagName);
      if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') continue;
      const value = await box.inputValue();
      if (value !== '') prefilled += 1;
      // …and the employee completes the rest: the first empty text box takes an answer.
      else if (
        !completed &&
        tag === 'INPUT' &&
        (await box.getAttribute('type')) !== 'number' &&
        (await box.getAttribute('data-date-order')) === null
      ) {
        await box.fill(`إجابة المشية ${stamp}`);
        completed = true;
      }
    }
    expect(
      prefilled,
      'no field of the form arrived filled from the system',
    ).toBeGreaterThan(0);
    expect(
      completed,
      'the form had no empty text box for the employee to complete',
    ).toBe(true);
    await form.getByTestId('rfq-form-save').click();
    await expect(form.getByTestId('rfq-form-saved')).toBeVisible({
      timeout: 20_000,
    });
    await form.getByRole('button', { name: 'إغلاق' }).first().click();
    await expect(form).toBeHidden({ timeout: 20_000 });

    // ITEM 6 — until the office's mailbox is connected, the package is a file the employee
    // downloads and sends himself.
    // 🔴 MODULE 19 PART 0 ITEM 1 — BUT NOT BEFORE THE CUSTOMER AGREES. The package IS the
    // customer's data leaving, so its download is held on the send's own consent check, in the
    // send's own sentence; viewing and filling the form above stayed open. The file comes down in
    // the next step, once the customer has agreed to this company.
    await panel.getByTestId(`rfq-package-${sub.a}`).click();
    await expect(
      panel.getByRole('alert').filter({ hasText: HELD_REASON }).first(),
      'the package came down for a company the customer has not agreed to',
    ).toBeVisible({ timeout: 20_000 });
  });

  test('items 1 · 2 — consent per company from an unticked box; the company without it is held and the other two go', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    expect(rfqId, 'the request was not created by the first step').not.toBe('');
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'insurers');
    const panel = page.getByTestId('rfq-send-readiness');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    // The customer has agreed to none of the three yet — the state the act starts from.
    for (const id of [sub.a, sub.b, sub.c]) {
      await expect(
        panel.getByTestId(`rfq-readiness-${id}`),
        'this customer already holds a consent for one of the three companies; the act needs three without',
      ).toHaveAttribute('data-consent', 'missing');
    }

    // ⛔ THE API HOLDS IT, not the screen: pressing «send» on A with no consent is refused, the
    // sentence says why, and the company is still waiting to be sent.
    await page.getByTestId(`rfq-mark-sent-${sub.a}`).click();
    const held = panel.getByTestId(`rfq-held-${sub.a}`);
    await expect(held).toBeVisible({ timeout: 20_000 });
    await expect(held).toContainText(HELD_REASON);
    await expect(page.getByTestId(`rfq-mark-sent-${sub.a}`)).toBeVisible();

    // One box per company, UNTICKED, with the channel and the text's version beside it.
    for (const [id, channel] of [
      [sub.a, 'IN_PERSON'],
      [sub.b, 'SIGNED_FORM'],
    ] as const) {
      const box = panel.getByTestId(`rfq-consent-box-${id}`);
      await expect(box).not.toBeChecked();
      await expect(
        panel.getByTestId(`rfq-consent-version-${id}`),
      ).toBeVisible();
      // Not recordable until the box is ticked AND a channel is chosen.
      await expect(
        panel.getByTestId(`rfq-consent-record-${id}`),
      ).toBeDisabled();
      await box.check();
      await panel
        .getByTestId(`rfq-consent-channel-${id}`)
        .selectOption(channel);
      await panel.getByTestId(`rfq-consent-record-${id}`).click();
      await expect(panel.getByTestId(`rfq-consent-granted-${id}`)).toBeVisible({
        timeout: 20_000,
      });
    }
    // ITEM 6 — with the customer's agreement recorded, the package comes down as a file.
    const download = page.waitForEvent('download', { timeout: 30_000 });
    await panel.getByTestId(`rfq-package-${sub.a}`).click();
    // A locked file since the closing stage (ط٢٠٢); what opens it is shown once, over the page.
    expect((await download).suggestedFilename()).toMatch(/\.zip$/);
    await page.getByTestId('package-password-close').click();

    // Agreement for A and B covers neither of them for C.
    await expect(panel.getByTestId(`rfq-readiness-${sub.c}`)).toHaveAttribute(
      'data-consent',
      'missing',
    );

    // A and B go — B under its suspension warning, which blocks nothing.
    for (const id of [sub.a, sub.b]) {
      await page.getByTestId(`rfq-mark-sent-${id}`).click();
      await expect(
        page.getByTestId(`rfq-mark-sent-${id}`),
        'the company was not sent — its send button is still there',
      ).toBeHidden({ timeout: 20_000 });
    }
    // C is held, alone, and stays ready to send.
    await page.getByTestId(`rfq-mark-sent-${sub.c}`).click();
    const heldC = panel.getByTestId(`rfq-held-${sub.c}`);
    await expect(heldC).toBeVisible({ timeout: 20_000 });
    await expect(heldC).toContainText(HELD_REASON);
    await expect(page.getByTestId(`rfq-mark-sent-${sub.c}`)).toBeVisible();
  });

  test('item 3 — the register an inspection reads has ONE row per send: two for this request, none for the held company', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await page.goto('/data-transfers');
    await settleLive(page);
    const list = page.locator('[data-pipeline="data-transfers"]');
    await expect(list).toBeVisible({ timeout: 30_000 });
    const mine = list.locator('tr', { hasText: requestNumber });
    await expect(mine).toHaveCount(2, { timeout: 20_000 });
    await expect(mine.filter({ hasText: company[0].name })).toHaveCount(1);
    await expect(mine.filter({ hasText: company[1].name })).toHaveCount(1);
    // Anchored to the two rows counted above: the held company has no row.
    await expect(mine.filter({ hasText: company[2].name })).toHaveCount(0);
    // Each row says under WHICH consent it went — the channel and the version are in the cell.
    await expect(mine.filter({ hasText: company[0].name })).toContainText(
      'حضورياً',
    );
  });

  test('items 8 · 9 — quotations carry picked sums, perils and extensions; one arrives with a validity that has already ended and is recorded all the same', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'quotations');
    const pane = page.getByTestId('rfq-quotations');

    const capture = async (
      insurerId: string,
      premium: string,
      validUntil: string | null,
    ) => {
      await pane.locator('#quote-insurer').selectOption(insurerId);
      await pane.locator('#quote-premium').fill(premium);
      const coverage = pane.getByTestId('quote-coverage');
      await expect(coverage).toBeVisible({ timeout: 20_000 });
      const sums = coverage.locator('[data-testid^="quote-sum-"]');
      await expect(sums.first()).toBeVisible({ timeout: 20_000 });
      await sums.first().fill('25000.000');
      const perilsBox = coverage.locator('[data-testid="quote-perils"]');
      const perils = (await openDropdown(perilsBox)).locator(
        '[data-pick-option]',
      );
      await perils.nth(0).click();
      await perils.nth(1).click();
      await page.keyboard.press('Escape');
      const extensions = coverage.locator('[data-testid="quote-extensions"]');
      await (
        await openDropdown(extensions)
      )
        .locator('[data-pick-option]')
        .first()
        .click();
      await page.keyboard.press('Escape');
      const until = dateBox(coverage, 'quote-valid-until');
      await until.fill(validUntil ?? '');
      await until.blur();
      await giveMandateReason(page, pane);
      await pane.getByRole('button', { name: 'تسجيل العرض' }).click();
    };

    // A: the company's own date, two days ago. ⛔ Recorded, not refused: «تنبيه… ولا منع».
    await capture(company[0].id, '900.000', day(-2));
    await expect(
      pane.getByTestId('quote-coverage-summary').first(),
    ).toBeVisible({
      timeout: 30_000,
    });
    // B: the company gave no date.
    await capture(company[1].id, '950.000', null);
    await expect(pane.getByTestId('quote-coverage-summary')).toHaveCount(2, {
      timeout: 30_000,
    });

    const placement = await apiAs('placement');
    try {
      const chains = await json<
        {
          insurerId: string;
          current: {
            id: string;
            namedPerils: string[];
            extensions: string[];
            sumsInsured: unknown[];
          };
        }[]
      >(await placement.get(`/quotations?rfqId=${rfqId}`), 'GET /quotations');
      const of = (id: string) =>
        chains.find((c) => c.insurerId === id)!.current;
      quote = { a: of(company[0].id).id, b: of(company[1].id).id };
      for (const current of [of(company[0].id), of(company[1].id)]) {
        expect(current.namedPerils).toHaveLength(2);
        expect(current.extensions).toHaveLength(1);
        expect(current.sumsInsured).toHaveLength(1);
      }
    } finally {
      await placement.dispose();
    }
  });

  test('item 10 — the comparison is a document of its own, built over both quotations', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'placement');
    await openRfq(page, rfqId, 'comparison');
    const pane = page.getByTestId('rfq-comparison');
    await pane.getByRole('button', { name: 'بناء المقارنة' }).click();
    const download = pane.getByRole('button', { name: 'تنزيل المقارنة (PDF)' });
    await expect(download).toBeVisible({ timeout: 30_000 });
    // Both companies by name — the expired quotation is still a row of it.
    await expect(pane).toContainText(company[0].name);
    await expect(pane).toContainText(company[1].name);
    const file = page.waitForEvent('download', { timeout: 30_000 });
    await download.click();
    expect((await file).suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('items 9 · 12 — nothing goes out before the customer agrees; the ended validity warns, takes the company’s confirmation, and the customer’s choice is recorded all the same', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // ARRANGE — the recommendation the customer decides on is module 7-of-the-pipeline's own
    // step, drafted and sent through its own routes.
    const placement = await apiAs('placement');
    try {
      const drafted = await json<{
        id: string;
        approvalRequired?: boolean;
        conflictOfInterestFlagged?: boolean;
      }>(
        await placement.post('/recommendations', {
          data: {
            opportunityId,
            recommendedQuotationId: quote.a,
            rationale: 'أوسع تغطية بأقل قسط بين العرضين المستلمين لهذا الطلب.',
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
      // The recommendation's own gates are another module's: a premium over the opportunity's
      // threshold needs the manager's approval before it can be sent (maker ≠ checker).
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
      expect(
        drafted.conflictOfInterestFlagged ?? false,
        'neither quotation carries a commission rate, so no conflict of interest can be flagged',
      ).toBe(false);
      await json(
        await placement.post(`/recommendations/${drafted.id}/send`),
        'POST /recommendations/:id/send',
      );
    } finally {
      await placement.dispose();
    }

    await signInLive(page, 'placement');
    await openDecisionPane(page, opportunityId);

    // Before the customer agrees: no application, no letter — and the screen says why.
    const followUp = page.getByTestId('placement-follow-up');
    await expect(followUp).toBeVisible({ timeout: 30_000 });
    await expect(followUp.getByTestId('follow-up-not-accepted')).toBeVisible();
    await expect(followUp.getByTestId('application-record-open')).toHaveCount(
      0,
    );

    // ITEM 9 — A's validity has ended: a warning, and the company's confirmation is asked for.
    const validity = page.getByTestId('quotation-validity');
    const rowA = validity.getByTestId(`validity-${quote.a}`);
    await expect(rowA).toHaveAttribute('data-validity-ended', 'true', {
      timeout: 20_000,
    });
    await expect(rowA).toHaveAttribute('data-validity-source', 'INSURER_DATE');
    await expect(
      validity.getByTestId(`validity-warning-${quote.a}`),
    ).toBeVisible();
    // B gave no date: its validity is the office's own number, or nothing is assumed.
    await expect(validity.getByTestId(`validity-${quote.b}`)).toHaveAttribute(
      'data-validity-ended',
      'false',
    );

    await validity.getByTestId(`validity-confirm-open-${quote.a}`).click();
    const confirm = page.getByTestId('validity-confirm-panel');
    await expect(confirm).toBeVisible();
    /*
     * 🔴 WALK 2 ROW 14 — who, when and how, and the BOXES carry the constraint now.
     * The claim is unchanged and stronger: this PRESSES the control and asserts the act did not
     * happen — the panel is still open — and that the first missing box says so itself.
     */
    const confirmSave = confirm.getByTestId('validity-confirm-save');
    await expect(confirmSave).toBeEnabled();
    await confirmSave.click();
    await expect(confirm).toBeVisible();
    await expect(confirm.getByTestId('validity-confirm-who')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await confirm.getByTestId('validity-confirm-who').fill('سامر الخطيب');
    const when = dateBox(confirm, 'validity-confirm-when');
    await when.fill(day(0));
    await when.blur();
    await confirm.getByTestId('validity-confirm-how').selectOption('PHONE');
    await confirm.getByTestId('validity-confirm-save').click();
    await expect(confirm).toBeHidden({ timeout: 20_000 });
    const confirmed = validity.getByTestId(`validity-confirmed-${quote.a}`);
    await expect(confirmed).toBeVisible({ timeout: 20_000 });
    await expect(confirmed).toContainText('سامر الخطيب');

    // ⛔ IT NEVER BLOCKS — and the customer's choice is recorded on the expired quotation.
    const decision = page.getByTestId('opportunity-pane-decision');
    await decision.locator('#cd-decision').selectOption('ACCEPT');
    await decision.locator('#cd-evidence-ref').fill(`مشية-${stamp}`);
    await decision.getByRole('button', { name: 'تسجيل قرار العميل' }).click();
    await expect(
      page.getByTestId('follow-up-application'),
      'the customer’s acceptance was not recorded — the application block did not appear',
    ).toBeVisible({ timeout: 30_000 });

    // Nothing was removed by any of it: both quotations are still there.
    const check = await apiAs('placement');
    try {
      const chains = await json<unknown[]>(
        await check.get(`/quotations?rfqId=${rfqId}`),
        'GET /quotations',
      );
      expect(chains).toHaveLength(2);
    } finally {
      await check.dispose();
    }
  });

  test('items 12 · 13 — the formal application counts from the company’s RECEIPT, shows «مقبول حكماً» with its article, and the two letters carry decision 212’s sentences', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    await openDecisionPane(page, opportunityId);
    const followUp = page.getByTestId('placement-follow-up');
    await expect(followUp.getByTestId('follow-up-application')).toBeVisible({
      timeout: 30_000,
    });

    // The application to the CHOSEN company, with the date the company received it — forty
    // days ago, so the fourteen working days have run out with nothing in writing.
    await followUp.getByTestId('application-record-open').click();
    const record = page.getByTestId('application-record-panel');
    await expect(record).toBeVisible();
    /* 🔴 WALK 2 ROW 14 — pressed, and the date box is what refuses it. */
    const recordSave = record.getByTestId('application-record-save');
    await expect(recordSave).toBeEnabled();
    await recordSave.click();
    await expect(record).toBeVisible();
    await expect(dateBox(record, 'application-received-on')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    const received = dateBox(record, 'application-received-on');
    await received.fill(day(-40));
    await received.blur();
    await record.getByTestId('application-reference').fill(`APP-${stamp}`);
    await record.getByTestId('application-record-save').click();
    await expect(record).toBeHidden({ timeout: 20_000 });

    const standing = followUp.locator('[data-application-state]').first();
    await expect(standing).toHaveAttribute(
      'data-application-state',
      'DEEMED_ACCEPTED',
      { timeout: 20_000 },
    );
    await expect(standing).toContainText('مقبول حكماً');
    await expect(standing).toContainText(ARTICLE);

    // ⛔ IT ISSUES NOTHING: no policy came into being because a date passed.
    const api = await apiAs('placement');
    try {
      const policies = await json<{ items?: unknown[] } | unknown[]>(
        await api.get(`/policies?opportunityId=${opportunityId}`),
        'GET /policies',
      );
      const rows = Array.isArray(policies) ? policies : (policies.items ?? []);
      expect(
        rows,
        'a policy exists for an opportunity that only had a date pass',
      ).toHaveLength(0);
    } finally {
      await api.dispose();
    }

    // The letters — acceptance to the chosen company, apology to the other, in the owner's words.
    const letters = followUp.getByTestId('follow-up-letters');
    await letters.getByTestId(`letter-issue-${company[0].id}`).click();
    await expect(
      letters.getByTestId(`letter-body-${company[0].id}`),
    ).toContainText(ACCEPTANCE_TEXT, { timeout: 20_000 });
    await letters.getByTestId(`letter-issue-${company[1].id}`).click();
    await expect(
      letters.getByTestId(`letter-body-${company[1].id}`),
    ).toContainText(APOLOGY_TEXT, { timeout: 20_000 });
    const file = page.waitForEvent('download', { timeout: 30_000 });
    await letters.getByTestId(`letter-download-${company[0].id}`).click();
    expect((await file).suggestedFilename()).toMatch(/\.docx$/);
  });

  test('item 14 — the cover note is uploaded stamped, by hour and minute, against the accepted quotation and before any policy', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'placement');
    await openDecisionPane(page, opportunityId);
    const followUp = page.getByTestId('placement-follow-up');
    const notes = followUp.getByTestId('follow-up-cover-notes');
    await expect(notes).toBeVisible({ timeout: 30_000 });

    await notes.getByTestId('cover-note-record-open').click();
    const panel = page.getByTestId('cover-note-panel');
    await expect(panel).toBeVisible();
    /* 🔴 WALK 2 ROW 14 — pressed, and the first of the three required boxes says so. */
    const coverSave = panel.getByTestId('cover-note-save');
    await expect(coverSave).toBeEnabled();
    await coverSave.click();
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('cover-note-starts')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('cover-note-number').fill(`CN-${stamp}`);
    await panel.getByTestId('cover-note-starts').fill(minute(-1));
    await panel.getByTestId('cover-note-ends').fill(minute(24 * 20));
    await panel.getByTestId('cover-note-file').setInputFiles({
      name: 'مذكرة تغطية مختومة.pdf',
      mimeType: 'application/pdf',
      buffer: PDF,
    });
    await panel.getByTestId('cover-note-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });

    const note = notes.locator('[data-cover-note-standing]').first();
    await expect(note).toHaveAttribute('data-cover-note-standing', 'IN_FORCE', {
      timeout: 20_000,
    });
    await expect(note).toContainText(`CN-${stamp}`);

    // And it is on the office's own list, on its own tab, with no policy behind it yet.
    await page.goto('/insurance-applications');
    await settleLive(page);
    const applications = page.locator(
      '[data-pipeline="insurance-applications"]',
    );
    await expect(applications).toBeVisible({ timeout: 30_000 });
    await expect(
      applications.locator('tr', { hasText: requestNumber }),
    ).toHaveCount(1);
    await page.locator('[data-tab="cover-notes"]').click();
    const list = page.locator('[data-pipeline="cover-notes"]');
    await expect(list).toBeVisible({ timeout: 20_000 });
    await expect(list.locator('tr', { hasText: `CN-${stamp}` })).toHaveCount(1);

    // Put back what the first step changed: B's agreement is no longer suspended.
    const manager = await apiAs('manager');
    try {
      await json(
        await manager.post(
          `/insurers/${company[1].id}/agreement/lift-suspension`,
          {
            data: { reason: `انتهت المشية ${stamp}` },
          },
        ),
        'POST /insurers/:id/agreement/lift-suspension',
      );
    } finally {
      await manager.dispose();
    }
  });
});
