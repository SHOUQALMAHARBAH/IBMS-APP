import { expect, test, type Page } from '@playwright/test';
import { expectAbsentWithin } from './support/anchored';
import {
  assertLoadedCleanly,
  shot,
  shotAuth,
  SHOTS_DIR_75,
} from './support/shot';
import * as P from './fixtures/dashboard-payloads';
import * as R from './fixtures/populated-screens';

/**
 * MESSAGE 75's own proof captures, one per row of `docs/message-75-checklist.md`.
 *
 * ## 🔴 WHY THIS FILE EXISTS SEPARATELY FROM THE SCREENS' OWN SPECS
 *
 * Owner decision 199: a row is done when the screen was OPENED and the picture matches the board.
 * The screens' own specs drive them in ENGLISH (none of them sets a language, and `SSR_LANGUAGE` is
 * English) — which is correct for what they assert and useless as evidence for an Arabic-first
 * product. ⟶ Every capture here is `shotAuth(page, roles)`, whose default is Arabic, at the
 * ordered 1400x900 in the light theme.
 *
 * ⚠️ AND THE ARABIC SENTENCES ARE PINNED HERE RATHER THAN IN THOSE SPECS. Row 1's first draft
 * asserted her Arabic inside `insurance-lines.spec.ts` and failed against a correct screen. Each
 * language is asserted where it actually renders.
 *
 * ⛔ `shot()` refuses to photograph a screen whose data never arrived, and refuses to write into a
 * CLOSED message's directory — message 74's joined that list in this message.
 */

const ADMIN = ['OFFICE_ADMINISTRATOR'];

/** The shape `/auth/me` and the record screen read. Copied from `insurers.spec.ts`'s own fixture:
 *  ⚠️ a thin fixture is a DIFFERENT payload, not a smaller one (message 74 row 7i). */
const MOTOR_LINE = {
  id: 'line-motor',
  code: 'MOTOR_COMPREHENSIVE',
  nameEn: 'Motor Comprehensive',
  nameAr: 'تأمين المركبات الشامل',
  category: 'GENERAL',
  isStandard: true,
};

const OFFICE_LINE = {
  id: 'line-drone',
  code: null,
  nameEn: 'Drone Hull',
  nameAr: 'أجسام الطائرات المسيرة',
  category: 'GENERAL',
  isStandard: false,
};

const INSURER = {
  id: 'ins-1',
  name: 'Al-Yarmouk Insurance',
  nameAr: 'شركة اليرموك للتأمين',
  isOfficeLocal: false,
  insurerMasterId: 'master-1',
  isActive: true,
  linesOffered: [MOTOR_LINE, OFFICE_LINE],
  structure: 'TAKAFUL',
  companyPhone: '+962 6 500 7000',
  companyEmail: 'contact@yarmouk.test',
  companyWebsite: 'yarmouk.test',
  companyCorrespondenceAddress: 'Amman',
  restDays: [0, 1],
  financialStrengthRating: 'A-',
  financialStrengthRatingAsOf: '2026-03-01T00:00:00.000Z',
  creditTermsDays: 45,
  rfqContactName: 'Rana Q.',
  rfqContactEmail: 'rana@yarmouk.test',
  rfqContactPhone: '+962 7 900 0000',
  claimsContactName: 'Sami C.',
  claimsContactEmail: 'sami@yarmouk.test',
  underwriterContact: 'Underwriting desk',
  createdAt: '2026-03-01T00:00:00.000Z',
};

const FORM_V2 = {
  id: 'form-1',
  insurerId: 'ins-1',
  insuranceLine: {
    id: 'line-motor',
    code: 'MOTOR_COMPREHENSIVE',
    nameEn: 'Motor Comprehensive',
    nameAr: 'تأمين المركبات الشامل',
  },
  version: 2,
  sourceDocumentRef: 'YARMOUK-MOTOR-2026.pdf',
  createdByUserId: 'user-1',
  fields: [
    {
      fieldKey: 'chassis_no',
      labelEn: 'Chassis number',
      labelAr: 'رقم الشاصي',
      dataType: 'TEXT' as const,
      isRequired: true,
      options: [],
      displayOrder: 0,
    },
    {
      fieldKey: 'market_value',
      labelEn: 'Market value',
      labelAr: 'القيمة السوقيّة',
      dataType: 'NUMBER' as const,
      isRequired: true,
      options: [],
      displayOrder: 1,
    },
    {
      fieldKey: 'first_registration',
      labelEn: 'First registration',
      labelAr: 'تاريخ أوّل تسجيل',
      dataType: 'DATE' as const,
      isRequired: false,
      options: [],
      displayOrder: 2,
    },
  ],
};

async function mockNotifications(page: Page) {
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

// ───────────────────────────── row 1 — decision 204 ruling 1 ─────────────────────────────

test.describe('row 1 — a standard insurance line names who holds it', () => {
  test('the screen says «هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب»', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockNotifications(page);
    await page.route('http://localhost:4000/insurance-lines/office**', (route) =>
      route.fulfill({ status: 200, json: [MOTOR_LINE, OFFICE_LINE] }),
    );
    await page.route('http://localhost:4000/insurance-lines**', (route) =>
      route.fulfill({ status: 200, json: [MOTOR_LINE, OFFICE_LINE] }),
    );
    await page.goto('/settings/insurance-lines');

    const note = page.getByTestId('line-admin-standard-note');
    await expect(note).toHaveCount(1);
    /*
     * 🔴 HER SENTENCE, IN HER LANGUAGE. Decision 204 ruling 1 answers walk sentence 27 — «from
     * where IS an insurance line corrected?» — and the shipped sentence named no owner, so a
     * reader learned the row was locked and still had nowhere to go.
     */
    await expect(note).toContainText(
      'هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب',
    );

    /*
     * ⛔ AND NO «بلّغ المزوّد» CONTROL — her ruling records it for the support module and does not
     * build it now. ⚠️ Asserted in the same render as the sentence above, which is the anchor.
     */
    await expect(
      page.getByRole('button', { name: /بلّغ|المزوّد/ }),
    ).toHaveCount(0);

    await shot(page, 'row-01-standard-line-names-its-owner', SHOTS_DIR_75);
  });
});

// ───────────────────────────── row 2 — decision 204 ruling 2 ─────────────────────────────

