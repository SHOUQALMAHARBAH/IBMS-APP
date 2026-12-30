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
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';
import { RecordDeletionService } from '../src/modules/record-life/record-deletion.service';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { UNSAVED_PAPER_RINGS_AFTER_MINUTES } from '../src/modules/paper/unsaved-paper.config';

/**
 * MODULE 8, OWNER DECISION 241/5 — A PAPER UPLOADED FOR A FORM AND NOT SAVED WITH IT.
 *
 * «إن لم يحفظها خلال سبعة أيام تُحذف، ويصله تنبيه قبل الحذف بيومين، كما في القرار ٢٣٣.»
 *
 * The side that must never move comes first: a paper that was filed, that a record names, or that a
 * kept draft names is refused by the case itself and left alone by the night. Then what is deleted,
 * on both sides of each of its days, by moving the stored moment as the database's owner.
 */
const RUN = runTag();
const A = `zz-m8p-a-${RUN}`;
const B = `zz-m8p-b-${RUN}`;
const DAY_MS = 86_400_000;
const FORM = '/customers/11111111-2222-3333-4444-555555555555?tab=documents';
const OTHER_FORM = '/documents?panel=version';

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let clerk: Actor; // uploads and files
let records: Actor; // reads the office's records, uploads nothing
let plain: Actor; // uploads, reads no records
let other: Actor; // office B
let systemUserId: string;
let customerId: string;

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
/** As the owner with every trigger still on; rolled back whatever happens. */
async function asOwnerKeepingTriggers(...statements: string[]): Promise<void> {
  await rawPrisma
    .$transaction(async (tx) => {
      for (const sql of statements) await tx.$executeRawUnsafe(sql);
      throw new Error('__rollback__');
    })
    .catch((err: unknown) => {
      if (err instanceof Error && err.message === '__rollback__') return;
      throw err;
    });
}
const sweep = () =>
  app
    .get(OrgContextService)
    .runAs(A, () =>
      app.get(RecordDeletionService, { strict: false }).sweep(systemUserId),
    );

