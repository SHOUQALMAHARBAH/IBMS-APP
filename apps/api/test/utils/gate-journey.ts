import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { officeDefaultDurationRows } from '../../src/modules/sla/rfq-quote-response-baseline';
import { rawPrisma } from '../tenant-prisma';
import {
  type Actor,
  bearer,
  chainIn,
  consentFor,
  insurerIn,
  was201,
} from './gate-fixture';
import { jordanDay } from './transfer';

/**
 * MODULE 19, PART 2 — a request for quotes taken through the portal, over the real routes, as far as a
 * test needs it: priced, chosen by the customer, applied for and accepted, issued, received.
 *
 * ⚠️ One PORTAL company per request here. What several companies see of one request is part 1's own spec.
 */

/** The office's own day: after nine in the evening, universal time, it is tomorrow in Jordan already. */
export const inDays = (offset: number): string => jordanDay(offset);

export interface Cast {
  app: INestApplication<App>;
  office: Actor;
  /** Prices, and handles the application. */
  underwriter: Actor;
  /** Approves the price, and issues. */
  issuer: Actor;
  insurerId: string;
  /** Two more insurers of the office's own: art. 15/د asks three to be asked, or a declaration. */
  others: string[];
  tag: string;
}

export interface Journey {
  customerId: string;
  customerName: string;
  opportunityId: string;
  rfqInsurerId: string;
  requestId: string;
}

/** What the company offers in every journey: 1,000 + 160 + 25, the module's own example being gross. */
export const OFFER = {
  premium: '1000.000',
  taxes: '160.000',
  fees: '25.000',
  deductible: '250.000',
  sumsInsured: [{ code: 'VEHICLE', amount: '18000.000' }],
  limits: { 'المسؤولية تجاه الغير': '50000.000' },
  namedPerils: ['FIRE', 'THEFT'],
  extensions: ['ROADSIDE_ASSISTANCE'],
  exclusions: 'الحرب والأخطار النووية',
  conditions: 'يُستحق القسط خلال 30 يوماً',
};

const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};

let seq = 0;

export class GateJourney {
  constructor(readonly cast: Cast) {}

  private http() {
    return request(this.cast.app.getHttpServer());
  }

  post(path: string, as: Actor, body: object = {}) {
    return this.http().post(path).set(bearer(as.accessToken)).send(body);
  }

  put(path: string, as: Actor, body: object = {}) {
    return this.http().put(path).set(bearer(as.accessToken)).send(body);
  }

  patch(path: string, as: Actor, body: object = {}) {
    return this.http().patch(path).set(bearer(as.accessToken)).send(body);
  }

  get(path: string, as: Actor) {
    return this.http().get(path).set(bearer(as.accessToken));
  }

  async upload(
    as: Actor,
    name = 'policy.pdf',
    from: Record<string, string> = {},
  ): Promise<string> {
    const res = await this.http()
      .post('/papers')
      .set(bearer(as.accessToken))
      .field(from)
      .attach('file', Buffer.from(`%PDF-1.4\n% ${name} ${seq++}\n%%EOF\n`), {
        filename: name,
        contentType: 'application/pdf',
      })
      .expect(was201);
    return (res.body as { id: string }).id;
  }

  /** Prepared by the underwriter, approved by the issuer. */
  async price(requestId: string, body: object): Promise<void> {
    const { underwriter, issuer } = this.cast;
    const created = await this.post(
      `/company-gate/requests/${requestId}/quotation-drafts`,
      underwriter,
      body,
    ).expect(was201);
    const open = (
      created.body as { drafts: { id: string; status: string }[] }
    ).drafts.find((d) => d.status === 'DRAFT' || d.status === 'RETURNED')!;
    await this.post(
      `/company-gate/quotation-drafts/${open.id}/submit`,
      underwriter,
    ).expect(was201);
    await this.post(
      `/company-gate/quotation-drafts/${open.id}/approve`,
      issuer,
    ).expect(was201);
  }