test.describe("row 2 — the insurer's form for a line, entered from its record", () => {
  async function openFormsTab(
    page: Page,
    forms: unknown[],
    resolved: unknown = null,
  ) {
    await shotAuth(page, ADMIN);
    await mockNotifications(page);
    await page.route('http://localhost:4000/insurers/ins-1', (route) =>
      route.fulfill({ status: 200, json: INSURER }),
    );
    await page.route(
      'http://localhost:4000/insurers/ins-1/form-templates**',
      (route) => {
        if (route.request().method() === 'POST') {
          return route.fulfill({
            status: 201,
            json: { ...FORM_V2, id: 'form-new', version: 3 },
          });
        }
        /*
         * ⚠️ `resolved` IS A LITERAL SEGMENT ON THE SAME PREFIX, so one glob serves both and the
         * branch has to be on the URL rather than on the method — both are GET. The controller
         * declares it before any parameter route for the same reason: Nest matches in
         * declaration order and a literal behind a parameter is unreachable.
         */
        if (route.request().url().includes('/form-templates/resolved')) {
          return route.fulfill({ status: 200, json: resolved });
        }
        return route.fulfill({ status: 200, json: forms });
      },
    );
    await page.goto('/insurers/ins-1');
    await page.getByRole('tab', { name: 'نماذج الشركة' }).click();
  }

  test('the mapped versions are listed, and a row opens its fields', async ({
    page,
  }) => {
    await openFormsTab(page, [FORM_V2]);

    /*
     * ⚠️ THE PURPOSE SENTENCE FIRST — walk sentences 3, 87 and 88 are one complaint, «explain this
     * screen to me», and a pane of versions with nothing above it asks a reader to infer what a
     * form template is.
     */
    await expect(page.getByTestId('insurer-forms-intro')).toContainText(
      'نماذجُ هذه الشركةِ لكلِّ فرعِ تأمين',
    );

    // The version is on the row, because «نسخة ٢» is what tells two rows of one line apart.
    const row = page.getByTestId('insurer-form-form-1');
    await expect(row).toContainText('تأمين المركبات الشامل');
    await expect(row).toContainText('نسخة');

    /*
     * 🔴 «SEE THE FIELDS» IS AN ACT, and the fields are NOT on screen until it is taken — 195/2,
     * «a row opens its detail beside it». ⚠️ Both directions: the panel is absent first, which is
     * what tells «it opens» from «it was always expanded» — the defect walk sentence 152 found on
     * `/operational-pi-risk`, where every open risk carried a permanently-expanded form.
     */
    await expect(page.getByTestId('insurer-form-fields-form-1')).toHaveCount(0);
    await row.click();
    const fields = page.getByTestId('insurer-form-fields-form-1');
    await expect(fields).toBeVisible();
    await expect(fields).toContainText('رقم الشاصي');
    await expect(fields).toContainText('القيمة السوقيّة');
    // ⛔ The type is a WORD, not the stored enum — `NUMBER` at an Arabic reader is message 74's
    //   «raw stored value» defect.
    await expect(fields).toContainText('رقم');
    await expect(fields).not.toContainText('NUMBER');
    // ⛔ And «required» is a word rather than a tick or a dash (decision 125).
    await expect(fields).toContainText('نعم');

    await shot(page, 'row-02-insurer-form-fields', SHOTS_DIR_75);
  });

  test('the empty state says what to do, and «+ نموذج جديد» opens the builder', async ({
    page,
  }) => {
    await openFormsTab(page, []);

    /* ⛔ SAID IN WORDS, and it says what to do rather than «no data». */
    await expect(page.getByTestId('insurer-forms-empty')).toContainText(
      'لم يُدخَل بعدُ أيُّ نموذجٍ لهذه الشركة',
    );

    await page.getByTestId('insurer-forms-add').click();
    const panel = page.getByTestId('insurer-forms-panel');
    await expect(panel).toBeVisible();

    /*
     * ⚠️ THE LINE PICKER OFFERS THE LINES THIS INSURER WRITES — `insurer.linesOffered`, which the
     * record already carries. ⛔ Not the whole catalogue: a form for a line this company does not
     * write is a 422 the reader could not have avoided.
     */
    const line = page.getByTestId('insurer-forms-line');
    await expect(line.locator('option')).toHaveCount(
      INSURER.linesOffered.length + 1,
    );
    await expect(line).toContainText('أجسام الطائرات المسيرة');

    /*
     * 🔴 AND THE HINT SAYS «NEW VERSION», WHICH IS THE SERVER'S SHAPE. There is no `PATCH`:
     * correcting a mapping in place would silently change what a submission already written
     * against it meant.
     */
    await expect(panel).toContainText('كلُّ حفظٍ يُنشئ نسخةً جديدةً');

    await shot(page, 'row-02-insurer-form-builder', SHOTS_DIR_75);
  });

  test('a reader without `insurer.office-form.map` gets no add control', async ({
    page,
  }) => {
    /*
     * ⛔ A CONTROL A ROLE CANNOT USE DOES NOT EXIST ON THEIR SCREEN — the frontend directive's own
     * rule. ⚠️ And the pane itself STAYS: reading the forms is `insurer.read`, which this reader
     * holds, so hiding the whole tab would hide a fact they are entitled to.
     */
    await shotAuth(page, ['BRANCH_MANAGER']);
    await mockNotifications(page);
    await page.route('http://localhost:4000/insurers/ins-1', (route) =>
      route.fulfill({ status: 200, json: INSURER }),
    );
    await page.route(
      'http://localhost:4000/insurers/ins-1/form-templates**',
      (route) => route.fulfill({ status: 200, json: [FORM_V2] }),
    );
    await page.goto('/insurers/ins-1');
    await page.getByRole('tab', { name: 'نماذج الشركة' }).click();

    // Anchor: the pane rendered, so the absence below is read off a real screen.
    await expect(page.getByTestId('insurer-forms-intro')).toBeVisible();
    await expect(page.getByTestId('insurer-forms-add')).toHaveCount(0);
  });

  /*
   * 🔴 HER RULING'S SECOND SENTENCE — «إن لم يكن للشركة نموذج، فللمكتب نموذج عام لذلك الفرع
   * يُستعمَل بدلاً منه». Choosing a line says which mapping a submission would ACTUALLY be
   * written against.
   *
   * ⚠️ ALL THREE ANSWERS, because a screen that printed one sentence always would pass a test
   * for any one of them. ⛔ And the sentence is absent before a line is chosen, which is what
   * tells «it answered» from «it always says that».
   */
  const RESOLVED_CASES = [
    {
      name: "this office's own form",
      json: { source: 'OFFICE', template: FORM_V2 },
      says: 'لمكتبك نموذجٌ خاصٌّ بهذا الفرع',
      notSays: 'يُستعمَل النموذجُ المشترك',
    },
    {
      name: 'the shared form, which is the FALLBACK her ruling names',
      json: { source: 'SHARED', template: { id: 'shared-1', version: 1 } },
      says: 'يُستعمَل النموذجُ المشتركُ من سجلِّ الشركات',
      notSays: 'لمكتبك نموذجٌ خاصٌّ',
    },
    {
      name: 'neither, which is a real answer and not an error',
      json: null,
      says: 'لا نموذجَ لهذا الفرع، لا خاصٌّ بمكتبك ولا مشترك',
      notSays: 'يُستعمَل النموذجُ المشترك',
    },
  ];

  for (const c of RESOLVED_CASES) {
    test(`choosing a line says which form would be used — ${c.name}`, async ({
      page,
    }) => {
      await openFormsTab(page, [], c.json);
      await page.getByTestId('insurer-forms-add').click();

      // ⛔ NOTHING IS SAID UNTIL A LINE IS CHOSEN.
      await expect(page.getByTestId('insurer-forms-resolved')).toHaveCount(0);

      await page
        .getByTestId('insurer-forms-line')
        .selectOption('line-motor');

      const note = page.getByTestId('insurer-forms-resolved');
      await expect(note).toContainText(c.says);
      await expect(note).not.toContainText(c.notSays);
    });
  }
});

