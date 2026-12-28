import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, prisma, rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { makeLocalInsurer } from './insurer-fixture';
import { freshTotp } from './utils/totp';

/**
 * MODULE 5, LAST PART — owner decisions 215 (an insurer's Word form; the agreement's signed copy)
 * and 217 («موقوفة»), over HTTP and against the database.
 *
 * The files are the COMMITTED ones under docs/samples/word-forms: the same bytes the live acts
 * put through the real screen. What each holds is readable in
 * `scripts/make-word-form-samples.mjs`; what the reader makes of each is pinned field by field in
 * `word-form-reader.spec.ts`. What is HERE is what needs a server: that proposing saves nothing,
 * that the saved version is an ordinary one with its original linked, who may download it, and
 * which refusal each hostile file gets.
 */

const SAMPLES = join(__dirname, '../../../docs/samples/word-forms');
const sample = (name: string) => readFileSync(join(SAMPLES, name));
const hostile = (name: string) => readFileSync(join(SAMPLES, 'hostile', name));
const sha256 = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');

const PASSWORD = 'Correct-Horse-Battery-Staple-9';
const tag = Math.random().toString(36).slice(2, 8);
const FIXTURE_PREFIX = 'M5 Word Fixture';

/** A one-page PDF, written here: enough to be a PDF by its first bytes, and nothing real. */
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1',
);

let app: INestApplication<App> | null = null;
interface Actor {
  accessToken: string;
  userId: string;
}
let placement: Actor; // maps forms
let manager: Actor; // manages agreements
let finance: Actor; // reads agreements, writes nothing
let claims: Actor; // holds document.read and no insurer code
let insurerId: string;
let lineId: string;

function bearer(actor: Actor) {
  return { Authorization: `Bearer ${actor.accessToken}` } as Record<
    string,
    string
  >;
}

async function makeUser(roleName: string): Promise<Actor> {
  const email = `m5w-${roleName.toLowerCase()}-${tag}-${Math.random().toString(36).slice(2)}@ibms.test`;
  await request(app!.getHttpServer())
    .post('/auth/signup')
    .send({ fullName: `M5W ${roleName}`, email, password: PASSWORD })
    .expect(201);
  const login = await request(app!.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = login.body as { accessToken: string; user: { id: string } };
  const enroll = await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll')
    .set({ Authorization: `Bearer ${body.accessToken}` })
    .expect(201);
  const enrollBody = enroll.body as {
    credentialId: string;
    otpAuthUri: string;
  };
  const secret = /[?&]secret=([^&]+)/.exec(enrollBody.otpAuthUri)![1];
  await request(app!.getHttpServer())
    .post('/auth/mfa/totp/enroll/verify')
    .set({ Authorization: `Bearer ${body.accessToken}` })
    .send({
      credentialId: enrollBody.credentialId,
      code: await freshTotp(secret),
    })
    .expect(200);
  const role = await ensureRole(roleName);
  await prisma.userRoleAssignment.create({
    data: { userId: body.user.id, roleId: role.id },
  });
  return { accessToken: body.accessToken, userId: body.user.id };
}

async function removeFixtures(): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    // The agreement chain is append-only by trigger; a fixture is removed past it, as the
    // agreement spec does. The stored FILES stay behind in the default office, exactly as
    // every issued certificate a spec stores does — nothing deletes a stored document.
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    const where = { legalName: { startsWith: FIXTURE_PREFIX } };
    await tx.insurerAgreement.deleteMany({ where: { insurer: where } });
    await tx.officeInsurerFormField.deleteMany({
      where: { template: { insurer: where } },
    });
    await tx.officeInsurerFormTemplate.deleteMany({
      where: { insurer: where },
    });
    await tx.insurer.deleteMany({ where });
  });
}

const counts = async () => ({
  templates: await rawPrisma.officeInsurerFormTemplate.count(),
  documents: await rawPrisma.document.count(),
  contents: await rawPrisma.documentContent.count(),
});

function propose(file: Buffer, name: string, as: Actor = placement) {
  return request(app!.getHttpServer())
    .post(`/insurers/${insurerId}/form-templates/word/propose`)
    .set(bearer(as))
    .attach('file', file, name);
}

function save(
  file: Buffer,
  name: string,
  payload: object,
  as: Actor = placement,
) {
  return request(app!.getHttpServer())
    .post(`/insurers/${insurerId}/form-templates/word`)
    .set(bearer(as))
    .field('payload', JSON.stringify(payload))
    .attach('file', file, name);
}

