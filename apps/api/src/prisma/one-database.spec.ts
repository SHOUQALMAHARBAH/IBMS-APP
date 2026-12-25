import { describe, expect, it } from 'vitest';

import {
  DatabaseUrlMismatchError,
  assertOneDatabase,
  databaseMismatch,
} from './one-database';

/**
 * 🔴 ONE TEST PER DIFFERENCE, AND ONE FOR THE CONFIGURATION THAT MUST START.
 *
 * The defect this guards was measured on 25 December: a walk run whose `DATABASE_URL` named the
 * throwaway and whose `APP_DATABASE_URL` came from the repository `.env` — a different database on
 * a different port. Reads answered from one and writes landed in the other, and the only symptom
 * was `RefreshToken_userId_fkey`, twenty-two times.
 *
 * ⛔ AND THE FOURTH CASE IS THE ONE THAT MATTERS MOST. Two ROLES on one database is the correct
 * configuration and the whole reason `APP_DATABASE_URL` exists — Postgres exempts a table's owner
 * from its own policies, so the application connects as a non-owner. A guard that refused that
 * would be worse than the defect.
 *
 * ⚠️ NO VALUE IS PRINTED, and that is asserted rather than described: a connection string carries a
 * password and a boot refusal is the message most likely to be pasted into a ticket.
 */
describe('the two connections must name one database', () => {
  const OWNER = 'postgresql://owner:pw@localhost:5434/ibms_walk?schema=public';

  it('🔴 a different HOST is refused, and the refusal names the part', () => {
    const app = 'postgresql://ibms_app:pw@db.example.com:5434/ibms_walk';
    expect(databaseMismatch(OWNER, app)).toBe('host');
    expect(() => assertOneDatabase(OWNER, app)).toThrow(
      DatabaseUrlMismatchError,
    );
  });

  it('🔴 a different PORT is refused — the walk fault exactly (5434 against 5433)', () => {
    const app = 'postgresql://ibms_app:pw@localhost:5433/ibms_walk';
    expect(databaseMismatch(OWNER, app)).toBe('port');
    expect(() => assertOneDatabase(OWNER, app)).toThrow(
      DatabaseUrlMismatchError,
    );
  });

  it('🔴 a different DATABASE NAME is refused', () => {
    const app = 'postgresql://ibms_app:pw@localhost:5434/ibms?schema=public';
    expect(databaseMismatch(OWNER, app)).toBe('database');
    expect(() => assertOneDatabase(OWNER, app)).toThrow(
      DatabaseUrlMismatchError,
    );
  });

  it('✅ the SAME database with two different roles STARTS — the correct configuration', () => {
    /*
     * ⛔ THE ROLE IS EXPECTED TO DIFFER. `APP_DATABASE_URL` connects as the non-owner `ibms_app`
     * precisely so row-level security applies to it, and the password and query parameters differ
     * with it. None of that is a mismatch.
     */
    const app =
      'postgresql://ibms_app:another-password@localhost:5434/ibms_walk?schema=public&connection_limit=15';
    expect(databaseMismatch(OWNER, app)).toBeNull();
    expect(() => assertOneDatabase(OWNER, app)).not.toThrow();
  });

  it('⚠️ an absent port means 5432 on both sides, so it is not a mismatch', () => {
    /*
     * A correct configuration written two ways. Refusing this would refuse a working server, which
     * is worse than the defect — the reason the default is written out rather than compared raw.
     */
    expect(
      databaseMismatch(
        'postgresql://owner:pw@localhost/ibms',
        'postgresql://ibms_app:pw@localhost:5432/ibms',
      ),
    ).toBeNull();
  });

  it('⛔ no value from either variable appears in the refusal', () => {
    const app = 'postgresql://ibms_app:SUPER-SECRET@elsewhere:5433/other_db';
    let message = '';
    try {
      assertOneDatabase(OWNER, app);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).not.toBe('');
    for (const leak of [
      'SUPER-SECRET',
      'elsewhere',
      'other_db',
      'ibms_walk',
      '5433',
      '5434',
      'pw',
    ]) {
      expect(
        message.includes(leak),
        `the refusal leaks «${leak}» from a connection string. It must name the two VARIABLES and ` +
          'the part that differs, and nothing else.',
      ).toBe(false);
    }
    /* ⚠️ And it DOES name both variables, or a reader cannot act on it. */
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('APP_DATABASE_URL');
  });

  it('⛔ an absent APP_DATABASE_URL is not this guard’s business', () => {
    /*
     * `PrismaService` already falls back to the owner connection for that case and logs its own
     * loud error. Two different facts; a second refusal here would mask the first.
     */
    expect(databaseMismatch(OWNER, undefined)).toBeNull();
    expect(databaseMismatch(OWNER, '   ')).toBeNull();
    expect(databaseMismatch(undefined, OWNER)).toBeNull();
  });

  it('⚠️ an unparseable URL is left to Prisma, which has its own refusal for it', () => {
    expect(databaseMismatch(OWNER, 'not a url at all')).toBeNull();
    expect(databaseMismatch('not a url at all', OWNER)).toBeNull();
  });
});
