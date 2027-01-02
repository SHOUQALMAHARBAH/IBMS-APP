import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import { isNeverKept, screenIsNeverKept } from './never-kept';

describe('what is never kept of unsaved typing (decision 253, ط١٥)', () => {
  it.each([
    'password',
    'currentPassword',
    'code',
    'nationalId',
    'passportNumber',
    'iban',
    'accountLast4',
    'socialSecurity',
    'screeningWarningReason',
    'تاريخ الإعاقة disability',
  ])('⛔ %s', (name) => {
    expect(isNeverKept({ name })).toBe(true);
  });

  it('⛔ a password box whatever it is called, a one-time code, a file, and a box marked so', () => {
    expect(isNeverKept({ name: 'x', type: 'password' })).toBe(true);
    expect(isNeverKept({ name: 'x', autoComplete: 'one-time-code' })).toBe(
      true,
    );
    expect(isNeverKept({ name: 'x', type: 'file' })).toBe(true);
    expect(isNeverKept({ name: 'x', marked: true })).toBe(true);
  });

  it.each(['fullName', 'reason', 'amount', 'postcode', 'lineCode', 'kind'])(
    'keeps %s',
    (name) => expect(isNeverKept({ name })).toBe(false),
  );

  it('a report of suspicion and the account’s own security are kept on no computer', () => {
    expect(screenIsNeverKept('/suspicion-reports')).toBe(true);
    expect(screenIsNeverKept('/settings/security')).toBe(true);
    expect(screenIsNeverKept('/login')).toBe(true);
    expect(screenIsNeverKept('/customers/new')).toBe(false);
  });

  it('every box of the product whose name says it holds such a value is caught', () => {
    const names = execSync(
      `grep -rhoE 'name="[A-Za-z0-9_-]+"' app components`,
      { encoding: 'utf8' },
    )
      .split('\n')
      .map((line) => line.slice(6, -1))
      .filter((name) =>
        /password|nationalid|passport|iban|account(number|last4)|otp|secret|disability|medical/i.test(
          name,
        ),
      );
    expect(names.length).toBeGreaterThan(8);
    expect(names.filter((name) => !isNeverKept({ name }))).toEqual([]);
  });
});