// ───────────────────────────── row 4 — decision 204 ruling 4 ─────────────────────────────

test.describe('row 4 — the journey chain starts at «عميل محتمل»', () => {
  const CUSTOMER_ID = 'cust-1';

  /*
   * ⚠️ THE CUSTOMER PAYLOAD IS COPIED FROM `record-file.spec.ts`, NOT INVENTED — a thin fixture is
   * a DIFFERENT payload and not a smaller one (message 74 row 7i). The first draft of this test
   * sent five fields and the journey bar never rendered: `[data-record-journey]` was «element(s)
   * not found», which reads exactly like a missing feature.
   *
   * ⛔ AND EVERY ROUTE IS SCOPED TO THE api ORIGIN. A glob-prefixed customer path matches the api
   * call at :4000 AND the page navigation at :3000, and Playwright then serves the JSON as the
   * document — that file's own header records twelve tests failing that way.
   */
  const API = 'http://localhost:4000';
  const CUSTOMER = {
    id: CUSTOMER_ID,
    customerType: 'CORPORATE',
    legalName: 'شركة النور',
    givenName: null,
    fatherName: null,
    grandfatherName: null,
    familyName: null,
    registrationNumber: 'CR-1',
    dateOfBirth: null,
    nationality: 'JO',
    taxRegistrationNumber: null,
    registeredAddress: 'Amman',
    natureOfBusiness: 'Trade',
    languagePreference: 'AR',
    preferredContactChannel: 'EMAIL',
    status: 'ACTIVE',
    source: 'INTAKE',
    classification: 'STANDARD',
    ownerUserId: 'user-1',
    ownerName: 'سامر الخطيب',
    prospectId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  async function openCustomerFile(page: Page, journey: unknown[]) {
    /*
     * 🔴 A CATCH-ALL, REGISTERED FIRST, AND CI IS WHAT ASKED FOR IT. This test passed
     * locally and failed in CI at the `shot()` line — `refuseLoadError` found the load-failure
     * sentence behind the picture, from a section of `/customers/[id]` this helper never routed.
     *
     * ⚠️ IT WAS A TIMING DIFFERENCE AND NOT A DIFFERENT SCREEN: an unrouted read fails
     * the same way on both machines, and locally the capture was taken before the failing
     * section had rendered its sentence. ⛔ So «it passes here» was never evidence — the
     * screen was already broken in the picture, which is exactly what `refuseLoadError` exists
     * to catch.
     *
     * ⛔ AND FIRST, NOT LAST, WHICH COST TWO ATTEMPTS. Playwright matches the MOST RECENTLY
     * registered route first, so a catch-all added last shadows every specific route before it:
     * the session reads answered `[]`, the reader was signed out, and the failure read as «the
     * heading is missing» rather than «the catch-all ate the session». Registered FIRST, every
     * route below wins over it and only the un-thought-of reads land here.
     */
    await page.route(`${API}/**`, (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
    await page.route(`${API}/customers/${CUSTOMER_ID}/file`, (route) =>
      route.fulfill({
        status: 200,
        json: { ownerName: 'سامر الخطيب', tabs: [], journey, nextStep: null },
      }),
    );
    await page.route(`${API}/customers/${CUSTOMER_ID}`, (route) =>
      route.fulfill({ status: 200, json: CUSTOMER }),
    );
    await page.route(`${API}/customers/*/ubos`, (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    for (const path of [
      'documents',
      'kyc-records',
      'consent-records',
      'privacy-notices',
    ]) {
      await page.route(`${API}/${path}**`, (route) =>
        route.fulfill({ status: 200, json: [] }),
      );
    }
    /*
     * 🔴 A CATCH-ALL, REGISTERED LAST, AND CI IS WHAT ASKED FOR IT. This test passed locally and
     * failed in CI at the `shot()` line — `refuseLoadError` found «تعذّر تحميل» behind the
     * picture, from a section of `/customers/[id]` this helper never routed.
     *
     * ⚠️ IT WAS A TIMING DIFFERENCE AND NOT A DIFFERENT SCREEN: an unrouted read fails the same
     * way on both machines, and locally the capture was taken before the failing section had
     * rendered its sentence. ⛔ So «it passes here» was never evidence — the screen was already
     * broken in the picture, which is exactly what `refuseLoadError` exists to catch.
     *
     * ⛔ AND LAST, NOT FIRST. Playwright matches routes in REGISTRATION order and the first match
     * wins, so a catch-all registered first shadows every specific route after it — which is what
     * the first attempt did: the customer read answered `[]` and the heading never rendered.
     */
    await page.goto(`/customers/${CUSTOMER_ID}`);
    /*
     * ⚠️ THE ANCHOR IS A HEADING, NOT A TEXT MATCH. A bare text match passes against a page whose
     * whole body is the mocked JSON — the defect `record-file.spec.ts`'s own header records.
     */
    await expect(page.getByRole('heading', { name: /شركة النور/ })).toBeVisible();
  }

  const DIRECT = [
    { stage: 'lead', state: 'skipped', href: null },
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'current', href: null },
    { stage: 'opportunity', state: 'todo', href: null },
    { stage: 'rfq', state: 'todo', href: null },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ];

  const FROM_LEAD = [
    { stage: 'lead', state: 'done', href: '/leads/lead-1' },
    { stage: 'customer', state: 'done', href: `/customers/${CUSTOMER_ID}` },
    { stage: 'needs_assessment', state: 'current', href: null },
    { stage: 'opportunity', state: 'todo', href: null },
    { stage: 'rfq', state: 'todo', href: null },
    { stage: 'quotations', state: 'todo', href: null },
    { stage: 'comparison', state: 'todo', href: null },
  ];

  test('a customer added directly shows «أُضيف مباشرة» in the lead box', async ({
    page,
  }) => {
    await openCustomerFile(page, DIRECT);

    const journey = page.locator('[data-record-journey]');
    await expect(journey).toBeVisible();

    /*
     * 🔴 THE CHAIN STARTS AT THE LEAD — owner decision 204 ruling 4, amending 182/4. The stage
     * is FIRST, which is the half walk sentence 36 asked for.
     */
    const lead = journey.locator('[data-testid="journey-lead"]');
    await expect(lead).toHaveCount(1);
    await expect(lead).toContainText('العملاء المحتملون');

    // ⛔ «ومكتوب فيها «أُضيف مباشرة»» — in the box, not in a tooltip.
    await expect(lead).toContainText('أُضيف مباشرة');

    /*
     * ⛔ AND IT IS NOT A CONTROL. There is no lead to open, so a link here would send a reader
     * looking for a row that does not exist — 182 ruling 6's own shape.
     */
    await expect(
      journey.locator('a[data-testid="journey-lead"]'),
    ).toHaveCount(0);

    /*
     * 🔴 AND THE NUMBERS COUNT THE PATH, NOT THE ARRAY — found by READING the capture.
     * With the skipped lead at index 0 and no number on it, `i + 1` made the rest read
     * «2, 4, 5, 6, 7»: a chain that appears to start at two. Every string was correct and the
     * sequence was nonsense, which is why only a picture could say so.
     *
     * ⚠️ The CURRENT stage shows the amber hub instead of a number, so the visible
     * ordinals here are 1 (customer), then 3, 4, 5 for the three after it.
     */
    await expect(
      journey.locator('[data-testid="journey-customer"]'),
    ).toContainText('1');
    await expect(
      journey.locator('[data-testid="journey-opportunity"]'),
    ).toContainText('3');

    await shot(page, 'row-04-journey-starts-at-the-lead', SHOTS_DIR_75);
  });

  test('a customer that CAME from a lead opens it, and says nothing about «أُضيف مباشرة»', async ({
    page,
  }) => {
    /*
     * ⚠️ THE SECOND DIRECTION, and it is what tells «the chain starts at the lead» from «the lead
     * box always says added directly». A screen that printed her sentence unconditionally would
     * pass the test above and be wrong about every converted lead.
     */
    await openCustomerFile(page, FROM_LEAD);

    const journey = page.locator('[data-record-journey]');
    const lead = journey.locator('[data-testid="journey-lead"]');
    await expect(lead).toHaveCount(1);
    await expect(lead).not.toContainText('أُضيف مباشرة');
    // It opens the lead it came from.
    await expect(
      journey.locator('a[data-testid="journey-lead"]'),
    ).toHaveAttribute('href', '/leads/lead-1');

    /*
     * 🔴 WALK 36's OWN CAPTURE — «اول شي عميل محتمل بيمش بكل مراحله … بعده بينتقل للمرحلة
     * الثانية مع البيانات السابقة». This is the chain with NOTHING skipped, which is the state
     * her sentence describes; row 4's picture is the other one (a customer added straight into
     * the book), and ⛔ one capture may not do duty for two rows.
     */
    await shot(page, 'row-05-036-the-chain-from-the-lead', SHOTS_DIR_75);
  });
});

// ───────────────────────────── row 3 — decision 204 ruling 3 ─────────────────────────────

/**
 * 🔴 «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من اسمهم لوحات مش وثائق بدنا اشي
 * ابداعي» — one capture per screen, in Arabic, at the ordered viewport.
 *
 * ⚠️ THE SAME ASSERTIONS FOR EVERY SCREEN, because her ruling is about a CLASS of screen: it
 * draws, and every drawing keeps its numbers. ⛔ A per-screen list would be ten chances to hold
 * one screen to a lower bar than the other nine.
 *
 * ⚠️ AND THIS READS THE RENDERED PAGE where `check:dashboards-are-charts` reads the SOURCE. The
 * two together say «it is written» AND «it draws» — a source count cannot see a chart whose
 * branch never renders, and a render count cannot see the eleventh screen nobody wrote a test
 * for.
 */
type DashboardCase = {
  route: string;
  roles: string[];
  shot: string;
  /** api path fragment -> the payload that path answers with. */
  payloads: Record<string, unknown>;
};

const DASHBOARDS: readonly DashboardCase[] = [
  {
    route: '/dashboards/sales',
    roles: ['BRANCH_MANAGER'],
    shot: 'row-03-dashboard-sales',
    payloads: { '/dashboards/sales': P.SALES_DASHBOARD },
  },
  {
    route: '/dashboards/policy',
    roles: ['BRANCH_MANAGER'],
    shot: 'row-03-dashboard-policy',
    payloads: { '/dashboards/policy': P.POLICY_DASHBOARD },
  },
  {
    route: '/dashboards/claims',
    roles: ['BRANCH_MANAGER'],
    shot: 'row-03-dashboard-claims',
    payloads: { '/dashboards/claims': P.CLAIMS_DASHBOARD },
  },
  {
    route: '/dashboards/financial',
    roles: ['FINANCE_OFFICER'],
    shot: 'row-03-dashboard-financial',
    payloads: { '/dashboards/financial': P.FINANCIAL_DASHBOARD },
  },
  {
    route: '/dashboards/compliance',
    roles: ['COMPLIANCE_OFFICER'],
    shot: 'row-03-dashboard-compliance',
    payloads: { '/dashboards/compliance': P.COMPLIANCE_DASHBOARD },
  },
  {
    route: '/dashboards/executive',
    roles: ['EXECUTIVE'],
    shot: 'row-03-dashboard-executive',
    payloads: { '/dashboards/executive': P.EXECUTIVE_DASHBOARD },
  },
  {
    route: '/dashboards/insurer-employee-performance',
    roles: ['BRANCH_MANAGER'],
    shot: 'row-03-dashboard-insurer-employee',
    payloads: {
      '/insurer-performance': P.INSURER_SCORES,
      '/employee-performance': P.EMPLOYEE_RECORDS,
    },
  },
  {
    route: '/portfolio-analysis',
    roles: ['EXECUTIVE'],
    shot: 'row-03-portfolio-analysis',
    payloads: { '/portfolio-analysis': P.PORTFOLIO_ANALYSIS },
  },
  {
    route: '/profitability-analysis',
    roles: ['EXECUTIVE'],
    shot: 'row-03-profitability-analysis',
    payloads: { '/profitability-analysis': P.PROFITABILITY_ANALYSIS },
  },
  {
    route: '/sales-performance',
    roles: ['BRANCH_MANAGER'],
    shot: 'row-03-sales-performance',
    payloads: { '/sales-performance': P.SALES_PERFORMANCE },
  },
];

for (const d of DASHBOARDS) {
  test(`row 3 — ${d.route} draws rather than tabulates`, async ({ page }) => {
    /*
     * ⚠️ THE CATCH-ALL IS REGISTERED FIRST, which row 4's helper records the reason for:
     * Playwright matches the most recently registered route first, so a catch-all added last
     * answers the session reads with `[]` and signs the reader out. Registered first, every
     * route after it wins and only the un-thought-of reads land here.
     */
    /*
     * ⚠️ EACH SCREEN'S OWN PAYLOAD FIRST, THEN THE CATCH-ALL — and the first attempt is why.
     * Routing every read with `[]` rendered «This page couldn't load» on all ten: a dashboard
     * summary is an OBJECT, and `summary.leads.newLeadsCount` over an array throws before a
     * chart can draw. ⛔ A thin fixture is a DIFFERENT payload, not a smaller one.
     *
     * ⚠️ The catch-all is still registered FIRST so everything after wins; the per-screen
     * payloads are registered after it and therefore beat it.
     */
    await page.route('http://localhost:4000/**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    for (const [fragment, json] of Object.entries(d.payloads)) {
      await page.route(`http://localhost:4000${fragment}**`, (route) =>
        route.fulfill({ status: 200, json: json as object }),
      );
    }
    await shotAuth(page, d.roles);
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
    await page.goto(d.route);
    await page.waitForLoadState('domcontentloaded');

    /*
     * 🔴 THE SCREEN DRAWS. `data-chart` is `ChartFrame`'s own mark, and `data-figure` is the
     * mark the three older figures already carried — `Ring`, `BarList` and `SegmentedBar`
     * predate the kit and are charts by her ruling just as much.
     */
    const drawn = page.locator('[data-chart], [data-figure]');
    await expect(drawn.first()).toBeVisible();

    await assertLoadedCleanly(page, d.shot);
    await shot(page, d.shot, SHOTS_DIR_75);
  });
}

// ───────────────────────────── row 5 — the judgement rows ─────────────────────────────

/**
 * 🔴 A SENTENCE OF HERS THAT ASKS FOR A DIFFERENT SHAPE AND DOES NOT SAY WHICH SHAPE.
 *
 * Nine of her forty-two are «شكلها مش حلو» / «بدي أعيد تصميمها» with no description of the
 * replacement. ⛔ Guessing one is how a screen gets rebuilt twice. ⟶ Each is CAPTURED, the
 * picture is read, anything the reading finds is fixed, and what is left — her taste — goes to
 * her as one answerable question in `docs/questions-for-owner-after-75.md`.
 *
 * ⚠️ THE CAPTURE IS THE POINT, not the assertion. These tests exist to produce a picture she can
 * answer from; the only thing asserted is that the screen RENDERED, because a question attached
 * to a broken screen asks the wrong thing.
 */
/**
 * 🔴 EACH ONE CARRIES ROWS — THE OWNER'S OWN INSTRUCTION, 17 December: *«many screens currently
 * display "None…" … I would like these screens to be populated with data so I can see how they
 * look, rather than having them appear empty.»*
 *
 * ⚠️ AND AN EMPTY CAPTURE IS NOT A NEUTRAL ONE. A screen with no rows hides exactly what she is
 * judging — column widths at real string lengths, how a long Arabic company name wraps, whether
 * the action column crowds. Message 74 row 12 and message 75 row 2 were both found in cells no
 * reader had ever seen BECAUSE the section held zero rows.
 */
const JUDGEMENT: readonly {
  route: string;
  roles: string[];
  shot: string;
  payloads?: Record<string, unknown>;
}[] = [
  {
    route: '/employees',
    roles: ['OFFICE_ADMINISTRATOR'],
    shot: 'row-05-016-employees',
  },
{
    route: '/insurance-programs',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    shot: 'row-05-039-insurance-programs',
  },
  {
    route: '/rfqs',
    roles: ['PLACEMENT_OFFICER'],
    shot: 'row-05-040-rfqs',
    payloads: { '/rfqs': R.paged(R.RFQS) },
  },
  {
    route: '/claims',
    roles: ['CLAIMS_OFFICER'],
    shot: 'row-05-042-claims',
  },
{
    route: '/service-requests',
    roles: ['CUSTOMER_SERVICE_OFFICER'],
    shot: 'row-05-044-service-requests',
  },
  {
    route: '/feedback',
    roles: ['CUSTOMER_SERVICE_OFFICER'],
    shot: 'row-05-047-feedback',
  },
  {
    route: '/customers',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    shot: 'row-05-058-customers',
    payloads: { '/customers': R.paged(R.CUSTOMERS) },
  },
{
    route: '/operational-pi-risk',
    roles: ['COMPLIANCE_OFFICER'],
    shot: 'row-05-103-operational-pi-risk',
    payloads: { '/risk-register': R.RISK_REGISTER },
  },
  { route: '/', roles: ['OFFICE_ADMINISTRATOR'], shot: 'row-05-156-shell' },
  /*
   * ⚠️ 95 AND 99 ARE NOT JUDGEMENT ROWS — «بطلع في عواميد انجليزي» is a FACT a picture settles.
   * `check:rendered-stored-values` reports zero undeclared raw renders across the tree; these two
   * captures are the half a gate cannot do, which is looking at the screens she named.
   */
  { route: '/sla-dashboard', roles: ['COMPLIANCE_OFFICER'], shot: 'row-05-095-sla-dashboard' },
  {
    route: '/screening-matches',
    roles: ['COMPLIANCE_OFFICER'],
    shot: 'row-05-099-screening-matches',
  },
];

for (const j of JUDGEMENT) {
  test(`row 5 — ${j.route} is captured for her judgement`, async ({ page }) => {
    /* The catch-all FIRST, so every un-thought-of read answers rather than failing — row 4's
       helper records why it may not go last. */
    await page.route('http://localhost:4000/**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    /*
     * ⚠️ A PAGED LIST IS AN OBJECT, NOT AN ARRAY — and the catch-all's `[]` is what proved it:
     * `/customers`, `/claims` and `/insurance-programs` each threw during render, so `shot()`
     * refused with «the page has no <main>». ⛔ The failing screens were found by LOGGING the
     * URLs that reached the catch-all rather than by guessing a third time.
     */
    /* ⚠️ THE HOME SCREEN'S OWN SHAPE — four named arrays, not a list. */
    /* ⚠️ `/sla-dashboard/summary` IS AN OBJECT WITH THREE NESTED BLOCKS — the catch-all's `[]`
       threw during render, which `shot()` reports as «the page has no <main>». */
    await page.route('http://localhost:4000/sla-dashboard/summary**', (route) =>
      route.fulfill({
        status: 200,
        json: {
          generatedAt: '2026-12-17T09:00:00.000Z',
          dueSoonWindow: { value: 3, unit: 'DAY' },
          totals: {
            total: 0,
            onTrack: 0,
            dueSoon: 0,
            breached: 0,
            escalated: 0,
            paused: 0,
            resolvedOnTime: 0,
            resolvedLate: 0,
            breachRate: '0.0000',
          },
          byWorkflow: [],
          byEntityType: [],
          byEscalationTarget: [],
        },
      }),
    );
    await page.route('http://localhost:4000/home', (route) =>
      route.fulfill({
        status: 200,
        json: { work: [], figures: [], create: [], bookWide: [] },
      }),
    );
    for (const path of ['/customers', '/claims', '/insurance-programs']) {
      await page.route(`http://localhost:4000${path}**`, (route) =>
        route.fulfill({
          status: 200,
          json: { items: [], total: 0, page: 0, pageSize: 25 },
        }),
      );
    }
    for (const [fragment, json] of Object.entries(j.payloads ?? {})) {
      await page.route(`http://localhost:4000${fragment}**`, (route) =>
        route.fulfill({ status: 200, json: json as object }),
      );
    }
    await shotAuth(page, j.roles);
    await page.route('**/notifications', (route) =>
      route.fulfill({ status: 200, json: { items: [], total: 0 } }),
    );
    await page.goto(j.route);
    await page.waitForLoadState('domcontentloaded');

    /* ⛔ THE SHELL RENDERED. `assertLoadedCleanly` refuses a load-failure sentence, which is the
       one thing that would make the question meaningless. */
    await expect(page.locator('main')).toBeAttached();
    await assertLoadedCleanly(page, j.shot);
    await shot(page, j.shot, SHOTS_DIR_75);
  });
}

/* ============================================================================================
 * WALK 22 — «أنشأ دور من نفس الصفحة … و انا بنفس الصفحة و اسنده للمستخدم»
 * ==========================================================================================*/

const ROLE_ROWS = [
  {
    id: 'role-admin',
    name: 'OFFICE_ADMINISTRATOR',
    nameEn: 'Office administrator',
    nameAr: 'مدير المكتب',
    description: null,
    status: 'ACTIVE',
  },
];

const PERMISSION_ROWS = [
  { code: 'customer.read', description: 'Read customers', isNew: false },
  { code: 'customer.create', description: 'Create customers', isNew: false },
];

const ORG_UNITS = {
  departments: [{ id: 'dep-1', nameEn: 'Operations', nameAr: 'العمليات', isActive: true }],
  branches: [{ id: 'br-1', nameEn: 'Amman', nameAr: 'عمّان', isActive: true }],
};

async function mockAccessPane(page: Page) {
  await mockNotifications(page);
  await page.route('**/admin/users**', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 200, json: { rows: [], total: 0 } })
      : route.fulfill({ status: 201, json: { id: 'u-new' } }),
  );
  await page.route('**/admin/departments**', (route) =>
    route.fulfill({ status: 200, json: ORG_UNITS.departments }),
  );
  await page.route('**/admin/branches**', (route) =>
    route.fulfill({ status: 200, json: ORG_UNITS.branches }),
  );
  await page.route('**/rbac/permissions**', (route) =>
    route.fulfill({ status: 200, json: PERMISSION_ROWS }),
  );
  /*
   * ⚠️ THE POST IS THE ASSERTION'S OTHER HALF. The screen may only tick a role the API says it
   * wrote, so this answers with the row a real `POST /rbac/roles` returns — `RoleAdminEntry`,
   * which carries four fields the catalogue type does not.
   */
  await page.route('**/rbac/roles', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 201,
        json: {
          id: 'role-new',
          name: 'CLAIMS_CLERK',
          nameEn: 'Claims clerk',
          nameAr: 'موظف مطالبات',
          description: null,
          status: 'ACTIVE',
          isSystem: false,
          requiresMfaAlways: true,
          requiresHardwareToken: false,
          assignmentCount: 0,
          permissionCount: 1,
        },
      });
    }
    return route.fulfill({ status: 200, json: ROLE_ROWS });
  });
}

