import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  type Chain,
  chainIn,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { uploadPaper } from './paper-fixture';

/**
 * MODULE 7 PART 3 — items 9 to 15: what a policy says when it is issued, who is in it, which others it
 * resembles, and what an endorsement changes from its own date. Over HTTP, in one office of its own.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M7P-${RUN}`;
const OFFICE = `zz-m7p-${RUN}`;
const CODES = [
  'policy.create',
  'policy.issue',
  'policy.read',
  'policy.check',
  'endorsement.create',
  'endorsement.apply',
  'endorsement.read',
] as const;
const REASON = 'النسخة وصلت من الشركة ناقصة';
const DAY_MS = 86_400_000;
const inDays = (n: number) =>
  new Date(Date.now() + n * DAY_MS).toISOString().slice(0, 10);

let app: INestApplication<App>;
let a: Actor;
let reader: Actor;
let insurerId = '';
let otherInsurerId = '';
let seq = 0;

const http = () => request(app.getHttpServer());
const get = (path: string, as: Actor = a) =>
  http().get(path).set(bearer(as.accessToken));
const post = (path: string, body: object = {}, as: Actor = a) =>
  http().post(path).set(bearer(as.accessToken)).send(body);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

type LineCode =
  'MOTOR_COMPREHENSIVE' | 'LIFE_INDIVIDUAL' | 'FIRE_ALLIED_PERILS';

const newChain = () => chainIn(OFFICE, a.userId, `${FIXTURE} عميل ${++seq}`);

/** A policy the insurer has confirmed and has not issued yet. */
async function placed(
  chain?: Chain,
  line: LineCode = 'FIRE_ALLIED_PERILS',
  insurer = insurerId,
): Promise<{ id: string; chain: Chain }> {
  const mine = chain ?? (await newChain());
  const row = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: line },
    select: { id: true, nameEn: true },
  });
  const opportunity = chain
    ? await rawPrisma.opportunity.create({
        data: { organizationId: OFFICE, customerId: mine.customerId },
      })
    : { id: mine.opportunityId };
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: OFFICE,
      opportunityId: opportunity.id,
      customerId: mine.customerId,
      insurerId: insurer,
      insuranceLine: row.nameEn,
      insuranceLineId: row.id,
      status: 'PLACEMENT_CONFIRMED',
      requestedPremium: '1000.000',
      placedByUserId: a.userId,
    },
    select: { id: true },
  });
  return { id: policy.id, chain: mine };
}

const CONTENT = {
  insurerAddress: 'عمّان، شارع الاختبار',
  subjectMatter: 'مستودع',
  natureOfRisks: 'حريق',
  concludedOn: inDays(-3),
  inceptionTime: '12:00',
  lossReportingPeriod: 7,
  lossReportingUnit: 'DAYS',
  insurerSignedOn: inDays(-3),
  insuredSignedOn: inDays(-2),
};
const INSURED = { role: 'INSURED', fullName: 'العميل', address: 'عمّان' };

const issuance = (extra: object = {}) => ({
  policyNumber: `${FIXTURE}-${++seq}`,
  issuedPremium: '1000.000',
  inceptionDate: inDays(-30),
  expiryDate: inDays(335),
  schedule: {
    limits: { الحد: '1000.000' },
    sumsInsured: { BUILDING: '5000.000' },
    namedPerils: ['FIRE'],
  },
  documents: [],
  content: CONTENT,
  parties: [INSURED],
  ...extra,
});

interface Detail {
  expiryDate: string;
  schedules: {
    effectiveFrom: string;
    effectiveTo: string | null;
    sumsInsured: Record<string, string>;
    namedPerils: string[];
    inForceToday: boolean;
  }[];
  contract: {
    content: { lossReportingPeriod: number; inceptionTime: string } | null;
    parties: {
      role: string;
      fullName: string;
      sharePercent: string | null;
      inForceToday: boolean;
      sourceEndorsementId: string | null;
    }[];
    declarations: {
      kind: string;
      missing: string[];
      others: { policyNumber: string | null }[];
      reason: string;
      declaredByName: string | null;
    }[];
    coverNote: { coverNoteNumber: string } | null;
  };
}
const detail = async (id: string) =>
  (await get(`/policies/${id}`).expect(200)).body as Detail;

