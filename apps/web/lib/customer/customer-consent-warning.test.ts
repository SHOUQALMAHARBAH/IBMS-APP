import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { onboardingConsentWarningApplies } from './onboarding-consent';
import { lookupOptional } from '../i18n/translations';

/**
 * 🔴 OWNER DECISION 167/8 — AN ACTIVE CUSTOMER WITH NO ONBOARDING CONSENT IS WARNED ABOUT, AND
 * DECISION 179 ROW ٤ IS THE SENTENCE.
 *
 * ## THE THREE CLAIMS, AND EACH IS A DIFFERENT KIND
 *
 *  1. THE PREDICATE, over all four combinations — and the two that must NOT warn matter more than
 *     the one that must. A warning on a prospective file, or on a consented one, is the noise that
 *     teaches a reader to click past the one that matters.
 *  2. THE TWO SOURCES AGREE. The web copy is a mirror (`apps/web` does not depend on `apps/api`),
 *     and a mirror with nothing checking it is a second source of truth that goes stale silently.
 *     Behaviour is compared, not text: two files that read differently but answer the same way are
 *     fine, and two that read alike and answer differently are the defect.
 *  3. HER SENTENCE IS HERS, re-sliced from decision 179 — and it is NOT the marketing one, which
 *     her own source column points at as the pattern.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const D179 = join(REPO, 'docs', 'decision-179-rules-words.md');
const API_CONFIG = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'customer',
  'onboarding-consent.config.ts',
);

const CASES = [
  { status: 'ACTIVE', hasOnboardingConsent: false, warns: true },
  { status: 'ACTIVE', hasOnboardingConsent: true, warns: false },
  { status: 'PROSPECTIVE', hasOnboardingConsent: false, warns: false },
  { status: 'PROSPECTIVE', hasOnboardingConsent: true, warns: false },
  { status: 'PENDING_KYC', hasOnboardingConsent: false, warns: false },
  { status: 'CLOSED', hasOnboardingConsent: false, warns: false },
] as const;

describe('owner decision 167/8 — when the file warns', () => {
  for (const c of CASES) {
    it(`${c.status} + consent=${String(c.hasOnboardingConsent)} ⟶ ${c.warns ? 'warns' : 'silent'}`, () => {
      expect(
        onboardingConsentWarningApplies({
          status: c.status,
          hasOnboardingConsent: c.hasOnboardingConsent,
        }),
      ).toBe(c.warns);
    });
  }

  it('⛔ exactly ONE of the six cases warns — the predicate is not a constant', () => {
    // Non-vacuity with teeth: a predicate stuck at `true` passes the one positive case above and a
    // predicate stuck at `false` passes the five negatives. Counting is what catches both.
    const warned = CASES.filter((c) =>
      onboardingConsentWarningApplies({
        status: c.status,
        hasOnboardingConsent: c.hasOnboardingConsent,
      }),
    );
    expect(warned).toHaveLength(1);
    expect(warned[0].status).toBe('ACTIVE');
    expect(warned[0].hasOnboardingConsent).toBe(false);
  });
});

describe('owner decision 167/8 — the api and the web answer the same way', () => {
  /**
   * The api's predicate, EVALUATED from its own source.
   *
   * ⚠️ Read and `new Function`-ed rather than imported, because this test runs in the web workspace
   * and `apps/web` has no path to `apps/api`. ⛔ And the SOURCE is what is evaluated, so a change
   * to the api's body is what this sees — not a copy of it kept here, which would make the
   * comparison circular.
   */
  function apiPredicate(): (i: {
    status: string;
    hasOnboardingConsent: boolean;
  }) => boolean {
    const src = readFileSync(API_CONFIG, 'utf8');
    const body = src.match(
      /export function onboardingConsentWarningApplies\([\s\S]*?\{\s*(return[\s\S]*?;)\s*\}/,
    );
    expect(
      body,
      'onboardingConsentWarningApplies is gone from the api config, or its shape changed — the ' +
        'web mirror has nothing to be compared against',
    ).toBeTruthy();
    const expr = body![1]
      .replace(/^return\s+/, '')
      .replace(/;$/, '')
      .replace(/input\./g, 'i.');
    return new Function('i', `return (${expr});`) as (i: {
      status: string;
      hasOnboardingConsent: boolean;
    }) => boolean;
  }

  it('agree over every combination, including the statuses that must stay silent', () => {
    const api = apiPredicate();
    for (const c of CASES) {
      const input = {
        status: c.status,
        hasOnboardingConsent: c.hasOnboardingConsent,
      };
      expect(
        api(input),
        `the api and the web disagree about ${c.status}/${String(c.hasOnboardingConsent)}`,
      ).toBe(onboardingConsentWarningApplies(input));
    }
  });

  it('and the api names the SAME consent purpose the customer file captures', () => {
    // ⛔ «موافقة تهيئة» is `KYC_AML`, which is what `/customers/[id]` captures through
    // `ConsentCaptureWidget purpose="KYC_AML"` and what `customerConsentLabel` calls «موافقة
    // التهيئة / اعرف عميلك». A warning keyed on a DIFFERENT purpose would fire beside a control
    // that cannot clear it.
    const src = readFileSync(API_CONFIG, 'utf8');
    expect(src).toContain("ONBOARDING_CONSENT_PURPOSE = 'KYC_AML'");
    const screen = readFileSync(
      join(REPO, 'apps', 'web', 'app', '(app)', 'customers', '[id]', 'page.tsx'),
      'utf8',
    );
    expect(screen).toContain('purpose="KYC_AML"');
  });
});

describe('decision 179 row ٤ — the sentence is hers', () => {
  function ratified(): string {
    const rows = readFileSync(D179, 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('| ٤ |'));
    expect(rows, 'decision 179 must carry exactly one row ٤').toHaveLength(1);
    const spans = [...rows[0].matchAll(/\*\*«([^»]*)»\*\*/g)].map((m) => m[1]);
    expect(spans, 'row ٤ must quote exactly one span in her bold').toHaveLength(1);
    return spans[0];
  }

  it('the shipped Arabic IS her sentence, byte for byte', () => {
    expect(lookupOptional('AR', 'customerNoOnboardingConsentWarning')).toBe(
      ratified(),
    );
  });

  it('⛔ and it is NOT the marketing sentence her source column points at', () => {
    /*
     * Her source column reads «على نمط #٣٥ من ١٧٢» — patterned on `errNoMarketingConsent`. Alike
     * on purpose and DIFFERENT on purpose: that one is about MARKETING consent and refuses a send,
     * this one is about the ONBOARDING consent and refuses nothing.
     *
     * One key serving both would make a single sentence answer two different questions — decision
     * 157 ruling 2's lesson about a key that cannot move.
     */
    const mine = lookupOptional('AR', 'customerNoOnboardingConsentWarning');
    const marketing = lookupOptional('AR', 'errNoMarketingConsent');
    expect(marketing, 'errNoMarketingConsent is gone — the comparison is vacuous').toBeTruthy();
    expect(mine).not.toBe(marketing);
  });

  it('and the English half exists and is not the Arabic', () => {
    const en = lookupOptional('EN', 'customerNoOnboardingConsentWarning');
    expect(en).toBeTruthy();
    expect(en).not.toMatch(/[؀-ۿ]/);
  });
});
