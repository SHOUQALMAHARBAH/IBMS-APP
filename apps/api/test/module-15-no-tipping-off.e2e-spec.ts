import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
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

/**
 * MODULE 15 ITEM 14 — NO TIPPING OFF (AML Instructions 2/2016 art. 16/ج), PROVED SURFACE BY SURFACE.
 *
 * One suspicion report is planted against a REAL customer of office A, with a distinctive marker
 * in every free-text field it has; the officer decides to notify the Unit and records the notice
 * with a filled form. Then every surface somebody OTHER than the officer can read is asked, one
 * `it` per surface BY NAME, as three people:
 *
 *   • the customer's OWNER — who is also the employee who REPORTED it;
 *   • an ORDINARY READER of the whole book, who reads the document register too;
 *   • an AUDITOR — the audit log, the workflow history, a document's history, the DSR register,
 *     the ROPA export and the DPO workspace.
 *
 * and each answer must hold none of: a marker, the report's id, the form's document id, a
 * decision word, or the word «suspicion» in any case.
 *
 * THE POSITIVE SIDE is asserted first: the officer DOES read every marker, so the markers are
 * really stored and a clean surface is clean because the report does not reach it.
 *
 * ── PLANTS (4 was RUN on 2026-12-27 and failed this file by name, then reverted; 6 is executed
 *    below on every run; the others were reasoned against the code) ────────────────────────
 *  1. Add `suspicionReports: true` to the customer file's include (`customer.service.ts`) →
 *     «GET /customers/:id/file — as the owner» fails on the marker.
 *  2. Write an `AuditService.log` in `SuspicionReportService.decide` → «GET /audit-trail — as the
 *     auditor» fails on the report id, and `aml-program.config.spec.ts` fails on the import.
 *  3. Remove `SUSPICION_UNIT_FORM` from `SERVED_BY_THEIR_OWN_ROUTES` → «GET /documents — as the
 *     ordinary reader» fails on the form's id and its file name.
 *  4. Remove the category check in `AuditTrailService.documentHistory` → «the form's history — as
 *     the auditor» answers 200 with the file name.
 *  5. Give the bell's source another permission → «GET /notifications — as the owner» fails.
 *  6. Drop the tenant policy on `SuspicionReport` → office B reads office A's rows. EXECUTED in
 *     the last test, inside a transaction that is rolled back.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M15T-${RUN}`;
const OFFICE_A = `zz-m15t-a-${RUN}`;
const OFFICE_B = `zz-m15t-b-${RUN}`;

const MARK_SUBJECT = `TIPSUBJECT${RUN}`.replace(/[^A-Za-z0-9]/g, '');
const MARK_DESCRIPTION = `TIPDESCRIPTION${RUN}`.replace(/[^A-Za-z0-9]/g, '');
const MARK_HOW = `TIPHOW${RUN}`.replace(/[^A-Za-z0-9]/g, '');
const MARK_FILE = `TIPFORM${RUN}`.replace(/[^A-Za-z0-9]/g, '');
const CUSTOMER_NAME = `${FIXTURE} العميل المعنيّ`;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let owner: Actor; // owns the customer AND filed the report
let reader: Actor; // reads every customer and the document register
let auditor: Actor; // the audit views, the DSR register, the exports
let officer: Actor; // `suspicion.manage` — the only one who may know
let programme: Actor; // `aml.program.manage`
let b: Actor; // office B, every code

let customerId = '';
let reportId = '';
let formDocumentId = '';
let assessmentDocumentId = '';
let dsrId = '';

function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function pdf(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${FIXTURE} ${marker}\n%%EOF\n`, 'latin1');
}

/** What no answer to anybody but the officer may hold. */
function forbidden(): { what: string; test: (text: string) => boolean }[] {
  const has = (needle: string) => (text: string) => text.includes(needle);
  return [
    { what: 'the subject marker', test: has(MARK_SUBJECT) },
    { what: 'the description marker', test: has(MARK_DESCRIPTION) },
    { what: 'the notice marker', test: has(MARK_HOW) },
    { what: 'the form file name', test: has(MARK_FILE) },
    { what: 'the report id', test: has(reportId) },
    { what: 'the form document id', test: has(formDocumentId) },
    { what: 'the decision word NOTIFY_UNIT', test: has('NOTIFY_UNIT') },
    { what: 'the state word UNIT_NOTIFIED', test: has('UNIT_NOTIFIED') },
    { what: 'the word «suspicion»', test: (text) => /suspicion/i.test(text) },
    { what: 'the word «اشتباه»', test: has('اشتباه') },
  ];
}
function leaks(text: string): string[] {
  return forbidden()
    .filter((f) => f.test(text))
    .map((f) => f.what);
}

