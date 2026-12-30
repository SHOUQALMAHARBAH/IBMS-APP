import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { RoleName } from '@ibms/db';
import { PAPER_PDF, uploadPaper } from './paper-fixture';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { nationalNumber } from './utils/national-number';
import { createTestApp } from './utils/test-app';
import { freshTotp } from './utils/totp';

/**
 * WALK 3, PART 2, ROW 1 — a customer's paper is UPLOADED, encrypted, and opened from his file.
 */
const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const run = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const NOT_USABLE = 'PAPER_NOT_UPLOADED_OR_ALREADY_FILED';

interface Person {
  token: string;
  id: string;
}

let app: INestApplication<App>;
let sales: Person;
let other: Person;
let auditor: Person;
let compliance: Person;

async function login(label: string, role: RoleName): Promise<Person> {
  const email = `${label}-${run()}@ibms.test`;
  const server = app.getHttpServer();
  await request(server)
    .post('/auth/signup')
    .send({ fullName: `Paper ${label}`, email, password: PASSWORD })
    .expect(201);
  const session = (
    await request(server)
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200)
  ).body as { accessToken: string; user: { id: string } };
  const auth = { Authorization: `Bearer ${session.accessToken}` };
  const enroll = (
    await request(server).post('/auth/mfa/totp/enroll').set(auth).expect(201)
  ).body as { credentialId: string; otpAuthUri: string };
  const secret = /[?&]secret=([^&]+)/.exec(enroll.otpAuthUri)![1];
  await request(server)
    .post('/auth/mfa/totp/enroll/verify')
    .set(auth)
    .send({ credentialId: enroll.credentialId, code: await freshTotp(secret) })
    .expect(200);
  const r = await ensureRole(role);
  await prisma.userRoleAssignment.create({
    data: { userId: session.user.id, roleId: r.id },
  });
  return { token: session.accessToken, id: session.user.id };
}

async function call<T = { code?: string }>(
  method: 'get' | 'post' | 'put' | 'delete',
  path: string,
  person: Person,
  status: number,
  body?: object,
): Promise<T> {
  const res = await request(app.getHttpServer())
    [method](path)
    .set({ Authorization: `Bearer ${person.token}` })
    .send(body);
  expect(res.status, `${method} ${path} → ${JSON.stringify(res.body)}`).toBe(
    status,
  );
  return res.body as T;
}

async function send(person: Person, bytes: Buffer | null, name = 'paper.pdf') {
  const req = request(app.getHttpServer())
    .post('/papers')
    .set({ Authorization: `Bearer ${person.token}` });
  return bytes === null ? req : req.attach('file', bytes, name);
}

async function customer(): Promise<string> {
  const { id } = await call<{ id: string }>('post', '/customers', sales, 201, {
    customerType: 'INDIVIDUAL',
    givenName: 'سلمى',
    familyName: `أوراق${run()}`,
    nationalId: nationalNumber(),
    dateOfBirth: '1990-01-01',
    nationality: 'JO',
    contactPhone: '+962790000000',
    contactEmail: `p-${run()}@example.test`,
    languagePreference: 'AR',
  });
  return id;
}

/** A paper of the file that is not an identity paper, unless the test says which it is. */
const file = (paperId: string, kind: string | null = 'OTHER') => ({
  classification: 'HIGHLY_CONFIDENTIAL',
  paperId,
  ...(kind === null ? {} : { kind }),
});
/** The same read over POST, with the written reason in the body. */
const reveal = (path: string, person: Person, body: object) =>
  request(app.getHttpServer())
    .post(path)
    .set({ Authorization: `Bearer ${person.token}` })
    .send(body)
    .buffer(true)
    .parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', (part: Buffer) => parts.push(part));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
const refusedAs = (res: { status: number; body: unknown }) => [
  res.status,
  (JSON.parse((res.body as Buffer).toString('utf8')) as { code?: string }).code,
];
const readings = (documentId: string, userId: string) =>
  prisma.auditLogEntry.findMany({
    where: { entityId: documentId, action: 'READ', userId },
  });
const read = (path: string, person: Person) =>
  request(app.getHttpServer())
    .get(path)
    .set({ Authorization: `Bearer ${person.token}` })
    .buffer(true)
    .parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', (part: Buffer) => parts.push(part));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
const exists = (id: string) => prisma.document.count({ where: { id } });

