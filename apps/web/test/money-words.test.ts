import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOVEMENT_KIND_LABEL } from '../lib/finance/instalments';
import {
  BOOK_LABEL,
  CHEQUE_STATUS_LABEL,
  DIFFERENCE_LABEL,
  DIRECTION_LABEL,
  HOLDER_LABEL,
  PURPOSE_LABEL,
  REFUND_REASON_LABEL,
} from '../lib/finance/money-words';

/**
 * MODULE 8 — THE WORDS THE SERVER SENDS, READ FROM THE SCHEMA ITSELF.
 *
 * What a paper is for was typed on the web as a kind of MOVEMENT. The two lists share one word of
 * eight, so on the running system the column was wrong for every paper, while the compiler and the
 * hand-typed fixture both agreed with the mistake. A list the web copies is compared with its source.
 */
const SCHEMA = readFileSync(
  join(__dirname, '../../../packages/db/prisma/schema.prisma'),
  'utf8',
);
function members(name: string): string[] {
  const body = new RegExp(`^enum ${name} \\{([^}]*)\\}`, 'm').exec(SCHEMA);
  expect(body, `enum ${name}`).not.toBeNull();
  return (body?.[1] ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[A-Z_]+$/.test(line))
    .sort();
}

describe('every stored word of the money has its label', () => {
  it.each([
    ['VoucherPurpose', PURPOSE_LABEL],
    ['VoucherBook', BOOK_LABEL],
    ['MoneyMovementKind', MOVEMENT_KIND_LABEL],
    ['MoneyHolder', HOLDER_LABEL],
    ['ChequeStatus', CHEQUE_STATUS_LABEL],
    ['ChequeDirection', DIRECTION_LABEL],
    ['MoneyDifferenceKind', DIFFERENCE_LABEL],
  ])('%s', (name, labels) => {
    const stored = members(name);
    expect(stored.length).toBeGreaterThan(1);
    expect(Object.keys(labels).sort()).toEqual(stored);
  });

  it('the reasons of a refund, from the api’s own list', () => {
    const config = readFileSync(
      join(
        __dirname,
        '../../api/src/modules/endorsement/endorsement.config.ts',
      ),
      'utf8',
    );
    const list = /REFUND_REASONS = \[([^\]]*)\]/.exec(config)?.[1] ?? '';
    const stored = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(stored.length).toBeGreaterThan(1);
    expect(Object.keys(REFUND_REASON_LABEL).sort()).toEqual(stored);
  });
});
