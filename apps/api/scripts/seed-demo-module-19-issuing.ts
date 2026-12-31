import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  bearer,
  combinedDuty,
  createCorporateCustomer,
  enrolMfa,
  ensureCommissionAgreements,
  getAs,
  loginActor,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { attempt } from './demo-seed-steps';
import {
  DEMO_INSURER_COMPANIES,
  linkDemoCompaniesIn,
  demoCompanyActorEmail,
} from './seed-demo-insurer-companies';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * MODULE 19, PART 2 — POLICIES THE DEMO COMPANIES ISSUED THROUGH THE PORTAL, ONE IN EVERY STATE.
 *
 * In its own file, because both engineers edit the demo seed.
 *
 * Through the real routes, on both sides: the office's employees send, choose and receive, and the
 * company's two demo persons price, issue and answer. The reads of the database only ask «is it already
 * there» and which record the office keeps for each company.
 *
 * A second run adds nothing: an office that holds one policy from the portal is left alone.
 */

const DAY_MS = 86_400_000;
const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * DAY_MS)
    .toISOString()
    .slice(0, 10);

const LINE = 'Property All Risks';
const RECEIVE_REASONS = {
  missingContentReason: 'طُلبت البيانات الناقصة من الشركة (بيان تجريبي)',
  screeningWarningReason: 'القوائم غير محدَّثة في بيئة التجربة',
};

