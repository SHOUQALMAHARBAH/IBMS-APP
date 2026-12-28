import type { Prisma } from '@ibms/db';

/**
 * Module 7 item 5 — an invoice has at least one instalment and they add up to it; the database refuses
 * any other. For a fixture that writes an invoice straight in: the whole of it in one instalment.
 * Spread it into the row's `data`, and read the id back with `include: { instalments: true }`.
 */
export function paidAtOnce(
  invoice: {
    organizationId?: string;
    premiumAmount: string;
    totalAmount: string;
    dueDate: Date;
  },
  dates: { collectedAt?: Date; reconciledAt?: Date; remittedAt?: Date } = {},
): {
  instalments: Prisma.InvoiceInstalmentUncheckedCreateNestedManyWithoutInvoiceInput;
} {
  return {
    instalments: {
      create: {
        ...(invoice.organizationId
          ? { organizationId: invoice.organizationId }
          : {}),
        sequence: 1,
        amount: invoice.totalAmount,
        premiumAmount: invoice.premiumAmount,
        dueDate: invoice.dueDate,
        ...dates,
      },
    },
  };
}
