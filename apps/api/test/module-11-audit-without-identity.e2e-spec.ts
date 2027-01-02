import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Prisma } from '@ibms/db';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { rawPrisma } from './tenant-prisma';
import { plantsIn } from './utils/audit-watch';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { textsKeptWith } from './utils/history-text';
import { Planter, type WriteRoute, writeRoutesOf } from './utils/planted-walk';
import { createTestApp } from './utils/test-app';

/**
 * OWNER DECISION 240, PART 1 — NOTHING A PERSON TYPED STANDS IN THE AUDIT TRAIL, AND NO CALL SITE IS
 * NAMED HERE.
 *
 * Three layers, each catching what the one before cannot:
 *   · every write route of the customer's life is read off the RUNNING application and asked with a
 *     different typed-looking text in every box its DTO has; every column of every audit row is then
 *     searched for each of them;
 *   · a refused request proves little, so each route must also be driven to a success, here or in a spec
 *     that is named by the search below — and every e2e spec watches its own requests
 *     (`utils/audit-watch.ts`);
 *   · the customer is then overwritten by the one function that erases, and no text sent about him may be
 *     left where the texts went.
 */
const RUN = runTag();
const A = `zz-m11d-a-${RUN}`;

/** The modules a customer passes through, from the lead to the certificate of destruction. */
const CUSTOMER_LIFE = [
  'broker-relations',
  'claim',
  'client-decision',
  'comparison',
  'compliance-risk',
  'crm',
  'cross-sell',
  'customer',
  'customer-service',
  'email',
  'endorsement',
  'finance',
  'insurance-program',
  'lead',
  'mandate',
  'needs-assessment',
  'opportunity',
  'pdpl',
  'placement-follow-up',
  'policy',
  'prospect',
  'quotation',
  'recommendation',
  'record-life',
  'renewal',
  'rfq',
  'risk-profile',
  'transfer',
  'up-sell',
] as const;

const MODULES = resolve(__dirname, '../src/modules');
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)],
  );
const controllersOfHisLife = new Set(
  CUSTOMER_LIFE.flatMap((m) => filesUnder(join(MODULES, m)))
    .filter((f) => f.endsWith('.controller.ts'))
    .flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/export class (\w+)/g)].map(
        (m) => m[1],
      ),
    ),
);

/** The database models of an office's own rows, so an id is found for any `:id` and any `…Id`. */
const MODELS = Prisma.dmmf.datamodel.models
  .filter(
    (m) =>
      m.fields.some((f) => f.name === 'organizationId') &&
      m.fields.some((f) => f.name === 'id'),
  )
  .map((m) => m.name);
/** Where the first word of the address is not the plural of the record it names. */
const MODEL_OF_ADDRESS: Record<string, string> = {
  communications: 'CommunicationLog',
  'commission/entries': 'CommissionLedgerEntry',
  dsr: 'DataSubjectRequest',
  incidents: 'IncidentReport',
  'imports/customers/rows': 'LegacyImportIssue',
  'screening/matches': 'ScreeningMatch',
  'mandates/warnings': 'MandateWarning',
  'broker-moves/arrivals': 'BrokerArrival',
  'claim-settings/required-papers': 'ClaimRequiredPaper',
  'pi-policy': 'ProfessionalIndemnityPolicy',
  'pi-risk-events': 'ProfessionalIndemnityRiskEvent',
  'risk-register': 'RiskRegisterItem',
  'retention-schedule': 'RetentionScheduleItem',
  'compliance-calendar': 'ComplianceCalendarItem',
  'backup-deletions': 'BackupDeletionRequest',
  'kyc-records': 'KYCRecord',
  rfqs: 'RFQ',
  'rfq-insurers': 'RFQInsurer',
};

let app: INestApplication<App>;
let all: Actor;
let second: Actor;
let customerId: string;
let ids = new Map<string, string>();
const planter = new Planter((field) => idFor(field));
const answered = new Map<string, number>();
let routes: WriteRoute[] = [];

const key = (r: { verb: string; path: string }) => `${r.verb} ${r.path}`;

