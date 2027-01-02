import { writeFileSync } from 'node:fs';
import { COMMITTED_LISTS as lists } from './broken-import-lists';
import { jordanDay as day } from './transfer';
import { buildImportWorkbook } from '../../src/modules/customer/import/import-workbook.writer';

/**
 * A company and its policies in force, for the live act of closing stage item 19:
 * `npx tsx test/utils/write-policies-import-file.ts <tag> <out.xlsx> [second insurer's name]` from `apps/api`.
 * Three policies are right and one names nobody.
 */
const [tag, out, insurer = lists.insurers[0].ar] = process.argv.slice(2);
if (!tag || !out) throw new Error('usage: <tag> <out.xlsx> [insurer]');
const customer = `شركة النخيل للتجارة ${tag}`;
const number = tag.replace(/\D/g, '').slice(-7);
const policy = (n: number, more: Record<string, string> = {}) => ({
  sheet: 'POLICIES' as const,
  values: {
    policyNumber: `OLD-${number}-${n}`,
    customer,
    insurer,
    line: lists.lines[0].ar,
    startDate: day(-90 - n),
    endDate: day(275 - n),
    premium: `${n * 150}.500`,
    ...more,
  },
});
writeFileSync(
  out,
  buildImportWorkbook(lists, [
    {
      sheet: 'COMPANIES',
      values: { legalName: customer, registrationNumber: number },
    },
    policy(1),
    policy(2),
    policy(3),
    policy(4, { customer: `عميل لم يُستورد ${tag}` }),
  ]),
);
