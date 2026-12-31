import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { choosePaper, mockPapers, STORED_PAPER_ID } from './support/paper';
import { mockSignedIn } from './support/signed-in';

/**
 * MODULE 19 PART 2 — THE OFFICE'S SCREENS OF WHAT THE COMPANY ISSUES, ON FIXTURES.
 *
 * ⛔ Nothing here proves isolation or data: `apps/api/test/module-19-*.e2e-spec.ts` does, and the live acts.
 * What is held is each state's own sentence, a control only for the holder of its code, and what a press sends.
 */
const API = 'http://localhost:4000';
type Json = Record<string, unknown>;

const LINE = 'sub-1';
const RECEIVES = ['rfq.read', 'policy.issue', 'policy.read'];
const LONG =
  'شركة مجموعة الشمال الدولية للتجارة العامة والمقاولات والاستيراد والتصدير وخدمات النقل البري المحدودة المسؤولية';

const RFQ = {
  id: 'rfq-1',
  opportunityId: 'opp-1',
  insuranceLine: 'Property All Risks',
  issuedAt: '2026-12-02T00:00:00.000Z',
  followUpThresholdDays: 9,
  issuedByUserId: 'user-1',
  opportunity: { customerId: 'cust-1' },
  insurerSubmissions: [
    {
      id: LINE,
      rfqId: 'rfq-1',
      insurerId: 'ins-1',
      status: 'RESPONDED',
      sentAt: '2026-12-02T00:00:00.000Z',
      respondedAt: null,
      followUpAlertSentAt: null,
      insurer: {
        id: 'ins-1',
        name: 'Jordan Insurance Co',
        nameAr: 'وادي رم التعاونية',
        financialStrengthRating: 'A-',
        isActive: true,
      },
    },
  ],
};

const gate = (over: Json = {}): Json => ({
  id: 'gate-1',
  rfqInsurerId: LINE,
  requestNumber: 'RFQ-2026-000041',
  sentAt: '2026-12-02T08:00:00.000Z',
  sentByName: 'سامر العبادي',
  state: 'SENT_TO_BROKER',
  stateLabelAr: 'أُرسلت الوثيقة إلى المكتب',
  stateChangedAt: '2026-12-20T08:00:00.000Z',
  firstOpenedAt: '2026-12-02T09:00:00.000Z',
  declineReason: null,
  events: [],
  informationRequests: [],
  quotations: [],
  applications: [],
  ...over,
});

const COVERAGE = {
  sumInsuredKinds: [{ code: 'BUILDING', nameAr: 'المبنى', nameEn: 'Building' }],
  namedPerils: [{ code: 'FIRE', nameAr: 'الحريق', nameEn: 'Fire' }],
  extensions: [],
};

const paper = (over: Json = {}): Json => ({
  id: 'doc-1',
  purpose: 'POLICY_FILE',
  label: 'policy',
  isMedical: false,
  uploadedBySide: 'COMPANY',
  fileName: 'policy.pdf',
  byteSize: 900,
  uploadedByName: null,
  uploadedAt: '2026-12-20T08:00:00.000Z',
  ...over,
});

