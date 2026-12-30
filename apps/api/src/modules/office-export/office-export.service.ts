import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import type { PlainCell } from '../../common/plain-workbook';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import {
  OfficeExportRepository,
  type ExportRow,
  type OfficeExportRow,
} from '../../repositories/office-export.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditTextVault } from '../audit/audit-text-vault.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { writeZip } from '../insurer/word-form/word-form-writer';
import { EncryptionService } from '../security/encryption.service';
import type { OfficeExportSettingsDto } from './dto/office-export.dto';
import { buildParts, type TableChunk } from './office-export-writer';
import {
  AREA_NAME_AR,
  columnsOf,
  COPIED_AREAS,
  EXPORT_DAYS_MAX,
  EXPORT_DAYS_MIN,
  EXPORT_REASON_MIN_LENGTH,
  exportState,
  FILES_CEILING_BYTES,
  LEFT_OUT,
  type CopiedArea,
  type CopiedColumn,
  type CopiedTable,
  type ExportContents,
  type OfficeExportState,
} from './office-export.config';

const PAGE = 500;
/** Read text gathered before a file is built from it; it compresses to well under the store's limit. */
const CHUNK_BYTES = 6 * 1024 * 1024;
const DAY_MS = 86_400_000;

type PartKind = 'CONTENTS' | 'DATA' | 'FILES' | 'FILE';

export interface OfficeExportView {
  id: string;
  state: OfficeExportState;
  format: string;
  reason: string;
  requestedByName: string | null;
  requestedAt: string;
  availableUntil: string;
  /** False once its days are over or an erasure emptied it: nothing is left to download. */
  available: boolean;
  emptiedByErasure: boolean;
  /**
   * OWNER DECISION 242/3 — the office's day on which the sealed file was deleted because its period
   * ended. The row stays: who asked, when and why. Null while the file stands.
   */
  fileDeletedOn: string | null;
  contents: ExportContents | null;
  parts: {
    id: string;
    position: number;
    kind: string;
    fileName: string;
    byteSize: number;
  }[];
}
export interface OfficeExportsView {
  settings: { format: 'EXCEL' | 'CSV'; availableDays: number };
  /** The areas every copy holds and the kinds it never does — the same for every office. */
  holds: CopiedArea[];
  leftOut: string[];
  exports: OfficeExportView[];
}

/**
 * MODULE 11 ITEM 13 — THE OFFICE TAKES A COPY OF ITS OWN DATA.
 *
 * Asked for with a reason, made after the answer is sent, kept sealed in the same store as every
 * other file, and handed over part by part to whoever may take one, after a second proof, for as many
 * days as the office set. An erasure empties every copy the office holds, so an erased customer does
 * not live on in one.
 */
@Injectable()
export class OfficeExportService {
  private readonly logger = new Logger(OfficeExportService.name);

  constructor(
    private readonly repo: OfficeExportRepository,
    private readonly documents: DocumentRepository,
    private readonly users: UserRepository,
    private readonly encryption: EncryptionService,
    private readonly history: AuditTextVault,
    private readonly audit: AuditService,
  ) {}