async function active(line: LineCode, extra: object = {}): Promise<string> {
  const { id } = await placed(undefined, line);
  const res = await post(`/policies/${id}/issuance`, issuance(extra));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  // Checking and delivery are other acts; the row is put where an endorsement starts.
  await rawPrisma.policy.update({ where: { id }, data: { status: 'ACTIVE' } });
  return id;
}

async function applied(policyId: string, body: object): Promise<string> {
  const created = await post(`/policies/${policyId}/endorsements`, body);
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const { id } = created.body as { id: string };
  await post(`/endorsements/${id}/advance`).expect(201);
  await post(`/endorsements/${id}/advance`).expect(201);
  const priced = await post(`/endorsements/${id}/calculate-adjustment`);
  expect(priced.status, JSON.stringify(priced.body)).toBeLessThan(300);
  const done = await post(`/endorsements/${id}/apply`);
  expect(done.status, JSON.stringify(done.body)).toBeLessThan(300);
  return id;
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE, FIXTURE);
  a = await userIn(app, OFFICE, await roleWith(OFFICE, 'POL', CODES), 'a');
  reader = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'READ', ['policy.read']),
    'r',
  );
  insurerId = await insurerIn(OFFICE, `${FIXTURE} insurer`, null);
  otherInsurerId = await insurerIn(OFFICE, `${FIXTURE} insurer 2`, null);
}, 120_000);

afterAll(async () => {
  await removeGateFixture([OFFICE]);
  await app?.close();
}, 120_000);

describe('the minimum content of a contract (item 9)', () => {
  it('names what is missing, takes a reason for it, and keeps both on the policy', async () => {
    const { id } = await placed();
    const incomplete = issuance({
      content: {
        ...CONTENT,
        lossReportingPeriod: undefined,
        lossReportingUnit: undefined,
      },
      parties: [{ ...INSURED, address: undefined }],
    });
    const check = await post(`/policies/${id}/issuance/check`, incomplete);
    expect(check.status, JSON.stringify(check.body)).toBe(200);
    expect((check.body as { missing: string[] }).missing).toEqual([
      'INSURED_ADDRESS',
      'LOSS_REPORTING_PERIOD',
    ]);
    const refused = await post(`/policies/${id}/issuance`, incomplete);
    expect([refused.status, codeOf(refused)]).toEqual([
      422,
      'POLICY_MISSING_CONTENT_NEEDS_REASON',
    ]);
    await post(`/policies/${id}/issuance`, {
      ...incomplete,
      missingContentReason: REASON,
    }).expect(201);
    const { contract } = await detail(id);
    expect(contract.declarations).toMatchObject([
      {
        kind: 'MISSING_CONTENT',
        missing: ['INSURED_ADDRESS', 'LOSS_REPORTING_PERIOD'],
        reason: REASON,
      },
    ]);
    expect(contract.declarations[0].declaredByName).toBeTruthy();
  });

  it('a complete one asks for nothing and reads back as it was typed', async () => {
    const { id } = await placed();
    await post(`/policies/${id}/issuance`, issuance()).expect(201);
    const { contract, schedules } = await detail(id);
    expect(contract.content).toMatchObject({
      lossReportingPeriod: 7,
      inceptionTime: '12:00',
    });
    expect(contract.declarations).toEqual([]);
    // Item 14 — stored in the words the quotation is read in, so the check compares like with like.
    expect(schedules[0].namedPerils).not.toContain('FIRE');
  });

  it('a loss-reporting number without its unit is refused', async () => {
    const { id } = await placed();
    const res = await post(
      `/policies/${id}/issuance`,
      issuance({ content: { ...CONTENT, lossReportingUnit: undefined } }),
    );
    expect([res.status, codeOf(res)]).toEqual([
      422,
      'LOSS_REPORTING_PERIOD_NEEDS_ITS_UNIT',
    ]);
  });

  it('no last day, no policy', async () => {
    const { id } = await placed();
    const res = await post(
      `/policies/${id}/issuance`,
      issuance({ expiryDate: undefined }),
    );
    expect([res.status, codeOf(res)]).toEqual([422, 'POLICY_PERIOD_REQUIRED']);
  });

  it('nobody issues, or checks before issuing, without the code', async () => {
    const { id } = await placed();
    await post(`/policies/${id}/issuance/check`, issuance(), reader).expect(
      403,
    );
    await get(`/policies/${id}/issuance-lists`, reader).expect(403);
  });
});

