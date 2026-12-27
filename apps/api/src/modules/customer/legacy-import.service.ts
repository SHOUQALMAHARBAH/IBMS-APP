import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { uploadedName } from '../../common/content-disposition.util';
import {
  LegacyImportBatchRepository,
  type CreateImportIssueInput,
} from '../../repositories/legacy-import-batch.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { encryptEntityFields } from '../security/encrypted-fields';
import { EncryptionService } from '../security/encryption.service';
import { ImportListsService } from './import/import-lists.service';
import { checkRow, rowNameOf } from './import/import-row.config';
import {
  ImportRowsService,
  issueOf,
  latestToday,
  refusedKind,
  type LandedOutcome,
  type LandingContext,
  type RowToLand,
} from './import/import-rows.service';
import {
  ImportFileRefused,
  readImportWorkbook,
  type ImportedRow,
} from './import/import-workbook.reader';
import { buildImportWorkbook } from './import/import-workbook.writer';

/**
 * MODULE 3, ITEMS 7–12 — the office's own file, brought into the book (owner decisions 208 and 213).
 *
 * The system publishes ONE Excel template and reads only that; the column-mapping screen this
 * replaces asked an office to describe its own file and could not offer a list, a date or an owner.
 *
 *   • a row lands as long as it names somebody, marked with what its file lacks (208-أ);
 *   • a row is refused only for an error or a duplicate, and is named in the report;
 *   • the policies sheet is read and counted, and creates nothing until module 7 (213/2);
 *   • ⛔ the file itself is never stored — a refused row's own cells are, encrypted, until the row is
 *     corrected or dropped.
 */
@Injectable()
export class LegacyImportService {
  private readonly logger = new Logger(LegacyImportService.name);

  constructor(
    private readonly lists: ImportListsService,
    private readonly rows: ImportRowsService,
    private readonly batches: LegacyImportBatchRepository,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
  ) {}

  async template(): Promise<Buffer> {
    const { lists } = await this.lists.load();
    return buildImportWorkbook(lists);
  }

  async import(
    file: { originalname: string; buffer: Buffer },
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const rows = this.read(file.buffer);
    const { lists, staff } = await this.lists.load();
    const batchId = randomUUID();
    const context: LandingContext = {
      batchId,
      organizationId: actor.organizationId,
      actorUserId: actor.id,
      importerUserId: actor.id,
      lists,
      staff,
      today: latestToday(),
      nationalNumbers: new Map(),
    };

    const issues: CreateImportIssueInput[] = [];
    const landed: LandedOutcome[] = [];
    let policiesRead = 0;
    let refused = 0;

    // The reader's order is the order of the sheets: every company is in before its owners are read.
    for (const row of rows) {
      const { sheet, line, cells } = row;
      const rowName = rowNameOf(sheet, cells);
      if (sheet === 'POLICIES') {
        policiesRead += 1;
        const { reasons } = checkRow({
          sheet,
          cells,
          lists,
          today: context.today,
          startsAsExample: row.startsAsExample,
        });
        if (reasons.length > 0) {
          issues.push(issueOf({ sheet, line, rowName }, 'BAD_DATA', reasons));
        }
        continue;
      }
      const outcome = await this.rows.land(
        { ...row, sheet } satisfies RowToLand,
        context,
      );
      if (outcome.landed) {
        landed.push(outcome);
        continue;
      }
      refused += 1;
      const issue = issueOf(
        { sheet, line, rowName },
        refusedKind(outcome.reasons),
        outcome.reasons,
      );
      const { rowDataEnc } = await encryptEntityFields(
        this.encryption,
        'LegacyImportIssue',
        { rowDataEnc: JSON.stringify(cells) },
        {
          userId: actor.id,
          entityType: 'LegacyImportIssue',
          entityId: issue.id,
        },
      );
      issues.push({
        ...issue,
        rowDataEnc,
        collidedWithCustomerId: outcome.collidedWithCustomerId,
      });
    }

    const owed = await this.rows.afterLanding(landed, actor.id);
    issues.push(...owed.issues);
    const count = (kind: CreateImportIssueInput['kind']) =>
      owed.issues.filter((issue) => issue.kind === kind).length;

    const batch = {
      id: batchId,
      actorUserId: actor.id,
      fileName: uploadedName(file.originalname),
      totalDataRows: landed.length + refused,
      imported: landed.length,
      refused,
      screened: owed.screened,
      needsReview: count('IMPORTED_NEEDS_REVIEW'),
      incomplete: count('INCOMPLETE_FILE'),
      needsEmployee: count('NEEDS_RESPONSIBLE_EMPLOYEE'),
      policiesRead,
    };
    await this.batches.create({ ...batch, issues });
    await this.closeReturnedRows(rows, batchId, actor.id);
    await this.record(actor.id, batch);
    return { id: batchId };
  }