async function readIds(): Promise<void> {
  const rows = await rawPrisma.$queryRawUnsafe<{ m: string; id: string }[]>(
    MODELS.map(
      (m) =>
        `(SELECT '${m}' AS m, "id"::text AS id FROM "${m}" WHERE "organizationId" = $1 LIMIT 1)`,
    ).join(' UNION ALL '),
    A,
  );
  ids = new Map(rows.map((r) => [r.m, r.id]));
  ids.set('Customer', customerId);
}

function idFor(name: string): string {
  const bare = name.replace(/Ids?$/, '');
  if (/user$|^(assignee|owner|to|responsible)/i.test(bare))
    return second.userId;
  const model = MODELS.filter((m) =>
    bare.toLowerCase().endsWith(m.toLowerCase()),
  ).sort((a, b) => b.length - a.length)[0];
  return (model && ids.get(model)) || customerId;
}

function addressOf(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return `/${parts
    .map((part, i) => {
      if (!part.startsWith(':')) return part;
      if (part === ':kind') return 'customers';
      if (part !== ':id' && part !== ':rowId') return idFor(part.slice(1));
      const before = parts.slice(0, i).filter((p) => !p.startsWith(':'));
      const named =
        MODEL_OF_ADDRESS[before.join('/')] ?? MODEL_OF_ADDRESS[before[0]];
      const word = before[0].replace(/-/g, '');
      const model =
        named ??
        MODELS.find((m) => {
          const one = m.toLowerCase();
          return [
            one,
            `${one}s`,
            `${one}es`,
            one.replace(/y$/, 'ies'),
          ].includes(word);
        });
      return (model && ids.get(model)) ?? customerId;
    })
    .join('/')}`;
}

type Answer = { status: number; body: { fields?: { field: string }[] } };

async function ask(
  route: WriteRoute,
  body: object,
  as: Actor,
): Promise<Answer> {
  const verb = route.verb.toLowerCase() as 'post' | 'put' | 'patch' | 'delete';
  const req = request(app.getHttpServer())
    [verb](addressOf(route.path))
    .set(bearer(as.accessToken));
  if (!route.takesFile) return await req.send(body);
  // The file's own name is typed too.
  for (const [name, value] of Object.entries(body)) {
    if (value !== null && typeof value !== 'object')
      void req.field(name, String(value));
  }
  return await req.attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
    filename: `${planter.text('fileName')}.pdf`,
    contentType: 'application/pdf',
  });
}

/** What a box takes when it takes no text, tried in turn on the boxes an answer names. */
const SHAPES: readonly ((field: string) => unknown)[] = [
  (field) => idFor(field),
  () => '10.000',
  () => '2026-08-03T09:30:00.000Z',
  () => 'JO',
  () => 'PLANTED_CODE',
];

