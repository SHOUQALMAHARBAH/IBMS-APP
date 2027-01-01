import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { InvoiceSeries, Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  addMoney,
  compareMoney,
  formatMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  CommissionSettlementRepository,
  type SettlementRow,
} from '../../repositories/commission-settlement.repository';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { jordanDayOf } from '../../repositories/money-paper';
import { invoiceNumberOf } from '../finance/finance.config';
import { positive } from '../finance/money-amount';
import { calendarDay, isoDay, moneyDay } from '../finance/money-day';
import { MoneySettingsService } from '../finance/money-settings.service';
import { PaperService } from '../paper/paper.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { CommissionAccrualService } from './commission-accrual.service';
import { periodOf } from './commission-due.config';
import { CommissionDueService } from './commission-due.service';
import {
  bookNumber,
  carriedView,
  dueLineOf,
  dueView,
  insurerView,
  movementView,
  policyView,
  settlementOf,
} from './commission-lines';
import {
  creditNoteOwed,
  settlementStanding,
  taxInvoiceOf,
  type TaxFigures,
  type TaxLine,
} from './commission-settlement.config';
import type {
  CloseSettlementDto,
  CommissionSettlementsQueryDto,
  CreateSettlementDto,
  InsurerTaxNumberDto,
  RecordCommissionReceiptDto,
  RecordTaxDocumentDto,
  SettlementDraftQueryDto,
} from './dto/commission-settlement.dto';

const figuresView = (f: TaxFigures) => ({
  net: formatMoney(f.net),
  tax: formatMoney(f.tax),
  total: formatMoney(f.total),
});

type LineOfSettlement = NonNullable<SettlementRow['lines'][number]['movement']>;
const taxLine = (m: LineOfSettlement): TaxLine => ({
  id: m.id,
  amount: m.amount,
  taxAmount: m.taxAmount,
  originalId: m.originalId,
  originalSettlementId: m.original?.settlementLines[0]?.settlementId ?? null,
});

/**
 * MODULE 9 items 5, 9 and 14 — the commission of many policies, asked of one insurer in one paper.
 *
 * A settlement takes every line of the ledger nobody settled yet, up to the end of the agreed period, and names
 * each. What the insurer pays is recorded against it; what is above or below stays an open difference until it is
 * paid or a person closes it with a reason. Nothing in it is edited afterwards.
 */
@Injectable()
export class CommissionSettlementService {
  private readonly logger = new Logger(CommissionSettlementService.name);

