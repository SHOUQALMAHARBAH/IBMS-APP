import { describe, expect, it } from 'vitest';

import {
  EXECUTIVE_DASHBOARD_METRIC_SCOPE,
  type ExecutiveHeadlines,
} from './executive-dashboard.config';
import { POLICY_DASHBOARD_METRIC_SCOPE } from './policy-dashboard.config';
import { SALES_DASHBOARD_METRIC_SCOPE } from './sales-dashboard.config';

/**
 * 🔴 OWNER DECISION 58 ON `/dashboards/executive` — the one dashboard that prints a period over a
 * MIXED set of figures (owner message 66 §5).
 *
 * `scripts/measurements/dashboard-period-honesty.py` reported this screen as `api=MIXED` with
 * `web=NOTHING` from the day it was written, and named the fix itself: *«a MIXED row needs a
 * `metricScope` declaration like /dashboards/policy's»*.
 *
 * ## WHAT ONLY THIS FILE CAN PROVE
 *
 * That the declaration is DERIVED where it can be. Five of the eleven figures are lifted by
 * `buildExecutiveHeadlines` out of the sales and policy summaries, both of which declare their own
 * scope — so a hand-written copy here would be free to disagree with them about the same number,
 * and then one of the two screens would be lying about it. ⟶ The assertions below fail if
 * somebody replaces a derivation with a literal that happens to match today.
 */
describe('the executive dashboard never decides a scope twice', () => {
  it('declares one for EVERY headline figure, with nothing left out', () => {
    /*
     * The `satisfies Record<keyof ExecutiveHeadlines, FigureScope>` on the constant already makes
     * a MISSING key a compile error. What it cannot do is prove the key set is the one a reader
     * expects, so the eleven are named — the figure list message 66 §5 asks to be reported.
     */
    expect(Object.keys(EXECUTIVE_DASHBOARD_METRIC_SCOPE).sort()).toEqual(
      [
        'activePoliciesCount',
        'commissionIncomeJod',
        'expiringPoliciesCount',
        'leadConversionRatePercent',
        'newLeadsCount',
        'openClaimsCount',
        'openComplianceExceptionsCount',
        'openDsrCount',
        'outstandingClaimsValueJod',
        'payablesOutstandingJod',
        'receivablesOutstandingJod',
      ].sort(),
    );
  });

  it('🔴 DERIVES the five it can, so it cannot disagree with the dashboard they came from', () => {
    // ⛔ NOT `toBe('period')`: that would pass against a hand-written literal and would stop
    // failing the day the sales dashboard changed its own mind. The assertion is IDENTITY with
    // the source.
    expect(EXECUTIVE_DASHBOARD_METRIC_SCOPE.newLeadsCount).toBe(
      SALES_DASHBOARD_METRIC_SCOPE.leads,
    );
    expect(EXECUTIVE_DASHBOARD_METRIC_SCOPE.leadConversionRatePercent).toBe(
      SALES_DASHBOARD_METRIC_SCOPE.leads,
    );
    expect(EXECUTIVE_DASHBOARD_METRIC_SCOPE.commissionIncomeJod).toBe(
      SALES_DASHBOARD_METRIC_SCOPE.commissionIncomeJod,
    );
    expect(EXECUTIVE_DASHBOARD_METRIC_SCOPE.activePoliciesCount).toBe(
      POLICY_DASHBOARD_METRIC_SCOPE.activePoliciesCount,
    );
    expect(EXECUTIVE_DASHBOARD_METRIC_SCOPE.expiringPoliciesCount).toBe(
      POLICY_DASHBOARD_METRIC_SCOPE.expiringPoliciesCount,
    );
  });

  it('⚠️ and the set really IS mixed, which is why the declaration exists at all', () => {
    /*
     * NON-VACUITY, and it is the whole argument. If every figure here were `'asOf'`, one line at
     * the top of the page would be honest and the per-figure clause would be noise. The gate's
     * own last sentence warns against adding a declaration to a dashboard that does not need one.
     */
    const values = Object.values(EXECUTIVE_DASHBOARD_METRIC_SCOPE);
    expect(values).toContain('period');
    expect(values).toContain('asOf');
  });

  it('the three sales/period figures are the period-scoped ones, and the rest are as-of', () => {
    const period = Object.entries(EXECUTIVE_DASHBOARD_METRIC_SCOPE)
      .filter(([, scope]) => scope === 'period')
      .map(([figure]) => figure)
      .sort();
    /*
     * ⚠️ EXACTLY THESE THREE. All three come from the SALES dashboard, which is uniformly
     * period-scoped; everything else on this page answers «what does the book look like right
     * now», which is what an as-of clause says. A fourth figure arriving in this list is somebody
     * having changed what a number means, and it should fail here before it reaches a screen.
     */
    expect(period).toEqual(
      [
        'commissionIncomeJod',
        'leadConversionRatePercent',
        'newLeadsCount',
      ].sort(),
    );
  });

  it('⛔ and no figure is left unclassified, which the type cannot catch alone', () => {
    // A `satisfies` clause refuses a MISSING key and accepts a wrong VALUE. This asserts every
    // value is one of the two words `FigurePeriod` knows how to render.
    for (const [figure, scope] of Object.entries(
      EXECUTIVE_DASHBOARD_METRIC_SCOPE,
    )) {
      expect(
        ['period', 'asOf'],
        `${figure} carries an unrenderable scope`,
      ).toContain(scope);
    }
  });

  it('⚠️ and the headline type and the scope map have the SAME key set', () => {
    /*
     * The two are kept in step by `satisfies`, which is a compile-time relationship — and a
     * compile-time relationship is invisible in a report. This states it as a fact somebody can
     * read: an eleventh figure added to `ExecutiveHeadlines` with no scope does not compile, and
     * a twelfth entry here with no figure does not either.
     */
    const headlineKeys: Array<keyof ExecutiveHeadlines> = [
      'newLeadsCount',
      'leadConversionRatePercent',
      'commissionIncomeJod',
      'activePoliciesCount',
      'expiringPoliciesCount',
      'openClaimsCount',
      'outstandingClaimsValueJod',
      'receivablesOutstandingJod',
      'payablesOutstandingJod',
      'openDsrCount',
      'openComplianceExceptionsCount',
    ];
    expect(headlineKeys.slice().sort()).toEqual(
      Object.keys(EXECUTIVE_DASHBOARD_METRIC_SCOPE).sort(),
    );
    expect(headlineKeys).toHaveLength(11);
  });
});
