import path from 'node:path';
import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { A_PDF } from './broker-relations-live';
import { openTab } from './claims-live';
import {
  LIVE_API_URL,
  LIVE_COMPANY_ONE,
  LIVE_COMPANY_TWO,
  LIVE_ORG_SLUG,
  liveAccessToken,
  settleLive,
  type LiveActor,
} from './live';
import { liveBoxesInside, savePicture } from './live-picture';
import { officeDay, throughTheRail } from './module-16-live';

/*
 * MODULE 19, PART 2 — what the live acts of the portal share. ⛔ Nothing here intercepts a request. The
 * routes are called directly only to bring a request to where an act begins; every act of this module is
 * then done on the screen, by the person whose act it is.
 */

export const NAME_ONE = 'شركة التأمين التجريبية الأولى (وهمية)';
export const NAME_TWO = 'شركة التأمين التجريبية الثانية (وهمية)';
export const LINE = 'Property All Risks';

type Office = string;
const tokens = new Map<string, { token: string; at: number }>();

/** An office of one person, registered inside an act: every office step of the journey is theirs. */
let onlyPerson: string | null = null;
export async function asTheOnlyPersonOf<T>(
  accessToken: string,
  act: () => Promise<T>,
): Promise<T> {
  onlyPerson = accessToken;
  try {
    return await act();
  } finally {
    onlyPerson = null;
  }
}

/** Where one person does both halves, each second half says why. */
const alone = (): object =>
  onlyPerson === null
    ? {}
    : { combinedDutyReason: 'مكتب من شخص واحد، وهو من يقوم بالخطوتين' };

