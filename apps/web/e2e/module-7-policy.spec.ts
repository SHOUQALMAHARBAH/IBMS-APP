import { expect, test, type Page } from '@playwright/test';

import type { PolicyContract } from '../lib/policy/policy-api';
import { expectNone, shellPiecesOutsideWindow } from './support/anchored';
import { paidAtOnce } from './support/instalments';
import {
  fillIssuancePanel,
  NO_CONTRACT,
  PROPERTY_LISTS,
} from './support/issuance';
import { pickEntity } from './support/pick-entity';
import { choosePaper, mockPapers, mockSlowPapers } from './support/paper';
import { mockSignedIn } from './support/signed-in';
import { policyShares } from './support/partner-share-fixtures';

/** MODULE 7 PART 3 — what a policy says today, what it lacks, and the debts from before the system. */
const API = 'http://localhost:4000';

const schedule = (over: Record<string, unknown>) => ({
  id: 'sch-today',
  effectiveFrom: '2026-06-01T00:00:00.000Z',
  effectiveTo: '2027-03-01T00:00:00.000Z',
  limits: { 'لكل حادث': '80000.000' },
  sumsInsured: { المباني: '900000.000' },
  namedPerils: ['الحريق'],
  extensions: [],
  sourceEndorsementId: 'end-1',
  inForceToday: true,
  createdAt: '2026-05-01T00:00:00.000Z',
  ...over,
});

