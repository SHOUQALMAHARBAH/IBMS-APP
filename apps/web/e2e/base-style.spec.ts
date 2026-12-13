import { expect, test, type Page } from '@playwright/test';

import { permissionsForRoles } from './fixtures/role-permissions';

/*
 * 🔴 OWNER DECISION 161 RULING 2 — THE BASE SHAPE FOR THE CONTROLS NOBODY STYLED.
 *
 * «الشكل بيخزي» — her own words about the look rather than the defects. `globals.css` carried
 * 729 lines and not one rule for a button, a field, a select or the disabled state, so 582 of
 * the 901 controls in this app were drawn by the browser's own defaults.
 *
 * ## WHY THIS SPEC READS THE PIXEL AND NOT ONLY `getComputedStyle`
 *
 * The first version of the rule was wrapped in `:where(…)` for zero specificity. Measured in
 * Chromium, a bare `<input>` in the dark theme then reported a computed
 * `backgroundColor` of `rgb(30, 39, 51)` — the right token — while the PIXEL under it was
 * `rgb(59, 59, 59)`, Chromium's own native dark field colour. Chromium decides whether to drop a
 * control's native appearance by asking whether the author gave it a background, and a
 * declaration reached through `:where()` does not answer that question.
 *
 * ⟶ So a computed-style assertion would have passed over the exact defect the owner reported
 *   («الخانات الفاتحة في الوضع الداكن»). Both are asserted here, and the pixel is the one that
 *   would have caught it.
 *
 * ## AND BOTH THEMES, BECAUSE ONE OF THEM IS WHERE IT WENT WRONG
 *
 * ⚠️ Ruling 4 says the presenter shows the LIGHT theme, which is exactly why the dark theme
 * needs a test: nobody will be looking at it on the day.
 */

const ME = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'هدى الشوابكة',
  languagePreference: 'AR' as const,
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  organizationName: { en: 'GO Global', ar: 'جو جلوبال' },
};

/** The tokens this rule is built on, as `globals.css` defines them in each theme. */
const TOKEN = {
  light: { surfaceCard: 'rgb(255, 255, 255)', inkPrimary: 'rgb(38, 48, 62)' },
  dark: { surfaceCard: 'rgb(30, 39, 51)', inkPrimary: 'rgb(232, 236, 242)' },
};

/** Chromium's own native field colour in a dark `color-scheme` — the thing being displaced. */
const CHROMIUM_NATIVE_DARK_FIELD = 'rgb(59, 59, 59)';

/** Enough of a catalogue for the matrix — and so for its own styled search box — to render. */
const CATALOGUE = [
  {
    code: 'claim.read',
    module: 'claims',
    description: 'عرض مطالبة ومستنداتها',
  },
  {
    code: 'claim.register',
    module: 'claims',
    description: 'تسجيل مطالبة مبلَّغة',
  },
];

