import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { InvoiceSeries, PartnerBroker, Prisma } from '@ibms/db';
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
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
  type PlainCell,
} from '../../common/plain-workbook';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { voucherNumberText } from '../../repositories/money-paper';
import { OrganizationRepository } from '../../repositories/organization.repository';
import {
  partsOfShares,
  PartnerShareRepository,
  type PartnerInvoice,
  type PartnerPaperOutcome,
  type PartnerPaperRow,
  type ShareRow,
} from '../../repositories/partner-share.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  escapeHtml,
  formatDocumentDate,
} from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { printedInvoiceNumber } from '../finance/finance.config';
import { calendarDay, isoDay, moneyDay } from '../finance/money-day';
import { MoneySettingsService } from '../finance/money-settings.service';
import { officePaper } from '../finance/office-paper';
import { PaperService } from '../paper/paper.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { bookNumber, type BookNumber } from './commission-lines';
import type {
  PartnerInvoiceDto,
  PartnerStatementQueryDto,
  PayPartnerDto,
  RecordGivenBackDto,
} from './dto/partner-share.dto';

const SERIES_WORD: Record<InvoiceSeries, string> = {
  GENERAL: 'التأمينات العامة',
  LIFE: 'تأمينات الحياة',
};

/**
 * MODULE 13 part 2 — A PARTNER'S SHARE IS A DEBT OF THIS OFFICE TO HIM (CBJ instructions 9/2026 art. 16/ط).
 *
 * It is due when the commission is RECEIVED, part by part, and goes back when the commission does. Every figure
 * is added up from the movements when it is asked for; none is stored. ⛔ General and life never stand in one
 * total, the insurer sees nothing of it, and no other office is told, even where the partner is one.
 */
@Injectable()
export class PartnerShareService {
  private readonly logger = new Logger(PartnerShareService.name);

