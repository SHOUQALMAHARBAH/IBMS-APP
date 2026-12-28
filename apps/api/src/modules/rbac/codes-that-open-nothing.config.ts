/**
 * OWNER DECISION 236 (M12/30) — «الصلاحية التي لا تفتح شيئاً تُحذَف من شاشة الأدوار».
 *
 * The codes `GET /rbac/permissions` does not offer, because granting or withdrawing one changes
 * nothing. They are hidden, not deleted: an old role's grant and an old audit row still name them,
 * and a role that holds one keeps it when it is edited.
 *
 * Two populations, each held by a test:
 *   - read by nothing at all — `permission-enforcement.inventory.spec.ts` (packages/db) compares;
 *   - read only by a claims route module 10 closed for good, which writes nothing and answers its
 *     closure to everybody — `codes-that-open-nothing.config.spec.ts` compares.
 */
export const CODES_READ_BY_NOTHING: readonly string[] = [
  'claim.delete',
  'refund.raise',
  'commission-reversal.create',
];

export const CODES_OF_CLOSED_ROUTES: readonly string[] = [
  'claim.assess',
  'claim.settle.approve',
  'claim.settle.second-approve',
];

const HIDDEN: ReadonlySet<string> = new Set([
  ...CODES_READ_BY_NOTHING,
  ...CODES_OF_CLOSED_ROUTES,
]);

export function opensNothing(code: string): boolean {
  return HIDDEN.has(code);
}
