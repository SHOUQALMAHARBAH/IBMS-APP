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
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { nationalNumber } from './utils/national-number';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';
import { RecordDeletionService } from '../src/modules/record-life/record-deletion.service';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 11 — WHAT IS DELETED AFTER SOME DAYS, AND THE NOTICE TWO OF THEM WAIT FOR.
 *
 *  - a co-brokerage paper attached to no agreement: seven days, told two days before (decision 233/2);
 *  - a medical report another one replaced: seven days, said on the day (decision 234, row 9);
 *  - a refused import row nobody corrected: thirty days, told two days before (decision 234, row 17).
 *
 * Each on both sides of its days, by moving the stored moment as the database's owner.
 */
const RUN = runTag();
const A = `zz-m11d-a-${RUN}`;
const B = `zz-m11d-b-${RUN}`;
const DAY_MS = 86_400_000;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let broker: Actor;
let holder: Actor; // co-brokerage.manage, uploads nothing
let reader: Actor; // co-brokerage.read only
let corrector: Actor; // customer-import.correct only
let other: Actor; // office B
let systemUserId: string;
let customerId: string;
let insurerId: string;

const ago = (days: number, minutes = 0) =>
  new Date(Date.now() - days * DAY_MS - minutes * 60_000);
const pdf = (marker: string) =>
  Buffer.from(`%PDF-1.4\n% ${marker} ${RUN}\n%%EOF\n`, 'latin1');
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}
const sweep = () =>
  app
    .get(OrgContextService)
    .runAs(A, () =>
      app.get(RecordDeletionService, { strict: false }).sweep(systemUserId),
    );