describe('zero premium (item 12)', () => {
  it('is refused at issue with nothing around it', async () => {
    const { id } = await placed();
    const res = await post(
      `/policies/${id}/issuance`,
      issuance({ issuedPremium: '0.000', missingContentReason: REASON }),
    );
    expect([res.status, codeOf(res)]).toEqual([422, 'POLICY_PREMIUM_ZERO']);
  });
});

describe('the three persons (item 10)', () => {
  it('one filled never fills another', async () => {
    const { id } = await placed(undefined, 'LIFE_INDIVIDUAL');
    await post(
      `/policies/${id}/issuance`,
      issuance({
        parties: [
          INSURED,
          { role: 'BENEFICIARY', fullName: 'المستفيد', address: 'إربد' },
        ],
      }),
    ).expect(201);
    expect(
      (await detail(id)).contract.parties.map((p) => [p.role, p.fullName]),
    ).toEqual([
      ['INSURED', 'العميل'],
      ['BENEFICIARY', 'المستفيد'],
    ]);
  });

  it('an insured life is refused outside insurance of persons, and taken in it', async () => {
    const parties = [
      INSURED,
      { role: 'LIFE_INSURED', fullName: 'المؤمَّن عليه' },
    ];
    const fire = await placed();
    const refused = await post(
      `/policies/${fire.id}/issuance`,
      issuance({ parties }),
    );
    expect([refused.status, codeOf(refused)]).toEqual([
      422,
      'POLICY_LIFE_INSURED_ONLY_FOR_PERSONS',
    ]);
    const life = await placed(undefined, 'LIFE_INDIVIDUAL');
    expect(
      (await get(`/policies/${life.id}/issuance-lists`).expect(200)).body,
    ).toMatchObject({
      mayHaveAnInsuredLife: true,
      beneficiaryNeedsNotice: true,
    });
    await post(`/policies/${life.id}/issuance`, issuance({ parties })).expect(
      201,
    );
  });

  it('a life beneficiary changes by his own endorsement and the written notice only', async () => {
    const id = await active('LIFE_INDIVIDUAL', {
      parties: [
        INSURED,
        { role: 'BENEFICIARY', fullName: 'الأول', address: 'عمّان' },
      ],
    });
    const change = {
      type: 'NEGATIVE',
      changeType: 'change_beneficiary',
      premiumAmount: '0.000',
      effectiveFrom: inDays(-5),
    };
    const newBeneficiaries = [{ fullName: 'الثاني', address: 'الزرقاء' }];
    const path = `/policies/${id}/endorsements`;
    expect(codeOf(await post(path, change))).toBe(
      'BENEFICIARY_CHANGE_NEEDS_THE_NEW_ONE',
    );
    expect(codeOf(await post(path, { ...change, newBeneficiaries }))).toBe(
      'LIFE_BENEFICIARY_CHANGE_NEEDS_NOTICE',
    );
    const other = await post(path, {
      ...change,
      changeType: 'sum_insured_increase',
      newBeneficiaries,
    });
    expect(codeOf(other), JSON.stringify(other.body)).toBe(
      'BENEFICIARY_CHANGE_IS_ITS_OWN_ENDORSEMENT',
    );
    const endorsementId = await applied(id, {
      ...change,
      newBeneficiaries,
      noticePaperId: await uploadPaper(app, a.accessToken),
    });
    const people = (await detail(id)).contract.parties.filter(
      (p) => p.role === 'BENEFICIARY',
    );
    expect(
      people.map((p) => [p.fullName, p.inForceToday, p.sourceEndorsementId]),
    ).toEqual(
      expect.arrayContaining([
        ['الأول', false, null],
        ['الثاني', true, endorsementId],
      ]),
    );
  });
});

