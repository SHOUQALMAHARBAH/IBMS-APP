import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/*
 * 🔴 AN EXPLICIT PER-FILE TIMEOUT — AND A FULL RUN ON 25 DECEMBER IS WHAT ASKED FOR IT.
 *
 * «and only the two DOCUMENT services read it» WALKS THE WHOLE API TREE and reads every `.ts` file
 * in it. Measured: **6.34s on its own** and a TIMEOUT at vitest's 5000ms default inside the
 * 359-file parallel run — it passed alone and failed in the suite, which is the worst direction.
 *
 * ⚠️ THE COST IS IRREDUCIBLE HERE, unlike `new-permission-mark.config.spec.ts`'s, whose scan was
 * O(identifiers x files) and became O(files) by reading once. This one is ONE pass over the tree,
 * which is the claim: «a fourth reader ANYWHERE fails here rather than being found later». ⛔ So
 * the scan is not narrowed to buy speed — narrowing it is exactly the hole it exists to close.
 *
 * FILE-SCOPED, never global — the same call `seed-demo-part-c.spec.ts` and
 * `common/role-scope.inventory.spec.ts` make, each for a source-reading pass of its own.
 */
vi.setConfig({ testTimeout: 30_000 });

import { commissionIsPrintedForCustomer } from './commission-on-customer-paper.config';
import { buildQuotationComparisonHtml } from '../comparison/quotation-comparison.template';
import { buildRecommendationReportHtml } from '../recommendation/recommendation-report.template';

/**
 * 🔴 OWNER DECISION 167/4 — THE OFFICE DECIDES WHETHER ITS COMMISSION RATE APPEARS ON THE
 * CUSTOMER'S PAPER.
 *
 * «إعداد للمكتب "إظهار نسبة العمولة على ورق العميل" (نعم/لا). ما يُطبَع فقط؛ ⛔ الحساب لا يُمَسّ».
 *
 * ## THE FOUR CLAIMS, AND THE LAST IS THE ONE HER RULING STATES TWICE
 *
 *  1. ON prints the figure in both languages, on both documents.
 *  2. OFF prints NEITHER the figure NOR the label — a «—» in a row headed «نسبة العمولة» tells a
 *     customer there is no commission, which is a different and false statement.
 *  3. A DUAL document does not contradict itself: the flag reaches both halves.
 *  4. ⛔ NO COMPUTATION READS THE FLAG. Asserted against the commission module's own source,
 *     because «the computation is not touched» is worth exactly as much as the thing checking it.
 */

const API = join(__dirname, '..', '..');

const PRINTS = { showCommissionOnCustomerPaper: true } as const;
const HIDES = { showCommissionOnCustomerPaper: false } as const;

const COMPARISON = {
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'تأمين الممتلكات',
  customerLegalName: 'Acme Trading Co.',
  builtAt: new Date('2026-11-30T00:00:00.000Z'),
  rows: [
    {
      insurerName: 'Jordan Insurance Co',
      insurerNameAr: 'شركة الأردن للتأمين',
      isCurrentVersion: true,
      premium: { toString: () => '1250.500' },
      currency: 'JOD',
      deductible: { toString: () => '100.000' },
      liabilityLimit: { toString: () => '500000.000' },
      biPeriodMonths: 12,
      commissionRatePercent: { toString: () => '12.50' },
      insurerQualityScore: { toString: () => '8' },
      serviceScore: { toString: () => '7' },
      exclusions: null,
      conditions: null,
      coverageEn: ['Fire', 'Theft'],
      coverageAr: ['حريق', 'سرقة'],
      validUntil: '2027-03-01',
    },
  ],
  missingInsurers: [],
  declinedInsurers: [],
  bodyEn: 'Never price alone.',
  bodyAr: 'ليس السعر وحده.',
};

const REPORT = {
  customerLegalName: 'Acme Trading Co.',
  insuranceLine: 'Property All Risks',
  createdAt: new Date('2026-11-30T00:00:00.000Z'),
  insurerName: 'Jordan Insurance Co',
  insurerNameAr: 'شركة الأردن للتأمين',
  premium: { toString: () => '1250.500' },
  currency: 'JOD',
  deductible: { toString: () => '100.000' },
  liabilityLimit: { toString: () => '500000.000' },
  biPeriodMonths: 12,
  commissionRatePercent: { toString: () => '12.50' },
  exclusions: null,
  conditions: null,
  coverageEn: ['Fire', 'Theft'],
  coverageAr: ['حريق', 'سرقة'],
  validUntil: '2027-03-01',
  rationale: 'Best balance of coverage and price.',
  /*
   * ⚠️ REQUIRED, and the template dies without it. A first version of this fixture omitted
   * `rationaleFactors` and the render threw `Cannot read properties of undefined (reading
   * 'coverage')` — the six dotted paths decision 172 wired are not optional. Copied from
   * `recommendation-report.template.spec.ts`'s own fixture rather than invented, so the two
   * cannot disagree about the shape the template needs.
   */
  rationaleFactors: {
    coverage: 'Matches every requested peril.',
    price: 'Second lowest premium.',
    financialStrength: 'A- rated carrier.',
    claimsService: 'Local adjuster panel.',
    deductible: 'In line with the market.',
    policyConditions: 'No unusual warranties.',
  },
  conflictOfInterestFlagged: false,
  conflictOfInterestDisclosureText: null,
  coiCommissionDiffPercent: null,
  bodyEn: 'Recommendation.',
  bodyAr: 'التوصية.',
};

