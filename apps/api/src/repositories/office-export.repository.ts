import { Injectable } from '@nestjs/common';
import type { OfficeExportFormat, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { storeUploadedFile } from './document.repository';
import {
  columnsOf,
  COPIED_TABLES,
  EXPORT_STALLED_AFTER_MS,
  FILES_NEVER_LISTED,
  FILES_ONLY_LISTED,
  FILES_ONLY_LISTED_AT_THE_TOP_GRADE,
  NEVER_NAMED,
  type CopiedTable,
  type ExportContents,
} from '../modules/office-export/office-export.config';

export type ExportRow = Record<string, unknown>;

/**
 * Opening the audit trail writes a row of its own that keeps what was searched for. Such a search can
 * name what the copy never names, by its kind or by an id nothing else in the copy has, so the search
 * is left out of that row for every office.
 */
function withoutItsSearch(row: ExportRow): ExportRow {
  if (row.entityType !== 'AuditLogEntry') return row;
  const kept = {
    ...((row.afterValue as Record<string, unknown> | null) ?? {}),
  };
  delete kept.filters;
  return { ...row, afterValue: kept };
}

/** Somebody's identity was erased while the copy was being made: it may hold him, so it stops. */
export class ErasedMeanwhile extends Error {}

const EXPORT_SELECT = {
  id: true,
  format: true,
  reason: true,
  contents: true,
  availableUntil: true,
  requestedByUserId: true,
  requestedAt: true,
  finishedAt: true,
  failedAt: true,
  fileDeletedAt: true,
  parts: {
    select: {
      id: true,
      position: true,
      title: true,
      documentId: true,
      document: {
        select: {
          fileName: true,
          content: { select: { byteSize: true, erasedAt: true } },
        },
      },
    },
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.OfficeDataExportSelect;
export type OfficeExportRow = Prisma.OfficeDataExportGetPayload<{
  select: typeof EXPORT_SELECT;
}>;

/** The one method of a Prisma table this reads by name. */
interface ReadsPages {
  findMany(args: object): Promise<ExportRow[]>;
}

/** Module 11 item 13 — the copies an office takes of its own data. All through the scoped client. */
@Injectable()
export class OfficeExportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async setting(): Promise<{
    format: OfficeExportFormat;
    availableDays: number;
  }> {
    const row = await this.prisma.client.officeRegulatorySetting.findFirst({
      select: { dataExportFormat: true, dataExportAvailableDays: true },
    });
    // An office that never saved a setting gets the column's own defaults.
    return {
      format: row?.dataExportFormat ?? 'EXCEL',
      availableDays: row?.dataExportAvailableDays ?? 30,
    };
  }

  async saveSetting(
    data: {
      dataExportFormat: OfficeExportFormat;
      dataExportAvailableDays: number;
    },
    actorUserId: string,
  ): Promise<void> {
    const existing = await this.prisma.client.officeRegulatorySetting.findFirst(
      { select: { id: true } },
    );
    if (existing) {
      await this.prisma.client.officeRegulatorySetting.update({
        where: { id: existing.id },
        data: { ...data, updatedByUserId: actorUserId },
      });
      return;
    }
    await this.prisma.client.officeRegulatorySetting.create({
      data: { ...data, updatedByUserId: actorUserId },
    });
  }

  /** Null when a copy is being made already. The lock is what makes «already» true for two at once. */
  start(input: {
    organizationId: string;
    format: OfficeExportFormat;
    reason: string;
    availableUntil: Date;
    requestedByUserId: string;
  }): Promise<string | null> {
    const { organizationId, ...data } = input;
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${organizationId}), hashtext('office-data-export'))`;
      const running = await tx.officeDataExport.findFirst({
        where: {
          finishedAt: null,
          failedAt: null,
          requestedAt: { gt: new Date(Date.now() - EXPORT_STALLED_AFTER_MS) },
        },
        select: { id: true },
      });
      if (running) return null;
      const row = await tx.officeDataExport.create({
        data: { ...data, contents: {} },
        select: { id: true },
      });
      return row.id;
    });
  }

  /**
   * How many identities this office has erased — customers, and the leads who never became one
   * (OWNER DECISION 242/1): a copy holds both. The same number at the end means nobody since.
   */
  async erasedIdentities(): Promise<number> {
    const [customers, leads] = await Promise.all([
      this.prisma.client.customer.count({
        where: { identityErasedAt: { not: null } },
      }),
      this.prisma.client.lead.count({
        where: { identityErasedAt: { not: null } },
      }),
    ]);
    return customers + leads;
  }

  /**
   * The erasure locks the customer's row, or the lead's, and then empties every copy it can see.
   * Holding every customer's row and every lead's here means it either ran before, and the count
   * says so, or waits for this part to be committed and empties it too. ⛔ Without the lock a part
   * written in between would keep him. Customers first, then leads: the erasure of a customer writes
   * over his lead after it has locked him, so the two never wait for each other.
   */
  private async nobodyErasedSince(
    tx: TenantTransactionClient,
    erasedAtStart: number,
  ): Promise<void> {
    const customers = await tx.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (
        SELECT "identityErasedAt" FROM "Customer" ORDER BY "id" FOR SHARE
      ) c WHERE c."identityErasedAt" IS NOT NULL`;
    const leads = await tx.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (
        SELECT "identityErasedAt" FROM "Lead" ORDER BY "id" FOR SHARE
      ) l WHERE l."identityErasedAt" IS NOT NULL`;
    const erasedNow = Number(customers[0]?.n ?? 0) + Number(leads[0]?.n ?? 0);
    if (erasedNow !== erasedAtStart) throw new ErasedMeanwhile();
  }

  async addPart(
    part: {
      exportId: string;
      position: number;
      title: string;
      fileName: string;
      contentType: string;
      bytes: Buffer;
      encryptionKeyId: string;
      uploadedByUserId: string;
    },
    erasedAtStart: number,
  ): Promise<void> {
    const { exportId, position, title, ...file } = part;
    await this.prisma.client.$transaction(
      async (tx) => {
        await this.nobodyErasedSince(tx, erasedAtStart);
        const document = await storeUploadedFile(tx, {
          category: 'OFFICE_DATA_EXPORT',
          classification: 'HIGHLY_CONFIDENTIAL',
          ...file,
        });
        await tx.officeDataExportPart.create({
          data: { exportId, position, title, documentId: document.id },
        });
      },
      { timeout: 60_000 },
    );
  }

  async finish(
    id: string,
    contents: ExportContents,
    erasedAtStart: number,
  ): Promise<void> {
    await this.prisma.client.$transaction(
      async (tx) => {
        await this.nobodyErasedSince(tx, erasedAtStart);
        await tx.officeDataExport.update({
          where: { id },
          data: {
            contents: contents as unknown as Prisma.InputJsonObject,
            finishedAt: new Date(),
          },
        });
      },
      { timeout: 60_000 },
    );
  }

  async fail(id: string): Promise<void> {
    await this.prisma.client.officeDataExport.updateMany({
      where: { id, finishedAt: null },
      data: { failedAt: new Date() },
    });
  }

  list(): Promise<OfficeExportRow[]> {
    return this.prisma.client.officeDataExport.findMany({
      select: EXPORT_SELECT,
      orderBy: { requestedAt: 'desc' },
      take: 50,
    });
  }

  find(id: string): Promise<OfficeExportRow | null> {
    return this.prisma.client.officeDataExport.findUnique({
      where: { id },
      select: EXPORT_SELECT,
    });
  }

  /**
   * One page of a table, after the last id read, so a row written meanwhile moves no other. The one
   * table without an id is a handful of counters and is read whole. ⛔ Only a table the copy is made of can be read
   * here, and only the columns it copies: the names come from `office-export.config.ts`.
   */
  async page(
    table: CopiedTable,
    organizationId: string,
    after: string | null,
    take: number,
  ): Promise<ExportRow[]> {
    if (!COPIED_TABLES.includes(table)) {
      throw new Error(`${table} is not in an office copy.`);
    }
    const delegate = (
      this.prisma.client as unknown as Record<string, ReadsPages>
    )[table[0].toLowerCase() + table.slice(1)];
    const columns = columnsOf(table).map((c) => c.name);
    const rows = await delegate.findMany({
      where: {
        // The scoped client says this already; the one table that is the office itself has no
        // `organizationId` for it to say it with, so both are written.
        ...(table === 'Organization'
          ? { id: organizationId }
          : {
              organizationId,
              ...(after === null ? {} : { id: { gt: after } }),
            }),
        ...(table === 'Document'
          ? { category: { notIn: [...FILES_NEVER_LISTED] } }
          : {}),
        ...(columns.includes('entityType')
          ? { entityType: { notIn: [...NEVER_NAMED] } }
          : {}),
      },
      select: Object.fromEntries(columns.map((c) => [c, true])),
      orderBy: columns.includes('id')
        ? { id: 'asc' }
        : [{ kind: 'asc' }, { year: 'asc' }],
      take,
    });
    return table === 'AuditLogEntry' ? rows.map(withoutItsSearch) : rows;
  }

  /**
   * The stored files a copy hands over. An uploaded co-brokerage paper that no agreement took is
   * deleted on its own short clock, so it is not multiplied here.
   */
  private readonly files = {
    category: { notIn: [...FILES_NEVER_LISTED, ...FILES_ONLY_LISTED] },
    content: { is: { erasedAt: null } },
    NOT: {
      OR: [
        {
          category: 'CO_BROKERAGE_PAPER' as const,
          coBrokerageCustomerConsents: { none: {} },
          coBrokerageInsurerConsents: { none: {} },
          coBrokerageAgreementPapers: { none: {} },
        },
        {
          category: { in: [...FILES_ONLY_LISTED_AT_THE_TOP_GRADE] },
          classification: 'HIGHLY_CONFIDENTIAL' as const,
        },
      ],
    },
  } satisfies Prisma.DocumentWhereInput;

  async filesTotal(): Promise<{ files: number; bytes: number }> {
    const sum = await this.prisma.client.documentContent.aggregate({
      where: { document: this.files },
      _sum: { byteSize: true },
      _count: true,
    });
    return { files: sum._count, bytes: sum._sum.byteSize ?? 0 };
  }

  filesPage(after: string | null, take: number) {
    return this.prisma.client.document.findMany({
      where: {
        ...this.files,
        ...(after === null ? {} : { id: { gt: after } }),
      },
      select: {
        id: true,
        fileName: true,
        content: {
          select: { bytes: true, contentType: true, encryptionKeyId: true },
        },
      },
      orderBy: { id: 'asc' },
      take,
    });
  }
}
