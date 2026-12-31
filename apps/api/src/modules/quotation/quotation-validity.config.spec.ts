import { describe, expect, it } from 'vitest';
import { deriveQuotationValidity } from './quotation-validity.config';

const received = new Date('2027-01-10T09:30:00.000Z');

describe('deriveQuotationValidity — owner decision 218 ruling 5', () => {
  it("uses the COMPANY's date when it gave one, whatever the office's number is", () => {
    expect(
      deriveQuotationValidity(
        {
          validUntil: new Date('2027-02-01T00:00:00.000Z'),
          receivedAt: received,
        },
        30,
        new Date('2027-01-20T00:00:00.000Z'),
      ),
    ).toEqual({
      validUntil: '2027-02-01',
      source: 'INSURER_DATE',
      ended: false,
    });
  });

  it("falls to the OFFICE's number, counted from the day of receipt", () => {
    expect(
      deriveQuotationValidity(
        { validUntil: null, receivedAt: received },
        30,
        new Date('2027-01-20T00:00:00.000Z'),
      ),
    ).toEqual({
      validUntil: '2027-02-09',
      source: 'OFFICE_DAYS',
      ended: false,
    });
  });

  it('states NO end when neither exists — no figure is invented', () => {
    expect(
      deriveQuotationValidity(
        { validUntil: null, receivedAt: received },
        null,
        new Date('2030-01-01T00:00:00.000Z'),
      ),
    ).toEqual({ validUntil: null, source: 'NOT_STATED', ended: false });
  });

  it('stands THROUGH its last day and has ended the day after — a fixture on each side', () => {
    const row = {
      validUntil: new Date('2027-02-01T00:00:00.000Z'),
      receivedAt: received,
    };
    // The day ends at the office's midnight, which is nine in the evening in universal time.
    expect(
      deriveQuotationValidity(row, null, new Date('2027-02-01T20:59:00.000Z'))
        .ended,
    ).toBe(false);
    expect(
      deriveQuotationValidity(row, null, new Date('2027-02-01T21:00:00.000Z'))
        .ended,
    ).toBe(true);
  });
});
