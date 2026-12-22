/**
 * WHO `npm run operator:release -w api` may touch, and WHEN IT MAY RUN AT ALL — the whole rule,
 * as pure functions with no database and no `vitest` import.
 *
 * ## WHY THIS IS A SEPARATE FILE FROM THE SCRIPT
 *
 * `release-operator-login.script.ts` ends in an `it()` that opens a real `PrismaClient` against
 * whatever `.env` points at. A spec importing THAT to test the matcher would register the live
 * run inside `npm run test -w api` — the exact accident `apps/api/vitest.config.ts` keeps out by
 * including `scripts/**\/*.spec.ts` and nothing else. So the rule lives here, the script imports
 * it, and `release-operator-login.spec.ts` tests it in CI with no database in sight.
 *
 * ⛔ And there is ONE implementation of the match, not two. The script does not carry a Prisma
 * `where` clause that says the same thing in SQL — it reads the provider organization's users
 * (a set measured in single digits) and filters them THROUGH `isReleaseTarget`. A second
 * expression of the same rule is a second thing to keep right, and the one that drifts is always
 * the one no test opens.
 *
 * ## WHAT «EXACT» MEANS HERE, AND WHY IT IS THREE CONJUNCTS AND NOT ONE
 *
 * The sibling releases match a SHAPE — `demo.*@*.ibms.internal`, `sample.*@ibms.internal` — which
 * is right for them: they exist to release a whole seeded cohort, and a future member of it
 * should be picked up without editing anything.
 *
 * 🔴 THIS ONE IS THE OPPOSITE, and a prefix match would be a defect. It releases ONE account, and
 * everything it does to that account — deleting its MFA credentials, killing its live sessions —
 * is a thing that must not happen to anybody else by accident. `operator2@ibms.local`, created
 * tomorrow in the same organization with the same role, is a DIFFERENT person's second factor.
 *
 * So all three must hold, and each one refuses a different near-miss:
 *
 *   * the address, compared whole — refuses a second platform user;
 *   * the PROVIDER organization — refuses an office that happens to employ the same address
 *     (`User.email` is unique PER ORGANIZATION, not globally; spec §3.2 says so on purpose);
 *   * an unrevoked `PLATFORM_OPERATOR` assignment — refuses a provider account that is not the
 *     operator, and refuses one whose grant has been withdrawn.
 *
 * ⚠️ Case and surrounding space are normalised on BOTH sides, because one side is an environment
 * variable a human types (`PROVIDER_ADMIN_EMAIL`) and the other is a stored row. That is not a
 * loosening: `operator@ibms.local` and `operator2@ibms.local` differ in neither.
 *
 * ⚠️ And `Role.status` is deliberately NOT in the conjunction, which is the one place this file
 * departs from `docs/office-scoped-rbac.md` constraint 3. That rule governs queries that DECIDE
 * ACCESS — a retired role must grant nothing. This query decides IDENTITY: if somebody retires
 * the role, the operator is still the operator and still locked out, and a release that refused
 * to run because of it would be a second lockout on top of the first.
 */

/** The one role the provider organization has. Seeded by `ensureProviderOrganization()`. */
export const OPERATOR_ROLE_NAME = 'PLATFORM_OPERATOR';

/**
 * The seeded address. ⚠️ Kept identical to `packages/db/prisma/seed.ts`'s own default rather than
 * imported from it: that file runs the whole seed on import, and this one must stay inert.
 */
export const DEFAULT_OPERATOR_EMAIL = 'operator@ibms.local';

export type Env = Record<string, string | undefined>;

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** `PROVIDER_ADMIN_EMAIL` overrides the default — the same override `seed.ts` reads when it
 *  CREATES the account, so a database seeded with a different address is still reachable. */
export function operatorEmail(env: Env): string {
  const configured = (env.PROVIDER_ADMIN_EMAIL ?? '').trim();
  return normaliseEmail(
    configured.length > 0 ? configured : DEFAULT_OPERATOR_EMAIL,
  );
}

