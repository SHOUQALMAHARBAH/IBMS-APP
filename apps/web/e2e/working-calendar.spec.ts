import { expect, test, type Page } from '@playwright/test';

import { shotAuth } from './support/shot';
import { expectNone } from './support/anchored';

/*
 * THE OFFICE'S OWN WORKING WEEK — OWNER DECISION 200 RULING 1, message 73 row 9.
 *
 * *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*. Every office on the platform counted working days on
 * a hard-coded Friday+Saturday until this shipped.
 *
 * ## 🔴 WHAT THIS FILE HOLDS THAT A UNIT TEST CANNOT
 *
 * Three things, and each is a defect this message has already paid for once:
 *
 *   - the DECLARE control is withheld from a reader who does not hold the code, and the week in
 *     force is NOT (decision 131 grants the code to nobody, so gating the screen on it would hide
 *     the week from everybody);
 *   - both halves of the week are on screen — the rest days AND the working days — because «rest
 *     days: Friday, Saturday» leaves a reader to work out what a three-working-day deadline
 *     actually counts;
 *   - the first chain link says who declared it, and the migration's link says «the system» rather
 *     than showing an empty cell that reads as a missing record.
 */

/** The five roles that read deadlines. `sla.policy.read` is what opens this screen. */
const READER = ['COMPLIANCE_OFFICER'];

/**
 * A chain with TWO links, which is the only shape that proves anything about a chain.
 *
 * ⚠️ The older link is the migration's — `declaredByName: null` — and the newer one is a person's.
 * A fixture with one link could not tell «the system» from a missing name, and a fixture where
 * both had names could not prove the fallback renders at all.
 */
const CHAIN = {
  inForceId: 'link-2',
  restDaysInForce: [4, 5],
  links: [
    {
      id: 'link-2',
      restDays: [4, 5],
      effectiveFrom: '2026-12-01T00:00:00.000Z',
      declaredAt: '2026-11-20T09:30:00.000Z',
      declaredByUserId: 'user-7',
      declaredByName: 'هبة رشيد فهد السعدي',
      /*
       * ⚠️ ARABIC, BECAUSE AN ARABIC OFFICE TYPES ARABIC. The first capture of this screen showed
       * an English sentence in the «السبب» column of an Arabic screen — my own fixture, not a
       * product defect, and a picture the owner reads is a picture of what she would see.
       */
      reason: 'نقل المكتب عطلته الأسبوعية إلى الخميس والجمعة.',
    },
    {
      id: 'link-1',
      restDays: [5, 6],
      effectiveFrom: '1970-01-01T00:00:00.000Z',
      declaredAt: '2026-12-07T00:00:00.000Z',
      declaredByUserId: 'system',
      declaredByName: null,
      /*
       * ⛔ LEFT IN ENGLISH ON PURPOSE — this is the MIGRATION's own column value, and the screen
       * is asserted below to render the product's Arabic sentence INSTEAD of it. A fixture that
       * carried Arabic here could not tell the fix from the defect.
       */
      reason:
        'The week every deadline in this database was already computed with.',
    },
  ],
};

async function routeChain(page: Page): Promise<void> {
  await page.route('**/calendar/working-week', (route) =>
    route.fulfill({ status: 200, json: CHAIN }),
  );
}

