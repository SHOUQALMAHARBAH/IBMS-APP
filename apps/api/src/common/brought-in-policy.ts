import type { Prisma } from '@ibms/db';

/**
 * A policy the office held before the system (decision 213/2) is in its book and in every figure of what is in
 * force. It was not sold, issued or billed here, so a figure of new business or of an employee's work leaves it out.
 */
export const soldInTheSystem = {
  source: { not: 'BROUGHT_IN' },
} as const satisfies Prisma.PolicyWhereInput;
