import { expect, test, type Page } from '@playwright/test';

import { shot, shotAuth, shotUser, SHOTS_DIR_73 } from './support/shot';
import { anchoredCount, anchoredTexts, expectNone } from './support/anchored';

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

    await shot(page, 'row-02-home-greeting', SHOTS_DIR_73);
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

    await shot(page, 'row-03-home-work-queue', SHOTS_DIR_73);
  });
});
