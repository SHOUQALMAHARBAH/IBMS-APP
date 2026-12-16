import { UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { reasonCodesFor, reasonFor } from './recommendation-reasons';
import {
  addMoney,
  applyPercentage,
  compareMoney,
  formatMoney,
  toMoney,
  MONEY_ROUNDING,
  type MoneyInput,
} from '../../common/money.util';

/**
 * Process 16 — Broker Recommendation (backlog Part C #16, Domain B). The
 * pure, deterministic core: validate the documented rationale, and run the
 * conflict-of-interest heuristic. No I/O — the same inputs always yield the
 * same result (and the same rejection).
 */

/** The six rationale dimensions the backlog enumerates. A drafted
 * recommendation must carry a non-empty note for every one of them — the
 * "never price alone" controls rule (Part 3.3, carried from #14). */
export const RATIONALE_FACTOR_KEYS = [
  'coverage',
  'price',
  'financialStrength',
  'claimsService',
  'deductible',
  'policyConditions',
] as const;

export type RationaleFactorKey = (typeof RATIONALE_FACTOR_KEYS)[number];
/**
 * 🔴 OWNER DECISION 167 RULING 12 — a reason from the factor's own list, and an OPTIONAL note.
 *
 * ⚠️ THE STORED SHAPE CHANGED AND THE COLUMN DID NOT. `Recommendation.rationaleFactors` is a
 * `Json` column, so rows written before this hold six STRINGS where new rows hold six objects.
 * ⛔ Nothing is migrated: a string written by a broker is their own sentence about a real
 * recommendation, and mapping it onto a code would be inventing which reason they meant. Every
 * READER here resolves both shapes — see `rationaleFactorView`.
 */
export interface RationaleFactorAnswer {
  code: string;
  note?: string;
}

export type RationaleFactors = Record<
  RationaleFactorKey,
  RationaleFactorAnswer
>;

/*
 * ⛔ `MIN_FACTOR_NOTE_LENGTH` WENT WITH THE FREE-TEXT FACTOR IT GUARDED — owner decision 167
 * ruling 12, message 74 row 7k. It read «a rationale factor note must say something — a single
 * word is not a documented reason», which was right about a REQUIRED note and is wrong about an
 * OPTIONAL one: a note that must be three characters long is a note somebody types «ok» into,
 * and the ready list is what carries the answer now. ⚠️ `eslint` is what named it, which is the
 * useful part — a floor left behind a field it no longer guards is a rule nobody re-reads.
 */
/** The overall summary is required and must be more than a stray word. */
const MIN_RATIONALE_LENGTH = 10;

export interface RecommendationRationaleInput {
  rationale?: string | null;
  /** Whatever the DTO carried — validated key-by-key below. */
  rationaleFactors?: unknown;
}

export interface NormalizedRecommendationRationale {
  rationale: string;
  rationaleFactors: RationaleFactors;
}

/**
 * Validates and trims the recommendation's documented rationale, or throws a
 * 422 naming the offending part. Every one of `RATIONALE_FACTOR_KEYS` must be
 * present with a non-blank note; unknown keys are rejected (so a typo like
 * `finanicalStrength` is caught rather than silently dropped).
 */
/**
 * 🔴 WHAT ONE FACTOR'S ANSWER READS AS — message 74 row 7k.
 *
 * ## ⚠️ IT RESOLVES **TWO** STORED SHAPES, AND THAT IS NOT DEFENSIVENESS
 *
 * `Recommendation.rationaleFactors` is a `Json` column. Rows written before owner decision
 * 167 ruling 12 hold six STRINGS — a broker's own sentence about a real recommendation — and
 * rows written after hold `{ code, note? }`.
 *
 * ⛔ NOTHING IS MIGRATED. Mapping an old sentence onto one of the ready reasons would be
 * inventing which one the broker meant, on a document a client was SENT. ⟶ An old row reads as
 * exactly what it says, and this is the one place that decides so.
 *
 * ⚠️ AND A CODE THE LIST NO LONGER CARRIES READS AS THE CODE. The ready lists are the office's
 * professional vocabulary and may be reworded; a recommendation recorded under a reason since
 * dropped must not read as a recommendation with no reason for that factor.
 */
export function rationaleFactorView(
  factor: string,
  stored: unknown,
  lang: 'ar' | 'en',
): { reason: string; note: string | null } {
  if (typeof stored === 'string') {
    // Pre-ruling-12: the whole answer is the broker's sentence.
    return { reason: stored, note: null };
  }
  if (stored && typeof stored === 'object') {
    const value = stored as { code?: unknown; note?: unknown };
    const code = typeof value.code === 'string' ? value.code : '';
    const row = reasonFor(factor, code);
    return {
      reason: row ? (lang === 'ar' ? row.ar : row.en) : code,
      note:
        typeof value.note === 'string' && value.note.length > 0
          ? value.note
          : null,
    };
  }
  return { reason: '', note: null };
}

export function normalizeRecommendationRationale(
  input: RecommendationRationaleInput,
): NormalizedRecommendationRationale {
  const rationale = (input.rationale ?? '').trim();
  if (rationale.length < MIN_RATIONALE_LENGTH) {
    throw new UnprocessableEntityException(
      refusal(
        'RATIONALE_TOO_SHORT',
        `rationale must be a written summary of at least ${MIN_RATIONALE_LENGTH} characters`,
        { الأدنى: MIN_RATIONALE_LENGTH },
      ),
    );
  }

  if (
    input.rationaleFactors === null ||
    typeof input.rationaleFactors !== 'object'
  ) {
    throw new UnprocessableEntityException(
      refusal(
        'RATIONALE_FACTORS_MISSING',
        `rationaleFactors must be an object with a note for each of ${RATIONALE_FACTOR_KEYS.join(', ')}`,
      ),
    );
  }
  const factorsIn = input.rationaleFactors as Record<string, unknown>;
  const unexpected = Object.keys(factorsIn).filter(
    (k) => !(RATIONALE_FACTOR_KEYS as readonly string[]).includes(k),
  );
  if (unexpected.length > 0) {
    throw new UnprocessableEntityException(
      refusal(
        'RATIONALE_FACTORS_UNKNOWN_KEYS',
        `rationaleFactors has unknown key(s): ${unexpected.join(', ')} — expected exactly ${RATIONALE_FACTOR_KEYS.join(', ')}`,
      ),
    );
  }

  const factors = {} as RationaleFactors;
  for (const key of RATIONALE_FACTOR_KEYS) {
    const raw = factorsIn[key];
    /*
     * 🔴 OWNER DECISION 167 RULING 12 — A REASON FROM THIS FACTOR'S OWN LIST, AND A NOTE.
     *
     * ⛔ AND THE LIST IS CHECKED PER FACTOR, WHICH IS WHY THE CHECK IS HERE RATHER THAN IN THE
     * DTO. «The lowest deductible offered» is not a reason about COVERAGE; a single union over
     * all six lists would accept it there, which relocates the defect a ready list removes. This
     * function has the factor's NAME in hand, and `class-validator` does not.
     *
     * ⚠️ AND THE OBLIGATION TO ADDRESS ALL SIX SURVIVES THE RULING — Part 3.3's «never price
     * alone». What changed is how each is answered.
     */
    const given = raw as { code?: unknown; note?: unknown } | null;
    const code =
      given && typeof given === 'object' && typeof given.code === 'string'
        ? given.code.trim()
        : '';
    if (code.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'RATIONALE_FACTOR_REASON_MISSING',
          `rationaleFactors.${key} must name a reason from that factor's own list — the recommendation must address ${key}, not just price`,
        ),
      );
    }
    if (!reasonCodesFor(key).includes(code)) {
      throw new UnprocessableEntityException(
        refusal(
          'RATIONALE_FACTOR_REASON_UNKNOWN',
          `rationaleFactors.${key}: ${code} is not one of that factor's reasons`,
          { العامل: key },
        ),
      );
    }
    const note =
      given && typeof given.note === 'string' ? given.note.trim() : '';
    factors[key] = note.length > 0 ? { code, note } : { code };
  }

  return { rationale, rationaleFactors: factors };
}

