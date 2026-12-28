import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import { pageWindow } from '../../common/pagination';
import { DocumentRepository } from '../../repositories/document.repository';
import {
  AmlProgramRepository,
  type SuspicionRow,
} from '../../repositories/aml-program.repository';
import {
  WRITTEN_TEXT_MIN,
  suspicionState,
  type SuspicionEventKind,
} from './aml-program.config';
import { storedPaperFrom } from './aml-program-paper';
import type {
  CreateSuspicionReportDto,
  DecideSuspicionReportDto,
  RecordUnitNoticeDto,
  SuspicionListQuery,
} from './dto/aml-program.dto';
import { REPORT_KEPT_MONTHS } from '../../repositories/aml-program.repository';
import { addMonths } from '../regulatory-returns/regulatory-returns.config';

/**
 * MODULE 15 items 13 and 14 — an employee's report to the notification officer (art. 16/أ), the
 * officer's decision to notify the Unit or to file it with a justified reason (art. 15/ب/1), and
 * the notice to the Unit (art. 16/ب).
 *
 * 🔴 ART. 16/ج — NO TIPPING OFF, AND THIS FILE IS WHERE IT IS HELD:
 *
 *  - ⛔ `AuditService` is NOT injected here, on purpose. Every read and act is written to
 *    `SuspicionReportEvent`, the register's own trail, which only a holder of `suspicion.manage`
 *    reads. An `AuditLogEntry` row would put the report's id — and the fact that one exists —
 *    in the ordinary audit view, which an auditor and a security administrator read.
 *  - ⛔ The reporter is answered `{ received: true }` and nothing else: no id, so there is no
 *    address by which he could ask about it again.
 *  - ⛔ Nothing here writes to the customer's record, his interactions or his timeline.
 *  - The filled copy of the Unit's form is stored under a category the generic document routes
 *    neither list nor serve, and is served only by `unitForm` below.
 */
@Injectable()
export class SuspicionReportService {
  constructor(
    private readonly rows: AmlProgramRepository,
    private readonly documents: DocumentRepository,
  ) {}

  /** A line of the register's own trail. A failure here FAILS the act: the trail is the record. */
  private event(
    reportId: string,
    kind: SuspicionEventKind,
    actor: AuthenticatedUser,
  ): Promise<void> {
    return this.rows.recordSuspicionEvent(reportId, kind, actor.id);
  }

  // ─── The employee's side ─────────────────────────────────────────────────────────────────

  async report(
    dto: CreateSuspicionReportDto,
    actor: AuthenticatedUser,
  ): Promise<{ received: true }> {
    const description = dto.description.trim();
    if (description.length < WRITTEN_TEXT_MIN) {
      throw new UnprocessableEntityException(
        refusal(
          'SUSPICION_REPORT_NEEDS_DESCRIPTION',
          'Write what made you suspect, in ten characters at least.',
        ),
      );
    }
    let customerId: string | null = null;
    if (dto.customerId !== undefined) {
      // The same answer for a customer who does not exist and one this employee may not see.
      const customer = await this.rows.findCustomer(dto.customerId);
      if (customer === null || !isCustomerVisibleTo(customer, actor)) {
        throw new UnprocessableEntityException(
          refusal(
            'SUSPICION_REPORT_CUSTOMER_UNKNOWN',
            'The chosen customer was not found. Choose the customer again, or write the name instead.',
          ),
        );
      }
      customerId = customer.id;
    }
    await this.rows.createSuspicionReport({
      customerId,
      subjectName: dto.subjectName?.trim() || null,
      description,
      reportedByUserId: actor.id,
    });
    return { received: true };
  }

  // ─── The notification officer's side ─────────────────────────────────────────────────────

  private listView(row: SuspicionRow, names: Map<string, string>) {
    return {
      id: row.id,
      reportedAt: row.reportedAt.toISOString(),
      reportedByName: names.get(row.reportedByUserId) ?? null,
      customer:
        row.customer === null
          ? null
          : { id: row.customer.id, name: row.customer.legalName },
      subjectName: row.subjectName,
      state: suspicionState(row),
      keepsFile: this.keepsFile(row),
    };
  }

  /**
   * MODULE 11 — his relationship ended five years ago and this report still keeps his file. Everybody
   * else reads «not due yet»; this is the one place that says why. `until` is null while the report is
   * undecided, or decided for the Unit and not yet sent: that keeping has no last day.
   */
  private keepsFile(row: SuspicionRow): { until: string | null } | null {
    const now = new Date();
    const ended = row.customer?.blockedOn ?? null;
    if (ended === null || addMonths(ended, REPORT_KEPT_MONTHS) > now)
      return null;
    const from =
      row.decision === 'NOTIFY_UNIT'
        ? row.unitNotifiedAt
        : row.decision === null
          ? null
          : row.decidedAt;
    if (from === null) return { until: null };
    const until = addMonths(from, REPORT_KEPT_MONTHS);
    return until > now ? { until: until.toISOString() } : null;
  }