function put(body: object, path: string, value: unknown): void {
  const parts = path.split('.');
  let at = body as Record<string, unknown>;
  for (const part of parts.slice(0, -1)) {
    if (at[part] === null || typeof at[part] !== 'object') return;
    at = at[part] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  at[last] = Array.isArray(at[last]) ? [value] : value;
}

/**
 * Asked with every box filled; again with other shapes in the boxes the answer named; and once more with
 * the required boxes alone. A refusal is written into the trail as often as a success is.
 */
async function drive(route: WriteRoute, as: Actor): Promise<number> {
  const keep = (status: number) => {
    answered.set(key(route), Math.min(answered.get(key(route)) ?? 999, status));
    return status;
  };
  let worst = 0;
  for (const boxes of route.body
    ? (['ALL', 'REQUIRED', 'REQUIRED_AND_WHOSE'] as const)
    : (['ALL'] as const)) {
    const body = route.body ? planter.body(route.body, boxes) : {};
    for (const shape of [null, ...SHAPES]) {
      const { status, body: said } = await ask(route, body, as);
      worst = Math.max(worst, keep(status));
      if (status < 300) {
        await readIds();
        return worst;
      }
      if (status !== 400 || !said.fields?.length || shape === null) {
        if (status !== 400 || !said.fields?.length) break;
      }
      const next = SHAPES[shape === null ? 0 : SHAPES.indexOf(shape) + 1];
      if (!next) break;
      for (const { field } of said.fields) put(body, field, next(field));
    }
  }
  return worst;
}

const send = (
  verb: 'post' | 'put' | 'patch' | 'delete',
  path: string,
  body: object = {},
  as: Actor = all,
) =>
  request(app.getHttpServer())
    [verb](path)
    .set(bearer(as.accessToken))
    .send(body);

/** An act done on purpose, with its own body: it has to succeed. */
async function act<T = { id: string }>(
  verb: 'post' | 'put' | 'patch' | 'delete',
  route: string,
  address: string,
  body: object = {},
  as: Actor = all,
): Promise<T> {
  const res = await send(verb, address, body, as);
  if (res.status >= 300)
    throw new Error(
      `${verb} ${address} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  answered.set(`${verb.toUpperCase()} ${route}`, res.status);
  return res.body as T;
}

/** One paper sent by itself, before the act that names it. */
async function sendPaper(fileName: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/papers')
    .set(bearer(all.accessToken))
    .attach('file', Buffer.from('%PDF-1.4\nA paper.'), {
      filename: Buffer.from(fileName, 'utf8').toString('latin1'),
      contentType: 'application/pdf',
    });
  if (res.status >= 300)
    throw new Error(`post /papers → ${res.status} ${JSON.stringify(res.body)}`);
  answered.set('POST /papers', res.status);
  return (res.body as { id: string }).id;
}

const plant = (field: string, min = 12): string =>
  planter.text(field, 200, min);

beforeAll(async () => {
  // One of the routes fetches the sanctions lists. Where there is a network it published the real ones,
  // and `watchlist-sync.e2e-spec.ts` was then refused its own short list.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('no network in this spec'))),
  );
  app = await createTestApp();
  await standUpOffice(A, A);
  const codes = await rawPrisma.permission.findMany({
    where: { NOT: [{ scope: 'PLATFORM' }, { scope: 'INSURANCE_COMPANY' }] },
    select: { code: true },
  });
  const role = await roleWith(
    A,
    'M11D_ALL',
    codes.map((c) => c.code),
  );
  all = await userIn(app, A, role, 'm11d-all');
  second = await userIn(app, A, role, 'm11d-second');
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: A,
        createdByUserId: all.userId,
        effectiveFrom: new Date('2025-01-01'),
      };
    }),
    skipDuplicates: true,
  });
  routes = writeRoutesOf(app).filter((r) =>
    controllersOfHisLife.has(r.controller),
  );
}, 120_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
  await removeGateFixture([A]);
}, 120_000);

/** Every column of every audit row this office has, and the texts of `planted` found in one. */
async function foundInTheTrail(planted: ReadonlySet<string>) {
  const rows = await rawPrisma.$queryRaw<{ entry: Record<string, unknown> }[]>`
    SELECT to_jsonb(a) AS "entry" FROM "AuditLogEntry" a
     WHERE a."organizationId" = ${A}`;
  return {
    rows: rows.length,
    found: rows.flatMap(({ entry }) =>
      plantsIn(entry, planted).map(
        (text) =>
          `${String(entry.action)} ${String(entry.entityType)}: «${text}»`,
      ),
    ),
  };
}
const planted = () => new Set(planter.plants.map((p) => p.text));

describe('nothing a person typed stands in the audit trail', () => {
  it('the acts of a customer’s life, each done for a reason and each a success', async () => {
    const phone = planter.sent('contactPhone', '962798123456');
    const created = await act<{ id: string }>(
      'post',
      '/customers',
      '/customers',
      {
        customerType: 'INDIVIDUAL',
        givenName: plant('givenName'),
        familyName: plant('familyName'),
        nationalId: planter.sent('nationalId', '9871234506'),
        dateOfBirth: '1984-05-06',
        nationality: 'JO',
        languagePreference: 'AR',
        currentAddress: plant('currentAddress'),
        permanentAddress: plant('permanentAddress'),
        placeOfBirth: plant('placeOfBirth'),
        contactPhone: phone,
        contactEmail: planter.sent('contactEmail', `kamal${RUN}@post.test`),
      },
    );
    customerId = created.id;
    await readIds();
    await act(
      'put',
      '/customers/onboarding-draft',
      '/customers/onboarding-draft',
      {
        customerType: 'INDIVIDUAL',
        step: 'profile',
        profile: {
          givenName: plant('draft.givenName'),
          nationalId: planter.sent('draft.nationalId', '9234567801'),
          registeredAddress: plant('draft.registeredAddress'),
        },
      },
    );
    await act(
      'delete',
      '/customers/onboarding-draft',
      '/customers/onboarding-draft',
    );
    await act('patch', '/customers/:id', `/customers/${customerId}`, {
      contactPhone: planter.sent('contactPhone', '962791234987'),
      contactEmail: planter.sent('contactEmail', `kamal2${RUN}@post.test`),
      reason: plant('reason'),
    });
    const identityPaper = await act(
      'post',
      '/customers/:id/documents',
      `/customers/${customerId}/documents`,
      {
        classification: 'CONFIDENTIAL',
        paperId: await sendPaper(`${plant('fileName')}.pdf`),
        kind: 'PASSPORT',
      },
    );
    // Module 8: the picture of a passport is opened with a written reason, which is recorded.
    await act(
      'post',
      '/customers/:id/documents/:documentId/reveal',
      `/customers/${customerId}/documents/${identityPaper.id}/reveal`,
      { reason: plant('reason') },
    );
    // And one filed without its kind, as a draft kept before the kind was asked leaves it, is named.
    const unsaid = await act(
      'post',
      '/customers/:id/documents',
      `/customers/${customerId}/documents`,
      {
        classification: 'CONFIDENTIAL',
        paperId: await sendPaper(`${plant('fileName')}.pdf`),
      },
    );
    await act(
      'post',
      '/customers/:id/documents/:documentId/kind',
      `/customers/${customerId}/documents/${unsaid.id}/kind`,
      { kind: 'OTHER' },
    );
    // Module 7: a licence is recorded with its certificate, sent by itself like any paper.
    await act('post', '/broker-license', '/broker-license', {
      licenseNumber: plant('licenseNumber'),
      issuedAt: '2026-01-01',
      expiresAt: '2030-12-31',
      certificatePaperId: await sendPaper(`${plant('certificateName')}.pdf`),
    });
    await act(
      'post',
      '/broker-license/renewal-declaration',
      '/broker-license/renewal-declaration',
    );
  }, 120_000);

  it('every write route of his life, with every box filled', async () => {
    await standUpHisRecords();
    await readIds();
    const failures: string[] = [];
    // What ends a record comes last, or the route after it meets a closed one.
    const ends =
      /(discard|reject|close|cancel|disqualify|revoke|execute|erase)/;
    const inOrder = [...routes].sort(
      (a, b) =>
        Number(ends.test(a.path) || a.verb === 'DELETE') -
        Number(ends.test(b.path) || b.verb === 'DELETE'),
    );
    // Twice: what the first round made is what a route further up was missing, and the second person
    // may decide what the first one asked for.
    for (const as of [all, second]) {
      for (const route of inOrder) {
        if ((answered.get(key(route)) ?? 999) < 300) continue;
        const status = await drive(route, as);
        if (status >= 500) failures.push(`${key(route)} → ${status}`);
      }
    }
    if (process.env.PLANTED_WALK_OUT)
      writeFileSync(
        process.env.PLANTED_WALK_OUT,
        [...answered].map(([k, v]) => `${v} ${k}`).join('\n'),
      );
    expect(failures).toEqual([]);
  }, 240_000);

  it('no column of any audit row holds one of the texts', async () => {
    // An audit row is written with the act, and the last ones a moment after the answer.
    await new Promise((r) => setTimeout(r, 500));
    const { rows, found } = await foundInTheTrail(planted());
    expect(planter.plants.length).toBeGreaterThan(300);
    expect(rows).toBeGreaterThan(80);
    expect(found).toEqual([]);
  });

  it('and the search does find one: a text put into a row by hand is reported', async () => {
    const [text] = [...planted()].filter((t) => /^[A-Z][a-z]+$/.test(t));
    await rawPrisma.auditLogEntry.create({
      data: {
        organizationId: A,
        userId: all.userId,
        action: 'UPDATE',
        entityType: 'PlantedByTheTest',
        entityId: customerId,
        afterValue: { [text]: 1, deep: [{ note: `x ${text} x` }] },
      },
    });
    const { found } = await foundInTheTrail(planted());
    expect(new Set(found)).toEqual(
      new Set([`UPDATE PlantedByTheTest: «${text}»`]),
    );
  });
});

/** Rows a route needs before it has something to act on; the acts themselves go through HTTP. */
async function standUpHisRecords(): Promise<void> {
  const base = { organizationId: A, customerId };
  const insurerId = await insurerIn(A, `insurer ${RUN}`, null);
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { category: 'GENERAL' },
    select: { id: true },
  });
  const riskProfile = await rawPrisma.riskProfile.create({
    data: { ...base, siteLabel: 'HQ' },
  });
  await rawPrisma.needsAssessment.create({
    data: {
      organizationId: A,
      riskProfileId: riskProfile.id,
      questionnaireAnswers: {},
      createdByUserId: second.userId,
    },
  });
  const refused = await rawPrisma.needsAssessment.create({
    data: {
      organizationId: A,
      riskProfileId: riskProfile.id,
      questionnaireAnswers: {},
      status: 'PENDING_REVIEW',
      createdByUserId: second.userId,
    },
  });
  await act(
    'post',
    '/needs-assessments/:id/reject',
    `/needs-assessments/${refused.id}/reject`,
    { reason: plant('rejectReason') },
  );
  const kyc = await rawPrisma.kYCRecord.create({
    data: { ...base, createdByUserId: second.userId },
  });
  await rawPrisma.screeningMatch.create({
    data: {
      organizationId: A,
      kycRecordId: kyc.id,
      entrySource: 'OFAC_SDN',
      entryFullName: 'listed',
      subjectName: 'subject',
      subjectCanonical: 'subject',
      matchType: 'name',
    },
  });
  const program = await rawPrisma.insuranceProgram.create({
    data: {
      organizationId: A,
      riskProfileId: riskProfile.id,
      status: 'FINALIZED',
    },
  });
  const opportunity = await rawPrisma.opportunity.create({
    data: {
      ...base,
      insuranceProgramId: program.id,
      status: 'NEEDS_CONFIRMED',
    },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      ...base,
      opportunityId: opportunity.id,
      insurerId,
      insuranceLine: 'x',
      insuranceLineId: line.id,
      policyNumber: `AW-${RUN}`,
      status: 'ACTIVE',
      requestedPremium: '1.000',
      issuedPremium: '1.000',
      inceptionDate: new Date('2026-07-01'),
      expiryDate: new Date('2027-06-30'),
      placedByUserId: second.userId,
    },
  });
  const otherSite = await rawPrisma.riskProfile.create({
    data: { ...base, siteLabel: 'Branch' },
  });
  const another = await rawPrisma.insuranceProgram.create({
    data: {
      organizationId: A,
      riskProfileId: otherSite.id,
      status: 'FINALIZED',
    },
  });
  await act('post', '/opportunities', '/opportunities', {
    insuranceProgramId: another.id,
  });
  const rfq = await rawPrisma.rFQ.create({
    data: {
      organizationId: A,
      opportunityId: opportunity.id,
      insuranceLine: 'x',
      insuranceLineId: line.id,
      requestNumber: `RQ-${RUN}`,
      followUpThresholdDays: 5,
    } as never,
  });
  const asked = await rawPrisma.rFQInsurer.create({
    data: {
      organizationId: A,
      rfqId: rfq.id,
      insurerId,
      status: 'SENT',
      sentAt: new Date(),
    } as never,
  });
  await act(
    'post',
    '/rfq-insurers/:id/transition',
    `/rfq-insurers/${asked.id}/transition`,
    { toStatus: 'DECLINED', declineNote: plant('declineNote') },
  );
  const endorsement = await rawPrisma.endorsement.create({
    data: {
      organizationId: A,
      policyId: policy.id,
      type: 'NEGATIVE',
      status: 'APPLIED',
      changeType: 'coverage_amendment',
      premiumAdjustment: '-5.000',
      requestedByUserId: second.userId,
    },
  });
  const refund = await rawPrisma.refund.create({
    data: {
      organizationId: A,
      endorsementId: endorsement.id,
      amount: '5.000',
      reason: 'overpayment',
      raisedByUserId: second.userId,
      approvedByUserId: all.userId,
    },
  });
  await act('post', '/refunds/:id/disburse', `/refunds/${refund.id}/disburse`, {
    paidOn: new Date().toISOString().slice(0, 10),
    means: 'bank_transfer',
    reference: 'RF-11',
    screeningWarningReason: plant('screeningWarningReason'),
  });
  await rawPrisma.renewalCase.create({
    data: { organizationId: A, policyId: policy.id },
  });
  await rawPrisma.claim.create({
    data: {
      ...base,
      policyId: policy.id,
      lossDate: new Date('2026-08-02'),
      estimatedLoss: '1.000',
      responsibleUserId: all.userId,
    },
  });
}

describe('every write route of his life is driven to a success somewhere', () => {
  it('here, or in a spec that watches its own requests', () => {
    const elsewhere = routesOfTheOtherSpecs();
    const undriven = routes
      .filter((r) => (answered.get(key(r)) ?? 999) >= 300)
      .filter((r) => !elsewhere(r))
      .map(key);
    expect(undriven.filter((r) => !(r in NEVER_DRIVEN))).toEqual([]);
    // And the list below is not a place to forget things in.
    expect(
      Object.keys(NEVER_DRIVEN).filter((r) => !undriven.includes(r)),
    ).toEqual([]);
    for (const [route, where] of Object.entries(NEVER_DRIVEN)) {
      if (!where.endsWith('.ts')) continue;
      const source = readFileSync(join(__dirname, where), 'utf8');
      expect(source, route).toContain('createTestApp');
      const last = route.split('/').filter((p) => !p.startsWith(':'));
      const word = last[last.length - 1];
      expect(source, route).toMatch(new RegExp(`/${word}\\b|'${word}'`));
    }
  });
});

/** Not driven to a success here, and the scan below cannot read it: where it is driven, or why it is not. */
const NEVER_DRIVEN: Record<string, string> = {
  // CLOSING STAGE 1 — through a helper of the spec, whose verb this scan does not see.
  'POST /consent-records/:id/withdrawal-told': 'closing-1-consents.e2e-spec.ts',
  'POST /consent-records/not-for-contract/withdrawal':
    'closing-1-consents.e2e-spec.ts',
  'POST /incidents/:id/told-inside': 'closing-1-incidents.e2e-spec.ts',
  'PATCH /data-sharing-approvals/:id': 'closing-1-sharing.e2e-spec.ts',
  'POST /data-sharing-approvals/:id/ask': 'closing-1-sharing.e2e-spec.ts',
  'PATCH /retention-schedule/:id/owner': 'closing-1-retention.e2e-spec.ts',
  'POST /rfq-insurers/:id/package': 'closing-1-forms.e2e-spec.ts',
  'POST /risk-register/:id/accept/withdraw': 'closing-1-consents.e2e-spec.ts',
  // MODULE 8 — through `MoneyOffice.done`, whose verb this scan does not see. Each spec is watched.
  'POST /cheques': 'module-8-cheques.e2e-spec.ts',
  'POST /claim-money/:claimId/direct':
    'module-8-refunds-and-claims.e2e-spec.ts',
  'POST /claim-money/:claimId/hand-over':
    'module-8-refunds-and-claims.e2e-spec.ts',
  'POST /claim-money/:claimId/receipt':
    'module-8-refunds-and-claims.e2e-spec.ts',
  'POST /refunds/:id/balance-uses': 'module-8-refunds-and-claims.e2e-spec.ts',
  'POST /refunds/:id/keeping': 'module-8-refunds-and-claims.e2e-spec.ts',
  'POST /trust-account/accounts': 'module-8-trust-account.e2e-spec.ts',
  'POST /trust-account/accounts/:id/closing':
    'module-8-trust-account.e2e-spec.ts',
  'POST /trust-account/statement-lines/:id/match':
    'module-8-trust-account.e2e-spec.ts',
  'POST /trust-account/statements/:id/matching':
    'module-8-trust-account.e2e-spec.ts',
  'POST /money-settings/barred-kinds': 'module-8-unpaid-premiums.e2e-spec.ts',
  'POST /unpaid-premiums/:instalmentId/carrying':
    'module-8-unpaid-premiums.e2e-spec.ts',
  'POST /unpaid-premiums/:instalmentId/insurer-payments':
    'closing-1-carried-premium.e2e-spec.ts',
  'POST /unpaid-premiums/insurer-payments/:id/decision':
    'closing-1-carried-premium.e2e-spec.ts',
  'POST /unpaid-premiums/insurer-payments/:id/payment':
    'closing-1-carried-premium.e2e-spec.ts',
  'POST /unpaid-premiums/:instalmentId/closures':
    'module-8-unpaid-premiums.e2e-spec.ts',
  'POST /unpaid-premiums/:instalmentId/direct-payment':
    'module-8-unpaid-premiums.e2e-spec.ts',
  'POST /unpaid-premiums/:instalmentId/insurer-notices':
    'module-8-unpaid-premiums.e2e-spec.ts',
  'POST /unpaid-premiums/closures/:id/decision':
    'module-8-unpaid-premiums.e2e-spec.ts',
  // MODULE 14 — the same way.
  'POST /insurer-transfers/premiums-for-office/:instalmentId':
    'module-14-left-from-module-9.e2e-spec.ts',
  'POST /trust-account/vouchers/:id/cancellation':
    'module-14-left-from-module-9.e2e-spec.ts',
  'POST /broker-moves/held-policies': 'module-13.e2e-spec.ts',
  'POST /central-bank-complaints-contact': 'module-12.e2e-spec.ts',
  'POST /complaints/:id/level-moves': 'module-12.e2e-spec.ts',
  'POST /customer-page/open': 'module-4-mandates.e2e-spec.ts',
  'POST /customer-page/view': 'module-4-mandates.e2e-spec.ts',
  'POST /customer-page/withdrawal': 'module-4-mandates.e2e-spec.ts',
  'POST /customers/:id/disability/report-seen':
    'module-3-disability.e2e-spec.ts',
  'POST /disposal-batches/:id/items/:itemId/cancel':
    'module-11-erasure.e2e-spec.ts',
  'PATCH /dpia-assessments/:id': 'module-11-dpia.e2e-spec.ts',
  'POST /dpia-assessments/:id/complete': 'module-11-dpia.e2e-spec.ts',
  'POST /dpia-assessments/:id/copy': 'module-18-left-b.e2e-spec.ts',
  'POST /dpia-assessments/:id/officer-paper': 'module-18-left-b.e2e-spec.ts',
  'POST /dpia-assessments/:id/signatures': 'module-11-dpia.e2e-spec.ts',
  'POST /incidents/:id/discovery': 'module-11-breach.e2e-spec.ts',
  'POST /claims/:id/assessment/decision':
    'closed by owner decision 223: it writes nothing',
  'POST /claims/:id/assessment/submit':
    'closed by owner decision 223: it writes nothing',
  'POST /legal-values/instrument':
    'the provider writes the law’s figures there, and no office reaches it',
  'POST /legal-values/instrument/:id/correction':
    'the provider writes the law’s figures there, and no office reaches it',
};

/**
 * Which routes the other specs ask. Read from their sources: the verb, and the address with each value in
 * braces standing for one part. `test-app.ts` puts the watch on every app a spec starts.
 */
function routesOfTheOtherSpecs(): (r: WriteRoute) => boolean {
  const asked = new Set<string>();
  for (const name of readdirSync(__dirname)) {
    if (!name.endsWith('.e2e-spec.ts') || __filename.endsWith(name)) continue;
    const source = readFileSync(join(__dirname, name), 'utf8');
    if (!source.includes('createTestApp')) continue;
    for (const m of source.matchAll(/['"`](\/[^'"`\n]*)['"`]/g)) {
      const address = m[1].replace(/\$\{[^}]*\}?/g, ':x').replace(/\?.*/, '');
      const before = source.slice(Math.max(0, m.index - 160), m.index);
      for (const verb of ['post', 'put', 'patch', 'delete']) {
        if (new RegExp(`\\b${verb}\\b`, 'i').test(before))
          asked.add(`${verb.toUpperCase()} ${address}`);
      }
    }
  }
  const list = [...asked].map((a) => {
    const [verb, address] = a.split(' ');
    return { verb, parts: address.split('/') };
  });
  return (r) => {
    const parts = r.path.split('/');
    return list.some(
      (a) =>
        a.verb === r.verb &&
        a.parts.length === parts.length &&
        parts.every((p, i) => p.startsWith(':') || p === a.parts[i]),
    );
  };
}

