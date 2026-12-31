import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { ensurePremiumCollectionBarredKinds } from '@ibms/db';
import { rawPrisma, TEST_ORGANIZATION_ID } from './tenant-prisma';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';

/**
 * MODULE 9, LEFT FROM MODULE 8, ITEMS 1 AND 2 (owner decision 244): the eleven kinds are tied to their
 * lines in every office, and group medical needs nobody to tie it. An office registered from the
 * provider's own screen is in `brokerage-office-registration.e2e-spec.ts`.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
const REASON = 'العميل طلب ذلك كتابياً والمستند محفوظ في ملفه';

const TIED = {
  ب: ['AVIATION'],
  ج: ['MARINE_HULL'],
  د: ['AVIATION'],
  هـ: ['MARINE_HULL'],
  و: ['LIFE_PENSION_ANNUITY'],
  ز: ['LIFE_SAVINGS_INVESTMENT'],
};

async function tiedOf(organizationId: string) {
  const kinds = await rawPrisma.premiumCollectionBarredKind.findMany({
    where: { organizationId, letter: { not: null } },
    select: {
      letter: true,
      lines: { select: { insuranceLine: { select: { code: true } } } },
    },
  });
  expect(kinds).toHaveLength(11);
  return Object.fromEntries<(string | undefined)[]>(
    kinds
      .filter((k) => k.lines.length > 0)
      .map((k) => [k.letter ?? '', k.lines.map((l) => l.insuranceLine?.code)]),
  );
}

/** An office as module 8's migration left one on a database whose catalogue was still empty. */
async function untie(organizationId: string) {
  await rawPrisma.premiumCollectionBarredLine.deleteMany({
    where: { organizationId },
  });
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm9k').open();
  await o.openTrustAccount();
  await ensurePremiumCollectionBarredKinds(rawPrisma, o.id);
}, 120_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('the eleven kinds are tied to their lines (left from module 8, item 1)', () => {
  it('in the office a migration creates, on a database built from nothing and seeded', async () => {
    expect(await tiedOf(TEST_ORGANIZATION_ID)).toEqual(TIED);
  });

  it('an upgraded database: the migration ties an office that has the fault and leaves what a person saved', async () => {
    await untie(o.id);
    const [aviation] = await rawPrisma.premiumCollectionBarredKind.findMany({
      where: { organizationId: o.id, letter: 'ب' },
      select: { id: true },
    });
    // The office saved this one with no line: it is its own decision, and stays.
    await rawPrisma.premiumCollectionBarredKind.update({
      where: { id: aviation.id },
      data: { changedByUserId: o.finance.userId },
    });
    const sql = readFileSync(
      join(
        __dirname,
        '../../../packages/db/prisma/migrations/20270212100000_module_9_tie_barred_kinds/migration.sql',
      ),
      'utf8',
    );
    await rawPrisma.$executeRawUnsafe(sql);
    const expected: Record<string, string[]> = { ...TIED };
    delete expected['ب'];
    expect(await tiedOf(o.id)).toEqual(expected);
    // Twice is once.
    await rawPrisma.$executeRawUnsafe(sql);
    expect(await tiedOf(o.id)).toEqual(expected);
  });

  it('and so does the writer, the next time it passes over the office', async () => {
    await rawPrisma.premiumCollectionBarredKind.updateMany({
      where: { organizationId: o.id },
      data: { changedByUserId: null },
    });
    await untie(o.id);
    expect(await ensurePremiumCollectionBarredKinds(rawPrisma, o.id)).toEqual({
      written: 0,
      tied: 6,
    });
    expect(await tiedOf(o.id)).toEqual(TIED);
  });

  it('so a premium of aviation is not collected without its declaration', async () => {
    const { policyId } = await o.policy({ lineCode: 'AVIATION' });
    await tieRate('AVIATION');
    const invoice = await o.invoice({ policyId });
    const [n] = invoice.instalments;
    expect(
      await o.refused(409, `/invoices/${invoice.id}/receipt`, {
        instalmentId: n.id,
        amount: n.amount,
        method: 'cash',
      }),
    ).toBe('BARRED_PREMIUM_NEEDS_DECLARATION');
  });
});

describe('group medical needs nobody to tie it (item 2)', () => {
  it('a medical policy of a company falls under kind «ي»; a person’s does not', async () => {
    await tieRate('MEDICAL_HEALTH');
    const company = await o.policy({ lineCode: 'MEDICAL_HEALTH' });
    await rawPrisma.customer.update({
      where: { id: company.customerId },
      data: { customerType: 'CORPORATE' },
    });
    const person = await o.policy({ lineCode: 'MEDICAL_HEALTH' });
    await rawPrisma.customer.update({
      where: { id: person.customerId },
      data: { customerType: 'INDIVIDUAL' },
    });
    const group = await o.invoice({ policyId: company.policyId });
    const own = await o.invoice({ policyId: person.policyId });
    const cash = (n: { id: string; amount: string }) => ({
      instalmentId: n.id,
      amount: n.amount,
      method: 'cash',
    });

    const refused = await o.post(
      `/invoices/${group.id}/receipt`,
      cash(group.instalments[0]),
    );
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      code: 'BARRED_PREMIUM_NEEDS_DECLARATION',
      params: { النوع: 'التأمين الطبي الجماعي' },
    });
    await o.done(`/invoices/${group.id}/receipt`, {
      ...cash(group.instalments[0]),
      declarationReason: REASON,
      declarationAcknowledged: true,
    });
    await o.done(`/invoices/${own.id}/receipt`, cash(own.instalments[0]));
  });

  it('and the office that switches kind «ي» off is not asked, as for any other kind', async () => {
    const { policyId, customerId } = await o.policy({
      lineCode: 'MEDICAL_HEALTH',
    });
    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { customerType: 'CORPORATE' },
    });
    await rawPrisma.premiumCollectionBarredKind.updateMany({
      where: { organizationId: o.id, letter: 'ي' },
      data: { inForce: false },
    });
    const invoice = await o.invoice({ policyId });
    const [n] = invoice.instalments;
    await o.done(`/invoices/${invoice.id}/receipt`, {
      instalmentId: n.id,
      amount: n.amount,
      method: 'cash',
    });
  });
});

async function tieRate(code: string) {
  const line = await o.line(code);
  await rawPrisma.commissionAgreement.create({
    data: {
      organizationId: o.id,
      insurerId: o.insurerId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent: '10.00',
      effectiveFrom: new Date(Date.UTC(2020, 0, 1)),
    },
  });
}
