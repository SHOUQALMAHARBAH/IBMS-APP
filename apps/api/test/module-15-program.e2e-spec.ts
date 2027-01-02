import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';

/**
 * MODULE 15 PART 3 — THE NOTIFICATION OFFICER AND HIS DEPUTY (item 12), SUSPICION REPORTS
 * (item 13) AND THE YEARLY RISK ASSESSMENT (item 15), OVER HTTP AND DATABASE.
 *
 * Two offices of its own (A and B), so nothing here touches the seeded office. Every refusal is
 * asserted BY ITS CODE, and every boundary has a fixture on each side. What a suspicion report
 * must NOT reach (item 14) is `module-15-no-tipping-off.e2e-spec.ts`.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M15P-${RUN}`;
const OFFICE_A = `zz-m15p-a-${RUN}`;
const OFFICE_B = `zz-m15p-b-${RUN}`;
const TWO_MIB = 2 * 1024 * 1024;

const ALL_CODES = [
  'aml.program.read',
  'aml.program.manage',
  'suspicion.manage',
  'document.read',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let a: Actor; // office A — every code of this part
let a2: Actor; // office A — every code of this part, a second person
let aReader: Actor; // office A — `aml.program.read` only
let aNobody: Actor; // office A — none of this part's codes
let b: Actor; // office B — every code of this part

/** The office's own day: from midnight to three in Jordan the universal one is still yesterday. */
const iso = (daysFromNow: number): string => jordanDay(daysFromNow);
function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}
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
function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function postJson(path: string, as: Actor, body: object) {
  return http().post(path).set(bearer(as.accessToken)).send(body);
}
function patchJson(path: string, as: Actor, body: object) {
  return http().patch(path).set(bearer(as.accessToken)).send(body);
}
function multipart(
  method: 'post' | 'patch',
  path: string,
  as: Actor,
  fields: Record<string, string>,
  file?: Buffer,
) {
  let req = http()[method](path).set(bearer(as.accessToken));
  for (const [key, value] of Object.entries(fields))
    req = req.field(key, value);
  if (file) {
    req = req.attach('file', file, {
      filename: 'paper.pdf',
      contentType: 'application/pdf',
    });
  }
  return req;
}
function download(path: string, as: Actor) {
  return http()
    .get(path)
    .set(bearer(as.accessToken))
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}

interface OfficerView {
  id: string;
  role: 'OFFICER' | 'DEPUTY';
  user: { id: string; name: string | null };
  startedOn: string;
  cbjNonObjectionOn: string | null;
  nonObjectionPaper: { documentId: string; fileName: string | null } | null;
  unitNotifiedOn: string | null;
  cbjNotifiedOn: string | null;
  endedOn: string | null;
  missing: string[];
  endMissing: string[];
  updatedAt: string;
}
interface Officers {
  mayManage: boolean;
  inPost: { officer: OfficerView | null; deputy: OfficerView | null };
  history: OfficerView[];
  missing: string[];
}
async function officers(as: Actor): Promise<Officers> {
  return (await get('/aml-program/officers', as).expect(200)).body as Officers;
}

interface Assessments {
  mayManage: boolean;
  items: {
    id: string;
    periodFrom: string;
    periodTo: string;
    paper: { documentId: string; fileName: string | null };
    approvedByName: string;
    approvedOn: string;
    submittedOn: string | null;
  }[];
  next: {
    state: 'NEVER_RECORDED' | 'DUE';
    dueOn: string | null;
    alert: boolean;
    overdue: boolean;
  };
  alertDays: number;
}
async function assessments(as: Actor): Promise<Assessments> {
  return (await get('/aml-program/assessments', as).expect(200))
    .body as Assessments;
}

interface ReportDetail {
  id: string;
  state: string;
  description: string;
  decision: string | null;
  decisionReason: string | null;
  unitNotifiedAt: string | null;
  unitNotifiedBy: string | null;
  unitForm: { fileName: string } | null;
  events: { kind: string }[];
}
interface ReportPage {
  counts: { awaiting: number; decided: number };
  items: { id: string; reportedAt: string; state: string }[];
  total: number;
  page: number;
  pageSize: number;
}