interface Surface {
  name: string;
  as: () => Actor;
  path: () => string;
  /** The status the surface must answer, so a refusal is never mistaken for a clean answer. */
  status?: number;
  /** A string the body MUST hold — proof the surface really answered about this customer. */
  mustHold?: () => string;
}

const SURFACES: Surface[] = [
  // ── the customer's file, as his owner (who is also the reporter) ──────────────────────────
  {
    name: 'GET /customers/:id — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}`,
    mustHold: () => CUSTOMER_NAME,
  },
  {
    name: 'GET /customers/:id/file (the tabs) — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}/file`,
  },
  {
    name: 'GET /customers/:id/documents — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}/documents`,
  },
  {
    name: 'GET /customers/:id/ubos — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}/ubos`,
  },
  {
    name: 'GET /customers/:id/360-view — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}/360-view`,
  },
  {
    name: 'GET /customers/:id/interactions — as the owner',
    as: () => owner,
    path: () => `/customers/${customerId}/interactions`,
  },
  {
    name: 'GET /customers (the list) — as the owner',
    as: () => owner,
    path: () => '/customers',
    mustHold: () => customerId,
  },
  {
    name: 'GET /customers/search by the customer’s name — as the owner',
    as: () => owner,
    path: () => `/customers/search?q=${encodeURIComponent(FIXTURE)}`,
    mustHold: () => customerId,
  },
  {
    name: 'GET /notifications — as the owner, who filed the report',
    as: () => owner,
    path: () => '/notifications',
  },
  {
    name: 'GET /home (the day home) — as the owner, who filed the report',
    as: () => owner,
    path: () => '/home',
  },
  // ── an ordinary reader of the whole book ──────────────────────────────────────────────────
  {
    name: 'GET /customers/:id — as the ordinary reader',
    as: () => reader,
    path: () => `/customers/${customerId}`,
    mustHold: () => CUSTOMER_NAME,
  },
  {
    name: 'GET /customers/:id/file — as the ordinary reader',
    as: () => reader,
    path: () => `/customers/${customerId}/file`,
  },
  {
    name: 'GET /customers/:id/360-view — as the ordinary reader',
    as: () => reader,
    path: () => `/customers/${customerId}/360-view`,
  },
  {
    name: 'GET /documents (the register) — as the ordinary reader',
    as: () => reader,
    path: () => '/documents',
  },
  {
    name: 'GET /documents/:id of the Unit form — as the ordinary reader (not found)',
    as: () => reader,
    path: () => `/documents/${formDocumentId}`,
    status: 404,
  },
  {
    name: 'GET /documents/:id/content of the Unit form — as the ordinary reader (not found)',
    as: () => reader,
    path: () => `/documents/${formDocumentId}/content`,
    status: 404,
  },
  {
    name: 'GET /notifications — as the ordinary reader',
    as: () => reader,
    path: () => '/notifications',
  },
  {
    name: 'GET /home — as the ordinary reader',
    as: () => reader,
    path: () => '/home',
  },
  // ── the auditor ───────────────────────────────────────────────────────────────────────────
  {
    name: 'GET /audit-trail (everything, 100 rows) — as the auditor',
    as: () => auditor,
    path: () => '/audit-trail?pageSize=100',
  },
  {
    name: 'GET /audit-trail filtered to the CUSTOMER — as the auditor',
    as: () => auditor,
    path: () => `/audit-trail?entityId=${customerId}`,
  },
  {
    name: 'GET /audit-trail filtered to the officer’s own acts — as the auditor',
    as: () => auditor,
    path: () => `/audit-trail?userId=${officer.userId}&pageSize=100`,
  },
  {
    name: 'GET /audit-trail/entity-types — as the auditor',
    as: () => auditor,
    path: () => '/audit-trail/entity-types',
  },
  {
    name: 'GET /audit-trail/workflow-history of the customer — as the auditor',
    as: () => auditor,
    path: () =>
      `/audit-trail/workflow-history?entityType=Customer&entityId=${customerId}`,
  },
  {
    name: 'GET /dsr (the register) — as the auditor',
    as: () => auditor,
    path: () => '/dsr',
    mustHold: () => dsrId,
  },
  {
    name: 'GET /dsr/:id of the customer’s own request — as the auditor',
    as: () => auditor,
    path: () => `/dsr/${dsrId}`,
    mustHold: () => dsrId,
  },
  {
    name: 'GET /dpo-workspace/summary — as the auditor',
    as: () => auditor,
    path: () => '/dpo-workspace/summary',
  },
  {
    name: 'GET /notifications — as the auditor',
    as: () => auditor,
    path: () => '/notifications',
  },
  // ── and the programme's own manager, who is not the officer ───────────────────────────────
  {
    name: 'GET /aml-program/officers — as the programme manager',
    as: () => programme,
    path: () => '/aml-program/officers',
  },
  {
    name: 'GET /aml-program/assessments — as the programme manager',
    as: () => programme,
    path: () => '/aml-program/assessments',
  },
  {
    name: 'GET /notifications — as the programme manager',
    as: () => programme,
    path: () => '/notifications',
  },
];

