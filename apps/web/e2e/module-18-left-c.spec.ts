import { expect, test, type Page } from '@playwright/test';
import { expectAbsentWithin } from './support/anchored';
import { mockPapers } from './support/paper';
import { shotAuth } from './support/shot';
import { translate } from '../lib/i18n/translations';
import type { TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 18, WHAT WAS LEFT OF MODULE 11 (C) — OWNER DECISION 242.
 *
 * 7b  An insurer with no line of insurance opened «نموذج جديد» onto an EMPTY list with no word.
 * 8a  A business-continuity plan's document: uploaded with the plan, opened from the plan's row,
 *     and SAID to be missing where there is none.
 * 8b  The proof of the office's own licence renewal filing («تجديد الترخيص», never a policy's
 *     renewal): uploaded, shown where the filing is, and attached later to a filing noted
 *     without one.
 *
 * Every row here is made up, and every wire shape is the api's own (hand-copied — a change to a
 * view moves its fixture in the same commit). Sentences are read from the dictionary by KEY, so
 * a reworded sentence does not turn this file into a second copy of it.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const pdf = {
  name: 'وثيقة.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 fixture'),
};

async function mockNotifications(page: Page) {
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
}

/** `POST /papers` as the store answers it: the id the act then names, and the file's name. */
async function mockPaperStore(page: Page, id: string) {
  await page.route('http://localhost:4000/papers', (route) =>
    route.fulfill({ status: 201, json: { id, fileName: pdf.name } }),
  );
}

// ─────────────────────────────────────────── 7b ───────────────────────────────────────────

const MOTOR_LINE = {
  id: 'line-motor',
  code: 'MOTOR_COMPREHENSIVE',
  nameEn: 'Motor Comprehensive',
  nameAr: 'تأمين المركبات الشامل',
  category: 'GENERAL',
  isStandard: true,
};

const INSURER = {
  id: 'ins-1',
  name: 'Al-Yarmouk Insurance',
  nameAr: 'شركة اليرموك للتأمين',
  isOfficeLocal: false,
  insurerMasterId: 'master-1',
  isActive: true,
  linesOffered: [] as (typeof MOTOR_LINE)[],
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

async function openFormsTab(
  page: Page,
  roles: string[],
  insurer: typeof INSURER,
) {
  await shotAuth(page, roles);
  await mockNotifications(page);
  await page.route('http://localhost:4000/insurers/ins-1', (route) =>
    route.fulfill({ status: 200, json: insurer }),
  );
  await page.route(
    'http://localhost:4000/insurers/ins-1/form-templates**',
    (route) => route.fulfill({ status: 200, json: [] }),
  );
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [MOTOR_LINE] }),
  );
  await page.goto('/insurers/ins-1');
  await page.getByRole('tab', { name: 'نماذج الشركة' }).click();
  await page.getByTestId('insurer-forms-add').click();
  await expect(page.getByTestId('insurer-forms-panel')).toBeVisible();
}