const arrived = (over: Json = {}): Json => ({
  id: 'gp-1',
  versionNumber: 1,
  arrived: true,
  policyNumber: 'P-2026-88',
  issuedOn: '2026-12-20',
  inceptionDate: '2027-01-01',
  expiryDate: '2027-12-31',
  premium: '1000.000',
  taxes: '160.000',
  fees: '20.000',
  total: '1180.000',
  currency: 'JOD',
  sumsInsured: [{ code: 'BUILDING', amount: '250000.000' }],
  limits: [{ code: 'لكل حادث', amount: '50000.000' }],
  namedPerils: ['FIRE'],
  extensions: [],
  deductible: '250.000',
  exclusions: 'الحرب والزلازل',
  conditions: null,
  content: {
    insurerAddress: 'شارع الملكة رانيا، عمّان',
    subjectMatter: 'مبنى الإدارة',
    natureOfRisks: null,
    concludedOn: null,
    inceptionTime: '12:00',
    lossReportingPeriod: 7,
    lossReportingUnit: 'WORKING_DAYS',
    insurerSignedOn: null,
    insuredSignedOn: null,
    otherData: null,
  },
  parties: [
    { role: 'INSURED', fullName: LONG, address: null, sharePercent: null },
  ],
  instalments: [
    { amount: '600.000', dueDate: '2027-01-15' },
    { amount: '580.000', dueDate: '2027-07-15' },
  ],
  splitReason: null,
  correctionNote: null,
  issuedAt: '2026-12-20T08:00:00.000Z',
  deliveredAt: '2026-12-20T08:01:00.000Z',
  acceptedAt: null,
  acceptedByName: null,
  returnedAt: null,
  returnedByName: null,
  returnReason: null,
  failedDeliveries: [],
  documents: [paper()],
  missingContent: [],
  dueToCompany: { premium: '1000', tax: '160', fees: '20', total: '1180' },
  ...over,
});

const issuance = (over: Json = {}): Json => ({
  requestId: 'gate-1',
  state: 'SENT_TO_BROKER',
  customerId: 'cust-1',
  coverage: COVERAGE,
  policies: [arrived()],
  changes: [],
  amendmentToAgreeTo: null,
  officePolicy: null,
  canReceive: true,
  canReturn: true,
  check: null,
  ...over,
});

/** The request's page with one company on the portal; `state` is what the api now answers. */
async function openRequest(
  page: Page,
  codes: string[],
  state: { gate?: Json; issuance: Json },
) {
  await page.route(`${API}/**`, (route) => route.fulfill({ json: [] }));
  await page.route(`${API}/rfqs/rfq-1`, (route) =>
    route.fulfill({ json: RFQ }),
  );
  await page.route(`${API}/rfq-gate/rfqs/rfq-1/routes`, (route) =>
    route.fulfill({
      json: [
        {
          rfqInsurerId: LINE,
          insurerId: 'ins-1',
          route: 'PORTAL',
          gate: { id: 'gate-1', state: 'SENT_TO_BROKER' },
        },
      ],
    }),
  );
  await page.route(`${API}/rfq-gate/rfq-insurers/${LINE}`, (route) =>
    route.fulfill({ json: state.gate ?? gate() }),
  );
  await page.route(`${API}/rfq-gate/rfq-insurers/${LINE}/issuance`, (route) =>
    route.fulfill({ json: state.issuance }),
  );
  await page.route(`${API}/mandates/standing**`, (route) =>
    route.fulfill({ json: { gap: null, lineName: null } }),
  );
  await page.route(`${API}/screening-coverage/**`, (route) =>
    route.fulfill({ json: { customerId: 'cust-1', conditions: [] } }),
  );
  await mockSignedIn(page, codes);
  await page.goto('/rfqs/rfq-1');
  const part = page.getByTestId(`gate-issuance-${LINE}`);
  await expect(part).toBeVisible();
  return part;
}