/**
 * Searching FOR the report's own words. Kept apart and run LAST: every search is audited with
 * the term the reader typed, so these two write the markers into the audit log themselves — as
 * the searcher's own words, not as anything the report put there. Run before the audit
 * assertions they would make those fail on the test's own typing.
 */
const SEARCHES: Surface[] = [
  {
    name: 'GET /customers/search by the report’s subject marker — as the owner',
    as: () => owner,
    path: () => `/customers/search?q=${MARK_SUBJECT}`,
  },
  {
    name: 'GET /documents/search by the form’s file name — as the ordinary reader',
    as: () => reader,
    path: () => `/documents/search?q=${MARK_FILE}`,
  },
];

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const ownerRole = await roleWith(OFFICE_A, 'M15T_OWNER', [
    'customer.read',
    'customer.360-view.read',
    'document.read',
  ]);
  const readerRole = await roleWith(OFFICE_A, 'M15T_READER', [
    'customer.read',
    'customer.360-view.read',
    'customer.all-owners.read',
    'customer-file.all-owners.read',
    'document.read',
  ]);
  const auditorRole = await roleWith(OFFICE_A, 'M15T_AUDITOR', [
    'audit-log.read',
    'workflow-history.read',
    'document-history.read',
    'document.read',
    'dsr.log',
    'ropa.manage',
    'dpo-workspace.view',
  ]);
  const officerRole = await roleWith(OFFICE_A, 'M15T_OFFICER', [
    'suspicion.manage',
  ]);
  const programmeRole = await roleWith(OFFICE_A, 'M15T_PROGRAMME', [
    'aml.program.read',
    'aml.program.manage',
  ]);
  const roleB = await roleWith(OFFICE_B, 'M15T_ALL', [
    'suspicion.manage',
    'aml.program.read',
    'aml.program.manage',
    'document.read',
    'audit-log.read',
  ]);
  owner = await userIn(app, OFFICE_A, ownerRole, 'm15t-owner');
  reader = await userIn(app, OFFICE_A, readerRole, 'm15t-reader');
  auditor = await userIn(app, OFFICE_A, auditorRole, 'm15t-auditor');
  officer = await userIn(app, OFFICE_A, officerRole, 'm15t-officer');
  programme = await userIn(app, OFFICE_A, programmeRole, 'm15t-programme');
  b = await userIn(app, OFFICE_B, roleB, 'm15t-b');

  const customer = await rawPrisma.customer.create({
    data: {
      organizationId: OFFICE_A,
      customerType: 'CORPORATE',
      legalName: CUSTOMER_NAME,
      ownerUserId: owner.userId,
    },
    select: { id: true },
  });
  customerId = customer.id;

  // The customer's owner files the report, naming him.
  await http()
    .post('/suspicion-reports')
    .set(bearer(owner.accessToken))
    .send({
      customerId,
      subjectName: `${MARK_SUBJECT} طرف ذو علاقة`,
      description: `${MARK_DESCRIPTION} دفعات نقدية متكرّرة لا تناسب نشاط العميل`,
    })
    .expect(201);
  const report = await rawPrisma.suspicionReport.findFirstOrThrow({
    where: { organizationId: OFFICE_A, customerId },
    select: { id: true },
  });
  reportId = report.id;

  // The officer opens it, decides to notify the Unit, and records the notice with the form.
  await get(`/suspicion-reports/${reportId}`, officer).expect(200);
  await http()
    .post(`/suspicion-reports/${reportId}/decision`)
    .set(bearer(officer.accessToken))
    .send({ decision: 'NOTIFY_UNIT' })
    .expect(201);
  await http()
    .post(`/suspicion-reports/${reportId}/unit-notice`)
    .set(bearer(officer.accessToken))
    .field('notifiedAt', new Date(Date.now() - 60_000).toISOString())
    .field('notifiedBy', `${MARK_HOW} البريد المعتمد`)
    .attach('file', pdf('unit form'), {
      filename: `${MARK_FILE}.pdf`,
      contentType: 'application/pdf',
    })
    .expect(201);
  await get(`/suspicion-reports/${reportId}/unit-form`, officer).expect(200);
  const stored = await rawPrisma.suspicionReport.findUniqueOrThrow({
    where: { id: reportId },
    select: { unitFormDocumentId: true },
  });
  formDocumentId = stored.unitFormDocumentId!;

  // A second, UNDECIDED report, so the bell's count is non-zero for the officer.
  await http()
    .post('/suspicion-reports')
    .set(bearer(owner.accessToken))
    .send({ description: `${MARK_DESCRIPTION} بلاغ ثانٍ لم يُقرَّر بعد` })
    .expect(201);

  // The programme's own rows, for the row-level-security loop and the «narrow guard» test.
  const day = (n: number) =>
    new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await http()
    .post('/aml-program/officers')
    .set(bearer(programme.accessToken))
    .field('role', 'OFFICER')
    .field('userId', officer.userId)
    .field('startedOn', day(-10))
    .expect(201);
  const assessment = await http()
    .post('/aml-program/assessments')
    .set(bearer(programme.accessToken))
    .field('periodFrom', day(-400))
    .field('periodTo', day(-36))
    .field('approvedByName', `${FIXTURE} المدير`)
    .field('approvedOn', day(-20))
    .attach('file', pdf('assessment'), {
      filename: 'assessment.pdf',
      contentType: 'application/pdf',
    })
    .expect(201);
  assessmentDocumentId = (
    assessment.body as { items: { paper: { documentId: string } }[] }
  ).items[0].paper.documentId;

  // The customer's own data-subject request, so the DSR register has something of his. A
  // request needs its duration row, which a REGISTERED office is born with and a fixture office
  // is not: written here the way registration writes them.
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId: OFFICE_A,
        ...row,
        createdByUserId: auditor.userId,
        escalations: {
          create: escalations.map((stage) => ({
            organizationId: OFFICE_A,
            ...stage,
          })),
        },
      },
    });
  }
  const dsr = await http().post('/dsr').set(bearer(auditor.accessToken)).send({
    customerId,
    type: 'ACCESS',
    requestText: 'يطلب العميل نسخة من بياناته',
    intakeChannel: 'IN_PERSON',
  });
  expect(dsr.status, JSON.stringify(dsr.body)).toBe(201);
  dsrId = (dsr.body as { id: string }).id;
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