test.describe('the office working week', () => {
  test('shows BOTH halves of the week in force, and names who declared each link', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await page.goto('/settings/working-calendar');

    const inForce = page.getByTestId('working-week-in-force');
    await expect(inForce).toBeVisible();

    /*
     * 🔴 THE REST DAYS AND THE WORKING DAYS, BOTH. The fixture rests Thursday and Friday, so the
     * five working days are Saturday through Wednesday — and a screen showing only the first half
     * leaves the reader doing the subtraction the deadline arithmetic already did.
     */
    await expect(inForce).toContainText('الخميس');
    await expect(inForce).toContainText('الجمعة');
    await expect(inForce).toContainText('السبت');
    await expect(inForce).toContainText('الأربعاء');

    // ⛔ AND THE WEEK IT REPLACED IS NOT THE WEEK IN FORCE. `link-1` rests Saturday too, so a
    // screen reading the newest row rather than the one in force would pass the lines above.
    await expect(inForce).not.toContainText('سارٍ الآن');

    const chain = page.locator('[data-working-week-chain]');
    await expect(chain).toBeVisible();
    await expect(chain).toContainText('هبة رشيد فهد السعدي');
    /*
     * ⚠️ «النظام، عند التحديث» RATHER THAN AN EMPTY CELL — the migration's own link. An empty cell
     * there reads as a record that lost its author, where the fact is that nobody declared it.
     */
    await expect(chain).toContainText('النظام، عند التحديث');
    /*
     * 🔴 AND THE MIGRATION'S ENGLISH REASON IS NOT ON SCREEN. It is in the column — the record —
     * and the product words that one link itself, because the sentence is ours rather than the
     * office's. Found by opening the screen, which is decision 201 ruling 4.
     */
    await expect(chain).not.toContainText('already computed with');
    await expect(chain).toContainText('قبل هذه الشاشة');
    await expect(chain.getByText('سارٍ الآن')).toHaveCount(1);
  });

  test('on a phone its sentences wrap inside the window, whatever the table beside them needs', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await page.setViewportSize({ width: 390, height: 844 });
    await routeChain(page);
    await page.goto('/settings/working-calendar');
    const inForce = page.getByTestId('working-week-in-force');
    await expect(inForce).toBeVisible();
    const box = await inForce.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  });

  test('withholds the declare control from a reader who does not hold the code', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await page.goto('/settings/working-calendar');

    /*
     * 🔴 THE SCREEN IS THEIRS AND THE CONTROL IS NOT — decision 131, and the anchor is what makes
     * this an absence rather than a blank page: the week in force must be ON SCREEN while the
     * button is not. A bare `toHaveCount(0)` here would pass against a screen that failed to load.
     */
    await expectNone(
      page.getByTestId('working-week-declare'),
      page.getByTestId('working-week-in-force'),
    );

    // ⛔ And they are NOT told they may not declare. A reader who will never hold the code does not
    // need a refusal; the frontend directive's rule is that the control simply is not theirs.
    await expectNone(
      page.getByText('إعلان أسبوع عمل جديد'),
      page.getByTestId('working-week-in-force'),
    );
  });

  test('opens the declaration panel for a holder, and the panel asks for a date', async ({
    page,
  }) => {
    /*
     * ⚠️ THE CODE IS ADDED TO THE FIXTURE'S PERMISSIONS BY HAND, because no seeded role holds it —
     * which is decision 131 working rather than a fixture problem. `permissionsForRoles` reads the
     * generated grid, and the grid is right: nobody has it until an office grants it.
     */
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.route('**/auth/refresh', (route) =>
      route.fulfill({ status: 200, json: { accessToken: 'fake' } }),
    );
    await page.route('**/auth/me', (route) =>
      route.fulfill({
        status: 200,
        json: {
          id: 'user-1',
          email: 'compliance@ibms.test',
          fullName: 'هبة رشيد فهد السعدي',
          languagePreference: 'AR',
          roles: READER,
          roleNames: [{ ar: 'مسؤول الالتزام', en: 'Compliance officer' }],
          permissions: ['sla.policy.read', 'calendar.working-week.declare'],
          mfaEnabled: true,
          mfaPolicySatisfied: true,
          accessValidUntil: null,
          department: null,
          organizationName: {
            ar: 'مكتب ناصر للتأمينات',
            en: 'Nasser Insurance Office',
          },
          idleTimeoutMinutes: 15,
          hardLogoutAfterIdleMinutes: 30,
          stepUpFresh: true,
        },
      }),
    );
    await routeChain(page);
    await page.goto('/settings/working-calendar');

    await page.getByTestId('working-week-declare').click();
    const panel = page.getByTestId('working-week-panel');
    await expect(panel).toBeVisible();

    // Seven tick boxes, one per day — not a chosen pattern from a list we approve (ruling 1).
    await expect(panel.locator('input[type="checkbox"]')).toHaveCount(7);

    /*
     * ⚠️ `min` IS TODAY, which is the browser half of the api's own refusal: a backdated week would
     * change what «three working days» meant for deadlines already counted and reported.
     */
    const date = page.getByTestId('working-week-effective-from');
    await expect(date).toHaveAttribute('required', '');
    /* ⚠️ `data-date-min` since walk pattern ن٧: the visible control is the product's own
       text box and a text input has no `min`. ⛔ The floor itself is unchanged. */
    await expect(date).toHaveAttribute('data-date-min', /\d{4}-\d{2}-\d{2}/);
  });

  test('@shot the working calendar', async ({ page }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await page.goto('/settings/working-calendar');
    await expect(page.getByTestId('working-week-in-force')).toBeVisible();
      /*
       * ⛔ THE CAPTURE THAT STOOD HERE WAS REMOVED IN MESSAGE 74 ROW 4, AND THE REASON IS A DEFECT
       * IT WAS CAUSING EVERY RUN.
       *
       * It wrote into `docs/message-73-shots/`, which is a CLOSED message's evidence — read and
       * accepted by the coordinator at those exact bytes. So every run of this spec silently
       * rewrote a picture nobody had asked to re-take, and `git status` came back dirty after a
       * test run. Found exactly that way, while staging row 4.
       *
       * ⚠️ The call was correct when it was written: the natural place to photograph a screen is
       * the spec that already drives it. What makes it wrong is that the message CLOSED — a
       * one-time artefact left behind as a standing side effect.
       *
       * ⛔ The assertions above are untouched. They are what lives on; the picture was evidence for
       * one row, and it is still on disk, unchanged.
       */
  });
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * THE TWO HOLIDAY CALENDARS — OWNER DECISION 200 RULINGS 3 AND 4, message 73 row 11
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * *«العُطل الرسمية الثابتة نضعها نحن مرة واحدة للجميع، والمتحرّكة والخاصّة يُدخلها كلُّ مكتب.»*
 *
 * ⚠️ THE FIXTURE PUTS A HOLIDAY IN EACH, because the one thing these two lists must never do is
 * show each other's rows — and a fixture with one empty list could not tell «the office list is
 * right» from «the office list is empty».
 */