test.describe('7b — an insurer with no line of insurance says so, with the next step', () => {
  test('whoever may edit the company is told, and taken to where its lines are added', async ({
    page,
  }) => {
    // The office administrator holds both codes: mapping a form, and editing the company.
    await openFormsTab(page, ['OFFICE_ADMINISTRATOR'], INSURER);
    const panel = page.getByTestId('insurer-forms-panel');
    const note = panel.getByTestId('insurer-forms-no-lines');

    await expect(note).toContainText(ar('m6PrNoLines'));
    await expect(note).toContainText(ar('m18cNoLinesAddFirst'));
    // The empty list is not drawn beside the sentence that explains it.
    await expectAbsentWithin(panel, (p) => p.getByLabel('فرع التأمين'));

    // THE NEXT STEP IS A PRESS, and it lands on the company's own edit form.
    await note.getByTestId('insurer-forms-add-lines').click();
    await expect(page.locator('[data-insurer-edit-panel]')).toBeVisible();
  });

  test('whoever may NOT edit the company is told who can, and is offered no button', async ({
    page,
  }) => {
    // The placement officer maps forms (`insurer.office-form.map`) and does not hold `insurer.update`.
    await openFormsTab(page, ['PLACEMENT_TECHNICAL_OFFICER'], INSURER);
    const note = page
      .getByTestId('insurer-forms-panel')
      .getByTestId('insurer-forms-no-lines');

    await expect(note).toContainText(ar('m6PrNoLines'));
    await expect(note).toContainText(ar('m18cNoLinesAskHolder'));
    await expectAbsentWithin(note, (n) =>
      n.getByTestId('insurer-forms-add-lines'),
    );
  });

  for (const width of [1440, 390] as const) {
    test(`at ${width} a form’s row keeps its two order buttons and its removal inside the panel`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openFormsTab(page, ['OFFICE_ADMINISTRATOR'], {
        ...INSURER,
        linesOffered: [MOTOR_LINE],
      });
      const panel = page.getByTestId('insurer-forms-panel');
      // The panel slides in: measured until it stands still inside the window.
      await expect(async () => {
        const edge = (await panel.boundingBox())!;
        expect(edge.x).toBeGreaterThanOrEqual(0);
        for (const id of ['up', 'down', 'remove']) {
          const button = (await panel
            .getByTestId(`insurer-forms-${id}-0`)
            .boundingBox())!;
          expect(
            button.x,
            `«${id}» before the panel’s edge`,
          ).toBeGreaterThanOrEqual(edge.x);
          expect(
            button.x + button.width,
            `«${id}» past the panel’s edge`,
          ).toBeLessThanOrEqual(edge.x + edge.width);
        }
      }).toPass({ timeout: 5_000 });
      expect(
        await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
        'the panel scrolls sideways',
      ).toBeLessThanOrEqual(1);
    });
  }

  test('the other side — an insurer WITH a line is offered its list and no such sentence', async ({
    page,
  }) => {
    await openFormsTab(page, ['OFFICE_ADMINISTRATOR'], {
      ...INSURER,
      linesOffered: [MOTOR_LINE],
    });
    const panel = page.getByTestId('insurer-forms-panel');
    // The picker holds this insurer's one line (and its empty first choice).
    const line = panel.getByTestId('insurer-forms-line');
    await expect(line.locator('option')).toHaveCount(2);
    await expect(line).toContainText(MOTOR_LINE.nameAr);
    await expectAbsentWithin(panel, (p) =>
      p.getByTestId('insurer-forms-no-lines'),
    );
  });
});

// ─────────────────────────────────────────── 8a ───────────────────────────────────────────

const PLAN_WITH_DOCUMENT = {
  id: 'plan-1',
  scenario: 'system_outage',
  planDocumentId: 'doc-plan-1',
  planDocument: {
    id: 'doc-plan-1',
    fileName: 'خطة-انقطاع-الأنظمة.pdf',
    storageRef: 'db:documentContent/doc-plan-1',
  },
  rtoHours: 4,
  rpoHours: 24,
  lastTestedAt: null,
  nextTestDueAt: null,
};
const PLAN_WITHOUT_DOCUMENT = {
  ...PLAN_WITH_DOCUMENT,
  id: 'plan-2',
  scenario: 'office_site_loss',
  planDocumentId: null,
  planDocument: null,
};
const COVERAGE = [
  { scenario: 'system_outage', hasPlan: true, plans: [PLAN_WITH_DOCUMENT] },
  {
    scenario: 'office_site_loss',
    hasPlan: true,
    plans: [PLAN_WITHOUT_DOCUMENT],
  },
  { scenario: 'cyberattack_ransomware', hasPlan: false, plans: [] },
  { scenario: 'key_staff_unavailability', hasPlan: false, plans: [] },
  { scenario: 'insurer_service_interruption', hasPlan: false, plans: [] },
];

async function openPlans(page: Page) {
  await shotAuth(page, ['SYSTEM_SECURITY_ADMINISTRATOR']);
  await mockNotifications(page);
  await page.route('http://localhost:4000/bcp-dr-plans/coverage', (route) =>
    route.fulfill({ status: 200, json: COVERAGE }),
  );
  await page.goto('/bcp-dr-plans');
  await expect(page.locator('[data-bcp-chain]')).toBeVisible();
}

