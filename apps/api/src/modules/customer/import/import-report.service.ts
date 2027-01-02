import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  fileKindOf,
  type CustomerFileKind,
  type ImportSheet,
  type Prisma,
} from '@ibms/db';
import { refusal } from '../../../common/domain-refusal-codes';
import { pageWindow, type Paginated } from '../../../common/pagination';
import { CustomerRepository } from '../../../repositories/customer.repository';
import { DuplicateNameWarningRepository } from '../../../repositories/duplicate-name-warning.repository';
import {
  importGroupWhere,
  LegacyImportBatchRepository,
  OPEN_REFUSED_ROW,
  type ImportRowGroup,
} from '../../../repositories/legacy-import-batch.repository';
import { UserRepository } from '../../../repositories/user.repository';
import { isCustomerVisibleTo } from '../../../common/rbac-visibility.util';
import { REFUSED_ROW_WORKFLOW } from '../../record-life/record-deletion.service';
import { SlaTimerService } from '../../sla/sla-timer.service';
import { AuditService } from '../../audit/audit.service';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { PermissionsService } from '../../rbac/services/permissions.service';
import {
  decryptEntityFields,
  encryptEntityFields,
} from '../../security/encrypted-fields';
import { EncryptionService } from '../../security/encryption.service';
import {
  incompleteFileWhere,
  missingFileFields,
  type MissingFileField,
} from '../customer-completeness.config';
import { ImportListsService, matchEmployee } from './import-lists.service';
import {
  IMPORT_REASON,
  reasonText,
  rowNameOf,
  type ImportReason,
} from './import-row.config';
import {
  detailOf,
  employeeIssues,
  ImportRowsService,
  latestToday,
  refusedKind,
  type LandingContext,
} from './import-rows.service';
import {
  sheetDefinition,
  type ImportColumnKind,
  type ImportLists,
} from './import-template.config';
import { ImportPoliciesService } from './import-policies.service';
import { stateOf } from './import-state';
import { buildImportWorkbook, type RowForFile } from './import-workbook.writer';

export const CORRECT_ROW_PERMISSION = 'customer-import.correct';
/** Either one: the row becomes a customer, which is what these two already allow. */
const CUSTOMER_WRITE_PERMISSIONS = ['customer.create', 'customer.update'];

type Batch = NonNullable<
  Awaited<ReturnType<LegacyImportBatchRepository['findBatch']>>
>;
type Row = Awaited<ReturnType<LegacyImportBatchRepository['findRows']>>[number];

export interface ImportBatchView {
  id: string;
  fileName: string;
  startedAt: Date;
  importedBy: string | null;
  /** Rows of the three customer sheets: every one of them landed or was refused. */
  totalDataRows: number;
  imported: number;
  refused: number;
  /** Refused rows of every sheet still waiting for somebody. */
  waiting: number;
  policiesRead: number;
  state: 'RUNNING' | 'FINISHED' | 'STOPPED';
}

export interface ImportBatchReport extends ImportBatchView {
  /** Customers whose names were checked against the sanctions lists so far. */
  screened: number;
  /** The refused customers alone: corrected here, returned in a later file, left out, and still waiting. */
  corrected: number;
  returned: number;
  dropped: number;
  customersWaiting: number;
  /** Counted from the customers as they are now, not as they landed. */
  incomplete: number;
  needsEmployee: number;
  review: number;
  policiesWithErrors: number;
  /** Refused rows whose cells the sweep already deleted, and the day before which it deletes none. */
  deleted: number;
  deletesFrom: Date;
}

export interface ImportRowView {
  id: string;
  sheet: { ar: string; en: string } | null;
  lineNumber: number;
  rowName: string | null;
  reasons: { ar: string; en: string }[];
  /** What the customer's file lacks today; the words are the web's. */
  missing: MissingFileField[];
  /** What the customer is, so the missing things carry the names his kind gives them. */
  missingKind: CustomerFileKind | null;
  /** `mayOpen` is the customer file's own rule: a link this reader would be refused is not drawn. */
  customer: { id: string; legalName: string; mayOpen: boolean } | null;
  /** Whom a row waiting for an employee is with now. */
  withEmployee: string | null;
  /** The thing the group is about has been dealt with. */
  settled: boolean;
  resolution: 'CORRECTED' | 'REUPLOADED' | 'DROPPED' | null;
  correctable: boolean;
  /** Nobody corrected it in time: its name and its cells are gone, its line and its reason stay. */
  deletedAt: Date | null;
}

