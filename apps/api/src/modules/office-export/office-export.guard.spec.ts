import { describe, expect, it } from 'vitest';
import {
  columnsOf,
  COPIED_TABLES,
  isNeverCopied,
  LEFT_OUT,
  MODELS,
  NOT_A_KEY,
} from './office-export.config';

/**
 * EVERY TABLE OF AN OFFICE IS IN ITS COPY OR LEFT OUT BY NAME, AND NO KEY LEAVES. Read from the
 * schema, so a table or a column added tomorrow fails here until somebody decides.
 */
const leftOut: string[] = LEFT_OUT.flatMap((g) => [...g.tables]);
const ofAnOffice = [...MODELS.values()]
  .filter((m) => m.fields.some((f) => f.name === 'organizationId'))
  .map((m) => m.name);

describe('the tables of an office copy', () => {
  it('names every table of an office exactly once, copied or left out', () => {
    const named = [...COPIED_TABLES, ...leftOut] as string[];
    expect(ofAnOffice.length).toBeGreaterThan(200);
    expect(ofAnOffice.filter((t) => !named.includes(t))).toEqual([]);
    expect(named.filter((t, i) => named.indexOf(t) !== i)).toEqual([]);
    // `Organization` is the office itself and carries no organizationId; nothing else is outside.
    expect(named.filter((t) => !ofAnOffice.includes(t))).toEqual([
      'Organization',
    ]);
  });

  it('leaves out the suspicion register and every way in', () => {
    for (const table of [
      'SuspicionReport',
      'SuspicionReportEvent',
      'TransactionMonitoringAlert',
      'PasswordHistoryEntry',
      'MfaCredential',
      'RefreshToken',
      'UserSession',
      'PasswordResetToken',
      'MandateLink',
      'OrganizationEmailIntegration',
      'DocumentContent',
    ])
      expect(leftOut).toContain(table);
    for (const table of COPIED_TABLES)
      expect(table).not.toMatch(/suspicio|token|credential|session/i);
  });

  it('says why, in a sentence that is the same for every office', () => {
    for (const group of LEFT_OUT) expect(group.why.length).toBeGreaterThan(20);
  });
});

describe('the columns of an office copy', () => {
  const LOOKS_LIKE_A_KEY =
    /hash|secret|token|fingerprint|password|key$|keyid$|bytes|enc$/i;

  it('opens a sealed column, drops a key, and leaves no third kind undecided', () => {
    const undecided: string[] = [];
    let seen = 0;
    for (const table of COPIED_TABLES) {
      for (const field of MODELS.get(table)?.fields ?? []) {
        if (field.kind === 'object' || !LOOKS_LIKE_A_KEY.test(field.name))
          continue;
        seen += 1;
        const sealed = columnsOf(table).find(
          (c) => c.name === field.name,
        )?.sealed;
        if (
          !sealed &&
          !isNeverCopied(table, field.name) &&
          !NOT_A_KEY[table]?.includes(field.name)
        )
          undecided.push(`${table}.${field.name}`);
      }
    }
    expect(seen).toBeGreaterThan(15);
    expect(undecided).toEqual([]);
  });

  it('never carries a password, and always a customer’s number in the clear', () => {
    const names = (t: string) => columnsOf(t).map((c) => c.name);
    expect(names('User')).not.toContain('passwordHash');
    expect(names('User')).toContain('email');
    expect(names('Customer')).not.toContain('nationalIdKey');
    expect(
      columnsOf('Customer').find((c) => c.name === 'nationalIdEnc'),
    ).toMatchObject({ sealed: true });
  });
});
