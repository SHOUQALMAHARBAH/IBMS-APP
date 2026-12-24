import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * MODULE 5, OWNER DECISION 211 — THE AGREEMENT TAB, AGAINST THE REAL API.
 *
 * ⛔ No `page.route` anywhere in this file (decision 206, `check:live-e2e`). Every act signs in as
 * the role the claim is about, through the product's own sign-in, and `signInLive` returns only
 * once the app shell is up — which is what proves the session is real.
 *
 * ## What each act proves, and what it could not prove another way
 *
 *   1. THREE INSURERS, THREE SETS OF DURATIONS, each read back as its own — the brief's «done»
 *      sentence. ⚠️ All three are recorded FIRST and read back AFTER, on a fresh navigation: read
 *      back straight after its own save, each would pass even if the three shared one row.
 *   2. A CHANGE ADDS A DATED ROW AND KEEPS THE OLD ONE (answer 1) — the old figure is found in the
 *      change history, not merely absent from the row in force.
 *   3. THE RATE RULE, BOTH SIDES, BY ROLE NAME (answer 7). The placement officer reads the
 *      agreement and (a) is shown no rates section, (b) receives a response with no rate in it,
 *      and (c) sends NO request to the commission route at all. The compliance officer, who holds
 *      the existing permission to read a rate, is shown them.
 *   4. FINANCE REACHES THE FILE — the route widening the two codes made necessary.
 *   5. THE OFFICE ADMINISTRATOR HAS NO FOURTH TAB — a new-office template role holds neither code
 *      (answer 6), and a tab a role cannot use does not exist on its screen.
 *   6. THE DATA-PROCESSING AGREEMENT WARNS AND NEVER BLOCKS (Part 2).
 *
 * ⚠️ RE-RUNNABLE: the walk database outlives a run, so every act tolerates its own earlier
 * writes — the figures in act 1 are fixed (recording the same terms twice is not a change), and
 * act 2 always moves a figure to a value this run has not used.
 */

/** The three sets. No two share a single figure, so a mixed-up row cannot pass by coincidence. */
const SETS = [
  {
    reference: 'AGR-LIVE-01',
    remittanceDays: '15',
    remittanceBasis: 'FROM_COLLECTION_DATE',
    maxClientCreditDays: '30',
    quoteResponseDays: '4',
    commissionPaymentDays: '20',
    cycle: 'MONTHLY',
    cycleWord: 'شهرية',
    collectionBy: 'BROKER',
  },
  {
    reference: 'AGR-LIVE-02',
    remittanceDays: '45',
    remittanceBasis: 'FROM_MONTH_END',
    maxClientCreditDays: '60',
    quoteResponseDays: '7',
    commissionPaymentDays: '35',
    cycle: 'QUARTERLY',
    cycleWord: 'كل ثلاثة أشهر',
    collectionBy: 'INSURER',
  },
  {
    reference: 'AGR-LIVE-03',
    remittanceDays: '90',
    remittanceBasis: 'FROM_COLLECTION_DATE',
    maxClientCreditDays: '120',
    quoteResponseDays: '12',
    commissionPaymentDays: '75',
    cycle: 'ANNUAL',
    cycleWord: 'سنوية',
    collectionBy: 'BROKER',
  },
] as const;

/** The first three insurers on the office's list, by their file paths. */
async function firstInsurerPaths(page: Page, count: number): Promise<string[]> {
  await page.goto('/insurers');
  await settleLive(page);
  const links = page.locator('a[href^="/insurers/"]');
  await expect(
    links.first(),
    'the insurers list shows no company — the walk database is not seeded',
  ).toBeVisible({ timeout: 20_000 });
  /* Anchored: `links.first()` is asserted visible above, so the list has rendered. */
  const hrefs = (await anchoredAttributes(links, 'href', links.first())).filter(
    (h): h is string => h !== null,
  );
  const files = [
    ...new Set(hrefs.filter((h) => /^\/insurers\/[0-9a-f-]{36}$/.test(h))),
  ];
  expect(
    files.length,
    `the office has ${files.length} insurer file(s); this act needs ${count}`,
  ).toBeGreaterThanOrEqual(count);
  return files.slice(0, count);
}