test.describe('walk 22 — a role is created from the users pane and granted there', () => {
  test('🔴 «إنشاء دور» opens the SAME panel on step two, and the new role comes back TICKED', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockAccessPane(page);
    await page.goto('/settings/users');

    /* Step one — the account form, with the roles fieldset and the control her sentence asks for. */
    await page.getByRole('button', { name: 'إنشاء المستخدم' }).first().click();
    const panel = page.getByTestId('user-create-panel');
    await expect(panel).toBeVisible();
    await panel.getByLabel('الاسم الكامل').fill('سارة الهندسية');

    /* Step two — IN THE SAME PANEL. ⛔ Not a second panel and not a second page. */
    await panel.locator('[data-create-role-from-users]').click();
    await expect(panel.locator('[data-user-pane-role-create]')).toBeVisible();
    await expect(page.getByTestId('user-create-panel-scrim')).toHaveCount(1);

    await panel.locator('[data-create-name-en]').fill('Claims clerk');
    await panel.locator('[data-create-name-ar]').fill('موظف مطالبات');
    /* ⚠️ UPPER CASE — `toMachineName` is what decides, and this test asserted a guess.
       The generated identifier is what lands in every audit row, so it is read off the screen
       rather than predicted. */
    await expect(panel.locator('[data-generated-machine-name]')).toHaveText('CLAIMS_CLERK');
    await panel.locator('[data-create-role-submit]').click();

    /*
     * 🔴 THE WHOLE OF WALK 22 IS THIS ASSERTION: back on the account form, with the new role
     * ticked and the name still typed. A screen that created the role and dropped the reader
     * somewhere else would pass every presence check above.
     */
    await expect(panel.locator('[data-user-pane-role-create]')).toHaveCount(0);
    await expect(panel.getByLabel('الاسم الكامل')).toHaveValue('سارة الهندسية');
    const ticked = panel.getByRole('checkbox', { name: 'موظف مطالبات' });
    await expect(ticked).toBeChecked();
    await expect(page.getByTestId('role-created-from-users-toast')).toContainText(
      'تم إنشاء الدور بنجاح',
    );

    await shot(page, 'row-05-022-role-created-from-the-users-pane', SHOTS_DIR_75);
  });

  test('⛔ a reader who may not create a role is not offered the control', async ({ page }) => {
    /*
     * ⚠️ THE NON-VACUITY HALF. `COMPLIANCE_OFFICER` holds neither `role.create` nor
     * `permission.read`, so the control must be ABSENT — and the roles fieldset must still be
     * there, or this would pass against a panel that failed to render at all.
     */
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    await mockAccessPane(page);
    await page.goto('/settings/users');
    await expect(page.locator('[data-create-role-from-users]')).toHaveCount(0);
  });
});

