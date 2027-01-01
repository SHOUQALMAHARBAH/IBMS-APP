import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { RecordLifeScheduler } from '../src/modules/pdpl/record-life.scheduler';
import { OrganizationRepository } from '../src/repositories/organization.repository';

/**
 * MODULE 17, LEFT FROM MODULE 19 (OWNER DECISION 247/25) — A COMPANY'S UNSAVED PAPER.
 *
 * «تذكير، ثم حذف بعد سبعة أيام بتنبيه قبلها بيومين، كما عند المكتب.» The night is the platform's own job,
 * run whole: until now it passed the companies by, so a paper chosen and never saved stayed for good.
 */
const RUN = runTag();
const COMPANY = `zz-m17u-c-${RUN}`;
const OFFICE = `zz-m17u-o-${RUN}`;
const FORM = '/company-gate?pane=policies';
const DAY_MS = 86_400_000;

let app: INestApplication<App>;
let clerk: Actor;
const ago = (days: number, minutes = 0) =>
  new Date(Date.now() - days * DAY_MS - minutes * 60_000);

async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}
async function paper(name: string) {
  const res = await request(app.getHttpServer())
    .post('/papers')
    .set(bearer(clerk.accessToken))
    .field('formPath', FORM)
    .field('boxName', 'noticeFile')
    .attach('file', Buffer.from(`%PDF-1.4\n% ${name} ${RUN}\n%%EOF\n`), {
      filename: `${name}.pdf`,
      contentType: 'application/pdf',
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const paperId = (res.body as { id: string }).id;
  return rawPrisma.unsavedPaper.findUniqueOrThrow({ where: { paperId } });
}
const uploaded = (id: string, at: Date) =>
  asOwner(
    `UPDATE "UnsavedPaper" SET "uploadedAt" = $2::timestamp WHERE "id" = $1`,
    id,
    at,
  );
const told = (id: string, at: Date) =>
  asOwner(
    `UPDATE "RecordDeletionNotice" SET "writtenAt" = $2::timestamp WHERE "unsavedPaperId" = $1`,
    id,
    at,
  );
const noticeOf = (id: string) =>
  rawPrisma.recordDeletionNotice.findFirst({ where: { unsavedPaperId: id } });
const erasedAt = async (paperId: string) =>
  (
    await rawPrisma.documentContent.findUniqueOrThrow({
      where: { documentId: paperId },
      select: { erasedAt: true },
    })
  ).erasedAt;
const bell = async () =>
  (
    (
      await request(app.getHttpServer())
        .get('/notifications')
        .set(bearer(clerk.accessToken))
        .expect(200)
    ).body as { items: { kind: string; href: string | null }[] }
  ).items.filter((i) => i.kind.startsWith('unsaved_paper_'));
/** The platform's night, for this file's two organizations only: the database is shared. */
async function night() {
  const mine = await rawPrisma.organization.findMany({
    where: { id: { in: [COMPANY, OFFICE] } },
  });
  const spy = vi
    .spyOn(app.get(OrganizationRepository, { strict: false }), 'findActive')
    .mockResolvedValue(mine);
  await app.get(RecordLifeScheduler, { strict: false }).runSweep();
  spy.mockRestore();
}

beforeAll(async () => {
  app = await createTestApp();
  const company = await standUpCompany(COMPANY, 'شركة تجريبية', COMPANY);
  await standUpOffice(OFFICE, OFFICE);
  clerk = await userIn(app, COMPANY, company.roleId, 'm17u');
}, 120_000);

afterAll(async () => {
  await removeGateFixture([COMPANY, OFFICE]);
  await app?.close();
}, 120_000);

describe('a paper a company uploaded and never saved', () => {
  it('is reminded of, told about two days before, and deleted after seven days — not a day sooner', async () => {
    const young = await paper('young');
    const old = await paper('old');
    await uploaded(young.id, ago(4, 60 * 23));
    await uploaded(old.id, ago(5, 5));
    // The reminder: the form is closed and the paper waits in it.
    expect(await bell()).toMatchObject([
      {
        kind: 'unsaved_paper_waiting',
        href: expect.stringContaining('unsavedPaper=') as string,
      },
    ]);

    await night();
    expect(await noticeOf(young.id)).toBeNull();
    expect(await noticeOf(old.id)).toMatchObject({
      notifiedUserId: clerk.userId,
    });
    expect(await erasedAt(old.paperId)).toBeNull();
    expect((await bell()).map((i) => i.kind)).toContain(
      'unsaved_paper_deletion_near',
    );

    // Seven days on, told one day ago: it stays. Told two days ago: it goes.
    await uploaded(old.id, ago(8));
    await told(old.id, ago(1, 60 * 23));
    await night();
    expect(await erasedAt(old.paperId)).toBeNull();
    await told(old.id, ago(2, 5));
    await night();
    expect(await erasedAt(old.paperId)).not.toBeNull();
    expect(
      await rawPrisma.auditLogEntry.count({
        where: {
          organizationId: COMPANY,
          entityType: 'UnsavedPaper',
          entityId: old.id,
          action: 'DELETE',
        },
      }),
    ).toBe(1);
    expect(await erasedAt(young.paperId)).toBeNull();
  });

  it('⛔ one that waits with a colleague for his confirmation is not «unsaved»', async () => {
    const waiting = await paper('waiting');
    await asOwner(
      `INSERT INTO "CompanyChangeDraft"
         ("id", "organizationId", "gatePolicyId", "form", "paperDocumentId", "preparedByUserId", "preparedByName", "preparedAt", "state")
       VALUES (gen_random_uuid()::text, $1, $2, '{}'::jsonb, $3, $4, 'موظف', now(), 'WAITING')`,
      COMPANY,
      `none-${RUN}`,
      waiting.paperId,
      clerk.userId,
    );
    await uploaded(waiting.id, ago(30));
    await night();
    await night();
    expect(await noticeOf(waiting.id)).toBeNull();
    const { rows, error } = await asAppRole(COMPANY, [
      `SELECT "erase_under_rule"('UNSAVED_PAPER', '${waiting.id}') AS answer`,
    ]);
    expect(error).toBeNull();
    expect(rows[0].answer).toEqual({ refused: 'ATTACHED' });
    await asOwner(
      `DELETE FROM "CompanyChangeDraft" WHERE "organizationId" = $1`,
      COMPANY,
    );
  });
});
