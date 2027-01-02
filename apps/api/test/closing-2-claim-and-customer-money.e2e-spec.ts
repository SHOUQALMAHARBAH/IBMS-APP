import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * THE CLOSING STAGE, SECOND PART — ط٢٣٥: claim money above the insurer's decision stops for a second person who sees
 * both figures and writes why · ط٢١٦: the money of one customer by insurance, which the statement never contradicts.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let statements: Actor;
let stranger: Actor;
const WHY = 'كتبت الشركة أنها أضافت بدل تأخير';

interface Above {
  id: string;
  amount: string;
  decidedAmount: string;
  cameBefore: string;
  above: string;
  decision: string | null;
  decisionReason: string | null;
  requestedByName: string | null;
  decidedByName: string | null;
  combinedDutyAct: { reason: string } | null;
}
interface ClaimRow {
  claimId: string;
  movedAmount: string;
  leftAmount: string;
  parts: { id: string; amount: string; receivedOn: string | null }[];
  above: Above[];
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c2m').open();
  await o.openTrustAccount();
  const person = async (label: string, codes: string[]) =>
    userIn(app, o.id, await roleWith(o.id, label, codes), label.toLowerCase());
  statements = await person('STM', [
    'customer-statement.prepare',
    'customer.all-owners.read',
  ]);
  stranger = await person('OTH', ['customer-statement.prepare']);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const receipt = (amount: string, reference: string) => ({
  amount,
  receivedOn: jordanDay(-1),
  means: 'bank_transfer',
  reference,
  mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
});
const answerAt = (row: ClaimRow) =>
  `/claim-money/above-decision/${row.above.at(-1)?.id}/answer`;
const written = async (claimId: string) => ({
  parts: await rawPrisma.claimMoney.count({ where: { claimId } }),
  movements: await rawPrisma.moneyMovement.count({ where: { claimId } }),
  differences: await rawPrisma.moneyDifference.count({
    where: { organizationId: o.id },
  }),
});

describe('ط٢٣٥ — money of a claim above the insurer’s decision', () => {
  it('🔴 stops: nothing is written, both figures stand, and only another person answers, always with a reason', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const at = `/claim-money/${claimId}/receipt`;
    const before = await written(claimId);
    const trust = (await o.balances()).trustBalance;

    const stopped = await o.done<ClaimRow>(at, receipt('900.000', 'AB-1'));
    expect(stopped).toMatchObject({ movedAmount: '0.000', parts: [] });
    expect(stopped.above).toEqual([
      expect.objectContaining({
        amount: '900.000',
        decidedAmount: '700.000',
        cameBefore: '0.000',
        above: '200.000',
        decision: null,
      }),
    ]);
    expect(stopped.above[0].requestedByName).toBeTruthy();
    expect(await written(claimId)).toEqual(before);
    await o.expectAgrees(trust);

    // Nothing else is written on this claim until he answers, and the same press twice asks once.
    expect(await o.refused(409, at, receipt('100.000', 'AB-2'))).toBe(
      'CLAIM_MONEY_ABOVE_DECISION_WAITS',
    );
    // It stands where the second person looks, and he may look.
    const list = await o.read<{
      items: ClaimRow[];
      counts: { above: number };
    }>('/claim-money?state=above', o.manager);
    expect(list.counts.above).toBe(1);
    expect(list.items.map((c) => c.claimId)).toEqual([claimId]);

    const yes = { decision: 'APPROVED', decisionReason: WHY };
    await o.post(answerAt(stopped), yes).expect(403);
    await o
      .post(answerAt(stopped), { decision: 'APPROVED' }, o.manager)
      .expect(400);

    const recorded = await o.done<ClaimRow>(answerAt(stopped), yes, o.manager);
    expect(recorded).toMatchObject({
      movedAmount: '700.000',
      leftAmount: '0.000',
    });
    expect(recorded.above[0]).toMatchObject({
      decision: 'APPROVED',
      decisionReason: WHY,
    });
    expect(recorded.above[0].decidedByName).toBeTruthy();
    // 700 is his and 200 stands under the insurer's name, as a difference a person settles.
    expect(
      await rawPrisma.moneyDifference.findFirstOrThrow({
        where: { organizationId: o.id },
        orderBy: { raisedAt: 'desc' },
      }),
    ).toMatchObject({ kind: 'INSURER_OVERPAID' });
    await o.expectAgrees((Number(trust) + 900).toFixed(3));
    expect(await o.refused(409, answerAt(stopped), yes, o.manager)).toBe(
      'CLAIM_MONEY_ABOVE_DECISION_ANSWERED',
    );
  });

  it('refused: nothing was ever written, and it may be entered correctly', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const direct = (amount: string) =>
      o.done<ClaimRow>(`/claim-money/${claimId}/direct`, {
        amount,
        paidOn: jordanDay(-1),
      });
    const before = await written(claimId);
    const stopped = await direct('7000.000');
    expect(stopped.above[0].above).toBe('6300.000');
    await o.done(
      answerAt(stopped),
      {
        decision: 'REFUSED',
        decisionReason: 'صفر زائد في المبلغ، راجع الإشعار',
      },
      o.manager,
    );
    expect(await written(claimId)).toEqual(before);
    expect(await direct('700.000')).toMatchObject({ leftAmount: '0.000' });
  });