async function clean(surface: Surface): Promise<void> {
  const res = await get(surface.path(), surface.as());
  expect(res.status, surface.path()).toBe(surface.status ?? 200);
  const text = `${JSON.stringify(res.body)} ${res.text ?? ''}`;
  if (surface.mustHold) expect(text).toContain(surface.mustHold());
  expect(leaks(text), surface.name).toEqual([]);
}

describe('the positive side — the notification officer DOES read all of it', () => {
  it('the report, its markers, the decision and the notice are on the officer’s own screen', async () => {
    const res = await get(`/suspicion-reports/${reportId}`, officer).expect(
      200,
    );
    const text = JSON.stringify(res.body);
    for (const marker of [MARK_SUBJECT, MARK_DESCRIPTION, MARK_HOW, MARK_FILE])
      expect(text).toContain(marker);
    expect(text).toContain(reportId);
    expect(text).toContain('NOTIFY_UNIT');
    expect(text).toContain(CUSTOMER_NAME);
    // …which is exactly what `leaks` looks for, so the detector is not vacuous.
    expect(leaks(text).length).toBeGreaterThanOrEqual(7);
  });

  it('the register lists it to him, and the bell tells him a number', async () => {
    const list = await get('/suspicion-reports', officer).expect(200);
    expect(JSON.stringify(list.body)).toContain(reportId);
    const bell = (await get('/notifications', officer).expect(200)).body as {
      items: { kind: string; count: number }[];
    };
    const item = bell.items.find((i) => i.kind === 'suspicion_report_new');
    expect(item?.count).toBe(1);
    // A number and a link: the bell names no customer and no word of the report.
    const text = JSON.stringify(bell);
    for (const marker of [MARK_SUBJECT, MARK_DESCRIPTION, CUSTOMER_NAME])
      expect(text).not.toContain(marker);
    expect(text).not.toContain(customerId);
    expect(text).not.toContain(reportId);
  });

  it('every act on the report is in the register’s OWN trail', async () => {
    const kinds = (
      await rawPrisma.suspicionReportEvent.findMany({
        where: { reportId },
        orderBy: { at: 'asc' },
        select: { kind: true },
      })
    ).map((e) => e.kind);
    expect(kinds.slice(0, 5)).toEqual([
      'REPORTED',
      'OPENED',
      'DECIDED',
      'UNIT_NOTIFIED',
      'FORM_OPENED',
    ]);
  });
});