  /** Priced and chosen; the application is not sent yet. `beforeTheChoice` runs once the price is out. */
  async chosen(
    overrides: object = {},
    beforeTheChoice?: (requestId: string) => Promise<void>,
  ): Promise<Journey> {
    const { office, insurerId, tag, underwriter } = this.cast;
    const n = ++seq;
    const customerName = `${tag} عميل ${n}`;
    const chain = await chainIn(
      office.organizationId,
      office.userId,
      customerName,
    );
    const rfq = await this.post('/rfqs', office, {
      opportunityId: chain.opportunityId,
      insuranceLine: 'Motor Comprehensive',
      insurerIds: [insurerId, ...this.cast.others],
    }).expect(was201);
    const line = await rawPrisma.rFQInsurer.findFirstOrThrow({
      where: { rfqId: (rfq.body as { id: string }).id, insurerId },
      select: { id: true },
    });
    await consentFor(office.organizationId, chain.customerId, insurerId);
    await this.post(`/rfq-gate/rfq-insurers/${line.id}/send`, office).expect(
      was201,
    );
    const { id: requestId } = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { rfqInsurerId: line.id },
      select: { id: true },
    });
    for (const to of ['UNDER_REVIEW', 'UNDERWRITING']) {
      await this.post(`/company-gate/requests/${requestId}/move`, underwriter, {
        to,
      }).expect(was201);
    }
    await this.price(requestId, {
      ...OFFER,
      quotationNumber: `Q-${tag}-${n}`,
      validUntil: inDays(20),
      ...overrides,
    });
    await this.get(`/rfq-gate/rfq-insurers/${line.id}`, office).expect(200);
    const rfqId = (rfq.body as { id: string }).id;
    // The second offer, from a company that is not on the portal, typed by hand as always.
    const byHand = await rawPrisma.rFQInsurer.findFirstOrThrow({
      where: { rfqId, insurerId: this.cast.others[0] },
      select: { id: true },
    });
    await consentFor(
      office.organizationId,
      chain.customerId,
      this.cast.others[0],
    );
    await this.post(`/rfq-insurers/${byHand.id}/mark-sent`, office).expect(
      was201,
    );
    await this.post('/quotations', office, {
      rfqId,
      insurerId: this.cast.others[0],
      premium: '1300.000',
      commissionRatePercent: '10',
      validUntil: inDays(20),
    }).expect(was201);
    await this.post('/comparison-matrices', office, { rfqId }).expect(was201);
    const quotation = await rawPrisma.quotation.findFirstOrThrow({
      where: {
        rfqId,
        insurerId,
        isCurrentVersion: true,
      },
      select: { id: true },
    });
    const recommended = await this.post('/recommendations', office, {
      opportunityId: chain.opportunityId,
      recommendedQuotationId: quotation.id,
      rationale: 'A long enough written summary to pass the length check.',
      rationaleFactors: FACTORS,
    }).expect(was201);
    await this.post(
      `/recommendations/${(recommended.body as { id: string }).id}/send`,
      office,
    ).expect(was201);
    await beforeTheChoice?.(requestId);
    await this.post('/client-decisions', office, {
      opportunityId: chain.opportunityId,
      decision: 'ACCEPT',
      evidenceType: 'e-signature',
      evidenceRef: `${tag}-${n}`,
    }).expect(was201);
    return {
      customerId: chain.customerId,
      customerName,
      opportunityId: chain.opportunityId,
      rfqInsurerId: line.id,
      requestId,
    };
  }

  /** The application went, was opened, and was accepted. The period is today to a year from now. */
  async accepted(
    period = { requestedStart: inDays(0), requestedEnd: inDays(364) },
    overrides: object = {},
  ): Promise<Journey> {
    const { office, underwriter } = this.cast;
    const journey = await this.chosen(overrides);
    await this.post(
      `/rfq-gate/rfq-insurers/${journey.rfqInsurerId}/application`,
      office,
      period,
    ).expect(was201);
    const application = await rawPrisma.gateApplication.findFirstOrThrow({
      where: { gateRequestId: journey.requestId },
      select: { id: true },
    });
    await this.post(
      `/company-gate/applications/${application.id}/open`,
      underwriter,
    ).expect(was201);
    await this.post(
      `/company-gate/applications/${application.id}/respond`,
      underwriter,
      { kind: 'ACCEPTED' },
    ).expect(was201);
    return journey;
  }

  /** The draft filled and saved with its file. Returns the moment it was saved. */
  async fill(
    journey: Journey,
    form: Record<string, unknown> = {},
    options: { file?: boolean } = {},
  ): Promise<string> {
    const { issuer, tag } = this.cast;
    const path = `/company-gate/requests/${journey.requestId}/issuance`;
    let view = (await this.get(path, issuer).expect(200)).body as {
      state: string;
      form: Record<string, unknown>;
      savedAt: string | null;
    };
    if (view.state === 'SELECTED') {
      view = (await this.post(`${path}/start`, issuer).expect(was201))
        .body as typeof view;
    }
    const saved = await this.put(`${path}/draft`, issuer, {
      form: { ...view.form, policyNumber: `P-${tag}-${++seq}`, ...form },
      savedAt: view.savedAt,
      ...(options.file === false ? {} : { paperId: await this.upload(issuer) }),
    });
    if (saved.status !== 200) {
      throw new Error(
        `the policy was not saved: ${saved.status} ${JSON.stringify(saved.body).slice(0, 600)}`,
      );
    }
    return (saved.body as { savedAt: string }).savedAt;
  }

  issue(journey: Journey, savedAt: string) {
    return this.post(
      `/company-gate/requests/${journey.requestId}/issuance/issue`,
      this.cast.issuer,
      { savedAt },
    );
  }

  /** The policy the company issued last on this request. */
  async lastPolicy(journey: Journey): Promise<{ id: string }> {
    return rawPrisma.gatePolicy.findFirstOrThrow({
      where: { gateRequestId: journey.requestId },
      orderBy: { versionNumber: 'desc' },
      select: { id: true },
    });
  }

  /** Issued by the company; delivered to the office by itself. */
  async issued(form: Record<string, unknown> = {}): Promise<Journey> {
    const journey = await this.accepted();
    await this.issue(journey, await this.fill(journey, form)).expect(was201);
    return journey;
  }

  receive(gatePolicyId: string, body: object = {}) {
    return this.post(
      `/rfq-gate/policies/${gatePolicyId}/receive`,
      this.cast.office,
      {
        missingContentReason: 'الشركة لم تذكر بعض البيانات بعد',
        mandateReason: 'العميل فوّض المكتب شفهياً أمام الموظف',
        ...body,
      },
    );
  }

  /** Received by the office: the office's own policy id. */
  async received(
    form: Record<string, unknown> = {},
  ): Promise<Journey & { gatePolicyId: string; policyId: string }> {
    const journey = await this.issued(form);
    const { id: gatePolicyId } = await this.lastPolicy(journey);
    await this.receive(gatePolicyId).expect(was201);
    const { id: policyId } = await rawPrisma.policy.findFirstOrThrow({
      where: { opportunityId: journey.opportunityId },
      select: { id: true },
    });
    return { ...journey, gatePolicyId, policyId };
  }
}

