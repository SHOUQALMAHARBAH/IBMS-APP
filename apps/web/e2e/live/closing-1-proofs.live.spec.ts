import { expect, test, type Page } from '@playwright/test';
import {
  anchoredCount,
  anchoredTextContents,
  anchoredTexts,
} from '../support/anchored';
import {
  aMotorPolicy,
  dateBox,
  day,
  reportThroughTheScreen,
} from '../support/claims-live';
import {
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aContract,
  aNewCompany,
  aPolicyToIssue,
  putInForce,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';
import {
  aPolicyInForce,
  type MoneyInvoice,
  open,
} from '../support/module-8-live';

/**
 * CLOSING STAGE, FIRST MESSAGE — requests of the owner that were built long ago and that no test had ever proved. Each act
 * names the row of `docs/requests-ledger.md` it proves. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const word = [...STAMP]
  .map((d, i) => LETTERS[(Number(d) + i * 5) % 28])
  .join('');
const shoot = (page: Page, name: string) =>
  shootInto(page, `proof-${name}`, 'C1');
const rowsOf = (page: Page) => page.locator('[data-pipeline] tbody tr');

test.describe('live — asked for long ago, proved now', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(240_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('ط٩٥ — the renewals of the demo stand in every state', async () => {
    const seen = new Set<string>();
    for (const view of ['open', 'ended'])
      for (const row of (
        await read<{
          items: {
            status: string;
            outcome: string | null;
            nextStep: string | null;
          }[];
        }>('manager', `/renewal-cases/work?view=${view}&pageSize=100`)
      ).items)
        seen.add(row.outcome ?? row.nextStep ?? row.status);
    // Three ways a renewal ends, and more than one step among those still open.
    expect([...seen].filter((s) => s.startsWith('RENEWED'))).not.toEqual([]);
    for (const outcome of ['LOST', 'NOT_WANTED'])
      expect([...seen]).toContain(outcome);
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  test('ط٢٠٣ — a form that went to its company is read and not changed', async ({
    page,
  }) => {
    const list = await read<{ items: { id: string }[] }>(
      'placement',
      '/rfqs?pageSize=50',
    );
    let found: { rfq: string; submission: string } | null = null;
    for (const { id } of list.items) {
      const rfq = await read<{
        insurerSubmissions: { id: string; sentAt: string | null }[];
      }>('placement', `/rfqs/${id}`);
      const sent = rfq.insurerSubmissions.find((s) => s.sentAt);
      if (sent) {
        found = { rfq: id, submission: sent.id };
        break;
      }
    }
    expect(found, 'no request was ever sent to a company').not.toBeNull();
    await signInLive(page, 'placement');
    await open(page, `/rfqs/${found!.rfq}`);
    await page.getByTestId(`rfq-form-open-${found!.submission}`).click();
    const form = page.getByTestId('rfq-form-panel');
    const boxes = form.locator('[data-testid^="rfq-form-field-"]');
    await expect(boxes.first()).toBeVisible();
    await expect(form.getByTestId('rfq-form-save')).toHaveCount(0);
    await shoot(page, 'form-sent');
  });

  test('ط١٠٧ · ط٢٩٣ — an alert is logged on a customer found by his name, and the sweep stands in the head of the page', async ({
    page,
  }) => {
    const mine = await aNewCompany(`شركة ${word} للمراقبة`);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/transaction-monitoring');
    const sweep = page.getByRole('button', { name: 'تشغيل مسح الكشف الآن' });
    await expect(sweep).toBeVisible();
    const box = (await sweep.boundingBox())!;
    const table = (await page
      .locator('[data-pipeline]')
      .first()
      .boundingBox())!;
    expect(box.y).toBeLessThan(table.y + 1);
    await page.getByTestId('tm-new').click();
    const form = page.getByTestId('tm-form');
    await form.locator('[data-entity-search-term="customer"]').fill(word);
    await page.locator(`[data-entity-search-option="${mine.id}"]`).click();
    await form.locator('select[name="patternType"]').selectOption({ index: 1 });
    await form.locator('[name="detailText"]').fill('دفعات نقدية متقاربة');
    await form.locator('button[type="submit"]').click();
    await expect(
      rowsOf(page).filter({ hasText: mine.legalName }),
    ).toBeVisible();
    await shoot(page, 'alert-logged');
  });

  test('ط٢١٩ — the day of the insurers’ accounts says what it does and changes the figures', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await throughTheRail(page, '/insurer-accounting');
    const main = page.locator('main');
    await expect(main).toContainText(/\d+\.\d{3}/);
    const today = await main.innerText();
    await dateBox(page, 'asOf')
      .or(page.locator('input[name="asOf"]'))
      .first()
      .fill('2020-01-01');
    await expect.poll(() => main.innerText()).not.toBe(today);
    await shoot(page, 'insurers-as-of');
  });

  test('ط١١٤ · ط١٥٤ — folding the menu and opening a search write nothing in the console, and no icon is under a scrollbar', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await open(page, '/opportunities');
    const written: string[] = [];
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) written.push(m.text());
    });
    const fold = page.locator('[data-rail-toggle]');
    await fold.click();
    await expect(page.locator('[data-app-rail]')).toHaveAttribute(
      'data-rail-collapsed',
      'true',
    );
    const covered = await page.locator('[data-nav-scroll]').evaluate((el) => {
      const inner = el.getBoundingClientRect();
      const bar = (el as HTMLElement).offsetWidth - el.clientWidth;
      const rtl = getComputedStyle(el).direction === 'rtl';
      return [...el.querySelectorAll('svg')].filter((icon) => {
        const r = icon.getBoundingClientRect();
        if (r.width === 0) return false;
        return rtl
          ? r.left < inner.left + bar || r.right > inner.right
          : r.right > inner.right - bar || r.left < inner.left;
      }).length;
    });
    expect(covered).toBe(0);
    await fold.click();
    await page.goto('/customers');
    await settleLive(page);
    await page.locator('input[name="search"]').first().fill('شركة');
    await expect(rowsOf(page).first()).toBeVisible();
    expect(written).toEqual([]);
  });

  test('ط١٤٠ — an information asset is recorded from its panel', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/information-assets');
    await page.locator('[data-new-asset]').click();
    const panel = page.getByRole('dialog');
    await panel.locator('[name="name"]').fill(`خادم ${word}`);
    for (const name of ['assetType', 'classification'])
      await panel.locator(`select[name="${name}"]`).selectOption({ index: 1 });
    const save = panel.getByRole('button', { name: 'تسجيل الأصل' });
    // Without its owner it is refused under the box that lacks him.
    await save.click();
    await expect(panel.getByRole('alert')).toContainText('أدخل المالك');
    const owner = panel.locator('[data-entity-search-term="user"]');
    // Whoever is signed in is a colleague here on every database: the staff's names are drawn anew.
    const me = page.locator('nav summary > span').last();
    await expect(me).not.toBeEmpty();
    const [myName] = (await me.innerText()).split('\n');
    await owner.fill(myName);
    await panel.locator('[data-entity-search-option]').first().click();
    await save.click();
    await expect(rowsOf(page).filter({ hasText: word })).toBeVisible();
  });

  test('ط١٤٨ — a tile of the policies board opens its list', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await throughTheRail(page, '/dashboards/policy');
    const tile = page.locator('[data-dpol-tile="active"]');
    await expect(tile).toBeVisible();
    await tile.click();
    await page.waitForURL('**/policies*');
    await expect(rowsOf(page).first()).toBeVisible();
  });

  test('ط٣٣١ — a report says the hour it was made, and no seconds', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await throughTheRail(page, '/kpi-dashboard');
    const said = (
      await anchoredTexts(page.locator('main').getByText(/\d{1,2}:\d{2}/))
    ).join(' ');
    expect(said).not.toMatch(/\d{1,2}:\d{2}:\d{2}/);
  });

  test('ط٣١٢ — the portfolio names its lines, companies and places in Arabic', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await throughTheRail(page, '/portfolio-analysis');
    await expect(
      page.locator('[data-testid^="pa-chart-"]').first(),
    ).toBeVisible();
    // The names as the table beside each drawing holds them.
    const keys = await anchoredTextContents(
      page.locator('main table tbody tr > :first-child'),
      page.locator('[data-testid^="pa-chart-"]').first(),
    );
    expect(keys.length).toBeGreaterThan(3);
    // Whole words: the mark another act writes in a company's name is letters and digits together.
    expect(keys.filter((k) => /\b[A-Za-z]{3,}\b/.test(k))).toEqual([]);
    await shoot(page, 'portfolio');
  });

  test('ط٣٠٤ — ending somebody’s service asks first, and leaving the question changes nothing', async ({
    page,
  }) => {
    const people = await read<{ id: string; terminationDate: string | null }[]>(
      'manager',
      '/employees',
    );
    const one = people.find((p) => !p.terminationDate)!;
    await signInLive(page, 'manager');
    await open(page, `/employees/${one.id}`);
    await page.getByTestId('employee-terminate-trigger').click();
    const ask = page.getByRole('alertdialog').or(page.getByRole('dialog'));
    await expect(ask).toBeVisible();
    await shoot(page, 'ending-service');
    await ask.getByRole('button', { name: 'إلغاء', exact: true }).click();
    await expect(ask).toBeHidden();
    const after = await read<{ terminationDate: string | null }>(
      'manager',
      `/employees/${one.id}`,
    );
    expect(after.terminationDate).toBeNull();
  });

  test('ط١١٨ — an insurer of the demo has its scores and their history', async ({
    page,
  }) => {
    const names = await read<
      { id: string; legalName?: string; name?: string }[]
    >('placement', '/rfqs/selectable-insurers');
    await signInLive(page, 'manager');
    await throughTheRail(page, '/insurer-performance');
    const look = page.locator('[data-ip-lookup]');
    let shown = 0;
    for (const insurer of names.slice(0, 12)) {
      const scores = await read<unknown[]>(
        'manager',
        `/insurer-performance?insurerId=${insurer.id}`,
      ).catch(() => []);
      if (!Array.isArray(scores) || scores.length === 0) continue;
      await look
        .locator('[data-entity-search-term="insurer"]')
        .fill(insurer.legalName ?? insurer.name ?? '');
      await page.locator(`[data-entity-search-option="${insurer.id}"]`).click();
      await look.locator('button[type="submit"]').click();
      shown = await anchoredCount(page.locator('main table tbody tr'));
      break;
    }
    expect(shown).toBeGreaterThan(0);
    await shoot(page, 'insurer-scores');
  });

  test('ط٣٢٢ — the money board draws its debts', async ({ page }) => {
    await signInLive(page, 'finance');
    await throughTheRail(page, '/dashboards/financial');
    await expect(page.locator('main')).toContainText(/\d+\.\d{3}/);
    await shoot(page, 'money-board');
  });

  test('ط٢٤٢ · ط٢٤٥ — a claim names its customer and his policy at its head, and discarding it is not its main button', async ({
    page,
  }) => {
    const list = await read<{ items: { id: string; status: string }[] }>(
      'claims',
      '/claims',
    );
    await signInLive(page, 'claims');
    await open(page, `/claims/${list.items[0].id}`);
    await expect(page.locator('[data-claim-customer]')).not.toBeEmpty();
    await expect(page.locator('[data-claim-policy-number]')).not.toBeEmpty();
    // One reported by mistake a moment ago may be discarded, and that is not what its page offers first.
    const id = await reportThroughTheScreen(
      page,
      await aMotorPolicy(),
      9,
      `بلاغ بالخطأ ${STAMP}`,
    );
    await open(page, `/claims/${id}`);
    const discard = page.getByTestId(`discard-open-${id}`);
    await expect(discard).toBeVisible();
    await expect(discard).not.toHaveAttribute('data-variant', 'primary');
  });

  test('ط٢٢٥ · ط٢٢٦ — the receipt names the customer and the policy, and its sum has a comma and a currency', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة ${word} للقبض`);
    const placed = await aPolicyInForce(company, 'المقرّ', '12345.000');
    const invoice = await send<MoneyInvoice>('finance', '/invoices', {
      policyId: placed.policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(20),
    });
    const policy = await read<{ policyNumber: string }>(
      'placement',
      `/policies/${placed.policyId}`,
    );
    await signInLive(page, 'finance');
    await open(page, `/invoices?customerId=${company.id}`);
    await rowsOf(page)
      .first()
      .getByRole('button', { name: 'تسجيل قبض' })
      .click();
    const panel = page.getByTestId(`receipt-panel-${invoice.id}`);
    await expect(panel.locator('[data-receipt-customer]')).toHaveText(
      company.legalName,
    );
    await expect(panel).toContainText(policy.policyNumber);
    await expect(panel).toContainText(/12,525\.000/);
    await expect(panel).toContainText('JOD');
    await shoot(page, 'receipt');
  });

  test('ق٢٠٩ — an ended policy is found when a claim is reported on it, with its state and its last day', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة ${word} المنتهية`);
    const dates = { inceptionDate: day(-380), expiryDate: day(-15) };
    const placed = await aPolicyToIssue(company, 'المعمل', '1000.000', dates);
    const number = `POL-END-${STAMP}`;
    await send(
      'placement',
      `/policies/${placed.policyId}/issuance`,
      aContract({ policyNumber: number, ...dates }),
    );
    await putInForce(placed.policyId);
    await signInLive(page, 'claims');
    await throughTheRail(page, '/claims');
    await page.locator('[data-claim-new]').click();
    const panel = page.locator('[data-notify-claim-panel]');
    await panel.locator('[data-entity-search-term="policy"]').fill(number);
    const option = panel.locator(
      `[data-entity-search-option="${placed.policyId}"]`,
    );
    await expect(option).toBeVisible();
    await expect(option).toContainText('منتهية');
    await expect(option).toContainText(/20\d\d/);
    // Its type of insurance in Arabic (ط٢٤٣), and a word when the report is recorded (ط٢٤٤).
    expect(
      (await option.innerText()).replace(number, ''),
      'a Latin word beside the policy',
    ).not.toMatch(/[A-Za-z]{3,}/);
    await shoot(page, 'ended-policy');
    await option.click();
    await panel.locator('input[name="lossDate"]').fill(day(-30));
    await panel.locator('[name="causeOfLoss"]').fill('حريق في المعمل');
    await panel.locator('[name="estimatedLoss"]').fill('700');
    await panel.getByTestId('claim-notify-submit').click();
    await expect(page.getByTestId('claim-notified')).toContainText(
      'سُجّل البلاغ عن المطالبة.',
    );
    // And the list of policies says the same of it.
    await signInLive(page, 'placement');
    await throughTheRail(page, '/policies');
    await page.locator('input[name="search"]').first().fill(number);
    await expect(rowsOf(page)).toHaveCount(1);
    await expect(rowsOf(page).first()).toContainText('منتهية');
  });

  test('ط٢٦٦ — a data subject’s request is handed to a colleague chosen by name', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/dsr');
    const row = rowsOf(page)
      .filter({ has: page.getByRole('button', { name: 'إسناد', exact: true }) })
      .first();
    await expect(row).toBeVisible();
    const assign = row.getByRole('button', { name: 'إسناد', exact: true });
    await expect(assign).toBeDisabled();
    await row.locator('[data-entity-search-term="user"]').fill('سا');
    await page.locator('[data-entity-search-option]').first().click();
    const answer = page.waitForResponse(
      (r) => r.url().endsWith('/assign') && r.request().method() === 'POST',
    );
    await assign.click();
    expect((await answer).ok()).toBe(true);
    await shoot(page, 'dsr-handed-over');
  });

  test('ق٢٢٨ — what office C was given is in it', async () => {
    const token = await liveAccessToken('manager', LIVE_ORG_SLUG_C);
    const get = async (path: string): Promise<string> => {
      const res = await fetch(`${LIVE_API_URL}${path}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      return res.text();
    };
    const customers = JSON.parse(await get('/customers?pageSize=100')) as {
      total: number;
    };
    const leads = JSON.parse(await get('/leads?pageSize=100')) as {
      total: number;
    };
    expect(customers.total).toBeGreaterThanOrEqual(8);
    const asked = JSON.parse(await get('/prospects')) as
      unknown[] | { items: unknown[] };
    // Four people were asked for; one of them has gone on to be a prospect since.
    expect(
      leads.total + (Array.isArray(asked) ? asked : asked.items).length,
    ).toBeGreaterThanOrEqual(4);
  });
});
