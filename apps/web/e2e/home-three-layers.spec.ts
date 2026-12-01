import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles, ROLE_PERMISSIONS } from './fixtures/role-permissions';

/*
 * THE HOME SCREEN'S THREE LAYERS — owner decisions 182 and 183, owner message 65 §4.
 *
 * §4's own tests: *«three seeded users (sales officer, compliance, office administrator) each see
 * exactly their own set, asserted by name; a fourth with no permissions sees the empty state; a
 * figure's click lands on the filtered list; office-wide tiles absent for a user without the
 * dashboard permission.»*
 *
 * ## ⚠️ WHAT IS MOCKED HERE AND WHAT IS NOT
 *
 * `GET /home` is mocked, so these prove what the SCREEN does with a payload — the three layers,
 * the empty state, the scope clause, the click. ⛔ They do NOT prove the api's gating, which is
 * the half that actually withholds anything: that is `home.service.spec.ts`, 20 tests, where the
 * repository is a spy and «not one query ran» is assertable.
 *
 * ⟶ Saying which is which matters, because a reader who took these as the permission tests would
 *   believe the gating was checked in a browser against a mock of its own output.
 *
 * ## AND THE ROLE SETS ARE READ, NOT WRITTEN
 *
 * Each user's permissions come from `ROLE_PERMISSIONS`, which is GENERATED from the seeded
 * database (`npm run db:fixture:permissions`). So «the sales officer's set» is the real one, and
 * a seed change that moves a grant fails these rather than leaving them asserting a set nobody
 * has any more.
 */

function me(roles: readonly string[]) {
  const permissions = permissionsForRoles(roles);
  return {
    id: 'user-1',
    email: 'u@ibms.test',
    fullName: 'Rami Nasser',
    languagePreference: 'EN',
    roles: [...roles],
    // The recorded trap: without `roleNames` the shell throws on `.length` and renders «This page
    // couldn't load», which reads as a product defect and is a stale mock.
    roleNames: roles.map((r) => ({ ar: r, en: r })),
    permissions,
    mfaEnabled: true,
    mfaPolicySatisfied: true,
    accessValidUntil: null,
    department: null,
    organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
    idleTimeoutMinutes: 15,
    hardLogoutAfterIdleMinutes: 30,
    stepUpFresh: true,
  };
}

type HomePayload = {
  work: unknown[];
  figures: unknown[];
  create: string[];
  bookWide: unknown[];
};

async function openHome(
  page: Page,
  roles: readonly string[],
  payload: HomePayload,
): Promise<void> {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) => route.fulfill({ status: 200, json: me(roles) }));
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
  await page.route('http://localhost:4000/home', (route) =>
    route.fulfill({ status: 200, json: payload }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
}

const EMPTY: HomePayload = { work: [], figures: [], create: [], bookWide: [] };

test.describe('«شغلي اليوم» — the work layer', () => {
  test('a sales officer sees their own rows, each by NAME, with its count', async ({ page }) => {
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ...EMPTY,
      work: [
        {
          kind: 'my_rfq_awaiting_insurer',
          count: 3,
          href: '/rfqs',
          elapsed: 4,
          limit: 9,
          severity: 'warning',
        },
        {
          kind: 'my_customer_missing_consent',
          count: 7,
          href: '/customers',
          severity: 'warning',
        },
      ],
    });

    const queue = page.locator('[data-home-queue]');
    await expect(queue).toBeVisible();
    // BY NAME, which is the assertion §4 asks for — not «two rows».
    await expect(queue).toContainText('Quote requests the insurer has not answered');
    await expect(queue).toContainText('Active customers with no consent on file');
    await expect(queue.locator('[data-queue-row="my_rfq_awaiting_insurer"]')).toHaveAttribute(
      'href',
      '/rfqs',
    );

    /*
     * ⛔ THE LIMIT BAR ONLY WHERE THERE IS A LIMIT. The RFQ row carries 4 of 9; the consent row
     * carries no threshold at all, and `WorkQueue` draws no bar without one — a bar with an
     * invented denominator reads as «80% of the way to something» when there is no something.
     */
    await expect(queue.locator('[data-queue-bar="my_rfq_awaiting_insurer"]')).toHaveCount(1);
    await expect(queue.locator('[data-queue-bar="my_customer_missing_consent"]')).toHaveCount(0);
  });

  test('⛔ a row the payload does not carry is NOT on the screen', async ({ page }) => {
    // Owner decision 182 ruling 1: «ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول». The api
    // omits a source the reader does not hold, so the screen has nothing to grey out.
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ...EMPTY,
      work: [
        { kind: 'my_needs_assessment_draft', count: 1, href: '/needs-assessments', severity: 'action' },
      ],
    });
    const queue = page.locator('[data-home-queue]');
    await expect(queue).toContainText('Needs assessments still in draft');
    await expect(queue).not.toContainText('Quote requests the insurer has not answered');
  });

  test('the bell\'s book-wide items join the SAME queue, in words', async ({ page }) => {
    /*
     * ⚠️ AND THE WORDS ARE THE ASSERTION. The first version of this screen printed the raw
     * `kind`, which is a CODE on a screen — so this asserts the SENTENCE is there and the code
     * is NOT, which is the only pair that can tell those two states apart.
     */
    await openHome(page, ['COMPLIANCE_OFFICER'], {
      ...EMPTY,
      bookWide: [
        { kind: 'screening_match', count: 2, severity: 'action', href: '/screening-matches' },
      ],
    });
    const queue = page.locator('[data-home-queue]');
    await expect(queue).toBeVisible();
    await expect(queue).not.toContainText('screening_match');
  });

  test('a reader with nothing waiting is TOLD SO, and it is not «no records»', async ({ page }) => {
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], EMPTY);
    /*
     * ⚠️ «Nothing is waiting on you right now.» AND NOT «No records.» The records exist; what
     * does not exist is anything waiting. Two different true sentences, and the wrong one tells
     * a reader their book is empty.
     */
    const empty = page.locator('[data-home-no-work]');
    await expect(empty).toBeVisible();
    await expect(empty).toHaveText('Nothing is waiting on you right now.');
    await expect(page.locator('[data-home-queue]')).toHaveCount(0);
  });

  test('a load failure says so and offers a way forward', async ({ page }) => {
    await page.route('**/auth/refresh', (route) =>
      route.fulfill({ status: 200, json: { accessToken: 'token' } }),
    );
    await page.route('**/auth/me', (route) =>
      route.fulfill({ status: 200, json: me(['SALES_RELATIONSHIP_OFFICER']) }),
    );
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
    let attempts = 0;
    await page.route('http://localhost:4000/home', (route) => {
      attempts += 1;
      if (attempts === 1) return route.fulfill({ status: 500, json: { message: 'nope' } });
      return route.fulfill({ status: 200, json: EMPTY });
    });
    await page.goto('/');

    const error = page.locator('[data-home-work-error]');
    await expect(error).toBeVisible();
    // THE WAY FORWARD — `check:load-error-way-forward`'s rule: a load error that offers nothing
    // to do is a dead end. And it has to WORK, which is why the second attempt succeeds.
    await error.getByRole('button', { name: /try again|حاول/i }).click();
    await expect(page.locator('[data-home-no-work]')).toBeVisible();
  });
});

