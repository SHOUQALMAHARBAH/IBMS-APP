import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  hideBlockedRecords,
  LISTED_WHILE_BLOCKED,
  PATH_TO_CUSTOMER,
} from './blocked-record-scope';

const MODELS = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]));
const aboutACustomer = [...MODELS.values()]
  .filter((m) =>
    m.fields.some(
      (f) => f.type === 'Customer' && (f.relationFromFields?.length ?? 0) > 0,
    ),
  )
  .map((m) => m.name)
  .sort();

describe('module 11 item 4 — a blocked file leaves every list, or says why it stays', () => {
  it('every record that names a customer is in exactly one of the two lists', () => {
    expect(aboutACustomer.length).toBeGreaterThan(30);
    const unsaid = aboutACustomer.filter(
      (m) =>
        m !== 'Document' &&
        !(m in PATH_TO_CUSTOMER) === !(m in LISTED_WHILE_BLOCKED),
    );
    expect(unsaid).toEqual([]);
    expect(
      Object.keys(LISTED_WHILE_BLOCKED).filter(
        (m) => !aboutACustomer.includes(m),
      ),
    ).toEqual([]);
  });

  it('every path is real and ends at the customer', () => {
    for (const [model, path] of Object.entries(PATH_TO_CUSTOMER)) {
      let at = model;
      for (const step of path) {
        const field = MODELS.get(at)?.fields.find((f) => f.name === step);
        expect(field, `${model}: ${at}.${step}`).toBeDefined();
        at = field!.type;
      }
      expect(at, model).toBe('Customer');
    }
  });

  it('the guard at the door finds the customer behind every record that leaves the lists', () => {
    const sql = readFileSync(
      join(
        __dirname,
        '../../../../packages/db/prisma/migrations/20270203130000_module_11_blocked_records/migration.sql',
      ),
      'utf8',
    );
    const start = sql.indexOf('CREATE FUNCTION "blocked_customers_behind"');
    const body = sql.slice(start, sql.indexOf('$$;', start));
    expect(start).toBeGreaterThan(0);
    // Module 17 adds to the function that stands, and checks that what it replaces is there once.
    const added = readFileSync(
      join(
        __dirname,
        '../../../../packages/db/prisma/migrations/20270208110000_module_17_notice_second_person_message/migration.sql',
      ),
      'utf8',
    );
    expect(added).toContain(`'"blocked_customers_behind"(text[])'`);
    const statements = readFileSync(
      join(
        __dirname,
        '../../../../packages/db/prisma/migrations/20270209100000_module_17_customer_statement/migration.sql',
      ),
      'utf8',
    );
    expect(statements).toContain(`'"blocked_customers_behind"(text[])'`);
    const forms = readFileSync(
      join(
        __dirname,
        '../../../../packages/db/prisma/migrations/20270218110000_closing_1_forms_and_standards/migration.sql',
      ),
      'utf8',
    );
    expect(forms).toContain(`'"blocked_customers_behind"(text[])'`);
    const reads = (model: string) =>
      new RegExp(`FROM "${model}"[^\\n]*"id" = ANY \\(p_ids\\)`).test(
        body + added + statements + forms,
      );
    expect(Object.keys(PATH_TO_CUSTOMER).filter((m) => !reads(m))).toEqual([]);
    expect(reads('CustomerReturn')).toBe(false);
  });

  it('narrows a list and keeps what the caller asked; leaves a single read and an unrelated record alone', () => {
    expect(
      hideBlockedRecords('Refund', 'findMany', { where: { id: 'x' }, take: 5 }),
    ).toEqual({
      take: 5,
      where: {
        AND: [
          { id: 'x' },
          {
            NOT: {
              endorsement: {
                policy: { customer: { blockedOn: { not: null } } },
              },
            },
          },
        ],
      },
    });
    const one = { where: { id: 'x' } };
    expect(hideBlockedRecords('Policy', 'findFirst', one)).toBe(one);
    expect(hideBlockedRecords('Insurer', 'findMany', one)).toBe(one);
  });
});