export interface ImportRowForm {
  id: string;
  batchId: string;
  sheet: { ar: string; en: string };
  lineNumber: number;
  columns: {
    field: string;
    ar: string;
    en: string;
    help: string;
    kind: ImportColumnKind;
    star: boolean;
    options: { ar: string; en: string }[] | null;
    value: string;
    problems: { ar: string; en: string }[];
  }[];
  /** What is wrong with the row as a whole. */
  problems: { ar: string; en: string }[];
  /** The only fault is a person who shares the name: a second person may be confirmed. */
  mayBeAnotherPerson: boolean;
}

/** The report of one import, for as long as somebody has something to do about it. */
@Injectable()
export class ImportReportService {
  constructor(
    private readonly batches: LegacyImportBatchRepository,
    private readonly customers: CustomerRepository,
    private readonly users: UserRepository,
    private readonly permissions: PermissionsService,
    private readonly lists: ImportListsService,
    private readonly rows: ImportRowsService,
    private readonly policies: ImportPoliciesService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly nameWarnings: DuplicateNameWarningRepository,
    private readonly durations: SlaTimerService,
  ) {}

  async listBatches(query: {
    page?: number;
    pageSize?: number;
  }): Promise<Paginated<ImportBatchView>> {
    const { take, skip, page, pageSize } = pageWindow(
      query.page,
      query.pageSize,
    );
    const [batches, total] = await Promise.all([
      this.batches.listBatches({ take, skip }),
      this.batches.countBatches(),
    ]);
    const [names, waiting] = await Promise.all([
      this.namesOf(batches.map((b) => b.actorUserId)),
      this.batches.openRefusedByBatch(batches.map((b) => b.id)),
    ]);
    return {
      items: batches.map((b) => view(b, names, waiting.get(b.id) ?? 0)),
      total,
      page,
      pageSize,
    };
  }

  async getBatch(id: string): Promise<ImportBatchReport> {
    const batch = await this.batchOf(id);
    const refused = { batchId: id, ...importGroupWhere('REFUSED') };
    const resolved = (resolution: Row['resolution']) =>
      this.batches.countRows({ ...refused, resolution });
    const [
      names,
      waiting,
      customersWaiting,
      corrected,
      returned,
      dropped,
      incomplete,
      needsEmployee,
      review,
      policiesWithErrors,
      deleted,
      deletesFrom,
    ] = await Promise.all([
      this.namesOf([batch.actorUserId]),
      // Every sheet's: a policy that was refused is corrected like a customer.
      this.batches.countRows({ batchId: id, ...OPEN_REFUSED_ROW }),
      this.batches.countRows({ ...refused, ...OPEN_REFUSED_ROW }),
      resolved('CORRECTED'),
      resolved('REUPLOADED'),
      resolved('DROPPED'),
      this.batches.countRows({
        batchId: id,
        ...importGroupWhere('INCOMPLETE'),
        customer: incompleteFileWhere(),
      }),
      this.batches.countRows({
        batchId: id,
        ...importGroupWhere('NEEDS_EMPLOYEE'),
        customer: { ownerUserId: batch.actorUserId },
      }),
      this.batches.countRows({ batchId: id, ...importGroupWhere('REVIEW') }),
      this.batches.countRows({ batchId: id, ...importGroupWhere('POLICIES') }),
      this.batches.countRows({ ...refused, cellsDeletedAt: { not: null } }),
      this.durations.computeDueAt(REFUSED_ROW_WORKFLOW, batch.startedAt),
    ]);
    return {
      ...view(batch, names, waiting),
      screened: batch.screened,
      corrected,
      returned,
      dropped,
      customersWaiting,
      incomplete,
      needsEmployee,
      review,
      policiesWithErrors,
      deleted,
      deletesFrom,
    };
  }