test.describe('the company’s policy on the request it answers', () => {
  test('is read with the three figures due to the company and their total, in words and not codes', async ({
    page,
  }) => {
    const part = await openRequest(page, RECEIVES, { issuance: issuance() });
    await part.getByTestId('gate-show-policy').click();
    const due = part.getByTestId('due-to-company');
    for (const figure of ['1,000.000', '160.000', '20.000', '1,180.000']) {
      await expect(due).toContainText(figure);
    }
    await expect(part).toContainText('المبنى');
    await expect(part).toContainText('الحريق');
    await expect(part).toContainText('P-2026-88');
    await expect(part.getByTestId('stated-instalments')).toContainText(
      '580.000',
    );
    await expect(part).not.toContainText('BUILDING');
    const results = await new AxeBuilder({ page })
      .include(`[data-testid="gate-issuance-${LINE}"]`)
      .analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });

  test('contract details the company left empty are said to be so, not a heading over nothing', async ({
    page,
  }) => {
    const nothing = Object.fromEntries(
      Object.keys(arrived().content as Json).map((key) => [key, null]),
    );
    const part = await openRequest(page, RECEIVES, {
      issuance: issuance({ policies: [arrived({ content: nothing })] }),
    });
    await part.getByTestId('gate-show-policy').click();
    await expect(part).toContainText('لم تكتب الشركة شيئاً منها.');
  });

  test('taking it asks only for what is missing, sends the reason, and says where the invoice waits', async ({
    page,
  }) => {
    const state = {
      issuance: issuance({
        policies: [arrived({ missingContent: ['NATURE_OF_RISKS'] })],
      }),
    };
    const part = await openRequest(page, RECEIVES, state);
    let sent: unknown = null;
    await page.route(`${API}/rfq-gate/policies/gp-1/receive`, (route) => {
      sent = route.request().postDataJSON();
      state.issuance = issuance({
        state: 'COMPLETED',
        canReceive: false,
        policies: [arrived({ acceptedAt: '2026-12-21T08:00:00.000Z' })],
        officePolicy: {
          id: 'pol-1',
          status: 'ISSUED',
          policyNumber: 'P-2026-88',
          fromCompany: true,
          invoiceId: null,
        },
      });
      return route.fulfill({
        status: 201,
        json: {
          ...state.issuance,
          invoiceWaitsFor: 'COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON',
        },
      });
    });
    await part.getByTestId('gate-receive').click();
    const panel = page.getByTestId('gate-receive-panel');
    await expect(panel.getByTestId('gate-receive-missing')).toContainText(
      'طبيعة',
    );
    // Tried empty first.
    await panel.getByTestId('gate-receive-submit').click();
    const reason = panel.locator('[name="missingContentReason"]');
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toBeNull();
    await reason.fill('وعدت الشركة بإرسال الناقص خلال أسبوع');
    await panel.getByTestId('gate-receive-submit').click();
    await expect(panel).toBeHidden();
    expect(sent).toEqual({
      missingContentReason: 'وعدت الشركة بإرسال الناقص خلال أسبوع',
    });
    await expect(part.getByTestId('gate-issuance-said')).toContainText(
      'لم تصدر فاتورتها بعد',
    );
    await expect(
      part.getByRole('link', { name: 'افتح ملف الوثيقة' }),
    ).toHaveAttribute('href', '/policies/pol-1');
    await expectAbsentWithin(part, (scope) =>
      scope.getByTestId('gate-receive'),
    );
  });

  test('a policy that resembles another is shown after the refusal, and its reason goes with the second press', async ({
    page,
  }) => {
    const state = { issuance: issuance() };
    const part = await openRequest(page, RECEIVES, state);
    const sent: Json[] = [];
    await page.route(`${API}/rfq-gate/policies/gp-1/receive`, (route) => {
      sent.push(route.request().postDataJSON() as Json);
      if (sent.length === 1) {
        state.issuance = issuance({
          check: {
            missing: [],
            exactDuplicate: null,
            similar: [
              {
                id: 'pol-7',
                policyNumber: 'P-2025-31',
                insuranceLine: 'Property All Risks',
                insuranceLineAr: 'الممتلكات',
                insurerName: 'وادي رم',
                inceptionDate: '2027-01-01',
                expiryDate: '2027-12-31',
              },
            ],
          },
        });
        return route.fulfill({
          status: 422,
          json: { statusCode: 422, code: 'POLICY_SIMILAR_NEEDS_REASON' },
        });
      }
      return route.fulfill({
        status: 201,
        json: { ...state.issuance, invoiceWaitsFor: null },
      });
    });
    await part.getByTestId('gate-receive').click();
    const panel = page.getByTestId('gate-receive-panel');
    await panel.getByTestId('gate-receive-submit').click();
    await expect(panel.getByTestId('gate-receive-similar')).toContainText(
      'P-2025-31',
    );
    await panel
      .locator('[name="similarPolicyReason"]')
      .fill('مبنى ثانٍ للعميل نفسه في موقع آخر');
    await panel.getByTestId('gate-receive-submit').click();
    await expect(panel).toBeHidden();
    expect(sent[1]).toMatchObject({
      similarPolicyReason: 'مبنى ثانٍ للعميل نفسه في موقع آخر',
    });
  });

  test('a mistake goes back with its reason, and nothing on the page edits what the company stated', async ({
    page,
  }) => {
    const state = { issuance: issuance() };
    const part = await openRequest(page, RECEIVES, state);
    let sent: unknown = null;
    await page.route(`${API}/rfq-gate/policies/gp-1/return`, (route) => {
      sent = route.request().postDataJSON();
      state.issuance = issuance({
        state: 'ISSUANCE_PENDING',
        canReceive: false,
        canReturn: false,
        policies: [
          arrived({
            returnedAt: '2026-12-21T08:00:00.000Z',
            returnReason: 'تاريخ الانتهاء خطأ',
          }),
        ],
      });
      return route.fulfill({ status: 201, json: { returned: true } });
    });
    await part.getByTestId('gate-show-policy').click();
    await expectAbsentWithin(part, (scope) =>
      scope.locator('input, textarea, select'),
    );
    await part.getByTestId('gate-return').click();
    const panel = page.getByTestId('gate-return-panel');
    await panel.locator('[name="returnReason"]').fill('قصير');
    await panel.getByTestId('gate-return-submit').click();
    await expect(panel.locator('[name="returnReason"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(sent).toBeNull();
    await panel.locator('[name="returnReason"]').fill('تاريخ الانتهاء خطأ');
    await panel.getByTestId('gate-return-submit').click();
    await expect(part.getByTestId('gate-policy-returned')).toContainText(
      'تاريخ الانتهاء خطأ',
    );
    expect(sent).toEqual({ reason: 'تاريخ الانتهاء خطأ' });
  });

  test('one whose file has not arrived shows its number and the attempt that failed, and nothing to press', async ({
    page,
  }) => {
    const part = await openRequest(page, RECEIVES, {
      gate: gate({ state: 'POLICY_ISSUED', stateLabelAr: 'صدرت الوثيقة' }),
      issuance: issuance({
        state: 'POLICY_ISSUED',
        canReceive: false,
        canReturn: false,
        policies: [
          {
            id: 'gp-1',
            versionNumber: 1,
            policyNumber: 'P-2026-88',
            issuedAt: '2026-12-20T08:00:00.000Z',
            arrived: false,
            failedDeliveries: [
              {
                id: 'd-1',
                failureKind: 'FILE_CHANGED',
                attemptedAt: '2026-12-20T08:01:00.000Z',
              },
            ],
          },
        ],
      }),
    });
    await expect(part.getByTestId('gate-policy-on-its-way')).toContainText(
      'P-2026-88',
    );
    await expect(part.getByTestId('gate-failed-deliveries')).toBeVisible();
    await expect(part).not.toContainText('FILE_CHANGED');
    await expectAbsentWithin(part, (scope) => scope.getByRole('button'));
  });

  test('the customer’s agreement to an amended price is recorded by its own code, and the reader without it reads why the company waits', async ({
    page,
  }) => {
    const waiting = issuance({
      state: 'ISSUANCE_PENDING',
      policies: [],
      canReceive: false,
      canReturn: false,
      amendmentToAgreeTo: 'gq-2',
    });
    const part = await openRequest(page, ['rfq.read'], { issuance: waiting });
    const note = part.getByTestId('gate-amendment-to-agree');
    await expect(note).toBeVisible();
    await expectAbsentWithin(note, (scope) => scope.getByRole('button'));

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const again = await openRequest(
      page,
      ['rfq.read', 'client-decision.capture'],
      { issuance: waiting },
    );
    let asked = 0;
    await page.route(`${API}/rfq-gate/quotations/gq-2/customer-agreed`, (r) => {
      asked += 1;
      return r.fulfill({
        status: 201,
        json: { ...waiting, amendmentToAgreeTo: null },
      });
    });
    await again.getByTestId('gate-customer-agreed').click();
    await expect(again.getByTestId('gate-issuance-said')).toBeVisible();
    expect(asked).toBe(1);
  });

  test('a medical paper is listed for everyone and has a button only for the holder of its code', async ({
    page,
  }) => {
    const withReport = issuance({
      policies: [
        arrived({
          documents: [
            paper(),
            paper({
              id: 'doc-2',
              purpose: 'ANSWER',
              label: 'تقرير الفحص',
              isMedical: true,
              fileName: 'report.pdf',
            }),
          ],
        }),
      ],
    });
    const part = await openRequest(page, RECEIVES, { issuance: withReport });
    await part.getByTestId('gate-show-policy').click();
    const row = part.locator('[data-gate-paper="doc-2"]');
    await expect(row).toContainText('تقرير الفحص');
    await expectAbsentWithin(row, (scope) => scope.getByRole('button'));
    await expect(part.getByTestId('gate-paper-open-doc-1')).toBeVisible();

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const holder = await openRequest(
      page,
      [...RECEIVES, 'claim.medical-document.read'],
      { issuance: withReport },
    );
    await holder.getByTestId('gate-show-policy').click();
    await expect(holder.getByTestId('gate-paper-open-doc-2')).toBeVisible();
  });

  test('at 390 nothing leaves the window, with the policy open and a very long name', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const part = await openRequest(page, RECEIVES, {
      issuance: issuance({
        policies: [
          arrived({
            missingContent: ['NATURE_OF_RISKS', 'INSURED_SIGNATURE'],
            failedDeliveries: [
              {
                id: 'd-1',
                failureKind: 'FILE_MISSING',
                attemptedAt: '2026-12-20T08:01:00.000Z',
              },
            ],
          }),
        ],
      }),
    });
    await part.getByTestId('gate-show-policy').click();
    await expect(part).toContainText(LONG);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    const box = await part.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  });
});

test('a paper the company asked for is uploaded and sent under the company’s own name for it, medical when the office says so', async ({
  page,
}) => {
  await mockPapers(page);
  const asking = {
    gate: gate({
      state: 'ISSUANCE_PENDING',
      informationRequests: [
        {
          id: 'q-1',
          items: [
            { kind: 'BOX', label: 'سنة البناء' },
            { kind: 'DOCUMENT', label: 'تقرير الفحص الطبي' },
          ],
          note: null,
          askedByName: null,
          askedAt: '2026-12-18T08:00:00.000Z',
          answeredAt: null,
          answeredByName: null,
          answerBoxes: null,
          answerNote: null,
          documents: [],
        },
      ],
    }),
    issuance: issuance({ state: 'ISSUANCE_PENDING', policies: [] }),
  };
  await openRequest(page, ['rfq.read', 'rfq.insurer.update'], asking);
  await mockPapers(page);
  let sent: unknown = null;
  await page.route(
    `${API}/rfq-gate/information-requests/q-1/answer`,
    (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: asking.gate });
    },
  );
  const form = page.getByTestId('rfq-gate-answer-form-q-1');
  await form.getByLabel('سنة البناء').fill('2011');
  await choosePaper(form, 'gate-answer-paper-q-1', 'report.pdf');
  await expect(form).toContainText('report.pdf');
  await form.getByRole('checkbox').check();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const main = document.querySelector('main')!;
        return Math.max(
          document.documentElement.scrollWidth - window.innerWidth,
          main.scrollWidth - main.clientWidth,
        );
      }),
    )
    .toBeLessThanOrEqual(1);
  await form.getByRole('button', { name: 'إرسال الجواب إلى الشركة' }).click();
  await expect
    .poll(() => sent)
    .toEqual({
      answers: [{ label: 'سنة البناء', value: '2011' }],
      papers: [
        {
          label: 'تقرير الفحص الطبي',
          paperId: STORED_PAPER_ID,
          isMedical: true,
        },
      ],
    });
});

