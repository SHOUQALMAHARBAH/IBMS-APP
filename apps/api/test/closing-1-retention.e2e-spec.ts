import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OperationFormTemplate } from '../src/modules/operation-form/operation-form.service';
import { removeGateFixture } from './utils/gate-fixture';
import { destructionAnswers } from './utils/destruction-answers';
import { RecordsOffice, type Actor } from './utils/records-office';
import { jordanDay } from './utils/transfer';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';

/** CLOSING STAGE 1, TASK H item 3 — PRIV-STD-03, PRIV-SOP-07 and 08, PRIV-FRM-10, over HTTP and the database. */
let app: INestApplication<App>;
let o: RecordsOffice;
let other: RecordsOffice;
let alone: RecordsOffice;
let manager: Actor;
let manager2: Actor;
let officer: Actor;
let keeper: Actor;
let nobody: Actor;
let otherOfficer: Actor;
let both: Actor;

interface Batch {
  id: string;
  status: string;
  certificate: {
    serialYear: number | null;
    serialNumber: number | null;
    issuedByUserId: string;
    issuedByName: string | null;
    secondSignedAt: string | null;
    secondSignedByName: string | null;
    vendorPaperName: string | null;
    answers: { key: string; value: string | null }[];
  } | null;
}
const says = (batch: Batch, box: string) =>
  batch.certificate?.answers.find(({ key }) => key === box)?.value ?? null;

/** A batch whose destruction was done: how it got there is module 11's own test. */
async function destroyed(
  office: RecordsOffice,
  by: { manager: Actor; officer: Actor },
): Promise<string> {
  const row = await rawPrisma.disposalBatch.create({
    data: {
      organizationId: office.id,
      status: 'EXECUTED',
      nominatedByUserId: by.manager.userId,
      managerApprovedByUserId: by.manager.userId,
      dpoApprovedByUserId: by.officer.userId,
      // The database writes the day of the approval itself: today.
      executedAt: new Date(),
    },
  });
  return row.id;
}
const mine = () => destroyed(o, { manager, officer });
const at = (id: string, act = '') => `/disposal-batches/${id}${act}`;
const filled = (over: object = {}) => ({
  answers: destructionAnswers(jordanDay()),
  ...over,
});
const issued = async () => {
  const id = await mine();
  return o.done<Batch>('post', at(id, '/certificate'), officer, filled());
};

beforeAll(async () => {
  app = await createTestApp();
  o = await new RecordsOffice(app, 'retention').open();
  manager = await o.person('Manager', ['retention.dispose.nominate']);
  manager2 = await o.person('Second', ['retention.dispose.nominate']);
  officer = await o.person('Officer', ['retention.dispose.approve']);
  keeper = await o.person('Keeper', [
    'retention-schedule.update',
    'retention-schedule.confirm',
  ]);
  nobody = await o.person('Nobody', ['customer.read']);
  other = await new RecordsOffice(app, 'retention-b').open();
  otherOfficer = await other.person('OfficerB', [
    'retention.dispose.approve',
    'retention.dispose.nominate',
  ]);
  alone = await new RecordsOffice(app, 'retention-c').open('COMBINED');
  both = await alone.person('Both', [
    'retention.dispose.approve',
    'retention.dispose.nominate',
  ]);
}, 240_000);

afterAll(async () => {
  await removeGateFixture([o.id, other.id, alone.id]);
  await app?.close();
}, 120_000);

