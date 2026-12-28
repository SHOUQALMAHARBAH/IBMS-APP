import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { Prisma } from '@prisma/client';
import { type RoleName } from '@ibms/db';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { makeLocalInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { EncryptionService } from '../src/modules/security/encryption.service';
import { encryptEntityFields } from '../src/modules/security/encrypted-fields';

/**
 * MODULE 10 — THE OFFICE FOLLOWS A CLAIM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223), OVER HTTP AND AGAINST THE
 * DATABASE.
 *
 * «المطالبات مش شغل الوسيط»: the office does not register, assess, approve or settle a claim. It
 * records that the claim went to the company, what the company asked for, what the company
 * decided and that the customer was told — and closes it. One `describe` per numbered item of
 * the module's brief; every refusal is asserted BY ITS CODE, and every boundary has a fixture on
 * each side of it.
 *
 * ⚠️ Policies are planted directly (customer · opportunity · policy · one coverage schedule), as
 * `claims-dashboard.e2e-spec.ts` does; every claim ACT is driven through the module's routes.
 * Where a test needs a claim to have been waiting for days, the one date that says so is planted
 * and nothing else is.
 *
 * ⛔ Item 13 (the mandate warning, module 4) and everything of module 8 are not built, so nothing
 * here asserts them.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const RUN = Math.random().toString(36).slice(2, 8);
/** Every row this file plants carries this, and the sweep finds its own rows by it. */
const PREFIX = 'ZZ-M10';
const FIXTURE = `${PREFIX}-${RUN}`;
const DAY_MS = 86_400_000;

const MOTOR_VALUES: Record<string, number> = {
  MOTOR_CLAIM_INSPECTION_WORKING_DAYS: 3,
  MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS: 3,
  MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS: 14,
  MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD: 5,
  MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD: 10,
  MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD: 3000,
};
const NO_ARTICLE_SENTENCE = 'نصّ التعليمات نفسه ليس عندنا';

/** The eight words a claim could read before module 10. The enum keeps them; the engine gives
 *  none of them a way out. */
const OLD_WORDS = [
  'NOTIFIED',
  'REGISTERED',
  'DOCUMENTATION_IN_PROGRESS',
  'UNDER_ASSESSMENT',
  'APPROVED',
  'PARTIALLY_APPROVED',
  'DECLINED',
  'SETTLED',
] as const;

// ─── wire shapes ─────────────────────────────────────────────────────────────────────────────

interface Actor {
  accessToken: string;
  userId: string;
}
interface DecisionView {
  id: string;
  decision: string;
  decidedOn: string;
  approvedAmount: string | null;
  companyReason: string | null;
  hasPaper: boolean;
  inForce: boolean;
  correctsDecisionId: string | null;
  correctionReason: string | null;
  recordedByUserId: string;
}
interface NoticeView {
  id: string;
  decisionId: string;
  toldByUserId: string;
  toldAt: string;
  channel: string;
  whatWasTold: string;
}
interface ClaimBody {
  id: string;
  status: string;
  closedAt: string | null;
  settlement: {
    estimatedLoss: string;
    approvedAmount: string | null;
    deductible: string | null;
    netSettlement: string | null;
  } | null;
  statusHistory: {
    fromStatus: string | null;
    toStatus: string;
    changedByUserId: string;
  }[];
  followUp: { awaitingInsurerSince: string | null };
  follow: {
    responsible: { userId: string; name: string | null } | null;
    responsibleChanges: {
      fromUserId: string | null;
      toUserId: string;
      reason: string;
      changedByUserId: string;
    }[];
    statusBeforeModule10: string | null;
    sentToCompanyOn: string | null;
    papersCompleteOn: string | null;
    papersEvents: { kind: string; onDate: string; note: string | null }[];
    responsePeriodDays: number;
    responsePeriodSource: string | null;
    late: boolean;
    lateSince: string | null;
    decisions: DecisionView[];
    decisionInForce: DecisionView | null;
    notices: NoticeView[];
    customerToldOfDecisionInForce: boolean;
    closedReason: string | null;
    closedWithoutTellingCustomer: boolean;
  };
}
interface PaperView {
  id: string;
  title: string;
  fileName: string;
  isMedical: boolean;
  hasFile: boolean;
  canOpen: boolean;
  requiredPaperId: string | null;
}
interface FileBody {
  claim: ClaimBody;
  decisionPeriod: {
    days: number | null;
    papersCompleteOn: string | null;
    lastDay: string | null;
    daysElapsed: number | null;
    passed: boolean;
    sourceReference: string | null;
    applies: boolean;
  };
  stale: { limitDays: number | null; isStale: boolean };
  customerContact: { phone: string | null; email: string | null } | null;
  papers: {
    lineFamily: string;
    required: {
      id: string;
      title: string;
      isMedical: boolean;
      received: boolean;
    }[];
    missing: number;
    uploaded: PaperView[];
  };
  adjuster: {
    name: string;
    licenceExpiresOn: string | null;
    licenceExpired: boolean;
  } | null;
  motorReference:
    | {
        code: string;
        kind: string;
        value: string | null;
        sourceReference: string | null;
      }[]
    | null;
}
interface RequiredPapersBody {
  lineFamily: string;
  papers: { id: string; title: string; isMedical: boolean }[];
}
interface LossRatioBody {
  rows: {
    key: string;
    periodClaims: string;
    periodPremium: string;
    ratio: string;
    claimCount: number;
  }[];
}

// ─── small helpers ───────────────────────────────────────────────────────────────────────────

let app: INestApplication<App>;
const server = () => app.getHttpServer();

function bearer(actor: Actor) {
  return { Authorization: `Bearer ${actor.accessToken}` };
}
function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}
/** `YYYY-MM-DD`, `n` calendar days before today (UTC). */
function iso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);
}
function utcDay(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`);
}
function addDays(isoDay: string, days: number): string {
  return new Date(utcDay(isoDay).getTime() + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
/** A small valid-by-content PDF; `marker` makes each one's bytes its own. */
function pdf(marker: string, size?: number): Buffer {
  const head = Buffer.from(
    `%PDF-1.4\n% ${FIXTURE} ${marker}\n%%EOF\n`,
    'latin1',
  );
  if (size === undefined) return head;
  const out = Buffer.alloc(size, 0x20);
  head.copy(out);
  return out;
}
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from(`${FIXTURE} png`, 'latin1'),
]);

function get(path: string, as: Actor) {
  return request(server()).get(path).set(bearer(as));
}
function post(path: string, as: Actor, body: object = {}) {
  return request(server()).post(path).set(bearer(as)).send(body);
}
function download(path: string, as: Actor) {
  return request(server())
    .get(path)
    .set(bearer(as))
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}

const createdRoleIds: string[] = [];

async function signUp(label: string): Promise<Actor> {
  const email = `m10-${label}-${RUN}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(server())
    .post('/auth/signup')
    .send({ fullName: `${FIXTURE} ${label}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(server())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as { accessToken: string; user: { id: string } };
  const enroll = await request(server())
    .post('/auth/mfa/totp/enroll')
    .set({ Authorization: `Bearer ${body.accessToken}` })
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = /[?&]secret=([^&]+)/.exec(enrollBody.otpAuthUri)![1];
  await request(server())
    .post('/auth/mfa/totp/enroll/verify')
    .set({ Authorization: `Bearer ${body.accessToken}` })
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
  return { accessToken: body.accessToken, userId: body.user.id };
}

async function makeUser(label: string, roleName: RoleName): Promise<Actor> {
  const actor = await signUp(label);
  const role = await ensureRole(roleName);
  await prisma.userRoleAssignment.create({
    data: { userId: actor.userId, roleId: role.id },
  });
  return actor;
}

/** A signed-in user holding a role with EXACTLY these codes — built inside the test office, so
 *  no seeded role is granted anything to make a test pass. */
async function actorHolding(label: string, codes: string[]): Promise<Actor> {
  const org = await prisma.organization.findFirstOrThrow({
    orderBy: { id: 'asc' },
  });
  const permissions = await prisma.permission.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true },
  });
  // A mistyped code grants nothing and would make a refusal pass for the wrong reason.
  expect(permissions.map((p) => p.code).sort()).toEqual([...codes].sort());
  const role = await prisma.role.create({
    data: {
      organizationId: org.id,
      name: `M10_${label.toUpperCase().replace(/-/g, '_')}_${RUN.toUpperCase()}`,
      nameEn: `${FIXTURE} ${label}`,
      nameAr: `${FIXTURE} ${label}`,
      requiresMfaAlways: false,
      requiresHardwareToken: false,
      permissions: {
        create: permissions.map((p) => ({
          organizationId: org.id,
          permissionId: p.id,
        })),
      },
    },
    select: { id: true },
  });
  createdRoleIds.push(role.id);
  const actor = await signUp(label);
  await prisma.userRoleAssignment.create({
    data: { userId: actor.userId, roleId: role.id },
  });
  return actor;
}

// ─── fixtures ────────────────────────────────────────────────────────────────────────────────

let clm: Actor; // CLAIMS_OFFICER — follows the claims
let clm2: Actor; // a second claims officer — the one a claim passes to
let mgr: Actor; // BRANCH_DEPARTMENT_MANAGER — reassigns, keeps the required-papers list
let reader: Actor; // reads every claim and every document; holds NO medical-paper code
let declarer: Actor; // may declare an office legal value

let insurerPlain: string; // no agreement: the office's own figure
let policySeq = 0;

interface PlantedPolicy {
  policyId: string;
  customerId: string;
  policyNumber: string;
}

/** A policy in force all of 2026 and into 2027, with one coverage schedule, premium 100,000. */
async function plantPolicy(
  insurerId: string,
  insuranceLine: string,
  tag = 'P',
): Promise<PlantedPolicy> {
  policySeq += 1;
  const customer = await prisma.customer.create({
    data: {
      customerType: 'CORPORATE',
      legalName: `${FIXTURE} customer ${policySeq}`,
      ownerUserId: clm.userId,
    },
  });
  const opportunity = await prisma.opportunity.create({
    data: { customerId: customer.id },
  });
  const policyNumber = `${FIXTURE}-${tag}-${policySeq}`;
  const policy = await prisma.policy.create({
    data: {
      opportunityId: opportunity.id,
      customerId: customer.id,
      insurerId,
      insuranceLine,
      status: 'ACTIVE',
      policyNumber,
      requestedPremium: '100000.000',
      issuedPremium: '100000.000',
      inceptionDate: utcDay('2026-01-01'),
      expiryDate: utcDay('2027-06-01'),
      placedByUserId: clm.userId,
    },
  });
  await prisma.policySchedule.create({
    data: {
      policyId: policy.id,
      effectiveFrom: utcDay('2026-01-01'),
      limits: {},
      sumsInsured: {},
      namedPerils: [],
      extensions: [],
    },
  });
  return { policyId: policy.id, customerId: customer.id, policyNumber };
}

async function notify(
  policy: PlantedPolicy,
  as: Actor = clm,
  estimatedLoss = '9000.000',
): Promise<ClaimBody> {
  const res = await post('/claims', as, {
    policyId: policy.policyId,
    lossDate: '2026-06-01',
    causeOfLoss: `${FIXTURE} — a loss reported to the office.`,
    estimatedLoss,
  }).expect(201);
  return res.body as ClaimBody;
}

/** Reported and sent to the company on `sentOn` (default: sixty days ago). */
async function sentClaim(
  policy: PlantedPolicy,
  sentOn = iso(60),
  as: Actor = clm,
): Promise<string> {
  const claim = await notify(policy, as);
  await post(`/claims/${claim.id}/sent`, as, { sentOn }).expect(201);
  return claim.id;
}

/** An approval says how the money reaches the customer; the body may say otherwise, or say nothing. */
function decide(claimId: string, body: object, as: Actor = clm) {
  const { decision } = body as { decision?: string };
  const route =
    decision === undefined || decision === 'REFUSED'
      ? {}
      : { moneyThroughOffice: 'false' };
  return post(`/claims/${claimId}/company-decisions`, as, {
    ...route,
    ...body,
  });
}

function tell(claimId: string, toldAt: string) {
  return post(`/claims/${claimId}/customer-notices`, clm, {
    toldAt,
    channel: 'PHONE',
    whatWasTold: 'The customer was told what the company decided.',
  });
}

async function view(claimId: string, as: Actor = clm): Promise<ClaimBody> {
  return (await get(`/claims/${claimId}`, as).expect(200)).body as ClaimBody;
}
async function file(claimId: string, as: Actor = clm): Promise<FileBody> {
  return (await get(`/claims/${claimId}/file`, as).expect(200))
    .body as FileBody;
}

/** How many of one kind the reader's home shows as waiting. A kind with nothing waiting is
 *  OMITTED from `work`, so an absent row is zero. */
async function homeWork(as: Actor, kind: string): Promise<number> {
  const body = (await get('/home', as).expect(200)).body as {
    work: { kind: string; count: number }[];
  };
  return body.work.find((w) => w.kind === kind)?.count ?? 0;
}

/** What a refused write must leave exactly as it found it. */
async function footprint(claimId: string) {
  const claim = await prisma.claim.findUniqueOrThrow({
    where: { id: claimId },
    select: {
      status: true,
      updatedAt: true,
      sentToCompanyOn: true,
      papersCompleteOn: true,
      responsibleUserId: true,
      closedReason: true,
      insurerClaimReference: true,
      claimNumber: true,
    },
  });
  const count = { where: { claimId } };
  return {
    ...claim,
    updatedAt: claim.updatedAt.toISOString(),
    history: await prisma.claimStatusHistory.count(count),
    settlements: await prisma.settlement.count(count),
    decisions: await prisma.claimCompanyDecision.count(count),
    notices: await prisma.claimCustomerNotice.count(count),
    papersEvents: await prisma.claimPapersEvent.count(count),
    responsibleChanges: await prisma.claimResponsibleChange.count(count),
    documents: await prisma.claimDocument.count(count),
    adjuster: JSON.stringify(
      await prisma.adjuster.findUnique({ where: { claimId } }),
    ),
    transitions: await prisma.auditLogEntry.count({
      where: { entityType: 'Claim', entityId: claimId, action: 'TRANSITION' },
    }),
  };
}

// ─── the sweep ───────────────────────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;

/**
 * Deletes rows and everything that points at them, children first.
 *
 * ⚠️ The children are read from the DATABASE's own foreign keys rather than listed: this module
 * added five tables that hang off a claim, and a list written here would be wrong the day a
 * sixth appears. It runs with `session_replication_role = replica`, because four of those tables
 * refuse DELETE by trigger — which is the property item 5 asserts — and in that mode the foreign
 * keys are not enforced either, so nothing may be left for a cascade to find.
 */
async function purge(
  tx: Tx,
  table: string,
  ids: string[],
  seen: Set<string>,
): Promise<void> {
  const fresh = ids.filter((id) => !seen.has(`${table}:${id}`));
  if (fresh.length === 0) return;
  for (const id of fresh) seen.add(`${table}:${id}`);
  const refs = await tx.$queryRawUnsafe<
    { child: string; col: string; hasId: boolean }[]
  >(
    `SELECT c.conrelid::regclass::text AS child, a.attname::text AS col,
            EXISTS (SELECT 1 FROM pg_attribute i
                     WHERE i.attrelid = c.conrelid AND i.attname = 'id'
                       AND NOT i.attisdropped) AS "hasId"
       FROM pg_constraint c
       JOIN pg_attribute a
         ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        AND a.attname <> 'organizationId'
      WHERE c.contype = 'f' AND c.confrelid = $1::regclass`,
    `"${table}"`,
  );
  for (const ref of refs) {
    const child = ref.child.replace(/"/g, '');
    if (!ref.hasId) {
      await tx.$executeRawUnsafe(
        `DELETE FROM "${child}" WHERE "${ref.col}"::text = ANY ($1::text[])`,
        fresh,
      );
      continue;
    }
    const rows = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id::text AS id FROM "${child}" WHERE "${ref.col}"::text = ANY ($1::text[])`,
      fresh,
    );
    await purge(
      tx,
      child,
      rows.map((r) => r.id),
      seen,
    );
  }
  await tx.$executeRawUnsafe(
    `DELETE FROM "${table}" WHERE id::text = ANY ($1::text[])`,
    fresh,
  );
}

