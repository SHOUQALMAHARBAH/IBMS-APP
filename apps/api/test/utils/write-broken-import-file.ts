import { writeFileSync } from 'node:fs';
import { brokenImportRows } from './broken-import-file';
import { COMMITTED_LISTS as lists } from './broken-import-lists';
import { buildImportWorkbook } from '../../src/modules/customer/import/import-workbook.writer';

/**
 * The deliberately broken file under its own names, for a live act that may run on one database more
 * than once: `npx tsx test/utils/write-broken-import-file.ts <tag> <out.xlsx> [numbers]` from `apps/api`.
 */
const [tag, out, numbers] = process.argv.slice(2);
if (!tag || !out) throw new Error('usage: <tag> <out.xlsx>');
writeFileSync(
  out,
  buildImportWorkbook(
    lists,
    brokenImportRows({
      tag,
      numbers,
      insurer: lists.insurers[0].ar,
      line: lists.lines[0].ar,
    }),
  ),
);
