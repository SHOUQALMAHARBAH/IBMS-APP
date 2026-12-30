import { Prisma } from '@ibms/db';

/**
 * Module 7 item 5 — an invoice has at least one instalment and they add up to it; the database refuses
 * any other. For a fixture that writes an invoice straight in: the whole of it in one instalment.
 * Spread it into the row's `data`, and read the id back with `include: { instalments: true }`.
 *
 * Module 8 (owner decision 241/1) — an instalment carries its three amounts and they come to it. A
 * fixture that names no tax writes none, and whatever the total holds above the premium and the tax
 * is its fees: the invoice row beside it says the same, or the database refuses the pair.
 */
export function paidAtOnce(
  invoice: {
    organizationId?: string;
    premiumAmount: string;
    totalAmount: string;
    taxAmount?: string;
    dueDate: Date;
  },
  dates: { collectedAt?: Date; reconciledAt?: Date; remittedAt?: Date } = {},
): {
  instalments: Prisma.InvoiceInstalmentUncheckedCreateNestedManyWithoutInvoiceInput;
} {
  const tax = new Prisma.Decimal(invoice.taxAmount ?? '0');
  const fees = new Prisma.Decimal(invoice.totalAmount)
    .minus(invoice.premiumAmount)
    .minus(tax);
  return {
    instalments: {
      create: {
        ...(invoice.organizationId
          ? { organizationId: invoice.organizationId }
          : {}),
        sequence: 1,
        amount: invoice.totalAmount,
        premiumAmount: invoice.premiumAmount,
        taxAmount: tax,
        feesAmount: fees,
        dueDate: invoice.dueDate,
        ...dates,
      },
    },
  };
}
