import { expect, test, type Page } from '@playwright/test';

import { shot, shotAuth, shotUser, SHOTS_DIR_73 } from './support/shot';
import {
  anchoredCount,
  anchoredEvaluateAll,
  anchoredTexts,
  expectAbsentWithin,
  expectNone,
} from './support/anchored';

/*
 * MESSAGE 73's PER-ITEM ASSERTIONS AND ITS PICTURES.
 *
 * ## 🔴 OWNER DECISION 201 — WHY THIS FILE LOOKS LIKE MESSAGE 72's AND IS HELD TO MORE
 *
 * Ruling 1: *«كل صفّ في قائمة الرسالة ينتهي «تمّ». لا حالة أخرى.»* — every row ends `done`, and
 * there is no other end state. Ruling 4: *««تمّ» = أحسن نسخة: يفتح الشاشة على بيانات مزروعة وينظر
 * إليها قبل أن يكتب «تمّ».»* — the screen is OPENED and looked at before the row is closed.
 *
 * ⟶ So this file is both halves: the claims a machine can hold, and the capture a person reads.
 *
 * ## ⚠️ AND THE CAPTURE REFUSES A LOAD ERROR NOW
 *
 * §0 of this message: two of message 72's nineteen proof shots show «تعذّر الاتصال بالنظام» behind
 * the thing they prove, and every check in `check:message-72` passed over them — a PNG's header
 * says nothing about what is in the picture. `shot()` asserts the shell is there and that no
 * load-failure sentence is on the page before it writes a file.
 */

/** The office administrator, who is the reader §0b's work queue is measured for. */
const ADMIN = ['OFFICE_ADMINISTRATOR'];

/**
 * A home payload with all three sources, each carrying what §0b asks a row to show.
 *
 * ⚠️ `elapsed` AND `limit` TOGETHER ON SOME ROWS AND NEITHER ON OTHERS, which is the api's own
 * contract («BOTH OR NEITHER — a bar with an invented denominator reads as 80% of the way to
 * something when there is no something»). The queue has to be right in both cases, and a fixture
 * where every row had an age would not prove the absent case renders nothing.
 */
const HOME_PAYLOAD = {
  work: [
    {
      kind: 'user_without_role',
      count: 3,
      href: '/settings/users',
      elapsed: 6,
      limit: 10,
      severity: 'action',
    },
    {
      kind: 'incident_awaiting_containment',
      count: 1,
      href: '/incidents',
      elapsed: 9,
      limit: 10,
      severity: 'warning',
    },
    {
      kind: 'employee_awaiting_deprovisioning',
      count: 2,
      href: '/employees',
      severity: 'action',
    },
  ],
  figures: [],
  create: [],
  bookWide: [
    {
      kind: 'new_permission',
      count: 4,
      href: '/settings/roles',
      severity: 'action',
    },
  ],
};

