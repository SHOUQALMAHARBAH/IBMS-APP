import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  RecordDeletionRepository,
  type LoosePaper,
} from '../../repositories/record-deletion.repository';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  UnsavedPaperRepository,
  type WaitingUnsavedPaper,
} from '../../repositories/unsaved-paper.repository';
import { ErasureService } from './erasure.service';

export const LOOSE_PAPER_WORKFLOW = 'unattached_paper';
export const NOTICE_LEAD_WORKFLOW = 'deletion_notice_lead';
export const REPLACED_REPORT_WORKFLOW = 'replaced_medical_report';
export const REFUSED_ROW_WORKFLOW = 'refused_import_row';
export const UNSAVED_PAPER_WORKFLOW = 'unsaved_paper';

const DAY_MS = 86_400_000;

export interface SweepResult {
  noticesWritten: number;
  papersDeleted: number;
  reportsDeleted: number;
  rowsEmptied: number;
  /** OWNER DECISION 242/3 — copies of the office whose sealed file was deleted at the end of its period. */
  copiesDeleted: number;
  unsavedPapersDeleted: number;
}

/** Deleted after seven days, told about two days before. */
export const COMPANY_UNSAVED_PAPER_DAYS = { after: 7, told: 2 };

/**
 * MODULE 11 — the nightly half of owner decisions 233/2, 234/9 and 234/17, and of 241/5.
 *
 * The order is the rule: a notice first, and the deletion only when that notice is old enough. A
 * scheduler that stood still for a month writes the notices on the first night and deletes two nights
 * later; it never makes up for the delay by skipping them.
 */
@Injectable()
export class RecordDeletionService {
  private readonly logger = new Logger(RecordDeletionService.name);

  constructor(
    private readonly rows: RecordDeletionRepository,
    private readonly durations: SlaTimerService,
    private readonly erasure: ErasureService,
    private readonly audit: AuditService,
    private readonly unsavedPapers: UnsavedPaperRepository,
  ) {}

  async sweep(systemUserId: string, now = new Date()): Promise<SweepResult> {
    const result: SweepResult = {
      noticesWritten: 0,
      papersDeleted: 0,
      reportsDeleted: 0,
      rowsEmptied: 0,
      copiesDeleted: 0,
      unsavedPapersDeleted: 0,
    };
    const [paperDays, leadDays, reportDays, rowDays, unsavedDays] =
      await Promise.all([
        this.days(LOOSE_PAPER_WORKFLOW, now),
        this.days(NOTICE_LEAD_WORKFLOW, now),
        this.days(REPLACED_REPORT_WORKFLOW, now),
        this.days(REFUSED_ROW_WORKFLOW, now),
        this.days(UNSAVED_PAPER_WORKFLOW, now),
      ]);
    const before = (days: number) => new Date(now.getTime() - days * DAY_MS);

    // 1. Unattached co-brokerage papers.
    const loose = await this.rows.loosePapers(null);
    const active = await this.rows.activeUserIds(
      loose.map((p) => p.uploadedByUserId),
    );
    await this.each(loose, async (paper) => {
      if (
        paper.noticeWrittenAt === null &&
        paper.uploadedAt <= before(paperDays - leadDays)
      ) {
        await this.rows.writeNotice(
          'CO_BROKERAGE_PAPER',
          paper.id,
          active.has(paper.uploadedByUserId) ? paper.uploadedByUserId : null,
        );
        result.noticesWritten += 1;
        return;
      }
      if (
        paper.noticeWrittenAt !== null &&
        paper.uploadedAt <= before(paperDays) &&
        (await this.deletePaper(paper, systemUserId))
      ) {
        result.papersDeleted += 1;
      }
    });

    // 2. Medical reports another report replaced. No bell: the screen said so on the day.
    const reports = await this.rows.replacedReports(before(reportDays));
    await this.each(reports, async (report) => {
      const answer = await this.erasure.run('MEDICAL_REPORT', report.id);
      if (!answer.erased) return;
      result.reportsDeleted += 1;
      await this.audit.record({
        userId: systemUserId,
        action: 'DELETE',
        entityType: 'CustomerMedicalReport',
        entityId: report.documentId,
        customerId: report.customerId,
        afterValue: { customerId: report.customerId, replaced: true },
      });
    });

    // 3. Refused import rows nobody corrected.
    const refused = await this.rows.refusedRows(before(rowDays - leadDays));
    await this.each(refused, async (row) => {
      if (row.deletionNotice === null) {
        const importer = row.batch.actorUserId;
        const stillHere = await this.rows.activeUserIds([importer]);
        await this.rows.writeNotice(
          'IMPORT_ROW',
          row.id,
          stillHere.has(importer) ? importer : null,
        );
        result.noticesWritten += 1;
        return;
      }
      if (
        row.batch.startedAt <= before(rowDays) &&
        (await this.rows.emptyRefusedRow(row.id, before(leadDays)))
      ) {
        result.rowsEmptied += 1;
        await this.audit.record({
          userId: systemUserId,
          action: 'DELETE',
          entityType: 'LegacyImportIssue',
          entityId: row.id,
          afterValue: { batchId: row.batchId, cellsDeleted: true },
        });
      }
    });
    // 4. OWNER DECISION 242/3 — the office's own copy: its sealed file goes the night its period
    //    ends. Nothing is approved and no notice waits: the office chose the period when it asked for
    //    the copy. The function reads the day again itself, and the row stays to say it was taken.
    const copies = await this.rows.officeCopiesPastTheirPeriod(
      todayInJordan(now),
    );
    await this.each(copies, async (copy) => {
      const answer = await this.erasure.run('OFFICE_COPY', copy.id);
      if (!answer.erased) return;
      result.copiesDeleted += 1;
      await this.audit.record({
        userId: systemUserId,
        action: 'DELETE',
        entityType: 'OfficeDataExport',
        entityId: copy.id,
        afterValue: { fileDeleted: true, periodEnded: true },
      });
    });

    // 5. Papers uploaded for a form and never saved with it (owner decision 241/5).
    const unsaved = await this.sweepUnsavedPapers(systemUserId, now, {
      after: unsavedDays,
      told: leadDays,
    });
    result.noticesWritten += unsaved.noticesWritten;
    result.unsavedPapersDeleted = unsaved.unsavedPapersDeleted;
    if (Object.values(result).some((n) => n > 0)) {
      this.logger.log(`Deletion sweep: ${JSON.stringify(result)}`);
    }
    return result;
  }

