import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { ImportListsService } from '../src/modules/customer/import/import-lists.service';
import type { BroughtInPoliciesView } from '../src/modules/customer/import/import-policies.service';
import type { ImportBatchReport } from '../src/modules/customer/import/import-report.service';
import type { ImportReason } from '../src/modules/customer/import/import-row.config';
import type { ImportLists } from '../src/modules/customer/import/import-template.config';
import {
  buildImportWorkbook,
  type RowForFile,
} from '../src/modules/customer/import/import-workbook.writer';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { rawPrisma } from './tenant-prisma';
import {
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
  was201,
  type Actor,
} from './utils/gate-fixture';
import { nationalNumber } from './utils/national-number';
import { createTestApp } from './utils/test-app';
import { jordanDay as day } from './utils/transfer';

/**
 * CLOSING, SECOND MESSAGE, ITEM 19 (owner decision 213/2) — the sheet of policies in force creates policies:
 * its errors by row, a preview, a second person, and ⛔ no invoice and no commission for what the office collected
 * before the system.
 */
const RUN = runTag();
const OFFICE = `c2b-${RUN}`;
const IMPORTER = [
  'customer.bulk-import',
  'customer-import.correct',
  'customer.create',
  'customer.360-view.read',
  'customer.all-owners.read',
  'policy.read',
  'policy.all-owners.read',
  'policy.issue',
  'endorsement.create',
  'endorsement.read',
  'invoice.create',
  'client-accounting.read',
];