const contract: PolicyContract = {
  content: {
    insurerAddress: 'شارع المدينة المنورة، عمّان',
    subjectMatter: 'مبنى الإدارة',
    natureOfRisks: null,
    concludedOn: '2026-01-01T00:00:00.000Z',
    inceptionTime: '12:00',
    lossReportingPeriod: 7,
    lossReportingUnit: 'WORKING_DAYS',
    insurerSignedOn: null,
    insuredSignedOn: null,
    otherData: null,
  },
  parties: [
    {
      id: 'p1',
      role: 'INSURED',
      fullName: 'شركة ناصر للتجارة',
      address: null,
      sharePercent: null,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      effectiveTo: null,
      sourceEndorsementId: null,
      inForceToday: true,
    },
    {
      id: 'p2',
      role: 'BENEFICIARY',
      fullName: 'هدى المثال',
      address: null,
      sharePercent: null,
      effectiveFrom: '2026-06-01T00:00:00.000Z',
      effectiveTo: null,
      sourceEndorsementId: 'end-1',
      inForceToday: true,
    },
    {
      id: 'p3',
      role: 'BENEFICIARY',
      fullName: 'سعيد السابق',
      address: null,
      sharePercent: null,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      effectiveTo: '2026-06-01T00:00:00.000Z',
      sourceEndorsementId: null,
      inForceToday: false,
    },
  ],
  declarations: [
    {
      kind: 'MISSING_CONTENT',
      missing: ['NATURE_OF_RISKS'],
      others: [],
      reason: 'لم ترسل الشركة نص العقد بعد',
      declaredByName: 'ليان الزعبي',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
    {
      kind: 'SIMILAR_POLICY',
      missing: [],
      others: [{ id: null, policyNumber: null }],
      reason: 'مبنى ثانٍ للعميل نفسه',
      declaredByName: null,
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ],
  coverNote: {
    id: 'cn-1',
    coverNoteNumber: 'CN-88',
    issuedAt: '2025-12-20T00:00:00.000Z',
    expiresAt: '2026-01-20T00:00:00.000Z',
  },
};

async function openPolicy(
  page: Page,
  codes: string[] = [],
  over: Record<string, unknown> = {},
) {
  await mockSignedIn(page, ['policy.read', ...codes]);
  await page.route(`${API}/policies/pol-1`, (route) =>
    route.fulfill({
      json: {
        id: 'pol-1',
        opportunityId: 'opp-1',
        customerId: 'cust-1',
        customer: { id: 'cust-1', legalName: 'شركة ناصر للتجارة' },
        insurerId: 'ins-1',
        insurer: { id: 'ins-1', name: 'Jordan Insurance', nameAr: 'وادي رم' },
        issuedFromBranch: null,
        policyNumber: 'POL-2026-0451',
        insuranceLine: 'Property All Risks',
        insuranceLineAr: 'الممتلكات',
        status: 'ACTIVE',
        inceptionDate: '2026-01-01T00:00:00.000Z',
        expiryDate: '2026-12-31T00:00:00.000Z',
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        premiumVariance: '0.000',
        currency: 'JOD',
        schedules: [
          schedule({
            id: 'sch-later',
            effectiveFrom: '2027-03-01T00:00:00.000Z',
            effectiveTo: null,
            limits: { 'لكل حادث': '95000.000' },
            sourceEndorsementId: 'end-2',
            inForceToday: false,
          }),
          schedule({}),
          schedule({
            id: 'sch-first',
            effectiveFrom: '2026-01-01T00:00:00.000Z',
            effectiveTo: '2026-06-01T00:00:00.000Z',
            limits: { 'لكل حادث': '50000.000' },
            sourceEndorsementId: null,
            inForceToday: false,
          }),
        ],
        contract,
        documents: [],
        discard: null,
        acceptedCoverage: null,
        checking: null,
        delivery: null,
        issuanceComplete: true,
        checkingComplete: false,
        deliveryComplete: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      },
    }),
  );
  await page.goto('/policies/pol-1');
}

test('item 11 — the terms that count today stand first, and an endorsement dated ahead is not among them', async ({
  page,
}) => {
  await openPolicy(page);
  const terms = page.getByTestId('policy-terms');
  await expect(terms.locator('[data-policy-terms="today"]')).toContainText(
    '80,000.000',
  );
  const others = terms.locator('[data-policy-terms="other"]');
  await expect(others).toHaveCount(2);
  await expect(others.first()).toContainText('95,000.000');
  await expect(others.last()).toContainText('50,000.000');
});

test('module 13 part 2 — a shared commission shows the split that stands, and opens the partner’s account in the policy’s own ledger', async ({
  page,
}) => {
  const [stands] = policyShares().splits;
  await page.route(`${API}/partner-shares/policies/pol-1`, (route) =>
    route.fulfill({
      json: policyShares({
        splits: [
          { ...stands, id: 'split-0', ourSharePercent: '55', replaced: true },
          stands,
        ],
      }),
    }),
  );
  await openPolicy(page, ['partner-share.read']);
  const card = page.getByTestId('shared-commission');
  await expect(card.locator('[data-split]')).toHaveCount(1);
  await expect(card.locator('[data-split="split-1"]')).toBeVisible();
  await expect(card.getByRole('link')).toHaveAttribute(
    'href',
    '/partner-shares/pb-1?series=LIFE',
  );
});

const PLACED = {
  policyNumber: null,
  status: 'PLACEMENT_CONFIRMED',
  issuedPremium: null,
  schedules: [],
  contract: NO_CONTRACT,
  issuanceComplete: false,
};

test('a placed policy is issued from its own page, by the code the route asks for', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  await openPolicy(page, ['policy.issue'], PLACED);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('policy-issue-open').click();
  const panel = page.getByTestId('policy-issuance-panel');
  // The coverage row is a list, a figure and a button: together they once pushed the form off a phone.
  const figure = panel.locator('#iss-sumsInsured-value-0');
  await expect(figure).toBeVisible();
  // A sum of seven digits is read whole: one that is cut reads as a smaller one.
  await figure.fill('1250000.000');
  expect(
    await figure.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
  // Both edges read in one moment, because the panel slides in.
  const gaps = await panel.evaluate((el) => {
    const edge = el.getBoundingClientRect();
    const box = el
      .querySelector('[name="policyNumber"]')!
      .getBoundingClientRect();
    return [box.left - edge.left, edge.right - box.right].map(Math.round);
  });
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(16);
});

test('each paper lands in the row it was chosen in, whatever ends first, and issuing waits for it', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  await openPolicy(page, ['policy.issue'], PLACED);
  const arrive = await mockSlowPapers(page);
  const panel = page.getByTestId('policy-issuance-panel');
  const name = (row: number) =>
    panel.getByTestId(`policy-doc-paper-${row}-name`);
  await fillIssuancePanel(page);
  await panel.getByRole('button', { name: 'إضافة مستند' }).click();
  await choosePaper(panel, 'policy-doc-paper-0', 'الوثيقة.pdf');
  await choosePaper(panel, 'policy-doc-paper-1', 'الملحق.pdf');
  // Said while the first is still being uploaded, and kept when it ends.
  const kind = panel.getByLabel('تصنيف المستند 1');
  await kind.selectOption('HIGHLY_CONFIDENTIAL');
  await panel.locator('[data-policy-issue-submit]').click();
  await expect(
    panel.getByText('ما زال الملف يُرفَع. انتظر حتى يكتمل رفعه.').first(),
  ).toBeVisible();

  await arrive('الملحق.pdf');
  await expect(name(1)).toHaveText('الملحق.pdf');
  await arrive('الوثيقة.pdf');
  await expect(name(0)).toHaveText('الوثيقة.pdf');
  await expect(name(1)).toHaveText('الملحق.pdf');
  await expect(kind).toHaveValue('HIGHLY_CONFIDENTIAL');
});

test('at 390 the issuing button is in sight once a paper is in the form, and says it saves with the paper', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  await openPolicy(page, ['policy.issue'], PLACED);
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPapers(page);
  const panel = page.getByTestId('policy-issuance-panel');
  await fillIssuancePanel(page);
  const submit = panel.locator('[data-policy-issue-submit]');
  const first = panel.locator('[name="policyNumber"]');

  // Without a paper the button is where the form ends, and the form is longer than a phone.
  await first.scrollIntoViewIfNeeded();
  await expect(submit).not.toBeInViewport();

  await choosePaper(panel, 'policy-doc-paper-0', 'الوثيقة.pdf');
  await expect(panel.getByTestId('policy-doc-paper-0-name')).toHaveText(
    'الوثيقة.pdf',
  );
  await expect(submit).toHaveText('احفظ مع الورقة');
  await first.scrollIntoViewIfNeeded();
  await expect(first).toBeInViewport();
  await expect(submit).toBeInViewport({ ratio: 1 });
  // Inside the panel, edge to edge: nothing of it is cut on a phone.
  const [button, edge] = await Promise.all([
    submit.boundingBox(),
    panel.boundingBox(),
  ]);
  expect(button!.x).toBeGreaterThanOrEqual(edge!.x);
  expect(button!.x + button!.width).toBeLessThanOrEqual(edge!.x + edge!.width);
});

