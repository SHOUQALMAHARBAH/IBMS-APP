import { Writable } from 'node:stream';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger, PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { validationExceptionFactory } from '../src/common/validation-failures';
import { buildLoggerParams } from '../src/common/logging/logger.options';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  chainIn,
  consentFor,
  insurerIn,
  removeGateFixture,
  roleWith,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice, PNG } from './utils/money-fixture';
import { readProtectedZip, WrongPassword } from './utils/protected-zip-reader';
import { createTestApp } from './utils/test-app';

/**
 * THE CLOSING STAGE, SECOND MESSAGE, ITEM 3 (ط٢٠٢) — a package downloaded to be sent by hand is a
 * locked zip, its password is answered once and is kept NOWHERE. «Nowhere» is asked of the log the api
 * really writes and of every column of every table.
 */
interface Handed {
  fileName: string;
  contentBase64: string;
  password: string;
}

let written = '';
const stream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    written += chunk.toString();
    done();
  },
});

let app: INestApplication<App>;
let o: MoneyOffice;
let other: { id: string; roleId: string };
let placement: Actor;
let claims: Actor;
let claimsNoMedical: Actor;
let stranger: Actor;
let customerId = '';
let customerName = '';
let submissionId = '';
let insurerId = '';
let claimId = '';
const paperIds: Record<'photo' | 'medical', string> = {
  photo: '',
  medical: '',
};

const open = (handed: Handed, password = handed.password) =>
  readProtectedZip(Buffer.from(handed.contentBase64, 'base64'), password);
const wordText = (docx: Buffer) =>
  readZip(docx, { maxEntries: 50, maxUnpackedBytes: 1e7 })
    .get('word/document.xml')
    ?.toString('utf8') ?? '';