  async list(now: Date = new Date()): Promise<OfficeExportsView> {
    const rows = await this.repo.list();
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.requestedByUserId),
    );
    return {
      settings: await this.repo.setting(),
      holds: Object.keys(COPIED_AREAS) as CopiedArea[],
      leftOut: LEFT_OUT.map((g) => g.kind),
      exports: rows.map((r) => this.view(r, names, now)),
    };
  }

  async saveSettings(
    dto: OfficeExportSettingsDto,
    actor: AuthenticatedUser,
  ): Promise<OfficeExportsView> {
    if (
      dto.availableDays < EXPORT_DAYS_MIN ||
      dto.availableDays > EXPORT_DAYS_MAX
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_DAYS_OUT_OF_RANGE',
          `A copy stays available between ${EXPORT_DAYS_MIN} and ${EXPORT_DAYS_MAX} days.`,
          { least: String(EXPORT_DAYS_MIN), most: String(EXPORT_DAYS_MAX) },
        ),
      );
    }
    const before = await this.repo.setting();
    const after = {
      dataExportFormat: dto.format,
      dataExportAvailableDays: dto.availableDays,
    };
    await this.repo.saveSetting(after, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'OfficeRegulatorySetting',
      entityId: actor.organizationId,
      beforeValue: {
        dataExportFormat: before.format,
        dataExportAvailableDays: before.availableDays,
      },
      afterValue: after,
    });
    return this.list();
  }

  async request(
    reason: string | undefined,
    actor: AuthenticatedUser,
    now: Date = new Date(),
  ): Promise<{ id: string }> {
    const why = reason?.trim() ?? '';
    if (why.length < EXPORT_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_NEEDS_A_REASON',
          `A copy of the whole office is taken for a written reason, ${EXPORT_REASON_MIN_LENGTH} characters at least.`,
        ),
      );
    }
    const setting = await this.repo.setting();
    const id = await this.repo.start({
      organizationId: actor.organizationId,
      format: setting.format,
      reason: why,
      // The last day it is handed over, by the office's own calendar.
      availableUntil: new Date(
        todayInJordan(now).getTime() + setting.availableDays * DAY_MS,
      ),
      requestedByUserId: actor.id,
    });
    if (id === null) {
      throw new ConflictException(
        refusal(
          'OFFICE_EXPORT_ALREADY_RUNNING',
          'A copy of this office is being made. Wait until it ends.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'OfficeDataExport',
      entityId: id,
      afterValue: { format: setting.format, reason: why },
      isSensitiveDataAccess: true,
    });
    // ⚠️ NOT AWAITED: a whole office takes minutes. The list says how far it is, and the request's
    // own office stays with the work.
    void this.make(id, setting.format, actor);
    return { id };
  }

  /** One part, opened. Every refusal comes before the record of the opening, and that before the bytes. */
  async part(
    exportId: string,
    partId: string,
    actor: AuthenticatedUser,
    now: Date = new Date(),
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
    const row = await this.repo.find(exportId);
    const part = row?.parts.find((p) => p.id === partId);
    if (!row || (!part && exportState(row, now) === 'FINISHED')) {
      throw new NotFoundException(`Office copy ${exportId} not found.`);
    }
    if (!part || exportState(row, now) !== 'FINISHED') {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_NOT_READY',
          `Office copy ${exportId} did not reach its end, so no part of it is handed over.`,
        ),
      );
    }
    // OWNER DECISION 242/3 — asked BEFORE «emptied by an erasure»: the nightly deletion empties the
    // same files, and a copy whose period ended would otherwise be said to have gone with a customer.
    if (row.fileDeletedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_FILE_DELETED_AT_END_OF_PERIOD',
          `The file of office copy ${exportId} was deleted when its period ended. Take a new one.`,
          { on: jordanDay(row.fileDeletedAt) },
        ),
      );
    }
    if (emptied(row)) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_EMPTIED_BY_ERASURE',
          `Office copy ${exportId} was emptied when a customer's identity was erased. Take a new one.`,
        ),
      );
    }
    if (isOver(row, now)) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_EXPORT_NO_LONGER_AVAILABLE',
          `Office copy ${exportId} was available until ${row.availableUntil.toISOString().slice(0, 10)}.`,
          { until: row.availableUntil.toISOString().slice(0, 10) },
        ),
      );
    }
    const stored = await this.documents.findStoredContent(part.documentId);
    if (!stored?.encryptionKeyId) {
      throw new Error(`Part ${partId} of ${exportId} has no sealed content.`);
    }
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'OfficeDataExport',
      entityId: exportId,
      afterValue: { position: part.position, byteSize: stored.byteSize },
      isSensitiveDataAccess: true,
    });
    return {
      bytes: await this.encryption.decryptBytes(
        'pii',
        { keyId: stored.encryptionKeyId, bytes: stored.bytes },
        this.keyUse(exportId, actor, 'bytes'),
      ),
      contentType: stored.contentType,
      fileName: part.document.fileName,
    };
  }

  // ── making it ───────────────────────────────────────────────────────────────────────────────

  /** It never throws: nobody is waiting for it, so the row is told. */
  private async make(
    id: string,
    format: 'EXCEL' | 'CSV',
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      const erasedAtStart = await this.repo.erasedIdentities();
      const store = this.partStore(id, actor, erasedAtStart);
      const tables = await this.writeTables(id, format, actor, store);
      const files = await this.writeFiles(id, actor, store);
      const contents: ExportContents = {
        areas: Object.entries(COPIED_AREAS).map(([area, names]) => ({
          area: area as CopiedArea,
          records: names.reduce((sum, t) => sum + (tables.get(t) ?? 0), 0),
        })),
        files: { listed: tables.get('Document') ?? 0, handedOver: files },
      };
      await store(
        'CONTENTS',
        buildParts(contentsSheets(tables, files), format).map((f) => ({
          ...f,
          name: `نسخة-بيانات-المكتب-المحتويات.${f.extension}`,
        })),
      );
      await this.repo.finish(id, contents, erasedAtStart);
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'OfficeDataExport',
        entityId: id,
        afterValue: { finishedAt: new Date(), count: tables.size },
      });
    } catch (err) {
      this.logger.error(
        `Office copy ${id} stopped before its end (${(err as Error).name}: ${(err as Error).message})`,
      );
      // Nothing left to tell it with; the list calls it stopped once it is old.
      await this.repo.fail(id).catch(() => undefined);
    }
  }

  private partStore(
    exportId: string,
    actor: AuthenticatedUser,
    erasedAtStart: number,
  ) {
    let position = 0;
    return async (
      kind: PartKind,
      files: readonly { bytes: Buffer; contentType: string; name: string }[],
    ): Promise<void> => {
      for (const file of files) {
        position += 1;
        const sealed = await this.encryption.encryptBytes(
          'pii',
          file.bytes,
          this.keyUse(exportId, actor, 'bytes'),
        );
        await this.repo.addPart(
          {
            exportId,
            position,
            title: kind,
            fileName: file.name,
            contentType: file.contentType,
            bytes: sealed.bytes,
            encryptionKeyId: sealed.keyId,
            uploadedByUserId: actor.id,
          },
          erasedAtStart,
        );
      }
    };
  }

  private async writeTables(
    id: string,
    format: 'EXCEL' | 'CSV',
    actor: AuthenticatedUser,
    store: ReturnType<OfficeExportService['partStore']>,
  ): Promise<Map<CopiedTable, number>> {
    const counts = new Map<CopiedTable, number>();
    let waiting: TableChunk[] = [];
    let size = 0;
    let file = 0;
    const flush = async () => {
      const built = buildParts(waiting, format);
      waiting = [];
      size = 0;
      await store(
        'DATA',
        built.map((f) => ({
          ...f,
          name: `نسخة-بيانات-المكتب-${(file += 1)}.${f.extension}`,
        })),
      );
    };
    for (const table of Object.values(COPIED_AREAS).flat()) {
      const columns = columnsOf(table);
      const header = columns.map((c) => c.name);
      let read = 0;
      let last: string | null = null;
      for (;;) {
        const rows = await this.repo.page(
          table,
          actor.organizationId,
          last,
          PAGE,
        );
        if (rows.length > 0) {
          const open = await this.opened(id, table, columns, rows, actor);
          const cells = open.map((row) =>
            columns.map((c) => cellOf(row[c.name], c)),
          );
          waiting.push({ table, header, rows: cells });
          for (const row of cells)
            for (const cell of row)
              size += typeof cell === 'string' ? cell.length + 8 : 16;
          if (size > CHUNK_BYTES) await flush();
        }
        read += rows.length;
        last = (rows.at(-1)?.id as string | undefined) ?? null;
        if (rows.length < PAGE || last === null) break;
      }
      counts.set(table, read);
    }
    if (waiting.length > 0) await flush();
    return counts;
  }

  /** The rows with their sealed columns open. One key-use row for each page of a table. */
  private async opened(
    exportId: string,
    table: CopiedTable,
    columns: readonly CopiedColumn[],
    rows: ExportRow[],
    actor: AuthenticatedUser,
  ): Promise<ExportRow[]> {
    const sealed = columns.filter((c) => c.sealed).map((c) => c.name);
    if (sealed.length === 0) return rows;
    if (table === 'RecordHistoryText') return this.openedHistory(rows);
    const open = await this.encryption.decryptMany(
      'pii',
      rows.flatMap((row) =>
        sealed.map((name) => readable(row[name] as string | null)),
      ),
      this.keyUse(exportId, actor, table),
    );
    return rows.map((row, r) => ({
      ...row,
      ...Object.fromEntries(
        sealed.map((name, s) => [name, open[r * sealed.length + s] ?? null]),
      ),
    }));
  }

  /** What was typed beside the audit trail is sealed by the history's own vault, and opened by it. */
  private async openedHistory(rows: ExportRow[]): Promise<ExportRow[]> {
    const texts = await this.history.textsOf([
      ...new Set(rows.map((r) => r.auditLogEntryId as string)),
    ]);
    return rows.map((row) => ({
      ...row,
      textEnc:
        row.textEnc === null
          ? null
          : (texts
              .get(row.auditLogEntryId as string)
              ?.[row.side as 'BEFORE' | 'AFTER'].find(
                (t) => t.field === row.field,
              )?.text ?? null),
    }));
  }

  /** The files themselves, packed until a pack is full. None at all when they are too many. */
  private async writeFiles(
    id: string,
    actor: AuthenticatedUser,
    store: ReturnType<OfficeExportService['partStore']>,
  ): Promise<number> {
    const total = await this.repo.filesTotal();
    if (total.files === 0 || total.bytes > FILES_CEILING_BYTES) return 0;
    let pack = new Map<string, Buffer>();
    let packed = 0;
    let packs = 0;
    let handed = 0;
    let after: string | null = null;
    const flush = async () => {
      if (pack.size === 0) return;
      packs += 1;
      await store('FILES', [
        {
          bytes: writeZip(pack),
          contentType: 'application/zip',
          name: `ملفات-المكتب-${packs}.zip`,
        },
      ]);
      pack = new Map();
      packed = 0;
    };
    for (;;) {
      const page = await this.repo.filesPage(after, 20);
      for (const file of page) {
        const content = file.content;
        if (!content) continue;
        const stored = Buffer.from(content.bytes);
        const bytes = content.encryptionKeyId
          ? await this.encryption.decryptBytes(
              'pii',
              { keyId: content.encryptionKeyId, bytes: stored },
              this.keyUse(id, actor, 'bytes'),
            )
          : stored;
        const name = `${file.id}-${file.fileName.replace(/[/\\:*?"<>|]/g, '_')}`;
        // Room for the pack's own index, and for bytes that deflate makes a little longer.
        const room = bytes.byteLength + 400 + name.length * 8;
        if (room > STORED_FILE_MAX_BYTES - 1024) {
          await store('FILE', [
            { bytes, contentType: content.contentType, name },
          ]);
        } else {
          if (packed + room > STORED_FILE_MAX_BYTES - 1024) await flush();
          pack.set(name, bytes);
          packed += room;
        }
        handed += 1;
      }
      if (page.length < 20) break;
      after = page[page.length - 1].id;
    }
    await flush();
    return handed;
  }

  private keyUse(exportId: string, actor: AuthenticatedUser, field: string) {
    return {
      userId: actor.id,
      entityType: 'OfficeDataExport',
      entityId: exportId,
      field,
    };
  }

  private view(
    row: OfficeExportRow,
    names: ReadonlyMap<string, string>,
    now: Date,
  ): OfficeExportView {
    const state = exportState(row, now);
    // OWNER DECISION 242/3 — read before «emptied»: the end of its period empties the same files.
    const fileDeleted = row.fileDeletedAt !== null;
    const emptiedByErasure =
      state === 'FINISHED' && !fileDeleted && emptied(row);
    return {
      id: row.id,
      state,
      format: row.format,
      reason: row.reason,
      requestedByName: names.get(row.requestedByUserId) ?? null,
      requestedAt: row.requestedAt.toISOString(),
      availableUntil: row.availableUntil.toISOString().slice(0, 10),
      available:
        state === 'FINISHED' &&
        !fileDeleted &&
        !emptiedByErasure &&
        !isOver(row, now),
      emptiedByErasure,
      fileDeletedOn:
        row.fileDeletedAt === null ? null : jordanDay(row.fileDeletedAt),
      contents:
        state === 'FINISHED'
          ? (row.contents as unknown as ExportContents)
          : null,
      parts:
        state === 'FINISHED'
          ? row.parts.map((p) => ({
              id: p.id,
              position: p.position,
              kind: p.title,
              fileName: p.document.fileName,
              byteSize: p.document.content?.byteSize ?? 0,
            }))
          : [],
    };
  }
}

