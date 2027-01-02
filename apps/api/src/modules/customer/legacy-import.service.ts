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
  NOTHING_READ_YET,
  type CreateImportIssueInput,
  type ImportCounts,
} from '../../repositories/legacy-import-batch.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { encryptEntityFields } from '../security/encrypted-fields';
import { EncryptionService } from '../security/encryption.service';
import { ImportListsService } from './import/import-lists.service';
import { ImportPoliciesService } from './import/import-policies.service';
import { rowNameOf } from './import/import-row.config';
import {
  employeeIssues,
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
 *   • a policy in force waits for a second person, who sees the whole sheet before it is created (213/2);
 *   • ⛔ the file itself is never stored — a refused row's own cells are, encrypted, until the row is
 *     corrected or dropped.
 */
@Injectable()
export class LegacyImportService {
  private readonly logger = new Logger(LegacyImportService.name);

  constructor(
    private readonly lists: ImportListsService,
    private readonly rows: ImportRowsService,
    private readonly policies: ImportPoliciesService,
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
    // What is wrong with the FILE is answered here, while the person still has the panel open.
    const rows = this.read(file.buffer);
    const { lists, staff } = await this.lists.load();
    const id = randomUUID();
    const policiesRead = rows.filter((r) => r.sheet === 'POLICIES').length;
    const started = {
      id,
      actorUserId: actor.id,
      fileName: uploadedName(file.originalname),
      totalDataRows: rows.length - policiesRead,
      policiesRead,
    };
    await this.batches.start(started);
    // ⚠️ NOT AWAITED: five thousand rows take minutes, and a browser stops waiting before that. The
    // report the id opens says how far it is. The request's own office and roles stay with the work.
    void this.readRows(rows, started, {
      batchId: id,
      organizationId: actor.organizationId,
      actorUserId: actor.id,
      importerUserId: actor.id,
      lists,
      staff,
      today: latestToday(),
      nationalNumbers: new Map(),
    });
    return { id };
  }

  /** Every row of an accepted file. It never throws: nobody is waiting for it, so the report is told. */
  private async readRows(
    rows: readonly ImportedRow[],
    started: { id: string; actorUserId: string } & Record<string, unknown>,
    context: LandingContext,
  ): Promise<void> {
    const counts: ImportCounts = { ...NOTHING_READ_YET };
    let unsaved: CreateImportIssueInput[] = [];
    const save = async (ended?: 'FINISHED') => {
      await this.batches.progress(started.id, counts, unsaved, ended);
      unsaved = [];
    };
    try {
      const landed: LandedOutcome[] = [];
      let read = 0;
      // The reader's order is the order of the sheets: every company is in before its owners are read.
      for (const row of rows) {
        unsaved.push(...(await this.readRow(row, context, counts, landed)));
        read += 1;
        if (read % SAVE_EVERY === 0) await save();
      }
      await save();

      const owed = await this.rows.afterLanding(
        landed,
        context.actorUserId,
        async (looked, screened) => {
          if (looked % SAVE_EVERY !== 0) return;
          counts.screened = screened;
          await save();
        },
      );
      const count = (kind: CreateImportIssueInput['kind']) =>
        owed.issues.filter((issue) => issue.kind === kind).length;
      counts.screened = owed.screened;
      counts.needsReview = count('IMPORTED_NEEDS_REVIEW');
      counts.incomplete = count('INCOMPLETE_FILE');
      unsaved.push(...owed.issues);
      await this.closeReturnedRows(rows, started.id, context.actorUserId);
      await save('FINISHED');
    } catch (err) {
      this.logger.error(
        `Import ${started.id} stopped before its end (${(err as Error).message})`,
        (err as Error).stack,
      );
      await this.batches
        .progress(started.id, counts, unsaved, 'STOPPED')
        // Nothing left to tell it with; the report calls it stopped once its progress is old.
        .catch(() => undefined);
    }
    await this.record(context.actorUserId, { ...started, ...counts });
  }

  /** One row: in the book, or in the report with its cells sealed. */
  private async readRow(
    row: ImportedRow,
    context: LandingContext,
    counts: ImportCounts,
    landed: LandedOutcome[],
  ): Promise<CreateImportIssueInput[]> {
    const { sheet, line, cells } = row;
    const rowName = rowNameOf(sheet, cells);
    const outcome =
      sheet === 'POLICIES'
        ? await this.policies.land(row, context)
        : await this.rows.land({ ...row, sheet } satisfies RowToLand, context);
    if (outcome.landed) {
      if (outcome.rowName === undefined) return [];
      landed.push(outcome);
      counts.imported += 1;
      const owed = employeeIssues(outcome);
      counts.needsEmployee += owed.length;
      return owed;
    }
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
        userId: context.actorUserId,
        entityType: 'LegacyImportIssue',
        entityId: issue.id,
      },
    );
    // The two counts of the report are of the customers' sheets; a policy is counted beside them.
    if (sheet !== 'POLICIES') counts.refused += 1;
    return [
      {
        ...issue,
        rowDataEnc,
        collidedWithCustomerId: outcome.collidedWithCustomerId,
      },
    ];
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

/** How many rows are read, or customers screened, between two writes of the report. */
const SAVE_EVERY = 25;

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
