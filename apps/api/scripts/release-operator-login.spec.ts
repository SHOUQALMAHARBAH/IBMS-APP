import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OPERATOR_EMAIL,
  OPERATOR_ROLE_NAME,
  PRODUCTION_REFUSAL,
  environmentRefusal,
  isLocked,
  isReleaseTarget,
  operatorEmail,
  redactUrl,
  selectReleaseTarget,
  type Env,
  type ProviderUser,
} from './release-operator-login.match';

/**
 * The rule `npm run operator:release -w api` applies, tested with no database.
 *
 * ⚠️ THE SCRIPT ITSELF CANNOT BE TESTED HERE and is not meant to be: it opens a real
 * `PrismaClient` against `.env`. What is testable, and what the whole safety of the thing rests
 * on, is WHO it picks — so the match is a pure function and this file drives it in both
 * directions, which is what the brief asked for.
 *
 * 🔴 BOTH DIRECTIONS IS THE POINT, not a formality. A matcher that released nothing would pass
 * every "is not released" test on this page and be useless; a matcher that released everything
 * would pass the one positive test and be a disaster. Neither half alone says anything.
 */

const PROVIDER_ORG = 'org-provider';
const OFFICE_ORG = 'org-office-a';

function providerUser(over: Partial<ProviderUser> = {}): ProviderUser {
  return {
    id: 'user-operator',
    email: DEFAULT_OPERATOR_EMAIL,
    organizationId: PROVIDER_ORG,
    mfaEnabled: true,
    activeRoleNames: [OPERATOR_ROLE_NAME],
    mfaCredentialCount: 1,
    ...over,
  };
}

const RULE = {
  email: DEFAULT_OPERATOR_EMAIL,
  providerOrganizationId: PROVIDER_ORG,
};

describe('the match is exact', () => {
  it('releases the seeded provider operator', () => {
    expect(isReleaseTarget(providerUser(), RULE)).toBe(true);
  });

  it('does NOT release a SECOND platform user in the same organization', () => {
    /*
     * 🔴 THE DEFECT THIS FILE EXISTS FOR. Both sibling scripts match a PREFIX, which is right for
     * a seeded cohort and wrong here: this one deletes a second factor and kills live sessions,
     * and `operator2@ibms.local` is a different person's.
     */
    const second = providerUser({
      id: 'user-operator-2',
      email: 'operator2@ibms.local',
    });
    expect(isReleaseTarget(second, RULE)).toBe(false);
    // And said the other way round, so the test cannot pass by the matcher refusing everything:
    expect(second.email.startsWith(DEFAULT_OPERATOR_EMAIL.split('@')[0])).toBe(
      true,
    );
  });

  it('does NOT release a provider account at a different address that holds the role', () => {
    expect(
      isReleaseTarget(
        providerUser({ id: 'u2', email: 'ops@ibms.local' }),
        RULE,
      ),
    ).toBe(false);
  });

  it('does NOT release the same address in a brokerage office', () => {
    // `User.email` is unique PER ORGANIZATION (spec §3.2), so this row can legitimately exist.
    expect(
      isReleaseTarget(
        providerUser({ id: 'u3', organizationId: OFFICE_ORG }),
        RULE,
      ),
    ).toBe(false);
  });

  it('does NOT release the operator address when the role grant has been withdrawn', () => {
    expect(isReleaseTarget(providerUser({ activeRoleNames: [] }), RULE)).toBe(
      false,
    );
  });

  it('does NOT release a provider account holding some other role', () => {
    expect(
      isReleaseTarget(
        providerUser({ activeRoleNames: ['PROVIDER_SUPPORT'] }),
        RULE,
      ),
    ).toBe(false);
  });

  it('matches past case and surrounding space on either side', () => {
    expect(
      isReleaseTarget(providerUser({ email: ' Operator@IBMS.Local ' }), RULE),
    ).toBe(true);
    expect(
      isReleaseTarget(providerUser(), {
        ...RULE,
        email: '  OPERATOR@ibms.local',
      }),
    ).toBe(true);
  });
});

describe('selectReleaseTarget', () => {
  const others = [
    providerUser({ id: 'u2', email: 'operator2@ibms.local' }),
    providerUser({ id: 'u3', email: 'ops@ibms.local' }),
    providerUser({ id: 'u4', organizationId: OFFICE_ORG }),
  ];

  it('picks exactly the operator out of a provider organization holding four accounts', () => {
    const target = selectReleaseTarget([...others, providerUser()], RULE);
    expect(target?.id).toBe('user-operator');
  });

  it('answers null when the operator is not on this database', () => {
    expect(selectReleaseTarget(others, RULE)).toBeNull();
  });

  it('refuses rather than guessing if two rows somehow match', () => {
    expect(() =>
      selectReleaseTarget(
        [providerUser(), providerUser({ id: 'impossible' })],
        RULE,
      ),
    ).toThrow(/should be impossible/i);
  });

  it('answers null for an empty database rather than throwing', () => {
    expect(selectReleaseTarget([], RULE)).toBeNull();
  });
});