test.describe('8a — a business-continuity plan carries its document', () => {
  test('a plan with a document opens it from its own row; one without says so', async ({
    page,
  }) => {
    await openPlans(page);
    const asked: string[] = [];
    await page.route(
      'http://localhost:4000/bcp-dr-plans/plan-1/document',
      (route) => {
        asked.push(route.request().method());
        return route.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: pdf.buffer,
        });
      },
    );

    // The first scenario is open on arrival, and its plan HAS a document.
    const held = page.locator('[data-plan-document="plan-1"]');
    await expect(held.getByTestId('bcp-plan-document-plan-1')).toBeVisible();
    await expectAbsentWithin(held, (cell) =>
      cell.getByText(ar('m18cBcpNoDocument')),
    );
    await held.getByTestId('bcp-plan-document-plan-1').click();
    await expect.poll(() => asked).toEqual(['GET']);

    // The other side: a plan with none says so, and offers nothing to open.
    await page.getByTestId('bcp-scenario-office_site_loss').click();
    const missing = page.locator('[data-plan-document="plan-2"]');
    await expect(missing).toHaveText(ar('m18cBcpNoDocument'));
    await expectAbsentWithin(missing, (cell) => cell.getByRole('button'));
  });

  test('the new plan is sent with the paper that was uploaded for it', async ({
    page,
  }) => {
    await openPlans(page);
    await mockPaperStore(page, 'paper-plan-9');
    const sent: unknown[] = [];
    await page.route('http://localhost:4000/bcp-dr-plans', (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { ...PLAN_WITHOUT_DOCUMENT, id: 'plan-9' },
      });
    });

    await page.locator('[data-new-plan]').click();
    const panel = page.getByTestId('bcp-create-panel');
    await expect(panel.getByText(ar('m18cBcpDocument')).first()).toBeVisible();
    await panel.getByTestId('bcp-plan-paper').setInputFiles(pdf);
    await expect(panel.getByTestId('bcp-plan-paper-name')).toHaveText(pdf.name);
    await panel.locator('[data-act-submit]').click();

    await expect.poll(() => sent).toHaveLength(1);
    expect(sent[0]).toEqual({
      scenario: 'system_outage',
      planPaperId: 'paper-plan-9',
    });
  });

  test('the bell opens the plan its document was left for, and a new plan where it was left for one', async ({
    page,
  }) => {
    await openPlans(page);
    const calls = await mockPapers(page, undefined, [
      { id: 'left-behind', fileName: pdf.name, boxName: 'planPaperId' },
    ]);
    await page.locator('[data-new-plan]').click();
    const panel = page.getByTestId('bcp-create-panel');
    await panel.getByTestId('bcp-plan-paper').setInputFiles(pdf);
    await expect
      .poll(() => calls.origins)
      .toEqual([
        { formPath: '/bcp-dr-plans?plan=new', boxName: 'planPaperId' },
      ]);
    const offered = panel.getByTestId('bcp-plan-paper-offer-use');
    for (const [plan, heading] of [
      ['new', 'bcpCreateHeading'],
      ['plan-1', 'm11dEditPlan'],
    ] as const) {
      await page.goto(`/bcp-dr-plans?plan=${plan}&unsavedPaper=left-behind`);
      await expect(offered).toBeVisible();
      await expect(panel).toContainText(ar(heading));
    }
  });

  test('editing a plan that has a document says a new one takes its place, and leaves it alone when none is uploaded', async ({
    page,
  }) => {
    await openPlans(page);
    const sent: unknown[] = [];
    await page.route('http://localhost:4000/bcp-dr-plans/plan-1', (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, json: PLAN_WITH_DOCUMENT });
    });

    await page.locator('[data-edit-plan="plan-1"]').click();
    const panel = page.getByTestId('bcp-create-panel');
    await expect(panel.locator('[data-plan-replace-hint]')).toHaveText(
      ar('m18cBcpReplaceHint'),
    );
    await panel.locator('[data-act-submit]').click();

    await expect.poll(() => sent).toHaveLength(1);
    // No `planPaperId`: nothing was uploaded, so the plan keeps the document it has.
    expect(sent[0]).toEqual({ rtoHours: 4, rpoHours: 24 });
  });
});

// ─────────────────────────────────────────── 8b ───────────────────────────────────────────

const LICENSE = {
  id: 'b1f0c0de-0000-4000-8000-000000000001',
  licenseNumber: 'تجريبي/001',
  scopeOfAuthorization: 'وساطة التأمينات العامة',
  issuedAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2027-01-01T00:00:00.000Z',
  isCurrentlyLapsed: false,
  certificateDocumentId: 'doc-certificate-1',
  renewalRequestedAt: null as string | null,
  renewalDueBy: '2026-11-17T00:00:00.000Z',
  renewalFiledOnTime: false,
  validPendingRenewalDecision: false,
  expiryIsEndOfCalendarYear: false,
  expectedExpiryForThreeYearTerm: null,
  expiryMatchesThreeYearTerm: false,
};
const FILED = {
  ...LICENSE,
  renewalRequestedAt: '2026-11-01T00:00:00.000Z',
  renewalFiledOnTime: true,
};
const PROOF = {
  document: {
    id: 'doc-proof-1',
    fileName: 'إثبات-تقديم-طلب-التجديد.pdf',
    storageRef: 'db:documentContent/doc-proof-1',
  },
  referenceNumber: '2026/4471',
};

