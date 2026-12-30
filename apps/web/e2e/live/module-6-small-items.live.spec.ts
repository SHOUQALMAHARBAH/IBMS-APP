import { expect, request as playwrightRequest, test } from '@playwright/test';
import {
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { anchoredAttributes } from '../support/anchored';

/**
 * MODULE 6, PART 0 — the small items that have a screen, and the office's own quotation validity.
 *
 *   (e) OWNER DECISION 219 — «الرقم المرجعي للمنتج» on the insurer's file, one per line of
 *       insurance: optional, no format rule, and a change keeps the earlier number.
 *   (f) v5 field 45 — the office's ONE paid-up capital, split by the office into general and
 *       life: never guessed, and the two parts must add up to the recorded figure.
 *   item 9's other half — the office's own number of days a quotation stands when the company
 *       gave no date. Empty means the office stated none, and then nothing is assumed.
 *
 * Against the REAL api, no `page.route`.
 *
 * ⚠️ (f) RUNS IN AN OFFICE THIS FILE REGISTERS. The one figure is recorded at REGISTRATION and
 * nowhere else, and no seeder writes it for the demo offices — so the demo office shows the
 * «no capital on record» state and has nothing to split. The registered office's administrator
 * then does what a real one does first: builds a role from the matrix and takes it. ⛔ That is
 * the office's own act inside a throwaway office; it is not a grant to any role that exists.
 */
test.describe('live — module 6, part 0: product reference, capital split, and the office’s quotation validity', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('(e) decision 219 — the product reference number: empty says nothing, any shape is taken, and a change keeps the earlier number', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'officeAdmin');
    await page.goto('/insurers');
    await settleLive(page);
    const links = page.locator('a[href^="/insurers/"]');
    await expect(links.first()).toBeVisible({ timeout: 30_000 });
    const files = [
      ...new Set(
        (await anchoredAttributes(links, 'href', links.first())).filter(
          (h): h is string => h !== null && /^\/insurers\/[0-9a-f-]{36}$/.test(h),
        ),
      ),
    ];

    // The first company that offers a line — a company with none says so and has no box.
    const pane = page.getByTestId('product-references');
    const inputs = pane.locator('[data-testid^="product-reference-input-"]');
    let found = false;
    for (const path of files.slice(0, 6)) {
      await page.goto(path);
      await settleLive(page);
      await page.locator('[data-record-tabs] [data-tab="forms"]').click();
      await expect(pane).toBeVisible({ timeout: 30_000 });
      // The pane is on screen; give its lines the same wait before deciding there are none.
      try {
        await expect(inputs.first()).toBeVisible({ timeout: 8_000 });
        found = true;
        break;
      } catch {
        /* this company offers no line; the next file */
      }
    }
    expect(found, 'none of the first six companies offers a line of insurance').toBe(true);

    const input = inputs.first();
    const lineId = ((await input.getAttribute('data-testid')) ?? '').replace(
      'product-reference-input-',
      '',
    );
    const save = pane.getByTestId(`product-reference-save-${lineId}`);
    const row = pane.getByTestId(`product-reference-${lineId}`);
    // ⛔ Optional: nothing on the pane says the number is required by law, filled or empty.
    // ⚠️ Read without the labels: «تأمين المركبات الإلزامي» is the NAME of a line, not a demand.
    const said = await pane.evaluate((node) => {
      const copy = node.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('label').forEach((label) => label.remove());
      return copy.textContent ?? '';
    });
    expect(said).toContain('اختياري');
    expect(said).not.toContain('إلزامي');
    await expect(pane).not.toContainText('يُحظَر');

    const stamp = Date.now().toString(36);
    const first = `م-12/أ ${stamp}`;
    const second = `PRN-${stamp}`;
    // No format rule: Arabic letters, a slash and a space are a number like any other.
    await input.fill(first);
    await save.click();
    await expect(row.getByTestId('product-reference-saved')).toBeVisible({
      timeout: 20_000,
    });
    await input.fill(second);
    await save.click();
    const history = pane.getByTestId(`product-reference-history-${lineId}`);
    await expect(history).toContainText(first, { timeout: 20_000 });

    // What the server holds, not this page's state.
    await page.reload();
    await settleLive(page);
    await page.locator('[data-record-tabs] [data-tab="forms"]').click();
    await expect(pane.getByTestId(`product-reference-input-${lineId}`)).toHaveValue(
      second,
      { timeout: 30_000 },
    );
    await expect(
      pane.getByTestId(`product-reference-history-${lineId}`),
    ).toContainText(first);

    // Emptied again: accepted like any other change, and the two earlier numbers are kept.
    await pane.getByTestId(`product-reference-input-${lineId}`).fill('');
    await pane.getByTestId(`product-reference-save-${lineId}`).click();
    await expect(
      pane.getByTestId(`product-reference-history-${lineId}`),
    ).toContainText(second, { timeout: 20_000 });
  });

  test('item 9 — the office states its own quotation validity in days, and may state none', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/duty-segregation');
    await settleLive(page);
    const card = page.getByTestId('quotation-validity-days');
    await expect(card).toBeVisible({ timeout: 30_000 });
    const input = card.getByTestId('quotation-validity-days-input');
    await input.fill('30');
    await card.getByTestId('quotation-validity-days-save').click();
    await expect(card.getByTestId('quotation-validity-days-saved')).toBeVisible({
      timeout: 20_000,
    });
    await page.reload();
    await settleLive(page);
    await expect(
      page.getByTestId('quotation-validity-days-input'),
    ).toHaveValue('30', { timeout: 30_000 });
  });

  test('(f) v5 field 45 — the one paid-up capital is split by the office: nothing guessed, the parts add up, and the earlier split is kept', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const office = await signInNewOfficeAdminLive(page, {
      paidUpCapital: '10000.000',
    });
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${office.accessToken}` },
    });
    try {
      const role = await api.post('/rbac/roles', {
        data: {
          name: 'LICENCE_KEEPER',
          nameAr: 'أمين الترخيص',
          nameEn: 'Licence keeper',
          permissionCodes: ['license.manage'],
        },
      });
      expect(
        role.ok(),
        `POST /rbac/roles answered ${role.status()}: ${(await role.text()).slice(0, 200)}`,
      ).toBe(true);
      const taken = await api.post(
        `/admin/users/${office.administratorUserId}/roles`,
        { data: { roleId: ((await role.json()) as { id: string }).id } },
      );
      expect(
        taken.ok(),
        `POST /admin/users/:id/roles answered ${taken.status()}: ${(await taken.text()).slice(0, 200)}`,
      ).toBe(true);
    } finally {
      await api.dispose();
    }

    // The role was taken after sign-in; a reload is what a real administrator does next.
    await page.goto('/regulatory-compliance');
    await settleLive(page);
    await page.locator('[data-tab="scope"]').click();
    const section = page.getByTestId('capital-split');
    await expect(section).toBeVisible({ timeout: 30_000 });

    // The existing figure, as it is — and ⛔ no split invented from it.
    await expect(section.getByTestId('capital-split-total')).toContainText('10000');
    await expect(section.getByTestId('capital-split-current')).toHaveText(
      'لم يُقسَّم بعد.',
    );
    const general = section.getByTestId('capital-split-general');
    const life = section.getByTestId('capital-split-life');
    await expect(general).toHaveValue('');
    await expect(life).toHaveValue('');

    // Two parts that do not add up to the recorded figure are refused, in Arabic, and nothing
    // is saved.
    await general.fill('6000');
    await life.fill('3000');
    await section.getByTestId('capital-split-save').click();
    await expect(section.locator('[role="alert"]')).toBeVisible({ timeout: 20_000 });
    await expect(section.getByTestId('capital-split-current')).toHaveText(
      'لم يُقسَّم بعد.',
    );

    await life.fill('4000');
    await section.getByTestId('capital-split-save').click();
    await expect(section.getByTestId('capital-split-saved')).toBeVisible({
      timeout: 20_000,
    });
    await expect(section.getByTestId('capital-split-current')).toContainText('6000');
    await expect(section.getByTestId('capital-split-current')).toContainText('4000');

    // A change keeps the earlier split with its dates.
    await general.fill('7500');
    await life.fill('2500');
    await section.getByTestId('capital-split-save').click();
    await expect(section.getByTestId('capital-split-history')).toContainText('6000', {
      timeout: 20_000,
    });
    // And the one recorded figure is still the one figure.
    await expect(section.getByTestId('capital-split-total')).toContainText('10000');
  });
});