beforeAll(async () => {
  await removeFixtures();
  app = await createTestApp();
  placement = await makeUser('PLACEMENT_TECHNICAL_OFFICER');
  manager = await makeUser('BRANCH_DEPARTMENT_MANAGER');
  finance = await makeUser('FINANCE_COLLECTIONS_OFFICER');
  claims = await makeUser('CLAIMS_OFFICER');
  insurerId = (await makeLocalInsurer(`${FIXTURE_PREFIX} Co ${tag}`)).id;
  lineId = (
    await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
    })
  ).id;
}, 600_000);

afterAll(async () => {
  await removeFixtures();
  await app?.close();
  app = null;
});

/**
 * A file stored under one of decision 215's two categories is invisible to the generic document
 * register: by id, in the list, in the picker, and to a new version. ⚠️ NON-VACUOUS: the row is
 * read straight from the database first, so «not listed» is said of a row that exists.
 */
async function expectClosedOnTheGenericRegister(
  documentId: string,
  fileName: string,
): Promise<void> {
  const exists = await rawPrisma.document.findUnique({
    where: { id: documentId },
  });
  expect(exists?.fileName).toBe(fileName);

  await request(app!.getHttpServer())
    .get(`/documents/${documentId}`)
    .set(bearer(claims))
    .expect(404);
  const listed = await request(app!.getHttpServer())
    .get('/documents')
    .set(bearer(claims))
    .expect(200);
  expect((listed.body as { id: string }[]).map((d) => d.id)).not.toContain(
    documentId,
  );
  const byCategory = await request(app!.getHttpServer())
    .get('/documents')
    .query({ category: exists!.category })
    .set(bearer(claims))
    .expect(200);
  expect(byCategory.body).toEqual([]);
  const found = await request(app!.getHttpServer())
    .get('/documents/search')
    .query({ q: fileName.slice(0, 6) })
    .set(bearer(claims))
    .expect(200);
  expect((found.body as { id: string }[]).map((d) => d.id)).not.toContain(
    documentId,
  );
  const version = await request(app!.getHttpServer())
    .post(`/documents/${documentId}/versions`)
    .set(bearer(claims))
    .send({
      classification: exists!.classification,
      paperId: randomUUID(),
    });
  // 404 and not 403: this reader HOLDS `document.create`, so the refusal is about the file.
  expect(version.status).toBe(404);
  expect(
    await rawPrisma.document.count({
      where: { previousVersionId: documentId },
    }),
  ).toBe(0);
}

