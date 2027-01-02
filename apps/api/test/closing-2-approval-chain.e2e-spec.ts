import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { APPROVAL_CODES } from '../src/modules/duty-segregation/approval-chain.config';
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

/** ط١٢١ (owner decision 253/3) — the chain of approvals: one to four stages by role, per office and per kind of act. */
let app: INestApplication<App>;
let o: MoneyOffice;
let admin: Actor;
let reader: Actor;
let nobody: Actor;
const role: Record<string, string> = {};
const who: Record<string, Actor> = {};

const KIND = 'ClaimMoneyAboveDecision_maker_checker_distinct';
const WHY = 'كتبت الشركة أنها أضافت بدل تأخير';
const YES = { decision: 'APPROVED', decisionReason: WHY };

interface Stage {
  position: number;
  role: { ar: string };
  state: string;
  byName: string | null;
  standInReason: string | null;
}
interface View {
  entityId: string;
  done: boolean;
  act: string | null;
  nobodyLeft: boolean;
  myTurn: boolean;
  askedByMe: boolean;
  stages: Stage[];
  waitsFor: { role: { ar: string } | null; names: string[] } | null;
}
interface Claim {
  above: { id: string }[];
  parts: unknown[];
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c2a').open();
  await o.openTrustAccount();
  const person = async (label: string, codes: string[]) => {
    role[label] = await roleWith(o.id, label, codes);
    return userIn(app, o.id, role[label], label.toLowerCase());
  };
  admin = await person('ADM', ['duty-segregation.mode.declare']);
  reader = await person('ALL', [...APPROVAL_CODES]);
  nobody = await person('NON', ['customer.read']);
  for (const label of ['FIRST', 'SECOND', 'THIRD']) {
    who[label] = await person(label, ['claim-money.excess.approve']);
  }
  // Another person of the second role, and the reader's role gives the code too.
  who.SECOND_B = await userIn(app, o.id, role.SECOND, 'secondb');
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const put = (body: object, as = admin) =>
  o.put(`/approvals/chains/${KIND}`, body, as);
const chain = (...labels: string[]) =>
  put({
    roleIds: labels.map((l) => role[l]),
    standInAfterDays: 3,
  }).expect(200);
/** Money above the decision of a claim, which waits for its second person. */
async function asked(): Promise<string> {
  const { claimId } = await o.decidedClaim('700.000');
  const row = await o.done<Claim>(`/claim-money/${claimId}/direct`, {
    amount: '900.000',
    paidOn: jordanDay(-1),
  });
  return row.above[0].id;
}
const decide = (id: string, body: object = YES) =>
  ({ path: `/claim-money/above-decision/${id}/answer`, body }) as const;
const standing = async (id: string, as: Actor) =>
  (await o.read<{ items: View[] }>('/approvals', as)).items.find(
    (i) => i.entityId === id,
  );
const stage = (id: string) => `/approvals/${KIND}/${id}/stage`;

describe('ط١٢١ — an office puts stages on one kind of act', () => {
  it('🔴 each stage by its role and by another person, in order, and only the last one carries the act out', async () => {
    const before = await asked();
    await chain('FIRST', 'SECOND');
    const id = await asked();

    const { path, body } = decide(id);
    expect(await o.refused(409, path, body, who.SECOND)).toBe(
      'APPROVAL_EARLIER_STAGE_WAITS',
    );
    expect(await standing(id, who.FIRST)).toMatchObject({
      act: 'APPROVE_STAGE',
      stages: [{ state: 'WAITING' }, { state: 'NOT_YET' }],
    });
    expect(await standing(id, who.SECOND)).toMatchObject({ act: null });
    // Whoever asked sees where it stands and whom it waits for, and approves nothing.
    const seen = await standing(id, o.finance);
    expect(seen).toMatchObject({ askedByMe: true, act: null });
    expect(seen?.waitsFor?.names).toHaveLength(1);
    await o.post(stage(id), {}, o.finance).expect(403);

    await o.done(stage(id), {}, who.FIRST);
    expect(await o.refused(403, path, body, who.FIRST)).toBe(
      'APPROVAL_ONE_STAGE_EACH',
    );
    expect(await o.refused(403, path, body, who.THIRD)).toBe(
      'APPROVAL_NEEDS_ITS_ROLE',
    );
    expect(await standing(id, who.SECOND)).toMatchObject({ act: 'DECIDE' });
    await o.done(path, body, who.SECOND);
    // Decided: it waits for nobody, and leaves the list.
    expect(await standing(id, o.finance)).toBeUndefined();

    // The one asked before the chain keeps what it began with: one second person, whoever he is.
    expect(await standing(before, who.THIRD)).toMatchObject({
      act: 'DECIDE',
      stages: [],
    });
    const early = decide(before);
    await o.done(early.path, early.body, who.THIRD);
  });

  it('a request in progress keeps its chain when the office writes another one; a refusal waits for no stage', async () => {
    await chain('FIRST', 'SECOND');
    const id = await asked();
    await o.done(stage(id), {}, who.FIRST);
    await chain('THIRD');
    expect((await standing(id, who.SECOND))?.stages).toHaveLength(2);
    const { path, body } = decide(id);
    expect(await o.refused(403, path, body, who.THIRD)).toBe(
      'APPROVAL_NEEDS_ITS_ROLE',
    );
    await o.done(path, { ...body, decision: 'REFUSED' }, who.THIRD);

    const next = await asked();
    expect((await standing(next, who.THIRD))?.act).toBe('DECIDE');
    await put({ roleIds: [], standInAfterDays: 3 }).expect(200);
    const last = await asked();
    expect((await standing(last, who.FIRST))?.act).toBe('DECIDE');
  });

  it('⛔ an absent approver does not stop it for ever: after the days the office wrote another takes his place and says why', async () => {
    // As it stands five days after it was asked, under a chain written the day before.
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    const version = await rawPrisma.approvalChainVersion.create({
      data: {
        organizationId: o.id,
        constraintName: 'UncollectedDebtClosure_maker_checker_distinct',
        standInAfterDays: 3,
        createdByUserId: admin.userId,
        createdAt: ago(6),
      },
    });
    const debtRoles: string[] = [];
    for (const [i, label] of ['D1', 'D2'].entries()) {
      debtRoles.push(
        await roleWith(o.id, label, ['uncollected-debt.close.approve']),
      );
      who[label] = await userIn(app, o.id, debtRoles[i], label.toLowerCase());
      await rawPrisma.approvalChainStage.create({
        data: {
          organizationId: o.id,
          versionId: version.id,
          position: i + 1,
          roleId: debtRoles[i],
        },
      });
    }
    who.D3 = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'D3', ['uncollected-debt.close.approve']),
      'd3',
    );
    const invoice = await o.invoice();
    const closing = async (requestedAt: Date) =>
      (
        await rawPrisma.uncollectedDebtClosure.create({
          data: {
            organizationId: o.id,
            instalmentId: invoice.instalments[0].id,
            amount: '1180.000',
            reason: 'لم يعد العميل موجوداً بعد ثلاث رسائل',
            requestedByUserId: o.finance.userId,
            requestedAt,
          },
        })
      ).id;
    const id = await closing(ago(5));
    const at = `/approvals/UncollectedDebtClosure_maker_checker_distinct/${id}/stage`;
    expect(await o.refused(422, at, {}, who.D3)).toBe(
      'APPROVAL_STAND_IN_NEEDS_A_REASON',
    );
    const why = 'المسؤول في إجازة أسبوعين والطلب ينتظر';
    const taken = await o.done<View>(at, { standInReason: why }, who.D3);
    expect(taken.stages[0]).toMatchObject({
      state: 'APPROVED',
      standInReason: why,
    });
    // The second stage waits from now: nobody takes its place on the same day.
    expect(await o.refused(403, at, { standInReason: why }, o.manager)).toBe(
      'APPROVAL_STAND_IN_TOO_EARLY',
    );
    // And the act is refused to whoever holds the code and not the role.
    expect(
      await o.refused(
        403,
        `/unpaid-premiums/closures/${id}/decision`,
        { decision: 'APPROVED' },
        o.manager,
      ),
    ).toBe('APPROVAL_NEEDS_ITS_ROLE');
  });