describe('a beneficiary’s share in per cent (module 8, decision 241/4)', () => {
  const beneficiary = (fullName: string, sharePercent?: string) => ({
    role: 'BENEFICIARY',
    fullName,
    address: 'عمّان',
    ...(sharePercent === undefined ? {} : { sharePercent }),
  });
  const sharesOf = async (id: string) =>
    (await detail(id)).contract.parties
      .filter((p) => p.role === 'BENEFICIARY' && p.inForceToday)
      .map((p) => [p.fullName, p.sharePercent]);

  it('all of them or none, they come to 100, and nobody else has one', async () => {
    const { id } = await placed(undefined, 'LIFE_INDIVIDUAL');
    const issue = (parties: object[]) =>
      post(`/policies/${id}/issuance`, issuance({ parties }));
    const refusedAs = async (parties: object[]) => {
      const res = await issue(parties);
      return [res.status, codeOf(res)];
    };
    expect(
      await refusedAs([INSURED, beneficiary('هدى', '60'), beneficiary('سعيد')]),
    ).toEqual([422, 'BENEFICIARY_SHARE_FOR_ALL_OR_NONE']);
    expect(
      await refusedAs([
        INSURED,
        beneficiary('هدى', '60'),
        beneficiary('سعيد', '30'),
      ]),
    ).toEqual([422, 'BENEFICIARY_SHARES_NOT_ONE_HUNDRED']);
    expect(await refusedAs([{ ...INSURED, sharePercent: '100' }])).toEqual([
      422,
      'SHARE_IS_FOR_A_BENEFICIARY_ONLY',
    ]);
    // Nothing, more than the whole, and a third place are not shares.
    for (const share of ['0', '0.00', '100.01', '101', '33.333', '-5', '٦٠']) {
      const res = await issue([INSURED, beneficiary('هدى', share)]);
      expect([share, res.status, codeOf(res)]).toEqual([
        share,
        400,
        'VALIDATION_FAILED',
      ]);
    }
    await issue([
      INSURED,
      beneficiary('هدى', '33.33'),
      beneficiary('سعيد', '33.33'),
      beneficiary('ريم', '33.34'),
    ]).expect(201);
    expect(await sharesOf(id)).toEqual([
      ['هدى', '33.33'],
      ['سعيد', '33.33'],
      ['ريم', '33.34'],
    ]);
  });

  it('a policy without shares reads as it did', async () => {
    const { id } = await placed(undefined, 'LIFE_INDIVIDUAL');
    await post(
      `/policies/${id}/issuance`,
      issuance({ parties: [INSURED, beneficiary('هدى'), beneficiary('سعيد')] }),
    ).expect(201);
    expect(await sharesOf(id)).toEqual([
      ['هدى', null],
      ['سعيد', null],
    ]);
  });

  it('the share travels in the endorsement that changes the beneficiaries', async () => {
    const id = await active('LIFE_INDIVIDUAL', {
      parties: [INSURED, beneficiary('الأول', '100')],
    });
    const change = {
      type: 'NEGATIVE',
      changeType: 'change_beneficiary',
      premiumAmount: '0.000',
      effectiveFrom: inDays(-5),
      noticePaperId: await uploadPaper(app, a.accessToken),
    };
    const person = (fullName: string, sharePercent?: string) => ({
      fullName,
      ...(sharePercent === undefined ? {} : { sharePercent }),
    });
    const path = `/policies/${id}/endorsements`;
    const uneven = await post(path, {
      ...change,
      newBeneficiaries: [person('الثاني', '70'), person('الثالث')],
    });
    expect([uneven.status, codeOf(uneven)]).toEqual([
      422,
      'BENEFICIARY_SHARE_FOR_ALL_OR_NONE',
    ]);
    const short = await post(path, {
      ...change,
      newBeneficiaries: [person('الثاني', '70'), person('الثالث', '20')],
    });
    expect([short.status, codeOf(short)]).toEqual([
      422,
      'BENEFICIARY_SHARES_NOT_ONE_HUNDRED',
    ]);
    const newBeneficiaries = [person('الثاني', '70'), person('الثالث', '30')];
    const endorsementId = await applied(id, { ...change, newBeneficiaries });
    const listed = (
      (await get(path).expect(200)).body as {
        id: string;
        newBeneficiaries: { fullName: string; sharePercent: string | null }[];
      }[]
    ).find((e) => e.id === endorsementId);
    expect(listed?.newBeneficiaries.map((p) => p.sharePercent)).toEqual([
      '70',
      '30',
    ]);
    expect(await sharesOf(id)).toEqual([
      ['الثاني', '70.00'],
      ['الثالث', '30.00'],
    ]);
    // The one he replaced keeps the share he had while he stood.
    expect(
      (await detail(id)).contract.parties
        .filter((p) => p.role === 'BENEFICIARY' && !p.inForceToday)
        .map((p) => [p.fullName, p.sharePercent]),
    ).toEqual([['الأول', '100.00']]);
  });

  it('the database refuses what the api would, for the beneficiaries in force together', async () => {
    const id = await active('LIFE_INDIVIDUAL', {
      parties: [INSURED, beneficiary('هدى', '60'), beneficiary('سعيد', '40')],
    });
    const rows = await rawPrisma.policyParty.findMany({
      where: { policyId: id, role: 'BENEFICIARY' },
      orderBy: { fullName: 'asc' },
    });
    const one = rows[0];
    const refusal =
      /beneficiaries of policy .* have a share|PolicyParty_share_is_a_beneficiarys/;
    // One share taken away, one share changed, one beneficiary added without a share.
    await expect(
      rawPrisma.policyParty.update({
        where: { id: one.id },
        data: { sharePercent: null },
      }),
    ).rejects.toThrow(refusal);
    await expect(
      rawPrisma.policyParty.update({
        where: { id: one.id },
        data: { sharePercent: '70' },
      }),
    ).rejects.toThrow(refusal);
    await expect(
      rawPrisma.policyParty.create({
        data: {
          organizationId: OFFICE,
          policyId: id,
          role: 'BENEFICIARY',
          fullName: 'ثالث بلا حصة',
          effectiveFrom: one.effectiveFrom,
        },
      }),
    ).rejects.toThrow(refusal);
    // A share on somebody who is not a beneficiary, and a share of nothing.
    await expect(
      rawPrisma.policyParty.updateMany({
        where: { policyId: id, role: 'INSURED' },
        data: { sharePercent: '100' },
      }),
    ).rejects.toThrow(refusal);
    await expect(
      rawPrisma.policyParty.update({
        where: { id: one.id },
        data: { sharePercent: '0' },
      }),
    ).rejects.toThrow(refusal);
    // Both changed in one transaction still come to 100, and that is taken.
    await rawPrisma.$transaction([
      rawPrisma.policyParty.update({
        where: { id: rows[0].id },
        data: { sharePercent: '25.5' },
      }),
      rawPrisma.policyParty.update({
        where: { id: rows[1].id },
        data: { sharePercent: '74.5' },
      }),
    ]);
    // Every beneficiary of a policy issued before this has no share, and one more is added freely.
    const old = await active('LIFE_INDIVIDUAL', {
      parties: [INSURED, beneficiary('قديم')],
    });
    await rawPrisma.policyParty.create({
      data: {
        organizationId: OFFICE,
        policyId: old,
        role: 'BENEFICIARY',
        fullName: 'قديم آخر',
        effectiveFrom: new Date(),
      },
    });
  });
});