async function paper(marker: string, as: Actor = broker) {
  const res = await http()
    .post('/co-brokerage-agreements/papers')
    .set(bearer(as.accessToken))
    .field('customerId', customerId)
    .attach('file', pdf(marker), {
      filename: `${marker}.pdf`,
      contentType: 'application/pdf',
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const documentId = (res.body as { documentId: string }).documentId;
  const row = await rawPrisma.coBrokeragePaper.findUniqueOrThrow({
    where: { documentId },
  });
  return { id: row.id, documentId };
}
const uploaded = (id: string, at: Date) =>
  asOwner(
    `UPDATE "CoBrokeragePaper" SET "uploadedAt" = $2::timestamp WHERE "id" = $1`,
    id,
    at,
  );
const told = (id: string, at: Date) =>
  asOwner(
    `UPDATE "RecordDeletionNotice" SET "writtenAt" = $2::timestamp WHERE "coBrokeragePaperId" = $1 OR "importIssueId" = $1`,
    id,
    at,
  );
const noticeOf = (id: string) =>
  rawPrisma.recordDeletionNotice.findFirst({
    where: { OR: [{ coBrokeragePaperId: id }, { importIssueId: id }] },
  });
const bytesOf = async (documentId: string) =>
  (
    await rawPrisma.documentContent.findUniqueOrThrow({
      where: { documentId },
      select: { erasedAt: true },
    })
  ).erasedAt;
async function ask(kase: string, id: string) {
  const { rows, error } = await asAppRole(A, [
    `SELECT "erase_under_rule"('${kase}', '${id}') AS answer`,
  ]);
  if (error) throw new Error(error);
  return rows[0].answer;
}
interface Loose {
  days: number;
  mayAttach: boolean;
  items: { id: string; daysLeft: number; customerName: string }[];
}
interface BellItem {
  kind: string;
  count: number;
  href: string | null;
}
const bell = async (as: Actor, kind: string): Promise<BellItem | undefined> =>
  (
    (await http().get('/notifications').set(bearer(as.accessToken)).expect(200))
      .body as { items: BellItem[] }
  ).items.find((i) => i.kind === kind);
const loose = async (as: Actor): Promise<Loose> =>
  (
    await http()
      .get('/co-brokerage-agreements/papers/unattached')
      .set(bearer(as.accessToken))
      .expect(200)
  ).body as Loose;

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const all = [
    'co-brokerage.read',
    'co-brokerage.manage',
    'customer.create',
    'customer.read',
    'customer.disability.manage',
    'customer.360-view.read',
  ];
  const manage = await roleWith(A, 'M11D_ALL', all);
  broker = await userIn(app, A, manage, 'm11d-b');
  holder = await userIn(app, A, manage, 'm11d-h');
  reader = await userIn(
    app,
    A,
    await roleWith(A, 'M11D_READ', ['co-brokerage.read']),
    'm11d-r',
  );
  corrector = await userIn(
    app,
    A,
    await roleWith(A, 'M11D_CORRECT', ['customer-import.correct']),
    'm11d-c',
  );
  other = await userIn(app, B, await roleWith(B, 'M11D_ALL', all), 'm11d-o');
  for (const [org, by] of [
    [A, broker],
    [B, other],
  ] as const) {
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: org,
          createdByUserId: by.userId,
          effectiveFrom: ago(400),
        };
      }),
    });
  }
  systemUserId = (
    await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: A, email: SYSTEM_ACCOUNT.email },
    })
  ).id;
  customerId = (
    await rawPrisma.customer.create({
      data: {
        organizationId: A,
        customerType: 'CORPORATE',
        legalName: `شركة الأوراق ${RUN}`,
        ownerUserId: broker.userId,
      },
    })
  ).id;
  insurerId = await insurerIn(A, `شركة ${RUN}`, null);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('a co-brokerage paper attached to no agreement', () => {
  it('is listed for its uploader and for whoever may attach it, and for nobody else', async () => {
    const mine = await paper('listed');
    const seen = await loose(broker);
    expect(seen.days).toBe(7);
    expect(seen.items.find((p) => p.id === mine.id)).toMatchObject({
      customerName: `شركة الأوراق ${RUN}`,
      daysLeft: 7,
    });
    expect((await loose(holder)).items.map((p) => p.id)).toContain(mine.id);
    expect((await loose(reader)).items).toEqual([]);
    expect((await loose(other)).items).toEqual([]);
  });

  it('is told of on the fifth day and not a minute before', async () => {
    const early = await paper('early');
    const due = await paper('due');
    await uploaded(early.id, ago(5, -5));
    await uploaded(due.id, ago(5, 5));
    await sweep();
    expect(await noticeOf(early.id)).toBeNull();
    expect(await noticeOf(due.id)).toMatchObject({
      kind: 'CO_BROKERAGE_PAPER',
      notifiedUserId: broker.userId,
    });
    // The bell opens that very paper, and rings for its uploader alone.
    expect(await bell(broker, 'paper_deletion_near')).toMatchObject({
      count: 1,
      href: `/co-brokerage?tab=papers&paper=${due.id}`,
    });
    expect(await bell(holder, 'paper_deletion_near')).toBeUndefined();
  });

  it('is deleted after seven days AND two days after its notice — each side of both', async () => {
    const day6 = await paper('day6');
    const day7 = await paper('day7');
    const justTold = await paper('told-late');
    for (const p of [day6, day7, justTold]) await uploaded(p.id, ago(6));
    await sweep();
    await uploaded(day6.id, ago(7, -5));
    await told(day6.id, ago(3));
    await uploaded(day7.id, ago(7, 5));
    await told(day7.id, ago(2, 5));
    await uploaded(justTold.id, ago(30));
    // One hour short of the two days, on a paper a month old.
    await told(justTold.id, ago(2, -60));
    expect(await ask('CO_BROKERAGE_PAPER', day6.id)).toEqual({
      refused: 'NOT_DUE',
    });
    expect(await ask('CO_BROKERAGE_PAPER', justTold.id)).toEqual({
      refused: 'NOTICE_TOO_RECENT',
    });
    await sweep();
    expect(await bytesOf(day6.documentId)).toBeNull();
    expect(await bytesOf(justTold.documentId)).toBeNull();
    expect(await bytesOf(day7.documentId)).not.toBeNull();
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: {
        organizationId: A,
        entityType: 'CoBrokeragePaper',
        entityId: day7.id,
        action: 'DELETE',
      },
    });
    expect(audit.afterValue).toMatchObject({ documentId: day7.documentId });
    expect((await loose(broker)).items.map((p) => p.id)).not.toContain(day7.id);
    // The nightly job says it once.
    await sweep();
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: A, entityId: day7.id, action: 'DELETE' },
      }),
    ).toBe(1);
  });

  it('a scheduler that stood still for a month tells first, and deletes nothing that night', async () => {
    const old = await paper('scheduler');
    await uploaded(old.id, ago(40));
    expect(await ask('CO_BROKERAGE_PAPER', old.id)).toEqual({
      refused: 'NO_NOTICE',
    });
    await sweep();
    expect(await noticeOf(old.id)).not.toBeNull();
    expect(await bytesOf(old.documentId)).toBeNull();
  });

  it('goes to the holders when the uploader’s account is closed', async () => {
    const leaver = await userIn(
      app,
      A,
      await roleWith(A, 'M11D_LEAVER', [
        'co-brokerage.read',
        'co-brokerage.manage',
        'customer.all-owners.read',
      ]),
      'm11d-l',
    );
    const his = await paper('leaver', leaver);
    await uploaded(his.id, ago(6));
    await rawPrisma.user.update({
      where: { id: leaver.userId },
      data: { isActive: false },
    });
    await sweep();
    expect(await noticeOf(his.id)).toMatchObject({ notifiedUserId: null });
    expect(await bell(holder, 'paper_deletion_near')).toMatchObject({
      count: 1,
      href: `/co-brokerage?tab=papers&paper=${his.id}`,
    });
    expect(await bell(reader, 'paper_deletion_near')).toBeUndefined();
  });

  it('a colleague attaches it, and then no night touches it', async () => {
    const kept = await paper('attached');
    await uploaded(kept.id, ago(6));
    await sweep();
    const REASON = 'تصل من الطرف الآخر الأسبوع القادم';
    await http()
      .post('/co-brokerage-agreements')
      .set(bearer(holder.accessToken))
      .send({
        customerId,
        insurerId,
        subject: 'برنامج مشترك',
        otherBrokerName: 'وسيط آخر (وهمي)',
        licenseMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
        customerConsentDocumentId: kept.documentId,
      })
      .expect(201);
    await uploaded(kept.id, ago(60));
    await told(kept.id, ago(50));
    expect(await ask('CO_BROKERAGE_PAPER', kept.id)).toEqual({
      refused: 'ATTACHED',
    });
    await sweep();
    expect(await bytesOf(kept.documentId)).toBeNull();
    // And what was deleted is attached to nothing any more.
    const gone = await rawPrisma.coBrokeragePaper.findFirstOrThrow({
      where: { organizationId: A, deletedAt: { not: null } },
    });
    const res = await http()
      .post('/co-brokerage-agreements')
      .set(bearer(broker.accessToken))
      .send({
        customerId,
        insurerId,
        subject: 'برنامج مشترك',
        otherBrokerName: 'وسيط آخر (وهمي)',
        licenseMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
        customerConsentDocumentId: gone.documentId,
      });
    expect([res.status, codeOf(res)]).toEqual([
      422,
      'CO_BROKERAGE_PAPER_NOT_YOURS_TO_ATTACH',
    ]);
  });

  it('under a court hold it stays, whatever its age', async () => {
    const held = await paper('held');
    await uploaded(held.id, ago(6));
    await sweep();
    await uploaded(held.id, ago(30));
    await told(held.id, ago(20));
    const hold = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        customerId,
        scope: 'ملفّ العميل',
        reason: 'أمر قضائي',
        nextReviewDueAt: new Date(),
      },
    });
    expect(await ask('CO_BROKERAGE_PAPER', held.id)).toEqual({
      refused: 'COURT_HOLD',
    });
    await rawPrisma.legalHold.update({
      where: { id: hold.id },
      data: { releasedAt: new Date() },
    });
  });
});

