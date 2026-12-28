/**
 * Kept in sync with `packages/db/prisma/seed.ts`'s `SYSTEM_ACCOUNT_EMAIL`.
 * Every Organization gets its own row under this address — the account is
 * tenant-scoped like any other `User`, so "the system account" is really
 * "this office's system account".
 */
export const SYSTEM_ACCOUNT_EMAIL = 'system@ibms.internal';

/** The office's own service account: it holds no role and cannot sign in. */
export const SYSTEM_ACCOUNT = {
  fullName: 'حساب النظام (المهام التلقائية)',
  email: SYSTEM_ACCOUNT_EMAIL,
  passwordHash: 'disabled-service-account-no-password-login',
  isActive: false,
} as const;

/** `where` for a list, a picker or a count of PEOPLE: every account but the office's own. */
export const PEOPLE_ONLY = { email: { not: SYSTEM_ACCOUNT_EMAIL } } as const;