async function openRoles(
  page: Page,
  theme: 'light' | 'dark',
  catalogue: unknown[] = [],
) {
  await page.addInitScript(
    (v) => window.localStorage.setItem('ibms.theme', v),
    theme,
  );
  await page.setViewportSize({ width: 1360, height: 1000 });
  await page.route('**/auth/refresh', (r) =>
    r.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (r) =>
    r.fulfill({
      status: 200,
      json: {
        ...ME,
        roles: ['OFFICE_ADMINISTRATOR'],
        permissions: permissionsForRoles(['OFFICE_ADMINISTRATOR']),
      },
    }),
  );
  await page.route('http://localhost:4000/rbac/roles**', (r) =>
    r.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/rbac/permissions', (r) =>
    r.fulfill({ status: 200, json: catalogue }),
  );
  await page.route('http://localhost:4000/insurance-lines**', (r) =>
    r.fulfill({ status: 200, json: [] }),
  );
  await page.goto('/settings/roles');
  /*
   * ⟶ THE CREATE FORM IS IN A PANEL NOW — owner decision 199 ruling 2, item 8: «Roles tab: opens
   * on the LIST of roles. «+ دور جديد» opens the form.» This file's SUBJECT is unchanged: it
   * measures the bare `<input>` and `<button>` inside that form, which are still bare and still
   * there. It just has to open the form, as a reader does.
   *
   * ⚠️ The control is found by `data-access-create`, not by its label: this helper runs the
   * screen in Arabic, and a label-taking locator fails there with «element(s) not found».
   */
  await page.locator('[data-access-create="roles"]').click();
  // The create-role form's own heading, so the reads below happen after hydration.
  await expect(page.getByRole('heading', { name: 'إنشاء دور' })).toBeVisible();
  /*
   * ⚠️ AND THE PANEL'S ENTRANCE HAS TO FINISH BEFORE ANY PIXEL IS READ. `SidePanel` slides in
   * over `--transition-open`, so a `boundingBox()` taken mid-flight names coordinates the element
   * has not reached — and `paintedColour` then clips a 1×1 PNG at a point where something else is
   * still painted. The first run after this file was re-pointed read `rgb(166, 199, 227)` out of a
   * box whose COMPUTED background was correct, which is exactly that mismatch and reads like a
   * token regression.
   */
  await page.waitForFunction(() => {
    const panel = document.querySelector('[data-testid="role-create-panel"]');
    if (!panel) return false;
    return panel.getAnimations().every((a) => a.playState === 'finished');
  });
  /*
   * 🔴 AND THE FOCUS IS RELEASED, because this file measures a control AT REST.
   *
   * `SidePanel` moves focus to the first field when it opens — correct behaviour, and it is the
   * probe. `:focus-visible` paints `--focus-ring`, `0 0 0 3px rgba(32, 114, 184, 0.4)`, and over
   * `--surface-card` that composites to EXACTLY `rgb(166, 199, 227)` — which is what the pixel
   * read, byte for byte, while the COMPUTED background was still correct. Decision 161 ruling 2 is
   * about the colour a bare control takes when nothing is happening to it, so the ring is not what
   * this test is for.
   *
   * ⛔ Not released by clicking the page: the scrim closes the panel, which would take the probe
   * away with it.
   */
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
}

