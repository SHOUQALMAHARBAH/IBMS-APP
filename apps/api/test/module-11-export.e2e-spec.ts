import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { PNG } from './utils/money-fixture';
import { PROVIDER_E2E_PASSWORD } from './utils/provider-user';
import { freshTotp } from './utils/totp';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import {
  ErasedMeanwhile,
  OfficeExportRepository,
} from '../src/repositories/office-export.repository';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { DisposalBatchService } from '../src/modules/pdpl/disposal-batch.service';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';
import {
  COPIED_TABLES,
  LEFT_OUT,
} from '../src/modules/office-export/office-export.config';

/**
 * MODULE 11 ITEM 13 — THE OFFICE'S OWN COPY, over HTTP and in offices of its own: what is in it, who
 * may take it, for how long, and that an erasure reaches it.
 */
const RUN = runTag();
const A = `zz-m11x-a-${RUN}`;
const B = `zz-m11x-b-${RUN}`;
const REASON = 'المكتب ينتقل إلى نظام آخر';
const DAY_MS = 86_400_000;

const MARK_A = `عميل المكتب الأول ${RUN}`;
const MARK_B = `عميل المكتب الثاني ${RUN}`;
const NATIONAL = `98${String(Date.now()).slice(-8)}`;

type Person = Actor & { totpSecret: string };
let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let manager: Person;
let officer: Person;
let clerk: Person;
let managerB: Person;

type Method = 'get' | 'post' | 'patch';
function call(method: Method, path: string, as: Actor, body?: object) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: Method,
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: Method,
  path: string,
  as: Actor,
  body: object | undefined,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}
function file(path: string, as: Actor) {
  return call('get', path, as)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}
const unzipped = (bytes: Buffer): Map<string, string> =>
  new Map(
    [
      ...readZip(bytes, {
        maxEntries: 500,
        maxUnpackedBytes: 60 * 1024 * 1024,
      }),
    ].map(([name, part]) => [name, part.toString('utf8')]),
  );
async function stepUp(as: Person): Promise<void> {
  await http()
    .post('/auth/step-up')
    .set(bearer(as.accessToken))
    .send({
      password: PROVIDER_E2E_PASSWORD,
      code: await freshTotp(as.totpSecret),
    })
    .expect(200);
}
async function asOwner(sql: string, ...params: unknown[]): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRawUnsafe(sql, ...params);
  });
}

interface Copy {
  id: string;
  state: string;
  available: boolean;
  emptiedByErasure: boolean;
  requestedByName: string | null;
  contents: {
    areas: { area: string; records: number }[];
    files: { listed: number; handedOver: number };
  } | null;
  parts: { id: string; kind: string; byteSize: number }[];
}
interface Copies {
  settings: { format: string; availableDays: number };
  leftOut: string[];
  exports: Copy[];
}
const copies = (as: Actor) => ok<Copies>('get', '/office-data-exports', as);

