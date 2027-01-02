import { describe, expect, it } from 'vitest';
import { identityFieldOf } from './customer-identity';

const entity = (over: object = {}) => ({
  customerType: 'CORPORATE',
  nationalIdEnc: null,
  passportNumberEnc: null,
  registrationNumber: null,
  establishmentNationalNumber: null,
  ...over,
});

describe('the number an entity proves itself by', () => {
  it('is its registration number, when it has one', () => {
    expect(
      identityFieldOf(
        entity({
          registrationNumber: '123456',
          establishmentNationalNumber: '200098765',
        }),
      ),
    ).toEqual({ kind: 'PLAIN', value: '123456' });
  });

  it('is its national establishment number for a body that has no registration', () => {
    expect(
      identityFieldOf(entity({ establishmentNationalNumber: '200098765' })),
    ).toEqual({ kind: 'PLAIN', value: '200098765' });
  });

  it('is nothing when neither is on the file, or what there is proves nothing', () => {
    expect(identityFieldOf(entity())).toBeNull();
    expect(identityFieldOf(entity({ registrationNumber: '12' }))).toBeNull();
  });
});