/** One row of the provider organization's user list, reduced to what the rule reads. */
export interface ProviderUser {
  id: string;
  email: string;
  organizationId: string;
  mfaEnabled: boolean;
  /** Role names from assignments with `revokedAt = null`. A withdrawn grant is not held. */
  activeRoleNames: readonly string[];
  mfaCredentialCount: number;
}

export interface ReleaseRule {
  email: string;
  providerOrganizationId: string;
}

export function isReleaseTarget(
  user: ProviderUser,
  rule: ReleaseRule,
): boolean {
  return (
    normaliseEmail(user.email) === normaliseEmail(rule.email) &&
    user.organizationId === rule.providerOrganizationId &&
    user.activeRoleNames.includes(OPERATOR_ROLE_NAME)
  );
}

/**
 * The single target, or `null` when the account is not on this database.
 *
 * ⛔ Two matches THROWS rather than picking one. It cannot happen — `User` carries
 * `@@unique([organizationId, email])` — so if it ever does, the assumption this script is built
 * on is wrong and the right answer is to stop, not to guess which of them is the operator.
 */
export function selectReleaseTarget(
  users: readonly ProviderUser[],
  rule: ReleaseRule,
): ProviderUser | null {
  const matched = users.filter((user) => isReleaseTarget(user, rule));
  if (matched.length > 1) {
    throw new Error(
      `${matched.length} accounts in the provider organization match ${rule.email} and hold ` +
        `${OPERATOR_ROLE_NAME}: ${matched.map((u) => u.id).join(', ')}. That should be impossible ` +
        '(User is unique per organization+email), so nothing was released — look before running again.',
    );
  }
  return matched[0] ?? null;
}

/**
 * «Locked» is EITHER half being set, for the reason `release-sample-logins.script.ts` gives: a
 * credential with no flag, or a flag with no credential, both leave somebody facing a prompt they
 * cannot answer. The second half is not hypothetical — `docs/first-run.md` § For whoever
 * maintains this records the owner meeting exactly that: `mfaEnabled` true, zero credentials, and
 * a six-digit code box with no QR and nothing to pair against.
 */
export function isLocked(
  user: Pick<ProviderUser, 'mfaEnabled' | 'mfaCredentialCount'>,
): boolean {
  return user.mfaEnabled || user.mfaCredentialCount > 0;
}

/** The password is stripped from any URL this script prints. Standing rule: no credential is
 *  printed, and a refusal that quotes `DATABASE_URL` whole is a credential in a scrollback. */
export function redactUrl(url: string): string {
  return url.replace(/:[^:@]*@/, ':***@');
}

export const PRODUCTION_REFUSAL =
  'NODE_ENV=production — operator:release will NOT run. It deletes a second factor and kills ' +
  'live sessions, which on a production database is an account takeover with a helpful name. ' +
  'A production operator who has lost their authenticator is an administrative decision, not a ' +
  'script.';

/**
 * Everything that must be true before a single row is read, in the order a reader would check it.
 * Returns the refusal sentence, or `null` to proceed.
 *
 * ⚠️ The test-database clause is inherited from both siblings and for their reason: the api e2e
 * suite lives in `ibms_test`, and clearing MFA under a running suite produces failures nobody can
 * explain. It is a SECOND guard, not the one the brief asked for — production is first because it
 * is the one whose cost is unrecoverable.
 */
export function environmentRefusal(env: Env): string | null {
  if ((env.NODE_ENV ?? '').trim().toLowerCase() === 'production') {
    return PRODUCTION_REFUSAL;
  }
  const url = (env.DATABASE_URL ?? '').trim();
  if (url.length === 0) {
    return 'DATABASE_URL is not set; run this through `npm run operator:release -w api`, which loads .env.';
  }
  if (/ibms_test/.test(url) || /_test(\?|$)/.test(url)) {
    return (
      `DATABASE_URL points at what looks like the TEST database (${redactUrl(url)}). This script ` +
      'is for the dev database — run it through the api workspace script, which loads .env.'
    );
  }
  return null;
}

/** The exact words the brief asked for when there is nothing to do. */
export const NOTHING_TO_RELEASE = 'Nothing to release';
