import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { removeGateFixture } from './utils/gate-fixture';
import { MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { registerYear } from '../src/modules/customer-service/complaint-register.config';

/**
 * LEFT FROM MODULE 17, item 2 — A NUMBER CARRIES THE YEAR OF THE OFFICE'S OWN DAY.
 *
 * Midnight in Jordan is 21:00 of the day before in universal time. Each number is asked for on both sides of
 * it, from the database's own trigger: a row is written to a copy of its table, so that no neighbour record is
 * needed, and the whole transaction is undone.
 */
const BEFORE = '2031-12-31 20:59:00';
const AFTER = '2031-12-31 21:01:00';

let app: INestApplication<App>;
let o: MoneyOffice;
let policyId: string;
let insurerId: string;

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm13years').open();
  const made = await o.policy();
  ({ policyId } = made);
  ({ insurerId } = await rawPrisma.policy.findUniqueOrThrow({
    where: { id: policyId },
    select: { insurerId: true },
  }));
});
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
});

interface Numbered {
  name: string;
  table: string;
  trigger: string;
  year: string;
  /** Column by column, as SQL. `at` is the moment the record is written. */
  values: (at: string) => Record<string, string>;
  /** Its rule reads the clock and no column of the row: the same rule is run with `at` in the clock's place. */
  byTheClock?: boolean;
}
const quoted = (v: string) => `'${v}'`;

const NUMBERS: readonly Numbered[] = [
  {
    name: 'a quotation request',
    table: 'RFQ',
    trigger: 'RFQ_assign_request_number',
    year: `split_part("requestNumber", '-', 2)::int`,
    values: (at) => ({ issuedAt: quoted(at) }),
  },
  {
    name: 'an invoice',
    table: 'Invoice',
    trigger: 'invoice_takes_its_number',
    year: '"numberYear"',
    values: (at) => ({
      createdAt: quoted(at),
      policyId: quoted(policyId),
      invoiceType: quoted('new_business'),
    }),
  },
  {
    name: 'a voucher',
    table: 'Voucher',
    trigger: 'voucher_takes_its_number',
    year: '"year"',
    values: (at) => ({
      createdAt: quoted(at),
      occurredOn: quoted('2031-12-30'),
      book: quoted('PAYMENT'),
      series: quoted('GENERAL'),
    }),
  },
  {
    name: 'a settlement of commission',
    table: 'CommissionSettlement',
    trigger: 'commission_takes_its_number',
    year: '"year"',
    values: (at) => ({
      preparedAt: quoted(at),
      insurerId: quoted(insurerId),
      series: quoted('GENERAL'),
    }),
  },
  // Closing stage 1: one rule gives the number of an application, a data subject's request and an incident.
  ...['FilledForm', 'DataSubjectRequest', 'IncidentReport'].map((table) => ({
    name: `a record of ${table}`,
    table,
    trigger: 'takes_the_next_serial_of_its_year',
    year: '"serialYear"',
    values: () => ({}),
    byTheClock: true,
  })),
];