  constructor(
    private readonly repo: CommissionSettlementRepository,
    private readonly due: CommissionDueService,
    private readonly accrual: CommissionAccrualService,
    private readonly agreements: InsurerAgreementRepository,
    private readonly means: MoneySettingsService,
    private readonly papers: PaperService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  // ── what a settlement would hold ─────────────────────────────────────────────────────────────

  private async compose(q: SettlementDraftQueryDto) {
    const insurer = await this.repo.insurer(q.insurerId);
    if (!insurer) throw new NotFoundException('Insurer not found.');
    const today = todayInJordan();
    const day = moneyDay(q.day);
    const agreement = await this.agreements.findInForce(q.insurerId);
    const cycle = agreement?.commissionSettlementCycle ?? 'MONTHLY';
    const whole = periodOf(day, cycle);
    // A period still running is settled up to today: an insurer may pay before its end.
    const running = whole.to.getTime() > today.getTime();
    const period = { from: whole.from, to: running ? today : whole.to };

    const [movements, carried] = await Promise.all([
      this.repo.unsettled(q.insurerId, q.series, period.to),
      this.repo.carried(q.insurerId, q.series, period.to),
    ]);
    const due = await this.due.of(movements.map(dueLineOf));
    // Nothing of a life annuity is owed before its free look ends.
    const waits = (id: string) => {
      const d = due.get(id)!;
      return (
        d.freeLookNotEntered || d.countedFrom.getTime() > period.to.getTime()
      );
    };
    const lines = movements.filter((m) => !waits(m.id));
    const net = sumMoney(lines.map((m) => m.amount));
    const tax = sumMoney(lines.map((m) => m.taxAmount));
    let room = addMoney(net, tax);
    const setOffs: { row: (typeof carried)[number]; amount: Prisma.Decimal }[] =
      [];
    for (const row of carried) {
      const left = subtractMoney(
        row.amount,
        sumMoney(row.commissionSetOffs.map((s) => s.setOffAmount ?? '0')),
      );
      const amount = compareMoney(left, room) > 0 ? room : left;
      if (compareMoney(amount, '0') <= 0) continue;
      setOffs.push({ row, amount });
      room = subtractMoney(room, amount);
    }
    return {
      insurer,
      cycle,
      cycleAgreed: agreement?.commissionSettlementCycle != null,
      period,
      running,
      lines,
      waiting: movements.filter((m) => waits(m.id)),
      due,
      net,
      tax,
      setOffs,
      setOff: sumMoney(setOffs.map((s) => s.amount)),
      expected: room,
    };
  }

  async draft(q: SettlementDraftQueryDto) {
    const d = await this.compose(q);
    const line = (m: (typeof d.lines)[number]) => ({
      ...movementView(m),
      due: dueView(d.due.get(m.id)),
    });
    return {
      insurer: insurerView(d.insurer),
      series: q.series,
      cycle: d.cycle,
      cycleAgreed: d.cycleAgreed,
      periodFrom: isoDay(d.period.from),
      periodTo: isoDay(d.period.to),
      periodRunning: d.running,
      lines: d.lines.map(line),
      waitingForFreeLook: d.waiting.map(line),
      setOffs: d.setOffs.map((s) => carriedView(s.row, s.amount)),
      netAmount: formatMoney(d.net),
      taxAmount: formatMoney(d.tax),
      setOffAmount: formatMoney(d.setOff),
      expected: formatMoney(d.expected),
      canBeMade:
        d.lines.length > 0 && compareMoney(addMoney(d.net, d.tax), '0') > 0,
    };
  }

  async create(dto: CreateSettlementDto, actor: AuthenticatedUser) {
    const cancelledReceipts = await this.repo.cancelledReceipts(dto.insurerId);
    for (const policyId of await this.repo.toCountAgain(dto.insurerId)) {
      await this.accrual.bringQuietly(policyId, actor.id);
    }
    const d = await this.compose(dto);
    if (compareMoney(addMoney(d.net, d.tax), '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SETTLEMENT_NOTHING_TO_RECEIVE',
          'Nothing is owed by this insurer up to that day that is not in a settlement already.',
        ),
      );
    }
    const id =
      compareMoney(dto.expected, d.expected) === 0
        ? await this.repo.create({
            insurerId: dto.insurerId,
            series: dto.series,
            cycle: d.cycle,
            periodFrom: d.period.from,
            periodTo: d.period.to,
            netAmount: d.net,
            taxAmount: d.tax,
            movementIds: d.lines.map((m) => m.id),
            setOffs: d.setOffs.map((s) => ({
              carriedPremiumId: s.row.id,
              amount: s.amount,
            })),
            setOffAmount: d.setOff,
            preparedByUserId: actor.id,
            cancelledReceipts,
          })
        : null;
    if (id === null) {
      throw new ConflictException(
        refusal(
          'COMMISSION_SETTLEMENT_CHANGED_MEANWHILE',
          'What this settlement would hold has changed since it was shown. Read it again.',
        ),
      );
    }
    await this.record('CREATE', 'CommissionSettlement', id, actor, {
      insurerId: dto.insurerId,
      series: dto.series,
      periodFrom: isoDay(d.period.from),
      periodTo: isoDay(d.period.to),
      lines: d.lines.length,
      netAmount: formatMoney(d.net),
      taxAmount: formatMoney(d.tax),
      setOffAmount: formatMoney(d.setOff),
    });
    await this.bring(await this.load(id), actor);
    return this.get(id);
  }

