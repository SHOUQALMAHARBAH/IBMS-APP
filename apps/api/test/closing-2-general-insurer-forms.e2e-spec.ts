import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  bearer,
  chainIn,
  insurerIn,
  removeGateFixture,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { readyToTrade } from './utils/gate-journey';
import { createProviderUser } from './utils/provider-user';
import { createTestApp } from './utils/test-app';

/**
 * LEDGER ط٣١٨ — an insurance company's general forms, which the provider keeps: entered, changed by a
 * new version, stopped; and what a request of an office begins with. Every form goes through the api.
 */
let app: INestApplication<App>;
let provider: Actor;
let who: Actor;
const run = Math.random().toString(36).slice(2, 7);
const officeId = `zz-c2gf-${run}`;
let masterId = '';
let lineId = '';
/** Three companies of the office: one whose form it entered itself, one without, and one it registered. */
let ownForm = '';
let generalForm = '';
let noForm = '';
let opportunityId = '';

interface Form {
  id: string;
  version: number;
  retiredAt: string | null;
  createdAt: string;
  fields: { labelAr: string | null; labelEn: string | null }[];
}
const call = (
  method: 'get' | 'post',
  path: string,
  actor: Actor,
  body?: object,
) => {
  const req = request(app.getHttpServer())
    [method](path)
    .set(bearer(actor.accessToken));
  return body === undefined ? req : req.send(body);
};
const ok = async <T>(...args: Parameters<typeof call>): Promise<T> => {
  const res = await call(...args);
  expect(
    [200, 201],
    `${args[0]} ${args[1]} -> ${JSON.stringify(res.body)}`,
  ).toContain(res.status);
  return res.body as T;
};
const refused = async (...args: Parameters<typeof call>) => {
  const res = await call(...args);
  return [res.status, (res.body as { code?: string }).code];
};
const forms = () => `/insurer-masters/${masterId}/form-templates`;
const fieldsNamed = (...names: string[]) =>
  names.map((labelAr, displayOrder) => ({
    fieldKey: `field_${displayOrder + 1}`,
    labelAr,
    dataType: 'TEXT',
    isRequired: displayOrder === 0,
    displayOrder,
  }));
const save = (...names: string[]) =>
  ok<Form>('post', forms(), provider, {
    insuranceLineId: lineId,
    fields: fieldsNamed(...names),
  });
const resolved = (insurerId: string) =>
  ok<{ source?: string; template?: Form }>(
    'get',
    `/insurers/${insurerId}/form-templates/resolved?lineId=${lineId}`,
    who,
  );
/** What the company's line of the request is filled on. */
async function formOf(insurerId: string) {
  const line = await rawPrisma.rFQInsurer.findFirstOrThrow({
    where: { organizationId: officeId, insurerId },
  });
  return ok<{
    source: string;
    templateVersion: number | null;
    fields: { labelAr: string | null }[];
  }>('get', `/rfq-insurers/${line.id}/form`, who);
}

beforeAll(async () => {
  app = await createTestApp();
  provider = await createProviderUser(app, 'c2-gf');
  const office = await standUpOffice(officeId, `ZZ-C2GF-${run}`);
  who = await userIn(app, officeId, office.roleId, 'placement');
  await readyToTrade(officeId, who.userId);
  lineId = (
    await rawPrisma.insuranceLine.findUniqueOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
    })
  ).id;
  masterId = (
    await rawPrisma.insurerMaster.create({
      data: {
        legalName: `ZZ general forms ${run}`,
        legalNameAr: `شركة النماذج العامة ${run}`,
        linesOffered: [],
      },
    })
  ).id;
  generalForm = (
    await rawPrisma.insurer.create({
      data: { organizationId: officeId, insurerMasterId: masterId },
    })
  ).id;
  ownForm = await insurerIn(officeId, `ZZ own form ${run}`, null);
  noForm = await insurerIn(officeId, `ZZ no form ${run}`, null);
  await ok('post', `/insurers/${ownForm}/form-templates`, who, {
    lineId,
    fields: fieldsNamed('خانة المكتب'),
  });
  opportunityId = (
    await chainIn(officeId, who.userId, `شركة طالبة العروض ${run}`)
  ).opportunityId;
}, 120_000);

afterAll(async () => {
  await rawPrisma.rFQInsurer.updateMany({
    where: { organizationId: officeId },
    data: { generalFormTemplateId: null },
  });
  await removeGateFixture([officeId]);
  if (masterId !== '') {
    await rawPrisma.insurerFormTemplate.deleteMany({
      where: { insurerMasterId: masterId },
    });
    await rawPrisma.insurerMaster.delete({ where: { id: masterId } });
  }
  await app?.close();
});