describe('an endorsement wins from its date (item 11)', () => {
  it('one dated ahead is written and does not count yet', async () => {
    const id = await active('FIRE_ALLIED_PERILS');
    const raise = (sum: string, effectiveFrom: string) => ({
      // Not an increase of cover: this office holds no licence term, and that is another rule.
      type: 'NEGATIVE',
      changeType: 'coverage_amendment',
      premiumAmount: '0.000',
      effectiveFrom,
      targetCoverage: {
        limits: { الحد: '1000.000' },
        sumsInsured: { المبلغ: sum },
      },
    });
    const now = async () =>
      (await detail(id)).schedules.filter((s) => s.inForceToday);
    await applied(id, raise('9000.000', inDays(20)));
    expect(await now()).toHaveLength(1);
    expect(Object.values((await now())[0].sumsInsured)).toEqual(['5000.000']);
    // One dated before it takes its place between the two, and nothing after it is lost.
    await applied(id, raise('7000.000', inDays(-2)));
    expect(Object.values((await now())[0].sumsInsured)).toEqual(['7000.000']);
    const { schedules } = await detail(id);
    const inOrder = [...schedules].sort((x, y) =>
      x.effectiveFrom.localeCompare(y.effectiveFrom),
    );
    expect(inOrder.map((s) => Object.values(s.sumsInsured)[0])).toEqual([
      '5000.000',
      '7000.000',
      '9000.000',
    ]);
    expect(inOrder[0].effectiveTo).toBe(inOrder[1].effectiveFrom);
    expect(inOrder[1].effectiveTo).toBe(inOrder[2].effectiveFrom);
    expect(inOrder[2].effectiveTo).toBeNull();
  });
});

