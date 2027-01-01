import { expect, test, type APIRequestContext } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { apiFor, fillDate } from '../support/broker-relations-live';
import { day, openTab } from '../support/claims-live';
import { anchoredTexts, expectAbsentWithin } from '../support/anchored';

/**
 * MODULE 15 — know your customer and anti-money-laundering, ONE ACT PER ITEM, on the real api.
 *
 * Nothing here intercepts a request: every figure the screen is held to was read from the api's
 * own answer a moment earlier, as the actor whose work it is, in demo office A.
 *
 * ⚠️ THE ACTS RUN IN ORDER (the live runner uses one worker) AND SHARE ONE DATABASE. They are
 * NOT declared serial: one act failing must not stop the fourteen after it from reporting. Item 4 publishes a national list issued eight
 * months ago ON PURPOSE: it is older than the six months an office starts with, which is what
 * item 5 needs to show «the list was older than the office accepts» on a screening result.
 */

interface CoverageRow {
  customer: { id: string; name: string };
  kycRecordId: string | null;
  kycStatus: string | null;
  screened: boolean;
  reason: { text: string } | null;
  listAge: { source: string; state: string }[] | null;
}
interface CoveragePage {
  items: CoverageRow[];
  total: number;
  summary: {
    customers: number;
    unscreened: number;
    unscreenedNoReason: number;
  };
}
interface ScreeningResults {
  results: {
    id: string;
    screeningType: string;
    recordedWithoutACheck: boolean;
    trigger: string | null;
    listAgeFindings: { source: string; state: string }[];
  }[];
}

async function read<T>(api: APIRequestContext, path: string): Promise<T> {
  const res = await api.get(path);
  expect(res.status(), `GET ${path}`).toBe(200);
  return (await res.json()) as T;
}

/** Every customer of this office, read page by page: it holds some two hundred and fifty. */
async function everyCustomer(api: APIRequestContext): Promise<CoverageRow[]> {
  const rows: CoverageRow[] = [];
  for (let index = 0; index < 8; index += 1) {
    const page = await read<CoveragePage>(
      api,
      `/screening-coverage?filter=all&page=${index}&pageSize=100`,
    );
    rows.push(...page.items);
    if (page.items.length < 100) break;
  }
  return rows;
}

/** The states a file can be screened again from (`RERUN_SCREENING_STATUSES` on the api). */
const SCREENABLE = ['APPROVED', 'PERIODIC_REVIEW_DUE', 'SCREENING', 'EDD'];

/**
 * A customer of this office whose KYC file can be screened again — the one the file acts are
 * done on.
 *
 * ⚠️ NOT «AN APPROVED FILE». Where the automatic lists have never synchronised, every file is
 * held at «قيد الفحص» and none is approved; the first draft of these acts asked for an approved
 * one and fourteen of them did not run. Approved files come first where they exist.
 */
async function aCustomerWithAFile(
  api: APIRequestContext,
  skip = 0,
): Promise<CoverageRow> {
  const withFile = (await everyCustomer(api))
    .filter(
      (row) =>
        row.kycRecordId !== null &&
        row.kycStatus !== null &&
        SCREENABLE.includes(row.kycStatus),
    )
    .sort(
      (a, b) =>
        Number(b.kycStatus === 'APPROVED') - Number(a.kycStatus === 'APPROVED'),
    );
  expect(
    withFile.length,
    'the demo office has no KYC file that can be screened again',
  ).toBeGreaterThan(skip);
  return withFile[skip];
}

const NATIONAL_CSV = (stamp: string): Buffer =>
  Buffer.from(
    'الاسم,الرقم المرجعي,ملاحظات\n' +
      `اسم تجريبي أول ${stamp} (وهمي),تجريبي-${stamp}-1,سطر تجريبي\n` +
      `اسم تجريبي ثانٍ ${stamp} (وهمي),تجريبي-${stamp}-2,سطر تجريبي\n`,
    'utf8',
  );

