import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { OrganizationStandingService } from './organization-standing.service';
import {
  ORGANIZATION_STANDING_REASON_MIN_LENGTH,
  actWouldChangeNothing,
  organizationMayBeEntered,
  statusAfter,
} from './organization-standing.config';

/**
 * 🔴 OWNER DECISION 168 — «تعطيل» AND «إعادة تفعيل», AND THE GUARD THAT CAME FIRST.
 *
 * Her ruling is in two halves and the SECOND is the one that was already half-built:
 *
 *   * the ACT — the platform operator deactivates an office or an insurance company, or puts it
 *     back; no deletion, a written reason, audited;
 *   * the EFFECT — a deactivated office cannot be entered.
 *
 * ⚠️ The effect was UNBUILT. `OrgStatus` has existed since the multi-tenancy work with
 * `schema.prisma` saying SUSPENDED «blocks login», and measured at message 56 §2 and again here:
 * zero writers outside the seed, zero routes, and no sign-in gate. Shipping the two buttons
 * without the gate would have given the operator a control that changed a column and nothing else,
 * which is why the guard is built first and tested first.
 */

const REPO = join(__dirname, '..', '..', '..', '..', '..');

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p);
}

describe('the predicate', () => {
  it('ACTIVE may be entered; SUSPENDED and DEACTIVATED may not', () => {
    expect(organizationMayBeEntered('ACTIVE')).toBe(true);
    expect(organizationMayBeEntered('SUSPENDED')).toBe(false);
    expect(organizationMayBeEntered('DEACTIVATED')).toBe(false);
  });

  it('⛔ an act moves to DEACTIVATED or ACTIVE, and never to SUSPENDED', () => {
    /*
     * The two differ in `schema.prisma`'s own words — SUSPENDED is «e.g. non-payment», DEACTIVATED
     * is «has left the platform» — and her ruling is about taking an office off the platform.
     * SUSPENDED stays unreachable by any route, which is honest: nothing in this product bills
     * anybody, so there is no act that would set it.
     */
    expect(statusAfter('DEACTIVATE')).toBe('DEACTIVATED');
    expect(statusAfter('REACTIVATE')).toBe('ACTIVE');
  });

  it('and a no-op is recognised in both directions', () => {
    expect(actWouldChangeNothing('DEACTIVATED', 'DEACTIVATE')).toBe(true);
    expect(actWouldChangeNothing('ACTIVE', 'DEACTIVATE')).toBe(false);
    expect(actWouldChangeNothing('ACTIVE', 'REACTIVATE')).toBe(true);
    expect(actWouldChangeNothing('DEACTIVATED', 'REACTIVATE')).toBe(false);
    // ⚠️ SUSPENDED is a no-op for NEITHER act — it is not the target of either, so both would
    // change it. That is right, and it is the case a two-branch boolean would get wrong.
    expect(actWouldChangeNothing('SUSPENDED', 'DEACTIVATE')).toBe(false);
    expect(actWouldChangeNothing('SUSPENDED', 'REACTIVATE')).toBe(false);
  });

  it('and the ten-character floor is the one number, not a second copy', () => {
    expect(ORGANIZATION_STANDING_REASON_MIN_LENGTH).toBe(10);
    const dto = stripComments(
      readFileSync(
        join(__dirname, 'dto', 'organization-standing.dto.ts'),
        'utf8',
      ),
    );
    // The DTO must READ the constant rather than write 10 — the same shape the combined-duty
    // declaration and the screening clearance use.
    expect(dto).toContain('ORGANIZATION_STANDING_REASON_MIN_LENGTH');
    expect(dto).not.toMatch(/Length\(\s*10\s*,/);
  });
});

describe('🔴 the guard, which is the half her ruling depends on', () => {
  it('login refuses a user of a deactivated organization, AFTER the password', () => {
    /*
     * ⚠️ READ FROM SOURCE, and the ORDER is the assertion. A check placed before the password
     * would answer «this office is deactivated» to anybody who can guess an email address,
     * turning the sign-in screen into a way to enumerate which offices have left the platform.
     */
    const src = stripComments(
      readFileSync(
        join(
          REPO,
          'apps',
          'api',
          'src',
          'modules',
          'auth',
          'services',
          'auth.service.ts',
        ),
        'utf8',
      ),
    );
    const passwordCheck = src.indexOf('const passwordOk = await');
    const orgCheck = src.indexOf(
      'assertOrganizationMayBeEntered(user.organizationId)',
    );
    // Both present — an ordering assertion is no assertion until both sides are known present,
    // because `indexOf` returns −1 and −1 is less than everything.
    expect(passwordCheck).toBeGreaterThan(-1);
    expect(orgCheck).toBeGreaterThan(-1);
    expect(orgCheck).toBeGreaterThan(passwordCheck);
  });

  it('🔴 and an OPEN session is refused on its next request, and revoked', () => {
    /*
     * The half that is easy to leave out and the one that matters. A gate on `login` alone takes
     * effect only for people who happen to be signed out; anybody working at the moment the
     * deactivation lands keeps working for up to twelve hours — the absolute session ceiling.
     */
    const src = stripComments(
      readFileSync(
        join(
          REPO,
          'apps',
          'api',
          'src',
          'modules',
          'auth',
          'services',
          'session.service.ts',
        ),
        'utf8',
      ),
    );
    const at = src.indexOf('organizationMayBeEntered(organization.status)');
    expect(at).toBeGreaterThan(-1);
    // And the session is REVOKED, not merely refused: a row left live is a row a resume path
    // could accept.
    const block = src.slice(at, at + 400);
    expect(block).toContain('revoke(sessionId');
    expect(block).toContain('OrganizationNotActiveException');
    // It runs INSIDE validateAndTouch, which is every authenticated request.
    expect(src.indexOf('async validateAndTouch')).toBeLessThan(at);
  });
});

describe('the act', () => {
  function build(
    target: {
      id: string;
      legalName: string;
      type: string;
      status: string;
    } | null,
    callerType = 'PROVIDER',
  ) {
    const organization = {
      findUnique: vi.fn(({ select }: { select: Record<string, boolean> }) =>
        Promise.resolve(
          'type' in select && Object.keys(select).length === 1
            ? { type: callerType }
            : target,
        ),
      ),
      update: vi.fn(({ data }: { data: { status: string } }) =>
        Promise.resolve({ ...target, status: data.status }),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new OrganizationStandingService(
      { client: { organization } } as never,
      audit as never,
      { runAs: (_id: string, act: () => unknown) => act() } as never,
    );
    return { service, audit, organization };
  }

  const OFFICE = {
    id: 'org-1',
    legalName: 'Demo Brokerage',
    type: 'BROKERAGE_OFFICE',
    status: 'ACTIVE',
  };

  it('deactivates an office and records BOTH sides plus the reason', async () => {
    const { service, audit } = build(OFFICE);
    const out = await service.setStanding(
      { id: 'u-1', organizationId: 'provider-1' },
      'org-1',
      'BROKERAGE_OFFICE',
      'DEACTIVATE',
      { reason: 'Left the platform on 30 November.' },
    );
    expect(out.status).toBe('DEACTIVATED');
    const row = audit.record.mock.calls[0][0] as Record<string, unknown>;
    expect(row.action).toBe('DEACTIVATE');
    expect(row.entityType).toBe('Organization');
    // ⚠️ BOTH sides: a row saying only «now DEACTIVATED» cannot tell a first deactivation from a
    // reactivation reversed an hour later.
    expect(row.beforeValue).toEqual({ status: 'ACTIVE' });
    expect(row.afterValue).toMatchObject({
      status: 'DEACTIVATED',
      reason: 'Left the platform on 30 November.',
    });
  });

  it('⛔ and NOTHING is deleted — the act is an update of one column', async () => {
    const { service, organization } = build(OFFICE);
    await service.setStanding(
      { id: 'u-1', organizationId: 'provider-1' },
      'org-1',
      'BROKERAGE_OFFICE',
      'DEACTIVATE',
      { reason: 'Left the platform.' },
    );
    expect(organization.update).toHaveBeenCalledTimes(1);
    expect(
      (organization.update.mock.calls[0][0] as { data: unknown }).data,
    ).toEqual({ status: 'DEACTIVATED' });
    // Her ruling is «لا حذف». There is no delete on this client at all, which is what the
    // assertion is actually about.
    expect('delete' in organization).toBe(false);
  });

  it('refuses an id that is not an organization', async () => {
    const { service } = build(null);
    await expect(
      service.setStanding(
        { id: 'u-1', organizationId: 'provider-1' },
        'nope',
        'BROKERAGE_OFFICE',
        'DEACTIVATE',
        { reason: 'Left the platform.' },
      ),
    ).rejects.toThrow(/is registered on the platform/);
  });

  it('🔴 refuses an insurance company reached through the OFFICE route', async () => {
    // Without this an operator could take a company off the platform through a route named for
    // offices, and the audit row would say «brokerage office» about something that is not one.
    const { service } = build({ ...OFFICE, type: 'INSURANCE_COMPANY' });
    await expect(
      service.setStanding(
        { id: 'u-1', organizationId: 'provider-1' },
        'org-1',
        'BROKERAGE_OFFICE',
        'DEACTIVATE',
        { reason: 'Left the platform.' },
      ),
    ).rejects.toThrow(/PROVIDER_ORGANIZATION_WRONG_TYPE|different kind/);
  });

  it('⚠️ refuses a no-op rather than swallowing it, and writes no audit row', async () => {
    const { service, audit } = build({ ...OFFICE, status: 'DEACTIVATED' });
    await expect(
      service.setStanding(
        { id: 'u-1', organizationId: 'provider-1' },
        'org-1',
        'BROKERAGE_OFFICE',
        'DEACTIVATE',
        { reason: 'Left the platform.' },
      ),
    ).rejects.toThrow(/ALREADY_DEACTIVATED|already deactivated/);
    // The half that matters: no second reason lands on an append-only trail for something that
    // did not happen.
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('⛔ refuses a caller that is not the provider, before reading the target', async () => {
    const { service, organization } = build(OFFICE, 'BROKERAGE_OFFICE');
    await expect(
      service.setStanding(
        { id: 'u-1', organizationId: 'office-9' },
        'org-1',
        'BROKERAGE_OFFICE',
        'DEACTIVATE',
        { reason: 'Left the platform.' },
      ),
    ).rejects.toThrow(/PROVIDER_ONLY_ACT|platform provider/);
    // One read — the caller's own type — and nothing about the target. A permission code granted
    // by mistake inside an office must not even learn whether an id exists.
    expect(organization.findUnique).toHaveBeenCalledTimes(1);
    expect(organization.update).not.toHaveBeenCalled();
  });

  it('reactivates, and records the opposite action', async () => {
    const { service, audit } = build({ ...OFFICE, status: 'DEACTIVATED' });
    const out = await service.setStanding(
      { id: 'u-1', organizationId: 'provider-1' },
      'org-1',
      'BROKERAGE_OFFICE',
      'REACTIVATE',
      { reason: 'Came back to the platform.' },
    );
    expect(out.status).toBe('ACTIVE');
    expect(
      (audit.record.mock.calls[0][0] as Record<string, unknown>).action,
    ).toBe('REACTIVATE');
  });
});

describe('⛔ who holds the code, and who must not', () => {
  const SEED = readFileSync(
    join(REPO, 'packages', 'db', 'prisma', 'seed-data', 'permissions.ts'),
    'utf8',
  );

  it('🔴 no OFFICE role holds `provider.organization.deactivate`', () => {
    const src = stripComments(SEED);
    const at = src.indexOf('code: "provider.organization.deactivate"');
    expect(at).toBeGreaterThan(-1);
    const roles = /roles:\s*\[([^\]]*)\]/.exec(src.slice(at));
    expect(roles).not.toBeNull();
    expect((roles as RegExpExecArray)[1].trim()).toBe('');
  });

  it('and the PLATFORM OPERATOR does — owner decision 180 ruling 7', () => {
    const seed = stripComments(
      readFileSync(join(REPO, 'packages', 'db', 'prisma', 'seed.ts'), 'utf8'),
    );
    const at = seed.indexOf('const PROVIDER_CODES = [');
    expect(at).toBeGreaterThan(-1);
    const list = seed.slice(at, seed.indexOf('];', at));
    expect(list).toContain('provider.organization.deactivate');
  });

  it('⛔ and it is PLATFORM-scoped, so the office role builder never offers it', () => {
    const src = stripComments(SEED);
    const at = src.indexOf('code: "provider.organization.deactivate"');
    const row = src.slice(at, at + 600);
    expect(row).toContain('scope: "PLATFORM"');
  });
});
