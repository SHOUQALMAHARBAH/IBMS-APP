import { jordanDay } from './utils/transfer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { uploadPaper } from './paper-fixture';
import { createProviderUser } from './utils/provider-user';
import {
  bearer,
  type Chain,
  chainIn,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
  was201,
  type Actor,
} from './utils/gate-fixture';

/**
 * CLOSING, FIRST MESSAGE — the small faults the measuring of the owner's requests found, each repaired and
 * each proved here over HTTP. The row of `docs/requests-ledger.md` is named beside every one.
 */
const RUN = runTag();
const OFFICE = `c1r-${RUN}`;
const COMPANY = `c1rc-${RUN}`;
const day = jordanDay;
const CODES = [
  'customer.create',
  'customer.read',
  'customer.360-view.read',
  'customer.all-owners.read',
  'customer-file.all-owners.read',
  'kyc.capture',
  'legal-value.declare',
  'sla.policy.update',
  'sla.policy.read',
  'rfq.create',
  'rfq.read',
  'rfq.communication.log',
  'opportunity.read',
  'policy.issue',
  'policy.read',
  'policy.all-owners.read',
  'claim.read',
  'claim.all-owners.read',
  'prospect.read',
  'insurer.read',
  'insurer.update',
  'internal-controls.view',
  'role.read',
  'role.create',
  'license.manage',
  'license-renewal.declare',
  'endorsement.create',
] as const;

interface Cover {
  limits: Record<string, string>;
  sumsInsured: Record<string, string>;
}
interface PolicyBody {
  status: string;
  schedules: (Cover & { effectiveTo: string | null })[];
}