/** Asks for a copy and waits for it to end. */
async function taken(as: Actor): Promise<Copy> {
  const { id } = await ok<{ id: string }>('post', '/office-data-exports', as, {
    reason: REASON,
  });
  for (let i = 0; i < 120; i += 1) {
    const copy = (await copies(as)).exports.find((e) => e.id === id);
    if (copy && copy.state !== 'RUNNING') return copy;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('the copy never ended');
}
/** Every downloaded part of a copy, unzipped, as one text. */
async function textOf(copy: Copy, as: Actor): Promise<string> {
  const out: string[] = [];
  for (const part of copy.parts) {
    const res = await file(
      `/office-data-exports/${copy.id}/parts/${part.id}`,
      as,
    );
    expect(res.status).toBe(200);
    for (const [name, text] of unzipped(res.body as Buffer))
      out.push(name, text);
  }
  return out.join('\n');
}

let customerA = '';
beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const codes = [
    'office-data.export',
    'customer.create',
    'customer.read',
    'retention.dispose.nominate',
  ];
  manager = (await userIn(
    app,
    A,
    await roleWith(A, 'M11X_MANAGER', codes),
    'm11xm',
  )) as Person;
  officer = (await userIn(
    app,
    A,
    await roleWith(A, 'M11X_OFFICER', ['retention.dispose.approve']),
    'm11xo',
  )) as Person;
  clerk = (await userIn(
    app,
    A,
    await roleWith(A, 'M11X_CLERK', [
      'customer.read',
      'planning-export.generate',
    ]),
    'm11xc',
  )) as Person;
  managerB = (await userIn(
    app,
    B,
    await roleWith(B, 'M11X_MANAGER', codes),
    'm11xb',
  )) as Person;
  await rawPrisma.retentionScheduleItem.createMany({
    data: ['CustomerFile', 'AmlOperation', 'InsuranceContract'].map((c) => ({
      organizationId: A,
      recordCategory: c,
      retentionPeriodMonths: 60,
      confirmedByLegalCounselAt: new Date(),
      confirmedByLegalCounselByUserId: officer.userId,
    })),
  });
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: A,
        createdByUserId: manager.userId,
        effectiveFrom: new Date(Date.now() - 365 * DAY_MS),
      };
    }),
  });
  customerA = (
    await ok<{ id: string }>('post', '/customers', manager, {
      customerType: 'INDIVIDUAL',
      givenName: MARK_A.split(' ')[0],
      familyName: MARK_A.split(' ').slice(1).join(' '),
      nationalId: NATIONAL,
      nationality: 'JO',
      dateOfBirth: '1988-03-02',
      contactPhone: '+962795000333',
      contactEmail: 'copy@example.com',
      languagePreference: 'AR',
    })
  ).id;
  await rawPrisma.customer.create({
    data: {
      organizationId: B,
      customerType: 'INDIVIDUAL',
      legalName: MARK_B,
      ownerUserId: managerB.userId,
    },
  });
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('asking for a copy', () => {
  it('its format and its days are the office’s own, between one day and a year', async () => {
    expect((await copies(manager)).settings).toEqual({
      format: 'EXCEL',
      availableDays: 30,
    });
    for (const availableDays of [0, 366]) {
      await refused(
        'patch',
        '/office-data-exports/settings',
        manager,
        { format: 'CSV', availableDays },
        422,
        'OFFICE_EXPORT_DAYS_OUT_OF_RANGE',
      );
    }
    for (const availableDays of [1, 365]) {
      const saved = await ok<Copies>(
        'patch',
        '/office-data-exports/settings',
        manager,
        { format: 'CSV', availableDays },
      );
      expect(saved.settings).toEqual({ format: 'CSV', availableDays });
    }
    // The other office kept its own.
    expect((await copies(managerB)).settings.availableDays).toBe(30);
    await ok('patch', '/office-data-exports/settings', manager, {
      format: 'EXCEL',
      availableDays: 30,
    });
  });

  it('needs the code and a written reason, and one copy is made at a time', async () => {
    await call('get', '/office-data-exports', clerk).expect(403);
    await call('post', '/office-data-exports', clerk, {
      reason: REASON,
    }).expect(403);
    await refused(
      'post',
      '/office-data-exports',
      manager,
      { reason: 'تسعة أحر' },
      422,
      'OFFICE_EXPORT_NEEDS_A_REASON',
    );
    const both = await Promise.all(
      [1, 2].map(() =>
        call('post', '/office-data-exports', managerB, { reason: REASON }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (both.find((r) => r.status === 409)?.body as { code: string }).code,
    ).toBe('OFFICE_EXPORT_ALREADY_RUNNING');
  });
});

describe('what is in it', () => {
  let excel: Copy;
  let text = '';
  beforeAll(async () => {
    await stepUp(manager);
    excel = await taken(manager);
    expect(excel.state).toBe('FINISHED');
    text = await textOf(excel, manager);
  }, 120_000);

  it('his number and telephone in the clear, on the sheet of each table', () => {
    expect(text).toContain(MARK_A.split(' ').slice(1).join(' '));
    expect(text).toContain(NATIONAL);
    expect(text).toContain('+962795000333');
    for (const table of COPIED_TABLES) expect(text).toContain(table);
    expect(
      excel.contents?.areas.find((a) => a.area === 'CUSTOMERS')?.records,
    ).toBeGreaterThan(0);
  });

  it('no row of another office, no password, no fingerprint', async () => {
    expect(text).not.toContain(MARK_B);
    expect(text).not.toContain(B);
    const user = await rawPrisma.user.findUniqueOrThrow({
      where: { id: manager.userId },
    });
    expect(text).not.toContain(user.passwordHash);
    const customer = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customerA },
    });
    expect(customer.nationalIdKey).not.toBeNull();
    expect(text).not.toContain(customer.nationalIdKey as string);
  });

  it('says what no copy holds, in the same words whatever this office holds', async () => {
    for (const group of LEFT_OUT) expect(text).toContain(group.why);
    expect((await copies(managerB)).leftOut).toEqual(
      LEFT_OUT.map((g) => g.kind),
    );
  });

  it('is sealed where it is stored', async () => {
    const parts = await rawPrisma.officeDataExportPart.findMany({
      where: { exportId: excel.id },
      select: { document: { select: { content: true } } },
    });
    expect(parts.length).toBe(excel.parts.length);
    for (const { document } of parts) {
      expect(document.content?.encryptionKeyId).toBeTruthy();
      // A zip starts «PK». These do not, so what is stored is not the file.
      expect(
        Buffer.from(document.content?.bytes ?? [])
          .subarray(0, 2)
          .toString('latin1'),
      ).not.toBe('PK');
    }
  });

  it('as CSV: one file for each table, which Excel reads as Arabic', async () => {
    await ok('patch', '/office-data-exports/settings', manager, {
      format: 'CSV',
      availableDays: 30,
    });
    const copy = await taken(manager);
    const data = copy.parts.filter((p) => p.kind === 'DATA');
    const files = new Map<string, string>();
    for (const part of data) {
      const res = await file(
        `/office-data-exports/${copy.id}/parts/${part.id}`,
        manager,
      );
      for (const [name, body] of unzipped(res.body as Buffer))
        files.set(name, body);
    }
    const customers = files.get('Customer.csv') ?? '';
    expect(customers.startsWith('﻿')).toBe(true);
    expect(customers).toContain(NATIONAL);
    expect(customers.split('\r\n')[0]).not.toContain('nationalIdKey');
  });
});

