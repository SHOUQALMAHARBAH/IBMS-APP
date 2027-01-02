import type { Prisma } from '@ibms/db';

/**
 * A policy the office held before the system (decision 213/2) is in its book and in every figure of what is in
 * force. It was not sold, issued or billed here, so a figure of new business or of an employee's work leaves it out.
 */
export const soldInTheSystem = {
  source: { not: 'BROUGHT_IN' },
} as const satisfies Prisma.PolicyWhereInput;

/** It came from the import file, which says nothing of the cover, and nobody has written it since. */
export const awaitsItsCover = (policy: {
  source: string;
  status: string;
  coverCorrectedAt: Date | null;
}): boolean =>
  policy.source === 'BROUGHT_IN' &&
  policy.status === 'ACTIVE' &&
  policy.coverCorrectedAt === null;