  async listRows(
    batchId: string,
    query: { group: ImportRowGroup; page?: number; pageSize?: number },
    actor: AuthenticatedUser,
  ): Promise<Paginated<ImportRowView>> {
    const batch = await this.batchOf(batchId);
    const window = pageWindow(query.page, query.pageSize);
    const where = { batchId, ...importGroupWhere(query.group) };
    const [rows, total] = await Promise.all([
      this.batches.findRows(where, { take: window.take, skip: window.skip }),
      this.batches.countRows(where),
    ]);
    const missing = new Map<
      string,
      { fields: MissingFileField[]; kind: CustomerFileKind }
    >();
    if (query.group === 'INCOMPLETE') {
      const ids = rows.flatMap((r) => (r.customerId ? [r.customerId] : []));
      for (const c of await this.customers.findForCompleteness(ids)) {
        missing.set(c.id, {
          fields: missingFileFields(c, c.ubos, c.documents),
          kind: fileKindOf(c),
        });
      }
    }
    const owners =
      query.group === 'NEEDS_EMPLOYEE'
        ? await this.namesOf(
            rows.flatMap((r) => (r.customer ? [r.customer.ownerUserId] : [])),
          )
        : new Map<string, string>();
    return {
      items: rows.map((row) => {
        const lacking = missing.get(row.customerId ?? '');
        const lacks = lacking?.fields ?? [];
        return {
          id: row.id,
          sheet: row.sheet ? titleOf(row.sheet) : null,
          lineNumber: row.lineNumber,
          rowName: row.rowName,
          reasons: wordsOf(row),
          missing: lacks,
          missingKind: lacking?.kind ?? null,
          customer: row.customer
            ? {
                id: row.customer.id,
                legalName: row.customer.legalName,
                mayOpen: isCustomerVisibleTo(row.customer, actor),
              }
            : null,
          withEmployee: owners.get(row.customer?.ownerUserId ?? '') ?? null,
          settled:
            query.group === 'INCOMPLETE'
              ? row.customer !== null && lacks.length === 0
              : query.group === 'NEEDS_EMPLOYEE'
                ? row.customer !== null &&
                  row.customer.ownerUserId !== batch.actorUserId
                : row.resolution !== null,
          resolution: row.resolution,
          correctable: isOpen(row),
          deletedAt: row.cellsDeletedAt,
        };
      }),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** The refused rows alone, in the same template, each with its reason. */
  async refusedFile(
    batchId: string,
    actor: AuthenticatedUser,
  ): Promise<{ fileName: string; bytes: Buffer }> {
    const batch = await this.batchOf(batchId);
    const { lists } = await this.lists.load();
    const refused: RowForFile[] = [];
    const size = 500;
    const where = { batchId, ...OPEN_REFUSED_ROW };
    for (let skip = 0; ; skip += size) {
      const page = await this.batches.findRows(where, { take: size, skip });
      for (const row of page) {
        if (!row.sheet) continue;
        refused.push({
          sheet: row.sheet,
          values: await this.cellsOf(row, actor.id),
          refused: {
            reason: wordsOf(row)
              .map((words) => words.ar)
              .join(' '),
            reference: row.id,
          },
        });
      }
      if (page.length < size) break;
    }
    if (refused.length === 0) {
      throw new ConflictException(
        refusal(
          'IMPORT_NO_REFUSED_ROWS_LEFT',
          `Batch ${batchId}: no refused row is waiting.`,
        ),
      );
    }
    // Before the bytes leave: the file carries the identity numbers of people who are not yet
    // customers, and nothing after this point can be taken back.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'LegacyCustomerImport',
      entityId: batchId,
      isSensitiveDataAccess: true,
      afterValue: { refusedRowsExported: refused.length },
    });
    const at = batch.startedAt.toISOString().slice(0, 10);
    return {
      fileName: `الصفوف المرفوضة ${at}.xlsx`,
      bytes: buildImportWorkbook(lists, refused),
    };
  }

  async openRow(id: string, actor: AuthenticatedUser): Promise<ImportRowForm> {
    await this.assertMayCorrect(actor);
    const row = await this.waitingRow(id);
    const cells = await this.cellsOf(row, actor.id);
    const { lists } = await this.lists.load();
    return this.form(row, cells, reasonsOf(row), lists);
  }