describe('who downloads it, and until when', () => {
  let copy: Copy;
  const path = () =>
    `/office-data-exports/${copy.id}/parts/${copy.parts[0].id}`;
  beforeAll(async () => {
    copy = await taken(managerB);
  }, 120_000);

  it('asks for the second proof, and records the download before the bytes', async () => {
    await call('get', path(), managerB).expect(403);
    const exported = () =>
      rawPrisma.auditLogEntry.count({
        where: { organizationId: B, entityId: copy.id, action: 'EXPORT' },
      });
    expect(await exported()).toBe(0);
    await stepUp(managerB);
    expect((await file(path(), managerB)).status).toBe(200);
    expect(await exported()).toBe(1);
  });

  it('another office is told there is no such copy, and a holder of another code is refused', async () => {
    await call('get', path(), manager).expect(404);
    await stepUp(clerk);
    await call('get', path(), clerk).expect(403);
    expect((await copies(manager)).exports.map((e) => e.id)).not.toContain(
      copy.id,
    );
  });

  it('is served on its last day and refused the day after', async () => {
    const lastDay = (days: number) =>
      asOwner(
        `UPDATE "OfficeDataExport" SET "availableUntil" = $2::date WHERE "id" = $1`,
        copy.id,
        new Date(todayInJordan().getTime() + days * DAY_MS)
          .toISOString()
          .slice(0, 10),
      );
    await lastDay(0);
    expect((await file(path(), managerB)).status).toBe(200);
    await lastDay(-1);
    await refused(
      'get',
      path(),
      managerB,
      undefined,
      422,
      'OFFICE_EXPORT_NO_LONGER_AVAILABLE',
    );
    expect(
      (await copies(managerB)).exports.find((e) => e.id === copy.id)?.available,
    ).toBe(false);
  });

  it('a copy that did not reach its end hands nothing over', async () => {
    await asOwner(
      `UPDATE "OfficeDataExport" SET "finishedAt" = NULL, "failedAt" = now() WHERE "id" = $1`,
      copy.id,
    );
    await refused(
      'get',
      path(),
      managerB,
      undefined,
      422,
      'OFFICE_EXPORT_NOT_READY',
    );
  });
});