/** The function of a trigger, run on a copy of its table that has no other rule. */
async function yearOf(n: Numbered, at: string): Promise<number> {
  const values: Record<string, string> = {
    organizationId: quoted(o.id),
    ...n.values(at),
  };
  const columns = Object.keys(values);
  let year = 0;
  await rawPrisma
    .$transaction(async (tx) => {
      // The trigger tells its two tables apart by name, so the copy carries the name too.
      await tx.$executeRawUnsafe(
        `CREATE TEMP TABLE "${n.table}" (LIKE public."${n.table}") ON COMMIT DROP`,
      );
      const loose = await tx.$queryRawUnsafe<{ attname: string }[]>(
        `SELECT attname FROM pg_attribute
          WHERE attrelid = 'pg_temp."${n.table}"'::regclass AND attnum > 0 AND attnotnull`,
      );
      for (const { attname } of loose) {
        await tx.$executeRawUnsafe(
          `ALTER TABLE pg_temp."${n.table}" ALTER COLUMN "${attname}" DROP NOT NULL`,
        );
      }
      let rule = `public."${n.trigger}"`;
      if (n.byTheClock) {
        const [{ body }] = await tx.$queryRaw<{ body: string }[]>`
          SELECT prosrc AS body FROM pg_proc WHERE proname = ${n.trigger}`;
        expect(body.split('now()')).toHaveLength(2);
        const moved = body.replace('now()', `'${at}+00'::timestamptz`);
        rule = 'pg_temp."with_the_clock_moved"';
        await tx.$executeRawUnsafe(
          `CREATE FUNCTION ${rule}() RETURNS trigger LANGUAGE plpgsql AS $rule$${moved}$rule$`,
        );
      }
      await tx.$executeRawUnsafe(
        `CREATE TRIGGER t BEFORE INSERT ON pg_temp."${n.table}" FOR EACH ROW EXECUTE FUNCTION ${rule}()`,
      );
      const rows = await tx.$queryRawUnsafe<{ year: number }[]>(
        `INSERT INTO pg_temp."${n.table}" (${columns.map((c) => `"${c}"`).join(', ')})
         VALUES (${columns.map((c) => values[c]).join(', ')}) RETURNING ${n.year} AS year`,
      );
      year = rows[0].year;
      throw new Error('undone');
    })
    .catch((error: Error) => {
      if (error.message !== 'undone') throw error;
    });
  return year;
}

describe('the year of a number is the year of the office’s own day', () => {
  it.each(NUMBERS)('$name, on both sides of midnight', async (n) => {
    expect(await yearOf(n, BEFORE)).toBe(2031);
    expect(await yearOf(n, AFTER)).toBe(2032);
  });

  it('a complaint, whose year the api writes', () => {
    expect(registerYear(new Date(`${BEFORE.replace(' ', 'T')}Z`))).toBe(2031);
    expect(registerYear(new Date(`${AFTER.replace(' ', 'T')}Z`))).toBe(2032);
  });

  it('an entry of the ledger, whose year is that of its own day — and its day is the office’s', async () => {
    const [day] = await rawPrisma.$queryRawUnsafe<
      { before: string; after: string }[]
    >(
      `SELECT ledger_jordan_day('${BEFORE}'::timestamp)::text AS before, ledger_jordan_day('${AFTER}'::timestamp)::text AS after`,
    );
    expect(day).toEqual({ before: '2031-12-31', after: '2032-01-01' });
    const [entry] = await rawPrisma.$queryRaw<
      { type: string; reads: boolean }[]
    >`
      SELECT (SELECT data_type FROM information_schema.columns WHERE table_name = 'JournalEntry' AND column_name = 'entryDate') AS type,
             p.prosrc LIKE '%extract(year FROM NEW."entryDate")%' AS reads
        FROM pg_proc p WHERE p.proname = 'journal_entry_is_sound'`;
    expect(entry).toEqual({ type: 'date', reads: true });
  });

  it('⛔ and no other number of the database reads a year: a new one is added above', async () => {
    const found = await rawPrisma.$queryRaw<{ name: string }[]>`
      SELECT DISTINCT p.proname AS name
        FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
       WHERE NOT t.tgisinternal AND p.prosrc ~* 'extract\\s*\\(\\s*year' ORDER BY 1`;
    expect(found.map((f) => f.name)).toEqual([
      'RFQ_assign_request_number',
      'commission_takes_its_number',
      'invoice_takes_its_number',
      'journal_entry_is_sound',
      'takes_the_next_serial_of_its_year',
      'voucher_takes_its_number',
    ]);
    const universal = await rawPrisma.$queryRaw<{ name: string }[]>`
      SELECT p.proname AS name FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
       WHERE s.nspname = 'public' AND p.prosrc ~* 'extract\\s*\\(\\s*year'
         AND p.prosrc !~ 'Asia/Amman' ORDER BY 1`;
    // The one of the ledger reads the year of a calendar day, which is no moment: the test above names it.
    expect(universal).toEqual([{ name: 'journal_entry_is_sound' }]);
  });
});