describe('a medical report another one replaced', () => {
  it('goes after seven days, leaves an audit row, and the report in force is never touched', async () => {
    const made = await http()
      .post('/customers')
      .set(bearer(broker.accessToken))
      .send({
        customerType: 'INDIVIDUAL',
        givenName: 'سلمى',
        familyName: `تقرير${RUN}`,
        nationalId: nationalNumber('4567'),
        dateOfBirth: '1990-01-01',
        nationality: 'JO',
        contactPhone: '+962790000000',
        contactEmail: `m11d-${RUN}@example.test`,
        languagePreference: 'AR',
      })
      .expect(201);
    const id = (made.body as { id: string }).id;
    await http()
      .put(`/customers/${id}/disability`)
      .set(bearer(broker.accessToken))
      .send({
        answer: 'RECORDED',
        kinds: [{ kind: 'VISUAL', duration: 'PERMANENT' }],
      })
      .expect(200);
    const upload = async (marker: string, reason?: string) => {
      const req = http()
        .post(`/customers/${id}/disability/report`)
        .set(bearer(broker.accessToken));
      if (reason) void req.field('correctionReason', reason);
      const res = await req.attach('file', pdf(marker), 'report.pdf');
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    };
    await upload('first');
    await upload('second', 'التقرير الأول لغير هذا العميل');
    await upload('third', 'وصل تقرير أحدث من الثاني');
    const replaced = await rawPrisma.replacedMedicalReport.findMany({
      where: { customerId: id },
      orderBy: { replacedAt: 'asc' },
    });
    expect(replaced).toHaveLength(2);
    const [first, second] = replaced;
    const inForce = (
      await rawPrisma.customerDisability.findUniqueOrThrow({
        where: { customerId: id },
      })
    ).reportDocumentId!;
    const replacedAt = (rowId: string, at: Date) =>
      asOwner(
        `UPDATE "ReplacedMedicalReport" SET "replacedAt" = $2::timestamp WHERE "id" = $1`,
        rowId,
        at,
      );
    await replacedAt(first.id, ago(7, 5));
    await replacedAt(second.id, ago(7, -5));
    expect(await ask('MEDICAL_REPORT', second.id)).toEqual({
      refused: 'NOT_DUE',
    });
    await sweep();
    expect(await bytesOf(first.documentId)).not.toBeNull();
    expect(await bytesOf(second.documentId)).toBeNull();
    expect(await bytesOf(inForce)).toBeNull();
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: {
        organizationId: A,
        entityType: 'CustomerMedicalReport',
        entityId: first.documentId,
        action: 'DELETE',
      },
    });
    expect(audit.afterValue).toMatchObject({ replaced: true });
    // Put back in force by hand: the function still refuses it.
    await asOwner(
      `UPDATE "CustomerDisability" SET "reportDocumentId" = $2 WHERE "customerId" = $1`,
      id,
      second.documentId,
    );
    await replacedAt(second.id, ago(30));
    expect(await ask('MEDICAL_REPORT', second.id)).toEqual({
      refused: 'IN_FORCE',
    });
  });
});