  /** The register, newest first, a page at a time. The description is read on the report itself. */
  async list(query: SuspicionListQuery) {
    const window = pageWindow(query.page, query.pageSize);
    const [awaiting, decided, keeping, items] = await Promise.all([
      this.rows.countSuspicionReports('awaiting'),
      this.rows.countSuspicionReports('decided'),
      this.rows.countSuspicionReports('keeping'),
      this.rows.pageSuspicionReports(query.state, window),
    ]);
    const names = await this.rows.userNames(
      items.map((row) => row.reportedByUserId),
    );
    const total =
      query.state === 'awaiting'
        ? awaiting
        : query.state === 'decided'
          ? decided
          : query.state === 'keeping'
            ? keeping
            : awaiting + decided;
    return {
      counts: { awaiting, decided, keeping },
      items: items.map((row) => this.listView(row, names)),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  private async detailView(row: SuspicionRow) {
    const [events, form] = await Promise.all([
      this.rows.suspicionEvents(row.id),
      row.unitFormDocumentId === null
        ? Promise.resolve([])
        : this.rows.documentNames([row.unitFormDocumentId]),
    ]);
    const names = await this.rows.userNames([
      row.reportedByUserId,
      ...(row.decidedByUserId === null ? [] : [row.decidedByUserId]),
      ...events.map((e) => e.byUserId),
    ]);
    return {
      ...this.listView(row, names),
      description: row.description,
      decision: row.decision,
      decisionReason: row.decisionReason,
      decidedByName:
        row.decidedByUserId === null
          ? null
          : (names.get(row.decidedByUserId) ?? null),
      decidedAt: row.decidedAt?.toISOString() ?? null,
      unitNotifiedAt: row.unitNotifiedAt?.toISOString() ?? null,
      unitNotifiedBy: row.unitNotifiedBy,
      unitForm: form.length === 0 ? null : { fileName: form[0].fileName },
      events: events.map((e) => ({
        id: e.id,
        kind: e.kind,
        byName: names.get(e.byUserId) ?? null,
        at: e.at.toISOString(),
      })),
    };
  }

  private async existing(id: string): Promise<SuspicionRow> {
    const row = await this.rows.findSuspicionReport(id);
    if (row === null) throw new NotFoundException('Report not found');
    return row;
  }

  async open(id: string, actor: AuthenticatedUser) {
    const row = await this.existing(id);
    await this.event(id, 'OPENED', actor);
    return this.detailView(row);
  }

  async decide(
    id: string,
    dto: DecideSuspicionReportDto,
    actor: AuthenticatedUser,
  ) {
    await this.existing(id);
    const reason = dto.reason?.trim() ?? '';
    // Art. 15/ب/1: «على أن يكون قرار الحفظ مبرراً».
    if (dto.decision === 'FILED' && reason.length < WRITTEN_TEXT_MIN) {
      throw new UnprocessableEntityException(
        refusal(
          'SUSPICION_FILED_NEEDS_REASON',
          'A decision to file a report is justified in writing: state the reason, in ten characters at least.',
        ),
      );
    }
    const written = await this.rows.decideSuspicionReport({
      id,
      decision: dto.decision,
      reason: reason.length === 0 ? null : reason,
      decidedByUserId: actor.id,
      decidedAt: new Date(),
    });
    if (!written) {
      throw new ConflictException(
        refusal(
          'SUSPICION_REPORT_ALREADY_DECIDED',
          'A decision is already recorded for this report. Open it again to read it.',
        ),
      );
    }
    return this.detailView(await this.existing(id));
  }

  async recordUnitNotice(
    id: string,
    dto: RecordUnitNoticeDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const row = await this.existing(id);
    if (row.decision !== 'NOTIFY_UNIT') {
      throw new UnprocessableEntityException(
        refusal(
          'SUSPICION_REPORT_NOT_DECIDED_TO_NOTIFY',
          'The notice to the Unit is recorded on a report that was decided to be notified. Record the decision first.',
        ),
      );
    }
    const notifiedBy = dto.notifiedBy.trim();
    if (notifiedBy.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'SUSPICION_UNIT_NOTICE_NEEDS_HOW',
          'Write how the Unit was notified and by whom.',
        ),
      );
    }
    const notifiedAt = new Date(dto.notifiedAt);
    if (notifiedAt.getTime() > Date.now()) {
      throw new UnprocessableEntityException(
        refusal(
          'SUSPICION_UNIT_NOTICE_IN_FUTURE',
          'This time has not come yet. Record when the Unit was actually notified.',
        ),
      );
    }
    const stored = storedPaperFrom(file, 'unit-form');
    const written = await this.rows.recordUnitNotice({
      id,
      notifiedAt,
      notifiedBy,
      file: stored,
      byUserId: actor.id,
    });
    if (!written) {
      throw new ConflictException(
        refusal(
          'SUSPICION_UNIT_NOTICE_ALREADY_RECORDED',
          'The notice to the Unit is already recorded for this report. Open it again to read it.',
        ),
      );
    }
    return this.detailView(await this.existing(id));
  }

  /** The filled copy of the Unit's form — served here only, and each opening is on the trail. */
  async unitForm(id: string, actor: AuthenticatedUser) {
    const row = await this.existing(id);
    if (row.unitFormDocumentId === null) {
      throw new NotFoundException('Paper not found');
    }
    const [document, stored] = await Promise.all([
      this.documents.findById(row.unitFormDocumentId),
      this.documents.findStoredContent(row.unitFormDocumentId),
    ]);
    if (document === null || stored === null) {
      throw new NotFoundException('Paper not found');
    }
    await this.event(id, 'FORM_OPENED', actor);
    return { ...stored, fileName: document.fileName };
  }
}
