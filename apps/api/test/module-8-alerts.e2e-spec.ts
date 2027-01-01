import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { removeGateFixture, roleWith, userIn } from './utils/gate-fixture';
import { enterWorkingDays, MoneyOffice } from './utils/money-fixture';
import { jordanDay } from './utils/transfer';
import { createTestApp } from './utils/test-app';

/**
 * MODULE 8 items 6, 7, 12, 13 and 15 — what the bell and the finance home say. Each number is exactly
 * the rows its own link opens, and nobody is told of work he may not open.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
const undo: (() => Promise<void>)[] = [];

interface Bell {
  items: { kind: string; count: number; href: string | null }[];
}
const bellOf = async (who = o.finance) => {
  const { items } = await o.read<Bell>('/notifications', who);
  return Object.fromEntries(items.map((i) => [i.kind, i.count]));
};
const total = async (path: string, who = o.finance) =>
  (await o.read<{ total: number }>(path, who)).total;
const pressing = async () =>
  (
    await o.read<{ deadline: { pressing: boolean } }[]>(
      '/insurer-transfers/instalments-to-remit',
    )
  ).filter((r) => r.deadline.pressing).length;
const at = (day: number) =>
  new Date(
    Math.min(
      new Date(`${jordanDay(day)}T07:00:00.000Z`).getTime(),
      Date.now() - 60_000,
    ),
  ).toISOString();

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8al').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  for (const back of undo) await back();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('the bell counts the money that is not the office’s', () => {
  it('an office with none of it is told nothing', async () => {
    const bell = await bellOf();
    for (const kind of [
      'remittance_due',
      'cheque_due',
      'cheque_returned',
      'claim_money_held',
      'refund_to_pay',
      'money_difference_open',
    ]) {
      expect(bell[kind], kind).toBeUndefined();
    }
  });

  it('a collected instalment rings only when its last day is near; with no figure in the register it cannot', async () => {
    const old = await o.invoice();
    await o.receipt(old, old.instalments[0], { receivedAt: at(-14) });
    const fresh = await o.invoice();
    await o.receipt(fresh, fresh.instalments[0], { receivedAt: at(0) });
    expect(await pressing()).toBe(0);
    expect((await bellOf()).remittance_due).toBeUndefined();

    undo.push(await enterWorkingDays('REMITTANCE_TO_INSURER', 7));
    expect(await pressing()).toBe(1);
    expect((await bellOf()).remittance_due).toBe(1);
  });

  it('a cheque rings from the days the office asked for, not before; a returned one by itself', async () => {
    const cheque = async (chequeNumber: string, dueDate: string) => {
      const invoice = await o.invoice();
      return o.done<{ id: string }>('/cheques', {
        direction: 'INCOMING',
        chequeNumber,
        bankName: 'بنك الاختبار',
        amount: '1180.000',
        dueDate,
        occurredOn: jordanDay(-5),
        holderName: 'صاحب الشيك',
        instalmentId: invoice.instalments[0].id,
      });
    };
    const { soonDays } = await o.read<{ soonDays: number }>('/cheques');
    await cheque('8001', jordanDay(soonDays));
    await cheque('8002', jordanDay(soonDays + 1));
    const back = await cheque('8003', jordanDay(-1));
    expect((await bellOf()).cheque_due).toBe(2);
    expect(await total('/cheques?state=due')).toBe(2);
    await o.done(`/cheques/${back.id}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'بلا رصيد',
    });
    expect(await bellOf()).toMatchObject({ cheque_due: 1, cheque_returned: 1 });
    expect(await total('/cheques?state=due')).toBe(1);
    expect(await total('/cheques?state=returned')).toBe(1);
  });

  it('claim money while it is here, and a refund until it is paid or kept', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    await o.done(`/claim-money/${claimId}/receipt`, {
      amount: '700.000',
      receivedOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'AL-1',
      mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
    });
    await o.refund({
      amount: '40.000',
      approvedByUserId: o.manager.userId,
    });
    const bell = await bellOf();
    expect(bell).toMatchObject({ claim_money_held: 1, refund_to_pay: 1 });
    expect(await total('/claim-money?state=held')).toBe(1);
    expect(await total('/refunds?state=to_pay')).toBe(1);
  });

  it('a request to close a debt rings for who answers it, and not for who asked', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    await o.done(`/unpaid-premiums/${invoice.instalments[0].id}/closures`, {
      reason: 'غادر العميل البلاد ولا عنوان له',
    });
    expect((await bellOf(o.manager)).debt_closure_waiting).toBe(1);
    expect((await bellOf()).debt_closure_waiting).toBeUndefined();
    expect(await total('/unpaid-premiums?state=waiting', o.manager)).toBe(1);
  });

  it('a carried premium rings for who approves its payment, then for who sends it', async () => {
    const invoice = await o.invoice({ dueDate: jordanDay(-90) });
    const at = `/unpaid-premiums/${invoice.instalments[0].id}`;
    await o.done(`${at}/carrying`, {
      way: 'OFFICE_DEBT',
      occurredOn: jordanDay(),
      declarationReason: 'تأخر العميل والشركة تطلب القسط',
      declarationAcknowledged: true,
    });
    const asked = await o.done<{
      carried: { payments: { id: string }[] };
    }>(`${at}/insurer-payments`, { reason: 'تطلبه الشركة هذا الأسبوع' });
    expect((await bellOf(o.manager)).carried_payment_waiting).toBe(1);
    expect((await bellOf()).carried_payment_waiting).toBeUndefined();
    await o.done(
      `/unpaid-premiums/insurer-payments/${asked.carried.payments[0].id}/decision`,
      { decision: 'APPROVED' },
      o.manager,
    );
    expect((await bellOf(o.manager)).carried_payment_waiting).toBeUndefined();
    expect((await bellOf()).carried_payment_to_make).toBe(1);
    expect(await total('/unpaid-premiums?state=carried')).toBe(1);
  });

  it('who holds none of the codes is told of none of it', async () => {
    const stranger = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'NONE', ['customer.360-view.read']),
      'none',
    );
    const bell = await bellOf(stranger);
    expect(
      Object.keys(bell).filter((k) =>
        /cheque|remit|claim_m|refund|debt/.test(k),
      ),
    ).toEqual([]);
  });
});

describe('the nine records (item 16)', () => {
  it('counts every numbered voucher under record 7', async () => {
    const records = await userIn(
      app,
      o.id,
      await roleWith(o.id, 'REC', ['retention-schedule.read']),
      'rec',
    );
    const nine = await o.read<
      {
        clause: number;
        gaps: string[];
        parts: { part: string; total: number }[];
      }[]
    >('/office-records/nine', records);
    const part = (name: string) =>
      nine.flatMap((r) => r.parts).find((p) => p.part === name)?.total;
    // Two receipts from customers and one from the insurer for a claimant.
    expect(part('VOUCHER')).toBe(3);
    expect(part('BANK_STATEMENT')).toBe(0);
    expect(nine[6].gaps).toEqual([]);
    expect(nine[7].gaps).toEqual([]);
  });
});
