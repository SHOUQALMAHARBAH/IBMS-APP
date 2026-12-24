import { it, expect } from 'vitest';
import { PrismaClient } from '@ibms/db';
import {
  OPERATOR_ROLE_NAME,
  NOTHING_TO_RELEASE,
  environmentRefusal,
  isLocked,
  operatorEmail,
  selectReleaseTarget,
  type ProviderUser,
} from './release-operator-login.match';

/**
 * Releases the PROVIDER OPERATOR from an authenticator entry nobody holds — the third and last
 * of these, and the one the other two cannot reach.
 *
 * ## THE GAP THIS CLOSES, IN `docs/first-run.md`'s OWN WORDS
 *
 * § 7 has carried it since 2026-10-26, stated plainly rather than hidden: «if you lose this
 * account's entry from your authenticator (a new phone, or a cleared app) no repair command
 * reaches it — `demo:release` matches `demo.` and `sample:release` matches `sample.`, and this
 * address is neither, and there is no reset-MFA screen anywhere in the product.»
 *
 * Every clause of that is true and measured. `release-demo-logins.script.ts` filters
 * `email startsWith 'demo.' endsWith '.ibms.internal'`; `release-sample-logins.script.ts` filters
 * `sample.*@ibms.internal`. Run either against a database where only the operator is locked and
 * it reports its own cheerful "no account is locked" and changes nothing — a clean result from a
 * tool that never looked at the row in question. That is the sample script's own recorded lesson,
 * arriving a third time.
 *
 * ⛔ AND THE PASSWORD IS NOT THE PROBLEM AND IS NOT TOUCHED. `/forgot-password` already works for
 * this address — `forgotPassword` resolves it unscoped, so a PROVIDER user is found exactly like
 * an office user — and the seed says so in its own output. What has no path is the SECOND factor,
 * and this script is that path and nothing more.
 *
 * ## WHAT IT DOES
 *
 *   1. Deletes the operator's `MfaCredential` rows and sets `mfaEnabled = false`, so the next
 *      sign-in lands on the ordinary FORCED-ENROLMENT step and the owner pairs her own app. ⛔ Not
 *      a bypass: `PLATFORM_OPERATOR` carries `requiresMfaAlways`, and that is untouched — the
 *      account comes back under MFA the moment she finishes pairing.
 *   2. Revokes every live session, and the refresh tokens behind them.
 *   3. Writes ONE audit row saying what was released and when.
 *
 * ⛔ `mustChangePassword` is left alone, for the reason both siblings give: it is a legitimate
 * state an administrator may have set deliberately, and clearing it would quietly undo that.
 * ⛔ `mfaEnrolledAt` and `mfaMethod` are left alone too — they are the record that an enrolment
 * once happened, which is exactly the fact this run is about and the last thing to erase.
 *
 * ## WHY THE SESSIONS GO WITH THE CREDENTIAL
 *
 * Because a live session is the thing an MFA prompt stands in front of. Leaving one open would
 * mean the release removed the lock AND left whatever was already inside still inside — on an
 * account whose second factor is, by the premise of this script, in somebody else's hands or in
 * a bin. ⚠️ The refresh tokens go with them for the same reason and because every paired site in
 * `auth.service.ts` revokes both: a refresh token outliving its session is a second door.
 *
 * ⚠️ Measured on dev 2026-10-26 and recorded in `docs/first-run.md` § 7: this account has FIVE
 * sessions, all from this machine. So the count this prints will not be zero, and that is not a
 * finding.
 *
 * ## WHY THE AUDIT ROW IS AN `UPDATE` AND NOT A NEW `AuditAction`
 *
 * 🔴 This repository's own rule, written on `DISCARD`, `DEACTIVATE` and `TRANSFER`, is that an act
 * which «an update cannot be told apart from» earns its own action. By that rule this one would
 * too — a filtered trail cannot tell an MFA release from a change of name.
 *
 * ⛔ It does not get one, and the reason is not cost. A new member of `AuditAction` must appear in
 * the generated enum, in `apps/web/lib/audit-trail/audit-trail-api.ts`'s mirrored union (which
 * `packages/db/prisma/audit-action-parity.spec.ts` refuses to let drift), in `enum-labels.ts`'s
 * TOTAL `satisfies` map, and therefore as an ARABIC AND ENGLISH LABEL in
 * `lib/i18n/translations/enums.ts`. A label on an audit screen is not a refusal and not an error
 * — it is a word a reader reads — and decision 180 ruling 1 hands the engineer refusals and
 * errors, nothing else. ⟶ So the act is recorded under an existing action and the AMBIGUITY is
 * answered inside the row instead: `afterValue.releasedBy` names this command, which no rename
 * carries.
 *
 * ⚠️ And the actor is the operator's own id, because `AuditLogEntry.userId` is NOT nullable and
 * there is no authenticated actor in a maintenance script. The system service account is not a
 * substitute — it lives in the DEFAULT office, and pointing a PROVIDER row at it would put one
 * organization's id beside another's user. `actorRoleIds`/`actorRoleNames` are left EMPTY, which
 * the schema's own docblock calls meaningful rather than missing: «a scheduled sweep, a seed … held
 * no role».
 *
 * ⛔ No secret and no label reaches the row. `secretEnc` is the whole point of the deleted rows and
 * `MfaCredential.label` can carry a device name somebody typed; `AuditLogEntry` cannot be edited
 * or deleted by anyone, ever, so what goes in is a COUNT and a TYPE and nothing a person supplied.
 *
 * ## SAFETY
 *
 * ⛔ Refuses outright when `NODE_ENV=production`, and says why. ⛔ Refuses a `DATABASE_URL` that
 * looks like the test database, as both siblings do. ⛔ Touches no password, on any row, ever.
 * ⚠️ Idempotent: a second run finds the account already at forced enrolment and prints
 * «Nothing to release».
 *
 * Usage:  npm run operator:release -w api
 */