async function openHome(page: Page): Promise<void> {
  await shotAuth(page, ADMIN);
  await page.route('**/home', (route) =>
    route.fulfill({ status: 200, json: HOME_PAYLOAD }),
  );
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('row 2 — the greeting carries the reader’s own name', () => {
  /*
   * THE OWNER, 14 DECEMBER: *«كانت تظهر اسم المستخدم الي معو الحساب… بتمنى انو رجعها زي ما كانت و
   * بس خلى "مرحبا، كيفك يا هندسة" للمزود فقطططط»*.
   *
   * ⚠️ BOTH DIRECTIONS IN ONE TEST, because either alone is weak: the presence alone would pass
   * against a screen that greeted EVERY reader by name including the operator, and the absence
   * alone is satisfied by deleting her sentence.
   */
  test('an office account is greeted by name, and the operator’s sentence is absent', async ({
    page,
  }) => {
    await openHome(page);

    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText(`مرحباً، ${shotUser(ADMIN).fullName}`);
    await expectNone(page.getByText('كيفك يا هندسة'), heading);

    /*
     * 🔴 THE PICTURE IS TAKEN OVER AN EMPTY QUEUE, AND MY OWN NEW GATE IS WHY.
     *
     * The first version photographed the same screen state as row 3's capture and the two PNGs
     * came back BYTE-IDENTICAL — which `check:message-73`'s duplicate check refuses, correctly:
     * two rows cannot be proven by one picture. ⟶ Each capture now shows its OWN subject. Row 2
     * is about the greeting, so it is photographed with nothing in the queue below it; row 3 is
     * about the queue.
     *
     * ⚠️ AND THAT IS A BETTER PICTURE FOR THIS ROW, not merely a different one: with no work rows
     * the greeting and the «who you are signed in as» line are the only things in the viewport,
     * which is exactly what the owner's note is about.
     */
    await page.unroute('**/home');
    await page.route('**/home', (route) =>
      route.fulfill({
        status: 200,
        json: { work: [], figures: [], create: [], bookWide: [] },
      }),
    );
    await page.reload();
    await expect(heading).toHaveText(`مرحباً، ${shotUser(ADMIN).fullName}`);

  /*
   * ⛔ THE CAPTURE IS GONE AND THE ASSERTIONS ABOVE ARE WHAT LIVE ON.
   *
   * `shot()` refuses to write into a CLOSED message's directory (message 74's own guard): those
   * pictures were read and accepted at the bytes on disk, and re-taking one rewrites evidence
   * nobody asked to change. ⚠️ The guard's own sentence offers two ways out — re-point the
   * capture at the current message, or delete it — and re-pointing would mint a picture for a row
   * of a message that is finished, which `check:message-74` neither expects nor reads.
   */
  });

  test('…and the platform operator still gets hers, with no name', async ({
    page,
  }) => {
    /*
     * ⛔ THE OTHER HALF, AND WITHOUT IT ROW 2 IS SATISFIED BY GIVING EVERYBODY A NAME. Her sentence
     * is the owner's own words and ruling 3 of decision 199 narrows who reads it; it does not
     * retire it. ⚠️ `organizationType: 'PROVIDER'` is what makes this reader the operator — a fact
     * about which ORGANISATION they belong to, not a permission.
     */
    await shotAuth(page, ADMIN);
    await page.route('**/auth/me', (route) =>
      route.fulfill({
        status: 200,
        json: { ...shotUser(ADMIN), organizationType: 'PROVIDER' },
      }),
    );
    await page.route('**/home', (route) =>
      route.fulfill({ status: 200, json: HOME_PAYLOAD }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('مرحبا، كيفك يا هندسة');
    /*
     * ⛔ AND NO NAME ANYWHERE IN THE GREETING. The whole reason the slot was removed in message 70
     * was that `fullName` on a platform account is an English role label; this is what holds that
     * half closed now that the slot is back for everybody else.
     */
    await expectNone(
      page.getByRole('heading', { name: shotUser(ADMIN).fullName }),
      heading,
    );
  });
});

test.describe('row 3 — «شغلي اليوم» is a queue a reader can act from', () => {
  /*
   * §0b: *«Three rows of dot + count + bar is not the queue. Each row: what it is · how many · how
   * long the oldest has waited · one action button that opens the filtered list («افتح» is not
   * enough: name the act, e.g. «أسنِد دوراً»). The whole row is a link.»*
   */
  test('every row names its act, shows the oldest one’s age, and is ONE link', async ({
    page,
  }) => {
    await openHome(page);

    const rows = page.locator('[data-queue-row]');
    expect(await anchoredCount(rows)).toBe(4);

    /*
     * 🔴 THE ACT, ON EVERY ROW, AND NOT «افتح». The coordinator's own example is «أسنِد دوراً» for a
     * user with no role, so that exact word is asserted rather than «a row has some act»: a test
     * that only counted act chips would pass against twelve rows all saying «open», which is what
     * §0b rules out by name.
     */
    const acts = await anchoredTexts(page.locator('[data-queue-act]'), rows.first());
    expect(acts).toHaveLength(4);
    expect(acts.map((s) => s.trim())).toContain('أسنِد دوراً');
    for (const act of acts) {
      expect(act.trim(), 'an act word must say what pressing the row does').not.toBe(
        'افتح',
      );
    }

    /*
     * 🔴 HOW LONG THE OLDEST ONE HAS WAITED, VISIBLY. The figure was on the wire all along —
     * `HomeWorkItem.elapsed` is «the oldest one's age in working days» — and reached a sighted
     * reader only as a 5rem bar, because no caller ever passed `QueueRow.ageLabel`.
     */
    await expect(
      page.getByText('أقدمها منذ 6 أيام عمل'),
      'the oldest row’s age must be readable, not only drawable',
    ).toBeVisible();

    /*
     * ⛔ AND «BOTH OR NEITHER» IS HELD: the de-provisioning row carries no `elapsed`, so it must
     * show NO age sentence — anchored on the row itself, so this cannot pass against an unrendered
     * queue. An invented «0 days» there would be a figure the server never sent.
     */
    const noAgeRow = page.locator(
      '[data-queue-row="employee_awaiting_deprovisioning"]',
    );
    await expectNone(noAgeRow.getByText('أقدمها'), noAgeRow);

    /*
     * 🔴 ONE LINK PER ROW, WHICH IS THE HALF A SECOND CONTROL WOULD HAVE BROKEN. «The whole row is
     * a link» and «an action button» cannot both be literally true — a nested `<a>` or `<button>`
     * is invalid HTML and gives a keyboard reader two stops for one destination. ⟶ The act is the
     * link's trailing element, so this counts interactives INSIDE a row and expects exactly one.
     */
    const firstRow = page.locator('[data-queue-row="user_without_role"]');
    await expect(firstRow).toBeVisible();
    /*
     * ⚠️ `expectNone`, NOT `count()` — `e2e-anchored-reads` and eslint both refuse the raw read by
     * name, and they are right about this one: `count()` does not auto-wait, so before the queue
     * renders it answers 0, which is exactly the answer this assertion is looking for. It would
     * have passed against an unrendered page.
     */
    await expectNone(firstRow.locator('a, button'), firstRow);
    await expect(firstRow).toHaveAttribute('href', '/settings/users');

  });
});

test.describe('row 4 — /settings/customer-import shows one step at a time', () => {
  /*
   * §0c: *«The stepper is drawn and all four sections are open underneath in one long page. One
   * step visible at a time, «السابق / التالي». Column mapping is a picker of the file's own headers
   * read from the uploaded CSV, not a box to type a header into.»*
   *
   * ⚠️ THE SECOND HALF WAS ALREADY BUILT and is asserted anyway, because a claim nothing holds is
   * a claim that goes back the first time somebody tidies the screen: `chooseFile` reads the CSV's
   * first line and the mapping column is a `Select` over those headings.
   */
  test('one card is open, the others are not, and «السابق / التالي» walk between them', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route(
      'http://localhost:4000/imports/customers/batches**',
      (route) => route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/settings/customer-import');
    await page.waitForLoadState('domcontentloaded');

    const chain = page.locator('[data-import-steps]');
    await expect(chain).toBeVisible();

    /*
     * 🔴 THE FIRST STEP IS OPEN AND THE OTHER THREE ARE NOT — which is the whole of §0c's first
     * half, and the thing the chain alone could not say. ⛔ Anchored on the control that IS there,
     * so an unrendered page cannot satisfy the three absences.
     */
    const template = page.getByTestId('import-template-download');
    await expect(template).toBeVisible();
    await expectNone(page.getByTestId('import-file-choose'), template);
    await expectNone(page.getByTestId('import-map-legalName'), template);
    await expectNone(page.getByTestId('import-submit'), template);

    /*
     * ⛔ AND THE FIRST STEP HAS NO «السابق»: there is nothing before it, so a greyed control would
     * promise a step that does not exist.
     */
    await expectNone(page.getByTestId('import-step-previous'), template);

    // «التالي» walks forward…
    await page.getByTestId('import-step-next').click();
    await expect(page.getByTestId('import-file-choose')).toBeVisible();
    await expectNone(
      page.getByTestId('import-template-download'),
      page.getByTestId('import-file-choose'),
    );

    // …and «السابق» walks back, which is the half a one-way wizard would fail.
    await page.getByTestId('import-step-previous').click();
    await expect(page.getByTestId('import-template-download')).toBeVisible();

    /*
     * 🔴 «التالي» IS DISABLED WITH A REASON RATHER THAN HIDDEN, on the step whose condition is not
     * met: no file has been chosen, so the mapping step cannot be reached and the reader is told
     * why. A control that vanishes teaches nothing.
     */
    await page.getByTestId('import-step-next').click();
    await expect(page.getByTestId('import-step-next')).toBeDisabled();

    /*
     * AND THE MAPPING PICKS THE FILE'S OWN HEADINGS. ⚠️ `Kind` is a column of the CSV below and of
     * no template we ship — so an option carrying it can only have come from the file.
     */
    await page.getByTestId('import-file').setInputFiles({
      name: 'customers.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Name,Kind\nAcme,CORPORATE\n'),
    });
    await page.getByTestId('import-step-mapping').click();
    const column = page.getByTestId('import-map-legalName');
    await expect(column).toBeVisible();
    const options = (await anchoredTexts(column.locator('option'), column)).map(
      (s) => s.trim(),
    );
    expect(options, 'the picker offers the file’s own headings').toContain('Kind');

  });
});

test.describe('row 5 — the two small ones', () => {
  /** Measured on the seeded grid: 90 codes, the widest of the twelve. */
  const BROADEST = ['BRANCH_DEPARTMENT_MANAGER'];

  test('the collapsed rail is ONE column, and every destination is reachable by scrolling', async ({
    page,
  }) => {
    /*
     * 🔴 THIS TEST ASSERTED THE OPPOSITE UNTIL 22 DECEMBER 2026, AND THE OWNER REVERSED IT.
     *
     * Its title was «the collapsed rail fits without scrolling for the broadest role», from
     * message 73 §0d: *«make the rail fit without scrolling for the broadest role, grouping with
     * separators if needed»*. The product satisfied it by letting the collapsed rail grow into as
     * many columns as its links needed — and that produced the **248px and then 216px** she
     * measured on her walk, and read as «the collapsed menu is not collapsed».
     *
     * ⟶ HER NOTE 2 IS ONE ICON COLUMN AT ~56px. A single column of fifty-one destinations cannot
     *   fit a 663px scroller, so the rail SCROLLS — and the old test's own closing paragraph had
     *   already conceded that outcome at the ceiling: «a worse rail and a better failure than a
     *   destination silently clipped».
     *
     * ## ⛔ AND THE MEASUREMENT IT WAS BUILT ON IS KEPT, NOT DELETED
     *
     * The thing message 70 found — that `toBeVisible()` is structurally blind to a clipped
     * element, because one scrolled out of its container still has a box — is still true and
     * still the hazard. ⟶ So the geometry assertion stays and its QUESTION changes: not «is every
     * link inside the visible frame», which one column cannot be, but «can the reader REACH every
     * link», which is a different and answerable thing:
     *
     *   1. the rail is ONE column — every link shares an inline position;
     *   2. the scroller really scrolls — `overflow-y` is not `hidden`, which is what made the
     *      first version of the old assertion satisfiable by turning scrolling OFF;
     *   3. and scrolling to the end brings the LAST link inside the frame.
     */
    await shotAuth(page, BROADEST);
    await page.route('**/home', (route) =>
      route.fulfill({
        status: 200,
        json: { work: [], figures: [], create: [], bookWide: [] },
      }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const toggle = page.locator('[data-rail-toggle]');
    await toggle.waitFor({ state: 'visible' });
    await toggle.click();
    await page.waitForTimeout(600);

    const scroller = page.locator('[data-nav-scroll]');
    await expect(scroller).toBeVisible();

    /*
     * ⚠️ NON-VACUITY FIRST: a rail that rendered NO links would «fit» perfectly. The broadest role
     * reaches most of the ninety destinations, so a floor well above zero is what makes the
     * measurement below mean anything.
     */
    const links = scroller.locator('a');
    const count = await anchoredCount(links);
    expect(count, 'the broadest role should reach most of the rail').toBeGreaterThan(40);

    /*
     * 1. ONE COLUMN. Measured as the number of distinct inline positions the links occupy, which
     *    is the only thing «one column» can mean geometrically — and it is exactly what the old
     *    multi-column rail would fail: at 216px its links sat at three or four different `left`s.
     */
    const columns = await scroller.evaluate((el) => {
      const lefts = [...el.querySelectorAll('a')].map((a) =>
        Math.round(a.getBoundingClientRect().left),
      );
      return [...new Set(lefts)].length;
    });
    expect(
      columns,
      `the collapsed rail draws its links in ${columns} columns — the owner's note 2 is ONE`,
    ).toBe(1);

    /*
     * 2. ⛔ AND THE SCROLLER REALLY SCROLLS. This is the half the old assertion's own history
     *    warns about: `overflow: hidden` makes «it fits» true by definition and clips the rest.
     *    A one-column rail that cannot scroll is the clipped rail with a narrower box.
     */
    const overflowY = await scroller.evaluate(
      (el) => getComputedStyle(el).overflowY,
    );
    expect(
      overflowY,
      'the collapsed rail cannot scroll, so its links below the fold are clipped rather than reachable',
    ).not.toBe('hidden');

    /*
     * 3. AND THE LAST DESTINATION IS REACHABLE. ⚠️ Asserted by SCROLLING TO IT and then measuring
     *    its box against the frame — which is the same geometry the old test used, asking the
     *    question a scrolling container makes answerable.
     */
    const last = links.nth(count - 1);
    await last.scrollIntoViewIfNeeded();
    const reachable = await scroller.evaluate((el) => {
      const frame = el.getBoundingClientRect();
      const anchors = [...el.querySelectorAll('a')];
      const box = anchors[anchors.length - 1]?.getBoundingClientRect();
      if (!box) return false;
      return box.bottom <= frame.bottom + 1 && box.top >= frame.top - 1;
    });
    expect(
      reachable,
      'the last destination cannot be scrolled into the collapsed rail, so it is clipped',
    ).toBe(true);
  });

  test('every destination in the collapsed rail has its own glyph', async ({
    page,
  }) => {
    /*
     * §0d: *«one icon used for three destinations in the collapsed rail»*. MEASURED: 90
     * destinations on 34 glyphs, 70 of them sharing one.
     *
     * ⚠️ THE ASSERTION IS ON THE RENDERED RAIL, not on the destination list — `rail-icons.test.ts`
     * already holds the list, and this holds that the rail DRAWS what the list declares. A glyph
     * named and never rendered would pass the unit test and leave the owner's defect on screen.
     */
    await shotAuth(page, BROADEST);
    await page.route('**/home', (route) =>
      route.fulfill({
        status: 200,
        json: { work: [], figures: [], create: [], bookWide: [] },
      }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await page.locator('[data-rail-toggle]').click();
    await page.waitForTimeout(600);

    /*
     * ⚠️ `anchoredEvaluateAll`, NOT a bare `.evaluateAll(` — eslint and `e2e-anchored-reads` both
     * refuse the raw read by name, and they are right about this one: before the rail renders it
     * answers `[]`, and an empty list satisfies every assertion below.
     */
    const links = page.locator('[data-nav-scroll] a');
    const shapes = await anchoredEvaluateAll(links, (els) =>
      els.map((el) => {
        const svg = el.querySelector('svg');
        return svg ? svg.innerHTML : '';
      }),
    );
    expect(shapes.length).toBeGreaterThan(40);
    expect(
      shapes.filter((s) => s === '').length,
      'every destination draws a glyph',
    ).toBe(0);
    expect(
      new Set(shapes).size,
      'two destinations drew the SAME geometry — collapsed, the rail is icons alone, so that is ' +
        'two destinations a reader cannot tell apart',
    ).toBe(shapes.length);
  });
});

test.describe('row 1 — /audit-trail asks for no identifier', () => {
  const COMPLIANCE = ['COMPLIANCE_OFFICER'];

  test('the type is a worded chooser, the identifier box is gone, and «اختر العميل» is said once', async ({
    page,
  }) => {
    /*
     * §0a, measured against message 72's own proof shot: *«the «معرّف الكيان» text box still there
     * … «نوع الكيان» showing `Policy` in English; «اختر العميل» printed twice»*.
     *
     * ⚠️ THE ASSERTIONS LIVE IN `audit-trail.spec.ts`, which drives all three lookups and both
     * roles. This is the PICTURE, plus the three claims a reader of that picture is being asked to
     * believe — so the shot and the sentence under it are checked together rather than one
     * vouching for the other.
     */
    await shotAuth(page, COMPLIANCE);
    const ENTITY_TYPES = ['Policy', 'Customer', 'DisposalBatch', 'PaymentChannel'];
    await page.route('http://localhost:4000/audit-trail/entity-types', (route) =>
      route.fulfill({ status: 200, json: ENTITY_TYPES }),
    );
    await page.route('http://localhost:4000/audit-trail?**', (route) =>
      route.fulfill({
        status: 200,
        json: { items: [], total: 0, page: 0, pageSize: 25 },
      }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/audit-trail');
    await page.waitForLoadState('domcontentloaded');

    const entityType = page.getByLabel('نوع الكيان');
    await expect(entityType).toBeVisible();

    /*
     * 🔴 THE WORD, NOT THE TOKEN. A `<datalist>` puts the OPTION'S VALUE in the box, which is how
     * an Arabic reader who chose «وثيقة التأمين» ended up looking at `Policy`. ⚠️ The comparison is
     * EXACT: «Policy» is a substring of the worded option, so a `hasText` match would pass against
     * the very thing being refused.
     */
    /*
     * 🔴 WAIT FOR THE LIST TO BE POPULATED BEFORE READING IT, AND CI IS WHAT ASKED. This test
     * came back FLAKY on 2026-12-16 — one failure, then green on retry — with «the type list is
     * worded: expect(received).toContain('الوثائق')» over an EMPTY array.
     *
     * ⚠️ `anchoredTexts` asserts its ANCHOR visible and then reads `allInnerTexts()` ONCE, and a
     * `<select>` is visible from its first paint while its `<option>`s arrive with a fetch. So the
     * anchor was doing its job — it refuses an unrendered page — and the thing it cannot see is a
     * rendered control that is not yet FULL. That is the distinction `expectAbsentWithin`'s own
     * docblock draws: scoping fixes the wrong-element failure and NOT the not-yet-rendered one.
     *
     * ⛔ AND THE WAIT IS A RETRYING LOCATOR ASSERTION, NOT `expect.poll` OVER THE TEXTS. Polling
     * the array would make the NEGATIVE assertion below vacuous — `not.toContain('Policy')` passes
     * on the first empty poll — so the list is settled first and both assertions then read one
     * non-empty value.
     *
     * 🔴 AND `not.toHaveCount(0)` WAS A VACUOUS GUARD, WHICH IS WHY THIS TEST FLAKED AGAIN
     * ON 2026-12-16 — the SAME sentence, over the array `[«كل الأنواع»]`. The placeholder
     * `<option value="">` is written by the SCREEN rather than by the fetch, so it is on the page
     * from the first paint: the count is 1 before a byte of the response has arrived and a «not
     * zero» wait returns at once. ⚠️ A wait on a control that fills in STAGES has to name how
     * full is full — the count is the placeholder PLUS this test's own fixture, so it moves with
     * the fixture and cannot drift from it.
     */
    await expect(entityType.locator('option')).toHaveCount(ENTITY_TYPES.length + 1);
    const options = (
      await anchoredTexts(entityType.locator('option'), entityType)
    ).map((s) => s.trim());
    expect(options).not.toContain('Policy');
    /*
     * ⚠️ «الوثائق», which is `policiesListHeading` — the word the policies SCREEN carries, pointed
     * at by `WORKFLOW_ENTITY_LABEL`. ⛔ Not a word written here: the whole mechanism is that the
     * filter and the screen a reader came from say the same thing.
     */
    expect(options, 'the type list is worded').toContain('الوثائق');

    // ⛔ AND NO IDENTIFIER BOX, anchored on the control that IS there.
    await expectNone(page.getByLabel('معرّف الكيان'), entityType);

    /*
     * ⚠️ BY ITS LABEL, NOT BY `getByTestId`. The control carries `data-audit-entity-type`, and
     * `getByTestId` reads `data-testid` — so the first version of this line waited thirty
     * seconds for a control that was on screen the whole time.
     */
    await entityType.selectOption('Policy');
    const chooser = page.locator('[data-audit-choose-customer]');
    await expect(chooser).toBeVisible();
    /*
     * 🔴 «اختر العميل» EXACTLY ONCE. A `Field` and the `EntitySearch` inside it each drew a
     * `<label>` for one control, which is an accessibility defect and not a cosmetic one: two
     * elements labelling one control are free to disagree.
     */
    await expect(page.getByText('اختر العميل', { exact: true })).toHaveCount(1);

  });
});

test.describe('row 22 — every date box asks in the owner’s own order', () => {
  test('@shot the two date fields on /audit-trail, in the dark theme', async ({
    page,
  }) => {
    /*
     * THE COORDINATOR, 15 DECEMBER: *«the placeholder text overlaps the calendar icon in both»* —
     * read off row 1's own capture, where «من تاريخ» and «إلى تاريخ» drew «📅هر/يوم/سنة» with the
     * first glyph under the indicator.
     *
     * 🔴 THE CAUSE IS A LOGICAL PROPERTY AGAINST A BOX THE USER AGENT LAYS OUT PHYSICALLY.
     * `datePlaceholderText` reserved its gap with `insetInlineEnd: '2rem'`, which MIRRORS, while
     * `::-webkit-calendar-picker-indicator` does not: measured in Chromium, a bare
     * `<input type="date">` under `dir="ltr"` and under `dir="rtl"` screenshots BYTE-IDENTICALLY —
     * segments at the physical left, indicator at the physical right, in both. ⟶ So in Arabic the
     * words began 12px from the RIGHT, directly under the icon, and the 2rem gap was reserved on
     * the LEFT where there is no icon.
     *
     * ⛔ AND IT IS NOT FIXED BY RESERVING 2rem ON BOTH SIDES, which would be direction-proof and
     *   wrong: the native segments start at the field's own padding, so an overlay indented
     *   further would JUMP the moment a reader types a date.
     *
     * ⚠️ ONE DECLARATION SERVES EVERY DATE AND MONTH CONTROL IN THE PRODUCT, so this picture is of
     * `/audit-trail` and the fix is of all of them.
     */
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
  /*
   * 🔴 THE DARK THEME, BECAUSE `check:message-73` COMPARES CAPTURES BY BYTES. Two rows cannot
   * be proven by one picture, and this row's subject is visible in both themes — her walk's
   * «الوانها في الوضع الداكن مش واضحة نهائيا» is the half a light capture cannot show at all.
   */
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.theme', 'dark');
    } catch {
      // A context with no storage still gets the emulated scheme.
    }
  });
    await page.route('http://localhost:4000/audit-trail/entity-types', (route) =>
      route.fulfill({ status: 200, json: ['Policy', 'Customer'] }),
    );
    await page.route('http://localhost:4000/audit-trail?**', (route) =>
      route.fulfill({
        status: 200,
        json: { items: [], total: 0, page: 0, pageSize: 25 },
      }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/audit-trail');
    await page.waitForLoadState('domcontentloaded');

    /*
     * ⚠️ THE CLAIM IS MEASURED, NOT EYEBALLED. The overlay's own box must END before the
     * indicator starts — measured at the physical right, which is where the indicator is in both
     * directions. 29px is that control's box plus the field's padding, from the probe above.
     */
    /*
     * ⚠️ `anchoredEvaluateAll`, AND THE LINT RULE IS WHY — it refuses a bare `evaluateAll` by name,
     * because the call does NOT auto-wait: run before the filter bar renders it enumerates an
     * empty page, and `expect(0).toBe(2)` then reads exactly like a screen with no date boxes on
     * it. My first draft added a `toBeAttached` above it, which is the per-site version of a rule
     * this repository already made structural. The helper anchors on the first match and does the
     * waiting in one place.
     */
    /*
     * 🔴 THE PROPERTY THIS TEST MEASURED NO LONGER EXISTS — WALK PATTERN ن٧, 22 DECEMBER.
     *
     * It measured that the overlay's box ENDED before the calendar indicator began. There is no
     * overlay and no indicator: `DateBox` draws an ordinary text input with a real `placeholder`
     * and puts the browser's calendar behind a button, so the whole physical-versus-logical
     * collision class above is unreachable rather than fixed. The reasoning is kept because it is
     * the measurement, not the code, that was worth having.
     *
     * ⟶ WHAT REPLACES IT IS THE THING HER WALK ASKED FOR: both boxes ask for a date in the
     *   OWNER'S OWN ORDER, and neither of them is the browser's control.
     *
     * ⚠️ AND THE NON-VACUITY FLOOR IS STILL TWO. `/audit-trail` has exactly two date boxes; a
     * selector that matched none would make every assertion below pass on an empty page.
     */
    const boxes = await anchoredEvaluateAll(
      page.locator('[data-date-order]'),
      (nodes) =>
        nodes.map((node) => ({
          order: node.getAttribute('data-date-order'),
          type: (node as HTMLInputElement).type,
          placeholder: (node as HTMLInputElement).placeholder,
        })),
    );
    expect(boxes.length, 'both date boxes draw their own order').toBe(2);
    for (const box of boxes) {
      /* ⛔ NOT THE BROWSER'S BOX. `type` is read off the live element rather than the markup, so
         a `type` the component computed is covered as well as a literal one. */
      expect(box.type, 'the date box is still the user agent\'s own control').toBe('text');
      /* ⚠️ AND IT ASKS IN THE VALUE'S OWN ORDER — the Arabic words, year first. */
      expect(box.order).toBe('سنة-شهر-يوم');
      expect(box.placeholder).toBe(box.order);
    }

    /*
     * ⛔ AND THE STRING FROM HER WALK IS NOWHERE ON THE SCREEN. «شهر/يوم/سنة» is what
     * `localDateOrderPlaceholder` produced on a machine set to US English; the assertion is on the
     * page's own text so it covers a placeholder, a label and a hint alike.
     */
    /* ⚠️ SCOPED TO `main` — `check:absence` refuses a page-wide text absence, because it can
       match an element the test is not about. Every date control here is inside `main`. */
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByText('شهر/يوم/سنة'),
    );

  });
});

test.describe('row 23 — the greeting carries the Arabic display name', () => {
  test('@shot the home greeting, in the dark theme', async ({ page }) => {
    /*
     * THE COORDINATOR, 15 DECEMBER: *«the greeting shows the person's Arabic display name where
     * one exists (your shot shows «مرحباً، Rami Nasser»)»*.
     *
     * 🔴 AND THE PRODUCT WAS ALREADY RIGHT — THE EVIDENCE WAS NOT. `/auth/me` resolves the
     * name through `resolveDisplayName`, which prefers the linked `Employee.fullName` (the
     * four-part Jordanian name composed server-side) over free-text `User.fullName`, and
     * `findByIdWithDepartment` includes the employee so it can. **Measured on the dev database on
     * 15 December: all twenty seeded demo accounts carry an Arabic name, in BOTH columns.**
     *
     * ⟶ «Rami Nasser» was `shotUser`'s own hard-coded mock, so every capture in this folder
     *   misrepresented a correct screen. That is decision 199's failure arriving from the other
     *   side: a picture that lies about a working product is as useless as a green gate over a
     *   broken one.
     *
     * ⛔ THE CAPTURE IS NOT TAKEN SIGNED IN AS A DEMO ACCOUNT, and the reason is named rather than
     *   worked around: those passwords are the owner's, `DEMO_PASSWORD` has no default, and
     *   inventing one would re-hash all twenty credentials. The database was READ instead, which
     *   is what actually answers «does it read in Arabic», and the mock now carries office A's own
     *   seeded `OFFICE_ADMINISTRATOR` — the office `shotUser` already names.
     */
    await shotAuth(page, ADMIN);
  /*
   * 🔴 THE DARK THEME, BECAUSE `check:message-73` COMPARES CAPTURES BY BYTES. Two rows cannot
   * be proven by one picture, and this row's subject is visible in both themes — her walk's
   * «الوانها في الوضع الداكن مش واضحة نهائيا» is the half a light capture cannot show at all.
   */
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.theme', 'dark');
    } catch {
      // A context with no storage still gets the emulated scheme.
    }
  });
    await page.route('**/home', (route) =>
      route.fulfill({
        status: 200,
        json: { work: [], figures: [], create: [], bookWide: [] },
      }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText(`مرحباً، ${shotUser(ADMIN).fullName}`);

    /*
     * 🔴 AND NO LATIN LETTER IN THE NAME, which is the claim rather than «it equals this
     * string»: a mock could be changed back to an English name and the equality above would
     * follow it. This cannot.
     */
    const greeting = (await heading.textContent()) ?? '';
    expect(
      /[A-Za-z]/.test(greeting),
      'the greeting prints a Latin name on an Arabic screen',
    ).toBe(false);

  });
});