describe('decision 215 — an insurer’s Word form', () => {
  it('PROPOSES the fields of each sample and SAVES NOTHING', async () => {
    const before = await counts();
    const expected: [string, number, number][] = [
      ['sample-1-table.docx', 11, 1],
      ['sample-2-underlined-blanks.docx', 8, 1],
      ['sample-3-checkboxes.docx', 7, 0],
    ];
    for (const [name, fields, unrecognised] of expected) {
      const res = await propose(sample(name), name);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const body = res.body as {
        fields: { labelAr: string | null; displayOrder: number }[];
        unrecognised: unknown[];
        fileName: string;
        byteSize: number;
      };
      expect(body.fields, name).toHaveLength(fields);
      expect(body.unrecognised, name).toHaveLength(unrecognised);
      expect(body.fields.every((f) => (f.labelAr ?? '') !== '')).toBe(true);
      expect(body.fileName).toBe(name);
      expect(body.byteSize).toBe(sample(name).byteLength);
    }
    // ⛔ «Nothing is saved without that review»: not a version, not a file.
    expect(await counts()).toEqual(before);
  });

  it('a document with no recognisable field is an EMPTY proposal, not an error', async () => {
    const res = await propose(sample('sample-4-no-fields.docx'), 'letter.docx');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ fields: [], unrecognised: [] });
  });

  it('saves the REVIEWED fields as an ordinary version, with the original linked and downloadable', async () => {
    const file = sample('sample-1-table.docx');
    const name = 'نموذج طلب تأمين مركبة.docx';
    const proposal = (await propose(file, name)).body as {
      fields: {
        fieldKey: string;
        labelAr: string | null;
        dataType: string;
        displayOrder: number;
      }[];
    };
    // The review: one label corrected, one field deleted, one added by hand.
    const reviewed = proposal.fields
      .filter((f) => f.labelAr !== 'سنة الصنع')
      .map((f, index) => ({
        fieldKey: f.fieldKey,
        labelAr: f.labelAr === 'رقم الهاتف' ? 'رقم الهاتف المحمول' : f.labelAr,
        dataType: f.dataType,
        displayOrder: index,
      }));
    reviewed.push({
      fieldKey: 'added_by_hand',
      labelAr: 'لون المركبة',
      dataType: 'TEXT',
      displayOrder: reviewed.length,
    });

    const before = await counts();
    const saved = await save(file, name, { lineId, fields: reviewed });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    const template = saved.body as {
      id: string;
      version: number;
      sourceFile: { fileName: string; byteSize: number } | null;
      fields: { labelAr: string | null }[];
    };
    expect(template.sourceFile).toEqual({
      fileName: name,
      byteSize: file.byteLength,
    });
    const labels = template.fields.map((f) => f.labelAr);
    expect(labels).toContain('رقم الهاتف المحمول');
    expect(labels).toContain('لون المركبة');
    expect(labels).not.toContain('سنة الصنع');
    expect(labels).not.toContain('رقم الهاتف');

    // ONE version, ONE document, ONE content row — the certificate's own store, not a second.
    const after = await counts();
    expect(after).toEqual({
      templates: before.templates + 1,
      documents: before.documents + 1,
      contents: before.contents + 1,
    });
    const row = await rawPrisma.officeInsurerFormTemplate.findUniqueOrThrow({
      where: { id: template.id },
      include: { sourceDocument: { include: { content: true } } },
    });
    expect(row.sourceDocument).toMatchObject({
      category: 'INSURER_FORM_SOURCE',
      classification: 'CONFIDENTIAL',
      storageRef: `db:documentContent/${row.sourceDocumentId}`,
      policyId: null,
      customerId: null,
    });
    expect(row.sourceDocument!.content!.sha256).toBe(sha256(file));

    // It is «not a second kind of form»: the ordinary list serves it, and the resolver picks it.
    const resolved = await request(app!.getHttpServer())
      .get(`/insurers/${insurerId}/form-templates/resolved`)
      .query({ lineId })
      .set(bearer(placement))
      .expect(200);
    expect(resolved.body).toMatchObject({
      source: 'OFFICE',
      template: { id: template.id },
    });

    // Downloaded by whoever may read the form — byte for byte, under its Arabic name.
    const download = await request(app!.getHttpServer())
      .get(`/insurers/${insurerId}/form-templates/${template.id}/source`)
      .set(bearer(placement))
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(sha256(download.body as Buffer)).toBe(sha256(file));
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    const disposition = String(download.headers['content-disposition']);
    expect(disposition).toMatch(/^attachment; /);
    expect(decodeURIComponent(disposition.split("UTF-8''")[1])).toBe(name);

    // ⛔ …and by nobody else. CLAIMS_OFFICER holds `document.read` and no insurer code: refused on
    // the form's own route, and the generic document route answers as if the file were not there.
    await request(app!.getHttpServer())
      .get(`/insurers/${insurerId}/form-templates/${template.id}/source`)
      .set(bearer(claims))
      .expect(403);
    const generic = await request(app!.getHttpServer())
      .get(`/documents/${row.sourceDocumentId}/content`)
      .set(bearer(claims));
    expect(generic.status).toBe(404);
    // 🔴 EVERY generic door, not the download alone (found by review before merge): the record
    // carries the file's name and uploader, the list and the picker would name it, and a
    // «new version» would append to its chain.
    await expectClosedOnTheGenericRegister(
      row.sourceDocumentId as string,
      name,
    );

    // A later version typed by hand has no file, and the first keeps its own.
    const typed = await request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/form-templates`)
      .set(bearer(placement))
      .send({
        lineId,
        fields: [
          { fieldKey: 'a', labelAr: 'اسم', dataType: 'TEXT', displayOrder: 0 },
        ],
      })
      .expect(201);
    expect((typed.body as { sourceFile: unknown }).sourceFile).toBeNull();
    await request(app!.getHttpServer())
      .get(`/insurers/${insurerId}/form-templates/${template.id}/source`)
      .set(bearer(placement))
      .expect(200);
    await request(app!.getHttpServer())
      .get(
        `/insurers/${insurerId}/form-templates/${(typed.body as { id: string }).id}/source`,
      )
      .set(bearer(placement))
      .expect(404);
  }, 300_000);

  it.each<[string, string]>([
    ['not-a-word-file.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['a-spreadsheet-renamed.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['with-doctype-entity.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['with-macros.docx', 'WORD_FORM_HAS_MACROS'],
    ['with-external-image.docx', 'WORD_FORM_HAS_EXTERNAL_CONTENT'],
    ['with-remote-template.docx', 'WORD_FORM_HAS_EXTERNAL_CONTENT'],
    ['unpacks-too-large.docx', 'WORD_FORM_UNPACKS_TOO_LARGE'],
    ['too-many-parts.docx', 'WORD_FORM_TOO_MANY_PARTS'],
  ])('REFUSES %s with %s — on propose AND on save', async (name, code) => {
    const before = await counts();
    const proposed = await propose(hostile(name), name);
    expect(proposed.status, JSON.stringify(proposed.body)).toBe(422);
    expect((proposed.body as { code: string }).code).toBe(code);

    // The save route is reachable without ever calling propose, so it refuses on its own.
    const saved = await save(hostile(name), name, {
      lineId,
      fields: [
        { fieldKey: 'a', labelAr: 'اسم', dataType: 'TEXT', displayOrder: 0 },
      ],
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(422);
    expect((saved.body as { code: string }).code).toBe(code);
    expect(await counts()).toEqual(before);
  });

  it('REFUSES a file over 2 MB for its size, and no file at all for being absent', async () => {
    const big = await propose(Buffer.alloc(2 * 1024 * 1024 + 1), 'big.docx');
    expect(big.status).toBe(422);
    expect((big.body as { code: string }).code).toBe(
      'WORD_FORM_FILE_TOO_LARGE',
    );

    const none = await request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/form-templates/word/propose`)
      .set(bearer(placement));
    expect(none.status).toBe(422);
    expect((none.body as { code: string }).code).toBe(
      'UPLOAD_FILE_NOT_ATTACHED',
    );
  });

  it('the saved fields are checked like any other form’s — the file does not excuse them', async () => {
    const res = await save(sample('sample-1-table.docx'), 'f.docx', {
      lineId,
      fields: [
        { fieldKey: 'a', labelAr: 'اسم', dataType: 'TEXT', displayOrder: 0 },
        {
          fieldKey: 'a',
          labelAr: 'اسم آخر',
          dataType: 'TEXT',
          displayOrder: 1,
        },
      ],
    });
    expect(res.status).toBe(422);
    expect((res.body as { code: string }).code).toBe(
      'FORM_MAPPING_DUPLICATE_KEYS',
    );
    // and an unknown property in the payload is refused, exactly as the JSON route refuses it
    const extra = await save(sample('sample-1-table.docx'), 'f.docx', {
      lineId,
      fields: [
        { fieldKey: 'a', labelAr: 'اسم', dataType: 'TEXT', displayOrder: 0 },
      ],
      createdByUserId: 'somebody-else',
    });
    expect(extra.status).toBe(400);
  });

  it('⛔ a reader of forms who may not map one is not shown a proposal either', async () => {
    // FINANCE reads the insurer file (decision 170) and holds no form-mapping code.
    const res = await propose(sample('sample-1-table.docx'), 'f.docx', finance);
    expect(res.status).toBe(403);
  });
});