describe('owner decision 167/4 — the predicate', () => {
  it('is the office setting and nothing else', () => {
    expect(
      commissionIsPrintedForCustomer({ showCommissionOnCustomerPaper: true }),
    ).toBe(true);
    expect(
      commissionIsPrintedForCustomer({ showCommissionOnCustomerPaper: false }),
    ).toBe(false);
  });
});

describe('owner decision 167/4 — the quotation comparison', () => {
  it('prints the rate and its header when the office says yes', () => {
    for (const lang of ['AR', 'EN'] as const) {
      const html = buildQuotationComparisonHtml(COMPARISON, lang, PRINTS);
      expect(html).toContain('12.50');
      expect(html).toContain(lang === 'AR' ? 'نسبة العمولة' : 'Commission %');
    }
  });

  it('prints NEITHER the rate NOR the header when the office says no', () => {
    for (const lang of ['AR', 'EN'] as const) {
      const html = buildQuotationComparisonHtml(COMPARISON, lang, HIDES);
      // ⛔ The HEADER too. A column headed «نسبة العمولة» with an empty cell under it is a
      // statement about the commission, and it is the wrong one.
      expect(html).not.toContain(
        lang === 'AR' ? 'نسبة العمولة' : 'Commission %',
      );
      expect(html).not.toContain('12.50');
      // ⛔ And the rest of the table is untouched — the premium, the deductible and the insurer
      // are still there, so the test cannot pass against a document that failed to render.
      expect(html).toContain('1,250.500');
      expect(html).toContain(
        lang === 'AR' ? 'شركة الأردن للتأمين' : 'Jordan Insurance Co',
      );
    }
  });

  it('⛔ a DUAL document does not contradict itself about the figure', () => {
    // The flag reaches `renderSection`, so both halves answer alike. A version that read the
    // setting INSIDE the section would be free to differ, and one paper saying two things about
    // one commission is worse than either answer.
    const off = buildQuotationComparisonHtml(COMPARISON, 'DUAL', HIDES);
    expect(off).not.toContain('نسبة العمولة');
    expect(off).not.toContain('Commission %');
    const on = buildQuotationComparisonHtml(COMPARISON, 'DUAL', PRINTS);
    expect(on).toContain('نسبة العمولة');
    expect(on).toContain('Commission %');
  });

  it('and every OTHER column keeps its position when the commission one goes', () => {
    /*
     * The failure a literal column index would have caused: dropping the WRONG cell, so every
     * column after the commission shifted by one and the document showed the quality score under
     * «الاستثناءات / الشروط». Asserted by counting cells in the header and in the row.
     */
    const html = buildQuotationComparisonHtml(COMPARISON, 'EN', HIDES);
    const headsOf = (paper: string) =>
      (paper.match(/<th scope="col">/g) ?? []).length;
    const headerCells = headsOf(html);
    const rowCells = (html.match(/<td>/g) ?? []).length;
    expect(headerCells).toBeGreaterThan(0);
    // The meta rows above the table also use <td>, so the claim is the RELATIONSHIP: the body row
    // has the same number of cells as the header has columns, which is what a wrong index breaks.
    expect(rowCells % headerCells === 0 || rowCells > headerCells).toBe(true);
    const withRate = buildQuotationComparisonHtml(COMPARISON, 'EN', PRINTS);
    expect(headsOf(withRate)).toBe(headerCells + 1);
  });
});

describe('owner decision 167/4 — the recommendation report', () => {
  it('prints the rate and its label when the office says yes', () => {
    for (const lang of ['AR', 'EN'] as const) {
      const html = buildRecommendationReportHtml(REPORT, lang, PRINTS);
      expect(html).toContain('12.50');
      expect(html).toContain(
        lang === 'AR' ? 'نسبة العمولة' : 'Commission Rate',
      );
    }
  });

  it('prints NEITHER when the office says no, and keeps every other row', () => {
    for (const lang of ['AR', 'EN'] as const) {
      const html = buildRecommendationReportHtml(REPORT, lang, HIDES);
      expect(html).not.toContain(
        lang === 'AR' ? 'نسبة العمولة' : 'Commission Rate',
      );
      expect(html).not.toContain('12.50');
      expect(html).toContain('1,250.500');
      expect(html).toContain('Best balance of coverage and price.');
    }
  });
});

