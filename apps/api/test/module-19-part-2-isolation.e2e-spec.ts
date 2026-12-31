import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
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
  standUpCompany,
  standUpOffice,
  userIn,
  was201,
} from './utils/gate-fixture';
import {
  activate,
  GateJourney,
  inDays,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
} from './utils/gate-journey';
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';

/**
 * MODULE 19, PART 2 — THE ISOLATION PROOF OVER EVERY TABLE THIS PART ADDED, and what an erasure in an
 * office does and does not reach.
 *
 * TWO OFFICES, TWO COMPANIES. Office 1 and company A share one policy with a change, a paper, a receipt, a
 * draft and a renewal notice; office 2 and company B stand beside them. At the database, as the role
 * row-level security applies to; and with each policy taken away in turn, to show the zeros are its work.
 */

const RUN = runTag();
const TAG = `ZZ-M19P-${RUN}`;
const OFFICE_1 = `zz-m19p-o1-${RUN}`;
const OFFICE_2 = `zz-m19p-o2-${RUN}`;
const COMPANY_A = `zz-m19p-ca-${RUN}`;
const COMPANY_B = `zz-m19p-cb-${RUN}`;

/** Both sides read these; only the company reads the other two. */
const SHARED = [
  'GatePolicy',
  'GateDelivery',
  'GateDocument',
  'GateChange',
  'GateRenewalNotice',
] as const;
const COMPANY_ONLY = ['CompanyPolicyDraft', 'CompanyReceipt'] as const;

let app: INestApplication<App>;
let go: GateJourney;
let office: Actor;
let desk: Actor;
let officer: Actor;
let issuer: Actor;
let ledgerDir: string;
let policy: Awaited<ReturnType<GateJourney['received']>>;
let drafted: Awaited<ReturnType<GateJourney['accepted']>>;

const count = async (org: string, table: string) => {
  const { rows, error } = await asAppRole(org, [
    `SELECT count(*)::int AS n FROM "${table}"`,
  ]);
  expect(error, `${org} on ${table}`).toBeNull();
  return rows[0].n as number;
};
const asOwner = (sql: string, ...params: unknown[]) =>
  rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });

beforeAll(async () => {
  ledgerDir = await mkdtemp(join(tmpdir(), 'ibms-erased-gate-'));
  process.env.ERASURE_LEDGER_PATH = join(ledgerDir, 'erased.jsonl');
  app = await createTestApp();
  const first = await standUpOffice(OFFICE_1, `${TAG} 1`);
  await standUpOffice(OFFICE_2, `${TAG} 2`);
  const a = await standUpCompany(
    COMPANY_A,
    `شركة ألف للعزل ${RUN}`,
    `${TAG} A`,
  );
  await standUpCompany(COMPANY_B, `شركة باء للعزل ${RUN}`, `${TAG} B`);
  office = await userIn(app, OFFICE_1, first.roleId, 'm19p-o');
  await readyToTrade(OFFICE_1, office.userId);
  desk = await userIn(
    app,
    OFFICE_1,
    await roleWith(OFFICE_1, 'DESK', [
      'policy.read',
      'policy.check',
      'policy.deliver',
      'policy.all-owners.read',
      'customer.all-owners.read',
      'retention.dispose.nominate',
      'retention.archive.retrieve',
    ]),
    'm19p-d',
  );
  officer = await userIn(
    app,
    OFFICE_1,
    await roleWith(OFFICE_1, 'OFFICER', [
      'retention.dispose.approve',
      'retention.archive.retrieve',
    ]),
    'm19p-dpo',
  );
  const underwriter = await userIn(app, COMPANY_A, a.roleId, 'm19p-u');
  issuer = await userIn(app, COMPANY_A, a.roleId, 'm19p-i');
  go = new GateJourney({
    app,
    office,
    underwriter,
    issuer,
    insurerId: await linkedInsurer(OFFICE_1, `${TAG} insurer`, COMPANY_A),
    others: await otherInsurers(OFFICE_1),
    tag: TAG,
  });

  policy = await go.received();
  await activate(go, policy.policyId, desk);
  const asked = await go
    .post(`/policies/${policy.policyId}/cancellation`, office, {
      reason: 'باع العميل المركبة',
      basis: 'pro_rata',
      effectiveFrom: inDays(0),
    })
    .expect(was201);
  await go
    .post(
      `/company-gate/policies/${policy.gatePolicyId}/renewal-notices`,
      issuer,
      { wishesToRenew: false },
    )
    .expect(was201);
  await go
    .post(`/company-gate/policies/${policy.gatePolicyId}/receipts`, issuer, {
      amount: '10.000',
      receivedOn: inDays(0),
    })
    .expect(was201);
  await go
    .post(
      `/rfq-gate/endorsements/${(asked.body as { id: string }).id}/send`,
      office,
    )
    .expect(was201);
  drafted = await go.accepted();
  await go.fill(drafted);
}, 300_000);