/** One paper, sent the way the shared box sends it. `id` is the row's, `paperId` the document's. */
async function paper(
  marker: string,
  as: Actor = clerk,
  from: { formPath?: string; boxName?: string } | null = {
    formPath: FORM,
    boxName: 'paperId',
  },
) {
  let req = http().post('/papers').set(bearer(as.accessToken));
  if (from?.formPath) req = req.field('formPath', from.formPath);
  if (from?.boxName) req = req.field('boxName', from.boxName);
  const res = await req.attach('file', pdf(marker), {
    filename: `${marker}.pdf`,
    contentType: 'application/pdf',
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const paperId = (res.body as { id: string }).id;
  const row = await rawPrisma.unsavedPaper.findUniqueOrThrow({
    where: { paperId },
  });
  return { id: row.id, paperId };
}
const uploaded = (id: string, at: Date) =>
  asOwner(
    `UPDATE "UnsavedPaper" SET "uploadedAt" = $2::timestamp WHERE "id" = $1`,
    id,
    at,
  );
/** «مستندات بلا سجل» lists a paper sent by itself from its second day, by the document's own day. */
const listedSince = (paperIds: string[], at: Date) =>
  asOwner(
    `UPDATE "Document" SET "createdAt" = $2::timestamp WHERE "id" = ANY($1::text[])`,
    paperIds,
    at,
  );
const told = (id: string, at: Date) =>
  asOwner(
    `UPDATE "RecordDeletionNotice" SET "writtenAt" = $2::timestamp WHERE "unsavedPaperId" = $1`,
    id,
    at,
  );
/** A notice written long enough ago, on a paper old enough: everything the days ask for. */
async function oldAndTold(id: string) {
  await uploaded(id, ago(60));
  await asOwner(
    `INSERT INTO "RecordDeletionNotice" ("id", "organizationId", "kind", "unsavedPaperId", "writtenAt")
     VALUES (gen_random_uuid()::text, $2, 'UNSAVED_PAPER', $1, $3::timestamp)
     ON CONFLICT ("unsavedPaperId") DO UPDATE SET "writtenAt" = EXCLUDED."writtenAt"`,
    id,
    A,
    ago(50),
  );
}
const noticeOf = (id: string) =>
  rawPrisma.recordDeletionNotice.findFirst({ where: { unsavedPaperId: id } });
const rowOf = (id: string) =>
  rawPrisma.unsavedPaper.findUnique({ where: { id } });
const erasedAt = async (paperId: string) =>
  (
    await rawPrisma.documentContent.findUniqueOrThrow({
      where: { documentId: paperId },
      select: { erasedAt: true },
    })
  ).erasedAt;
async function ask(id: string, office = A) {
  const { rows, error } = await asAppRole(office, [
    `SELECT "erase_under_rule"('UNSAVED_PAPER', '${id}') AS answer`,
  ]);
  if (error) throw new Error(error);
  return rows[0].answer;
}
interface BellItem {
  kind: string;
  count: number;
  href: string | null;
}
const bellOf = async (as: Actor): Promise<BellItem[]> =>
  (
    (await http().get('/notifications').set(bearer(as.accessToken)).expect(200))
      .body as { items: BellItem[] }
  ).items.filter((i) => i.kind.startsWith('unsaved_paper_'));
interface Ownerless {
  id: string;
  unsavedPaper: { keptByDraft: boolean; daysLeft: number | null } | null;
}
const ownerless = async (): Promise<Ownerless[]> =>
  (
    await http()
      .get('/office-records/documents-without-an-owner')
      .set(bearer(records.accessToken))
      .expect(200)
  ).body as Ownerless[];
const fileOnCustomer = (paperId: string, as: Actor = clerk) =>
  http()
    .post(`/customers/${customerId}/documents`)
    .set(bearer(as.accessToken))
    .send({ paperId, classification: 'CONFIDENTIAL' });
const saveDraft = (paperIds: string[], as: Actor = clerk) =>
  http()
    .put('/customers/onboarding-draft')
    .set(bearer(as.accessToken))
    .send({
      customerType: 'INDIVIDUAL',
      step: 'documents',
      documents: paperIds.map((paperId) => ({
        paperId,
        fileName: 'paper.pdf',
        classification: 'CONFIDENTIAL',
      })),
    })
    .expect(200);

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const uploads = [
    'kyc.capture',
    'customer.create',
    'customer.read',
    'customer.360-view.read',
    'customer.all-owners.read',
  ];
  const role = await roleWith(A, 'M8P_CLERK', uploads);
  clerk = await userIn(app, A, role, 'm8p-c');
  plain = await userIn(app, A, role, 'm8p-p');
  records = await userIn(
    app,
    A,
    await roleWith(A, 'M8P_RECORDS', ['retention-schedule.read']),
    'm8p-r',
  );
  other = await userIn(
    app,
    B,
    await roleWith(B, 'M8P_CLERK', uploads),
    'm8p-o',
  );
  for (const [org, by] of [
    [A, clerk],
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
        legalName: `شركة الأوراق غير المحفوظة ${RUN}`,
        ownerUserId: clerk.userId,
      },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('⛔ a paper that was saved, that a record names or that a kept draft names is never touched', () => {
  it('a FILED paper: filing takes it off the list, and the case refuses one whose row was left behind', async () => {
    const filed = await paper('filed');
    const res = await fileOnCustomer(filed.paperId);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    // Filed is saved: the row went in the act that filed it.
    expect(await rowOf(filed.id)).toBeNull();
    expect(await ask(filed.id)).toEqual({ refused: 'NOT_FOUND' });

    // And were a row ever left on a filed paper, by an act that files some other way, it changes
    // nothing: the case reads the paper itself. Old enough and told long ago, on purpose.
    await asOwner(
      `INSERT INTO "UnsavedPaper" ("id", "organizationId", "paperId", "uploadedByUserId", "formPath", "boxName")
       VALUES ($1, $2, $3, $4, $5, 'paperId')`,
      filed.id,
      A,
      filed.paperId,
      clerk.userId,
      FORM,
    );
    await oldAndTold(filed.id);
    expect(await ask(filed.id)).toEqual({ refused: 'ATTACHED' });
    const night = await sweep();
    expect(night.unsavedPapersDeleted).toBe(0);
    expect(await erasedAt(filed.paperId)).toBeNull();
    expect((await rowOf(filed.id))?.deletedAt).toBeNull();
    // It rings for nobody either: it is not unsaved.
    expect(await bellOf(clerk)).toEqual([]);
  });

  it('a paper a RECORD names: refused, never told about, never emptied', async () => {
    const named = await paper('named');
    // Unfiled still, and a record of the office names it in one of its own «…DocumentId» columns.
    await rawPrisma.replacedMedicalReport.create({
      data: {
        organizationId: A,
        customerId,
        documentId: named.paperId,
        replacedByUserId: clerk.userId,
      },
    });
    await oldAndTold(named.id);
    expect(await ask(named.id)).toEqual({ refused: 'ATTACHED' });
    await sweep();
    expect(await erasedAt(named.paperId)).toBeNull();
    expect((await rowOf(named.id))?.deletedAt).toBeNull();

    // A newer version that stands on it names it too, by a foreign key and not by such a column.
    const base = await paper('version-base');
    await rawPrisma.document.create({
      data: {
        organizationId: A,
        category: 'OTHER',
        classification: 'CONFIDENTIAL',
        fileName: 'next.pdf',
        storageRef: 'db:documentContent/none',
        uploadedByUserId: clerk.userId,
        previousVersionId: base.paperId,
        versionNumber: 2,
      },
    });
    await oldAndTold(base.id);
    expect(await ask(base.id)).toEqual({ refused: 'ATTACHED' });
    await sweep();
    expect(await erasedAt(base.paperId)).toBeNull();
  });

  it('a paper a KEPT DRAFT names: refused for as long as the draft names it, whatever its age', async () => {
    const kept = await paper('kept');
    const dropped = await paper('dropped');
    await saveDraft([kept.paperId, dropped.paperId]);
    const draft = await rawPrisma.customerOnboardingDraft.findFirstOrThrow({
      where: { organizationId: A, createdByUserId: clerk.userId },
    });
    expect((await rowOf(kept.id))?.keptByDraftId).toBe(draft.id);
    await oldAndTold(kept.id);
    await uploaded(dropped.id, ago(60));
    expect(await ask(kept.id)).toEqual({ refused: 'ATTACHED' });
    const night = await sweep();
    expect(night).toMatchObject({ noticesWritten: 0, unsavedPapersDeleted: 0 });
    expect(await erasedAt(kept.paperId)).toBeNull();
    // Kept by a draft is not «unsaved»: no bell, and the office's list says why it has no day.
    expect(await bellOf(clerk)).toEqual([]);
    await listedSince([kept.paperId], ago(3));
    expect(
      (await ownerless()).find((d) => d.id === kept.paperId),
    ).toMatchObject({ unsavedPaper: { keptByDraft: true, daysLeft: null } });

    // Another person's draft cannot keep a paper that is not his.
    await saveDraft([kept.paperId], plain);
    expect((await rowOf(kept.id))?.keptByDraftId).toBe(draft.id);

    // The draft is saved again without one of them: that one is on its own seven days again, and is
    // TOLD first. The other stays kept.
    await saveDraft([kept.paperId]);
    expect((await rowOf(dropped.id))?.keptByDraftId).toBeNull();
    expect((await rowOf(kept.id))?.keptByDraftId).toBe(draft.id);
    const next = await sweep();
    expect(next).toMatchObject({ noticesWritten: 1, unsavedPapersDeleted: 0 });
    expect(await noticeOf(dropped.id)).toMatchObject({ kind: 'UNSAVED_PAPER' });
    expect(await erasedAt(dropped.paperId)).toBeNull();

    // The draft is discarded: its papers go with it by the uploader's own act, rows and all.
    await http()
      .delete('/customers/onboarding-draft')
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(await rowOf(kept.id)).toBeNull();
    expect(
      await rawPrisma.document.count({ where: { id: kept.paperId } }),
    ).toBe(0);
    await http()
      .delete(`/papers/${dropped.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(await noticeOf(dropped.id)).toBeNull();
  });

  it('a draft that goes by another way stops naming its papers, and the days start to count again', async () => {
    const paperOfDraft = await paper('draft-gone', plain);
    await saveDraft([paperOfDraft.paperId], plain);
    expect((await rowOf(paperOfDraft.id))?.keptByDraftId).not.toBeNull();
    await rawPrisma.customerOnboardingDraft.deleteMany({
      where: { organizationId: A, createdByUserId: plain.userId },
    });
    expect((await rowOf(paperOfDraft.id))?.keptByDraftId).toBeNull();
    await http()
      .delete(`/papers/${paperOfDraft.paperId}`)
      .set(bearer(plain.accessToken))
      .expect(200);
  });
});

describe('the upload says where the paper came from, and nothing personal', () => {
  it('keeps the form and the box; the database stamps the moment itself', async () => {
    const before = Date.now();
    const sent = await paper('address');
    const row = await rowOf(sent.id);
    expect(row).toMatchObject({
      organizationId: A,
      uploadedByUserId: clerk.userId,
      formPath: FORM,
      boxName: 'paperId',
      keptByDraftId: null,
      deletedAt: null,
    });
    expect(Math.abs(row!.uploadedAt.getTime() - before)).toBeLessThan(60_000);
    // Not the caller's to move, and nothing but the kept-draft mark changes.
    await expect(
      rawPrisma.unsavedPaper.update({
        where: { id: sent.id },
        data: { uploadedAt: ago(30) },
      }),
    ).rejects.toThrow(/only whether a kept draft names it/);
    // The moment has its own keeper too, for a writer the first one lets through.
    await expect(
      asOwnerKeepingTriggers(
        `ALTER TABLE "UnsavedPaper" DISABLE TRIGGER "UnsavedPaper_guard"`,
        `UPDATE "UnsavedPaper" SET "uploadedAt" = now() - interval '30 days' WHERE "id" = '${sent.id}'`,
      ),
    ).rejects.toThrow(/database's own moment/);
    await expect(
      rawPrisma.unsavedPaper.update({
        where: { id: sent.id },
        data: { deletedAt: new Date() },
      }),
    ).rejects.toThrow(/only whether a kept draft names it/);
    await http()
      .delete(`/papers/${sent.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(await rowOf(sent.id)).toBeNull();
  });

  it.each([
    ['a name in the query', '/customers?q=أحمد'],
    ['a national number', '/customers?q=9871234567'],
    ['a telephone in the path', '/customers/0791234567'],
    ['an e-mail', '/customers?q=a@b.jo'],
    ['another site', '//evil.example/x'],
    ['a full address', 'https://evil.example/x'],
    ['a space', '/customers?q=ahmad ali'],
  ])(
    '⛔ refuses %s as the form’s address, and stores no paper',
    async (_what, formPath) => {
      const before = await rawPrisma.document.count({
        where: { organizationId: A },
      });
      const res = await http()
        .post('/papers')
        .set(bearer(clerk.accessToken))
        .field('formPath', formPath)
        .field('boxName', 'paperId')
        .attach('file', pdf('refused'), {
          filename: 'refused.pdf',
          contentType: 'application/pdf',
        });
      expect(res.status, JSON.stringify(res.body)).toBe(400);
      expect(
        await rawPrisma.document.count({ where: { organizationId: A } }),
      ).toBe(before);
    },
  );

  it('a paper sent with no address is on the list all the same', async () => {
    const bare = await paper('bare', clerk, null);
    expect(await rowOf(bare.id)).toMatchObject({
      formPath: null,
      boxName: null,
    });
    await http()
      .delete(`/papers/${bare.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
  });
});

describe('the work was cut off: the bell opens the same form with the paper in it', () => {
  it('does not ring while the form may still be open, then rings ONCE for a form, not once for a paper', async () => {
    const [one, two] = [await paper('cut-1'), await paper('cut-2')];
    const elsewhere = await paper('cut-3', clerk, {
      formPath: OTHER_FORM,
      boxName: 'paperId',
    });
    expect(await bellOf(clerk)).toEqual([]);
    // One minute short of the wait, then one minute past it.
    for (const p of [one, two, elsewhere])
      await uploaded(p.id, ago(0, UNSAVED_PAPER_RINGS_AFTER_MINUTES - 1));
    expect(await bellOf(clerk)).toEqual([]);
    for (const p of [one, two, elsewhere])
      await uploaded(p.id, ago(0, UNSAVED_PAPER_RINGS_AFTER_MINUTES + 1));
    await uploaded(two.id, ago(0, UNSAVED_PAPER_RINGS_AFTER_MINUTES + 2));
    const items = await bellOf(clerk);
    expect(items).toHaveLength(2);
    expect(items).toContainEqual({
      kind: 'unsaved_paper_waiting',
      count: 2,
      severity: 'action',
      href: `${FORM}&unsavedPaper=${two.paperId}&unsavedPaper=${one.paperId}`,
    });
    expect(items).toContainEqual({
      kind: 'unsaved_paper_waiting',
      count: 1,
      severity: 'action',
      href: `${OTHER_FORM}&unsavedPaper=${elsewhere.paperId}`,
    });
    // Nobody else's bell, in the office or out of it.
    expect(await bellOf(plain)).toEqual([]);
    expect(await bellOf(records)).toEqual([]);
    expect(await bellOf(other)).toEqual([]);

    // The form opened from the bell asks which of them still wait, and in which box each was chosen.
    const asked = await http()
      .get('/papers/unsaved')
      .query({ ids: [one.paperId, two.paperId, 'no-such-paper'] })
      .set(bearer(clerk.accessToken))
      .expect(200);
    const answer = asked.body as {
      waiting: { id: string; fileName: string; boxName: string | null }[];
      gone: string[];
    };
    expect(answer.gone).toEqual(['no-such-paper']);
    expect(
      [...answer.waiting].sort((a, b) => a.fileName.localeCompare(b.fileName)),
    ).toEqual([
      { id: one.paperId, fileName: 'cut-1.pdf', boxName: 'paperId' },
      { id: two.paperId, fileName: 'cut-2.pdf', boxName: 'paperId' },
    ]);
    // Somebody else's paper is simply «gone» to whoever asks: a colleague, or another office.
    for (const asker of [plain, other]) {
      const theirs = await http()
        .get('/papers/unsaved')
        .query({ ids: [one.paperId] })
        .set(bearer(asker.accessToken))
        .expect(200);
      expect(theirs.body).toEqual({ waiting: [], gone: [one.paperId] });
    }

    // «استعملها»: saved with the form, it leaves the bell. «احذفها»: removed, it leaves too.
    expect((await fileOnCustomer(one.paperId)).status).toBe(201);
    await http()
      .delete(`/papers/${two.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
    await http()
      .delete(`/papers/${elsewhere.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(await bellOf(clerk)).toEqual([]);
    const after = await http()
      .get('/papers/unsaved')
      .query({ ids: [one.paperId, two.paperId] })
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(after.body).toEqual({
      waiting: [],
      gone: [one.paperId, two.paperId],
    });
  });
});

describe('seven days, and a notice two days before', () => {
  it('is told of on the fifth day and not a minute before', async () => {
    const early = await paper('early');
    const due = await paper('due', clerk, {
      formPath: OTHER_FORM,
      boxName: 'paperId',
    });
    await uploaded(early.id, ago(5, -5));
    await uploaded(due.id, ago(5, 5));
    await sweep();
    expect(await noticeOf(early.id)).toBeNull();
    expect(await noticeOf(due.id)).toMatchObject({
      kind: 'UNSAVED_PAPER',
      notifiedUserId: clerk.userId,
    });
    // The bell says which form, and opens it with the paper; the other form only waits.
    const items = await bellOf(clerk);
    expect(items).toContainEqual({
      kind: 'unsaved_paper_deletion_near',
      count: 1,
      severity: 'action',
      href: `${OTHER_FORM}&unsavedPaper=${due.paperId}`,
    });
    expect(items).toContainEqual({
      kind: 'unsaved_paper_waiting',
      count: 1,
      severity: 'action',
      href: `${FORM}&unsavedPaper=${early.paperId}`,
    });
    // The office's list says how many days each has: two from the notice, and two for the one not
    // told yet, whose notice cannot be older than tonight's.
    await listedSince([early.paperId, due.paperId], ago(5));
    const listed = await ownerless();
    expect(listed.find((d) => d.id === due.paperId)?.unsavedPaper).toEqual({
      keptByDraft: false,
      daysLeft: 2,
    });
    expect(listed.find((d) => d.id === early.paperId)?.unsavedPaper).toEqual({
      keptByDraft: false,
      daysLeft: 3,
    });
    for (const p of [early, due])
      await http()
        .delete(`/papers/${p.paperId}`)
        .set(bearer(clerk.accessToken))
        .expect(200);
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
    expect(await ask(day6.id)).toEqual({ refused: 'NOT_DUE' });
    expect(await ask(justTold.id)).toEqual({ refused: 'NOTICE_TOO_RECENT' });
    // Another office is told that there is no such paper, and nothing else.
    expect(await ask(day7.id, B)).toEqual({ refused: 'NOT_FOUND' });
    const night = await sweep();
    expect(night.unsavedPapersDeleted).toBe(1);
    expect(await erasedAt(day6.paperId)).toBeNull();
    expect(await erasedAt(justTold.paperId)).toBeNull();
    expect(await erasedAt(day7.paperId)).not.toBeNull();
    expect((await rowOf(day7.id))?.deletedAt).not.toBeNull();
    expect(
      await rawPrisma.erasedRecord.count({
        where: {
          organizationId: A,
          kind: 'UNSAVED_PAPER',
          recordId: day7.paperId,
        },
      }),
    ).toBe(1);
    // The file's name went with its bytes, and the trail names the record without a word of it.
    const document = await rawPrisma.document.findUniqueOrThrow({
      where: { id: day7.paperId },
    });
    expect(document.fileName).not.toContain('day7');
    const audit = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: {
        organizationId: A,
        entityType: 'UnsavedPaper',
        entityId: day7.id,
        action: 'DELETE',
      },
    });
    expect(audit.afterValue).toMatchObject({
      documentId: day7.paperId,
      unsaved: true,
    });
    expect(JSON.stringify(audit)).not.toContain('day7.pdf');

    // What was deleted is usable by nobody: not offered, not filed, not removed a second time.
    const asked = await http()
      .get('/papers/unsaved')
      .query({ ids: [day7.paperId] })
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(asked.body).toEqual({ waiting: [], gone: [day7.paperId] });
    const filing = await fileOnCustomer(day7.paperId);
    expect([filing.status, codeOf(filing)]).toEqual([
      422,
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
    ]);
    await expect(
      rawPrisma.document.update({
        where: { id: day7.paperId },
        data: { category: 'CUSTOMER_PAPER', customerId },
      }),
    ).rejects.toThrow(/deleted for having stayed unsaved/);
    const removal = await http()
      .delete(`/papers/${day7.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
    expect(removal.body).toEqual({ removed: 0 });
    expect((await rowOf(day7.id))?.deletedAt).not.toBeNull();
    await expect(
      rawPrisma.unsavedPaper.delete({ where: { id: day7.id } }),
    ).rejects.toThrow(/stays on the record/);
    // It left the bell, and it is not listed among the documents that belong to nothing.
    expect(
      (await bellOf(clerk)).some((i) => i.href?.includes(day7.paperId)),
    ).toBe(false);
    await listedSince([day6.paperId, day7.paperId], ago(8));
    const listed = (await ownerless()).map((d) => d.id);
    expect(listed).toContain(day6.paperId);
    expect(listed).not.toContain(day7.paperId);

    // The nightly job says it once.
    await sweep();
    expect(
      await rawPrisma.auditLogEntry.count({
        where: { organizationId: A, entityId: day7.id, action: 'DELETE' },
      }),
    ).toBe(1);
    expect(await ask(day7.id)).toEqual({ refused: 'ALREADY_DONE' });
    for (const p of [day6, justTold])
      await http()
        .delete(`/papers/${p.paperId}`)
        .set(bearer(clerk.accessToken))
        .expect(200);
  });

  it('no notice written, no deletion: a scheduler that stood still for a month tells first', async () => {
    const old = await paper('scheduler');
    await uploaded(old.id, ago(40));
    expect(await ask(old.id)).toEqual({ refused: 'NO_NOTICE' });
    const night = await sweep();
    expect(night).toMatchObject({ noticesWritten: 1, unsavedPapersDeleted: 0 });
    expect(await noticeOf(old.id)).not.toBeNull();
    expect(await erasedAt(old.paperId)).toBeNull();
    // The night after is still too soon; two days later it goes.
    expect((await sweep()).unsavedPapersDeleted).toBe(0);
    expect(
      (await ownerless()).find((d) => d.id === old.paperId)?.unsavedPaper,
    ).toBeUndefined(); // listed from its second day: `Document.createdAt` is still today's
    await told(old.id, ago(2, 5));
    expect((await sweep()).unsavedPapersDeleted).toBe(1);
    expect(await erasedAt(old.paperId)).not.toBeNull();
  });

  it('under an order of a court it stays, whatever its age', async () => {
    const held = await paper('held');
    await oldAndTold(held.id);
    // An order on a kind that holds no customer's paper stops nothing.
    const trail = await rawPrisma.retentionScheduleItem.create({
      data: {
        organizationId: A,
        recordCategory: 'AuditLogEntry',
        legalBasis: 'اختبار',
      },
    });
    const beside = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        retentionScheduleItemId: trail.id,
        scope: 'سجل التدقيق',
        reason: 'أمر قضائي',
        nextReviewDueAt: new Date(),
      },
    });
    expect(await ask(held.id)).toEqual({
      erased: true,
      documentId: held.paperId,
    });
    // An order on a person does: nobody knows yet whose paper this is.
    const hold = await rawPrisma.legalHold.create({
      data: {
        organizationId: A,
        customerId,
        scope: 'ملفّ العميل',
        reason: 'أمر قضائي',
        nextReviewDueAt: new Date(),
      },
    });
    expect(await ask(held.id)).toEqual({ refused: 'COURT_HOLD' });
    expect((await sweep()).unsavedPapersDeleted).toBe(0);
    expect(await erasedAt(held.paperId)).toBeNull();
    // Another office's order stops nothing here.
    await rawPrisma.legalHold.updateMany({
      where: { id: { in: [hold.id, beside.id] } },
      data: { releasedAt: new Date() },
    });
    expect((await sweep()).unsavedPapersDeleted).toBe(1);
  });

  it('an uploader whose account is closed: told to whoever reads the office’s records, and deleted on its day', async () => {
    const leaver = await userIn(
      app,
      A,
      await roleWith(A, 'M8P_LEAVER', ['kyc.capture']),
      'm8p-l',
    );
    const his = await paper('leaver', leaver);
    await uploaded(his.id, ago(6));
    await rawPrisma.user.update({
      where: { id: leaver.userId },
      data: { isActive: false },
    });
    // Not told about yet: it rings for nobody.
    expect(await bellOf(records)).toEqual([]);
    await sweep();
    expect(await noticeOf(his.id)).toMatchObject({ notifiedUserId: null });
    expect(await bellOf(records)).toEqual([
      {
        kind: 'unsaved_paper_deletion_near',
        count: 1,
        severity: 'warning',
        href: '/office-records?tab=ownerless',
      },
    ]);
    // A colleague who reads no records is not told: he could not save it either.
    expect(await bellOf(plain)).toEqual([]);
    await uploaded(his.id, ago(7, 5));
    await told(his.id, ago(2, 5));
    expect((await sweep()).unsavedPapersDeleted).toBe(1);
    expect(await erasedAt(his.paperId)).not.toBeNull();
    expect(await bellOf(records)).toEqual([]);
  });
});

describe('one office never sees another’s', () => {
  it('the api’s own role reads none of office A’s rows as office B, and writes none into it', async () => {
    const mine = await paper('isolation');
    const seen = await asAppRole(B, [
      `SELECT count(*)::int AS n FROM "UnsavedPaper" WHERE "id" = '${mine.id}'`,
    ]);
    expect(seen).toEqual({ rows: [{ n: 0 }], error: null });
    const planted = await asAppRole(B, [
      `INSERT INTO "UnsavedPaper" ("id", "organizationId", "paperId", "uploadedByUserId")
       VALUES (gen_random_uuid()::text, '${A}', 'planted-${RUN}', '${other.userId}') RETURNING "id"`,
    ]);
    expect(planted.error).toMatch(/row-level security/);
    const own = await asAppRole(A, [
      `SELECT count(*)::int AS n FROM "UnsavedPaper" WHERE "id" = '${mine.id}'`,
    ]);
    expect(own).toEqual({ rows: [{ n: 1 }], error: null });
    await http()
      .delete(`/papers/${mine.paperId}`)
      .set(bearer(clerk.accessToken))
      .expect(200);
  });
});