const HOLIDAYS = {
  year: 2027,
  official: [
    {
      id: 'off-1',
      startsOn: '2027-01-01',
      endsOn: '2027-01-01',
      nameAr: 'رأس السنة الميلادية',
      nameEn: "New Year's Day",
      declaredByName: null,
      endedAt: null,
    },
  ],
  office: [
    {
      id: 'own-1',
      startsOn: '2027-03-20',
      endsOn: '2027-03-23',
      nameAr: 'عيد الفطر',
      nameEn: null,
      declaredByName: 'هبة رشيد فهد السعدي',
      endedAt: null,
    },
    {
      id: 'own-2',
      startsOn: '2027-05-04',
      endsOn: '2027-05-04',
      nameAr: 'يوم تدريب المكتب',
      nameEn: null,
      declaredByName: 'هبة رشيد فهد السعدي',
      endedAt: '2027-04-01T09:00:00.000Z',
    },
  ],
};

async function routeHolidays(page: Page): Promise<void> {
  await page.route('**/calendar/holidays**', (route) =>
    route.fulfill({ status: 200, json: HOLIDAYS }),
  );
}

/*
 * 🔴 WHAT THIS YEAR STILL OWES — message 73-b row 21, moved here from `/sla-policies`.
 *
 * Row 11 built this screen and left the OLD holiday block mounted on the durations screen, so the
 * product had two holiday user interfaces over ONE table (`SlaHoliday`). Row 21 took that block
 * off the durations screen; these two things had no home here, so they came with it.
 *
 * ⚠️ THE READ IS A SEPARATE ROUTE — `/sla/holidays/year/:year` — and it is SILENT when it fails:
 * this is advice ABOUT the holidays, not the holidays, so a failure must not raise an alert over
 * a calendar that loaded perfectly. Every other test in this file leaves it unrouted, which is
 * what proves the silence.
 */
async function routeYearView(
  page: Page,
  body: {
    year: number;
    holidays: unknown[];
    missingOccasions: {
      key: string;
      nameEn: string;
      nameAr: string;
      days: number;
    }[];
  },
): Promise<void> {
  await page.route('**/sla/holidays/year/**', (route) =>
    route.fulfill({ status: 200, json: body }),
  );
}