describe('a refused import row nobody corrected', () => {
  it('is told of two days before, goes after thirty, and the counts of the report stay', async () => {
    const batch = async (startedDaysAgo: Date) => {
      const row = await rawPrisma.legacyImportBatch.create({
        data: {
          organizationId: A,
          actorUserId: broker.userId,
          fileName: 'عملاء.xlsx',
          startedAt: startedDaysAgo,
          finishedAt: startedDaysAgo,
          totalDataRows: 2,
          imported: 1,
          refused: 1,
          screened: 1,
          needsReview: 0,
        },
      });
      const issue = await rawPrisma.legacyImportIssue.create({
        data: {
          organizationId: A,
          batchId: row.id,
          lineNumber: 2,
          kind: 'BAD_DATA',
          detail: 'NATIONAL_ID',
          rowName: 'صف مرفوض',
          rowDataEnc: 'cells',
        },
      });
      return { batch: row.id, issue: issue.id };
    };
    const day27 = await batch(ago(28, -5));
    const day28 = await batch(ago(28, 5));
    await sweep();
    expect(await noticeOf(day27.issue)).toBeNull();
    expect(await noticeOf(day28.issue)).toMatchObject({
      kind: 'IMPORT_ROW',
      notifiedUserId: broker.userId,
    });
    const near = {
      count: 1,
      href: `/settings/customer-import/${day28.batch}`,
    };
    expect(await bell(broker, 'import_rows_deletion_near')).toMatchObject(near);
    expect(await bell(corrector, 'import_rows_deletion_near')).toMatchObject(
      near,
    );
    expect(await bell(holder, 'import_rows_deletion_near')).toBeUndefined();
    const started = (id: string, at: Date) =>
      asOwner(
        `UPDATE "LegacyImportBatch" SET "startedAt" = $2::timestamp WHERE "id" = $1`,
        id,
        at,
      );
    const cells = async (id: string) =>
      (await rawPrisma.legacyImportIssue.findUniqueOrThrow({ where: { id } }))
        .rowDataEnc !== null;
    // Two days after its notice and a few minutes short of thirty days.
    await told(day28.issue, ago(2, 5));
    await started(day28.batch, ago(30, -5));
    await sweep();
    expect(await cells(day28.issue)).toBe(true);
    // Thirty days, and the notice an hour short of its two.
    await started(day28.batch, ago(30, 5));
    await told(day28.issue, ago(2, -60));
    await sweep();
    expect(await cells(day28.issue)).toBe(true);
    await told(day28.issue, ago(2, 5));
    await sweep();
    const gone = await rawPrisma.legacyImportIssue.findUniqueOrThrow({
      where: { id: day28.issue },
    });
    expect(gone).toMatchObject({ rowDataEnc: null, rowName: null });
    expect(gone.cellsDeletedAt).not.toBeNull();
    expect(await bell(broker, 'import_rows_deletion_near')).toBeUndefined();
    expect(
      await rawPrisma.legacyImportBatch.findUniqueOrThrow({
        where: { id: day28.batch },
        select: { totalDataRows: true, imported: true, refused: true },
      }),
    ).toEqual({ totalDataRows: 2, imported: 1, refused: 1 });
  });
});