describe('art. 16/ج — nothing reaches anybody else, surface by surface', () => {
  for (const surface of SURFACES) {
    it(surface.name, () => clean(surface));
  }

  it('the ordinary audit log holds NO row about the report, the form, or any suspicion act', async () => {
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: OFFICE_A },
      select: {
        entityType: true,
        entityId: true,
        beforeValue: true,
        afterValue: true,
      },
    });
    // Non-vacuous: the office DOES have audit rows (the programme's acts write them).
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.some((r) => r.entityType === 'AmlOfficerDesignation'),
      'the programme’s own acts ARE audited',
    ).toBe(true);
    expect(leaks(JSON.stringify(rows))).toEqual([]);
  });

  it('the filter the auditor could try — the report’s id, or its type — answers nothing', async () => {
    for (const query of [
      `entityId=${reportId}`,
      `entityId=${formDocumentId}`,
      'entityType=SuspicionReport',
      'entityType=SuspicionReportEvent',
    ]) {
      const res = await get(`/audit-trail?${query}`, auditor).expect(200);
      expect((res.body as { total: number }).total, query).toBe(0);
    }
  });

  it('GET /audit-trail/documents/:id/history of the Unit form — as the auditor: answered exactly as for a document that does not exist', async () => {
    const made = '00000000-0000-4000-8000-000000000000';
    const real = await get(
      `/audit-trail/documents/${formDocumentId}/history`,
      auditor,
    );
    const none = await get(`/audit-trail/documents/${made}/history`, auditor);
    expect(real.status).toBe(404);
    expect(none.status).toBe(404);
    // The refusal echoes the id the caller typed and nothing the server knew.
    const strip = (body: unknown) =>
      JSON.stringify(body)
        .replaceAll(formDocumentId, '<id>')
        .replaceAll(made, '<id>');
    expect(strip(real.body)).toBe(strip(none.body));
    expect(strip(real.body)).not.toContain(MARK_FILE);
    // And asking wrote no READ row naming the form.
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: OFFICE_A, entityId: formDocumentId },
      }),
    ).toBe(0);
  });

  it('the guard on a document’s history is NARROW: the assessment’s paper still has one', async () => {
    const res = await get(
      `/audit-trail/documents/${assessmentDocumentId}/history`,
      auditor,
    );
    expect(res.status).toBe(200);
  });

  it('nobody but a holder of `suspicion.manage` reaches the register’s routes — the owner who filed it included', async () => {
    for (const as of [owner, reader, auditor, programme]) {
      await get('/suspicion-reports', as).expect(403);
      await get(`/suspicion-reports/${reportId}`, as).expect(403);
      await get(`/suspicion-reports/${reportId}/unit-form`, as).expect(403);
    }
    // And none of those refusals was written to the report's trail as a reading.
    expect(
      await rawPrisma.suspicionReportEvent.count({
        where: { reportId, byUserId: { not: officer.userId }, kind: 'OPENED' },
      }),
    ).toBe(0);
  });
});