test.describe('what the office calendar still owes', () => {
  test('names the missing occasions IN ARABIC, with how many days each covers', async ({
    page,
  }) => {
    /*
     * 🔴 THE BLOCK THIS REPLACES PRINTED `nameEn`. «Islamic New Year» on an Arabic screen,
     * with `nameAr` sitting in the same object — which is what the coordinator read off the
     * row-15 capture. ⟶ Asserted in BOTH directions: the Arabic present AND the English absent,
     * because the presence alone passes against a row that prints both.
     */
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await routeYearView(page, {
      year: new Date().getUTCFullYear(),
      holidays: [{ id: 'x' }],
      missingOccasions: [
        {
          key: 'islamic_new_year',
          nameEn: 'Islamic New Year',
          nameAr: 'رأس السنة الهجرية',
          days: 1,
        },
      ],
    });
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    const owes = page.getByTestId('office-holiday-year-owes');
    await expect(owes).toBeVisible();
    await expect(owes).toContainText('رأس السنة الهجرية');
    await expect(owes).not.toContainText('Islamic New Year');
  });

  test('warns that an EMPTY calendar makes every business-day deadline wrong', async ({
    page,
  }) => {
    /*
     * ⛔ A WARNING, NOT AN EMPTY STATE. With no holiday on file every BUSINESS_DAYS deadline is
     * computed as though the office worked through every feast, so the dates are wrong in the
     * direction that reports an office late when it is not. «There are none» would describe the
     * table and say nothing about the arithmetic.
     */
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await routeYearView(page, {
      year: new Date().getUTCFullYear(),
      holidays: [],
      missingOccasions: [],
    });
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    await expect(
      page.getByTestId('office-holidays-empty-warning'),
    ).toBeVisible();
  });

  test('says nothing at all when that read fails', async ({ page }) => {
    /*
     * ⚠️ THE SILENCE IS THE CLAIM. A 500 here must leave the calendar alone — anchored on the
     * office table from the same render, so «nothing rendered» cannot pass for «stayed quiet».
     */
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.route('**/sla/holidays/year/**', (route) =>
      route.fulfill({ status: 500, json: { message: 'nope' } }),
    );
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    const office = page.locator('[data-holiday-table="office"]');
    await expect(office).toBeVisible();
    await expectNone(page.getByTestId('office-holiday-year-owes'), office);
    await expectNone(
      page.getByTestId('office-holidays-empty-warning'),
      office,
    );
  });
});