beforeAll(async () => {
  app = await createTestApp();
  sales = await login('paper-sales', 'SALES_RELATIONSHIP_OFFICER');
  other = await login('paper-other', 'SALES_RELATIONSHIP_OFFICER');
  auditor = await login('paper-auditor', 'EXTERNAL_AUDITOR');
  compliance = await login('paper-compliance', 'COMPLIANCE_OFFICER');
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('a paper of the file, uploaded and opened again', () => {
  it('is stored encrypted, filed on the customer, read back whole, and the reading is recorded', async () => {
    const id = await customer();
    const name = 'هوية-سلمى.pdf';
    const paperId = await uploadPaper(app, sales.token, name);

    const waiting = await prisma.document.findUniqueOrThrow({
      where: { id: paperId },
      include: { content: true },
    });
    expect(waiting.category).toBe('UNFILED_PAPER');
    expect(waiting.classification).toBe('HIGHLY_CONFIDENTIAL');
    expect(waiting.content?.encryptionKeyId).toBeTruthy();
    expect(Buffer.from(waiting.content!.bytes).includes(PAPER_PDF)).toBe(false);

    const filed = await call<{ id: string; fileName: string }>(
      'post',
      `/customers/${id}/documents`,
      sales,
      201,
      file(paperId),
    );
    expect(filed).toMatchObject({ id: paperId, fileName: name });

    const opened = await read(
      `/customers/${id}/documents/${paperId}/content`,
      sales,
    );
    expect(opened.status).toBe(200);
    expect((opened.body as Buffer).equals(PAPER_PDF)).toBe(true);
    expect(opened.headers['cache-control']).toContain('no-store');
    expect(opened.headers['content-disposition']).toContain(
      encodeURIComponent('هوية-سلمى.pdf'),
    );
    expect(
      await prisma.auditLogEntry.count({
        where: {
          entityId: paperId,
          action: 'READ',
          userId: sales.id,
          isSensitiveDataAccess: true,
        },
      }),
    ).toBeGreaterThan(0);
    // The file's name can carry a person's name, and the audit trail is never corrected.
    const rows = await prisma.auditLogEntry.findMany({
      where: { entityId: paperId },
    });
    expect(JSON.stringify(rows)).not.toContain('سلمى');
  });

  it('is not opened through another customer, nor by a role that does not read the file', async () => {
    const [mine, another] = [await customer(), await customer()];
    const paperId = await uploadPaper(app, sales.token);
    await call(
      'post',
      `/customers/${mine}/documents`,
      sales,
      201,
      file(paperId),
    );
    await call(
      'get',
      `/customers/${another}/documents/${paperId}/content`,
      sales,
      404,
    );
    const outsider = await read(
      `/customers/${mine}/documents/${paperId}/content`,
      other,
    );
    expect([403, 404]).toContain(outsider.status);
  });

  it('⛔ is not served by the general document register', async () => {
    const id = await customer();
    const paperId = await uploadPaper(app, sales.token);
    await call('post', `/customers/${id}/documents`, sales, 201, file(paperId));
    const listed = await call<{ id: string }[]>(
      'get',
      `/documents?customerId=${id}`,
      sales,
      200,
    );
    expect(listed.map((row) => row.id)).not.toContain(paperId);
    await call('get', `/documents/${paperId}`, sales, 404);
    await call('get', `/documents/${paperId}/content`, sales, 404);
  });

  it('says that no file is stored behind an old row, and still lists it', async () => {
    const id = await customer();
    const old = await prisma.document.create({
      data: {
        customerId: id,
        category: 'APPLICATION_PROPOSAL',
        classification: 'CONFIDENTIAL',
        fileName: 'old.pdf',
        storageRef: 'cabinet 4',
        uploadedByUserId: sales.id,
      },
    });
    const list = await call<{ id: string; storageRef: string }[]>(
      'get',
      `/customers/${id}/documents`,
      sales,
      200,
    );
    expect(list).toContainEqual(
      expect.objectContaining({ id: old.id, storageRef: 'cabinet 4' }),
    );
    await call(
      'get',
      `/customers/${id}/documents/${old.id}/content`,
      sales,
      404,
    );
  });
});

describe('the picture of an identity card or a passport (module 8, decision 241/6)', () => {
  const REASON = 'مطابقة الصورة مع الأصل عند مراجعة الملف';
  const filed = async (kind: string | null) => {
    const id = await customer();
    const paperId = await uploadPaper(app, sales.token);
    await call(
      'post',
      `/customers/${id}/documents`,
      sales,
      201,
      file(paperId, kind),
    );
    return {
      id,
      paperId,
      content: `/customers/${id}/documents/${paperId}/content`,
      reveal: `/customers/${id}/documents/${paperId}/reveal`,
      kind: `/customers/${id}/documents/${paperId}/kind`,
    };
  };

  for (const kind of ['IDENTITY_CARD', 'PASSPORT']) {
    it(`${kind} asks for the code and the reason the national number asks for`, async () => {
      const paper = await filed(kind);
      const listed = await call<
        { id: string; customerPaperKind: string; opensWithReason: boolean }[]
      >('get', `/customers/${paper.id}/documents`, sales, 200);
      expect(listed).toContainEqual(
        expect.objectContaining({
          id: paper.paperId,
          customerPaperKind: kind,
          opensWithReason: true,
        }),
      );

      // Without the code: neither address, with or without a reason. Nothing was read.
      const needsCode = [403, 'NATIONAL_ID_REVEAL_NEEDS_PERMISSION'];
      expect(refusedAs(await read(paper.content, sales))).toEqual(needsCode);
      expect(
        refusedAs(await reveal(paper.reveal, sales, { reason: REASON })),
      ).toEqual(needsCode);
      expect(await readings(paper.paperId, sales.id)).toEqual([]);

      // With the code: the old address carries no reason, so it still refuses; a short one is refused.
      expect(refusedAs(await read(paper.content, compliance))).toEqual([
        400,
        'REVEAL_NEEDS_A_JUSTIFICATION',
      ]);
      expect(
        (await reveal(paper.reveal, compliance, { reason: 'قصير' })).status,
      ).toBe(400);
      expect((await reveal(paper.reveal, compliance, {})).status).toBe(400);
      expect(await readings(paper.paperId, compliance.id)).toEqual([]);

      const opened = await reveal(paper.reveal, compliance, { reason: REASON });
      expect(opened.status).toBe(201);
      expect((opened.body as Buffer).equals(PAPER_PDF)).toBe(true);
      expect(opened.headers['cache-control']).toContain('no-store');

      // The opening is on the record, as a drill-down with a reason — and the words themselves are
      // not in the row (decision 240): they are kept apart, encrypted, with the customer's file.
      const rows = await readings(paper.paperId, compliance.id);
      const drillDown = rows.filter(
        (row) => (row.afterValue as { drillDown?: boolean }).drillDown,
      );
      expect(drillDown).toHaveLength(1);
      expect(drillDown[0].isSensitiveDataAccess).toBe(true);
      expect(JSON.stringify(rows)).not.toContain(REASON);
      expect(
        await rawPrisma.recordHistoryText.count({
          where: { auditLogEntryId: drillDown[0].id },
        }),
      ).toBeGreaterThan(0);
    });
  }

  it('the other papers of the file open as they did', async () => {
    for (const kind of ['COMMERCIAL_REGISTER', 'OTHER']) {
      const paper = await filed(kind);
      const opened = await read(paper.content, sales);
      expect([kind, opened.status]).toEqual([kind, 200]);
      expect((opened.body as Buffer).equals(PAPER_PDF)).toBe(true);
    }
    await call('post', `/customers/${await customer()}/documents`, sales, 400, {
      ...file(await uploadPaper(app, sales.token)),
      kind: 'DRIVING_LICENCE',
    });
  });

  it('a paper nobody has said the kind of is an identity paper until somebody says', async () => {
    const paper = await filed(null);
    const [row] = await call<
      { customerPaperKind: string | null; opensWithReason: boolean }[]
    >('get', `/customers/${paper.id}/documents`, sales, 200);
    expect(row).toMatchObject({
      customerPaperKind: null,
      opensWithReason: true,
    });
    expect(refusedAs(await read(paper.content, sales))).toEqual([
      403,
      'NATIONAL_ID_REVEAL_NEEDS_PERMISSION',
    ]);

    // ⛔ Nobody renames a paper to open it: taking it out of the identity papers needs the same code.
    const needsCode = 'NATIONAL_ID_REVEAL_NEEDS_PERMISSION';
    await call('post', paper.kind, auditor, 403, { kind: 'OTHER' });
    await call('post', paper.kind, sales, 400, { kind: 'A_LETTER' });
    for (const kind of ['COMMERCIAL_REGISTER', 'OTHER']) {
      const refused = await call('post', paper.kind, sales, 403, { kind });
      expect(refused.code).toBe(needsCode);
    }
    const said = await call<{
      customerPaperKind: string;
      opensWithReason: boolean;
    }>('post', paper.kind, compliance, 201, { kind: 'COMMERCIAL_REGISTER' });
    expect(said).toMatchObject({
      customerPaperKind: 'COMMERCIAL_REGISTER',
      opensWithReason: false,
    });
    expect((await read(paper.content, sales)).status).toBe(200);
    // Between two papers that show no number nothing opens or closes.
    await call('post', paper.kind, sales, 201, { kind: 'OTHER' });

    // An identity card filed as «another paper»: whoever takes the papers closes it again himself.
    const card = await filed('OTHER');
    expect((await read(card.content, sales)).status).toBe(200);
    await call('post', card.kind, sales, 201, { kind: 'IDENTITY_CARD' });
    expect(refusedAs(await read(card.content, sales))).toEqual([
      403,
      needsCode,
    ]);
    const back = await call('post', card.kind, sales, 403, { kind: 'OTHER' });
    expect(back.code).toBe(needsCode);
    const rows = await prisma.auditLogEntry.findMany({
      where: { entityId: card.paperId, action: 'UPDATE', userId: sales.id },
    });
    expect(rows.map((r) => [r.beforeValue, r.afterValue])).toEqual([
      [{ customerPaperKind: 'OTHER' }, { customerPaperKind: 'IDENTITY_CARD' }],
    ]);
  });

  it('an identity paper stored unencrypted is recorded all the same', async () => {
    const id = await customer();
    const plain = await prisma.document.create({
      data: {
        customerId: id,
        category: 'CUSTOMER_PAPER',
        customerPaperKind: 'IDENTITY_CARD',
        classification: 'HIGHLY_CONFIDENTIAL',
        fileName: 'id.pdf',
        storageRef: 'db',
        uploadedByUserId: sales.id,
        content: {
          create: {
            bytes: PAPER_PDF,
            byteSize: PAPER_PDF.byteLength,
            contentType: 'application/pdf',
            sha256: 'a'.repeat(64),
          },
        },
      },
    });
    const opened = await reveal(
      `/customers/${id}/documents/${plain.id}/reveal`,
      compliance,
      { reason: REASON },
    );
    expect(opened.status).toBe(201);
    expect((opened.body as Buffer).equals(PAPER_PDF)).toBe(true);
    expect(await readings(plain.id, compliance.id)).toHaveLength(1);
  });

  it('the database keeps a kind on a customer’s paper only', async () => {
    const paperId = await uploadPaper(app, sales.token);
    await expect(
      prisma.document.update({
        where: { id: paperId },
        data: { customerPaperKind: 'PASSPORT' },
      }),
    ).rejects.toThrow(/Document_kind_is_a_customer_papers/);
  });
});

describe('what is refused', () => {
  it('no file, a file of another kind, and one above the store’s limit', async () => {
    const [none, text, large] = [
      await send(sales, null),
      await send(sales, Buffer.from('not a paper'), 'a.pdf'),
      await send(
        sales,
        Buffer.concat([PAPER_PDF, Buffer.alloc(2 * 1024 * 1024)]),
      ),
    ];
    expect((none.body as { code: string }).code).toBe(
      'UPLOAD_FILE_NOT_ATTACHED',
    );
    for (const answer of [text, large]) {
      expect(answer.status).toBe(422);
      expect((answer.body as { code?: string }).code).toBeTruthy();
    }
  });

  it('a person who files no papers may not send one', async () => {
    expect((await send(auditor, PAPER_PDF)).status).toBe(403);
  });

  it('a typed reference, another person’s paper, one already filed, and an unknown one', async () => {
    const id = await customer();
    const at = `/customers/${id}/documents`;
    await call('post', at, sales, 400, {
      classification: 'CONFIDENTIAL',
      fileName: 'id.pdf',
      storageRef: 'cabinet 4',
    });
    const theirs = await uploadPaper(app, other.token);
    const used = await uploadPaper(app, sales.token);
    await call('post', at, sales, 201, file(used));
    for (const paperId of [theirs, used, randomUUID()]) {
      const refused = await call('post', at, sales, 422, file(paperId));
      expect(refused.code).toBe(NOT_USABLE);
    }
  });

  it('⛔ another office’s paper, though the row names this very person', async () => {
    const office = await rawPrisma.organization.create({
      data: {
        legalName: `Paper office ${run()}`,
        legalNameAr: `مكتب الأوراق ${run()}`,
        subdomain: `paper-${run()}`,
        type: 'BROKERAGE_OFFICE',
        brokerKind: 'CORPORATE',
        brokerageKind: 'DIRECT',
      },
    });
    const foreign = await rawPrisma.document.create({
      data: {
        organizationId: office.id,
        category: 'UNFILED_PAPER',
        classification: 'HIGHLY_CONFIDENTIAL',
        fileName: 'x.pdf',
        storageRef: 'x',
        uploadedByUserId: sales.id,
      },
    });
    try {
      const refused = await call(
        'post',
        `/customers/${await customer()}/documents`,
        sales,
        422,
        file(foreign.id),
      );
      expect(refused.code).toBe(NOT_USABLE);
      await call('delete', `/papers/${foreign.id}`, sales, 200);
      expect(
        await rawPrisma.document.count({ where: { id: foreign.id } }),
      ).toBe(1);
    } finally {
      await rawPrisma.document.delete({ where: { id: foreign.id } });
      await rawPrisma.organization.delete({ where: { id: office.id } });
    }
  });

  it('two acts naming one paper at the same moment: one files it', async () => {
    const id = await customer();
    const paperId = await uploadPaper(app, sales.token);
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(`/customers/${id}/documents`)
          .set({ Authorization: `Bearer ${sales.token}` })
          .send(file(paperId)),
      ),
    );
    expect(answers.map((a) => a.status).sort()).toEqual([201, 422]);
  });
});

