import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  ORGANIZATION_STANDING_REASON_MIN_LENGTH,
  invitePermissionFor,
} from './administrator-invitation-api';

/**
 * 🔴 OWNER DECISION 168 — the web half, checked against the api's own source.
 *
 * `apps/web` does not depend on `apps/api`, so both the ten-character floor and the four route
 * paths are restated on this side. What makes that safe is this file, not the comments beside
 * them: a change on either side turns it red BY NAME.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const API_SRC = join(REPO, 'apps', 'api', 'src');

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p: string) => p);
}

describe('the written reason’s floor is one number', () => {
  it('matches the api constant, read from its own file', () => {
    const config = stripComments(
      readFileSync(
        join(API_SRC, 'modules', 'provider', 'organization-standing.config.ts'),
        'utf8',
      ),
    );
    const m = /ORGANIZATION_STANDING_REASON_MIN_LENGTH = (\d+)/.exec(config);
    expect(m, 'the api no longer declares that constant').not.toBeNull();
    expect(ORGANIZATION_STANDING_REASON_MIN_LENGTH).toBe(
      Number((m as RegExpExecArray)[1]),
    );
  });

  it('and it is decision 129 section 5’s ten, not a number of its own', () => {
    expect(ORGANIZATION_STANDING_REASON_MIN_LENGTH).toBe(10);
  });
});

describe('the four routes exist on the api, spelled as the client spells them', () => {
  it('each of deactivate and reactivate, on each organization family', () => {
    const controller = stripComments(
      readFileSync(
        join(API_SRC, 'modules', 'provider', 'provider.controller.ts'),
        'utf8',
      ),
    );
    // The two controller base paths, and the two verbs under each.
    expect(controller).toContain("@Controller('provider/brokerage-offices')");
    expect(controller).toContain("@Controller('provider/insurance-companies')");
    expect(controller).toContain("@Post(':officeId/deactivate')");
    expect(controller).toContain("@Post(':officeId/reactivate')");
    expect(controller).toContain("@Post(':companyId/deactivate')");
    expect(controller).toContain("@Post(':companyId/reactivate')");
  });

  it('🔴 and all four are gated on `provider.organization.deactivate`', () => {
    const controller = stripComments(
      readFileSync(
        join(API_SRC, 'modules', 'provider', 'provider.controller.ts'),
        'utf8',
      ),
    );
    const gated = [
      ...controller.matchAll(
        /@RequirePermissions\(([^)]*)\)\s*@Post\(':(?:office|company)Id\/(deactivate|reactivate)'\)/g,
      ),
    ];
    expect(gated).toHaveLength(4);
    for (const m of gated) {
      expect(m[1]).toContain("'provider.organization.deactivate'");
    }
  });

  it('⛔ and there is no DELETE route on either family — her ruling is «لا حذف»', () => {
    const controller = stripComments(
      readFileSync(
        join(API_SRC, 'modules', 'provider', 'provider.controller.ts'),
        'utf8',
      ),
    );
    // Non-vacuity: the file really was read and really has routes.
    expect(controller).toContain('@Post(');
    expect(controller).not.toContain('@Delete(');
  });
});

describe('⛔ the screen offers the act a status admits, and only to a holder', () => {
  const PAGE = stripComments(
    readFileSync(
      join(REPO, 'apps', 'web', 'app', '(app)', 'provider-offices', 'page.tsx'),
      'utf8',
    ),
  );

  it('the control is behind the code, which no office role holds', () => {
    expect(PAGE).toContain("hasPermission(user, 'provider.organization.deactivate')");
  });

  it('and the row offers ONE of the two, chosen by the current status', () => {
    // Offering both would put a button on the row that can only ever be refused as a no-op.
    expect(PAGE).toContain("office.organizationStatus === 'ACTIVE'");
    expect(PAGE).toContain("providerOfficesDeactivate");
    expect(PAGE).toContain("providerOfficesReactivate");
  });

  it('🔴 and the floor is on the BOX, not on the button — walk 2 row 14', () => {
    /*
     * ⚠️ THIS TEST ASSERTED THE DEFECT, and its claim is kept rather than deleted.
     *
     * It read «the submit is disabled until the reason meets the shared floor» and pinned
     * `standingReason.trim().length` in the source — which was true, and was the thing the
     * coordinator's row 14 is about: a button that goes quiet, on the one act that closes an
     * office. A reader with a four-character reason pressed it and nothing happened and nothing
     * was said.
     *
     * ⟶ The floor moved to `minLength` on the textarea, where the browser reads it and `Form`
     *   renders her sentence under the box. The SHARED CONSTANT is what mattered in the original
     *   claim and it is still asserted — ⛔ a literal `10` here would be the number in two places.
     */
    expect(PAGE).toContain('ORGANIZATION_STANDING_REASON_MIN_LENGTH');
    expect(PAGE).toContain('minLength={ORGANIZATION_STANDING_REASON_MIN_LENGTH}');
    // ⛔ And it is NOT back on the button: that is the regression this test now guards.
    expect(PAGE).not.toContain('standingReason.trim().length');
  });

  it('⛔ and there is no modal and no window.confirm, which this product has none of', () => {
    expect(PAGE).not.toContain('window.confirm');
    expect(PAGE).not.toContain('<dialog');
  });
});

describe('the permission helper still answers for both families', () => {
  it('names a different invite code per type, which the standing code does not', () => {
    // Non-vacuity for the file's own premise: the two invite codes really are different, and the
    // standing act deliberately is NOT — one code for both, because a deactivation is one act.
    expect(invitePermissionFor('BROKERAGE_OFFICE')).not.toBe(
      invitePermissionFor('INSURANCE_COMPANY'),
    );
  });
});