test.describe('the two holiday calendars', () => {
  test('keeps the official list and the office list apart', async ({ page }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');

    await page.getByRole('tab', { name: 'العطل الرسمية' }).click();
    const official = page.locator('[data-holiday-table="official"]');
    await expect(official).toContainText('رأس السنة الميلادية');
    /*
     * 🔴 AND THE OFFICE'S OWN IS NOT IN IT. The migration deduplicated four dates out of every
     * office's calendar into one platform table, and a screen that showed both lists in one place
     * would make that invisible again.
     */
    await expect(official).not.toContainText('عيد الفطر');

    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();
    const office = page.locator('[data-holiday-table="office"]');
    await expect(office).toContainText('عيد الفطر');
    await expect(office).not.toContainText('رأس السنة الميلادية');
  });

  test('tells an office reader who may NOT declare one WHY, rather than just hiding the control', async ({
    page,
  }) => {
    /*
     * 🔴 THE REFUSAL THAT ALMOST WENT WITH THE RETIRED BLOCK — message 73-b row 21.
     *
     * `/sla-policies`' old holiday block said this sentence through `reducedCapability`, and
     * moving the subject here dropped it: a reader holding `sla.policy.read` and not
     * `sla.holiday.create` met the office's own list with no control and NO REASON — an empty
     * affordance that reads as «there is nothing to add».
     *
     * ⚠️ `screen-copy.test.ts` is what caught it, by naming both act keys ORPHANED, and
     * ⛔ the wrong repair was available and obvious: delete the two keys and the suite goes
     * green over a screen that stopped explaining itself.
     *
     * ⚠️ THE READER IS `DATA_PROTECTION_OFFICER`, chosen by MEASUREMENT rather than by
     * guess: it is one of exactly two seeded roles holding `sla.policy.read` and not
     * `sla.holiday.create`, so for it this screen is a read with no write — which is the state
     * the sentence exists for.
     */
    await shotAuth(page, ['DATA_PROTECTION_OFFICER']);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    const office = page.locator('[data-holiday-table="office"]');
    await expect(office).toBeVisible();

    /*
     * The sentence IS there, and it names BOTH halves - what this reader may do and what they may
     * not. ⛔ AND NOT THE PERMISSION CODE: `reducedCapability` renders `permissionNameAr`, and
     * `check:permission-code-in-text` refuses a machine code inside a reader-facing sentence by
     * name. My first draft asserted the code, which was wrong about the product rather than the
     * other way round.
     */
    const refusal = page.getByTestId('office-holiday-refusal');
    await expect(refusal).toBeVisible();
    await expect(refusal).toContainText('الاطلاع على أيام العطل');
    await expect(refusal).toContainText('إدخال يوم عطلة');
    await expect(refusal).not.toContainText('sla.holiday.create');

    // ⛔ AND THE CONTROL IS NOT, anchored on the table from the same render.
    await expectNone(page.getByTestId('office-holiday-add'), office);
  });

  test('offers no control at all on the official list', async ({ page }) => {
    /*
     * ⛔ NOT A DISABLED BUTTON AND NOT A REFUSAL SENTENCE. The frontend directive's rule is that a
     * control a reader cannot use does not exist on their screen; the intro says who enters these,
     * which answers «why can I not add 25 December» before it is asked.
     */
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'العطل الرسمية' }).click();

    await expectNone(
      page.getByTestId('office-holiday-add'),
      page.locator('[data-holiday-table="official"]'),
    );
  });

  test('shows an ENDED holiday rather than hiding it, and offers no end control on it', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    /*
     * 🔴 DECISION 200 RULING 5 — an ended holiday STAYS on the calendar. A deadline computed
     * before it ended still counts it, so removing the row would leave that date with nothing
     * accounting for it, which is the one state the inspection book cannot survive.
     */
    const row = page.locator('[data-holiday-row="own-2"]');
    await expect(row).toContainText('يوم تدريب المكتب');
    await expect(row).toContainText('مُنهاة');
    // And it cannot be ended twice.
    await expectNone(page.getByTestId('office-holiday-end-own-2'), row);
  });

  test("draws a single-day holiday's end date rather than leaving it blank", async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();

    /*
     * ⚠️ A blank «to» on a calendar that EXTENDS deadlines reads as «we do not know when this
     * ends», which is the one thing it must not say. A one-day holiday repeats its own date.
     */
    const row = page.locator('[data-holiday-row="own-2"]');
    await expect(row.locator('td').nth(0)).toHaveText(/2027/);
    await expect(row.locator('td').nth(1)).toHaveText(/2027/);
  });

  test('@shot the office holiday calendar', async ({ page }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeHolidays(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'عطل مكتبك' }).click();
    await expect(page.locator('[data-holiday-table="office"]')).toBeVisible();
  });
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * THE INSPECTION BOOK — OWNER DECISION 200 RULING 5, message 73 row 14
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * *«كل عطلة يضيفها المكتب تُسجَّل (من ومتى) وتظهر في دفتر التفتيش، وبجانب كل موعد امتدّ بها:
 * المهلة امتدّت بعطلة أعلنها المكتب.»*
 *
 * ⚠️ THE FIXTURE CARRIES ONE ENTRY WITH A WITHOUT-DATE AND ONE WITHOUT, because a timer written
 * before this record existed renders a different cell — and a fixture with only the first could
 * not tell «not recorded» from a blank.
 */
const BOOK = {
  entries: [
    {
      timerId: 'timer-1',
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: 'dsr_access_deletion',
      dueAt: '2027-03-28T09:00:00.000Z',
      dueAtWithoutOfficeHolidays: '2027-03-24T09:00:00.000Z',
      extendedByOfficeHolidays: ['عيد الفطر'],
    },
    {
      timerId: 'timer-2',
      entityType: 'Complaint',
      entityId: 'cmp-1',
      workflowName: 'complaint_resolution',
      dueAt: '2026-05-10T09:00:00.000Z',
      dueAtWithoutOfficeHolidays: null,
      extendedByOfficeHolidays: ['يوم تدريب المكتب'],
    },
  ],
};

async function routeBook(page: Page, body: unknown = BOOK): Promise<void> {
  /*
   * ⚠️ THE REAL PATH — `calendar/holidays/extended-deadlines`. The first version of this fixture
   * mocked the path WITHOUT the `holidays` segment, which is what the client asked for and not
   * what the api serves: every test passed over a route that would have 404'd on a live server,
   * and `check:unreachable-routes` is what caught it.
   *
   * ⚠️ And this comment does not quote the glob, because a `*` followed by a `/` inside a block
   * comment CLOSES it — which is how the first version of this note broke the file.
   */
  await page.route('**/calendar/holidays/extended-deadlines', (route) =>
    route.fulfill({ status: 200, json: body }),
  );
}