describe('closing 2 — the policies in force of the import file (e2e)', () => {
  let app: INestApplication<App>;
  let importer: Actor;
  let checker: Actor;
  let stranger: Actor;
  let lists: ImportLists;
  const customer = `شركة الأصيل ${RUN}`;
  const person = nationalNumber();
  const insurer = `تأمين الأصيل ${RUN}`;

  const http = () => request(app.getHttpServer());
  const get = (path: string, as: Actor = importer) =>
    http().get(path).set(bearer(as.accessToken));
  const post = (path: string, body: object = {}, as: Actor = importer) =>
    http().post(path).set(bearer(as.accessToken)).send(body);
  const codeOf = (res: { body: unknown }) =>
    (res.body as { code?: string }).code;

  const upload = async (rows: RowForFile[]): Promise<string> => {
    const res = await http()
      .post('/imports/customers')
      .set(bearer(importer.accessToken))
      .attach('file', buildImportWorkbook(lists, rows), 'وثائق.xlsx')
      .expect(201);
    const { id } = res.body as { id: string };
    for (let i = 0; i < 200; i++) {
      const report = (await get(`/imports/customers/batches/${id}`).expect(200))
        .body as ImportBatchReport;
      if (report.state !== 'RUNNING') return id;
      await new Promise((done) => setTimeout(done, 200));
    }
    throw new Error(`import ${id} is still running`);
  };
  const policy = (
    number: string,
    more: Record<string, string> = {},
  ): RowForFile => ({
    sheet: 'POLICIES',
    values: {
      policyNumber: `${RUN}-${number}`,
      customer,
      insurer,
      line: lists.lines[0].ar,
      startDate: day(-100),
      endDate: day(265),
      premium: '420.500',
      ...more,
    },
  });
  const seen = async (id: string, as: Actor = importer) =>
    (
      await get(
        `/imports/customers/batches/${id}/policies?pageSize=100`,
        as,
      ).expect(200)
    ).body as BroughtInPoliciesView;
  const ask = (id: string, as: Actor = importer) =>
    post(`/imports/customers/batches/${id}/policies/request`, {}, as);
  const answer = (requestId: string, body: object, as: Actor = checker) =>
    post(`/imports/customers/policy-requests/${requestId}/answer`, body, as);
  const policies = (number?: string) =>
    rawPrisma.policy.findMany({
      where: {
        organizationId: OFFICE,
        ...(number ? { policyNumber: `${RUN}-${number}` } : {}),
      },
      include: { schedules: true },
    });

  beforeAll(async () => {
    app = await createTestApp();
    await standUpOffice(OFFICE, OFFICE);
    importer = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'IMP', IMPORTER),
      'imp',
    );
    checker = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'CHK', ['policy.check', 'policy.read']),
      'chk',
    );
    stranger = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'NONE', ['policy.read']),
      'none',
    );
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: OFFICE,
          createdByUserId: importer.userId,
        };
      }),
    });
    await insurerIn(OFFICE, insurer, null);
    // A change that raises the cover asks for the office's own licence.
    await rawPrisma.$transaction(async (tx) => {
      const certificate = await tx.document.create({
        data: {
          organizationId: OFFICE,
          category: 'BROKER_LICENSE_CERTIFICATE',
          classification: 'INTERNAL',
          fileName: `${OFFICE}.pdf`,
          storageRef: `fixture:${OFFICE}`,
          uploadedByUserId: importer.userId,
        },
        select: { id: true },
      });
      await tx.brokerLicense.create({
        data: {
          organizationId: OFFICE,
          licenseNumber: `CBJ-${OFFICE}`,
          issuedAt: new Date(day(-300)),
          expiresAt: new Date(day(300)),
          certificateDocumentId: certificate.id,
        },
      });
    });
    ({ lists } = await app
      .get(OrgContextService)
      .runAs(OFFICE, () => app.get(ImportListsService).load()));
    await upload([
      {
        sheet: 'COMPANIES',
        values: { legalName: customer, registrationNumber: `R${RUN}` },
      },
      {
        sheet: 'INDIVIDUALS',
        values: {
          givenName: 'ليان',
          fatherName: 'سامر',
          familyName: `الأصيل ${RUN}`,
          nationalId: person,
        },
      },
    ]);
  });
  afterAll(async () => {
    await removeGateFixture([OFFICE]);
    await app?.close();
  });

  it('names every wrong row with its reason, and the right ones wait', async () => {
    const id = await upload([
      policy('A1'),
      policy('A2', { customer: person }),
      policy('A3', { customer: `R${RUN}` }),
      policy('A1'),
      policy('B1', { customer: 'لا أحد بهذا الاسم' }),
      policy('B2', { startDate: day(-400), endDate: day(-1) }),
      policy('B3', { premium: '0' }),
    ]);
    const wrong = await rawPrisma.legacyImportIssue.findMany({
      where: { batchId: id },
      orderBy: { lineNumber: 'asc' },
    });
    expect(
      wrong.map((r) =>
        (r.reasons as unknown as ImportReason[]).map((x) => x.code),
      ),
    ).toEqual([
      ['POLICY_ALREADY_WAITS'],
      ['POLICY_CUSTOMER_NOT_FOUND'],
      ['POLICY_HAS_ENDED'],
      ['POLICY_PREMIUM_IS_ZERO'],
    ]);
    const view = await seen(id);
    expect(view).toMatchObject({
      total: 3,
      ready: 3,
      waiting: 0,
      created: 0,
      request: null,
    });
    expect(view.readyPremium).toMatch(/1[,٬]?261\.500/);
    expect(view.items.map((r) => r.customer.legalName)).toEqual([
      customer,
      expect.stringContaining('ليان'),
      customer,
    ]);
    // ⛔ Nothing is a policy before the second person.
    expect(await policies()).toHaveLength(0);

    // A wrong row is corrected on the screen and becomes ready.
    const row = wrong[3];
    const form = (await get(`/imports/customers/rows/${row.id}`).expect(200))
      .body as { columns: { field: string; value: string }[] };
    const values = Object.fromEntries(
      form.columns.map((c) => [c.field, c.value]),
    );
    const fixed = await post(`/imports/customers/rows/${row.id}/correct`, {
      values: { ...values, premium: '75' },
    }).expect(200);
    expect((fixed.body as { landed: boolean }).landed).toBe(true);
    expect((await seen(id)).ready).toBe(4);

    // One is left out, and the rest are asked for together.
    const [, , third] = (await seen(id)).items;
    await post(`/imports/customers/policies/${third.id}/leave-out`).expect(200);
    const asked = (await ask(id).expect(200)).body as BroughtInPoliciesView;
    expect(asked).toMatchObject({ ready: 0, waiting: 3, leftOut: 1 });
    expect(asked.request).toMatchObject({ policies: 3, decision: null });
    expect(codeOf(await ask(id).expect(409))).toBe(
      'BROUGHT_IN_POLICIES_NONE_READY',
    );
    const [first] = asked.items;
    expect(
      codeOf(
        await post(`/imports/customers/policies/${first.id}/leave-out`).expect(
          409,
        ),
      ),
    ).toBe('BROUGHT_IN_POLICY_IS_NOT_READY');

    // The checker reads the report and its policies, never a refused row; who holds none of it reads nothing.
    await get(`/imports/customers/batches/${id}`, checker).expect(200);
    await get(
      `/imports/customers/batches/${id}/rows?group=POLICIES`,
      checker,
    ).expect(403);
    await get(`/imports/customers/batches/${id}/policies`, stranger).expect(
      403,
    );
    const bell = (await get('/notifications', checker).expect(200)).body as {
      items: { kind: string; count: number }[];
    };
    expect(
      bell.items.find((i) => i.kind === 'policies_brought_in')?.count,
    ).toBe(1);
    const approvals = (await get('/approvals', checker).expect(200)).body as {
      items: { opens: string }[];
    };
    expect(approvals.items.map((i) => i.opens)).toContain(
      `/settings/customer-import/${id}?group=POLICIES`,
    );

    // Refused with a reason, they come back ready and no policy exists.
    const requestId = asked.request!.id;
    await answer(requestId, { decision: 'REFUSED' }).expect(400);
    await answer(requestId, { decision: 'APPROVED' }, importer).expect(403);
    const refused = (
      await answer(requestId, {
        decision: 'REFUSED',
        decisionReason: 'القسط الثاني لا يطابق ورقة الشركة',
      }).expect(200)
    ).body as BroughtInPoliciesView;
    expect(refused).toMatchObject({ ready: 3, waiting: 0, created: 0 });
    expect(await policies()).toHaveLength(0);

    // Asked for again and approved: every one of them together.
    const again = (await ask(id).expect(200)).body as BroughtInPoliciesView;
    const done = (
      await answer(again.request!.id, { decision: 'APPROVED' }).expect(200)
    ).body as BroughtInPoliciesView;
    expect(done).toMatchObject({ ready: 0, created: 3, leftOut: 1 });
    expect(
      codeOf(
        await answer(again.request!.id, { decision: 'APPROVED' }).expect(409),
      ),
    ).toBe('BROUGHT_IN_REQUEST_ALREADY_ANSWERED');
    const made = await policies();
    expect(made).toHaveLength(3);
    for (const p of made) {
      expect(p).toMatchObject({
        source: 'BROUGHT_IN',
        status: 'ACTIVE',
        opportunityId: null,
        placedByUserId: importer.userId,
      });
      expect(p.issuedOn?.toISOString().slice(0, 10)).toBe(day(-100));
      expect(p.schedules).toHaveLength(1);
    }
    const audit = await rawPrisma.auditLogEntry.count({
      where: {
        entityType: 'Policy',
        entityId: { in: made.map((p) => p.id) },
        action: 'CREATE',
        userId: checker.userId,
      },
    });
    expect(audit).toBe(3);

    // A number of the office is refused in the next file, and the file of this one is not read twice.
    const second = await upload([policy('A1')]);
    const [taken] = await rawPrisma.legacyImportIssue.findMany({
      where: { batchId: second },
    });
    expect(
      (taken.reasons as unknown as ImportReason[]).map((r) => r.code),
    ).toEqual(['POLICY_ALREADY_RECORDED']);
  });

  it('has no invoice and no commission, and is not new business', async () => {
    const [p] = await policies('A1');
    const refused = await post('/invoices', {
      policyId: p.id,
      taxAmount: '0',
      dueDate: day(10),
    }).expect(409);
    expect(codeOf(refused)).toBe('INVOICE_POLICY_WAS_BROUGHT_IN');
    const waiting = (await get('/invoices/policies-to-invoice').expect(200))
      .body as unknown;
    expect(JSON.stringify(waiting)).not.toContain(p.id);
    expect(
      await rawPrisma.commissionMovement.count({ where: { policyId: p.id } }),
    ).toBe(0);
    // ⛔ And by the database itself.
    await expect(
      rawPrisma.invoice.create({
        data: {
          organizationId: OFFICE,
          policyId: p.id,
          customerId: p.customerId,
          premiumAmount: '420.500',
          taxAmount: '0',
          feesAmount: '0',
          totalAmount: '420.500',
          commissionAmount: '0',
          dueDate: new Date(day(10)),
        },
      }),
    ).rejects.toThrow(/billed before the system/);
    await expect(
      rawPrisma.policy.create({
        data: {
          organizationId: OFFICE,
          customerId: p.customerId,
          insurerId: p.insurerId,
          insuranceLine: p.insuranceLine,
          insuranceLineId: p.insuranceLineId,
          requestedPremium: '1',
          issuedPremium: '1',
          policyNumber: `${RUN}-Z9`,
          inceptionDate: p.inceptionDate,
          expiryDate: p.expiryDate,
          status: 'ACTIVE',
          source: 'BROUGHT_IN',
          placedByUserId: importer.userId,
          issuedOn: p.issuedOn,
        },
      }),
    ).rejects.toThrow(/second person approved/);
  });

  it('in an office that declared one person, he says why and it stays on the request', async () => {
    const alone = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'ALO', [...IMPORTER, 'policy.check']),
      'alo',
    );
    const mode = (dutySegregationMode: 'COMBINED' | 'SEGREGATED') =>
      rawPrisma.organization.update({
        where: { id: OFFICE },
        data: { dutySegregationMode },
      });
    const id = await upload([policy('D1')]);
    const asked = (await ask(id, alone).expect(200))
      .body as BroughtInPoliciesView;
    await mode('COMBINED');
    try {
      const done = await answer(
        asked.request!.id,
        {
          decision: 'APPROVED',
          combinedDutyReason: 'لا موظف ثانياً في المكتب اليوم',
        },
        alone,
      ).expect(200);
      expect(
        (done.body as BroughtInPoliciesView).request?.combinedDutyAct?.reason,
      ).toBe('لا موظف ثانياً في المكتب اليوم');
    } finally {
      await mode('SEGREGATED');
    }
  });

  it('takes its cover once from its own paper, and a change after it', async () => {
    const [p] = await policies('A1');
    type Detail = {
      status: string;
      opportunityId: string | null;
      broughtIn: { coverWritten: boolean } | null;
      schedules: { sumsInsured: Record<string, string> }[];
    };
    const open = async () =>
      (await get(`/policies/${p.id}`).expect(200)).body as Detail;
    expect(await open()).toMatchObject({
      opportunityId: null,
      broughtIn: { coverWritten: false },
    });
    const cover = {
      schedule: {
        limits: { PER_OCCURRENCE: '5000' },
        sumsInsured: { BUILDING: '5000' },
        namedPerils: [],
        extensions: [],
      },
      documents: [],
    };
    const change = {
      type: 'POSITIVE',
      changeType: 'sum_insured_increase',
      premiumAmount: '10.000',
      effectiveFrom: day(0),
    };
    // A change made first would leave the cover with no way to be written.
    const early = await post(`/policies/${p.id}/endorsements`, change).expect(
      409,
    );
    expect(codeOf(early)).toBe('ENDORSEMENT_NEEDS_THE_COVER_FIRST');
    const written = (
      await post(`/policies/${p.id}/issuance/correction`, cover).expect(was201)
    ).body as Detail;
    expect(written).toMatchObject({
      status: 'ACTIVE',
      broughtIn: { coverWritten: true },
    });
    expect(written.schedules.at(-1)?.sumsInsured).toMatchObject({
      BUILDING: '5000',
    });
    const twice = await post(
      `/policies/${p.id}/issuance/correction`,
      cover,
    ).expect(409);
    expect(codeOf(twice)).toBe('POLICY_CORRECTION_NEEDS_A_DIFFERENCE');
    // An endorsement is the way from here, as for any policy.
    await post(`/policies/${p.id}/endorsements`, change).expect(was201);
  });

  it('is not created once its number was taken while the request waited', async () => {
    const id = await upload([policy('C1'), policy('C2')]);
    const asked = (await ask(id).expect(200)).body as BroughtInPoliciesView;
    // The same number issued here while the request waited.
    const [model] = await policies('A2');
    await rawPrisma.policy.update({
      where: { id: model.id },
      data: { policyNumber: `${RUN}-C2` },
    });
    const refused = await answer(asked.request!.id, {
      decision: 'APPROVED',
    }).expect(422);
    expect(codeOf(refused)).toBe('BROUGHT_IN_POLICY_NUMBER_TAKEN');
    expect(JSON.stringify(refused.body)).toContain(`${RUN}-C2`);
    expect(await policies('C1')).toHaveLength(0);
  });
});