// --- Conflict of interest -------------------------------------------------

/**
 * A competing quote counts as "comparable" (an offer the broker could
 * realistically have recommended instead) when its premium is no more than
 * this percentage above the recommended quote's premium. A materially more
 * expensive quote is not a "comparable/better-value competing offer"
 * (policy-lifecycle.md § "The rules that aren't obvious").
 *
 * DRAFT, UNSOURCED — no CBJ / Part-3.3 document specifies the band; this is
 * an `ibms-app` product decision (same status as #9's 10% under-insurance
 * threshold and #13's BI-period ceiling). Recorded in
 * `ibms-brain/meta/context/policy-lifecycle.md` § "The rules that aren't
 * obvious" (filed via `/brain-gap` at Part C #16) — replace with a real
 * market-practice figure when one surfaces.
 */
export const COI_COMPARABLE_PREMIUM_BAND_PERCENT = 10;

/**
 * "Materially higher commission": the recommended insurer's commission rate
 * exceeds the best comparable competitor's by at least this many percentage
 * points. Absolute percentage-point difference, not a ratio — a predictable
 * gate.
 *
 * DRAFT, UNSOURCED — same status as the band above; recorded in the same
 * `policy-lifecycle.md` § "The rules that aren't obvious" `/brain-gap`.
 */
