import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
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
import { nationalNumber } from './utils/national-number';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { DisposalBatchService } from '../src/modules/pdpl/disposal-batch.service';
import { RecordDeletionService } from '../src/modules/record-life/record-deletion.service';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import {
  ErasedMeanwhile,
  OfficeExportRepository,
} from '../src/repositories/office-export.repository';

/**
 * MODULE 18, LEFT FROM MODULE 11 — THREE THINGS, ONE TEST EACH, OVER HTTP AND AT THE DATABASE:
 *
 *   OWNER DECISION 242/1  a lead who never became a customer is offered for erasure after the office's
 *                         own period, and erased by the same batch, the same two people, the same seven
 *                         days and the same function as a customer
 *   OWNER DECISION 242/3  the office's own copy: its file is deleted the night its period ends, and
 *                         the line stays
 *   item 9                «حدِّث القائمة الآن»: the list of blocked files written now instead of at night
 *
 * And what an independent review found in the first two, each with its own assertion: an erased lead
 * leaves the office's copies too, the old trail is counted and not assumed, a lead never becomes a
 * customer while he is being erased or after, an order of a court that names nobody stops the
 * erasure itself, and the last day of a copy is written once.
 *
 * Offices of its own. A clock is moved by writing the date as the database's owner with the triggers
 * off, which the api's role cannot do.
 */
const RUN = runTag();
const A = `zz-m18a-a-${RUN}`;
const B = `zz-m18a-b-${RUN}`;
const DAY_MS = 86_400_000;
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';
const ERASED_NAME = 'عميل مُحيت بياناته';

type Person = Actor & { totpSecret: string };
let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let manager: Person;
let officer: Person;
let clerk: Person; // reads leads and customers and holds nothing of this module
let seller: Person; // registers customers, from a prospect file of his own
let managerB: Person;
let ledgerDir: string;

type Method = 'get' | 'post' | 'patch';
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
function call(method: Method, path: string, as: Actor, body?: object) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: Method,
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
  method: Method,
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, codeOf(res)]).toEqual([status, code]);
}
async function stepUp(as: Person): Promise<void> {
  await http()
    .post('/auth/step-up')
    .set(bearer(as.accessToken))
    .send({
      password: PROVIDER_E2E_PASSWORD,
      code: await freshTotp(as.totpSecret),
    })
    .expect(200);
}

/** A date moved by the owner of the database, triggers off. Nothing the api's role can do. */
async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}
/** What the api's own role is answered, inside a transaction that is thrown away. */
async function asked(org: string, kase: string, id: string) {
  const { rows, error } = await asAppRole(org, [
    `SELECT "erase_under_rule"('${kase}', '${id}') AS answer`,
  ]);
  if (error) throw new Error(error);
  return rows[0].answer as { erased?: boolean; refused?: string };
}
const ago = (days: number, minutes = 0) =>
  new Date(Date.now() - days * DAY_MS - minutes * 60_000);
/** `months` calendar months before now, then `days` further back (negative: nearer to now). */
const monthsAgo = (months: number, days: number) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  return new Date(d.getTime() - days * DAY_MS);
};
const system = (org: string) =>
  rawPrisma.user.findFirstOrThrow({
    where: { organizationId: org, email: SYSTEM_ACCOUNT.email },
  });

beforeAll(async () => {
  ledgerDir = await mkdtemp(join(tmpdir(), 'ibms-erased-m18a-'));
  process.env.ERASURE_LEDGER_PATH = join(ledgerDir, 'erased.jsonl');
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const MANAGER = [
    'retention.dispose.nominate',
    'retention.archive.retrieve',
    'office-data.export',
    'lead.list.read',
    'customer.read',
  ];
  manager = (await userIn(
    app,
    A,
    await roleWith(A, 'M18A_MANAGER', MANAGER),
    'm18am',
  )) as Person;
  officer = (await userIn(
    app,
    A,
    await roleWith(A, 'M18A_OFFICER', ['retention.dispose.approve']),
    'm18ao',
  )) as Person;
  clerk = (await userIn(
    app,
    A,
    await roleWith(A, 'M18A_CLERK', ['lead.list.read', 'customer.read']),
    'm18ac',
  )) as Person;
  seller = (await userIn(
    app,
    A,
    await roleWith(A, 'M18A_SELLER', ['customer.create', 'customer.read']),
    'm18as',
  )) as Person;
  managerB = (await userIn(
    app,
    B,
    await roleWith(B, 'M18A_MANAGER', MANAGER),
    'm18ab',
  )) as Person;
  for (const [org, by] of [
    [A, manager],
    [B, managerB],
  ] as const) {
    await rawPrisma.retentionScheduleItem.createMany({
      data: ['CustomerFile', 'Complaint', 'InsuranceContract'].map((c) => ({
        organizationId: org,
        recordCategory: c,
        retentionPeriodMonths: 60,
        confirmedByLegalCounselAt: new Date(),
        confirmedByLegalCounselByUserId: by.userId,
      })),
    });
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: org,
          createdByUserId: by.userId,
          effectiveFrom: new Date(Date.now() - 365 * DAY_MS),
        };
      }),
    });
  }
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
  await rm(ledgerDir, { recursive: true, force: true });
}, 120_000);