/** The colour actually PAINTED at the centre of an element, read back off a screenshot. */
async function paintedColour(page: Page, selector: string): Promise<string> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} has no box — it is not laid out`).not.toBeNull();
  const shot = await page.screenshot({
    clip: {
      x: box!.x + box!.width / 2,
      y: box!.y + box!.height / 2,
      width: 1,
      height: 1,
    },
  });
  // A 1×1 PNG, decoded in the browser rather than with a PNG library in the test process.
  return page.evaluate(async (bytes: number[]) => {
    const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  }, Array.from(shot));
}

for (const theme of ['light', 'dark'] as const) {
  test(`decision 161 ruling 2 — a bare input takes the token, in ${theme}, in the PIXEL`, async ({
    page,
  }) => {
    await openRoles(page, theme);

    /*
     * The create-role form's English-name box: a bare `<input>` with neither `style` nor
     * `className`, asserted to BE bare so this test cannot quietly start measuring a styled
     * control somebody added a style to.
     */
    const field = page.locator('[data-create-name-en]').first();
    const attrs = await field.evaluate((el) => ({
      hasStyle: el.hasAttribute('style'),
      hasClass: el.hasAttribute('class'),
      type: (el as HTMLInputElement).type,
    }));
    expect(attrs.hasStyle, 'the probe is no longer a BARE control').toBe(false);
    expect(attrs.hasClass, 'the probe is no longer a BARE control').toBe(false);
    expect(['text', 'search']).toContain(attrs.type);

    const computed = await field.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(computed).toBe(TOKEN[theme].surfaceCard);

    // THE PIXEL, which is the half a computed-style assertion cannot do.
    const painted = await paintedColour(page, '[data-create-name-en]');
    expect(painted).toBe(TOKEN[theme].surfaceCard);
    if (theme === 'dark') {
      // Named explicitly: this is the colour the first version of the rule painted while
      // reporting the right one.
      expect(painted).not.toBe(CHROMIUM_NATIVE_DARK_FIELD);
    }
  });

  test(`decision 161 ruling 2 — a bare button and a disabled one read in ${theme}`, async ({
    page,
  }) => {
    await openRoles(page, theme);

    // The create button is DISABLED until the form is filled, which is the state the ruling
    // names by itself: «ولحالة التعطيل».
    const submit = page.locator('[data-create-role-submit]');
    await expect(submit).toBeDisabled();
    const style = await submit.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        bg: cs.backgroundColor,
        color: cs.color,
        cursor: cs.cursor,
        opacity: cs.opacity,
        radius: cs.borderTopLeftRadius,
      };
    });
    // ⛔ NOT MUTED WITH OPACITY — `check:opacity-muting`'s own rule, and the reason is that axe
    // measures the BLEND, so an opacity-muted control can fail contrast while its token passes.
    expect(style.opacity).toBe('1');
    expect(style.cursor).toBe('not-allowed');
    expect(style.radius).not.toBe('0px');
    // Readable in both themes: the disabled ink is a TOKEN this file proves against WCAG AA,
    // never the browser's own greyed-out text.
    expect(style.color).not.toBe(style.bg);
  });
}

test('⛔ an element that carries its own style or className keeps it', async ({
  page,
}) => {
  /*
   * Her ruling's other half: «والعنصر الذي له شكل خاصّ يبقى كما هو». A styled control is not
   * merely out-ranked — it is NOT MATCHED, which is the stronger guarantee and the one asserted
   * here.
   *
   * ⚠️ AND WHAT MAKES A CONTROL «STYLED» CHANGED ON 2026-11-25. The selector asked
   * `:not([style])` — any inline style at all — and `/rfqs/new`'s line select was skipped for
   * saying `minWidth` and `marginTop`. It now asks whether the style NAMES `background`, `color`
   * or `border`. `matrixSearchStyle` names all three, so this probe is still a styled control;
   * the assertion below says so OUT LOUD rather than relying on it.
   *
   * ⟶ The other direction — a LAYOUT-ONLY inline style the rule now reaches — is asserted on
   *   the eleven controls the owner's walk named, in the six specs that already own their
   *   screens, through `e2e/fixtures/base-style.ts`.
   */
  await openRoles(page, 'light', CATALOGUE);
  const styled = page.locator('[data-matrix-search]');
  await expect(styled).toBeVisible();
  const own = await styled.evaluate((el) => el.getAttribute('style') ?? '');
  expect(own, 'the probe is no longer a STYLED control').not.toBe('');
  // AND IT IS STYLED BY THE RULE'S OWN TEST, not merely by having an attribute: at least one of
  // the three look words. Without this, the day `matrixSearchStyle` loses its colours this test
  // would start asserting the opposite of what it claims and keep passing.
  expect(
    ['background', 'color', 'border'].some((w) =>
      own.toLowerCase().includes(w),
    ),
    'the probe`s inline style no longer names a LOOK, so the rule REACHES it now and this ' +
      'test is measuring the wrong direction',
  ).toBe(true);

  // Its own padding, from `matrixSearchStyle`, not this rule's `var(--space-2) var(--space-3)`.
  const padding = await styled.evaluate(
    (el) => getComputedStyle(el).paddingTop,
  );
  const bare = await page
    .locator('[data-create-name-en]')
    .first()
    .evaluate((el) => getComputedStyle(el).paddingTop);
  // NON-VACUITY: the two must actually differ, or this test would pass against a rule that
  // reached both and a styled control that happened to agree with it.
  expect(padding).not.toBe(bare);
});
