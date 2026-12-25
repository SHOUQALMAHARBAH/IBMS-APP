import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { apiAs, openTab } from '../support/claims-live';

/*
 * MODULE 10 — EVERY NEW OR CHANGED SCREEN AT 1440 AND AT 390 (owner decision 226, items 4 and 6).
 *
 * Two things, and only the first is a gate:
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE — the document is no wider
 *      than the window. That is asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-10/` ONLY when `MODULE_10_PICTURES=1`.
 *      An ordinary run of the live suite must not rewrite files that are in the repository.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-10');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;

interface Row {
  id: string;
  status: string;
  customerId?: string;
}

async function demoClaims(): Promise<Row[]> {
  const api = await apiAs('claims');
  try {
    const res = await api.get('/claims');
    expect(res.ok(), `GET /claims answered ${res.status()}`).toBe(true);
    return ((await res.json()) as { items: Row[] }).items;
  } finally {
    await api.dispose();
  }
}

async function shoot(
  page: Page,
  name: string,
  width: string,
  fullPage = true,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(
    overflow,
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  // The shell's own pieces, measured themselves: `scrollWidth` read 0 on a 514px-wide picture.
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  // A name starting «shell» is a measurement of somebody else's screen, not a picture to keep.
  if (process.env.MODULE_10_PICTURES === '1' && !name.startsWith('shell')) {
    await page.screenshot({
      path: path.join(OUT, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 62,
      fullPage,
    });
  }
}

for (const size of WIDTHS) {
  test.describe(`live — module 10 screens at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('the claims employee: his day home, the list, the record and its three tabs, the decision panel', async ({
      page,
    }) => {
      const rows = await demoClaims();
      expect(rows.length, 'the demo holds no claim').toBeGreaterThan(0);
      const rich =
        rows.find((r) => r.status === 'CUSTOMER_TOLD') ??
        rows.find((r) => r.status === 'COMPANY_DECIDED') ??
        rows[0];
      const sent = rows.find((r) => r.status === 'SENT_TO_COMPANY');

      await signInLive(page, 'claims');
      await page.goto('/');
      await settleLive(page);
      await shoot(page, '01-day-home', size.name);

      await page.goto('/claims');
      await settleLive(page);
      await expect(page.locator('[data-pipeline-row]').first()).toBeVisible();
      await shoot(page, '02-claims-list', size.name);

      await page.goto(`/claims/${rich.id}`);
      await settleLive(page);
      await expect(page.getByTestId('claim-tab-follow')).toBeVisible();
      // Every demo claim has a responsible employee, and the record NAMES them.
      const responsible = page.getByTestId('claim-responsible');
      await expect(responsible).toBeVisible();
      await expect(responsible).not.toContainText('غير متوفّر');
      await expect(page.getByTestId('claim-no-responsible')).toHaveCount(0);
      await shoot(page, '03-record-follow', size.name);
      await openTab(page, 'papers');
      await expect(page.getByTestId('claim-tab-papers')).toBeVisible();
      await shoot(page, '04-record-papers', size.name);
      await openTab(page, 'history');
      await expect(page.getByTestId('claim-tab-history')).toBeVisible();
      await shoot(page, '05-record-history', size.name);

      test.skip(
        sent === undefined,
        'the demo holds no claim still with its company',
      );
      await page.goto(`/claims/${sent!.id}`);
      await settleLive(page);
      await page.getByTestId('claim-act-decision').first().click();
      const panel = page.getByTestId('claim-act-panel');
      await expect(panel).toBeVisible();
      // The panel SLIDES in. A picture taken while it moves shows half a form off the screen's
      // edge, which is not a state any reader meets: wait until it has stopped inside the window.
      await expect
        .poll(async () => (await panel.boundingBox())?.x ?? -1)
        .toBeGreaterThanOrEqual(0);
      // The window only: a fixed panel has no place in a picture of the whole scrolled page.
      await shoot(page, '06-record-decision-panel', size.name, false);
    });

    test('the manager: the claims settings and a customer’s claims on his file', async ({
      page,
    }) => {
      const rows = await demoClaims();
      await signInLive(page, 'manager');
      await page.goto('/settings/claims');
      await settleLive(page);
      await expect(page.getByTestId('claim-settings-papers')).toBeVisible();
      await shoot(page, '07-settings-required-papers', size.name);
      await page.locator('[role="tab"][data-tab="stale"]').click();
      await expect(page.getByTestId('claim-stale-now')).toBeVisible();
      await shoot(page, '08-settings-stale-limit', size.name);
      await page.locator('[role="tab"][data-tab="handover"]').click();
      await settleLive(page);
      await shoot(page, '09-settings-hand-over', size.name);

      const withCustomer = rows.find((r) => r.customerId !== undefined);
      test.skip(withCustomer === undefined, 'the list carries no customer id');
      await page.goto(`/customers/${withCustomer!.customerId}?pane=claims`);
      await settleLive(page);
      await expect(
        page.locator('[data-customer-claim-state]').first(),
      ).toBeVisible();
      await shoot(page, '10-customer-claims', size.name);
    });

    test('decision 229: the paper-upload panel, the menu behind its button, the two insurer panes, and five other screens inside their window', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const rows = await demoClaims();
      const open = rows.find(
        (r) => r.status !== 'CLOSED' && r.status !== 'REPORTED',
      );
      await signInLive(page, 'claims');
      test.skip(open === undefined, 'the demo holds no open claim');
      await page.goto(`/claims/${open!.id}`);
      await settleLive(page);
      await openTab(page, 'papers');
      await page.getByTestId('claim-act-upload').first().click();
      const panel = page.getByTestId('claim-act-panel');
      await expect(panel).toBeVisible();
      await expect
        .poll(async () => (await panel.boundingBox())?.x ?? -1)
        .toBeGreaterThanOrEqual(0);
      // Picture 4 — the reader's own words, and the browser's control takes no room.
      await expect(panel.getByTestId('claim-field-file-choose')).toBeVisible();
      await shoot(page, '12-upload-panel-file-control', size.name, false);

      // Picture 3 — the shared shell, on the manager's wider menu. Above 64rem the rail IS the
      // menu and has no button; at a phone's width it is one line until the button is pressed.
      await signInLive(page, 'manager');
      await page.goto('/claims');
      await settleLive(page);
      const menu = page.locator('[data-rail-menu]');
      if (size.width < 1024) {
        await expect(menu).toBeVisible();
        await expect(page.locator('[data-nav-scroll]')).toBeHidden();
        await menu.click();
        await expect(page.locator('[data-nav-scroll]')).toBeVisible();
        await shoot(page, '13-menu-open', size.name, false);
        await menu.click();
        await expect(page.locator('[data-nav-scroll]')).toBeHidden();
      } else {
        await expect(menu).toBeHidden();
      }
      // Five screens this module did not build, in the same shell: none is wider than its window.
      for (const route of [
        '/',
        '/customers',
        '/policies',
        '/insurers',
        '/office-legal-values',
      ]) {
        await page.goto(route);
        await settleLive(page);
        await expect(page.locator('main').first()).toBeVisible();
        await shoot(page, `shell${route.replace(/\//g, '-')}`, size.name);
        if (size.width < 1024) {
          await expect(page.locator('[data-nav-scroll]')).toBeHidden();
        }
      }

      // The agreement and form-template panes already chose their files the Arabic way.
      const insurers = await apiAs('manager');
      let insurerId = '';
      try {
        const res = await insurers.get('/insurers');
        expect(res.ok()).toBe(true);
        const body = (await res.json()) as
          { items: { id: string }[] } | { id: string }[];
        insurerId = (Array.isArray(body) ? body : body.items)[0]?.id ?? '';
      } finally {
        await insurers.dispose();
      }
      test.skip(insurerId === '', 'the office holds no insurer');
      // The agreement is the manager's: the signed copy is chosen through the product's button.
      await page.goto(`/insurers/${insurerId}`);
      await settleLive(page);
      await page.locator('[data-record-tabs] [data-tab="agreement"]').click();
      await settleLive(page);
      await shoot(page, '15-agreement-pane', size.name);

      // A form is added by the office administrator, in a panel.
      await signInLive(page, 'officeAdmin');
      await page.goto(`/insurers/${insurerId}`);
      await settleLive(page);
      await page.locator('[data-record-tabs] [data-tab="forms"]').click();
      await expect(page.getByTestId('insurer-form-templates')).toBeVisible({
        timeout: 20_000,
      });
      await page.getByTestId('insurer-forms-add').click();
      const forms = page.getByTestId('insurer-forms-panel');
      await expect(forms).toBeVisible();
      await expect
        .poll(async () => (await forms.boundingBox())?.x ?? -1)
        .toBeGreaterThanOrEqual(0);
      await expect(page.getByTestId('insurer-forms-word-choose')).toBeVisible();
      await shoot(page, '14-form-template-file-control', size.name, false);
    });

    test('an employee holding no claim code: the refusal and its reason', async ({
      page,
    }) => {
      await signInLive(page, 'finance');
      await page.goto('/claims');
      await settleLive(page);
      await expect(page.locator('main [role="alert"]')).toContainText(
        'ليست لديك صلاحية عرض المطالبات',
      );
      await shoot(page, '11-refused', size.name);
    });
  });
}
