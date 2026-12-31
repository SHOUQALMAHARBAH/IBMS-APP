import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveQuotationValidity } from '../modules/quotation/quotation-validity.config';
import { parseHistoricalInstant } from './historical-instant.util';
import { CustomerService } from '../modules/customer/customer.service';
import { RiskReviewService } from '../modules/customer/risk-review.service';
import { HomeRepository } from '../repositories/home.repository';

/** Half past midnight in Jordan on New Year's Day: in universal time it is still the last day of the year. */
const HALF_PAST_MIDNIGHT = new Date('2026-12-31T21:30:00.000Z');
const day = (text: string) => new Date(`${text}T00:00:00.000Z`);

describe('from midnight to three in the morning in Jordan, today is the office’s own day', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(HALF_PAST_MIDNIGHT);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('🔴 what happened today is recorded today, and tomorrow is refused', () => {
    expect(parseHistoricalInstant('2027-01-01')).toEqual(day('2027-01-01'));
    expect(() => parseHistoricalInstant('2027-01-02')).toThrow(/future/);
    // A time of day is an instant: three hours from now has not come.
    expect(() => parseHistoricalInstant('2027-01-01T00:30:00.000Z')).toThrow(
      /future/,
    );
  });

  it('🔴 a quotation whose last day was yesterday has ended', () => {
    const until = (text: string) =>
      deriveQuotationValidity(
        { validUntil: day(text), receivedAt: day('2026-12-01') },
        null,
        new Date(),
      ).ended;
    expect(until('2026-12-31')).toBe(true);
    expect(until('2027-01-01')).toBe(false);
  });

  it('🔴 the office’s number of days is counted from the day the quotation reached the office', () => {
    expect(
      deriveQuotationValidity(
        { validUntil: null, receivedAt: new Date() },
        10,
        new Date(),
      ).validUntil,
    ).toBe('2027-01-11');
  });

  it('🔴 a premium due yesterday is overdue on the home page, one due today is awaited, and nothing is both', async () => {
    const asked: unknown[][] = [];
    const home = Object.create(HomeRepository.prototype) as HomeRepository;
    Object.assign(home, {
      prisma: {
        client: {
          $queryRaw: (_sql: TemplateStringsArray, ...values: unknown[]) => {
            asked.push(values);
            return Promise.resolve([{ n: 0n }]);
          },
        },
      },
    });
    await home.countOverdueCollections(new Date());
    await home.countInvoicesAwaitingCollection(new Date());
    expect(asked).toHaveLength(2);
    for (const values of asked) {
      expect(values.filter((v) => v instanceof Date)).toEqual([
        day('2027-01-01'),
      ]);
    }
  });

  it('🔴 a risk review whose next day was yesterday is overdue', async () => {
    const overdue = async (nextReviewDueOn: Date) => {
      const reviews = Object.create(
        RiskReviewService.prototype,
      ) as RiskReviewService;
      Object.assign(reviews, {
        prisma: {
          client: {
            kYCRecord: {
              findUnique: () =>
                Promise.resolve({
                  id: 'kyc',
                  customerId: 'c',
                  riskRating: null,
                }),
            },
            riskRatingReview: {
              findMany: () =>
                Promise.resolve([{ reviewedByUserId: 'u', nextReviewDueOn }]),
            },
          },
        },
        userNames: () => Promise.resolve(new Map()),
        realCheckTimes: () => Promise.resolve([]),
        view: () => null,
      });
      return (await reviews.forFile('kyc')).overdue;
    };
    expect(await overdue(day('2026-12-31'))).toBe(true);
    expect(await overdue(day('2027-01-01'))).toBe(false);
  });

  it('🔴 a company registered today is accepted, and one registered tomorrow is refused', async () => {
    const customers = Object.create(
      CustomerService.prototype,
    ) as CustomerService;
    await expect(
      customers.assertCompanyFields({ registrationDate: '2027-01-01' }),
    ).resolves.toBeUndefined();
    await expect(
      customers.assertCompanyFields({ registrationDate: '2027-01-02' }),
    ).rejects.toThrow('registrationDate cannot be in the future.');
  });
});
