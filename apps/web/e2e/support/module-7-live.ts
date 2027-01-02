import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { shellPiecesOutsideWindow } from './anchored';
import { A_PDF, apiFor } from './broker-relations-live';
import { day } from './claims-live';
import type { LiveActor } from './live';
import { openDropdown } from './pick';

/**
 * MODULE 7 — what the live acts of issuing and invoicing share. A policy waiting to be issued is made
 * here through the product's own routes, because the demo leaves none; every act the module adds is
 * then done in the browser. ⛔ Nothing intercepts a request.
 */

export async function send<T>(
  actor: LiveActor,
  path: string,
  data: unknown,
  method: 'post' | 'put' | 'patch' = 'post',
): Promise<T> {
  const api = await apiFor(actor);
  try {
    const res = await api[method](path, { data });
    const text = await res.text();
    expect(
      res.ok(),
      `${method.toUpperCase()} ${path} answered ${res.status()}: ${text.slice(0, 400)}`,
    ).toBe(true);
    return (text === '' ? null : JSON.parse(text)) as T;
  } finally {
    await api.dispose();
  }
}

/** A route's own answer to an act that may be refused. */
export async function ask(
  actor: LiveActor,
  path: string,
  data: unknown,
): Promise<{ status: number; code: string | undefined }> {
  const api = await apiFor(actor);
  try {
    const res = await api.post(path, { data });
    const body = (await res.json().catch(() => null)) as {
      code?: string;
    } | null;
    return { status: res.status(), code: body?.code };
  } finally {
    await api.dispose();
  }
}

export async function read<T>(actor: LiveActor, path: string): Promise<T> {
  const api = await apiFor(actor);
  try {
    const res = await api.get(path);
    expect(res.ok(), `GET ${path} answered ${res.status()}`).toBe(true);
    return (await res.json()) as T;
  } finally {
    await api.dispose();
  }
}

export interface LiveCompany {
  id: string;
  legalName: string;
}

export async function aNewCompany(name: string): Promise<LiveCompany> {
  return send<LiveCompany>('sales', '/customers', {
    customerType: 'CORPORATE',
    legalName: name,
    registrationNumber: `REG-${String(Date.now()).slice(-9)}`,
    registeredAddress: 'عمّان، العبدلي',
    natureOfBusiness: 'تجارة عامة',
    nationality: 'JO',
    contactPhone: '+962790000071',
    contactEmail: `m7.${Date.now().toString(36)}@example.test`,
    languagePreference: 'AR',
  });
}

const PROPERTY = 'Property All Risks';

const ANSWERS = {
  ownsOrLeasesPremises: true,
  holdsPhysicalStock: true,
  revenueDependsOnPremises: false,
  operatesSpecialisedMachinery: false,
  employeeCount: 12,
  publicVisitsPremises: false,
  manufacturesOrSuppliesProducts: false,
  providesProfessionalAdvice: false,
  operatesVehicleFleet: false,
  movesGoodsByTransport: false,
  handlesPersonalOrPaymentData: false,
  wantsStaffMedicalCover: false,
  wantsStaffLifeCover: false,
};

/** MODULE 9 — another line, or a company of the act's own, whose figures no other act touches. */
export interface LiveMarket {
  line?: string;
  insurerId?: string;
  answers?: Partial<typeof ANSWERS>;
}

export interface PlacedPolicy {
  policyId: string;
  insurerId: string;
  opportunityId: string;
}

/** What the needs of a site came to: a programme, and an opportunity no company has been asked about yet. */
export async function anOpportunity(
  customer: LiveCompany,
  site: string,
  market: LiveMarket = {},
): Promise<{ id: string }> {
  const profile = await send<{ id: string }>('sales', '/risk-profiles', {
    customerId: customer.id,
    siteLabel: site,
  });
  const needs = await send<{ id: string }>('sales', '/needs-assessments', {
    riskProfileId: profile.id,
    questionnaireAnswers: { ...ANSWERS, ...market.answers },
  });
  await send('sales', `/needs-assessments/${needs.id}/submit`, {});
  await send('manager', `/needs-assessments/${needs.id}/review`, {});
  await send('managerApprover', `/needs-assessments/${needs.id}/approve`, {});
  const program = await send<{ id: string }>(
    'placement',
    '/insurance-programs',
    { needsAssessmentId: needs.id },
  );
  await send('placement', `/insurance-programs/${program.id}/finalize`, {});
  const opportunity = await send<{ id: string }>(
    'placement',
    '/opportunities',
    { insuranceProgramId: program.id },
  );
  return opportunity;
}

/**
 * A property policy the customer agreed to and nobody has issued yet. Two of them for one customer go
 * to the same company, which is what makes one resemble the other.
 */
export async function aPolicyToIssue(
  customer: LiveCompany,
  site: string,
  premium = '1000.000',
  /** MODULE 18 — a policy that ends when the act needs it to; the usual year where not given. */
  dates: { inceptionDate: string; expiryDate: string } = {
    inceptionDate: day(-30),
    expiryDate: day(335),
  },
  market: LiveMarket = {},
): Promise<PlacedPolicy> {
  const opportunity = await anOpportunity(customer, site, market);
  return throughAnOpportunity(customer, opportunity.id, premium, dates, market);
}

