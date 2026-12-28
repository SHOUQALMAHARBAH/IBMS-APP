import { Injectable } from '@nestjs/common';
import type { Prisma, ReconciliationException } from '@ibms/db';
import {
  invoiceNumberOf,
  type InvoiceNumberView,
} from '../modules/finance/finance.config';
import { PrismaService } from '../prisma/prisma.service';

/** Cap on a book-wide `ReconciliationException` list. */
export const RECON_EXCEPTION_READ_LIMIT = 5000;

/**
 * Process 39 — Bank Reconciliation (backlog Part C #39, Domain D). Owns the
 * `ReconciliationException` rows, wrapping `PrismaService` (services depend on
 * repositories in this codebase, never on Prisma directly).
 *
 * Race backstop (`ibms-brain/meta/lex/race-safe-invariants.md`): the partial
 * `UNIQUE ("invoiceId") WHERE "status" <> 'resolved' AND "invoiceId" IS NOT
 * NULL` (migration `20260903150000`; per instalment since module 7) makes "at most one non-resolved
 * exception per invoice, or per instalment of it" structural; `P2002` surfaces to the service as a resume-or-409.
 */
@Injectable()
export class ReconciliationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The one non-resolved exception for an invoice (or null) — mirrors the
   * partial UNIQUE index. */
  findOpenExceptionForInvoice(
    invoiceId: string,
    instalmentId: string | null,
  ): Promise<ReconciliationException | null> {
    return this.prisma.client.reconciliationException.findFirst({
      where: { invoiceId, instalmentId, status: { not: 'resolved' } },
    });
  }

  createException(input: {
    invoiceId: string | null;
    instalmentId: string | null;
    insurerStatementAmount: Prisma.Decimal;
    brokerRecordAmount: Prisma.Decimal;
    varianceAmount: Prisma.Decimal;
    raisedByUserId: string;
  }): Promise<ReconciliationException> {
    return this.prisma.client.reconciliationException.create({
      data: {
        invoiceId: input.invoiceId,
        instalmentId: input.instalmentId,
        insurerStatementAmount: input.insurerStatementAmount,
        brokerRecordAmount: input.brokerRecordAmount,
        varianceAmount: input.varianceAmount,
        status: 'open',
        raisedByUserId: input.raisedByUserId,
      },
    });
  }

  findExceptionById(id: string): Promise<ReconciliationException | null> {
    return this.prisma.client.reconciliationException.findUnique({
      where: { id },
    });
  }

  findExceptions(
    scope: { invoiceId?: string; status?: string },
    take: number,
  ): Promise<ReconciliationException[]> {
    return this.prisma.client.reconciliationException.findMany({
      where: {
        ...(scope.invoiceId ? { invoiceId: scope.invoiceId } : {}),
        ...(scope.status ? { status: scope.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  /**
   * 🔴 WHOSE DIFFERENCE, AND ON WHICH POLICY — WALK 2 ROW 20.
   *
   *   > «`/bank-reconciliation`: عمود «رقم الوثيقة» مبني وفارغ «—» في كل الصفوف، ولا اسم عميل:
   *   >  لا يُعرَف الفرق على أي وثيقة»
   *
   * The screen resolved the policy number by looking the exception's `invoiceId` up among the
   * OPEN invoices it had loaded for another purpose — and an exception is raised on an invoice
   * the statement covers, which is normally one that has been collected and is therefore not in
   * that list. ⟶ Every row read «—», and the one screen whose subject is «this amount differs»
   * could not say what it differed ON.
   *
   * ⛔ THE FIX IS NOT A SECOND LIST ON THE SCREEN. The exception knows its invoice; the invoice
   * knows its policy and its customer. Resolving it here is one query over the ids in hand, and
   * it is the same shape `InvoiceListRow` already uses for the same two facts.
   *
   * ⚠️ `policyId` AND `policyNumber` ARE BOTH NULLABLE and for two different reasons the view
   * layer must keep apart: an invoice may have no policy at all (`Invoice.policyId` is nullable,
   * which is the case the remittance route 422s on), and a policy has no number until the insurer
   * issues one. The screen says which.
   */
  async describeInvoices(invoiceIds: readonly string[]): Promise<
    Map<
      string,
      {
        customerLegalName: string;
        policyNumber: string | null;
        invoiceNumber: InvoiceNumberView | null;
        instalments: { id: string; sequence: number }[];
      }
    >
  > {
    if (invoiceIds.length === 0) return new Map();
    const rows = await this.prisma.client.invoice.findMany({
      where: { id: { in: [...new Set(invoiceIds)] } },
      select: {
        id: true,
        customer: { select: { legalName: true } },
        policy: { select: { policyNumber: true } },
        numberSeries: true,
        numberYear: true,
        numberInSeries: true,
        instalments: { select: { id: true, sequence: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          customerLegalName: row.customer.legalName,
          policyNumber: row.policy?.policyNumber ?? null,
          invoiceNumber: invoiceNumberOf(row),
          instalments: row.instalments,
        },
      ]),
    );
  }

  /** `open -> investigating`, stamping the investigator. Status-conditional —
   * 0 rows means it was already past `open`. */
  recordInvestigation(
    id: string,
    investigatedByUserId: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.reconciliationException.updateMany({
      where: { id, status: 'open' },
      data: { status: 'investigating', investigatedByUserId },
    });
  }

  /** `{open|investigating} -> resolved`, stamping the closer + the mandatory
   * `resolutionNote` + `resolvedAt`. Status-conditional — 0 rows means it was
   * already `resolved`. */
  recordResolution(
    id: string,
    input: { resolutionNote: string; resolvedByUserId: string },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.reconciliationException.updateMany({
      where: { id, status: { in: ['open', 'investigating'] } },
      data: {
        status: 'resolved',
        resolvedByUserId: input.resolvedByUserId,
        resolutionNote: input.resolutionNote,
        resolvedAt: new Date(),
      },
    });
  }
}