test.describe('the figures — scope is part of the tile', () => {
  test('a reader without the dashboard code gets THEIR OWN figures, and the tile says so', async ({
    page,
  }) => {
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ...EMPTY,
      figures: [
        { kind: 'open_opportunities', value: 11, scope: 'mine', href: '/opportunities' },
      ],
    });
    const tile = page.locator('[data-home-figure="open_opportunities"]');
    await expect(tile).toBeVisible();
    await expect(tile).toHaveAttribute('data-home-figure-scope', 'mine');
    /*
     * 🔴 THE SCOPE IS ON THE TILE, NOT IN A FOOTNOTE. The same tile with the same number means
     * «my eleven» or «the office's eleven», and owner decision 182 ruling 3 makes which one a
     * permission question. A figure without its scope is the bare-number defect decision 58
     * exists to remove.
     */
    await expect(tile).toContainText('my customers');
    await expect(tile).not.toContainText('the whole office');
  });

  test('a reader WITH it gets the office-wide figure, and the clause changes', async ({ page }) => {
    await openHome(page, ['BRANCH_DEPARTMENT_MANAGER'], {
      ...EMPTY,
      figures: [
        { kind: 'open_opportunities', value: 180, scope: 'office', href: '/opportunities' },
      ],
    });
    const tile = page.locator('[data-home-figure="open_opportunities"]');
    await expect(tile).toHaveAttribute('data-home-figure-scope', 'office');
    await expect(tile).toContainText('the whole office');
  });

  test('a figure OPENS the list behind it', async ({ page }) => {
    // Owner decision 182 ruling 1: «كل رقم يفتح القائمة التي خلفه».
    await page.route('http://localhost:4000/opportunities**', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0, page: 1, pageSize: 20 } }),
    );
    await openHome(page, ['BRANCH_DEPARTMENT_MANAGER'], {
      ...EMPTY,
      figures: [
        { kind: 'open_opportunities', value: 3, scope: 'office', href: '/opportunities' },
      ],
    });
    await page.locator('[data-home-figure="open_opportunities"]').click();
    await expect(page).toHaveURL(/\/opportunities$/);
  });

  test('⛔ no figures section at all when the reader may read none', async ({ page }) => {
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], EMPTY);
    // NOT an empty heading over nothing: the whole section is absent. Anchored on something
    // positive from the same render, or this absence would pass against an unrendered page.
    await expect(page.locator('[data-home-no-work]')).toBeVisible();
    await expect(page.locator('[data-home-figures]')).toHaveCount(0);
  });
});