  // ── reads ────────────────────────────────────────────────────────────────────────────────────

  async list(q: CommissionSettlementsQueryDto) {
    const all = (
      await this.summaries(
        await this.repo.settlements({
          series: q.series,
          insurerId: q.insurerId,
        }),
      )
    ).filter((s) => {
      const needle = q.search?.toLowerCase();
      return (
        !needle ||
        s.insurer.name.toLowerCase().includes(needle) ||
        (s.insurer.nameAr ?? '').includes(needle) ||
        s.policyNumbers.some((n) => n.toLowerCase().includes(needle))
      );
    });
    const groups = {
      open: (s: (typeof all)[number]) =>
        s.state === 'WAITING' || s.state === 'SHORT',
      difference: (s: (typeof all)[number]) =>
        s.state === 'SHORT' || s.state === 'OVER',
      'without-invoice': (s: (typeof all)[number]) => s.invoiceOwed,
      'credit-note': (s: (typeof all)[number]) => s.creditNoteOwed !== null,
    };
    const rows = q.only ? all.filter(groups[q.only]) : all;
    const window = pageWindow(q.page, q.pageSize);
    return {
      items: rows.slice(window.skip, window.skip + window.take),
      total: rows.length,
      page: window.page,
      pageSize: window.pageSize,
      counts: {
        all: all.length,
        open: all.filter(groups.open).length,
        difference: all.filter(groups.difference).length,
        withoutInvoice: all.filter(groups['without-invoice']).length,
        creditNote: all.filter(groups['credit-note']).length,
      },
    };
  }