test('the application asks for the period the customer wants, and is not sent without it', async ({
  page,
}) => {
  await openRequest(page, ['rfq.read', 'insurance-application.manage'], {
    gate: gate({ state: 'SELECTED', stateLabelAr: 'اختير العرض' }),
    issuance: issuance({ state: 'SELECTED', policies: [] }),
  });
  let sent: unknown = null;
  await page.route(
    `${API}/rfq-gate/rfq-insurers/${LINE}/application`,
    (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: gate() });
    },
  );
  const form = page.getByTestId(`rfq-gate-application-form-${LINE}`);
  const from = form.locator(`[name="gate-application-from-${LINE}"]`).first();
  await form.locator('button[type="submit"]').click();
  await expect(from).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toBeNull();
  await from.fill('2027-01-01');
  await form
    .locator(`[name="gate-application-to-${LINE}"]`)
    .first()
    .fill('2027-12-31');
  await form.locator('button[type="submit"]').click();
  await expect
    .poll(() => sent)
    .toEqual({ requestedStart: '2027-01-01', requestedEnd: '2027-12-31' });
});

const CHANGE = {
  id: 'ch-1',
  gatePolicyId: 'gp-1',
  officeEndorsementId: 'end-1',
  isCancellation: false,
  direction: 'POSITIVE',
  changeType: 'COVERAGE_INCREASE',
  effectiveFrom: '2027-02-01',
  requestedCoverage: null,
  newBeneficiaries: null,
  reason: null,
  sentAt: '2027-01-20T08:00:00.000Z',
  sentByName: 'سامر العبادي',
  state: 'CONFIRMED',
  endorsementNumber: 'E-14',
  issuedOn: '2027-01-22',
  premium: '100.000',
  taxes: '16.000',
  fees: '2.000',
  total: '118.000',
  refusalReason: null,
  answeredAt: '2027-01-22T08:00:00.000Z',
  answeredByName: null,
  documents: [],
};