/**
 * From an opportunity to a policy the customer agreed to: three companies asked, one of them answers,
 * it is recommended and accepted. MODULE 18 — a renewal opportunity goes the same way as a new one.
 */
export async function throughAnOpportunity(
  customer: LiveCompany,
  opportunityId: string,
  premium: string,
  dates: { inceptionDate: string; expiryDate: string },
  market: LiveMarket = {},
): Promise<PlacedPolicy> {
  const offered = await read<{ id: string }[]>(
    'placement',
    '/rfqs/selectable-insurers',
  );
  // The company that answers is one with a rate for this line: other acts leave companies with none.
  const rated = new Set(
    (
      await read<
        { insurerId: string; insuranceLine: string; isOpen: boolean }[]
      >('finance', '/commission/agreements')
    )
      .filter((r) => r.isOpen && r.insuranceLine === (market.line ?? PROPERTY))
      .map((r) => r.insurerId),
  );
  const ids = offered.map((insurer) => insurer.id).sort();
  const others = [
    ...ids.filter((id) => rated.has(id)),
    ...ids.filter((id) => !rated.has(id)),
  ];
  const three = [
    ...(market.insurerId ? [market.insurerId] : []),
    ...others.filter((id) => id !== market.insurerId),
  ].slice(0, 3);
  expect(three.length, 'companies this office can ask').toBe(3);
  const rfq = await send<{ id: string }>('placement', '/rfqs', {
    opportunityId,
    insuranceLine: market.line ?? PROPERTY,
    insurerIds: three,
  });
  // The customer agrees to the company by name, then the request is marked sent to it.
  const asked = await read<{
    insurerSubmissions: { id: string; insurerId: string }[];
  }>('placement', `/rfqs/${rfq.id}`);
  const first = asked.insurerSubmissions.find(
    (row) => row.insurerId === three[0],
  );
  await send('placement', '/consent-records', {
    customerId: customer.id,
    purpose: 'SHARING_WITH_INSURER',
    insurerId: three[0],
    granted: true,
    channel: 'IN_PERSON',
  });
  await send('placement', `/rfq-insurers/${first?.id}/mark-sent`, {});
  const quotation = await send<{ current?: { id: string }; id?: string }>(
    'placement',
    '/quotations',
    {
      rfqId: rfq.id,
      insurerId: three[0],
      premium,
      currency: 'JOD',
      deductible: '50.000',
      commissionRatePercent: '12.00',
      limits: { 'لكل حادث': '50000.000' },
    },
  );
  const quotationId = quotation.current?.id ?? quotation.id;
  await send('placement', '/comparison-matrices', { rfqId: rfq.id });
  const factor = (code: string) => ({ code, note: 'بيان تجريبي للمشية.' });
  const recommendation = await send<{ id: string }>(
    'placement',
    '/recommendations',
    {
      opportunityId,
      recommendedQuotationId: quotationId,
      rationale: 'أفضل توازن بين التغطية والسعر لهذا الخطر (مشية المديول ٧).',
      rationaleFactors: {
        coverage: factor('MATCHES_SURVEY'),
        price: factor('BEST_VALUE_NOT_LOWEST'),
        financialStrength: factor('RATED_ADEQUATE'),
        claimsService: factor('SETTLES_PROMPTLY'),
        deductible: factor('MATCHES_CAPACITY'),
        policyConditions: factor('NO_ONEROUS_CLAUSE'),
      },
    },
  );
  await send('placement', `/recommendations/${recommendation.id}/send`, {});
  await send('sales', '/client-decisions', {
    opportunityId,
    decision: 'ACCEPT',
    evidenceType: 'e-signature',
    evidenceRef: `M7-${opportunityId.slice(0, 8)}`,
  });
  const policy = await send<{ id: string }>('placement', '/policies', {
    opportunityId,
    ...dates,
  });
  return {
    policyId: policy.id,
    insurerId: three[0],
    opportunityId,
  };
}

/** What every issuing act sends when it is not the thing being shown. */
export const aContract = (over: Record<string, unknown> = {}) => ({
  policyNumber: `POL-M7-${String(Date.now()).slice(-9)}`,
  issuedPremium: '1000.000',
  inceptionDate: day(-30),
  expiryDate: day(335),
  schedule: {
    limits: { 'لكل حادث': '50000.000' },
    sumsInsured: { المباني: '900000.000' },
  },
  documents: [],
  missingContentReason: 'النسخة وصلت من الشركة قبل استكمالها',
  similarPolicyReason: 'موقع ثانٍ للعميل نفسه',
  ...over,
});

export async function addPaper(panel: Locator, testId: string): Promise<void> {
  await panel.getByTestId(testId).setInputFiles(A_PDF);
  // It is stored the moment it is chosen; its name says that it arrived.
  await expect(panel.getByTestId(`${testId}-name`)).toContainText(A_PDF.name, {
    timeout: 20_000,
  });
}