  /** One record that fails is written into the log, and the night goes on with the others. */
  private async each<T extends { id: string }>(
    records: readonly T[],
    act: (record: T) => Promise<void>,
  ): Promise<void> {
    for (const record of records) {
      try {
        await act(record);
      } catch (err) {
        this.logger.error(
          `Deletion sweep: record ${record.id} failed and is tried again tomorrow.`,
          err instanceof Error ? err.stack : undefined,
        );
      }
    }
  }

  /**
   * The reminder, then the deletion. The list leaves out every paper that was filed, that a record names
   * or that a kept draft names; the erasure asks again under its own lock.
   *
   * An insurance company has no durations table, so it goes by the figures the erasure itself falls
   * back to (owner decision 247/25: «كما عند المكتب»).
   */
  async sweepUnsavedPapers(
    systemUserId: string,
    now = new Date(),
    days = COMPANY_UNSAVED_PAPER_DAYS,
  ): Promise<Pick<SweepResult, 'noticesWritten' | 'unsavedPapersDeleted'>> {
    const result = { noticesWritten: 0, unsavedPapersDeleted: 0 };
    const before = (n: number) => new Date(now.getTime() - n * DAY_MS);
    const unsaved = await this.unsavedPapers.waiting();
    const uploaders = await this.rows.activeUserIds(
      unsaved.map((p) => p.uploadedByUserId),
    );
    await this.each(unsaved, async (paper) => {
      if (
        paper.noticeWrittenAt === null &&
        paper.uploadedAt <= before(days.after - days.told)
      ) {
        await this.rows.writeNotice(
          'UNSAVED_PAPER',
          paper.id,
          uploaders.has(paper.uploadedByUserId) ? paper.uploadedByUserId : null,
        );
        result.noticesWritten += 1;
        return;
      }
      if (
        paper.noticeWrittenAt !== null &&
        paper.uploadedAt <= before(days.after) &&
        (await this.deleteUnsavedPaper(paper, systemUserId))
      ) {
        result.unsavedPapersDeleted += 1;
      }
    });
    return result;
  }

  /** How many days one of the office's own rows says today. The database reads the same row again. */
  async days(workflow: string, now = new Date()): Promise<number> {
    const due = await this.durations.computeDueAt(workflow, now);
    return Math.round((due.getTime() - now.getTime()) / DAY_MS);
  }

  private async deletePaper(
    paper: LoosePaper,
    systemUserId: string,
  ): Promise<boolean> {
    const answer = await this.erasure.run('CO_BROKERAGE_PAPER', paper.id);
    if (!answer.erased) return false;
    await this.audit.record({
      userId: systemUserId,
      action: 'DELETE',
      entityType: 'CoBrokeragePaper',
      entityId: paper.id,
      customerId: paper.customerId,
      afterValue: {
        documentId: paper.documentId,
        customerId: paper.customerId,
        unattached: true,
      },
    });
    return true;
  }

  private async deleteUnsavedPaper(
    paper: WaitingUnsavedPaper,
    systemUserId: string,
  ): Promise<boolean> {
    const answer = await this.erasure.run('UNSAVED_PAPER', paper.id);
    if (!answer.erased) return false;
    await this.audit.record({
      userId: systemUserId,
      action: 'DELETE',
      entityType: 'UnsavedPaper',
      entityId: paper.id,
      afterValue: { documentId: paper.paperId, unsaved: true },
    });
    return true;
  }
}
