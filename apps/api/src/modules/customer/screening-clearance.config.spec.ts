import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CLEARANCE_PROPOSAL_REASON_MIN_LENGTH,
  clearanceReadiness,
  SCREENING_CLEARANCE_CONSTRAINT,
} from './screening-clearance.config';
import { MAKER_CHECKER_REGISTRY } from '../../common/maker-checker-pairs.config';

/**
 * OWNER DECISION 167/6 — THE SEVENTEENTH MAKER/CHECKER PAIR, proven where it CAN be proven here.
 *
 * ## WHAT THIS FILE CAN AND CANNOT REACH, STATED RATHER THAN IMPLIED
 *
 * The CHECK constraint `ScreeningMatch_maker_checker_distinct` is proven by the migration's own
 * rolled-back probe and by `maker-checker-pairs.e2e-spec.ts` against `pg_constraint` — neither of
 * which runs on the authoring host (the recorded db-test credential failure). So this file proves
 * the three things that are PURE: the constraint name the service passes is a real registered one,
 * the readiness predicate, and the floor shared with the database.
 *
 * ⚠️ That split is the point. A test that mocked a Prisma client and asserted "the write was
 * refused" would be asserting its own mock.
 */
describe('owner decision 167/6 — the clearance pair is registered', () => {
  it('the constraint the service passes is a REGISTERED pair, not a string that compiles', () => {
    const pair = MAKER_CHECKER_REGISTRY.find(
      (p) => p.dbCheckConstraint === SCREENING_CLEARANCE_CONSTRAINT,
    );
    expect(
      pair,
      'SCREENING_CLEARANCE_CONSTRAINT names no entry in MAKER_CHECKER_REGISTRY. ' +
        '`DutySegregationService.resolve` looks the pair up BY this name and throws when it ' +
        'cannot find one, so a name that merely type-checks would fail at runtime on the one ' +
        'path this decision exists to gate.',
    ).toBeDefined();
    expect(pair!.entityType).toBe('ScreeningMatch');
    expect(pair!.makerField).toBe('clearanceProposedByUserId');
    expect(pair!.checkerField).toBe('reviewedByUserId');
  });

  it('BOTH halves take `sanctions.screen`, which is the measured answer and not an oversight', () => {
    // ⛔ There is no second sanctions code in the catalogue to split this with, and minting one
    // would land it with NO ROLES (decision 131) — leaving nobody in any office able to clear a
    // match. So the second person is a second HOLDER of this code. Pinned in the NOT-SPLIT
    // direction, so whoever later splits it has to come past this comment.
    const pair = MAKER_CHECKER_REGISTRY.find(
      (p) => p.dbCheckConstraint === SCREENING_CLEARANCE_CONSTRAINT,
    )!;
    expect(pair.makerPermission).toBe('sanctions.screen');
    expect(pair.checkerPermission).toBe('sanctions.screen');
  });

  it('the registry now holds twenty-five pairs, and twenty-four of them are NOT this one', () => {
    // Non-vacuity for the two assertions above: a registry that had somehow lost its other rows
    // would let a `find` succeed and prove nothing about the pair being an addition.
    //
    // 17 -> 18 on 2026-12-06, owner decision 193 ruling 1: the needs assessment's reviewer and
    // its approver. ⚠️ The TITLE moved with the figure — a name that contradicts its body is a
    // false record where a reader looks first, which is this repository's own standing rule.
    // 18 -> 19 on 2026-12-28, module 11: asking to delete a backup, and answering.
    // 19 -> 20 on 2026-12-30, module 8: asking to close a debt uncollected, and answering.
    // 20 -> 21 on 2026-12-31, module 14: asking to cancel a voucher, and answering.
    // 21 -> 22 the same day: asking for an entry of the ledger, and answering.
    // 22 -> 23 (owner decision 252/8): asking to pay a carried premium, and approving it.
    // 23 -> 24 (owner decision 253): entering claim money above the company's decision, and answering.
    // 24 -> 25 (decision 213/2): asking for the policies of an import file, and answering.
    expect(MAKER_CHECKER_REGISTRY).toHaveLength(25);
    expect(
      MAKER_CHECKER_REGISTRY.filter((p) => p.entityType === 'ScreeningMatch'),
    ).toHaveLength(1);
  });
});

describe('owner decision 167/6 — clearanceReadiness', () => {
  it('a match nobody has proposed needs a proposal first', () => {
    const r = clearanceReadiness({ clearanceProposedByUserId: null }, 'u-1');
    expect(r.needsProposalFirst).toBe(true);
    expect(r.actorIsTheProposer).toBe(false);
  });

  it('a match proposed by somebody else is ready, and the actor is not the proposer', () => {
    const r = clearanceReadiness({ clearanceProposedByUserId: 'u-2' }, 'u-1');
    expect(r.needsProposalFirst).toBe(false);
    expect(r.actorIsTheProposer).toBe(false);
  });

  it('a match proposed by the ACTOR is ready and names them as the proposer', () => {
    // This is the case that goes on to `DutySegregationService.resolve`, which refuses it in a
    // SEGREGATED office and writes a declared act in a COMBINED one. The predicate's job is only
    // to say WHICH case it is — ⛔ it must not read the mode, or there would be a seventeenth copy
    // of a rule that has to have exactly one answer.
    const r = clearanceReadiness({ clearanceProposedByUserId: 'u-1' }, 'u-1');
    expect(r.needsProposalFirst).toBe(false);
    expect(r.actorIsTheProposer).toBe(true);
  });

  it('⛔ it does NOT read the duty-segregation mode — asserted against its own source', () => {
    // The temptation is to answer "may this person clear it" here, which would mean reading the
    // office's mode in a second place. `duty-segregation.service.ts`'s own header records why that
    // must not happen: nineteen call sites, one answer.
    const src = readFileSync(
      join(__dirname, 'screening-clearance.config.ts'),
      'utf8',
    );
    const code = src
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    expect(code).not.toContain('COMBINED');
    expect(code).not.toContain('dutySegregationMode');
  });
});

describe('owner decision 167/6 — the proposal floor has ONE home', () => {
  it('the database CHECK enforces the same number the DTO does', () => {
    // 🔴 A DTO more lenient than the constraint behind it does not soften the refusal — it moves it
    // to a 500 from the database, with no code and no sentence (the `IsNotFutureDate` lesson,
    // decision 172). So the migration's predicate is read and the number compared.
    const migration = readFileSync(
      join(
        __dirname,
        '..',
        '..',
        '..',
        '..',
        '..',
        'packages',
        'db',
        'prisma',
        'migrations',
        '20261229100000_screening_clearance_maker_checker',
        'migration.sql',
      ),
      'utf8',
    );
    const m = migration.match(
      /length\(btrim\("clearanceProposalReason"\)\)\s*>=\s*(\d+)/,
    );
    expect(
      m,
      'the migration no longer puts a length floor on clearanceProposalReason — ' +
        'CLEARANCE_PROPOSAL_REASON_MIN_LENGTH has nothing to agree with',
    ).toBeTruthy();
    expect(Number(m![1])).toBe(CLEARANCE_PROPOSAL_REASON_MIN_LENGTH);
  });
});
