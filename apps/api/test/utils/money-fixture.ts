import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { expect } from 'vitest';
import { rawPrisma } from '../tenant-prisma';
import {
  type Actor,
  bearer,
  chainIn,
  insurerIn,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './gate-fixture';
import { jordanDay } from './transfer';

/**
 * MODULE 8 — an office of its own with the people, the insurer and the acts the money specs share. Issued
 * policies, applied refunds and decided claims are written straight in: how each comes to be is another
 * module's subject, and what happens to its MONEY goes through the routes.
 */
export const MONEY_CODES = [
  'invoice.create',
  'client-accounting.read',
  'insurer-accounting.read',
  'receipt.record',
  'remittance.record',
  'reconciliation-exception.investigate',
  'reconciliation-exception.resolve',
  'refund.disburse',
  'trust-account.read',
  'trust-account.manage',
  'money-settings.manage',
  'cheque.record',
  'claim-money.record',
  'uncollected-debt.close.request',
  'declared-act.barred-premium.declare',
  'declared-act.unpaid-premium.declare',
  'voucher.cancel.request',
  'carried-premium.pay.request',
] as const;

/** JO + check digits + four letters + 22 digits. Made up, and it is nobody's account. */
export const TEST_IBAN = 'JO94CBJO0010000000000131000302';

export interface Balances {
  trustBalance: string;
  agrees: boolean;
  holders: { holder: string; balance: string; parties: number }[];
}
export interface TestInstalment {
  id: string;
  sequence: number;
  amount: string;
  collectedAt: string | null;
}
export interface TestInvoice {
  id: string;
  status: string;
  totalAmount: string;
  instalments: TestInstalment[];
}

export const codeOf = (res: { body: unknown }) =>
  (res.body as { code?: string }).code;

/** A one-pixel PNG: the smallest file the store takes as a picture. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export class MoneyOffice {
  readonly run = runTag();
  readonly id: string;
  readonly label: string;
  /** Holds every code of the module but the answer to a debt closure. */
  finance!: Actor;
  /** The second person, who answers it. */
  manager!: Actor;
  insurerId = '';
  otherInsurerId = '';
  private seq = 0;

  constructor(
    private readonly app: INestApplication<App>,
    slug: string,
  ) {
    this.id = `zz-${slug}-${this.run}`;
    this.label = `ZZ-${slug.toUpperCase()}-${this.run}`;
  }

  async open(): Promise<this> {
    await standUpOffice(this.id, this.label);
    this.finance = await userIn(
      this.app,
      this.id,
      await roleWith(this.id, 'FIN', MONEY_CODES),
      'fin',
    );
    this.manager = await userIn(
      this.app,
      this.id,
      await roleWith(this.id, 'MGR', [
        'uncollected-debt.close.approve',
        'voucher.cancel.approve',
        'carried-premium.pay.approve',
        'claim-money.excess.approve',
        'client-accounting.read',
      ]),
      'mgr',
    );
    this.insurerId = await insurerIn(this.id, `${this.label} insurer A`, null);
    this.otherInsurerId = await insurerIn(
      this.id,
      `${this.label} insurer B`,
      null,
    );
    const line = await this.line();
    await rawPrisma.commissionAgreement.createMany({
      data: [this.insurerId, this.otherInsurerId].map((insurerId) => ({
        organizationId: this.id,
        insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        ratePercent: '12.00',
        effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
      })),
    });
    return this;
  }

  get(path: string, who: Actor = this.finance) {
    return request(this.app.getHttpServer())
      .get(path)
      .set(bearer(who.accessToken));
  }
  post(path: string, body: object = {}, who: Actor = this.finance) {
    return request(this.app.getHttpServer())
      .post(path)
      .set(bearer(who.accessToken))
      .send(body);
  }
  put(path: string, body: object, who: Actor = this.finance) {
    return request(this.app.getHttpServer())
      .put(path)
      .set(bearer(who.accessToken))
      .send(body);
  }
  /** Posts, and says what the server answered when it is not the status asked for. */
  async done<T = unknown>(
    path: string,
    body: object = {},
    who: Actor = this.finance,
  ): Promise<T> {
    const res = await this.post(path, body, who);
    this.assertStatus(res, res.status === 200 ? 200 : 201, path);
    return res.body as T;
  }
  /** Posts, expects a refusal, and returns its code. */
  async refused(
    status: number,
    path: string,
    body: object = {},
    who: Actor = this.finance,
  ): Promise<string | undefined> {
    const res = await this.post(path, body, who);
    this.assertStatus(res, status, path);
    return codeOf(res);
  }
  async read<T>(path: string, who: Actor = this.finance): Promise<T> {
    const res = await this.get(path, who);
    this.assertStatus(res, 200, path);
    return res.body as T;
  }
  private assertStatus(res: Response, status: number, path: string): void {
    expect(res.status, `${path} -> ${JSON.stringify(res.body)}`).toBe(status);
  }

  line(code = 'MOTOR_COMPREHENSIVE') {
    return rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code },
      select: { id: true, nameEn: true, nameAr: true },
    });
  }

  async paper(name = 'proof.png'): Promise<string> {
    const res = await request(this.app.getHttpServer())
      .post('/papers')
      .set(bearer(this.finance.accessToken))
      .attach('file', PNG, { filename: name, contentType: 'image/png' });
    this.assertStatus(res, 201, '/papers');
    return (res.body as { id: string }).id;
  }

  async openTrustAccount(serves: 'GENERAL' | 'LIFE' | 'BOTH' = 'BOTH') {
    return this.done<{ accounts: { id: string; ibanLast4: string }[] }>(
      '/trust-account/accounts',
      {
        bankName: 'بنك الاختبار',
        iban: TEST_IBAN,
        openedOn: jordanDay(-400),
        serves,
      },
    );
  }

  async policy(
    input: {
      insurerId?: string;
      customerId?: string;
      lineCode?: string;
      issuedOn?: string;
    } = {},
  ): Promise<{ policyId: string; customerId: string; customerName: string }> {
    const n = ++this.seq;
    const customerName = `${this.label} عميل ${n}`;
    const chain = await chainIn(this.id, this.finance.userId, customerName);
    const line = await this.line(input.lineCode);
    const customerId = input.customerId ?? chain.customerId;
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: this.id,
        opportunityId: chain.opportunityId,
        customerId,
        insurerId: input.insurerId ?? this.insurerId,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        policyNumber: `${this.label}-P${n}`,
        status: 'ACTIVE',
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        placedByUserId: this.finance.userId,
        inceptionDate: new Date(jordanDay()),
        issuedOn: input.issuedOn ? new Date(input.issuedOn) : null,
      },
      select: { id: true },
    });
    return { policyId: policy.id, customerId, customerName };
  }

  /** 1,000 + 160 + 20, at once or in the parts asked for. Test data, not a rate. */
  async invoice(
    input: {
      policyId?: string;
      insurerId?: string;
      parts?: { amount: string; dueDate: string }[];
      dueDate?: string;
    } = {},
  ): Promise<TestInvoice & { customerId: string }> {
    const policyId =
      input.policyId ??
      (await this.policy({ insurerId: input.insurerId })).policyId;
    const past = input.dueDate !== undefined && input.dueDate < jordanDay();
    const invoice = await this.done<TestInvoice>('/invoices', {
      policyId,
      taxAmount: '160.000',
      feesAmount: '20.000',
      ...(input.parts
        ? { instalments: input.parts }
        : { dueDate: past ? jordanDay() : (input.dueDate ?? jordanDay(20)) }),
    });
    // An invoice is due today or later the day it is issued; one that fell due is one that got old.
    if (past) {
      await rawPrisma.invoiceInstalment.updateMany({
        where: { invoiceId: invoice.id },
        data: { dueDate: new Date(input.dueDate ?? '') },
      });
    }
    const { customerId } = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { customerId: true },
    });
    return { ...invoice, customerId };
  }

  receipt(
    invoice: TestInvoice,
    instalment: TestInstalment,
    over: object = {},
  ): Promise<TestInvoice> {
    return this.done<TestInvoice>(`/invoices/${invoice.id}/receipt`, {
      instalmentId: instalment.id,
      amount: instalment.amount,
      method: 'bank_transfer',
      reference: `${this.label}-R-${instalment.id.slice(0, 8)}`,
      ...over,
    });
  }

  /** A paper of money cancelled by two people (module 14, owner decision 250), named by its reference. */
  async cancelPaper(reference: string): Promise<void> {
    const { id } = await rawPrisma.voucher.findFirstOrThrow({
      where: { organizationId: this.id, reference },
      select: { id: true },
    });
    const asked = await this.done<{ id: string }>(
      `/trust-account/vouchers/${id}/cancellation`,
      { reason: 'كُتب هذا السند بالخطأ' },
    );
    await this.done(
      `/trust-account/voucher-cancellations/${asked.id}/decision`,
      { decision: 'APPROVED' },
      this.manager,
    );
  }

  balances(): Promise<Balances> {
    return this.read<Balances>('/trust-account');
  }

  /** The identity of item 1: the accounts inside the ledger come to the trust balance, now. */
  async expectAgrees(trustBalance?: string): Promise<Balances> {
    const now = await this.balances();
    expect(now.agrees).toBe(true);
    const inside = now.holders.reduce(
      (sum, h) => sum + Math.round(Number(h.balance) * 1000),
      0,
    );
    expect(inside).toBe(Math.round(Number(now.trustBalance) * 1000));
    if (trustBalance !== undefined) expect(now.trustBalance).toBe(trustBalance);
    return now;
  }

  /** A refund whose endorsement was applied, as `POST /endorsements` leaves one. */
  async refund(input: {
    amount: string;
    policyId?: string;
    approvedByUserId?: string;
  }): Promise<{ refundId: string; customerId: string; policyId: string }> {
    const policyId = input.policyId ?? (await this.policy()).policyId;
    const { customerId } = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: { customerId: true },
    });
    const endorsement = await rawPrisma.endorsement.create({
      data: {
        organizationId: this.id,
        policyId,
        type: 'NEGATIVE',
        changeType: 'remove_vehicle',
        premiumAdjustment: `-${input.amount}`,
        requestedByUserId: this.finance.userId,
        status: 'APPLIED',
      },
      select: { id: true },
    });
    const refund = await rawPrisma.refund.create({
      data: {
        organizationId: this.id,
        endorsementId: endorsement.id,
        amount: input.amount,
        reason: 'premium_reduction',
        raisedByUserId: this.finance.userId,
        approvedByUserId: input.approvedByUserId ?? null,
      },
      select: { id: true },
    });
    return { refundId: refund.id, customerId, policyId };
  }

  /** An endorsement in force that raised the premium, as `POST /endorsements` leaves one. */
  async raise(policyId: string, amount: string): Promise<string> {
    const { id } = await rawPrisma.endorsement.create({
      data: {
        organizationId: this.id,
        policyId,
        type: 'POSITIVE',
        changeType: 'add_vehicle',
        premiumAdjustment: amount,
        effectiveFrom: new Date(jordanDay()),
        appliedAt: new Date(),
        financialAdjustmentCalculatedAt: new Date(),
        requestedByUserId: this.finance.userId,
        status: 'APPLIED',
      },
      select: { id: true },
    });
    return id;
  }

  /** A claim the insurer decided for `approvedAmount`, as module 10 records one. */
  async decidedClaim(
    approvedAmount: string,
    decidedOn = jordanDay(-10),
  ): Promise<{ claimId: string; customerId: string }> {
    const { policyId, customerId } = await this.policy();
    const claim = await rawPrisma.claim.create({
      data: {
        organizationId: this.id,
        policyId,
        customerId,
        status: 'COMPANY_DECIDED',
        lossDate: new Date(jordanDay(-30)),
        estimatedLoss: approvedAmount,
        claimNumber: `${this.label}-C${this.seq}`,
      },
      select: { id: true },
    });
    await rawPrisma.claimCompanyDecision.create({
      data: {
        organizationId: this.id,
        claimId: claim.id,
        decision: 'APPROVED',
        approvedAmount,
        moneyThroughOffice: true,
        decidedOn: new Date(decidedOn),
        recordedByUserId: this.finance.userId,
      },
    });
    return { claimId: claim.id, customerId };
  }
}

/**
 * The working days of a legal period, entered as the provider enters them. ⛔ The figure lives in the
 * register and nowhere in the code; the test says it here and takes it away again.
 */
export async function enterWorkingDays(
  code: string,
  days: number,
): Promise<() => Promise<void>> {
  const row = await rawPrisma.legalValue.create({
    data: {
      organizationId: null,
      code,
      name: `e2e ${code}`,
      kind: 'WORKING_DAYS',
      numericValue: days,
      sourceType: 'INSTRUMENT',
      sourceInstrument: 'e2e',
      sourceArticle: '15/ي',
      sourcePrintedPage: 1,
      note: 'e2e',
      effectiveFrom: new Date('2020-01-01'),
    },
    select: { id: true },
  });
  return async () => {
    await rawPrisma.legalValue.delete({ where: { id: row.id } });
  };
}