test('opened from the bell, the issuing panel opens by itself with the paper left behind in its row', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  const left = {
    id: '7a1f0c0d-0000-4000-8000-0000000000ee',
    fileName: 'الوثيقة.pdf',
    boxName: 'docPaper0',
  };
  await mockPapers(page, undefined, [left]);
  await openPolicy(page, ['policy.issue'], PLACED);
  await page.goto(`/policies/pol-1?unsavedPaper=${left.id}`);
  const panel = page.getByTestId('policy-issuance-panel');
  await expect(panel.locator(`[data-paper-offer="${left.id}"]`)).toContainText(
    'الوثيقة.pdf',
  );
  await panel.getByTestId('policy-doc-paper-0-offer-use').click();
  await expect(panel.getByTestId('policy-doc-paper-0-name')).toHaveText(
    'الوثيقة.pdf',
  );
  await expect(panel.locator('[data-policy-issue-submit]')).toHaveText(
    'احفظ مع الورقة',
  );
});

test('a paper that failed holds the issuing until it is chosen again or left out', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  await openPolicy(page, ['policy.issue'], PLACED);
  await mockPapers(page, () => ({
    status: 422,
    json: { code: 'RECORD_PAPER_NOT_PDF_OR_IMAGE', message: 'x' },
  }));
  const panel = page.getByTestId('policy-issuance-panel');
  await fillIssuancePanel(page);
  await choosePaper(panel, 'policy-doc-paper-0');
  const goOn = panel.getByTestId('policy-doc-paper-0-go-on');
  await expect(goOn).toBeVisible();
  await panel.locator('[data-policy-issue-submit]').click();
  const box = panel.getByTestId('policy-doc-paper-0');
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await goOn.click();
  await expect(goOn).toBeHidden();
  expect(
    await box.evaluate((el) => (el as HTMLInputElement).validity.valid),
  ).toBe(true);
});

