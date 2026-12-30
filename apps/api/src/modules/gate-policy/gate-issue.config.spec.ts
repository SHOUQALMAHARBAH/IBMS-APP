import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  compareWithQuotation,
  formFaults,
  prefilledForm,
  type IssueFacts,
  type PolicyForm,
} from './gate-issue.config';
import { companyMoney, policyFigures } from './gate-money.config';

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const money = (text: string) => new Prisma.Decimal(text);
const today = day('2027-03-10');

const facts: IssueFacts = {
  customerName: 'سامر الأحمد',
  quotation: {
    premium: money('1000'),
    taxes: money('160'),
    fees: money('25'),
    sumsInsured: [{ code: 'VEHICLE', amount: '18000.000' }],
    limits: { 'المسؤولية تجاه الغير': '50000.000' },
    namedPerils: ['FIRE'],
    extensions: [],
    deductible: money('250'),
    exclusions: 'الحرب',
    conditions: null,
    validUntil: today,
    amendmentAwaitsCustomer: false,
    periodStart: null,
    periodEnd: null,
  },
  application: {
    answer: 'ACCEPTED',
    requestedStart: today,
    requestedEnd: day('2028-03-09'),
  },
  unansweredInformationRequests: 0,
  hasFile: true,
  today,
};
const form = (over: Partial<PolicyForm> = {}): PolicyForm => ({
  ...prefilledForm({ ...facts, insurerAddress: null, today }),
  policyNumber: 'P-1',
  ...over,
});
const failing = (f: PolicyForm, given: Partial<IssueFacts> = {}) =>
  compareWithQuotation(f, { ...facts, ...given })
    .filter((c) => !c.passed)
    .map((c) => c.check);
const faults = (f: PolicyForm, isCorrection = false) =>
  formFaults(f, { isCorrection, today });

describe('the eight checks before a policy is issued', () => {
  it('a policy that is the quotation passes all of them, on the last day the price holds', () => {
    expect(failing(form())).toEqual([]);
    expect(faults(form())).toEqual([]);
  });

  it('each difference stops at its own check', () => {
    expect(failing(form({ premium: '999.999' }))).toEqual(['PRICE']);
    expect(failing(form({ deductible: '0' }))).toEqual(['LIMITS']);
    expect(failing(form({ exclusions: '' }))).toEqual(['EXCLUSIONS']);
    expect(failing(form({ expiryDate: '2028-03-10' }))).toEqual(['PERIOD']);
    expect(failing(form({ namedPerils: [] }))).toEqual(['COVERAGE']);
    expect(failing(form(), { customerName: 'غيره' })).toEqual(['CUSTOMER']);
    expect(failing(form(), { hasFile: false })).toEqual(['PAPERS']);
  });

  it('a price that ended yesterday, or that he has not agreed to, is not issued on', () => {
    const quotation = (over: object) => ({
      quotation: { ...facts.quotation, ...over },
    });
    expect(
      failing(form(), quotation({ validUntil: day('2027-03-09') })),
    ).toEqual(['APPROVALS']);
    expect(
      failing(form(), quotation({ amendmentAwaitsCustomer: true })),
    ).toEqual(['APPROVALS']);
  });
});

describe('what a policy is not issued without', () => {
  it('a person added without a name, though another is named', () => {
    const nameless = {
      role: 'BENEFICIARY' as const,
      fullName: '  ',
      address: 'عمّان',
      sharePercent: null,
    };
    expect(faults(form({ parties: [...form().parties, nameless] }))).toContain(
      'PARTY_WITHOUT_A_NAME',
    );
  });

  it('beneficiaries’ shares come to a hundred, all of them or none', () => {
    const shares = (...of: (string | null)[]) =>
      form({
        parties: [
          ...form().parties,
          ...of.map((sharePercent, i) => ({
            role: 'BENEFICIARY' as const,
            fullName: `مستفيد ${i}`,
            address: null,
            sharePercent,
          })),
        ],
      });
    expect(faults(shares(null, null))).toEqual([]);
    expect(faults(shares('33.33', '66.67'))).toEqual([]);
    expect(faults(shares('50', '49.99'))).toEqual(['BENEFICIARY_SHARES']);
    expect(faults(shares('100', null))).toEqual(['BENEFICIARY_SHARES']);
  });

  it('the instalments come to the three figures together, to the fils; a correction says what it corrects', () => {
    const one = (amount: string) =>
      form({ instalments: [{ amount, dueDate: '2027-03-10' }] });
    expect(faults(one('1185.000'))).toEqual([]);
    expect(faults(one('1184.999'))).toEqual(['INSTALMENTS_DO_NOT_ADD_UP']);
    expect(faults(form(), true)).toEqual(['CORRECTION_NOTE']);
  });
});

describe('what the company is owed, by its own rows', () => {
  it('its three figures, plus and minus its confirmed changes, less what it wrote as received', () => {
    const change = (state: string, direction: string, total: string) => ({
      state,
      direction,
      total: money(total),
    });
    const { due, received, open } = companyMoney(
      money('1185'),
      [
        change('CONFIRMED', 'POSITIVE', '118'),
        change('CONFIRMED', 'NEGATIVE', '50'),
        change('REFUSED', 'POSITIVE', '999'),
      ],
      [
        { amount: money('700'), withdrawnAt: null },
        { amount: money('300'), withdrawnAt: today },
      ],
    );
    expect([due, received, open].map((v) => v.toFixed(3))).toEqual([
      '1253.000',
      '700.000',
      '553.000',
    ]);
  });

  it('with nothing to divide by a figure is empty, never zero', () => {
    expect(policyFigures({ chosen: [], policies: [], open: [] })).toMatchObject(
      {
        quoteToPolicyPercent: null,
        averageIssueHours: null,
        deliveryPercent: null,
      },
    );
  });
});

/** «Today» here is Jordan's: a price that ends today still stands at one in the morning in Amman. */
describe('no day of the portal is read off the UTC clock', () => {
  it.each(['gate-policy', 'insurer-gate'])('%s', (folder) => {
    const at = join(__dirname, '..', folder);
    const files = readdirSync(at).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'),
    );
    expect(files.length).toBeGreaterThan(3);
    expect(
      files.filter((f) =>
        /getUTCDate\(/.test(readFileSync(join(at, f), 'utf8')),
      ),
    ).toEqual([]);
  });
});