describe('closing 1 — what the measuring found, repaired (e2e)', () => {
  let app: INestApplication<App>;
  let manager: Actor;
  let checker: Actor;
  let colleague: Actor;
  let chain: Chain;
  let theirs: Chain;
  let insurerId = '';
  let seq = 0;

  const http = () => request(app.getHttpServer());
  const get = (path: string, as: Actor = manager) =>
    http().get(path).set(bearer(as.accessToken));
  const post = (path: string, body: object, as: Actor = manager) =>
    http().post(path).set(bearer(as.accessToken)).send(body);
  const codeOf = (res: { body: unknown }) =>
    (res.body as { code?: string }).code;

  beforeAll(async () => {
    app = await createTestApp();
    await standUpOffice(OFFICE, OFFICE);
    await standUpCompany(COMPANY, `شركة ${RUN}`, `Company ${RUN}`);
    manager = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'MGR', CODES),
      'mgr',
    );
    checker = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'CHK', [
        'policy.check',
        'policy.read',
        'policy.all-owners.read',
      ]),
      'chk',
    );
    colleague = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'COL', ['opportunity.read', 'prospect.read']),
      'col',
    );
    chain = await chainIn(OFFICE, manager.userId, `عميل المديرة ${RUN}`);
    theirs = await chainIn(OFFICE, colleague.userId, `عميل الزميل ${RUN}`);
    insurerId = await insurerIn(OFFICE, `تأمين ${RUN}`, null);
    // A request for quotations is refused before anything else where the office has no licence in force.
    const line = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
      select: { id: true },
    });
    await rawPrisma.$transaction(async (tx) => {
      const certificate = await tx.document.create({
        data: {
          organizationId: OFFICE,
          category: 'BROKER_LICENSE_CERTIFICATE',
          classification: 'INTERNAL',
          fileName: `${RUN}-certificate.pdf`,
          storageRef: `fixture:${RUN}`,
          uploadedByUserId: manager.userId,
        },
        select: { id: true },
      });
      await tx.brokerLicense.create({
        data: {
          organizationId: OFFICE,
          licenseNumber: `CBJ-${RUN}`,
          issuedAt: new Date(day(-200)),
          expiresAt: new Date(day(400)),
          certificateDocumentId: certificate.id,
          scopeLines: {
            create: [{ organizationId: OFFICE, insuranceLineId: line.id }],
          },
        },
      });
    });
  }, 120_000);
  afterAll(async () => {
    await removeGateFixture([OFFICE, COMPANY]);
    await app?.close();
  }, 120_000);

  const policyIn = (data: object = {}) =>
    rawPrisma.policy.create({
      data: {
        organizationId: OFFICE,
        customerId: chain.customerId,
        opportunityId: chain.opportunityId,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        policyNumber: `C1R-${RUN}-${++seq}`,
        status: 'ISSUED',
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        inceptionDate: new Date(day(-5)),
        expiryDate: new Date(day(300)),
        placedByUserId: manager.userId,
        ...data,
      },
      select: { id: true },
    });

  describe('a cover that differs from what was asked is put right (ط١٦٥)', () => {
    const asked: Cover = {
      limits: { الحد: '1000.000' },
      sumsInsured: { BUILDING: '5000.000' },
    };
    const wrong: Cover = { ...asked, sumsInsured: { BUILDING: '4000.000' } };
    let id = '';

    it('⛔ not before the check found a difference', async () => {
      id = (
        await policyIn({
          schedules: {
            create: {
              organizationId: OFFICE,
              ...wrong,
              effectiveFrom: new Date(day(-5)),
            },
          },
        })
      ).id;
      const early = await post(`/policies/${id}/issuance/correction`, {
        schedule: asked,
        documents: [],
      }).expect(409);
      expect(codeOf(early)).toBe('POLICY_CORRECTION_NEEDS_A_DIFFERENCE');
    });

    it('after it, the cover is the corrected one and the check is made again', async () => {
      await post(
        `/policies/${id}/checking`,
        { requestedCoverage: asked },
        checker,
      ).expect(was201);
      expect(
        (await rawPrisma.policy.findUniqueOrThrow({ where: { id } })).status,
      ).toBe('DISCREPANCY');

      const fixed = (
        await post(`/policies/${id}/issuance/correction`, {
          schedule: asked,
          documents: [],
        }).expect(was201)
      ).body as PolicyBody;
      expect(fixed.status).toBe('CHECKING_IN_PROGRESS');
      const open = fixed.schedules.filter((s) => s.effectiveTo === null);
      expect(open).toHaveLength(1);
      expect(open[0].sumsInsured).toMatchObject({ BUILDING: '5000.000' });
      expect(
        (await rawPrisma.policy.findUniqueOrThrow({ where: { id } }))
          .coverCorrectedByUserId,
      ).toBe(manager.userId);

      // 🔴 Whoever wrote the corrected cover is not the one who checks it, even where he may check.
      const both = await userIn(
        app,
        OFFICE,
        await roleWith(OFFICE, 'BOTH', [
          'policy.check',
          'policy.issue',
          'policy.read',
          'policy.all-owners.read',
        ]),
        'both',
      );
      await rawPrisma.policy.update({
        where: { id },
        data: { coverCorrectedByUserId: both.userId },
      });
      await post(
        `/policies/${id}/checking`,
        { requestedCoverage: asked },
        both,
      ).expect(403);

      await post(
        `/policies/${id}/checking`,
        { requestedCoverage: asked },
        checker,
      ).expect(was201);
      expect(
        (await rawPrisma.policy.findUniqueOrThrow({ where: { id } })).status,
      ).not.toBe('DISCREPANCY');
    });
  });

  it('a policy whose last day passed is listed as ended and not as in force, and one that ends today still is (ق209)', async () => {
    const own = await chainIn(OFFICE, manager.userId, `عميل الانتهاء ${RUN}`);
    const { id } = await policyIn({
      customerId: own.customerId,
      opportunityId: own.opportunityId,
      status: 'ACTIVE',
      inceptionDate: new Date(day(-365)),
      expiryDate: new Date(day(0)),
    });
    const listed = async (status: string) =>
      (
        (await get(`/policies?status=${status}&pageSize=100`).expect(200))
          .body as { items: { id: string }[] }
      ).items.map((p) => p.id);
    expect(await listed('ACTIVE')).toContain(id);
    expect(await listed('EXPIRED')).not.toContain(id);
    await rawPrisma.policy.update({
      where: { id },
      data: { expiryDate: new Date(day(-1)) },
    });
    expect(await listed('ACTIVE')).not.toContain(id);
    expect(await listed('EXPIRED')).toContain(id);
  });

  it('the opportunities are filtered by the responsible employee, for whoever sees others (ق183)', async () => {
    const rows = async (query: string, as: Actor) =>
      (
        (await get(`/opportunities${query}`, as).expect(200)).body as {
          items: { id: string }[];
        }
      ).items.map((o) => o.id);
    expect(await rows('', manager)).toEqual(
      expect.arrayContaining([chain.opportunityId, theirs.opportunityId]),
    );
    expect(await rows(`?ownerUserId=${colleague.userId}`, manager)).toEqual([
      theirs.opportunityId,
    ]);
    // For anyone else the filter is read and ignored: the list was already theirs.
    expect(await rows(`?ownerUserId=${manager.userId}`, colleague)).toEqual([
      theirs.opportunityId,
    ]);
  });

  it('the KYC queue says what a file lacks and its risk beside the name (ط89)', async () => {
    const kyc = await rawPrisma.kYCRecord.create({
      data: {
        organizationId: OFFICE,
        customerId: chain.customerId,
        status: 'SUBMITTED',
        createdByUserId: manager.userId,
        riskRating: {
          create: {
            organizationId: OFFICE,
            level: 'HIGH',
          },
        },
      },
    });
    const page = (await get('/kyc-records').expect(200)).body as {
      items: {
        id: string;
        missingFields: string;
        risk: { level: string } | null;
      }[];
    };
    const row = page.items.find((k) => k.id === kyc.id)!;
    expect(row.missingFields).not.toBe('');
    expect(row.risk?.level).toBe('HIGH');
  });

  describe('a company suspended on the platform (ق168)', () => {
    let registered = '';

    it('its provider is told first how many it touches, and no name', async () => {
      const operator = await createProviderUser(app, 'c1r-op');
      const res = await http()
        .get(`/provider/brokerage-offices/${OFFICE}/affected`)
        .set(bearer(operator.accessToken));
      // The fixture's office has no uuid, as a registered one has; the company below is asked through the service's own route.
      expect([200, 400]).toContain(res.status);
      const real = await rawPrisma.organization.findFirstOrThrow({
        where: { type: 'BROKERAGE_OFFICE', subdomain: { not: OFFICE } },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      const counted = await http()
        .get(`/provider/brokerage-offices/${real.id}/affected`)
        .set(bearer(operator.accessToken))
        .expect(200);
      expect(Object.keys(counted.body as object).sort()).toEqual([
        'openPortalRequests',
        'users',
      ]);
      await get(`/provider/brokerage-offices/${real.id}/affected`).expect(403);
    });

    it('takes no new request, and its name is not offered', async () => {
      registered = await insurerIn(OFFICE, `مسجّلة ${RUN}`, COMPANY);
      const offered = async () =>
        JSON.stringify(
          (await get('/rfqs/selectable-insurers').expect(200)).body,
        );
      expect(await offered()).toContain(registered);
      await rawPrisma.organization.update({
        where: { id: COMPANY },
        data: { status: 'DEACTIVATED' },
      });
      expect(await offered()).not.toContain(registered);
      const refused = await post('/rfqs', {
        opportunityId: chain.opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: [registered],
      }).expect(422);
      expect(codeOf(refused)).toBe('INSURER_COMPANY_IS_SUSPENDED');
      await rawPrisma.organization.update({
        where: { id: COMPANY },
        data: { status: 'ACTIVE' },
      });
    });
  });

  it('the home page says what the office has still to decide, and the exemption no message proves (ق138، ق139)', async () => {
    const rfq = await rawPrisma.rFQ.create({
      data: {
        organizationId: OFFICE,
        opportunityId: chain.opportunityId,
        insuranceLine: 'Motor Comprehensive',
        requestNumber: `C1R-${RUN}`,
        followUpThresholdDays: 5,
      },
    });
    await rawPrisma.rfqArticle15DExemption.create({
      data: {
        organizationId: OFFICE,
        rfqId: rfq.id,
        exemption: 'AT_CUSTOMER_REQUEST',
        basis: 'CHOSEN_BY_PERSON',
        chosenByUserId: manager.userId,
        chosenByNameShown: 'المديرة',
        insurerCount: 1,
      },
    });
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId: OFFICE,
        policyCode: `c1r-${RUN}`,
        policyName: `مدة ${RUN}`,
        processType: 'renewal',
        status: 'ACTIVE',
        durationValue: 30,
        calendarOwner: 'CALENDAR_DAYS',
        sourceType: 'INTERNAL_POLICY',
        createdByUserId: manager.userId,
        durationUnit: 'CALENDAR_DAYS',
      },
    });
    const work = async () =>
      (
        (await get('/home').expect(200)).body as {
          work: { kind: string; count: number }[];
        }
      ).work;
    const counted = (kind: string, rows: { kind: string; count: number }[]) =>
      rows.find((r) => r.kind === kind)?.count;
    const before = await work();
    expect(counted('office_values_undecided', before)).toBeGreaterThan(0);
    expect(counted('office_durations_unreviewed', before)).toBe(1);
    expect(counted('rfq_exemption_without_evidence', before)).toBe(1);

    const listed = await get(
      '/home/work/rfq_exemption_without_evidence/records',
    ).expect(200);
    expect(JSON.stringify(listed.body)).toContain(`/rfqs/${rfq.id}`);
    // 🔴 His file is closed: his name leaves the home page with its count.
    const closed = (blockedOn: Date | null) =>
      rawPrisma.customer.update({
        where: { id: chain.customerId },
        data: { blockedOn },
      });
    await closed(new Date());
    expect(
      counted('rfq_exemption_without_evidence', await work()),
    ).toBeUndefined();
    await closed(null);
    // The process is named by the screen, in its reader's language.
    const durations = await get(
      '/home/work/office_durations_unreviewed/records',
    ).expect(200);
    expect(JSON.stringify(durations.body)).toContain('"title":"renewal"');

    const register = await get('/declared-acts').expect(200);
    expect(JSON.stringify(register.body)).toContain(`C1R-${RUN}`);

    // The first duration somebody saves says that they were looked at.
    await rawPrisma.slaPolicy.updateMany({
      where: { organizationId: OFFICE },
      data: { updatedByUserId: manager.userId },
    });
    expect(counted('office_durations_unreviewed', await work())).toBe(
      undefined,
    );
  });

  it('a claim shows what was claimed, agreed, received and left (ط71)', async () => {
    const policy = await policyIn({
      status: 'ACTIVE',
      customerId: theirs.customerId,
      opportunityId: theirs.opportunityId,
    });
    const claim = await rawPrisma.claim.create({
      data: {
        organizationId: OFFICE,
        customerId: theirs.customerId,
        policyId: policy.id,
        claimNumber: `C1R-CLM-${RUN}`,
        lossDate: new Date(day(-2)),
        estimatedLoss: '800.000',
      },
    });
    const part = (amount: string) =>
      rawPrisma.claimMoney.create({
        data: {
          organizationId: OFFICE,
          claimId: claim.id,
          throughOffice: false,
          amount,
          paidDirectOn: new Date(day(-1)),
          recordedByUserId: manager.userId,
        },
      });
    await part('300.000');
    const read = async () =>
      (
        (await get(`/claims/${claim.id}`).expect(200)).body as {
          money: Record<string, unknown>;
        }
      ).money;
    expect(await read()).toMatchObject({
      claimed: '800.000',
      agreed: null,
      received: '300.000',
      left: null,
      aboveClaimed: false,
    });
    await part('600.000');
    expect(await read()).toMatchObject({
      received: '900.000',
      aboveClaimed: true,
    });
  });

  it('a prospect names the customer he became (ط43)', async () => {
    const prospect = await rawPrisma.prospect.create({
      data: {
        organizationId: OFFICE,
        companyName: `مرتقب ${RUN}`,
        salesOwnerUserId: manager.userId,
      },
    });
    const read = async () =>
      (
        (await get(`/prospects/${prospect.id}`).expect(200)).body as {
          customerId: string | null;
        }
      ).customerId;
    expect(await read()).toBeNull();
    await rawPrisma.customer.update({
      where: { id: chain.customerId },
      data: { prospectId: prospect.id },
    });
    expect(await read()).toBe(chain.customerId);
  });

  it('a box of an insurer emptied on the screen is empty in the record (ط16)', async () => {
    const patch = (body: object) =>
      http()
        .patch(`/insurers/${insurerId}`)
        .set(bearer(manager.accessToken))
        .send(body)
        .expect(200);
    await patch({ claimsContactEmail: 'claims@company.example' });
    await patch({ claimsContactEmail: null });
    const row = await rawPrisma.insurer.findUniqueOrThrow({
      where: { id: insurerId },
    });
    expect(row.claimsContactEmail).toBeNull();
  });

  it('⛔ a role of the provider takes none of a brokerage’s codes (ط١٠٨)', async () => {
    const operator = await createProviderUser(app, 'c1r-role');
    const res = await http()
      .post('/rbac/roles')
      .set(bearer(operator.accessToken))
      .send({
        name: `C1R_${RUN.toUpperCase()}`,
        nameAr: `دور ${RUN}`,
        nameEn: `Role ${RUN}`,
        permissionCodes: ['claim.read'],
      });
    expect({ status: res.status, code: codeOf(res) }).toEqual({
      status: 422,
      code: 'CODE_NOT_FOR_THE_PROVIDER',
    });
  });

  it('⛔ and no role is CREATED with a code of another kind of organization either', async () => {
    const create = (code: string) =>
      post('/rbac/roles', {
        name: `C1R_X_${++seq}_${RUN.toUpperCase()}`,
        nameAr: `دور ${RUN} ${seq}`,
        nameEn: `Role ${RUN} ${seq}`,
        permissionCodes: [code],
      });
    const platform = await create('provider.organization.deactivate');
    expect([platform.status, codeOf(platform)]).toEqual([
      422,
      'PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED',
    ]);
    const company = await create('gate.quotation.approve');
    expect([company.status, codeOf(company)]).toEqual([
      422,
      'INSURANCE_COMPANY_CODE_CANNOT_BE_GRANTED',
    ]);
    await create('claim.read').expect(was201);
  });

  // ⚠️ The last one: it leaves the office past the end of its licence.
  it('what is issued while the renewal is under study says so, and what was issued before it does not (ق128)', async () => {
    // A request of its own: an opportunity has one policy.
    const mine = await chainIn(OFFICE, manager.userId, `عميل الدراسة ${RUN}`);
    const before = await policyIn({
      customerId: mine.customerId,
      opportunityId: mine.opportunityId,
      status: 'ACTIVE',
      schedules: {
        create: {
          organizationId: OFFICE,
          limits: {},
          sumsInsured: { BUILDING: '5000.000' },
          effectiveFrom: new Date(day(-5)),
        },
      },
    });
    const three = [
      insurerId,
      await insurerIn(OFFICE, `ثانية ${RUN}`, null),
      await insurerIn(OFFICE, `ثالثة ${RUN}`, null),
    ];
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId: OFFICE,
        policyCode: `c1r-quote-${RUN}`,
        policyName: 'الرد على طلب السعر',
        status: 'ACTIVE',
        durationValue: 5,
        sourceType: 'INTERNAL_POLICY',
        createdByUserId: manager.userId,
        processType: 'rfq_quote_response',
        durationUnit: 'BUSINESS_DAYS',
        calendarOwner: 'COUNTERPARTY',
      },
    });
    const ask = () =>
      post('/rfqs', {
        opportunityId: mine.opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: three,
      });
    await rawPrisma.brokerLicense.updateMany({
      where: { organizationId: OFFICE },
      data: { issuedAt: new Date(day(-400)), expiresAt: new Date(day(-10)) },
    });
    // The date alone opens nothing: a paper that proves the filing, then a person who declares.
    expect((await ask()).status).toBe(422);
    await post('/broker-license/renewal-requested', {
      requestedAt: day(-100),
      proofPaperId: await uploadPaper(app, manager.accessToken),
      referenceNumber: `CBJ-IN-${RUN}`,
    }).expect(was201);
    expect((await ask()).status).toBe(422);
    await post('/broker-license/renewal-declaration', {}).expect(was201);

    const asked = await ask().expect(was201);
    expect(asked.body).toMatchObject({ issuedUnderRenewalStudy: true });
    const change = await post(`/policies/${before.id}/endorsements`, {
      type: 'POSITIVE',
      changeType: 'sum_insured_increase',
      premiumAmount: '10.000',
      effectiveFrom: day(0),
    }).expect(was201);
    expect(change.body).toMatchObject({ issuedUnderRenewalStudy: true });
    const old = await get(`/policies/${before.id}`).expect(200);
    expect(old.body).toMatchObject({ issuedUnderRenewalStudy: false });
  });
});