const POLICY = {
  id: 'pol-1',
  opportunityId: 'opp-1',
  customerId: 'cust-1',
  customer: { id: 'cust-1', legalName: 'شركة الشمال للتجارة' },
  insurerId: 'ins-1',
  insurer: { id: 'ins-1', name: 'Jordan Insurance', nameAr: 'وادي رم' },
  issuedFromBranch: null,
  gatePolicyId: 'gp-1',
  policyNumber: 'P-2026-88',
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'الممتلكات',
  status: 'ACTIVE',
  inceptionDate: '2027-01-01T00:00:00.000Z',
  expiryDate: '2027-12-31T00:00:00.000Z',
  requestedPremium: '1000.000',
  issuedPremium: '1000.000',
  premiumVariance: '0.000',
  currency: 'JOD',
  schedules: [],
  documents: [],
  discard: null,
  acceptedCoverage: null,
  checking: null,
  delivery: null,
  issuanceComplete: true,
  checkingComplete: true,
  deliveryComplete: false,
  createdAt: '2026-12-21T00:00:00.000Z',
  updatedAt: '2026-12-21T00:00:00.000Z',
};

async function mockPolicy(page: Page, stated: Json | null, over: Json = {}) {
  await page.route(`${API}/**`, (route) => route.fulfill({ json: [] }));
  await page.route(`${API}/policies/pol-1`, (route) =>
    route.fulfill({ json: { ...POLICY, ...over } }),
  );
  await page.route(`${API}/rfq-gate/office-policies/pol-1`, (route) =>
    route.fulfill({ json: stated }),
  );
}