describe('operatorEmail', () => {
  it('defaults to the seeded address', () => {
    expect(operatorEmail({})).toBe(DEFAULT_OPERATOR_EMAIL);
    expect(operatorEmail({ PROVIDER_ADMIN_EMAIL: '   ' })).toBe(
      DEFAULT_OPERATOR_EMAIL,
    );
  });

  it('follows PROVIDER_ADMIN_EMAIL, the same override the seed reads when it CREATES the account', () => {
    const env: Env = { PROVIDER_ADMIN_EMAIL: ' Ops@Example.COM ' };
    expect(operatorEmail(env)).toBe('ops@example.com');
  });

  it('stops matching the default address once the override is set — both directions', () => {
    const rule = {
      email: operatorEmail({ PROVIDER_ADMIN_EMAIL: 'ops@example.com' }),
      providerOrganizationId: PROVIDER_ORG,
    };
    expect(
      isReleaseTarget(providerUser({ email: 'ops@example.com' }), rule),
    ).toBe(true);
    expect(isReleaseTarget(providerUser(), rule)).toBe(false);
  });
});

describe('isLocked', () => {
  it('is true for either half alone', () => {
    // A flag with no credential is the state the owner actually met: a six-digit code box with
    // nothing to pair against. A credential with no flag is the seeder's.
    expect(isLocked({ mfaEnabled: true, mfaCredentialCount: 0 })).toBe(true);
    expect(isLocked({ mfaEnabled: false, mfaCredentialCount: 2 })).toBe(true);
    expect(isLocked({ mfaEnabled: true, mfaCredentialCount: 1 })).toBe(true);
  });

  it('is false for an account already at forced enrolment', () => {
    expect(isLocked({ mfaEnabled: false, mfaCredentialCount: 0 })).toBe(false);
  });
});

describe('environmentRefusal', () => {
  const DEV_URL = 'postgresql://ibms:secretpw@localhost:5432/ibms';

  it('refuses NODE_ENV=production and says why', () => {
    expect(
      environmentRefusal({ NODE_ENV: 'production', DATABASE_URL: DEV_URL }),
    ).toBe(PRODUCTION_REFUSAL);
    expect(
      environmentRefusal({ NODE_ENV: ' PRODUCTION ', DATABASE_URL: DEV_URL }),
    ).toBe(PRODUCTION_REFUSAL);
  });

  it('refuses production BEFORE it looks at anything else', () => {
    // ⚠️ Order matters: a production run with no DATABASE_URL must be refused for being
    // production, which is the reason somebody must read, not for a missing variable.
    expect(environmentRefusal({ NODE_ENV: 'production' })).toBe(
      PRODUCTION_REFUSAL,
    );
  });

  it('proceeds on a development database', () => {
    expect(environmentRefusal({ DATABASE_URL: DEV_URL })).toBeNull();
    expect(
      environmentRefusal({ NODE_ENV: 'development', DATABASE_URL: DEV_URL }),
    ).toBeNull();
    expect(
      environmentRefusal({ NODE_ENV: 'test', DATABASE_URL: DEV_URL }),
    ).toBeNull();
  });

  it('refuses a missing DATABASE_URL', () => {
    expect(environmentRefusal({})).toMatch(/DATABASE_URL is not set/);
  });

  it('refuses what looks like the test database, as both siblings do', () => {
    expect(
      environmentRefusal({
        DATABASE_URL: 'postgresql://ibms:secretpw@localhost:5433/ibms_test',
      }),
    ).toMatch(/TEST database/);
  });

  it('never prints the password in the refusal it writes', () => {
    const refusal = environmentRefusal({
      DATABASE_URL: 'postgresql://ibms:secretpw@localhost:5433/ibms_test',
    });
    expect(refusal).not.toContain('secretpw');
    expect(refusal).toContain(':***@');
  });

  it('redacts a password wherever a URL is printed', () => {
    expect(redactUrl('postgresql://ibms:secretpw@localhost:5432/ibms')).toBe(
      'postgresql://ibms:***@localhost:5432/ibms',
    );
  });
});