/** Files a report as `as` and returns its id — read from the database, for the api returns none. */
async function fileReport(as: Actor, description: string): Promise<string> {
  await postJson('/suspicion-reports', as, { description }).expect(201);
  const row = await rawPrisma.suspicionReport.findFirstOrThrow({
    where: { organizationId: as.organizationId, description },
    select: { id: true },
  });
  return row.id;
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const all = await roleWith(OFFICE_A, 'M15P_ALL', ALL_CODES);
  const read = await roleWith(OFFICE_A, 'M15P_READ', ['aml.program.read']);
  const none = await roleWith(OFFICE_A, 'M15P_NONE', ['document.read']);
  const allB = await roleWith(OFFICE_B, 'M15P_ALL', ALL_CODES);
  a = await userIn(app, OFFICE_A, all, 'm15p-a');
  a2 = await userIn(app, OFFICE_A, all, 'm15p-a2');
  aReader = await userIn(app, OFFICE_A, read, 'm15p-a-read');
  aNobody = await userIn(app, OFFICE_A, none, 'm15p-a-none');
  b = await userIn(app, OFFICE_B, allB, 'm15p-b');
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 9 — the figures the instructions state are shown to the office and edited by nobody', () => {
  it('a reader of the programme is sent the five figures, each with its article and its text; no code is refused; and no write exists beside the read', async () => {
    await get('/aml-program/instruction-figures', aNobody).expect(403);
    const res = await get('/aml-program/instruction-figures', aReader);
    expect(res.status).toBe(200);
    const rows = res.body as {
      code: string;
      nameAr: string;
      kind: string;
      value: string | null;
      article: string | null;
      note: string | null;
    }[];
    const byCode = new Map(rows.map((r) => [r.code, r]));
    // By NAME, with the value each article states — a count would pass on five wrong rows.
    expect([...byCode.keys()].sort()).toEqual([
      'AML_CDD_TRIGGER_CASES_COUNT',
      'AML_RISK_RATING_REVIEW_MAX_YEARS',
      'AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD',
      'AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD',
      'AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD',
    ]);
    expect(Number(byCode.get('AML_CDD_TRIGGER_CASES_COUNT')!.value)).toBe(4);
    expect(
      Number(
        byCode.get('AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD')!.value,
      ),
    ).toBe(1000);
    expect(
      Number(
        byCode.get('AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD')!.value,
      ),
    ).toBe(2000);
    expect(
      Number(byCode.get('AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD')!.value),
    ).toBe(3000);
    expect(Number(byCode.get('AML_RISK_RATING_REVIEW_MAX_YEARS')!.value)).toBe(
      2,
    );
    // The four cases of art. 4 travel as the article's own words, and an office reads them:
    // no Latin letter in any name or text.
    const triggers = byCode.get('AML_CDD_TRIGGER_CASES_COUNT')!;
    expect(triggers.article).toBe('المادة ٤');
    for (const part of ['(أ)', '(ب)', '(ج)', '(د)']) {
      expect(triggers.note).toContain(part);
    }
    for (const row of rows) {
      expect(row.nameAr, row.code).not.toMatch(/[A-Za-z]/);
      expect(row.note ?? '', row.code).not.toMatch(/[A-Za-z]/);
      expect(row.article, row.code).not.toBeNull();
    }
    // Shown, never edited: the manager's code opens no write on this path.
    for (const method of ['post', 'patch', 'put', 'delete'] as const) {
      const refused = await http()
        [method]('/aml-program/instruction-figures')
        .set(bearer(a.accessToken))
        .send({ value: '5' });
      expect(refused.status, method).toBe(404);
    }
  });
});

