import { describe, expect, it } from 'vitest';
import { defaultForms } from '../office-form/default-forms.config';
import { CROSS_BORDER_WORD, DECISION_WORD, TIER_WORD } from './vendor-decision';
import {
  AGREEMENT_CLAUSES,
  computeDataShareReadiness,
  dpaRequiredForTier,
  DPO_APPROVAL_REQUIRED_FOR_EVERY_TIER,
  missingClauses,
  RISK_TIERS,
  VENDOR_SUGGESTED_TIERS,
  VENDOR_TYPES,
} from './vendor.config';

const vendor = (riskTier: string | null, endedAt: Date | null = null) => ({
  id: 'v1',
  riskTier,
  terminationDataReturnConfirmedAt: endedAt,
});

/**
 * 🔴 OWNER DECISION 167/14 — «المورّد جاهز لمشاركة البيانات فقط بعد اعتماد مسؤول حماية البيانات».
 *
 * FOUR of the tests below asserted the behaviour that ruling removes, and they are REVERSED
 * rather than deleted — each keeps its old expectation in a comment, and each TITLE is
 * corrected, because a test named «is ready for Low tier regardless of DPA» that asserts the
 * opposite is a false record in the place a reader looks first.
 *
 * The measurement they encoded, which is why the ruling was needed:
 *
 *   low     ready with NO DPA and NO approval      2 of 3 tiers reached a data share
 *   medium  ready with a signed DPA, NO approval   with nobody from the privacy
 *   high    ready only once DPO-approved           function having looked
 */

describe('dpaRequiredForTier', () => {
  // ⚠️ UNCHANGED BY 167/14, DELIBERATELY. `computeDataShareReadiness` no longer calls this;
  // `vendor.service.ts` still does, to decide whether setting a tier opens an annual-review
  // deadline. Widening it would move a cadence the ruling says nothing about.
  it('is false for low', () => expect(dpaRequiredForTier('low')).toBe(false));
  it('is true for medium', () =>
    expect(dpaRequiredForTier('medium')).toBe(true));
  it('is true for high', () => expect(dpaRequiredForTier('high')).toBe(true));

  it('is NOT what gates a data share any more — readiness ignores it', () => {
    // The proof that the two concepts came apart: low needs no DPA by this predicate, and
    // is still refused a data share. If someone re-nests readiness inside this branch, the
    // readiness tests below go red rather than this one.
    expect(dpaRequiredForTier('low')).toBe(false);
    expect(computeDataShareReadiness(vendor('low'), null, null).ready).toBe(
      false,
    );
  });
});

describe('the DPO approval requirement is tier-independent (167/14)', () => {
  // WAS `describe('dpoApprovalRequiredForTier')`, asserting false/false/true for
  // low/medium/high. That function is GONE: a predicate whose every input returns the same
  // answer is not a predicate. What replaces it is the requirement applied to every tier,
  // asserted here over `RISK_TIERS` itself so a fourth tier cannot be added exempt.
  it('is declared, so the rule has one named home', () => {
    expect(DPO_APPROVAL_REQUIRED_FOR_EVERY_TIER).toBe(true);
  });

  it('refuses every tier a data share while the DPA is unapproved', () => {
    expect(RISK_TIERS.length).toBeGreaterThan(0); // non-vacuity: the loop ran
    for (const tier of RISK_TIERS) {
      const result = computeDataShareReadiness(
        vendor(tier),
        {
          id: 'dpa-1',
          signedAt: new Date(),
          dpoApprovedByUserId: null,
        },
        null,
      );
      expect(result.ready, `tier ${tier} must not be ready`).toBe(false);
    }
  });

  it('admits every tier once the DPA is approved', () => {
    expect(RISK_TIERS.length).toBeGreaterThan(0);
    for (const tier of RISK_TIERS) {
      const result = computeDataShareReadiness(
        vendor(tier),
        {
          id: 'dpa-1',
          signedAt: new Date(),
          dpoApprovedByUserId: 'dpo-1',
        },
        null,
      );
      expect(result.ready, `tier ${tier} must be ready`).toBe(true);
      expect(result.reasons).toEqual([]);
    }
  });
});