/** Removes every row any run of this file planted — found by the prefix, so a run that died
 *  half-way is swept by the next one. */
async function sweep(): Promise<void> {
  await rawPrisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      const customers = await tx.customer.findMany({
        where: { legalName: { startsWith: PREFIX } },
        select: { id: true },
      });
      const customerIds = customers.map((c) => c.id);
      const claims = await tx.claim.findMany({
        where: { customerId: { in: customerIds } },
        select: { id: true },
      });
      const claimIds = claims.map((c) => c.id);
      // The stored files are PARENTS of the claim's rows, so they are found before those go.
      const documentIds = [
        ...(
          await tx.claimDocument.findMany({
            where: { claimId: { in: claimIds } },
            select: { documentId: true },
          })
        ).map((d) => d.documentId),
        ...(
          await tx.claimCompanyDecision.findMany({
            where: { claimId: { in: claimIds }, documentId: { not: null } },
            select: { documentId: true },
          })
        ).map((d) => d.documentId as string),
      ];
      const insurers = await tx.insurer.findMany({
        where: { legalName: { startsWith: PREFIX } },
        select: { id: true },
      });
      const papers = await tx.claimRequiredPaper.findMany({
        where: { title: { startsWith: PREFIX } },
        select: { id: true },
      });
      const seen = new Set<string>();
      await purge(tx, 'Customer', customerIds, seen);
      await purge(tx, 'Document', documentIds, seen);
      await purge(
        tx,
        'Insurer',
        insurers.map((i) => i.id),
        seen,
      );
      await purge(
        tx,
        'ClaimRequiredPaper',
        papers.map((p) => p.id),
        seen,
      );
      await tx.legalValue.deleteMany({
        where: {
          organizationId: { not: null },
          sourceReference: { startsWith: PREFIX },
        },
      });
    },
    { timeout: 120_000 },
  );
}

let staleLimitBefore: number | null = null;
let officeId: string;

beforeAll(async () => {
  await sweep();
  app = await createTestApp();
  clm = await makeUser('claims', 'CLAIMS_OFFICER');
  clm2 = await makeUser('claims-two', 'CLAIMS_OFFICER');
  mgr = await makeUser('manager', 'BRANCH_DEPARTMENT_MANAGER');
  reader = await actorHolding('reader', [
    'claim.read',
    'claim.all-owners.read',
    'document.read',
  ]);
  declarer = await actorHolding('declarer', [
    'legal-value.declare',
    'legal-value.read',
  ]);
  insurerPlain = (await makeLocalInsurer(`${FIXTURE} plain`)).id;
  const office = await prisma.organization.findFirstOrThrow({
    orderBy: { id: 'asc' },
    select: { id: true, claimStaleDays: true },
  });
  officeId = office.id;
  staleLimitBefore = office.claimStaleDays;
}, 600_000);