  /** Item 13 — the customer was billed; the insurer's rate for that day is not recorded. */
  async awaitingRate(q: { page?: number; pageSize?: number }) {
    const window = pageWindow(q.page, q.pageSize);
    const { items, total } = await this.repo.awaitingRate({
      skip: window.skip,
      take: window.take,
    });
    return {
      items: items.map((row) => {
        const policy = row.policy!;
        return {
          invoiceId: row.id,
          invoiceNumber: invoiceNumberOf(row),
          policy: policyView(policy),
          // The day the rate is looked for: the day of issue, else the day the policy was entered.
          rateDay: isoDay(policy.issuedOn ?? jordanDayOf(policy.createdAt)),
          insurer: insurerView(policy.insurer),
          premiumAmount: formatMoney(row.premiumAmount),
        };
      }),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** What waits on the settlements of one ledger: the list's own counts. */
  async counts(series: InvoiceSeries) {
    return (await this.list({ series, page: 0, pageSize: 1 })).counts;
  }

  private async summaries(rows: SettlementRow[]) {
    const corrections = rows.length
      ? await this.repo.corrections(rows.map((r) => r.id))
      : [];
    return rows.map((row) => {
      const standing = settlementStanding(row);
      const lines = row.lines.flatMap((l) => (l.movement ? [l.movement] : []));
      const invoice = row.taxDocuments.find((d) => d.kind === 'INVOICE');
      const credit =
        invoice === undefined
          ? null
          : creditNoteOwed(
              row.id,
              corrections
                .filter(
                  (c) =>
                    c.original?.settlementLines[0]?.settlementId === row.id,
                )
                .map((c) => ({
                  ...taxLine(c),
                  settlementId: settlementOf(c)?.id ?? null,
                })),
              row.taxDocuments.filter((d) => d.kind === 'CREDIT_NOTE'),
            );
      return {
        id: row.id,
        number: bookNumber(row),
        insurer: insurerView(row.insurer),
        cycle: row.cycle,
        periodFrom: isoDay(row.periodFrom),
        periodTo: isoDay(row.periodTo),
        netAmount: formatMoney(row.netAmount),
        taxAmount: formatMoney(row.taxAmount),
        setOffAmount: formatMoney(row.setOffAmount),
        expected: formatMoney(standing.expected),
        received: formatMoney(standing.received),
        difference: formatMoney(standing.difference),
        state: standing.state,
        policies: new Set(lines.map((l) => l.policyId)).size,
        policyNumbers: [
          ...new Set(
            lines.flatMap((l) =>
              l.policy.policyNumber ? [l.policy.policyNumber] : [],
            ),
          ),
        ],
        taxInvoice: invoice
          ? { number: invoice.number, issuedOn: isoDay(invoice.issuedOn) }
          : null,
        /** Nothing to bill when all it holds are corrections of commission billed in another settlement. */
        invoiceOwed:
          invoice === undefined &&
          row.withdrawnAt === null &&
          Number(taxInvoiceOf(row.id, lines.map(taxLine)).total) > 0,
        creditNoteOwed: credit && figuresView(credit),
      };
    });
  }

  async get(id: string) {
    const row = await this.load(id);
    const [summary] = await this.summaries([row]);
    const lines = row.lines.flatMap((l) => (l.movement ? [l.movement] : []));
    const due = await this.due.of(lines.map(dueLineOf));
    const names = await this.staff.userNames([
      row.preparedByUserId,
      row.closedByUserId,
      row.withdrawnByUserId,
      ...row.receipts.map((r) => r.recordedByUserId),
      ...row.taxDocuments.map((d) => d.recordedByUserId),
    ]);
    const name = (userId: string | null) =>
      (userId && names.get(userId)) || null;
    return {
      ...summary,
      preparedAt: row.preparedAt.toISOString(),
      preparedByName: name(row.preparedByUserId),
      lines: lines
        .sort(
          (a, b) =>
            a.occurredOn.getTime() - b.occurredOn.getTime() ||
            a.year - b.year ||
            a.number - b.number,
        )
        .map((m) => ({ ...movementView(m), due: dueView(due.get(m.id)) })),
      setOffs: row.lines.flatMap((l) =>
        l.carriedPremium
          ? [carriedView(l.carriedPremium, l.setOffAmount ?? '0')]
          : [],
      ),
      receipts: row.receipts.map((r) => ({
        id: r.id,
        amount: formatMoney(r.amount),
        receivedOn: isoDay(r.receivedOn),
        means: r.means,
        reference: r.reference,
        recordedByName: name(r.recordedByUserId),
      })),
      closed: row.closedAt && {
        at: row.closedAt.toISOString(),
        byName: name(row.closedByUserId),
        reason: row.closeReason,
        difference: formatMoney(row.differenceClosed ?? '0'),
      },
      withdrawn: row.withdrawnAt && {
        at: row.withdrawnAt.toISOString(),
        byName: name(row.withdrawnByUserId),
        reason: row.withdrawReason,
      },
      /** What the office writes on the national system by hand (owner decision 244/6). */
      taxInvoiceFigures: {
        insurerName: summary.insurer.nameAr?.trim() || summary.insurer.name,
        taxNumber: row.insurer.taxNumber,
        ...figuresView(taxInvoiceOf(row.id, lines.map(taxLine))),
      },
      taxDocuments: row.taxDocuments.map((d) => ({
        id: d.id,
        kind: d.kind,
        number: d.number,
        issuedOn: isoDay(d.issuedOn),
        net: formatMoney(d.netAmount),
        tax: formatMoney(d.taxAmount),
        total: formatMoney(addMoney(d.netAmount, d.taxAmount)),
        fileName: d.document.fileName,
        recordedByName: name(d.recordedByUserId),
      })),
    };
  }

  // ── what the insurer paid ────────────────────────────────────────────────────────────────────

  async receive(
    id: string,
    dto: RecordCommissionReceiptDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    assertOpen(row);
    const amount = positive(dto.amount);
    const receivedOn = moneyDay(dto.receivedOn);
    await this.means.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      fromInsurer: true,
    });
    const written = await this.repo.addReceipt({
      settlementId: id,
      amount,
      receivedOn,
      means: dto.means,
      reference: dto.reference,
      recordedByUserId: actor.id,
    });
    if (written === 'closed') throw closed();
    if (written === 'withdrawn') throw withdrawn();
    if (written === 'repeated') {
      throw new ConflictException(
        refusal(
          'COMMISSION_RECEIPT_ALREADY_RECORDED',
          'A payment with this reference is recorded on this settlement already.',
        ),
      );
    }
    await this.record('CREATE', 'CommissionReceipt', written.id, actor, {
      settlementId: id,
      amount: formatMoney(amount),
      receivedOn: dto.receivedOn,
      means: dto.means,
    });
    await this.bring(row, actor);
    return this.get(id);
  }

