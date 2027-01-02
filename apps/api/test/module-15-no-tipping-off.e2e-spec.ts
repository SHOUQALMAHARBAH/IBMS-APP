import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { createTestApp } from './utils/test-app';
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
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
import { paidAtOnce } from './utils/instalments';
import { giveContact, TestMailbox } from './utils/mailbox';
import { jordanDay } from './utils/transfer';
import { PdfRendererService } from '../src/modules/document-generation/pdf-renderer.service';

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
    name: 'GET /mandates/customers/:id (module 4, the customer’s mandates) — as the ordinary reader',
    as: () => reader,
    path: () => `/mandates/customers/${customerId}`,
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
    'mandate.read',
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

// ════════════════════════════════════════════════════════════════════════════════════════════
// MODULE 12 LEFTOVERS, ITEM 4 (decision 235) — EVERY EXPORT, PRINTABLE FILE AND DOWNLOAD, BY NAME
// ════════════════════════════════════════════════════════════════════════════════════════════
/*
 * Every route of the api that hands over a FILE or an EXPORT, found by searching the controllers
 * for `text/csv`, `spreadsheetml`, `wordprocessingml`, `application/pdf`, `Content-Disposition`,
 * `StreamableFile`, `.xlsx`, `export`, `download` and `print` on 2026-12-27. There is no CSV
 * route. Each has an `it` below, by its own path.
 *
 * WHAT EACH KIND CAN PROVE:
 *   G  generated from this office's records, text readable in the answer (JSON, or an .xlsx whose
 *      parts are unzipped here): asked ABOUT THE PLANTED CUSTOMER and searched for every marker.
 *   P  generated as a PDF. A PDF drawn by the browser engine holds glyph numbers in compressed
 *      streams, so searching it proves nothing; it is asked, must answer a real PDF, and what it
 *      CANNOT READ is held by `suspicion-readers.inventory.spec.ts` (one repository reads the
 *      register, and only the AML module imports it).
 *   D  stored bytes addressed by a DOCUMENT id: asked for the Unit form's own document id — must
 *      answer «not found», never the bytes.
 *   R  stored bytes addressed by the id of the RECORD they hang on: asked with the report's id
 *      and with the form's document id — neither is such a record, so «not found».
 *   O  the officer's own route — refused to everybody else (asserted above, line «nobody but a
 *      holder of `suspicion.manage`»).
 *
 * | route                                                        | kind | step-up | asked as      |
 * |--------------------------------------------------------------|------|---------|---------------|
 * | GET  /privacy-registers/processing                           | G    | yes     | auditor       |
 * | GET  /privacy-registers/consents                             | G    | yes     | auditor       |
 * | GET  /privacy-registers/requests                             | G    | yes     | auditor       |
 * | GET  /privacy-registers/data-inventory                       | G    |         | auditor       |
 * | GET  /privacy-registers/breaches                             | G    |         | auditor       |
 * | GET  /privacy-registers/vendors                              | G    |         | auditor       |
 * | GET  /privacy-registers/retention                            | G    |         | auditor       |
 * | POST /planning-export                                        | G    | yes     | executive     |
 * | GET  /dsr/:id/copy                       (module 11)         | G    | yes     | rights officer|
 * | GET  /dsr/:id/reply                  (closing stage 1)       | P    |         | rights officer|
 * | GET  /dsr/:id/authority-paper        (closing stage 1)       | R    |         | rights officer|
 * | GET  /office-data-exports/:id/parts/:partId  (module 11)     | G    | yes     | office mover  |
 * | GET  /imports/customers/template                             | G    |         | exporter      |
 * | GET  /imports/customers/batches/:id/refused                  | R    |         | exporter      |
 * | POST /imports/customers/rows/:rowId/drop  (answers a file)   | R    |         | exporter      |
 * | GET  /brokerage-statement/file?format=xlsx                   | G    |         | exporter      |
 * | GET  /brokerage-statement/file?format=pdf                    | P    |         | exporter      |
 * | GET  /policies/:id/document                                  | P    |         | exporter      |
 * | GET  /policies/:id/certificate                               | P    |         | exporter      |
 * | GET  /invoices/:id/document                                  | P    |         | exporter      |
 * | GET  /vouchers/:id/paper              (module 9)            | R    |         | exporter      |
 * | GET  /cheques/:id/paper               (module 9)            | R    |         | exporter      |
 * | GET  /complaint-mechanism/page                               | P    |         | exporter      |
 * | GET  /comparison-matrices/:id/document                       | R    |         | exporter      |
 * | GET  /recommendations/:id/document                           | R    |         | exporter      |
 * | GET  /complaints/:id/acknowledgement                         | R    |         | exporter      |
 * | GET  /quotation-letters/:id/file                             | R    |         | exporter      |
 * | GET  /rfq-insurers/:id/package                               | R    |         | exporter      |
 * | GET  /cover-notes/:id/file                                   | R    |         | exporter      |
 * | GET  /documents/:id/content                                  | D    |         | reader (above)|
 * | GET  /broker-moves/papers/:documentId                        | D    |         | exporter      |
 * | GET  /co-brokerage-agreements/papers/:documentId             | D    |         | exporter      |
 * | GET  /license-wind-down/papers/:documentId                   | D    |         | exporter      |
 * | GET  /aml-program/officers/:id/paper                         | R    |         | programme     |
 * | GET  /aml-program/assessments/:id/paper                      | R    |         | programme     |
 * | GET  /claims/:id/papers/:paperId/file                        | R    |         | exporter      |
 * | GET  /claims/:id/company-decisions/:decisionId/paper         | R    |         | exporter      |
 * | GET  /complaints/:id/level-moves/:moveId/paper               | R    |         | exporter      |
 * | GET  /customers/:id/disability/report                        | R    |         | exporter      |
 * | GET  /insurers/:insurerId/agreement/rows/:rowId/signed-copy  | R    |         | exporter      |
 * | GET  /insurers/:insurerId/form-templates/:templateId/source  | R    |         | exporter      |
 * | GET  /mandates/:id/signed-paper                             | R    |         | exporter      |
 * | GET  /insurer-violations/:id/paper                           | R    |         | exporter      |
 * | GET  /regulator-correspondence/:id/paper                     | R    |         | exporter      |
 * | GET  /regulator-submissions/:id/paper                        | R    |         | exporter      |
 * | GET  /training/courses/:id/certificate                       | R    |         | exporter      |
 * | GET  /disposal-batches/:id/vendor-certificate                | R    |         | exporter      |
 * | GET  /suspicion-reports/:id/unit-form                        | O    |         | everybody     |
 *
 * The three «R» document routes of the quotation chain (comparison, recommendation, the letter,
 * the package, the cover note) and the complaint acknowledgement are generated from a record this
 * fixture does not build; they are covered by the inventory spec and asked here only by id.
 */
