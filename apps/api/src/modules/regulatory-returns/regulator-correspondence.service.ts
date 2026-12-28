import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import {
  recordPaperFrom,
  type ServedPaper,
} from '../../common/record-paper.util';
import { DocumentRepository } from '../../repositories/document.repository';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import type { RecordCorrespondenceDto } from './dto/regulatory-returns.dto';
import { dayFromIso, isoDay } from './regulatory-returns.config';
import { notAfterToday, servedPaper, todayInJordan } from './regulatory-shared';

/**
 * MODULE 12 item 13 — correspondence with the Central Bank, behind TWO codes.
 *
 * `regulator-correspondence.record` files a letter; `regulator-correspondence.read` reads the
 * register. They are separate on purpose: whoever files the post is told only that it was
 * filed, and learns nothing of what is already there. Every reading of the register and of a
 * letter is audited as a reading of sensitive material.
 *
 * ⛔ THE PLATFORM OPERATOR SEES NONE OF IT. The table is the office's own (forced row-level
 * security, one policy), both codes are brokerage-office codes that the api refuses to grant a
 * platform role, and no platform route reads the table — `module-12.e2e-spec.ts` asserts all
 * three.
 */
@Injectable()
export class RegulatorCorrespondenceService {
  private readonly logger = new Logger(RegulatorCorrespondenceService.name);

  constructor(
    private readonly repo: RegulatoryReturnsRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
  ) {}

  async record(
    dto: RecordCorrespondenceDto,
    file: Express.Multer.File | undefined,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const letterDate = dayFromIso(dto.letterDate);
    notAfterToday(letterDate, todayInJordan(now));
    const paper = recordPaperFrom(file, 'regulator-letter');
    const row = await this.repo.createCorrespondence({
      direction: dto.direction,
      letterDate,
      referenceNumber: dto.referenceNumber ?? null,
      subject: dto.subject,
      summary: dto.summary ?? null,
      paper,
      actorUserId,
    });
    try {
      // The audit row names the act and the letter's id — never its subject or its text, which
      // a reader of the audit log without the read code must not learn.
      await this.audit.record({
        userId: actorUserId,
        action: 'CREATE',
        entityType: 'RegulatorCorrespondence',
        entityId: row.id,
        afterValue: { direction: dto.direction, hasPaper: paper !== null },
      });
    } catch (err) {
      this.logger.error(
        `Regulator correspondence: audit row failed after the write committed: ${(err as Error).message}`,
      );
    }
    // Only that it was filed: the recorder may not be a reader.
    return { id: row.id, recorded: true as const };
  }

  async list(actorUserId: string) {
    const rows = await this.repo.correspondence();
    const names = await this.repo.userNames(
      rows.map((r) => r.recordedByUserId),
    );
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'RegulatorCorrespondenceRegister',
      entityId: actorUserId,
      afterValue: { letters: rows.length },
      isSensitiveDataAccess: true,
    });
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      letterDate: isoDay(r.letterDate),
      referenceNumber: r.referenceNumber,
      subject: r.subject,
      summary: r.summary,
      hasPaper: r.documentId !== null,
      recordedByName: names.get(r.recordedByUserId) ?? null,
      recordedAt: r.recordedAt.toISOString(),
    }));
  }

  async paper(id: string, actorUserId: string): Promise<ServedPaper> {
    const row = await this.repo.findCorrespondence(id);
    if (row === null) throw new NotFoundException('Letter not found.');
    const paper = await servedPaper(this.documents, row.documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'RegulatorCorrespondence',
      entityId: id,
      afterValue: { paper: 'letter' },
      isSensitiveDataAccess: true,
    });
    return paper;
  }
}