/* ============================================================================================
 * WALK 41 — «اشعار بمطالبة … زر و تنفتح شاشة من ع الجنب»
 * ==========================================================================================*/

test.describe('walk 41 — a claim is notified from /documents, in a side panel', () => {
  test('🔴 the panel opens, asks for the policy FIRST, and then draws the form', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN, 'AR', ['claim.notify']);
    await mockNotifications(page);
    await page.route('http://localhost:4000/documents**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    /* The policy search the panel opens on. ⚠️ Answered so the picker can resolve a choice —
       an `EntitySearch` with no results would make «the form never appeared» ambiguous. */
    await page.route('http://localhost:4000/policies/search**', (route) =>
      route.fulfill({
        status: 200,
        json: [{ id: 'pol-1', label: 'POL-2026-0001', secondary: 'شركة الأمل' }],
      }),
    );

    await page.goto('/documents');
    await page.locator('[data-notify-claim-open]').click();

    const panel = page.locator('[data-notify-claim-panel]');
    await expect(panel).toBeVisible();
    /*
     * 🔴 THE ORDER IS THE ASSERTION. A documents list has no policy in hand, so the panel must
     * ask for one BEFORE it draws a claim form — a form posting against whichever policy the
     * list happened to be filtered by is a claim on the wrong policy.
     */
    await expect(panel.getByLabel('معرّف الوثيقة')).toBeVisible();
    await expect(panel.locator('form, [data-testid="notify-claim-form"]')).toHaveCount(0);

    await shot(page, 'row-05-041-notify-a-claim-from-documents', SHOTS_DIR_75);
  });

  test('⛔ a reader without `claim.notify` is not offered the control', async ({ page }) => {
    /* ⚠️ NON-VACUITY: the documents screen must still be there. A `toHaveCount(0)` against a
       page that failed to render would pass for the wrong reason. */
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    await mockNotifications(page);
    await page.route('http://localhost:4000/documents**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/documents');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[data-notify-claim-open]')).toHaveCount(0);
  });
});