test('the policy’s own page says it came from the company and carries what the company stated, its changes, and the way back', async ({
  page,
}) => {
  await mockPolicy(page, {
    rfqInsurerId: LINE,
    coverage: COVERAGE,
    stated: arrived({ acceptedAt: '2026-12-21T08:00:00.000Z' }),
    canReturn: true,
    changes: [CHANGE],
    dueFromChanges: '118',
  });
  await mockSignedIn(page, ['policy.read', 'policy.check']);
  await page.goto('/policies/pol-1');
  await expect(page.getByTestId('policy-from-company')).toHaveText(
    'واردة من الشركة عبر البوابة',
  );
  await page.getByRole('tab', { name: 'ما كتبته الشركة' }).click();
  const tab = page.getByTestId('policy-stated');
  await expect(tab.getByTestId('due-to-company')).toContainText('1,180.000');
  await expect(tab.locator('[data-gate-change="ch-1"]')).toContainText('E-14');
  await expect(tab.getByTestId('policy-gate-changes')).toContainText('118.000');
  await expect(tab.getByTestId('gate-return')).toBeVisible();
});

test('a policy the office recorded by hand carries no mark and no such tab', async ({
  page,
}) => {
  await mockPolicy(page, null, { gatePolicyId: null });
  await mockSignedIn(page, ['policy.read', 'policy.check']);
  await page.goto('/policies/pol-1');
  const main = page.getByRole('main');
  await expect(page.getByTestId('policy-details')).toBeVisible();
  await expectAbsentWithin(main, (scope) =>
    scope.getByTestId('policy-from-company'),
  );
  await expectAbsentWithin(main, (scope) =>
    scope.getByRole('tab', { name: 'ما كتبته الشركة' }),
  );
});