describe('the certificate of destruction', () => {
  it('asks only for what the system cannot know', async () => {
    const { form, outsideParties } = await o.done<{
      form: OperationFormTemplate;
      outsideParties: unknown[];
    }>('get', '/disposal-batches/certificate-form', officer);
    expect(form.boxes.map(({ key }) => key)).toEqual([
      'f004',
      'f007',
      'f008',
      'f010',
      'f011',
    ]);
    expect(outsideParties).toEqual([]);
  });

  it('is completed by one employee and signed by another, and only then is the batch closed', async () => {
    const batch = await issued();
    expect(batch.certificate).toMatchObject({
      serialNumber: expect.any(Number) as number,
      issuedByUserId: officer.userId,
      secondSignedAt: null,
      vendorPaperName: null,
    });
    expect(says(batch, 'f011')).toBe('مقر المكتب، غرفة الخوادم');
    expect(says(batch, 'f012')).toContain('داخلية');
    expect(says(batch, 'f005')).toMatch(/^\d+$/);

    const close = at(batch.id, '/close');
    const sign = at(batch.id, '/certificate/sign');
    expect(await o.refused('post', close, officer)).toBe(
      '422 CERTIFICATE_NEEDS_ITS_SECOND_SIGNATURE',
    );
    expect(await o.refused('post', sign, officer)).toBe(
      '422 CERTIFICATE_NEEDS_ANOTHER_SIGNER',
    );
    const signed = await o.done<Batch>('post', sign, manager);
    expect(signed.certificate?.secondSignedAt).not.toBeNull();
    expect(signed.certificate?.secondSignedByName).toBeTruthy();
    expect(await o.refused('post', sign, manager2)).toBe(
      '409 CERTIFICATE_ALREADY_SIGNED_TWICE',
    );
    expect((await o.done<Batch>('post', close, officer)).status).toBe('CLOSED');

    const form = await rawPrisma.filledForm.findFirstOrThrow({
      where: { disposalBatchId: batch.id },
    });
    expect(form.state).toBe('COMPLETE');
  });

  it('two people signing at once leave one second signature', async () => {
    const { id } = await issued();
    const answers = await Promise.all(
      [manager, manager2].map((who) =>
        o.send('post', at(id, '/certificate/sign'), who),
      ),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('the database refuses a second signature by whoever issued it', async () => {
    const { id } = await issued();
    await expect(
      rawPrisma.certificateOfDestruction.update({
        where: { disposalBatchId: id },
        data: {
          secondSignerUserId: officer.userId,
          secondSignedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/second_signer/);
  });

  it('is refused empty, before the destruction, on an impossible day and a second time', async () => {
    const id = await mine();
    const path = at(id, '/certificate');
    const empty = await o.send('post', path, officer, {
      answers: destructionAnswers(jordanDay(), { f011: '' }),
    });
    expect(empty.status).toBe(422);
    for (const day of [jordanDay(1), jordanDay(-30)])
      expect(
        await o.refused('post', path, officer, {
          answers: destructionAnswers(day),
        }),
      ).toBe('422 DESTRUCTION_DAY_IS_NOT_POSSIBLE');
    await o.done('post', path, officer, filled());
    expect(await o.refused('post', path, officer, filled())).toBe(
      '409 CERTIFICATE_ALREADY_ISSUED',
    );
    const early = await rawPrisma.disposalBatch.create({
      data: { organizationId: o.id, nominatedByUserId: manager.userId },
    });
    expect(
      await o.refused('post', at(early.id, '/certificate'), officer, filled()),
    ).toBe('422 CERTIFICATE_NEEDS_EXECUTED_DISPOSAL');
  });

  it('an outside party that destroyed it is named, and its own certificate is filed and served', async () => {
    const vendor = await rawPrisma.vendor.create({
      data: {
        organizationId: o.id,
        name: 'شركة إتلاف الوثائق (وهمية)',
        vendorType: 'printing_archiving',
      },
    });
    const id = await mine();
    const path = at(id, '/certificate');
    expect(
      await o.refused('post', path, officer, filled({ vendorId: vendor.id })),
    ).toBe('422 DESTRUCTION_NEEDS_THE_PARTYS_CERTIFICATE');
    const batch = await o.done<Batch>(
      'post',
      path,
      officer,
      filled({
        vendorId: vendor.id,
        paperId: await o.paper(officer, 'شهادة المورد.pdf'),
      }),
    );
    expect(batch.certificate?.vendorPaperName).toBe('شهادة المورد.pdf');
    expect(says(batch, 'f012')).toBe('شركة إتلاف الوثائق (وهمية)');
    const paper = at(id, '/vendor-certificate');
    expect((await o.download(paper, manager)).byteLength).toBeGreaterThan(0);
    expect(await o.refused('get', paper, nobody)).toContain('403');
    // Its certificate stands for the second signature.
    expect(
      (await o.done<Batch>('post', at(id, '/close'), officer)).status,
    ).toBe('CLOSED');
  });

  it('an office of one person closes it, and the missing signature stays in sight', async () => {
    const maker = await alone.person('Maker', ['retention.dispose.nominate']);
    const id = await destroyed(alone, { manager: maker, officer: both });
    await alone.done('post', at(id, '/certificate'), both, filled());
    const closed = await alone.done<Batch>('post', at(id, '/close'), both);
    expect(closed.status).toBe('CLOSED');
    expect(closed.certificate?.secondSignedAt).toBeNull();
  });

  it('is nobody else’s: another office, and a person without the code', async () => {
    const { id } = await issued();
    const paper = at(id, '/vendor-certificate');
    const acts = [at(id, '/certificate'), at(id, '/certificate/sign')];
    for (const path of acts) {
      const theirs = await other.send('post', path, otherOfficer, filled());
      expect(theirs.status).toBe(404);
      expect(await o.refused('post', path, nobody, filled())).toContain('403');
    }
    expect((await other.send('get', paper, otherOfficer)).status).toBe(404);
    expect(await o.refused('post', acts[0], manager, filled())).toContain(
      '403',
    );
  });
});

describe('the retention table', () => {
  it('gives each category its owner, before and after its period is confirmed', async () => {
    const department = await rawPrisma.department.create({
      data: { organizationId: o.id, nameAr: 'المطالبات (وهمية)' },
    });
    const item = await rawPrisma.retentionScheduleItem.create({
      data: {
        organizationId: o.id,
        recordCategory: 'SettledClaimFile',
        retentionPeriodMonths: 24,
        setByUserId: keeper.userId,
      },
    });
    const path = `/retention-schedule/${item.id}/owner`;
    const body = { ownerDepartmentId: department.id };
    const row = await o.done<{ ownerDepartment: { nameAr: string } }>(
      'patch',
      path,
      keeper,
      body,
    );
    expect(row.ownerDepartment.nameAr).toBe('المطالبات (وهمية)');
    await rawPrisma.retentionScheduleItem.update({
      where: { id: item.id },
      data: {
        confirmedByLegalCounselAt: new Date(),
        confirmedByLegalCounselByUserId: officer.userId,
      },
    });
    await o.done('patch', path, keeper, body);
    expect(await o.refused('patch', path, officer, body)).toContain('403');

    const theirs = await rawPrisma.department.create({
      data: { organizationId: other.id, nameAr: 'دائرة مكتب آخر' },
    });
    const refused = await o.send('patch', path, keeper, {
      ownerDepartmentId: theirs.id,
    });
    expect(refused.status).toBe(404);
    const offered = await o.done<{ id: string }[]>(
      'get',
      '/admin/departments',
      keeper,
    );
    expect(offered.map(({ id }) => id)).toContain(department.id);
  });
});