  constructor(
    private readonly repo: PartnerShareRepository,
    private readonly means: MoneySettingsService,
    private readonly papers: PaperService,
    private readonly organizations: OrganizationRepository,
    private readonly pdf: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  // ── what is owed follows what is received ──────────────────────────────────────────────────────

  async bring(policyId: string, byUserId: string): Promise<number> {
    const written = await this.repo.bring(policyId, byUserId);
    for (const m of written) {
      await this.record('CREATE', 'PartnerShareMovement', m.id, byUserId, {
        kind: m.kind,
        partnerId: m.partnerId,
        policyId: m.policyId,
        series: m.series,
        commissionAmount: formatMoney(m.commissionAmount),
        partnerAmount: formatMoney(m.partnerAmount),
        officeAmount: formatMoney(m.officeAmount),
        originalId: m.originalId,
      });
    }
    return written.length;
  }

  /** After an act that is saved already: it never fails the act, and the nightly run makes it good. */
  async bringQuietly(policyId: string, byUserId: string): Promise<void> {
    try {
      await this.bring(policyId, byUserId);
    } catch (err) {
      this.logger.error(
        `The partner's share of policy ${policyId} was not brought up to date: ${(err as Error).message}`,
      );
    }
  }

  /** Before one partner's figures are shown or paid: a call that was lost is made good here, not the night after. */
  private async bringAllOf(
    actor: AuthenticatedUser,
    partnerId: string,
  ): Promise<void> {
    for (const policyId of await this.repo.sharedPolicies(partnerId)) {
      await this.bringQuietly(policyId, actor.id);
    }
  }

  // ── reading ────────────────────────────────────────────────────────────────────────────────────

  async list(series: InvoiceSeries, actor: AuthenticatedUser) {
    const [partners, balances] = await Promise.all([
      this.repo.partners(),
      this.repo.balances(series),
    ]);
    const items = partners
      .map((p) => {
        const b = balances.get(p.id);
        return {
          partner: partnerView(p),
          policies: b?.policies ?? 0,
          owed: b?.owed ?? sumMoney([]),
          paid: b?.paid ?? sumMoney([]),
          left: b?.left ?? sumMoney([]),
        };
      })
      .sort((a, b) => compareMoney(b.left, a.left));
    return {
      series,
      asOf: isoDay(todayInJordan()),
      mayPay: actor.permissions.has('partner-share.pay'),
      totals: {
        owed: formatMoney(sumMoney(items.map((i) => i.owed))),
        paid: formatMoney(sumMoney(items.map((i) => i.paid))),
        left: formatMoney(sumMoney(items.map((i) => above(i.left)))),
        toGiveBack: formatMoney(
          sumMoney(items.map((i) => above(i.left.neg()))),
        ),
      },
      items: items.map((i) => ({
        ...i,
        owed: formatMoney(i.owed),
        paid: formatMoney(i.paid),
        left: formatMoney(above(i.left)),
        toGiveBack: formatMoney(above(i.left.neg())),
      })),
    };
  }

  async statement(
    partnerId: string,
    q: PartnerStatementQueryDto,
    actor: AuthenticatedUser,
  ) {
    const partner = await this.partnerOr404(partnerId);
    await this.bringAllOf(actor, partnerId);
    const { lines, totals } = await this.compute(partnerId, q.series);
    const needle = q.search?.toLowerCase();
    const found = lines
      .filter(
        (l) =>
          !needle ||
          l.policyNumber?.toLowerCase().includes(needle) ||
          l.voucherNumber?.includes(needle) ||
          l.reference?.toLowerCase().includes(needle),
      )
      .reverse();
    const window = pageWindow(q.page, q.pageSize);
    return {
      partner: partnerView(partner),
      series: q.series,
      asOf: isoDay(todayInJordan()),
      mayPay: actor.permissions.has('partner-share.pay'),
      totals,
      items: found.slice(window.skip, window.skip + window.take),
      total: found.length,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** What was received of a policy's commission, and each side's part of it. */
  async ofPolicy(policyId: string) {
    const rows = await this.repo.shares({ policyId });
    const parts = partsOfShares(rows);
    return {
      series: rows[0]?.series ?? null,
      commissionReceived: formatMoney(parts.commission),
      partnerShare: formatMoney(parts.partner),
      officeShare: formatMoney(parts.office),
    };
  }

  /** The statement's lines, the oldest first, each with what was left after it. */
  private async compute(partnerId: string, series: InvoiceSeries) {
    const [shares, papers] = await Promise.all([
      this.repo.shares({ partnerId, series }),
      this.repo.papers(partnerId, series),
    ]);
    const all = [
      ...shares.map((s) => ({
        on: s.occurredOn,
        at: s.recordedAt,
        line: shareLine(s),
        change: s.partnerAmount,
      })),
      ...papers.flatMap((p) =>
        p.movements.map((m) => {
          const out =
            m.kind === 'PARTNER_SHARE_PAID' ||
            m.kind === 'PARTNER_SHARE_GIVEN_BACK_CANCELLED';
          const itself =
            m.kind === 'PARTNER_SHARE_PAID' ||
            m.kind === 'PARTNER_SHARE_GIVEN_BACK';
          return {
            on: itself ? p.occurredOn : dayOnly(m.occurredAt),
            at: m.recordedAt,
            line: paperLine(p, m, itself),
            change: out ? m.amount.neg() : m.amount,
          };
        }),
      ),
    ].sort(
      (a, b) =>
        a.on.getTime() - b.on.getTime() || a.at.getTime() - b.at.getTime(),
    );
    let balance = sumMoney([]);
    const lines = all.map(({ on, line, change }) => {
      balance = addMoney(balance, change);
      return {
        ...line,
        occurredOn: isoDay(on),
        /** Above zero: more is owed to him. Below it: less. */
        change: formatMoney(change),
        balance: formatMoney(balance),
      };
    });
    const parts = partsOfShares(shares);
    const paid = subtractMoney(parts.partner, balance);
    return {
      lines,
      totals: {
        commissionReceived: formatMoney(parts.commission),
        officeShare: formatMoney(parts.office),
        owed: formatMoney(parts.partner),
        paid: formatMoney(paid),
        left: formatMoney(above(balance)),
        toGiveBack: formatMoney(above(balance.neg())),
        withoutInvoice: papers.filter(
          (p) =>
            p.book === 'PAYMENT' &&
            p.cancelledOn === null &&
            !p.cheques.some((c) => c.status === 'RETURNED') &&
            p.partnerPayment?.invoiceNumber == null,
        ).length,
      },
    };
  }

  // ── his money ──────────────────────────────────────────────────────────────────────────────────

  async pay(partnerId: string, dto: PayPartnerDto, actor: AuthenticatedUser) {
    const partner = await this.partnerOr404(partnerId);
    const amount = positive(dto.amount);
    const occurredOn = moneyDay(dto.occurredOn);
    const means = await this.means.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      outgoing: true,
    });
    const invoice =
      dto.invoiceNumber && dto.invoiceIssuedOn
        ? await this.invoiceOf(
            {
              invoiceNumber: dto.invoiceNumber,
              invoiceIssuedOn: dto.invoiceIssuedOn,
              invoiceTaxAmount: dto.invoiceTaxAmount,
              invoicePaperId: dto.invoicePaperId,
            },
            actor,
          )
        : null;
    await this.bringAllOf(actor, partnerId);
    const done = await this.repo.pay({
      partnerId,
      series: dto.series,
      givenBack: false,
      amount,
      occurredOn,
      means,
      reference: dto.reference ?? null,
      meansParty: dto.meansParty ?? null,
      invoice,
      recordedByUserId: actor.id,
    });
    return this.recorded(partner, done, dto, amount, actor);
  }

  async giveBack(
    partnerId: string,
    dto: RecordGivenBackDto,
    actor: AuthenticatedUser,
  ) {
    const partner = await this.partnerOr404(partnerId);
    const amount = positive(dto.amount);
    const occurredOn = moneyDay(dto.occurredOn);
    const means = await this.means.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      // No instalment waits for his cheque either: it is recorded on the day the bank collected it.
      fromInsurer: true,
    });
    await this.bringAllOf(actor, partnerId);
    const done = await this.repo.pay({
      partnerId,
      series: dto.series,
      givenBack: true,
      amount,
      occurredOn,
      means,
      reference: dto.reference ?? null,
      meansParty: dto.meansParty ?? null,
      invoice: null,
      recordedByUserId: actor.id,
    });
    if (
      done.outcome === 'more_than_left' &&
      compareMoney(done.left, '0') <= 0
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PARTNER_SHARE_NOTHING_TO_GIVE_BACK',
          'This partner owes the office nothing in this ledger.',
        ),
      );
    }
    return this.recorded(partner, done, dto, amount, actor);
  }

  private async recorded(
    partner: PartnerBroker,
    done: PartnerPaperOutcome,
    dto: RecordGivenBackDto,
    amount: Prisma.Decimal,
    actor: AuthenticatedUser,
  ) {
    if (done.outcome === 'unknown') throw notFound();
    if (done.outcome === 'cheque_not_written') {
      throw new UnprocessableEntityException(
        refusal(
          'PARTNER_CHEQUE_NOT_WRITTEN',
          `No cheque of ${formatMoney(amount)} with this number was written to this partner.`,
          { المبلغ: formatMoney(amount) },
        ),
      );
    }
    if (done.outcome === 'same_reference') {
      throw new ConflictException(
        refusal(
          'PARTNER_REFERENCE_ALREADY_RECORDED',
          'A movement with this reference is recorded for this partner already.',
        ),
      );
    }
    if (done.outcome === 'more_than_left') {
      const left = formatMoney(above(done.left));
      throw new UnprocessableEntityException(
        refusal(
          'PARTNER_SHARE_MORE_THAN_OWED',
          `What is left is ${left}, and this is more.`,
          { الباقي: left },
        ),
      );
    }
    if (done.outcome === 'not_owed_on_that_day') {
      const left = formatMoney(above(done.left));
      throw new UnprocessableEntityException(
        refusal(
          'PARTNER_SHARE_NOT_OWED_ON_THAT_DAY',
          `On that day ${left} was owed to him: his share is due when the commission is received.`,
          { المستحق: left },
        ),
      );
    }
    await this.record('CREATE', 'PartnerPayment', done.paymentId, actor.id, {
      partnerId: partner.id,
      voucherId: done.voucher.id,
      moneyMovementId: done.movement.id,
      kind: done.movement.kind,
      series: done.voucher.series,
      amount: formatMoney(amount),
      occurredOn: dto.occurredOn,
      means: dto.means,
    });
    return {
      id: done.paymentId,
      voucherId: done.voucher.id,
      voucherNumber: voucherNumberText(done.voucher),
      amount: formatMoney(amount),
    };
  }

  async recordInvoice(
    paymentId: string,
    dto: PartnerInvoiceDto,
    actor: AuthenticatedUser,
  ) {
    const payment = await this.repo.payment(paymentId);
    if (payment?.voucher.book !== 'PAYMENT') {
      throw new NotFoundException('Payment not found.');
    }
    if (payment.voucher.cancelledOn) {
      throw new ConflictException(
        refusal(
          'PARTNER_PAYMENT_IS_CANCELLED',
          'The paper of this payment was cancelled.',
        ),
      );
    }
    if (
      payment.invoiceNumber !== null ||
      (await this.repo.addInvoice(
        paymentId,
        await this.invoiceOf(dto, actor),
        actor.id,
      )) === 'already'
    ) {
      throw new ConflictException(
        refusal(
          'PARTNER_INVOICE_ALREADY_RECORDED',
          'The invoice of this payment is recorded already.',
        ),
      );
    }
    await this.record('UPDATE', 'PartnerPayment', paymentId, actor.id, {
      invoiceIssuedOn: dto.invoiceIssuedOn,
      invoiceTaxAmount: dto.invoiceTaxAmount ?? null,
      invoiceRecorded: true,
    });
    return { id: paymentId };
  }

  async invoiceFile(paymentId: string, actor: AuthenticatedUser) {
    const payment = await this.repo.payment(paymentId);
    return this.papers.openNamed(payment?.invoiceDocumentId, actor.id);
  }

  async setTaxNumber(
    partnerId: string,
    taxNumber: string,
    actor: AuthenticatedUser,
  ) {
    await this.partnerOr404(partnerId);
    await this.repo.setTaxNumber(partnerId, taxNumber);
    await this.record('UPDATE', 'PartnerBroker', partnerId, actor.id, {
      taxNumber,
    });
    return { partnerId, taxNumber };
  }

  private async invoiceOf(
    dto: PartnerInvoiceDto,
    actor: AuthenticatedUser,
  ): Promise<PartnerInvoice> {
    const issuedOn = calendarDay(dto.invoiceIssuedOn);
    if (issuedOn.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TAX_DOCUMENT_DAY_STILL_TO_COME',
          'The document is recorded once it has been issued.',
        ),
      );
    }
    if (dto.invoicePaperId) {
      await this.papers.assertUnfiled([dto.invoicePaperId], actor.id);
    }
    return {
      number: dto.invoiceNumber,
      issuedOn,
      taxAmount: dto.invoiceTaxAmount
        ? quantizeMoney(dto.invoiceTaxAmount)
        : null,
      paperId: dto.invoicePaperId ?? null,
    };
  }

  // ── the two files ──────────────────────────────────────────────────────────────────────────────

  async file(
    partnerId: string,
    series: InvoiceSeries,
    format: 'xlsx' | 'pdf',
    actor: AuthenticatedUser,
  ) {
    const partner = await this.partnerOr404(partnerId);
    await this.bringAllOf(actor, partnerId);
    const { lines, totals } = await this.compute(partnerId, series);
    const office = await this.organizations.findById(actor.organizationId);
    const officeName = office?.legalNameAr?.trim() || office?.legalName || '';
    const day = todayInJordan();
    const notes = [
      officeName,
      `كشف حصة وسيط شريك من العمولة المقبوضة — ${SERIES_WORD[series]}`,
      `الوسيط الشريك: ${partner.name}`,
      ...(partner.licenseNumber
        ? [`رقم الترخيص: ${partner.licenseNumber}`]
        : []),
      `حتى يوم ${formatDocumentDate(day, 'ar')}`,
      SHARE_NOTICE,
    ];
    const summary: [string, string][] = [
      [
        'العمولة المقبوضة من شركات التأمين قبل الضريبة (دينار)',
        totals.commissionReceived,
      ],
      ['حصة المكتب منها (دينار)', totals.officeShare],
      ['حصة الوسيط الشريك منها (دينار)', totals.owed],
      ['دُفع له (دينار)', totals.paid],
      ['الباقي له (دينار)', totals.left],
      ['يعيده للمكتب (دينار)', totals.toGiveBack],
    ];
    const bytes =
      format === 'xlsx'
        ? buildPlainWorkbook(
            [
              {
                name: 'الملخّص',
                notes,
                header: ['البند', 'القيمة'],
                widths: [52, 22],
                rows: summary.map(([k, v]): PlainCell[] => [k, { number: v }]),
              },
              {
                name: 'الحركات',
                header: HEAD,
                widths: [14, 30, 22, 24, 26, 18, 12, 16, 16, 16, 16],
                rows: lines.map((l): PlainCell[] =>
                  cells(l).map((value, i) =>
                    NUMBER_COLUMNS.has(i) && value !== ''
                      ? { number: value }
                      : value,
                  ),
                ),
              },
            ],
            'PARTNER_STATEMENT',
          )
        : await this.pdf.renderHtmlToPdf(
            officePaper(
              () => `<section dir="rtl" lang="ar">
  <h1>${escapeHtml(officeName)}</h1>
  ${notes
    .slice(1)
    .map((n) => `<p class="meta">${escapeHtml(n)}</p>`)
    .join('')}
  <table><tbody>${summary
    .map(
      ([k, v]) =>
        `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    )
    .join('')}</tbody></table>
  <h2>الحركات</h2>
  <table class="lines"><thead><tr>${HEAD.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${lines
    .map(
      (l) =>
        `<tr>${cells(l)
          .map((v) => `<td>${escapeHtml(v)}</td>`)
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>
</section>`,
              'AR',
              '  .lines { font-size: 8.5px; table-layout: auto; } .lines th, .lines td { padding: 3px 4px; overflow-wrap: anywhere; } .lines tr { break-inside: avoid; }\n',
            ),
            'PARTNER_STATEMENT',
          );
    // The export is recorded BEFORE the file leaves.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'PartnerShareStatement',
      entityId: partnerId,
      afterValue: { series, format, lines: lines.length, left: totals.left },
    });
    return {
      bytes,
      contentType: format === 'xlsx' ? XLSX_CONTENT_TYPE : 'application/pdf',
      fileName: `كشف-حصة-شريك-${series === 'LIFE' ? 'حياة' : 'عام'}-${isoDay(day)}.${format}`,
    };
  }

  // ── helpers ────────────────────────────────────────────────────────────────────────────────────

  private async partnerOr404(id: string): Promise<PartnerBroker> {
    const row = await this.repo.partner(id);
    if (!row) throw notFound();
    return row;
  }

  private async record(
    action: 'CREATE' | 'UPDATE',
    entityType: string,
    entityId: string,
    userId: string,
    afterValue: Prisma.InputJsonObject,
  ): Promise<void> {
    try {
      await this.audit.record({
        userId,
        action,
        entityType,
        entityId,
        afterValue,
      });
    } catch (err) {
      this.logger.error(
        `Partner-share audit of ${entityType} ${entityId} failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}

const notFound = () => new NotFoundException('Partner broker not found.');
const above = (a: Prisma.Decimal): Prisma.Decimal =>
  compareMoney(a, '0') > 0 ? a : sumMoney([]);
const dayOnly = (at: Date): Date => new Date(`${isoDay(at)}T00:00:00.000Z`);

function positive(text: string): Prisma.Decimal {
  const amount = quantizeMoney(text);
  if (compareMoney(amount, '0') <= 0) {
    throw new UnprocessableEntityException(
      refusal(
        'COLLECTION_AMOUNT_NOT_POSITIVE',
        'amount must be greater than zero.',
      ),
    );
  }
  return amount;
}

function partnerView(p: PartnerBroker) {
  return {
    id: p.id,
    name: p.name,
    licenseNumber: p.licenseNumber,
    taxNumber: p.taxNumber,
  };
}

type PartnerLineKind =
  | 'DUE'
  | 'REVERSED'
  | 'PARTNER_SHARE_PAID'
  | 'PARTNER_SHARE_PAID_RETURNED'
  | 'PARTNER_SHARE_GIVEN_BACK'
  | 'PARTNER_SHARE_GIVEN_BACK_CANCELLED';

interface PartnerLineFacts {
  id: string;
  kind: PartnerLineKind;
  policyId: string | null;
  policyNumber: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  insurer: { name: string; nameAr: string | null } | null;
  settlementNumber: BookNumber | null;
  /** The commission that came, or that was taken back, before its tax. */
  commissionAmount: string | null;
  sharePercent: string | null;
  officeAmount: string | null;
  voucherId: string | null;
  voucherNumber: string | null;
  means: string | null;
  reference: string | null;
  recordedByName: string | null;
  /** On the payment itself and on no other line. */
  payment: {
    id: string;
    cancelled: boolean;
    returned: boolean;
    cancellationWaits: boolean;
    invoice: {
      number: string;
      issuedOn: string;
      taxAmount: string | null;
      fileName: string | null;
    } | null;
  } | null;
}
export interface PartnerLineView extends PartnerLineFacts {
  occurredOn: string;
  change: string;
  balance: string;
}

function shareLine(s: ShareRow): PartnerLineFacts {
  return {
    id: s.id,
    kind: s.kind,
    policyId: s.policy.id,
    policyNumber: s.policy.policyNumber,
    insuranceLine: s.policy.insuranceLine,
    insuranceLineAr: insuranceLineNameAr(s.policy),
    insurer: resolveInsurerNamePair(s.policy.insurer),
    settlementNumber: s.settlement && bookNumber(s.settlement),
    commissionAmount: formatMoney(s.commissionAmount),
    sharePercent: s.sharePercent.toString(),
    officeAmount: formatMoney(s.officeAmount),
    voucherId: null,
    voucherNumber: null,
    means: null,
    reference: s.commissionReceipt?.reference ?? null,
    recordedByName: null,
    payment: null,
  };
}

function paperLine(
  p: PartnerPaperRow,
  m: PartnerPaperRow['movements'][number],
  itself: boolean,
): PartnerLineFacts {
  const invoice = p.partnerPayment;
  return {
    id: `${p.id}:${m.kind}`,
    kind: m.kind as PartnerLineKind,
    policyId: null,
    policyNumber: null,
    insuranceLine: null,
    insuranceLineAr: null,
    insurer: null,
    settlementNumber: null,
    commissionAmount: null,
    sharePercent: null,
    officeAmount: null,
    voucherId: p.id,
    voucherNumber: voucherNumberText(p),
    means: p.means,
    reference: p.reference,
    recordedByName: p.recordedBy?.fullName ?? null,
    payment:
      itself && invoice
        ? {
            id: invoice.id,
            cancelled: p.cancelledOn !== null,
            returned: p.cheques.some((c) => c.status === 'RETURNED'),
            cancellationWaits: p.cancellations.some((c) => c.decision === null),
            invoice:
              invoice.invoiceNumber && invoice.invoiceIssuedOn
                ? {
                    number: invoice.invoiceNumber,
                    issuedOn: isoDay(invoice.invoiceIssuedOn),
                    taxAmount:
                      invoice.invoiceTaxAmount &&
                      formatMoney(invoice.invoiceTaxAmount),
                    fileName: invoice.invoiceDocument?.fileName ?? null,
                  }
                : null,
          }
        : null,
  };
}

const LINE_WORD: Record<PartnerLineKind, string> = {
  DUE: 'حصته من عمولة قُبضت',
  REVERSED: 'رجوع حصة بعد رجوع عمولتها',
  PARTNER_SHARE_PAID: 'دفعة له',
  PARTNER_SHARE_PAID_RETURNED: 'رجوع دفعة له',
  PARTNER_SHARE_GIVEN_BACK: 'مبلغ أعاده للمكتب',
  PARTNER_SHARE_GIVEN_BACK_CANCELLED: 'إلغاء مبلغ أعاده للمكتب',
};
const SHARE_NOTICE =
  'الحصة محسوبة من العمولة المقبوضة قبل الضريبة، وتستحق له يوم قبضها.';
const HEAD = [
  'اليوم',
  'الحركة',
  'رقم الوثيقة',
  'فرع التأمين',
  'شركة التأمين',
  'رقم التسوية أو السند',
  'نسبته',
  'العمولة المقبوضة',
  'له',
  'دُفع له',
  'الباقي له',
];
const NUMBER_COLUMNS = new Set([7, 8, 9, 10]);
function cells(l: PartnerLineView): string[] {
  const his = l.kind === 'DUE' || l.kind === 'REVERSED';
  const paid = l.change.startsWith('-')
    ? l.change.slice(1)
    : Number(l.change) === 0
      ? l.change
      : `-${l.change}`;
  return [
    l.occurredOn,
    LINE_WORD[l.kind],
    l.policyNumber ?? '',
    l.insuranceLineAr ?? l.insuranceLine ?? '',
    l.insurer?.nameAr ?? l.insurer?.name ?? '',
    l.settlementNumber
      ? printedInvoiceNumber(l.settlementNumber)
      : (l.voucherNumber ?? ''),
    l.sharePercent ? `${l.sharePercent}%` : '',
    l.commissionAmount ?? '',
    his ? l.change : '',
    his ? '' : paid,
    l.balance,
  ];
}