test('the page offers no issuing to a reader without that code, nor for a policy already issued', async ({
  page,
}) => {
  await openPolicy(page, ['policy.create'], PLACED);
  const details = page.getByTestId('policy-details');
  await expectNone(page.getByTestId('policy-issue-open'), details);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await openPolicy(page, ['policy.issue']);
  await expectNone(page.getByTestId('policy-issue-open'), details);
});

test('an issued policy leads to its endorsements, for whoever may raise one', async ({
  page,
}) => {
  await openPolicy(page, ['endorsement.create', 'opportunity.read']);
  await expect(page.getByTestId('policy-endorsements-link')).toHaveAttribute(
    'href',
    '/opportunities/opp-1?pane=endorsements',
  );
});

test('items 9, 10, 13, 14 — the contract, its persons, what it was issued without and its cover note', async ({
  page,
}) => {
  await openPolicy(page);
  await page.locator('[data-tab="contract"]').click();
  const pane = page.getByTestId('policy-contract');
  await expect(pane).toContainText('شارع المدينة المنورة، عمّان');
  await expect(pane).toContainText('7 أيام عمل');
  await expect(
    pane.locator('[data-policy-person="BENEFICIARY"]').first(),
  ).toContainText('هدى المثال');
  // The earlier beneficiary is one press away and not beside the present one.
  await expect(pane.getByText('سعيد السابق')).toBeHidden();
  await pane.locator('summary').click();
  await expect(pane.getByText('سعيد السابق')).toBeVisible();
  await expect(
    pane.locator('[data-policy-declaration="MISSING_CONTENT"]'),
  ).toContainText('لم ترسل الشركة نص العقد بعد');
  await expect(
    pane.locator('[data-policy-declaration="SIMILAR_POLICY"]'),
  ).toContainText('مبنى ثانٍ للعميل نفسه');
  await expect(page.getByTestId('policy-cover-note')).toContainText('CN-88');
  await expect(pane).not.toContainText('NATURE_OF_RISKS');
});

test('module 8 — a beneficiary’s share is all or none and 100 in all, said under its own box', async ({
  page,
}) => {
  await page.route(`${API}/policies/pol-1/issuance-lists`, (route) =>
    route.fulfill({ json: PROPERTY_LISTS }),
  );
  let sent: { parties?: Record<string, unknown>[] } | null = null;
  await page.route(`${API}/policies/pol-1/issuance/check`, async (route) => {
    sent = route.request().postDataJSON() as typeof sent;
    // Something to answer, so the form stops at its check step and issues nothing.
    await route.fulfill({
      json: { missing: ['NATURE_OF_RISKS'], similar: [], exactDuplicate: null },
    });
  });
  await openPolicy(page, ['policy.issue'], PLACED);
  await fillIssuancePanel(page);
  const panel = page.getByTestId('policy-issuance-panel');
  const add = panel.getByTestId('party-BENEFICIARY-add');
  await add.click();
  await add.click();
  await panel.getByTestId('party-BENEFICIARY-name-0').fill('هدى المثال');
  await panel.getByTestId('party-BENEFICIARY-name-1').fill('سعيد المثال');
  const [first, second] = [0, 1].map((i) =>
    panel.getByTestId(`party-BENEFICIARY-share-${i}`),
  );
  const submit = panel.locator('[data-policy-issue-submit]');

  // One written: the other is asked for, under its own box.
  await first!.fill('60');
  await submit.click();
  await expect(second!).toHaveAttribute('aria-invalid', 'true');
  await expect(panel.getByText('أدخل حصة المستفيد بالمئة.')).toBeVisible();
  expect(sent).toBeNull();

  // Both written and short of the whole: the last box says what they come to.
  await second!.fill('30');
  await submit.click();
  await expect(second!).toHaveAttribute('aria-invalid', 'true');
  await expect(
    panel.getByText('مجموع الحصص 90، ويجب أن يكون 100.'),
  ).toBeVisible();
  expect(sent).toBeNull();

  // Nothing, and more than the whole, are not shares.
  await first!.fill('0');
  await submit.click();
  await expect(first!).toHaveAttribute('aria-invalid', 'true');
  await expect(
    panel.getByText('صيغة حصة المستفيد بالمئة غير صحيحة.'),
  ).toBeVisible();
  expect(sent).toBeNull();

  await first!.fill('60');
  await second!.fill('40');
  await submit.click();
  await expect.poll(() => sent).not.toBeNull();
  expect(sent!.parties).toEqual([
    expect.objectContaining({
      role: 'BENEFICIARY',
      fullName: 'هدى المثال',
      sharePercent: '60',
    }),
    expect.objectContaining({
      role: 'BENEFICIARY',
      fullName: 'سعيد المثال',
      sharePercent: '40',
    }),
  ]);
});