/** A company that keeps stock in its own premises: the property line, every time. */
const ANSWERS = {
  ownsOrLeasesPremises: true,
  holdsPhysicalStock: true,
  revenueDependsOnPremises: false,
  operatesSpecialisedMachinery: false,
  employeeCount: 24,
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

type State =
  | 'WAITING_TO_BE_ISSUED'
  | 'BEING_PREPARED'
  | 'ARRIVED'
  | 'RETURNED'
  | 'RECEIVED'
  | 'CHANGE_WAITING'
  | 'ENDING_SOON';

interface Company {
  slug: string;
  insurerId: string;
  /** Prices, and handles the application. */
  underwriter: string;
  /** Approves the price, and issues. */
  approver: string;
}

/** The cover as the office's own policy keeps it. */
interface Terms {
  limits: unknown;
  sumsInsured: unknown;
  namedPerils: string[];
  extensions: string[];
}

interface IssuanceView {
  form: Record<string, unknown>;
  savedAt: string | null;
}

export interface DemoPortalPoliciesReport {
  states: Partial<Record<State, number>>;
}

/** Signed in, with a second factor of their own; released again by `releaseCompanyAccounts`. */
async function companyFor(
  app: INestApplication<App>,
  officeId: string,
  slug: string,
): Promise<Company> {
  const def = DEMO_INSURER_COMPANIES.find((c) => c.slug === slug);
  if (!def) throw new Error(`no demo insurance company «${slug}»`);
  const insurer = await rawPrisma.insurer.findFirst({
    where: { organizationId: officeId, insuranceCompanyId: def.id },
    select: { id: true },
  });
  if (!insurer) throw new Error(`${slug} is not linked in this office`);
  const signIn = async (key: 'underwriter' | 'approver') => {
    const token = await loginActor(app, demoCompanyActorEmail(slug, key));
    await enrolMfa(app, token);
    return token;
  };
  return {
    slug,
    insurerId: insurer.id,
    underwriter: await signIn('underwriter'),
    approver: await signIn('approver'),
  };
}

/** Password only, first pairing at the next sign-in: what the office's demo accounts get as well. */
export async function releaseCompanyAccounts(slugs: readonly string[]): Promise<void> {
  const users = await rawPrisma.user.findMany({
    where: {
      email: {
        in: slugs.flatMap((slug) => [
          demoCompanyActorEmail(slug, 'underwriter'),
          demoCompanyActorEmail(slug, 'approver'),
        ]),
      },
    },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await rawPrisma.mfaCredential.deleteMany({ where: { userId: { in: ids } } });
  await rawPrisma.user.updateMany({
    where: { id: { in: ids } },
    data: { mfaEnabled: false, mustChangePassword: false },
  });
}

async function policyFile(
  app: INestApplication<App>,
  token: string,
  title: string,
): Promise<string> {
  const stored = await request(app.getHttpServer())
    .post('/papers')
    .set(bearer(token))
    .attach(
      'file',
      Buffer.from(
        `%PDF-1.4\n% بيان تجريبي (وهمي)\n% ${title}\n%%EOF\n`,
        'utf8',
      ),
      { filename: 'وثيقة-تجريبية.pdf', contentType: 'application/pdf' },
    );
  if (stored.status !== 201) {
    throw new Error(
      `POST /papers -> ${stored.status}: ${JSON.stringify(stored.body)}`,
    );
  }
  return (stored.body as { id: string }).id;
}

async function putAs<T>(
  app: INestApplication<App>,
  token: string,
  path: string,
  body: object,
): Promise<T> {
  const res = await request(app.getHttpServer())
    .put(path)
    .set(bearer(token))
    .send(body);
  if (res.status !== 200) {
    throw new Error(
      `PUT ${path} -> ${res.status}: ${JSON.stringify(res.body)}`,
    );
  }
  return res.body as T;
}

export async function seedDemoModule19Issuing(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  actors: Actors,
  tally: Tally,
): Promise<DemoPortalPoliciesReport> {
  const report: DemoPortalPoliciesReport = { states: {} };
  if (
    (await rawPrisma.gatePolicy.count({
      where: { officeOrganizationId: orgId },
    })) > 0
  ) {
    return report;
  }
  // The second office's licence is past its date on purpose, so it issues nothing until somebody declares.
  const term = await rawPrisma.brokerLicense.findFirst({
    where: { organizationId: orgId },
    orderBy: { expiresAt: 'desc' },
    select: { expiresAt: true },
  });
  if (term === null || term.expiresAt.getTime() <= Date.now()) {
    console.log(
      `  - ${orgSlug}: no policy through the portal; its licence awaits a declaration`,
    );
    return report;
  }

  await linkDemoCompaniesIn(orgId);
  const slugs = DEMO_INSURER_COMPANIES.filter((c) => c.linkedBySeed).map(
    (c) => c.slug,
  );
  await releaseCompanyAccounts(slugs);
  const companies: Company[] = [];
  for (const slug of slugs) {
    const company = await attempt(tally, 'm19CompanySignIn', () =>
      companyFor(app, orgId, slug),
    );
    if (!company) return report;
    companies.push(company);
  }
  const [one, two] = companies;
  // The invoice of a policy that arrives needs the rate the office agreed with the company.
  await ensureCommissionAgreements(
    orgId,
    companies.map((company) => ({
      id: company.insurerId,
      insurerMasterId: null,
      name: company.slug,
      lines: [
        ...(DEMO_INSURER_COMPANIES.find((c) => c.slug === company.slug)
          ?.lines ?? []),
      ],
    })),
    tally,
  );
  const third = await rawPrisma.insurer.findFirst({
    where: {
      organizationId: orgId,
      isActive: true,
      insuranceCompanyId: null,
      offeredLines: { some: { insuranceLine: { code: 'PROPERTY_ALL_RISKS' } } },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!third) {
    tally.errors.push(
      `[module19] ${orgSlug}: no third company writes property, so no request can go to the portal companies`,
    );
    return report;
  }

  const office = actors.placement.token;
  const post = <T = Record<string, unknown>>(
    token: string,
    path: string,
    body: object = {},
  ) => postAs<T>(app, token, path, body);

  /** From a customer to an application the company accepted. Answers the request at the company. */
  const accepted = async (
    company: Company,
    n: number,
    premium: string,
    period: { requestedStart: string; requestedEnd: string },
  ) => {
    const customer = await createCorporateCustomer(app, actors);
    const profile = await post<{ id: string }>(
      actors.sales.token,
      '/risk-profiles',
      { customerId: customer.id, siteLabel: 'المستودع الرئيسي' },
    );
    const needs = await post<{ id: string }>(
      actors.sales.token,
      '/needs-assessments',
      { riskProfileId: profile.id, questionnaireAnswers: ANSWERS },
    );
    const at = `/needs-assessments/${needs.id}`;
    await post(actors.sales.token, `${at}/submit`);
    await post(actors.manager.token, `${at}/review`, combinedDuty());
    await post(actors.managerApprover.token, `${at}/approve`, combinedDuty());
    const program = await post<{ id: string }>(office, '/insurance-programs', {
      needsAssessmentId: needs.id,
    });
    await post(office, `/insurance-programs/${program.id}/finalize`);
    const opportunity = await post<{ id: string }>(office, '/opportunities', {
      insuranceProgramId: program.id,
    });
    const rfq = await post<{ id: string }>(office, '/rfqs', {
      opportunityId: opportunity.id,
      insuranceLine: LINE,
      insurerIds: [one.insurerId, two.insurerId, third.id],
    });
    await post(office, '/consent-records', {
      customerId: customer.id,
      insurerId: company.insurerId,
      purpose: 'SHARING_WITH_INSURER',
      granted: true,
      channel: 'IN_PERSON',
    });
    const asked = await getAs<{
      insurerSubmissions: { id: string; insurerId: string }[];
    }>(app, office, `/rfqs/${rfq.id}`);
    const line = asked.insurerSubmissions.find(
      (row) => row.insurerId === company.insurerId,
    )!.id;
    await post(office, `/rfq-gate/rfq-insurers/${line}/send`);
    const { id: requestId } = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { rfqInsurerId: line },
      select: { id: true },
    });

    for (const to of ['UNDER_REVIEW', 'UNDERWRITING']) {
      await post(
        company.underwriter,
        `/company-gate/requests/${requestId}/move`,
        {
          to,
        },
      );
    }
    const { coverage } = await getAs<{
      coverage: {
        sumInsuredKinds: { code: string }[];
        namedPerils: { code: string }[];
      };
    }>(app, company.underwriter, `/company-gate/requests/${requestId}`);
    const priced = await post<{ drafts: { id: string; status: string }[] }>(
      company.underwriter,
      `/company-gate/requests/${requestId}/quotation-drafts`,
      {
        quotationNumber: `Q-${orgSlug.slice(-1).toUpperCase()}-${100 + n}`,
        premium,
        taxes: (Number(premium) * 0.16).toFixed(3),
        fees: '20.000',
        sumsInsured: coverage.sumInsuredKinds
          .slice(0, 1)
          .map(({ code }) => ({ code, amount: '400000.000' })),
        limits: { 'لكل حادث': '250000.000' },
        namedPerils: coverage.namedPerils.slice(0, 3).map(({ code }) => code),
        extensions: [],
        deductible: '250.000',
        exclusions: 'الحرب والأخطار النووية',
        conditions: 'صيانة أجهزة إطفاء الحريق مرّة في السنة',
        validUntil: day(30),
      },
    );
    const draft = priced.drafts.find((d) => d.status === 'DRAFT')!;
    await post(
      company.underwriter,
      `/company-gate/quotation-drafts/${draft.id}/submit`,
    );
    await post(
      company.approver,
      `/company-gate/quotation-drafts/${draft.id}/approve`,
    );
    // Reading the request is what brings an approved price into the office's own quotations.
    await getAs(app, office, `/rfq-gate/rfq-insurers/${line}`);
    await post(office, '/comparison-matrices', { rfqId: rfq.id });
    const quotation = await rawPrisma.quotation.findFirstOrThrow({
      where: {
        rfqId: rfq.id,
        insurerId: company.insurerId,
        isCurrentVersion: true,
      },
      select: { id: true },
    });
    const recommended = await post<{ id: string; approvalRequired?: boolean }>(
      office,
      '/recommendations',
      {
        opportunityId: opportunity.id,
        recommendedQuotationId: quotation.id,
        rationale:
          'عرض الشركة يغطي المستودع بالمبلغ المطلوب وبشروط واضحة (بيان تجريبي).',
        rationaleFactors: FACTORS,
      },
    );
    if (recommended.approvalRequired) {
      await post(
        actors.manager.token,
        `/recommendations/${recommended.id}/approve`,
        combinedDuty(),
      );
    }
    await post(office, `/recommendations/${recommended.id}/send`);
    await post(actors.sales.token, '/client-decisions', {
      opportunityId: opportunity.id,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `بوابة-${orgSlug}-${n}`,
    });
    await post(office, `/rfq-gate/rfq-insurers/${line}/application`, period);
    const application = await rawPrisma.gateApplication.findFirstOrThrow({
      where: { gateRequestId: requestId },
      select: { id: true },
    });
    const applied = `/company-gate/applications/${application.id}`;
    await post(company.underwriter, `${applied}/open`);
    await post(company.underwriter, `${applied}/respond`, { kind: 'ACCEPTED' });
    return { requestId, opportunityId: opportunity.id };
  };

  const issue = async (
    company: Company,
    requestId: string,
    n: number,
    options: { onlySaved?: boolean } = {},
  ): Promise<void> => {
    const at = `/company-gate/requests/${requestId}/issuance`;
    const view = await post<IssuanceView>(company.approver, `${at}/start`);
    const saved = await putAs<IssuanceView>(
      app,
      company.approver,
      `${at}/draft`,
      {
        form: {
          ...view.form,
          policyNumber: `POL-${orgSlug.slice(-1).toUpperCase()}-${100 + n}`,
          // A draft left with one figure away from the quotation: the difference the screen stops on.
          ...(options.onlySaved ? { deductible: '500.000' } : {}),
        },
        savedAt: view.savedAt,
        paperId: await policyFile(
          app,
          company.approver,
          `${company.slug} ${String(n)}`,
        ),
      },
    );
    if (options.onlySaved) return;
    await post(company.approver, `${at}/issue`, { savedAt: saved.savedAt });
  };
  const lastPolicy = async (requestId: string): Promise<string> =>
    (
      await rawPrisma.gatePolicy.findFirstOrThrow({
        where: { gateRequestId: requestId },
        orderBy: { versionNumber: 'desc' },
        select: { id: true },
      })
    ).id;

  /** Received by the office, checked by somebody else against the quotation, handed to the customer. */
  const received = async (
    requestId: string,
    opportunityId: string,
  ): Promise<{ gatePolicyId: string; policyId: string; terms: Terms }> => {
    const gatePolicyId = await lastPolicy(requestId);
    await post(
      office,
      `/rfq-gate/policies/${gatePolicyId}/receive`,
      RECEIVE_REASONS,
    );
    const { id: policyId } = await rawPrisma.policy.findFirstOrThrow({
      where: { opportunityId },
      select: { id: true },
    });
    const [current] = (
      await getAs<{
        schedules: Terms[];
      }>(app, actors.policyCheck.token, `/policies/${policyId}`)
    ).schedules;
    const terms: Terms = {
      limits: current.limits,
      sumsInsured: current.sumsInsured,
      namedPerils: current.namedPerils,
      extensions: current.extensions,
    };
    await post(actors.policyCheck.token, `/policies/${policyId}/checking`, {
      requestedCoverage: terms,
      ...combinedDuty(),
    });
    await post(actors.sales.token, `/policies/${policyId}/delivery`, {
      method: 'in_person',
      recipient: 'المدير المالي للعميل',
    });
    await post(
      actors.sales.token,
      `/policies/${policyId}/delivery/acknowledge-receipt`,
    );
    return { gatePolicyId, policyId, terms };
  };

  const YEAR = { requestedStart: day(0), requestedEnd: day(364) };
  const leave: Record<State, (company: Company, n: number) => Promise<void>> = {
    WAITING_TO_BE_ISSUED: async (company, n) => {
      await accepted(company, n, '1850.000', YEAR);
    },
    BEING_PREPARED: async (company, n) => {
      const { requestId } = await accepted(company, n, '2400.000', YEAR);
      await issue(company, requestId, n, { onlySaved: true });
    },
    ARRIVED: async (company, n) => {
      const { requestId } = await accepted(company, n, '1000.000', YEAR);
      await issue(company, requestId, n);
    },
    RETURNED: async (company, n) => {
      const { requestId } = await accepted(company, n, '3100.000', YEAR);
      await issue(company, requestId, n);
      await post(
        office,
        `/rfq-gate/policies/${await lastPolicy(requestId)}/return`,
        {
          reason: 'عنوان المستودع في الوثيقة ليس العنوان المطلوب تأمينه.',
        },
      );
    },
    RECEIVED: async (company, n) => {
      const { requestId, opportunityId } = await accepted(
        company,
        n,
        '1600.000',
        YEAR,
      );
      await issue(company, requestId, n);
      const { gatePolicyId } = await received(requestId, opportunityId);
      await post(
        company.approver,
        `/company-gate/policies/${gatePolicyId}/receipts`,
        {
          amount: '900.000',
          receivedOn: day(0),
          reference: `RC-${100 + n}`,
        },
      );
    },
    CHANGE_WAITING: async (company, n) => {
      const { requestId, opportunityId } = await accepted(
        company,
        n,
        '2750.000',
        YEAR,
      );
      await issue(company, requestId, n);
      const { policyId, terms } = await received(requestId, opportunityId);
      const endorsement = await post<{ id: string }>(
        office,
        `/policies/${policyId}/endorsements`,
        {
          type: 'POSITIVE',
          changeType: 'sum_insured_increase',
          premiumAmount: '275.000',
          effectiveFrom: day(1),
          targetCoverage: {
            ...terms,
            limits: { 'لكل حادث': '350000.000' },
          },
        },
      );
      await post(office, `/rfq-gate/endorsements/${endorsement.id}/send`);
    },
    // Two months of cover: inside the office's renewal window and past the law's own day already.
    ENDING_SOON: async (company, n) => {
      const { requestId, opportunityId } = await accepted(
        company,
        n,
        '1200.000',
        { requestedStart: day(0), requestedEnd: day(60) },
      );
      await issue(company, requestId, n);
      const { gatePolicyId } = await received(requestId, opportunityId);
      await post(
        company.underwriter,
        `/company-gate/policies/${gatePolicyId}/renewal-notices`,
        {
          wishesToRenew: true,
          premium: '1320.000',
          taxes: '211.200',
          fees: '20.000',
          ...(await inForce(gatePolicyId)),
        },
      );
    },
  };
  /** The cover as the company issued it: a renewal notice repeats what does not change. */
  const inForce = async (gatePolicyId: string) => {
    const stated = await rawPrisma.gatePolicy.findUniqueOrThrow({
      where: { id: gatePolicyId },
      select: { sumsInsured: true, limits: true, namedPerils: true },
    });
    const pairs = (value: unknown): unknown[] =>
      Array.isArray(value)
        ? (value as unknown[])
        : Object.entries((value ?? {}) as Record<string, unknown>).map(
            ([code, amount]) => ({ code, amount: String(amount) }),
          );
    return {
      sumsInsured: pairs(stated.sumsInsured),
      limits: pairs(stated.limits),
      namedPerils: stated.namedPerils,
    };
  };

  // The first office shows every state; an office of one person shows the three it acts on.
  const plan: [State, Company][] =
    orgSlug === 'office-a'
      ? [
          ['WAITING_TO_BE_ISSUED', one],
          ['BEING_PREPARED', one],
          ['ARRIVED', one],
          ['RETURNED', one],
          ['RECEIVED', one],
          ['CHANGE_WAITING', one],
          ['ENDING_SOON', one],
          ['ARRIVED', two],
        ]
      : [
          ['ARRIVED', one],
          ['RECEIVED', two],
          ['BEING_PREPARED', two],
        ];
  for (const [i, [state, company]] of plan.entries()) {
    const done = await attempt(tally, `m19Portal:${state}`, async () => {
      await leave[state](company, i + 1);
      return true;
    });
    if (done) report.states[state] = (report.states[state] ?? 0) + 1;
  }
  await releaseCompanyAccounts(slugs);
  return report;
}