/** Open an insurer's file on its agreement tab and wait for the pane itself. */
async function openAgreement(page: Page, path: string) {
  await page.goto(path);
  await settleLive(page);
  const tab = page.locator('[data-record-tabs] [data-tab="agreement"]');
  await expect(tab, 'the insurer file has no agreement tab for this role').toBeVisible({
    timeout: 20_000,
  });
  await tab.click();
  const pane = page.locator('[data-insurer-agreement]');
  await expect(pane, 'the agreement pane did not load').toBeVisible({ timeout: 20_000 });
  return pane;
}

async function recordSet(page: Page, path: string, set: (typeof SETS)[number]) {
  const pane = await openAgreement(page, path);
  await pane.locator('[data-agreement-open]').click();
  const panel = page.locator('[data-testid="insurer-agreement-panel"]');
  await expect(panel).toBeVisible();
  await panel.locator('input[name="agreementReference"]').fill(set.reference);
  await panel.locator('select[name="premiumCollectionBy"]').selectOption(set.collectionBy);
  await panel.locator('input[name="remittanceDays"]').fill(set.remittanceDays);
  await panel.locator('select[name="remittanceBasis"]').selectOption(set.remittanceBasis);
  await panel.locator('input[name="maxClientCreditDays"]').fill(set.maxClientCreditDays);
  await panel.locator('input[name="quoteResponseDays"]').fill(set.quoteResponseDays);
  await panel.locator('input[name="commissionPaymentDays"]').fill(set.commissionPaymentDays);
  await panel.locator('select[name="commissionSettlementCycle"]').selectOption(set.cycle);
  await panel.locator('[data-agreement-save]').click();
  await expect(
    panel,
    `saving the agreement for ${path} did not close the panel — it was refused`,
  ).toBeHidden({ timeout: 20_000 });
}