/** Checked against the quotation, delivered and acknowledged: an active policy, by somebody who did not place it. */
export async function activate(
  go: GateJourney,
  policyId: string,
  checker: Actor,
): Promise<void> {
  const checked = await go.post(`/policies/${policyId}/checking`, checker, {
    requestedCoverage: {
      limits: OFFER.limits,
      sumsInsured: { 'قيمة المركبة': '18000.000' },
      namedPerils: ['حريق', 'سرقة'],
      extensions: ['مساعدة على الطريق'],
    },
  });
  if (checked.status !== 201) {
    throw new Error(`not checked: ${JSON.stringify(checked.body)}`);
  }
  await go
    .post(`/policies/${policyId}/delivery`, checker, {
      method: 'in_person',
      recipient: 'العميل',
    })
    .expect(was201);
  await go
    .post(`/policies/${policyId}/delivery/acknowledge-receipt`, checker)
    .expect(was201);
}

/** The office's own record of a portal company, with the commission rate an invoice needs. */
export async function linkedInsurer(
  officeId: string,
  legalName: string,
  companyId: string,
  options: { commission?: boolean } = {},
): Promise<string> {
  const insurerId = await insurerIn(officeId, legalName, companyId);
  if (options.commission === false) return insurerId;
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'MOTOR_COMPREHENSIVE' },
    select: { id: true, nameEn: true },
  });
  await rawPrisma.commissionAgreement.create({
    data: {
      organizationId: officeId,
      insurerId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent: '12.00',
      effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
    },
  });
  return insurerId;
}

/** What a working office has before its first request: a licence in force for every line, and its durations. */
export async function readyToTrade(
  officeId: string,
  userId: string,
): Promise<void> {
  const lines = await rawPrisma.insuranceLine.findMany({
    select: { id: true },
  });
  // The certificate and its term in one transaction: the database keeps neither without the other.
  await rawPrisma.$transaction(async (tx) => {
    const certificate = await tx.document.create({
      data: {
        organizationId: officeId,
        category: 'BROKER_LICENSE_CERTIFICATE',
        classification: 'INTERNAL',
        fileName: 'certificate.pdf',
        storageRef: `fixture:${officeId}`,
        uploadedByUserId: userId,
      },
      select: { id: true },
    });
    await tx.brokerLicense.create({
      data: {
        organizationId: officeId,
        licenseNumber: `FIXTURE-${officeId}`,
        issuedAt: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date(Date.now() + 700 * 86_400_000),
        certificateDocumentId: certificate.id,
        scopeLines: {
          create: lines.map((line) => ({
            organizationId: officeId,
            insuranceLineId: line.id,
          })),
        },
      },
    });
  });
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: officeId,
        createdByUserId: userId,
        effectiveFrom: new Date('2025-01-01'),
      };
    }),
    skipDuplicates: true,
  });
}

export async function otherInsurers(officeId: string): Promise<string[]> {
  return [
    await insurerIn(officeId, `${officeId} second`, null),
    await insurerIn(officeId, `${officeId} third`, null),
  ];
}
