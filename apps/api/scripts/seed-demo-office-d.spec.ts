import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PERMISSIONS } from '../../../packages/db/prisma/seed-data/permissions';
import { ORG_C_ID } from './demo-office-c-identity';
import {
  OFFICE_D_ACTOR_KEY,
  OFFICE_D_POLICIES,
  ORG_D_ID,
  ORG_D_LEGAL_NAME_AR,
  ORG_D_LICENCE_NUMBER,
  ORG_D_SLUG,
  SUSPENDED_DAYS_AGO,
} from './demo-office-d-identity';

/*
 * MODULE 15, «LEFT FROM MODULE 13» ITEM 8 — the fourth demo office.
 *
 * ⛔ FROM THE IDENTITY MODULE, never from `seed-demo-office-d.ts`: that file imports the seeder
 * core, which refuses to load without `DEMO_PASSWORD` (office C's spec records the same).
 */
const ORG_A_ID = '00000000-0000-0000-0000-000000000001';
const ORG_B_ID = '00000000-0000-0000-0000-0000000000b1';

const sourceOf = (file: string): string =>
  readFileSync(join(__dirname, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');

describe('the fourth demo office — a suspended licence and three contracts', () => {
  it("carries the owner's own name, licence number and one account", () => {
    expect(ORG_D_LEGAL_NAME_AR).toBe('مكتب بيان للوساطة (تجريبي)');
    expect(ORG_D_LICENCE_NUMBER).toBe('تجريبي/004');
    expect(`demo.${OFFICE_D_ACTOR_KEY}@${ORG_D_SLUG}.ibms.internal`).toBe(
      'demo.manager@office-d.ibms.internal',
    );
  });

  it('⛔ is a FOURTH office — none of offices A, B or C', () => {
    expect([ORG_A_ID, ORG_B_ID, ORG_C_ID]).not.toContain(ORG_D_ID);
    expect(ORG_D_SLUG).toBe('office-d');
  });

  it('the core lists it among the demo offices and gives it the same licence number', () => {
    // Being in `EVERY_DEMO_OFFICE` is what lets `demo:release` reach the one account.
    const core = sourceOf('seed-demo-core.ts');
    expect(core).toContain(`orgId: '${ORG_D_ID}', orgSlug: '${ORG_D_SLUG}'`);
    expect(core).toContain(`'${ORG_D_SLUG}': '${ORG_D_LICENCE_NUMBER}'`);
  });

  it('holds exactly three contracts: one ending before the six months, one after, one arranged', () => {
    expect(OFFICE_D_POLICIES).toHaveLength(3);
    // Six months from the suspension, counted from today: about 182 days less the days gone.
    const maximumFromToday = 182 - SUSPENDED_DAYS_AGO;
    const before = OFFICE_D_POLICIES.filter(
      (p) => p.expiresInDays < maximumFromToday - 31,
    );
    const after = OFFICE_D_POLICIES.filter(
      (p) => p.expiresInDays > maximumFromToday + 31,
    );
    expect(after.map((p) => p.key)).toEqual(['endsAfterTheMaximum']);
    expect(before.map((p) => p.key).sort()).toEqual([
      'alreadyArranged',
      'endsBeforeTheMaximum',
    ]);
    expect(
      OFFICE_D_POLICIES.filter((p) => p.arranged).map((p) => p.key),
    ).toEqual(['alreadyArranged']);
    // Every customer says it is fictional, and no two contracts share a number.
    for (const p of OFFICE_D_POLICIES) {
      expect(p.customerName).toMatch(/\(وهمي[ة]?\)$/);
    }
    expect(new Set(OFFICE_D_POLICIES.map((p) => p.policyNumber)).size).toBe(3);
  });

  it('⛔ its seeder quotes no permission code — the role is the derived one, as in office C', () => {
    const source = sourceOf('seed-demo-office-d.ts');
    const named = PERMISSIONS.map((p) => p.code).filter((code) =>
      source.includes(`'${code}'`),
    );
    expect(named).toEqual([]);
    expect(source).toContain('ensureAllPermissionsRole(tally, ORG_D_ID)');
  });
});
