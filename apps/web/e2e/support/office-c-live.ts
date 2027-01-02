import { expect, request as playwrightRequest } from '@playwright/test';
import { day } from './claims-live';
import { aContract } from './module-7-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveNationalNumber,
} from './live';

/**
 * OFFICE C'S ONE PERSON MAKES WHAT AN ACT IS ABOUT TO USE UP (owner decision 247, module 17).
 *
 * The seed leaves one recommendation waiting for its approval and one complaint waiting to be closed.
 * An act that used either had nothing left at its second run, so each makes its own here, through the
 * routes the screens call. ⛔ Nothing is written to the database.
 */
const REASON = 'مكتب تجربة بموظف واحد: الشخص نفسه يؤدّي الخطوتين.';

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

type Call = <R>(
  method: 'get' | 'post' | 'patch',
  path: string,
  data?: unknown,
) => Promise<R>;

async function asTheOnePerson<T>(work: (call: Call) => Promise<T>): Promise<T> {
  const api = await playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken('manager', LIVE_ORG_SLUG_C)}`,
      Connection: 'close',
    },
  });
  try {
    const call: Call = async <R>(
      method: 'get' | 'post' | 'patch',
      path: string,
      data?: unknown,
    ) => {
      const answer = await api[method](
        path,
        method === 'get' ? undefined : { data: data ?? {} },
      );
      const text = await answer.text();
      expect(
        answer.ok(),
        `${method.toUpperCase()} ${path} answered ${answer.status()}: ${text.slice(0, 300)}`,
      ).toBe(true);
      return (text === '' ? null : JSON.parse(text)) as R;
    };
    return await work(call);
  } finally {
    await api.dispose();
  }
}

const stamp = () => String(Date.now()).slice(-9);

/** A complaint that was worked on and resolved, waiting for somebody to close it. */
export function aComplaintToClose(): Promise<string> {
  return asTheOnePerson(async (call) => {
    const me = await call<{ id: string }>('get', '/auth/me');
    const customer = await call<{ id: string }>('post', '/customers', {
      customerType: 'INDIVIDUAL',
      givenName: 'سامر',
      familyName: `العبد الله ${stamp()}`,
      nationalId: liveNationalNumber(),
      dateOfBirth: '1984-09-10',
      nationality: 'JO',
      contactPhone: '+962790000081',
      contactEmail: `oc.${stamp()}@example.test`,
      languagePreference: 'AR',
    });
    const { id } = await call<{ id: string }>('post', '/complaints', {
      customerId: customer.id,
      issue: `تأخّر وصول الوثيقة إلى العميل، الشكوى ${stamp()}.`,
      channel: 'PHONE',
    });
    await call('post', `/complaints/${id}/assign`, {
      responsibleEmployeeUserId: me.id,
    });
    await call('post', `/complaints/${id}/start`);
    await call('post', `/complaints/${id}/resolve`, {
      resolution: 'وصلت الوثيقة إلى العميل وأُبلِغ بذلك.',
    });
    return id;
  });
}

/**
 * A person's own file, complete and screened, waiting for its approval; answers the file's id.
 * ⛔ Never the first one of the queue: the demo leaves one file in eight incomplete on purpose, and
 * the api is right to refuse that one.
 */
export const aPersonsFileToApprove = (): Promise<string> =>
  asTheOnePerson(async (call) => {
    const customer = await call<{ id: string }>('post', '/customers', {
      customerType: 'INDIVIDUAL',
      givenName: 'ليان',
      familyName: `الحديدي ${stamp()}`,
      nationalId: liveNationalNumber(),
      dateOfBirth: '1988-03-14',
      nationality: 'JO',
      contactPhone: '+962790000083',
      contactEmail: `oc.${stamp()}@example.test`,
      languagePreference: 'AR',
    });
    await call('patch', `/customers/${customer.id}/file-details`, {
      placeOfBirth: 'عمّان',
      currentAddress: 'عمّان، خلدا',
      permanentAddress: 'عمّان، خلدا',
      relationshipPurpose: 'تأمين مركبته الخاصة سنوياً',
      country: 'JO',
    });
    const file = await call<{ id: string }>(
      'post',
      `/customers/${customer.id}/kyc`,
      { riskRating: 'LOW' },
    );
    await call('post', `/kyc-records/${file.id}/submit`);
    await call('post', `/kyc-records/${file.id}/run-screening`);
    return file.id;
  });

/** An opportunity whose recommendation is above the customer's own ceiling: somebody must approve it. */
export const aRecommendationToApprove = (): Promise<string> =>
  asTheOnePerson(async (call) => (await recommended(call)).opportunityId);

/** An invoice of a policy of its own, in force, whose commission nobody has settled or overridden. */
export const anInvoiceWithItsCommission = (): Promise<string> =>
  asTheOnePerson(async (call) => {
    const { opportunityId, recommendationId } = await recommended(call, {
      ceiling: null,
    });
    await call('post', `/recommendations/${recommendationId}/send`);
    await call('post', '/client-decisions', {
      opportunityId,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `OC-${stamp()}`,
    });
    const dates = { inceptionDate: day(-30), expiryDate: day(335) };
    const { id: policyId } = await call<{ id: string }>('post', '/policies', {
      opportunityId,
      ...dates,
    });
    await call('post', `/policies/${policyId}/issuance`, aContract());
    const { schedules } = await call<{
      schedules: {
        limits: Record<string, unknown>;
        sumsInsured: Record<string, unknown>;
        namedPerils: string[];
        extensions: string[];
      }[];
    }>('get', `/policies/${policyId}`);
    const { limits, sumsInsured, namedPerils, extensions } = schedules[0];
    await call('post', `/policies/${policyId}/checking`, {
      requestedCoverage: { limits, sumsInsured, namedPerils, extensions },
      combinedDutyReason: REASON,
    });
    const invoice = await call<{ id: string }>('post', '/invoices', {
      policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      dueDate: day(0),
    });
    const [entry] = await call<{ status: string; isManualOverride: boolean }[]>(
      'get',
      `/commission/entries?policyId=${policyId}`,
    );
    expect(entry, 'the commission of the act’s own policy').toMatchObject({
      status: 'outstanding',
      isManualOverride: false,
    });
    return invoice.id;
  });

/** From a new customer to a recommendation. With a ceiling, it waits for an approval. */
async function recommended(
  call: Call,
  { ceiling }: { ceiling: string | null } = { ceiling: '1.000' },
): Promise<{ opportunityId: string; recommendationId: string }> {
  const alone = { combinedDutyReason: REASON };
  const customer = await call<{ id: string }>('post', '/customers', {
    customerType: 'CORPORATE',
    legalName: `شركة التوصية التجريبية ${stamp()}`,
    registrationNumber: `REG-${stamp()}`,
    registeredAddress: 'عمّان، العبدلي',
    natureOfBusiness: 'تجارة عامة',
    nationality: 'JO',
    contactPhone: '+962790000082',
    contactEmail: `oc.${stamp()}@example.test`,
    languagePreference: 'AR',
  });
  const survey = await call<{ id: string }>('post', '/risk-profiles', {
    customerId: customer.id,
    siteLabel: `موقع ${stamp()}`,
  });
  const needs = await call<{ id: string }>('post', '/needs-assessments', {
    riskProfileId: survey.id,
    questionnaireAnswers: ANSWERS,
  });
  await call('post', `/needs-assessments/${needs.id}/submit`);
  await call('post', `/needs-assessments/${needs.id}/review`, alone);
  await call('post', `/needs-assessments/${needs.id}/approve`, alone);
  const program = await call<{ id: string }>('post', '/insurance-programs', {
    needsAssessmentId: needs.id,
  });
  await call('post', `/insurance-programs/${program.id}/finalize`);
  const { id } = await call<{ id: string }>('post', '/opportunities', {
    insuranceProgramId: program.id,
  });
  if (ceiling !== null) {
    await call('patch', `/opportunities/${id}/target-premium-threshold`, {
      targetPremiumThreshold: ceiling,
    });
  }
  // The company that answers is one with a rate for the line, where the office has one.
  const rated = new Set(
    (
      await call<
        { insurerId: string; insuranceLine: string; isOpen: boolean }[]
      >('get', '/commission/agreements')
    )
      .filter((r) => r.isOpen && r.insuranceLine === 'Property All Risks')
      .map((r) => r.insurerId),
  );
  const companies = (
    await call<{ id: string }[]>('get', '/rfqs/selectable-insurers')
  )
    .map((company) => company.id)
    .sort((a, b) =>
      rated.has(a) === rated.has(b)
        ? a.localeCompare(b)
        : rated.has(a)
          ? -1
          : 1,
    )
    .slice(0, 3);
  expect(companies.length, 'companies office C can ask').toBe(3);
  const rfq = await call<{ id: string }>('post', '/rfqs', {
    opportunityId: id,
    insuranceLine: 'Property All Risks',
    insurerIds: companies,
  });
  const asked = await call<{
    insurerSubmissions: { id: string; insurerId: string }[];
  }>('get', `/rfqs/${rfq.id}`);
  await call('post', '/consent-records', {
    customerId: customer.id,
    purpose: 'SHARING_WITH_INSURER',
    insurerId: companies[0],
    granted: true,
    channel: 'IN_PERSON',
  });
  const first = asked.insurerSubmissions.find(
    (row) => row.insurerId === companies[0],
  );
  await call('post', `/rfq-insurers/${first?.id}/mark-sent`);
  const quoted = await call<{ current?: { id: string }; id?: string }>(
    'post',
    '/quotations',
    {
      rfqId: rfq.id,
      insurerId: companies[0],
      premium: '1000.000',
      currency: 'JOD',
      deductible: '50.000',
      commissionRatePercent: '12.00',
      limits: { 'لكل حادث': '50000.000' },
    },
  );
  await call('post', '/comparison-matrices', { rfqId: rfq.id });
  const factor = (code: string) => ({ code, note: 'بيان تجريبي للمشية.' });
  const recommendation = await call<{ id: string }>(
    'post',
    '/recommendations',
    {
      opportunityId: id,
      recommendedQuotationId: quoted.current?.id ?? quoted.id,
      rationale: 'أفضل توازن بين التغطية والسعر لهذا الخطر.',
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
  return { opportunityId: id, recommendationId: recommendation.id };
}
