import { expect, test } from '@playwright/test';
import { expectNone } from '../support/anchored';
import { day } from '../support/claims-live';
import { liveStackReason, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  aNewCompany,
  ask,
  read,
  send,
  type LiveCompany,
} from '../support/module-7-live';
import {
  aPolicyInForce,
  fils,
  invoiceOf,
  open,
  refused,
  saved,
  theLawSays,
  trustAccount,
} from '../support/module-8-live';
import {
  accountOf,
  accountsNow,
  CHART_WITH_MISTAKES,
  comesDown,
  EXAMPLE_CHART,
  EXAMPLE_OPENING,
  heldOn,
  OPENING_WITH_MISTAKES,
  setTheOtherRules,
  shoot,
  trialNow,
  waitingNow,
} from '../support/module-14-live';

/**
 * MODULE 14 — the double-entry ledger, from an office with no account to its final accounts, on the real
 * api: one act per numbered item. ⛔ No request is intercepted. Serial: each act stands on the one before.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const THIS_YEAR = Number(day(0).slice(0, 4));
const LAST_YEAR = THIS_YEAR - 1;

let company: LiveCompany;
let rentRequest = '';

interface LiveEntry {
  id: string;
  year: number;
  sequence: number;
  series: string;
  kind: string;
  eventKind: string | null;
  sourceId: string | null;
  entryDate: string;
  total: string;
  reversedBy: { id: string } | null;
}
const entriesOf = async (query: string) =>
  (
    await read<{ items: LiveEntry[] }>(
      'finance',
      `/ledger/entries?pageSize=200&${query}`,
    )
  ).items;

test.describe('live — module 14: the double-entry ledger', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    await theLawSays('REMITTANCE_TO_INSURER', 7);
    company = await aNewCompany(`شركة الدفتر ${STAMP} للتجارة`);
  });

  test('item 1 — no chart is planted: the office begins with none, a file with a mistake adds nothing and names each, and a whole one enters', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    expect(await accountsNow(), 'an office begins with no account').toEqual([]);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/ledger/setup');
    await expect(page.getByTestId('ledger-chart-empty')).toBeVisible();
    await shoot(page, 'an-office-with-no-accounts');

    await page.getByTestId('chart-import').click();
    const panel = page.getByTestId('ledger-chart-panel');
    await comesDown(page, 'chart-template');
    await panel.getByTestId('chart-file').setInputFiles(CHART_WITH_MISTAKES);
    await panel.getByTestId('chart-import-send').click();
    await expect(panel.locator('[data-refused]')).toHaveCount(3);
    await expect(
      panel.locator('[data-refused="4"] [data-problem]').first(),
    ).toBeVisible();
    await shoot(page, 'a-chart-file-with-mistakes');
    expect(await accountsNow(), 'nothing of it was taken').toEqual([]);

    await panel.getByTestId('chart-file').setInputFiles(EXAMPLE_CHART);
    await saved(page, 'ledger-chart-panel', 'chart-import-send');
    await expect(page.locator('[data-chart-account="1100"]')).toBeVisible();
    expect(await accountsNow()).toHaveLength(25);
    await shoot(page, 'the-chart-of-accounts');

    // One typed by hand: refused empty, refused with a number that is taken, then saved.
    await page.getByTestId('chart-new').click();
    await panel.getByTestId('chart-save').click();
    await refused(page, panel.getByTestId('chart-code'));
    await panel.getByTestId('chart-code').fill('5100');
    await panel.getByTestId('chart-kind').selectOption('EXPENSE');
    await panel.getByTestId('chart-name-ar').fill('مصروف الكهرباء');
    await panel.getByTestId('chart-save').click();
    await expect(panel.getByRole('alert').first()).toBeVisible();
    await panel.getByTestId('chart-code').fill('5400');
    await panel
      .getByTestId('chart-parent')
      .selectOption((await accountOf('5000')).id);
    await saved(page, 'ledger-chart-panel', 'chart-save');
    await page.reload();
    await expect(page.locator('[data-chart-account="5400"]')).toContainText(
      'مصروف الكهرباء',
    );
    // Never used, so it may be deleted.
    await page.locator('[data-edit-account="5400"]').click();
    await panel.getByTestId('chart-delete').click();
    await expectNone(
      page.locator('[data-chart-account="5400"]'),
      page.getByTestId('ledger-chart'),
    );
  });

  test('item 2 — a movement with no rule waits in sight and the statements say how many; the rule is set once and what waited is posted', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const { policyId } = await aPolicyInForce(
      company,
      'مستودع الدفتر',
      '1000.000',
    );
    const invoice = await send<{ id: string }>('finance', '/invoices', {
      policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(20),
    });
    const before = await waitingNow();
    expect(before.counts.NO_RULE).toBeGreaterThan(0);

    await signInLive(page, 'finance');
    await throughTheRail(page, '/ledger');
    await page.locator('[role="tab"][data-tab="waiting"]').click();
    const row = page.locator('[data-waiting="INVOICE_ISSUED"]').first();
    await expect(row).toHaveAttribute('data-reason', 'NO_RULE');
    await shoot(page, 'movements-with-no-account');
    await open(page, '/ledger/reports?tab=trial');
    await expect(page.getByTestId('ledger-still-waiting')).toContainText(
      String(before.total),
    );

    // From the movement to the rule it waits for.
    await open(page, '/ledger?tab=waiting');
    await page
      .locator('[data-waiting="INVOICE_ISSUED"] [data-set-rule]')
      .first()
      .click();
    const panel = page.getByTestId('ledger-rule-panel');
    for (const [i, part] of ['PREMIUM', 'TAX', 'FEES'].entries()) {
      await page.locator(`[data-edit-rule="INVOICE_ISSUED.${part}"]`).click();
      if (i === 0) {
        await panel.getByTestId('rule-save').click();
        await refused(page, panel.getByTestId('rule-debit'));
      }
      await panel
        .getByTestId('rule-debit')
        .selectOption((await accountOf('1300')).id);
      await panel
        .getByTestId('rule-credit')
        .selectOption((await accountOf('2100')).id);
      if (i === 0) await shoot(page, 'where-a-movement-goes');
      await saved(page, 'ledger-rule-panel', 'rule-save');
    }
    const posted = await entriesOf('eventKind=INVOICE_ISSUED');
    expect(posted.some((e) => e.sourceId === invoice.id)).toBe(true);
    await setTheOtherRules();
    const after = await waitingNow();
    expect(after.counts.NO_RULE, 'nothing waits for a rule any more').toBe(0);
    await page.reload();
    await shoot(page, 'the-posting-rules');
  });

  test('items 2 · 5 — a commission waits for the office’s financial year and its basis, declared once', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    expect((await waitingNow()).counts.NO_YEAR).toBeGreaterThan(0);
    await signInLive(page, 'finance');
    await open(page, '/ledger/setup?tab=periods');
    const panel = page.getByTestId('ledger-period-panel');
    for (const year of [LAST_YEAR, THIS_YEAR]) {
      await page.getByTestId('ledger-declare-year').click();
      if (year === LAST_YEAR) {
        await panel.getByTestId('ledger-year-save').click();
        await expect(
          panel.locator('[aria-invalid="true"]').first(),
        ).toBeVisible();
      }
      await panel
        .getByTestId('ledger-year-starts')
        .fill(`${String(year)}-01-01`);
      await panel.getByTestId('ledger-year-ends').fill(`${String(year)}-12-31`);
      await panel.getByTestId('ledger-year-basis').selectOption('EARNED');
      if (year === LAST_YEAR) await shoot(page, 'a-financial-year');
      await saved(page, 'ledger-period-panel', 'ledger-year-save');
      await expect(
        page.locator(`[data-ledger-year="${String(year)}-12-31"]`),
      ).toBeVisible();
    }
    // A year that touches a declared one is refused by name.
    expect(
      (
        await ask('finance', '/ledger/years', {
          startsOn: `${String(THIS_YEAR)}-06-01`,
          endsOn: `${String(THIS_YEAR + 1)}-05-31`,
          commissionBasis: 'RECEIVED',
        })
      ).code,
    ).toBe('LEDGER_YEAR_OVERLAPS');
    expect((await waitingNow()).counts.NO_YEAR).toBe(0);
    await shoot(page, 'the-years-and-months');
  });

  test('item 3 — the same money through the office and straight to the insurer is two correct entries; one is corrected only by an opposite and a new one', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const { policyId } = await aPolicyInForce(
      company,
      'مستودع الدفتر الثاني',
      '1000.000',
    );
    const made = await send<{ id: string }>('finance', '/invoices', {
      policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      instalments: [
        { amount: '590.000', dueDate: day(0) },
        { amount: '590.000', dueDate: day(30) },
      ],
    });
    const { instalments } = await invoiceOf(made.id);
    // The rule is wrong: what reaches the trust account is written on the office's own bank.
    const rule = '/ledger/rules/PREMIUM_RECEIVED/TO_TRUST';
    const [trust, bank, customers] = await Promise.all(
      ['1100', '1200', '1300'].map(accountOf),
    );
    const goesTo = (debit: { id: string }) =>
      send(
        'finance',
        rule,
        { debitAccountId: debit.id, creditAccountId: customers.id },
        'put',
      );
    await goesTo(bank);
    const trustBefore = await heldOn('1100');
    const bankBefore = await heldOn('1200');
    const owedBefore = await heldOn('2100');
    await send('finance', `/invoices/${made.id}/receipt`, {
      instalmentId: instalments[0].id,
      amount: '590.000',
      method: 'bank_transfer',
      reference: `M14-IN-${STAMP}`,
      receivedAt: day(0),
    });
    expect((await heldOn('1200')) - bankBefore).toBe(590_000);
    expect(await heldOn('2100')).toBe(owedBefore);

    await signInLive(page, 'finance');
    await throughTheRail(page, '/ledger');
    await page
      .getByTestId('ledger-event-kind')
      .selectOption('PREMIUM_RECEIVED');
    const [entry] = await entriesOf('eventKind=PREMIUM_RECEIVED');
    await page.locator(`[data-open-entry="${entry.id}"]`).click();
    const panel = page.getByTestId('ledger-entry-panel');
    await expect(panel.locator('[data-line="1200"]')).toContainText('590.000');
    await expect(panel.locator('[data-line="1300"]')).toContainText('590.000');
    await shoot(page, 'an-entry-and-its-two-sides');

    // The rule is put right for what comes after; what was posted by it is reversed by two people.
    await goesTo(trust);
    expect((await heldOn('1200')) - bankBefore, 'nothing is rewritten').toBe(
      590_000,
    );
    await panel.getByTestId('ledger-reversal-open').click();
    await panel.getByTestId('ledger-reversal-submit').click();
    await refused(page, panel.getByTestId('ledger-reversal-day'));
    await panel.getByTestId('ledger-reversal-day').fill(day(0));
    await panel
      .getByTestId('ledger-reversal-reason')
      .fill('قُيّد على حساب بنك غير الذي وصله المال (تجريبي)');
    await shoot(page, 'an-entry-is-asked-to-be-reversed');
    await panel.getByTestId('ledger-reversal-submit').click();
    await expect(page.getByTestId('ledger-reversal-waits')).toBeVisible();

    await signInLive(page, 'manager');
    await open(page, '/ledger?tab=requests');
    const asked = page
      .locator('[data-ledger-request]')
      .filter({ hasText: 'قُيّد على حساب بنك غير الذي وصله المال' });
    await asked.locator('[data-decide="APPROVED"]').click();
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    const now = await read<LiveEntry>('finance', `/ledger/entries/${entry.id}`);
    expect(now.reversedBy).not.toBeNull();
    // The opposite one stands beside it, and the movement is posted again by the rule as it is now.
    expect((await heldOn('1200')) - bankBefore).toBe(0);
    expect((await heldOn('1100')) - trustBefore).toBe(590_000);
    // The numbers go on with no gap.
    for (const series of ['GENERAL', 'LIFE']) {
      const numbers = (await entriesOf(`series=${series}`))
        .filter((e) => e.year === THIS_YEAR)
        .map((e) => e.sequence)
        .sort((a, b) => a - b);
      if (numbers.length > 0 && numbers.length < 200)
        expect(numbers, series).toEqual(numbers.map((_, i) => i + 1));
    }
  });

  test('item 4 — rent and salaries are written by hand: an entry that does not balance is not sent, whoever wrote it does not approve it, and another does', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    await open(page, '/ledger?tab=requests');
    await page.getByTestId('ledger-write-entry').click();
    const panel = page.getByTestId('ledger-request-panel');
    await panel.getByTestId('ledger-entry-submit').click();
    await refused(page, panel.getByTestId('ledger-entry-series'));
    await panel.getByTestId('ledger-entry-series').selectOption('GENERAL');
    // Dated in the year that is closed below, so its statements have a figure.
    await panel
      .getByTestId('ledger-entry-day')
      .fill(`${String(LAST_YEAR)}-12-20`);
    await panel
      .getByTestId('ledger-entry-description')
      .fill(`إيجار المكتب عن كانون الأول ${STAMP}`);
    await panel
      .getByTestId('entry-account-1')
      .selectOption((await accountOf('5100')).id);
    await panel.getByTestId('entry-debit-1').fill('450');
    await panel
      .getByTestId('entry-account-2')
      .selectOption((await accountOf('1200')).id);
    await panel.getByTestId('entry-credit-2').fill('440');
    await expect(panel.getByTestId('ledger-entry-sums')).toHaveAttribute(
      'data-balances',
      'no',
    );
    await panel.getByTestId('ledger-entry-submit').click();
    await expect(panel.getByRole('alert').first()).toBeVisible();
    await shoot(page, 'an-entry-that-does-not-balance');
    await panel.getByTestId('entry-credit-2').fill('450');
    await saved(page, 'ledger-request-panel', 'ledger-entry-submit');
    const mine = page
      .locator('[data-ledger-request]')
      .filter({ hasText: STAMP });
    await expect(mine).toBeVisible();
    rentRequest = (await mine.getAttribute('data-ledger-request'))!;
    // Whoever holds only the writing is offered no answer.
    await expectNone(mine.locator('[data-decide]'), mine);
    const rentBefore = await heldOn('5100');

    await signInLive(page, 'manager');
    await throughTheRail(page, '/ledger');
    await page.locator('[role="tab"][data-tab="requests"]').click();
    const theirs = page.locator(`[data-ledger-request="${rentRequest}"]`);
    await shoot(page, 'an-entry-waits-for-a-second-person');
    await theirs.locator('[data-decide="REFUSED"]').click();
    await panel.getByTestId('ledger-decide-submit').click();
    await refused(page, panel.getByTestId('ledger-decision-reason'));
    await page.keyboard.press('Escape');
    await theirs.locator('[data-decide="APPROVED"]').click();
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    expect(
      (await heldOn('5100')) - rentBefore,
      'a new entry moves the statement',
    ).toBe(450_000);
    // Two people at once: the second answer is told it was answered.
    expect(
      (
        await ask('manager', `/ledger/requests/${rentRequest}/decision`, {
          decision: 'APPROVED',
        })
      ).code,
    ).toBe('LEDGER_REQUEST_ALREADY_ANSWERED');
  });

  test('decision 252/9 — the balances the office begins with come from Excel: a file with mistakes names each line, a whole one waits for a second person, and it stands once', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const [bank, capital] = [await heldOn('1200'), await heldOn('3100')];
    await signInLive(page, 'finance');
    await throughTheRail(page, '/ledger/setup');
    await page.getByTestId('chart-to-opening').click();
    const panel = page.getByTestId('ledger-request-panel');
    await comesDown(page, 'opening-template');
    await panel.getByTestId('opening-send').click();
    await refused(page, panel.getByTestId('opening-day'));
    await panel.getByTestId('opening-series').selectOption('GENERAL');
    await panel.getByTestId('opening-day').fill(`${String(LAST_YEAR)}-01-01`);
    await panel
      .getByTestId('opening-file')
      .setInputFiles(OPENING_WITH_MISTAKES);
    await panel.getByTestId('opening-send').click();
    await expect(panel.locator('[data-refused]')).toHaveCount(3);
    await shoot(page, 'opening-balances-with-mistakes');
    await panel.getByTestId('opening-file').setInputFiles(EXAMPLE_OPENING);
    await saved(page, 'ledger-request-panel', 'opening-send');
    const waits = page
      .locator('[data-request-kind="OPENING"]')
      .filter({ hasText: '50,000.000' });
    await expect(waits).toBeVisible();
    await expectNone(waits.locator('[data-decide]'), waits);
    expect(await heldOn('1200'), 'nothing is posted yet').toBe(bank);

    await signInLive(page, 'manager');
    await throughTheRail(page, '/ledger');
    await page.locator('[role="tab"][data-tab="requests"]').click();
    await shoot(page, 'opening-balances-wait-for-a-second-person');
    await waits.locator('[data-decide="APPROVED"]').click();
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    expect((await heldOn('1200')) - bank).toBe(42_000_000);
    expect((await heldOn('3100')) - capital).toBe(-50_000_000);

    // Once for this type of insurance: the screen says so, and the form stays as it was written.
    await signInLive(page, 'finance');
    await open(page, '/ledger?tab=requests&write=opening');
    await panel.getByTestId('opening-series').selectOption('GENERAL');
    await panel.getByTestId('opening-day').fill(`${String(LAST_YEAR)}-01-01`);
    await panel.getByTestId('opening-file').setInputFiles(EXAMPLE_OPENING);
    await panel.getByTestId('opening-send').click();
    await expect(panel.getByRole('alert').first()).toBeVisible();
    expect((await heldOn('1200')) - bank).toBe(42_000_000);
  });

  test('decision 252/11 — one expense of both types is written once with a percentage, and the system writes the two entries', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'finance');
    await open(page, '/ledger?tab=requests');
    await page.getByTestId('ledger-write-entry').click();
    const panel = page.getByTestId('ledger-request-panel');
    const text = `رواتب مشتركة بين الحياة والعام ${STAMP}`;
    await panel.getByTestId('ledger-entry-series').selectOption('SHARED');
    await panel
      .getByTestId('ledger-entry-day')
      .fill(`${String(LAST_YEAR)}-12-21`);
    await panel.getByTestId('ledger-entry-description').fill(text);
    await panel
      .getByTestId('entry-account-1')
      .selectOption((await accountOf('5200')).id);
    await panel.getByTestId('entry-debit-1').fill('1000');
    await panel
      .getByTestId('entry-account-2')
      .selectOption((await accountOf('1200')).id);
    await panel.getByTestId('entry-credit-2').fill('1000');
    await panel.getByTestId('ledger-entry-submit').click();
    await refused(page, panel.getByTestId('ledger-entry-percent'));
    await panel.getByTestId('ledger-entry-percent').fill('30');
    await expect(panel.getByTestId('ledger-entry-shares')).toContainText(
      '300.000',
    );
    await expect(panel.getByTestId('ledger-entry-shares')).toContainText(
      '700.000',
    );
    await shoot(page, 'an-expense-of-both-types');
    await saved(page, 'ledger-request-panel', 'ledger-entry-submit');

    await signInLive(page, 'manager');
    await open(page, '/ledger?tab=requests');
    const asked = page
      .locator('[data-ledger-request]')
      .filter({ hasText: text });
    await asked.locator('[data-decide="APPROVED"]').click();
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    for (const [series, total] of [
      ['GENERAL', '700.000'],
      ['LIFE', '300.000'],
    ]) {
      const mine = (await entriesOf(`series=${series}`)).filter(
        (e) => e.entryDate === `${String(LAST_YEAR)}-12-21`,
      );
      expect(
        mine.map((e) => e.total),
        series,
      ).toEqual([total]);
    }
  });

  test('item 6 — the trial balance, the income statement, the balance sheet and one account are added up from the entries, open them, and come down as files', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    expect((await trialNow()).balances).toBe(true);
    await signInLive(page, 'finance');
    await throughTheRail(page, '/ledger/reports');
    for (const [tab, report] of [
      ['trial', 'trial-balance'],
      ['income', 'income-statement'],
      ['balance', 'balance-sheet'],
    ]) {
      await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
      await expect(page.getByTestId(`ledger-${report}`)).toBeVisible();
      await shoot(page, `report-${report}`);
      for (const format of ['xlsx', 'pdf'])
        expect(await comesDown(page, `ledger-${report}-${format}`)).toMatch(
          new RegExp(`\\.${format}$`),
        );
    }
    // A figure opens its entries.
    await page.locator('[role="tab"][data-tab="trial"]').click();
    await page
      .locator('[data-trial="1100"] [data-account="1100"]')
      .last()
      .click();
    const drawn = page.locator('[data-ledger-account="1100"]');
    await expect(drawn).toBeVisible();
    await expect(page.locator('[data-account-line]').first()).toBeVisible();
    await shoot(page, 'one-account');
    for (const format of ['xlsx', 'pdf'])
      await comesDown(page, `ledger-account-${format}`);
    await page.locator('[data-account-line] a[data-entry]').first().click();
    await expect(page.getByTestId('ledger-entry')).toBeVisible();

    // General and life apart: the two come to the whole.
    const whole = await trialNow();
    const [general, life] = await Promise.all(
      ['GENERAL', 'LIFE'].map((s) => trialNow(`series=${s}`)),
    );
    const of = (t: typeof whole, code: string) => {
      const row = t.rows.find((r) => r.account.code === code);
      return row ? fils(row.closingDebit) - fils(row.closingCredit) : 0;
    };
    expect(of(general, '2100') + of(life, '2100')).toBe(of(whole, '2100'));
  });

  test('item 9 — an insurer’s statement: on the demo data its totals are the trust account’s and the commission ledger’s own', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const { items } = await read<{ items: { id: string }[] }>(
      'finance',
      '/ledger/insurers',
    );
    expect(items.length).toBeGreaterThan(1);
    interface Statement {
      books: { book: string; closing: string; withoutARate: number }[];
    }
    // Module 8's own account of each: what is held for him beside the premiums, and what the customers' premiums are.
    interface Party {
      partyId: string;
      balance: string;
    }
    const parties = async (holder: string) =>
      (
        await read<{ items: Party[] }>(
          'finance',
          `/trust-account/ledger?holder=${holder}&pageSize=100`,
        )
      ).items;
    const surplus = await parties('INSURER');
    const insurerOf = new Map<string, string>();
    for (let page = 0, seen = 0, all = 1; seen < all; page += 1) {
      const { items: some, total } = await read<{
        items: { policyNumber: string | null; insurerId: string }[];
        total: number;
      }>('placement', `/policies?pageSize=100&page=${String(page)}`);
      for (const p of some)
        if (p.policyNumber) insurerOf.set(p.policyNumber, p.insurerId);
      expect(some.length, 'a page of policies').toBeGreaterThan(0);
      seen += some.length;
      all = total;
    }
    // What the customers paid of premiums and is still there, by the company whose policy it is.
    const premiums = new Map<string, number>();
    for (const { partyId } of await parties('CUSTOMER')) {
      const { movements } = await read<{
        movements: {
          kind: string;
          into: boolean;
          amount: string;
          policyNumber: string | null;
        }[];
      }>(
        'finance',
        `/trust-account/ledger/party?holder=CUSTOMER&partyId=${partyId}`,
      );
      for (const m of movements) {
        if (!/^(RECEIPT|REMITTANCE|PREMIUM_TAKEN)/.test(m.kind)) continue;
        const of = insurerOf.get(m.policyNumber ?? '') ?? 'no policy';
        premiums.set(
          of,
          (premiums.get(of) ?? 0) + (m.into ? 1 : -1) * fils(m.amount),
        );
      }
    }
    expect(
      premiums.get('no policy') ?? 0,
      `premiums of no known policy, among ${String(insurerOf.size)}`,
    ).toBe(0);
    let shown = '';
    let most = 0;
    for (const { id } of items) {
      let held = 0;
      for (const series of ['GENERAL', 'LIFE']) {
        const books = Object.fromEntries(
          (
            await read<Statement>(
              'finance',
              `/ledger/insurers/${id}/statement?series=${series}`,
            )
          ).books.map((b) => [b.book, b]),
        );
        held += fils(books.TRUST.closing);
        const theirs = await read<{
          totals: { left: string; toReturn: string };
        }>('finance', `/commission/statement/${id}?series=${series}`);
        // Commission that came back after it was received stands apart there, and below zero here.
        expect(
          fils(books.COMMISSION.closing),
          `commission of ${id}, ${series}`,
        ).toBe(fils(theirs.totals.left) - fils(theirs.totals.toReturn));
        // The one with the most to read is the one opened below.
        if (series === 'GENERAL' && fils(books.TRUST.closing) > most) {
          most = fils(books.TRUST.closing);
          shown = id;
        }
      }
      const beside = surplus.find((p) => p.partyId === id);
      expect(held, `what the trust account holds for ${id}`).toBe(
        (premiums.get(id) ?? 0) + fils(beside?.balance ?? '0'),
      );
      premiums.delete(id);
    }
    expect(
      [...premiums.values()].filter((left) => left !== 0),
      'no company of the trust account is without a statement',
    ).toEqual([]);
    // Nothing waits, so the account the rules send the trust account to stands at its balance.
    expect(await heldOn('1100')).toBe(
      fils((await trustAccount()).trustBalance),
    );

    await signInLive(page, 'finance');
    await open(page, '/ledger/reports?tab=insurer');
    await page.getByTestId('ledger-insurer').selectOption(shown);
    await expect(
      page.locator(`[data-insurer-account="${shown}"]`),
    ).toBeVisible();
    await expect(page.locator('[data-book]')).toHaveCount(3);
    await shoot(page, 'the-statement-of-an-insurer');
    for (const format of ['xlsx', 'pdf'])
      await comesDown(page, `ledger-insurer-${format}`);
  });

  test('items 5 · 7 — a month is closed and takes nothing; the year is closed to equity; the last month is opened again only when a second person agrees to a written reason', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'finance');
    await open(page, '/ledger/setup?tab=periods');
    const panel = page.getByTestId('ledger-period-panel');
    await page.locator(`[data-close-month="${String(LAST_YEAR)}-11"]`).click();
    await saved(page, 'ledger-period-panel', 'ledger-period-submit');
    await expect(
      page.locator(`[data-closed-through="${String(LAST_YEAR)}-11-30"]`),
    ).toBeVisible();
    const late = {
      series: 'GENERAL',
      entryDate: `${String(LAST_YEAR)}-11-20`,
      description: `قيد في شهر مقفل ${STAMP}`,
      lines: [
        { accountId: (await accountOf('5200')).id, debit: '10.000' },
        { accountId: (await accountOf('1200')).id, credit: '10.000' },
      ],
    };
    expect((await ask('finance', '/ledger/requests', late)).code).toBe(
      'LEDGER_PERIOD_IS_CLOSED',
    );

    await page.getByTestId('ledger-close-year').first().click();
    await panel.getByTestId('ledger-period-submit').click();
    await refused(page, panel.getByTestId('ledger-equity-account'));
    await panel
      .getByTestId('ledger-equity-account')
      .selectOption((await accountOf('3200')).id);
    await shoot(page, 'a-year-is-closed');
    await saved(page, 'ledger-period-panel', 'ledger-period-submit');
    await expect(
      page.locator(`[data-closed-through="${String(LAST_YEAR)}-12-31"]`),
    ).toBeVisible();
    // Owner decision 252/14-أ: whoever closes asks for it, and it opens when a second person agrees.
    const lastClosed = page.locator(
      `[data-closed-through="${String(LAST_YEAR)}-12-31"]`,
    );
    await page.locator('[data-reopen-month]').click();
    await panel.getByTestId('ledger-period-submit').click();
    await refused(page, panel.getByTestId('ledger-period-reason'));
    await panel
      .getByTestId('ledger-period-reason')
      .fill('وصلت فاتورة كهرباء عن كانون الأول (تجريبي)');
    await shoot(page, 'a-month-is-asked-to-be-opened-again');
    await saved(page, 'ledger-period-panel', 'ledger-period-submit');
    await expect(page.getByTestId('ledger-reopening-waits')).toBeVisible();
    await expect(lastClosed, 'it is closed until then').toBeVisible();
    await expectNone(
      page.locator('[data-reopen-month]'),
      page.getByTestId('ledger-periods'),
    );

    await signInLive(page, 'manager');
    await open(page, '/ledger?tab=requests');
    await page
      .locator('[data-request-kind="REOPEN"] [data-decide="APPROVED"]')
      .click();
    await shoot(page, 'a-second-person-opens-a-month');
    await saved(page, 'ledger-request-panel', 'ledger-decide-submit');
    const closing = (await entriesOf('kind=YEAR_CLOSE'))[0];
    expect(closing.reversedBy, 'its closing entry is undone').not.toBeNull();

    await signInLive(page, 'finance');
    await open(page, '/ledger/setup?tab=periods');
    await page.getByTestId('ledger-close-year').first().click();
    await panel
      .getByTestId('ledger-equity-account')
      .selectOption((await accountOf('3200')).id);
    await saved(page, 'ledger-period-panel', 'ledger-period-submit');
    await expect(
      page.locator('[data-period-act="REOPEN"]').first(),
    ).toContainText('فاتورة كهرباء');
    await shoot(page, 'what-was-closed-and-opened');
  });

  test('item 7 — the final accounts come out of the ledger on the Central Bank’s submissions, and the signed copy is recorded as sent', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await open(page, '/regulator-returns');
    await page
      .getByTestId('rr-submissions-year')
      .selectOption(String(LAST_YEAR));
    const drawn = page.getByTestId('ledger-final-accounts').first();
    await expect(drawn).toBeVisible();
    await expect(drawn).toContainText(String(LAST_YEAR));
    await shoot(page, 'final-accounts-for-the-central-bank');
    for (const format of ['xlsx', 'pdf'])
      await comesDown(page, `ledger-final-accounts-${format}`);

    // They are audited outside; the signed copy is recorded by whoever records the submissions.
    await signInLive(page, 'compliance');
    await open(page, '/regulator-returns');
    await page
      .getByTestId('rr-submissions-year')
      .selectOption(String(LAST_YEAR));
    await page.getByTestId('rr-submission-record-FINAL_ACCOUNTS').click();
    const panel = page.getByTestId('rr-submission-panel');
    await panel.getByTestId('rr-field-sentOn').fill(day(0));
    await addPaper(panel, 'rr-field-file');
    await saved(page, 'rr-submission-panel', 'rr-submission-save');
    await signInLive(page, 'finance');
    await open(page, '/ledger/reports?tab=equity');
    await expect(
      page.locator(`[data-accounts-sent="${day(0)}"]`),
    ).toBeVisible();
  });

  test('item 8 — net equity beside its article and the capital the office writes: a figure and no verdict', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await open(page, '/ledger/reports?tab=equity');
    const drawn = page.getByTestId('ledger-net-equity');
    await expect(drawn).toContainText('٢١/أ/١٢');
    // The article's figure is a percentage and is read as one.
    await expect(page.getByTestId('ledger-equity-figure')).toContainText('50%');
    await page.getByTestId('ledger-required-open').click();
    const panel = page.getByTestId('ledger-required-panel');
    await panel.getByTestId('ledger-required-save').click();
    await refused(page, panel.getByTestId('ledger-required-amount'));
    await panel.getByTestId('ledger-required-amount').fill('100000');
    await saved(page, 'ledger-required-panel', 'ledger-required-save');
    await page.reload();
    await expect(drawn).toContainText('100,000');
    await expect(drawn).not.toContainText(/مخالف|ملتزم|غير كاف|كافٍ/);
    await shoot(page, 'net-equity-and-its-article');
  });

  test('item 10 — money in another currency is posted at the rate kept with it, and one with no rate waits; none is fetched', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const { policyId } = await aPolicyInForce(
      company,
      'مستودع الدفتر الثالث',
      '1000.000',
    );
    const made = await send<{ id: string }>('finance', '/invoices', {
      policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(0),
    });
    const [instalment] = (await invoiceOf(made.id)).instalments;
    const before = await heldOn('1100');
    await send('finance', `/invoices/${made.id}/receipt`, {
      instalmentId: instalment.id,
      amount: '1000.000',
      method: 'bank_transfer',
      reference: `M14-USD-${STAMP}`,
      receivedAt: day(0),
      currency: 'USD',
      exchangeRate: '0.709',
      rateDate: day(0),
      rateSource: 'سعر البنك يوم القبض (تجريبي)',
    });
    expect((await heldOn('1100')) - before).toBe(709_000);
    const [entry] = await entriesOf('eventKind=PREMIUM_RECEIVED');
    await signInLive(page, 'finance');
    await open(page, `/ledger?tab=entries&entry=${entry.id}`);
    await expect(
      page.getByTestId('ledger-entry').locator('[data-foreign="USD"]').first(),
    ).toContainText('0.709');
    await shoot(page, 'money-in-another-currency');
  });

  test('a used account keeps its number and is retired only when no rule names it; who holds none of the codes is told so', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    // Reading it signs in, and a sign-in may wait for its next code: half a minute.
    const soon = { timeout: 45_000 };
    await signInLive(page, 'finance');
    await open(page, '/ledger/setup?tab=accounts');
    await page.locator('[data-edit-account="5100"]').click();
    const panel = page.getByTestId('ledger-chart-panel');
    await expect(panel.getByTestId('chart-only-names')).toBeVisible();
    await expectNone(panel.getByTestId('chart-delete'), panel);
    await panel.getByTestId('chart-retire').click();
    await expect
      .poll(async () => (await accountOf('5100')).retiredOn, soon)
      .not.toBeNull();
    await page.locator('[data-edit-account="5100"]').click();
    await shoot(page, 'a-retired-account');
    await panel.getByTestId('chart-restore').click();
    await expect
      .poll(async () => (await accountOf('5100')).retiredOn, soon)
      .toBeNull();
    // One a rule names is not retired.
    const trust = await accountOf('1100');
    expect(
      (await ask('finance', `/ledger/accounts/${trust.id}/retire`, {})).code,
    ).toBe('LEDGER_ACCOUNT_A_RULE_NAMES_IT');

    await signInLive(page, 'sales');
    for (const [address, said] of [
      ['/ledger', 'ledger-refused'],
      ['/ledger/setup', 'ledger-setup-refused'],
      ['/ledger/reports', 'ledger-reports-refused'],
    ]) {
      await open(page, address);
      await expect(page.getByTestId(said)).toBeVisible();
    }
    await shoot(page, 'refused');
    expect((await ask('sales', '/ledger/accounts', {})).status).toBe(403);
  });
});