  private read(buffer: Buffer): ImportedRow[] {
    try {
      return readImportWorkbook(buffer);
    } catch (err) {
      if (err instanceof ImportFileRefused) throw fileRefused(err);
      throw err;
    }
  }

  /** The file of refused rows came back: each of them is answered by THIS report now, whether it
   * landed or was refused again. */
  private async closeReturnedRows(
    rows: readonly ImportedRow[],
    batchId: string,
    userId: string,
  ): Promise<void> {
    const at = new Date();
    for (const { reference, sheet } of rows) {
      if (!reference || !UUID.test(reference)) continue;
      const earlier = await this.batches.findRow(reference);
      if (!earlier || earlier.sheet !== sheet || earlier.batchId === batchId) {
        continue;
      }
      await this.batches.decide(reference, {
        resolution: 'REUPLOADED',
        userId,
        at,
      });
    }
  }

  /** The batch as one audit row, beside the one each customer writes. Counts and never a name. */
  private async record(
    userId: string,
    batch: { id: string; actorUserId: string } & Record<string, unknown>,
  ): Promise<void> {
    const { id, ...facts } = batch;
    // Who did it is the audit row's own column.
    const counts: Record<string, unknown> = { ...facts };
    delete counts.actorUserId;
    try {
      await this.audit.record({
        userId,
        action: 'CREATE',
        entityType: 'LegacyCustomerImport',
        entityId: id,
        afterValue: counts as Record<string, string | number>,
      });
    } catch (err) {
      this.logger.error(
        `Import ${id}: the audit row failed after the import was committed: ${(err as Error).message}`,
      );
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One literal per code: the refusal gates read this file and cannot follow a variable. */
function fileRefused(err: ImportFileRefused): UnprocessableEntityException {
  const { params } = err;
  const detail = JSON.stringify(params);
  switch (err.code) {
    case 'IMPORT_FILE_TOO_LARGE':
      return new UnprocessableEntityException(
        refusal('IMPORT_FILE_TOO_LARGE', `The file is too large ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_NOT_EXCEL':
      return new UnprocessableEntityException(
        refusal('IMPORT_NOT_EXCEL', 'The file is not an .xlsx workbook.'),
      );
    case 'IMPORT_HAS_MACROS':
      return new UnprocessableEntityException(
        refusal('IMPORT_HAS_MACROS', 'The workbook carries macros.'),
      );
    case 'IMPORT_HAS_EXTERNAL_CONTENT':
      return new UnprocessableEntityException(
        refusal(
          'IMPORT_HAS_EXTERNAL_CONTENT',
          'The workbook links to something outside itself.',
        ),
      );
    case 'IMPORT_HAS_FORMULA':
      return new UnprocessableEntityException(
        refusal('IMPORT_HAS_FORMULA', `A cell holds a formula ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_SHEET_MISSING':
      return new UnprocessableEntityException(
        refusal('IMPORT_SHEET_MISSING', `A sheet is missing ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_SHEET_UNKNOWN':
      return new UnprocessableEntityException(
        refusal('IMPORT_SHEET_UNKNOWN', `A sheet is unknown ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_COLUMN_MISSING':
      return new UnprocessableEntityException(
        refusal('IMPORT_COLUMN_MISSING', `A column is missing ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_COLUMN_UNKNOWN':
      return new UnprocessableEntityException(
        refusal('IMPORT_COLUMN_UNKNOWN', `A column is unknown ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_FILE_TOO_MANY_ROWS':
      return new UnprocessableEntityException(
        refusal('IMPORT_FILE_TOO_MANY_ROWS', `Too many rows ${detail}`, {
          ...params,
        }),
      );
    case 'IMPORT_FILE_HAS_NO_DATA_ROWS':
      return new UnprocessableEntityException(
        refusal('IMPORT_FILE_HAS_NO_DATA_ROWS', 'No row to import.'),
      );
  }
}