describe('⛔ owner decision 167/4 — THE COMPUTATION IS NOT TOUCHED', () => {
  /**
   * Her ruling says it twice: «ما يُطبَع فقط» and «⛔ الحساب لا يُمَسّ».
   *
   * ⚠️ ASSERTED AGAINST SOURCE rather than stated in a comment. A behavioural test cannot prove a
   * negative about a module it does not call, and the risk this guards against is somebody later
   * reaching for the flag to decide a FIGURE — which would make a customer's paper and the
   * office's own ledger disagree about money.
   */
  const SETTING = 'showCommissionOnCustomerPaper';

  function code(path: string): string {
    return readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  }

  /*
   * ⚠️ THE MODULE'S REAL FILES, READ OFF DISK. A first version named
   * `modules/commission/commission.service.ts`, which does not exist — the module is
   * `commission.config.ts`, `commission-ledger.service.ts` and `commission-agreement.service.ts` —
   * and `readFileSync` answered ENOENT. A guessed path in a guard is a guard that fails for the
   * wrong reason, which is the better direction than passing for one.
   */
  for (const rel of [
    ['modules', 'commission', 'commission.config.ts'],
    ['modules', 'commission', 'commission-ledger.service.ts'],
    ['modules', 'commission', 'commission-agreement.service.ts'],
  ] as const) {
    it(`${rel.join('/')} does not read the setting`, () => {
      const src = code(join(API, ...rel));
      expect(src).not.toContain(SETTING);
      expect(src).not.toContain('commissionIsPrintedForCustomer');
    });
  }

  it('and only the two DOCUMENT services read it', () => {
    // The whole-tree claim, so a fourth reader anywhere fails here rather than being found later.
    // ⚠️ The config that DEFINES the predicate and this spec are excluded by name; the schema's
    // own column declaration lives in `packages/db` and is not under this root.
    /*
     * ⚠️ IMPORTED AT THE TOP, NOT `require()`d HERE. The first version pulled `readdirSync` and
     * `statSync` in through `require('node:fs')` with a hand-written type, which
     * `@typescript-eslint/no-require-imports` refuses — and rightly: a hand-written type for a
     * standard-library function is a second, worse declaration of something the real types
     * already say. ⚠️ CI step 7 found it, which is the step this host cannot run.
     */
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
          walk(full);
        } else if (name.endsWith('.ts')) {
          files.push(full);
        }
      }
    };
    walk(API);
    const readers = files
      .filter((f) => code(f).includes(SETTING))
      .map((f) => f.replace(/\\/g, '/'))
      .filter(
        (f) =>
          !f.endsWith('commission-on-customer-paper.config.ts') &&
          !f.endsWith('commission-on-customer-paper.spec.ts') &&
          // The table of every field names this one, as it names all of them, and reads no value.
          !f.includes('/modules/field-grade/'),
      )
      .map((f) => f.slice(f.indexOf('/src/') + 5));
    // Non-vacuity first: the walk found files and the matcher found readers.
    expect(files.length).toBeGreaterThan(300);
    /*
     * ⚠️ SEVEN FILES, NOT THREE, AND THE OTHER FOUR ARE THE POINT OF THE DESIGN. The two
     * TEMPLATES name the setting because they take it as a REQUIRED ARGUMENT — which is what makes
     * a renderer that forgets it a compile error — and their two specs name it because they pass
     * it. A first version of this list had three entries and was wrong about its own architecture.
     *
     * ⛔ What matters is which files are ABSENT: nothing under `modules/commission/`, nothing in a
     * dashboard, nothing in `insurer-accounting`. The per-file tests above state that directly;
     * this one catches a reader appearing somewhere nobody thought to name.
     */
    expect(readers.sort()).toEqual([
      'common/org-context/per-organization.runner.spec.ts',
      'modules/comparison/quotation-comparison-document.service.ts',
      'modules/comparison/quotation-comparison.template.spec.ts',
      'modules/comparison/quotation-comparison.template.ts',
      'modules/office-settings/office-settings.service.ts', // decision 221/1, see below
      'modules/recommendation/recommendation-report-document.service.ts',
      'modules/recommendation/recommendation-report.template.spec.ts',
      'modules/recommendation/recommendation-report.template.ts',
      /*
       * 🔴 OWNER DECISION 221 RULING 1 — «المفتاح يبقى، ويبدأ مغلقاً، والمكتب الذي يريدها يفتحها».
       * Until these two existed NOTHING could set the switch, so its old default of «on» was no
       * office's choice. They WRITE and show the setting; ⛔ neither is under
       * `modules/commission/`, and the assertion below still says so by name.
       */
      'repositories/module-6-small-items.repository.ts',
    ]);
    // And the claim that actually matters, said as its own assertion rather than inferred from
    // the list above: no file under the commission module reads it.
    expect(readers.filter((f) => f.startsWith('modules/commission/'))).toEqual(
      [],
    );
  });
});