export const COI_MATERIAL_COMMISSION_DIFF_POINTS = 2;

/** A quote as the COI heuristic sees it. `commissionRatePercent` /
 * `premium` are decimal strings or `Prisma.Decimal` (whatever the caller
 * has). `commissionRatePercent` null = the insurer did not quote a rate. */
export interface CoiQuote {
  id: string;
  insurerId: string;
  premium: MoneyInput;
  commissionRatePercent: MoneyInput | null;
}

export interface CoiResult {
  flagged: boolean;
  /** The comparable competitor whose materially-lower commission triggered
   * the flag — `null` when not flagged. */
  competingQuotationId: string | null;
  /** recommended rate − competitor rate, 2dp string — `null` when not flagged. */
  commissionDiffPercent: string | null;
}

/** Percentage-rate subtraction: a commission rate is a ratio, not a stored
 * JOD amount, so it does not go through `subtractMoney` (fils scale). It
 * still uses `toMoney` for an exact Decimal parse and the codebase's one
 * fixed rounding mode, quantized to the `@db.Decimal(5, 2)` scale — same
 * reuse `comparison.config.ts`'s `normalizeScore` makes. */
function rateMinus(a: MoneyInput, b: MoneyInput): Prisma.Decimal {
  return toMoney(a, 'coiRate')
    .minus(toMoney(b, 'coiRate'))
    .toDecimalPlaces(2, MONEY_ROUNDING);
}

/**
 * The automatic conflict-of-interest check (backlog Part C #16 requirement
 * 3). Flags when the recommended quote's insurer earns a materially higher
 * commission rate than a *comparable* competing quote (one priced within
 * `COI_COMPARABLE_PREMIUM_BAND_PERCENT` of the recommended premium).
 *
 *   - `recommended.commissionRatePercent` unknown → cannot assess → not
 *     flagged (documented gap: capture the rate at #13 to enable the check).
 *   - No comparable competitor with a known rate → not flagged.
 *   - Otherwise: take the comparable competitor with the LOWEST commission
 *     rate (tie-break: lowest premium, then id — deterministic); flag when
 *     `recommendedRate − thatRate >= COI_MATERIAL_COMMISSION_DIFF_POINTS`.
 *
 * `competitors` must already exclude the recommended quote and be limited to
 * current-version quotes on the same Opportunity.
 */