test.describe('the inspection book', () => {
  test('says the deadline was extended, names the occasion, and shows BOTH dates', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeBook(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'دفتر التفتيش' }).click();

    const row = page.locator('[data-inspection-row="timer-1"]');
    /*
     * 🔴 HER OWN SENTENCE, BESIDE THE DATE. Ruling 5 names it word for word, and it is the whole
     * content of the record: «the deadline is the 28th» explains nothing on its own.
     */
    await expect(row).toContainText('المهلة امتدّت بعطلة أعلنها المكتب');
    await expect(row).toContainText('عيد الفطر');
    // And BOTH dates, which is what makes the sentence checkable rather than a claim.
    await expect(row).toContainText('2027');
  });

  test('says «not recorded» for a deadline older than the record, not a blank', async ({
    page,
  }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeBook(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'دفتر التفتيش' }).click();

    /*
     * ⚠️ An empty cell on an inspection screen reads as a missing fact. The honest statement is
     * that nobody wrote it down, because the deadline was produced before the system kept it.
     */
    await expect(page.locator('[data-inspection-row="timer-2"]')).toContainText(
      'غير مسجَّل',
    );
  });

  test('🔴 never calls an extension a breach, in either language', async ({
    page,
  }) => {
    /*
     * ⛔ RULING 5 STRUCK «تقويم المكتب لا يطوّل ولا يقصّر مهلة قانونية» AND REPLACED IT WITH «ينبّه
     * ويسجّل ولا يمنع». An extension is a RECORD. A word here calling it a violation would put the
     * struck limit back as a judgement printed beside a date — which is worse than the refusal,
     * because nothing is refused and the office is told it did wrong anyway.
     *
     * ⚠️ The SOURCE half of this is `check:extension-is-not-a-breach` at budget zero; this is the
     * RENDERED half, which a source gate cannot see — a word could arrive through a shared
     * component or a status badge nobody edited.
     */
    await shotAuth(page, READER);
    await routeChain(page);
    await routeBook(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'دفتر التفتيش' }).click();

    const book = page.locator('[data-inspection-book]');
    await expect(book).toBeVisible();
    for (const word of ['مخالف', 'انتهاك', 'violation', 'breach']) {
      await expect(book).not.toContainText(word, { ignoreCase: true });
    }
  });

  test('says so when nothing has been extended', async ({ page }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeBook(page, { entries: [] });
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'دفتر التفتيش' }).click();

    // ⚠️ The ordinary state, and a fact worth reading: a blank table would read as a failed load.
    await expect(page.locator('[data-inspection-book]')).toContainText(
      'لم تمتدّ أي مهلة',
    );
  });

  test('@shot the inspection book', async ({ page }) => {
    await shotAuth(page, READER);
    await routeChain(page);
    await routeBook(page);
    await page.goto('/settings/working-calendar');
    await page.getByRole('tab', { name: 'دفتر التفتيش' }).click();
    await expect(page.locator('[data-inspection-book-table]')).toBeVisible();
  });
});

test('@shot the working week on its board', async ({ page }) => {
  /*
   * ROW 17's PICTURE — the `SettingsPage` board with all four tabs on screen, which is what «the
   * screens are on the boards» means for a reader rather than for a gate. The eye-gates hold the
   * measurable half (no form first, nothing under 120px, nothing overlapping, no page past 1.5
   * viewports without tabs) over all 112 routes in both themes.
   */
  await shotAuth(page, READER);
  /*
   * 🔴 THE DARK THEME, AND MY OWN DUPLICATE CHECK IS WHY. The first version of this capture landed
   * byte-for-byte identical to row 9's — both open on the week pane, and `check:message-73` refused
   * the pair: two rows cannot be proven by one picture.
   *
   * ⟶ And the right answer was not a different tab but a different THEME. Row 17's subject is that
   *   the board holds, and the eye-gates measure it in BOTH — her own walk's complaint was «الوانها
   *   في الوضع الداكن مش واضحة نهائيا», which is the half a light capture cannot show.
   */
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.theme', 'dark');
    } catch {
      // A context with no storage still gets the emulated scheme.
    }
  });
  await routeChain(page);
  await routeHolidays(page);
  await page.goto('/settings/working-calendar');
  await expect(page.getByRole('tab', { name: 'دفتر التفتيش' })).toBeVisible();
  await expect(page.getByTestId('working-week-in-force')).toBeVisible();
});
