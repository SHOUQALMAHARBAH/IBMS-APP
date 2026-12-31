import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { WatchlistDatasetVersion } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { uploadedName } from '../../common/content-disposition.util';
import { WatchlistDatasetVersionRepository } from '../../repositories/watchlist-dataset-version.repository';
import { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import { normalizeWatchlistName } from '../compliance-risk/watchlist-sync.config';
import { canonicalNameTokens } from '../compliance-risk/watchlist-match.config';
import { ScreeningService } from './screening.service';
import { ScreeningListAgeService } from './screening-list-age.service';
import {
  NATIONAL_LIST_MAX_BYTES,
  NATIONAL_LIST_PREVIEW_ROWS,
  decodeNationalListFile,
  parseNationalList,
} from './national-list.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/**
 * MODULE 15 item 4 — THE JORDANIAN NATIONAL LIST, IMPORTED BY HAND.
 *
 * `WatchlistSource` held OFAC and the UN only. There is no official automatic feed for the
 * national list, so a person who holds `watchlist.national.import` uploads the file with the
 * date it was ISSUED, reads the preview, and publishes it — the same generation life cycle a
 * synchronised list goes through (read → validated → published → superseded, or rejected).
 *
 * ⛔ No scraping and no commercial provider.
 * ⛔ The generation is the importing office's alone: no other office is screened against it.
 */
@Injectable()
export class NationalListService {
  private readonly logger = new Logger(NationalListService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orgContext: OrgContextService,
    private readonly versions: WatchlistDatasetVersionRepository,
    private readonly entries: WatchlistEntryRepository,
    private readonly screening: ScreeningService,
    private readonly listAge: ScreeningListAgeService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const [rows, age] = await Promise.all([
      this.versions.listNationalForThisOffice(50),
      this.listAge.findings(),
    ]);
    const names = await this.userNames(
      rows.flatMap((r) =>
        [r.importedByUserId, r.publishedByUserId].filter(
          (id): id is string => id !== null,
        ),
      ),
    );
    return {
      items: rows.map((row) => this.view(row, names)),
      inForce: age.find((f) => f.source === 'JO_NATIONAL') ?? null,
    };
  }

  async import(
    file: Express.Multer.File | undefined,
    issuedOnIso: string,
    actor: AuthenticatedUser,
  ) {
    const office = this.office();
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal('NATIONAL_LIST_FILE_REQUIRED', 'Choose the file of the list.'),
      );
    }
    if (file.buffer.byteLength > NATIONAL_LIST_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'NATIONAL_LIST_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a list file may be.',
        ),
      );
    }
    const issuedOn = new Date(`${issuedOnIso}T00:00:00.000Z`);
    if (
      Number.isNaN(issuedOn.getTime()) ||
      issuedOn.getTime() > todayInJordan().getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'NATIONAL_LIST_ISSUE_DATE_IN_FUTURE',
          'The date the list was issued cannot be after today.',
        ),
      );
    }
    const text = decodeNationalListFile(file.buffer);
    if (text === null) {
      throw new UnprocessableEntityException(
        refusal(
          'NATIONAL_LIST_FILE_NOT_READABLE',
          'The file is not a text table. Save the list as CSV (UTF-8) and choose it again.',
        ),
      );
    }
    const parsed = parseNationalList(text);
    const records = parsed.records
      .map((record) => ({
        ...record,
        normalizedName: normalizeWatchlistName(record.fullName),
        canonicalTokens: canonicalNameTokens(record.fullName),
      }))
      .filter((record) => record.normalizedName !== '');
    if (records.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'NATIONAL_LIST_FILE_HAS_NO_NAMES',
          'No name could be read from the file. The first column, or a column headed «الاسم», must hold the names.',
        ),
      );
    }

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const fileName = uploadedName(file.originalname) || 'national-list.csv';
    const run = await this.entries.createImportRun(records.length);
    const version = await this.versions.createImported({
      syncRunId: run.id,
      issuedOn,
      importedByUserId: actor.id,
      importedByOrganizationId: office,
      importedFileName: fileName,
      importedFileSha256: sha256,
    });
    await this.entries.upsertMany('JO_NATIONAL', run.id, records, version.id);
    await this.versions.markValidated(version.id, records.length);
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'WatchlistDatasetVersion',
      entityId: version.id,
      afterValue: {
        source: 'JO_NATIONAL',
        issuedOn: issuedOnIso,
        fileName,
        sha256,
        recordCount: records.length,
      },
    });
    return {
      ...(await this.preview(version.id)),
      read: {
        skippedEmpty:
          parsed.skippedEmpty + (parsed.records.length - records.length),
        skippedDuplicate: parsed.skippedDuplicate,
        hadHeader: parsed.hadHeader,
        truncated: parsed.truncated,
      },
    };
  }

  async preview(id: string) {
    const version = await this.mine(id);
    const [sample, names] = await Promise.all([
      this.entries.previewOf(version.id, NATIONAL_LIST_PREVIEW_ROWS),
      this.userNames(
        [version.importedByUserId, version.publishedByUserId].filter(
          (x): x is string => x !== null,
        ),
      ),
    ]);
    return {
      import: this.view(version, names),
      sample: sample.map((entry) => ({
        reference: entry.sourceRecordId.startsWith('name-')
          ? null
          : entry.sourceRecordId,
        name: entry.fullName,
        note: entry.remarks,
      })),
    };
  }

  async publish(id: string, actor: AuthenticatedUser) {
    const version = await this.mine(id);
    if (version.status !== 'VALIDATED') {
      throw new ConflictException(
        refusal(
          'NATIONAL_LIST_IMPORT_NOT_AWAITING_PUBLICATION',
          'This import is not waiting to be published: it was already published, replaced or discarded.',
        ),
      );
    }
    const current = await this.versions.findPublished('JO_NATIONAL');
    const [mineIds, currentIds] = await Promise.all([
      this.entries.sourceRecordIdsOf(version.id),
      current ? this.entries.sourceRecordIdsOf(current.id) : new Set<string>(),
    ]);
    let addedCount = 0;
    for (const reference of mineIds) {
      if (!currentIds.has(reference)) addedCount += 1;
    }
    await this.versions.publish({
      id: version.id,
      publishedByUserId: actor.id,
      addedCount,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'WatchlistDatasetVersion',
      entityId: version.id,
      beforeValue: { status: 'VALIDATED' },
      afterValue: {
        status: 'PUBLISHED',
        addedCount,
        supersededVersion: current?.version ?? null,
      },
    });

    // Item 6 — a new list re-screens this office's active customers on its own. Started here
    // and not awaited: the publication is done; the batch says in the log how it went, and the
    // four-hourly batch would reach the same customers if this one were interrupted.
    void this.screening
      .runRecurringBatch(actor.id, 'NEW_LIST_PUBLISHED')
      .then((result) =>
        this.logger.log(
          `National list ${version.version} published: re-screened ${result.screened} customer(s), ${result.hits} with a match, ${result.failed} failed.`,
        ),
      )
      .catch((err: Error) =>
        this.logger.error(
          `National list ${version.version} published, but the re-screening batch failed: ${err.message}`,
        ),
      );
    return this.preview(version.id);
  }

  async reject(id: string, reason: string, actor: AuthenticatedUser) {
    const version = await this.mine(id);
    if (version.status !== 'VALIDATED' && version.status !== 'DOWNLOADED') {
      throw new ConflictException(
        refusal(
          'NATIONAL_LIST_IMPORT_NOT_AWAITING_PUBLICATION',
          'This import is not waiting to be published: it was already published, replaced or discarded.',
        ),
      );
    }
    await this.versions.markRejected(version.id, reason.trim());
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'WatchlistDatasetVersion',
      entityId: version.id,
      beforeValue: { status: version.status },
      afterValue: { status: 'REJECTED', reason: reason.trim() },
    });
    return this.preview(version.id);
  }

  private office(): string {
    const office = this.orgContext.currentOrNull();
    if (!office) throw new NotFoundException('Import not found');
    return office;
  }

  /** An import of ANOTHER office answers exactly as one that does not exist. */
  private async mine(id: string): Promise<WatchlistDatasetVersion> {
    const office = this.office();
    const version = await this.versions.findById(id);
    if (
      version === null ||
      version.source !== 'JO_NATIONAL' ||
      version.importedByOrganizationId !== office
    ) {
      throw new NotFoundException('Import not found');
    }
    return version;
  }

  private view(row: WatchlistDatasetVersion, names: Map<string, string>) {
    return {
      id: row.id,
      version: row.version,
      status: row.status,
      issuedOn: row.issuedOn?.toISOString().slice(0, 10) ?? null,
      fileName: row.importedFileName,
      fileSha256: row.importedFileSha256,
      recordCount: row.recordCount,
      addedCount: row.addedCount,
      importedBy: row.importedByUserId
        ? (names.get(row.importedByUserId) ?? null)
        : null,
      importedAt: row.downloadedAt.toISOString(),
      publishedBy: row.publishedByUserId
        ? (names.get(row.publishedByUserId) ?? null)
        : null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      supersededAt: row.supersededAt?.toISOString() ?? null,
      rejectedAt: row.rejectedAt?.toISOString() ?? null,
      rejectionReason: row.rejectionReason,
    };
  }

  private async userNames(
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `National list: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }
}