  /**
   * The row as somebody corrected it. It lands, or it stays refused with what is still wrong — and
   * what was typed is kept either way.
   */
  async correct(
    id: string,
    input: { values: Record<string, unknown>; differentPerson?: boolean },
    actor: AuthenticatedUser,
  ): Promise<
    { landed: true; customerId: string } | { landed: false; row: ImportRowForm }
  > {
    await this.assertMayCorrect(actor);
    const row = await this.waitingRow(id);
    const cells: Record<string, string> = {};
    for (const { field } of sheetDefinition(row.sheet).columns) {
      const typed = input.values[field];
      cells[field] = typeof typed === 'string' ? typed.trim() : '';
    }
    const { lists, staff } = await this.lists.load();
    // Nobody named: the customer is the corrector's, who can then finish the file. A name nobody here
    // answers to goes to the importer and is listed, as it would have been the first time (213/5).
    const importer =
      matchEmployee(cells.responsibleEmployee ?? '', staff).reason &&
      staff.some((p) => p.id === row.batch.actorUserId)
        ? row.batch.actorUserId
        : actor.id;

    // CLAIMED BEFORE IT IS WRITTEN: of two people correcting one row, exactly one gets here, so the
    // person does not become two customers.
    const claimed = await this.batches.decide(id, {
      resolution: 'CORRECTED',
      userId: actor.id,
      at: new Date(),
    });
    if (!claimed) throw alreadyDecided(id);

    const context: LandingContext = {
      batchId: row.batchId,
      organizationId: actor.organizationId,
      actorUserId: actor.id,
      importerUserId: importer,
      lists,
      staff,
      today: latestToday(),
      nationalNumbers: new Map(),
    };
    const { sheet } = row;
    const outcome =
      sheet === 'POLICIES'
        ? await this.policies.land({ line: row.lineNumber, cells }, context)
        : await this.rows.land(
            {
              sheet,
              line: row.lineNumber,
              cells,
              differentPerson: input.differentPerson,
            },
            context,
          );

    if (!outcome.landed) {
      const { rowDataEnc } = await encryptEntityFields(
        this.encryption,
        'LegacyImportIssue',
        { rowDataEnc: JSON.stringify(cells) },
        { userId: actor.id, entityType: 'LegacyImportIssue', entityId: id },
      );
      await this.batches.reopen(id, {
        rowDataEnc,
        rowName: rowNameOf(row.sheet, cells) || null,
        reasons: outcome.reasons as unknown as Prisma.InputJsonValue,
        detail: detailOf(outcome.reasons),
        kind: refusedKind(outcome.reasons),
        collidedWithCustomerId: outcome.collidedWithCustomerId ?? null,
      });
      return {
        landed: false,
        row: this.form(row, cells, outcome.reasons, lists),
      };
    }

    if (outcome.rowName === undefined) {
      await this.batches.linkLanded(
        id,
        outcome.customerId,
        rowNameOf(sheet, cells),
      );
      await this.recordDecision(actor.id, row, 'CORRECTED');
      return { landed: true, customerId: outcome.customerId };
    }
    await this.batches.linkLanded(id, outcome.customerId, outcome.rowName);
    const owed = await this.rows.afterLanding([outcome], actor.id);
    await this.batches.addRows(row.batchId, [
      ...employeeIssues(outcome),
      ...owed.issues,
    ]);
    if (input.differentPerson && row.sheet === 'INDIVIDUALS') {
      await this.nameWarnings.record({
        actorUserId: actor.id,
        canonicalKey: await this.customers.canonicalPersonKey(outcome.rowName),
        matchCount: 1,
        samePerson: false,
        createdCustomerId: outcome.customerId,
      });
    }
    await this.recordDecision(actor.id, row, 'CORRECTED');
    return { landed: true, customerId: outcome.customerId };
  }

  /** Not to be imported at all. Its name and its cells go; the count stays. */
  async drop(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.assertMayCorrect(actor);
    const row = await this.waitingRow(id);
    const dropped = await this.batches.decide(id, {
      resolution: 'DROPPED',
      userId: actor.id,
      at: new Date(),
      forgetName: true,
    });
    if (!dropped) throw alreadyDecided(id);
    await this.recordDecision(actor.id, row, 'DROPPED');
  }

  private form(
    row: {
      id: string;
      batchId: string;
      sheet: ImportSheet;
      lineNumber: number;
    },
    cells: Readonly<Record<string, string>>,
    reasons: readonly ImportReason[],
    lists: ImportLists,
  ): ImportRowForm {
    const { sheet } = row;
    const { ar, en, columns } = sheetDefinition(sheet);
    const words = (list: readonly ImportReason[]) =>
      list.map((reason) => reasonText(sheet, reason));
    return {
      id: row.id,
      batchId: row.batchId,
      sheet: { ar, en },
      lineNumber: row.lineNumber,
      columns: columns.map((column) => ({
        field: column.field,
        ar: column.ar,
        en: column.en,
        help: column.help,
        kind: column.kind,
        star: column.star === true || column.need === 'ROW',
        options: column.list
          ? lists[column.list].map((o) => ({ ar: o.ar, en: o.en ?? o.ar }))
          : null,
        value: cells[column.field] ?? '',
        problems: words(reasons.filter((r) => r.field === column.field)),
      })),
      problems: words(reasons.filter((r) => !r.field)),
      mayBeAnotherPerson:
        sheet === 'INDIVIDUALS' &&
        reasons.length > 0 &&
        reasons.every((r) => r.code === 'NAME_ALREADY_RECORDED'),
    };
  }

