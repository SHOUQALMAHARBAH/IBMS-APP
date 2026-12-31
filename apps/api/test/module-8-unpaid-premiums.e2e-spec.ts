import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { removeGateFixture } from './utils/gate-fixture';
import {
  enterWorkingDays,
  MoneyOffice,
  type TestInvoice,
} from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 8 — the premium that did not come through the office (2), the seven working days (7), telling the
 * insurer (9), the two declared acts (10) and a debt nobody will collect (15).
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let removeDays: () => Promise<void> = () => Promise.resolve();

const REASON = 'العميل طلب ذلك كتابياً والمستند محفوظ في ملفه';
interface Owed {
  instalmentId: string;
  left: string;
  directPayments: { paidOn: string; amount: string }[];
  notices: { toldOn: string }[];
  carried: { way: string } | null;
  closedUncollectedAt: string | null;
  closures: { id: string; decision: string | null }[];
}
interface Owing {
  items: Owed[];
  counts: Record<string, number>;
  closedUncollectedTotal: string;
}
interface ToRemit {
  instalmentId: string;
  reconciled: boolean;
  deadline: {
    lawDueOn: string | null;
    lawWorkingDays: number | null;
    agreementDueOn: string | null;
    dueOn: string | null;
    daysLeft: number | null;
  };
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8u').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  await removeDays();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('two ways a premium is paid (item 2)', () => {
  it('the same amount to the office and straight to the insurer: the second moves no money and still earns its commission', async () => {
    const through = await o.invoice();
    await o.receipt(through, through.instalments[0]);
    await o.expectAgrees('1180.000');
    const direct = await o.invoice();
    const [n] = direct.instalments;
    const paid = await o.done<Owed>(`/unpaid-premiums/${n.id}/direct-payment`, {
      paidOn: jordanDay(-1),
      reference: 'INS-RCPT-9',
      paperId: await o.paper(),
    });
    expect(paid.directPayments).toMatchObject([
      { paidOn: jordanDay(-1), amount: '1180.000' },
    ]);
    expect(paid.left).toBe('0.000');
    await o.expectAgrees('1180.000');
    expect(
      await rawPrisma.moneyMovement.count({
        where: { instalment: { invoiceId: direct.id } },
      }),
    ).toBe(0);
    const [a, b] = await Promise.all(
      [through, direct].map((i) =>
        o.read<TestInvoice & { commissionAmount: string }>(`/invoices/${i.id}`),
      ),
    );
    expect(b.commissionAmount).toBe(a.commissionAmount);
    // Nothing of it is left for the office to collect, and nothing to send on.
    expect(b.status).toBe('REMITTED');
    expect(
      await o.refused(409, `/invoices/${direct.id}/receipt`, {
        instalmentId: n.id,
        amount: '10.000',
        method: 'cash',
      }),
    ).toBeDefined();
    // And what the office received whole is owed no more: nothing is left to pay the insurer.
    expect(
      await o.refused(
        422,
        `/unpaid-premiums/${through.instalments[0].id}/direct-payment`,
        { paidOn: jordanDay() },
      ),
    ).toBe('INSTALMENT_NOTHING_OWED');
  });
});