test('module 8 — the share is shown with its beneficiary, and a beneficiary without one reads as before', async ({
  page,
}) => {
  const [insured, now, before] = contract.parties;
  await openPolicy(page, [], {
    contract: {
      ...contract,
      parties: [
        insured,
        { ...now, sharePercent: '60.00' },
        { ...now, id: 'p4', fullName: 'ريم المثال', sharePercent: '40.00' },
        before,
      ],
    },
  });
  await page.locator('[data-tab="contract"]').click();
  const people = page
    .getByTestId('policy-contract')
    .locator('[data-policy-person="BENEFICIARY"]');
  await expect(people.nth(0)).toContainText('هدى المثال');
  const share = people.nth(0).locator('[data-policy-person-share]');
  await expect(share).toContainText('حصته:');
  // Western digits, and the sign after them: drawn left to right inside the Arabic line.
  await expect(share.locator('bdi[dir="ltr"]')).toHaveText('60%');
  await expect(
    people.nth(1).locator('[data-policy-person-share] bdi[dir="ltr"]'),
  ).toHaveText('40%');
  // The one who stood before has no share, and no line about one.
  await page.getByTestId('policy-contract').locator('summary').click();
  await expect(people.nth(2)).toContainText('سعيد السابق');
  await expect(people.nth(2).locator('[data-policy-person-share]')).toHaveCount(
    0,
  );
});

test('item 15 — the old policies are found by what they lack', async ({
  page,
}) => {
  await mockSignedIn(page, ['policy.read']);
  const asked: string[] = [];
  await page.route(`${API}/policies**`, (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      json: { items: [], total: 0, page: 0, pageSize: 50 },
    });
  });
  await page.goto('/policies?customerId=cust-9');
  await expect.poll(() => asked.at(-1)).toContain('customerId=cust-9');
  await page.getByTestId('policies-gap').selectOption('NO_EXPIRY');
  await expect.poll(() => asked.at(-1)).toContain('gap=NO_EXPIRY');
});

const oldDebt = paidAtOnce({
  id: 'inv-old',
  policyId: null,
  customerId: 'cust-1',
  invoiceType: 'opening_balance',
  invoiceNumber: null,
  premiumAmount: '750.000',
  taxAmount: '0.000',
  feesAmount: '0.000',
  commissionAmount: '0.000',
  totalAmount: '750.000',
  currency: 'JOD',
  dueDate: '2025-04-01T00:00:00.000Z',
  status: 'INVOICED',
  createdAt: '2026-12-01T00:00:00.000Z',
  receipts: [],
  receipt: null,
  collectedAmount: '0.000',
  outstandingAmount: '750.000',
  fullyCollected: false,
  remittance: null,
  grossCorrection: null,
  cancellation: null,
  openingBalance: {
    oldReference: '2024-118',
    reason: 'دين قديم من دفاتر المكتب',
    recordedByName: 'ليان الزعبي',
    goesToInsurer: false,
  },
  customerLegalName: 'شركة ناصر للتجارة',
  policyNumber: null,
  insurerId: null,
  insurerName: null,
  insurerNameAr: null,
});

async function openInvoices(page: Page, codes: string[]) {
  await mockSignedIn(page, codes);
  const state = {
    sent: null as Record<string, unknown> | null,
    asked: [] as string[],
  };
  await page.route(`${API}/invoices**`, (route) => {
    state.asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      json: { items: [oldDebt], total: 1, page: 0, pageSize: 50 },
    });
  });
  await page.route(`${API}/invoices/inv-old`, (route) =>
    route.fulfill({ json: oldDebt }),
  );
  await page.route(`${API}/opening-balances`, (route) => {
    state.sent = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: oldDebt });
  });
  return state;
}