afterAll(async () => {
  await rm(ledgerDir, { recursive: true, force: true });
  await removeGateFixture([OFFICE_1, OFFICE_2, COMPANY_A, COMPANY_B]);
  await app?.close();
}, 300_000);

describe('at the database, as the role the policies apply to', () => {
  it('every table added by this part forces row-level security', async () => {
    const rows = await rawPrisma.$queryRawUnsafe<
      { relname: string; on: boolean; forced: boolean }[]
    >(
      `SELECT relname, relrowsecurity AS "on", relforcerowsecurity AS "forced" FROM pg_class
        WHERE relkind = 'r' AND relname = ANY($1) ORDER BY 1`,
      [...SHARED, ...COMPANY_ONLY, 'RenewalStatement'],
    );
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => !r.on || !r.forced)).toEqual([]);
  });

  it('the two sides of a request read its rows; another office, another company and nobody at all read none', async () => {
    for (const table of SHARED) {
      expect(await count(COMPANY_A, table), table).toBeGreaterThan(0);
      expect(await count(OFFICE_1, table), table).toBe(
        await count(COMPANY_A, table),
      );
      expect(await count(OFFICE_2, table), table).toBe(0);
      expect(await count(COMPANY_B, table), table).toBe(0);
      const { rows } = await asAppRole(null, [
        `SELECT count(*)::int AS n FROM "${table}"`,
      ]);
      expect(rows[0].n, table).toBe(0);
    }
  });

  it('what the company has not issued yet, and what it wrote down as received, no office reads', async () => {
    for (const table of COMPANY_ONLY) {
      expect(await count(COMPANY_A, table), table).toBeGreaterThan(0);
      for (const other of [OFFICE_1, OFFICE_2, COMPANY_B]) {
        expect(await count(other, table), `${other} ${table}`).toBe(0);
      }
    }
  });

  it('a stranger writes on none of them, and neither side writes the other’s part', async () => {
    const id = policy.gatePolicyId;
    const attempt = async (org: string, sql: string) => {
      const { rows, error } = await asAppRole(org, [sql]);
      return error === null ? rows.length : 'refused';
    };
    for (const org of [OFFICE_2, COMPANY_B]) {
      expect(
        await attempt(
          org,
          `UPDATE "GatePolicy" SET "returnedAt" = now(), "returnedByName" = 'x', "returnReason" = 'planted by a stranger' WHERE id = '${id}' RETURNING id`,
        ),
        org,
      ).toBe(0);
      expect(
        await attempt(
          org,
          `INSERT INTO "CompanyReceipt" ("id","organizationId","gatePolicyId","amount","receivedOn","recordedByUserId") VALUES (gen_random_uuid(), '${COMPANY_A}', '${id}', 1, current_date, '${issuer.userId}') RETURNING id`,
        ),
        org,
      ).toBe('refused');
    }
    // The company does not say «the office received it», and the office does not issue.
    expect([0, 'refused']).toContain(
      await attempt(
        COMPANY_A,
        `UPDATE "GatePolicy" SET "acceptedAt" = now() WHERE id = '${id}' RETURNING id`,
      ),
    );
    const columns = `"officeOrganizationId","companyOrganizationId","gateRequestId"`;
    expect(
      await attempt(
        OFFICE_1,
        `INSERT INTO "GateRenewalNotice" ("id",${columns},"gatePolicyId","wishesToRenew","sentByUserId","sentByName") VALUES (gen_random_uuid(),'${OFFICE_1}','${COMPANY_A}','${policy.requestId}','${id}',false,'${office.userId}','x') RETURNING id`,
      ),
    ).toBe('refused');
    // Neither side takes a row away, or edits what the company stated.
    for (const org of [OFFICE_1, COMPANY_A]) {
      expect([0, 'refused']).toContain(
        await attempt(
          org,
          `DELETE FROM "GatePolicy" WHERE id = '${id}' RETURNING id`,
        ),
      );
      expect([0, 'refused']).toContain(
        await attempt(
          org,
          `UPDATE "GatePolicy" SET "premium" = 1 WHERE id = '${id}' RETURNING id`,
        ),
      );
    }
    expect(
      await rawPrisma.gatePolicy.findUniqueOrThrow({
        where: { id },
        select: { premium: true, returnedAt: true },
      }),
    ).toMatchObject({ returnedAt: null });
  });

  it('the zeros are the policies’ work: with one taken away, the stranger reads the row', async () => {
    for (const table of [...SHARED, ...COMPANY_ONLY]) {
      const seen = await rawPrisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(
            `CREATE POLICY "planted_open" ON "${table}" FOR SELECT USING (true)`,
          );
          await tx.$executeRawUnsafe(`SET LOCAL ROLE ibms_app`);
          await tx.$executeRawUnsafe(
            `SELECT set_config('app.current_org_id', '${COMPANY_B}', true)`,
          );
          const [row] = await tx.$queryRawUnsafe<{ n: number }[]>(
            `SELECT count(*)::int AS n FROM "${table}" WHERE ${
              table.startsWith('Gate')
                ? `"companyOrganizationId"`
                : `"organizationId"`
            } = '${COMPANY_A}'`,
          );
          throw Object.assign(new Error('__rollback__'), { n: row.n });
        })
        .catch((err: unknown) => {
          if ((err as Error).message !== '__rollback__') throw err;
          return (err as { n: number }).n;
        });
      expect(seen, table).toBeGreaterThan(0);
      expect(await count(COMPANY_B, table), table).toBe(0);
    }
  });

  it('no policy of an existing tenant table was widened for the portal', async () => {
    const rows = await rawPrisma.$queryRawUnsafe<{ tablename: string }[]>(
      `SELECT tablename FROM pg_policies WHERE schemaname = 'public' AND tablename NOT LIKE 'Gate%'
         AND (coalesce(qual,'') || coalesce(with_check,'')) ~ 'officeOrganizationId|companyOrganizationId|gate_current_org'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('a customer who left: blocked, then erased, in the office', () => {
  const SIX_YEARS = new Date(Date.now() - 6.2 * 365 * 86_400_000);

  it('while he is blocked nothing new of his reaches the company, and what it holds stays readable to it', async () => {
    await asOwner(
      `UPDATE "Policy" SET "status" = 'EXPIRED', "inceptionDate" = $2::timestamp, "expiryDate" = $3::timestamp WHERE id = $1`,
      policy.policyId,
      new Date(SIX_YEARS.getTime() - 365 * 86_400_000),
      SIX_YEARS,
    );
    // Nothing of his is left open: no money, no request, no change.
    await asOwner(
      `UPDATE "Invoice" SET "status" = 'REMITTED' WHERE "policyId" = $1`,
      policy.policyId,
    );
    await asOwner(
      `UPDATE "Endorsement" SET "status" = 'CLIENT_NOTIFIED' WHERE "policyId" = $1`,
      policy.policyId,
    );
    await rawPrisma.$queryRawUnsafe(
      `SELECT "refresh_customer_blocks"($1)`,
      OFFICE_1,
    );
    const { blockedOn } = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: policy.customerId },
      select: { blockedOn: true },
    });
    expect(blockedOn).not.toBeNull();
    const refused = await go.get(
      `/rfq-gate/office-policies/${policy.policyId}`,
      office,
    );
    expect((refused.body as { code: string }).code).toBe('RECORD_IS_BLOCKED');
    const returned = await go.post(
      `/rfq-gate/policies/${policy.gatePolicyId}/return`,
      office,
      { reason: 'محاولة على عميل محجوب' },
    );
    expect((returned.body as { code: string }).code).toBe(
      'BLOCKED_RECORD_IS_NOT_CHANGED',
    );
    const mine = await go.get('/company-gate/policies', issuer).expect(200);
    expect(JSON.stringify(mine.body)).toContain(policy.gatePolicyId);
    expect(JSON.stringify(mine.body)).not.toMatch(/blocked|محجوب/i);
  });

  it('the erasure does not reach the company’s own record, the office reads none of it, and nothing it counts names it', async () => {
    for (const recordCategory of [
      'CustomerFile',
      'KYCRecord',
      'AmlOperation',
      'InsuranceContract',
      // Module 9: every invoiced policy has its commission, so its record has a period of its own.
      'CommissionLedgerEntry',
      'InsuranceApplication',
      'Correspondence',
      'Complaint',
      'Mandate',
    ]) {
      await rawPrisma.retentionScheduleItem.create({
        data: {
          organizationId: OFFICE_1,
          recordCategory,
          retentionPeriodMonths: 60,
          confirmedByLegalCounselAt: new Date(),
          confirmedByLegalCounselByUserId: desk.userId,
        },
      });
    }
    await request(app.getHttpServer())
      .post('/auth/step-up')
      .set(bearer(officer.accessToken))
      .send({
        password: PROVIDER_E2E_PASSWORD,
        code: await freshTotp(
          (officer as Actor & { totpSecret: string }).totpSecret,
        ),
      })
      .expect(200);
    const before = await rawPrisma.gatePolicy.findUniqueOrThrow({
      where: { id: policy.gatePolicyId },
      select: { parties: true, policyNumber: true, exclusions: true },
    });
    const request0 = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { id: policy.requestId },
      select: { customerName: true, formBoxes: true },
    });
    expect(request0.customerName).toBe(policy.customerName);

    const made = await go.post('/disposal-batches', desk, {
      customerIds: [policy.customerId],
    });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { id: batchId } = made.body as { id: string };
    await go
      .post(`/disposal-batches/${batchId}/manager-approve`, desk)
      .expect(was201);
    await go
      .post(`/disposal-batches/${batchId}/dpo-approve`, officer)
      .expect(was201);
    await asOwner(
      `UPDATE "DisposalBatch" SET "dpoApprovedAt" = $2::timestamp WHERE id = $1`,
      batchId,
      new Date(Date.now() - 7.1 * 86_400_000),
    );
    const done = await go.post(`/disposal-batches/${batchId}/execute`, officer);
    expect(done.body, JSON.stringify(done.body)).toMatchObject({
      status: 'EXECUTED',
      items: [{ state: 'ERASED' }],
    });

    // The office: his name is gone from its rows, and the shared ones are closed to it.
    const customer = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: policy.customerId },
      select: { legalName: true },
    });
    expect(customer.legalName).toBe('عميل مُحيت بياناته');
    for (const table of SHARED) {
      const mine = await asAppRole(OFFICE_1, [
        `SELECT count(*)::int AS n FROM "${table}" WHERE "gateRequestId" = '${policy.requestId}'`,
      ]);
      expect(mine.rows[0].n, `the office on ${table}`).toBe(0);
      const theirs = await asAppRole(COMPANY_A, [
        `SELECT count(*)::int AS n FROM "${table}" WHERE "gateRequestId" = '${policy.requestId}'`,
      ]);
      expect(theirs.rows[0].n, `the company on ${table}`).toBeGreaterThan(0);
    }
    // The company: word for word what it held.
    expect(
      await rawPrisma.gatePolicy.findUniqueOrThrow({
        where: { id: policy.gatePolicyId },
        select: { parties: true, policyNumber: true, exclusions: true },
      }),
    ).toEqual(before);
    expect(
      await rawPrisma.gateRequest.findUniqueOrThrow({
        where: { id: policy.requestId },
        select: { customerName: true, formBoxes: true },
      }),
    ).toEqual(request0);
    const opened = await go
      .get(`/company-gate/requests/${policy.requestId}`, issuer)
      .expect(200);
    expect(JSON.stringify(opened.body)).toContain(policy.customerName);

    // The certificate counts what this office erased, and claims nothing about the company's copy.
    const item = await rawPrisma.disposalBatchItem.findFirstOrThrow({
      where: { disposalBatchId: batchId },
    });
    expect(JSON.stringify(item)).not.toMatch(
      /Gate|CompanyReceipt|CompanyPolicyDraft/,
    );
  });

  it('the list outside the database applied again leaves the company’s record as it is', async () => {
    const { lines } = readLedger(
      await readFile(process.env.ERASURE_LEDGER_PATH as string, 'utf8'),
    );
    expect(lines).toContainEqual(
      expect.objectContaining({ recordId: policy.customerId }),
    );
    await reapplyErasures(rawPrisma, lines);
    const kept = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { id: policy.requestId },
      select: { customerName: true, officeErasedAt: true },
    });
    expect(kept.customerName).toBe(policy.customerName);
    expect(kept.officeErasedAt).not.toBeNull();
  });

  it('nothing the office does afterwards reaches the company under his name', async () => {
    const late = await go.post(
      `/company-gate/policies/${policy.gatePolicyId}/renewal-notices`,
      issuer,
      { wishesToRenew: false },
    );
    // The company's own act on its own record goes on; nothing tells it, and nothing lands.
    expect(JSON.stringify(late.body)).not.toMatch(/erased|مُحي/i);
    expect(
      await rawPrisma.renewalInsurerNotice.count({
        where: { organizationId: OFFICE_1 },
      }),
    ).toBe(0);
  });
});