describe('the working days of art. 15/ي/١ (item 7)', () => {
  it('counts from the day each instalment was collected, on the register’s figure; an insurer’s shorter period comes first', async () => {
    const parts = [0, 1, 2].map((i) => ({
      amount: i === 2 ? '380.000' : '400.000',
      dueDate: jordanDay(5 + i * 30),
    }));
    const invoice = await o.invoice({ parts });
    const days = [-14, -7, 0];
    for (const [i, n] of invoice.instalments.entries()) {
      await o.receipt(invoice, n, {
        receivedAt: new Date(
          Math.min(
            new Date(`${jordanDay(days[i])}T07:00:00.000Z`).getTime(),
            Date.now() - 60_000,
          ),
        ).toISOString(),
      });
      if (i < 2) {
        await o.done(`/invoices/${invoice.id}/reconcile`, {
          instalmentId: n.id,
        });
      }
    }
    const list = () =>
      o
        .read<ToRemit[]>(
          `/insurer-transfers/instalments-to-remit?insurerId=${o.insurerId}`,
        )
        .then((rows) =>
          invoice.instalments.map((n) => {
            const row = rows.find((r) => r.instalmentId === n.id);
            if (!row) throw new Error(`instalment ${n.sequence} is not listed`);
            return row;
          }),
        );
    // No figure in the register: no date, and none is made up.
    const without = await list();
    expect(without.every((r) => r.deadline.dueOn === null)).toBe(true);
    // The one nobody matched yet runs its days too, and says so.
    expect(without.map((r) => r.reconciled)).toEqual([true, true, false]);

    removeDays = await enterWorkingDays('REMITTANCE_TO_INSURER', 7);
    const rows = await list();
    const dues = rows.map((r) => r.deadline.dueOn ?? '');
    expect(new Set(dues).size).toBe(3);
    for (const [i, row] of rows.entries()) {
      expect(row.deadline.lawWorkingDays).toBe(7);
      // Seven working days on a five-day week are nine to eleven days of the calendar, or more over
      // a holiday; never seven.
      const span =
        (new Date(dues[i]).getTime() - new Date(jordanDay(days[i])).getTime()) /
        86_400_000;
      expect(span).toBeGreaterThanOrEqual(9);
      expect(row.deadline.dueOn).toBe(row.deadline.lawDueOn);
    }
    expect(rows[0].deadline.daysLeft).toBeLessThan(0);
    await o.done('/insurer-transfers', {
      instalmentIds: [invoice.instalments[0].id],
      ...transferToday(),
    });
    await o.expectAgrees();
  });
});