describe('decision 217 — «موقوفة»', () => {
  const agreement = (as: Actor) =>
    request(app!.getHttpServer())
      .get(`/insurers/${insurerId}/agreement`)
      .set(bearer(as));
  const inForceSuspended = async (as: Actor) =>
    ((await agreement(as)).body as { inForce: { suspended: boolean } }).inForce
      .suspended;
  const act = (path: string, as: Actor, body: object) =>
    request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/agreement/${path}`)
      .set(bearer(as))
      .send(body);
  const marks = (as: Actor) =>
    request(app!.getHttpServer())
      .get('/insurer-agreements/suspended')
      .set(bearer(as));

  it('there is nothing to suspend before an agreement is recorded', async () => {
    const res = await act('suspend', manager, { reason: 'نزاع على العمولة' });
    expect(res.status).toBe(422);
    expect((res.body as { code: string }).code).toBe(
      'INSURER_AGREEMENT_NOT_RECORDED',
    );
  });

  it('suspends with a written reason, as a NEW dated row — and lifts the same way', async () => {
    await request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/agreement`)
      .set(bearer(manager))
      .send({ agreementReference: 'AGR-W-1', remittanceDays: 30 })
      .expect(201);

    // «بسبب مكتوب»: none, and three spaces, are both refused — and change nothing.
    expect((await act('suspend', manager, {})).status).toBe(400);
    expect((await act('suspend', manager, { reason: '   ' })).status).toBe(400);
    expect(await inForceSuspended(manager)).toBe(false);

    const suspended = await act('suspend', manager, {
      reason: 'نزاع على تسوية عمولات الربع الثالث',
    });
    expect(suspended.status, JSON.stringify(suspended.body)).toBe(201);
    let record = suspended.body as {
      inForce: Record<string, unknown>;
      history: Record<string, unknown>[];
    };
    expect(record.inForce).toMatchObject({
      suspended: true,
      suspensionAct: 'SUSPENDED',
      suspensionNote: 'نزاع على تسوية عمولات الربع الثالث',
      // the terms are copied untouched
      agreementReference: 'AGR-W-1',
      remittanceDays: 30,
    });
    expect(record.history).toHaveLength(1);
    expect(record.history[0]).toMatchObject({ suspended: false });

    // twice is a conflict that names itself
    const again = await act('suspend', manager, { reason: 'مرة ثانية' });
    expect(again.status).toBe(409);
    expect((again.body as { code: string }).code).toBe(
      'INSURER_AGREEMENT_ALREADY_SUSPENDED',
    );

    // the mark for the insurers list: this insurer, for a reader of agreements…
    const marked = await marks(finance);
    expect(marked.status).toBe(200);
    expect((marked.body as { insurerIds: string[] }).insurerIds).toContain(
      insurerId,
    );
    // …and not for somebody who may not read them.
    expect((await marks(claims)).status).toBe(403);

    // ⛔ IT WARNS AND NEVER BLOCKS: an ordinary change is still accepted, and stays suspended.
    const changed = await request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/agreement`)
      .set(bearer(manager))
      .send({ agreementReference: 'AGR-W-1', remittanceDays: 45 });
    expect(changed.status).toBe(201);
    expect((changed.body as typeof record).inForce).toMatchObject({
      remittanceDays: 45,
      suspended: true,
      suspensionAct: null,
      suspensionNote: 'نزاع على تسوية عمولات الربع الثالث',
    });

    // a reader may read it and may not lift it
    expect(await inForceSuspended(finance)).toBe(true);
    expect(
      (await act('lift-suspension', finance, { reason: 'سُوّي' })).status,
    ).toBe(403);

    const lifted = await act('lift-suspension', manager, {
      reason: 'سُوّي النزاع وسُدّدت العمولات',
    });
    expect(lifted.status, JSON.stringify(lifted.body)).toBe(201);
    record = lifted.body as typeof record;
    expect(record.inForce).toMatchObject({
      suspended: false,
      suspensionAct: 'LIFTED',
      suspensionNote: 'سُوّي النزاع وسُدّدت العمولات',
      remittanceDays: 45,
    });
    // four rows in all: recorded · suspended · changed · lifted — nothing rewritten.
    expect(record.history.map((h) => h.suspensionAct)).toEqual([
      null,
      'SUSPENDED',
      null,
    ]);
    expect(
      ((await marks(finance)).body as { insurerIds: string[] }).insurerIds,
    ).not.toContain(insurerId);

    const notSuspended = await act('lift-suspension', manager, {
      reason: 'مرة ثانية',
    });
    expect(notSuspended.status).toBe(409);
    expect((notSuspended.body as { code: string }).code).toBe(
      'INSURER_AGREEMENT_NOT_SUSPENDED',
    );
  }, 300_000);

  it('⛔ the database itself refuses a suspended row with no reason', async () => {
    await expect(
      rawPrisma.$executeRawUnsafe(
        `UPDATE "InsurerAgreement" SET "suspended" = true WHERE "insurerId" = $1 AND "effectiveTo" IS NULL`,
        insurerId,
      ),
    ).rejects.toThrow();
  });
});

describe('decision 215 item 6 — the agreement’s signed copy', () => {
  const attach = (file: Buffer, name: string, as: Actor = manager) =>
    request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/agreement/signed-copy`)
      .set(bearer(as))
      .attach('file', file, name);

  it('stores a PDF as a new dated row, and whoever reads the agreement downloads it', async () => {
    const before = (
      await request(app!.getHttpServer())
        .get(`/insurers/${insurerId}/agreement`)
        .set(bearer(manager))
    ).body as {
      inForce: { id: string; remittanceDays: number };
      history: unknown[];
    };

    const res = await attach(PDF, 'الاتفاقية الموقّعة.pdf');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const record = res.body as {
      inForce: {
        id: string;
        remittanceDays: number;
        signedFileRef: string | null;
        signedCopy: { fileName: string; byteSize: number } | null;
      };
      history: { signedCopy: unknown }[];
    };
    expect(record.inForce.id).not.toBe(before.inForce.id);
    expect(record.history).toHaveLength(before.history.length + 1);
    expect(record.inForce.signedCopy).toEqual({
      fileName: 'الاتفاقية الموقّعة.pdf',
      byteSize: PDF.byteLength,
    });
    // the terms are untouched, and the row it superseded still has no copy
    expect(record.inForce.remittanceDays).toBe(before.inForce.remittanceDays);
    expect(record.history[0].signedCopy).toBeNull();

    // FINANCE holds `insurer-agreement.read` and nothing that writes.
    const download = await request(app!.getHttpServer())
      .get(
        `/insurers/${insurerId}/agreement/rows/${record.inForce.id}/signed-copy`,
      )
      .set(bearer(finance))
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(sha256(download.body as Buffer)).toBe(sha256(PDF));
    expect(download.headers['content-type']).toBe('application/pdf');
    expect(String(download.headers['content-disposition'])).toMatch(
      /^attachment; /,
    );

    // ⛔ and nobody else: no agreement code, no file — by either door.
    await request(app!.getHttpServer())
      .get(
        `/insurers/${insurerId}/agreement/rows/${record.inForce.id}/signed-copy`,
      )
      .set(bearer(claims))
      .expect(403);
    const stored = await rawPrisma.insurerAgreement.findUniqueOrThrow({
      where: { id: record.inForce.id },
    });
    await request(app!.getHttpServer())
      .get(`/documents/${stored.signedCopyDocumentId}/content`)
      .set(bearer(claims))
      .expect(404);
    const copyRow = await rawPrisma.document.findUniqueOrThrow({
      where: { id: stored.signedCopyDocumentId as string },
    });
    await expectClosedOnTheGenericRegister(copyRow.id, copyRow.fileName);

    // A later ordinary change CARRIES the copy forward, and the text line stays optional.
    const changed = await request(app!.getHttpServer())
      .post(`/insurers/${insurerId}/agreement`)
      .set(bearer(manager))
      .send({
        agreementReference: 'AGR-W-1',
        remittanceDays: 60,
        signedFileRef: 'الملف الورقي في خزانة المدير',
      })
      .expect(201);
    expect((changed.body as typeof record).inForce).toMatchObject({
      signedFileRef: 'الملف الورقي في خزانة المدير',
      signedCopy: { fileName: 'الاتفاقية الموقّعة.pdf' },
    });
  }, 300_000);

  it.each<[string, Buffer, string]>([
    [
      'a Word file',
      sample('sample-1-table.docx'),
      'SIGNED_COPY_NOT_PDF_OR_IMAGE',
    ],
    [
      'a script named .pdf',
      Buffer.from('<script>alert(1)</script>'),
      'SIGNED_COPY_NOT_PDF_OR_IMAGE',
    ],
    [
      'a PDF over 2 MB',
      Buffer.concat([PDF, Buffer.alloc(2 * 1024 * 1024)]),
      'SIGNED_COPY_FILE_TOO_LARGE',
    ],
  ])('REFUSES %s', async (_name, bytes, code) => {
    const before = await rawPrisma.insurerAgreement.count({
      where: { insurerId },
    });
    const res = await attach(bytes, 'agreement.pdf');
    expect(res.status, JSON.stringify(res.body)).toBe(422);
    expect((res.body as { code: string }).code).toBe(code);
    expect(
      await rawPrisma.insurerAgreement.count({ where: { insurerId } }),
    ).toBe(before);
  });

  it('⛔ a reader of the agreement may not attach one', async () => {
    expect((await attach(PDF, 'a.pdf', finance)).status).toBe(403);
  });
});