test('finance reads the company’s three figures and instalments, and types none of them', async ({
  page,
}) => {
  await page.route(`${API}/**`, (route) => route.fulfill({ json: [] }));
  let sent: unknown = null;
  await page.route(`${API}/invoices**`, (route) => {
    if (route.request().method() === 'POST') {
      sent = route.request().postDataJSON();
      return route.fulfill({
        status: 422,
        json: { statusCode: 422, code: 'GATE_POLICY_WAS_RETURNED' },
      });
    }
    return route.fulfill({
      json: { items: [], total: 0, page: 0, pageSize: 50 },
    });
  });
  await page.route(`${API}/invoices/policies-to-invoice`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 'pol-1',
            policyNumber: 'P-2026-88',
            issuedPremium: '1000.000',
            currency: 'JOD',
            insuranceLine: 'Property All Risks',
            insuranceLineAr: 'الممتلكات',
            customerLegalName: 'شركة الشمال للتجارة',
            insurerName: 'Jordan Insurance',
            insurerNameAr: 'وادي رم',
            statedByCompany: {
              taxes: '160.000',
              fees: '20.000',
              instalments: [{ amount: '1180.000', dueDate: '2027-01-15' }],
              splitReason: null,
            },
          },
        ],
        total: 1,
      },
    }),
  );
  await mockSignedIn(page, ['client-accounting.read', 'invoice.create']);
  await page.goto('/invoices');
  await page.getByTestId('invoice-new').click();
  const panel = page.getByTestId('invoice-issue-panel');
  await panel.getByTestId('invoice-issue-policy').click();
  await panel.locator('[data-pick-option="pol-1"]').click();
  const form = panel.getByTestId('invoice-stated-by-company');
  await expect(form).toContainText('1,180.000');
  await expectAbsentWithin(form, (scope) =>
    scope.locator('input, textarea, select'),
  );
  await form.getByTestId('finance-issue-invoice').click();
  await expect(panel.getByRole('alert')).toBeVisible();
  expect(sent).toEqual({
    policyId: 'pol-1',
    taxAmount: '160.000',
    feesAmount: '20.000',
    dueDate: '2027-01-15',
  });
});
