import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Prisma } from '@ibms/db';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { createProviderUser } from './utils/provider-user';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 12 — COMPLAINTS AND WHAT THE CENTRAL BANK IS GIVEN (CBJ Instructions 9/2026 art. 13,
 * 15/ل، م، س، ص, 17/أ, 18 and 21/أ/10), OVER HTTP AND AT THE DATABASE.
 *
 * Two offices of its own (A and B), so nothing here touches the seeded office. One `describe`
 * per numbered item of the module paper. Every refusal is asserted BY ITS CODE, and every
 * boundary has a fixture on each side.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M12-${RUN}`;
const OFFICE_A = `zz-m12-a-${RUN}`;
const OFFICE_B = `zz-m12-b-${RUN}`;
const DAY_MS = 86_400_000;

const ALL_CODES = [
  'complaint.log',
  'complaint.escalate',
  'complaint.close',
  'complaint.mechanism.manage',
  'service-request.manage',
  'training.read',
  'training.record',
  'regulator-submission.read',
  'regulator-submission.manage',
  'brokerage-statement.read',
  'brokerage-statement.manage',
  'insurer-violation.read',
  'insurer-violation.manage',
  'regulator-correspondence.record',
  'regulator-correspondence.read',
  'audit.daily-report.read',
  'portfolio-analysis.view',
  'financial-report.view',
] as const;

/** The eight tenant tables this module adds — the RLS loop reads this list. */
const MODULE_12_TABLES = [
  'ComplaintLevelMove',
  'ServiceRequestResponsibleChange',
  'OfficeRegulatorySetting',
  'TrainingCourse',
  'RegulatorSubmission',
  'InsurerConcentrationReason',
  'InsurerViolationReport',
  'RegulatorCorrespondence',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let a: Actor; // office A — every code of this module
let a2: Actor; // office A — every code, a second person
let aLog: Actor; // office A — `complaint.log` and `service-request.manage` only
let aNobody: Actor; // office A — none of this module's codes
let aRecorder: Actor; // office A — `regulator-correspondence.record` only
let b: Actor; // office B — every code
let customerA: string;
let customerB: string;

/** Today in the office's own day (Asia/Amman), as the api reads it. */
function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(),
  );
}
function iso(daysFromToday: number): string {
  const [y, m, d] = today().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + daysFromToday * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
function day(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`);
}
const THIS_YEAR = Number(today().slice(0, 4));
function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function pdf(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${FIXTURE} ${marker}\n%%EOF\n`, 'latin1');
}
function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function postJson(path: string, as: Actor, body: object) {
  return http().post(path).set(bearer(as.accessToken)).send(body);
}
function putJson(path: string, as: Actor, body: object) {
  return http().put(path).set(bearer(as.accessToken)).send(body);
}
function multipart(
  path: string,
  as: Actor,
  fields: Record<string, string>,
  file?: Buffer,
) {
  let req = http().post(path).set(bearer(as.accessToken));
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

async function customerIn(
  organizationId: string,
  ownerUserId: string,
  name: string,
): Promise<string> {
  const row = await rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'CORPORATE',
      legalName: name,
      ownerUserId,
    },
    select: { id: true },
  });
  return row.id;
}

async function durationsFor(organizationId: string, actorUserId: string) {
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId,
        ...row,
        createdByUserId: actorUserId,
        escalations: {
          create: escalations.map((stage) => ({ organizationId, ...stage })),
        },
      },
    });
  }
}

interface ComplaintBody {
  id: string;
  status: string;
  updatedAt: string;
  register: {
    serial: string | null;
    serialYear: number | null;
    serialNumber: number | null;
    channel: string | null;
    complainantIsCustomer: boolean;
    complainantName: string | null;
    complainantRelation: string | null;
    levelReached: string;
    levelsAbove: string[];
    levelMoves: {
      id: string;
      fromLevel: string;
      toLevel: string;
      movedOn: string;
      hasPaper: boolean;
      paperReference: string | null;
      recordedByName: string | null;
    }[];
  };
}
async function logComplaint(
  as: Actor,
  customerId: string,
  extra: object = {},
): Promise<ComplaintBody> {
  const res = await postJson('/complaints', as, {
    customerId,
    issue: `${FIXTURE} the certificate arrived three weeks late`,
    ...extra,
  });
  if (res.status !== 201) {
    throw new Error(
      `complaint not logged: ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  }
  return res.body as ComplaintBody;
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const all = await roleWith(OFFICE_A, 'M12_ALL', ALL_CODES);
  const log = await roleWith(OFFICE_A, 'M12_LOG', [
    'complaint.log',
    'service-request.manage',
  ]);
  const none = await roleWith(OFFICE_A, 'M12_NONE', ['document.read']);
  const recorder = await roleWith(OFFICE_A, 'M12_REC', [
    'regulator-correspondence.record',
  ]);
  const allB = await roleWith(OFFICE_B, 'M12_ALL', ALL_CODES);
  a = await userIn(app, OFFICE_A, all, 'm12-a');
  a2 = await userIn(app, OFFICE_A, all, 'm12-a2');
  aLog = await userIn(app, OFFICE_A, log, 'm12-a-log');
  aNobody = await userIn(app, OFFICE_A, none, 'm12-a-none');
  aRecorder = await userIn(app, OFFICE_A, recorder, 'm12-a-rec');
  b = await userIn(app, OFFICE_B, allB, 'm12-b');
  await durationsFor(OFFICE_A, a.userId);
  await durationsFor(OFFICE_B, b.userId);
  customerA = await customerIn(OFFICE_A, a.userId, `${FIXTURE} customer A`);
  customerB = await customerIn(OFFICE_B, b.userId, `${FIXTURE} customer B`);
  // Office A keeps complaints 60 months; office B has set no period at all.
  await rawPrisma.retentionScheduleItem.create({
    data: {
      organizationId: OFFICE_A,
      recordCategory: 'Complaint',
      retentionPeriodMonths: 60,
      legalBasis: `${FIXTURE} the office's own period`,
    },
  });
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 1 — COMPLAINTS
// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 1 — the register: a serial per office and year, the channel, the complainant, the level', () => {
  it('two offices each count from their own 1; the second complaint of an office is 2; the year is this year', async () => {
    const first = await logComplaint(a, customerA, { channel: 'PHONE' });
    const second = await logComplaint(a, customerA, { channel: 'EMAIL' });
    const other = await logComplaint(b, customerB);
    expect(first.register.serialYear).toBe(THIS_YEAR);
    expect(first.register.serialNumber).toBe(1);
    expect(first.register.serial).toBe(`${THIS_YEAR}/1`);
    expect(second.register.serialNumber).toBe(2);
    expect(other.register.serialNumber).toBe(1);
    expect(first.register.channel).toBe('PHONE');
    expect(other.register.channel).toBeNull();
    expect(first.register.levelReached).toBe('OFFICE');
    expect(first.register.levelsAbove).toEqual(['INSURER', 'CENTRAL_BANK']);
  });

  it('two complaints logged at the same moment take two different serials — the database holds the rule', async () => {
    const [one, two] = await Promise.all([
      logComplaint(a, customerA),
      logComplaint(a2, customerA),
    ]);
    expect(one.register.serialNumber).not.toBe(two.register.serialNumber);
    const dup = await asAppRole(OFFICE_A, [
      `INSERT INTO "Complaint" ("id","organizationId","customerId","issue","serialYear","serialNumber")
       VALUES (gen_random_uuid(), '${OFFICE_A}', '${customerA}', 'dup', ${THIS_YEAR}, ${one.register.serialNumber}) RETURNING "id"`,
    ]);
    // 23505 — the unique index on (office, year, number); Prisma words it without the name.
    expect(dup.error).toMatch(/23505/);
    const index = await rawPrisma.$queryRawUnsafe<{ indexdef: string }[]>(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'Complaint' AND indexdef LIKE '%UNIQUE%serialYear%'`,
    );
    expect(index).toHaveLength(1);
    expect(index[0].indexdef).toMatch(
      /organizationId.*serialYear.*serialNumber/,
    );
  });

  it('a complainant who is not the customer is recorded with who he is; a relation without a name is refused by name', async () => {
    const res = await logComplaint(a, customerA, {
      channel: 'IN_PERSON',
      complainantName: 'سليم الحوراني',
      complainantRelation: 'ابن المؤمَّن له',
    });
    expect(res.register.complainantIsCustomer).toBe(false);
    expect(res.register.complainantName).toBe('سليم الحوراني');
    expect(res.register.complainantRelation).toBe('ابن المؤمَّن له');

    const refused = await postJson('/complaints', a, {
      customerId: customerA,
      issue: `${FIXTURE} relation with no name`,
      complainantRelation: 'ابن المؤمَّن له',
    });
    expect(refused.status).toBe(422);
    expect(codeOf(refused)).toBe('COMPLAINT_COMPLAINANT_NAME_REQUIRED');
  });

  it('a channel outside the list is refused, and the register is read back from the list route', async () => {
    const bad = await postJson('/complaints', a, {
      customerId: customerA,
      issue: `${FIXTURE} bad channel`,
      channel: 'WHATSAPP',
    });
    expect(bad.status).toBe(400);
    const list = (await get('/complaints', a).expect(200)).body as
      ComplaintBody[] | { items: ComplaintBody[] };
    const rows = Array.isArray(list) ? list : list.items;
    expect(rows.length).toBeGreaterThanOrEqual(5);
    for (const row of rows) expect(row.register.serial).not.toBeNull();
  });
});

describe('item 2 — three levels (art. 15/س): the office, the insurer, the Central Bank', () => {
  let complaint: ComplaintBody;

  it('it goes up to the insurer with its day and its paper; the paper is served back byte for byte', async () => {
    complaint = await logComplaint(a, customerA);
    await multipart(`/complaints/${complaint.id}/level-moves`, aLog, {
      toLevel: 'INSURER',
      movedOn: today(),
    }).expect(403);

    const paper = pdf('level-move');
    const res = await multipart(
      `/complaints/${complaint.id}/level-moves`,
      a,
      { toLevel: 'INSURER', movedOn: today() },
      paper,
    );
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const body = res.body as ComplaintBody;
    expect(body.register.levelReached).toBe('INSURER');
    expect(body.register.levelsAbove).toEqual(['CENTRAL_BANK']);
    expect(body.register.levelMoves).toHaveLength(1);
    const move = body.register.levelMoves[0];
    expect(move.fromLevel).toBe('OFFICE');
    expect(move.toLevel).toBe('INSURER');
    expect(move.movedOn).toBe(today());
    expect(move.hasPaper).toBe(true);

    const served = await download(
      `/complaints/${complaint.id}/level-moves/${move.id}/paper`,
      a,
    );
    expect(served.status).toBe(200);
    expect(Buffer.compare(served.body as Buffer, paper)).toBe(0);
  });

  it('⛔ never down or sideways, never tomorrow, never before the complaint, and never with nothing to show for it', async () => {
    const same = await multipart(
      `/complaints/${complaint.id}/level-moves`,
      a,
      { toLevel: 'INSURER', movedOn: today() },
      pdf('same'),
    );
    expect(same.status).toBe(422);
    expect(codeOf(same)).toBe('COMPLAINT_LEVEL_NOT_HIGHER');

    const future = await multipart(
      `/complaints/${complaint.id}/level-moves`,
      a,
      { toLevel: 'CENTRAL_BANK', movedOn: iso(1) },
      pdf('future'),
    );
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('COMPLAINT_LEVEL_MOVE_IN_FUTURE');

    const before = await multipart(
      `/complaints/${complaint.id}/level-moves`,
      a,
      { toLevel: 'CENTRAL_BANK', movedOn: iso(-400) },
      pdf('before'),
    );
    expect(before.status).toBe(422);
    expect(codeOf(before)).toBe('COMPLAINT_LEVEL_MOVE_BEFORE_COMPLAINT');

    const bare = await multipart(`/complaints/${complaint.id}/level-moves`, a, {
      toLevel: 'CENTRAL_BANK',
      movedOn: today(),
    });
    expect(bare.status).toBe(422);
    expect(codeOf(bare)).toBe('COMPLAINT_LEVEL_MOVE_PAPER_REQUIRED');
  });

  it('a reference number stands where there is no file, and the Central Bank is the last level', async () => {
    const res = await multipart(`/complaints/${complaint.id}/level-moves`, a2, {
      toLevel: 'CENTRAL_BANK',
      movedOn: today(),
      paperReference: 'ب م/12/445',
    });
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const body = res.body as ComplaintBody;
    expect(body.register.levelReached).toBe('CENTRAL_BANK');
    expect(body.register.levelsAbove).toEqual([]);
    expect(body.register.levelMoves).toHaveLength(2);
    expect(body.register.levelMoves[1].hasPaper).toBe(false);
    expect(body.register.levelMoves[1].paperReference).toBe('ب م/12/445');
  });

  it('⛔ a level move is never rewritten or deleted — the database refuses both; and office B reads none of it', async () => {
    const update = await asAppRole(OFFICE_A, [
      `UPDATE "ComplaintLevelMove" SET "note" = 'rewritten' WHERE "complaintId" = '${complaint.id}' RETURNING "id"`,
    ]);
    expect(update.error).not.toBeNull();
    const del = await asAppRole(OFFICE_A, [
      `DELETE FROM "ComplaintLevelMove" WHERE "complaintId" = '${complaint.id}' RETURNING "id"`,
    ]);
    expect(del.error).not.toBeNull();
    await get(`/complaints/${complaint.id}`, b).expect(404);
  });
});

describe('item 3 — the mechanism shown to the customer, in the office’s own name', () => {
  it('an empty contact is DECLARED, on the screen’s answer and on the printed page alike', async () => {
    const view = (await get('/complaint-mechanism', aLog).expect(200)).body as {
      officeName: string;
      contactMissing: boolean;
      mechanism: { steps: unknown[]; contactMissingNotice: string | null };
    };
    expect(view.contactMissing).toBe(true);
    expect(view.officeName.length).toBeGreaterThan(0);
    expect(JSON.stringify(view.mechanism)).toContain(view.officeName);
    const page = await download('/complaint-mechanism/page', aLog);
    expect(page.status).toBe(200);
    expect((page.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );
  });

  it('only a holder of the mechanism code writes the contact; once written the declaration is gone', async () => {
    await putJson('/complaint-mechanism/contact', aLog, {
      name: 'x',
    }).expect(403);
    const badEmail = await putJson('/complaint-mechanism/contact', a, {
      email: 'not-an-email',
    });
    expect(badEmail.status).toBe(400);
    await putJson('/complaint-mechanism/contact', a, {
      name: 'قسم الشكاوى',
      phone: '+962790000000',
      email: 'complaints@example.invalid',
      address: 'عمّان',
    }).expect(200);
    const view = (await get('/complaint-mechanism', aLog).expect(200)).body as {
      contactMissing: boolean;
      contact: { name: string | null; phone: string | null };
    };
    expect(view.contactMissing).toBe(false);
    expect(view.contact.name).toBe('قسم الشكاوى');
    // Office B's contact is its own, and is still empty.
    const other = (await get('/complaint-mechanism', b).expect(200)).body as {
      contactMissing: boolean;
    };
    expect(other.contactMissing).toBe(true);
  });

  it('decision 236 — the Central Bank’s contact is the provider’s alone, asks its source and date, prints everywhere once written, and nothing while empty', async () => {
    const CONTACT = `نص تجريبي ${RUN}`;
    const path = '/central-bank-complaints-contact';
    const provider = await createProviderUser(app, 'm12-cb-contact');
    const as = (token: string) => ({ Authorization: `Bearer ${token}` });
    const record = (body: object) =>
      http().post(path).set(as(provider.accessToken)).send(body);
    const bankLines = async (actor: Actor) =>
      (
        (await get('/complaint-mechanism', actor).expect(200)).body as {
          mechanism: { levels: { level: string; lines: string[] }[] };
        }
      ).mechanism.levels.find((l) => l.level === 'CENTRAL_BANK')!.lines;

    // An office holds no such code, so it neither reads the box nor writes it.
    await get(path, a).expect(403);
    await postJson(path, a, {
      text: CONTACT,
      source: 'x',
      sourceDate: iso(0),
    }).expect(403);

    // Its source and its date are asked for, and the date is a day that has come.
    expect((await record({ text: CONTACT, sourceDate: iso(0) })).status).toBe(
      400,
    );
    expect((await record({ text: CONTACT, source: 'x' })).status).toBe(400);
    const future = await record({
      text: CONTACT,
      source: 'x',
      sourceDate: iso(1),
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('REGULATORY_DATE_IN_FUTURE');
    expect(await bankLines(a)).toHaveLength(1);

    try {
      const saved = (
        await record({
          text: CONTACT,
          source: 'مصدر تجريبي',
          sourceDate: iso(0),
        }).expect(201)
      ).body as { current: { id: string; sourceDate: string } };
      expect(saved.current.sourceDate).toBe(iso(0));
      // One text, every office.
      expect((await bankLines(a))[1]).toBe(CONTACT);
      expect((await bankLines(b))[1]).toBe(CONTACT);

      // The history is kept: the database refuses to change or remove a row.
      await expect(
        rawPrisma.centralBankComplaintsContact.update({
          where: { id: saved.current.id },
          data: { text: 'غيره' },
        }),
      ).rejects.toThrow();
      await expect(
        rawPrisma.centralBankComplaintsContact.delete({
          where: { id: saved.current.id },
        }),
      ).rejects.toThrow();
    } finally {
      // Taking it back is a new row with no text, and then nothing is printed again.
      await record({
        text: '',
        source: 'انتهى الاختبار',
        sourceDate: iso(0),
      }).expect(201);
    }
    expect(await bankLines(a)).toHaveLength(1);
    const after = (
      await http().get(path).set(as(provider.accessToken)).expect(200)
    ).body as { current: { text: string | null }; history: { text: string }[] };
    expect(after.current.text).toBeNull();
    expect(after.history.map((row) => row.text)).toContain(CONTACT);
  });

  it('the acknowledgement is a PDF for the complaint, and a complaint of another office is not found', async () => {
    const complaint = await logComplaint(a, customerA);
    const ack = await download(
      `/complaints/${complaint.id}/acknowledgement`,
      a,
    );
    expect(ack.status).toBe(200);
    expect((ack.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );
    const foreign = await get(`/complaints/${complaint.id}/acknowledgement`, b);
    expect(foreign.status).toBe(404);
  });
});

describe('item 4 — a complaint is kept for the period in the retention table, and nobody deletes it before that', () => {
  it('the screen is told the period FROM THE TABLE; an office that set none is told none', async () => {
    const mine = (await get('/complaint-mechanism', a).expect(200)).body as {
      retention: { months: number | null; legalBasis: string | null };
    };
    expect(mine.retention.months).toBe(60);
    expect(mine.retention.legalBasis).toContain(FIXTURE);
    const theirs = (await get('/complaint-mechanism', b).expect(200)).body as {
      retention: { months: number | null };
    };
    expect(theirs.retention.months).toBeNull();
  });

  it('⛔ the database refuses the delete while the period runs, refuses it where no period is set, and allows it after — the number is the table’s', async () => {
    const fresh = await logComplaint(a, customerA);
    const refused = await asAppRole(OFFICE_A, [
      `DELETE FROM "Complaint" WHERE "id" = '${fresh.id}' RETURNING "id"`,
    ]);
    expect(refused.error).toMatch(/COMPLAINT_KEPT_FOR_ITS_PERIOD/);

    const inB = await logComplaint(b, customerB);
    const unset = await asAppRole(OFFICE_B, [
      `DELETE FROM "Complaint" WHERE "id" = '${inB.id}' RETURNING "id"`,
    ]);
    expect(unset.error).toMatch(/COMPLAINT_RETENTION_PERIOD_NOT_SET/);

    // The same complaint, with the TABLE's period shortened to one month and the complaint
    // made two months old: the delete is allowed. Nothing in the code changed — only the row.
    await rawPrisma.complaint.update({
      where: { id: fresh.id },
      data: { createdAt: new Date(Date.now() - 62 * DAY_MS) },
    });
    const stillRefused = await asAppRole(OFFICE_A, [
      `DELETE FROM "Complaint" WHERE "id" = '${fresh.id}' RETURNING "id"`,
    ]);
    expect(stillRefused.error).toMatch(/COMPLAINT_KEPT_FOR_ITS_PERIOD/);
    const allowed = await asAppRole(OFFICE_A, [
      `UPDATE "RetentionScheduleItem" SET "retentionPeriodMonths" = 1 WHERE "recordCategory" = 'Complaint' RETURNING "id"`,
      `DELETE FROM "ComplaintAction" WHERE "complaintId" = '${fresh.id}' RETURNING "id"`,
      `DELETE FROM "Complaint" WHERE "id" = '${fresh.id}' RETURNING "id"`,
    ]);
    expect(allowed.error).toBeNull();
    expect(allowed.rows).toHaveLength(1);
  });
});

describe('item 5 — a service request has a responsible employee, with its history', () => {
  interface RequestBody {
    id: string;
    status: string;
    assignedToUserId: string | null;
    responsible: {
      assignedToName: string | null;
      changes: {
        fromUserId: string | null;
        toUserId: string;
        reason: string | null;
        changedByUserId: string;
      }[];
    };
  }
  let requestId: string;

  it('whoever logs it is its responsible employee from the first moment — the claims pattern — and is told who may take it', async () => {
    const created = await postJson('/service-requests', aLog, {
      customerId: customerA,
      requestType: 'certificate',
      detail: `${FIXTURE} a certificate for the bank`,
    });
    expect(created.status, JSON.stringify(created.body).slice(0, 300)).toBe(
      201,
    );
    requestId = (created.body as { id: string }).id;

    const people = (
      await get('/service-requests/assignable-users', aLog).expect(200)
    ).body as { id: string; name: string }[];
    expect(people.map((p) => p.id)).toEqual(
      expect.arrayContaining([a.userId, a2.userId]),
    );
    expect(people.map((p) => p.id)).not.toContain(b.userId);
    // Every person is NAMED on the wire: a missing `name` draws a list of blank choices.
    expect(people.filter((p) => !p.name)).toEqual([]);

    const born = (await get(`/service-requests/${requestId}`, aLog).expect(200))
      .body as RequestBody;
    expect(born.assignedToUserId).toBe(aLog.userId);
    // Nobody handed it to him, so the history of hand-overs is still empty.
    expect(born.responsible.changes).toHaveLength(0);
    expect(born.responsible.assignedToName).not.toBeNull();

    const res = await postJson(`/service-requests/${requestId}/assign`, aLog, {
      assignedToUserId: a.userId,
      reason: 'العميل من محفظة هذا الموظف',
    });
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const body = res.body as RequestBody;
    expect(body.assignedToUserId).toBe(a.userId);
    expect(body.responsible.changes).toHaveLength(1);
    expect(body.responsible.changes[0]).toMatchObject({
      fromUserId: aLog.userId,
      toUserId: a.userId,
      changedByUserId: aLog.userId,
      reason: 'العميل من محفظة هذا الموظف',
    });
  });

  it('moving it to someone else needs a written reason — ten characters; the same person again is refused; a person of another office is not found', async () => {
    const noReason = await postJson(
      `/service-requests/${requestId}/assign`,
      a,
      {
        assignedToUserId: a2.userId,
      },
    );
    expect(noReason.status).toBe(422);
    expect(codeOf(noReason)).toBe('SERVICE_REQUEST_REASSIGN_NEEDS_REASON');

    const short = await postJson(`/service-requests/${requestId}/assign`, a, {
      assignedToUserId: a2.userId,
      reason: 'قصير',
    });
    expect(short.status).toBe(422);
    expect(codeOf(short)).toBe('SERVICE_REQUEST_REASSIGN_NEEDS_REASON');

    const same = await postJson(`/service-requests/${requestId}/assign`, a, {
      assignedToUserId: a.userId,
      reason: 'هو المسؤول أصلاً عن الطلب',
    });
    expect(same.status).toBe(422);
    expect(codeOf(same)).toBe('SERVICE_REQUEST_ALREADY_WITH_THAT_EMPLOYEE');

    const foreign = await postJson(`/service-requests/${requestId}/assign`, a, {
      assignedToUserId: b.userId,
      reason: 'موظف من مكتب آخر تماماً',
    });
    expect(foreign.status).toBe(404);

    const moved = await postJson(`/service-requests/${requestId}/assign`, a, {
      assignedToUserId: a2.userId,
      reason: 'الموظف الأول في إجازة سنوية',
    });
    expect(moved.status, JSON.stringify(moved.body).slice(0, 300)).toBe(201);
    const body = moved.body as RequestBody;
    expect(body.assignedToUserId).toBe(a2.userId);
    expect(body.responsible.changes).toHaveLength(2);
    expect(body.responsible.changes[1].fromUserId).toBe(a.userId);
    expect(body.responsible.changes[1].reason).toBe(
      'الموظف الأول في إجازة سنوية',
    );
  });

  it('two people at once: one hand-over is kept and the other is told the request changed — never two rows for one move', async () => {
    const created = await postJson('/service-requests', aLog, {
      customerId: customerA,
      requestType: 'copy',
      assignedToUserId: aLog.userId,
    });
    const id = (created.body as { id: string }).id;
    const [one, two] = await Promise.all([
      postJson(`/service-requests/${id}/assign`, a, {
        assignedToUserId: a.userId,
        reason: 'أنا أتابعه من الآن فصاعداً',
      }),
      postJson(`/service-requests/${id}/assign`, a2, {
        assignedToUserId: a2.userId,
        reason: 'أنا أتابعه من الآن فصاعداً',
      }),
    ]);
    const statuses = [one.status, two.status].sort();
    const rows = await rawPrisma.serviceRequestResponsibleChange.count({
      where: { serviceRequestId: id },
    });
    const final = (await get(`/service-requests/${id}`, a).expect(200))
      .body as RequestBody;
    // Either the two ran one after the other (two moves, each from the holder before it), or
    // they met and the loser was refused by name. Never a history that disagrees with the row.
    if (statuses[1] === 201 && statuses[0] === 201) {
      expect(final.responsible.changes.at(-1)?.toUserId).toBe(
        final.assignedToUserId,
      );
    } else {
      const loser = one.status === 201 ? two : one;
      expect(loser.status).toBe(409);
      expect(codeOf(loser)).toBe('SERVICE_REQUEST_CHANGED_SINCE_OPENED');
    }
    expect(final.responsible.changes).toHaveLength(rows);
    expect(final.responsible.changes.at(-1)?.toUserId).toBe(
      final.assignedToUserId,
    );
  });

  it('a request that is finished is not handed over', async () => {
    await postJson(`/service-requests/${requestId}/start`, a2, {}).expect(201);
    await postJson(`/service-requests/${requestId}/fulfil`, a2, {
      outcomeNote: 'سُلِّمت الشهادة للعميل في المكتب',
    }).expect(201);
    const res = await postJson(`/service-requests/${requestId}/assign`, a, {
      assignedToUserId: a.userId,
      reason: 'محاولة بعد إنجاز الطلب',
    });
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('SERVICE_REQUEST_CANNOT_BE_REASSIGNED');
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 2 — TRAINING
// ════════════════════════════════════════════════════════════════════════════════════════════

describe('items 6 and 7 — one training register, and fifteen hours a calendar year', () => {
  interface Person {
    employeeId: string;
    fullName: string;
    asked: boolean;
    standing: {
      year: number;
      required: number;
      done: number;
      left: number;
      short: boolean;
      yearEndedShort: boolean;
      alert: boolean;
    } | null;
    courses: {
      id: string;
      kind: string;
      title: string;
      hours: string | null;
      hasCertificate: boolean;
      movedFromOldRegister: boolean;
      withdrawn: { reason: string } | null;
    }[];
  }
  interface Register {
    year: number;
    figure: { value: number; article: string | null } | null;
    people: Person[];
    summary: { asked: number; short: number };
  }
  let practitioner: string;
  let clerk: string;
  let courseId: string;
  const person = (reg: Register, id: string) =>
    reg.people.find((p) => p.employeeId === id)!;

  beforeAll(async () => {
    practitioner = (
      await rawPrisma.employee.create({
        data: {
          organizationId: OFFICE_A,
          fullName: `${FIXTURE} ممارس`,
          nationalIdEnc: `not-a-real-id-${RUN}-1`,
          licensedRole: 'PRACTITIONER',
        },
        select: { id: true },
      })
    ).id;
    clerk = (
      await rawPrisma.employee.create({
        data: {
          organizationId: OFFICE_A,
          fullName: `${FIXTURE} موظف إداري`,
          nationalIdEnc: `not-a-real-id-${RUN}-2`,
        },
        select: { id: true },
      })
    ).id;
  });

  it('the hours asked are the legal-values row’s, with its article; a practitioner is asked, a clerk is on the register and not asked', async () => {
    await get('/training', aNobody).expect(403);
    const reg = (await get('/training', a).expect(200)).body as Register;
    const row = await rawPrisma.legalValue.findFirstOrThrow({
      where: { code: 'ANNUAL_TRAINING_HOURS_MIN', correctedAt: null },
      select: { numericValue: true, sourceArticle: true },
    });
    expect(reg.year).toBe(THIS_YEAR);
    expect(reg.figure?.value).toBe(Number(row.numericValue));
    expect(reg.figure?.article).toBe(row.sourceArticle);
    const p = person(reg, practitioner);
    expect(p.asked).toBe(true);
    expect(p.standing).toMatchObject({
      required: reg.figure!.value,
      done: 0,
      left: reg.figure!.value,
      short: true,
    });
    expect(person(reg, clerk).asked).toBe(false);
  });

  it('a course is recorded with its certificate and counts in the year it ENDED; what is left falls by its hours', async () => {
    const tomorrow = await multipart('/training/courses', a, {
      employeeId: practitioner,
      kind: 'PROFESSIONAL',
      title: 'دورة لم تنتهِ',
      endsOn: iso(1),
      hours: '6',
    });
    expect(tomorrow.status).toBe(422);
    expect(codeOf(tomorrow)).toBe('TRAINING_COURSE_NOT_OVER_YET');

    const backwards = await multipart('/training/courses', a, {
      employeeId: practitioner,
      kind: 'PROFESSIONAL',
      title: 'تواريخ معكوسة',
      startsOn: today(),
      endsOn: iso(-2),
      hours: '6',
    });
    expect(backwards.status).toBe(422);
    expect(codeOf(backwards)).toBe('TRAINING_COURSE_DATES_OUT_OF_ORDER');

    const zero = await multipart('/training/courses', a, {
      employeeId: practitioner,
      kind: 'PROFESSIONAL',
      title: 'صفر ساعات',
      endsOn: today(),
      hours: '0',
    });
    expect(zero.status).toBe(422);
    expect(codeOf(zero)).toBe('TRAINING_COURSE_HOURS_NOT_POSITIVE');

    const stranger = await multipart('/training/courses', a, {
      employeeId: '00000000-0000-4000-8000-000000000000',
      kind: 'PROFESSIONAL',
      title: 'شخص غير موجود',
      endsOn: today(),
      hours: '2',
    });
    expect(stranger.status).toBe(422);
    expect(codeOf(stranger)).toBe('TRAINING_EMPLOYEE_UNKNOWN');

    const certificate = pdf('certificate');
    const res = await multipart(
      '/training/courses',
      a,
      {
        employeeId: practitioner,
        kind: 'AML',
        title: 'مكافحة غسل الأموال للوسطاء',
        provider: 'معهد الدراسات المصرفية',
        startsOn: today(),
        endsOn: today(),
        hours: '6.5',
        content: 'التعرّف على العميل والإبلاغ',
      },
      certificate,
    );
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const reg = (await get('/training', a).expect(200)).body as Register;
    const p = person(reg, practitioner);
    expect(p.courses).toHaveLength(1);
    courseId = p.courses[0].id;
    expect(p.courses[0]).toMatchObject({
      kind: 'AML',
      hasCertificate: true,
      movedFromOldRegister: false,
    });
    expect(p.standing?.done).toBe(6.5);
    expect(p.standing?.left).toBe(reg.figure!.value - 6.5);

    const served = await download(
      `/training/courses/${courseId}/certificate`,
      a,
    );
    expect(served.status).toBe(200);
    expect(Buffer.compare(served.body as Buffer, certificate)).toBe(0);
    await get(`/training/courses/${courseId}/certificate`, b).expect(404);
  });

  it('last year’s hours do not count this year, and last year reads as ENDED SHORT — declared, never blocked', async () => {
    const last = `${THIS_YEAR - 1}-12-31`;
    await multipart('/training/courses', a, {
      employeeId: practitioner,
      kind: 'PROFESSIONAL',
      title: 'دورة آخر يوم في السنة الماضية',
      endsOn: last,
      hours: '4',
    }).expect(201);
    const now = (await get('/training', a).expect(200)).body as Register;
    expect(person(now, practitioner).standing?.done).toBe(6.5);
    const before = (await get(`/training?year=${THIS_YEAR - 1}`, a).expect(200))
      .body as Register;
    const p = person(before, practitioner);
    expect(p.courses.map((c) => c.hours)).toEqual(['4']);
    // What last year reads as depends on whether the figure was IN FORCE on its last day: where
    // it was, the year ended short; where the instructions had not begun, nothing is asked of
    // it and the screen says no figure — never a shortfall invented for a year before the rule.
    const inForce = await rawPrisma.legalValue.findFirst({
      where: {
        code: 'ANNUAL_TRAINING_HOURS_MIN',
        correctedAt: null,
        effectiveFrom: { lte: day(last) },
      },
      select: { id: true },
    });
    if (inForce === null) {
      expect(before.figure).toBeNull();
      expect(p.standing).toBeNull();
    } else {
      expect(p.standing?.done).toBe(4);
      expect(p.standing?.yearEndedShort).toBe(true);
    }
    // Short, and the next course is still accepted: the shortfall blocks nothing.
    await multipart('/training/courses', a, {
      employeeId: practitioner,
      kind: 'SECURITY_AWARENESS',
      title: 'التوعية الأمنية',
      endsOn: today(),
      hours: '1',
    }).expect(201);
  });

  it('a course recorded by mistake is withdrawn with a reason, stays on the register, and stops counting', async () => {
    const short = await postJson(
      `/training/courses/${courseId}/withdrawal`,
      a,
      { reason: 'خطأ' },
    );
    expect(short.status).toBe(400);
    await postJson(`/training/courses/${courseId}/withdrawal`, a, {
      reason: 'سُجِّلت للموظف الخطأ',
    }).expect(201);
    const again = await postJson(
      `/training/courses/${courseId}/withdrawal`,
      a,
      { reason: 'سُجِّلت للموظف الخطأ' },
    );
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('TRAINING_COURSE_ALREADY_WITHDRAWN');
    const reg = (await get('/training', a).expect(200)).body as Register;
    const p = person(reg, practitioner);
    expect(p.courses.find((c) => c.id === courseId)?.withdrawn?.reason).toBe(
      'سُجِّلت للموظف الخطأ',
    );
    expect(p.standing?.done).toBe(1);
  });

  it('the old security-awareness rows were MOVED and none was lost: every one has its row here, by id', async () => {
    const old = await rawPrisma.securityAwarenessTraining.findMany({
      select: { id: true },
    });
    const moved = await rawPrisma.trainingCourse.findMany({
      where: { movedFromSecurityAwarenessId: { not: null } },
      select: { movedFromSecurityAwarenessId: true, kind: true },
    });
    const movedIds = new Set(moved.map((m) => m.movedFromSecurityAwarenessId));
    expect(old.filter((o) => !movedIds.has(o.id))).toEqual([]);
    for (const m of moved) expect(m.kind).toBe('SECURITY_AWARENESS');
  });

  it('⛔ only a holder of the recording code records; a reader reads and is refused the write', async () => {
    const reader = await roleWith(OFFICE_A, 'M12_TRAIN_READ', [
      'training.read',
    ]);
    const r = await userIn(app, OFFICE_A, reader, 'm12-a-train-read');
    await get('/training', r).expect(200);
    await multipart('/training/courses', r, {
      employeeId: practitioner,
      kind: 'PROFESSIONAL',
      title: 'x',
      endsOn: today(),
      hours: '1',
    }).expect(403);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 3 — WHAT THE REGULATOR RECEIVES
// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 8 — the yearly submissions, each with what was sent, and a due date only where the text gives one', () => {
  interface Overview {
    year: number;
    yearEnd: { month: number; day: number; endsOn: string } | null;
    finalAccountsMonths: { value: number; article: string | null } | null;
    items: {
      kind: string;
      hasLegalDate: boolean;
      dueOn: string | null;
      yearEndMissing: boolean;
      status: string;
      submissions: { id: string; sentOn: string; fileName: string | null }[];
    }[];
    overdue: number;
  }
  const YEAR = THIS_YEAR - 1;
  const item = (o: Overview, kind: string) =>
    o.items.find((i) => i.kind === kind)!;

  it('before the office enters its year end, the final accounts have no date and SAY the year end is missing; nothing else has a date at all', async () => {
    await get('/regulator-submissions', aNobody).expect(403);
    const o = (await get(`/regulator-submissions?year=${YEAR}`, a).expect(200))
      .body as Overview;
    expect(o.yearEnd).toBeNull();
    expect(o.items.map((i) => i.kind).sort()).toEqual(
      [
        'BROKERAGE_STATEMENT',
        'ASSOCIATION_MEMBERSHIP',
        'FEES_PROOF',
        'FINAL_ACCOUNTS',
        'PI_POLICY',
      ].sort(),
    );
    expect(item(o, 'FINAL_ACCOUNTS').yearEndMissing).toBe(true);
    for (const i of o.items) {
      expect(i.dueOn).toBeNull();
      expect(i.hasLegalDate).toBe(i.kind === 'FINAL_ACCOUNTS');
      expect(i.status).toBe('NOT_SENT');
    }
  });

  it('the year end is the office’s own; 31 February is refused by name; the due date is the legal months after it', async () => {
    const bad = await putJson('/regulator-submissions/year-end', a, {
      month: 2,
      day: 31,
    });
    expect(bad.status).toBe(422);
    expect(codeOf(bad)).toBe('REGULATOR_YEAR_END_NOT_A_DAY');
    await putJson('/regulator-submissions/year-end', a, {
      month: 12,
      day: 31,
    }).expect(200);
    const o = (await get(`/regulator-submissions?year=${YEAR}`, a).expect(200))
      .body as Overview;
    expect(o.yearEnd?.endsOn).toBe(`${YEAR}-12-31`);
    const months = o.finalAccountsMonths!.value;
    const due = new Date(Date.UTC(YEAR, 11 + months + 1, 0));
    expect(item(o, 'FINAL_ACCOUNTS').dueOn).toBe(
      due.toISOString().slice(0, 10),
    );
    expect(item(o, 'FINAL_ACCOUNTS').status).toBe(
      due.getTime() < day(today()).getTime() ? 'OVERDUE' : 'NOT_SENT',
    );
    // Office B entered none: its screen is unchanged by office A's.
    const other = (
      await get(`/regulator-submissions?year=${YEAR}`, b).expect(200)
    ).body as Overview;
    expect(other.yearEnd).toBeNull();
  });

  it('a submission is recorded WITH the file that was sent — never without it, never dated tomorrow — and the file is served back', async () => {
    const bare = await multipart('/regulator-submissions', a, {
      kind: 'FINAL_ACCOUNTS',
      year: String(YEAR),
      sentOn: today(),
    });
    expect(bare.status).toBe(422);
    expect(codeOf(bare)).toBe('REGULATOR_SUBMISSION_PAPER_REQUIRED');
    const future = await multipart(
      '/regulator-submissions',
      a,
      { kind: 'FINAL_ACCOUNTS', year: String(YEAR), sentOn: iso(1) },
      pdf('future'),
    );
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('REGULATORY_DATE_IN_FUTURE');

    const file = pdf('final-accounts');
    const res = await multipart(
      '/regulator-submissions',
      a,
      { kind: 'FINAL_ACCOUNTS', year: String(YEAR), sentOn: today() },
      file,
    );
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const o = res.body as Overview;
    const accounts = item(o, 'FINAL_ACCOUNTS');
    expect(accounts.submissions).toHaveLength(1);
    expect(['SENT', 'SENT_LATE']).toContain(accounts.status);
    expect(item(o, 'PI_POLICY').status).toBe('NOT_SENT');
    const served = await download(
      `/regulator-submissions/${accounts.submissions[0].id}/paper`,
      a,
    );
    expect(Buffer.compare(served.body as Buffer, file)).toBe(0);
    await get(
      `/regulator-submissions/${accounts.submissions[0].id}/paper`,
      b,
    ).expect(404);
  });
});

describe('items 9 and 10 — the yearly statement equals the existing reports, every figure opens its records, and concentration is the office’s own judgement', () => {
  interface Figures {
    contracts: number;
    premium: string;
    commissionEarned: string;
  }
  interface Statement {
    year: number;
    years: number[];
    layoutNotice: string;
    totals: Figures & { insurers: number };
    byInsurer: (Figures & {
      insurerId: string;
      insurerName: string;
      sharePercent: number | null;
    })[];
    byLine: (Figures & { line: string })[];
    byType: (Figures & { type: string })[];
    concentration: {
      insurerCount: number;
      fewerThanThree: boolean;
      thresholdPercent: number | null;
      concentrated: boolean;
      topSharePercent: number | null;
    };
  }
  const insurers: string[] = [];
  const D = (v: string) => new Prisma.Decimal(v);
  const sum = (values: string[]) =>
    values.reduce((acc, v) => acc.plus(D(v)), D('0')).toFixed(3);

  async function policy(input: {
    insurerId: string;
    line: string;
    lineCode: string;
    premium: string;
    inception: string;
    commission?: string;
  }) {
    const line = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: input.lineCode },
      select: { id: true },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: OFFICE_A, customerId: customerA },
    });
    const row = await rawPrisma.policy.create({
      data: {
        organizationId: OFFICE_A,
        opportunityId: opportunity.id,
        customerId: customerA,
        insurerId: input.insurerId,
        insuranceLine: input.line,
        insuranceLineId: line.id,
        status: 'ACTIVE',
        policyNumber: `${FIXTURE}-P-${Math.random().toString(36).slice(2, 8)}`,
        requestedPremium: input.premium,
        issuedPremium: input.premium,
        inceptionDate: day(input.inception),
        expiryDate: day(
          `${Number(input.inception.slice(0, 4)) + 1}${input.inception.slice(4)}`,
        ),
        placedByUserId: a.userId,
      },
      select: { id: true },
    });
    if (input.commission) {
      await rawPrisma.commissionLedgerEntry.create({
        data: {
          organizationId: OFFICE_A,
          policyId: row.id,
          amount: input.commission,
        },
      });
    }
    return row.id;
  }

  beforeAll(async () => {
    for (const n of [1, 2]) {
      insurers.push(await insurerIn(OFFICE_A, `${FIXTURE} insurer ${n}`, null));
    }
    const Y = THIS_YEAR;
    await policy({
      insurerId: insurers[0],
      line: 'Motor Comprehensive',
      lineCode: 'MOTOR_COMPREHENSIVE',
      premium: '1000.000',
      inception: `${Y}-01-10`,
      commission: '100.000',
    });
    await policy({
      insurerId: insurers[0],
      line: 'Motor Comprehensive',
      lineCode: 'MOTOR_COMPREHENSIVE',
      premium: '2500.500',
      inception: `${Y}-02-01`,
      commission: '250.125',
    });
    await policy({
      insurerId: insurers[1],
      line: 'Motor Comprehensive',
      lineCode: 'MOTOR_COMPREHENSIVE',
      premium: '500.000',
      inception: `${Y}-03-01`,
    });
    await policy({
      insurerId: insurers[1],
      line: 'Motor Comprehensive',
      lineCode: 'MOTOR_COMPREHENSIVE',
      premium: '750.250',
      inception: `${Y - 1}-06-01`,
      commission: '75.000',
    });
  });

  it('the page says the layout is ours, and the totals of the chosen year are the year’s own contracts', async () => {
    await get('/brokerage-statement', aNobody).expect(403);
    const s = (
      await get(`/brokerage-statement?year=${THIS_YEAR}`, a).expect(200)
    ).body as Statement;
    expect(s.layoutNotice.length).toBeGreaterThan(20);
    expect(s.years).toEqual(expect.arrayContaining([THIS_YEAR, THIS_YEAR - 1]));
    expect(s.totals.contracts).toBe(3);
    expect(s.totals.premium).toBe('4000.500');
    expect(s.totals.commissionEarned).toBe('350.125');
    expect(s.totals.insurers).toBe(2);
    const last = (
      await get(`/brokerage-statement?year=${THIS_YEAR - 1}`, a).expect(200)
    ).body as Statement;
    expect(last.totals.contracts).toBe(1);
    expect(last.totals.premium).toBe('750.250');
  });

  it('🔴 EQUALITY: summed over every year, the statement’s contracts and premiums equal GET /portfolio-analysis by insurer and by line, and its commission equals GET /financial-report/summary', async () => {
    const first = (await get('/brokerage-statement', a).expect(200))
      .body as Statement;
    const all: Statement[] = [];
    for (const year of first.years) {
      all.push(
        (await get(`/brokerage-statement?year=${year}`, a).expect(200))
          .body as Statement,
      );
    }
    const portfolio = (await get('/portfolio-analysis', a).expect(200))
      .body as {
      byInsurer: {
        key: string;
        policyCount: number;
        totalIssuedPremiumJod: string;
      }[];
      byLine: {
        key: string;
        policyCount: number;
        totalIssuedPremiumJod: string;
      }[];
    };
    const finance = (await get('/financial-report/summary', a).expect(200))
      .body as {
      commission: {
        earned: string;
        byInsurer: { insurerId: string; earned: string }[];
      };
    };

    // By insurer — every insurer the portfolio names, and no insurer it does not.
    const mineByInsurer = new Map<
      string,
      { contracts: number; premiums: string[] }
    >();
    for (const s of all) {
      for (const row of s.byInsurer) {
        const acc = mineByInsurer.get(row.insurerName) ?? {
          contracts: 0,
          premiums: [],
        };
        acc.contracts += row.contracts;
        acc.premiums.push(row.premium);
        mineByInsurer.set(row.insurerName, acc);
      }
    }
    expect(portfolio.byInsurer.length).toBe(2);
    expect([...mineByInsurer.keys()].sort()).toEqual(
      portfolio.byInsurer.map((r) => r.key).sort(),
    );
    for (const row of portfolio.byInsurer) {
      const mine = mineByInsurer.get(row.key)!;
      expect(mine.contracts, row.key).toBe(row.policyCount);
      expect(sum(mine.premiums), row.key).toBe(
        D(row.totalIssuedPremiumJod).toFixed(3),
      );
    }
    // By line.
    const mineByLine = new Map<
      string,
      { contracts: number; premiums: string[] }
    >();
    for (const s of all) {
      for (const row of s.byLine) {
        const acc = mineByLine.get(row.line) ?? { contracts: 0, premiums: [] };
        acc.contracts += row.contracts;
        acc.premiums.push(row.premium);
        mineByLine.set(row.line, acc);
      }
    }
    expect(portfolio.byLine.length).toBeGreaterThan(0);
    for (const row of portfolio.byLine) {
      const mine = mineByLine.get(row.key)!;
      expect(mine.contracts, row.key).toBe(row.policyCount);
      expect(sum(mine.premiums), row.key).toBe(
        D(row.totalIssuedPremiumJod).toFixed(3),
      );
    }
    // Commission — the whole book, and per insurer.
    expect(D(finance.commission.earned).isZero()).toBe(false);
    expect(sum(all.map((s) => s.totals.commissionEarned))).toBe(
      D(finance.commission.earned).toFixed(3),
    );
    for (const row of finance.commission.byInsurer) {
      const mine = all.flatMap((s) =>
        s.byInsurer
          .filter((r) => r.insurerId === row.insurerId)
          .map((r) => r.commissionEarned),
      );
      expect(sum(mine), row.insurerId).toBe(D(row.earned).toFixed(3));
    }
  });

  it('every figure opens the records it counted: the rows of one insurer sum to that insurer’s figure', async () => {
    const s = (
      await get(`/brokerage-statement?year=${THIS_YEAR}`, a).expect(200)
    ).body as Statement;
    for (const row of s.byInsurer) {
      const opened = (
        await get(
          `/brokerage-statement/records?year=${THIS_YEAR}&insurerId=${row.insurerId}`,
          a,
        ).expect(200)
      ).body as {
        totals: Figures;
        records: {
          policyId: string;
          premium: string | null;
          commissionEarned: string;
          countedAsContract: boolean;
        }[];
      };
      expect(opened.records.filter((r) => r.countedAsContract)).toHaveLength(
        row.contracts,
      );
      expect(sum(opened.records.map((r) => r.premium ?? '0'))).toBe(
        row.premium,
      );
      expect(sum(opened.records.map((r) => r.commissionEarned))).toBe(
        row.commissionEarned,
      );
      expect(opened.totals.premium).toBe(row.premium);
    }
    const whole = (
      await get(`/brokerage-statement/records?year=${THIS_YEAR}`, a).expect(200)
    ).body as { records: unknown[] };
    expect(whole.records).toHaveLength(s.totals.contracts);
    // Office B opens none of office A's records.
    const other = (
      await get(`/brokerage-statement/records?year=${THIS_YEAR}`, b).expect(200)
    ).body as { records: unknown[] };
    expect(other.records).toHaveLength(0);
  });

  it('Excel and PDF, each a real file of its kind, each download written to the audit trail', async () => {
    const xlsx = await download(
      `/brokerage-statement/file?year=${THIS_YEAR}&format=xlsx`,
      a,
    );
    expect(xlsx.status).toBe(200);
    expect((xlsx.body as Buffer).subarray(0, 2).toString('latin1')).toBe('PK');
    const pdfFile = await download(
      `/brokerage-statement/file?year=${THIS_YEAR}&format=pdf`,
      a,
    );
    expect(pdfFile.status).toBe(200);
    expect((pdfFile.body as Buffer).subarray(0, 5).toString('latin1')).toBe(
      '%PDF-',
    );
    const bad = await get(
      `/brokerage-statement/file?year=${THIS_YEAR}&format=csv`,
      a,
    );
    expect(bad.status).toBe(400);
    const audited = await rawPrisma.auditLogEntry.count({
      where: { organizationId: OFFICE_A, userId: a.userId, action: 'EXPORT' },
    });
    expect(audited).toBeGreaterThanOrEqual(2);
  });

  it('item 10 — two insurers is FEWER THAN THREE; concentration is unjudged until the office sets its own percentage, and judged strictly above it', async () => {
    interface Concentration {
      insurerCount: number;
      fewerThanThree: boolean;
      reasonsAsked: boolean;
      thresholdPercent: number | null;
      concentrated: boolean;
      topSharePercent: number | null;
      insurers: { insurerId: string; sharePercent: number | null }[];
      reasons: { reason: string; writtenByName: string | null }[];
    }
    const read = async () =>
      (
        await get(
          `/brokerage-statement/concentration?year=${THIS_YEAR}`,
          a,
        ).expect(200)
      ).body as Concentration;
    let c = await read();
    expect(c.insurerCount).toBe(2);
    expect(c.fewerThanThree).toBe(true);
    expect(c.reasonsAsked).toBe(true);
    expect(c.thresholdPercent).toBeNull();
    // No percentage of the office's own: nothing is judged concentrated.
    expect(c.concentrated).toBe(false);
    // 3500.500 of 4000.500 = 87.50 %
    expect(c.topSharePercent).toBeCloseTo(87.5, 1);
    expect(
      c.insurers.map((i) => i.sharePercent).reduce((x, y) => x! + y!, 0),
    ).toBeCloseTo(100, 1);

    await putJson('/brokerage-statement/concentration-threshold', aLog, {
      percent: '50',
    }).expect(403);
    await putJson('/brokerage-statement/concentration-threshold', a, {
      percent: '90',
    }).expect(200);
    c = await read();
    expect(c.thresholdPercent).toBe(90);
    expect(c.concentrated).toBe(false);
    await putJson('/brokerage-statement/concentration-threshold', a, {
      percent: '87',
    }).expect(200);
    c = await read();
    expect(c.concentrated).toBe(true);

    const short = await postJson(
      '/brokerage-statement/concentration-reasons',
      a,
      {
        year: THIS_YEAR,
        reason: 'قصير',
      },
    );
    expect(short.status).toBe(400);
    await postJson('/brokerage-statement/concentration-reasons', a, {
      year: THIS_YEAR,
      reason: 'المكتب في سنته الأولى ولم يوقّع بعد مع شركة ثالثة.',
    }).expect(201);
    c = await read();
    expect(c.reasons).toHaveLength(1);
    expect(c.reasons[0].reason).toContain('سنته الأولى');
    // A third insurer with business this year: no longer fewer than three.
    insurers.push(await insurerIn(OFFICE_A, `${FIXTURE} insurer 3`, null));
    await policy({
      insurerId: insurers[2],
      line: 'Motor Comprehensive',
      lineCode: 'MOTOR_COMPREHENSIVE',
      premium: '10.000',
      inception: `${THIS_YEAR}-04-01`,
    });
    c = await read();
    expect(c.insurerCount).toBe(3);
    expect(c.fewerThanThree).toBe(false);
    // The reason written before is still there, with what it was written against.
    expect(c.reasons).toHaveLength(1);
  });
});

describe('item 11 — a licensed line with no business, from the last contract, alerting from month nine', () => {
  it('the licensed LINES are listed — one with business this year and one with none since the licence — and a geographic branch is information only', async () => {
    const [motor, other] = await Promise.all([
      rawPrisma.insuranceLine.findFirstOrThrow({
        where: { code: 'MOTOR_COMPREHENSIVE' },
        select: { id: true },
      }),
      rawPrisma.insuranceLine.findFirstOrThrow({
        where: { code: { not: 'MOTOR_COMPREHENSIVE' } },
        orderBy: { code: 'asc' },
        select: { id: true },
      }),
    ]);
    const issued = new Date(Date.UTC(THIS_YEAR - 1, 0, 1));
    await rawPrisma.$transaction(async (tx) => {
      const certificate = await tx.document.create({
        data: {
          organizationId: OFFICE_A,
          category: 'BROKER_LICENSE_CERTIFICATE',
          classification: 'INTERNAL',
          fileName: `${FIXTURE}-certificate.pdf`,
          storageRef: `fixture:${FIXTURE}`,
          uploadedByUserId: a.userId,
        },
        select: { id: true },
      });
      await tx.brokerLicense.create({
        data: {
          organizationId: OFFICE_A,
          licenseNumber: `CBJ-${FIXTURE}`,
          issuedAt: issued,
          expiresAt: new Date(Date.UTC(THIS_YEAR + 2, 11, 31)),
          certificateDocumentId: certificate.id,
          scopeLines: {
            create: [
              { organizationId: OFFICE_A, insuranceLineId: motor.id },
              { organizationId: OFFICE_A, insuranceLineId: other.id },
            ],
          },
        },
      });
    });

    await get('/regulator-submissions/idle-lines', aNobody).expect(403);
    const res = (await get('/regulator-submissions/idle-lines', a).expect(200))
      .body as {
      figure: { value: number; article: string | null } | null;
      alertFromMonths: number;
      lines: {
        nameAr: string | null;
        lastContractOn: string | null;
        monthsIdle: number | null;
        alert: boolean;
        reachedLegalPeriod: boolean;
      }[];
      alerting: number;
      branches: unknown[];
    };
    expect(res.alertFromMonths).toBe(9);
    expect(res.figure?.value).toBe(12);
    expect(res.lines).toHaveLength(2);
    const active = res.lines.find((l) => l.lastContractOn !== null)!;
    const idle = res.lines.find((l) => l.lastContractOn === null)!;
    // The latest of the contracts above that has begun: one whose day is still to come is no business yet.
    expect(active.lastContractOn).toBe(
      ['01-10', '02-01', '03-01', '04-01']
        .map((d) => `${THIS_YEAR}-${d}`)
        .concat(`${THIS_YEAR - 1}-06-01`)
        .filter((d) => d <= today())
        .sort()
        .at(-1),
    );
    expect(active.reachedLegalPeriod).toBe(false);
    // Licensed on 1 January of last year and no contract since: at least eleven months idle.
    expect(idle.monthsIdle).toBeGreaterThanOrEqual(11);
    expect(idle.alert).toBe(true);
    expect(res.alerting).toBe(1);
    expect(Array.isArray(res.branches)).toBe(true);
    for (const line of res.lines) expect(line.nameAr).not.toBeNull();
  });
});

describe('item 12 — telling the Central Bank of an insurer’s violation (art. 15/ص)', () => {
  interface Violations {
    noticeFigure: { value: number } | null;
    violations: {
      id: string;
      kind: string;
      knownOn: string;
      reportedOn: string | null;
      noticeDaysBeforeEnd: number | null;
      daysKnownUnreported: number | null;
      hasPaper: boolean;
    }[];
    unreported: number;
  }
  let insurerId: string;
  let violationId: string;

  beforeAll(async () => {
    insurerId = await insurerIn(OFFICE_A, `${FIXTURE} violating insurer`, null);
  });

  it('a renewal notice that came inside the legal days is NOT a violation and is refused by name; one day late is recorded', async () => {
    const list = (await get('/insurer-violations', a).expect(200))
      .body as Violations;
    const min = list.noticeFigure!.value;
    expect(min).toBe(45);
    const ends = iso(30);
    const onTime = await multipart('/insurer-violations', a, {
      insurerId,
      kind: 'LATE_RENEWAL_NOTICE',
      event: 'إشعار التجديد وصل للمكتب',
      contractEndsOn: iso(min - 5),
      noticeReceivedOn: iso(-5),
      knownOn: iso(-5),
    });
    expect(onTime.status).toBe(422);
    expect(codeOf(onTime)).toBe('INSURER_VIOLATION_NOTICE_NOT_LATE');

    const missing = await multipart('/insurer-violations', a, {
      insurerId,
      kind: 'LATE_RENEWAL_NOTICE',
      event: 'إشعار التجديد وصل للمكتب',
      knownOn: iso(-5),
    });
    expect(missing.status).toBe(422);
    expect(codeOf(missing)).toBe('INSURER_VIOLATION_NOTICE_DATES_REQUIRED');

    const late = await multipart('/insurer-violations', a, {
      insurerId,
      kind: 'LATE_RENEWAL_NOTICE',
      event: 'وصل إشعار التجديد قبل نهاية العقد بأقل من المدة',
      contractEndsOn: ends,
      noticeReceivedOn: iso(-5),
      knownOn: iso(-5),
    });
    expect(late.status, JSON.stringify(late.body).slice(0, 300)).toBe(201);
    const body = late.body as Violations;
    const row = body.violations.find((v) => v.kind === 'LATE_RENEWAL_NOTICE')!;
    violationId = row.id;
    expect(row.noticeDaysBeforeEnd).toBe(35);
    expect(row.reportedOn).toBeNull();
    expect(row.daysKnownUnreported).toBe(5);
    expect(body.unreported).toBe(1);
  });

  it('an insurer of another office is unknown; the day known is never tomorrow', async () => {
    const foreign = await insurerIn(OFFICE_B, `${FIXTURE} B insurer`, null);
    const res = await multipart('/insurer-violations', a, {
      insurerId: foreign,
      kind: 'OTHER',
      event: 'مخالفة لتعليمات الوساطة من شركة أخرى',
      knownOn: today(),
    });
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('INSURER_VIOLATION_INSURER_UNKNOWN');
    const future = await multipart('/insurer-violations', a, {
      insurerId,
      kind: 'OTHER',
      event: 'مخالفة لتعليمات الوساطة بتاريخ الغد',
      knownOn: iso(1),
    });
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('REGULATORY_DATE_IN_FUTURE');
  });

  it('the day the Central Bank was told is recorded ONCE, with the paper, and never before the day the office knew', async () => {
    const early = await multipart(
      `/insurer-violations/${violationId}/report`,
      a,
      { reportedOn: iso(-6) },
      pdf('early'),
    );
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('INSURER_VIOLATION_REPORTED_BEFORE_KNOWN');

    const paper = pdf('violation-letter');
    const res = await multipart(
      `/insurer-violations/${violationId}/report`,
      a2,
      { reportedOn: today() },
      paper,
    );
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    const body = res.body as Violations;
    const row = body.violations.find((v) => v.id === violationId)!;
    expect(row.reportedOn).toBe(today());
    expect(row.hasPaper).toBe(true);
    expect(body.unreported).toBe(0);

    const again = await multipart(
      `/insurer-violations/${violationId}/report`,
      a,
      { reportedOn: today() },
      pdf('again'),
    );
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('INSURER_VIOLATION_ALREADY_REPORTED');

    const served = await download(
      `/insurer-violations/${violationId}/paper`,
      a,
    );
    expect(Buffer.compare(served.body as Buffer, paper)).toBe(0);
    const other = (await get('/insurer-violations', b).expect(200))
      .body as Violations;
    expect(other.violations).toHaveLength(0);
  });
});

describe('item 13 — correspondence with the Central Bank: recording and reading are two codes, and the platform operator sees none', () => {
  let letterId: string;
  const paper = pdf('cbj-letter');

  it('the recorder files a letter and is told ONLY that it was filed; he cannot read the register or the letter he filed', async () => {
    const res = await multipart(
      '/regulator-correspondence',
      aRecorder,
      {
        direction: 'RECEIVED',
        letterDate: today(),
        referenceNumber: '10/3/2217',
        subject: `${FIXTURE} طلب بيانات عن محفظة المركبات`,
      },
      paper,
    );
    expect(res.status, JSON.stringify(res.body).slice(0, 300)).toBe(201);
    expect(Object.keys(res.body as object).sort()).toEqual(['id', 'recorded']);
    letterId = (res.body as { id: string }).id;
    await get('/regulator-correspondence', aRecorder).expect(403);
    await get(`/regulator-correspondence/${letterId}/paper`, aRecorder).expect(
      403,
    );
  });

  it('a reader reads it and opens its paper, and each reading is in the audit trail as sensitive; a reader who cannot record is refused the write', async () => {
    const reader = await roleWith(OFFICE_A, 'M12_CORR_READ', [
      'regulator-correspondence.read',
    ]);
    const r = await userIn(app, OFFICE_A, reader, 'm12-a-corr-read');
    const list = (await get('/regulator-correspondence', r).expect(200))
      .body as { id: string; subject: string; hasPaper: boolean }[];
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(letterId);
    expect(list[0].hasPaper).toBe(true);
    const served = await download(
      `/regulator-correspondence/${letterId}/paper`,
      r,
    );
    expect(Buffer.compare(served.body as Buffer, paper)).toBe(0);
    const audited = await rawPrisma.auditLogEntry.findMany({
      where: { userId: r.userId, action: 'READ' },
      select: { entityType: true, isSensitiveDataAccess: true },
    });
    expect(audited.map((row) => row.entityType).sort()).toEqual([
      'RegulatorCorrespondence',
      'RegulatorCorrespondenceRegister',
    ]);
    for (const row of audited) expect(row.isSensitiveDataAccess).toBe(true);
    await multipart('/regulator-correspondence', r, {
      direction: 'SENT',
      letterDate: today(),
      subject: 'x',
    }).expect(403);
  });

  it('⛔ office B reads none of it, and the platform operator — who holds neither code — is refused both routes', async () => {
    const other = (await get('/regulator-correspondence', b).expect(200))
      .body as unknown[];
    expect(other).toHaveLength(0);
    await get(`/regulator-correspondence/${letterId}/paper`, b).expect(404);

    const operator = await createProviderUser(app, `m12-operator-${RUN}`);
    const asOperator = (path: string) =>
      http().get(path).set(bearer(operator.accessToken));
    expect((await asOperator('/regulator-correspondence')).status).toBe(403);
    expect(
      (await asOperator(`/regulator-correspondence/${letterId}/paper`)).status,
    ).toBe(403);
    const held = await rawPrisma.rolePermission.findMany({
      where: {
        permission: { code: { startsWith: 'regulator-correspondence.' } },
        role: { organization: { type: 'PROVIDER' } },
      },
      select: { roleId: true },
    });
    expect(held).toEqual([]);
  });

  it('⛔ a letter is never rewritten or deleted — the database refuses both', async () => {
    const update = await asAppRole(OFFICE_A, [
      `UPDATE "RegulatorCorrespondence" SET "subject" = 'rewritten' WHERE "id" = '${letterId}' RETURNING "id"`,
    ]);
    expect(update.error).not.toBeNull();
    const del = await asAppRole(OFFICE_A, [
      `DELETE FROM "RegulatorCorrespondence" WHERE "id" = '${letterId}' RETURNING "id"`,
    ]);
    expect(del.error).not.toBeNull();
  });
});

describe('item 14 — the next-day report: what each employee did yesterday, grouped by record', () => {
  interface Report {
    date: string;
    yesterday: string;
    totalActs: number;
    employees: {
      userId: string;
      name: string | null;
      total: number;
      signIns: number;
      records: {
        entityType: string;
        entityId: string;
        recordName: string | null;
        acts: { action: string; count: number }[];
        total: number;
      }[];
    }[];
  }
  const yesterdayNoon = () => new Date(day(iso(-1)).getTime() + 9 * 3_600_000);

  beforeAll(async () => {
    const at = yesterdayNoon();
    const rows: Prisma.AuditLogEntryCreateManyInput[] = [
      {
        userId: a.userId,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: customerA,
      },
      {
        userId: a.userId,
        action: 'READ',
        entityType: 'Customer',
        entityId: customerA,
      },
      {
        userId: a.userId,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: customerA,
      },
      {
        userId: a.userId,
        action: 'LOGIN',
        entityType: 'User',
        entityId: a.userId,
      },
      {
        userId: a2.userId,
        action: 'CREATE',
        entityType: 'Complaint',
        entityId: 'c-1',
      },
      // What must never appear: a suspicion report, by anybody.
      {
        userId: a2.userId,
        action: 'CREATE',
        entityType: 'SuspicionReport',
        entityId: 's-1',
      },
      {
        userId: a2.userId,
        action: 'UPDATE',
        entityType: 'SuspicionReportDecision',
        entityId: 's-2',
      },
    ].map((row) => ({
      ...row,
      organizationId: OFFICE_A,
      occurredAt: at,
    })) as Prisma.AuditLogEntryCreateManyInput[];
    await rawPrisma.auditLogEntry.createMany({ data: rows });
    await rawPrisma.auditLogEntry.create({
      data: {
        organizationId: OFFICE_B,
        userId: b.userId,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: customerB,
        occurredAt: at,
      },
    });
  });

  it('without the code it is refused; with it, yesterday is the default and each employee’s acts are grouped by the record they touched', async () => {
    await get('/daily-activity-report', aLog).expect(403);
    const report = (await get('/daily-activity-report', a).expect(200))
      .body as Report;
    expect(report.date).toBe(iso(-1));
    expect(report.yesterday).toBe(iso(-1));
    const first = report.employees.find((e) => e.userId === a.userId)!;
    expect(first.name).not.toBeNull();
    expect(first.signIns).toBe(1);
    expect(first.records).toHaveLength(1);
    expect(first.records[0]).toMatchObject({
      entityType: 'Customer',
      entityId: customerA,
      recordName: `${FIXTURE} customer A`,
      total: 3,
    });
    expect(
      [...first.records[0].acts].sort((x, y) =>
        x.action.localeCompare(y.action),
      ),
    ).toEqual([
      { action: 'READ', count: 1 },
      { action: 'UPDATE', count: 2 },
    ]);
    expect(first.total).toBe(3);
  });

  it('⛔ NO TIPPING OFF: nothing about a suspicion report is in it — not the record, not the count — and nothing of office B', async () => {
    const res = await get('/daily-activity-report', a).expect(200);
    const report = res.body as Report;
    const text = JSON.stringify(report);
    expect(text).not.toContain('SuspicionReport');
    expect(text).not.toContain('s-1');
    expect(text).not.toContain(customerB);
    const second = report.employees.find((e) => e.userId === a2.userId)!;
    expect(second.records.map((r) => r.entityType)).toEqual(['Complaint']);
    expect(second.total).toBe(1);
    expect(report.totalActs).toBe(
      report.employees.reduce((n, e) => n + e.total, 0),
    );
    const other = (await get('/daily-activity-report', b).expect(200))
      .body as Report;
    expect(JSON.stringify(other)).not.toContain(customerA);
    expect(other.employees.map((e) => e.userId)).toEqual([b.userId]);
  });

  it('today is not over, so it is refused by name; an earlier day with nothing in it is an empty report, not an error', async () => {
    const res = await get(`/daily-activity-report?date=${today()}`, a);
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('DAILY_REPORT_DAY_NOT_OVER');
    const empty = (
      await get(`/daily-activity-report?date=${iso(-40)}`, a).expect(200)
    ).body as Report;
    expect(empty.employees).toEqual([]);
    expect(empty.totalActs).toBe(0);
  });

  it('reading the report is itself in the audit trail', async () => {
    const rows = await rawPrisma.auditLogEntry.count({
      where: { userId: a.userId, entityType: 'DailyActivityReport' },
    });
    expect(rows).toBeGreaterThanOrEqual(2);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('at the database — the eight tables of this module, as the non-owner role', () => {
  it.each(MODULE_12_TABLES)(
    '%s: row-level security is enabled AND forced, with a policy',
    async (table) => {
      const rows = await rawPrisma.$queryRawUnsafe<
        {
          relrowsecurity: boolean;
          relforcerowsecurity: boolean;
          policies: bigint;
        }[]
      >(
        `SELECT c.relrowsecurity, c.relforcerowsecurity,
                (SELECT count(*) FROM pg_policies p WHERE p.tablename = c.relname) AS policies
           FROM pg_class c WHERE c.relname = $1 AND c.relkind = 'r'`,
        table,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].relrowsecurity).toBe(true);
      expect(rows[0].relforcerowsecurity).toBe(true);
      expect(Number(rows[0].policies)).toBeGreaterThanOrEqual(1);
    },
  );

  it.each(MODULE_12_TABLES)(
    '%s: office A sees its own rows, office B sees none of them, and no office sees none',
    async (table) => {
      const count = `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_A}'`;
      const asA = await asAppRole(OFFICE_A, [count]);
      const asB = await asAppRole(OFFICE_B, [count]);
      const asNone = await asAppRole(null, [count]);
      expect(asA.error).toBeNull();
      expect(
        Number(asA.rows[0].n),
        `${table} has no row of office A to hide`,
      ).toBeGreaterThan(0);
      expect(Number(asB.rows[0]?.n ?? 0)).toBe(0);
      expect(
        asNone.error !== null || Number(asNone.rows[0]?.n ?? 0) === 0,
      ).toBe(true);
    },
  );

  it('⛔ office B cannot write a training course into office A', async () => {
    const employee = await rawPrisma.employee.findFirstOrThrow({
      where: { organizationId: OFFICE_A },
      select: { id: true },
    });
    const res = await asAppRole(OFFICE_B, [
      `INSERT INTO "TrainingCourse" ("id","organizationId","employeeId","kind","title","updatedAt")
       VALUES (gen_random_uuid(), '${OFFICE_A}', '${employee.id}', 'PROFESSIONAL', 'planted', now()) RETURNING "id"`,
    ]);
    expect(res.error).not.toBeNull();
  });
});