describe('the general forms of an insurance company', () => {
  it('the provider enters one in Arabic alone, and each change is a new version', async () => {
    expect(
      (await ok<{ id: string }[]>('get', '/insurer-masters', provider)).some(
        (row) => row.id === masterId,
      ),
    ).toBe(true);
    expect(await ok('get', forms(), provider)).toEqual([]);

    const first = await save('اسم المؤمن له', 'رقم المركبة');
    expect([first.version, first.retiredAt]).toEqual([1, null]);
    expect(first.fields[0]).toMatchObject({
      labelAr: 'اسم المؤمن له',
      labelEn: null,
      isRequired: true,
    });
    expect((await save('اسم المؤمن له')).version).toBe(2);
    expect(
      (await ok<Form[]>('get', forms(), provider)).map((f) => [
        f.version,
        f.fields.length,
      ]),
    ).toEqual([
      [2, 1],
      [1, 2],
    ]);
  });

  it('a box with no name, a list with no choices and two boxes of one key are refused', async () => {
    const send = (fields: object[]) =>
      refused('post', forms(), provider, { insuranceLineId: lineId, fields });
    const [box] = fieldsNamed('خانة');
    expect(await send([{ ...box, labelAr: undefined }])).toEqual([
      422,
      'FORM_MAPPING_FIELD_HAS_NO_NAME',
    ]);
    expect(await send([{ ...box, dataType: 'ENUM', options: [] }])).toEqual([
      422,
      'FORM_MAPPING_ENUM_NEEDS_OPTIONS',
    ]);
    expect(await send([box, { ...box, displayOrder: 1 }])).toEqual([
      422,
      'FORM_MAPPING_DUPLICATE_KEYS',
    ]);
  });

  it('a request begins on it only where the office has no form of its own, and stays on its version', async () => {
    expect((await resolved(generalForm)).source).toBe('SHARED');
    expect((await resolved(ownForm)).source).toBe('OFFICE');

    await ok('post', '/rfqs', who, {
      opportunityId,
      insuranceLine: 'Motor Comprehensive',
      insurerIds: [ownForm, generalForm, noForm],
    });
    expect(await formOf(ownForm)).toMatchObject({
      source: 'INSURER_FORM',
      fields: [{ labelAr: 'خانة المكتب' }],
    });
    expect(await formOf(generalForm)).toMatchObject({
      source: 'INSURER_FORM',
      templateVersion: 2,
      fields: [{ labelAr: 'اسم المؤمن له' }],
    });
    expect((await formOf(noForm)).source).toBe('OFFICE_FORM');

    await save('خانة جديدة');
    expect((await formOf(generalForm)).templateVersion).toBe(2);
  });

  it('a stopped form is taken by no new request, and the one that holds it keeps it', async () => {
    const stop = () =>
      call('post', `${forms()}/retire`, provider, { insuranceLineId: lineId });
    const res = await stop();
    expect(res.status).toBe(200);
    expect((res.body as Form).retiredAt).not.toBeNull();
    const again = await stop();
    expect([again.status, (again.body as { code: string }).code]).toEqual([
      409,
      'GENERAL_FORM_NOT_IN_USE',
    ]);

    expect(await resolved(generalForm)).toEqual({});
    expect(
      await ok('get', `${forms()}/current?insuranceLineId=${lineId}`, who),
    ).toEqual({});
    expect(await formOf(generalForm)).toMatchObject({
      source: 'INSURER_FORM',
      templateVersion: 2,
    });

    expect((await save('اسم المؤمن له')).version).toBe(4);
    expect((await resolved(generalForm)).template?.version).toBe(4);
  });

  it('an office reads the forms and stops none, and the database keeps a version as it was', async () => {
    expect((await ok<Form[]>('get', forms(), who)).length).toBe(4);
    expect(
      (
        await refused('post', `${forms()}/retire`, who, {
          insuranceLineId: lineId,
        })
      )[0],
    ).toBe(403);
    const [latest] = await ok<Form[]>('get', forms(), provider);
    await expect(
      rawPrisma.insurerFormTemplate.update({
        where: { id: latest.id },
        data: { version: 9 },
      }),
    ).rejects.toThrow('GENERAL_FORM_VERSION_IS_KEPT');
    await expect(
      rawPrisma.insurerFormField.updateMany({
        where: { templateId: latest.id },
        data: { labelAr: 'غير ذلك' },
      }),
    ).rejects.toThrow('GENERAL_FORM_VERSION_IS_KEPT');
  });
});
