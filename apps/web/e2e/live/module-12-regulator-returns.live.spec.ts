import { statSync } from 'node:fs';
import { expect, test, type Download, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { day, openTab } from '../support/claims-live';
import { expectAbsentWithin } from '../support/anchored';
import { openDropdown } from '../support/pick';
import {
  A_PDF,
  apiFor,
  fillDate,
  getJson,
} from '../support/broker-relations-live';

/*
 * MODULE 12, PART 3 — `/regulator-returns`, ONE ACT PER NUMBERED ITEM, ON THE REAL API.
 *
 * Each test is named by the item it proves, signs in through the product's own sign-in as the
 * person the item names, and intercepts nothing. The api is asked directly only to FIND what the
 * demo office holds (so the act knows which row to press and what the screen must be saying) or
 * to prove what a route answers to a request the screen itself refuses to send.
 *
 * Who holds what, as `packages/db/prisma/seed-data/permissions.ts` grants it:
 *   · compliance — the six codes of this screen, the three «manage» ones included;
 *   · manager    — the three «read» codes only, plus the two existing reports item 9 compares with;
 *   · sales      — none.
 *
 * What the demo seed (`apps/api/scripts/seed-demo-module-12.ts`) leaves, and how these acts stay
 * out of its way: the year end is 31 December; the professional-indemnity policy is SENT for last
 * year and the final accounts are NOT (item 8 records the FEES proof, so neither is touched); the
 * office's percentage is 50 (item 10 puts it back after clearing it); one unreported late notice
 * and one reported violation (item 12 records its own row and finds it by what the api added).
 *
 * ⚠️ Days are built from `day(offset)`, never from «today at HH:MM», and a day that must not be
 * in the future is yesterday: «today» in UTC is tomorrow for part of the day somewhere.
 */

const stamp = Date.now().toString().slice(-6);
const SCREEN = '/regulator-returns';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const KINDS = [
  'FINAL_ACCOUNTS',
  'BROKERAGE_STATEMENT',
  'PI_POLICY',
  'ASSOCIATION_MEMBERSHIP',
  'FEES_PROOF',
] as const;
/** The kind item 8 records: the seed sends the PI policy and leaves the final accounts unsent. */
const RECORDED_KIND = 'FEES_PROOF';

interface SubmissionsBody {
  year: number;
  yearEnd: { month: number; day: number } | null;
  items: {
    kind: string;
    hasLegalDate: boolean;
    dueOn: string | null;
    submissions: {
      id: string;
      fileName: string | null;
      recordedByName: string | null;
    }[];
  }[];
}

interface Figures {
  contracts: number;
  premium: string;
  commissionEarned: string;
}
interface StatementBody {
  year: number;
  years: number[];
  layoutNotice: string;
  totals: Figures & { insurers: number };
  byInsurer: (Figures & { insurerId: string; insurerName: string })[];
  byLine: (Figures & { line: string })[];
}
interface RecordsBody {
  records: { policyId: string; countedAsContract: boolean }[];
}
interface ConcentrationBody {
  year: number;
  insurerCount: number;
  thresholdPercent: number | null;
  reasonsAsked: boolean;
  insurers: { insurerId: string }[];
  reasons: { id: string; reason: string; writtenByName: string | null }[];
}
interface IdleBody {
  figure: { code: string; value: number; article: string | null } | null;
  licence: { licenseNumber: string } | null;
  lines: {
    scopeLineId: string;
    lastContractOn: string | null;
    monthsIdle: number | null;
    alert: boolean;
    reachedLegalPeriod: boolean;
  }[];
  branches: { branchId: string }[];
}
interface ViolationsBody {
  noticeFigure: { value: number } | null;
  violations: {
    id: string;
    reportedOn: string | null;
    recordedByName: string | null;
  }[];
}

/** A decimal string with up to three places, as whole fils — money is never added as a float. */
function fils(value: string | null): number {
  if (value === null) return 0;
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const amount = Number(whole) * 1000 + Number(`${fraction}000`.slice(0, 3));
  return negative ? -amount : amount;
}

async function openScreen(page: Page, tab: string): Promise<void> {
  await page.goto(`${SCREEN}?tab=${tab}`);
  await settleLive(page);
  await expect(page.locator(`[data-open-tab="${tab}"]`)).toBeVisible();
}

/** A download that came back as a real file: it has a name and it is not empty. */
async function expectAFile(download: Download, what: string): Promise<void> {
  expect(download.suggestedFilename(), `${what}: no file name`).not.toBe('');
  const path = await download.path();
  expect(statSync(path).size, `${what}: an empty file`).toBeGreaterThan(0);
}

test.describe('live — module 12 part 3, /regulator-returns, one act per item', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  test('item 8 — yearly submissions: reached from the menu, five kinds, only the final accounts carry a date, what was sent is recorded with its file and day and stays; the manager reads and records nothing; sales is refused by name', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    await signInLive(page, 'compliance');

    // The door is in the rail: a surface is not delivered until it is reached by clicking. The
    // rail's groups start folded, so the act opens the group that holds the link.
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    const door = rail.locator(`a[href="${SCREEN}"]`).first();
    await expect(door, 'compliance has no door to this screen').toHaveCount(1);
    await rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator(`a[href="${SCREEN}"]`) })
      .locator('[data-nav-group-toggle]')
      .click();
    await expect(door).toBeVisible();
    await door.click();
    await expect(page).toHaveURL(/\/regulator-returns/);
    await settleLive(page);
    await expect(page.getByTestId('regulator-returns')).toBeVisible();
    await expect(page.locator('[data-open-tab="submissions"]')).toBeVisible();
    const tab = page.getByTestId('rr-submissions');
    await expect(tab.getByTestId('rr-submissions-notice')).toBeVisible();

    // The year end, saved through the screen — the value the demo office already holds, so the
    // seeded state is the state after this act too.
    await tab.getByTestId('rr-year-end-month').selectOption('12');
    await tab.getByTestId('rr-year-end-day').selectOption('31');
    await tab.getByTestId('rr-year-end-save').click();
    await expect(tab.getByTestId('rr-submissions-message')).toContainText(
      'حُفظت نهاية السنة المالية',
    );

    const before = (
      await getJson<SubmissionsBody>('compliance', '/regulator-submissions')
    ).body;
    expect(before.yearEnd, 'the year end the screen just saved').toEqual(
      expect.objectContaining({ month: 12, day: 31 }),
    );

    // Five kinds, and the date: the final accounts carry the day the api computed from the year
    // end; the other four say the instructions give none.
    for (const kind of KINDS) {
      await expect(tab.locator(`[data-submission="${kind}"]`)).toBeVisible();
    }
    const accounts = before.items.find((i) => i.kind === 'FINAL_ACCOUNTS');
    expect(accounts?.dueOn ?? '', 'the final accounts have a day').toMatch(
      ISO_DAY,
    );
    await expect(
      tab.locator(
        `[data-submission="FINAL_ACCOUNTS"] [data-due="${accounts?.dueOn ?? ''}"]`,
      ),
    ).toBeVisible();
    await expect(tab.getByTestId('rr-final-accounts-figure')).toBeVisible();
    for (const kind of KINDS.filter((k) => k !== 'FINAL_ACCOUNTS')) {
      await expect(
        tab.locator(`[data-submission="${kind}"] [data-due="none"]`),
      ).toContainText('التعليمات لا تذكر موعداً لهذا البند');
    }

    // Recording: empty is refused by the form, so is a day in the future, and nothing is sent.
    await tab.getByTestId(`rr-submission-record-${RECORDED_KIND}`).click();
    const panel = page.getByTestId('rr-submission-panel');
    await expect(panel).toBeVisible();
    await panel.getByTestId('rr-submission-save').click();
    await expect(panel.locator('[data-field-error]').first()).toBeVisible();
    await panel.getByTestId('rr-field-file').setInputFiles(A_PDF);
    await expect(panel.getByTestId('rr-field-file-name')).toHaveText(
      A_PDF.name,
    );
    await fillDate(panel, 'rr-field-sentOn', day(2));
    await panel.getByTestId('rr-submission-save').click();
    await expect(panel.locator('[data-field-error]').first()).toBeVisible();
    await expect(panel).toBeVisible();

    await fillDate(panel, 'rr-field-sentOn', day(-1));
    await panel.getByTestId('rr-field-note').fill(`سُلّم باليد ${stamp}`);
    await panel.getByTestId('rr-submission-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(tab.getByTestId('rr-submissions-message')).toBeVisible();

    // What the api added is the row the screen must be showing — with who and when.
    const after = (
      await getJson<SubmissionsBody>('compliance', '/regulator-submissions')
    ).body;
    const known = new Set(
      before.items
        .find((i) => i.kind === RECORDED_KIND)
        ?.submissions.map((s) => s.id),
    );
    const added = after.items
      .find((i) => i.kind === RECORDED_KIND)
      ?.submissions.filter((s) => !known.has(s.id));
    expect(added, 'one new record of what was sent').toHaveLength(1);
    const sent = added![0];
    expect(sent.recordedByName, 'the record names who wrote it').toBeTruthy();
    const line = tab.locator(`[data-sent-id="${sent.id}"]`);
    await expect(line).toContainText(`سُلّم باليد ${stamp}`);
    await expect(line).toContainText('سجّله');
    await expect(line).toContainText(sent.recordedByName ?? '');
    await expect(line).toContainText(A_PDF.name);

    // The stored file comes back.
    const download = page.waitForEvent('download');
    await page.getByTestId(`rr-submission-paper-${sent.id}`).click();
    await expectAFile(await download, 'the paper of what was sent');

    // Leave and come back: it is still there.
    await page.reload();
    await settleLive(page);
    await expect(line).toContainText(`سُلّم باليد ${stamp}`);

    // The manager reads the same list and is offered no act on it.
    await signInLive(page, 'manager');
    await openScreen(page, 'submissions');
    await expect(line).toBeVisible();
    for (const kind of KINDS) {
      await expectAbsentWithin(
        page.locator(`[data-submission="${kind}"]`),
        (card) => card.getByTestId(`rr-submission-record-${kind}`),
      );
    }
    await expectAbsentWithin(page.getByTestId('rr-year-end'), (block) =>
      block.getByTestId('rr-year-end-save'),
    );

    // Sales holds none of the six codes: no door, and the address answers with the refusal that
    // names what the permission is for.
    await signInLive(page, 'sales');
    const salesRail = page.locator('[data-app-rail]');
    await expect(salesRail).toBeVisible({ timeout: 20_000 });
    await expect(salesRail.locator(`a[href="${SCREEN}"]`)).toHaveCount(0);
    await page.goto(SCREEN);
    await settleLive(page);
    await expect(page.getByTestId('regulator-returns-refused')).toContainText(
      'عرض ما يُقدَّم للبنك المركزي',
    );
    await expectAbsentWithin(page.locator('main'), (main) =>
      main.locator('[role="tab"]'),
    );
  });

  test('item 9 — the yearly statement: the layout is said to be ours, an insurer row opens the records it counted, Excel and PDF download, and its figures equal the existing reports', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'manager');
    await openScreen(page, 'statement');

    const statement = (
      await getJson<StatementBody>('manager', '/brokerage-statement')
    ).body;
    expect(
      statement.byInsurer.length,
      'the demo office has contracts in its newest year',
    ).toBeGreaterThan(0);

    const tab = page.getByTestId('rr-statement');
    await expect(tab.getByTestId('rr-statement-layout')).toContainText(
      statement.layoutNotice,
    );
    for (const figure of [
      'rr-total-contracts',
      'rr-total-premium',
      'rr-total-commission',
      'rr-total-insurers',
    ]) {
      await expect(tab.getByTestId(figure)).toBeVisible();
    }

    // One insurer's row opens the records it counted: as many contracts as the row says.
    const first = statement.byInsurer[0];
    const row = tab.locator(`[data-insurer-row="${first.insurerId}"]`);
    await expect(row).toBeVisible();
    const rowCount = (await row.locator('td').nth(1).innerText()).trim();
    const opened = (
      await getJson<RecordsBody>(
        'manager',
        `/brokerage-statement/records?year=${statement.year}&insurerId=${first.insurerId}`,
      )
    ).body;
    await tab.getByTestId(`rr-open-insurer-${first.insurerId}`).click();
    const panel = page.getByTestId('rr-records-panel');
    await expect(panel).toBeVisible();
    await expect(
      panel.getByTestId('rr-records-contracts').locator('dd'),
    ).toHaveText(rowCount);
    await expect(panel.locator('[data-record]')).toHaveCount(
      opened.records.length,
    );
    await expect(
      panel
        .locator('[data-record]')
        .filter({ hasNot: page.locator('[data-not-a-contract]') }),
    ).toHaveCount(first.contracts);
    await panel.locator('[data-side-panel-close]').click();
    await expect(panel).toBeHidden();

    // The two files.
    const excel = page.waitForEvent('download');
    await tab.getByTestId('rr-statement-xlsx').click();
    await expectAFile(await excel, 'the statement as Excel');
    const pdf = page.waitForEvent('download');
    await tab.getByTestId('rr-statement-pdf').click();
    await expectAFile(await pdf, 'the statement as PDF');

    /*
     * THE EQUALITY — the same one `apps/api/test/module-12.e2e-spec.ts` asserts on its fixture,
     * here on the demo office's own book, with the manager's one token (the manager holds the
     * statement's read code and both reports' codes). Summed over EVERY year the statement has:
     *
     *   · contracts and premium per insurer  =  GET /portfolio-analysis `byInsurer`
     *                                           (policyCount, totalIssuedPremiumJod);
     *   · contracts and premium per line     =  GET /portfolio-analysis `byLine`;
     *   · commission earned, whole book      =  GET /financial-report/summary `commission.earned`;
     *   · commission earned per insurer      =  its `commission.byInsurer[].earned`.
     *
     * Two companies that share one name are one key in the portfolio report, so both sides are
     * added up by name before they are compared.
     */
    const api = await apiFor('manager');
    try {
      const all: StatementBody[] = [];
      for (const year of statement.years) {
        const res = await api.get(`/brokerage-statement?year=${year}`);
        expect(res.status()).toBe(200);
        all.push((await res.json()) as StatementBody);
      }
      const portfolioRes = await api.get('/portfolio-analysis');
      expect(portfolioRes.status()).toBe(200);
      const portfolio = (await portfolioRes.json()) as {
        byInsurer: Breakdown[];
        byLine: Breakdown[];
      };
      const financeRes = await api.get('/financial-report/summary');
      expect(financeRes.status()).toBe(200);
      const finance = (await financeRes.json()) as {
        commission: {
          earned: string;
          byInsurer: { insurerId: string; earned: string }[];
        };
      };

      const mineByInsurer = new Map<string, Tally>();
      const mineByLine = new Map<string, Tally>();
      for (const s of all) {
        for (const r of s.byInsurer) {
          add(mineByInsurer, r.insurerName, r.contracts, r.premium);
        }
        for (const r of s.byLine)
          add(mineByLine, r.line, r.contracts, r.premium);
      }
      expect(
        withContracts(mineByInsurer),
        'contracts and premium by insurer equal the portfolio analysis',
      ).toEqual(withContracts(fromPortfolio(portfolio.byInsurer)));
      expect(
        withContracts(mineByLine),
        'contracts and premium by line equal the portfolio analysis',
      ).toEqual(withContracts(fromPortfolio(portfolio.byLine)));

      expect(
        all.reduce((sum, s) => sum + fils(s.totals.commissionEarned), 0),
        'commission earned over every year equals the financial report',
      ).toBe(fils(finance.commission.earned));
      for (const theirs of finance.commission.byInsurer) {
        const mine = all
          .flatMap((s) => s.byInsurer)
          .filter((r) => r.insurerId === theirs.insurerId)
          .reduce((sum, r) => sum + fils(r.commissionEarned), 0);
        expect(mine, `commission of insurer ${theirs.insurerId}`).toBe(
          fils(theirs.earned),
        );
      }
    } finally {
      await api.dispose();
    }
  });

  test('item 10 — fewer than three insurers or concentration: the count and each share, the percentage is the office’s own and is set through the panel, reasons are written with who and when, and the percentage is cleared', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'compliance');
    await openScreen(page, 'concentration');
    const tab = page.getByTestId('rr-concentration');
    const read = async () =>
      (
        await getJson<ConcentrationBody>(
          'compliance',
          '/brokerage-statement/concentration',
        )
      ).body;
    const start = await read();
    test.skip(
      start.insurers.length === 0,
      `the demo office dealt with no insurer in ${start.year}, so no share exists to be judged against a percentage`,
    );

    // The count, and a row for each insurer's share (the first eight are drawn).
    await expect(tab.getByTestId('rr-insurer-count')).toContainText(
      String(start.insurerCount),
    );
    await expect(tab.locator('[data-share-row]')).toHaveCount(
      Math.min(start.insurers.length, 8),
    );
    await expect(
      tab.locator(`[data-share-row="${start.insurers[0].insurerId}"]`),
    ).toBeVisible();

    // The office's own percentage, through the panel: empty is refused by the form; 1 is saved,
    // and the screen says whose figure it is.
    const panel = page.getByTestId('rr-concentration-panel');
    await tab.getByTestId('rr-threshold-open').click();
    await expect(panel).toContainText('التعليمات لا تذكر نسبة');
    await panel.getByTestId('rr-field-percent').fill('');
    await panel.getByTestId('rr-threshold-save').click();
    await expect(panel.locator('[data-field-error]').first()).toBeVisible();
    await panel.getByTestId('rr-field-percent').fill('1');
    await panel.getByTestId('rr-threshold-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(tab.getByTestId('rr-concentration-message')).toBeVisible();
    await expect(tab.getByTestId('rr-threshold')).toContainText(
      'هذه نسبة وضعها المكتب لنفسه، وليست من التعليمات',
    );

    // Against 1% the largest share is concentration, so the reasons are asked for.
    await expect(tab.getByTestId('rr-concentrated')).toBeVisible();
    await expect(tab.getByTestId('rr-reasons-asked')).toBeVisible();

    // Reasons: fewer than ten characters is refused by the form; a full sentence is kept with
    // who wrote it and when.
    const reason = `أغلب عملاء المكتب من قطاع واحد (سبب تجريبي ${stamp}).`;
    await tab.getByTestId('rr-reason-open').click();
    await expect(panel).toBeVisible();
    await panel.getByTestId('rr-field-reason').fill('قصير');
    await panel.getByTestId('rr-reason-save').click();
    await expect(panel.locator('[data-field-error]').first()).toBeVisible();
    await panel.getByTestId('rr-field-reason').fill(reason);
    await panel.getByTestId('rr-reason-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    const written = (await read()).reasons.find((r) => r.reason === reason);
    expect(written, 'the reason is on the office’s record').toBeDefined();
    expect(written?.writtenByName, 'the reason names its writer').toBeTruthy();
    const card = tab.locator(`[data-reason="${written?.id ?? ''}"]`);
    await expect(card).toContainText(reason);
    await expect(card).toContainText('كتبها');
    await expect(card).toContainText(written?.writtenByName ?? '');

    // Cleared: with no percentage nothing is judged concentrated, and the screen says so.
    await tab.getByTestId('rr-threshold-open').click();
    await panel.getByTestId('rr-threshold-clear').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(tab.getByTestId('rr-threshold')).toContainText(
      'لم يضع المكتب نسبة بعد',
    );
    await expectAbsentWithin(tab, (t) => t.getByTestId('rr-concentrated'));
    expect((await read()).thresholdPercent).toBeNull();

    // The demo office's own 50 goes back, through the same panel, so the next act and the
    // pictures meet the office as the seed left it.
    await tab.getByTestId('rr-threshold-open').click();
    await panel.getByTestId('rr-field-percent').fill('50');
    await panel.getByTestId('rr-threshold-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect((await read()).thresholdPercent).toBe(50);
  });

  test('item 11 — a licensed line with no business: the licensed lines with their last contract and months idle, the legal figure and its article, geographic branches as information only, and no act', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openScreen(page, 'idle-lines');
    const body = (
      await getJson<IdleBody>('manager', '/regulator-submissions/idle-lines')
    ).body;
    expect(body.licence, 'the demo office has a licence').not.toBeNull();
    expect(body.figure, 'the legal period is in the register').not.toBeNull();
    expect(
      body.lines.length,
      'the demo licence names its lines',
    ).toBeGreaterThan(0);

    const tab = page.getByTestId('rr-idle');
    await expect(tab.getByTestId('rr-idle-hint')).toContainText(
      'وليس فرعاً جغرافياً',
    );
    await expect(tab.getByTestId('rr-idle-licence')).toContainText(
      body.licence?.licenseNumber ?? '',
    );

    // The legal figure, by its code, with its number and the article the api sends.
    const figure = tab.getByTestId('rr-idle-figure');
    await expect(figure).toHaveAttribute(
      'data-figure',
      body.figure?.code ?? '',
    );
    await expect(figure).toContainText(String(body.figure?.value ?? ''));
    if (body.figure?.article) {
      await expect(figure).toContainText(body.figure.article);
    }

    // The first licensed line: its last contract, the months without one, and where it stands.
    const first = body.lines[0];
    const row = tab.locator(`[data-idle-line="${first.scopeLineId}"]`);
    await expect(row).toBeVisible();
    if (first.lastContractOn === null) {
      await expect(row).toContainText('لا عقد منذ الترخيص');
    }
    await expect(row).toContainText(
      first.monthsIdle === null ? 'لا تُحسب' : String(first.monthsIdle),
    );
    const state = first.reachedLegalPeriod
      ? { key: 'reached', words: 'بلغ المدة' }
      : first.alert
        ? { key: 'alert', words: 'تنبيه: اقترب من المدة' }
        : { key: 'within', words: 'ضمن المدة' };
    await expect(row.locator(`[data-idle-state="${state.key}"]`)).toContainText(
      state.words,
    );

    // Geographic branches: listed, and said to be information only.
    const branches = tab.getByTestId('rr-idle-branches');
    await expect(branches).toContainText('هذه القائمة للعلم فقط');
    if (body.branches.length > 0) {
      await expect(
        branches.locator(`[data-branch="${body.branches[0].branchId}"]`),
      ).toBeVisible();
    }

    // Read-only: the tab holds no form and no box to write in.
    await expectAbsentWithin(tab, (t) =>
      t.locator('form, input, textarea, select'),
    );
  });

  test('item 12 — an insurer’s violation: an on-time notice is refused in Arabic inside the panel, a late one is recorded unreported, the day the Central Bank was told is recorded with its paper, and a day before the office knew is refused', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'compliance');
    await openScreen(page, 'violations');
    const tab = page.getByTestId('rr-violations');
    const read = async () =>
      (await getJson<ViolationsBody>('compliance', '/insurer-violations')).body;
    const before = await read();
    expect(
      before.noticeFigure,
      'the renewal-notice figure is in the register — without it no notice is judged on time',
    ).not.toBeNull();
    await expect(tab.getByTestId('rr-notice-figure')).toContainText(
      String(before.noticeFigure?.value ?? ''),
    );
    const insurers = (
      await getJson<{ id: string }[]>(
        'compliance',
        '/insurer-violations/insurers',
      )
    ).body;
    expect(insurers.length, 'the office has insurers').toBeGreaterThan(0);

    const event = `وصل إشعار التجديد متأخراً (مثال تجريبي ${stamp}).`;
    await tab.getByTestId('rr-violation-new').click();
    const panel = page.getByTestId('rr-violation-panel');
    await expect(panel).toBeVisible();

    // Empty: refused by the form, the company's own box included.
    await panel.getByTestId('rr-violation-save').click();
    await expect(
      panel.getByTestId('rr-field-insurer-box').locator('[data-field-error]'),
    ).toBeVisible();

    await (
      await openDropdown(panel.getByTestId('rr-field-insurer'))
    )
      .locator(`[data-pick-option="${insurers[0].id}"]`)
      .click();
    await panel
      .getByTestId('rr-field-kind')
      .selectOption('LATE_RENEWAL_NOTICE');
    await panel.getByTestId('rr-field-event').fill(event);
    await fillDate(panel, 'rr-field-noticeReceivedOn', day(-1));
    await fillDate(panel, 'rr-field-knownOn', day(-1));

    // ON TIME — ninety-one days before the contract ends: the api refuses it, and the refusal is
    // drawn in Arabic inside the open panel, with everything typed still there.
    await fillDate(panel, 'rr-field-contractEndsOn', day(90));
    await panel.getByTestId('rr-violation-save').click();
    await expect(panel.locator('[data-side-panel-error]')).toContainText(
      'فليس إشعاراً متأخراً',
    );
    await expect(panel.getByTestId('rr-field-event')).toHaveValue(event);
    expect((await read()).violations).toHaveLength(before.violations.length);

    // LATE — twenty-one days before the contract ends, fewer than the figure: recorded.
    expect(before.noticeFigure?.value ?? 0).toBeGreaterThan(21);
    await fillDate(panel, 'rr-field-contractEndsOn', day(20));
    await panel.getByTestId('rr-violation-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(tab.getByTestId('rr-violations-message')).toBeVisible();

    const known = new Set(before.violations.map((v) => v.id));
    const added = (await read()).violations.filter((v) => !known.has(v.id));
    expect(added, 'one new violation').toHaveLength(1);
    const violation = added[0];
    expect(violation.reportedOn).toBeNull();
    const card = tab.locator(`[data-violation="${violation.id}"]`);
    await expect(card).toContainText(event);
    await expect(
      card.locator('[data-violation-kind="LATE_RENEWAL_NOTICE"]'),
    ).toBeVisible();
    await expect(card.locator('[data-reported="no"]')).toBeVisible();
    await expect(card.locator('[data-notice-days="21"]')).toBeVisible();
    await expect(tab.getByTestId('rr-violations-unreported')).toBeVisible();

    // A report day before the day the office knew: the box refuses it and nothing is sent …
    await card.getByTestId(`rr-violation-report-${violation.id}`).click();
    await expect(panel).toBeVisible();
    await fillDate(panel, 'rr-field-reportedOn', day(-5));
    await panel.getByTestId('rr-violation-save').click();
    await expect(panel.locator('[data-field-error]').first()).toBeVisible();
    await expect(panel).toBeVisible();
    // … and the route refuses the same request by name, which no screen can send.
    const api = await apiFor('compliance');
    try {
      const res = await api.post(`/insurer-violations/${violation.id}/report`, {
        multipart: { reportedOn: day(-5), file: A_PDF },
      });
      expect(res.status()).toBe(422);
      expect(((await res.json()) as { code: string }).code).toBe(
        'INSURER_VIOLATION_REPORTED_BEFORE_KNOWN',
      );
    } finally {
      await api.dispose();
    }

    // The day the Central Bank was told, with its paper.
    await fillDate(panel, 'rr-field-reportedOn', day(-1));
    await panel.getByTestId('rr-field-paper').setInputFiles(A_PDF);
    await panel.getByTestId('rr-violation-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(card.locator('[data-reported="yes"]')).toBeVisible();
    await expect(
      card.locator(`[data-report-line="${violation.id}"]`),
    ).toBeVisible();
    await expectAbsentWithin(card, (c) =>
      c.getByTestId(`rr-violation-report-${violation.id}`),
    );

    // The paper comes back.
    const download = page.waitForEvent('download');
    await card.getByTestId(`rr-violation-paper-${violation.id}`).click();
    await expectAFile(await download, 'the paper sent to the Central Bank');

    // Leave and come back: reported, and still there.
    await page.reload();
    await settleLive(page);
    await openTab(page, 'violations');
    await expect(card.locator('[data-reported="yes"]')).toBeVisible();
  });
});

interface Breakdown {
  key: string;
  policyCount: number;
  totalIssuedPremiumJod: string | null;
}
interface Tally {
  contracts: number;
  premiumFils: number;
}

function add(
  into: Map<string, Tally>,
  key: string,
  contracts: number,
  premium: string | null,
): void {
  const held = into.get(key) ?? { contracts: 0, premiumFils: 0 };
  held.contracts += contracts;
  held.premiumFils += fils(premium);
  into.set(key, held);
}

function fromPortfolio(rows: Breakdown[]): Map<string, Tally> {
  const out = new Map<string, Tally>();
  for (const row of rows) {
    add(out, row.key, row.policyCount, row.totalIssuedPremiumJod);
  }
  return out;
}

/** Sorted by name, and a name with no contract at all is on neither side of the comparison. */
function withContracts(rows: Map<string, Tally>): [string, Tally][] {
  return [...rows.entries()]
    .filter(([, tally]) => tally.contracts > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