  async close(id: string, dto: CloseSettlementDto, actor: AuthenticatedUser) {
    const row = await this.load(id);
    assertOpen(row);
    const { difference } = settlementStanding(row);
    if (compareMoney(difference, '0') === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SETTLEMENT_HAS_NO_DIFFERENCE',
          'It was paid as it was asked for: there is no difference to close.',
        ),
      );
    }
    if (row.receipts.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SETTLEMENT_NOT_PAID_YET',
          'The insurer has paid nothing of it yet. A difference is closed after a payment.',
        ),
      );
    }
    const done = await this.repo.close({
      id,
      closedByUserId: actor.id,
      closeReason: dto.reason,
      differenceClosed: difference,
      receipts: row.receipts.length,
    });
    if (!done) {
      throw new ConflictException(
        refusal(
          'COMMISSION_SETTLEMENT_CHANGED_MEANWHILE',
          'The settlement changed since it was read. Read it again.',
        ),
      );
    }
    await this.record('UPDATE', 'CommissionSettlement', id, actor, {
      closed: true,
      differenceClosed: formatMoney(difference),
      closeReason: dto.reason,
    });
    await this.bring(row, actor);
    return this.get(id);
  }

  /** Decision 250: nothing was paid of it, so it may be taken back; what it held is free for another. */
  async withdraw(
    id: string,
    dto: CloseSettlementDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    const done = await this.repo.withdraw({
      id,
      withdrawnByUserId: actor.id,
      withdrawReason: dto.reason,
    });
    if (done === 'already') throw withdrawn();
    if (done === 'closed') throw closed();
    if (done === 'paid') {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SETTLEMENT_HAS_A_PAYMENT',
          'The insurer paid something of it: it is not withdrawn. Close its difference instead.',
        ),
      );
    }
    if (done === 'invoiced') {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SETTLEMENT_HAS_A_TAX_DOCUMENT',
          'A tax document is recorded for it: it is not withdrawn.',
        ),
      );
    }
    await this.record('UPDATE', 'CommissionSettlement', id, actor, {
      withdrawn: true,
      withdrawReason: dto.reason,
    });
    await this.bring(row, actor);
    return this.get(id);
  }

  // ── its invoice in the national system ───────────────────────────────────────────────────────

  async recordTaxDocument(
    id: string,
    dto: RecordTaxDocumentDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    if (row.withdrawnAt) throw withdrawn();
    const issuedOn = calendarDay(dto.issuedOn);
    if (issuedOn.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TAX_DOCUMENT_DAY_STILL_TO_COME',
          'The document is recorded once it has been issued.',
        ),
      );
    }
    const [summary] = await this.summaries([row]);
    let figures: { net: string; tax: string } | null;
    if (dto.kind === 'INVOICE') {
      if (summary.taxInvoice) {
        throw invoiceRecorded();
      }
      const lines = row.lines.flatMap((l) => (l.movement ? [l.movement] : []));
      figures = figuresView(taxInvoiceOf(id, lines.map(taxLine)));
    } else {
      figures = summary.creditNoteOwed;
      if (!figures) {
        throw new UnprocessableEntityException(
          refusal(
            'COMMISSION_CREDIT_NOTE_NOT_ASKED_FOR',
            'Nothing of this settlement’s commission was taken back that has no credit note.',
          ),
        );
      }
    }
    await this.papers.assertUnfiled([dto.paperId], actor.id);
    const written = await this.repo.addTaxDocument({
      settlementId: id,
      kind: dto.kind,
      number: dto.number,
      issuedOn,
      netAmount: quantizeMoney(figures.net),
      taxAmount: quantizeMoney(figures.tax),
      paperId: dto.paperId,
      recordedByUserId: actor.id,
    });
    if (written === 'withdrawn') throw withdrawn();
    if (written === 'repeated') {
      const now = await this.load(id);
      if (
        dto.kind === 'INVOICE' &&
        now.taxDocuments.some((d) => d.kind === 'INVOICE')
      ) {
        throw invoiceRecorded();
      }
      throw new ConflictException(
        refusal(
          'COMMISSION_TAX_DOCUMENT_NUMBER_TAKEN',
          'A document with this number is recorded already.',
        ),
      );
    }
    await this.record('CREATE', 'CommissionTaxDocument', written.id, actor, {
      settlementId: id,
      kind: dto.kind,
      issuedOn: dto.issuedOn,
      netAmount: figures.net,
      taxAmount: figures.tax,
    });
    return this.get(id);
  }

  async taxDocumentFile(
    id: string,
    documentId: string,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    const document = row.taxDocuments.find((d) => d.id === documentId);
    return this.papers.openNamed(document?.documentId, actor.id);
  }

  async setTaxNumber(
    insurerId: string,
    dto: InsurerTaxNumberDto,
    actor: AuthenticatedUser,
  ) {
    const before = await this.repo.insurer(insurerId);
    if (!before) throw new NotFoundException('Insurer not found.');
    await this.repo.setTaxNumber(insurerId, dto.taxNumber);
    await this.record('UPDATE', 'Insurer', insurerId, actor, {
      taxNumber: dto.taxNumber,
    });
    return { insurerId, taxNumber: dto.taxNumber };
  }

  // ── helpers ──────────────────────────────────────────────────────────────────────────────────

  private async load(id: string): Promise<SettlementRow> {
    const row = await this.repo.settlement(id);
    if (!row) throw new NotFoundException('Commission settlement not found.');
    return row;
  }

  /** Each policy's own card says what came of its commission. */
  private async bring(
    row: SettlementRow,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const policies = new Set(
      row.lines.flatMap((l) => (l.movement ? [l.movement.policyId] : [])),
    );
    for (const policyId of policies) {
      await this.accrual.bringQuietly(policyId, actor.id);
    }
  }

  private async record(
    action: 'CREATE' | 'UPDATE',
    entityType: string,
    entityId: string,
    actor: AuthenticatedUser,
    afterValue: Prisma.InputJsonObject,
  ): Promise<void> {
    try {
      await this.audit.record({
        userId: actor.id,
        action,
        entityType,
        entityId,
        afterValue,
      });
    } catch (err) {
      this.logger.error(
        `${entityType} ${entityId}: the audit row failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}

function assertOpen(row: SettlementRow): void {
  if (row.withdrawnAt) throw withdrawn();
  if (row.closedAt) throw closed();
}

function withdrawn(): UnprocessableEntityException {
  return new UnprocessableEntityException(
    refusal(
      'COMMISSION_SETTLEMENT_IS_WITHDRAWN',
      'This settlement was withdrawn; nothing more is recorded on it.',
    ),
  );
}

function closed(): UnprocessableEntityException {
  return new UnprocessableEntityException(
    refusal(
      'COMMISSION_SETTLEMENT_IS_CLOSED',
      'The difference of this settlement was closed; nothing more is recorded on it.',
    ),
  );
}

function invoiceRecorded(): ConflictException {
  return new ConflictException(
    refusal(
      'COMMISSION_INVOICE_ALREADY_RECORDED',
      'The invoice of this settlement is recorded already.',
    ),
  );
}
