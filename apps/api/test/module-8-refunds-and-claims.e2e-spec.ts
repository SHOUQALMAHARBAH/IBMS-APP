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
import { jordanDay } from './utils/transfer';

/** MODULE 8 items 11 and 12 — money going back out: a refund, and the money of a claim. */
let app: INestApplication<App>;
let o: MoneyOffice;
let removeDays: () => Promise<void> = () => Promise.resolve();

interface Refund {
  id: string;
  amount: string;
  left: string;
}
interface ClaimRow {
  claimId: string;
  parts: {
    id: string;
    throughOffice: boolean;
    amount: string;
    handOverDueOn: string | null;
    daysLeft: number | null;
    handedOverOn: string | null;
    handedOverLate: boolean;
    hasProof: boolean;
  }[];
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm8r').open();
  await o.openTrustAccount();
}, 120_000);
afterAll(async () => {
  await removeDays();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

const credit = (premium: string, reference: string, over: object = {}) => ({
  premium,
  tax: '0.000',
  fees: '0.000',
  occurredOn: jordanDay(),
  means: 'bank_transfer',
  reference,
  ...over,
});

describe('a refund (item 11, owner decision 225/4)', () => {
  it('returns its tax and fees only as the insurer’s own credit states them, and is paid out whole', async () => {
    const { refundId } = await o.refund({ amount: '50.000' });
    const credited = await o.done<Refund>(
      `/refunds/${refundId}/insurer-credit`,
      credit('48.000', 'C-1', { tax: '7.680', fees: '1.000' }),
    );
    expect(credited).toMatchObject({ amount: '56.680', left: '56.680' });
    // The office calculated 50 of premium and the insurer gave 48: a difference for a person.
    const { items } = await o.read<{
      items: { kind: string; difference: string }[];
    }>('/money-differences?state=open');
    expect(items).toContainEqual(
      expect.objectContaining({
        kind: 'INSURER_UNDERPAID',
        difference: '-2.000',
      }),
    );
    expect(
      await o.refused(
        409,
        `/refunds/${refundId}/insurer-credit`,
        credit('48.000', 'C-1'),
      ),
    ).toBe('REFUND_ALREADY_CREDITED');

    const at = `/refunds/${refundId}/disburse`;
    expect((await o.post(at, {})).status).toBe(400);
    expect(
      await o.refused(422, at, { paidOn: jordanDay(), means: 'cliq' }),
    ).toBe('PAYMENT_REFERENCE_NEEDED');
    expect(
      (
        await o.post(at, {
          paidOn: jordanDay(1),
          means: 'cliq',
          reference: 'P-1',
        })
      ).status,
    ).toBe(422);
    await o.done(at, {
      paidOn: jordanDay(-1),
      means: 'cliq',
      reference: 'P-1',
    });
    const paper = await rawPrisma.voucher.findFirstOrThrow({
      where: {
        organizationId: o.id,
        purpose: 'REFUND_PAYOUT',
        reference: 'P-1',
      },
    });
    expect(paper.occurredOn.toISOString().slice(0, 10)).toBe(jordanDay(-1));
    expect(paper.totalAmount.toFixed(3)).toBe('56.680');
    expect(
      await o.refused(409, at, {
        paidOn: jordanDay(),
        means: 'cliq',
        reference: 'P-2',
      }),
    ).toBe('REFUND_ALREADY_PAID');
    await o.expectAgrees('0.000');
  });

  it('⛔ is never subtracted from the next premium: kept on his consent, and used later in two movements', async () => {
    const { refundId, customerId } = await o.refund({ amount: '50.000' });
    const keep = `/refunds/${refundId}/keeping`;
    const paperId = await o.paper('consent.png');
    expect(await o.refused(422, keep, { paperId })).toBe(
      'REFUND_NOT_WITH_THE_OFFICE_YET',
    );
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('50.000', 'C-2'),
    );
    expect((await o.post(keep, {})).status).toBe(400);
    await o.done(keep, { paperId });
    await o.get(`/refunds/${refundId}/consent-paper`).expect(200);
    const kept = await o.read<{ items: Refund[] }>('/refunds?state=kept');
    expect(kept.items.map((r) => r.id)).toContain(refundId);

    const { policyId } = await o.policy({ customerId });
    const invoice = await o.invoice({ policyId });
    const [n] = invoice.instalments;
    const use = `/refunds/${refundId}/balance-uses`;
    const other = await o.invoice();
    expect(
      (
        await o.post(use, {
          invoiceId: other.id,
          instalmentId: other.instalments[0].id,
          amount: '10.000',
        })
      ).status,
    ).toBe(404);
    const body = { invoiceId: invoice.id, instalmentId: n.id };
    expect(await o.refused(422, use, { ...body, amount: '50.001' })).toBe(
      'BALANCE_HOLDS_LESS',
    );
    const used = await o.done<Refund>(use, { ...body, amount: '30.000' });
    expect(used.left).toBe('20.000');
    // Two movements, each on its own paper; the premium is still the whole premium.
    const moved = await rawPrisma.moneyMovement.findMany({
      where: { organizationId: o.id, amount: '30.000' },
      select: { kind: true, voucherId: true },
    });
    expect(moved.map((m) => m.kind).sort()).toEqual(
      ['RECEIPT', 'REFUND'].sort(),
    );
    expect(new Set(moved.map((m) => m.voucherId)).size).toBe(2);
    const now = await o.read<TestInvoice & { collectedAmount: string }>(
      `/invoices/${invoice.id}`,
    );
    expect(now.totalAmount).toBe('1180.000');
    expect(now.collectedAmount).toBe('30.000');
    // What is left may still be paid out to him.
    await o.done(`/refunds/${refundId}/disburse`, {
      paidOn: jordanDay(),
      means: 'cash',
    });
    await o.expectAgrees('30.000');
  });

  it('two people pay one refund at once: it leaves once', async () => {
    const { refundId } = await o.refund({ amount: '70.000' });
    await o.done(
      `/refunds/${refundId}/insurer-credit`,
      credit('70.000', 'C-3'),
    );
    const press = (reference: string) =>
      o.post(`/refunds/${refundId}/disburse`, {
        paidOn: jordanDay(),
        means: 'bank_transfer',
        reference,
      });
    const answers = await Promise.all([press('T-1'), press('T-2')]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    await o.expectAgrees('30.000');
  });
});

describe('the money of a claim (item 12, owner decision 225/3)', () => {
  it('straight from the insurer to him is a fact and no movement', async () => {
    const { claimId } = await o.decidedClaim('700.000');
    const before = await rawPrisma.moneyMovement.count({
      where: { organizationId: o.id },
    });
    const done = await o.done<ClaimRow>(`/claim-money/${claimId}/direct`, {
      amount: '700.000',
      paidOn: jordanDay(-2),
    });
    expect(done.parts).toMatchObject([{ throughOffice: false }]);
    expect(
      await rawPrisma.moneyMovement.count({ where: { organizationId: o.id } }),
    ).toBe(before);
    expect(
      await o.refused(409, `/claim-money/${claimId}/direct`, {
        amount: '700.000',
        paidOn: jordanDay(-2),
      }),
    ).toBe('CLAIM_MONEY_ALREADY_RECORDED');
  });

  it('through the office: in his name, handed over within three working days, with the proof he signed', async () => {
    removeDays = await enterWorkingDays('CLAIM_MONEY_TO_CUSTOMER', 3);
    const { claimId } = await o.decidedClaim('700.000');
    const at = `/claim-money/${claimId}/receipt`;
    const body = {
      amount: '700.000',
      receivedOn: jordanDay(-1),
      means: 'bank_transfer',
      reference: 'CM-1',
    };
    expect(
      await o.refused(422, at, { ...body, receivedOn: jordanDay(-20) }),
    ).toBe('CLAIM_MONEY_BEFORE_THE_DECISION');
    const held = await o.done<ClaimRow>(at, {
      ...body,
      mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
    });
    const span =
      (new Date(held.parts[0].handOverDueOn ?? '').getTime() -
        new Date(jordanDay(-1)).getTime()) /
      86_400_000;
    expect(span).toBeGreaterThanOrEqual(3);
    // Module 4: it was received without the claims-collection mandate, and that is on record.
    expect(
      await rawPrisma.mandateWarning.count({
        where: { organizationId: o.id },
      }),
    ).toBeGreaterThanOrEqual(1);
    await o.expectAgrees('730.000');

    const over = `/claim-money/${claimId}/hand-over`;
    const give = {
      handedOverOn: jordanDay(),
      means: 'bank_transfer',
      reference: 'CM-2',
    };
    expect((await o.post(over, give)).status).toBe(400);
    const paperId = await o.paper('signed.png');
    expect(
      await o.refused(422, over, {
        ...give,
        handedOverOn: jordanDay(-2),
        paperId,
      }),
    ).toBe('CLAIM_MONEY_HANDED_BEFORE_RECEIVED');
    const done = await o.done<ClaimRow>(over, { ...give, paperId });
    expect(done.parts[0]).toMatchObject({
      handedOverOn: jordanDay(),
      handedOverLate: false,
      hasProof: true,
    });
    await o.get(`/claim-money/${claimId}/proof`).expect(200);
    expect(await o.refused(409, over, { ...give, paperId })).toBe(
      'CLAIM_MONEY_NOT_HELD',
    );
    await o.expectAgrees('30.000');
  });
});