  private async batchOf(id: string): Promise<Batch> {
    const batch = await this.batches.findBatch(id);
    if (!batch) {
      throw new NotFoundException(`No import batch ${id} in this office.`);
    }
    return batch;
  }

  private async waitingRow(id: string) {
    const row = await this.batches.findRow(id);
    if (!row)
      throw new NotFoundException(`No import row ${id} in this office.`);
    if (!isOpen(row) || !row.sheet) {
      throw alreadyDecided(id);
    }
    return { ...row, sheet: row.sheet };
  }

  private async cellsOf(
    row: { id: string; rowDataEnc: string | null },
    userId: string,
  ): Promise<Record<string, string>> {
    const { rowDataEnc } = await decryptEntityFields(
      this.encryption,
      'LegacyImportIssue',
      { rowDataEnc: row.rowDataEnc },
      { userId, entityType: 'LegacyImportIssue', entityId: row.id },
    );
    return JSON.parse(rowDataEnc ?? '{}') as Record<string, string>;
  }

  /** The route admits the correction code; this asks the second half (module 3 item 11). */
  private async assertMayCorrect(actor: AuthenticatedUser): Promise<void> {
    const codes = await this.permissions.getCodesForRoles(actor.roleIds);
    if (
      codes.has(CORRECT_ROW_PERMISSION) &&
      CUSTOMER_WRITE_PERMISSIONS.some((code) => codes.has(code))
    ) {
      return;
    }
    throw new ForbiddenException(
      refusal(
        'IMPORT_CORRECTION_NEEDS_CUSTOMER_PERMISSION',
        `Correcting a refused row needs ${CORRECT_ROW_PERMISSION} and one of ${CUSTOMER_WRITE_PERMISSIONS.join(', ')}.`,
      ),
    );
  }

  private async namesOf(ids: readonly string[]): Promise<Map<string, string>> {
    const people = await this.users.findSummariesByIds([...new Set(ids)]);
    return new Map(people.map((p) => [p.id, p.fullName]));
  }

  private async recordDecision(
    userId: string,
    row: { id: string; batchId: string; lineNumber: number },
    decision: 'CORRECTED' | 'DROPPED',
  ): Promise<void> {
    await this.audit.record({
      userId,
      action: 'UPDATE',
      entityType: 'LegacyImportIssue',
      entityId: row.id,
      afterValue: { decision, batchId: row.batchId, line: row.lineNumber },
    });
  }
}

function view(
  batch: Batch,
  names: ReadonlyMap<string, string>,
  waiting: number,
): ImportBatchView {
  return {
    id: batch.id,
    fileName: batch.fileName,
    startedAt: batch.startedAt,
    importedBy: names.get(batch.actorUserId) ?? null,
    totalDataRows: batch.totalDataRows,
    imported: batch.imported,
    refused: batch.refused,
    waiting,
    policiesRead: batch.policiesRead,
    state: stateOf(batch),
  };
}

function titleOf(sheet: ImportSheet): { ar: string; en: string } {
  const { ar, en } = sheetDefinition(sheet);
  return { ar, en };
}

function isOpen(row: {
  resolvedAt: Date | null;
  rowDataEnc: string | null;
}): boolean {
  return row.resolvedAt === null && row.rowDataEnc !== null;
}

/** A row from before the template carries a sentence and no codes; it has no reasons here. */
function reasonsOf(row: { reasons: Prisma.JsonValue }): ImportReason[] {
  if (!Array.isArray(row.reasons)) return [];
  return (row.reasons as unknown as ImportReason[]).filter(
    (reason) => reason.code in IMPORT_REASON,
  );
}

function wordsOf(row: {
  sheet: ImportSheet | null;
  reasons: Prisma.JsonValue;
}): { ar: string; en: string }[] {
  const { sheet } = row;
  return sheet ? reasonsOf(row).map((r) => reasonText(sheet, r)) : [];
}

function alreadyDecided(id: string): ConflictException {
  return new ConflictException(
    refusal(
      'IMPORT_ROW_ALREADY_DECIDED',
      `Import row ${id} was corrected or dropped already.`,
    ),
  );
}