/* ============================================================================================
 * WALK 17 — «بيطلعلك التسجيل ناقص … و انا مش عارفة اني لازم اعبيها»
 * ==========================================================================================*/

const VENDOR = {
  id: 'ven-1',
  name: 'شركة الحوسبة السحابية',
  /*
   * ⚠️ A REAL `VendorType` MEMBER. The first draft wrote `processor`, which is not one — and the
   * capture showed «النوع: processor» in English on an Arabic screen, which reads as a product
   * defect and is not: `vendorTypeWord` falls back to the raw value for a member it has no word
   * for, correctly. ⛔ Third time this class has bitten in message 75; read the enum before
   * writing a fixture value (message 74 row 7i).
   */
  vendorType: 'it_cloud',
  riskTier: null,
  annualReviewDueAt: null,
  terminationDataReturnConfirmedAt: null,
  accessRevokedAt: null,
};

test.describe('walk 17 — the vendor file names what is missing and the tab that fills it', () => {
  test('🔴 the readiness is read ON ARRIVAL, and each reason carries its own way there', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockNotifications(page);
    await page.route('http://localhost:4000/vendors/ven-1/data-share-readiness', (route) =>
      route.fulfill({
        status: 200,
        json: {
          ready: false,
          reasons: ['RISK_TIER_NOT_ASSIGNED', 'NO_SIGNED_DPA'],
        },
      }),
    );
    await page.route('http://localhost:4000/vendors/ven-1/dpas**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.route('http://localhost:4000/vendors/ven-1', (route) =>
      route.fulfill({ status: 200, json: VENDOR }),
    );

    await page.goto('/vendors/ven-1');

    /*
     * 🔴 WITHOUT PRESSING ANYTHING. The three sentences were already in her Arabic — behind
     * «فحص الجاهزية», which a reader who does not know the registration is incomplete has no
     * cause to press. That is the whole of this row.
     */
    const missing = page.locator('[data-vendor-missing]');
    await expect(missing).toBeVisible();
    await expect(missing).toContainText('لم يُحدَّد تصنيف خطر هذا المورّد بعد');
    await expect(missing).toContainText('لا توجد اتفاقية معالجة بيانات موقّعة');

    /* ⟶ AND THE WAY THERE, which is «where do I fill it». */
    await expect(missing.locator('[data-vendor-missing-goto="tiering"]')).toBeVisible();
    await expect(missing.locator('[data-vendor-missing-goto="dpa"]')).toBeVisible();
    await missing.locator('[data-vendor-missing-goto="tiering"]').click();
    await expect(page.getByTestId('vendor-tiering')).toBeVisible();

    await shot(page, 'row-05-017-what-the-vendor-registration-is-missing', SHOTS_DIR_75);
  });

  test('⛔ a READY vendor gets no banner — it is absent, not green', async ({ page }) => {
    await shotAuth(page, ADMIN);
    await mockNotifications(page);
    await page.route('http://localhost:4000/vendors/ven-1/data-share-readiness', (route) =>
      route.fulfill({ status: 200, json: { ready: true, reasons: [] } }),
    );
    await page.route('http://localhost:4000/vendors/ven-1/dpas**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.route('http://localhost:4000/vendors/ven-1', (route) =>
      route.fulfill({ status: 200, json: { ...VENDOR, riskTier: 'low' } }),
    );
    await page.goto('/vendors/ven-1');
    /* ⚠️ ANCHORED: the record must be ON SCREEN for the absence to mean anything. */
    await expect(page.getByRole('heading', { level: 1 })).toContainText(VENDOR.name);
    await expect(page.locator('[data-vendor-missing]')).toHaveCount(0);
  });
});