  it('🔴 he answers the figures he was shown: a decision changed meanwhile is asked about again', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const at = `/claim-money/${claimId}/direct`;
    const money = { amount: '900.000', paidOn: jordanDay(-1) };
    const stopped = await o.done<ClaimRow>(at, money);
    const first = await rawPrisma.claimCompanyDecision.findFirstOrThrow({
      where: { claimId },
    });
    await rawPrisma.claimCompanyDecision.create({
      data: {
        organizationId: o.id,
        claimId,
        decision: 'APPROVED',
        approvedAmount: '1000.000',
        moneyThroughOffice: true,
        decidedOn: first.decidedOn,
        recordedByUserId: first.recordedByUserId,
        correctsDecisionId: first.id,
        correctionReason: 'أرسلت الشركة قراراً معدّلاً',
      },
    });
    const answer = { decision: 'APPROVED', decisionReason: WHY };
    expect(await o.refused(409, answerAt(stopped), answer, o.manager)).toBe(
      'CLAIM_MONEY_ABOVE_DECISION_CHANGED',
    );
    await o.done(
      answerAt(stopped),
      { ...answer, decision: 'REFUSED' },
      o.manager,
    );
    // Within the last decision now: it is written with no second person.
    expect(await o.done<ClaimRow>(at, money)).toMatchObject({
      movedAmount: '900.000',
      leftAmount: '100.000',
    });
  });

  it('⛔ whoever entered it does not answer it, unless the office declared one person and he says why', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const both = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'BOTH', [
        'claim-money.record',
        'claim-money.excess.approve',
      ]),
      'both',
    );
    const stopped = await o.done<ClaimRow>(
      `/claim-money/${claimId}/receipt`,
      receipt('800.000', 'AB-9'),
      both,
    );
    const yes = { decision: 'APPROVED', decisionReason: WHY };
    expect((await o.post(answerAt(stopped), yes, both)).status).toBe(403);
    const mode = (dutySegregationMode: 'COMBINED' | 'SEGREGATED') =>
      rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode },
      });
    await mode('COMBINED');
    try {
      const done = await o.done<ClaimRow>(
        answerAt(stopped),
        { ...yes, combinedDutyReason: 'لا موظف ثانياً في المكتب اليوم' },
        both,
      );
      expect(done.above[0].combinedDutyAct?.reason).toContain('لا موظف ثانياً');
    } finally {
      await mode('SEGREGATED');
    }
  });

  it('🔴 and the database refuses what the service would: an answer changed, one person, and money that is not above', async () => {
    const row = await rawPrisma.claimMoneyAboveDecision.findFirstOrThrow({
      where: { organizationId: o.id, decision: 'REFUSED' },
    });
    await expect(
      rawPrisma.claimMoneyAboveDecision.update({
        where: { id: row.id },
        data: { decisionReason: 'سبب آخر كتب لاحقاً' },
      }),
    ).rejects.toThrow(/answered once/);
    const open = {
      ...row,
      id: undefined,
      decision: null,
      decisionReason: null,
      decidedByUserId: null,
      decidedAt: null,
      combinedDutyActId: null,
    };
    await expect(
      rawPrisma.claimMoneyAboveDecision.create({
        data: { ...open, amount: '1.000', cameBefore: '0.000' },
      }),
    ).rejects.toThrow(/is_above/);
    await expect(
      rawPrisma.claimMoneyAboveDecision.create({
        data: {
          ...open,
          decision: 'APPROVED',
          decisionReason: WHY,
          decidedByUserId: open.requestedByUserId,
          decidedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/maker_checker_distinct/);
  });
});

interface Money {
  currency: string;
  asked: string;
  paid: string;
  left: string;
  late: string;
}
interface CustomerMoney {
  policies: {
    policyId: string;
    money: Money[];
    claims: {
      open: number;
      decided: string;
      paid: string;
      held: string;
    } | null;
  }[];
  total: { money: Money[]; claims: object | null };
}
interface StatementRead {
  sheet: { sections: unknown[] };
}

describe('ط٢١٦ — the money of one customer, by insurance', () => {
  it('🔴 asked, paid, left and late for each policy, and the statement’s own totals beside them', async () => {
    const first = await o.policy();
    const late = await o.invoice({
      policyId: first.policyId,
      parts: [
        { amount: '590.000', dueDate: jordanDay() },
        { amount: '590.000', dueDate: jordanDay(30) },
      ],
    });
    await rawPrisma.invoiceInstalment.update({
      where: { id: late.instalments[0].id },
      data: { dueDate: new Date(jordanDay(-3)) },
    });
    const second = await o.policy({ customerId: first.customerId });
    const paid = await o.invoice({ policyId: second.policyId });
    await o.receipt(paid, paid.instalments[0]);
    const third = await o.policy({ customerId: first.customerId });

    const claim = await o.decidedClaim('700.000');
    await rawPrisma.claim.update({
      where: { id: claim.claimId },
      data: { policyId: second.policyId, customerId: first.customerId },
    });
    await o.done(
      `/claim-money/${claim.claimId}/receipt`,
      receipt('300.000', 'CM-216'),
    );

    const at = `/customer-money/${first.customerId}`;
    const mine = await o.read<CustomerMoney>(at);
    const of = (policyId: string) =>
      mine.policies.find((p) => p.policyId === policyId);
    expect(of(first.policyId)?.money).toEqual([
      {
        currency: 'JOD',
        asked: '1180.000',
        paid: '0.000',
        left: '1180.000',
        late: '590.000',
      },
    ]);
    expect(of(second.policyId)).toMatchObject({
      money: [
        {
          currency: 'JOD',
          asked: '1180.000',
          paid: '1180.000',
          left: '0.000',
          late: '0.000',
        },
      ],
      claims: {
        open: 1,
        decided: '700.000',
        paid: '0.000',
        held: '300.000',
      },
    });
    // A policy with no invoice yet has no figure, and is there.
    expect(of(third.policyId)?.money).toEqual([]);
    expect(mine.total.money).toEqual([
      {
        currency: 'JOD',
        asked: '2360.000',
        paid: '1180.000',
        left: '1180.000',
        late: '590.000',
      },
    ]);

    // The statement of the whole time says the same: the same rows, the same rule.
    const { id } = await o.done<{ id: string }>(
      '/customer-statements',
      {
        customerId: first.customerId,
        from: jordanDay(-400),
        to: jordanDay(),
      },
      statements,
    );
    const sheet = JSON.stringify(
      (await o.read<StatementRead>(`/customer-statements/${id}`, statements))
        .sheet,
    );
    expect(sheet).toMatch(/1,?180\.000/);

    // Whoever may open no claim is not told of his; whoever may not open his file is told of nothing.
    expect(
      (await o.read<CustomerMoney>(at, statements)).total.claims,
    ).toBeNull();
    await o.get(at, stranger).expect(404);
    await o.get(at, o.manager).expect(200);
  });
});