const EXPORTER_CODES = [
  'customer.read',
  'customer.all-owners.read',
  'customer-file.all-owners.read',
  'customer.bulk-import',
  'customer-import.correct',
  'customer.update',
  'customer.disability.manage',
  'policy.read',
  'policy.all-owners.read',
  'client-accounting.read',
  'cheque.record',
  'comparison.read',
  'recommendation.read',
  'recommendation.all-owners.read',
  'complaint.log',
  'complaint.mechanism.manage',
  'insurance-application.read',
  'rfq.insurer.update',
  'cover-note.read',
  'broker-move.read',
  'co-brokerage.read',
  'license.wind-down.read',
  'claim.read',
  'claim.all-owners.read',
  'insurer.read',
  'insurer-agreement.read',
  'insurer-violation.read',
  'mandate.read',
  'regulator-correspondence.read',
  'regulator-submission.read',
  'training.read',
  'retention.dispose.approve',
  'brokerage-statement.read',
  'customer-statement.prepare',
  'customer-message.read',
] as const;

type StepUpActor = Actor & { totpSecret: string };

describe('module 12 leftovers, item 4 — every export, printable file and download: nothing of the report or of the Unit notice is in it', () => {
  let exporter: Actor;
  let executive: StepUpActor;
  let policyId = '';
  let invoiceId = '';
  const POLICY_NUMBER = `${FIXTURE}-POL`;
  const thisYear = new Date().getUTCFullYear();

  /** A binary answer is collected whole, whatever its content type. */
  function file(path: string, as: Actor) {
    return get(path, as)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
  }
  /** Every part of an .xlsx, unzipped and read as text. */
  function workbookText(bytes: Buffer): string {
    const parts = readZip(bytes, {
      maxEntries: 500,
      maxUnpackedBytes: 20 * 1024 * 1024,
    });
    return [...parts.values()].map((part) => part.toString('utf8')).join('\n');
  }
  async function stepUp(as: StepUpActor): Promise<void> {
    await http()
      .post('/auth/step-up')
      .set(bearer(as.accessToken))
      .send({
        password: PROVIDER_E2E_PASSWORD,
        code: await freshTotp(as.totpSecret),
      })
      .expect(200);
  }
  async function isPdf(path: string, as: Actor): Promise<void> {
    const res = await file(path, as);
    expect(res.status, path).toBe(200);
    expect(String(res.headers['content-type'])).toContain('application/pdf');
    const bytes = res.body as Buffer;
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // The file's NAME and every header leave with it, and those are plain text.
    expect(leaks(JSON.stringify(res.headers)), path).toEqual([]);
    // And whatever of the bytes IS plain text (the document information) holds none of it.
    expect(leaks(bytes.toString('latin1')), path).toEqual([]);
  }
  /**
   * «Not found» — and the SAME «not found» a record that never existed is answered with. A
   * refusal may repeat the id it was asked for (the asker typed it); with that id taken out,
   * the two answers must be identical and hold nothing of the report.
   */
  const NEVER = '00000000-0000-4000-8000-000000000000';
  async function notFound(
    path: (id: string) => string,
    id: string,
    as: Actor,
  ): Promise<void> {
    const asked = await file(path(id), as);
    const never = await file(path(NEVER), as);
    expect(asked.status, path(id)).toBe(404);
    expect(never.status, path(NEVER)).toBe(404);
    const said = (asked.body as Buffer).toString('utf8').split(id).join('ID');
    const saidOfNever = (never.body as Buffer)
      .toString('utf8')
      .split(NEVER)
      .join('ID');
    expect(said, path(id)).toBe(saidOfNever);
    expect(leaks(said), path(id)).toEqual([]);
    expect(
      leaks(JSON.stringify(asked.headers).split(id).join('ID')),
      path(id),
    ).toEqual([]);
  }
  /** A refusal BY CODE that is about something else — and holds nothing of the report. */
  async function refused(
    path: string,
    as: Actor,
    status: number,
    code: RegExp,
  ): Promise<void> {
    const res = await get(path, as);
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect((res.body as { code?: string }).code).toMatch(code);
    expect(leaks(JSON.stringify(res.body)), path).toEqual([]);
  }

  beforeAll(async () => {
    const exporterRole = await roleWith(OFFICE_A, 'M15T_EXPORTER', [
      ...EXPORTER_CODES,
    ]);
    const executiveRole = await roleWith(OFFICE_A, 'M15T_EXECUTIVE', [
      'planning-export.generate',
    ]);
    exporter = await userIn(app, OFFICE_A, exporterRole, 'm15t-exporter');
    executive = (await userIn(
      app,
      OFFICE_A,
      executiveRole,
      'm15t-executive',
    )) as StepUpActor;

    // The planted customer's own policy and invoice, so the generated files are ABOUT him.
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE_A, customerId },
    });
    const insurer = await rawPrisma.insurer.create({
      data: {
        organizationId: OFFICE_A,
        legalName: `${FIXTURE} insurer`,
        isActive: true,
      },
    });
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE_A,
        opportunityId: opportunity.id,
        customerId,
        insurerId: insurer.id,
        insuranceLine: 'Motor Comprehensive',
        status: 'ACTIVE',
        policyNumber: POLICY_NUMBER,
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        inceptionDate: new Date(Date.UTC(thisYear, 0, 1)),
        expiryDate: new Date(Date.UTC(thisYear, 11, 31)),
        placedByUserId: owner.userId,
      },
    });
    policyId = policy.id;
    await rawPrisma.policySchedule.create({
      data: {
        organizationId: OFFICE_A,
        policyId,
        effectiveFrom: new Date(Date.UTC(thisYear, 0, 1)),
        limits: { vehicle: '20000.000' },
        sumsInsured: { total: '20000.000' },
      },
    });
    const invoice = await rawPrisma.invoice.create({
      data: {
        organizationId: OFFICE_A,
        customerId,
        policyId,
        premiumAmount: '1000.000',
        totalAmount: '1000.000',
        dueDate: new Date(Date.now() + 30 * 86_400_000),
        ...paidAtOnce({
          organizationId: OFFICE_A,
          premiumAmount: '1000.000',
          totalAmount: '1000.000',
          dueDate: new Date(Date.now() + 30 * 86_400_000),
        }),
      },
    });
    invoiceId = invoice.id;
  }, 300_000);

  // ── G: generated, and readable ───────────────────────────────────────────────────────────
  it('GET /privacy-registers/* — the seven registers, three of them behind step-up, as the auditor: clean', async () => {
    const withNames = ['processing', 'consents', 'requests'];
    for (const name of withNames)
      await get(`/privacy-registers/${name}`, auditor).expect(403);
    await stepUp(auditor as StepUpActor);
    for (const name of [
      ...withNames,
      'data-inventory',
      'breaches',
      'vendors',
      'retention',
    ]) {
      const res = await file(`/privacy-registers/${name}`, auditor);
      expect(res.status, name).toBe(200);
      const text = workbookText(res.body as Buffer);
      expect(text, name).toContain('الرقم'); // it IS the register
      expect(leaks(text), name).toEqual([]);
      expect(leaks(JSON.stringify(res.headers)), name).toEqual([]);
    }
  });

  it('POST /planning-export — behind step-up, as the executive: refused before it, and clean after it', async () => {
    await http()
      .post('/planning-export')
      .set(bearer(executive.accessToken))
      .send({})
      .expect(403);
    await stepUp(executive);
    const res = await http()
      .post('/planning-export')
      .set(bearer(executive.accessToken))
      .send({});
    expect(res.status).toBe(201);
    expect(Object.keys(res.body as object).length).toBeGreaterThan(0);
    expect(leaks(JSON.stringify(res.body))).toEqual([]);
  });

  it('GET /dsr/:id/copy — the planted customer’s own copy, behind step-up: every part unzipped, and the same list of sheets as a customer nobody reported', async () => {
    const rights = (await userIn(
      app,
      OFFICE_A,
      await roleWith(OFFICE_A, 'M15T_RIGHTS', ['dsr.log', 'dsr.handle']),
      'm15t-rights',
    )) as StepUpActor;
    const unreported = await rawPrisma.customer.create({
      data: {
        organizationId: OFFICE_A,
        customerType: 'INDIVIDUAL',
        legalName: `${FIXTURE} nobody reported`,
        ownerUserId: owner.userId,
      },
    });
    const post = (path: string, body: object) =>
      http().post(path).set(bearer(rights.accessToken)).send(body);
    const other = await post('/dsr', {
      customerId: unreported.id,
      type: 'ACCESS',
      requestText: 'يطلب نسخة من بياناته',
      intakeChannel: 'IN_PERSON',
    }).expect(201);
    const sheets: string[] = [];
    for (const id of [dsrId, (other.body as { id: string }).id]) {
      await post(`/dsr/${id}/verify-identity`, {
        verificationMeans: 'البطاقة الشخصية',
      }).expect(201);
      const seen = await get(`/dsr/${id}/handling`, rights).expect(200);
      expect(leaks(JSON.stringify(seen.body))).toEqual([]);
      if (id === dsrId) {
        await get(`/dsr/${id}/copy`, rights).expect(403);
        await stepUp(rights);
      }
      const res = await file(`/dsr/${id}/copy`, rights);
      expect(res.status).toBe(200);
      const text = workbookText(res.body as Buffer);
      if (id === dsrId) expect(text).toContain(CUSTOMER_NAME);
      expect(leaks(text)).toEqual([]);
      expect(leaks(JSON.stringify(res.headers))).toEqual([]);
      sheets.push([...text.matchAll(/<sheet name="([^"]+)"/g)].join('|'));
    }
    expect(sheets[0]).toBe(sheets[1]);
  });

  it('GET /dsr/:id/reply — the letter for the planted customer is the letter anybody would be sent: read before it becomes a PDF', async () => {
    const rights = await userIn(
      app,
      OFFICE_A,
      await roleWith(OFFICE_A, 'M15T_REPLY', ['dsr.log', 'dsr.handle']),
      'm15t-reply',
    );
    const unreported = await rawPrisma.customer.create({
      data: {
        organizationId: OFFICE_A,
        customerType: 'INDIVIDUAL',
        legalName: `${FIXTURE} nobody reported either`,
        ownerUserId: owner.userId,
      },
    });
    const post = (path: string, body: object) =>
      http().post(path).set(bearer(rights.accessToken)).send(body).expect(201);
    const drawn = vi.spyOn(app.get(PdfRendererService), 'renderHtmlToPdf');
    const letters: string[] = [];
    for (const [id, name] of [
      [customerId, CUSTOMER_NAME],
      [unreported.id, unreported.legalName],
    ]) {
      const asked = await post('/dsr', {
        customerId: id,
        type: 'DELETION',
        requestText: 'يطلب حذف بياناته',
        intakeChannel: 'IN_PERSON',
      });
      const at = `/dsr/${(asked.body as { id: string }).id}`;
      await post(`${at}/reject`, {
        reason: 'يُلزم القانون المكتب بحفظ ملفه حتى تنتهي مدّته.',
      });
      const res = await file(`${at}/reply`, rights);
      expect(res.status).toBe(200);
      const html = drawn.mock.calls.at(-1)?.[0] ?? '';
      expect(html).toContain(name);
      expect(leaks(html)).toEqual([]);
      letters.push(
        html
          .split(name)
          .join('')
          .replace(/\d{4}\/\d+/g, ''),
      );
    }
    drawn.mockRestore();
    expect(letters[0]).toBe(letters[1]);
    for (const id of [reportId, formDocumentId])
      await get(`/dsr/${id}/authority-paper`, rights).expect(404);
  });

  it('GET /office-data-exports/:id/parts/:partId — the whole office’s copy, behind step-up: no report, no alert, and the one sentence about them is what an office without any is told', async () => {
    const whole = async (office: string) => {
      const mover = (await userIn(
        app,
        office,
        await roleWith(office, 'M15T_MOVER', ['office-data.export']),
        `m15t-mover-${office === OFFICE_A ? 'a' : 'b'}`,
      )) as StepUpActor;
      const asked = await http()
        .post('/office-data-exports')
        .set(bearer(mover.accessToken))
        .send({ reason: 'المكتب ينتقل إلى نظام آخر' })
        .expect(201);
      type Copy = {
        id: string;
        state: string;
        parts: { id: string; kind: string }[];
      };
      let copy: Copy | undefined;
      for (let i = 0; i < 120 && copy?.state !== 'FINISHED'; i += 1) {
        await new Promise((r) => setTimeout(r, 500));
        const list = await get('/office-data-exports', mover).expect(200);
        // The list and the screen it feeds name no report either.
        expect(
          leaks(JSON.stringify(list.body).split('SUSPICION').join('')),
        ).toEqual([]);
        copy = (list.body as { exports: Copy[] }).exports.find(
          (e) => e.id === (asked.body as { id: string }).id,
        );
      }
      expect(copy?.state).toBe('FINISHED');
      const at = (id: string) => `/office-data-exports/${copy?.id}/parts/${id}`;
      const parts = copy?.parts ?? [];
      await get(at(parts[0].id), mover).expect(403);
      await stepUp(mover);
      const text = { CONTENTS: '', DATA: '', FILES: '', FILE: '' };
      for (const part of parts) {
        const res = await file(at(part.id), mover);
        expect(res.status).toBe(200);
        expect(leaks(JSON.stringify(res.headers))).toEqual([]);
        text[part.kind as keyof typeof text] +=
          part.kind === 'FILE'
            ? (res.body as Buffer).toString('latin1')
            : workbookText(res.body as Buffer);
      }
      return text;
    };
    const a = await whole(OFFICE_A);
    expect(a.DATA).toContain(CUSTOMER_NAME);
    expect(leaks(a.DATA)).toEqual([]);
    expect(leaks(a.FILES + a.FILE)).toEqual([]);
    expect(a.DATA).not.toContain('TransactionMonitoringAlert');
    // What the contents page says is never in any copy: word for word the same for office B.
    const b = await whole(OFFICE_B);
    const said = (text: string) =>
      text.split('\n').find((part) => part.includes('سجلّ الاشتباه'));
    expect(said(a.CONTENTS)).toBeTruthy();
    expect(said(a.CONTENTS)).toBe(said(b.CONTENTS));
    expect(leaks(a.CONTENTS)).toEqual(['the word «اشتباه»']);
  }, 240_000);

  it('GET /imports/customers/template — the Excel template, every part unzipped', async () => {
    const res = await file('/imports/customers/template', exporter);
    expect(res.status).toBe(200);
    const text = workbookText(res.body as Buffer);
    expect(text).toContain('شخص سياسي ممثل للمخاطر'); // it IS the template
    expect(leaks(text)).toEqual([]);
  });

  it('GET /brokerage-statement/file?format=xlsx — the year’s statement holds the planted customer’s policy and nothing of the report', async () => {
    const res = await file(
      `/brokerage-statement/file?year=${thisYear}&format=xlsx`,
      exporter,
    );
    expect(res.status).toBe(200);
    const text = workbookText(res.body as Buffer);
    expect(text).toContain(POLICY_NUMBER); // it really is about his policy
    expect(leaks(text)).toEqual([]);
    expect(leaks(JSON.stringify(res.headers))).toEqual([]);
  });

  // ── P: generated as a PDF ────────────────────────────────────────────────────────────────
  it('GET /brokerage-statement/file?format=pdf', () =>
    isPdf(`/brokerage-statement/file?year=${thisYear}&format=pdf`, exporter));
  it('GET /policies/:id/document — the planted customer’s policy schedule', () =>
    isPdf(`/policies/${policyId}/document`, exporter));
  it('GET /policies/:id/certificate — refused for a fixture office, which holds no licence: the refusal is about the licence and holds nothing else', () =>
    refused(`/policies/${policyId}/certificate`, exporter, 422, /LICEN/));
  it('GET /invoices/:id/document — the planted customer’s invoice', () =>
    isPdf(`/invoices/${invoiceId}/document`, exporter));
  it('MODULE 17 — the planted customer’s statement of account: prepared, read, printed, sent and opened by himself, and nothing of the report in any of it', async () => {
    const mailbox = new TestMailbox(app);
    try {
      await mailbox.connect(OFFICE_A);
      await giveContact(app, OFFICE_A, customerId, owner.userId, {
        email: 'planted@example.test',
        number: '77774567',
      });
      const post = (path: string, body: object) =>
        http().post(path).set(bearer(exporter.accessToken)).send(body);
      const made = await post('/customer-statements', {
        customerId,
        from: jordanDay(-30),
        to: jordanDay(),
      });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const { id } = made.body as { id: string };
      const sent = await post(`/customer-statements/${id}/send`, {});
      expect(sent.status, JSON.stringify(sent.body)).toBe(200);
      for (const path of [
        '/customer-statements',
        `/customer-statements?customerId=${customerId}`,
        `/customer-statements/${id}`,
        '/customer-messages',
        `/customer-messages?customerId=${customerId}`,
      ]) {
        const res = await get(path, exporter).expect(200);
        expect(JSON.stringify(res.body)).toContain(CUSTOMER_NAME);
        expect(leaks(JSON.stringify(res.body)), path).toEqual([]);
      }
      await isPdf(`/customer-statements/${id}/file?large=false`, exporter);
      await isPdf(`/customer-statements/${id}/file?large=true`, exporter);
      // What he himself is handed: the message, and what its link opens.
      expect(leaks(JSON.stringify(mailbox.outbox))).toEqual([]);
      const token = mailbox.token('/customer-page/statement');
      const view = (step: string, body: object) =>
        http().post(`/customer-page/statement/${step}`).send(body).expect(200);
      const opened = await view('open', { token });
      const read = await view('view', { token, digits: '4567' });
      expect(JSON.stringify(read.body)).toContain(CUSTOMER_NAME);
      expect(leaks(JSON.stringify([opened.body, read.body]))).toEqual([]);
      const { files } = read.body as { files: Record<string, string> };
      for (const paper of Object.values(files))
        expect(leaks(Buffer.from(paper, 'base64').toString('latin1'))).toEqual(
          [],
        );
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
  it('GET /complaint-mechanism/page — the office’s printable complaints page', () =>
    isPdf('/complaint-mechanism/page', exporter));

  // ── D: stored bytes by DOCUMENT id — asked for the Unit form itself ──────────────────────
  it('GET /broker-moves/papers/:documentId of the Unit form — not found', () =>
    notFound((id) => `/broker-moves/papers/${id}`, formDocumentId, exporter));
  it('GET /co-brokerage-agreements/papers/:documentId of the Unit form — not found', () =>
    notFound(
      (id) => `/co-brokerage-agreements/papers/${id}`,
      formDocumentId,
      exporter,
    ));
  it('GET /license-wind-down/papers/:documentId of the Unit form — not found', () =>
    notFound(
      (id) => `/license-wind-down/papers/${id}`,
      formDocumentId,
      exporter,
    ));

  // ── R: stored or generated by the id of a RECORD — the report and its form are no such record
  const BY_RECORD: {
    name: string;
    as: () => Actor;
    path: (id: string) => string;
  }[] = [
    {
      name: 'GET /imports/customers/batches/:id/refused',
      as: () => exporter,
      path: (id) => `/imports/customers/batches/${id}/refused`,
    },
    {
      name: 'GET /comparison-matrices/:id/document',
      as: () => exporter,
      path: (id) => `/comparison-matrices/${id}/document`,
    },
    {
      name: 'GET /recommendations/:id/document',
      as: () => exporter,
      path: (id) => `/recommendations/${id}/document`,
    },
    {
      name: 'GET /complaints/:id/acknowledgement',
      as: () => exporter,
      path: (id) => `/complaints/${id}/acknowledgement`,
    },
    {
      name: 'GET /quotation-letters/:id/file',
      as: () => exporter,
      path: (id) => `/quotation-letters/${id}/file`,
    },
    {
      name: 'GET /rfq-insurers/:id/package',
      as: () => exporter,
      path: (id) => `/rfq-insurers/${id}/package`,
    },
    {
      name: 'GET /cover-notes/:id/file',
      as: () => exporter,
      path: (id) => `/cover-notes/${id}/file`,
    },
    {
      name: 'GET /vouchers/:id/paper',
      as: () => exporter,
      path: (id) => `/vouchers/${id}/paper`,
    },
    {
      name: 'GET /cheques/:id/paper',
      as: () => exporter,
      path: (id) => `/cheques/${id}/paper`,
    },
    {
      name: 'GET /mandates/:id/signed-paper',
      as: () => exporter,
      path: (id) => `/mandates/${id}/signed-paper`,
    },
    {
      name: 'GET /aml-program/officers/:id/paper',
      as: () => programme,
      path: (id) => `/aml-program/officers/${id}/paper`,
    },
    {
      name: 'GET /aml-program/assessments/:id/paper',
      as: () => programme,
      path: (id) => `/aml-program/assessments/${id}/paper`,
    },
    {
      name: 'GET /claims/:id/papers/:paperId/file',
      as: () => exporter,
      path: (id) => `/claims/${id}/papers/${id}/file`,
    },
    {
      name: 'GET /claims/:id/company-decisions/:decisionId/paper',
      as: () => exporter,
      path: (id) => `/claims/${id}/company-decisions/${id}/paper`,
    },
    {
      name: 'GET /complaints/:id/level-moves/:moveId/paper',
      as: () => exporter,
      path: (id) => `/complaints/${id}/level-moves/${id}/paper`,
    },
    {
      name: 'GET /insurers/:insurerId/agreement/rows/:rowId/signed-copy',
      as: () => exporter,
      path: (id) => `/insurers/${id}/agreement/rows/${id}/signed-copy`,
    },
    {
      name: 'GET /insurers/:insurerId/form-templates/:templateId/source',
      as: () => exporter,
      path: (id) => `/insurers/${id}/form-templates/${id}/source`,
    },
    {
      name: 'GET /insurer-violations/:id/paper',
      as: () => exporter,
      path: (id) => `/insurer-violations/${id}/paper`,
    },
    {
      name: 'GET /regulator-correspondence/:id/paper',
      as: () => exporter,
      path: (id) => `/regulator-correspondence/${id}/paper`,
    },
    {
      name: 'GET /regulator-submissions/:id/paper',
      as: () => exporter,
      path: (id) => `/regulator-submissions/${id}/paper`,
    },
    {
      name: 'GET /training/courses/:id/certificate',
      as: () => exporter,
      path: (id) => `/training/courses/${id}/certificate`,
    },
    {
      name: 'GET /disposal-batches/:id/vendor-certificate',
      as: () => exporter,
      path: (id) => `/disposal-batches/${id}/vendor-certificate`,
    },
  ];
  for (const route of BY_RECORD) {
    it(`${route.name} — asked with the report’s id and with the form’s document id: not found`, async () => {
      await notFound(route.path, reportId, route.as());
      await notFound(route.path, formDocumentId, route.as());
    });
  }

  it('GET /customers/:id/disability/report — of the planted customer, a company: refused as not an individual’s, and nothing of the report', () =>
    refused(
      `/customers/${customerId}/disability/report`,
      exporter,
      422,
      /^CUSTOMER_FIELD_NOT_FOR_THIS_KIND$/,
    ));

  it('POST /imports/customers/rows/:rowId/drop — the one POST that answers a file: no such row', async () => {
    for (const id of [reportId, formDocumentId]) {
      const res = await http()
        .post(`/imports/customers/rows/${id}/drop`)
        .set(bearer(exporter.accessToken))
        .send({});
      expect(res.status).toBe(404);
      expect(leaks(JSON.stringify(res.body).split(id).join('ID'))).toEqual([]);
    }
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
