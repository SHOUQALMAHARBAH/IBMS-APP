import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { refusal } from '../../common/domain-refusal-codes';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { pageWindow, type Paginated } from '../../common/pagination';
import {
  OfficeRecordsRepository,
  type KeptContractRow,
  type NineRecordRow,
} from '../../repositories/office-records.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { floorForCategory } from '../pdpl/retention-floors.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type {
  DecideBackupDeletionDto,
  ListNineRecordQueryDto,
  RequestBackupDeletionDto,
} from './dto/office-records.dto';
import { AML_RECORD_KINDS, NINE_RECORDS } from './nine-records.config';
import { UnsavedPaperRepository } from '../../repositories/unsaved-paper.repository';
import {
  NOTICE_LEAD_WORKFLOW,
  RecordDeletionService,
  UNSAVED_PAPER_WORKFLOW,
} from './record-deletion.service';

const isoDay = (at: Date | null): string | null =>
  at === null ? null : at.toISOString().slice(0, 10);

/**
 * MODULE 11 items 1 and 8 — what the office must keep and where it is, what it keeps beyond its own
 * period and why, the documents nothing names, and the requests to delete a backup.
 */
@Injectable()
export class OfficeRecordsService {
  constructor(
    private readonly records: OfficeRecordsRepository,
    private readonly users: UserRepository,
    private readonly dutySegregation: DutySegregationService,
    private readonly audit: AuditService,
    private readonly unsavedPapers: UnsavedPaperRepository,
    private readonly deletions: RecordDeletionService,
  ) {}

  async nine() {
    const [counts, periods] = await Promise.all([
      this.records.countParts(),
      this.records.periods(NINE_RECORDS.flatMap((r) => r.retentionCategories)),
    ]);
    const countOf = new Map(counts.map((c) => [c.part, c]));
    const periodOf = new Map(periods.map((p) => [p.recordCategory, p]));
    return NINE_RECORDS.map((record) => ({
      clause: record.clause,
      gaps: record.gaps,
      parts: record.parts.map(
        (part) =>
          countOf.get(part) ?? {
            part,
            total: 0,
            life: 0,
            general: 0,
            unsorted: 0,
          },
      ),
      periods: record.retentionCategories.map((category) => {
        const row = periodOf.get(category);
        return {
          category,
          months: row?.retentionPeriodMonths ?? null,
          // An unconfirmed period counts nothing, and the screen says that rather than the number.
          confirmed:
            row !== undefined && row.confirmedByLegalCounselAt !== null,
        };
      }),
    }));
  }

  async amlRecords(user: AuthenticatedUser) {
    const rows = await this.records.periods(
      AML_RECORD_KINDS.map((k) => k.category),
    );
    const kinds = AML_RECORD_KINDS.map(({ kind, category }) => {
      const row = rows.find((r) => r.recordCategory === category);
      const leastMonths = floorForCategory(category)?.floorMonths ?? 0;
      const own =
        row !== undefined && row.confirmedByLegalCounselAt !== null
          ? row.retentionPeriodMonths
          : null;
      // The office may keep longer; nothing it writes makes the years shorter.
      return {
        kind,
        category,
        leastMonths,
        months: Math.max(leastMonths, own ?? 0),
        confirmed: own !== null,
      };
    });
    const monthsOf = (kind: (typeof kinds)[number]['kind']) =>
      kinds.find((k) => k.kind === kind)?.months ?? 0;
    const counts = await this.records.countAmlKinds(user.organizationId, {
      dueDiligence: monthsOf('DUE_DILIGENCE'),
      operations: monthsOf('OPERATIONS'),
      training: monthsOf('TRAINING'),
    });
    return kinds.map((k) => {
      if (k.kind === 'UNIT_REPORTS') return { ...k, counts: null };
      const found = counts.find((c) => c.kind === k.kind);
      return {
        ...k,
        counts: {
          noClock: found?.noClock ?? 0,
          keeping: found?.keeping ?? 0,
          past: found?.past ?? 0,
        },
      };
    });
  }