test('item 16 — an old debt is entered with its day and its reason, and is named as what it is', async ({
  page,
}) => {
  const state = await openInvoices(page, [
    'client-accounting.read',
    'opening-balance.record',
  ]);
  await page.goto('/invoices');
  await expect(page.locator('[data-invoice-number="inv-old"]')).toContainText(
    'رصيد افتتاحي',
  );
  await page.getByTestId('invoices-opening-only').click();
  await expect.poll(() => state.asked.at(-1)).toContain('openingBalances=true');

  await page.getByTestId('opening-balance-new').click();
  const panel = page.getByTestId('opening-balance-panel');
  await panel.getByTestId('opening-balance-save').click();
  await expect(panel.getByTestId('opening-balance-amount')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(state.sent).toBeNull();

  await pickEntity(
    page,
    'customer',
    { id: 'cust-1', legalName: 'شركة ناصر للتجارة', type: 'CORPORATE' },
    { route: `${API}/customers/search**`, term: 'ناصر' },
  );
  await panel.getByTestId('opening-balance-amount').fill('750.000');
  await panel.getByTestId('opening-balance-due').fill('2025-04-01');
  await panel
    .getByTestId('opening-balance-reason')
    .fill('دين قديم من دفاتر المكتب');
  await panel.getByTestId('opening-balance-save').click();
  await expect
    .poll(() => state.sent)
    .toMatchObject({
      customerId: 'cust-1',
      amount: '750.000',
      dueDate: '2025-04-01',
      reason: 'دين قديم من دفاتر المكتب',
    });
  await expect(panel).toBeHidden();
});

test('item 16 — its page says who entered it and why, and offers no invoice paper', async ({
  page,
}) => {
  await openInvoices(page, ['client-accounting.read']);
  await page.goto('/invoices/inv-old');
  const line = page.getByTestId('invoice-opening-balance');
  await expect(line).toContainText('ليان الزعبي');
  await expect(line).toContainText('دين قديم من دفاتر المكتب');
  await expectNone(page.getByTestId('invoice-download'), line);
});

test('item 16 — the reader without the code is offered no way to enter one', async ({
  page,
}) => {
  await openInvoices(page, ['client-accounting.read']);
  await page.goto('/invoices');
  await expectNone(
    page.getByTestId('opening-balance-new'),
    page.locator('[data-invoice-number="inv-old"]'),
  );
});

test('item 16 — the accounts screen shows the old debts under the new business and adds them to nothing', async ({
  page,
}) => {
  await mockSignedIn(page, ['client-accounting.read']);
  const buckets = {
    current: '0.000',
    d1_30: '0.000',
    d31_60: '0.000',
    d61_90: '0.000',
    d90_plus: '0.000',
  };
  const section = (name: string, amount: string) => ({
    rows: [
      {
        customerId: name,
        customerLegalName: name,
        currency: 'JOD',
        ...buckets,
        outstandingTotal: amount,
        invoiceCount: 1,
        oldestDueDate: '2025-04-01T00:00:00.000Z',
        oldestDaysOverdue: 600,
      },
    ],
    totals: {
      ...buckets,
      outstandingTotal: amount,
      invoiceCount: 1,
      customerCount: 1,
    },
  });
  await page.route(`${API}/client-accounting/**`, (route) =>
    route.fulfill({
      json: {
        asOf: '2026-12-28T00:00:00.000Z',
        currency: 'JOD',
        ...section('شركة العمل الجديد', '1085.000'),
        openingBalances: section('شركة الدين القديم', '750.000'),
      },
    }),
  );
  await page.goto('/client-accounting');
  const old = page.getByTestId('opening-balances');
  await expect(old).toContainText('شركة الدين القديم');
  await expect(old).toContainText('750.000');
  await expect(old).not.toContainText('شركة العمل الجديد');
});

for (const path of ['/policies/pol-1', '/invoices/inv-old']) {
  test(`${path} — nothing leaves a phone's window`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    if (path.startsWith('/policies')) {
      await openPolicy(page);
      await page.locator('[data-tab="contract"]').click();
      await expect(page.getByTestId('policy-contract')).toBeVisible();
    } else {
      await openInvoices(page, ['client-accounting.read']);
      await page.goto(path);
      await expect(page.getByTestId('invoice-opening-balance')).toBeVisible();
    }
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
  });
}
