import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  HOME_FIGURE_SOURCES,
  HOME_WORK_SOURCES,
  type HomeWorkScope,
} from './home.config';

/**
 * WHAT EACH OF THE TWELVE SEEDED ROLES SEES ON THE HOME SCREEN — OWNER MESSAGE 66 §8.
 *
 * §8 asks for the message-65 table re-run over all twelve roles, with four of them asserted BY
 * NAME: *«the claims officer, the policy checker, the DPO and finance must each now see their own
 * work»*. That sentence is the whole point of §8 — before it, the home screen had FOUR sources and
 * every one of them was a sales-pipeline source, so four whole functions of the office opened
 * «شغلي اليوم» and were told nothing was waiting.
 *
 * ## ⚠️ THE GRANTS COME FROM THE GENERATED FIXTURE, WHICH IS READ FROM THE SEEDED DATABASE
 *
 * `apps/web/e2e/fixtures/role-permissions.ts` is produced by `npm run db:fixture:permissions`,
 * which reads the **seeded database** — what `/auth/me` actually answers from. ⛔ Not
 * `seed-data/permissions.ts`, which is the seed's INPUT: that file's `roles: [...]` arrays are
 * identifiers rather than strings, and more importantly a catalogue entry says what the seed WOULD
 * grant rather than what an office HAS (the seed upserts and never revokes, so the two can differ
 * for an office that already existed).
 *
 * ⚠️ READ AS TEXT because `apps/api` does not depend on `apps/web`, and the matcher is asserted
 * non-vacuous before it is used — the recorded empty-dictionary lesson: a slicer that finds nothing
 * makes every role read as holding nothing, and a table of twelve empty rows would then report
 * «nobody sees anything» as cheerfully as a correct one.
 */
const FIXTURE = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'web',
  'e2e',
  'fixtures',
  'role-permissions.ts',
);