describe('an endorsement that says nothing of the cover (item 11)', () => {
  const cover = (sum: string, effectiveFrom: string) => ({
    type: 'NEGATIVE',
    changeType: 'coverage_amendment',
    premiumAmount: '0.000',
    effectiveFrom,
    targetCoverage: {
      limits: { الحد: '1000.000' },
      sumsInsured: { المبلغ: sum },
    },
  });
  const beneficiary = (effectiveFrom: string) => ({
    type: 'NEGATIVE',
    changeType: 'change_beneficiary',
    premiumAmount: '0.000',
    effectiveFrom,
    newBeneficiaries: [{ fullName: 'مستفيد آخر', address: 'الزرقاء' }],
  });
  const sums = async (id: string) => {
    const { schedules } = await detail(id);
    return [...schedules]
      .filter((s) => s.effectiveTo === null || s.effectiveTo > s.effectiveFrom)
      .sort((x, y) => x.effectiveFrom.localeCompare(y.effectiveFrom))
      .map((s) => Object.values(s.sumsInsured)[0]);
  };

  it('carries the terms of one dated before it and applied after it', async () => {
    const id = await active('FIRE_ALLIED_PERILS');
    await applied(id, beneficiary(inDays(5)));
    await applied(id, cover('9000.000', inDays(20)));
    await applied(id, cover('7000.000', inDays(-2)));
    // The change of beneficiary had copied 5000; the one that states 9000 keeps it.
    expect(await sums(id)).toEqual([
      '5000.000',
      '7000.000',
      '7000.000',
      '9000.000',
    ]);
    const today = (await detail(id)).schedules.filter((s) => s.inForceToday);
    expect(today.map((s) => Object.values(s.sumsInsured)[0])).toEqual([
      '7000.000',
    ]);
  });

  it('several on one day leave one in force, and the last says the terms', async () => {
    const id = await active('FIRE_ALLIED_PERILS');
    for (const sum of ['6000.000', '6500.000', '7000.000'])
      await applied(id, cover(sum, inDays(-3)));
    const { schedules } = await detail(id);
    expect(schedules.filter((s) => s.effectiveTo === null)).toHaveLength(1);
    expect(schedules.filter((s) => s.inForceToday)).toHaveLength(1);
    expect(await sums(id)).toEqual(['5000.000', '7000.000']);
  });
});

