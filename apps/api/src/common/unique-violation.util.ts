import { Prisma } from '@ibms/db';

/** A write a unique index refused: somebody was first. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