it('releases the provider operator from an authenticator nobody holds', async () => {
  const refusal = environmentRefusal(process.env);
  // `expect` rather than `throw`, matching both siblings: vitest prints the message as the
  // failure itself, so the reason is the first thing on the screen rather than a stack trace.
  expect(refusal, refusal ?? '').toBeNull();

  const email = operatorEmail(process.env);
  const prisma = new PrismaClient();
  try {
    /*
     * Exactly one PROVIDER organization may exist — held by the partial unique
     * `Organization_one_provider`, not by service code — so `findFirst` here is exact rather than
     * arbitrary. `remove-custom-provider-role.script.ts` resolves it the same way.
     */
    const provider = await prisma.organization.findFirst({
      where: { type: 'PROVIDER' },
      select: { id: true, subdomain: true },
    });
    if (!provider) {
      console.log(
        `${NOTHING_TO_RELEASE}: this database has no PROVIDER organization, so the provider ` +
          'operator does not exist on it. Run `npm run db:seed` if that is unexpected.',
      );
      return;
    }

    /*
     * THE WHOLE provider organization is read and the rule is applied in TypeScript — see
     * `release-operator-login.match.ts` for why there is no second copy of the match as a Prisma
     * `where`. ⚠️ The set is ONE organization's user list — the seed creates a single account in
     * it and `/settings/users` is the only thing that adds another — and the run PRINTS how many
     * it read, so the size is reported rather than assumed by whoever runs it.
     */
    const rows = await prisma.user.findMany({
      where: { organizationId: provider.id },
      select: {
        id: true,
        email: true,
        organizationId: true,
        mfaEnabled: true,
        roles: {
          where: { revokedAt: null },
          select: { role: { select: { name: true } } },
        },
      },
      orderBy: { email: 'asc' },
    });

    const credentialCounts = new Map(
      (
        await prisma.mfaCredential.groupBy({
          by: ['userId'],
          where: { userId: { in: rows.map((r) => r.id) } },
          _count: { _all: true },
        })
      ).map((group) => [group.userId, group._count._all]),
    );

    const users: ProviderUser[] = rows.map((row) => ({
      id: row.id,
      email: row.email,
      organizationId: row.organizationId,
      mfaEnabled: row.mfaEnabled,
      activeRoleNames: row.roles.map((assignment) => assignment.role.name),
      mfaCredentialCount: credentialCounts.get(row.id) ?? 0,
    }));

    const target = selectReleaseTarget(users, {
      email,
      providerOrganizationId: provider.id,
    });

    if (!target) {
      console.log(
        `${NOTHING_TO_RELEASE}: no account in the provider organization (${provider.subdomain}) ` +
          `is ${email} holding ${OPERATOR_ROLE_NAME}. ` +
          `${users.length} provider account(s) read, none matched, nothing was changed. ` +
          'If the seed used a different address, set PROVIDER_ADMIN_EMAIL and run this again.',
      );
      return;
    }

    /*
     * ⚠️ THE OTHER PROVIDER ACCOUNTS ARE NAMED, not silently skipped. A run that says «released 1»
     * and nothing else cannot be told apart from a run that matched the wrong row — and the one
     * thing a reader of this output wants to know is that their colleague's second factor is
     * still where they left it.
     */
    const untouched = users.filter((user) => user.id !== target.id);
    console.log(
      `${users.length} provider account(s) read. ` +
        (untouched.length === 0
          ? `${target.email} is the only one, so there is nothing this run could have reached by mistake.`
          : `${untouched.length} are NOT touched by this run: ` +
            untouched
              .map(
                (u) =>
                  `${u.email} (mfaEnabled=${u.mfaEnabled}, credentials=${u.mfaCredentialCount})`,
              )
              .join(', ')),
    );

    if (!isLocked(target)) {
      console.log(
        `${NOTHING_TO_RELEASE}: ${target.email} is already at the ordinary forced-enrolment step ` +
          '(mfaEnabled=false, 0 credentials), which is where a person pairs their own ' +
          'authenticator. Sign in with the password and the app will ask you to pair.',
      );
      return;
    }

    const credentials = await prisma.mfaCredential.findMany({
      where: { userId: target.id },
      select: { id: true, type: true, createdAt: true, lastUsedAt: true },
      orderBy: { createdAt: 'asc' },
    });
    const liveSessions = await prisma.userSession.count({
      where: { userId: target.id, revokedAt: null },
    });

    console.log(
      `Releasing ${target.email} in the provider organization (${provider.subdomain}): ` +
        `mfaEnabled=${target.mfaEnabled}, ${credentials.length} credential(s), ` +
        `${liveSessions} live session(s).`,
    );
    for (const credential of credentials) {
      console.log(
        `  ${credential.type} enrolled ${credential.createdAt.toISOString()}, ` +
          `last used ${credential.lastUsedAt?.toISOString() ?? 'never'}`,
      );
    }

    const releasedAt = new Date();
    const written = await prisma.$transaction(async (tx) => {
      const removed = await tx.mfaCredential.deleteMany({
        where: { userId: target.id },
      });

      /*
       * 🔴 EVERY FIELD THE MATCH VALIDATED IS RE-ASSERTED IN THE `where`, which is
       * `meta/lex/race-safe-invariants.md`'s rule and not decoration: the rows were read a moment
       * ago and nothing holds them. If the grant were withdrawn between the read and here, this
       * updates NOTHING and the count below says so.
       */
      const updated = await tx.user.updateMany({
        where: {
          id: target.id,
          email: target.email,
          organizationId: provider.id,
          roles: {
            some: {
              revokedAt: null,
              role: { name: OPERATOR_ROLE_NAME, organizationId: provider.id },
            },
          },
        },
        // ⛔ `passwordHash` is not here and never will be. ⛔ Nor is `mustChangePassword`,
        // ⛔ nor `mfaEnrolledAt`/`mfaMethod` — see this file's header for each.
        data: { mfaEnabled: false },
      });
      if (updated.count !== 1) {
        throw new Error(
          `the account stopped matching between the read and the write (${updated.count} rows ` +
            'updated, expected 1). The transaction is rolled back and nothing changed — look at ' +
            'the role assignment before running this again.',
        );
      }

      const sessions = await tx.userSession.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: releasedAt, revokedReason: 'admin_revoked' },
      });
      const tokens = await tx.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: releasedAt },
      });

      await tx.auditLogEntry.create({
        data: {
          // Supplied by hand because this client carries no tenant extension and the column's
          // database default was dropped in migration 20260927100000.
          organizationId: provider.id,
          userId: target.id,
          action: 'UPDATE',
          entityType: 'User',
          entityId: target.id,
          beforeValue: {
            mfaEnabled: target.mfaEnabled,
            mfaCredentials: credentials.length,
            mfaCredentialTypes: credentials.map((c) => c.type),
            liveSessions,
          },
          afterValue: {
            mfaEnabled: false,
            mfaCredentials: 0,
            mfaCredentialsDeleted: removed.count,
            sessionsRevoked: sessions.count,
            refreshTokensRevoked: tokens.count,
            passwordTouched: false,
            releasedBy: 'npm run operator:release -w api',
            releasedAt: releasedAt.toISOString(),
          },
          actorRoleIds: [],
          actorRoleNames: [],
        },
      });

      return {
        credentials: removed.count,
        sessions: sessions.count,
        tokens: tokens.count,
      };
    });

    /*
     * Re-read rather than trust the writes — the post-condition both siblings learned to add,
     * after a run that stranded sixteen accounts reported «0 failures».
     */
    const after = await prisma.user.findUnique({
      where: { id: target.id },
      select: {
        mfaEnabled: true,
        _count: { select: { mfaCredentials: true } },
      },
    });
    expect(
      {
        mfaEnabled: after?.mfaEnabled,
        credentials: after?._count.mfaCredentials,
      },
      'the provider operator is still behind a prompt nobody can answer after the release ran',
    ).toEqual({ mfaEnabled: false, credentials: 0 });
    const stillLive = await prisma.userSession.count({
      where: { userId: target.id, revokedAt: null },
    });
    expect(stillLive, 'a session survived the release').toBe(0);

    console.log(
      `Done: ${written.credentials} credential(s) deleted, ${written.sessions} session(s) and ` +
        `${written.tokens} refresh token(s) revoked, audit row written at ` +
        `${releasedAt.toISOString()}. No password was read or changed. ` +
        `Sign in as ${target.email} and the app will ask you to pair an authenticator.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}, 120_000);