describe('a paper filed and removed at the same moment', () => {
  it('is filed whole or gone, never a row without its file', async () => {
    for (let i = 0; i < 4; i += 1) {
      const id = await customer();
      const paperId = await uploadPaper(app, sales.token);
      const auth = { Authorization: `Bearer ${sales.token}` };
      const [filed] = await Promise.all([
        request(app.getHttpServer())
          .post(`/customers/${id}/documents`)
          .set(auth)
          .send(file(paperId)),
        request(app.getHttpServer()).delete(`/papers/${paperId}`).set(auth),
      ]);
      const left = await prisma.document.findUnique({
        where: { id: paperId },
        include: { content: { select: { id: true } } },
      });
      if (filed.status === 201) expect(left?.content).toBeTruthy();
      else expect(left).toBeNull();
    }
  });
});

describe('a paper nobody filed', () => {
  it('is in no list, and its sender removes it — nobody else does', async () => {
    const paperId = await uploadPaper(app, sales.token);
    const listed = await prisma.document.findMany({
      where: { id: paperId, OR: [{ customerId: { not: null } }] },
    });
    expect(listed).toEqual([]);
    await call('delete', `/papers/${paperId}`, other, 200);
    expect(await exists(paperId)).toBe(1);
    await call('delete', `/papers/${paperId}`, sales, 200);
    expect(await exists(paperId)).toBe(0);
    const trail = await prisma.auditLogEntry.findMany({
      where: { entityType: 'Document', entityId: paperId },
      select: { action: true, userId: true },
    });
    expect(trail.map((row) => row.action).sort()).toEqual(['CREATE', 'DELETE']);
    expect(trail.every((row) => row.userId === sales.id)).toBe(true);
  });

  it('⛔ a filed one is not removed, not even its bytes, and cannot be unfiled', async () => {
    const id = await customer();
    const paperId = await uploadPaper(app, sales.token);
    await call('post', `/customers/${id}/documents`, sales, 201, file(paperId));
    await call('delete', `/papers/${paperId}`, sales, 200);
    expect(await exists(paperId)).toBe(1);
    await expect(
      prisma.documentContent.deleteMany({ where: { documentId: paperId } }),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.document.update({
        where: { id: paperId },
        data: { category: 'UNFILED_PAPER' },
      }),
    ).rejects.toThrow(/cannot become an unfiled paper/);
  });

  it('goes with its onboarding draft, and a filed one stays', async () => {
    const [left, filed] = [
      await uploadPaper(app, sales.token),
      await uploadPaper(app, sales.token),
    ];
    await call('put', '/customers/onboarding-draft', sales, 200, {
      customerType: 'INDIVIDUAL',
      step: 'documents',
      documents: [left, filed].map((paperId) => ({
        paperId,
        fileName: 'paper.pdf',
        classification: 'CONFIDENTIAL',
      })),
    });
    await call(
      'post',
      `/customers/${await customer()}/documents`,
      sales,
      201,
      file(filed),
    );
    await call('delete', '/customers/onboarding-draft', sales, 200);
    expect(await exists(left)).toBe(0);
    expect(await exists(filed)).toBe(1);
  });
});