afterAll(async () => {
  await app?.close();
  // The office's own «راكد» limit is the one office-wide value this file writes.
  await rawPrisma.organization.update({
    where: { id: officeId },
    data: { claimStaleDays: staleLimitBefore },
  });
  await sweep();
  for (const roleId of createdRoleIds) {
    await rawPrisma.userRoleAssignment.deleteMany({ where: { roleId } });
    await rawPrisma.rolePermission.deleteMany({ where: { roleId } });
    await rawPrisma.role.delete({ where: { id: roleId } });
  }
}, 300_000);

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 1 — the six routes of the old flow are closed by name, and write nothing', () => {
  let policy: PlantedPolicy;
  let claimId: string;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
    claimId = await sentClaim(policy);
  });

  const CLOSED_ROUTES: {
    path: string;
    holder: () => Actor;
    code: string;
    body: object;
  }[] = [
    {
      path: 'registration',
      holder: () => clm,
      code: 'CLAIM_REGISTRATION_REPLACED_BY_SEND',
      body: {
        insurerClaimReference: `${FIXTURE}-REF`,
        claimNumber: `${FIXTURE}-BRK`,
        adjuster: { name: 'An adjuster' },
      },
    },
    {
      path: 'assessment/adjuster-progress',
      holder: () => clm,
      code: 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      body: { surveyCompletedAt: '2026-07-01T00:00:00.000Z' },
    },
    {
      path: 'assessment/submit',
      holder: () => clm,
      code: 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      body: {},
    },
    {
      path: 'assessment/decision',
      holder: () => clm,
      code: 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
      body: { outcome: 'APPROVED' },
    },
    {
      path: 'settlement',
      holder: () => clm,
      code: 'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
      body: { approvedAmount: '8000.000', deductible: '500.000' },
    },
    {
      path: 'settlement/second-approve',
      holder: () => mgr,
      code: 'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
      body: {},
    },
    // Decision 229 answer 9 — the seventh: the route that filed a paper by a typed reference.
    {
      path: 'documents',
      holder: () => clm,
      code: 'CLAIM_DOCUMENT_ROUTE_REPLACED',
      body: {
        documents: [
          {
            docType: 'photo',
            classification: 'CONFIDENTIAL',
            fileName: `${FIXTURE}-closed-route.jpg`,
            storageRef: `s3://${FIXTURE}/closed-route`,
          },
        ],
      },
    },
  ];

  it.each(CLOSED_ROUTES)(
    'POST /claims/:id/$path answers $code to a holder of its old permission, and nothing is written',
    async ({ path, holder, code, body }) => {
      const before = await footprint(claimId);
      const res = await post(`/claims/${claimId}/${path}`, holder(), body);
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe(code);
      expect(await footprint(claimId)).toEqual(before);
      // …and what was not written is named: the claim is where it was, with no settlement and
      // no adjuster, and its history did not gain a row.
      expect(before.status).toBe('SENT_TO_COMPANY');
      expect(before.settlements).toBe(0);
      expect(before.history).toBe(2);
      expect(before.adjuster).toBe('null');
    },
  );

  it('a settlement recorded before the change stays readable on GET /claims/:id, in `settlement`', async () => {
    const old = await prisma.claim.create({
      data: {
        policyId: policy.policyId,
        customerId: policy.customerId,
        status: 'COMPANY_DECIDED',
        statusBeforeModule10: 'SETTLED',
        lossDate: utcDay('2026-03-01'),
        estimatedLoss: '6000.000',
      },
    });
    await prisma.settlement.create({
      data: {
        claimId: old.id,
        estimatedLoss: '6000.000',
        approvedAmount: '5500.000',
        deductible: '500.000',
        netSettlement: '5000.000',
      },
    });
    const body = await view(old.id);
    expect(body.settlement).toMatchObject({
      estimatedLoss: '6000.000',
      approvedAmount: '5500.000',
      deductible: '500.000',
      netSettlement: '5000.000',
    });
    expect(body.follow.statusBeforeModule10).toBe('SETTLED');
    // A claim the office never settled carries none.
    expect((await view(claimId)).settlement).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 2 — the light states', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  it('a claim withdrawn as raised in error takes no follow act — each is refused RECORD_IS_DISCARDED and the row does not move', async () => {
    const claim = await notify(policy);
    await post(`/claims/${claim.id}/discard`, clm, {
      reason: `${FIXTURE} — reported against the wrong policy.`,
    }).expect(201);

    for (const [path, body] of [
      ['sent', { sentOn: iso(1) }],
      [
        'papers-asked',
        { askedOn: iso(1), note: 'The company asked for a paper.' },
      ],
      ['papers-complete', { completeOn: iso(1) }],
    ] as const) {
      const res = await post(`/claims/${claim.id}/${path}`, clm, body).expect(
        422,
      );
      expect((res.body as { code?: string }).code, path).toBe(
        'RECORD_IS_DISCARDED',
      );
    }
    // Still READ, and still where it was: seeing that it was raised and withdrawn is the point.
    expect((await view(claim.id)).status).toBe('REPORTED');
    // …and its FILE still opens: a read is not one of the nine writes that refuse it.
    await get(`/claims/${claim.id}/file`, clm).expect(200);
  });

  it('the whole path, REPORTED to CLOSED, and the status history has a row for every move', async () => {
    const reported = await notify(policy);
    expect(reported.status).toBe('REPORTED');
    const id = reported.id;

    const sent = (
      await post(`/claims/${id}/sent`, clm, {
        sentOn: iso(40),
        insurerClaimReference: `${FIXTURE}-HAPPY`,
      }).expect(201)
    ).body as ClaimBody;
    expect(sent.status).toBe('SENT_TO_COMPANY');
    expect(sent.follow.sentToCompanyOn).toBe(iso(40));

    const asked = (
      await post(`/claims/${id}/papers-asked`, clm, {
        askedOn: iso(35),
        note: 'The company asked for the police report.',
      }).expect(201)
    ).body as ClaimBody;
    expect(asked.status).toBe('COMPANY_ASKED_FOR_PAPERS');

    const complete = (
      await post(`/claims/${id}/papers-complete`, clm, {
        completeOn: iso(30),
      }).expect(201)
    ).body as ClaimBody;
    expect(complete.status).toBe('SENT_TO_COMPANY');
    expect(complete.follow.papersCompleteOn).toBe(iso(30));
    expect(complete.follow.papersEvents.map((e) => e.kind)).toEqual([
      'COMPANY_ASKED',
      'COMPLETE',
    ]);

    const decided = (
      await decide(id, {
        decision: 'APPROVED',
        decidedOn: iso(20),
        approvedAmount: '8000.000',
      }).expect(201)
    ).body as ClaimBody;
    expect(decided.status).toBe('COMPANY_DECIDED');

    const told = (await tell(id, `${iso(10)}T09:00:00.000Z`).expect(201))
      .body as ClaimBody;
    expect(told.status).toBe('CUSTOMER_TOLD');

    const closed = (await post(`/claims/${id}/closure`, clm, {}).expect(201))
      .body as ClaimBody;
    expect(closed.status).toBe('CLOSED');
    expect(closed.closedAt).not.toBeNull();

    expect(closed.statusHistory.map((h) => [h.fromStatus, h.toStatus])).toEqual(
      [
        [null, 'REPORTED'],
        ['REPORTED', 'SENT_TO_COMPANY'],
        ['SENT_TO_COMPANY', 'COMPANY_ASKED_FOR_PAPERS'],
        ['COMPANY_ASKED_FOR_PAPERS', 'SENT_TO_COMPANY'],
        ['SENT_TO_COMPANY', 'COMPANY_DECIDED'],
        ['COMPANY_DECIDED', 'CUSTOMER_TOLD'],
        ['CUSTOMER_TOLD', 'CLOSED'],
      ],
    );
    expect(
      closed.statusHistory.every((h) => h.changedByUserId === clm.userId),
    ).toBe(true);
    // Every move after the first went through the engine: one TRANSITION row each.
    expect((await footprint(id)).transitions).toBe(6);
  });

  it('a decision on a REPORTED claim is refused CLAIM_NOT_SENT_YET — and accepted once it is sent', async () => {
    const id = (await notify(policy)).id;
    const body = {
      decision: 'APPROVED',
      decidedOn: iso(1),
      approvedAmount: '1000.000',
    };
    const before = await footprint(id);
    const refused = await decide(id, body);
    expect(refused.status).toBe(422);
    expect(codeOf(refused)).toBe('CLAIM_NOT_SENT_YET');
    expect(await footprint(id)).toEqual(before);

    await post(`/claims/${id}/sent`, clm, { sentOn: iso(5) }).expect(201);
    await decide(id, body).expect(201);
  });

  it('a REPORTED claim takes neither «papers asked» nor «customer told», and is sent only once', async () => {
    const id = (await notify(policy)).id;
    const before = await footprint(id);

    const asked = await post(`/claims/${id}/papers-asked`, clm, {
      note: 'The company asked for a paper.',
    });
    expect(asked.status).toBe(422);
    expect(codeOf(asked)).toBe('CLAIM_NOT_WITH_COMPANY');

    const told = await tell(id, new Date().toISOString());
    expect(told.status).toBe(422);
    expect(codeOf(told)).toBe('CLAIM_CUSTOMER_TOLD_NEEDS_DECISION');
    expect(await footprint(id)).toEqual(before);

    await post(`/claims/${id}/sent`, clm, {}).expect(201);
    const again = await post(`/claims/${id}/sent`, clm, {});
    expect(again.status).toBe(422);
    expect(codeOf(again)).toBe('CLAIM_ALREADY_SENT_TO_COMPANY');
    expect((await footprint(id)).history).toBe(2);
  });

  it('closing a COMPANY_DECIDED claim is refused CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD, with or without a reason — and accepted once the customer is told', async () => {
    const id = await sentClaim(policy);
    await decide(id, {
      decision: 'APPROVED',
      decidedOn: iso(20),
      approvedAmount: '4000.000',
    }).expect(201);
    const before = await footprint(id);
    for (const body of [
      {},
      { reason: 'A reason of more than ten characters.' },
    ]) {
      const res = await post(`/claims/${id}/closure`, clm, body);
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD');
    }
    expect(await footprint(id)).toEqual(before);

    await tell(id, `${iso(5)}T10:00:00.000Z`).expect(201);
    const closed = await post(`/claims/${id}/closure`, clm, {}).expect(201);
    expect((closed.body as ClaimBody).status).toBe('CLOSED');
  });

  it('closing a SENT_TO_COMPANY claim needs a written reason: none and nine characters are refused CLAIM_CLOSURE_NEEDS_REASON, ten close it', async () => {
    const id = await sentClaim(policy);
    const before = await footprint(id);
    for (const body of [{}, { reason: '123456789' }]) {
      const res = await post(`/claims/${id}/closure`, clm, body);
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('CLAIM_CLOSURE_NEEDS_REASON');
    }
    expect(await footprint(id)).toEqual(before);

    const closed = (
      await post(`/claims/${id}/closure`, clm, { reason: '1234567890' }).expect(
        201,
      )
    ).body as ClaimBody;
    expect(closed.status).toBe('CLOSED');
    expect(closed.follow.closedReason).toBe('1234567890');
    expect(closed.statusHistory.at(-1)).toMatchObject({
      fromStatus: 'SENT_TO_COMPANY',
      toStatus: 'CLOSED',
    });
  });

  it('a CLOSED claim takes no change: every write answers CLAIM_CLOSED_TAKES_NO_CHANGE and writes nothing', async () => {
    const id = await sentClaim(policy);
    await post(`/claims/${id}/closure`, clm, {
      reason: 'The customer withdrew the claim.',
    }).expect(201);
    const before = await footprint(id);

    const writes: [string, () => request.Test][] = [
      ['sent', () => post(`/claims/${id}/sent`, clm, {})],
      [
        'papers-asked',
        () => post(`/claims/${id}/papers-asked`, clm, { note: 'A paper.' }),
      ],
      ['papers-complete', () => post(`/claims/${id}/papers-complete`, clm, {})],
      [
        'company-decisions',
        () =>
          decide(id, {
            decision: 'APPROVED',
            decidedOn: iso(1),
            approvedAmount: '100.000',
          }),
      ],
      ['customer-notices', () => tell(id, new Date().toISOString())],
      [
        'responsible',
        () =>
          post(`/claims/${id}/responsible`, mgr, {
            toUserId: clm2.userId,
            reason: 'Passing the closed claim on.',
          }),
      ],
      [
        'adjuster',
        () =>
          request(server())
            .put(`/claims/${id}/adjuster`)
            .set(bearer(clm))
            .send({ name: 'An adjuster' }),
      ],
      [
        'papers',
        () =>
          request(server())
            .post(`/claims/${id}/papers`)
            .set(bearer(clm))
            .field('title', 'A paper')
            .attach('file', pdf('closed'), 'closed.pdf'),
      ],
    ];
    for (const [name, call] of writes) {
      const res = await call();
      expect(res.status, name).toBe(422);
      expect(codeOf(res), name).toBe('CLAIM_CLOSED_TAKES_NO_CHANGE');
    }
    expect(await footprint(id)).toEqual(before);

    // Closing it again is not a change: an idempotent answer, and no second history row.
    await post(`/claims/${id}/closure`, clm, {}).expect(201);
    expect((await footprint(id)).history).toBe(before.history);
  });

  it('migration mapping — a claim still reading an old word accepts no move at all', async () => {
    // The enum keeps the eight old words, so such a row CAN exist; the engine gives none of
    // them a way out. One planted claim per old word, every light act tried on each.
    for (const word of OLD_WORDS) {
      const old = await prisma.claim.create({
        data: {
          policyId: policy.policyId,
          customerId: policy.customerId,
          status: word,
          lossDate: utcDay('2026-03-01'),
          estimatedLoss: '2000.000',
          sentToCompanyOn: utcDay(iso(30)),
        },
      });
      const before = await footprint(old.id);
      const attempts: [string, request.Response][] = [
        ['sent', await post(`/claims/${old.id}/sent`, clm, {})],
        [
          'papers-asked',
          await post(`/claims/${old.id}/papers-asked`, clm, { note: 'Paper.' }),
        ],
        [
          'papers-complete',
          await post(`/claims/${old.id}/papers-complete`, clm, {}),
        ],
        [
          'company-decisions',
          await decide(old.id, {
            decision: 'APPROVED',
            decidedOn: iso(1),
            approvedAmount: '100.000',
          }),
        ],
        ['customer-notices', await tell(old.id, new Date().toISOString())],
        [
          'closure',
          await post(`/claims/${old.id}/closure`, clm, {
            reason: 'Closing a claim that reads an old word.',
          }),
        ],
      ];
      for (const [name, res] of attempts) {
        expect(res.status, `${word} · ${name}`).toBeGreaterThanOrEqual(400);
        expect(res.status, `${word} · ${name}`).toBeLessThan(500);
      }
      const after = await footprint(old.id);
      expect(after.status, word).toBe(word);
      expect(after, word).toEqual(before);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 3 — the figures read the amount the company approved', () => {
  async function figure(policyId: string) {
    const res = await get(
      `/claims-analytics/loss-ratio?groupBy=policy&policyId=${policyId}`,
      clm,
    ).expect(200);
    const rows = (res.body as LossRatioBody).rows;
    expect(rows.length).toBeLessThanOrEqual(1);
    return {
      periodClaims: rows[0]?.periodClaims ?? '0.000',
      ratio: rows[0]?.ratio ?? '0.0000',
      claimCount: rows[0]?.claimCount ?? 0,
    };
  }

  it('an approved decision of X and an old settlement of net X give EQUAL figures', async () => {
    const fromDecision = await plantPolicy(insurerPlain, 'Property All Risks');
    const id = await sentClaim(fromDecision);
    await decide(id, {
      decision: 'APPROVED',
      decidedOn: iso(20),
      approvedAmount: '7000.000',
    }).expect(201);

    const fromOldSettlement = await plantPolicy(
      insurerPlain,
      'Property All Risks',
    );
    const old = await prisma.claim.create({
      data: {
        policyId: fromOldSettlement.policyId,
        customerId: fromOldSettlement.customerId,
        status: 'COMPANY_DECIDED',
        statusBeforeModule10: 'SETTLED',
        lossDate: utcDay('2026-06-01'),
        estimatedLoss: '9000.000',
      },
    });
    await prisma.settlement.create({
      data: {
        claimId: old.id,
        estimatedLoss: '9000.000',
        approvedAmount: '7500.000',
        deductible: '500.000',
        netSettlement: '7000.000',
      },
    });

    const a = await figure(fromDecision.policyId);
    const b = await figure(fromOldSettlement.policyId);
    expect(a).toEqual({
      periodClaims: '7000.000',
      ratio: '0.0700',
      claimCount: 1,
    });
    expect(b).toEqual(a);
  });

  it('a REFUSED claim counts zero, and so does a claim sent to the company and not decided', async () => {
    const refused = await plantPolicy(insurerPlain, 'Property All Risks');
    const refusedId = await sentClaim(refused);
    await decide(refusedId, {
      decision: 'REFUSED',
      decidedOn: iso(20),
      companyReason: 'The loss is outside the cover.',
    }).expect(201);
    expect(await figure(refused.policyId)).toEqual({
      periodClaims: '0.000',
      ratio: '0.0000',
      claimCount: 0,
    });

    const undecided = await plantPolicy(insurerPlain, 'Property All Risks');
    await sentClaim(undecided);
    expect(await figure(undecided.policyId)).toEqual({
      periodClaims: '0.000',
      ratio: '0.0000',
      claimCount: 0,
    });

    // The other side of both: the same policy counts the moment a decision approves an amount.
    const undecidedClaim = await prisma.claim.findFirstOrThrow({
      where: { policyId: undecided.policyId },
      select: { id: true },
    });
    await decide(undecidedClaim.id, {
      decision: 'PARTIALLY_APPROVED',
      decidedOn: iso(10),
      approvedAmount: '2500.000',
      companyReason: 'Part of the loss is excluded.',
    }).expect(201);
    expect(await figure(undecided.policyId)).toEqual({
      periodClaims: '2500.000',
      ratio: '0.0250',
      claimCount: 1,
    });
  });

  it('a corrected decision counts the correction in force, not the row it corrected', async () => {
    const policy = await plantPolicy(insurerPlain, 'Property All Risks');
    const id = await sentClaim(policy);
    await decide(id, {
      decision: 'APPROVED',
      decidedOn: iso(20),
      approvedAmount: '9000.000',
    }).expect(201);
    expect((await figure(policy.policyId)).periodClaims).toBe('9000.000');

    await decide(id, {
      decision: 'PARTIALLY_APPROVED',
      decidedOn: iso(15),
      approvedAmount: '4000.000',
      companyReason: 'The company revised its approval downwards.',
      correctionReason: 'The first figure was typed from the wrong letter.',
    }).expect(201);
    expect(await figure(policy.policyId)).toEqual({
      periodClaims: '4000.000',
      ratio: '0.0400',
      claimCount: 1,
    });

    // …and a correction to REFUSED takes the claim out of the figure altogether.
    await decide(id, {
      decision: 'REFUSED',
      decidedOn: iso(12),
      companyReason: 'The company withdrew its approval.',
      correctionReason: 'The company wrote again and refused the claim.',
    }).expect(201);
    expect(await figure(policy.policyId)).toEqual({
      periodClaims: '0.000',
      ratio: '0.0000',
      claimCount: 0,
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 5 — the company’s decision, as it arrived', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  it('each missing or contradictory part is refused by its own code, and nothing is written', async () => {
    const id = await sentClaim(policy);
    const before = await footprint(id);
    const cases: [string, object][] = [
      ['CLAIM_DECISION_NEEDS_KIND', { decidedOn: iso(5) }],
      ['CLAIM_DECISION_NEEDS_DATE', { decision: 'APPROVED' }],
      // an approval, whole or partial, states its amount
      [
        'CLAIM_DECISION_NEEDS_AMOUNT',
        { decision: 'APPROVED', decidedOn: iso(5) },
      ],
      [
        'CLAIM_DECISION_NEEDS_AMOUNT',
        { decision: 'APPROVED', decidedOn: iso(5), approvedAmount: '0.000' },
      ],
      // and says how the money reaches the customer (decision 225/3)
      [
        'CLAIM_DECISION_NEEDS_MONEY_ROUTE',
        {
          decision: 'APPROVED',
          decidedOn: iso(5),
          approvedAmount: '100.000',
          moneyThroughOffice: undefined,
        },
      ],
      [
        'CLAIM_DECISION_NEEDS_AMOUNT',
        {
          decision: 'PARTIALLY_APPROVED',
          decidedOn: iso(5),
          companyReason: 'Part of the loss is excluded.',
        },
      ],
      // a refusal and a partial approval carry the company's own reason
      [
        'CLAIM_DECISION_NEEDS_COMPANY_REASON',
        { decision: 'REFUSED', decidedOn: iso(5) },
      ],
      [
        'CLAIM_DECISION_NEEDS_COMPANY_REASON',
        { decision: 'REFUSED', decidedOn: iso(5), companyReason: '123456789' },
      ],
      [
        'CLAIM_DECISION_NEEDS_COMPANY_REASON',
        {
          decision: 'PARTIALLY_APPROVED',
          decidedOn: iso(5),
          approvedAmount: '100.000',
        },
      ],
      // a refusal has no amount
      [
        'CLAIM_REFUSAL_HAS_NO_AMOUNT',
        {
          decision: 'REFUSED',
          decidedOn: iso(5),
          approvedAmount: '100.000',
          companyReason: 'The loss is outside the cover.',
        },
      ],
      // the date has happened, and not before the claim went to the company
      [
        'CLAIM_DATE_IN_FUTURE',
        { decision: 'APPROVED', decidedOn: iso(-1), approvedAmount: '100.000' },
      ],
      [
        'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
        { decision: 'APPROVED', decidedOn: iso(61), approvedAmount: '100.000' },
      ],
    ];
    for (const [code, body] of cases) {
      const res = await decide(id, body);
      expect(res.status, `${code} ${JSON.stringify(body)}`).toBe(422);
      expect(codeOf(res), JSON.stringify(body)).toBe(code);
    }
    expect(await footprint(id)).toEqual(before);

    // The other side of each: today's date, an amount, and a ten-character reason are accepted.
    const ok = await decide(id, {
      decision: 'REFUSED',
      decidedOn: iso(0),
      companyReason: '1234567890',
    }).expect(201);
    expect((ok.body as ClaimBody).follow.decisionInForce).toMatchObject({
      decision: 'REFUSED',
      approvedAmount: null,
      companyReason: '1234567890',
      decidedOn: iso(0),
      recordedByUserId: clm.userId,
    });
  });

  it('a holder of no claim.decision.record is refused 403', async () => {
    const id = await sentClaim(policy);
    await decide(
      id,
      { decision: 'APPROVED', decidedOn: iso(1), approvedAmount: '100.000' },
      mgr,
    ).expect(403);
    expect((await footprint(id)).decisions).toBe(0);
  });

  it('the company’s paper is stored with the decision, downloads byte for byte from the decision’s own route, and is 404 on the generic document routes', async () => {
    const id = await sentClaim(policy);
    const paper = pdf('decision paper');
    const res = await request(server())
      .post(`/claims/${id}/company-decisions`)
      .set(bearer(clm))
      .field('decision', 'APPROVED')
      .field('moneyThroughOffice', 'false')
      .field('decidedOn', iso(10))
      .field('approvedAmount', '5000.000')
      .attach('file', paper, 'company-decision.pdf')
      .expect(201);
    const decision = (res.body as ClaimBody).follow.decisionInForce!;
    expect(decision).toMatchObject({
      decision: 'APPROVED',
      approvedAmount: '5000.000',
      hasPaper: true,
    });

    const got = await download(
      `/claims/${id}/company-decisions/${decision.id}/paper`,
      clm,
    ).expect(200);
    expect(sha256(got.body as Buffer)).toBe(sha256(paper));
    expect(got.headers['content-type']).toContain('application/pdf');
    expect(got.headers['x-content-type-options']).toBe('nosniff');

    const row = await prisma.claimCompanyDecision.findUniqueOrThrow({
      where: { id: decision.id },
      select: { documentId: true },
    });
    expect(row.documentId).not.toBeNull();
    // `clm` holds `document.read`: the generic register answers as if the file were not there.
    await get(`/documents/${row.documentId}`, clm).expect(404);
    await get(`/documents/${row.documentId}/content`, clm).expect(404);

    // A decision with no paper has none to download; nor does another claim's decision id.
    const bare = await sentClaim(policy);
    const bareRes = await decide(bare, {
      decision: 'APPROVED',
      decidedOn: iso(10),
      approvedAmount: '100.000',
    }).expect(201);
    const bareDecision = (bareRes.body as ClaimBody).follow.decisionInForce!;
    expect(bareDecision.hasPaper).toBe(false);
    await get(
      `/claims/${bare}/company-decisions/${bareDecision.id}/paper`,
      clm,
    ).expect(404);
    await get(
      `/claims/${bare}/company-decisions/${decision.id}/paper`,
      clm,
    ).expect(404);
  });

  it('a paper that is not a PDF or an image is refused with the decision, and no decision is recorded', async () => {
    const id = await sentClaim(policy);
    const res = await request(server())
      .post(`/claims/${id}/company-decisions`)
      .set(bearer(clm))
      .field('decision', 'APPROVED')
      .field('moneyThroughOffice', 'false')
      .field('decidedOn', iso(10))
      .field('approvedAmount', '5000.000')
      .attach('file', Buffer.from('PK\u0003\u0004 not a pdf'), 'paper.pdf');
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('CLAIM_PAPER_NOT_PDF_OR_IMAGE');
    const after = await footprint(id);
    expect(after.decisions).toBe(0);
    expect(after.status).toBe('SENT_TO_COMPANY');
  });

  it('a correction needs its written reason, is a NEW row, and leaves the first row unchanged and marked corrected', async () => {
    const id = await sentClaim(policy);
    const first = (
      await decide(id, {
        decision: 'APPROVED',
        decidedOn: iso(20),
        approvedAmount: '6000.000',
      }).expect(201)
    ).body as ClaimBody;
    const firstId = first.follow.decisionInForce!.id;
    const firstRow = await prisma.claimCompanyDecision.findUniqueOrThrow({
      where: { id: firstId },
    });

    const correction = {
      decision: 'PARTIALLY_APPROVED',
      decidedOn: iso(18),
      approvedAmount: '3500.000',
      companyReason: 'The company approved part of the loss only.',
    };
    const before = await footprint(id);
    for (const body of [
      correction,
      { ...correction, correctionReason: '123456789' },
    ]) {
      const res = await decide(id, body);
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('CLAIM_DECISION_CORRECTION_NEEDS_REASON');
    }
    expect(await footprint(id)).toEqual(before);

    const corrected = (
      await decide(id, {
        ...correction,
        correctsDecisionId: firstId,
        correctionReason: '1234567890',
      }).expect(201)
    ).body as ClaimBody;
    expect(corrected.status).toBe('COMPANY_DECIDED');
    expect(corrected.follow.decisions).toHaveLength(2);
    const [oldView, newView] = corrected.follow.decisions;
    expect(oldView).toMatchObject({
      id: firstId,
      inForce: false,
      decision: 'APPROVED',
      approvedAmount: '6000.000',
    });
    expect(newView).toMatchObject({
      inForce: true,
      decision: 'PARTIALLY_APPROVED',
      approvedAmount: '3500.000',
      correctsDecisionId: firstId,
      correctionReason: '1234567890',
    });
    expect(corrected.follow.decisionInForce!.id).toBe(newView.id);
    expect(newView.id).not.toBe(firstId);
    // The first row, read from the database: not one column moved.
    expect(
      await prisma.claimCompanyDecision.findUniqueOrThrow({
        where: { id: firstId },
      }),
    ).toEqual(firstRow);
    // A correction in place moves no state: no new history row, no new transition.
    const after = await footprint(id);
    expect(after.history).toBe(before.history);
    expect(after.transitions).toBe(before.transitions);

    // Correcting the SAME (already corrected) decision again is refused by name.
    const twice = await decide(id, {
      decision: 'REFUSED',
      decidedOn: iso(17),
      companyReason: 'The company refused it after all.',
      correctsDecisionId: firstId,
      correctionReason: 'A second correction of the first row.',
    });
    expect(twice.status).toBe(409);
    expect(codeOf(twice)).toBe('CLAIM_DECISION_ALREADY_CORRECTED');
    expect((await footprint(id)).decisions).toBe(2);
  });

  it('the database itself refuses to rewrite or delete a recorded decision', async () => {
    const id = await sentClaim(policy);
    const body = (
      await decide(id, {
        decision: 'APPROVED',
        decidedOn: iso(20),
        approvedAmount: '6000.000',
      }).expect(201)
    ).body as ClaimBody;
    const decisionId = body.follow.decisionInForce!.id;

    await expect(
      rawPrisma.$executeRawUnsafe(
        `UPDATE "ClaimCompanyDecision" SET "approvedAmount" = 1 WHERE id = $1`,
        decisionId,
      ),
    ).rejects.toThrow(/never edited and never deleted/);
    await expect(
      rawPrisma.$executeRawUnsafe(
        `DELETE FROM "ClaimCompanyDecision" WHERE id = $1`,
        decisionId,
      ),
    ).rejects.toThrow(/never edited and never deleted/);
    const row = await prisma.claimCompanyDecision.findUniqueOrThrow({
      where: { id: decisionId },
    });
    expect(row.approvedAmount?.toFixed(3)).toBe('6000.000');
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 6 — the customer is told, and the stamp says who, when, how and what', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  async function decidedClaim(): Promise<string> {
    const id = await sentClaim(policy);
    await decide(id, {
      decision: 'APPROVED',
      decidedOn: iso(20),
      approvedAmount: '6000.000',
    }).expect(201);
    return id;
  }

  it('with no company decision on record it is refused CLAIM_CUSTOMER_TOLD_NEEDS_DECISION', async () => {
    const id = await sentClaim(policy);
    const before = await footprint(id);
    const res = await tell(id, new Date().toISOString());
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('CLAIM_CUSTOMER_TOLD_NEEDS_DECISION');
    expect(await footprint(id)).toEqual(before);
  });

  it('a missing time, channel or wording is refused by its own code; with all three the claim reads CUSTOMER_TOLD and the stamp carries them', async () => {
    const id = await decidedClaim();
    const toldAt = `${iso(3)}T08:15:00.000Z`;
    const full = {
      toldAt,
      // Not WhatsApp: it is refused as a means of telling a customer (module 13 part 0 item 1).
      channel: 'TEXT_MESSAGE',
      whatWasTold: 'The company approved six thousand dinars.',
    };
    const before = await footprint(id);
    const cases: [string, object][] = [
      ['CLAIM_NOTICE_NEEDS_TIME', { ...full, toldAt: undefined }],
      ['CLAIM_NOTICE_NEEDS_CHANNEL', { ...full, channel: undefined }],
      ['CLAIM_NOTICE_NEEDS_WHAT_WAS_TOLD', { ...full, whatWasTold: undefined }],
      [
        'CLAIM_NOTICE_NEEDS_WHAT_WAS_TOLD',
        { ...full, whatWasTold: '123456789' },
      ],
      [
        'CLAIM_DATE_IN_FUTURE',
        { ...full, toldAt: new Date(Date.now() + DAY_MS).toISOString() },
      ],
      [
        'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
        { ...full, toldAt: `${iso(21)}T08:00:00.000Z` },
      ],
    ];
    for (const [code, body] of cases) {
      const res = await post(`/claims/${id}/customer-notices`, clm, body);
      expect(res.status, code).toBe(422);
      expect(codeOf(res), JSON.stringify(body)).toBe(code);
    }
    expect(await footprint(id)).toEqual(before);

    // A manager holds no `claim.customer.inform`.
    await post(`/claims/${id}/customer-notices`, mgr, full).expect(403);

    const told = (
      await post(`/claims/${id}/customer-notices`, clm, {
        ...full,
        toldByUserId: clm2.userId,
      }).expect(201)
    ).body as ClaimBody;
    expect(told.status).toBe('CUSTOMER_TOLD');
    expect(told.follow.customerToldOfDecisionInForce).toBe(true);
    expect(told.follow.notices).toHaveLength(1);
    expect(told.follow.notices[0]).toMatchObject({
      decisionId: told.follow.decisionInForce!.id,
      toldByUserId: clm2.userId,
      toldAt,
      channel: 'TEXT_MESSAGE',
      whatWasTold: 'The company approved six thousand dinars.',
    });
    const row = await prisma.claimCustomerNotice.findFirstOrThrow({
      where: { claimId: id },
    });
    expect(row).toMatchObject({
      toldByUserId: clm2.userId,
      recordedByUserId: clm.userId,
      channel: 'TEXT_MESSAGE',
      whatWasTold: 'The company approved six thousand dinars.',
    });
    expect(row.toldAt.toISOString()).toBe(toldAt);

    // Telling him twice of the same decision is refused: the stamp exists.
    const again = await post(`/claims/${id}/customer-notices`, clm, full);
    expect(again.status).toBe(422);
    expect(codeOf(again)).toBe('CLAIM_CUSTOMER_TOLD_NEEDS_DECISION');
    expect((await footprint(id)).notices).toBe(1);
  });

  it('the home shows «decided, customer not told» to whoever can tell him — one more while a claim waits, one fewer once he is told — and not to a reader who cannot', async () => {
    const KIND = 'claim_decided_customer_not_told';
    const before = await homeWork(clm, KIND);
    const id = await decidedClaim();
    expect(await homeWork(clm, KIND)).toBe(before + 1);
    // The manager reads every claim and holds no `claim.customer.inform`: no to-do he cannot do.
    expect(await homeWork(mgr, KIND)).toBe(0);
    await tell(id, `${iso(2)}T09:00:00.000Z`).expect(201);
    expect(await homeWork(clm, KIND)).toBe(before);
  });

  it('the database refuses «customer told» without a stamp: a raw status write fails at commit, naming the rule', async () => {
    const id = await decidedClaim();
    await expect(
      rawPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `UPDATE "Claim" SET status = 'CUSTOMER_TOLD' WHERE id = $1`,
          id,
        );
      }),
    ).rejects.toThrow(/customer told» needs a ClaimCustomerNotice row/);
    const after = await prisma.claim.findUniqueOrThrow({
      where: { id },
      select: { status: true },
    });
    expect(after.status).toBe('COMPANY_DECIDED');

    // The other side: the same write WITH its stamp in the same transaction commits. Rolled
    // back by hand afterwards so the claim is not left told by a test.
    const decision = await prisma.claimCompanyDecision.findFirstOrThrow({
      where: { claimId: id },
    });
    await rawPrisma.$transaction(async (tx) => {
      await tx.claimCustomerNotice.create({
        data: {
          organizationId: decision.organizationId,
          claimId: id,
          decisionId: decision.id,
          toldByUserId: clm.userId,
          toldAt: new Date(),
          channel: 'PHONE',
          whatWasTold: 'Told, with the stamp in the same transaction.',
          recordedByUserId: clm.userId,
        },
      });
      await tx.$executeRawUnsafe(
        `UPDATE "Claim" SET status = 'CUSTOMER_TOLD' WHERE id = $1`,
        id,
      );
    });
    expect(
      (
        await prisma.claim.findUniqueOrThrow({
          where: { id },
          select: { status: true },
        })
      ).status,
    ).toBe('CUSTOMER_TOLD');
  });

  it('a decision corrected after the customer was told returns the claim to COMPANY_DECIDED, and he is not «told» again until he is', async () => {
    const id = await decidedClaim();
    await tell(id, `${iso(10)}T09:00:00.000Z`).expect(201);

    const corrected = (
      await decide(id, {
        decision: 'PARTIALLY_APPROVED',
        decidedOn: iso(8),
        approvedAmount: '2000.000',
        companyReason: 'The company revised what it approved.',
        correctionReason: 'The company sent a second, lower letter.',
      }).expect(201)
    ).body as ClaimBody;
    expect(corrected.status).toBe('COMPANY_DECIDED');
    expect(corrected.follow.customerToldOfDecisionInForce).toBe(false);
    expect(corrected.follow.notices).toHaveLength(1);
    expect(corrected.statusHistory.at(-1)).toMatchObject({
      fromStatus: 'CUSTOMER_TOLD',
      toStatus: 'COMPANY_DECIDED',
    });

    // …so it cannot be closed on the strength of the first telling.
    const early = await post(`/claims/${id}/closure`, clm, {});
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD');

    const toldAgain = (await tell(id, `${iso(5)}T09:00:00.000Z`).expect(201))
      .body as ClaimBody;
    expect(toldAgain.status).toBe('CUSTOMER_TOLD');
    expect(toldAgain.follow.customerToldOfDecisionInForce).toBe(true);
    expect(toldAgain.follow.notices).toHaveLength(2);
    expect(toldAgain.follow.notices[1].decisionId).toBe(
      toldAgain.follow.decisionInForce!.id,
    );
    await post(`/claims/${id}/closure`, clm, {}).expect(201);
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 7 — the employee responsible for a claim', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  it('whoever reports a claim is responsible for it', async () => {
    const mine = await notify(policy, clm);
    expect(mine.follow.responsible?.userId).toBe(clm.userId);
    const theirs = await notify(policy, clm2);
    expect(theirs.follow.responsible?.userId).toBe(clm2.userId);
    expect(mine.follow.responsibleChanges).toEqual([]);
  });

  it('the claim read on its own NAMES its responsible employee — by id, by file and in the list', async () => {
    // Found by a picture of the live record: every demo claim had a responsible employee and
    // the record said nobody was recorded, because one claim was presented with no name lookup.
    const mine = await notify(policy, clm);
    expect((await view(mine.id)).follow.responsible?.name).toContain(FIXTURE);
    expect((await file(mine.id)).claim.follow.responsible?.name).toContain(
      FIXTURE,
    );
    const listed = (
      (await get('/claims', clm).expect(200)).body as { items: ClaimBody[] }
    ).items.find((c) => c.id === mine.id);
    expect(listed?.follow.responsible?.name).toContain(FIXTURE);
  });

  it('a claim from before the change, with nobody responsible, is served as null', async () => {
    const old = await prisma.claim.create({
      data: {
        policyId: policy.policyId,
        customerId: policy.customerId,
        status: 'SENT_TO_COMPANY',
        sentToCompanyOn: utcDay(iso(3)),
        lossDate: utcDay('2026-03-01'),
        estimatedLoss: '2000.000',
      },
    });
    expect((await view(old.id)).follow.responsible).toBeNull();
    // …and it can be given to somebody, from nobody.
    const given = (
      await post(`/claims/${old.id}/responsible`, mgr, {
        toUserId: clm.userId,
        reason: 'Nobody was following this claim.',
      }).expect(201)
    ).body as ClaimBody;
    expect(given.follow.responsible?.userId).toBe(clm.userId);
    expect(given.follow.responsibleChanges[0]).toMatchObject({
      fromUserId: null,
      toUserId: clm.userId,
    });
  });

  it('passing a claim on needs the code, an employee, a reason, an ACTIVE employee and a different one — each refusal by name; then it is recorded with from, to, reason and by whom', async () => {
    const id = (await notify(policy, clm)).id;
    const inactive = await signUp('inactive');
    await prisma.user.update({
      where: { id: inactive.userId },
      data: { isActive: false },
    });
    const reason = 'She is away for the month.';
    const before = await footprint(id);

    // The claims officer holds no `claim.reassign`.
    await post(`/claims/${id}/responsible`, clm, {
      toUserId: clm2.userId,
      reason,
    }).expect(403);

    const cases: [string, object][] = [
      ['CLAIM_REASSIGN_NEEDS_EMPLOYEE', { reason }],
      ['CLAIM_REASSIGN_NEEDS_REASON', { toUserId: clm2.userId }],
      [
        'CLAIM_REASSIGN_NEEDS_REASON',
        { toUserId: clm2.userId, reason: '123456789' },
      ],
      [
        'CLAIM_REASSIGN_EMPLOYEE_NOT_ACTIVE',
        { toUserId: inactive.userId, reason },
      ],
      ['CLAIM_ALREADY_WITH_THAT_EMPLOYEE', { toUserId: clm.userId, reason }],
    ];
    for (const [code, body] of cases) {
      const res = await post(`/claims/${id}/responsible`, mgr, body);
      expect(res.status, code).toBe(422);
      expect(codeOf(res), JSON.stringify(body)).toBe(code);
    }
    expect(await footprint(id)).toEqual(before);

    const moved = (
      await post(`/claims/${id}/responsible`, mgr, {
        toUserId: clm2.userId,
        reason: '1234567890',
      }).expect(201)
    ).body as ClaimBody;
    expect(moved.follow.responsible?.userId).toBe(clm2.userId);
    expect(moved.follow.responsibleChanges).toHaveLength(1);
    const rows = await prisma.claimResponsibleChange.findMany({
      where: { claimId: id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      fromUserId: clm.userId,
      toUserId: clm2.userId,
      reason: '1234567890',
      changedByUserId: mgr.userId,
    });
    // Reassigning moved no state.
    expect(moved.status).toBe('REPORTED');
    expect((await footprint(id)).history).toBe(before.history);
  });

  it('POST /claim-settings/hand-over moves ALL of one employee’s open claims and none of the closed', async () => {
    const leaving = await makeUser('leaving', 'CLAIMS_OFFICER');
    const open1 = (await notify(policy, leaving)).id;
    const open2 = await sentClaim(policy, iso(5), leaving);
    const closed = (await notify(policy, leaving)).id;
    await post(`/claims/${closed}/closure`, leaving, {
      reason: 'The customer withdrew the claim.',
    }).expect(201);
    const reason = 'He has left the office.';

    // What is his, before anything moves: the home counts it and the list filters to it.
    expect(await homeWork(leaving, 'claim_mine_open')).toBe(2);
    const mineBefore = (
      (await get('/claims?responsible=me', leaving).expect(200)).body as {
        items: ClaimBody[];
      }
    ).items.map((i) => i.id);
    expect(mineBefore.sort()).toEqual([open1, open2].sort());
    const clm2MineBefore = await homeWork(clm2, 'claim_mine_open');

    // He is deactivated — and still listed among those holding open claims, inactive first, so
    // the manager can see whose claims have nobody following them.
    await prisma.user.update({
      where: { id: leaving.userId },
      data: { isActive: false },
    });
    interface Holder {
      id: string;
      fullName: string;
      isActive: boolean;
      openClaims: number;
    }
    await get('/claim-settings/open-claim-holders', clm).expect(403);
    const holders = (
      await get('/claim-settings/open-claim-holders', mgr).expect(200)
    ).body as Holder[];
    expect(holders.find((h) => h.id === leaving.userId)).toMatchObject({
      isActive: false,
      openClaims: 2,
    });
    const clm2Before =
      holders.find((h) => h.id === clm2.userId)?.openClaims ?? 0;
    const activeFlags = holders.map((h) => h.isActive);
    expect(activeFlags).toContain(true);
    expect(activeFlags.lastIndexOf(false)).toBeLessThan(
      activeFlags.indexOf(true),
    );

    await post('/claim-settings/hand-over', clm, {
      fromUserId: leaving.userId,
      toUserId: clm2.userId,
      reason,
    }).expect(403);
    const cases: [string, object][] = [
      ['CLAIM_HANDOVER_NEEDS_FROM', { toUserId: clm2.userId, reason }],
      ['CLAIM_REASSIGN_NEEDS_EMPLOYEE', { fromUserId: leaving.userId, reason }],
      [
        'CLAIM_REASSIGN_NEEDS_REASON',
        { fromUserId: leaving.userId, toUserId: clm2.userId },
      ],
      [
        'CLAIM_ALREADY_WITH_THAT_EMPLOYEE',
        { fromUserId: clm2.userId, toUserId: clm2.userId, reason },
      ],
    ];
    for (const [code, body] of cases) {
      const res = await post('/claim-settings/hand-over', mgr, body);
      expect(res.status, code).toBe(422);
      expect(codeOf(res), JSON.stringify(body)).toBe(code);
    }
    const responsibleOf = async (id: string) =>
      (
        await prisma.claim.findUniqueOrThrow({
          where: { id },
          select: { responsibleUserId: true },
        })
      ).responsibleUserId;
    for (const id of [open1, open2, closed]) {
      expect(await responsibleOf(id)).toBe(leaving.userId);
    }

    const res = await post('/claim-settings/hand-over', mgr, {
      fromUserId: leaving.userId,
      toUserId: clm2.userId,
      reason,
    });
    expect(res.status).toBeLessThan(300);
    // Module 16 («left from module 12» item 3): his open customer requests move with them.
    expect(res.body).toEqual({
      moved: 2,
      remaining: 0,
      requestsMoved: 0,
      requestsRemaining: 0,
    });
    expect(await responsibleOf(open1)).toBe(clm2.userId);
    expect(await responsibleOf(open2)).toBe(clm2.userId);
    expect(await responsibleOf(closed)).toBe(leaving.userId);

    const changes = await prisma.claimResponsibleChange.findMany({
      where: { claimId: { in: [open1, open2, closed] } },
    });
    expect(changes.map((c) => c.claimId).sort()).toEqual([open1, open2].sort());
    for (const change of changes) {
      expect(change).toMatchObject({
        fromUserId: leaving.userId,
        toUserId: clm2.userId,
        reason,
        changedByUserId: mgr.userId,
      });
    }

    // He holds no open claim now, so he is off the list; the two are counted under her.
    const after = (
      await get('/claim-settings/open-claim-holders', mgr).expect(200)
    ).body as Holder[];
    expect(after.find((h) => h.id === leaving.userId)).toBeUndefined();
    expect(after.find((h) => h.id === clm2.userId)).toMatchObject({
      isActive: true,
      openClaims: clm2Before + 2,
    });
    expect(await homeWork(clm2, 'claim_mine_open')).toBe(clm2MineBefore + 2);
    const hers = (await get('/claims?responsible=me', clm2).expect(200))
      .body as {
      items: ClaimBody[];
      total: number;
    };
    expect(hers.total).toBe(clm2MineBefore + 2);
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 8 — «لم يتم الرد في الوقت المحدد»: three companies, three periods', () => {
  let insurerA: string; // agreement: 2 working days
  let insurerB: string; // agreement: 5 working days
  let insurerC: string; // no agreement: the office's own figure
  let policyA: PlantedPolicy;
  let policyB: PlantedPolicy;
  let policyC: PlantedPolicy;
  let officeDays: number;
  let holidays: Set<string>;
  let claimA: string;
  let claimB: string;

  /** A working day of these three companies: not Friday, not Saturday, not an official holiday.
   *  Written here independently of the product's own counter. */
  function isWorkingDay(day: Date): boolean {
    const weekday = day.getUTCDay();
    return (
      weekday !== 5 &&
      weekday !== 6 &&
      !holidays.has(day.toISOString().slice(0, 10))
    );
  }
  /** The latest day D such that EXACTLY `elapsed` working days lie in (D, today]. */
  function sentOnWithWorkingDaysElapsed(elapsed: number): Date {
    let day = utcDay(iso(0));
    let counted = 0;
    while (counted < elapsed) {
      if (isWorkingDay(day)) counted += 1;
      day = new Date(day.getTime() - DAY_MS);
    }
    return day;
  }
  async function plantSentOn(claimId: string, sentOn: Date): Promise<void> {
    await prisma.claim.update({
      where: { id: claimId },
      data: { sentToCompanyOn: sentOn },
    });
  }
  function agreement(insurerId: string, claimResponseDays: number) {
    return post(`/insurers/${insurerId}/agreement`, mgr, {
      agreementReference: `${FIXTURE}-${claimResponseDays}`,
      claimResponseDays,
    });
  }

  beforeAll(async () => {
    const make = async (label: string) => {
      const insurer = await makeLocalInsurer(`${FIXTURE} ${label}`);
      // The company's own week, stated — so the count below does not depend on the office's.
      await prisma.insurer.update({
        where: { id: insurer.id },
        data: { restDays: [5, 6] },
      });
      return insurer.id;
    };
    insurerA = await make('company A');
    insurerB = await make('company B');
    insurerC = await make('company C');
    await agreement(insurerA, 2).expect(201);
    await agreement(insurerB, 5).expect(201);
    policyA = await plantPolicy(insurerA, 'Property All Risks', 'LATE');
    policyB = await plantPolicy(insurerB, 'Property All Risks', 'LATE');
    policyC = await plantPolicy(insurerC, 'Property All Risks', 'LATE');
    officeDays = (
      await prisma.slaPolicy.findFirstOrThrow({
        where: {
          processType: 'claim_followup_insurer_response',
          workflowState: null,
          status: 'ACTIVE',
          effectiveTo: null,
        },
        select: { durationValue: true },
      })
    ).durationValue;
    holidays = new Set(
      (
        await rawPrisma.officialHoliday.findMany({
          select: { observedOn: true },
        })
      ).map((h) => h.observedOn.toISOString().slice(0, 10)),
    );
  });

  it('each claim begins with ITS company’s period and says where the number came from', async () => {
    const a = await notify(policyA);
    const b = await notify(policyB);
    const c = await notify(policyC);
    claimA = a.id;
    claimB = b.id;
    expect([
      a.follow.responsePeriodDays,
      a.follow.responsePeriodSource,
    ]).toEqual([2, 'AGREEMENT']);
    expect([
      b.follow.responsePeriodDays,
      b.follow.responsePeriodSource,
    ]).toEqual([5, 'AGREEMENT']);
    expect([
      c.follow.responsePeriodDays,
      c.follow.responsePeriodSource,
    ]).toEqual([officeDays, 'OFFICE']);
    // The fixture really has three different numbers.
    expect(new Set([2, 5, officeDays]).size).toBe(3);
  });

  it('a changed agreement is a new row; the open claim keeps the number it began with and a new claim takes the new one', async () => {
    await agreement(insurerA, 7).expect(201);
    const rows = await prisma.insurerAgreement.findMany({
      where: { insurerId: insurerA },
      orderBy: { createdAt: 'asc' },
      select: { claimResponseDays: true, effectiveTo: true },
    });
    expect(rows.map((r) => r.claimResponseDays)).toEqual([2, 7]);
    expect(rows[0].effectiveTo).not.toBeNull();
    expect(rows[1].effectiveTo).toBeNull();

    expect((await view(claimA)).follow.responsePeriodDays).toBe(2);
    const fresh = await notify(policyA);
    expect([
      fresh.follow.responsePeriodDays,
      fresh.follow.responsePeriodSource,
    ]).toEqual([7, 'AGREEMENT']);
  });

  it('sent on the same day, the claim of the two-day company is late and the claim of the five-day company is not', async () => {
    await post(`/claims/${claimA}/sent`, clm, {}).expect(201);
    await post(`/claims/${claimB}/sent`, clm, {}).expect(201);
    // Nobody is late on the day of sending.
    expect((await file(claimA)).claim.follow.late).toBe(false);

    const sentOn = sentOnWithWorkingDaysElapsed(3);
    await plantSentOn(claimA, sentOn);
    await plantSentOn(claimB, sentOn);

    const a = await file(claimA);
    expect(a.claim.follow.late).toBe(true);
    expect(a.claim.follow.lateSince).not.toBeNull();
    const b = await file(claimB);
    expect(b.claim.follow.late).toBe(false);
    expect(b.claim.follow.lateSince).toBeNull();
  });

  it('the boundary, on the company’s working days: one working day short of the period is not late, the period fully elapsed is', async () => {
    // Company B, five working days. Fridays, Saturdays and official holidays are not counted,
    // so the two planted dates are found by counting working days back from today.
    const short = await sentClaim(policyB, iso(0));
    const full = await sentClaim(policyB, iso(0));
    const shortOn = sentOnWithWorkingDaysElapsed(4);
    const fullOn = sentOnWithWorkingDaysElapsed(5);
    await plantSentOn(short, shortOn);
    await plantSentOn(full, fullOn);
    // The two dates are different days, and more than five CALENDAR days back — the count is of
    // working days, or `short` would already be late.
    expect(fullOn.getTime()).toBeLessThan(shortOn.getTime());
    expect(Date.now() - shortOn.getTime()).toBeGreaterThanOrEqual(4 * DAY_MS);

    expect((await file(short)).claim.follow.late).toBe(false);
    expect((await file(full)).claim.follow.late).toBe(true);
  });

  it('the list returns the late claims first', async () => {
    const res = await get(
      `/claims?search=${encodeURIComponent(`${FIXTURE}-LATE`)}`,
      clm,
    ).expect(200);
    const items = (res.body as { items: ClaimBody[] }).items;
    const late = items.map((i) => i.follow.late);
    expect(late.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    expect(late.filter((l) => !l).length).toBeGreaterThanOrEqual(2);
    // Every late claim comes before every claim that is not.
    expect(late.lastIndexOf(true)).toBeLessThan(late.indexOf(false));

    // `late=true` narrows the same list to the late ones and nothing else.
    const onlyLate = (
      (
        await get(
          `/claims?late=true&search=${encodeURIComponent(`${FIXTURE}-LATE`)}`,
          clm,
        ).expect(200)
      ).body as { items: ClaimBody[] }
    ).items;
    expect(onlyLate.map((i) => i.id).sort()).toEqual(
      items
        .filter((i) => i.follow.late)
        .map((i) => i.id)
        .sort(),
    );
    expect(onlyLate.every((i) => i.follow.late)).toBe(true);
    // …and the home counts at least these as «the company has not answered in time».
    expect(await homeWork(clm, 'claim_company_late')).toBeGreaterThanOrEqual(
      onlyLate.length,
    );
  });

  it('a claim the company asked for papers on is NOT late; the clock restarts the day its papers are complete', async () => {
    const id = await sentClaim(policyA, iso(0));
    await post(`/claims/${id}/papers-asked`, clm, {
      note: 'The company asked for the repair estimate.',
    }).expect(201);
    await plantSentOn(id, utcDay(iso(60)));
    const asked = await file(id);
    expect(asked.claim.status).toBe('COMPANY_ASKED_FOR_PAPERS');
    expect(asked.claim.follow.late).toBe(false);
    expect(asked.claim.follow.lateSince).toBeNull();

    // Papers complete today: back with the company, and counted from TODAY, not from the send.
    await post(`/claims/${id}/papers-complete`, clm, {}).expect(201);
    const back = await file(id);
    expect(back.claim.status).toBe('SENT_TO_COMPANY');
    expect(back.claim.follow.late).toBe(false);
    // The wait is read from the LATER of the two dates: sent sixty days ago, complete today.
    expect(back.claim.follow.sentToCompanyOn).toBe(iso(60));
    expect(back.claim.followUp.awaitingInsurerSince?.slice(0, 10)).toBe(iso(0));

    // …and from that day the same period runs: complete long ago, with no answer, is late.
    await prisma.claim.update({
      where: { id },
      data: { papersCompleteOn: utcDay(iso(30)) },
    });
    expect((await file(id)).claim.follow.late).toBe(true);
  });

  it('late is an alert, never a block: a late claim takes every act a claim on time takes', async () => {
    expect((await file(claimA)).claim.follow.late).toBe(true);
    const asked = (
      await post(`/claims/${claimA}/papers-asked`, clm, {
        note: 'The company asked for one more paper.',
      }).expect(201)
    ).body as ClaimBody;
    expect(asked.status).toBe('COMPANY_ASKED_FOR_PAPERS');
    expect(asked.follow.late).toBe(false);
    const decided = (
      await decide(claimA, {
        decision: 'APPROVED',
        decidedOn: iso(0),
        approvedAmount: '1000.000',
      }).expect(201)
    ).body as ClaimBody;
    expect(decided.status).toBe('COMPANY_DECIDED');
    expect(decided.follow.late).toBe(false);
  });

  describe('«راكد» — the office’s own limit', () => {
    let fiveDays: string;
    let sixDays: string;

    beforeAll(async () => {
      const plant = async (days: number) =>
        (
          await prisma.claim.create({
            data: {
              policyId: policyC.policyId,
              customerId: policyC.customerId,
              status: 'REPORTED',
              lossDate: utcDay('2026-03-01'),
              estimatedLoss: '2000.000',
              // an hour past the whole day, so the count cannot tip during the test
              createdAt: new Date(Date.now() - days * DAY_MS - 3_600_000),
            },
          })
        ).id;
      fiveDays = await plant(5);
      sixDays = await plant(6);
    });

    const setLimit = (as: Actor, days: number | null) =>
      request(server())
        .put('/claim-settings/stale-limit')
        .set(bearer(as))
        .send({ days });

    it('with no limit set, no claim is ever stale', async () => {
      await setLimit(mgr, 5).expect(403); // the manager holds no claim.followup.manage
      const res = await setLimit(clm, null).expect(200);
      expect(res.body).toEqual({ days: null });
      for (const id of [fiveDays, sixDays]) {
        expect((await file(id)).stale).toEqual({
          limitDays: null,
          isStale: false,
        });
      }
    });

    it('with a limit of five days, five days in one state is not stale and six is', async () => {
      expect((await setLimit(clm, 5).expect(200)).body).toEqual({ days: 5 });
      expect(
        (await get('/claim-settings/stale-limit', clm).expect(200)).body,
      ).toEqual({ days: 5 });
      expect((await file(fiveDays)).stale).toEqual({
        limitDays: 5,
        isStale: false,
      });
      expect((await file(sixDays)).stale).toEqual({
        limitDays: 5,
        isStale: true,
      });
      // The limit is a positive whole number or nothing.
      await setLimit(clm, 0).expect(400);
      // A closed claim is never stale.
      await post(`/claims/${sixDays}/closure`, clm, {
        reason: 'Closed to show a closed claim is never stale.',
      }).expect(201);
      await prisma.claimStatusHistory.updateMany({
        where: { claimId: sixDays },
        data: { changedAt: new Date(Date.now() - 30 * DAY_MS) },
      });
      expect((await file(sixDays)).stale.isStale).toBe(false);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 9 — the company’s fourteen days, from the day its papers were complete', () => {
  let motor: PlantedPolicy;

  beforeAll(async () => {
    motor = await plantPolicy(insurerPlain, 'Motor Comprehensive');
  });

  it('without the papers-complete date the period has not started: no last day, no count, nothing passed', async () => {
    const id = await sentClaim(motor, iso(40));
    const period = (await file(id)).decisionPeriod;
    expect(period).toMatchObject({
      applies: true,
      days: 14,
      papersCompleteOn: null,
      lastDay: null,
      daysElapsed: null,
      passed: false,
    });
    expect(period.sourceReference).toContain(NO_ARTICLE_SENTENCE);
  });

  it('day fourteen has not passed and day fifteen has — and the days are CALENDAR days, Fridays and Saturdays counted', async () => {
    const onDay14 = await sentClaim(motor, iso(40));
    const onDay15 = await sentClaim(motor, iso(40));
    const done = (
      await post(`/claims/${onDay14}/papers-complete`, clm, {
        completeOn: iso(14),
        note: 'The company confirmed the file is complete.',
      }).expect(201)
    ).body as ClaimBody;
    expect(done.follow.papersCompleteOn).toBe(iso(14));
    expect(done.status).toBe('SENT_TO_COMPANY');
    await post(`/claims/${onDay15}/papers-complete`, clm, {
      completeOn: iso(15),
    }).expect(201);

    const at14 = (await file(onDay14)).decisionPeriod;
    expect(at14.papersCompleteOn?.slice(0, 10)).toBe(iso(14));
    // the last day is the date plus fourteen calendar days — which is today
    expect(at14.lastDay?.slice(0, 10)).toBe(addDays(iso(14), 14));
    expect(at14.lastDay?.slice(0, 10)).toBe(iso(0));
    expect(at14.daysElapsed).toBe(14);
    expect(at14.passed).toBe(false);

    const at15 = (await file(onDay15)).decisionPeriod;
    expect(at15.lastDay?.slice(0, 10)).toBe(iso(1));
    expect(at15.daysElapsed).toBe(15);
    expect(at15.passed).toBe(true);

    // Any fourteen consecutive days hold two Fridays and two Saturdays. Counted as working
    // days, fourteen would end four days LATER than this last day.
    const span = Array.from({ length: 14 }, (_, i) =>
      utcDay(addDays(iso(14), i + 1)).getUTCDay(),
    );
    expect(span.filter((d) => d === 5 || d === 6)).toHaveLength(4);

    // Once the company decides, nothing has «passed».
    await decide(onDay15, {
      decision: 'APPROVED',
      decidedOn: iso(0),
      approvedAmount: '1000.000',
    }).expect(201);
    expect((await file(onDay15)).decisionPeriod.passed).toBe(false);
  });

  it('on any other line the date is still recorded and NOTHING is counted from it, even past day fifteen', async () => {
    const property = await plantPolicy(insurerPlain, 'Property All Risks');
    const id = await sentClaim(property, iso(40));
    const done = (
      await post(`/claims/${id}/papers-complete`, clm, {
        completeOn: iso(15),
      }).expect(201)
    ).body as ClaimBody;
    expect(done.follow.papersCompleteOn).toBe(iso(15));
    expect((await file(id)).decisionPeriod).toMatchObject({
      applies: false,
      days: null,
      lastDay: null,
      daysElapsed: null,
      passed: false,
    });
  });

  it('the papers-complete date is not in the future and not before the claim went to the company', async () => {
    const id = await sentClaim(motor, iso(10));
    const future = await post(`/claims/${id}/papers-complete`, clm, {
      completeOn: iso(-1),
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('CLAIM_DATE_IN_FUTURE');
    const early = await post(`/claims/${id}/papers-complete`, clm, {
      completeOn: iso(11),
    });
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('CLAIM_DATE_BEFORE_PREVIOUS_STEP');
    expect((await file(id)).decisionPeriod.papersCompleteOn).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 10 — the vehicle-claim figures, shown as reference', () => {
  it('a motor claim’s file carries the six figures — 3, 3, 14, 5, 10 and 3000 — each with its source and with no article and no page', async () => {
    const motor = await plantPolicy(insurerPlain, 'Motor Comprehensive');
    const id = (await notify(motor)).id;
    const body = await file(id);
    expect(body.papers.lineFamily).toBe('motor');
    expect(body.motorReference).not.toBeNull();
    const rows = body.motorReference!;
    expect(rows.map((r) => r.code)).toEqual(Object.keys(MOTOR_VALUES));
    expect(rows.map((r) => Number(r.value))).toEqual([3, 3, 14, 5, 10, 3000]);
    for (const row of rows) {
      expect(row.sourceReference, row.code).toContain(NO_ARTICLE_SENTENCE);
      // The file view invents no citation: a row has no article and no page to show.
      expect(Object.keys(row), row.code).not.toContain('sourceArticle');
      expect(Object.keys(row), row.code).not.toContain('sourcePrintedPage');
    }

    // The same six rows as the legal-values register serves them: article empty, page empty.
    const register = (await get('/legal-values', declarer).expect(200))
      .body as {
      code: string;
      numericValue: string | null;
      sourceArticle: string | null;
      sourcePrintedPage: number | null;
      sourceReference: string;
    }[];
    const motorRows = register.filter((r) => r.code in MOTOR_VALUES);
    expect(motorRows).toHaveLength(6);
    for (const row of motorRows) {
      expect(row.sourceArticle ?? '', row.code).toBe('');
      expect(row.sourcePrintedPage, row.code).toBeNull();
      expect(Number(row.numericValue), row.code).toBe(MOTOR_VALUES[row.code]);
    }
  });

  it('a claim on any other line carries none, and its fourteen-day period does not apply', async () => {
    const property = await plantPolicy(insurerPlain, 'Property All Risks');
    const id = (await notify(property)).id;
    const body = await file(id);
    expect(body.papers.lineFamily).toBe('property');
    expect(body.motorReference).toBeNull();
    expect(body.decisionPeriod).toMatchObject({ applies: false, days: null });
  });

  it('an office cannot write one of these figures: the office’s own declare route refuses a provider code', async () => {
    const code = 'MOTOR_CLAIM_INSPECTION_WORKING_DAYS';
    const providerRows = () =>
      rawPrisma.legalValue.findMany({
        where: { code },
        orderBy: { createdAt: 'asc' },
      });
    const before = await providerRows();
    expect(before).toHaveLength(1);
    expect(before[0].organizationId).toBeNull();

    let res: request.Response;
    try {
      res = await post('/legal-values', declarer, {
        code,
        name: 'An office’s own inspection period',
        kind: 'WORKING_DAYS',
        numericValue: '9',
        sourceReference: `${FIXTURE} an office attempt on a provider figure`,
        effectiveFrom: '2026-01-01',
      });
    } finally {
      // Whatever the answer, no office row for a provider code is left behind: one would make
      // every read of this code refuse for the whole office.
      await rawPrisma.legalValue.deleteMany({
        where: { code, organizationId: { not: null } },
      });
    }
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(await providerRows()).toEqual(before);
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 11 — the papers of a claim', () => {
  let motor: PlantedPolicy;
  let claimId: string;
  let policeReportId: string;
  let medicalReportId: string;
  let ordinary: PaperView;
  let medical: PaperView;
  const ordinaryBytes = pdf('police report');
  const medicalBytes = pdf('medical report');
  const POLICE = `${FIXTURE} police report`;
  const MEDICAL = `${FIXTURE} medical report`;

  const upload = (as: Actor = clm) =>
    request(server()).post(`/claims/${claimId}/papers`).set(bearer(as));
  const requiredFor = async (family: string, as: Actor = clm) =>
    (
      (await get('/claim-settings/required-papers', as).expect(200))
        .body as RequiredPapersBody[]
    ).find((f) => f.lineFamily === family)!.papers;

  beforeAll(async () => {
    motor = await plantPolicy(insurerPlain, 'Motor Comprehensive');
    claimId = (await notify(motor)).id;
  });

  it('the required list is empty until the office writes it', async () => {
    expect(await requiredFor('motor')).toEqual([]);
    const papers = (await file(claimId)).papers;
    expect(papers).toMatchObject({
      lineFamily: 'motor',
      required: [],
      missing: 0,
      uploaded: [],
    });
  });

  it('adding a required paper needs claim.required-papers.manage; a duplicate is refused CLAIM_REQUIRED_PAPER_DUPLICATE; a line is required', async () => {
    await post('/claim-settings/required-papers', clm, {
      lineFamily: 'motor',
      title: POLICE,
    }).expect(403);
    expect(await requiredFor('motor')).toEqual([]);

    const noLine = await post('/claim-settings/required-papers', mgr, {
      title: POLICE,
    });
    expect(noLine.status).toBe(422);
    expect(codeOf(noLine)).toBe('CLAIM_REQUIRED_PAPER_NEEDS_LINE');
    const noTitle = await post('/claim-settings/required-papers', mgr, {
      lineFamily: 'motor',
    });
    expect(noTitle.status).toBe(422);
    expect(codeOf(noTitle)).toBe('CLAIM_PAPER_NEEDS_TITLE');

    const added = await post('/claim-settings/required-papers', mgr, {
      lineFamily: 'motor',
      title: POLICE,
    }).expect(201);
    policeReportId = (added.body as { id: string }).id;
    expect(added.body).toEqual({
      id: policeReportId,
      title: POLICE,
      isMedical: false,
    });

    const duplicate = await post('/claim-settings/required-papers', mgr, {
      lineFamily: 'motor',
      title: POLICE,
    });
    expect(duplicate.status).toBe(409);
    expect(codeOf(duplicate)).toBe('CLAIM_REQUIRED_PAPER_DUPLICATE');
    // The same title on ANOTHER line is not a duplicate.
    await post('/claim-settings/required-papers', mgr, {
      lineFamily: 'marine',
      title: POLICE,
    }).expect(201);

    const med = await post('/claim-settings/required-papers', mgr, {
      lineFamily: 'motor',
      title: MEDICAL,
      isMedical: true,
    }).expect(201);
    medicalReportId = (med.body as { id: string }).id;

    expect(await requiredFor('motor')).toEqual([
      { id: policeReportId, title: POLICE, isMedical: false },
      { id: medicalReportId, title: MEDICAL, isMedical: true },
    ]);
    expect((await requiredFor('property')).length).toBe(0);
  });

  it('the claim shows what is missing, and the count shrinks when a paper is uploaded against its required row', async () => {
    const before = (await file(claimId)).papers;
    expect(before.missing).toBe(2);
    expect(before.required.map((r) => r.received)).toEqual([false, false]);

    const res = await upload()
      .field('requiredPaperId', policeReportId)
      .attach('file', ordinaryBytes, `${FIXTURE}-police.pdf`)
      .expect(201);
    ordinary = res.body as PaperView;
    expect(ordinary).toMatchObject({
      title: POLICE,
      fileName: `${FIXTURE}-police.pdf`,
      isMedical: false,
      hasFile: true,
      canOpen: true,
      requiredPaperId: policeReportId,
    });

    const after = (await file(claimId)).papers;
    expect(after.missing).toBe(1);
    expect(after.required).toEqual([
      { id: policeReportId, title: POLICE, isMedical: false, received: true },
      { id: medicalReportId, title: MEDICAL, isMedical: true, received: false },
    ]);
    expect(after.uploaded.map((u) => u.id)).toEqual([ordinary.id]);
    // Uploading a paper moved no state.
    expect((await footprint(claimId)).status).toBe('REPORTED');

    // A paper of the office's own naming, against no required row, shrinks nothing.
    await upload()
      .field('title', 'A photograph of the damage')
      .attach('file', PNG, `${FIXTURE}-photo.png`)
      .expect(201);
    expect((await file(claimId)).papers.missing).toBe(1);
  });

  it('a file over 2 MiB is refused CLAIM_PAPER_FILE_TOO_LARGE and one of exactly 2 MiB is stored; a file that is neither PDF nor image is refused CLAIM_PAPER_NOT_PDF_OR_IMAGE; no file and no title each have their code', async () => {
    const TWO_MIB = 2 * 1024 * 1024;
    const before = (await footprint(claimId)).documents;

    const tooLarge = await upload()
      .field('title', 'Too large')
      .attach('file', pdf('too large', TWO_MIB + 1), `${FIXTURE}-large.pdf`);
    expect(tooLarge.status).toBe(422);
    expect(codeOf(tooLarge)).toBe('CLAIM_PAPER_FILE_TOO_LARGE');

    // Read by its CONTENT: a zip named .pdf is refused, whatever it is called.
    const notPdf = await upload()
      .field('title', 'Not a pdf')
      .attach(
        'file',
        Buffer.from('PK\u0003\u0004 a zip'),
        `${FIXTURE}-zip.pdf`,
      );
    expect(notPdf.status).toBe(422);
    expect(codeOf(notPdf)).toBe('CLAIM_PAPER_NOT_PDF_OR_IMAGE');

    const noFile = await upload().field('title', 'No file');
    expect(noFile.status).toBe(422);
    expect(codeOf(noFile)).toBe('UPLOAD_FILE_NOT_ATTACHED');

    const noTitle = await upload().attach(
      'file',
      pdf('no title'),
      `${FIXTURE}-untitled.pdf`,
    );
    expect(noTitle.status).toBe(422);
    expect(codeOf(noTitle)).toBe('CLAIM_PAPER_NEEDS_TITLE');

    expect((await footprint(claimId)).documents).toBe(before);

    const exact = await upload()
      .field('title', 'Exactly two mebibytes')
      .attach('file', pdf('exact', TWO_MIB), `${FIXTURE}-exact.pdf`)
      .expect(201);
    expect((exact.body as PaperView).hasFile).toBe(true);
    expect((await footprint(claimId)).documents).toBe(before + 1);
  });

  it('a medical paper is LISTED for a reader without claim.medical-document.read and opened only by a holder: the reader is refused CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE', async () => {
    const res = await upload()
      .field('requiredPaperId', medicalReportId)
      .attach('file', medicalBytes, `${FIXTURE}-medical.pdf`)
      .expect(201);
    medical = res.body as PaperView;
    expect(medical).toMatchObject({
      title: MEDICAL,
      isMedical: true,
      canOpen: true,
    });
    expect((await file(claimId)).papers.missing).toBe(0);

    // The reader sees the row — that the paper exists — and is told he cannot open it.
    const readerRows = (await file(claimId, reader)).papers.uploaded;
    const listed = readerRows.find((u) => u.id === medical.id);
    expect(listed).toMatchObject({
      title: MEDICAL,
      isMedical: true,
      canOpen: false,
    });
    const refused = await get(
      `/claims/${claimId}/papers/${medical.id}/file`,
      reader,
    );
    expect(refused.status).toBe(403);
    expect(codeOf(refused)).toBe('CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE');

    // The holder downloads it, byte for byte.
    const opened = await download(
      `/claims/${claimId}/papers/${medical.id}/file`,
      clm,
    ).expect(200);
    expect(sha256(opened.body as Buffer)).toBe(sha256(medicalBytes));

    // And the same reader opens the ORDINARY paper: what refuses him is the medical code alone.
    expect(readerRows.find((u) => u.id === ordinary.id)?.canOpen).toBe(true);
    const plain = await download(
      `/claims/${claimId}/papers/${ordinary.id}/file`,
      reader,
    ).expect(200);
    expect(sha256(plain.body as Buffer)).toBe(sha256(ordinaryBytes));

    // A paper is opened through ITS claim only.
    const other = (await notify(motor)).id;
    await get(`/claims/${other}/papers/${medical.id}/file`, clm).expect(404);
  });

  it('neither kind of claim paper is reachable on the generic document routes — by id, content, list or search', async () => {
    const links = await prisma.claimDocument.findMany({
      where: { id: { in: [ordinary.id, medical.id] } },
      include: { document: true },
    });
    const byLink = new Map(links.map((l) => [l.id, l.document]));
    expect(byLink.get(ordinary.id)).toMatchObject({
      category: 'CLAIM_PAPER',
      classification: 'CONFIDENTIAL',
    });
    expect(byLink.get(medical.id)).toMatchObject({
      category: 'CLAIM_MEDICAL_PAPER',
      classification: 'HIGHLY_CONFIDENTIAL',
    });

    // A control the generic register DOES serve: an old-style note on the same claim, with a
    // file name the search below will also match — so an empty answer is not vacuous.
    const controlName = `${FIXTURE}-control.pdf`;
    // Written the way the old route left such a row — that route is closed now (decision 229
    // answer 9), and the rows it wrote stay readable, which is what this control stands on.
    const control = await prisma.document.create({
      data: {
        category: 'CLAIM',
        classification: 'CONFIDENTIAL',
        fileName: controlName,
        storageRef: `s3://${FIXTURE}/control`,
        uploadedByUserId: clm.userId,
        // One write: since module 11 a document that belongs to nothing is refused.
        claimDocuments: { create: { claimId, docType: 'correspondence' } },
      },
      select: { id: true },
    });

    // Both `clm` (who may open a medical paper) and `reader` hold `document.read`.
    for (const as of [clm, reader]) {
      await get(`/documents/${control.id}`, as).expect(200);
      for (const document of byLink.values()) {
        await get(`/documents/${document.id}`, as).expect(404);
        await get(`/documents/${document.id}/content`, as).expect(404);
      }
      for (const category of ['CLAIM_PAPER', 'CLAIM_MEDICAL_PAPER']) {
        const listed = await get(`/documents?category=${category}`, as).expect(
          200,
        );
        expect(listed.body, category).toEqual([]);
      }
      const found = (
        await get(
          `/documents/search?q=${encodeURIComponent(FIXTURE)}`,
          as,
        ).expect(200)
      ).body as { id: string; fileName: string }[];
      const foundIds = found.map((f) => f.id);
      expect(foundIds).toContain(control.id);
      for (const document of byLink.values()) {
        expect(foundIds).not.toContain(document.id);
      }
      expect(found.map((f) => f.fileName)).toEqual([controlName]);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════

describe('item 12 — the loss adjuster', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  const record = (claimId: string, body: object, as: Actor = clm) =>
    request(server())
      .put(`/claims/${claimId}/adjuster`)
      .set(bearer(as))
      .send(body);

  it('needs a name — CLAIM_ADJUSTER_NEEDS_NAME — and the code', async () => {
    const id = (await notify(policy)).id;
    for (const body of [{}, { name: '   ' }, { firm: 'A firm' }]) {
      const res = await record(id, body);
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('CLAIM_ADJUSTER_NEEDS_NAME');
    }
    await record(id, { name: 'An adjuster' }, mgr).expect(403);
    expect(await prisma.adjuster.count({ where: { claimId: id } })).toBe(0);
    expect((await file(id)).adjuster).toBeNull();
  });

  it('an EXPIRED licence is accepted and shown as expired; a licence that expires today is not expired', async () => {
    const id = (await notify(policy)).id;
    await record(id, {
      name: 'Samir the adjuster',
      firm: 'A firm of adjusters',
      licenceNumber: 'LA-0042',
      licenceExpiresOn: iso(1),
    }).expect(200);
    expect((await file(id)).adjuster).toMatchObject({
      name: 'Samir the adjuster',
      licenceExpiresOn: iso(1),
      licenceExpired: true,
    });

    // Recording him again replaces the one row; it does not add a second.
    await record(id, {
      name: 'Samir the adjuster',
      licenceExpiresOn: iso(0),
    }).expect(200);
    expect(await prisma.adjuster.count({ where: { claimId: id } })).toBe(1);
    expect((await file(id)).adjuster).toMatchObject({
      licenceExpiresOn: iso(0),
      licenceExpired: false,
    });

    // No expiry recorded is not «expired» either.
    await record(id, { name: 'Samir the adjuster' }).expect(200);
    expect((await file(id)).adjuster).toMatchObject({
      licenceExpiresOn: null,
      licenceExpired: false,
    });
    // Recording an adjuster moved no state.
    expect((await footprint(id)).status).toBe('REPORTED');
  });
});

describe('used wrong — two people at once, and nobody signed in', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks');
  });

  it('two employees send the same claim at the same moment: one is recorded, the other is told it has moved, and there is ONE status row', async () => {
    const claim = await notify(policy);
    const [a, b] = await Promise.all([
      post(`/claims/${claim.id}/sent`, clm, { sentOn: iso(2) }),
      post(`/claims/${claim.id}/sent`, clm2, { sentOn: iso(1) }),
    ]);
    // ONE is recorded. The other is refused — 409 when it lost the write itself, 422 when it
    // read the claim after the first had already moved it; which of the two is timing.
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(201);
    expect([409, 422]).toContain(statuses[1]);
    const after = await footprint(claim.id);
    expect(after.status).toBe('SENT_TO_COMPANY');
    expect(
      await prisma.claimStatusHistory.count({
        where: { claimId: claim.id, toStatus: 'SENT_TO_COMPANY' },
      }),
    ).toBe(1);
  });

  it('two employees record the company’s decision at the same moment: ONE decision is in force', async () => {
    const id = await sentClaim(policy);
    const body = {
      decision: 'APPROVED',
      decidedOn: iso(1),
      approvedAmount: '1000.000',
    };
    const [a, b] = await Promise.all([
      decide(id, body, clm),
      decide(id, body, clm2),
    ]);
    // ONE is recorded. The other is refused — 409 when it lost the write itself, 422 when it
    // read the claim after the first had already moved it; which of the two is timing.
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(201);
    expect([409, 422]).toContain(statuses[1]);
    expect(
      await prisma.claimCompanyDecision.count({ where: { claimId: id } }),
    ).toBe(1);
  });

  it('with no session a write is answered 401 and nothing is written', async () => {
    const claim = await notify(policy);
    const res = await request(server())
      .post(`/claims/${claim.id}/sent`)
      .send({ sentOn: iso(1) });
    expect(res.status).toBe(401);
    expect((await footprint(claim.id)).status).toBe('REPORTED');
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// DECISION 229 — the owner's twelve answers. Each changed answer has both of its sides here.

describe('decision 229 — the answers that changed what was built', () => {
  let policy: PlantedPolicy;

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks', 'D229');
  });

  async function decided(): Promise<string> {
    const id = await sentClaim(policy);
    await decide(id, {
      decision: 'APPROVED',
      decidedOn: iso(1),
      approvedAmount: '1200.000',
    }).expect(201);
    return id;
  }

  describe('answer 5 — closing when the customer cannot be reached', () => {
    const REASON =
      'Called three times over two weeks; the number is out of service.';

    it('closes a decided claim with its written reason, says «closed without telling the customer», and stamps NO telling', async () => {
      const id = await decided();
      const closed = (
        await post(`/claims/${id}/closure`, clm, {
          reason: REASON,
          customerNotReached: true,
        }).expect(201)
      ).body as ClaimBody;
      expect(closed.status).toBe('CLOSED');
      expect(closed.follow.closedWithoutTellingCustomer).toBe(true);
      expect(closed.follow.closedReason).toBe(REASON);
      // ⛔ Never «customer told» without its stamp: no notice, and no history row says so.
      expect(closed.follow.notices).toEqual([]);
      expect(closed.follow.customerToldOfDecisionInForce).toBe(false);
      expect(closed.statusHistory.map((h) => h.toStatus)).not.toContain(
        'CUSTOMER_TOLD',
      );
      expect(closed.statusHistory.at(-1)).toMatchObject({
        fromStatus: 'COMPANY_DECIDED',
        toStatus: 'CLOSED',
      });
      // …and it reads the same in the list.
      const listed = (
        (
          await get(
            `/claims?stage=CLOSED&search=${encodeURIComponent(policy.policyNumber)}`,
            clm,
          ).expect(200)
        ).body as { items: ClaimBody[] }
      ).items.find((c) => c.id === id);
      expect(listed?.follow.closedWithoutTellingCustomer).toBe(true);
    });

    it('⛔ never a silent close: without the declaration, or without a real reason, it is refused by name and nothing moves', async () => {
      const id = await decided();
      const before = await footprint(id);
      const attempts: [object, string][] = [
        [{}, 'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD'],
        [{ reason: REASON }, 'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD'],
        [
          { customerNotReached: false, reason: REASON },
          'CLAIM_CLOSURE_NEEDS_CUSTOMER_TOLD',
        ],
        [
          { customerNotReached: true },
          'CLAIM_CLOSURE_WITHOUT_TELLING_NEEDS_REASON',
        ],
        [
          { customerNotReached: true, reason: 'too short' },
          'CLAIM_CLOSURE_WITHOUT_TELLING_NEEDS_REASON',
        ],
        [
          { customerNotReached: true, reason: '            ' },
          'CLAIM_CLOSURE_WITHOUT_TELLING_NEEDS_REASON',
        ],
      ];
      for (const [body, code] of attempts) {
        const res = await post(`/claims/${id}/closure`, clm, body);
        expect(res.status, JSON.stringify(body)).toBe(422);
        expect(codeOf(res), JSON.stringify(body)).toBe(code);
      }
      expect(await footprint(id)).toEqual(before);
    });

    it('the ordinary close is unchanged: a claim whose customer WAS told closes and does not read «without telling»', async () => {
      const id = await decided();
      // Told NOW, not at a fixed hour of today: before 08:00 UTC that hour is still ahead, and the
      // route is right to refuse a telling in the future.
      await tell(id, new Date().toISOString()).expect(201);
      const closed = (
        await post(`/claims/${id}/closure`, clm, {
          customerNotReached: true,
          reason: REASON,
        }).expect(201)
      ).body as ClaimBody;
      expect(closed.status).toBe('CLOSED');
      // He WAS told — the flag is about a decided claim, and this one was past that.
      expect(closed.follow.closedWithoutTellingCustomer).toBe(false);
    });

    it('the database keeps the reason beside the fact: the flag without a reason is refused by the constraint', async () => {
      const id = await decided();
      await expect(
        rawPrisma.$executeRawUnsafe(
          `UPDATE "Claim" SET "closedWithoutTellingCustomer" = true, "closedReason" = NULL WHERE id = $1`,
          id,
        ),
      ).rejects.toThrow(/Claim_closed_without_telling_has_reason/);
    });
  });

  describe('answer 11 — the customer’s phone and e-mail, for the employee who must tell him', () => {
    const PHONE = '+962790000229';
    const EMAIL = 'decision-229@example.invalid';
    let id: string;
    let noInform: Actor;

    beforeAll(async () => {
      id = await decided();
      const org = await prisma.organization.findFirstOrThrow({
        orderBy: { id: 'asc' },
      });
      const sealed = await app.get(OrgContextService).runAs(org.id, async () =>
        encryptEntityFields(
          app.get(EncryptionService),
          'Customer',
          { contactPhoneEnc: PHONE, contactEmailEnc: EMAIL },
          {
            userId: clm.userId,
            entityType: 'Customer',
            entityId: policy.customerId,
          },
        ),
      );
      await prisma.customer.update({
        where: { id: policy.customerId },
        data: sealed,
      });
      // Reads every claim, records decisions, closes — everything but telling the customer.
      noInform = await actorHolding('d229-no-inform', [
        'claim.read',
        'claim.all-owners.read',
        'claim.decision.record',
        'claim.close',
      ]);
    });

    it('a holder of claim.customer.inform is sent both, read from the customer’s row, and the read is audited under his name', async () => {
      const auditsBefore = await prisma.auditLogEntry.count({
        where: {
          userId: clm.userId,
          entityType: 'Customer',
          entityId: policy.customerId,
          action: 'READ',
        },
      });
      const body = await file(id, clm);
      expect(body.customerContact).toEqual({ phone: PHONE, email: EMAIL });
      expect(
        await prisma.auditLogEntry.count({
          where: {
            userId: clm.userId,
            entityType: 'Customer',
            entityId: policy.customerId,
            action: 'READ',
          },
        }),
      ).toBeGreaterThan(auditsBefore);

      // Never copied: the customer's file changes, and the claim shows the new number at once.
      const org = await prisma.organization.findFirstOrThrow({
        orderBy: { id: 'asc' },
      });
      const resealed = await app
        .get(OrgContextService)
        .runAs(org.id, async () =>
          encryptEntityFields(
            app.get(EncryptionService),
            'Customer',
            { contactPhoneEnc: '+962791111229' },
            {
              userId: clm.userId,
              entityType: 'Customer',
              entityId: policy.customerId,
            },
          ),
        );
      await prisma.customer.update({
        where: { id: policy.customerId },
        data: resealed,
      });
      expect((await file(id, clm)).customerContact?.phone).toBe(
        '+962791111229',
      );
    });

    it('⛔ a reader WITHOUT that code is not sent them — null in the body, and neither value anywhere in it', async () => {
      const res = await get(`/claims/${id}/file`, noInform).expect(200);
      expect((res.body as FileBody).customerContact).toBeNull();
      expect(res.text).not.toContain('962791111229');
      expect(res.text).not.toContain(EMAIL);
      // The manager reads every claim and holds no `claim.customer.inform` either.
      expect((await file(id, mgr)).customerContact).toBeNull();
    });
  });

  describe('answer 2 — a claim settled before the change', () => {
    it('does NOT enter the day home as «customer not told», keeps its old word on the wire, and becomes ordinary work once a decision is recorded', async () => {
      const KIND = 'claim_decided_customer_not_told';
      const before = await homeWork(clm, KIND);
      const old = await prisma.claim.create({
        data: {
          policyId: policy.policyId,
          customerId: policy.customerId,
          status: 'COMPANY_DECIDED',
          statusBeforeModule10: 'SETTLED',
          lossDate: utcDay('2026-05-01'),
          estimatedLoss: '4000.000',
        },
      });
      expect(await homeWork(clm, KIND)).toBe(before);
      const seen = await view(old.id);
      expect(seen.follow.statusBeforeModule10).toBe('SETTLED');
      expect(seen.follow.decisionInForce).toBeNull();

      // The other side of the boundary, on a row that differs in ONE thing: an old APPROVED
      // claim is still waiting for its customer to be told.
      const approved = await prisma.claim.create({
        data: {
          policyId: policy.policyId,
          customerId: policy.customerId,
          status: 'COMPANY_DECIDED',
          statusBeforeModule10: 'APPROVED',
          lossDate: utcDay('2026-05-02'),
          estimatedLoss: '4000.000',
        },
      });
      expect(await homeWork(clm, KIND)).toBe(before + 1);
      await prisma.claim.delete({ where: { id: approved.id } });
    });
  });

  describe('picture 8 — among the late claims the longest wait comes first', () => {
    it('orders late claims by the day they went to the company, not by when the lateness was noticed', async () => {
      const waits = [25, 153, 63, 105, 75];
      const ids: Record<number, string> = {};
      const noticed = new Date();
      for (const [i, days] of waits.entries()) {
        const claim = await notify(policy);
        await prisma.claim.update({
          where: { id: claim.id },
          data: {
            status: 'SENT_TO_COMPANY',
            sentToCompanyOn: utcDay(iso(days)),
            // Noticed in the REVERSE of the order they must be shown in.
            lateSince: new Date(noticed.getTime() + (days === 153 ? 5000 : i)),
          },
        });
        ids[days] = claim.id;
      }
      const mine = new Set(Object.values(ids));
      const page = (
        (
          await get(
            `/claims?late=true&search=${encodeURIComponent(policy.policyNumber)}`,
            clm,
          ).expect(200)
        ).body as { items: { id: string }[] }
      ).items
        .map((c) => c.id)
        .filter((cid) => mine.has(cid));
      expect(page).toEqual([153, 105, 75, 63, 25].map((d) => ids[d]));
    });
  });

  describe('picture 2 — one name for a claim', () => {
    it('the picker names a claim by the company’s reference when it has no number of its own', async () => {
      const claim = await notify(policy);
      const ref = `${FIXTURE}-NAME-REF`;
      await post(`/claims/${claim.id}/sent`, clm, {
        sentOn: iso(1),
        insurerClaimReference: ref,
      }).expect(201);
      const found = (
        await get(`/claims/search?q=${encodeURIComponent(ref)}`, clm).expect(
          200,
        )
      ).body as { id: string; claimNumber: string | null }[];
      expect(found.find((f) => f.id === claim.id)?.claimNumber).toBe(ref);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// MODULE 13 PART 0 — what was left in module 10, one test per item on the api's side.
// ─────────────────────────────────────────────────────────────────────────────────────────────
describe('module 13 part 0 — what was left in module 10', () => {
  let policy: PlantedPolicy;

  interface ReopenedBody extends ClaimBody {
    follow: ClaimBody['follow'] & {
      nextStep: string | null;
      reopenings: {
        reason: string;
        closedReason: string | null;
        closedWithoutTellingCustomer: boolean;
        reopenedByName: string | null;
      }[];
    };
  }

  beforeAll(async () => {
    policy = await plantPolicy(insurerPlain, 'Property All Risks', 'M13P0');
  });

  async function decided(): Promise<string> {
    const id = await sentClaim(policy);
    await decide(id, {
      decision: 'REFUSED',
      decidedOn: iso(40),
      companyReason: 'The loss is outside the cover of the policy.',
    }).expect(201);
    return id;
  }

  describe('item 1 — WhatsApp is not a way of telling the customer', () => {
    it('⛔ is refused by name with nothing written, while an old WhatsApp notice stays readable on the claim', async () => {
      const id = await decided();
      const before = await footprint(id);
      const refused = await post(`/claims/${id}/customer-notices`, clm, {
        toldAt: new Date(Date.now() - 60_000).toISOString(),
        channel: 'WHATSAPP',
        whatWasTold: 'The customer was told what the company decided.',
      });
      expect(refused.status).toBe(422);
      expect(codeOf(refused)).toBe('CLAIM_NOTICE_CHANNEL_NOT_APPROVED');
      expect(await footprint(id)).toEqual(before);

      // A notice recorded before the refusal existed: the enum value stays and the row is read.
      const inForce = (await view(id)).follow.decisionInForce!;
      await prisma.claimCustomerNotice.create({
        data: {
          claimId: id,
          decisionId: inForce.id,
          toldByUserId: clm.userId,
          toldAt: new Date(Date.now() - 3_600_000),
          channel: 'WHATSAPP',
          whatWasTold: `${FIXTURE} — told over WhatsApp before it was refused.`,
          recordedByUserId: clm.userId,
        },
      });
      const notices = (await view(id)).follow.notices;
      expect(notices.map((n) => n.channel)).toEqual(['WHATSAPP']);

      // Every other means is still accepted.
      await post(`/claims/${id}/customer-notices`, clm, {
        toldAt: new Date(Date.now() - 60_000).toISOString(),
        channel: 'TEXT_MESSAGE',
        whatWasTold: 'The customer was told what the company decided.',
      }).expect(201);
    });
  });

  describe('item 2 — a closed claim is opened again with a written reason (decision 231)', () => {
    const REOPEN =
      'The company wrote again after the customer objected and now pays.';

    it('returns to «company decided»; the new decision corrects the old one, the customer is told again, and the closure, its reason and the reopening all stay', async () => {
      const id = await decided();
      await tell(id, new Date(Date.now() - 39 * DAY_MS).toISOString()).expect(
        201,
      );
      await post(`/claims/${id}/closure`, clm, {}).expect(201);
      const firstDecision = (await view(id)).follow.decisionInForce!;

      // A closed claim takes no second answer — the fault this item exists for.
      const stuck = await decide(id, {
        decision: 'APPROVED',
        decidedOn: iso(1),
        approvedAmount: '700.000',
        correctionReason: REOPEN,
      });
      expect(codeOf(stuck)).toBe('CLAIM_CLOSED_TAKES_NO_CHANGE');

      const reopened = (
        await post(`/claims/${id}/reopening`, clm, { reason: REOPEN }).expect(
          201,
        )
      ).body as ReopenedBody;
      expect(reopened.status).toBe('COMPANY_DECIDED');
      expect(reopened.follow.reopenings).toHaveLength(1);
      // Walk 3, row 2 — the company answered again: the new decision first, then the customer.
      expect(reopened.follow.nextStep).toBe('RECORD_NEW_DECISION');
      expect(reopened.follow.reopenings[0]).toMatchObject({
        reason: REOPEN,
        closedReason: null,
        closedWithoutTellingCustomer: false,
      });
      expect(reopened.follow.reopenings[0].reopenedByName).not.toBeNull();
      expect(reopened.statusHistory.map((h) => h.toStatus).slice(-3)).toEqual([
        'CUSTOMER_TOLD',
        'CLOSED',
        'COMPANY_DECIDED',
      ]);
      // The first telling is still there, and it is no longer of the decision about to change.
      expect(reopened.follow.notices).toHaveLength(1);

      // The new decision CORRECTS the old one: without a reason it is refused, with one it stands.
      const bare = await decide(id, {
        decision: 'APPROVED',
        decidedOn: iso(1),
        approvedAmount: '700.000',
      });
      expect(codeOf(bare)).toBe('CLAIM_DECISION_CORRECTION_NEEDS_REASON');
      const corrected = (
        await decide(id, {
          decision: 'APPROVED',
          decidedOn: iso(1),
          approvedAmount: '700.000',
          correctionReason: REOPEN,
        }).expect(201)
      ).body as ClaimBody;
      expect(corrected.follow.decisions).toHaveLength(2);
      expect(corrected.follow.decisionInForce).toMatchObject({
        decision: 'APPROVED',
        correctsDecisionId: firstDecision.id,
      });
      expect(corrected.follow.customerToldOfDecisionInForce).toBe(false);

      // The customer is told AGAIN, and the claim closes again.
      const told = (
        await tell(id, new Date(Date.now() - 60_000).toISOString()).expect(201)
      ).body as ClaimBody;
      expect(told.status).toBe('CUSTOMER_TOLD');
      expect(told.follow.notices).toHaveLength(2);
      const closedAgain = (
        await post(`/claims/${id}/closure`, clm, {}).expect(201)
      ).body as ReopenedBody;
      expect(closedAgain.status).toBe('CLOSED');
      expect(closedAgain.follow.reopenings).toHaveLength(1);
      expect(
        closedAgain.statusHistory.filter((h) => h.toStatus === 'CLOSED'),
      ).toHaveLength(2);
    });

    it('a claim closed WITHOUT telling the customer keeps that fact and its reason on the reopening row, and no longer reads so on the open claim', async () => {
      const id = await decided();
      const CLOSED_BECAUSE =
        'Called three times over two weeks; the number is out of service.';
      await post(`/claims/${id}/closure`, clm, {
        reason: CLOSED_BECAUSE,
        customerNotReached: true,
      }).expect(201);
      const reopened = (
        await post(`/claims/${id}/reopening`, clm, { reason: REOPEN }).expect(
          201,
        )
      ).body as ReopenedBody;
      expect(reopened.status).toBe('COMPANY_DECIDED');
      expect(reopened.follow.closedWithoutTellingCustomer).toBe(false);
      expect(reopened.follow.closedReason).toBeNull();
      expect(reopened.follow.reopenings[0]).toMatchObject({
        reason: REOPEN,
        closedReason: CLOSED_BECAUSE,
        closedWithoutTellingCustomer: true,
      });
    });

    it('a claim closed before the company decided returns to where its follow-up had reached', async () => {
      const id = await sentClaim(policy);
      await post(`/claims/${id}/closure`, clm, {
        reason: 'The customer withdrew the claim in writing.',
      }).expect(201);
      const reopened = (
        await post(`/claims/${id}/reopening`, clm, { reason: REOPEN }).expect(
          201,
        )
      ).body as ReopenedBody;
      expect(reopened.status).toBe('SENT_TO_COMPANY');
      expect(reopened.follow.reopenings[0].closedReason).toBe(
        'The customer withdrew the claim in writing.',
      );
    });

    it('⛔ refused by name: a claim that is not closed, a reason under ten characters, and a reader without the closing code — and nothing moves', async () => {
      const open = await decided();
      const openBefore = await footprint(open);
      const notClosed = await post(`/claims/${open}/reopening`, clm, {
        reason: REOPEN,
      });
      expect(notClosed.status).toBe(422);
      expect(codeOf(notClosed)).toBe('CLAIM_REOPEN_NOT_CLOSED');
      expect(await footprint(open)).toEqual(openBefore);

      const id = await sentClaim(policy);
      await post(`/claims/${id}/closure`, clm, {
        reason: 'The customer withdrew the claim in writing.',
      }).expect(201);
      const before = await footprint(id);
      for (const reason of [undefined, '', '   ', 'too short', '123456789']) {
        const res = await post(`/claims/${id}/reopening`, clm, { reason });
        expect(res.status).toBe(422);
        expect(codeOf(res)).toBe('CLAIM_REOPEN_NEEDS_REASON');
      }
      // The boundary: exactly ten characters is a reason. Asserted on a second closed claim so
      // the first keeps proving «nothing moved».
      await post(`/claims/${id}/reopening`, reader, { reason: REOPEN }).expect(
        403,
      );
      expect(await footprint(id)).toEqual(before);
      expect(
        await prisma.claimReopening.count({ where: { claimId: id } }),
      ).toBe(0);
      await post(`/claims/${id}/reopening`, clm, {
        reason: '1234567890',
      }).expect(201);
    });

    it('the reopening row is a record: the database refuses to edit or delete it', async () => {
      const id = await sentClaim(policy);
      await post(`/claims/${id}/closure`, clm, {
        reason: 'The customer withdrew the claim in writing.',
      }).expect(201);
      await post(`/claims/${id}/reopening`, clm, { reason: REOPEN }).expect(
        201,
      );
      const row = await prisma.claimReopening.findFirstOrThrow({
        where: { claimId: id },
      });
      await expect(
        prisma.claimReopening.update({
          where: { id: row.id },
          data: { reason: 'rewritten after the fact' },
        }),
      ).rejects.toThrow(/never edited and never deleted/);
      await expect(
        prisma.claimReopening.delete({ where: { id: row.id } }),
      ).rejects.toThrow(/never edited and never deleted/);
    });
  });

  describe('item 4 — the company’s decision paper is audited, and a medical one needs the medical code', () => {
    const readsOf = (decisionId: string, userId: string) =>
      prisma.auditLogEntry.count({
        where: {
          userId,
          entityType: 'ClaimCompanyDecision',
          entityId: decisionId,
          action: 'READ',
        },
      });
    const decideWithPaper = (id: string, bytes: Buffer, medical: boolean) => {
      const req = request(server())
        .post(`/claims/${id}/company-decisions`)
        .set(bearer(clm))
        .field('decision', 'APPROVED')
        .field('moneyThroughOffice', 'false')
        .field('decidedOn', iso(1))
        .field('approvedAmount', '450.000');
      if (medical) req.field('paperIsMedical', 'true');
      return req.attach('file', bytes, `${FIXTURE}-decision.pdf`);
    };

    it('opening an ordinary decision paper writes a READ row under the reader’s name', async () => {
      const id = await sentClaim(policy);
      const bytes = pdf('ordinary decision paper');
      const body = (await decideWithPaper(id, bytes, false).expect(201))
        .body as ClaimBody;
      const decisionId = body.follow.decisionInForce!.id;
      expect(await readsOf(decisionId, reader.userId)).toBe(0);
      const opened = await download(
        `/claims/${id}/company-decisions/${decisionId}/paper`,
        reader,
      ).expect(200);
      expect(sha256(opened.body as Buffer)).toBe(sha256(bytes));
      expect(await readsOf(decisionId, reader.userId)).toBe(1);
      expect(await readsOf(decisionId, clm.userId)).toBe(0);
    });

    it('⛔ one marked medical when uploaded is refused to a reader without claim.medical-document.read — no bytes, no READ row — and opened by a holder', async () => {
      const id = await sentClaim(policy);
      const bytes = pdf('medical decision paper');
      const body = (await decideWithPaper(id, bytes, true).expect(201))
        .body as ClaimBody;
      const decision = body.follow.decisionInForce as DecisionView & {
        paperIsMedical: boolean;
      };
      expect(decision.paperIsMedical).toBe(true);
      const refused = await get(
        `/claims/${id}/company-decisions/${decision.id}/paper`,
        reader,
      );
      expect(refused.status).toBe(403);
      expect(codeOf(refused)).toBe('CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE');
      expect(await readsOf(decision.id, reader.userId)).toBe(0);
      const opened = await download(
        `/claims/${id}/company-decisions/${decision.id}/paper`,
        clm,
      ).expect(200);
      expect(sha256(opened.body as Buffer)).toBe(sha256(bytes));
      expect(await readsOf(decision.id, clm.userId)).toBe(1);
    });
  });
});
