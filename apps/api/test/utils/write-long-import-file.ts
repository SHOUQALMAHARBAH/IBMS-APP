import { writeFileSync } from 'node:fs';
import { COMMITTED_LISTS as lists } from './broken-import-lists';
import { buildImportWorkbook } from '../../src/modules/customer/import/import-workbook.writer';

/**
 * A long file for the live act: one person lands and every other row is refused for its e-mail, so the
 * walk's own office does not gain hundreds of customers.
 * `npx tsx test/utils/write-long-import-file.ts <tag> <rows> <out.xlsx>` from `apps/api`.
 */
const [tag, rows, out] = process.argv.slice(2);
if (!tag || !rows || !out) throw new Error('usage: <tag> <rows> <out.xlsx>');
writeFileSync(
  out,
  buildImportWorkbook(
    lists,
    Array.from({ length: Number(rows) }, (_, i) => ({
      sheet: 'INDIVIDUALS' as const,
      values: {
        givenName: `طويل${i}`,
        familyName: tag,
        contactEmail: i === 0 ? '' : 'خطأ',
      },
    })),
  ),
);
