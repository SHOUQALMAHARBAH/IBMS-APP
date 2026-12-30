import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RecordReceiptDto } from './record-receipt.dto';

function validate(payload: Record<string, unknown>): string[] {
  const dto = plainToInstance(RecordReceiptDto, payload);
  return validateSync(dto).flatMap((e) => Object.values(e.constraints ?? {}));
}

/**
 * MODULE 8 item 3 — each means asks only for what it needs, so a reference is no longer asked of every
 * payment: cash has none. What stopped a double count has two halves now, and both are proven over HTTP
 * (`module-8-trust-account.e2e-spec.ts`): the means that has a reference is refused without it
 * (`PAYMENT_REFERENCE_NEEDED`), and one that has none is asked about when the same amount arrives on the
 * same instalment the same day (`RECEIPT_LOOKS_REPEATED`), until a person says it is another payment.
 */
describe('RecordReceiptDto (client-money duplicate guard)', () => {
  it('takes cash with no reference', () => {
    expect(validate({ amount: '400.000', method: 'cash' })).toEqual([]);
  });

  it('an empty or whitespace-only reference is no reference, never a key two payments share', () => {
    for (const reference of ['', '   ']) {
      const dto = plainToInstance(RecordReceiptDto, {
        amount: '400.000',
        reference,
      });
      expect(validateSync(dto)).toEqual([]);
      expect(dto.reference).toBeUndefined();
    }
  });

  it('accepts a real payment reference, and caps its length', () => {
    expect(validate({ amount: '400.000', reference: 'TT-99213' })).toEqual([]);
    expect(
      validate({ amount: '400.000', reference: 'x'.repeat(121) }).join(' '),
    ).toMatch(/120/);
  });

  it('⛔ saying it is another payment is a yes or nothing, never a word', () => {
    expect(
      validate({ amount: '400.000', method: 'cash', anotherPayment: 'yes' }),
    ).not.toEqual([]);
  });

  it('refuses a means that is not on the list', () => {
    expect(validate({ amount: '400.000', method: 'barter' })).not.toEqual([]);
  });
});