function seriesOf(
  current: typeof LICENSE,
  renewalProof: typeof PROOF | null,
): Record<string, unknown> {
  return {
    current,
    terms: [current],
    standing: {
      status: 'ACTIVE',
      mayPractise: true,
      standingActDecisionRef: null,
      deemedCancelledUnderArticle14C: false,
    },
    renewalProof,
    renewalNotice: {
      stage: 'NONE',
      daysToExpiry: 400,
      expiresAt: current.expiresAt,
      applicationDueBy: current.renewalDueBy,
      renewalFiled: current.renewalRequestedAt !== null,
    },
    suspensionState: { branches: [] },
  };
}

/** The licence screen, with `series()` read afresh on every load so an act can change it. */
async function openLicence(page: Page, series: () => Record<string, unknown>) {
  await shotAuth(page, ['COMPLIANCE_OFFICER']);
  await mockNotifications(page);
  await page.route('http://localhost:4000/insurance-lines', (route) =>
    route.fulfill({ status: 200, json: [MOTOR_LINE] }),
  );
  await page.route('http://localhost:4000/broker-license/scope', (route) =>
    route.fulfill({
      status: 200,
      json: {
        brokerLicenseId: LICENSE.id,
        types: [],
        branches: [],
        branchCountByType: {},
        staffing: {
          requiredApprovedStaff: 1,
          currentApprovedStaff: 1,
          meetsRequirement: true,
        },
        brokerKind: 'CORPORATE',
        capital: {
          requiredCapital: '5000.000',
          paidUpCapital: null,
          shortfall: null,
          meetsRequirement: false,
          capitalIsUnrecorded: true,
        },
      },
    }),
  );
  await page.route('http://localhost:4000/broker-license', (route) =>
    route.fulfill({ status: 200, json: series() }),
  );
  await page.route('http://localhost:4000/compliance-calendar**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.goto('/regulatory-compliance');
  await expect(page.getByText(LICENSE.licenseNumber).first()).toBeVisible();
}

test.describe('8b — the proof that the licence renewal was filed', () => {
  test('the filing is sent with the proof that was uploaded for it, and no document register is searched', async ({
    page,
  }) => {
    await openLicence(page, () => seriesOf(LICENSE, null));
    await mockPaperStore(page, 'paper-proof-1');
    const sent: unknown[] = [];
    await page.route(
      'http://localhost:4000/broker-license/renewal-requested',
      (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ status: 201, json: FILED });
      },
    );

    const filing = page.locator('[data-renewal-filing]');
    await expect(filing).toBeVisible();
    await filing.getByTestId('license-renewal-proof-paper').setInputFiles(pdf);
    await expect(
      filing.getByTestId('license-renewal-proof-paper-name'),
    ).toHaveText(pdf.name);
    await filing.locator('[data-renewal-reference]').fill('2026/4471');
    await filing.locator('[data-renewal-file]').click();

    await expect.poll(() => sent).toHaveLength(1);
    expect(sent[0]).toEqual({
      proofPaperId: 'paper-proof-1',
      referenceNumber: '2026/4471',
    });
    // A term with nothing filed is not offered «attach later»: there is nothing to prove yet.
    await expectAbsentWithin(page.locator('main'), (m) =>
      m.locator('[data-renewal-proof-held]'),
    );
  });

  test('a held proof is shown where the filing is, with its number, and is not offered again', async ({
    page,
  }) => {
    await openLicence(page, () => seriesOf(FILED, PROOF));
    const asked: string[] = [];
    await page.route(
      `http://localhost:4000/broker-license/terms/${LICENSE.id}/renewal-proof`,
      (route) => {
        asked.push(route.request().method());
        return route.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: pdf.buffer,
        });
      },
    );

    const held = page.locator('[data-renewal-proof-held]');
    await expect(held).toContainText(ar('m18cRenewalProofHeld'));
    await expect(page.locator('[data-renewal-proof-reference]')).toHaveText(
      PROOF.referenceNumber,
    );
    await held.getByTestId('license-renewal-proof-open').click();
    await expect.poll(() => asked).toEqual(['GET']);

    // ONCE: with a proof held there is neither a filing box nor an «attach» act.
    await expectAbsentWithin(page.locator('main'), (m) =>
      m.locator('[data-renewal-proof-later]'),
    );
    await expectAbsentWithin(page.locator('main'), (m) =>
      m.locator('[data-renewal-filing]'),
    );
  });

  test('a filing noted without a proof takes it later: uploaded, numbered, sent once', async ({
    page,
  }) => {
    let proof: typeof PROOF | null = null;
    await openLicence(page, () => seriesOf(FILED, proof));
    await mockPaperStore(page, 'paper-proof-2');
    const sent: unknown[] = [];
    await page.route(
      'http://localhost:4000/broker-license/renewal-proof',
      (route) => {
        sent.push(route.request().postDataJSON());
        proof = PROOF;
        return route.fulfill({ status: 201, json: FILED });
      },
    );

    const later = page.locator('[data-renewal-proof-later]');
    await expect(later).toContainText(ar('m18cRenewalProofLaterHeading'));
    await expect(later).toContainText(ar('m18cRenewalProofLaterIntro'));
    const attach = later.locator('[data-renewal-proof-attach]');
    // Neither half alone is sent: the paper is named first, then its number.
    await attach.click();
    const number = later.locator('[data-renewal-proof-later-reference]');
    await expect(number).toHaveAttribute('aria-invalid', 'true');
    await later
      .getByTestId('license-renewal-proof-later-paper')
      .setInputFiles(pdf);
    await attach.click();
    await expect(number).toBeFocused();
    expect(sent).toEqual([]);
    await later
      .locator('[data-renewal-proof-later-reference]')
      .fill('2026/4471');
    await attach.click();

    await expect.poll(() => sent).toHaveLength(1);
    expect(sent[0]).toEqual({
      proofPaperId: 'paper-proof-2',
      referenceNumber: '2026/4471',
    });
    // The screen read the licence again: the proof is held, and the act is gone.
    await expect(page.locator('[data-renewal-proof-held]')).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (m) =>
      m.locator('[data-renewal-proof-later]'),
    );
  });

  test('the bell opens the licence for a proof left behind, in the box it was chosen in', async ({
    page,
  }) => {
    await openLicence(page, () => seriesOf(FILED, null));
    const calls = await mockPapers(page, undefined, [
      { id: 'left-behind', fileName: pdf.name, boxName: 'laterProofPaperId' },
    ]);
    const later = page.locator('[data-renewal-proof-later]');
    await later
      .getByTestId('license-renewal-proof-later-paper')
      .setInputFiles(pdf);
    await expect(later.locator('[data-renewal-proof-attach]')).toHaveText(
      ar('unsavedPaperSaveWith'),
    );
    expect(calls.origins).toEqual([
      { formPath: '/regulatory-compliance', boxName: 'laterProofPaperId' },
    ]);
    await page.goto('/regulatory-compliance?unsavedPaper=left-behind');
    await later
      .getByTestId('license-renewal-proof-later-paper-offer-use')
      .click();
    await expect(
      later.getByTestId('license-renewal-proof-later-paper-name'),
    ).toHaveText(pdf.name);
  });

  test('a second proof refused by the api is said in its own words', async ({
    page,
  }) => {
    await openLicence(page, () => seriesOf(FILED, null));
    await mockPaperStore(page, 'paper-proof-3');
    await page.route(
      'http://localhost:4000/broker-license/renewal-proof',
      (route) =>
        route.fulfill({
          status: 409,
          json: {
            code: 'BROKER_RENEWAL_PROOF_ALREADY_HELD',
            message: 'A renewal filing proof is already held.',
          },
        }),
    );

    const later = page.locator('[data-renewal-proof-later]');
    await later
      .getByTestId('license-renewal-proof-later-paper')
      .setInputFiles(pdf);
    await later
      .locator('[data-renewal-proof-later-reference]')
      .fill('2026/4471');
    await later.locator('[data-renewal-proof-attach]').click();

    // Said on the LICENCE tab, where the act was pressed — it used to be drawn on the calendar
    // tab alone, so a refused act here changed nothing and said nothing.
    await expect(
      page.locator('[data-regulatory-act-error]').getByRole('alert'),
    ).toContainText(ar('drBrokerRenewalProofAlreadyHeld'));
    // Nothing was attached: the act is still offered, with what was typed still in its box.
    await expect(later.locator('[data-renewal-proof-attach]')).toBeVisible();
    await expect(
      later.locator('[data-renewal-proof-later-reference]'),
    ).toHaveValue('2026/4471');
  });
});