describe('an unpaid premium', () => {
  it('the insurer is told with the day and the paper, and not before the instalment is due (item 9)', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-3) });
    const [n] = invoice.instalments;
    const at = `/unpaid-premiums/${n.id}/insurer-notices`;
    expect((await o.post(at, { toldOn: jordanDay() })).status).toBe(400);
    const paperId = await o.paper('notice.png');
    expect(await o.refused(422, at, { toldOn: jordanDay(-4), paperId })).toBe(
      'NOTICE_BEFORE_THE_DUE_DAY',
    );
    const told = await o.done<Owed & { notices: { paperId: string }[] }>(at, {
      toldOn: jordanDay(-1),
      paperId,
    });
    expect(told.notices).toHaveLength(1);
    await o
      .get(`/unpaid-premiums/${n.id}/papers/${told.notices[0].paperId}`)
      .expect(200);
    // One paper, one record.
    expect(
      (await o.post(at, { toldOn: jordanDay(), paperId })).status,
    ).toBeGreaterThanOrEqual(400);
  });

  it('carrying it as the broker’s debt goes on only with its declaration, kept word for word (item 10, art. 19/أ/٣)', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-3) });
    const [n] = invoice.instalments;
    const at = `/unpaid-premiums/${n.id}/carrying`;
    const body = { way: 'OFFICE_DEBT', occurredOn: jordanDay() };
    expect(await o.refused(422, at, body)).toBe(
      'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
    );
    expect(
      (
        await o.post(at, {
          ...body,
          declarationReason: 'قصير',
          declarationAcknowledged: true,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await o.post(at, {
          ...body,
          declarationReason: REASON,
          declarationAcknowledged: false,
        })
      ).status,
    ).toBe(422);
    const carried = await o.done<Owed>(at, {
      ...body,
      declarationReason: REASON,
      declarationAcknowledged: true,
    });
    expect(carried.carried?.way).toBe('OFFICE_DEBT');
    const act = await rawPrisma.unpaidPremiumCarriedByOffice.findUniqueOrThrow({
      where: { instalmentId: n.id },
      include: { declaredAct: true },
    });
    const window = await o.read<{ articleText: string }>(
      '/money-settings/declarations/unpaid-premium',
    );
    expect(JSON.stringify(act.declaredAct)).toContain(REASON);
    expect(
      Object.values(act.declaredAct).some((v) => v === window.articleText),
    ).toBe(true);
    // The customer still owes it, and no money moved.
    expect(carried.left).toBe('1180.000');
    await o.expectAgrees();
    expect(
      await o.refused(409, at, {
        ...body,
        declarationReason: REASON,
        declarationAcknowledged: true,
      }),
    ).toBe('INSTALMENT_ALREADY_CARRIED');
  });

  it('collecting one of the eleven kinds opens the window; a kind out of force does not (item 10, art. 16/ي/٨)', async () => {
    const settings = await o.read<{
      kinds: {
        id: string;
        letter: string | null;
        nameAr: string;
        lines: { id: string; own: boolean }[];
      }[];
    }>('/money-settings/barred-kinds');
    if (settings.kinds.length === 0) {
      // An office registered through the provider's screen gets the eleven; this fixture is written in.
      const { ensurePremiumCollectionBarredKinds } = await import('@ibms/db');
      await ensurePremiumCollectionBarredKinds(rawPrisma, o.id);
    }
    const { kinds } = await o.read<typeof settings>(
      '/money-settings/barred-kinds',
    );
    expect(kinds.filter((k) => k.letter !== null)).toHaveLength(11);
    const line = await o.line();
    const kind = kinds[0];
    expect(
      (await o.put(`/money-settings/barred-kinds/${kind.id}`, {}).expect(404))
        .status,
    ).toBe(404);
    const set = (body: object) =>
      patch(`/money-settings/barred-kinds/${kind.id}`, body);
    const own = kind.lines.filter((l) => !l.own).map((l) => l.id);
    expect(
      (
        await set({
          nameAr: 'اسم آخر للنوع',
          insuranceLineIds: own,
          officeInsuranceLineIds: [],
        })
      ).body,
    ).toMatchObject({ code: 'BARRED_KIND_NAME_IS_THE_LAWS' });
    expect(
      (
        await set({
          insuranceLineIds: [...own, line.id],
          officeInsuranceLineIds: [],
        })
      ).status,
    ).toBe(200);

    const invoice = await o.invoice();
    const [n] = invoice.instalments;
    const at = `/invoices/${invoice.id}/receipt`;
    const body = {
      instalmentId: n.id,
      amount: '100.000',
      method: 'cash',
    };
    expect(await o.refused(409, at, body)).toMatch(/DECLARATION/);
    await o.done(at, {
      ...body,
      declarationReason: REASON,
      declarationAcknowledged: true,
    });
    const acts = await rawPrisma.declaredAct.count({
      where: { organizationId: o.id },
    });
    expect(acts).toBeGreaterThanOrEqual(2);
    await set({
      inForce: false,
      insuranceLineIds: own,
      officeInsuranceLineIds: [],
    });
    await o.done(at, { ...body, amount: '101.000' });
    await o.expectAgrees();
  });
});

function patch(path: string, body: object) {
  return import('supertest').then(({ default: request }) =>
    request(app.getHttpServer())
      .patch(path)
      .set({ Authorization: `Bearer ${o.finance.accessToken}` })
      .send(body),
  );
}