// ─────────────────────────────────────────────────────────────────────────────────────────────
// OWNER DECISION 242/1
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface DueLead {
  leadId: string;
  fullName: string;
  lastContactOn: string;
}
interface Batch {
  id: string;
  status: string;
  runsAt: string | null;
  items: {
    id: string;
    kind: string;
    customerId: string | null;
    customerNumber: number | null;
    customerName: string | null;
    leadId: string | null;
    leadName: string | null;
    state: string;
  }[];
}

let leads = 0;
/** A lead of `org` whose last contact was `lastContact`. */
async function leadIn(
  org: string,
  ownerUserId: string,
  what: string,
  lastContact: Date,
): Promise<{ id: string; name: string; phone: string; email: string }> {
  leads += 1;
  const name = `${what} ${RUN}`;
  const phone = `+96279${String(1_000_000 + leads).slice(-7)}`;
  const email = `lead-${leads}-${RUN}@ibms.test`;
  const lead = await rawPrisma.lead.create({
    data: {
      organizationId: org,
      fullName: name,
      source: 'referral',
      ownerUserId,
      contactPhone: phone,
      contactEmail: email,
      firstContactAt: lastContact,
      createdAt: lastContact,
    },
  });
  return { id: lead.id, name, phone, email };
}
const dueLeads = async (as: Actor) =>
  (await ok<DueLead[]>('get', '/disposal-batches/due-leads', as)).map(
    (l) => l.leadId,
  );