/** One token per person, kept for four minutes: each one is a real sign-in with its own code. */
export async function apiOf(
  actor: LiveActor,
  org: Office = LIVE_ORG_SLUG,
): Promise<APIRequestContext> {
  const key = `${org}:${actor}`;
  const held = tokens.get(key);
  let token = held?.token;
  if (onlyPerson !== null && org === LIVE_ORG_SLUG) {
    token = onlyPerson;
  } else if (!held || Date.now() - held.at > 240_000) {
    token = await liveAccessToken(actor, org);
    tokens.set(key, { token, at: Date.now() });
  }
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}`, Connection: 'close' },
  });
}

export interface Answer<T> {
  status: number;
  code?: string;
  body: T;
}

/** What a route answers, whatever it answers. */
export async function answerOf<T = unknown>(
  who: [LiveActor, Office?],
  method: 'get' | 'post' | 'put',
  url: string,
  data?: unknown,
): Promise<Answer<T>> {
  const api = await apiOf(...who);
  try {
    const res = await api[method](url, data === undefined ? {} : { data });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text === '' ? null : JSON.parse(text);
    } catch {
      body = text;
    }
    return {
      status: res.status(),
      code: (body as { code?: string } | null)?.code,
      body: body as T,
    };
  } finally {
    await api.dispose();
  }
}

export async function call<T = unknown>(
  who: [LiveActor, Office?],
  method: 'get' | 'post' | 'put',
  url: string,
  data?: unknown,
): Promise<T> {
  const res = await answerOf<T>(who, method, url, data);
  expect(
    res.status < 300,
    `${method.toUpperCase()} ${url} answered ${String(res.status)}: ${JSON.stringify(res.body).slice(0, 400)}`,
  ).toBe(true);
  return res.body;
}

export interface CompanyCoverage {
  sumInsuredKinds: { code: string; ar: string }[];
  namedPerils: { code: string; ar: string }[];
}

export interface GateJourney {
  customer: { id: string; legalName: string };
  opportunityId: string;
  rfqId: string;
  requestNumber: string;
  /** `RFQInsurer.id`, the office's own row for the company. */
  submissionId: string;
  /** The company's own id for the same request. */
  requestId: string;
  company: string;
  coverage: CompanyCoverage;
}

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
const FACTORS = {
  coverage: { code: 'MATCHES_SURVEY' },
  price: { code: 'BEST_VALUE_NOT_LOWEST' },
  financialStrength: { code: 'RATED_ADEQUATE' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'MATCHES_CAPACITY' },
  policyConditions: { code: 'NO_ONEROUS_CLAUSE' },
};

/** 1,000 + 160 + 20: the three figures of the module's own example, 1,180 together. */
export const PRICE = { premium: '1000.000', taxes: '160.000', fees: '20.000' };

/** A request at one portal company, before that company has done anything with it. */
export async function aRequestAt(
  company: string,
  name: string,
): Promise<GateJourney> {
  const customer = await call<{ id: string; legalName: string }>(
    ['sales'],
    'post',
    '/customers',
    {
      customerType: 'CORPORATE',
      legalName: name,
      registrationNumber: `REG-${String(Date.now()).slice(-9)}`,
      registeredAddress: 'عمّان، العبدلي',
      natureOfBusiness: 'تجارة عامة',
      nationality: 'JO',
      contactPhone: '+962790000191',
      contactEmail: `m19.${Date.now().toString(36)}@example.test`,
      languagePreference: 'AR',
    },
  );
  const profile = await call<{ id: string }>(
    ['sales'],
    'post',
    '/risk-profiles',
    { customerId: customer.id, siteLabel: 'المستودع الرئيسي' },
  );
  const needs = await call<{ id: string }>(
    ['sales'],
    'post',
    '/needs-assessments',
    { riskProfileId: profile.id, questionnaireAnswers: ANSWERS },
  );
  const at = `/needs-assessments/${needs.id}`;
  await call(['sales'], 'post', `${at}/submit`, {});
  await call(['manager'], 'post', `${at}/review`, alone());
  await call(['managerApprover'], 'post', `${at}/approve`, alone());
  const program = await call<{ id: string }>(
    ['placement'],
    'post',
    '/insurance-programs',
    { needsAssessmentId: needs.id },
  );
  await call(
    ['placement'],
    'post',
    `/insurance-programs/${program.id}/finalize`,
    {},
  );
  const opportunity = await call<{ id: string }>(
    ['placement'],
    'post',
    '/opportunities',
    { insuranceProgramId: program.id },
  );
  const insurers = await call<
    { id: string; name: string; nameAr: string | null }[]
  >(['placement'], 'get', '/rfqs/selectable-insurers');
  const wanted = company === LIVE_COMPANY_ONE ? NAME_ONE : NAME_TWO;
  const asked = insurers.find((i) => (i.nameAr ?? i.name).trim() === wanted);
  expect(asked, `${wanted} is not among this office’s companies`).toBeTruthy();
  const others = insurers
    .filter((i) => ![NAME_ONE, NAME_TWO].includes((i.nameAr ?? i.name).trim()))
    .slice(0, 2);
  const rfq = await call<{ id: string }>(['placement'], 'post', '/rfqs', {
    opportunityId: opportunity.id,
    insuranceLine: LINE,
    insurerIds: [asked!.id, ...others.map((i) => i.id)],
  });
  await call(['placement'], 'post', '/consent-records', {
    customerId: customer.id,
    insurerId: asked!.id,
    purpose: 'SHARING_WITH_INSURER',
    granted: true,
    channel: 'IN_PERSON',
  });
  const view = await call<{
    requestNumber: string;
    insurerSubmissions: { id: string; insurerId: string }[];
  }>(['placement'], 'get', `/rfqs/${rfq.id}`);
  const submissionId = view.insurerSubmissions.find(
    (row) => row.insurerId === asked!.id,
  )!.id;
  await call(
    ['placement'],
    'post',
    `/rfq-gate/rfq-insurers/${submissionId}/send`,
    {},
  );
  const rows = await call<{ id: string; requestNumber: string }[]>(
    ['underwriter', company],
    'get',
    '/company-gate/requests',
  );
  const requestId = rows.find(
    (r) => r.requestNumber === view.requestNumber,
  )?.id;
  expect(requestId, 'the request did not reach the company').toBeTruthy();
  const detail = await call<{ coverage: CompanyCoverage }>(
    ['underwriter', company],
    'get',
    `/company-gate/requests/${requestId!}`,
  );
  return {
    customer,
    opportunityId: opportunity.id,
    rfqId: rfq.id,
    requestNumber: view.requestNumber,
    submissionId,
    requestId: requestId!,
    company,
    coverage: detail.coverage,
  };
}

export async function price(
  j: GateJourney,
  over: Record<string, unknown> = {},
): Promise<void> {
  const who: [LiveActor, string] = ['underwriter', j.company];
  for (const to of ['UNDER_REVIEW', 'UNDERWRITING']) {
    await call(who, 'post', `/company-gate/requests/${j.requestId}/move`, {
      to,
    });
  }
  const priced = await call<{ drafts: { id: string; status: string }[] }>(
    who,
    'post',
    `/company-gate/requests/${j.requestId}/quotation-drafts`,
    {
      quotationNumber: `Q-${String(Date.now()).slice(-8)}`,
      ...PRICE,
      sumsInsured: [
        { code: j.coverage.sumInsuredKinds[0].code, amount: '900000.000' },
      ],
      limits: { 'لكل حادث': '50000.000' },
      namedPerils: j.coverage.namedPerils.slice(0, 2).map((p) => p.code),
      extensions: [],
      deductible: '250.000',
      exclusions: 'الحرب والأخطار النووية',
      conditions: 'صيانة أجهزة إطفاء الحريق مرّة في السنة',
      validUntil: officeDay(30),
      ...over,
    },
  );
  const draft = priced.drafts.find((d) => d.status === 'DRAFT')!;
  await call(who, 'post', `/company-gate/quotation-drafts/${draft.id}/submit`);
  await call(
    ['approver', j.company],
    'post',
    `/company-gate/quotation-drafts/${draft.id}/approve`,
  );
}

/** The office compares, recommends, and the customer agrees to the company's price. */
export async function choose(j: GateJourney): Promise<void> {
  await call(['placement'], 'get', `/rfq-gate/rfq-insurers/${j.submissionId}`);
  await call(['placement'], 'post', '/comparison-matrices', { rfqId: j.rfqId });
  const [chain] = await call<{ current: { id: string } }[]>(
    ['placement'],
    'get',
    `/quotations?rfqId=${j.rfqId}`,
  );
  const drafted = await call<{ id: string; approvalRequired?: boolean }>(
    ['placement'],
    'post',
    '/recommendations',
    {
      opportunityId: j.opportunityId,
      recommendedQuotationId: chain.current.id,
      rationale: 'عرض الشركة يغطي المستودع بالمبلغ المطلوب وبشروط واضحة.',
      rationaleFactors: FACTORS,
    },
  );
  if (drafted.approvalRequired) {
    await call(
      ['manager'],
      'post',
      `/recommendations/${drafted.id}/approve`,
      alone(),
    );
  }
  await call(['placement'], 'post', `/recommendations/${drafted.id}/send`, {});
  await call(['sales'], 'post', '/client-decisions', {
    opportunityId: j.opportunityId,
    decision: 'ACCEPT',
    evidenceType: 'e-signature',
    evidenceRef: `M19-${j.opportunityId.slice(0, 8)}`,
  });
}

/** The application for the chosen price, accepted by the company: from here a policy may be issued. */
export async function applyFor(
  j: GateJourney,
  period = { requestedStart: officeDay(0), requestedEnd: officeDay(364) },
): Promise<void> {
  await call(
    ['placement'],
    'post',
    `/rfq-gate/rfq-insurers/${j.submissionId}/application`,
    period,
  );
  const detail = await call<{ applications: { id: string }[] }>(
    ['underwriter', j.company],
    'get',
    `/company-gate/requests/${j.requestId}`,
  );
  const at = `/company-gate/applications/${detail.applications[0].id}`;
  await call(['underwriter', j.company], 'post', `${at}/open`);
  await call(['underwriter', j.company], 'post', `${at}/respond`, {
    kind: 'ACCEPTED',
  });
}

export async function readyToIssue(
  company: string,
  name: string,
  options: {
    price?: Record<string, unknown>;
    period?: { requestedStart: string; requestedEnd: string };
  } = {},
): Promise<GateJourney> {
  const j = await aRequestAt(company, name);
  await price(j, options.price);
  await choose(j);
  await applyFor(j, options.period);
  return j;
}

export interface IssuanceAnswer {
  state: string;
  form: Record<string, unknown> | null;
  savedAt: string | null;
  policies: { id: string; versionNumber: number; policyNumber: string }[];
}

export async function storePaper(
  who: [LiveActor, string?],
  name = A_PDF.name,
): Promise<string> {
  const api = await apiOf(...who);
  try {
    const res = await api.post('/papers', {
      multipart: { file: { ...A_PDF, name } },
    });
    expect(res.status(), 'POST /papers').toBe(201);
    return ((await res.json()) as { id: string }).id;
  } finally {
    await api.dispose();
  }
}

let numbered = 0;
export const aPolicyNumber = () =>
  `P-${String(Date.now()).slice(-7)}-${String((numbered += 1))}`;

/** Started, filled and issued through the company's own routes. For acts that begin after issuing. */
export async function issueByRoute(
  j: GateJourney,
  form: Record<string, unknown> = {},
): Promise<{ id: string; policyNumber: string }> {
  const who: [LiveActor, string] = ['approver', j.company];
  const at = `/company-gate/requests/${j.requestId}/issuance`;
  const started = await call<IssuanceAnswer>(who, 'post', `${at}/start`);
  const saved = await call<IssuanceAnswer>(who, 'put', `${at}/draft`, {
    form: { ...started.form, policyNumber: aPolicyNumber(), ...form },
    savedAt: started.savedAt,
    paperId: await storePaper(who),
  });
  const issued = await call<IssuanceAnswer>(who, 'post', `${at}/issue`, {
    savedAt: saved.savedAt,
  });
  return issued.policies[0];
}

/** The office receives it, and it is checked and handed over, so it is in force. */
export async function receiveByRoute(
  j: GateJourney,
  gatePolicyId: string,
): Promise<{ policyId: string }> {
  await call(
    ['placement'],
    'post',
    `/rfq-gate/policies/${gatePolicyId}/receive`,
    {
      missingContentReason: 'طُلبت البيانات الناقصة من الشركة',
      similarPolicyReason: 'موقع ثانٍ للعميل نفسه',
      splitReason: 'طلب العميل الدفع على دفعات',
      mandateReason: 'العميل طلب المتابعة هاتفياً، والتفويض قيد التوقيع.',
      screeningWarningReason: 'القوائم غير محدَّثة في بيئة المشية',
    },
  );
  const view = await call<{ officePolicy: { id: string } | null }>(
    ['placement'],
    'get',
    `/rfq-gate/rfq-insurers/${j.submissionId}/issuance`,
  );
  return { policyId: view.officePolicy!.id };
}

// ── The screens ────────────────────────────────────────────────────────────────────────────────

/** From the company's own menu to one of its requests, by the number it was sent under. */
export async function openRequestAtCompany(
  page: Page,
  j: GateJourney,
  tab?: string,
): Promise<void> {
  await throughTheRail(page, '/company-gate');
  const list = page.locator('[data-pipeline="company-gate-requests"]');
  await expect(list).toBeVisible({ timeout: 30_000 });
  await page.goto(`/company-gate/${j.requestId}`);
  await settleLive(page);
  await expect(page.getByTestId('company-gate-record')).toBeVisible({
    timeout: 30_000,
  });
  if (tab) await openTab(page, tab);
}

/** One of the tabs beside the list of requests: the issued policies, the changes, the card. */
export async function openCompanyTab(page: Page, key: string): Promise<void> {
  await throughTheRail(page, '/company-gate');
  await openTab(page, key);
}

export async function openIssuedPolicy(
  page: Page,
  policyNumber: string,
): Promise<Locator> {
  await openCompanyTab(page, 'policies');
  const list = page.locator('[data-pipeline="company-policies"]');
  await expect(list).toBeVisible({ timeout: 30_000 });
  await page.locator('[name="search"]').fill(policyNumber);
  await list.getByText(policyNumber).first().click();
  const look = page.getByTestId('company-policy-look');
  await expect(look).toBeVisible();
  return look;
}

/** The request in the office, on the line of the company it was sent to. */
export async function openRequestAtOffice(
  page: Page,
  j: GateJourney,
): Promise<Locator> {
  await page.goto(`/rfqs/${j.rfqId}`);
  await settleLive(page);
  await openTab(page, 'insurers');
  const line = page.getByTestId(`rfq-gate-line-${j.submissionId}`);
  await expect(line).toBeVisible({ timeout: 30_000 });
  return line;
}

/** Closed means saved; a panel that stays open says why. */
export async function submitPanel(
  page: Page,
  panelId: string,
  buttonId: string,
): Promise<void> {
  const panel = page.getByTestId(panelId);
  await panel.getByTestId(buttonId).click();
  try {
    await expect(panel).toBeHidden({ timeout: 30_000 });
  } catch {
    const said = await panel.innerText({ timeout: 2_000 }).catch(() => '');
    throw new Error(`«${panelId}» stayed open: ${said.slice(0, 700)}`);
  }
}

const OUT = path.resolve(
  __dirname,
  '../../../../docs/screens/module-19-issuing',
);

/** Nothing runs past the window at 1440 or at 390; the picture itself under `MODULE_19B_PICTURES=1`. */
export async function picture(page: Page, name: string): Promise<void> {
  await liveBoxesInside(page, name, async (width) => {
    if (process.env.MODULE_19B_PICTURES !== '1') return;
    await savePicture(page, path.join(OUT, `${name}-${String(width)}.jpg`));
  });
}

export { LIVE_COMPANY_ONE, LIVE_COMPANY_TWO, officeDay };