describe('the texts are kept with him, and go with him', () => {
  it('each text stands encrypted beside its audit row, and none outlives his erasure', async () => {
    const texts = planted();
    const kept = async () => {
      const rows = await rawPrisma.recordHistoryText.findMany({
        where: { organizationId: A, textEnc: { not: null } },
        select: {
          auditLogEntryId: true,
          entityType: true,
          entityId: true,
          textEnc: true,
        },
      });
      // A hold on a whole category names no customer; one on him does, and his texts go with him.
      const ofACategory = new Set(
        (
          await rawPrisma.legalHold.findMany({
            where: { organizationId: A, customerId: null },
            select: { id: true },
          })
        ).map((h) => h.id),
      );
      for (const row of rows) {
        for (const text of texts) expect(row.textEnc).not.toContain(text);
      }
      const kinds = new Map(
        rows
          .filter((r) => !ofACategory.has(r.entityId))
          .map((r) => [r.auditLogEntryId, r.entityType]),
      );
      const out: string[] = [];
      for (const [id, kind] of kinds) {
        for (const t of await textsKeptWith(app, [{ id }])) {
          if ([...texts].some((x) => t.text.includes(x)))
            out.push(`${kind}.${t.field}`);
        }
      }
      return [...new Set(out)].sort();
    };
    const before = await kept();
    expect(before.length).toBeGreaterThan(20);
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${A}, true)`;
      await tx.$queryRaw`SELECT "erasure_private"."overwrite_customer"(${A}, ${customerId})`;
      // A lead's own records, his consents among them, go with the lead, who is erased by himself.
      const leads = await tx.lead.findMany({
        where: { organizationId: A, identityErasedAt: null },
        select: { id: true },
      });
      expect(leads).not.toEqual([]);
      for (const { id } of leads)
        await tx.$queryRaw`SELECT "erasure_private"."overwrite_lead"(${A}, ${id})`;
    });
    expect(
      (await kept()).filter((k) => !OF_THE_OFFICE.has(k.split('.')[0])),
    ).toEqual([]);
  }, 120_000);
});

/** Kinds that speak of the office's own papers and people, and lead to no customer. */
const OF_THE_OFFICE: ReadonlySet<string> = new Set([
  'BackupDeletionRequest',
  'BrokerLicense',
  'ComplianceCalendarItem',
  'ConflictOfInterestRegisterEntry',
  'CrossBorderTransferRecord',
  'DataSharingApproval',
  'DpiaAssessment',
  'DpiaScreening',
  'IncidentReport',
  'InternalAuditFinding',
  'ProfessionalIndemnityPolicy',
  'ProfessionalIndemnityRiskEvent',
  'RetentionScheduleItem',
  'RiskRegisterItem',
  'RopaEntry',
  'WatchlistDatasetVersion',
]);