/** Every table that holds `text` in any column, bytes included. */
async function tablesHolding(text: string): Promise<string[]> {
  const tables = await rawPrisma.$queryRaw<{ name: string }[]>`
    SELECT c.relname AS name FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'`;
  const hex = Buffer.from(text, 'utf8').toString('hex');
  const found: string[] = [];
  for (const { name } of tables) {
    const [row] = await rawPrisma.$queryRawUnsafe<{ held: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM "${name}" t
        WHERE strpos(t::text, $1) > 0 OR strpos(t::text, $2) > 0) AS held`,
      text,
      hex,
    );
    if (row.held) found.push(name);
  }
  return found;
}

beforeAll(async () => {
  // The guard of the shared harness, then the same application with the real log written here.
  await (await createTestApp()).close();
  const built = buildLoggerParams({
    NODE_ENV: 'production',
    LOG_LEVEL: 'trace',
  });
  const options = { ...(built.pinoHttp as Record<string, unknown>) };
  delete options.transport;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PARAMS_PROVIDER_TOKEN)
    .useValue({ ...built, pinoHttp: [options, stream] })
    .compile();
  app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useLogger(app.get(Logger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  await app.listen(0, '127.0.0.1');

  o = await new MoneyOffice(app, 'c2z').open();
  placement = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'PL', [
      'rfq.insurer.update',
      'customer-file.all-owners.read',
    ]),
    'pl',
  );
  const claimCodes = [
    'claim.read',
    'claim.register',
    'claim.document',
    'claim.all-owners.read',
  ];
  claims = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'CL', [...claimCodes, 'claim.medical-document.read']),
    'cl',
  );
  claimsNoMedical = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'CN', claimCodes),
    'cn',
  );
  other = await standUpOffice(`zz-c2y-${o.run}`, `ZZ-C2Y-${o.run}`);
  stranger = await userIn(
    app,
    other.id,
    await roleWith(other.id, 'ST', ['rfq.insurer.update', ...claimCodes]),
    'st',
  );

  customerName = `عميل الطرد ${o.run}`;
  const chain = await chainIn(o.id, placement.userId, customerName);
  customerId = chain.customerId;
  insurerId = await insurerIn(o.id, `${o.label} شركة / أ`, null);
  const line = await o.line();
  const rfq = await rawPrisma.rFQ.create({
    data: {
      organizationId: o.id,
      opportunityId: chain.opportunityId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      followUpThresholdDays: 5,
      issuedByUserId: placement.userId,
      insurerSubmissions: {
        create: [{ organizationId: o.id, insurerId, followUpThresholdDays: 5 }],
      },
    },
    select: { insurerSubmissions: { select: { id: true } } },
  });
  submissionId = rfq.insurerSubmissions[0].id;

  const { policyId, customerId: claimant } = await o.policy();
  claimId = (
    await rawPrisma.claim.create({
      data: {
        organizationId: o.id,
        policyId,
        customerId: claimant,
        status: 'REPORTED',
        lossDate: new Date('2026-12-01'),
        estimatedLoss: '100.000',
      },
      select: { id: true },
    })
  ).id;
  for (const [key, title, medical] of [
    ['photo', 'صورة الضرر', false],
    ['medical', 'تقرير مرض السكري', true],
  ] as const) {
    const res = await request(app.getHttpServer())
      .post(`/claims/${claimId}/papers`)
      .set({ Authorization: `Bearer ${claims.accessToken}` })
      .field('title', title)
      .field('isMedical', String(medical))
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const link = await rawPrisma.claimDocument.findFirstOrThrow({
      where: { claimId, docType: title },
      select: { id: true },
    });
    paperIds[key] = link.id;
  }
}, 300_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([o.id, other.id]);
}, 300_000);

describe('the package of a request for quotes', () => {
  const path = () => `/rfq-insurers/${submissionId}/package`;

  it('⛔ no consent for this company, no package — and another office reaches none', async () => {
    expect(await o.refused(422, path(), {}, placement)).toBe(
      'RFQ_SEND_HELD_NO_CONSENT',
    );
    await o.refused(404, path(), {}, stranger);
    await o.refused(403, path(), {}, claims);
    expect((await o.get(path(), placement)).status).toBe(404);
  });

  it('is a zip that only its password opens, with the Word form inside and nothing of the customer outside', async () => {
    await consentFor(o.id, customerId, insurerId);
    const res = await o.post(path(), {}, placement);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    const handed = res.body as Handed;
    expect(handed.fileName).toMatch(/\.zip$/);
    expect(handed.fileName).not.toMatch(/[\\/]/);
    const zip = Buffer.from(handed.contentBase64, 'base64');
    expect(zip.includes(Buffer.from(customerName))).toBe(false);

    const files = [...open(handed)];
    expect(files).toHaveLength(1);
    expect(files[0][0]).toBe(handed.fileName.replace(/zip$/, 'docx'));
    expect(wordText(files[0][1])).toContain(customerName);
    expect(() => open(handed, `${handed.password.slice(0, -1)}!`)).toThrow(
      WrongPassword,
    );
    // Not in an address, not in a header.
    expect(JSON.stringify(res.headers)).not.toContain(handed.password);

    const again = await o.done<Handed>(path(), {}, placement);
    expect(again.password).not.toBe(handed.password);
    expect(() => open(again, handed.password)).toThrow(WrongPassword);
  });
});

describe('the papers of a claim for the company', () => {
  const path = () => `/claims/${claimId}/company-package`;

  it('the chosen papers in one locked zip: numbered outside, their titles in a locked list', async () => {
    const handed = await o.done<Handed>(
      path(),
      { paperIds: [paperIds.photo, paperIds.medical, paperIds.photo] },
      claims,
    );
    const files = open(handed);
    expect([...files.keys()]).toEqual([
      'ورقة 1.png',
      'ورقة 2.png',
      'قائمة الأوراق.docx',
    ]);
    expect(files.get('ورقة 1.png')?.equals(PNG)).toBe(true);
    const list = wordText(files.get('قائمة الأوراق.docx') ?? Buffer.alloc(0));
    expect(list).toContain('صورة الضرر');
    expect(list).toContain('تقرير مرض السكري');
    // A title can name an illness, and the names in a zip are readable.
    const zip = Buffer.from(handed.contentBase64, 'base64');
    expect(zip.includes(Buffer.from('السكري'))).toBe(false);
  });

  it('⛔ a medical paper needs its own code, an empty choice is refused, and another office reaches none', async () => {
    expect(
      await o.refused(
        403,
        path(),
        { paperIds: [paperIds.photo, paperIds.medical] },
        claimsNoMedical,
      ),
    ).toBe('CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE');
    await o.done(path(), { paperIds: [paperIds.photo] }, claimsNoMedical);
    expect(await o.refused(422, path(), { paperIds: [] }, claims)).toBe(
      'CLAIM_PACKAGE_NEEDS_A_PAPER',
    );
    await o.refused(404, path(), { paperIds: [paperIds.photo] }, stranger);
    await o.refused(403, path(), { paperIds: [paperIds.photo] }, placement);
  });
});

describe('⛔ the password is kept nowhere', () => {
  it('not in the log the api writes, and not in one column of one table', async () => {
    const rfq = await o.done<Handed>(
      `/rfq-insurers/${submissionId}/package`,
      {},
      placement,
    );
    const claim = await o.done<Handed>(
      `/claims/${claimId}/company-package`,
      { paperIds: [paperIds.photo] },
      claims,
    );
    // The log is read, and it is this application's: both requests stand in it.
    expect(written).toContain(`/rfq-insurers/${submissionId}/package`);
    expect(written).toContain(`/claims/${claimId}/company-package`);
    // The scan finds what IS kept, or an empty answer below would say nothing.
    expect(await tablesHolding(submissionId)).toContain('AuditLogEntry');
    for (const { password } of [rfq, claim]) {
      for (const form of [
        password,
        password.replaceAll('-', ''),
        Buffer.from(password).toString('base64'),
      ]) {
        expect(written).not.toContain(form);
        expect(await tablesHolding(form)).toEqual([]);
      }
    }
    // The audit says who took it, for which company and how much; never with which password.
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: {
        organizationId: o.id,
        action: 'EXPORT',
        entityId: { in: [submissionId, claimId] },
      },
      select: { afterValue: true, userId: true },
    });
    expect(trail.length).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(trail)).not.toMatch(/password/i);
  });
});