describe('searching for the report’s own words finds nothing (run last: a search is audited with its term)', () => {
  for (const surface of SEARCHES) {
    it(surface.name, async () => {
      const res = await get(surface.path(), surface.as());
      expect(res.status, surface.path()).toBe(200);
      // Nothing is found at all — not the customer, not the form.
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(customerId);
      expect(text).not.toContain(formDocumentId);
      expect(text).not.toContain(reportId);
      expect(text).not.toContain(CUSTOMER_NAME);
    });
  }
});

describe('at the database — office B reads none of office A’s rows, as the non-owner role', () => {
  const TABLES = [
    'AmlOfficerDesignation',
    'AmlRiskAssessment',
    'SuspicionReport',
    'SuspicionReportEvent',
  ] as const;

  it('each of the four tables: A sees its own, B sees zero, no office sees zero', async () => {
    for (const table of TABLES) {
      const sql = `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_A}'`;
      const asA = await asAppRole(OFFICE_A, [sql]);
      const asB = await asAppRole(OFFICE_B, [sql]);
      const asNobody = await asAppRole(null, [sql]);
      expect([asA.error, asB.error, asNobody.error], table).toEqual([
        null,
        null,
        null,
      ]);
      expect(asA.rows[0].n as number, `${table} as A`).toBeGreaterThan(0);
      expect(asB.rows[0].n, `${table} as B`).toBe(0);
      expect(asNobody.rows[0].n, `${table} with no office`).toBe(0);
    }
    const guarded = await rawPrisma.$queryRawUnsafe<
      { relname: string; enabled: boolean; forced: boolean; policies: number }[]
    >(
      `SELECT c.relname, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
              (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname) AS policies
         FROM pg_class c
        WHERE c.relname = ANY ($1::text[]) AND c.relkind = 'r'
        ORDER BY c.relname`,
      [...TABLES],
    );
    expect(guarded.map((g) => g.relname)).toEqual([...TABLES].sort());
    for (const g of guarded) {
      expect(
        { enabled: g.enabled, forced: g.forced, policies: g.policies },
        g.relname,
      ).toEqual({ enabled: true, forced: true, policies: 1 });
    }
  });

  it('⛔ office B cannot WRITE a report into office A — the database refuses it', async () => {
    const attempt = await asAppRole(OFFICE_B, [
      `INSERT INTO "SuspicionReport" ("id","organizationId","reportedByUserId","description")
       VALUES (gen_random_uuid()::text, '${OFFICE_A}', '${b.userId}', 'written from another office') RETURNING id`,
    ]);
    expect(attempt.error).not.toBeNull();
    expect(attempt.error).toMatch(/row-level security|violates/i);
  });

  it('⛔ a row of the register’s trail is never rewritten or deleted — the database refuses both', async () => {
    const event = await rawPrisma.suspicionReportEvent.findFirstOrThrow({
      where: { reportId },
      select: { id: true },
    });
    await expect(
      rawPrisma.suspicionReportEvent.update({
        where: { id: event.id },
        data: { kind: 'REWRITTEN' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.suspicionReportEvent.delete({ where: { id: event.id } }),
    ).rejects.toThrow();
  });

  it('and through the api, office B’s own officer is answered «not found» for office A’s report — as for one that does not exist', async () => {
    const real = await get(`/suspicion-reports/${reportId}`, b);
    const made = await get(
      '/suspicion-reports/00000000-0000-4000-8000-000000000000',
      b,
    );
    expect(real.status).toBe(404);
    expect(made.status).toBe(404);
    const strip = (body: unknown) =>
      JSON.stringify(body)
        .replaceAll(reportId, '<id>')
        .replaceAll('00000000-0000-4000-8000-000000000000', '<id>');
    expect(strip(real.body)).toBe(strip(made.body));
    expect(
      (
        (await get('/suspicion-reports', b).expect(200)).body as {
          total: number;
        }
      ).total,
    ).toBe(0);
  });

  it('THE PLANT: with the policy on `SuspicionReport` removed, office B DOES read office A’s rows — so the test above is what holds it', async () => {
    const sql = `SELECT count(*)::int AS n FROM "SuspicionReport" WHERE "organizationId" = '${OFFICE_A}'`;
    let seenByB = -1;
    // The application role cannot drop a policy, so the plant runs as the owner with the
    // application role's row security emulated, in a transaction that is rolled back.
    await rawPrisma
      .$transaction(async (tx) => {
        const policies = await tx.$queryRawUnsafe<{ policyname: string }[]>(
          `SELECT policyname FROM pg_policies WHERE tablename = 'SuspicionReport'`,
        );
        expect(policies).toHaveLength(1);
        await tx.$executeRawUnsafe(
          `DROP POLICY "${policies[0].policyname}" ON "SuspicionReport"`,
        );
        await tx.$executeRawUnsafe(
          `ALTER TABLE "SuspicionReport" DISABLE ROW LEVEL SECURITY`,
        );
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_org_id', '${OFFICE_B}', true)`,
        );
        const rows = await tx.$queryRawUnsafe<{ n: number }[]>(sql);
        seenByB = rows[0].n;
        throw new Error('__rollback__');
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error) || err.message !== '__rollback__')
          throw err;
      });
    expect(seenByB).toBeGreaterThan(0);
    // And the rollback held: the policy is back.
    const after = await asAppRole(OFFICE_B, [sql]);
    expect(after.error).toBeNull();
    expect(after.rows[0].n).toBe(0);
  });
});