describe('a duplicate is judged on all the fields together (item 13)', () => {
  it('an exact copy is refused, and a near one shows the other and asks why', async () => {
    const first = await placed();
    const body = issuance();
    await post(`/policies/${first.id}/issuance`, body).expect(201);

    const copy = await placed(first.chain);
    const check = await post(`/policies/${copy.id}/issuance/check`, body);
    expect(check.body).toMatchObject({
      exactDuplicate: { id: first.id, policyNumber: body.policyNumber },
      similar: [],
    });
    const refused = await post(`/policies/${copy.id}/issuance`, {
      ...body,
      similarPolicyReason: REASON,
    });
    expect([refused.status, codeOf(refused)]).toEqual([
      409,
      'POLICY_EXACT_DUPLICATE',
    ]);

    // The same customer, company and line under another number: near, not a copy.
    const near = { ...body, policyNumber: `${body.policyNumber}-B` };
    const asked = await post(`/policies/${copy.id}/issuance`, near);
    expect([asked.status, codeOf(asked)]).toEqual([
      422,
      'POLICY_SIMILAR_NEEDS_REASON',
    ]);
    await post(`/policies/${copy.id}/issuance`, {
      ...near,
      similarPolicyReason: REASON,
    }).expect(201);
    expect((await detail(copy.id)).contract.declarations).toMatchObject([
      {
        kind: 'SIMILAR_POLICY',
        others: [{ policyNumber: body.policyNumber }],
        reason: REASON,
      },
    ]);
  });

  it('a change of owner is a new policy with the same number', async () => {
    const first = await placed();
    const body = issuance();
    await post(`/policies/${first.id}/issuance`, body).expect(201);
    const second = await placed();
    await post(`/policies/${second.id}/issuance`, {
      ...body,
      similarPolicyReason: 'انتقلت ملكية المركبة إلى عميل جديد',
    }).expect(201);
  });

  it('the same number at another company resembles nothing', async () => {
    const first = await placed();
    const body = issuance();
    await post(`/policies/${first.id}/issuance`, body).expect(201);
    const other = await placed(undefined, 'FIRE_ALLIED_PERILS', otherInsurerId);
    const check = await post(`/policies/${other.id}/issuance/check`, body);
    expect(check.body).toMatchObject({ similar: [], exactDuplicate: null });
  });

  it('two exact copies at the same moment leave one', async () => {
    const one = await placed();
    const two = await placed(one.chain);
    const body = issuance({ similarPolicyReason: REASON });
    const results = await Promise.all(
      [one, two].map((p) => post(`/policies/${p.id}/issuance`, body)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await rawPrisma.policy.count({
        where: { organizationId: OFFICE, policyNumber: body.policyNumber },
      }),
    ).toBe(1);
  });
});

describe('what a policy is born with (items 14 and 15)', () => {
  it('the database refuses a policy nobody placed, and taking the name away', async () => {
    const { id, chain } = await placed();
    const row = await rawPrisma.policy.findUniqueOrThrow({ where: { id } });
    await expect(
      rawPrisma.policy.create({
        data: {
          organizationId: OFFICE,
          opportunityId: chain.opportunityId,
          customerId: chain.customerId,
          insurerId,
          insuranceLine: row.insuranceLine,
          requestedPremium: '1.000',
        },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.policy.update({
        where: { id },
        data: { placedByUserId: null },
      }),
    ).rejects.toThrow();
  });

  it('the cover note of the accepted quotation is linked at issue', async () => {
    const { id, chain } = await placed();
    const rfq = await rawPrisma.rFQ.create({
      data: {
        organizationId: OFFICE,
        opportunityId: chain.opportunityId,
        insuranceLine: 'Fire',
        followUpThresholdDays: 5,
      },
    });
    const quotation = await rawPrisma.quotation.create({
      data: {
        organizationId: OFFICE,
        rfqId: rfq.id,
        insurerId,
        premium: '1000.000',
      },
    });
    await rawPrisma.recommendation.create({
      data: {
        organizationId: OFFICE,
        opportunityId: chain.opportunityId,
        recommendedQuotationId: quotation.id,
        rationale: REASON,
        rationaleFactors: {},
        draftedByUserId: a.userId,
      },
    });
    await rawPrisma.coverNote.create({
      data: {
        organizationId: OFFICE,
        quotationId: quotation.id,
        coverNoteNumber: `${FIXTURE}-CN`,
        expiresAt: new Date(Date.now() + DAY_MS),
      },
    });
    await post(`/policies/${id}/issuance`, issuance()).expect(201);
    expect((await detail(id)).contract.coverNote?.coverNoteNumber).toBe(
      `${FIXTURE}-CN`,
    );
  });
});

describe('the old rows are found by what they lack (item 15)', () => {
  it('one customer with a filter is filtered, and without one is his whole list', async () => {
    const done = await placed();
    await post(`/policies/${done.id}/issuance`, issuance()).expect(201);
    const customer = `customerId=${done.chain.customerId}`;
    const idsOf = async (query: string) =>
      (
        (await get(`/policies?${customer}${query}`).expect(200)).body as {
          items: { id: string }[];
        }
      ).items.map((row) => row.id);
    expect(await idsOf('')).toEqual([done.id]);
    expect(await idsOf('&gap=NO_EXPIRY')).toEqual([]);
    expect(await idsOf('&status=ACTIVE')).toEqual([]);
    // As a row from before the rule stands: issued, and with no end.
    await rawPrisma.policy.update({
      where: { id: done.id },
      data: { expiryDate: null },
    });
    expect(await idsOf('&gap=NO_EXPIRY')).toEqual([done.id]);
    expect(await idsOf('&gap=NO_PLACER')).toEqual([]);
  });
});