  it('ط١٧٨ — whoever has the absent approver’s work in hand takes his place without waiting the days', async () => {
    await chain('FIRST', 'SECOND');
    const id = await asked();
    const standInReason = 'عن زميلي في أيام غيابه';
    expect(await o.refused(403, stage(id), { standInReason }, who.THIRD)).toBe(
      'APPROVAL_STAND_IN_TOO_EARLY',
    );
    await o
      .post(
        '/work-hand-overs',
        {
          toUserId: who.THIRD.userId,
          startsOn: jordanDay(0),
          endsOn: jordanDay(2),
          everything: true,
        },
        who.FIRST,
      )
      .expect(201);
    expect((await standing(id, who.THIRD))?.act).toBe('STAND_IN');
    await o.done(stage(id), { standInReason }, who.THIRD);
    // ⛔ And he takes no second place on the same request.
    expect((await standing(id, who.THIRD))?.act).toBeNull();
  });

  it('🔴 whoever asked may be the only holder of a stage: nobody else is left, and one who approved decides', async () => {
    const only = async (label: string, codes: string[]) =>
      (who[label] = await userIn(
        app,
        o.id,
        (role[label] = await roleWith(o.id, label, codes)),
        label.toLowerCase(),
      ));
    await only('ONE', ['claim-money.excess.approve']);
    await only('ASKS', ['claim-money.excess.approve', 'claim-money.record']);
    // Every other holder is gone for good.
    const others = [who.FIRST, who.SECOND, who.SECOND_B, who.THIRD, reader];
    const active = (isActive: boolean) =>
      rawPrisma.user.updateMany({
        where: {
          id: { in: [...others, o.manager].map((u) => u.userId) },
        },
        data: { isActive },
      });
    await chain('ONE', 'ASKS');
    const { claimId } = await o.decidedClaim('700.000');
    const row = await o.done<Claim>(
      `/claim-money/${claimId}/direct`,
      { amount: '900.000', paidOn: jordanDay(-1) },
      who.ASKS,
    );
    const id = row.above[0].id;
    await active(false);
    try {
      await o.done(stage(id), {}, who.ONE);
      expect(await standing(id, who.ONE)).toMatchObject({
        nobodyLeft: true,
        act: 'DECIDE',
      });
      const { path, body } = decide(id);
      // ⛔ Never who asked, whatever is left.
      await o.post(path, body, who.ASKS).expect(403);
      await o.done(path, body, who.ONE);
    } finally {
      await active(true);
      await chain('FIRST', 'SECOND');
    }
  });

