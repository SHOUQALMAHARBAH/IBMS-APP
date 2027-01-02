import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  ImportFileRefused,
  readPlainWorkbook,
} from '../customer/import/import-workbook.reader';

/** What an office wrote in one of the ledger's templates, or the sentence that says why it cannot be read. */
export function officeSheet<Row>(
  file: Express.Multer.File | undefined,
  rowsOf: (sheets: ReturnType<typeof readPlainWorkbook>) => Row[] | null,
): Row[] {
  if (!file) {
    throw new UnprocessableEntityException(
      refusal('LEDGER_CHART_FILE_MISSING', 'Choose the Excel file.'),
    );
  }
  let rows: Row[] | null;
  try {
    rows = rowsOf(readPlainWorkbook(file.buffer));
  } catch (err) {
    if (!(err instanceof ImportFileRefused)) throw err;
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_CHART_FILE_NOT_READABLE',
        `The file could not be read as an .xlsx workbook: ${err.code}.`,
      ),
    );
  }
  if (rows === null) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_CHART_HEADINGS_NOT_FOUND',
        'None of its sheets has the headings of the template.',
      ),
    );
  }
  return rows;
}
