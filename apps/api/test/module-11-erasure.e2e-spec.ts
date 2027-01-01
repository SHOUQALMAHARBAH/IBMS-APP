import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { plantOfficeForms } from '@ibms/db';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  readLedger,
  reapplyErasures,
} from '../../../packages/db/scripts/reapply-erasures';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';
import { destructionAnswers } from './utils/destruction-answers';
import { jordanDay } from './utils/transfer';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { DisposalBatchService } from '../src/modules/pdpl/disposal-batch.service';
import { ErasureLedgerService } from '../src/modules/record-life/erasure-ledger.service';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';
import { OrgContextService } from '../src/common/org-context/org-context.service';

/**
 * MODULE 11 PART 1 — A RECORD'S LIFE, AND THE ONE FUNCTION THAT ERASES (OWNER DECISIONS 224/5, 239
 * AND 240), OVER HTTP AND AT THE DATABASE.
 *
 * Offices of its own. A clock is moved by writing the date as the database's owner with the triggers
 * off, which the api's role cannot do — and one block below proves that it cannot.
 */
const RUN = runTag();
const A = `zz-m11-a-${RUN}`;
const B = `zz-m11-b-${RUN}`;
const DAY_MS = 86_400_000;
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';

const NAME = `زيد المزروع ${RUN}`;
const EMAIL = `planted-${RUN}@ibms.test`;
const PHONE = `+9627${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
const NATIONAL = `99${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
const COMPANY = `شركة الزرع ${RUN}`;
const ADDRESS = `شارع المزروع ${RUN}`;
const NAME_IN_EVENT = `ليث المزروع ${RUN}`;

const OFFICER = [
  'retention.dispose.approve',
  'retention.archive.retrieve',
] as const;
const MANAGER = [
  'retention.dispose.nominate',
  'retention.archive.retrieve',
  'customer.create',
  'customer.read',
  'customer.update',
  'customer.360-view.read',
  'legal-hold.manage',
  'policy.read',
  'consent.manage',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let manager: Actor;
let officer: Actor;
let clerk: Actor; // reads customers and holds nothing of this module
let managerB: Actor;
let ledgerDir: string;

const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
function call(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body?: object,
) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, codeOf(res)]).toEqual([status, code]);
}

const ago = (days: number, minutes = 0) =>
  new Date(Date.now() - days * DAY_MS - minutes * 60_000);
const yearsAgo = (years: number, days = 0) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return new Date(d.getTime() - days * DAY_MS);
};

/** A date moved by the owner of the database, triggers off. Nothing the api's role can do. */
async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}

let policies = 0;
/** A customer of `org` whose last policy ended `endedOn`. */
async function customerEnded(
  org: string,
  ownerUserId: string,
  name: string,
  endedOn: Date | null,
): Promise<string> {
  const customer = await rawPrisma.customer.create({
    data: {
      organizationId: org,
      customerType: 'INDIVIDUAL',
      legalName: name,
      ownerUserId,
    },
  });
  if (endedOn !== null) await policyFor(org, customer.id, endedOn);
  return customer.id;
}
async function policyFor(
  org: string,
  customerId: string,
  endedOn: Date | null,
): Promise<string> {
  policies += 1;
  const nth = policies;
  const insurer = await rawPrisma.insurer.upsert({
    where: { id: `${org}-insurer` },
    update: {},
    create: {
      id: `${org}-insurer`,
      organizationId: org,
      legalName: `شركة ${org}`,
      isActive: true,
    },
  });
  const opportunity = await rawPrisma.opportunity.create({
    data: { organizationId: org, customerId },
  });
  // Module 7: a policy says who placed it.
  const { ownerUserId } = await rawPrisma.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: { ownerUserId: true },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: org,
      opportunityId: opportunity.id,
      customerId,
      insurerId: insurer.id,
      insuranceLine: 'Motor Comprehensive',
      requestedPremium: '125.500',
      policyNumber: `P-${RUN}-${nth}`,
      placedByUserId: ownerUserId,
      ...(endedOn ? { expiryDate: endedOn } : {}),
    },
  });
  if (endedOn) {
    await asOwner(
      `UPDATE "Policy" SET "status" = 'EXPIRED' WHERE "id" = $1`,
      policy.id,
    );
  }
  return policy.id;
}

const refresh = (org: string) =>
  rawPrisma.$queryRawUnsafe(`SELECT "refresh_customer_blocks"($1)`, org);

/** What the api's own role is answered, inside a transaction that is thrown away. */
async function asked(org: string, kase: string, id: string) {
  const { rows, error } = await asAppRole(org, [
    `SELECT "erase_under_rule"('${kase}', '${id}') AS answer`,
  ]);
  if (error) throw new Error(error);
  return rows[0].answer as { erased?: boolean; refused?: string };
}

interface Batch {
  id: string;
  status: string;
  hasCertificateOfDestruction: boolean;
  certificate?: { answers: { key: string; value: string | null }[] } | null;
  runsAt: string | null;
  items: {
    id: string;
    customerId: string;
    customerNumber: number;
    customerName: string | null;
    state: string;
    oldAuditRowsRemaining: number | null;
  }[];
}
async function approvedBatch(customerIds: string[]): Promise<Batch> {
  const batch = await ok<Batch>('post', '/disposal-batches', manager, {
    customerIds,
  });
  await ok('post', `/disposal-batches/${batch.id}/manager-approve`, manager);
  return ok('post', `/disposal-batches/${batch.id}/dpo-approve`, officer);
}
const approvedDaysAgo = (batchId: string, days: number, minutes = 0) =>
  asOwner(
    `UPDATE "DisposalBatch" SET "dpoApprovedAt" = $2::timestamp WHERE "id" = $1`,
    batchId,
    ago(days, minutes),
  );