describe('an erased customer does not live on in an older copy', () => {
  it('the erasure empties the copy taken before it, and the next copy does not hold him', async () => {
    const name = `راحل عن المكتب ${RUN}`;
    const customer = await rawPrisma.customer.create({
      data: {
        organizationId: A,
        customerType: 'INDIVIDUAL',
        legalName: name,
        ownerUserId: manager.userId,
      },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: A, customerId: customer.id },
    });
    const insurer = await rawPrisma.insurer.create({
      data: { organizationId: A, legalName: `شركة ${RUN}`, isActive: true },
    });
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: A,
        customerId: customer.id,
        opportunityId: opportunity.id,
        insurerId: insurer.id,
        insuranceLine: 'Motor Comprehensive',
        requestedPremium: '10.000',
        placedByUserId: manager.userId,
        expiryDate: new Date('2018-01-01'),
      },
    });
    await asOwner(
      `UPDATE "Policy" SET "status" = 'EXPIRED' WHERE "id" = $1`,
      policy.id,
    );

    await stepUp(manager);
    const before = await taken(manager);
    expect(await textOf(before, manager)).toContain(name);

    const batch = await ok<{ id: string }>(
      'post',
      '/disposal-batches',
      manager,
      { customerIds: [customer.id] },
    );
    await ok('post', `/disposal-batches/${batch.id}/manager-approve`, manager);
    await stepUp(officer);
    await ok('post', `/disposal-batches/${batch.id}/dpo-approve`, officer);
    await asOwner(
      `UPDATE "DisposalBatch" SET "dpoApprovedAt" = $2::timestamp WHERE "id" = $1`,
      batch.id,
      new Date(Date.now() - 9 * DAY_MS),
    );
    const system = await rawPrisma.user.findFirstOrThrow({
      where: { organizationId: A, email: SYSTEM_ACCOUNT.email },
    });
    await app
      .get(OrgContextService)
      .runAs(A, () =>
        app.get(DisposalBatchService, { strict: false }).runDue(system.id),
      );
    const erased = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customer.id },
    });
    expect(erased.identityErasedAt).not.toBeNull();

    const old = (await copies(manager)).exports.find((e) => e.id === before.id);
    expect(old).toMatchObject({ emptiedByErasure: true, available: false });
    await refused(
      'get',
      `/office-data-exports/${before.id}/parts/${before.parts[0].id}`,
      manager,
      undefined,
      422,
      'OFFICE_EXPORT_EMPTIED_BY_ERASURE',
    );

    const after = await taken(manager);
    expect(after.state).toBe('FINISHED');
    expect(await textOf(after, manager)).not.toContain(name);
  }, 120_000);

  it('a copy still being made when somebody is erased stops, and keeps nothing of him', async () => {
    const running = await rawPrisma.officeDataExport.create({
      data: {
        organizationId: A,
        format: 'CSV',
        reason: REASON,
        contents: {},
        availableUntil: new Date(Date.now() + DAY_MS),
        requestedByUserId: manager.userId,
      },
    });
    const repo = app.get(OfficeExportRepository, { strict: false });
    await app.get(OrgContextService).runAs(A, async () => {
      const now = await repo.erasedIdentities();
      const part = {
        exportId: running.id,
        position: 1,
        title: 'DATA',
        fileName: 'x.zip',
        contentType: 'application/zip',
        bytes: Buffer.from('sealed'),
        encryptionKeyId: 'k',
        uploadedByUserId: manager.userId,
      };
      // One more erasure than when it began.
      await expect(repo.addPart(part, now - 1)).rejects.toThrow(
        ErasedMeanwhile,
      );
      await expect(
        repo.finish(
          running.id,
          { areas: [], files: { listed: 0, handedOver: 0 } },
          now - 1,
        ),
      ).rejects.toThrow(ErasedMeanwhile);
      await repo.fail(running.id);
    });
    expect(
      await rawPrisma.officeDataExportPart.count({
        where: { exportId: running.id },
      }),
    ).toBe(0);
  });
});

describe('a paper of the top grade on an application', () => {
  it('is named in the copy and not handed over in it, and an ordinary one is', async () => {
    const filer = await userIn(
      app,
      B,
      await roleWith(B, 'M11X_FILER', ['document.create']),
      'm11xf',
    );
    const paper = async (
      category: 'FORM_ATTACHMENT' | 'SIGNED_FORM',
      classification: 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL',
    ) => {
      const sent = await http()
        .post('/papers')
        .set(bearer(filer.accessToken))
        .attach('file', PNG, {
          filename: `${category}-${classification}.png`,
          contentType: 'image/png',
        })
        .expect(201);
      const { id } = sent.body as { id: string };
      const { id: customerId } = await rawPrisma.customer.findFirstOrThrow({
        where: { organizationId: B },
      });
      await rawPrisma.document.update({
        where: { id },
        data: { category, classification, customerId },
      });
      await rawPrisma.unsavedPaper.deleteMany({ where: { paperId: id } });
      return id;
    };
    const medical = await paper('FORM_ATTACHMENT', 'HIGHLY_CONFIDENTIAL');
    const signed = await paper('SIGNED_FORM', 'HIGHLY_CONFIDENTIAL');
    const quote = await paper('FORM_ATTACHMENT', 'CONFIDENTIAL');
    await stepUp(managerB);
    const copy = await taken(managerB);
    expect(copy.contents?.files).toEqual({ listed: 3, handedOver: 1 });
    const given: string[] = [];
    for (const part of copy.parts.filter((p) => p.kind === 'FILES')) {
      const res = await file(
        `/office-data-exports/${copy.id}/parts/${part.id}`,
        managerB,
      );
      given.push(...unzipped(res.body as Buffer).keys());
    }
    const has = (id: string) => given.some((name) => name.includes(id));
    expect([has(medical), has(signed), has(quote)]).toEqual([
      false,
      false,
      true,
    ]);
  }, 120_000);
});