test.describe('live — module 5: the office’s agreement with an insurer', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  let files: string[] = [];

  test('⛔ three insurers hold three different sets of durations, and each is read back as its own', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    files = await firstInsurerPaths(page, 3);

    for (let i = 0; i < 3; i += 1) await recordSet(page, files[i]!, SETS[i]!);

    /* ⚠️ READ BACK AFTER ALL THREE ARE WRITTEN, on a fresh navigation each. */
    for (let i = 0; i < 3; i += 1) {
      const set = SETS[i]!;
      const pane = await openAgreement(page, files[i]!);
      const inForce = pane.locator('[data-agreement-in-force]');
      await expect(inForce).toBeVisible();
      await expect(inForce).toContainText(set.reference);
      await expect(inForce).toContainText(`${set.remittanceDays} يوماً`);
      await expect(inForce).toContainText(`${set.maxClientCreditDays} يوماً`);
      await expect(inForce).toContainText(`${set.quoteResponseDays} يوم عمل`);
      await expect(inForce).toContainText(`${set.commissionPaymentDays} يوماً`);
      await expect(inForce).toContainText(set.cycleWord);
      /* ⛔ AND NOT ANOTHER INSURER'S. Scoped to the row in force, which is asserted visible. */
      for (const other of SETS.filter((s) => s !== set)) {
        await expect(
          inForce,
          `${files[i]} shows ${other.reference}, which belongs to another insurer`,
        ).not.toContainText(other.reference);
      }
    }
  });

  test('⛔ a change adds a dated row and never erases the old one', async ({ page }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'manager');
    if (files.length === 0) files = await firstInsurerPaths(page, 3);
    const path = files[0]!;

    let pane = await openAgreement(page, path);
    /* Anchored to the pane, which `openAgreement` returns only once it is visible. Zero is a
       real answer here — an agreement recorded once has no earlier row — so it is counted
       against something that has rendered, never against a blank page. */
    const before = await anchoredCount(pane.locator('[data-agreement-version]'), pane);

    /* A figure this run has not used: act 1 leaves the first insurer at 4 working days. */
    const moved = String(20 + (Math.floor(Date.now() / 1000) % 70));
    await pane.locator('[data-agreement-open]').click();
    const panel = page.locator('[data-testid="insurer-agreement-panel"]');
    await expect(panel).toBeVisible();
    /* The form opens on the terms in force — the other ten carry forward untouched. */
    await expect(panel.locator('input[name="agreementReference"]')).toHaveValue(
      SETS[0].reference,
    );
    const previous = await panel.locator('input[name="quoteResponseDays"]').inputValue();
    await panel.locator('input[name="quoteResponseDays"]').fill(moved);
    await panel.locator('input[name="changeNote"]').fill('تجديد سنوي');
    await panel.locator('[data-agreement-save]').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    pane = await openAgreement(page, path);
    const inForce = pane.locator('[data-agreement-in-force]');
    await expect(inForce).toContainText(`${moved} يوم عمل`);
    /* The ten untouched terms are still there. */
    await expect(inForce).toContainText(SETS[0].reference);
    await expect(inForce).toContainText(`${SETS[0].remittanceDays} يوماً`);

    /* ⛔ THE OLD ROW IS KEPT, and it still says what it said. */
    const versions = pane.locator('[data-agreement-version]');
    await expect(versions).toHaveCount(before + 1);
    await expect(
      pane.locator('[data-agreement-history]'),
      'the superseded figure is not in the change history',
    ).toContainText(`${previous} يوم عمل`);

    /* Put the first insurer back, so act 1 finds its own figure on a re-run. */
    await pane.locator('[data-agreement-open]').click();
    await panel.locator('input[name="quoteResponseDays"]').fill(SETS[0].quoteResponseDays);
    await panel.locator('[data-agreement-save]').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
  });

  test('⛔ PLACEMENT_TECHNICAL_OFFICER reads the agreement and is sent no commission rate', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const agreementBodies: string[] = [];
    const commissionCalls: string[] = [];
    page.on('request', (req) => {
      if (/\/commission\/agreements/.test(req.url())) commissionCalls.push(req.url());
    });
    page.on('response', (res) => {
      if (/\/insurers\/[0-9a-f-]{36}\/agreement$/.test(res.url()) && res.ok()) {
        void res.text().then((t) => agreementBodies.push(t)).catch(() => undefined);
      }
    });

    await signInLive(page, 'placement');
    const [path] = await firstInsurerPaths(page, 1);
    const pane = await openAgreement(page, path!);

    /* The reader DOES see the agreement — otherwise the absences below prove nothing. */
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(SETS[0].reference);
    await settleLive(page);

    /* (a) no rates section on the pane, which is asserted visible above. */
    await expect(pane.locator('[data-agreement-rates]')).toHaveCount(0);
    /* (b) the API's own answer carries no rate — her «hiding it on screen is not enough». */
    expect(agreementBodies.length, 'no agreement response was observed').toBeGreaterThan(0);
    for (const body of agreementBodies) {
      expect(body, 'the agreement response names a rate').not.toMatch(/rate|percent/i);
    }
    /* (c) and the screen never asked the commission route on this reader's behalf. */
    expect(commissionCalls, 'the pane asked for commission rates').toEqual([]);
    /* A reader is not a recorder: no act button. */
    await expect(pane.locator('[data-agreement-open]')).toHaveCount(0);
  });

  test('⛔ COMPLIANCE_OFFICER, who may already read a rate, is shown the rates beside the agreement', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'compliance');
    const [path] = await firstInsurerPaths(page, 1);
    const pane = await openAgreement(page, path!);
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(SETS[0].reference);
    const rates = pane.locator('[data-agreement-rates]');
    await expect(rates, 'a commission-rate reader is not shown the rates').toBeVisible({
      timeout: 20_000,
    });
    await expect(rates).toContainText('نسب العمولة');
    /* Reads, does not record: `insurer-agreement.manage` is the manager's alone. */
    await expect(pane.locator('[data-agreement-open]')).toHaveCount(0);
  });

  test('⛔ FINANCE_COLLECTIONS_OFFICER reaches the insurer file from the rail and reads the agreement', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'finance');
    /* The door is in the rail — a surface is not delivered until it is reached by clicking. */
    /*
     * The door is in the rail — a surface is not delivered until it is reached by clicking. The
     * rail's groups start folded, so the link is in the DOM and hidden: the act opens the group
     * that holds it, which is what a person does, rather than navigating by address.
     */
    const rail = page.locator('[data-app-rail]');
    await expect(rail).toBeVisible({ timeout: 20_000 });
    const door = rail.locator('a[href="/insurers"]').first();
    await expect(door, 'finance has no door to the insurers list').toHaveCount(1);
    const group = rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator('a[href="/insurers"]') });
    await group.locator('[data-nav-group-toggle]').click();
    await expect(door, 'opening the group did not reveal the insurers door').toBeVisible();
    await door.click();
    await expect(page).toHaveURL(/\/insurers$/);
    const [path] = await firstInsurerPaths(page, 1);
    const pane = await openAgreement(page, path!);
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(SETS[0].reference);
    await expect(pane.locator('[data-agreement-open]')).toHaveCount(0);
  });

  test('⛔ OFFICE_ADMINISTRATOR holds neither code and has no fourth tab', async ({ page }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'officeAdmin');
    const [path] = await firstInsurerPaths(page, 1);
    await page.goto(path!);
    await settleLive(page);
    const tabs = page.locator('[data-record-tabs]');
    /* Anchored: the strip and its three older tabs are there, so the absence is about ONE tab. */
    await expect(tabs.locator('[data-tab="company"]')).toBeVisible({ timeout: 20_000 });
    await expect(tabs.locator('[data-tab="forms"]')).toBeVisible();
    await expect(tabs.locator('[data-tab="agreement"]')).toHaveCount(0);
  });

  test('⛔ a missing data-processing agreement warns, is recorded, and blocks nothing', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    const paths = await firstInsurerPaths(page, 3);

    /* The third insurer: act 1 already SAVED its agreement while it had no vendor row at all,
       which is the «never blocks» half — the save went through under the warning. */
    const pane = await openAgreement(page, paths[2]!);
    const dpa = pane.locator('[data-agreement-dpa]');
    await expect(dpa).toBeVisible();
    const warning = pane.locator('[data-agreement-dpa-warning]');
    await expect(warning, 'no warning is shown for a missing data-processing agreement').toBeVisible();

    const state = await dpa.getAttribute('data-agreement-dpa');
    if (state === 'NO_VENDOR') {
      await expect(warning).toContainText('غير مسجَّلة في سجلّ المورّدين');
      await pane.locator('[data-agreement-register-vendor]').click();
      await expect(dpa).toHaveAttribute('data-agreement-dpa', 'NOT_IN_FORCE', {
        timeout: 20_000,
      });
    }
    /* Registered as a vendor and still no agreement in force: it STILL warns, and says so. */
    await expect(pane.locator('[data-agreement-dpa-warning]')).toContainText(
      'لا اتفاقية معالجة بيانات سارية',
    );
    await expect(pane.locator('[data-agreement-dpa-warning]')).toContainText('لا يمنع');
    /* And the door to where one is signed is there. */
    await expect(pane.locator('[data-agreement-vendor-link]')).toBeVisible();
    /* The agreement itself is untouched by any of it. */
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(SETS[2].reference);
  });
});
