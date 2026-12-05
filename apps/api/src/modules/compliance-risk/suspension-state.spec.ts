import { describe, expect, it, vi } from 'vitest';
import { LicenseGateService } from './license-gate.service';
import type { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import type { RegulatoryActionRepository } from '../../repositories/regulatory-action.repository';
import { instrumentLegalValues } from './legal-figures.double';

/**
 * 🔴 OWNER DECISION 173 ROWS 18-20 — «حالة الإيقاف», AND THE NAMES THE GATE NEVER NEEDED.
 *
 * `LicenseGateService.standingAndSuspensionState` is the gate's third public question and the only
 * one that reaches a catalogue. Every test here is a way its answer could be wrong in a direction
 * `assertMayPractise` cannot see — because the gate compares KEYS and a screen prints WORDS, and
 * nothing before this decision made the words anybody's responsibility.
 *
 * ## WHY A FILE OF ITS OWN RATHER THAN MORE OF `license-gate.service.spec.ts`
 *
 * That spec's header states its subject in one line: what the gate DOES with the blocked list, and
 * specifically that an unresolved branch refuses. This file's subject is the opposite end — what
 * the gate can SAY about that list to a reader. Two subjects, and the second one needs a fixture
 * shape (scope lines carrying catalogue names) that every test in the first one is better off
 * without.
 *
 * ## MEASURED FIRST, AND THE MEASUREMENT IS WHY ANY OF THIS EXISTS
 *
 * `standing.blockedInsuranceBranches` has been derived since art. 21/b/5's table landed and is read
 * by `assertMayPractise`, which REFUSES an act in a blocked branch. On 2 December 2026 it was
 * rendered by NO screen in the product — `blockedInsuranceBranch*` appeared in `apps/web` zero
 * times. So a CBJ decision stopping an office in motor insurance blocked every motor issuance and
 * appeared nowhere a reader could see it: the office met it as a refusal on the next quotation,
 * with nothing to read that explained why.
 */

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const MOTOR = 'line-motor';
const NAMED_MOTOR = { nameAr: 'تأمين المركبات', nameEn: 'Motor insurance' };

/** A scope line as Prisma now sends it — the two nullable id columns plus the two name relations. */
interface NamedScopeLine {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  insuranceLine: { nameAr: string; nameEn: string } | null;
  officeInsuranceLine: { nameAr: string; nameEn: string } | null;
}

function licenceRepo(): BrokerLicenseRepository {
  return {
    findTerms: vi.fn(() =>
      Promise.resolve([
        {
          issuedAt: d('2024-01-15'),
          expiresAt: d('2030-12-31'),
          renewalRequestedAt: null,
          licenseNumber: 'CBJ-SPEC-TERM',
        },
      ]),
    ),
  } as unknown as BrokerLicenseRepository;
}

/**
 * A gate whose one scoped SANCTION names the given branches.
 *
 * ⚠️ `effectiveFrom` AND `recordedAt` ARE SIX MONTHS APART, deliberately and in every fixture
 * here: both are in the past so neither is filtered out by the fold, which is what lets one test
 * below assert that «منذ» takes the regulator's date and not the typist's.
 */
function gateWith(scopeLines: NamedScopeLine[]): LicenseGateService {
  const acts = {
    findAll: vi.fn(() =>
      Promise.resolve([
        {
          kind: 'SUSPENSION',
          basis: 'SANCTION',
          effectiveFrom: d('2026-03-01'),
          suspendedUntil: null,
          decisionRef: 'CBJ-2026-91',
          recordedAt: d('2026-09-09'),
          id: 'act-1',
          scopeLines,
        },
      ]),
    ),
  } as unknown as RegulatoryActionRepository;
  return new LicenseGateService(licenceRepo(), acts, instrumentLegalValues());
}

/**
 * An office with NO regulatory act at all.
 *
 * ⚠️ DISTINCT FROM `gateWith([])`, and the sibling spec records what the distinction cost there:
 * an act carrying zero scope lines is an OFFICE-WIDE suspension by the compatibility rule. The
 * fixture for «nothing is stopped» has to be no act, not an unscoped one — and both cases are
 * asserted below, because they are two different sentences on the screen.
 */
function cleanLicence(): LicenseGateService {
  const acts = {
    findAll: vi.fn(() => Promise.resolve([])),
  } as unknown as RegulatoryActionRepository;
  return new LicenseGateService(licenceRepo(), acts, instrumentLegalValues());
}

const motorNamed: NamedScopeLine = {
  insuranceLineId: MOTOR,
  officeInsuranceLineId: null,
  insuranceLine: NAMED_MOTOR,
  officeInsuranceLine: null,
};

describe('owner decision 173 rows 18-20 — the named suspension state', () => {
  it('names the stopped branch, its date and its decision — her row 19 in full', async () => {
    const result = await gateWith([motorNamed]).standingAndSuspensionState(
      d('2026-07-01'),
    );

    // The whole row at once rather than four field assertions: her sentence needs every part of it,
    // and a missing field reads on the screen as a sentence with a gap in it.
    expect(result.branches).toEqual([
      {
        key: `std:${MOTOR}`,
        nameAr: NAMED_MOTOR.nameAr,
        nameEn: NAMED_MOTOR.nameEn,
        since: d('2026-03-01'),
        kind: 'SUSPENSION',
        decisionRef: 'CBJ-2026-91',
      },
    ]);
  });

  it('takes the date from when the act TOOK EFFECT, never from when it was recorded', async () => {
    /*
     * Her «منذ {التاريخ}» is the date the CBJ decision took effect. `RegulatoryAction.effectiveFrom`
     * carries that and its own column comment makes the point — an act dated last month and entered
     * today WAS in force for that month. Printing `recordedAt` would tell an office it has been
     * stopped since the day somebody typed it in.
     */
    const result = await gateWith([motorNamed]).standingAndSuspensionState(
      d('2026-10-01'),
    );
    expect(result.branches[0]?.since).toEqual(d('2026-03-01'));
    // And NOT the other date in the same fixture, which is what makes this test non-vacuous.
    expect(result.branches[0]?.since).not.toEqual(d('2026-09-09'));
  });

  it("resolves an office's OWN line from its own column, never across the two", async () => {
    // The both-columns trap `insuranceBranchKey` exists for. A standard line and an office addition
    // share nothing, so a name taken from the wrong column would label a stopped branch with
    // another branch's name — and the screen would report the CBJ stopping something it did not.
    const result = await gateWith([
      {
        insuranceLineId: null,
        officeInsuranceLineId: 'own-line-7',
        insuranceLine: null,
        officeInsuranceLine: { nameAr: 'فرع المكتب', nameEn: 'An office line' },
      },
    ]).standingAndSuspensionState(d('2026-07-01'));

    expect(result.branches).toHaveLength(1);
    expect(result.branches[0]?.key).toBe('off:own-line-7');
    expect(result.branches[0]?.nameAr).toBe('فرع المكتب');
  });

  it('🔴 THROWS on a blocked branch it cannot name, rather than reporting the office unsuspended', async () => {
    /*
     * THE LOAD-BEARING REFUSAL, and both alternatives are silent:
     *
     *   - dropping the row reports «لا إيقاف على مكتبك.» to an office the CBJ has stopped, on the
     *     one screen whose job is to say otherwise;
     *   - printing the key puts `std:<uuid>` on a broker's screen, which decision 182 forbids in as
     *     many words («Never show an internal id or a permission code»).
     *
     * Unreachable through the product — both scope-line FKs are `onDelete: Restrict`, so a
     * catalogue row cannot vanish from under an act — so this fixture builds the impossible case on
     * purpose.
     *
     * ⚠️ AND THE NAMES ARE ABSENT HERE AS `undefined`, NOT `null`, which is how a Prisma `select`
     * that omitted them actually arrives. The first version of the name map guarded with
     * `!== null`, which compiles against a `| null` type and reads as exhaustive; six tests in the
     * sibling spec then failed with «Cannot read properties of undefined», none of them about
     * names. ⛔ Those fixtures were NOT given names to silence it — the gate does not need a
     * branch's name and its doubles are right not to carry one. What was wrong was a check covering
     * half of absent.
     */
    const broken = gateWith([
      { insuranceLineId: MOTOR, officeInsuranceLineId: null } as NamedScopeLine,
    ]);
    await expect(
      broken.standingAndSuspensionState(d('2026-07-01')),
    ).rejects.toThrow(/has no name/);
  });

  it('⛔ reports nothing for an office with no regulatory act — her row 20', async () => {
    // The common case, and the one that must not render as an empty table: measured on dev,
    // `RegulatoryAction` holds 0 rows, so this is what every office in the product reads today.
    // «لا إيقاف على مكتبك.» is a sentence precisely because an empty table cannot tell a reader
    // «nothing is stopped» apart from «I could not find out».
    const result = await cleanLicence().standingAndSuspensionState(
      d('2026-07-01'),
    );
    expect(result.branches).toEqual([]);
    expect(result.standing.mayPractise).toBe(true);
  });

  it('⛔ and reports nothing when the office is WHOLLY suspended, which is not the same news', async () => {
    /*
     * An act with no scope lines is office-wide by the compatibility rule, and
     * `license-standing.config.ts`'s own header says an office wholly suspended «is not "suspended
     * in three branches"; it is suspended». So «حالة الإيقاف» is empty and `mayPractise` is false —
     * the screen must say the office may not practise AT ALL rather than list branches, and
     * `/regulatory-compliance` already has a panel that says exactly that.
     *
     * ⚠️ This is the assertion that would catch a future «show the blocked branches even when
     * wholly suspended» change, which sounds helpful and would report a total stop as a partial one.
     */
    const result = await gateWith([]).standingAndSuspensionState(
      d('2026-07-01'),
    );
    expect(result.branches).toEqual([]);
    expect(result.standing.mayPractise).toBe(false);
  });

  it('⛔ reads the acts ONCE for both halves of the answer', async () => {
    /*
     * The whole reason this is one method rather than `standing()` plus a name lookup. Two reads
     * are two instants: an act recorded between them leaves the screen holding a blocked key it has
     * no name for, and the only two recoveries from that are the ones the throw test above refuses.
     */
    const findAll = vi.fn(() => Promise.resolve([]));
    const acts = { findAll } as unknown as RegulatoryActionRepository;
    await new LicenseGateService(
      licenceRepo(),
      acts,
      instrumentLegalValues(),
    ).standingAndSuspensionState(d('2026-07-01'));
    expect(findAll).toHaveBeenCalledTimes(1);
  });
});