/** Its last day is still one of its days. */
const isOver = (row: OfficeExportRow, now: Date): boolean =>
  todayInJordan(now).getTime() > row.availableUntil.getTime();

/** The office's own calendar day of a moment, as `2027-02-10`. */
const jordanDay = (at: Date): string =>
  todayInJordan(at).toISOString().slice(0, 10);

/** An erasure empties the parts of every copy the office holds at once. */
const emptied = (row: OfficeExportRow): boolean =>
  row.parts.some((p) => p.document.content?.erasedAt != null);

/** The mark an erasure leaves in a sealed column. There is nothing under it to open. */
const ERASED_SEAL = '0:0:0:0';
const readable = (value: string | null): string | null =>
  value === ERASED_SEAL ? null : value;

function cellOf(value: unknown, column: CopiedColumn): PlainCell {
  if (value === null || value === undefined) return '';
  if (column.isList || column.type === 'Json') return JSON.stringify(value);
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return { number: value.toFixed() };
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** The first thing to read: what is in the copy, and what is never in any copy. */
function contentsSheets(
  tables: ReadonlyMap<CopiedTable, number>,
  files: number,
): TableChunk[] {
  const areaRows = (
    Object.entries(COPIED_AREAS) as [CopiedArea, readonly CopiedTable[]][]
  ).flatMap(([area, names]) =>
    names.map((table): PlainCell[] => [
      AREA_NAME_AR[area],
      table,
      String(tables.get(table) ?? 0),
    ]),
  );
  return [
    {
      table: 'المحتويات',
      header: ['القسم', 'اسم الجدول في الملفات', 'عدد السجلات'],
      rows: [
        ...areaRows,
        ['الملفات المسلَّمة في هذه النسخة', '', String(files)],
      ],
    },
    {
      table: 'ما لا تحتويه أي نسخة',
      header: ['ما هو ولماذا'],
      rows: LEFT_OUT.map((g) => [g.why]),
    },
  ];
}