  it('⛔ never under two people, never by a role that may not approve, never in an office of one person', async () => {
    const save = async (roleIds: string[]) => {
      const res = await put({ roleIds, standInAfterDays: 3 });
      return [res.status, (res.body as { code?: string }).code];
    };
    expect(await save([role.ADM])).toEqual([
      422,
      'APPROVAL_ROLE_MAY_NOT_APPROVE',
    ]);
    // Two people hold the second role, and the chain asks three.
    expect(await save([role.SECOND, role.SECOND, role.SECOND])).toEqual([
      422,
      'APPROVAL_CHAIN_NEEDS_MORE_PEOPLE',
    ]);
    expect((await save([role.SECOND, role.SECOND]))[0]).toBe(200);
    expect((await save(Array.from({ length: 5 }, () => role.SECOND)))[0]).toBe(
      400,
    );
    await put({ roleIds: [], standInAfterDays: 3 }, who.FIRST).expect(403);

    const mode = (dutySegregationMode: 'COMBINED' | 'SEGREGATED') =>
      rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode },
      });
    const id = await asked();
    await mode('COMBINED');
    try {
      expect(await save([role.FIRST])).toEqual([
        422,
        'APPROVAL_CHAIN_IN_A_COMBINED_OFFICE',
      ]);
      // Its declaration stands, and no stage is asked of it.
      const { path, body } = decide(id);
      await o.done(path, body, who.THIRD);
    } finally {
      await mode('SEGREGATED');
    }
  });

  it('a request whose figures change is approved again from its first stage', async () => {
    const kind = 'Refund_maker_checker_distinct';
    const first = await roleWith(o.id, 'RF1', ['refund.approve']);
    const second = await roleWith(o.id, 'RF2', ['refund.approve']);
    who.RF1 = await userIn(app, o.id, first, 'rf1');
    await userIn(app, o.id, second, 'rf2');
    await o
      .put(
        `/approvals/chains/${kind}`,
        { roleIds: [first, second], standInAfterDays: 3 },
        admin,
      )
      .expect(200);
    const { refundId } = await o.refund({ amount: '6000.000' });
    const at = `/approvals/${kind}/${refundId}`;
    await o.done(`${at}/stage`, {}, who.RF1);
    await rawPrisma.refund.update({
      where: { id: refundId },
      data: { amount: '9000.000' },
    });
    expect((await standing(refundId, who.RF1))?.stages[0].state).toBe(
      'WAITING',
    );
  });

  it('one list of what waits: every kind, its own people, and the bell', async () => {
    await chain('FIRST', 'SECOND');
    const id = await asked();
    const list = (as: Actor, query = '') =>
      o.read<{ items: View[]; mine: number; total: number }>(
        `/approvals${query}`,
        as,
      );
    // Every kind is read from its own table.
    expect((await list(reader)).items.map((i) => i.entityId)).toContain(id);
    const mine = await list(who.FIRST, '?mine=1');
    expect(mine.items.every((i) => i.myTurn)).toBe(true);
    expect(mine.items.map((i) => i.entityId)).toContain(id);
    expect((await list(who.SECOND, '?mine=1')).items).not.toContainEqual(
      expect.objectContaining({ entityId: id }),
    );
    await o.get('/approvals', nobody).expect(403);
    const bell = async (as: Actor) =>
      (
        await o.read<{ items: { kind: string; count: number }[] }>(
          '/notifications',
          as,
        )
      ).items.find((i) => i.kind === 'approval_stage_waiting')?.count ?? 0;
    expect(await bell(who.FIRST)).toBeGreaterThan(0);
  });

  it('🔴 and the database keeps it: no stage twice, nobody on two stages, nothing rewritten', async () => {
    const act = await rawPrisma.approvalStageAct.findFirstOrThrow({
      where: { organizationId: o.id },
    });
    const another = { ...act, id: undefined };
    await expect(
      rawPrisma.approvalStageAct.create({
        data: { ...another, actorUserId: admin.userId },
      }),
    ).rejects.toThrow(/Unique/);
    await expect(
      rawPrisma.approvalStageAct.create({
        data: { ...another, position: act.position + 1 },
      }),
    ).rejects.toThrow(/Unique/);
    await expect(
      rawPrisma.approvalStageAct.update({
        where: { id: act.id },
        data: { position: 4 },
      }),
    ).rejects.toThrow(/never changed/);
  });
});