async function approvedLeadBatch(leadIds: string[]): Promise<Batch> {
  const batch = await ok<Batch>('post', '/disposal-batches', manager, {
    leadIds,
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

/** The office's own period from its beginning: six months, not the year it was given. With the
 * triggers off, so that it is the chain's first link and not a change of today. */
const sixMonthsInOfficeA = () =>
  rawPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.$executeRaw`UPDATE "SlaPolicy" SET "durationValue" = 6, "durationUnit" = 'MONTHS'
      WHERE "organizationId" = ${A} AND "policyCode" = 'SLA-LEAD-ERASURE-OFFER'`;
  });
/** The prospect file opened for a lead, as old as he is. */
const prospectOf = (leadId: string, ownerUserId: string, at: Date) =>
  rawPrisma.prospect.create({
    data: {
      organizationId: A,
      leadId,
      companyName: `شركة ${RUN}`,
      salesOwnerUserId: ownerUserId,
      createdAt: at,
      updatedAt: at,
    },
  });
/** A row of the old trail, written before texts left it, that says `said` about `entityId`. */
const oldTrailRow = (entityType: string, entityId: string, said: string) =>
  rawPrisma.auditLogEntry.create({
    data: {
      organizationId: A,
      userId: manager.userId,
      action: 'CREATE',
      entityType,
      entityId,
      // A row of before module 11, dated as one: a text in a row of today is a fault.
      occurredAt: new Date('2026-01-05'),
      afterValue: { fullName: said },
    },
  });

describe('a lead who never became a customer (owner decision 242/1)', () => {
  it('is offered after the office’s own period unless something stops it, and is erased by the same batch, the same two people and the same seven days', async () => {
    await sixMonthsInOfficeA();
    expect(
      await rawPrisma.slaPolicy.count({
        where: {
          organizationId: A,
          policyCode: 'SLA-LEAD-ERASURE-OFFER',
          status: 'ACTIVE',
          durationValue: 6,
          durationUnit: 'MONTHS',
        },
      }),
    ).toBe(1);

    const old = monthsAgo(6, 3);
    const victim = await leadIn(A, manager.userId, 'قديم المزروع', old);
    const inside = await leadIn(A, manager.userId, 'حديث', monthsAgo(6, -3));
    const timed = await leadIn(A, manager.userId, 'مهلة جارية', old);
    const handed = await leadIn(A, manager.userId, 'تسليم معلّق', old);
    const became = await leadIn(A, manager.userId, 'صار عميلاً', old);
    const samePerson = await leadIn(A, manager.userId, 'شخص واحد', old);
    const nightly = await leadIn(A, manager.userId, 'ليلي', old);
    // The other office kept the year it was given: the same age is not offered there.
    const elsewhere = await leadIn(
      B,
      managerB.userId,
      'مكتب آخر',
      monthsAgo(12, 3),
    );
    const sameAgeElsewhere = await leadIn(
      B,
      managerB.userId,
      'مكتب آخر، ستة أشهر',
      old,
    );

    // Something still running in his name: a deadline being counted …
    const timer = await rawPrisma.slaTimer.create({
      data: {
        organizationId: A,
        entityType: 'Lead',
        entityId: timed.id,
        workflowName: 'lead_first_contact',
        dueAt: new Date(Date.now() + DAY_MS),
      },
    });
    // … or a hand-over his new employee has not acknowledged.
    await rawPrisma.ownerTransfer.create({
      data: {
        organizationId: A,
        recordKind: 'LEAD',
        recordId: handed.id,
        fromUserId: manager.userId,
        toUserId: clerk.userId,
        transferredByUserId: manager.userId,
        reason: REASON,
        at: old,
      },
    });
    // He became a customer: his file follows the customer's own rule.
    const prospect = await rawPrisma.prospect.create({
      data: {
        organizationId: A,
        leadId: became.id,
        companyName: `شركة ${RUN}`,
        salesOwnerUserId: manager.userId,
        createdAt: old,
        updatedAt: old,
      },
    });
    await rawPrisma.customer.create({
      data: {
        organizationId: A,
        customerType: 'INDIVIDUAL',
        legalName: became.name,
        ownerUserId: manager.userId,
        prospectId: prospect.id,
      },
    });

    // ── who is offered ────────────────────────────────────────────────────────────────────
    await call('get', '/disposal-batches/due-leads', clerk).expect(403);
    const offered = await ok<DueLead[]>(
      'get',
      '/disposal-batches/due-leads',
      manager,
    );
    const mine = [victim, inside, timed, handed, became, samePerson, nightly];
    expect(
      mine
        .filter((l) => offered.some((o) => o.leadId === l.id))
        .map((l) => l.name),
    ).toEqual([victim.name, samePerson.name, nightly.name]);
    // The name and the office's day of the last contact, and nothing of another office.
    expect(offered.find((o) => o.leadId === victim.id)).toEqual({
      leadId: victim.id,
      fullName: victim.name,
      lastContactOn: todayInJordan(old).toISOString().slice(0, 10),
    });
    expect(offered.map((o) => o.leadId)).not.toContain(elsewhere.id);
    expect(await dueLeads(managerB)).toEqual([elsewhere.id]);
    expect(await dueLeads(managerB)).not.toContain(sameAgeElsewhere.id);
    // The customers' list is the customers': no lead is in it.
    expect(
      await ok<unknown[]>('get', '/disposal-batches/due', manager),
    ).toEqual([]);

    // Whoever is not offered cannot be named, and no reason is said of him.
    for (const notOffered of [inside, timed, handed, became, elsewhere]) {
      await refused(
        'post',
        '/disposal-batches',
        manager,
        { leadIds: [victim.id, notOffered.id] },
        422,
        'LEAD_NOT_DUE_FOR_ERASURE',
      );
    }
    for (const [lead, standing] of [
      [inside, 'NOT_DUE'],
      [timed, 'OPEN'],
      [handed, 'OPEN'],
      [became, 'BECAME_CUSTOMER'],
      [victim, 'DUE'],
    ] as const) {
      const [row] = await rawPrisma.$queryRawUnsafe<{ standing: string }[]>(
        `SELECT "standing" FROM "lead_erasure_standing"($1, $2)`,
        A,
        lead.id,
      );
      expect([lead.name, row.standing]).toEqual([lead.name, standing]);
    }
    // The deadline was met: he is offered now.
    await rawPrisma.slaTimer.update({
      where: { id: timer.id },
      data: { resolvedAt: new Date() },
    });
    expect(await dueLeads(manager)).toContain(timed.id);

    // ── an order of a court ───────────────────────────────────────────────────────────────
    // One on a kind of record a lead has none of stops no lead …
    const complaints = await rawPrisma.retentionScheduleItem.findFirstOrThrow({
      where: { organizationId: A, recordCategory: 'Complaint' },
    });
    const onAKind = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        retentionScheduleItemId: complaints.id,
        scope: 'شكاوى مطلوبة',
        reason: REASON,
        nextReviewDueAt: new Date(),
      },
    });
    expect(await dueLeads(manager)).toContain(victim.id);
    // … and one that names nobody and no kind stops every one of them.
    const onEveryone = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        scope: 'كل سجلات المكتب',
        reason: REASON,
        nextReviewDueAt: new Date(),
      },
    });
    expect(await dueLeads(manager)).toEqual([]);
    await refused(
      'post',
      '/disposal-batches',
      manager,
      { leadIds: [victim.id] },
      422,
      'LEAD_NOT_DUE_FOR_ERASURE',
    );
    // The other office has its own courts.
    expect(await dueLeads(managerB)).toEqual([elsewhere.id]);
    await rawPrisma.legalHold.updateMany({
      where: { id: { in: [onAKind.id, onEveryone.id] } },
      data: { releasedAt: new Date() },
    });
    expect(await dueLeads(manager)).toContain(victim.id);

    // ── the same batch, the same two people, the same seven days ──────────────────────────
    let batch = await ok<Batch>('post', '/disposal-batches', manager, {
      leadIds: [victim.id],
    });
    expect(batch.items).toEqual([
      expect.objectContaining({
        kind: 'LEAD',
        leadId: victim.id,
        leadName: victim.name,
        customerId: null,
        customerNumber: null,
        customerName: null,
        state: 'OPEN',
      }),
    ]);
    const item = batch.items[0].id;
    // Named once: he left the list, and a second batch may not name him.
    expect(await dueLeads(manager)).not.toContain(victim.id);
    await refused(
      'post',
      '/disposal-batches',
      manager,
      { leadIds: [victim.id] },
      409,
      'DISPOSAL_RECORD_ALREADY_NAMED',
    );
    expect(await asked(A, 'LEAD', item)).toEqual({ refused: 'NOT_APPROVED' });

    await stepUp(officer);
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
    expect(await asked(A, 'LEAD', item)).toEqual({ refused: 'WAITING_PERIOD' });
    expect(await asked(B, 'LEAD', item)).toEqual({ refused: 'NOT_FOUND' });
    expect(
      await rawPrisma.lead.findUniqueOrThrow({ where: { id: victim.id } }),
    ).toMatchObject({ fullName: victim.name, identityErasedAt: null });

    // ── the person who approved is not the person who named him, whatever the row says ────
    const one = await approvedLeadBatch([samePerson.id]);
    await approvedDaysAgo(one.id, 30);
    await expect(
      asOwner(
        `UPDATE "DisposalBatch" SET "dpoApprovedByUserId" = "nominatedByUserId" WHERE "id" = $1`,
        one.id,
      ),
    ).rejects.toThrow(/DisposalBatch_maker_checker_distinct/);
    await asOwner(
      `UPDATE "DisposalBatch" SET "dpoApprovedByUserId" = "nominatedByUserId", "combinedDutyActId" = 'none' WHERE "id" = $1`,
      one.id,
    );
    expect(await asked(A, 'LEAD', one.items[0].id)).toEqual({
      refused: 'SAME_PERSON',
    });

    // Ten minutes past them.
    await approvedDaysAgo(batch.id, 7, 10);
    // A lead's line is not a customer's line, even approved and waited for.
    expect(await asked(A, 'CUSTOMER', item)).toEqual({ refused: 'NOT_FOUND' });
    const done = await ok<Batch>(
      'post',
      `/disposal-batches/${batch.id}/execute`,
      officer,
    );
    expect(done.status).toBe('EXECUTED');
    expect(done.items[0]).toMatchObject({
      kind: 'LEAD',
      leadId: victim.id,
      leadName: null,
      state: 'ERASED',
    });

    // ── afterwards ────────────────────────────────────────────────────────────────────────
    const row = await rawPrisma.lead.findUniqueOrThrow({
      where: { id: victim.id },
    });
    expect(row).toMatchObject({
      fullName: ERASED_NAME,
      contactPhone: null,
      contactEmail: null,
    });
    expect(row.identityErasedAt).not.toBeNull();
    for (const planted of [victim.name, victim.phone, victim.email]) {
      const [{ n }] = await rawPrisma.$queryRawUnsafe<{ n: bigint }[]>(
        `SELECT count(*) AS n FROM "Lead" x WHERE position($1 IN x::text) > 0`,
        planted,
      );
      expect([planted, Number(n)]).toEqual([planted, 0]);
    }
    // The list kept outside the database carries him, by kind.
    expect(
      await rawPrisma.erasedRecord.findMany({
        where: { recordId: victim.id },
        select: { kind: true, organizationId: true },
      }),
    ).toEqual([{ kind: 'LEAD', organizationId: A }]);
    const ledger = (await readFile(process.env.ERASURE_LEDGER_PATH!, 'utf8'))
      .split('\n')
      .filter((line) => line.includes(victim.id))
      .map((line) => JSON.parse(line) as { kind: string });
    expect(ledger.map((l) => l.kind)).toEqual(['LEAD']);
    // A second run does nothing, and says so.
    expect(await asked(A, 'LEAD', item)).toEqual({ refused: 'ALREADY_DONE' });
    // Nothing writes on him again: the database refuses it.
    const rewrite = await asAppRole(A, [
      `UPDATE "Lead" SET "fullName" = 'x' WHERE "id" = '${victim.id}' RETURNING 1`,
    ]);
    expect(rewrite.error).toMatch(
      /the identity was erased and nothing is written on this record again/,
    );
    // … and nobody but the erasure says of a living lead that he was erased.
    const pretend = await asAppRole(A, [
      `UPDATE "Lead" SET "identityErasedAt" = now() WHERE "id" = '${inside.id}' RETURNING 1`,
    ]);
    expect(pretend.error).toMatch(
      /only the erasure says that an identity was erased/,
    );
    // He left the leads' list and the search, and his address answers as nobody's.
    const listed = await ok<{ items: { id: string }[] }>(
      'get',
      `/leads?pageSize=100`,
      manager,
    );
    const ids = listed.items.map((l) => l.id);
    expect(ids).toContain(inside.id);
    expect(ids).not.toContain(victim.id);
    await call('get', `/leads/${inside.id}`, manager).expect(200);
    await call('get', `/leads/${victim.id}`, manager).expect(404);
    expect(await dueLeads(manager)).not.toContain(victim.id);

    // ── the nightly job runs a lead's line as it runs a customer's ────────────────────────
    const ripe = await approvedLeadBatch([nightly.id]);
    const green = await approvedLeadBatch([timed.id]);
    await approvedDaysAgo(ripe.id, 8);
    const by = await system(A);
    await app
      .get(OrgContextService)
      .runAs(A, () =>
        app.get(DisposalBatchService, { strict: false }).runDue(by.id),
      );
    const after = await rawPrisma.lead.findMany({
      where: { id: { in: [nightly.id, timed.id] } },
      select: { id: true, identityErasedAt: true },
    });
    const erased = new Map(
      after.map((l) => [l.id, l.identityErasedAt !== null]),
    );
    expect([erased.get(nightly.id), erased.get(timed.id)]).toEqual([
      true,
      false,
    ]);
    expect(
      (await ok<Batch>('get', `/disposal-batches/${green.id}`, officer)).status,
    ).toBe('DPO_APPROVED');
  }, 180_000);

  it('is stopped at the erasure itself by an order of a court that names nobody, takes the office’s copies with him, has the old trail counted, and never becomes a customer afterwards', async () => {
    await sixMonthsInOfficeA();
    await stepUp(officer);
    const old = monthsAgo(6, 3);
    const victim = await leadIn(A, seller.userId, 'مراجعة المزروع', old);
    const living = await leadIn(A, seller.userId, 'باقٍ', new Date());
    const hisFile = await prospectOf(victim.id, seller.userId, old);
    const livingFile = await prospectOf(living.id, seller.userId, new Date());
    const consent = await rawPrisma.consentRecord.create({
      data: {
        organizationId: A,
        leadId: victim.id,
        purpose: 'MARKETING',
        isMarketing: true,
        granted: true,
        consentTextVersion: 'v1',
        createdAt: old,
      },
    });
    // The old trail says his name three times on records of his own — himself, his prospect file,
    // his consent — once on a record that is not his, and once says nothing of him.
    await oldTrailRow('Lead', victim.id, victim.name);
    await oldTrailRow('Prospect', hisFile.id, `جهة الاتصال ${victim.name}`);
    await oldTrailRow('ConsentRecord', consent.id, victim.name);
    await oldTrailRow('Lead', living.id, victim.name);
    await oldTrailRow('Lead', victim.id, 'لا اسم هنا');

    // A copy of the office's data taken while he is in it, and one still being made.
    const before = await taken(manager, `نسخة قبل المحو ${RUN}`);
    expect(before.state).toBe('FINISHED');
    await stepUp(manager);
    expect((await download(before, manager)).status).toBe(200);
    const running = await rawPrisma.officeDataExport.create({
      data: {
        organizationId: A,
        format: 'CSV',
        reason: REASON,
        contents: {},
        availableUntil: new Date(Date.now() + DAY_MS),
        requestedByUserId: manager.userId,
      },
    });
    const repo = app.get(OfficeExportRepository, { strict: false });
    const inOffice = <T>(work: () => Promise<T>) =>
      app.get(OrgContextService).runAs(A, work);
    const part = (position: number) => ({
      exportId: running.id,
      position,
      title: 'DATA',
      fileName: `x-${position}.zip`,
      contentType: 'application/zip',
      bytes: Buffer.from('sealed'),
      encryptionKeyId: 'k',
      uploadedByUserId: manager.userId,
    });
    const atStart = await inOffice(() => repo.erasedIdentities());
    // Nobody was erased since it began: its first part is written.
    await inOffice(() => repo.addPart(part(1), atStart));
    expect(await sealedBytes(running.id)).toEqual([6]);

    const batch = await approvedLeadBatch([victim.id]);
    const item = batch.items[0].id;
    await approvedDaysAgo(batch.id, 8);

    // ── an order of a court that names nobody, written after both approvals ───────────────
    const hold = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        scope: 'كل سجلات المكتب',
        reason: REASON,
        nextReviewDueAt: new Date(),
      },
    });
    expect(await asked(A, 'LEAD', item)).toEqual({ refused: 'COURT_HOLD' });
    const held = await ok<Batch>(
      'post',
      `/disposal-batches/${batch.id}/execute`,
      officer,
    );
    expect([held.status, held.items[0].state]).toEqual([
      'DPO_APPROVED',
      'OPEN',
    ]);
    expect(
      await rawPrisma.lead.findUniqueOrThrow({ where: { id: victim.id } }),
    ).toMatchObject({ fullName: victim.name, identityErasedAt: null });
    await rawPrisma.legalHold.update({
      where: { id: hold.id },
      data: { releasedAt: new Date() },
    });

    const done = await ok<
      Batch & { items: { oldAuditRowsRemaining: number }[] }
    >('post', `/disposal-batches/${batch.id}/execute`, officer);
    expect(done.status).toBe('EXECUTED');

    // ── the old trail is counted, over the records that are his own ───────────────────────
    expect(done.items[0]).toMatchObject({
      state: 'ERASED',
      oldAuditRowsRemaining: 3,
    });
    // Told to the approver alone.
    const seen = await ok<{
      items: { oldAuditRowsRemaining: number | null }[];
    }>('get', `/disposal-batches/${batch.id}`, manager);
    expect(seen.items[0].oldAuditRowsRemaining).toBeNull();

    // ── the copies ────────────────────────────────────────────────────────────────────────
    const emptied = await sealedBytes(before.id);
    expect(emptied.length).toBe(before.parts.length);
    expect(emptied.every((n) => n === 0)).toBe(true);
    expect(
      (await copies(manager)).find((c) => c.id === before.id),
    ).toMatchObject({
      emptiedByErasure: true,
      available: false,
      fileDeletedOn: null,
    });
    await refused(
      'get',
      `/office-data-exports/${before.id}/parts/${before.parts[0].id}`,
      manager,
      undefined,
      422,
      'OFFICE_EXPORT_EMPTIED_BY_ERASURE',
    );
    // The copy that was being made: what it had written is emptied, and it writes nothing more.
    expect(await sealedBytes(running.id)).toEqual([0]);
    await expect(
      inOffice(() => repo.addPart(part(2), atStart)),
    ).rejects.toThrow(ErasedMeanwhile);
    await expect(
      inOffice(() =>
        repo.finish(
          running.id,
          { areas: [], files: { listed: 0, handedOver: 0 } },
          atStart,
        ),
      ),
    ).rejects.toThrow(ErasedMeanwhile);
    expect(
      await rawPrisma.officeDataExportPart.count({
        where: { exportId: running.id },
      }),
    ).toBe(1);
    await inOffice(() => repo.fail(running.id));

    // ── he never becomes a customer through his old file ──────────────────────────────────
    const person = (familyName: string, prospectId: string) => ({
      customerType: 'INDIVIDUAL',
      givenName: 'سالم',
      familyName,
      nationalId: nationalNumber(prospectId === hisFile.id ? '1801' : '1802'),
      contactPhone: '+962-7-9000-1800',
      contactEmail: `m18a-${RUN}@example.test`,
      languagePreference: 'AR',
      nationality: 'JO',
      dateOfBirth: '1980-02-03',
      prospectId,
    });
    await refused(
      'post',
      '/customers',
      seller,
      person(`العائد ${RUN}`, hisFile.id),
      409,
      'PROSPECT_OF_AN_ERASED_LEAD',
    );
    // Past the service too: the database refuses the row itself.
    await expect(
      rawPrisma.customer.create({
        data: {
          organizationId: A,
          customerType: 'INDIVIDUAL',
          legalName: `العائد ${RUN}`,
          ownerUserId: seller.userId,
          prospectId: hisFile.id,
        },
      }),
    ).rejects.toThrow(/was erased and no customer is made from it/);
    expect(
      await rawPrisma.customer.count({ where: { prospectId: hisFile.id } }),
    ).toBe(0);
    // The refusal is about the erased lead: the file of a living one makes a customer as before.
    const made = await ok<{ id: string }>(
      'post',
      '/customers',
      seller,
      person(`الباقي ${RUN}`, livingFile.id),
    );
    expect(
      await rawPrisma.customer.findUniqueOrThrow({
        where: { id: made.id },
        select: { prospectId: true },
      }),
    ).toEqual({ prospectId: livingFile.id });
  }, 240_000);

  it('waits for a customer who is being made from his file at the same moment, and then finds that he became one', async () => {
    await sixMonthsInOfficeA();
    await stepUp(officer);
    const old = monthsAgo(6, 3);
    const lead = await leadIn(A, seller.userId, 'في اللحظة نفسها', old);
    const file = await prospectOf(lead.id, seller.userId, old);
    const batch = await approvedLeadBatch([lead.id]);
    await approvedDaysAgo(batch.id, 8);

    // The customer's row is written and not yet committed.
    let written!: () => void;
    const isWritten = new Promise<void>((resolve) => (written = resolve));
    let commit!: () => void;
    const mayCommit = new Promise<void>((resolve) => (commit = resolve));
    const becoming = rawPrisma.$transaction(
      async (tx) => {
        await tx.customer.create({
          data: {
            organizationId: A,
            customerType: 'INDIVIDUAL',
            legalName: lead.name,
            ownerUserId: seller.userId,
            prospectId: file.id,
          },
        });
        written();
        await mayCommit;
      },
      { timeout: 60_000 },
    );
    await isWritten;

    // The erasure is asked meanwhile. It holds his prospect file before it reads his standing, so
    // it waits for the row above; without that it would read «never became a customer» and erase.
    let answered = false;
    const erasing = asked(A, 'LEAD', batch.items[0].id).finally(() => {
      answered = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(answered).toBe(false);
    commit();
    await becoming;
    expect(await erasing).toEqual({ refused: 'BECAME_CUSTOMER' });
    expect(
      await rawPrisma.lead.findUniqueOrThrow({ where: { id: lead.id } }),
    ).toMatchObject({ fullName: lead.name, identityErasedAt: null });
  }, 120_000);

  it('and the other way round: a prospect file, a consent or a stage asked for while he is being erased waits, and is then refused', async () => {
    await sixMonthsInOfficeA();
    await stepUp(officer);
    const old = monthsAgo(6, 4);
    const lead = await leadIn(A, seller.userId, 'يُفتَح ملفه وهو يُمحى', old);
    const living = await leadIn(A, seller.userId, 'باقٍ بلا ملف', old);
    const text = await rawPrisma.consentRecord.findFirst({
      where: { organizationId: A },
      select: { consentTextVersion: true },
    });
    const about = (leadId: string) => [
      () => prospectOf(leadId, seller.userId, old),
      () =>
        rawPrisma.leadStageTransition.create({
          data: {
            organizationId: A,
            leadId,
            toStatus: 'QUALIFIED',
            movedByUserId: seller.userId,
          },
        }),
      () =>
        rawPrisma.consentRecord.create({
          data: {
            organizationId: A,
            leadId,
            purpose: 'MARKETING',
            isMarketing: true,
            granted: false,
            consentTextVersion: text?.consentTextVersion ?? 'v1',
            channel: 'PHONE',
            capturedByUserId: seller.userId,
          },
        }),
    ];

    // The erasure holds his row and has not committed.
    let held!: () => void;
    const isHeld = new Promise<void>((resolve) => (held = resolve));
    let commit!: () => void;
    const mayCommit = new Promise<void>((resolve) => (commit = resolve));
    const erasing = rawPrisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
        await tx.$queryRaw`SELECT 1 AS "one" FROM "Lead" WHERE "id" = ${lead.id} FOR UPDATE`;
        await tx.$executeRaw`UPDATE "Lead" SET "identityErasedAt" = now() WHERE "id" = ${lead.id}`;
        held();
        await mayCommit;
      },
      { timeout: 60_000 },
    );
    await isHeld;
    let answered = 0;
    const asking = about(lead.id).map((write) =>
      write().then(
        () => 'written',
        (err: unknown) => String(err),
      ),
    );
    for (const one of asking) void one.then(() => (answered += 1));
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(answered).toBe(0);
    commit();
    await erasing;
    for (const said of await Promise.all(asking))
      expect(said).toMatch(/was erased and nothing new is written about him/);
    expect(await rawPrisma.prospect.count({ where: { leadId: lead.id } })).toBe(
      0,
    );

    // The other side: a living lead takes all three.
    for (const write of about(living.id)) await write();
  }, 120_000);
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// OWNER DECISION 242/3
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface Copy {
  id: string;
  state: string;
  reason: string;
  available: boolean;
  emptiedByErasure: boolean;
  fileDeletedOn: string | null;
  requestedByName: string | null;
  parts: { id: string; byteSize: number }[];
}
const copies = async (as: Actor) =>
  (await ok<{ exports: Copy[] }>('get', '/office-data-exports', as)).exports;