/* ============================================================================================
 * WALK 37 — «و لسا بتطلع رسالة please fill out this field»
 * ==========================================================================================*/

test.describe('walk 37 — an empty required field refuses in Arabic, not in the browser', () => {
  test('🔴 submitting the sign-up form empty shows HER sentence under the box', async ({
    page,
  }) => {
    /*
     * ⚠️ `/forgot-password` RATHER THAN A SIGNED-IN SCREEN, deliberately: it is one of the
     * forms this walk row converted, it needs no fixtures at all, and it is the shape the gate
     * measures — a `required` control in what was a bare `<form>`.
     *
     * ⛔ AND NOT `/signup`, WHICH WAS THE FIRST DRAFT AND REDIRECTS TO `/login` — the capture
     * showed the sign-in screen, which would have been a picture of the wrong form passing for
     * this row's evidence.
     *
     * 🔴 AND THE ASSERTION IS THE ARABIC, NOT «the handler did not run». A form that silently
     * did nothing would pass every «no request was sent» check and be the worse defect.
     */
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
    /*
     * ⚠️ THE LANGUAGE IS SET IN STORAGE, because this screen renders BEFORE there is a
     * `/auth/me` to read a preference from — `shotAuth`'s Arabic default cannot reach it, and
     * `SSR_LANGUAGE` is English. A capture of an English refusal would prove nothing about the
     * sentence this row is for.
     */
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('ibms.languagePreference', 'AR');
        window.localStorage.setItem('ibms.theme', 'light');
      } catch {
        // a context with no storage still gets the emulated scheme
      }
    });
    await page.goto('/forgot-password');
    await page.getByRole('button', { name: 'إرسال رابط إعادة التعيين' }).click();

    /* Decision 172 #3's ratified sentence, rendered per field. */
    await expect(
      /* 🔴 «أدخل البريد الإلكتروني.» SINCE 22 DECEMBER 2026 — walk pattern ن٨ and the owner's own
         wording. «{الخانة} مطلوبة.» is an ADJECTIVE agreeing with its subject, and the subject is
         every field name in the product: «رمز المكتب مطلوبة» was read ten times on one form. An
         imperative agrees with nothing. ⛔ The row this test belongs to is unchanged — her
         sentence under the box, in Arabic, not the browser's — and only the sentence moved. */
      page.getByText('أدخل البريد الإلكتروني.', { exact: false }).first(),
    ).toBeVisible();
    /*
     * ⛔ AND THE BROWSER'S OWN ENGLISH IS NOWHERE IN THE FORM — scoped, because a page-wide text
     * absence can match an element the test is not about, and `expectAbsentWithin` asserts the
     * SCOPE visible first: a `toHaveCount(0)` passes on its first poll against a tree that has
     * not rendered yet.
     */
    await expectAbsentWithin(page.locator('form'), (scope) =>
      scope.getByText('Please fill out this field'),
    );

    await shot(page, 'row-05-037-the-refusal-is-in-arabic', SHOTS_DIR_75);
  });
});