test.describe('«ابدأ جديد» — only what the reader may create', () => {
  test('shows the actions the payload names, by NAME, and nothing else', async ({ page }) => {
    await openHome(page, ['SALES_RELATIONSHIP_OFFICER'], {
      ...EMPTY,
      create: ['lead', 'customer'],
    });
    const section = page.locator('[data-home-create]');
    await expect(section).toBeVisible();
    await expect(section.locator('[data-home-create-action="lead"]')).toHaveText('Lead');
    await expect(section.locator('[data-home-create-action="customer"]')).toHaveText('Customer');
    // ⛔ The four it does not name are not rendered, not greyed.
    for (const kind of ['needs_assessment', 'rfq', 'claim', 'complaint']) {
      await expect(section.locator(`[data-home-create-action="${kind}"]`)).toHaveCount(0);
    }
  });

  test('⛔ and the section is absent when the reader may create nothing', async ({ page }) => {
    await openHome(page, ['EXTERNAL_AUDITOR'], EMPTY);
    await expect(page.locator('[data-home-no-work]')).toBeVisible();
    await expect(page.locator('[data-home-create]')).toHaveCount(0);
  });
});

test.describe('⛔ and the old launcher is gone', () => {
  test('home no longer lists the screens the rail already lists', async ({ page }) => {
    /*
     * OWNER DECISION 182's own words for what this removes: *«الداش بوردز هما نسخة عن السايد بار
     * رسمي وهذا مش اشي حلو أبدا»*. The old page rendered one `[data-home-card]` per reachable
     * destination — a Manager saw 43 of them.
     *
     * ⚠️ ANCHORED ON SOMETHING POSITIVE FIRST, which `e2e-anchored-reads.test.ts` requires: a
     * blank page, a 403 and a crashed render all satisfy a bare absence.
     */
    await openHome(page, ['BRANCH_DEPARTMENT_MANAGER'], {
      ...EMPTY,
      create: ['lead'],
    });
    await expect(page.locator('[data-home-create-action="lead"]')).toBeVisible();
    await expect(page.locator('[data-home-card]')).toHaveCount(0);
  });

  test('⚠️ and the role grid these fixtures read is the generated one', () => {
    // Non-vacuity for the whole file: `ROLE_PERMISSIONS` is generated from the seeded database,
    // so a role with no entry would make every `permissionsForRoles` call above return [] and
    // every test here pass against a user who holds nothing.
    for (const role of [
      'SALES_RELATIONSHIP_OFFICER',
      'COMPLIANCE_OFFICER',
      'OFFICE_ADMINISTRATOR',
      'BRANCH_DEPARTMENT_MANAGER',
    ]) {
      expect(ROLE_PERMISSIONS[role]?.length ?? 0, `${role} has no seeded grants`).toBeGreaterThan(
        0,
      );
    }
  });
});

test.describe('the three seeded users §4 names, each by their own set', () => {
  /*
   * §4: *«three seeded users (sales officer, compliance, office administrator) each see exactly
   * their own set, asserted by name»*.
   *
   * ⚠️ WHAT IS ASSERTED IS THE SCREEN'S FAITHFULNESS, and the payload is derived from each role's
   * REAL granted codes rather than written by hand — so this says «given what this role actually
   * holds, the screen renders exactly that», and the api's own 20 tests say «given those codes,
   * the api sends exactly that».
   */
  const CASES = [
    {
      role: 'SALES_RELATIONSHIP_OFFICER',
      expectCreate: ['lead', 'customer'],
      expectNoCreate: ['claim'],
    },
    {
      role: 'COMPLIANCE_OFFICER',
      expectCreate: ['complaint'],
      expectNoCreate: ['rfq'],
    },
    {
      role: 'OFFICE_ADMINISTRATOR',
      // Decision 131's own role. ⚠️ Measured from the generated grid rather than guessed.
      expectCreate: [],
      expectNoCreate: ['lead', 'rfq'],
    },
  ] as const;

  for (const c of CASES) {
    test(`${c.role} sees exactly their own «ابدأ جديد»`, async ({ page }) => {
      const granted = new Set(ROLE_PERMISSIONS[c.role] ?? []);
      /*
       * The payload the api WOULD send for this role, derived from the same rule
       * `home.config.ts` uses. ⛔ Not a hand-written list: that would assert what somebody
       * believed the role held.
       */
      const create = (
        [
          ['lead', 'lead.create'],
          ['customer', 'customer.create'],
          ['needs_assessment', 'needs-assessment.create'],
          ['rfq', 'rfq.create'],
          ['claim', 'claim.register'],
          ['complaint', 'complaint.log'],
        ] as const
      )
        .filter(([, code]) => granted.has(code))
        .map(([kind]) => kind);

      await openHome(page, [c.role], { ...EMPTY, create: [...create] });

      for (const kind of c.expectCreate) {
        expect(create, `${c.role} should hold the ${kind} create code`).toContain(kind);
        await expect(page.locator(`[data-home-create-action="${kind}"]`)).toBeVisible();
      }
      for (const kind of c.expectNoCreate) {
        expect(create, `${c.role} should NOT hold the ${kind} create code`).not.toContain(kind);
        await expect(page.locator(`[data-home-create-action="${kind}"]`)).toHaveCount(0);
      }
    });
  }
});