/** Asks for a copy and waits for it to end. */
async function taken(as: Actor, reason: string): Promise<Copy> {
  const { id } = await ok<{ id: string }>('post', '/office-data-exports', as, {
    reason,
  });
  for (let i = 0; i < 120; i += 1) {
    const copy = (await copies(as)).find((e) => e.id === id);
    if (copy && copy.state !== 'RUNNING') return copy;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('the copy never ended');
}
const lastDay = (copyId: string, days: number) =>
  asOwner(
    `UPDATE "OfficeDataExport" SET "availableUntil" = $2::date WHERE "id" = $1`,
    copyId,
    new Date(todayInJordan().getTime() + days * DAY_MS)
      .toISOString()
      .slice(0, 10),
  );
/** The length of every sealed file of a copy, as the database holds it. */
async function sealedBytes(copyId: string): Promise<number[]> {
  const rows = await rawPrisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT octet_length(c."bytes")::int AS n
       FROM "OfficeDataExportPart" p JOIN "DocumentContent" c ON c."documentId" = p."documentId"
      WHERE p."exportId" = $1 ORDER BY p."position"`,
    copyId,
  );
  return rows.map((r) => r.n);
}
function download(copy: Copy, as: Actor) {
  return call(
    'get',
    `/office-data-exports/${copy.id}/parts/${copy.parts[0].id}`,
    as,
  )
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}
const sweep = async (org: string) => {
  const by = await system(org);
  return app
    .get(OrgContextService)
    .runAs(org, () =>
      app.get(RecordDeletionService, { strict: false }).sweep(by.id),
    );
};

describe('the office’s own copy (owner decision 242/3)', () => {
  it('its file is deleted the night after its last day and not on it, the line stays, and only the erasure may say so', async () => {
    const REASON_OVER = `نسخة انتهت مدّتها ${RUN}`;
    const REASON_LAST_DAY = `نسخة في يومها الأخير ${RUN}`;
    const over = await taken(manager, REASON_OVER);
    const onItsLastDay = await taken(manager, REASON_LAST_DAY);
    expect([over.state, onItsLastDay.state]).toEqual(['FINISHED', 'FINISHED']);
    expect(over.parts.length).toBeGreaterThan(0);
    for (const n of [
      ...(await sealedBytes(over.id)),
      ...(await sealedBytes(onItsLastDay.id)),
    ]) {
      expect(n).toBeGreaterThan(0);
    }
    // One day each side of the line: its period ended yesterday, or ends today.
    await lastDay(over.id, -1);
    await lastDay(onItsLastDay.id, 0);
    expect(await asked(A, 'OFFICE_COPY', onItsLastDay.id)).toEqual({
      refused: 'NOT_DUE',
    });
    // Another office's copy is nobody's here.
    expect(await asked(B, 'OFFICE_COPY', over.id)).toEqual({
      refused: 'NOT_FOUND',
    });

    // Only the erasure says that a file was deleted: the api's own role is refused the column.
    const direct = await asAppRole(A, [
      `UPDATE "OfficeDataExport" SET "fileDeletedAt" = now() WHERE "id" = '${onItsLastDay.id}' RETURNING 1`,
    ]);
    expect(direct.error).toMatch(
      /only the erasure says that the file was deleted/,
    );
    // Nor is its last day moved, earlier or later: it was written once, when the copy was asked
    // for, and it is the only thing the erasure of a copy reads.
    for (const to of ['CURRENT_DATE - 30', 'CURRENT_DATE + 30']) {
      const moved = await asAppRole(A, [
        `UPDATE "OfficeDataExport" SET "availableUntil" = ${to} WHERE "id" = '${onItsLastDay.id}' RETURNING 1`,
      ]);
      expect([to, moved.error]).toEqual([
        to,
        expect.stringMatching(
          /the last day of a copy is written once, when it is asked for/,
        ),
      ]);
    }
    expect(await asked(A, 'OFFICE_COPY', onItsLastDay.id)).toEqual({
      refused: 'NOT_DUE',
    });
    // … and no copy is born already past its last day.
    const born = (days: number) =>
      rawPrisma.officeDataExport.create({
        data: {
          organizationId: A,
          format: 'CSV',
          reason: REASON,
          contents: {},
          availableUntil: new Date(todayInJordan().getTime() + days * DAY_MS),
          requestedByUserId: manager.userId,
          failedAt: new Date(),
        },
      });
    await expect(born(-1)).rejects.toThrow(
      /a copy is not born past its last day/,
    );
    await expect(born(0)).resolves.toMatchObject({ fileDeletedAt: null });

    // ── the night ─────────────────────────────────────────────────────────────────────────
    expect((await sweep(A)).copiesDeleted).toBe(1);

    const parts = await sealedBytes(over.id);
    expect(parts.length).toBe(over.parts.length);
    expect(parts.every((n) => n === 0)).toBe(true);
    const row = await rawPrisma.officeDataExport.findUniqueOrThrow({
      where: { id: over.id },
    });
    expect(row.fileDeletedAt).not.toBeNull();
    // The line stays, and says who took it, why, and the day its file went — not that a customer's
    // erasure emptied it.
    const listed = await copies(manager);
    expect(listed.find((c) => c.id === over.id)).toMatchObject({
      state: 'FINISHED',
      reason: REASON_OVER,
      requestedByName: expect.any(String) as string,
      available: false,
      emptiedByErasure: false,
      fileDeletedOn: todayInJordan().toISOString().slice(0, 10),
    });
    expect(
      listed.find((c) => c.id === over.id)?.requestedByName,
    ).not.toBeNull();
    await stepUp(manager);
    const gone = await call(
      'get',
      `/office-data-exports/${over.id}/parts/${over.parts[0].id}`,
      manager,
    );
    expect([gone.status, codeOf(gone)]).toEqual([
      422,
      'OFFICE_EXPORT_FILE_DELETED_AT_END_OF_PERIOD',
    ]);
    // No customer was erased, so nothing is added to the list of erased records.
    expect(
      await rawPrisma.erasedRecord.count({ where: { recordId: over.id } }),
    ).toBe(0);

    // The copy on its last day was not touched, and is still served.
    expect(
      await rawPrisma.officeDataExport.findUniqueOrThrow({
        where: { id: onItsLastDay.id },
        select: { fileDeletedAt: true },
      }),
    ).toEqual({ fileDeletedAt: null });
    expect(listed.find((c) => c.id === onItsLastDay.id)).toMatchObject({
      available: true,
      fileDeletedOn: null,
      reason: REASON_LAST_DAY,
    });
    const served = await download(onItsLastDay, manager);
    expect(served.status).toBe(200);
    expect((served.body as Buffer).length).toBeGreaterThan(0);

    // A second night finds nothing to do, and the function says it was done.
    expect((await sweep(A)).copiesDeleted).toBe(0);
    expect(await asked(A, 'OFFICE_COPY', over.id)).toEqual({
      refused: 'ALREADY_DONE',
    });
  }, 240_000);
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// ITEM 9
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** A customer of `org` whose one policy ended `endedOn`, or is still in force when it is null. */
async function customerWithPolicy(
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
    data: { organizationId: org, customerId: customer.id },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: org,
      opportunityId: opportunity.id,
      customerId: customer.id,
      insurerId: insurer.id,
      insuranceLine: 'Motor Comprehensive',
      requestedPremium: '125.500',
      policyNumber: `P-${RUN}-${customer.id.slice(0, 8)}`,
      placedByUserId: ownerUserId,
      expiryDate: endedOn ?? new Date(Date.now() + 200 * DAY_MS),
    },
  });
  if (endedOn) {
    await asOwner(
      `UPDATE "Policy" SET "status" = 'EXPIRED' WHERE "id" = $1`,
      policy.id,
    );
  }
  return customer.id;
}

describe('«حدِّث القائمة الآن» (item 9)', () => {
  it('blocks now whoever’s relationship ended and was not blocked a moment before, under the code that opens the list', async () => {
    const ended = await customerWithPolicy(
      A,
      manager.userId,
      `منتهٍ ${RUN}`,
      ago(40),
    );
    const current = await customerWithPolicy(
      A,
      manager.userId,
      `قائم ${RUN}`,
      null,
    );
    const elsewhere = await customerWithPolicy(
      B,
      managerB.userId,
      `منتهٍ في مكتب آخر ${RUN}`,
      ago(40),
    );
    const blockedOn = async (id: string) =>
      (
        await rawPrisma.customer.findUniqueOrThrow({
          where: { id },
          select: { blockedOn: true },
        })
      ).blockedOn;
    interface Blocked {
      items: { customerId: string }[];
      total: number;
    }
    const list = () =>
      ok<Blocked>('get', '/blocked-records?pageSize=50', manager);

    // A moment before: the night has not come, and nobody is blocked.
    expect([await blockedOn(ended), await blockedOn(current)]).toEqual([
      null,
      null,
    ]);
    const before = await list();
    expect(before.items.map((i) => i.customerId)).not.toContain(ended);

    // Without the code: refused, and nothing is written.
    await call('post', '/blocked-records/refresh', clerk).expect(403);
    await call('post', '/blocked-records/refresh', officer).expect(403);
    expect(await blockedOn(ended)).toBeNull();

    const answer = await ok<{ changed: number; blocked: number }>(
      'post',
      '/blocked-records/refresh',
      manager,
    );
    expect(answer).toEqual({ changed: 1, blocked: before.total + 1 });
    expect(await blockedOn(ended)).not.toBeNull();
    // Whoever still has a policy in force is not blocked, and another office's files are its own.
    expect(await blockedOn(current)).toBeNull();
    expect(await blockedOn(elsewhere)).toBeNull();
    const after = await list();
    expect(after.total).toBe(answer.blocked);
    expect(after.items.map((i) => i.customerId)).toContain(ended);
    expect(after.items.map((i) => i.customerId)).not.toContain(current);

    // Pressed again, nothing changes and the count stands.
    expect(await ok('post', '/blocked-records/refresh', manager)).toEqual({
      changed: 0,
      blocked: answer.blocked,
    });
  }, 120_000);
});
