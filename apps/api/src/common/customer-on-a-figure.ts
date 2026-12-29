/**
 * MODULE 11 item 4 — a figure keeps counting a customer whose file is blocked or erased, and names him
 * by his number alone: `#50` reads the same in both languages. Everybody else is his name.
 */
export const CUSTOMER_ON_A_FIGURE = {
  legalName: true,
  customerNumber: true,
  blockedOn: true,
  identityErasedAt: true,
} as const;

export function customerOnAFigure(customer: {
  legalName: string;
  customerNumber: number;
  blockedOn: Date | null;
  identityErasedAt: Date | null;
}): string {
  return customer.blockedOn === null && customer.identityErasedAt === null
    ? customer.legalName
    : `#${customer.customerNumber}`;
}