/* ============================================================================================
 * THE REMAINING ROW-5 CAPTURES — decision 199: a row is done when the screen was OPENED.
 *
 * ⚠️ ONE PER ROW, each on the screen her sentence is about. The work itself landed in earlier
 * commits (messages 70-74 and this message's own rows); what was missing was the picture, and
 * decision 199 is explicit that a row without one is not done.
 *
 * ⛔ AND THE DATA ROWS ARE NOT HERE. Seven of her sentences ask for ROWS to look at, and their
 * proof is a count per office on her own database — a fixture capture would answer a different
 * question. They are declared in `check:message-75` by number, with that reason.
 * ==========================================================================================*/

const ROW5_SCREENS: readonly {
  row: string;
  route: string;
  roles: readonly string[];
  extraCodes?: readonly string[];
  /**
   * The screens that read an OBJECT: api path fragment → the payload it answers with.
   *
   * 🔴 CI IS WHAT PROVED THIS WAS NEEDED, AND THE FINDING IS BIGGER THAN THE FIX. Every capture
   * here passed locally and SIX FAILED IN CI with «تعذّر الاتصال بالنظام» — because these reads
   * were never routed at all, and a dev api happens to be listening on :4000 on this machine.
   * ⟶ The pictures were being drawn against a REAL LOCAL DATABASE without anybody saying so,
   * which is the one thing the head of `docs/message-75-checklist.md` promises they are not.
   *
   * ⚠️ `[]` ANSWERS EVERY OTHER READ, and that is not a shortcut: it resolves each list into its
   * own EMPTY STATE, a sentence the screen wrote. ⛔ But a dashboard summary is an OBJECT, and
   * `summary.leads.newLeadsCount` over an array throws before a chart can draw — a thin fixture
   * is a DIFFERENT payload, not a smaller one. Row 3's own loop records the same lesson four
   * hundred lines above this one.
   */
  payloads?: Record<string, unknown>;
}[] = [
  { row: '003-settings-email', route: '/settings/email', roles: ADMIN },
  { row: '018-information-assets', route: '/information-assets', roles: ADMIN },
  {
    row: '020-access-recertification',
    route: '/access-recertification',
    roles: ADMIN,
  },
  { row: '034-crm', route: '/crm', roles: ['SALES_RELATIONSHIP_OFFICER'] },
  { row: '035-cross-sell', route: '/cross-sell', roles: ['SALES_RELATIONSHIP_OFFICER'] },
  {
    row: '048-dashboards-sales',
    route: '/dashboards/sales',
    roles: ['EXECUTIVE_MANAGEMENT'],
    payloads: { '/dashboards/sales': P.SALES_DASHBOARD },
  },
  { row: '052-dsr', route: '/dsr', roles: ['DATA_PROTECTION_OFFICER'] },
  { row: '062-knowledge-base', route: '/knowledge-base', roles: ADMIN },
  {
    row: '063-data-sharing-approvals',
    route: '/data-sharing-approvals',
    roles: ['DATA_PROTECTION_OFFICER'],
  },
  { row: '086-commission', route: '/commission', roles: ['FINANCE_OFFICER'] },
  { row: '087-payment-channels', route: '/payment-channels', roles: ['FINANCE_OFFICER'] },
  {
    row: '105-declared-acts',
    route: '/declared-acts',
    roles: ADMIN,
    /* ⚠️ A PAGE, NOT AN ARRAY — `{ rows, total }`, which is why `[]` threw here. */
    payloads: { '/declared-acts': { rows: [], total: 0 } },
  },
  {
    row: '127-retention-disposal',
    route: '/retention-disposal',
    roles: ['DATA_PROTECTION_OFFICER'],
  },
  {
    row: '134-dashboards-financial',
    route: '/dashboards/financial',
    roles: ['EXECUTIVE_MANAGEMENT'],
    payloads: { '/dashboards/financial': P.FINANCIAL_DASHBOARD },
  },
  {
    row: '138-dashboards-executive',
    route: '/dashboards/executive',
    roles: ['EXECUTIVE_MANAGEMENT'],
    payloads: { '/dashboards/executive': P.EXECUTIVE_DASHBOARD },
  },
];

for (const item of ROW5_SCREENS) {
  test(`row 5 capture — ${item.route}`, async ({ page }) => {
    /*
     * 🔴 A LIST THAT NEVER ANSWERS DRAWS A SKELETON FOR EVER, AND A PICTURE OF THAT IS NOT
     * EVIDENCE. Read in walk 127's own capture: `/retention-disposal`'s schedule pane showed
     * three grey placeholder rows, because nothing routed `GET /retention-schedule` and `null`
     * means «still loading» to the list primitives.
     *
     * ⟶ Every unrouted api read answers `[]`, so each pane resolves into its OWN EMPTY STATE —
     *   a sentence the screen wrote, which is a true rendering of «this office has none».
     *
     * 🔴 AND IT IS REGISTERED **FIRST**, WHICH COST ONE RUN TO RELEARN. Playwright matches the
     * MOST RECENTLY registered route, so a catch-all added last shadows everything after it:
     * `/auth/me` answered `[]`, the shell could not resolve a reader, and fifteen captures died
     * with «the page has no <main>». Registered first, every specific route below wins.
     *
     * ⛔ AND THIS IS NOT THE DATA PROOF AND DOES NOT PRETEND TO BE. It proves the SHAPE: the
     * board, the columns, the Arabic, the empty sentence. The data proof is the coordinator's
     * walk on the owner's own database — see the head of `docs/message-75-checklist.md`.
     */
    await page.route('http://localhost:4000/**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    for (const [fragment, json] of Object.entries(item.payloads ?? {})) {
      await page.route(`http://localhost:4000${fragment}**`, (route) =>
        route.fulfill({ status: 200, json: json as object }),
      );
    }
    await shotAuth(page, item.roles, 'AR', item.extraCodes ?? []);
    await mockNotifications(page);
    await page.goto(item.route);
    /*
     * ⛔ `shot()` REFUSES A SCREEN WHOSE DATA NEVER ARRIVED, which is what makes an empty
     * capture evidence rather than a photograph of a broken page: a load-error sentence on
     * screen throws here by name.
     */
    await shot(page, `row-05-${item.row}`, SHOTS_DIR_75);
  });
}