  async listPart(
    query: ListNineRecordQueryDto,
  ): Promise<
    Paginated<Omit<NineRecordRow, 'recordedOn'> & { recordedOn: string | null }>
  > {
    const window = pageWindow(query.page, query.pageSize);
    const { items, total } = await this.records.listPart({
      part: query.part,
      type: query.type ?? null,
      take: window.take,
      skip: window.skip,
    });
    return {
      items: items.map((row) => ({
        ...row,
        recordedOn: isoDay(row.recordedOn),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async keptLonger() {
    const rows = await this.records.keptLonger();
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.byUserId),
    );
    return rows.map(({ byUserId, ...row }: KeptContractRow) => ({
      ...row,
      policyEndedOn: isoDay(row.policyEndedOn),
      keptUntil: isoDay(row.keptUntil),
      byName: byUserId === null ? null : (names.get(byUserId) ?? null),
    }));
  }

  async documentsWithoutAnOwner(user: AuthenticatedUser) {
    const rows = await this.records.documentsWithoutAnOwner(
      user.organizationId,
    );
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.uploadedByUserId),
    );
    /*
     * OWNER DECISION 241/5 — a paper uploaded for a form and never saved with it is the one kind on
     * this list that something deletes, so each says how many days it has. Never before its notice is
     * old enough: a late notice moves the day, as it does for a loose co-brokerage paper. One a kept
     * draft names has no day, and says that instead.
     */
    const standing = await this.unsavedPapers.standingOf(rows.map((r) => r.id));
    // Asked only when a paper needs them: the list of an office that has none does not depend on them.
    const [days, lead] =
      standing.length === 0
        ? [null, null]
        : await Promise.all([
            this.deletions.daysByStart(UNSAVED_PAPER_WORKFLOW),
            this.deletions.daysByStart(NOTICE_LEAD_WORKFLOW),
          ]);
    const unsaved = new Map(standing.map((s) => [s.paperId, s]));
    const now = Date.now();
    const DAY_MS = 86_400_000;
    return rows.map(({ uploadedByUserId, ...row }) => {
      const paper =
        row.category === 'UNFILED_PAPER' ? unsaved.get(row.id) : undefined;
      const deletedOn =
        paper === undefined ||
        paper.keptByDraftId !== null ||
        days === null ||
        lead === null
          ? null
          : Math.max(
              paper.uploadedAt.getTime() + days.for(paper.uploadedAt) * DAY_MS,
              (paper.notice?.writtenAt.getTime() ?? now) +
                lead.for(paper.notice?.writtenAt ?? new Date(now)) * DAY_MS,
            );
      return {
        ...row,
        uploadedByName: names.get(uploadedByUserId) ?? null,
        unsavedPaper:
          paper === undefined
            ? null
            : {
                keptByDraft: paper.keptByDraftId !== null,
                daysLeft:
                  deletedOn === null
                    ? null
                    : Math.max(0, Math.ceil((deletedOn - now) / DAY_MS)),
              },
      };
    });
  }

  async backupRequests() {
    const rows = await this.records.listBackupRequests();
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => [r.requestedByUserId, r.decidedByUserId]),
    );
    return rows.map((row) => ({
      id: row.id,
      backupReference: row.backupReference,
      backupTakenOn: isoDay(row.backupTakenOn),
      reason: row.reason,
      requestedByUserId: row.requestedByUserId,
      requestedByName: names.get(row.requestedByUserId) ?? null,
      requestedAt: row.requestedAt,
      decision: row.decision,
      decisionReason: row.decisionReason,
      decidedByName:
        row.decidedByUserId === null
          ? null
          : (names.get(row.decidedByUserId) ?? null),
      decidedAt: row.decidedAt,
      combinedDutyAct: combinedDutyActView(row.combinedDutyAct),
    }));
  }

  async requestBackupDeletion(
    dto: RequestBackupDeletionDto,
    user: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const takenOn = dayFromIso(dto.backupTakenOn);
    if (takenOn > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'BACKUP_DATE_IN_THE_FUTURE',
          'A backup taken on a day that has not come cannot be asked about.',
        ),
      );
    }
    const row = await this.records.createBackupRequest({
      backupReference: dto.backupReference,
      backupTakenOn: takenOn,
      reason: dto.reason,
      requestedByUserId: user.id,
    });
    await this.audit.record({
      userId: user.id,
      action: 'CREATE',
      entityType: 'BackupDeletionRequest',
      entityId: row.id,
      afterValue: { backupTakenOn: isoDay(takenOn), reason: dto.reason },
    });
    return { id: row.id };
  }

  /** An approval is permission and nothing more: the copy is deleted where the system is hosted. */
  async decideBackupDeletion(
    id: string,
    dto: DecideBackupDeletionDto,
    user: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const row = await this.records.findBackupRequest(id);
    if (!row) throw new NotFoundException('Backup deletion request not found.');
    if (row.decision !== null) throw alreadyDecided();
    const reason = dto.reason ?? '';
    if (
      dto.decision === 'REFUSED' &&
      reason.length < DECLARATION_REASON_MIN_LENGTH
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'BACKUP_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to change.',
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'BackupDeletionRequest_maker_checker_distinct',
      makerId: row.requestedByUserId,
      checkerId: user.id,
      entityId: id,
      context: 'BackupDeletionRequest.decide',
      refusing: dto.decision === 'REFUSED',
      actorUserId: user.id,
      reason: dto.combinedDutyReason,
    });
    const written = await this.records.decideBackupRequest(id, {
      decision: dto.decision,
      decisionReason: reason === '' ? null : reason,
      decidedByUserId: user.id,
      combinedDutyActId,
    });
    if (!written) throw alreadyDecided();
    await this.audit.record({
      userId: user.id,
      action: 'UPDATE',
      entityType: 'BackupDeletionRequest',
      entityId: id,
      afterValue: { decision: dto.decision, decisionReason: reason },
    });
    return { id };
  }
}

const alreadyDecided = () =>
  new ConflictException(
    refusal(
      'BACKUP_REQUEST_ALREADY_DECIDED',
      'This request was answered already.',
    ),
  );