/** The panel's own boxes, as an employee copies them from the company's paper. */
export async function fillIssuance(
  page: Page,
  values: { number: string; premium: string },
): Promise<Locator> {
  const panel = page.getByTestId('policy-issuance-panel');
  await panel.locator('[name="policyNumber"]').fill(values.number);
  await panel.locator('[name="issuedPremium"]').fill(values.premium);
  await panel.locator('#iss-limits-name-0').fill('لكل حادث');
  await panel.locator('#iss-limits-value-0').fill('50000.000');
  const kinds = await openDropdown(panel.getByTestId('iss-sum-kind-0'));
  await kinds.locator('[data-pick-option]').first().click();
  await panel.locator('#iss-sumsInsured-value-0').fill('900000.000');
  return panel;
}

const SCREENS = path.resolve(__dirname, '../../../../docs/screens');

/** Nothing runs off the side at either width; the picture itself only under `MODULE_07_PICTURES=1` (`MODULE_CLOSING_1_PICTURES=1`). */
/** What the open panel, or the page when none is open, draws past its own edge. A table, a strip of
 * tabs and a stage path slide sideways on purpose. */
export async function contentPastTheEdge(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root =
      document.querySelector('[role="dialog"]') ??
      document.querySelector('main');
    if (!root) return ['nothing is drawn'];
    const edge = root.getBoundingClientRect();
    const out: string[] = [];
    root
      .querySelectorAll('input, button, select, textarea, a, p, h1, h2, h3')
      .forEach((el) => {
        if (el.closest('table, [role="tablist"], [data-stepper]')) return;
        const box = el.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) return;
        if (box.left < edge.left + 8 || box.right > edge.right - 8)
          out.push(
            `${el.tagName.toLowerCase()} «${(el.getAttribute('name') ?? el.textContent ?? '').trim().slice(0, 30)}» ${Math.round(box.left)}..${Math.round(box.right)}`,
          );
      });
    return out.slice(0, 5);
  });
}

export async function shoot(
  page: Page,
  name: string,
  /** The module whose folder keeps the picture; its own flag turns the pictures on. */
  module = '07',
): Promise<void> {
  const before = page.viewportSize();
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (
      width === 1440 &&
      !(await page.getByRole('dialog').first().isVisible())
    ) {
      // The page scrolls inside its own frame, so a picture of all of it needs a window as tall.
      const tall = await page.evaluate(() =>
        Math.max(
          ...[
            document.querySelector('main'),
            document.querySelector('main')?.parentElement,
          ].map((el) => el?.scrollHeight ?? 0),
        ),
      );
      await page.setViewportSize({
        width,
        height: Math.min(Math.max(height, tall + 60), 2400),
      });
    }
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `${name} at ${width}`,
      })
      .toEqual([]);
    await expect
      .poll(() => contentPastTheEdge(page), {
        message: `${name} at ${width}: drawn past the edge`,
      })
      .toEqual([]);
    const asked = `MODULE_${module.toUpperCase().replace(/\W/g, '_')}_PICTURES`;
    if (process.env[asked] !== '1') continue;
    await page.waitForTimeout(500);
    const tall = await page.evaluate(() => document.body.scrollHeight);
    // With a panel open the page behind it is no part of the picture.
    const panel = await page.getByRole('dialog').first().isVisible();
    await page.screenshot({
      path: path.join(SCREENS, `module-${module}`, `${name}-${width}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: !panel,
      ...(!panel && tall > 3200
        ? { clip: { x: 0, y: 0, width, height: 3200 } }
        : {}),
    });
  }
  if (before) await page.setViewportSize(before);
}

/** The customer's screening asks for its own reason where the lists were never brought in (235/1). */
export async function throughTheScreeningWarning(
  page: Page,
  panel: Locator,
): Promise<void> {
  const reason = page.getByTestId('screening-warning-reason');
  await expect
    .poll(
      async () => (await reason.isVisible()) || !(await panel.isVisible()),
      { timeout: 40_000 },
    )
    .toBe(true);
  if (await reason.isVisible()) {
    await reason.fill('القوائم غير محدَّثة على جهاز المشية');
    await page.getByTestId('screening-warning-continue').click();
  }
  await expect(panel).toBeHidden({ timeout: 40_000 });
}

/** From the company's paper to a policy in force: checked by another, delivered, and received. */
export async function putInForce(policyId: string): Promise<void> {
  const [terms] = (
    await read<{
      schedules: {
        limits: Record<string, unknown>;
        sumsInsured: Record<string, unknown>;
        namedPerils: string[];
        extensions: string[];
      }[];
    }>('policyCheck', `/policies/${policyId}`)
  ).schedules;
  await send('policyCheck', `/policies/${policyId}/checking`, {
    requestedCoverage: {
      limits: terms.limits,
      sumsInsured: terms.sumsInsured,
      namedPerils: terms.namedPerils,
      extensions: terms.extensions,
    },
  });
  await send('sales', `/policies/${policyId}/delivery`, {
    method: 'email',
    recipient: 'm7.receipt@example.test',
  });
  await send('sales', `/policies/${policyId}/delivery/acknowledge-receipt`, {});
}