describe('computeDataShareReadiness', () => {
  it('is not ready with no risk tier assigned', () => {
    const result = computeDataShareReadiness(vendor(null), null, null);
    expect(result.ready).toBe(false);
    expect(result.reasons).toEqual(['RISK_TIER_NOT_ASSIGNED']);
  });

  // CORRECTED (167/14). Was: `it('is ready for Low tier regardless of DPA')`, asserting
  // `ready: true` and `reasons: []` — true of the code then, and the clearest single statement
  // of what the ruling removes.
  it('is not ready for Low tier with no DPA — the tier buys no exemption', () => {
    const result = computeDataShareReadiness(vendor('low'), null, null);
    expect(result.ready).toBe(false);
    expect(result.reasons).toEqual(['NO_SIGNED_DPA']);
  });

  it('is not ready for Medium tier with no DPA at all', () => {
    const result = computeDataShareReadiness(vendor('medium'), null, null);
    expect(result.ready).toBe(false);
  });

  it('is not ready for Medium tier with an unsigned DPA', () => {
    const result = computeDataShareReadiness(
      vendor('medium'),
      {
        id: 'dpa-1',
        signedAt: null,
        dpoApprovedByUserId: null,
      },
      null,
    );
    expect(result.ready).toBe(false);
  });

  // CORRECTED (167/14). Was: `it('is ready for Medium tier once a DPA is signed (no DPO
  // approval needed)')`, asserting `ready: true`. The parenthetical in its own title is the
  // behaviour the ruling reverses.
  it('is not ready for Medium tier on a signed but unapproved DPA', () => {
    const result = computeDataShareReadiness(
      vendor('medium'),
      {
        id: 'dpa-1',
        signedAt: new Date(),
        dpoApprovedByUserId: null,
      },
      null,
    );
    expect(result.ready).toBe(false);
    expect(result.reasons).toEqual(['DPO_HAS_NOT_APPROVED']);
  });

  it('is not ready for High tier with a signed but unapproved DPA', () => {
    const result = computeDataShareReadiness(
      vendor('high'),
      {
        id: 'dpa-1',
        signedAt: new Date(),
        dpoApprovedByUserId: null,
      },
      null,
    );
    expect(result.ready).toBe(false);
    // CORRECTED: was `/DPO approval/`, matching the old 'High-tier vendors require DPO
    // approval…' sentence. That sentence named a tier, which is now false of the rule.
    expect(result.reasons[0]).toBe('DPO_HAS_NOT_APPROVED');
  });

  it('is ready for High tier once DPO-approved', () => {
    const result = computeDataShareReadiness(
      vendor('high'),
      {
        id: 'dpa-1',
        signedAt: new Date(),
        dpoApprovedByUserId: 'dpo-1',
      },
      null,
    );
    expect(result.ready).toBe(true);
  });

  it('reports the unsigned agreement before the missing approval, never both', () => {
    // An unsigned DPA cannot also be an unapproved one in the reader's eyes: there is one
    // next step, and naming two makes the reader guess which to do first.
    const result = computeDataShareReadiness(
      vendor('high'),
      {
        id: 'dpa-1',
        signedAt: null,
        dpoApprovedByUserId: null,
      },
      null,
    );
    expect(result.reasons).toHaveLength(1);
    expect(result.reasons[0]).toBe('NO_SIGNED_DPA');
  });

  it('says nothing about a tier in any reason — the rule is tier-independent', () => {
    // ⚠️ THESE REASONS ARE STILL ENGLISH AND STILL REACH A SCREEN. `/vendors/[id]` renders
    // them through `vendNotReadyWithReasons: 'غير جاهز: {reasons}'` — an Arabic frame around
    // the api's own prose. Decision 172 has no sentence for them and 179 does not rule them,
    // so this batch REPORTS that empty cell rather than inventing Arabic. What it does assert
    // is that no reason claims a tier, because that claim was false the moment the branch went.
    // ⛔ The no-tier-assigned reason is EXCLUDED and must be: it is the one reason whose whole
    // subject IS the tier, so banning the word there would be banning it from the only sentence
    // entitled to it. What is asserted is the two reasons about the AGREEMENT.
    const agreementReasons = [
      computeDataShareReadiness(vendor('low'), null, null),
      computeDataShareReadiness(
        vendor('medium'),
        {
          id: 'dpa-1',
          signedAt: new Date(),
          dpoApprovedByUserId: null,
        },
        null,
      ),
      computeDataShareReadiness(
        vendor('high'),
        {
          id: 'dpa-1',
          signedAt: new Date(),
          dpoApprovedByUserId: null,
        },
        null,
      ),
    ].flatMap((r) => r.reasons);
    expect(agreementReasons.length).toBe(3); // non-vacuity, and one reason each
    for (const reason of agreementReasons) {
      expect(reason).not.toMatch(/\b(low|medium|high|tier)\b/i);
    }
  });
});

describe('closing stage 1 — a vendor the office no longer works with, and one it refused', () => {
  const approved = {
    id: 'dpa-1',
    signedAt: new Date(),
    dpoApprovedByUserId: 'dpo-1',
  };

  it('is not ready after the relationship ended, whatever it signed', () => {
    const result = computeDataShareReadiness(
      vendor('high', new Date()),
      approved,
      'APPROVED',
    );
    expect(result).toMatchObject({
      ready: false,
      reasons: ['VENDOR_TERMINATED'],
    });
  });

  it('is not ready while the last assessment refused it', () => {
    expect(
      computeDataShareReadiness(vendor('medium'), approved, 'REFUSED').reasons,
    ).toEqual(['VENDOR_ASSESSMENT_REFUSED']);
    expect(
      computeDataShareReadiness(vendor('medium'), approved, 'APPROVED').ready,
    ).toBe(true);
  });
});

describe('PRIV-STD-04 — annex A and annex B', () => {
  it('asks the cross-border clause unless the data is known to stay in Jordan', () => {
    const six = AGREEMENT_CLAUSES.filter((c) => c !== 'CROSS_BORDER_TERMS');
    expect(missingClauses(six, false)).toEqual([]);
    expect(missingClauses(six, null)).toEqual(['CROSS_BORDER_TERMS']);
    expect(missingClauses([], false)).toHaveLength(6);
  });

  it('proposes a tier for every kind of vendor', () => {
    for (const type of VENDOR_TYPES)
      expect(VENDOR_SUGGESTED_TIERS[type].length).toBeGreaterThan(0);
  });

  it('keeps the words of the paper for what the system keeps as a code', () => {
    const items =
      defaultForms().find((f) => f.defaultKey === 'PRIV-FRM-07')?.items ?? [];
    const options = (meaning: string) =>
      items.find((i) => i.meaning === meaning)?.options;
    expect(options('vendor.riskTier')).toEqual(Object.values(TIER_WORD));
    expect(options('vendor.decision')).toEqual(Object.values(DECISION_WORD));
    expect(options('vendor.crossBorder')).toEqual(
      Object.values(CROSS_BORDER_WORD),
    );
  });
});