describe('the serial number of a customer', () => {
  it('twenty created at once in one office get twenty numbers in a row, and each office counts its own', async () => {
    const before = await rawPrisma.customer.count({
      where: { organizationId: A },
    });
    const make = (as: Actor, org: string, i: number) =>
      rawPrisma.customer.create({
        data: {
          organizationId: org,
          customerType: 'CORPORATE',
          legalName: `رقم ${i} ${RUN}`,
          ownerUserId: as.userId,
        },
        select: { customerNumber: true },
      });
    const many = await Promise.all(
      Array.from({ length: 20 }, (_, i) => make(broker, A, i)),
    );
    expect(many.map((c) => c.customerNumber).sort((x, y) => x - y)).toEqual(
      Array.from({ length: 20 }, (_, i) => before + 1 + i),
    );
    expect((await make(other, B, 1)).customerNumber).toBe(1);
  });

  it('is never changed, and never given again after its customer is gone', async () => {
    const last = await rawPrisma.customer.findFirstOrThrow({
      where: { organizationId: B },
      orderBy: { customerNumber: 'desc' },
    });
    await expect(
      rawPrisma.customer.update({
        where: { id: last.id },
        data: { customerNumber: 77 },
      }),
    ).rejects.toThrow(/number/i);
    await rawPrisma.customer.delete({ where: { id: last.id } });
    const next = await rawPrisma.customer.create({
      data: {
        organizationId: B,
        customerType: 'CORPORATE',
        legalName: `بعده ${RUN}`,
        ownerUserId: other.userId,
      },
    });
    expect(next.customerNumber).toBe(last.customerNumber + 1);
  });
});

describe('owner decision 137 rule أ — the office changes its days, and a paper keeps the days it was uploaded under', () => {
  it('the erasure, the nightly run and the screen all read the same link', async () => {
    const old = await paper('old-days');
    await uploaded(old.id, ago(6));
    await sweep();
    await uploaded(old.id, ago(8));
    await told(old.id, ago(3));
    // Seven days when it was uploaded; thirty from yesterday.
    await rawPrisma.slaPolicy.updateMany({
      where: {
        organizationId: A,
        processType: 'unattached_paper',
        status: 'ACTIVE',
      },
      data: { durationValue: 30, updatedByUserId: broker.userId },
    });
    await asOwner(
      `UPDATE "SlaPolicy" SET "effectiveTo" = $2::timestamp
        WHERE "organizationId" = $1 AND "processType" = 'unattached_paper' AND "status" = 'SUPERSEDED'`,
      A,
      ago(4),
    );
    const fresh = await paper('new-days');
    await uploaded(fresh.id, ago(3.5));
    const seen = await loose(broker);
    expect(seen.days).toBe(30);
    expect(seen.items.find((p) => p.id === old.id)?.daysLeft).toBe(0);
    expect(seen.items.find((p) => p.id === fresh.id)?.daysLeft).toBe(27);

    // One uploaded after the change, and told of long ago: eight days are not thirty.
    await asOwner(
      `INSERT INTO "RecordDeletionNotice" ("id", "organizationId", "kind", "coBrokeragePaperId", "writtenAt")
       VALUES (gen_random_uuid()::text, $1, 'CO_BROKERAGE_PAPER', $2, $3::timestamp)`,
      A,
      fresh.id,
      ago(3),
    );
    expect(await ask('CO_BROKERAGE_PAPER', fresh.id)).toEqual({
      refused: 'NOT_DUE',
    });
    await sweep();
    expect(await bytesOf(old.documentId)).not.toBeNull();
    expect(await bytesOf(fresh.documentId)).toBeNull();
  });
});