/** Every table and column of the database that still holds `needle`, as text or inside a file. */
async function whereIs(needle: string): Promise<string[]> {
  const tables = await rawPrisma.$queryRawUnsafe<{ t: string }[]>(
    `SELECT table_name AS t FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`,
  );
  expect(tables.length).toBeGreaterThan(200);
  const hex = Buffer.from(needle, 'utf8').toString('hex');
  const found: string[] = [];
  for (const { t } of tables) {
    const [{ n }] = await rawPrisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM "${t}" x WHERE position($1 IN x::text) > 0 OR position($2 IN x::text) > 0`,
      needle,
      hex,
    );
    if (n > 0n) found.push(t);
  }
  return found;
}

beforeAll(async () => {
  ledgerDir = await mkdtemp(join(tmpdir(), 'ibms-erased-'));
  process.env.ERASURE_LEDGER_PATH = join(ledgerDir, 'erased.jsonl');
  app = await createTestApp();
  for (const org of [A, B]) {
    await standUpOffice(org, org);
    await plantOfficeForms(rawPrisma, org);
  }
  manager = await userIn(
    app,
    A,
    await roleWith(A, 'M11_MANAGER', MANAGER),
    'm11m',
  );
  officer = await userIn(
    app,
    A,
    await roleWith(A, 'M11_OFFICER', OFFICER),
    'm11o',
  );
  clerk = await userIn(
    app,
    A,
    await roleWith(A, 'M11_CLERK', ['customer.read', 'customer.360-view.read']),
    'm11c',
  );
  managerB = await userIn(
    app,
    B,
    await roleWith(B, 'M11_MANAGER', MANAGER),
    'm11b',
  );
  // «موافقة مدير حماية البيانات» asks for a fresh proof of who is pressing.
  const secret = (officer as Actor & { totpSecret: string }).totpSecret;
  await ok('post', '/auth/step-up', officer, {
    password: PROVIDER_E2E_PASSWORD,
    code: await freshTotp(secret),
  });
  for (const [org, by] of [
    [A, manager],
    [B, managerB],
  ] as const) {
    for (const recordCategory of [
      'CustomerFile',
      'KYCRecord',
      'AmlOperation',
      'InsuranceContract',
      'InsuranceApplication',
      'Correspondence',
      'Complaint',
      'Mandate',
    ]) {
      await rawPrisma.retentionScheduleItem.create({
        data: {
          organizationId: org,
          recordCategory,
          retentionPeriodMonths: 60,
          confirmedByLegalCounselAt: new Date(),
          confirmedByLegalCounselByUserId: by.userId,
        },
      });
    }
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: org,
          createdByUserId: by.userId,
          effectiveFrom: yearsAgo(1),
        };
      }),
    });
  }
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
  await rm(ledgerDir, { recursive: true, force: true });
  delete process.env.ERASURE_LEDGER_PATH;
}, 120_000);

describe('item 2 — the clock runs from the end of the relationship, never from the row', () => {
  it('a customer of ten years with a policy in force, or with no end at all, has no clock', async () => {
    const live = await customerEnded(
      A,
      manager.userId,
      `ساري ${RUN}`,
      yearsAgo(9),
    );
    await policyFor(A, live, new Date(Date.now() + 30 * DAY_MS));
    const never = await customerEnded(
      A,
      manager.userId,
      `بلا وثيقة ${RUN}`,
      null,
    );
    for (const id of [live, never]) {
      await asOwner(
        `UPDATE "Customer" SET "createdAt" = $2::timestamp WHERE "id" = $1`,
        id,
        yearsAgo(10),
      );
    }
    await refresh(A);
    const rows = await rawPrisma.customer.findMany({
      where: { id: { in: [live, never] } },
      select: { blockedOn: true },
    });
    expect(rows.map((r) => r.blockedOn)).toEqual([null, null]);
    const due = await ok<{ customerId: string }[]>(
      'get',
      '/disposal-batches/due',
      manager,
    );
    expect(due.map((d) => d.customerId)).not.toContain(live);
    expect(due.map((d) => d.customerId)).not.toContain(never);
  });

  it('the later of the last policy and the day he left, and five years after it to the day', async () => {
    const early = await customerEnded(
      A,
      manager.userId,
      `قبل يوم ${RUN}`,
      yearsAgo(5, -2),
    );
    const due = await customerEnded(
      A,
      manager.userId,
      `بعد يوم ${RUN}`,
      yearsAgo(5, 2),
    );
    const leftLater = await customerEnded(
      A,
      manager.userId,
      `غادر لاحقاً ${RUN}`,
      yearsAgo(8),
    );
    await rawPrisma.customerDeparture.create({
      data: {
        organizationId: A,
        customerId: leftLater,
        leftOn: yearsAgo(1),
        recordedByUserId: manager.userId,
      },
    });
    const listed = (
      await ok<{ customerId: string }[]>(
        'get',
        '/disposal-batches/due',
        manager,
      )
    ).map((d) => d.customerId);
    expect(listed).toContain(due);
    expect(listed).not.toContain(early);
    expect(listed).not.toContain(leftLater);
    await refresh(A);
    const [left] = await rawPrisma.customer.findMany({
      where: { id: leftLater },
      select: { blockedOn: true },
    });
    expect(left.blockedOn?.toISOString().slice(0, 4)).toBe(
      String(yearsAgo(1).getUTCFullYear()),
    );
  });
});

describe('item 4 — a blocked record', () => {
  let blocked: string;
  let policyId: string;
  beforeAll(async () => {
    blocked = await customerEnded(A, manager.userId, `محجوب ${RUN}`, null);
    policyId = await policyFor(A, blocked, yearsAgo(1));
    await refresh(A);
  });

  it('leaves the list and the search', async () => {
    const list = await ok<{
      items?: { id: string }[];
      data?: { id: string }[];
    }>(
      'get',
      `/customers?search=${encodeURIComponent(`محجوب ${RUN}`)}`,
      manager,
    );
    expect(JSON.stringify(list)).not.toContain(blocked);
    const found = await ok(
      'get',
      `/customers/search?q=${encodeURIComponent(`محجوب ${RUN}`)}`,
      manager,
    );
    expect(JSON.stringify(found)).not.toContain(blocked);
  });

  it('is refused by name on his file and on a record of his, until it is opened with a reason', async () => {
    for (const path of [`/customers/${blocked}`, `/policies/${policyId}`]) {
      await refused('get', path, manager, undefined, 409, 'RECORD_IS_BLOCKED');
    }
    await refused(
      'patch',
      `/customers/${blocked}`,
      manager,
      { registeredAddress: 'عمّان' },
      409,
      'BLOCKED_RECORD_IS_NOT_CHANGED',
    );
    expect(
      (
        await call('post', `/blocked-records/${blocked}/open`, manager, {
          basis: 'JUDICIAL_REQUEST',
          reason: 'قصير',
        })
      ).status,
    ).toBe(400);
    // Whoever does not hold the code is told that, and not whose file it is.
    const without = await call(
      'post',
      `/blocked-records/${blocked}/open`,
      clerk,
      {
        basis: 'JUDICIAL_REQUEST',
        reason: REASON,
      },
    );
    expect(without.status).toBe(403);
    expect(JSON.stringify(without.body)).not.toContain('محجوب');

    await ok('post', `/blocked-records/${blocked}/open`, manager, {
      basis: 'JUDICIAL_REQUEST',
      reason: REASON,
    });
    await ok('get', `/customers/${blocked}`, manager);
    // Opened for whoever opened it, and still not written on.
    await refused(
      'get',
      `/customers/${blocked}`,
      clerk,
      undefined,
      409,
      'RECORD_IS_BLOCKED',
    );
    await refused(
      'patch',
      `/customers/${blocked}`,
      manager,
      { registeredAddress: 'عمّان' },
      409,
      'BLOCKED_RECORD_IS_NOT_CHANGED',
    );
  });

  it('is on the blocked list, with no word about when it is due', async () => {
    const list = await ok<{ items: Record<string, unknown>[] }>(
      'get',
      `/blocked-records?search=${encodeURIComponent(`محجوب ${RUN}`)}`,
      manager,
    );
    expect(list.items).toHaveLength(1);
    expect(Object.keys(list.items[0]).sort()).toEqual([
      'blockedOn',
      'customerId',
      'customerName',
      'customerNumber',
      'customerType',
      'identityErasedOn',
      'openedByYouToday',
    ]);
    expect(list.items[0].openedByYouToday).toBe(true);
  });

  it('of another office is not found', async () => {
    expect(
      (
        await call('post', `/blocked-records/${blocked}/open`, managerB, {
          basis: 'OTHER',
          reason: REASON,
        })
      ).status,
    ).toBe(404);
  });

  it('comes back to daily work when he returns, and is not blocked again the next night', async () => {
    await ok('post', `/blocked-records/${blocked}/return`, manager, {
      reason: REASON,
    });
    await refresh(A);
    await ok('get', `/customers/${blocked}`, manager);
    await refused(
      'post',
      `/blocked-records/${blocked}/return`,
      manager,
      { reason: REASON },
      409,
      'CUSTOMER_IS_NOT_BLOCKED',
    );
  });
});

describe('items 5 and 6 — the approval, the seven days, and the erasure', () => {
  let victim: string;
  let company: string;
  let batch: Batch;
  let snapshot: Map<string, unknown[]>;
  let certificateId: string;
  let filledFormId: string;

  it('plants an identity through the api and everything around it', async () => {
    const res = await ok<{ id: string; customerNumber: number }>(
      'post',
      '/customers',
      manager,
      {
        customerType: 'INDIVIDUAL',
        givenName: 'زيد',
        familyName: `المزروع ${RUN}`,
        nationalId: NATIONAL,
        contactPhone: PHONE,
        contactEmail: EMAIL,
        languagePreference: 'AR',
        nationality: 'JO',
        dateOfBirth: '1980-02-03',
      },
    );
    victim = res.id;
    expect(res.customerNumber).toBeGreaterThan(0);
    const hisPolicy = await policyFor(A, victim, yearsAgo(6));
    // Texts an employee types about an offer, a recommendation and a request that waits.
    const { insurerId } = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: hisPolicy },
      select: { insurerId: true },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: A, customerId: victim, status: 'CLOSED_LOST' },
      select: { id: true },
    });
    const rfq = await rawPrisma.rFQ.create({
      data: {
        organizationId: A,
        opportunityId: opportunity.id,
        insuranceLine: 'Fire',
        followUpThresholdDays: 5,
      },
      select: { id: true },
    });
    const offer = await rawPrisma.quotation.create({
      data: {
        organizationId: A,
        rfqId: rfq.id,
        insurerId,
        premium: '125.500',
        isCurrentVersion: false,
        exclusions: `لا يشمل سيارة ${NAME}`,
        conditions: `يوقّع ${NAME}`,
      },
      select: { id: true },
    });
    await rawPrisma.recommendation.create({
      data: {
        organizationId: A,
        opportunityId: opportunity.id,
        recommendedQuotationId: offer.id,
        draftedByUserId: manager.userId,
        rationale: `الأنسب لـ${NAME}`,
        rationaleFactors: { price: { code: 'X', note: `طلب ${NAME}` } },
      },
    });
    const timer = await rawPrisma.slaTimer.create({
      data: {
        organizationId: A,
        entityType: 'Customer',
        entityId: victim,
        workflowName: 'service_request_fulfilment',
        dueAt: new Date(),
        pauseReason: `ينتظر ${NAME}`,
      },
      select: { id: true },
    });
    await rawPrisma.serviceRequest.create({
      data: {
        organizationId: A,
        customerId: victim,
        requestType: 'copy',
        status: 'fulfilled',
        closedAt: yearsAgo(6),
        slaTimerId: timer.id,
      },
    });
    // Module 7: who the contract names, what it says of him, and an old balance that is settled.
    await rawPrisma.policyParty.create({
      data: {
        organizationId: A,
        policyId: hisPolicy,
        role: 'INSURED',
        fullName: NAME,
        address: `بيت ${NAME}`,
        effectiveFrom: yearsAgo(6),
      },
    });
    await rawPrisma.policyContractContent.create({
      data: {
        organizationId: A,
        policyId: hisPolicy,
        subjectMatter: `حياة ${NAME}`,
        natureOfRisks: `سفر ${NAME}`,
        otherData: `يتصل بـ${NAME}`,
        recordedByUserId: manager.userId,
      },
    });
    await rawPrisma.invoice.create({
      data: {
        organizationId: A,
        customerId: victim,
        invoiceType: 'opening_balance',
        status: 'RECONCILED',
        premiumAmount: '40.000',
        totalAmount: '40.000',
        dueDate: yearsAgo(6),
        instalments: {
          create: {
            organizationId: A,
            sequence: 1,
            dueDate: yearsAgo(6),
            amount: '40.000',
            premiumAmount: '40.000',
          },
        },
        openingBalance: {
          create: {
            organizationId: A,
            reason: `رصيد قديم على ${NAME}`,
            recordedByUserId: manager.userId,
          },
        },
      },
    });
    // Closing stage 1: his signed application, with an answer kept in clear, one kept closed, and its scan.
    const form = await rawPrisma.officeForm.findFirstOrThrow({
      where: { organizationId: A, defaultKey: 'HEALTH' },
      select: {
        id: true,
        versions: {
          where: { state: 'ACTIVE' },
          select: {
            id: true,
            items: {
              where: { kind: 'FIELD' },
              select: { id: true, grade: true },
            },
          },
        },
      },
    });
    const [version] = form.versions;
    const clear = version.items.find((i) => i.grade === 'INTERNAL')!;
    const closed = version.items.find(
      (i) => i.grade === 'HIGHLY_CONFIDENTIAL',
    )!;
    const scan = Buffer.from(`نموذج موقَّع من ${NAME}`, 'utf8');
    const signed = await rawPrisma.document.create({
      data: {
        organizationId: A,
        category: 'SIGNED_FORM',
        classification: 'CONFIDENTIAL',
        fileName: `signed-${NAME}.pdf`,
        storageRef: 'db:documentContent/planted-form',
        uploadedByUserId: manager.userId,
        customerId: victim,
        content: {
          create: {
            organizationId: A,
            bytes: new Uint8Array(scan),
            byteSize: scan.byteLength,
            contentType: 'application/pdf',
            sha256: createHash('sha256').update(scan).digest('hex'),
          },
        },
      },
      select: { id: true },
    });
    const filled = await rawPrisma.filledForm.create({
      data: {
        organizationId: A,
        formId: form.id,
        versionId: version.id,
        applicationKind: 'NEW',
        insuranceLineId: (
          await rawPrisma.insuranceLine.findFirstOrThrow({
            select: { id: true },
          })
        ).id,
        customerId: victim,
        createdByUserId: manager.userId,
        answers: {
          create: [
            {
              organizationId: A,
              itemId: clear.id,
              grade: 'INTERNAL',
              value: NAME,
              source: 'TYPED',
              filledByUserId: manager.userId,
            },
            {
              organizationId: A,
              itemId: closed.id,
              grade: 'HIGHLY_CONFIDENTIAL',
              valueEnc: 'sealed',
              source: 'TYPED',
              filledByUserId: manager.userId,
            },
          ],
        },
      },
      select: { id: true },
    });
    filledFormId = filled.id;
    await rawPrisma.filledForm.update({
      where: { id: filledFormId },
      data: {
        state: 'SIGNED',
        completedAt: new Date(),
        completedByUserId: manager.userId,
        signedDocumentId: signed.id,
        signedRecordedAt: new Date(),
        signedRecordedByUserId: manager.userId,
      },
    });
    // Item 7: the certificate hangs on his policy, and its bytes say his name.
    const certificate = Buffer.from(`شهادة تأمين باسم ${NAME}`, 'utf8');
    certificateId = (
      await rawPrisma.document.create({
        data: {
          organizationId: A,
          category: 'CERTIFICATE_OF_INSURANCE',
          classification: 'CONFIDENTIAL',
          fileName: `certificate-${NAME}.pdf`,
          storageRef: 'db:documentContent/planted',
          uploadedByUserId: manager.userId,
          deletionLocked: true,
          policyId: hisPolicy,
          content: {
            create: {
              organizationId: A,
              bytes: new Uint8Array(certificate),
              byteSize: certificate.byteLength,
              contentType: 'application/pdf',
              sha256: createHash('sha256').update(certificate).digest('hex'),
            },
          },
        },
        select: { id: true },
      })
    ).id;
    // A company, for what an individual's file has no box for: an address and the names beside it.
    company = (
      await ok<{ id: string }>('post', '/customers', manager, {
        customerType: 'CORPORATE',
        legalName: COMPANY,
        registrationNumber: `CR-${RUN}`,
        natureOfBusiness: 'تجارة',
        contactPhone: PHONE,
        contactEmail: EMAIL,
        languagePreference: 'AR',
        registeredAddress: ADDRESS,
        nationality: 'JO',
      })
    ).id;
    await policyFor(A, company, yearsAgo(6));
    // A row of the old trail, written before the change, that still says his name.
    await rawPrisma.auditLogEntry.create({
      data: {
        organizationId: A,
        userId: manager.userId,
        action: 'CREATE',
        entityType: 'Customer',
        entityId: victim,
        // A row of before this module, dated as one: a text in a row of today is a fault.
        occurredAt: new Date('2026-01-05'),
        afterValue: { legalName: NAME },
      },
    });
    const holders = await whereIs(NAME);
    expect(holders).toContain('Customer');
    await refresh(A);
  });

  it('names him, and refuses one who is not due without a reason', async () => {
    const [notDue] = await rawPrisma.customer.findMany({
      where: { organizationId: A, legalName: `قبل يوم ${RUN}` },
    });
    await refused(
      'post',
      '/disposal-batches',
      manager,
      { customerIds: [notDue.id] },
      422,
      'CUSTOMER_NOT_DUE_FOR_ERASURE',
    );
    batch = await ok('post', '/disposal-batches', manager, {
      customerIds: [victim, company],
    });
    expect(batch.items.map((i) => i.customerName).sort()).toEqual(
      [NAME, COMPANY].sort(),
    );
    await refused(
      'post',
      '/disposal-batches',
      manager,
      { customerIds: [victim] },
      409,
      'DISPOSAL_RECORD_ALREADY_NAMED',
    );
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'NOT_APPROVED',
    });
  });

  it('waits seven days after the approval, and the database says so itself', async () => {
    await ok('post', `/disposal-batches/${batch.id}/manager-approve`, manager);
    batch = await ok(
      'post',
      `/disposal-batches/${batch.id}/dpo-approve`,
      officer,
    );
    expect(batch.runsAt).not.toBeNull();
    await refused(
      'post',
      `/disposal-batches/${batch.id}/execute`,
      officer,
      undefined,
      409,
      'DISPOSAL_IS_WAITING',
    );
    // Ten minutes short of seven days, asked past the service: the function refuses by itself.
    await approvedDaysAgo(batch.id, 7, -10);
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'WAITING_PERIOD',
    });
    expect(
      (
        await call(
          'post',
          `/disposal-batches/${batch.id}/certificate`,
          officer,
          { answers: destructionAnswers(jordanDay()) },
        )
      ).status,
    ).toBe(422);
    expect(await asked(B, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'NOT_FOUND',
    });
  });

  it('erases on the eighth day, and nothing of him is found anywhere but the old trail', async () => {
    snapshot = await copyOf(victim);
    await approvedDaysAgo(batch.id, 7, 10);
    const done = await ok<Batch>(
      'post',
      `/disposal-batches/${batch.id}/execute`,
      officer,
    );
    expect(done.status).toBe('EXECUTED');
    const his = done.items.find((i) => i.customerId === victim)!;
    expect(his).toMatchObject({
      state: 'ERASED',
      customerName: null,
      oldAuditRowsRemaining: 1,
    });
    for (const planted of [NAME, COMPANY, NATIONAL, PHONE, EMAIL, ADDRESS]) {
      expect([planted, await whereIs(planted)]).toEqual([
        planted,
        planted === NAME ? ['AuditLogEntry'] : [],
      ]);
    }
    const row = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: victim },
    });
    expect(row).toMatchObject({
      legalName: 'عميل مُحيت بياناته',
      nationalIdEnc: null,
      contactPhoneEnc: null,
      contactEmailEnc: null,
      dateOfBirth: null,
    });
    // The certificate went with its policy: the row says there was one, and the file is gone.
    const certificate = await rawPrisma.document.findUniqueOrThrow({
      where: { id: certificateId },
      select: {
        category: true,
        content: { select: { bytes: true, erasedAt: true } },
      },
    });
    expect(certificate.category).toBe('CERTIFICATE_OF_INSURANCE');
    expect(certificate.content?.bytes).toHaveLength(0);
    expect(certificate.content?.erasedAt).not.toBeNull();
    // What he answered is gone, closed or not, and so is the scan; that there was an application stays.
    const application = await rawPrisma.filledForm.findUniqueOrThrow({
      where: { id: filledFormId },
      select: {
        state: true,
        answers: { select: { value: true, valueEnc: true } },
        signedDocument: {
          select: { content: { select: { bytes: true, erasedAt: true } } },
        },
      },
    });
    expect(application.state).toBe('SIGNED');
    expect(application.answers).toEqual([
      { value: null, valueEnc: null },
      { value: null, valueEnc: null },
    ]);
    expect(application.signedDocument?.content?.bytes).toHaveLength(0);
    // The figures, the dates and the number stay.
    const [policy] = await rawPrisma.policy.findMany({
      where: { customerId: victim },
    });
    expect(policy.requestedPremium?.toString()).toBe('125.5');
    expect(row.customerNumber).toBe(his.customerNumber);
  });

  it('tells the count of old rows to the approver alone', async () => {
    const seen = await ok<Batch>(
      'get',
      `/disposal-batches/${batch.id}`,
      manager,
    );
    expect(seen.items[0].oldAuditRowsRemaining).toBeNull();
  });

  it('gives the certificate only now, and the file is never written on again', async () => {
    const certified = await ok<Batch>(
      'post',
      `/disposal-batches/${batch.id}/certificate`,
      officer,
      { answers: destructionAnswers(jordanDay()) },
    );
    expect(certified.hasCertificateOfDestruction).toBe(true);
    // Counted from what was erased, never typed, and nobody is named in it.
    const said = new Map(
      certified.certificate?.answers.map(({ key, value }) => [key, value]),
    );
    expect(said.get('f002')).toBe('ملفات العملاء');
    expect(said.get('f003')).toBe('ملفات العملاء: 2');
    await refused(
      'post',
      `/blocked-records/${victim}/return`,
      manager,
      { reason: REASON },
      409,
      'CUSTOMER_IDENTITY_ERASED',
    );
  });

  it('a restored copy brings him back, and the list outside the database takes him out again', async () => {
    const { lines, broken } = readLedger(
      await readFile(process.env.ERASURE_LEDGER_PATH as string, 'utf8'),
    );
    expect(broken).toEqual([]);
    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'CUSTOMER', recordId: victim }),
    );
    expect(JSON.stringify(lines)).not.toContain('زيد');

    await putBack(snapshot, victim);
    expect(await whereIs(NAME)).toContain('Customer');
    // A restored database is a new one, and a right taken away on the old one stands on it again.
    await rawPrisma.$executeRawUnsafe(
      `DO $$ BEGIN EXECUTE format('GRANT TEMPORARY ON DATABASE %I TO PUBLIC', current_database()); END $$`,
    );
    const mayMakeTemporary = async () =>
      (
        await rawPrisma.$queryRaw<{ may: boolean }[]>`
          SELECT has_database_privilege('ibms_app', current_database(), 'TEMPORARY') AS "may"`
      )[0].may;
    expect(await mayMakeTemporary()).toBe(true);

    expect(await reapplyErasures(rawPrisma as never, lines)).toEqual({
      applied: 1,
      already: lines.length - 1,
    });
    expect(await mayMakeTemporary()).toBe(false);
    expect(await whereIs(NAME)).toEqual(['AuditLogEntry']);
    expect(await whereIs(NATIONAL)).toEqual([]);
    expect(await reapplyErasures(rawPrisma as never, lines)).toMatchObject({
      applied: 0,
    });
    // The copy was younger than the approval: his line on the batch is settled too.
    const open = await rawPrisma.disposalBatchItem.count({
      where: { customerId: victim, executedAt: null, cancelledAt: null },
    });
    expect(open).toBe(0);
  });

  it('and the same for a lead who never became a customer: his row, his prospect file, his consent, its signed paper and a hand-over are erased again', async () => {
    const old = yearsAgo(2);
    const lead = `سعد المزروع ${RUN}`;
    const phone = `+96278${String(Date.now()).slice(-7)}`;
    const by = manager.userId;
    const { id: leadId } = await rawPrisma.lead.create({
      data: {
        organizationId: A,
        fullName: lead,
        source: 'referral',
        ownerUserId: by,
        contactPhone: phone,
        contactEmail: `lead-${phone.slice(1)}@ibms.test`,
        firstContactAt: old,
        createdAt: old,
      },
    });
    await rawPrisma.prospect.create({
      data: {
        organizationId: A,
        leadId,
        companyName: `مؤسسة ${lead}`,
        contactPerson: lead,
        salesOwnerUserId: by,
        createdAt: old,
        updatedAt: old,
      },
    });
    const paper = Buffer.from(`موافقة موقّعة من ${lead}`, 'utf8');
    // The paper names nobody by itself: it stands because his consent names it, in one transaction.
    const paperId = await rawPrisma.$transaction(async (tx) => {
      const { id } = await tx.document.create({
        data: {
          organizationId: A,
          category: 'CUSTOMER_PAPER',
          classification: 'CONFIDENTIAL',
          fileName: `${lead}.pdf`,
          storageRef: 'db:documentContent/planted',
          uploadedByUserId: by,
          content: {
            create: {
              organizationId: A,
              bytes: new Uint8Array(paper),
              byteSize: paper.byteLength,
              contentType: 'application/pdf',
              sha256: createHash('sha256').update(paper).digest('hex'),
            },
          },
        },
        select: { id: true },
      });
      await tx.consentRecord.create({
        data: {
          organizationId: A,
          leadId,
          purpose: 'MARKETING',
          isMarketing: true,
          granted: true,
          consentTextVersion: 'v1',
          statedPurpose: `عروض لـ${lead}`,
          signedPaperDocumentId: id,
          createdAt: old,
        },
      });
      return id;
    });
    // OWNER DECISION 242/4 — what the consent’s row says of its paper, and whether it opens.
    const paperSaid = async () => {
      const [consent] = await ok<
        { id: string; hasSignedPaper: boolean; signedPaperErased: boolean }[]
      >('get', `/consent-records?leadId=${leadId}`, manager);
      const opened = await call(
        'get',
        `/consent-records/${consent.id}/signed-paper`,
        manager,
      );
      return [consent.hasSignedPaper, consent.signedPaperErased, opened.status];
    };
    expect(await paperSaid()).toEqual([true, false, 200]);
    await rawPrisma.ownerTransfer.create({
      data: {
        organizationId: A,
        recordKind: 'LEAD',
        recordId: leadId,
        fromUserId: by,
        toUserId: clerk.userId,
        transferredByUserId: by,
        reason: `طلب ${lead} موظفاً آخر`,
        at: old,
        acknowledgedAt: old,
      },
    });
    const planted = [
      'ConsentRecord',
      'Document',
      'DocumentContent',
      'Lead',
      'OwnerTransfer',
      'Prospect',
    ];
    expect(await whereIs(lead)).toEqual(planted);

    const named = await ok<Batch>('post', '/disposal-batches', manager, {
      leadIds: [leadId],
    });
    await ok('post', `/disposal-batches/${named.id}/manager-approve`, manager);
    await ok('post', `/disposal-batches/${named.id}/dpo-approve`, officer);
    const older = await copyOf(leadId);
    older.set('Document', (await copyOf(paperId)).get('Document')!);
    older.set(
      'DocumentContent',
      (
        await rawPrisma.$queryRawUnsafe<{ j: unknown }[]>(
          `SELECT to_jsonb(x) AS j FROM "DocumentContent" x WHERE x."documentId" = $1`,
          paperId,
        )
      ).map((r) => r.j),
    );
    await approvedDaysAgo(named.id, 8);
    expect(
      await ok<Batch>('post', `/disposal-batches/${named.id}/execute`, officer),
    ).toMatchObject({ status: 'EXECUTED' });
    expect(await whereIs(lead)).toEqual([]);
    expect(await whereIs(phone)).toEqual([]);
    // The consent stays and says that its paper was erased; there is nothing to open.
    expect(await paperSaid()).toEqual([false, true, 404]);

    const { lines } = readLedger(
      await readFile(process.env.ERASURE_LEDGER_PATH as string, 'utf8'),
    );
    expect(lines).toContainEqual(
      expect.objectContaining({ kind: 'LEAD', recordId: leadId }),
    );
    expect(JSON.stringify(lines)).not.toContain('سعد');

    await putBack(older, leadId);
    expect(await whereIs(lead)).toEqual(planted);
    expect(
      (await rawPrisma.lead.findUniqueOrThrow({ where: { id: leadId } }))
        .identityErasedAt,
    ).toBeNull();
    expect(await reapplyErasures(rawPrisma as never, lines)).toEqual({
      applied: 1,
      already: lines.length - 1,
    });
    expect(await whereIs(lead)).toEqual([]);
    expect(await whereIs(phone)).toEqual([]);
    expect(await paperSaid()).toEqual([false, true, 404]);
    expect(
      await rawPrisma.lead.findUniqueOrThrow({ where: { id: leadId } }),
    ).toMatchObject({ contactPhone: null, contactEmail: null });
    expect(await reapplyErasures(rawPrisma as never, lines)).toMatchObject({
      applied: 0,
    });
    // His line on the batch is settled too, so the batch can be closed.
    expect(
      await rawPrisma.disposalBatchItem.count({
        where: { leadId, executedAt: null, cancelledAt: null },
      }),
    ).toBe(0);
  }, 120_000);

  it('a line cut short in the list stops nobody else, and is closed before the next is written', async () => {
    const path = process.env.ERASURE_LEDGER_PATH as string;
    const whole = await readFile(path, 'utf8');
    const lines = whole.trimEnd().split('\n');
    // The machine stopped in the middle of the last line.
    await writeFile(
      path,
      [...lines.slice(0, -1), lines.at(-1)!.slice(0, 30)].join('\n'),
    );
    await app
      .get(OrgContextService)
      .runAs(A, () =>
        app.get(ErasureLedgerService, { strict: false }).writeMissing(),
      );
    const after = readLedger(await readFile(path, 'utf8'));
    expect(after.broken).toEqual([lines.length]);
    expect(after.lines).toContainEqual(
      expect.objectContaining({ kind: 'CUSTOMER', recordId: victim }),
    );
    await writeFile(path, whole);
  });
});

describe('a cancellation, and each refusal by its own reason', () => {
  const due = (name: string) =>
    customerEnded(A, manager.userId, `${name} ${RUN}`, yearsAgo(7));

  it('either half may cancel with a reason, and what was cancelled is never erased', async () => {
    const one = await due('يُلغى');
    const batch = await approvedBatch([one]);
    const path = `/disposal-batches/${batch.id}/items/${batch.items[0].id}/cancel`;
    expect((await call('post', path, manager, { reason: 'لا' })).status).toBe(
      400,
    );
    expect((await call('post', path, clerk, { reason: REASON })).status).toBe(
      403,
    );
    const after = await ok<Batch>('post', path, manager, { reason: REASON });
    expect(after.items[0].state).toBe('CANCELLED');
    await refused(
      'post',
      path,
      officer,
      { reason: REASON },
      409,
      'DISPOSAL_ITEM_ALREADY_SETTLED',
    );
    await approvedDaysAgo(batch.id, 30);
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'CANCELLED',
    });
  });

  it('a court hold placed after the approval stops it', async () => {
    const one = await due('موقوف');
    const batch = await approvedBatch([one]);
    await approvedDaysAgo(batch.id, 30);
    const hold = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        customerId: one,
        scope: 'ملفّ العميل',
        reason: REASON,
        nextReviewDueAt: new Date(),
      },
    });
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'COURT_HOLD',
    });
    await rawPrisma.legalHold.update({
      where: { id: hold.id },
      data: { releasedAt: new Date() },
    });
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toMatchObject({
      erased: true,
    });
  });

  it('a relationship that began again, or a period that is not over, is NOT_DUE', async () => {
    const one = await due('عاد');
    const batch = await approvedBatch([one]);
    await approvedDaysAgo(batch.id, 30);
    await policyFor(A, one, new Date(Date.now() + 90 * DAY_MS));
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'NOT_DUE',
    });
  });

  it('the person who approved is not the person who named him, whatever the row says', async () => {
    const one = await due('شخص واحد');
    const batch = await approvedBatch([one]);
    await approvedDaysAgo(batch.id, 30);
    // The table refuses it outright. An act that is not his gets past the table and not the function.
    await expect(
      asOwner(
        `UPDATE "DisposalBatch" SET "dpoApprovedByUserId" = "nominatedByUserId" WHERE "id" = $1`,
        batch.id,
      ),
    ).rejects.toThrow(/DisposalBatch_maker_checker_distinct/);
    await asOwner(
      `UPDATE "DisposalBatch" SET "dpoApprovedByUserId" = "nominatedByUserId", "combinedDutyActId" = 'none' WHERE "id" = $1`,
      batch.id,
    );
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'SAME_PERSON',
    });
  });

  it('nothing else is a case', async () => {
    expect(await asked(A, 'POLICY', 'x')).toEqual({ refused: 'UNKNOWN_CASE' });
    expect(await asked(A, 'CUSTOMER', 'x')).toEqual({ refused: 'NOT_FOUND' });
  });
});

describe('a suspicion report is never the reason anybody is given', () => {
  it('its customer is answered exactly as one whose five years are not over', async () => {
    const reported = await customerEnded(
      A,
      manager.userId,
      `مُبلَّغ ${RUN}`,
      yearsAgo(7),
    );
    const ordinary = await customerEnded(
      A,
      manager.userId,
      `عادي ${RUN}`,
      yearsAgo(3),
    );
    await rawPrisma.suspicionReport.create({
      data: {
        organizationId: A,
        customerId: reported,
        description: REASON,
        reportedByUserId: clerk.userId,
      },
    });
    await refresh(A);
    const listed = JSON.stringify(
      await ok('get', '/disposal-batches/due', manager),
    );
    expect(listed).not.toContain(reported);
    expect(listed).not.toContain(ordinary);
    const answers: unknown[] = [];
    for (const id of [reported, ordinary]) {
      const res = await call('post', '/disposal-batches', manager, {
        customerIds: [id],
      });
      answers.push([res.status, res.body]);
    }
    const plain = (a: unknown) =>
      JSON.stringify(a).replace(/"(timestamp|requestId|path)":"[^"]*",?/g, '');
    expect(plain(answers[0])).toBe(plain(answers[1]));
    // On the blocked list the two rows have the same fields, and neither says what is missing.
    const rows = await Promise.all(
      [`مُبلَّغ ${RUN}`, `عادي ${RUN}`].map((q) =>
        ok<{ items: Record<string, unknown>[] }>(
          'get',
          `/blocked-records?search=${encodeURIComponent(q)}`,
          manager,
        ),
      ),
    );
    expect(Object.keys(rows[0].items[0])).toEqual(
      Object.keys(rows[1].items[0]),
    );
    // The officer alone reads why, on his own screen; whoever runs the erasure is refused that screen.
    const reportsOfficer = await userIn(
      app,
      A,
      await roleWith(A, 'M11_SUSPICION', ['suspicion.manage']),
      'm11s',
    );
    const keeping = await ok<{
      counts: { keeping: number };
      items: {
        customer: { id: string };
        keepsFile: { until: string | null } | null;
      }[];
    }>('get', '/suspicion-reports?state=keeping', reportsOfficer);
    expect(keeping.counts.keeping).toBe(1);
    expect(keeping.items.map((i) => [i.customer.id, i.keepsFile])).toEqual([
      [reported, { until: null }],
    ]);
    const refused = await call(
      'get',
      '/suspicion-reports?state=keeping',
      manager,
    );
    expect(refused.status).toBe(403);
    // Reported after the approval: the function's own refusal is the same word.
    const later = await customerEnded(
      A,
      manager.userId,
      `لاحق ${RUN}`,
      yearsAgo(7),
    );
    const batch = await approvedBatch([later]);
    await approvedDaysAgo(batch.id, 30);
    await rawPrisma.suspicionReport.create({
      data: {
        organizationId: A,
        customerId: later,
        description: REASON,
        reportedByUserId: clerk.userId,
      },
    });
    expect(await asked(A, 'CUSTOMER', batch.items[0].id)).toEqual({
      refused: 'NOT_DUE',
    });
    // Held back as NOT_DUE, the batch stays where it is and says nothing more.
    const run = await ok<Batch>(
      'post',
      `/disposal-batches/${batch.id}/execute`,
      officer,
    );
    expect([run.status, run.items[0].state]).toEqual(['DPO_APPROVED', 'OPEN']);
  });
});

describe('a court hold that names no customer', () => {
  const place = async (recordCategory: string | null) => {
    const item =
      recordCategory === null
        ? null
        : await rawPrisma.retentionScheduleItem.upsert({
            where: {
              organizationId_recordCategory: {
                organizationId: A,
                recordCategory,
              },
            },
            update: {},
            create: { organizationId: A, recordCategory },
          });
    return rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        retentionScheduleItemId: item?.id ?? null,
        scope: 'سجلات مطلوبة',
        reason: REASON,
        nextReviewDueAt: new Date(),
      },
    });
  };

  it('stops whoever has a record of its kind, everyone when the kind cannot be placed, and nobody when no customer is in it', async () => {
    const plain = await customerEnded(
      A,
      manager.userId,
      `بلا أوراق ${RUN}`,
      yearsAgo(7),
    );
    const complained = await customerEnded(
      A,
      manager.userId,
      `اشتكى ${RUN}`,
      yearsAgo(7),
    );
    await rawPrisma.complaint.create({
      data: {
        organizationId: A,
        customerId: complained,
        issue: REASON,
        closedAt: yearsAgo(8),
      },
    });
    const batch = await approvedBatch([plain, complained]);
    await approvedDaysAgo(batch.id, 30);
    const answers = async () => {
      const of = (id: string) =>
        asked(
          A,
          'CUSTOMER',
          batch.items.find((i) => i.customerId === id)!.id,
        ).then((a) => a.refused ?? 'ERASED');
      return [await of(plain), await of(complained)];
    };
    const HELD = 'COURT_HOLD';
    for (const [category, expected] of [
      ['Complaint', ['ERASED', HELD]],
      ['CustomerFile', [HELD, HELD]],
      ['InsuranceContract', [HELD, HELD]],
      ['Settlement', ['ERASED', 'ERASED']],
      ['AuditLogEntry', ['ERASED', 'ERASED']],
      // ⛔ Everyone, or the refusal would say who has a report.
      ['AmlUnitReport', [HELD, HELD]],
      ['SomethingAnOfficeWrote', [HELD, HELD]],
      [null, [HELD, HELD]],
    ] as const) {
      const hold = await place(category);
      expect([category, await answers()]).toEqual([category, [...expected]]);
      const { holdsOnEveryone } = await ok<{ holdsOnEveryone: number }>(
        'get',
        '/disposal-batches/erased-list',
        manager,
      );
      expect([category, holdsOnEveryone]).toEqual([
        category,
        expected[0] === HELD && category !== 'InsuranceContract' ? 1 : 0,
      ]);
      await rawPrisma.legalHold.update({
        where: { id: hold.id },
        data: { releasedAt: new Date() },
      });
      expect(await answers()).toEqual(['ERASED', 'ERASED']);
    }
  });

  it('is waited for while it is being written', async () => {
    const one = await customerEnded(
      A,
      manager.userId,
      `سباق ${RUN}`,
      yearsAgo(7),
    );
    const batch = await approvedBatch([one]);
    await approvedDaysAgo(batch.id, 30);
    let written!: () => void;
    const placed = new Promise<void>((resolve) => (written = resolve));
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const placing = rawPrisma.$transaction(
      async (tx) => {
        await tx.legalHold.create({
          data: {
            organizationId: A,
            scope: 'سجلات مطلوبة',
            reason: REASON,
            nextReviewDueAt: new Date(),
          },
        });
        written();
        await held;
      },
      { timeout: 20_000 },
    );
    await placed;
    const answer = asked(A, 'CUSTOMER', batch.items[0].id);
    // The erasure has started and stands still: the order is not committed yet.
    const first = await Promise.race([
      answer.then(() => 'answered'),
      new Promise((resolve) => setTimeout(() => resolve('waiting'), 1_500)),
    ]);
    expect(first).toBe('waiting');
    release();
    await placing;
    expect(await answer).toEqual({ refused: 'COURT_HOLD' });
    await rawPrisma.legalHold.updateMany({
      where: { organizationId: A, releasedAt: null },
      data: { releasedAt: new Date() },
    });
  });
});

describe('whoever still has money open is not a former customer', () => {
  it('an invoice not yet passed on to the company keeps his file in use, and his payment can be recorded', async () => {
    const owes = await customerEnded(
      A,
      manager.userId,
      `عليه قسط ${RUN}`,
      yearsAgo(7),
    );
    const policy = await rawPrisma.policy.findFirstOrThrow({
      where: { customerId: owes },
      select: { id: true },
    });
    const invoice = await rawPrisma.invoice.create({
      data: {
        organizationId: A,
        customerId: owes,
        policyId: policy.id,
        premiumAmount: '125.500',
        totalAmount: '125.500',
        dueDate: yearsAgo(7),
        instalments: {
          create: {
            organizationId: A,
            sequence: 1,
            dueDate: yearsAgo(7),
            amount: '125.500',
            premiumAmount: '125.500',
          },
        },
      },
    });
    const blockedOn = async () =>
      (
        await rawPrisma.customer.findUniqueOrThrow({
          where: { id: owes },
          select: { blockedOn: true },
        })
      ).blockedOn;
    await refresh(A);
    expect(await blockedOn()).toBeNull();
    await asOwner(
      `UPDATE "Invoice" SET "status" = 'REMITTED' WHERE "id" = $1`,
      invoice.id,
    );
    await refresh(A);
    expect(await blockedOn()).not.toBeNull();
  });
});

describe('the due list and the copy of the office say nothing of a report', () => {
  it('the list carries no day on which a file fell due', async () => {
    await customerEnded(A, manager.userId, `على القائمة ${RUN}`, yearsAgo(7));
    const listed = await ok<Record<string, unknown>[]>(
      'get',
      '/disposal-batches/due',
      manager,
    );
    expect(listed.length).toBeGreaterThan(0);
    expect(Object.keys(listed[0]).sort()).toEqual([
      'customerId',
      'customerNumber',
      'customerType',
      'endedOn',
      'legalName',
    ]);
  });

  it('what an erasure counted names no report, even where one was written on', async () => {
    const one = await customerEnded(
      A,
      manager.userId,
      `بلاغ قديم ${RUN}`,
      yearsAgo(12),
    );
    const policy = await rawPrisma.policy.findFirstOrThrow({
      where: { customerId: one },
      select: { insurerId: true, id: true },
    });
    await rawPrisma.insurerViolationReport.create({
      data: {
        organizationId: A,
        insurerId: policy.insurerId,
        policyId: policy.id,
        kind: 'OTHER',
        event: `رفضت الشركة مطالبة ${NAME_IN_EVENT}`,
        knownOn: yearsAgo(12),
        recordedByUserId: manager.userId,
      },
    });
    const report = await rawPrisma.suspicionReport.create({
      data: {
        organizationId: A,
        customerId: one,
        description: REASON,
        reportedByUserId: clerk.userId,
      },
    });
    await asOwner(
      `UPDATE "SuspicionReport" SET "decision" = 'FILED', "decisionReason" = $2, "decidedAt" = $3::timestamp, "decidedByUserId" = $4 WHERE "id" = $1`,
      report.id,
      REASON,
      yearsAgo(10),
      officer.userId,
    );
    const batch = await approvedBatch([one]);
    await approvedDaysAgo(batch.id, 30);
    await ok('post', `/disposal-batches/${batch.id}/execute`, officer);
    const item = await rawPrisma.disposalBatchItem.findUniqueOrThrow({
      where: { id: batch.items[0].id },
      select: { executedAt: true, executedSummary: true },
    });
    expect(item.executedAt).not.toBeNull();
    const counted = Object.keys(item.executedSummary as object);
    expect(counted).toContain('InsurerViolationReport');
    expect(
      counted.filter((t) => /Suspicion|TransactionMonitoring/.test(t)),
    ).toEqual([]);
    // And what the office wrote about the company names him no more.
    expect(await whereIs(NAME_IN_EVENT)).toEqual([]);
  });
});

describe('there is no other way in for the api’s role', () => {
  it('a temporary table of the same name is not read, and cannot be made', async () => {
    const made = await asAppRole(A, [
      `CREATE TEMP TABLE "DisposalBatch" (x int)`,
    ]);
    expect(made.error).toMatch(/permission denied to create temporary tables/);
    // Even made by somebody who can: the function reads the real tables.
    const id = randomUUID();
    const batchId = randomUUID();
    const answer = await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE TEMP TABLE "DisposalBatchItem" ON COMMIT DROP AS SELECT * FROM public."DisposalBatchItem" WHERE false`,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO pg_temp."DisposalBatchItem" ("id", "organizationId", "disposalBatchId", "customerId") VALUES ($1, $2, $3, $4)`,
        id,
        A,
        batchId,
        id,
      );
      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_org_id', '${A}', true)`,
      );
      const [row] = await tx.$queryRawUnsafe<{ answer: unknown }[]>(
        `SELECT "erase_under_rule"('CUSTOMER', $1) AS answer`,
        id,
      );
      return row.answer;
    });
    expect(answer).toEqual({ refused: 'NOT_FOUND' });
    // And no function of ours forgets to name them last.
    const open = await rawPrisma.$queryRawUnsafe<{ f: string }[]>(
      `SELECT p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('public', 'erasure_private') AND p.prosecdef
          AND NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%pg_temp')`,
    );
    expect(open).toEqual([]);
  });

  it.each([
    [
      'a ticket',
      `INSERT INTO "erasure_private"."ticket" VALUES (txid_current(), 'Customer', 'x')`,
    ],
    [
      'the private function',
      `SELECT "erasure_private"."overwrite_customer"('x', 'x')`,
    ],
    [
      'the restore function',
      `SELECT "erasure_private"."apply_again"('x', 'CUSTOMER', 'x')`,
    ],
    ['the triggers', `SET LOCAL session_replication_role = replica`],
  ])('%s is refused to it', async (_what, sql) => {
    const { error } = await asAppRole(A, [sql]);
    expect(error).toMatch(/permission denied|must be superuser/);
  });

  it('cannot write over a record, move an approval, or delete a row by hand', async () => {
    const id = await customerEnded(
      A,
      manager.userId,
      `بيد ${RUN}`,
      yearsAgo(7),
    );
    const batch = await approvedBatch([id]);
    const mandate = await rawPrisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT "id" FROM "RecordHistoryText" WHERE "organizationId" = $1 LIMIT 1`,
      A,
    );
    expect(mandate).toHaveLength(1);
    const statements: [string, RegExp][] = [
      [
        `UPDATE "Customer" SET "identityErasedAt" = now() WHERE "id" = '${id}'`,
        /./,
      ],
      [
        `UPDATE "Customer" SET "customerNumber" = 9999 WHERE "id" = '${id}'`,
        /./,
      ],
      [
        `UPDATE "DisposalBatch" SET "dpoApprovedAt" = now() - interval '30 days' WHERE "id" = '${batch.id}'`,
        /approval is a record/,
      ],
      [
        `UPDATE "DisposalBatchItem" SET "executedAt" = now() WHERE "id" = '${batch.items[0].id}'`,
        /./,
      ],
      [
        `UPDATE "RecordHistoryText" SET "textEnc" = NULL WHERE "id" = '${mandate[0].id}'`,
        /./,
      ],
      [`DELETE FROM "RecordHistoryText" WHERE "id" = '${mandate[0].id}'`, /./],
      [`DELETE FROM "ErasedRecord"`, /never deleted/],
      [
        `DELETE FROM "DisposalBatchItem" WHERE "id" = '${batch.items[0].id}'`,
        /./,
      ],
      [`UPDATE "AuditLogEntry" SET "afterValue" = '{}'`, /./],
      [`DELETE FROM "AuditLogEntry"`, /./],
    ];
    for (const [sql, message] of statements) {
      const { error } = await asAppRole(A, [`${sql} RETURNING 1`]);
      expect([sql, error]).toEqual([sql, expect.stringMatching(message)]);
    }
  });
});

describe('the nightly job', () => {
  it('erases what was approved and has waited, and leaves what has not', async () => {
    const [ripe, green] = await Promise.all([
      customerEnded(A, manager.userId, `ناضج ${RUN}`, yearsAgo(7)),
      customerEnded(A, manager.userId, `مبكر ${RUN}`, yearsAgo(7)),
    ]);
    const a = await approvedBatch([ripe]);
    const b = await approvedBatch([green]);
    await approvedDaysAgo(a.id, 8);
    const system = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: A, email: SYSTEM_ACCOUNT.email },
    });
    await app
      .get(OrgContextService)
      .runAs(A, () =>
        app.get(DisposalBatchService, { strict: false }).runDue(system.id),
      );
    const rows = await rawPrisma.customer.findMany({
      where: { id: { in: [ripe, green] } },
      select: { id: true, identityErasedAt: true },
    });
    const erased = new Map(
      rows.map((r) => [r.id, r.identityErasedAt !== null]),
    );
    expect([erased.get(ripe), erased.get(green)]).toEqual([true, false]);
    expect(
      (await ok<Batch>('get', `/disposal-batches/${b.id}`, officer)).status,
    ).toBe('DPO_APPROVED');
  });
});

/** Every row of the database that says his name, his number or his id — the earlier copy. */
async function copyOf(customerId: string): Promise<Map<string, unknown[]>> {
  const tables = await rawPrisma.$queryRawUnsafe<{ t: string }[]>(
    `SELECT DISTINCT "tbl" AS t FROM "erasure_private"."identity_column"`,
  );
  const copy = new Map<string, unknown[]>();
  for (const { t } of tables) {
    const rows = await rawPrisma.$queryRawUnsafe<{ j: unknown }[]>(
      `SELECT to_jsonb(x) AS j FROM "${t}" x WHERE position($1 IN x::text) > 0 OR x."id" = $1`,
      customerId,
    );
    if (rows.length > 0)
      copy.set(
        t,
        rows.map((r) => r.j),
      );
  }
  return copy;
}
/** The database as that copy had it: his rows as they were, and no trace that he was ever erased. */
async function putBack(
  copy: Map<string, unknown[]>,
  customerId: string,
): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    for (const [table, rows] of copy) {
      // A computed column is not written, by a restore either.
      const named = await tx.$queryRawUnsafe<{ c: string }[]>(
        `SELECT column_name AS c FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1 AND is_generated = 'NEVER'`,
        table,
      );
      const columns = named.map(({ c }) => `"${c}"`).join(', ');
      for (const row of rows) {
        await tx.$executeRawUnsafe(
          `DELETE FROM "${table}" WHERE "id" = $1`,
          (row as { id: string }).id,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO "${table}" (${columns}) SELECT ${columns} FROM jsonb_populate_record(NULL::"${table}", $1::jsonb)`,
          JSON.stringify(row),
        );
      }
    }
    await tx.$executeRawUnsafe(
      `DELETE FROM "ErasedRecord" WHERE "recordId" = $1`,
      customerId,
    );
  });
}