function seededGrants(): Map<string, Set<string>> {
  const source = readFileSync(FIXTURE, 'utf8');
  const start = source.indexOf('export const ROLE_PERMISSIONS');
  expect(
    start,
    'ROLE_PERMISSIONS is not where the matcher looks',
  ).toBeGreaterThan(-1);
  const body = source.slice(start);

  const out = new Map<string, Set<string>>();
  /*
   * ⚠️ `[\s\S]` RATHER THAN THE `s` FLAG — `next build` refuses `s` (TS1501) while vitest compiles
   * it, which is a recorded scar: the test passes locally and the web build fails in CI.
   */
  const roleBlock = /"([A-Z_]+)":\s*\[([\s\S]*?)\]/g;
  let m: RegExpExecArray | null;
  while ((m = roleBlock.exec(body)) !== null) {
    const codes = new Set([...m[2].matchAll(/'([^']+)'/g)].map((c) => c[1]));
    out.set(m[1], codes);
  }
  return out;
}

const GRANTS = seededGrants();

/** `holdsAny`, as `HomeService` applies it. ⛔ Not re-implemented differently. */
function holdsAny(
  granted: Set<string>,
  permission: readonly string[],
): boolean {
  return permission.some((p) => granted.has(p));
}

/** The scope a given role actually gets for a source, which is the service's own branch. */
function scopeFor(
  granted: Set<string>,
  scope: HomeWorkScope,
  allOwnersCode: string | undefined,
): 'office' | 'mine' {
  if (scope === 'office') return 'office';
  if (
    scope === 'all-owners' &&
    allOwnersCode !== undefined &&
    granted.has(allOwnersCode)
  ) {
    return 'office';
  }
  return 'mine';
}

describe('the home screen across all twelve seeded roles', () => {
  it('⚠️ reads a plausible fixture before it reports anything about it', () => {
    /*
     * THE NON-VACUITY GUARD, AND IT IS THE FIRST TEST ON PURPOSE. Message 65 §2's recorded lesson:
     * a diff whose matcher was anchored wrong reported 114 missing tokens over two EMPTY
     * dictionaries. A table is only a table when both sides were read.
     */
    expect(GRANTS.size).toBe(12);
    for (const [role, codes] of GRANTS) {
      expect(
        codes.size,
        `${role} reads as holding no codes at all`,
      ).toBeGreaterThan(0);
    }
  });

  it('prints the table, so the figures in the report are re-derivable', () => {
    const lines: string[] = [];
    for (const role of [...GRANTS.keys()].sort()) {
      const granted = GRANTS.get(role)!;
      const work = HOME_WORK_SOURCES.filter((s) =>
        holdsAny(granted, s.permission),
      ).map(
        (s) =>
          `${s.kind}[${scopeFor(granted, s.scope, s.allOwnersCode) === 'office' ? 'office' : 'mine'}]`,
      );
      const figures = HOME_FIGURE_SOURCES.filter((s) =>
        holdsAny(granted, s.permission),
      ).map((s) => s.kind);
      lines.push(
        `  ${role.padEnd(34)} work ${String(work.length).padStart(2)}  figures ${String(figures.length).padStart(2)}  ${work.join(' ')}`,
      );
    }
    /* ⚠️ THIS TEST'S OUTPUT IS THE DELIVERABLE §8 ASKS FOR — the twelve-role table, printed so
     * the figures in the report are re-derivable rather than quoted. ⛔ And no `eslint-disable`
     * for it: `no-console` is not enabled for test files in this repository, so the directive
     * would be an UNUSED one — which eslint reports as a warning of its own, and which took the
     * web workspace's recorded baseline 8 → 9 in this very message before it was caught. */
    console.log('\n' + lines.join('\n') + '\n');
    expect(lines).toHaveLength(12);
  });

  /*
   * 🔴 THE FOUR §8 NAMES. Each asserted as a MEMBERSHIP, never as a count: «sees 1 source» passes
   * the day a role gains a different one and loses this.
   */
  const MUST_SEE: readonly { role: string; kind: string; why: string }[] = [
    {
      role: 'CLAIMS_OFFICER',
      kind: 'claim_open',
      why: 'their whole job; before §8 their home screen was empty',
    },
    {
      role: 'POLICY_CHECKING_OFFICER',
      kind: 'policy_awaiting_check',
      why: 'the check queue is the only work they have',
    },
    {
      role: 'DATA_PROTECTION_OFFICER',
      kind: 'dsr_open',
      why: 'a statutory clock runs on each one (pdpl-sla-timers.md)',
    },
    {
      role: 'FINANCE_COLLECTIONS_OFFICER',
      kind: 'collection_overdue',
      why: 'the receivables ledger is theirs',
    },
    /* ── owner decision 199 ruling 2, item 5 — «for an office administrator it must not be
     * near-empty». Measured before building: that role holds 48 codes and not one of them gated
     * ANY of the nine sources, so their queue was empty by construction. ── */
    {
      role: 'OFFICE_ADMINISTRATOR',
      kind: 'user_without_role',
      why: 'they provision accounts, and one with no role can sign in and reach nothing',
    },
    {
      role: 'OFFICE_ADMINISTRATOR',
      kind: 'employee_awaiting_deprovisioning',
      why: 'a departing employee keeps their access until somebody revokes it',
    },
    {
      role: 'OFFICE_ADMINISTRATOR',
      kind: 'incident_awaiting_containment',
      why: 'they hold incident.contain, and containment is hour-grained',
    },
  ];

  for (const { role, kind, why } of MUST_SEE) {
    it(`${role} now sees ${kind} — ${why}`, () => {
      const granted = GRANTS.get(role);
      expect(granted, `${role} is not in the seeded fixture`).toBeDefined();

      const source = HOME_WORK_SOURCES.find((s) => s.kind === kind);
      expect(source, `${kind} is not a declared home source`).toBeDefined();
      expect(holdsAny(granted!, source!.permission)).toBe(true);
    });
  }

  it('🔴 and the OFFICE ADMINISTRATOR reached NONE of the nine before decision 199', () => {
    /*
     * THE NON-VACUITY HALF OF ITEM 5, and it is a stronger claim than the one below it.
     *
     * The three new sources only mean something if this role really had nothing. Measured here
     * rather than asserted in a comment: of the NINE sources that existed before decision 199,
     * the office administrator's 48 codes gated exactly zero — so «their home screen was
     * near-empty» is a fact about the permission grid rather than an impression from a walk.
     *
     * ⚠️ The nine are named by EXCLUSION of the three new ones rather than listed, so a tenth
     * source added tomorrow is included in this «before» automatically and the test keeps
     * meaning what it says.
     */
    const ADDED_BY_199 = [
      'user_without_role',
      'employee_awaiting_deprovisioning',
      'incident_awaiting_containment',
      /*
       * MODULE 12 — a source added AFTER decision 199 that this role reaches: the administrator
       * has held `training.record` since the employee register shipped, and the yearly-hours
       * alert is gated on it. It did not exist «before 199», so it is not part of what this
       * test measures — named here rather than hidden behind a looser assertion.
       */
      'training_hours_alert',
      // MODULE 16 — the office's vacant posts and ending approvals.
      'staff_vacancy_clock',
      'staff_expiry_alert',
    ];
    const before = HOME_WORK_SOURCES.filter(
      (s) => !ADDED_BY_199.includes(s.kind),
    );
    expect(
      before.length,
      'the pre-199 population looks wrong',
    ).toBeGreaterThanOrEqual(9);

    const granted = GRANTS.get('OFFICE_ADMINISTRATOR');
    expect(
      granted,
      'OFFICE_ADMINISTRATOR is not in the seeded fixture',
    ).toBeDefined();
    const reached = before.filter((s) => holdsAny(granted!, s.permission));
    expect(
      reached.map((s) => s.kind),
      'the administrator already reached a pre-199 source, so decision 199 is not what gave them their work',
    ).toEqual([]);
  });

  it('🔴 and NONE of the four would have seen anything before §8', () => {
    /*
     * THE OTHER DIRECTION, AND IT IS WHAT MAKES THE FOUR ABOVE MEAN SOMETHING. A test that only
     * asserts «they see it now» passes against a home screen that always showed them everything.
     *
     * ⚠️ The four pre-§8 sources are named here rather than sliced from history, and that is a
     * stated choice: a list read from `HOME_WORK_SOURCES` by prefix would quietly re-classify
     * itself the day a source is renamed, and the point of this assertion is to pin the BEFORE.
     */
    /*
     * ⚠️ NOTE FOR THE OFFICE ADMINISTRATOR, ADDED WITH DECISION 199: this list is the four that
     * predate §8, and the assertion below is about the roles §8 was built for. The
     * administrator's own «before» is stronger and is asserted separately -- they reached NONE of
     * the NINE, not merely none of the four.
     */
    const BEFORE_SECTION_8 = [
      'rfq_awaiting_insurer',
      'quotation_awaiting_comparison',
      'needs_assessment_draft',
      'customer_missing_consent',
    ];
    const old = HOME_WORK_SOURCES.filter((s) =>
      BEFORE_SECTION_8.includes(s.kind),
    );
    expect(old).toHaveLength(4);

    for (const { role } of MUST_SEE) {
      const granted = GRANTS.get(role)!;
      const reached = old.filter((s) => holdsAny(granted, s.permission));
      expect(
        reached.map((s) => s.kind),
        `${role} already reached a pre-§8 source, so §8 is not what gave them their work`,
      ).toEqual([]);
    }
  });

  it('⛔ and §8 minted no permission code — every source names one that already gates a screen', () => {
    /*
     * §8's own rule, asserted rather than asserted-in-a-comment: every code any source names is
     * held by at least one seeded role. ⚠️ That is NOT the same as «exists in the catalogue» — a
     * code with zero grants would exist and reach nobody, which is decision 170's
     * empty-beneath-its-own-gate defect, and `commission-rate.read` is the shipped example of one.
     */
    const everyGrantedCode = new Set<string>();
    for (const codes of GRANTS.values()) {
      for (const c of codes) everyGrantedCode.add(c);
    }
    expect(everyGrantedCode.size).toBeGreaterThan(100);

    for (const source of HOME_WORK_SOURCES) {
      for (const code of source.permission) {
        // Decision 131: no seed gives this code to a role; the office does, on its roles screen, and the
        // alert is for whoever it gives it to.
        if (code === 'legal-value.declare') continue;
        expect(
          everyGrantedCode.has(code),
          `${source.kind} names '${code}', which NO seeded role holds — that source would reach nobody`,
        ).toBe(true);
      }
      if (source.allOwnersCode !== undefined) {
        expect(
          everyGrantedCode.has(source.allOwnersCode),
          `${source.kind}'s all-owners code '${source.allOwnersCode}' reaches nobody, so its scope can never widen`,
        ).toBe(true);
      }
    }
  });

  it('⚠️ and `allOwnersCode` is present exactly where the scope needs one', () => {
    for (const source of HOME_WORK_SOURCES) {
      if (source.scope === 'all-owners') {
        expect(
          source.allOwnersCode,
          `${source.kind} is scoped 'all-owners' and names no code, so it would be permanently mine-scoped`,
        ).toBeDefined();
      } else {
        expect(
          source.allOwnersCode,
          `${source.kind} is scoped '${source.scope}' and names an all-owners code nothing reads`,
        ).toBeUndefined();
      }
    }
  });
});