export function detectConflictOfInterest(
  recommended: CoiQuote,
  competitors: readonly CoiQuote[],
): CoiResult {
  const notFlagged: CoiResult = {
    flagged: false,
    competingQuotationId: null,
    commissionDiffPercent: null,
  };

  if (recommended.commissionRatePercent == null) return notFlagged;

  // premium ceiling for "comparable" = recommended premium + band%
  const ceiling = addMoney(
    recommended.premium,
    applyPercentage(recommended.premium, COI_COMPARABLE_PREMIUM_BAND_PERCENT),
  );

  const comparable = competitors
    .filter(
      (c) =>
        c.commissionRatePercent != null &&
        compareMoney(c.premium, ceiling) <= 0,
    )
    .sort((a, b) => {
      const byRate = compareMoney(
        a.commissionRatePercent as MoneyInput,
        b.commissionRatePercent as MoneyInput,
      );
      if (byRate !== 0) return byRate;
      const byPremium = compareMoney(a.premium, b.premium);
      if (byPremium !== 0) return byPremium;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

  const best = comparable[0];
  if (!best) return notFlagged;

  const diff = rateMinus(
    recommended.commissionRatePercent,
    best.commissionRatePercent as MoneyInput,
  );
  if (compareMoney(diff, COI_MATERIAL_COMMISSION_DIFF_POINTS) < 0) {
    return notFlagged;
  }

  return {
    flagged: true,
    competingQuotationId: best.id,
    commissionDiffPercent: diff.toFixed(2),
  };
}

/** recommended rate − a *specific* competitor's rate, 2dp string. For the
 * disclosure step when the discloser overrode `competingQuotationId`. */
export function commissionDiffAgainst(
  recommendedRatePercent: MoneyInput,
  competitorRatePercent: MoneyInput,
): string {
  return rateMinus(recommendedRatePercent, competitorRatePercent).toFixed(2);
}

// --- Approval gate ------------------------------------------------------

/**
 * The senior-officer approval gate (backlog Part C #16 requirement 2): the
 * recommended quote's premium exceeds the Opportunity's configurable
 * `targetPremiumThreshold`. No threshold set → never required.
 */
export function approvalRequired(
  recommendedPremium: MoneyInput,
  targetPremiumThreshold: MoneyInput | null,
): boolean {
  if (targetPremiumThreshold == null) return false;
  return compareMoney(recommendedPremium, targetPremiumThreshold) > 0;
}

// --- Audit snapshot ---------------------------------------------------

/**
 * Metadata + money + gate flags for an `AuditLogEntry.afterValue`.
 * Deliberately excludes the free-text `rationale` / `rationaleFactors` notes
 * (the broker's professional reasoning — Confidential, Part 6.1; carried as
 * presence booleans, same "metadata not body" shape as #12 / #13 / #15).
 */
export function recommendationAuditSnapshot(row: {
  opportunityId: string;
  recommendedQuotationId: string;
  draftedByUserId: string;
  approvalRequired: boolean;
  conflictOfInterestFlagged: boolean;
  coiCompetingQuotationId: string | null;
  coiCommissionDiffPercent: Prisma.Decimal | null;
  rationale: string;
  rationaleFactors: unknown;
}): Prisma.InputJsonObject {
  const factorKeys =
    row.rationaleFactors && typeof row.rationaleFactors === 'object'
      ? Object.keys(row.rationaleFactors)
      : [];
  return {
    opportunityId: row.opportunityId,
    recommendedQuotationId: row.recommendedQuotationId,
    draftedByUserId: row.draftedByUserId,
    approvalRequired: row.approvalRequired,
    conflictOfInterestFlagged: row.conflictOfInterestFlagged,
    coiCompetingQuotationId: row.coiCompetingQuotationId,
    coiCommissionDiffPercent:
      row.coiCommissionDiffPercent === null
        ? null
        : row.coiCommissionDiffPercent.toFixed(2),
    hasRationale: row.rationale.trim().length > 0,
    rationaleFactorsComplete: RATIONALE_FACTOR_KEYS.every((k) =>
      factorKeys.includes(k),
    ),
  };
}

/** Money as a fixed 3dp string (re-export of the util for the service /
 * view layer, so a caller never re-implements formatting). */
export { formatMoney };