describe('item 12 — the notification officer and his deputy (art. 15 as amended)', () => {
  it('who may read and who may not: no code is refused, the read code reads and may not manage', async () => {
    await get('/aml-program/officers', aNobody).expect(403);
    await get('/aml-program/assignable-users', aReader).expect(403);
    const res = await multipart('post', '/aml-program/officers', aReader, {
      role: 'OFFICER',
      userId: a.userId,
      startedOn: iso(-30),
    });
    expect(res.status).toBe(403);
    const view = await officers(aReader);
    expect(view.mayManage).toBe(false);
  });

  it('⛔ an office with nobody named is DECLARED, never refused: both roles are named as missing', async () => {
    const view = await officers(a);
    expect(view.mayManage).toBe(true);
    expect(view.inPost).toEqual({ officer: null, deputy: null });
    expect(view.missing).toEqual(['NO_OFFICER', 'NO_DEPUTY']);
    expect(view.history).toEqual([]);
  });

  it('who may be named is the active users of THIS office — never another office’s', async () => {
    const users = (await get('/aml-program/assignable-users', a).expect(200))
      .body as { id: string; fullName: string }[];
    const ids = users.map((u) => u.id);
    expect(ids).toEqual(expect.arrayContaining([a.userId, a2.userId]));
    expect(ids).not.toContain(b.userId);
  });

  it('a person of another office cannot be named', async () => {
    const res = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: b.userId,
      startedOn: iso(-30),
    });
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('AML_OFFICER_USER_UNKNOWN');
  });

  it('a start date that has not come is refused; TODAY is accepted — and with no paper the missing facts are named', async () => {
    const future = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: a.userId,
      startedOn: iso(1),
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('AML_PROGRAM_DATE_IN_FUTURE');
    expect(
      await rawPrisma.amlOfficerDesignation.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(0);

    // The officer who will be replaced further down starts sixty days ago.
    const res = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: a.userId,
      startedOn: iso(-60),
    }).expect(201);
    const view = res.body as Officers;
    expect(view.inPost.officer?.user.id).toBe(a.userId);
    expect(view.inPost.officer?.startedOn).toBe(iso(-60));
    expect(view.inPost.officer?.missing).toEqual([
      'NON_OBJECTION',
      'UNIT_NOTICE',
      'CENTRAL_BANK_NOTICE',
    ]);
    expect(view.missing).toEqual(['NO_DEPUTY']);

    const today = await multipart('post', '/aml-program/officers', a, {
      role: 'DEPUTY',
      userId: a2.userId,
      startedOn: iso(0),
    });
    expect(today.status).toBe(201);
    expect((today.body as Officers).missing).toEqual([]);
  });

  it('the same person again for the same role, and the officer as his own deputy, are each refused by name', async () => {
    const again = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: a.userId,
      startedOn: iso(-1),
    });
    expect(again.status).toBe(422);
    expect(codeOf(again)).toBe('AML_OFFICER_ALREADY_IN_POST');

    const both = await multipart('post', '/aml-program/officers', a, {
      role: 'DEPUTY',
      userId: a.userId,
      startedOn: iso(0),
    });
    expect(both.status).toBe(422);
    expect(codeOf(both)).toBe('AML_OFFICER_AND_DEPUTY_SAME_PERSON');
    expect((await officers(a)).inPost.deputy?.user.id).toBe(a2.userId);
  });

  it('the later facts are recorded on the appointment, with the non-objection paper — served byte for byte, and its opening audited', async () => {
    const before = (await officers(a)).inPost.officer!;
    const bytes = pdf('non-objection');
    const res = await multipart(
      'patch',
      `/aml-program/officers/${before.id}`,
      a,
      {
        expectedUpdatedAt: before.updatedAt,
        cbjNonObjectionOn: iso(-50),
        unitNotifiedOn: iso(-49),
      },
      bytes,
    ).expect(200);
    const after = (res.body as Officers).inPost.officer!;
    expect(after.cbjNonObjectionOn).toBe(iso(-50));
    expect(after.unitNotifiedOn).toBe(iso(-49));
    expect(after.cbjNotifiedOn).toBeNull();
    expect(after.missing).toEqual(['CENTRAL_BANK_NOTICE']);
    expect(after.nonObjectionPaper).not.toBeNull();

    // The reader of the programme may open the paper; somebody with no code may not.
    await get(`/aml-program/officers/${before.id}/paper`, aNobody).expect(403);
    const file = await download(
      `/aml-program/officers/${before.id}/paper`,
      aReader,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
    expect(file.headers['x-content-sha256']).toBe(sha256(bytes));
    const reads = await rawPrisma.auditLogEntry.count({
      where: {
        organizationId: OFFICE_A,
        action: 'READ',
        entityType: 'AmlOfficerDesignation',
        entityId: before.id,
        userId: aReader.userId,
      },
    });
    expect(reads).toBe(1);

    // The generic document register neither serves nor lists it, even to `document.read`.
    const documentId = after.nonObjectionPaper!.documentId;
    await get(`/documents/${documentId}`, a).expect(404);
    await get(`/documents/${documentId}/content`, a).expect(404);
    const listed = (await get('/documents', a).expect(200)).body as unknown;
    expect(JSON.stringify(listed)).not.toContain(documentId);
  });

  it('the paper is read by its content and capped by the store: 2 MiB is stored, one byte more is not, and a text file is not a paper', async () => {
    const row = (await officers(a)).inPost.deputy!;
    const tooLarge = await multipart(
      'patch',
      `/aml-program/officers/${row.id}`,
      a,
      { expectedUpdatedAt: row.updatedAt },
      pdf('too large', TWO_MIB + 1),
    );
    expect(tooLarge.status).toBe(422);
    expect(codeOf(tooLarge)).toBe('AML_PROGRAM_FILE_TOO_LARGE');

    const notPaper = await multipart(
      'patch',
      `/aml-program/officers/${row.id}`,
      a,
      { expectedUpdatedAt: row.updatedAt },
      Buffer.from('this is a text file named paper.pdf'),
    );
    expect(notPaper.status).toBe(422);
    expect(codeOf(notPaper)).toBe('AML_PROGRAM_FILE_NOT_PDF_OR_IMAGE');
    // Neither refusal wrote anything: the row is as it was opened.
    expect((await officers(a)).inPost.deputy!.updatedAt).toBe(row.updatedAt);

    const exact = await multipart(
      'patch',
      `/aml-program/officers/${row.id}`,
      a,
      { expectedUpdatedAt: row.updatedAt },
      pdf('exactly two mebibytes', TWO_MIB),
    );
    expect(exact.status).toBe(200);
    expect((exact.body as Officers).inPost.deputy!.nonObjectionPaper).not.toBe(
      null,
    );
  });

  it('🔴 two people, one appointment: a save made on a stale copy is refused, and of two saves made at once exactly one lands', async () => {
    const opened = (await officers(a)).inPost.officer!;
    await patchJson(`/aml-program/officers/${opened.id}`, a, {
      expectedUpdatedAt: opened.updatedAt,
      cbjNotifiedOn: iso(-48),
    }).expect(200);
    const stale = await patchJson(`/aml-program/officers/${opened.id}`, a2, {
      expectedUpdatedAt: opened.updatedAt,
      cbjNotifiedOn: iso(-40),
    });
    expect(stale.status).toBe(409);
    expect(codeOf(stale)).toBe('AML_OFFICER_CHANGED_SINCE_OPENED');
    const now = (await officers(a)).inPost.officer!;
    expect(now.cbjNotifiedOn).toBe(iso(-48));

    const [first, second] = await Promise.all([
      patchJson(`/aml-program/officers/${opened.id}`, a, {
        expectedUpdatedAt: now.updatedAt,
        unitNotifiedOn: iso(-47),
      }),
      patchJson(`/aml-program/officers/${opened.id}`, a2, {
        expectedUpdatedAt: now.updatedAt,
        unitNotifiedOn: iso(-46),
      }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const refused = first.status === 409 ? first : second;
    expect(codeOf(refused)).toBe('AML_OFFICER_CHANGED_SINCE_OPENED');
  });

  it('the end facts belong to an appointment that ended: on a person still in post they are refused', async () => {
    const row = (await officers(a)).inPost.officer!;
    const res = await patchJson(`/aml-program/officers/${row.id}`, a, {
      expectedUpdatedAt: row.updatedAt,
      endNonObjectionOn: iso(-1),
    });
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('AML_OFFICER_END_FACTS_NEED_END');
  });

  it('naming a new officer ends the one in post on the new start date, in one act — and the old one stays in the history with what is still owed about his end', async () => {
    const old = (await officers(a)).inPost.officer!;
    // The deputy steps aside first, so the person is free to be named officer.
    const deputy = (await officers(a)).inPost.deputy!;
    await patchJson(`/aml-program/officers/${deputy.id}`, a, {
      expectedUpdatedAt: deputy.updatedAt,
      endedOn: iso(0),
    }).expect(200);

    const early = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: a2.userId,
      startedOn: iso(-61),
    });
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('AML_OFFICER_START_BEFORE_CURRENT');

    const res = await multipart('post', '/aml-program/officers', a, {
      role: 'OFFICER',
      userId: a2.userId,
      startedOn: iso(-5),
    }).expect(201);
    const view = res.body as Officers;
    expect(view.inPost.officer?.user.id).toBe(a2.userId);
    const ended = view.history.find((h) => h.id === old.id);
    expect(ended?.endedOn).toBe(iso(-5));
    expect(ended?.endMissing).toEqual([
      'END_NON_OBJECTION',
      'END_UNIT_NOTICE',
      'END_CENTRAL_BANK_NOTICE',
    ]);
    expect(view.missing).toEqual(['NO_DEPUTY']);
    expect(
      await rawPrisma.amlOfficerDesignation.count({
        where: { organizationId: OFFICE_A, role: 'OFFICER', endedOn: null },
      }),
    ).toBe(1);

    // And now the end facts ARE accepted on him — the other side of the boundary above.
    const facts = await patchJson(`/aml-program/officers/${old.id}`, a, {
      expectedUpdatedAt: ended!.updatedAt,
      endNonObjectionOn: iso(-6),
    }).expect(200);
    expect(
      (facts.body as Officers).history.find((h) => h.id === old.id)?.endMissing,
    ).toEqual(['END_UNIT_NOTICE', 'END_CENTRAL_BANK_NOTICE']);
  });

  it('an appointment is ended once, and never before it started', async () => {
    const ended = (await officers(a)).history.find((h) => h.role === 'DEPUTY')!;
    const again = await patchJson(`/aml-program/officers/${ended.id}`, a, {
      expectedUpdatedAt: ended.updatedAt,
      endedOn: iso(0),
    });
    expect(again.status).toBe(422);
    expect(codeOf(again)).toBe('AML_OFFICER_ALREADY_ENDED');

    const officer = (await officers(a)).inPost.officer!;
    const before = await patchJson(`/aml-program/officers/${officer.id}`, a, {
      expectedUpdatedAt: officer.updatedAt,
      endedOn: iso(-6),
    });
    expect(before.status).toBe(422);
    expect(codeOf(before)).toBe('AML_OFFICER_END_BEFORE_START');
  });

  it('🔴 two people naming a deputy at the same moment: one person is in post afterwards, never two', async () => {
    const results = await Promise.all([
      multipart('post', '/aml-program/officers', a, {
        role: 'DEPUTY',
        userId: a.userId,
        startedOn: iso(0),
      }),
      multipart('post', '/aml-program/officers', a2, {
        role: 'DEPUTY',
        userId: aReader.userId,
        startedOn: iso(0),
      }),
    ]);
    for (const res of results) {
      expect([201, 409]).toContain(res.status);
      if (res.status === 409)
        expect(codeOf(res)).toBe('AML_OFFICER_CHANGED_SINCE_OPENED');
    }
    expect(results.some((res) => res.status === 201)).toBe(true);
    expect(
      await rawPrisma.amlOfficerDesignation.count({
        where: { organizationId: OFFICE_A, role: 'DEPUTY', endedOn: null },
      }),
    ).toBe(1);
  });

  it('office B reads none of this, and cannot reach office A’s appointment or its paper', async () => {
    const view = await officers(b);
    expect(view.inPost).toEqual({ officer: null, deputy: null });
    expect(view.history).toEqual([]);
    const row = (await officers(a)).history.find(
      (h) => h.nonObjectionPaper !== null,
    )!;
    await get(`/aml-program/officers/${row.id}/paper`, b).expect(404);
    const patch = await patchJson(`/aml-program/officers/${row.id}`, b, {
      expectedUpdatedAt: row.updatedAt,
      cbjNotifiedOn: iso(-1),
    });
    expect(patch.status).toBe(404);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 15 — the yearly risk assessment (art. 13/د)', () => {
  const fields = (extra: Record<string, string> = {}) => ({
    periodFrom: iso(-700),
    periodTo: iso(-336),
    approvedByName: `${FIXTURE} المدير المفوَّض`,
    approvedOn: iso(-300),
    ...extra,
  });

  it('none ever recorded: the list says so and invents no date', async () => {
    const view = await assessments(aReader);
    expect(view.items).toEqual([]);
    expect(view.next).toEqual({
      state: 'NEVER_RECORDED',
      dueOn: null,
      alert: false,
      overdue: false,
    });
    expect(view.alertDays).toBe(30);
    expect(view.mayManage).toBe(false);
  });

  it('who may record: the read code may not, and no code reads nothing', async () => {
    await get('/aml-program/assessments', aNobody).expect(403);
    const res = await multipart(
      'post',
      '/aml-program/assessments',
      aReader,
      fields(),
      pdf('assessment'),
    );
    expect(res.status).toBe(403);
  });

  it('an assessment is recorded WITH its file: without one it is refused and nothing is written', async () => {
    const res = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields(),
    );
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('AML_ASSESSMENT_FILE_REQUIRED');
    expect(
      await rawPrisma.amlRiskAssessment.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(0);
  });

  it('a period that ends before it starts, an approval that has not happened, and a submission before the approval are each refused by name', async () => {
    const period = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields({ periodFrom: iso(-300), periodTo: iso(-301) }),
      pdf('x'),
    );
    expect(period.status).toBe(422);
    expect(codeOf(period)).toBe('AML_ASSESSMENT_PERIOD_OUT_OF_ORDER');

    const future = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields({ approvedOn: iso(1) }),
      pdf('x'),
    );
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('AML_PROGRAM_DATE_IN_FUTURE');

    const early = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields({ submittedOn: iso(-301) }),
      pdf('x'),
    );
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('AML_ASSESSMENT_SUBMITTED_BEFORE_APPROVAL');
  });

  it('the next one is due a year after the last period ended — outside the alert window it does not alert, and «not submitted yet» is shown as that', async () => {
    // The period ended 334 days ago, so the next is due in 31 days: one day outside the window.
    const bytes = pdf('assessment one');
    const res = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields({ periodTo: iso(-334) }),
      bytes,
    ).expect(201);
    const view = res.body as Assessments;
    expect(view.items).toHaveLength(1);
    expect(view.items[0].submittedOn).toBeNull();
    expect(view.next).toEqual({
      state: 'DUE',
      dueOn: iso(31),
      alert: false,
      overdue: false,
    });

    const file = await download(
      `/aml-program/assessments/${view.items[0].id}/paper`,
      aReader,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
    await get(`/documents/${view.items[0].paper.documentId}`, a).expect(404);
  });

  it('inside the alert window it alerts: a later assessment whose period ended 335 days ago moves the due day to 30 days from now', async () => {
    const res = await multipart(
      'post',
      '/aml-program/assessments',
      a,
      fields({ periodFrom: iso(-699), periodTo: iso(-335) }),
      pdf('assessment two'),
    ).expect(201);
    // Still the one that ended 334 days ago: the due day follows the LATEST period end.
    expect((res.body as Assessments).next.dueOn).toBe(iso(31));

    await rawPrisma.amlRiskAssessment.updateMany({
      where: { organizationId: OFFICE_A, periodTo: new Date(iso(-334)) },
      data: { periodTo: new Date(iso(-336)) },
    });
    const view = await assessments(a);
    expect(view.next).toEqual({
      state: 'DUE',
      dueOn: iso(30),
      alert: true,
      overdue: false,
    });
  });

  it('the submission date is recorded later, ONCE — and of two people recording it at once exactly one lands', async () => {
    const view = await assessments(a);
    const [one, two] = view.items;
    await patchJson(`/aml-program/assessments/${one.id}`, aReader, {
      submittedOn: iso(-10),
    }).expect(403);

    const before = await patchJson(`/aml-program/assessments/${one.id}`, a, {
      submittedOn: iso(-301),
    });
    expect(before.status).toBe(422);
    expect(codeOf(before)).toBe('AML_ASSESSMENT_SUBMITTED_BEFORE_APPROVAL');

    const done = await patchJson(`/aml-program/assessments/${one.id}`, a, {
      submittedOn: iso(-10),
    }).expect(200);
    expect(
      (done.body as Assessments).items.find((i) => i.id === one.id)
        ?.submittedOn,
    ).toBe(iso(-10));
    const again = await patchJson(`/aml-program/assessments/${one.id}`, a, {
      submittedOn: iso(-9),
    });
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('AML_ASSESSMENT_ALREADY_SUBMITTED');

    const [first, second] = await Promise.all([
      patchJson(`/aml-program/assessments/${two.id}`, a, {
        submittedOn: iso(-8),
      }),
      patchJson(`/aml-program/assessments/${two.id}`, a2, {
        submittedOn: iso(-7),
      }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
  });

  it('office B has no assessment and cannot open office A’s', async () => {
    expect((await assessments(b)).next.state).toBe('NEVER_RECORDED');
    const mine = (await assessments(a)).items[0];
    await get(`/aml-program/assessments/${mine.id}/paper`, b).expect(404);
    const patch = await patchJson(`/aml-program/assessments/${mine.id}`, b, {
      submittedOn: iso(-1),
    });
    expect(patch.status).toBe(404);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 13 — a suspicion report, from the employee to the notification officer', () => {
  it('ANY employee reports, with no permission code — and is told only that it was received', async () => {
    const res = await postJson('/suspicion-reports', aNobody, {
      description: `${FIXTURE} أوّل بلاغ من موظّف بلا صلاحية`,
    }).expect(201);
    expect(res.body).toEqual({ received: true });
  });

  it('the description is written: nine characters are refused, ten are accepted', async () => {
    const before = await rawPrisma.suspicionReport.count({
      where: { organizationId: OFFICE_A },
    });
    const short = await postJson('/suspicion-reports', aNobody, {
      description: '  123456789  ',
    });
    expect(short.status).toBe(422);
    expect(codeOf(short)).toBe('SUSPICION_REPORT_NEEDS_DESCRIPTION');
    expect(
      await rawPrisma.suspicionReport.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(before);
    await postJson('/suspicion-reports', aNobody, {
      description: '1234567890',
    }).expect(201);
  });

  it('a customer is named only by somebody who may see him: his owner is accepted, another employee is told «not found» — the same as for a customer of another office', async () => {
    const mine = await rawPrisma.customer.create({
      data: {
        organizationId: OFFICE_A,
        customerType: 'CORPORATE',
        legalName: `${FIXTURE} customer A`,
        ownerUserId: aNobody.userId,
      },
      select: { id: true },
    });
    const theirs = await rawPrisma.customer.create({
      data: {
        organizationId: OFFICE_B,
        customerType: 'CORPORATE',
        legalName: `${FIXTURE} customer B`,
        ownerUserId: b.userId,
      },
      select: { id: true },
    });
    const description = `${FIXTURE} بلاغ عن عميل محدَّد`;
    for (const [as, customerId] of [
      [aReader, mine.id],
      [aNobody, theirs.id],
    ] as const) {
      const res = await postJson('/suspicion-reports', as, {
        customerId,
        description,
      });
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('SUSPICION_REPORT_CUSTOMER_UNKNOWN');
    }
    await postJson('/suspicion-reports', aNobody, {
      customerId: mine.id,
      description,
    }).expect(201);
    const row = await rawPrisma.suspicionReport.findFirstOrThrow({
      where: { organizationId: OFFICE_A, description },
    });
    expect(row.customerId).toBe(mine.id);
    expect(row.reportedByUserId).toBe(aNobody.userId);
  });

  it('⛔ the reporter cannot read the register, nor his own report back', async () => {
    const id = await fileReport(aNobody, `${FIXTURE} بلاغ لا يقرؤه صاحبه`);
    await get('/suspicion-reports', aNobody).expect(403);
    await get(`/suspicion-reports/${id}`, aNobody).expect(403);
    await get(`/suspicion-reports/${id}/unit-form`, aNobody).expect(403);
    const decide = await postJson(
      `/suspicion-reports/${id}/decision`,
      aNobody,
      {
        decision: 'NOTIFY_UNIT',
      },
    );
    expect(decide.status).toBe(403);
    // Nor does the programme's read code open it.
    await get('/suspicion-reports', aReader).expect(403);
  });

  it('the register is paged on the server from page ZERO, newest first', async () => {
    const first = (
      await get('/suspicion-reports?pageSize=2&page=0', a).expect(200)
    ).body as ReportPage;
    expect(first.page).toBe(0);
    expect(first.pageSize).toBe(2);
    expect(first.items).toHaveLength(2);
    expect(first.total).toBeGreaterThanOrEqual(4);
    expect(first.total).toBe(first.counts.awaiting + first.counts.decided);
    const second = (
      await get('/suspicion-reports?pageSize=2&page=1', a).expect(200)
    ).body as ReportPage;
    expect(second.page).toBe(1);
    expect(second.items.length).toBeGreaterThan(0);
    const order = [...first.items, ...second.items].map((i) => i.reportedAt);
    expect(order).toEqual([...order].sort().reverse());
    const ids = new Set([...first.items, ...second.items].map((i) => i.id));
    expect(ids.size).toBe(first.items.length + second.items.length);
    // The list carries no description: the content is read on the report itself.
    expect(JSON.stringify(first.items)).not.toContain('description');
  });

  it('opening a report is written to the register’s OWN trail — and to the ordinary audit log never', async () => {
    const id = await fileReport(
      aNobody,
      `${FIXTURE} بلاغ يُفتَح ويُسجَّل فتحُه`,
    );
    const detail = (await get(`/suspicion-reports/${id}`, a).expect(200))
      .body as ReportDetail;
    expect(detail.state).toBe('AWAITING_DECISION');
    expect(detail.description).toBe(`${FIXTURE} بلاغ يُفتَح ويُسجَّل فتحُه`);
    const events = await rawPrisma.suspicionReportEvent.findMany({
      where: { reportId: id },
      orderBy: { at: 'asc' },
      select: { kind: true, byUserId: true },
    });
    expect(events).toEqual([
      { kind: 'REPORTED', byUserId: aNobody.userId },
      { kind: 'OPENED', byUserId: a.userId },
    ]);
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: OFFICE_A, entityId: id },
      }),
    ).toBe(0);
  });

  it('art. 15/ب/1 — a decision to FILE is justified in writing: none and nine characters are refused, ten are accepted; then it is decided once', async () => {
    const id = await fileReport(aNobody, `${FIXTURE} بلاغ يُحفَظ بسبب`);
    for (const reason of [undefined, '123456789']) {
      const res = await postJson(`/suspicion-reports/${id}/decision`, a, {
        decision: 'FILED',
        ...(reason === undefined ? {} : { reason }),
      });
      expect(res.status).toBe(422);
      expect(codeOf(res)).toBe('SUSPICION_FILED_NEEDS_REASON');
    }
    const filed = await postJson(`/suspicion-reports/${id}/decision`, a, {
      decision: 'FILED',
      reason: '1234567890',
    }).expect(201);
    expect((filed.body as ReportDetail).state).toBe('FILED');
    expect((filed.body as ReportDetail).decisionReason).toBe('1234567890');

    const again = await postJson(`/suspicion-reports/${id}/decision`, a2, {
      decision: 'NOTIFY_UNIT',
    });
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('SUSPICION_REPORT_ALREADY_DECIDED');

    // A filed report is not one the Unit was notified of.
    const notice = await multipart(
      'post',
      `/suspicion-reports/${id}/unit-notice`,
      a,
      {
        notifiedAt: new Date(Date.now() - 60_000).toISOString(),
        notifiedBy: 'x',
      },
    );
    expect(notice.status).toBe(422);
    expect(codeOf(notice)).toBe('SUSPICION_REPORT_NOT_DECIDED_TO_NOTIFY');
  });

  it('🔴 two officers deciding one report at once: exactly one decision is written', async () => {
    const id = await fileReport(aNobody, `${FIXTURE} بلاغ يقرّره اثنان معاً`);
    const [first, second] = await Promise.all([
      postJson(`/suspicion-reports/${id}/decision`, a, {
        decision: 'NOTIFY_UNIT',
      }),
      postJson(`/suspicion-reports/${id}/decision`, a2, {
        decision: 'FILED',
        reason: 'سبب مكتوب للحفظ هنا',
      }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(
      await rawPrisma.suspicionReportEvent.count({
        where: { reportId: id, kind: 'DECIDED' },
      }),
    ).toBe(1);
  });

  it('the notice to the Unit: when, how, and the filled copy of the Unit’s own form — recorded once, the form served to the officer alone', async () => {
    const id = await fileReport(aNobody, `${FIXTURE} بلاغ يُخطَر به`);
    const path = `/suspicion-reports/${id}/unit-notice`;
    const at = new Date(Date.now() - 60_000).toISOString();

    const undecided = await multipart('post', path, a, {
      notifiedAt: at,
      notifiedBy: 'البريد المعتمد',
    });
    expect(undecided.status).toBe(422);
    expect(codeOf(undecided)).toBe('SUSPICION_REPORT_NOT_DECIDED_TO_NOTIFY');

    await postJson(`/suspicion-reports/${id}/decision`, a, {
      decision: 'NOTIFY_UNIT',
    }).expect(201);

    const noHow = await multipart('post', path, a, {
      notifiedAt: at,
      notifiedBy: '   ',
    });
    expect(noHow.status).toBe(422);
    expect(codeOf(noHow)).toBe('SUSPICION_UNIT_NOTICE_NEEDS_HOW');

    const future = await multipart('post', path, a, {
      notifiedAt: new Date(Date.now() + 3_600_000).toISOString(),
      notifiedBy: 'البريد المعتمد',
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('SUSPICION_UNIT_NOTICE_IN_FUTURE');

    const bytes = pdf('unit form');
    const done = await multipart(
      'post',
      path,
      a,
      { notifiedAt: at, notifiedBy: 'البريد المعتمد — مدير الإخطار' },
      bytes,
    ).expect(201);
    const detail = done.body as ReportDetail;
    expect(detail.state).toBe('UNIT_NOTIFIED');
    expect(detail.unitNotifiedAt).toBe(at);
    expect(detail.unitNotifiedBy).toBe('البريد المعتمد — مدير الإخطار');
    expect(detail.unitForm).not.toBeNull();

    const again = await multipart('post', path, a2, {
      notifiedAt: at,
      notifiedBy: 'مرة ثانية',
    });
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('SUSPICION_UNIT_NOTICE_ALREADY_RECORDED');

    const file = await download(
      `/suspicion-reports/${id}/unit-form`,
      a2,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
    const kinds = (
      await rawPrisma.suspicionReportEvent.findMany({
        where: { reportId: id },
        orderBy: { at: 'asc' },
        select: { kind: true },
      })
    ).map((e) => e.kind);
    expect(kinds).toEqual([
      'REPORTED',
      'DECIDED',
      'UNIT_NOTIFIED',
      'FORM_OPENED',
    ]);

    // Stored HIGHLY_CONFIDENTIAL, under the category the generic register does not serve.
    const row = await rawPrisma.suspicionReport.findUniqueOrThrow({
      where: { id },
      select: { unitFormDocumentId: true },
    });
    const document = await rawPrisma.document.findUniqueOrThrow({
      where: { id: row.unitFormDocumentId! },
      select: { category: true, classification: true },
    });
    expect(document).toEqual({
      category: 'SUSPICION_UNIT_FORM',
      classification: 'HIGHLY_CONFIDENTIAL',
    });
    await get(`/documents/${row.unitFormDocumentId!}`, a).expect(404);
  });

  it('the bell tells a holder of `suspicion.manage` how many reports await a decision — a number, and nobody else is told', async () => {
    const awaiting = await rawPrisma.suspicionReport.count({
      where: { organizationId: OFFICE_A, decision: null },
    });
    expect(awaiting).toBeGreaterThan(0);
    type Bell = { items: { kind: string; count: number; href: string }[] };
    const mine = (await get('/notifications', a).expect(200)).body as Bell;
    const item = mine.items.find((i) => i.kind === 'suspicion_report_new');
    expect(item).toEqual({
      kind: 'suspicion_report_new',
      count: awaiting,
      severity: 'action',
      href: '/suspicion-reports',
    });
    for (const as of [aNobody, aReader]) {
      const theirs = (await get('/notifications', as).expect(200)).body as Bell;
      expect(theirs.items.map((i) => i.kind)).not.toContain(
        'suspicion_report_new',
      );
    }
    // Office B's officer is told nothing of office A's reports.
    const other = (await get('/notifications', b).expect(200)).body as Bell;
    expect(other.items.map((i) => i.kind)).not.toContain(
      'suspicion_report_new',
    );
  });

  it('office B’s officer reads none of office A’s reports and cannot open, decide or notify one', async () => {
    const id = await fileReport(aNobody, `${FIXTURE} بلاغ لا يراه مكتب آخر`);
    const page = (await get('/suspicion-reports', b).expect(200))
      .body as ReportPage;
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    await get(`/suspicion-reports/${id}`, b).expect(404);
    const decide = await postJson(`/suspicion-reports/${id}/decision`, b, {
      decision: 'NOTIFY_UNIT',
    });
    expect(decide.status).toBe(404);
    expect(
      await rawPrisma.suspicionReportEvent.count({
        where: { reportId: id, byUserId: b.userId },
      }),
    ).toBe(0);
  });
});
