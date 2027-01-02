import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { createProviderUser } from './utils/provider-user';
import { createTestApp } from './utils/test-app';

/**
 * LEDGER ط١٧٥ — the provider stops a row of a list every office reads, and starts it again: it is
 * offered nowhere, refused when somebody chooses it, and kept by what already holds it.
 */
let app: INestApplication<App>;
let provider: Actor;
let who: Actor;
const run = Math.random().toString(36).slice(2, 7).toUpperCase();
const officeId = `zz-c2ref-${run.toLowerCase()}`;

interface Row {
  id: string;
  nameAr: string;
  stopped: boolean;
  stoppedAt: string | null;
  stoppedByName: string | null;
  neverStopped: boolean;
}
const OWN = {
  nameEn: `ZZ row ${run}`,
  nameAr: `صف الاختبار ${run}`,
  descriptionAr: 'صف لهذا الاختبار',
  displayOrder: 9000,
};
const code = `ZZ_${run}`;
/** The office names a country by two letters; no country has these. */
const COUNTRY = 'QX';
const ids: Record<string, string> = {};
let customerId = '';
let insurerId = '';

const call = (
  method: 'get' | 'post' | 'patch' | 'put',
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
const refusedAs = async (...args: Parameters<typeof call>) => {
  const res = await call(...args);
  expect(
    res.status,
    `${args[1]} -> ${JSON.stringify(res.body)}`,
  ).toBeGreaterThanOrEqual(400);
  return (res.body as { code?: string }).code;
};
const stop = (list: string) =>
  ok<Row>('post', `/reference-rows/${list}/${ids[list]}/stop`, provider, {});
const restart = (list: string) =>
  ok<Row>('post', `/reference-rows/${list}/${ids[list]}/restart`, provider, {});
const use = async (list: string) =>
  (
    await ok<{ records: number }>(
      'get',
      `/reference-rows/${list}/${ids[list]}/use`,
      provider,
    )
  ).records;

beforeAll(async () => {
  app = await createTestApp();
  provider = await createProviderUser(app, 'c2-ref');
  await standUpOffice(officeId, `ZZ-C2REF-${run}`);
  who = await userIn(
    app,
    officeId,
    await roleWith(officeId, 'ALL', [
      'customer.create',
      'customer.read',
      'customer.update',
      'customer.360-view.read',
      'cross-border-transfer.approve',
      'insurer.read',
      'insurer.create',
      'insurer.update',
      'insurer.office-form.map',
      'payment-channel.read',
      'payment-channel.create',
      'prospect.read',
      'prospect.capture',
      'quotation.capture',
      'claim.notify',
      'rfq.insurer.update',
      'renewal.read',
      'renewal.window.manage',
      'commission-rate.manage',
      // The provider's own code, planted in an office: the act has to refuse it by itself.
      'provider.legal-value.declare',
    ]),
    'all',
  );
  const own = { ...OWN, code };
  ids.countries = (
    await rawPrisma.country.create({ data: { ...OWN, code: COUNTRY } })
  ).id;
  ids.cities = (await rawPrisma.city.create({ data: own })).id;
  ids.banks = (await rawPrisma.bank.create({ data: own })).id;
  ids.currencies = (
    await rawPrisma.currency.create({ data: { ...OWN, code: 'QXX' } })
  ).id;
  ids['legal-forms'] = (await rawPrisma.legalForm.create({ data: own })).id;
  ids['licensing-authorities'] = (
    await rawPrisma.licensingAuthority.create({ data: own })
  ).id;
  ids['business-models'] = (
    await rawPrisma.businessModel.create({ data: own })
  ).id;
  ids['business-sizes'] = (
    await rawPrisma.businessSize.create({ data: own })
  ).id;
  ids['rating-agencies'] = (
    await rawPrisma.ratingAgency.create({ data: own })
  ).id;
  ids['financial-ratings'] = (
    await rawPrisma.financialRating.create({
      data: {
        code: `${code}_A`,
        agencyCode: code,
        symbol: `Z${run}`,
        displayOrder: 9000,
      },
    })
  ).id;
  ids['decline-reasons'] = (
    await rawPrisma.declineReason.create({ data: own })
  ).id;
  ids['loss-causes'] = (await rawPrisma.lossCause.create({ data: own })).id;
  ids['insurance-lines'] = (
    await rawPrisma.insuranceLine.create({
      data: {
        code,
        nameEn: OWN.nameEn,
        nameAr: OWN.nameAr,
        category: 'GENERAL',
        displayOrder: 9000,
      },
    })
  ).id;
  customerId = (
    await rawPrisma.customer.create({
      data: {
        organizationId: officeId,
        legalName: 'شركة الصف القديم',
        customerType: 'CORPORATE',
        ownerUserId: who.userId,
      },
    })
  ).id;
  insurerId = await insurerIn(officeId, `ZZ insurer ${run}`, null);
}, 120_000);

afterAll(async () => {
  await rawPrisma.renewalWindowLine.deleteMany({
    where: { organizationId: officeId },
  });
  await rawPrisma.paymentChannel.deleteMany({
    where: { organizationId: officeId },
  });
  await removeGateFixture([officeId]);
  const where = { nameEn: OWN.nameEn };
  await rawPrisma.country.deleteMany({ where });
  await rawPrisma.city.deleteMany({ where });
  await rawPrisma.bank.deleteMany({ where });
  await rawPrisma.currency.deleteMany({ where });
  await rawPrisma.legalForm.deleteMany({ where });
  await rawPrisma.licensingAuthority.deleteMany({ where });
  await rawPrisma.businessModel.deleteMany({ where });
  await rawPrisma.businessSize.deleteMany({ where });
  await rawPrisma.ratingAgency.deleteMany({ where });
  await rawPrisma.financialRating.deleteMany({ where: { agencyCode: code } });
  await rawPrisma.declineReason.deleteMany({ where });
  await rawPrisma.lossCause.deleteMany({ where });
  await rawPrisma.insuranceLine.deleteMany({ where });
  await app?.close();
}, 120_000);

/** Where an office or the provider is offered each list, and whether the test's own row is there. */
async function offered(): Promise<Record<string, boolean>> {
  const text = async (path: string, actor: Actor) =>
    JSON.stringify(await ok<unknown>('get', path, actor));
  const lists = await ok<{
    countries: { code: string; stopped?: true }[];
    legalForms: { code: string; stopped?: true }[];
  }>('get', '/customers/form-lists', who);
  const registration = await ok<Record<string, { code: string }[]>>(
    'get',
    '/reference-data',
    provider,
  );
  const inRegistration = (list: string) =>
    registration[list].some((r) => r.code === code || r.code.startsWith('QX'));
  const scales = await text('/reference-data/rating-scales', who);
  return {
    'customer form: country': lists.countries.some(
      (r) => r.code === COUNTRY && !r.stopped,
    ),
    'customer form: legal form': lists.legalForms.some(
      (r) => r.code === code && !r.stopped,
    ),
    'registration: country': inRegistration('countries'),
    'registration: city': inRegistration('cities'),
    'registration: bank': inRegistration('banks'),
    'registration: currency': inRegistration('currencies'),
    'registration: authority': inRegistration('licensingAuthorities'),
    'registration: legal form': inRegistration('legalForms'),
    'registration: model': inRegistration('businessModels'),
    'payment channel: bank': (
      await text('/reference-data/banks', who)
    ).includes(code),
    'prospect: city': (await text('/reference-data/cities', who)).includes(
      code,
    ),
    'prospect: size': (
      await text('/reference-data/business-sizes', who)
    ).includes(code),
    'quotation: currency': (
      await text('/reference-data/currencies', who)
    ).includes('QXX'),
    'claim: cause': (await text('/reference-data/loss-causes', who)).includes(
      code,
    ),
    'request: reason': (
      await text('/reference-data/decline-reasons', who)
    ).includes(code),
    'insurer: agency': scales.includes(OWN.nameAr),
    'insurer: line': (await text('/insurance-lines', who)).includes(code),
    'renewal window: line': (await text('/renewal-settings', who)).includes(
      OWN.nameAr,
    ),
  };
}

describe('closing 2 — the provider stops a row of a reference list (e2e)', () => {
  it('before anything is stopped, every list offers the row and nothing holds it', async () => {
    expect(
      Object.entries(await offered()).filter(([, there]) => !there),
    ).toEqual([]);
    for (const list of Object.keys(ids)) {
      const rows = await ok<Row[]>('get', `/reference-rows/${list}`, provider);
      expect(rows.find((r) => r.id === ids[list])).toMatchObject({
        stopped: false,
        stoppedAt: null,
        stoppedByName: null,
        neverStopped: false,
      });
      expect(await use(list), list).toBe(0);
    }
  });

  it('records are counted before the stop: a number, and no record in the answer', async () => {
    await ok('patch', `/customers/${customerId}/file-details`, who, {
      country: COUNTRY,
      legalFormCode: code,
    });
    await ok('patch', `/insurers/${insurerId}`, who, {
      lineIds: [ids['insurance-lines']],
      ratingAgencyId: ids['rating-agencies'],
      financialStrengthRating: `Z${run}`,
      financialStrengthRatingAsOf: '2026-01-15',
    });
    await ok('post', '/payment-channels', who, {
      ownerType: 'insurer',
      insurerId,
      channelType: 'bank_transfer',
      label: 'حساب الشركة',
      bankName: OWN.nameAr,
    });
    for (const list of [
      'countries',
      'legal-forms',
      'insurance-lines',
      'rating-agencies',
      'financial-ratings',
      'banks',
    ])
      expect(await use(list), list).toBe(1);
    expect(await use('cities')).toBe(0);
    const res = await call(
      'get',
      `/reference-rows/banks/${ids.banks}/use`,
      provider,
    );
    expect(res.body).toEqual({ records: 1 });
  });

  it('a stop names who and when, is in the trail, and is not done twice', async () => {
    for (const list of Object.keys(ids)) {
      const row = await stop(list);
      expect(row, list).toMatchObject({ stopped: true });
      expect(row.stoppedAt).not.toBeNull();
      expect(row.stoppedByName).toBeTruthy();
    }
    expect(
      await refusedAs(
        'post',
        `/reference-rows/banks/${ids.banks}/stop`,
        provider,
        {},
      ),
    ).toBe('REFERENCE_ROW_ALREADY_STOPPED');
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: { entityType: 'Bank', entityId: ids.banks },
    });
    expect(trail).toHaveLength(1);
    expect(trail[0]).toMatchObject({
      action: 'UPDATE',
      userId: provider.userId,
      beforeValue: { isActive: true },
      afterValue: { isActive: false },
    });
  });

  it('it is offered nowhere', async () => {
    expect(
      Object.entries(await offered()).filter(([, there]) => there),
    ).toEqual([]);
  });

  it('and refused when it is newly chosen', async () => {
    const stopped = 'REFERENCE_ROW_IS_STOPPED';
    const other = (
      await rawPrisma.customer.create({
        data: {
          organizationId: officeId,
          legalName: 'شركة جديدة',
          customerType: 'CORPORATE',
          ownerUserId: who.userId,
        },
      })
    ).id;
    const secondInsurer = await insurerIn(officeId, `ZZ other ${run}`, null);
    const details = `/customers/${other}/file-details`;
    expect(await refusedAs('patch', details, who, { country: COUNTRY })).toBe(
      stopped,
    );
    expect(
      await refusedAs('patch', details, who, { legalFormCode: code }),
    ).toBe(stopped);
    expect(
      await refusedAs('patch', `/insurers/${secondInsurer}`, who, {
        lineIds: [ids['insurance-lines']],
      }),
    ).toBe(stopped);
    expect(
      await refusedAs('patch', `/insurers/${secondInsurer}`, who, {
        ratingAgencyId: ids['rating-agencies'],
        financialStrengthRating: `Z${run}`,
        financialStrengthRatingAsOf: '2026-01-15',
      }),
    ).toBe(stopped);
    expect(
      await refusedAs('post', '/payment-channels', who, {
        ownerType: 'insurer',
        insurerId,
        channelType: 'bank_transfer',
        label: 'حساب آخر',
        bankName: OWN.nameEn,
      }),
    ).toBe(stopped);
    expect(
      await refusedAs(
        'put',
        `/renewal-settings/lines/${ids['insurance-lines']}`,
        who,
        { daysBeforeEnd: 60 },
      ),
    ).toBe(stopped);
    expect(
      await refusedAs('post', '/commission/agreements', who, {
        insurerId,
        insuranceLine: code,
        ratePercent: '10.00',
      }),
    ).toBe(stopped);
    expect(
      await refusedAs('post', '/cross-border-transfers', who, {
        description: 'نسخة احتياطية خارج المملكة',
        destinationCountry: COUNTRY,
        legalBasis: 'explicit_consent',
      }),
    ).toBe(stopped);
  });

  it('the record that holds it shows its name and is saved with it unchanged', async () => {
    const held = await ok<{ legalFormNameAr: string; country: string }>(
      'get',
      `/customers/${customerId}`,
      who,
    );
    expect(held).toMatchObject({
      legalFormNameAr: OWN.nameAr,
      country: COUNTRY,
    });
    const lists = await ok<{ countries: object[] }>(
      'get',
      '/customers/form-lists',
      who,
    );
    expect(lists.countries).toContainEqual({
      code: COUNTRY,
      nameAr: OWN.nameAr,
      nameEn: OWN.nameEn,
      stopped: true,
    });
    await ok('patch', `/customers/${customerId}/file-details`, who, {
      country: COUNTRY,
      legalFormCode: code,
      relationshipPurpose: 'تأمين أسطول السيارات',
    });
    // Another line beside the old one: the old one stays, and only the new one was chosen today.
    const motor = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
    });
    const insurer = await ok<{
      linesOffered: { id: string; stopped?: true }[];
    }>('patch', `/insurers/${insurerId}`, who, {
      lineIds: [ids['insurance-lines'], motor.id],
      financialStrengthRatingAsOf: '2026-03-15',
      financialStrengthRating: `Z${run}`,
    });
    expect(insurer.linesOffered).toHaveLength(2);
    expect(
      insurer.linesOffered.find((l) => l.id === ids['insurance-lines']),
    ).toMatchObject({ stopped: true });
    const named = await ok<{ code: string; stopped?: true }[]>(
      'get',
      '/reference-data/decline-reasons?withStopped=true',
      who,
    );
    expect(named.find((r) => r.code === code)?.stopped).toBe(true);
  });

  it('started again, it is offered again and carries no stop', async () => {
    for (const list of Object.keys(ids)) {
      expect(await restart(list), list).toMatchObject({
        stopped: false,
        stoppedAt: null,
        stoppedByName: null,
      });
    }
    expect(
      Object.entries(await offered()).filter(([, there]) => !there),
    ).toEqual([]);
    expect(
      await refusedAs(
        'post',
        `/reference-rows/banks/${ids.banks}/restart`,
        provider,
        {},
      ),
    ).toBe('REFERENCE_ROW_ALREADY_IN_USE');
  });

  it('the dinar and Jordan are never stopped, by the api or by the database', async () => {
    const jod = await rawPrisma.currency.findFirstOrThrow({
      where: { code: 'JOD' },
    });
    const jo = await rawPrisma.country.findFirstOrThrow({
      where: { code: 'JO' },
    });
    for (const [list, id] of [
      ['currencies', jod.id],
      ['countries', jo.id],
    ])
      expect(
        await refusedAs(
          'post',
          `/reference-rows/${list}/${id}/stop`,
          provider,
          {},
        ),
      ).toBe('REFERENCE_ROW_THE_SYSTEM_RESTS_ON');
    await expect(
      rawPrisma.currency.update({
        where: { id: jod.id },
        data: { isActive: false },
      }),
    ).rejects.toThrow(/dinar_is_never_stopped/);
  });

  it('an office stops nothing, even holding the code, and a list that is not one is not found', async () => {
    expect(
      await refusedAs(
        'post',
        `/reference-rows/banks/${ids.banks}/stop`,
        who,
        {},
      ),
    ).toBe('PROVIDER_ONLY_ACT');
    expect((await call('get', '/reference-rows/users', provider)).status).toBe(
      404,
    );
    const row = await rawPrisma.bank.findUniqueOrThrow({
      where: { id: ids.banks },
    });
    expect(row.isActive).toBe(true);
  });
});
