import { describe, expect, it } from 'vitest';
import { isGroupMedical } from './group-medical.config';

describe('isGroupMedical — one rule for art. 16/ي/٨ and art. 15/د/٢', () => {
  it('is a medical policy whose customer is a company', () => {
    expect(
      isGroupMedical({ lineCode: 'MEDICAL_HEALTH', customerType: 'CORPORATE' }),
    ).toBe(true);
  });

  it('and neither a person’s medical policy, nor another line, nor a policy with no line of the catalogue', () => {
    expect(
      isGroupMedical({
        lineCode: 'MEDICAL_HEALTH',
        customerType: 'INDIVIDUAL',
      }),
    ).toBe(false);
    expect(
      isGroupMedical({ lineCode: 'AVIATION', customerType: 'CORPORATE' }),
    ).toBe(false);
    expect(isGroupMedical({ lineCode: null, customerType: 'CORPORATE' })).toBe(
      false,
    );
  });
});