describe('a debt nobody will collect (item 15, owner decision 242/2)', () => {
  it('one asks with a reason, a second person answers; it is never counted as collected and what the insurer is owed stays', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    const [n] = invoice.instalments;
    await o.receipt(invoice, n, { amount: '180.000' });
    const at = `/unpaid-premiums/${n.id}/closures`;
    expect((await o.post(at, { reason: '' })).status).toBe(400);
    const asked = await o.done<Owed>(at, {
      reason: 'توفّي العميل ولا تركة له، والمراسلات محفوظة',
    });
    const [request1] = asked.closures;
    expect(await o.refused(409, at, { reason: REASON })).toBe(
      'DEBT_CLOSURE_ALREADY_ASKED',
    );
    const answer = `/unpaid-premiums/closures/${request1.id}/decision`;
    // Who asked holds no code to answer; a refusal says why.
    expect((await o.post(answer, { decision: 'APPROVED' })).status).toBe(403);
    expect(
      await o.refused(422, answer, { decision: 'REFUSED' }, o.manager),
    ).toBe('DEBT_REFUSAL_NEEDS_A_REASON');
    const closed = await o.done<Owed>(
      answer,
      { decision: 'APPROVED' },
      o.manager,
    );
    expect(closed.closedUncollectedAt).not.toBeNull();
    expect(
      await o.refused(409, answer, { decision: 'APPROVED' }, o.manager),
    ).toBe('DEBT_CLOSURE_ALREADY_DECIDED');

    const list = await o.read<Owing>('/unpaid-premiums?state=closed');
    expect(list.items.map((r) => r.instalmentId)).toContain(n.id);
    expect(list.closedUncollectedTotal).toBe('1000.000');
    // Not collected: neither on the invoice nor in the trust account.
    const now = await o.read<TestInvoice & { collectedAmount: string }>(
      `/invoices/${invoice.id}`,
    );
    expect(now.collectedAmount).toBe('180.000');
    expect(now.instalments[0].collectedAt).toBeNull();
    // What the insurer is owed is not closed with it.
    const payables = await o.read<{
      rows: { insurerId: string; outstandingAmount: string }[];
    }>(`/insurer-accounting/payables?insurerId=${o.insurerId}`);
    expect(Number(payables.rows[0].outstandingAmount)).toBeGreaterThanOrEqual(
      1180,
    );
    // Money that comes later is a receipt against it, and it counts from then on.
    await o.receipt(invoice, n, { amount: '1000.000', reference: 'LATE-1' });
    const later = await o.read<Owing>('/unpaid-premiums?state=closed');
    expect(later.closedUncollectedTotal).toBe('0.000');
    await o.expectAgrees();
  });

  it('while he owes his file stays open; after the closing his clock may start', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    const [n] = invoice.instalments;
    // His policy has ended, so the debt alone keeps the file open.
    await rawPrisma.policy.updateMany({
      where: { customerId: invoice.customerId },
      data: { expiryDate: new Date(jordanDay(-40)) },
    });
    const file = async () => {
      const rows = await rawPrisma.$queryRaw<
        { state: string; endedOn: Date | null }[]
      >`SELECT "state", "endedOn" FROM "customer_relationship"(${o.id})
         WHERE "customerId" = ${invoice.customerId}`;
      return {
        state: rows[0].state,
        endedOn: rows[0].endedOn?.toISOString().slice(0, 10) ?? null,
      };
    };
    expect(await file()).toEqual({ state: 'IN_USE', endedOn: null });
    const asked = await o.done<Owed>(`/unpaid-premiums/${n.id}/closures`, {
      reason: REASON,
    });
    await o.done(
      `/unpaid-premiums/closures/${asked.closures[0].id}/decision`,
      { decision: 'APPROVED' },
      o.manager,
    );
    expect(await file()).toEqual({ state: 'ENDED', endedOn: jordanDay(-40) });
  });

  it('a cheque that waits at the bank keeps the debt open; the one who asked cannot answer himself', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-60) });
    const [n] = invoice.instalments;
    const cheque = await o.done<{ id: string }>('/cheques', {
      direction: 'INCOMING',
      chequeNumber: '990011',
      bankName: 'بنك الاختبار',
      amount: '1180.000',
      dueDate: jordanDay(3),
      occurredOn: jordanDay(-2),
      holderName: 'صاحب الشيك',
      instalmentId: n.id,
    });
    const at = `/unpaid-premiums/${n.id}/closures`;
    expect(await o.refused(422, at, { reason: REASON })).toBe(
      'DEBT_HAS_A_CHEQUE_WAITING',
    );
    await o.done(`/cheques/${cheque.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(-1),
      reason: 'الحساب مغلق',
    });
    const asked = await o.done<Owed>(at, { reason: REASON });
    // The database refuses one person on both sides unless a declared act of combined duties is named.
    await expect(
      rawPrisma.uncollectedDebtClosure.update({
        where: { id: asked.closures[0].id },
        data: {
          decision: 'APPROVED',
          decidedAt: new Date(),
          decidedByUserId: o.finance.userId,
        },
      }),
    ).rejects.toThrow(/maker_checker_distinct/);
  });
});