test.use({ timezoneId: 'Asia/Amman' });

test.describe('live — module 15: know your customer and anti-money-laundering', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 1 — one sanctions check is written and read as ONE: a screening leaves a sanctions row only, and the file claims no other check', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let customer: CoverageRow;
    let results: ScreeningResults;
    try {
      customer = await aCustomerWithAFile(api);
      const res = await api.post(
        `/kyc-records/${customer.kycRecordId}/rerun-screening`,
      );
      expect(res.status(), 'the re-screen was refused').toBeLessThan(300);
      results = await read<ScreeningResults>(
        api,
        `/kyc-records/${customer.kycRecordId}/screening-results`,
      );
    } finally {
      await api.dispose();
    }
    // Every row a check WROTE is a sanctions row; any other kind is marked as written without one.
    const claimed = results.results.filter((r) => !r.recordedWithoutACheck);
    expect(claimed.length).toBeGreaterThan(0);
    expect([...new Set(claimed.map((r) => r.screeningType))]).toEqual([
      'SANCTIONS',
    ]);

    await signInLive(page, 'compliance');
    await page.goto(`/customers/${customer.customer.id}?pane=kyc`);
    await settleLive(page);
    const card = page.getByTestId('screening-results-card');
    await expect(card).toBeVisible();
    const list = card.getByTestId('screening-results-list');
    await expect(
      list.locator('[data-screening-type="SANCTIONS"]').first(),
    ).toBeVisible();
    if (claimed.length === results.results.length) {
      await expectAbsentWithin(list, (l) =>
        l.locator('[data-screening-type="PEP"], [data-screening-type="AML"]'),
      );
    }
  });

  test('item 2 — the two codes carry the names of what they do, and the split left their holder with both halves', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let codes: string[];
    try {
      const me = await read<{ permissions: string[] }>(api, '/auth/me');
      codes = me.permissions;
    } finally {
      await api.dispose();
    }
    expect(codes).toContain('sanctions.screen');
    expect(codes).toContain('aml.alert.open');
    expect(codes).toContain('aml.alert.close');
    expect(codes).not.toContain('sanctions-pep.screen');
    expect(codes).not.toContain('aml.monitor');

    // The renamed code still opens what it opened: the coverage screen loads its list.
    await signInLive(page, 'compliance');
    await page.goto('/screening-coverage');
    await settleLive(page);
    await expect(page.getByTestId('screening-coverage-summary')).toBeVisible();
  });

  test('item 3 — every customer is screened or says why not: an unscreened customer is given a written reason on the one screen that lists them', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let before: CoveragePage;
    try {
      before = await read<CoveragePage>(
        api,
        '/screening-coverage?filter=no-reason&page=0&pageSize=25',
      );
    } finally {
      await api.dispose();
    }
    expect(
      before.items.length,
      'no unscreened customer without a reason is left in the demo office',
    ).toBeGreaterThan(0);
    const target = before.items[0];
    const reason = `لم يُفحَص بعد: ملفّه لم يكتمل (${Date.now()})`;

    await signInLive(page, 'compliance');
    await page.goto('/screening-coverage');
    await settleLive(page);
    await openTab(page, 'no-reason');
    const row = page.locator(`[data-coverage-row="${target.customer.id}"]`);
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('data-screened', 'no');
    await page.getByTestId(`coverage-reason-${target.customer.id}`).click();
    const panel = page.getByTestId('coverage-reason-panel');
    await panel.getByTestId('coverage-reason-box').fill(reason);
    await panel.getByTestId('coverage-reason-save').click();
    await expect(panel).toBeHidden();

    const after = await apiFor('compliance');
    try {
      const all = await read<CoveragePage>(
        after,
        '/screening-coverage?filter=unscreened&page=0&pageSize=100',
      );
      const saved = all.items.find((r) => r.customer.id === target.customer.id);
      expect(saved?.reason?.text).toBe(reason);
      expect(all.summary.unscreenedNoReason).toBe(
        before.summary.unscreenedNoReason - 1,
      );
    } finally {
      await after.dispose();
    }
  });

  test('item 4 — the national list is a dated file imported by hand: chosen, previewed, then published, and the list in force is that file', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const stamp = String(Date.now()).slice(-6);
    await signInLive(page, 'compliance');
    await page.goto('/watchlist-national');
    await settleLive(page);
    await page.getByTestId('national-import-new').click();
    const upload = page.getByTestId('national-import-panel');
    await upload.getByTestId('national-import-file').setInputFiles({
      name: `قائمة-وطنية-${stamp}.csv`,
      mimeType: 'text/csv',
      buffer: NATIONAL_CSV(stamp),
    });
    // Eight months ago: older than the six months the office starts with (item 5 reads it).
    await fillDate(upload, 'national-import-issued-on', day(-240));
    await upload.getByTestId('national-import-upload').click();

    const preview = page.getByTestId('national-preview-panel');
    await expect(preview).toBeVisible();
    await expect(preview.getByTestId('national-preview-sample')).toContainText(
      `اسم تجريبي أول ${stamp} (وهمي)`,
    );
    await preview.getByTestId('national-publish').click();
    await expect(preview).toBeHidden();

    const api = await apiFor('compliance');
    try {
      const list = await read<{
        items: {
          status: string;
          fileName: string | null;
          recordCount: number | null;
          issuedOn: string | null;
          importedBy: string | null;
        }[];
        inForce: { source: string; state: string } | null;
      }>(api, '/watchlist-national/imports');
      const published = list.items.filter((i) => i.status === 'PUBLISHED');
      expect(published).toHaveLength(1);
      expect(published[0].fileName).toBe(`قائمة-وطنية-${stamp}.csv`);
      expect(published[0].recordCount).toBe(2);
      expect(published[0].issuedOn?.slice(0, 10)).toBe(day(-240));
      expect(published[0].importedBy).not.toBeNull();
      expect(list.inForce?.source).toBe('JO_NATIONAL');
    } finally {
      await api.dispose();
    }
    await expect(
      page
        .getByTestId('national-imports-list')
        .locator('[data-import-status="PUBLISHED"]'),
    ).toHaveCount(1);
  });

  test('item 5 — the office sets how old a list may be, and a list older than that is declared on the screening result itself', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let customer: CoverageRow;
    try {
      const age = await read<{
        limits: { daysAutomatic: number; monthsNational: number };
        lists: { source: string; state: string }[];
      }>(api, '/screening-list-age');
      // What an office starts with (decision 224/3), unless it has said otherwise.
      expect(age.limits).toEqual({ daysAutomatic: 7, monthsNational: 6 });
      expect(age.lists.find((l) => l.source === 'JO_NATIONAL')?.state).toBe(
        'OLDER',
      );
      customer = await aCustomerWithAFile(api);
      const res = await api.post(
        `/kyc-records/${customer.kycRecordId}/rerun-screening`,
      );
      expect(res.status()).toBeLessThan(300);
      const results = await read<ScreeningResults>(
        api,
        `/kyc-records/${customer.kycRecordId}/screening-results`,
      );
      // Not «the newest row»: publishing a list re-screens every customer in the background,
      // so another row may land beside this one. What is asserted is that a result SAYS it.
      expect(
        results.results.some((r) =>
          r.listAgeFindings.some(
            (f) => f.source === 'JO_NATIONAL' && f.state === 'OLDER',
          ),
        ),
        'no result says the national list was older than the office accepts',
      ).toBe(true);
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'compliance');
    await page.goto(`/customers/${customer.customer.id}?pane=kyc`);
    await settleLive(page);
    await expect(
      page
        .getByTestId('screening-results-list')
        .locator('[data-list-age="OLDER"]')
        .first(),
    ).toBeVisible();

    // The office changes its own number, and the same list is then inside it.
    await page.goto('/watchlist-national');
    await settleLive(page);
    await openTab(page, 'age');
    await page.getByTestId('list-age-edit').click();
    const panel = page.getByTestId('list-age-panel');
    await panel.getByTestId('list-age-months').fill('12');
    await panel.getByTestId('list-age-save').click();
    await expect(panel).toBeHidden();
    await expect(
      page.locator(
        '[data-list-age-row="JO_NATIONAL"][data-list-age-state="WITHIN"]',
      ),
    ).toBeVisible();
    const back = await apiFor('compliance');
    try {
      const res = await back.patch('/screening-list-age', {
        data: { daysAutomatic: 7, monthsNational: 6 },
      });
      expect(res.status(), 'the limits were not put back').toBeLessThan(300);
    } finally {
      await back.dispose();
    }
  });

  test('item 6 — a customer is screened again from his file, and the old result stays beside the new one', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let customer: CoverageRow;
    let before: ScreeningResults;
    try {
      customer = await aCustomerWithAFile(api, 1);
      before = await read<ScreeningResults>(
        api,
        `/kyc-records/${customer.kycRecordId}/screening-results`,
      );
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'compliance');
    await page.goto(`/customers/${customer.customer.id}?pane=kyc`);
    await settleLive(page);
    await page.getByTestId('kyc-rescreen').click();
    await expect(page.getByTestId('kyc-rescreen-message')).toBeVisible();

    const after = await apiFor('compliance');
    try {
      const now = await read<ScreeningResults>(
        after,
        `/kyc-records/${customer.kycRecordId}/screening-results`,
      );
      expect(now.results.length).toBeGreaterThan(before.results.length);
      // Nothing that was there is gone.
      for (const old of before.results) {
        expect(now.results.map((r) => r.id)).toContain(old.id);
      }
      const known = new Set(before.results.map((r) => r.id));
      expect(
        now.results.filter((r) => !known.has(r.id)).map((r) => r.trigger),
      ).toContain('PERSON_ASKED');
    } finally {
      await after.dispose();
    }
  });

  test('item 7 — an operation on a customer with no valid screening is done and leaves a recorded warning, worded in Arabic on its own tab', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let warnings: {
      total: number;
      items: { id: string; operation: string; conditions: string[] }[];
    };
    try {
      warnings = await read(
        api,
        '/screening-coverage/operation-warnings?page=0&pageSize=25',
      );
    } finally {
      await api.dispose();
    }
    // The demo's own policies were issued before any list was loaded: each left its warning.
    expect(
      warnings.total,
      'no operation in the demo office left a screening warning',
    ).toBeGreaterThan(0);
    const first = warnings.items[0];
    expect(first.conditions.length).toBeGreaterThan(0);

    await signInLive(page, 'compliance');
    await page.goto('/screening-coverage');
    await settleLive(page);
    await openTab(page, 'warnings');
    const list = page.getByTestId('operation-warnings-list');
    const row = list.locator(`[data-operation-warning="${first.id}"]`);
    await expect(row).toBeVisible();
    await expect(
      row.locator(`[data-warning-condition="${first.conditions[0]}"]`),
    ).toBeVisible();
    // An office reads Arabic: no condition is shown as the api's own code word.
    await expect(row).not.toContainText(first.conditions[0]);
  });

  test('item 8 — the system claims no check for public positions: the file asks the customer, an unanswered question reads as unanswered, and «نعم» says what it means', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let unanswered: CoverageRow | undefined;
    try {
      for (const row of await everyCustomer(api)) {
        const pep = await read<{ current: unknown }>(
          api,
          `/pep-declarations?customerId=${row.customer.id}`,
        );
        if (pep.current === null) {
          unanswered = row;
          break;
        }
      }
    } finally {
      await api.dispose();
    }
    expect(
      unanswered,
      'every demo customer has answered already',
    ).toBeDefined();

    await signInLive(page, 'sales');
    await page.goto(`/customers/${unanswered!.customer.id}?pane=kyc`);
    await settleLive(page);
    const card = page.getByTestId('pep-declaration-card');
    // Unanswered is its own state — never «لا».
    await expect(card.getByTestId('pep-unanswered')).toBeVisible();
    await expectAbsentWithin(card, (c) => c.locator('[data-pep-answer]'));

    await card.getByTestId('pep-declare-new').click();
    const panel = page.getByTestId('pep-panel');
    // The three definitions of art. 2 are there to be read before answering.
    await expect(panel.getByTestId('pep-definitions')).toBeVisible();
    await expect(panel.locator('[data-pep-definition]')).toHaveCount(3);
    await panel.getByTestId('pep-answer').selectOption('YES');
    await expect(panel.getByTestId('pep-yes-means-edd')).toBeVisible();
    await panel.getByTestId('pep-answer').selectOption('NO');
    await fillDate(panel, 'pep-answered-on', day(-1));
    await panel.getByTestId('pep-save').click();
    await expect(panel).toBeHidden();
    await expect(card.locator('[data-pep-answer="NO"]').first()).toBeVisible();

    const after = await apiFor('compliance');
    try {
      const pep = await read<{
        current: { answer: string; recordedBy: string | null } | null;
      }>(after, `/pep-declarations?customerId=${unanswered!.customer.id}`);
      expect(pep.current?.answer).toBe('NO');
      expect(pep.current?.recordedBy).not.toBeNull();
    } finally {
      await after.dispose();
    }
  });

  test('item 9 — the figures the instructions state are shown with their articles and offered no edit', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let figures: {
      code: string;
      value: string | null;
      article: string | null;
    }[];
    try {
      figures = await read(api, '/aml-program/instruction-figures');
    } finally {
      await api.dispose();
    }
    expect(figures.map((f) => f.code).sort()).toEqual([
      'AML_CDD_TRIGGER_CASES_COUNT',
      'AML_RISK_RATING_REVIEW_MAX_YEARS',
      'AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD',
      'AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD',
      'AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD',
    ]);

    await signInLive(page, 'compliance');
    await page.goto('/aml-program');
    await settleLive(page);
    await openTab(page, 'figures');
    const body = page.getByTestId('aml-program-body');
    await expect(body.getByTestId('aml-figures-read-only')).toBeVisible();
    for (const figure of figures) {
      const row = body.locator(`[data-aml-figure="${figure.code}"]`);
      await expect(row).toBeVisible();
      await expect(row.locator('[data-figure-article]')).toContainText(
        figure.article ?? '',
      );
    }
    await expect(
      body
        .locator('[data-aml-figure="AML_CDD_TRIGGER_CASES_COUNT"]')
        .locator('[data-figure-text]'),
    ).toContainText('عند إجراء تغيير جوهري على وثيقة التأمين');
    await expectAbsentWithin(body, (b) => b.locator('input, textarea, select'));
    await expectAbsentWithin(body, (b) => b.locator('button'));
  });

  test('item 10 — the risk rating is a history: a review records who, why and the next date, and the earlier line stays', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let customer: CoverageRow | undefined;
    let before: { history: { id: string }[]; level: string } | undefined;
    try {
      for (const row of await everyCustomer(api)) {
        if (row.kycRecordId === null) continue;
        const reviews = await read<{
          history: { id: string }[];
          level: string | null;
        }>(api, `/risk-rating-reviews?kycRecordId=${row.kycRecordId}`);
        if (reviews.level !== null) {
          customer = row;
          before = { history: reviews.history, level: reviews.level };
          break;
        }
      }
    } finally {
      await api.dispose();
    }
    expect(customer, 'no demo file has a risk rating to review').toBeDefined();
    const reason = `مراجعة دورية: لا تغيير في بيانات العميل (${Date.now()})`;

    await signInLive(page, 'compliance');
    await page.goto(`/customers/${customer!.customer.id}?pane=kyc`);
    await settleLive(page);
    const card = page.getByTestId('risk-rating-card');
    await expect(card.getByTestId('risk-current')).toBeVisible();
    await card.getByTestId('risk-review-new').click();
    const panel = page.getByTestId('risk-review-panel');
    await panel.getByTestId('risk-level').selectOption(before!.level);
    await panel.getByTestId('risk-trigger').selectOption('PERIODIC');
    await panel.getByTestId('risk-reason').fill(reason);
    await fillDate(panel, 'risk-next-review', day(365));
    await panel.getByTestId('risk-save').click();
    await expect(panel).toBeHidden();
    await expect(card.getByTestId('risk-next-due')).toBeVisible();
    await expect(card.getByTestId('risk-history')).toContainText(reason);

    const after = await apiFor('compliance');
    try {
      const now = await read<{
        history: { id: string; reason: string | null }[];
        lastReview: { reviewedBy: string | null; trigger: string } | null;
        nextReviewDueOn: string | null;
        overdue: boolean;
      }>(after, `/risk-rating-reviews?kycRecordId=${customer!.kycRecordId}`);
      expect(now.history).toHaveLength(before!.history.length + 1);
      for (const old of before!.history) {
        expect(now.history.map((h) => h.id)).toContain(old.id);
      }
      expect(now.lastReview?.trigger).toBe('PERIODIC');
      expect(now.lastReview?.reviewedBy).not.toBeNull();
      expect(now.nextReviewDueOn?.slice(0, 10)).toBe(day(365));
      expect(now.overdue).toBe(false);
    } finally {
      await after.dispose();
    }
  });

  test('item 11 — the reasons a KYC file is held are sentences an office reads: every reason on the queue is Arabic', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'compliance');
    await page.goto('/customers/kyc-queue');
    await settleLive(page);
    const reasons = page.locator('[data-hold-level] [data-hold-condition]');
    const texts = await anchoredTexts(reasons);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) {
      expect(text.trim(), 'a hold reason is drawn empty').not.toBe('');
      // Digits and punctuation are fine; a Latin word is the api's own sentence leaking through.
      expect(text, `a hold reason is not Arabic: ${text}`).not.toMatch(
        /[A-Za-z]{3,}/,
      );
    }
  });

  test('item 12 — the notification officer and his deputy are named with their dates; what is missing is declared, and recording it clears the declaration', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Officer {
      id: string;
      role: string;
      endedOn: string | null;
      missing: string[];
    }
    interface InPost {
      inPost: {
        officer: (Officer & { user: { id: string } }) | null;
        deputy: (Officer & { user: { id: string } }) | null;
      };
    }
    const api = await apiFor('compliance');
    let deputy: Officer | null;
    let officer: Officer | null;
    try {
      // A deputy of this act's own, named WITHOUT the Central Bank's non-objection: the act records it, so
      // the demo's one row would be used up at the first run (left from module 17).
      const { inPost } = await read<InPost>(api, '/aml-program/officers');
      const people = await read<{ id: string }[]>(
        api,
        '/aml-program/assignable-users',
      );
      const next = people.find(
        ({ id }) =>
          id !== inPost.officer?.user.id && id !== inPost.deputy?.user.id,
      );
      expect(next, 'an employee who can be named deputy').toBeDefined();
      const named = await api.post('/aml-program/officers', {
        multipart: { role: 'DEPUTY', userId: next!.id, startedOn: day(0) },
      });
      expect(named.status(), await named.text()).toBe(201);
      ({
        inPost: { officer, deputy },
      } = await read<InPost>(api, '/aml-program/officers'));
    } finally {
      await api.dispose();
    }
    expect(
      officer,
      'the demo office names no notification officer',
    ).not.toBeNull();
    expect(deputy, 'the office names no deputy').not.toBeNull();
    // Declared, not blocked.
    expect(deputy!.missing).toContain('NON_OBJECTION');

    await signInLive(page, 'compliance');
    await page.goto('/aml-program');
    await settleLive(page);
    const inPost = page.getByTestId('aml-officers-in-post');
    const card = inPost.locator(`[data-officer="${deputy!.id}"]`);
    await expect(
      card.locator('[data-missing-fact="NON_OBJECTION"]'),
    ).toBeVisible();
    await page.getByTestId(`aml-officer-facts-${deputy!.id}`).click();
    const panel = page.getByTestId('aml-program-panel');
    await fillDate(panel, 'aml-field-cbjNonObjectionOn', day(-3));
    await panel.getByTestId('aml-panel-save').click();
    await expect(panel).toBeHidden();
    await expectAbsentWithin(card, (c) =>
      c.locator('[data-missing-fact="NON_OBJECTION"]'),
    );

    const after = await apiFor('compliance');
    try {
      const view = await read<{ inPost: { deputy: Officer | null } }>(
        after,
        '/aml-program/officers',
      );
      expect(view.inPost.deputy?.id).toBe(deputy!.id);
      expect(view.inPost.deputy?.missing).not.toContain('NON_OBJECTION');
    } finally {
      await after.dispose();
    }
  });

  test('item 13 — any employee reports to the officer and is told only that it arrived; the officer opens it and files it with a written reason', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const stamp = String(Date.now());
    const words = `ملاحظة تجريبية ${stamp}: دفعات نقدية متكرّرة من طرف ثالث.`;
    const subject = `جهة تجريبية ${stamp}`;

    // The reporter is a sales employee: he holds no code about suspicion reports at all.
    await signInLive(page, 'sales');
    await page.goto('/suspicion-reports');
    await settleLive(page);
    const screen = page.getByTestId('suspicion-reports');
    await expect(
      screen.getByTestId('suspicion-register-refused'),
    ).toBeVisible();
    await screen.getByTestId('suspicion-report-open').click();
    const form = page.getByTestId('suspicion-report-new');
    await form.getByTestId('suspicion-report-subject').fill(subject);
    await form.getByTestId('suspicion-report-description').fill(words);
    await form.getByTestId('suspicion-report-send').click();
    await expect(form.getByTestId('suspicion-report-received')).toBeVisible();
    // Told that it arrived, and nothing of what he wrote stays on his screen.
    await expect(form).not.toContainText(stamp);

    // 🔴 No tipping off: the reporter cannot read the register, by the route itself.
    const asSales = await apiFor('sales');
    try {
      const list = await asSales.get('/suspicion-reports');
      expect(list.status()).toBe(403);
      const search = await asSales.get(
        `/customers/search?q=${encodeURIComponent(stamp)}`,
      );
      expect(await search.text()).not.toContain(stamp);
    } finally {
      await asSales.dispose();
    }

    // The officer finds it waiting, opens it, and files it with a written reason.
    const api = await apiFor('compliance');
    let id: string;
    try {
      const waiting = await read<{
        items: { id: string; subjectName: string | null }[];
      }>(api, '/suspicion-reports?state=awaiting&page=0&pageSize=100');
      const mine = waiting.items.find((r) => r.subjectName === subject);
      expect(mine, 'the report did not reach the register').toBeDefined();
      id = mine!.id;
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'compliance');
    await page.goto('/suspicion-reports');
    await settleLive(page);
    await page.getByTestId(`suspicion-open-${id}`).click();
    const panel = page.getByTestId('suspicion-panel');
    await expect(panel.getByTestId('suspicion-description')).toContainText(
      stamp,
    );
    await panel.getByTestId('suspicion-decision').selectOption('FILED');
    await panel
      .getByTestId('suspicion-reason')
      .fill(`حُفِظ: تبيّن أن الدفعات من كفيل معروف للمكتب (${stamp}).`);
    await panel.getByTestId('suspicion-decide').click();
    await expect(panel.getByTestId('suspicion-decided')).toBeVisible();

    const after = await apiFor('compliance');
    try {
      const decided = await read<{ items: { id: string; state: string }[] }>(
        after,
        '/suspicion-reports?state=decided&page=0&pageSize=100',
      );
      expect(decided.items.find((r) => r.id === id)?.state).toBe('FILED');
    } finally {
      await after.dispose();
    }
  });

  test('item 14 — no tipping off: a report that names a customer shows nothing on his file, in his timeline or in search, to the employee who serves him', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const stamp = `سرّي${Date.now()}`;
    const compliance = await apiFor('compliance');
    let customer: CoverageRow;
    try {
      customer = await aCustomerWithAFile(compliance);
    } finally {
      await compliance.dispose();
    }
    // The planted case: a report that NAMES this customer.
    const sales = await apiFor('sales');
    try {
      const sent = await sales.post('/suspicion-reports', {
        data: {
          customerId: customer.customer.id,
          description: `بلاغ تجريبي ${stamp}: سلوك يستدعي النظر.`,
        },
      });
      expect(sent.status()).toBeLessThan(300);
      // What comes back says it arrived, and nothing else.
      expect(await sent.json()).toEqual({ received: true });

      for (const path of [
        `/customers/${customer.customer.id}`,
        `/customers/${customer.customer.id}/interactions`,
        `/customers/${customer.customer.id}/360-view`,
        `/customers/search?q=${encodeURIComponent(customer.customer.name.slice(0, 4))}`,
        `/kyc-records/${customer.kycRecordId}`,
      ]) {
        const res = await sales.get(path);
        const body = await res.text();
        expect(body, `${path} carries the report`).not.toContain(stamp);
        expect(body, `${path} names a suspicion`).not.toMatch(/suspicion/i);
      }
    } finally {
      await sales.dispose();
    }

    await signInLive(page, 'sales');
    await page.goto(`/customers/${customer.customer.id}`);
    await settleLive(page);
    const file = page.locator('main');
    await expect(file).toContainText(customer.customer.name);
    await expect(file).not.toContainText(stamp);
    await expect(file).not.toContainText('اشتباه');
    await page.goto(`/customers/${customer.customer.id}?pane=kyc`);
    await settleLive(page);
    await expect(page.getByTestId('risk-rating-card')).toBeVisible();
    await expect(page.locator('main')).not.toContainText(stamp);
    await expect(page.locator('main')).not.toContainText('اشتباه');
  });

  test('item 15 — the yearly risk assessment is on record with its period, its paper, who approved it and when it was submitted, and the next one has a date', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('compliance');
    let view: {
      items: {
        id: string;
        approvedByName: string;
        submittedOn: string | null;
        paper: { documentId: string };
      }[];
      next: { dueOn: string | null; alert: boolean; overdue: boolean };
    };
    try {
      view = await read(api, '/aml-program/assessments');
    } finally {
      await api.dispose();
    }
    expect(view.items.length, 'no assessment is on record').toBeGreaterThan(0);
    expect(view.items[0].submittedOn).not.toBeNull();
    expect(view.items[0].paper.documentId).not.toBe('');
    expect(view.next.dueOn).not.toBeNull();
    expect(view.next.overdue).toBe(false);

    await signInLive(page, 'compliance');
    await page.goto('/aml-program');
    await settleLive(page);
    await openTab(page, 'assessments');
    const list = page.getByTestId('aml-assessments-list');
    const row = list.locator(`[data-assessment="${view.items[0].id}"]`);
    await expect(row).toContainText(view.items[0].approvedByName);
    await expect(page.getByTestId('aml-assessment-next')).toBeVisible();
    // Already submitted: no second submission date is offered.
    await expectAbsentWithin(row, (r) =>
      r.getByTestId(`aml-assessment-submit-${view.items[0].id}`),
    );
  });
});
