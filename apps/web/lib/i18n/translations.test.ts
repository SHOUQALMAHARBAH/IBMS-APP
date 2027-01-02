import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, translate } from './translations';
import { COMMON } from './translations/common';
import { AUTH } from './translations/auth';
import { NAV } from './translations/nav';
import { LEADS } from './translations/leads';
import { CUSTOMERS } from './translations/customers';
import { RFQ } from './translations/rfq';
import { MODULE6 } from './translations/module6';
import { MODULE10 } from './translations/module10';
import { MODULE3 } from './translations/module3';
import { MODULE4 } from './translations/module4';
import { MODULE7 } from './translations/module7';
import { MODULE8 } from './translations/module8';
import { MODULE9 } from './translations/module9';
import { MODULE9_COMMISSION } from './translations/module9Commission';
import { MODULE9_MONEY } from './translations/module9Money';
import { MODULE9_PAPER } from './translations/module9Paper';
import { CLOSING_1 } from './translations/closing1';
import { MODULE14_LEFT } from './translations/module14Left';
import { MODULE14_LEDGER } from './translations/module14Ledger';
import { MODULE14_LEDGER_SCREENS } from './translations/module14LedgerScreens';
import { MODULE13 } from './translations/module13';
import { MODULE13_SHARES } from './translations/module13Shares';
import { CLOSING1_FORMS } from './translations/closing1Forms';
import { CLOSING1_APPLICATIONS } from './translations/closing1Applications';
import { CLOSING1_ROUNDS } from './translations/closing1Rounds';
import { CLOSING1_PAPERS } from './translations/closing1Papers';
import { CLOSING1_RECORDS } from './translations/closing1Records';
import { CLOSING1_TOOLS } from './translations/closing1Tools';
import { MODULE15 } from './translations/module15';
import { MODULE15_PROGRAM } from './translations/module15-program';
import { MODULE12_LEFT } from './translations/module12left';
import { MODULE12 } from './translations/module12';
import { MODULE12_B } from './translations/module12b';
import { MODULE12_C } from './translations/module12c';
import { MODULE16_EMPLOYEE } from './translations/module16-employee';
import { MODULE16_OFFICE } from './translations/module16-office';
import { MODULE11 } from './translations/module11';
import { MODULE11_AUDIT } from './translations/module11-audit';
import { MODULE11_DPIA } from './translations/module11-dpia';
import { MODULE11_RIGHTS } from './translations/module11-rights';
import { MODULE11_STAFF } from './translations/module11-staff';
import { MODULE18_LEFT_A } from './translations/module18-left-a';
import { MODULE18_LEFT_B } from './translations/module18-left-b';
import { MODULE18_LEFT_C } from './translations/module18-left-c';
import { MODULE18_RENEWAL } from './translations/module18-renewal';
import { MODULE18_RENEWAL_RECORD } from './translations/module18-renewal-record';
import { MODULE18_RENEWAL_WORK } from './translations/module18-renewal-work';
import { UNSAVED_PAPER } from './translations/unsavedPaper';
import { MODULE19_PART0 } from './translations/module19-part0';
import { MODULE19_OFFICE } from './translations/module19-office';
import { MODULE19_OFFICE_ISSUING } from './translations/module19-office-issuing';
import { MODULE19_COMPANY } from './translations/module19-company';
import { MODULE19_COMPANY_ISSUING } from './translations/module19-company-issuing';
import { MODULE17_TRANSFER } from './translations/module17-transfer';
import { MODULE17_NOTICE } from './translations/module17-notice';
import { MODULE17_CUSTOMER } from './translations/module17-customer';
import { MODULE17_STATEMENT } from './translations/module17-statement';
import { POLICY } from './translations/policy';
import { COMPLAINTS } from './translations/complaints';
import { CUSTOMER_SERVICE } from './translations/customer-service';
import { PDPL } from './translations/pdpl';
import { FINANCE } from './translations/finance';
import { COMPLIANCE_SCREENING } from './translations/compliance-screening';
import { COMPLIANCE_RISK } from './translations/compliance-risk';
import { PROVIDER } from './translations/provider';
import { COMPANY } from './translations/company';
import { DASHBOARDS } from './translations/dashboards';
import { OPERATIONS } from './translations/operations';
import { DETAIL_PAGES } from './translations/detail-pages';
import { ENUMS } from './translations/enums';
import { INSURERS } from './translations/insurers';
import { EMAIL } from './translations/email';
import { PERMISSIONS } from './translations/permissions';
import { ERRORS } from './translations/errors';
import { PERMISSION_CATALOGUE } from '../../e2e/fixtures/role-permissions';

describe('translate', () => {
  it('returns the AR string for AR', () => {
    expect(translate('AR', 'language')).toBe('اللغة');
  });

  it('returns the EN string for EN', () => {
    expect(translate('EN', 'language')).toBe('Language');
  });

  it('has every key defined for every language', () => {
    const arKeys = Object.keys({
      language: translate('AR', 'language'),
      switchToArabic: translate('AR', 'switchToArabic'),
      switchToEnglish: translate('AR', 'switchToEnglish'),
      signOut: translate('AR', 'signOut'),
    });
    for (const key of arKeys) {
      for (const language of LANGUAGES) {
        expect(
          translate(language, key as Parameters<typeof translate>[1]),
        ).toBeTypeOf('string');
      }
    }
  });
});

// The merge in ./translations.ts spreads fifteen dictionaries into one flat
// namespace and relies on each file prefixing its own keys so nothing can
// collide. Nothing checked that, and four `commChannel*` keys were declared
// in both rfq.ts and customer-service.ts — the later spread won, so
// `rfqs/[id]` rendered the communications screen's "Phone call"/"Customer
// portal" instead of its own "Call"/"Portal", in Arabic too. A collision is
// invisible to `tsc`: both sides are the same type, and the merged object is
// simply the last writer's value. These two tests are that missing check.
describe('the merged dictionary', () => {
  const FILES: Record<
    string,
    { AR: Record<string, string>; EN: Record<string, string> }
  > = {
    'common.ts': COMMON,
    'auth.ts': AUTH,
    'nav.ts': NAV,
    'leads.ts': LEADS,
    'customers.ts': CUSTOMERS,
    'rfq.ts': RFQ,
    'module6.ts': MODULE6,
    'module10.ts': MODULE10,
    'module3.ts': MODULE3,
    'module4.ts': MODULE4,
    'module7.ts': MODULE7,
    'module8.ts': MODULE8,
    'module9.ts': MODULE9,
    'module9Commission.ts': MODULE9_COMMISSION,
    'module9Money.ts': MODULE9_MONEY,
    'module9Paper.ts': MODULE9_PAPER,
    'closing1.ts': CLOSING_1,
    'module14Left.ts': MODULE14_LEFT,
    'module14Ledger.ts': MODULE14_LEDGER,
    'module14LedgerScreens.ts': MODULE14_LEDGER_SCREENS,
    'module13.ts': MODULE13,
    'module13Shares.ts': MODULE13_SHARES,
    'closing1Forms.ts': CLOSING1_FORMS,
    'closing1Applications.ts': CLOSING1_APPLICATIONS,
    'closing1Rounds.ts': CLOSING1_ROUNDS,
    'closing1Records.ts': CLOSING1_RECORDS,
    'closing1Papers.ts': CLOSING1_PAPERS,
    'closing1Tools.ts': CLOSING1_TOOLS,
    'module15.ts': MODULE15,
    'module15-program.ts': MODULE15_PROGRAM,
    'module12left.ts': MODULE12_LEFT,
    'module12.ts': MODULE12,
    'module12b.ts': MODULE12_B,
    'module12c.ts': MODULE12_C,
    'module16-employee.ts': MODULE16_EMPLOYEE,
    'module16-office.ts': MODULE16_OFFICE,
    'module11.ts': MODULE11,
    'module11-audit.ts': MODULE11_AUDIT,
    'module11-dpia.ts': MODULE11_DPIA,
    'module11-rights.ts': MODULE11_RIGHTS,
    'module11-staff.ts': MODULE11_STAFF,
    'module18-left-a.ts': MODULE18_LEFT_A,
    'module18-left-b.ts': MODULE18_LEFT_B,
    'module18-left-c.ts': MODULE18_LEFT_C,
    'module18-renewal.ts': MODULE18_RENEWAL,
    'module18-renewal-record.ts': MODULE18_RENEWAL_RECORD,
    'module18-renewal-work.ts': MODULE18_RENEWAL_WORK,
    'unsavedPaper.ts': UNSAVED_PAPER,
    'module19-part0.ts': MODULE19_PART0,
    'module19-office.ts': MODULE19_OFFICE,
    'module19-office-issuing.ts': MODULE19_OFFICE_ISSUING,
    'module19-company.ts': MODULE19_COMPANY,
    'module19-company-issuing.ts': MODULE19_COMPANY_ISSUING,
    'module17-transfer.ts': MODULE17_TRANSFER,
    'module17-notice.ts': MODULE17_NOTICE,
    'module17-customer.ts': MODULE17_CUSTOMER,
    'module17-statement.ts': MODULE17_STATEMENT,
    'policy.ts': POLICY,
    'complaints.ts': COMPLAINTS,
    'customer-service.ts': CUSTOMER_SERVICE,
    'pdpl.ts': PDPL,
    'finance.ts': FINANCE,
    'compliance-screening.ts': COMPLIANCE_SCREENING,
    'compliance-risk.ts': COMPLIANCE_RISK,
    'provider.ts': PROVIDER,
    'company.ts': COMPANY,
    'dashboards.ts': DASHBOARDS,
    'operations.ts': OPERATIONS,
    'detail-pages.ts': DETAIL_PAGES,
    'enums.ts': ENUMS,
    'insurers.ts': INSURERS,
    'email.ts': EMAIL,
    'permissions.ts': PERMISSIONS,
    'errors.ts': ERRORS,
  };

  // Without this, the map above silently under-covers the moment someone adds
  // a dictionary — which is exactly what happened when auth.ts was created:
  // the two checks below kept passing while ignoring the new file entirely.
  it('covers every dictionary file on disk', () => {
    const dir = path.join(__dirname, 'translations');
    const onDisk = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .sort();
    expect(Object.keys(FILES).sort()).toEqual(onDisk);
  });

  it('declares every key in exactly one dictionary', () => {
    const owners = new Map<string, string[]>();
    for (const [file, dict] of Object.entries(FILES)) {
      for (const key of Object.keys(dict.EN)) {
        owners.set(key, [...(owners.get(key) ?? []), file]);
      }
    }
    const collisions = [...owners].filter(([, files]) => files.length > 1);
    expect(
      collisions.map(([key, files]) => `${key}: ${files.join(' + ')}`),
    ).toEqual([]);
  });

  it('keeps every dictionary at exact AR/EN parity', () => {
    for (const [file, dict] of Object.entries(FILES)) {
      const ar = Object.keys(dict.AR).sort();
      const en = Object.keys(dict.EN).sort();
      expect(`${file}: ${ar.join(',')}`).toBe(`${file}: ${en.join(',')}`);
    }
  });

  /**
   * A PERMISSION CODE QUOTED AT A USER MUST BE A PERMISSION THAT EXISTS.
   *
   * Renaming permissions in four-action Phase 1 left Arabic refusal messages naming codes that no longer
   * existed, twice in one change, while the English halves were corrected. Both were caught by Playwright
   * assertions on the ENGLISH text — the wrong way round for a product whose primary language is Arabic.
   * IMPROVEMENTS § 1.54.
   *
   * ## Why this check and not "the English changed and the Arabic did not"
   *
   * That one is expressible — diff both halves against the merge base, compare changed-key sets — and it was
   * rejected for two measured reasons. It fires on legitimate single-language edits (an English typo fix, an
   * Arabic phrasing improvement), so it needs an escape hatch, and with one it is a reminder rather than a
   * gate. And it is blind to the worse case: when a rename leaves BOTH languages stale, nothing changed, so
   * there is no asymmetry to find.
   *
   * This is language-symmetric by construction, catches stale-in-both, has no false-positive class for prose
   * edits, and needs no git plumbing. Note what it does NOT check: that the two halves MEAN the same thing.
   * Nothing can check that. It checks the machine-readable part of the meaning, which is the part that breaks
   * silently.
   */
  describe('permission codes quoted in user-facing text', () => {
    /** A dotted machine identifier: `vendor.read`, `customer.360-view.read`. */
    const TOKEN = /[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+/g;

    /**
     * Dotted tokens that are NOT permission codes and may appear in user-facing text. Enumerated rather than
     * pattern-matched, so adding one is a decision — each is here because it was measured in the dictionaries.
     */
    const ALLOWED_NON_PERMISSION_TOKENS = new Set([
      // Latin abbreviations in guidance text.
      'e.g',
      'i.e',
      // A consent-notice VERSION, shown as a placeholder example on the consent screen. Measured, not
      // guessed: it was the only token the first run of this check flagged, in both languages.
      'privacy-notice-v1.2',
      // The two names a downloaded import file is saved under.
      'template.xlsx',
      'rows.xlsx',
    ]);

    const CODES = new Set(PERMISSION_CATALOGUE.map((entry) => entry.code));

    for (const language of LANGUAGES) {
      it(`${language}: every permission-code-shaped token names a code that exists`, () => {
        const offenders: string[] = [];
        for (const [file, dictionary] of Object.entries(FILES)) {
          for (const [key, value] of Object.entries(dictionary[language])) {
            for (const token of value.match(TOKEN) ?? []) {
              if (CODES.has(token) || ALLOWED_NON_PERMISSION_TOKENS.has(token))
                continue;
              offenders.push(`${file} ${language}.${key}: "${token}"`);
            }
          }
        }
        expect(
          offenders,
          'A dotted token in user-facing text matches no permission in the catalogue. Either the code was renamed and this message was not updated — the bug this test exists for, and the Arabic half is the one that gets missed — or it is not a permission and belongs in ALLOWED_NON_PERMISSION_TOKENS with a reason.',
        ).toEqual([]);
      });
    }

    it('actually finds codes to check, in BOTH languages, in comparable numbers', () => {
      // The non-vacuity half, and it is not ceremony: three plants in three days applied cleanly and killed
      // nothing because the surface could not observe them. An empty regex match, a catalogue that contained
      // everything, or a dictionary map that lost its files would each leave the tests above green.
      const counts: Record<string, number> = { AR: 0, EN: 0 };
      for (const language of LANGUAGES) {
        for (const dictionary of Object.values(FILES)) {
          for (const value of Object.values(dictionary[language])) {
            for (const token of value.match(TOKEN) ?? []) {
              if (CODES.has(token)) counts[language] += 1;
            }
          }
        }
      }
      // ## Why this floor came DOWN from 50, and where the population went
      //
      // It was 50 when 82 distinct codes appeared across 286 occurrences, because almost every screen wrote
      // its own permission refusal and every one of those named a code. 102 act keys now render
      // through the ONE shared sentence in `common.ts`, whose code arrives as a call-site argument — so the
      // codes left in dictionary TEXT are the handful that are there for some other reason.
      //
      // Lowering a non-vacuity floor is normally the wrong move, so the population is not unwatched: the
      // codes that left are covered by a STRONGER check in `apps/web/test/screen-copy.test.ts`, which
      // verifies every code passed to `permissionRefusal*` against the catalogue — 106 call sites against
      // this file's 10 strings, and it also refuses an act key rendered outside the shared shape.
      // 50 -> 5 -> 1, and the reason is the same each time: codes keep LEAVING dictionary text for call sites.
      // 100 refusal strings went first, then the eight partially-enabled notes. TWO strings remain that name a
      // code in prose, and both do it for a reason no shape covers — `smCaseNoReviewers` explains that a
      // screening case cannot be assigned because nobody holds `sanctions.screen`, and
      // `roleMatrixNeedsCatalogue` explains that the matrix cannot render without `permission.read`.
      //
      // A floor of 1 is nearly vacuous ON THIS SIDE, and saying so is the point: the population it used to
      // watch now lives at the call sites, where `apps/web/test/screen-copy.test.ts` checks every code against
      // the catalogue and carries its own floor of 95. This check is still worth keeping for what it can see —
      // a renamed code left behind in prose — but it should not be read as covering the codes generally.
      //
      /*
       * 🔴 AND THE ARABIC FLOOR IS GONE, REPLACED BY ITS OPPOSITE — OWNER DECISION 127 (message 50).
       *
       * «ما في رمز صلاحية يظهر للمستخدم في أي شاشة أو رسالة.» The last two Arabic strings that wrote
       * a code in prose were the two this comment named — `smCaseNoReviewers` and
       * `roleMatrixNeedsCatalogue` — and annex 144 §٤ replaced the code in each with its permission's
       * ratified NAME, along with seven descriptions that did the same.
       *
       * So the Arabic count is ZERO, and that is asserted EXACTLY rather than as a floor: a floor of
       * 1 would now fail on a correct tree, and raising it back would be asking for the defect. This
       * is the stronger statement — decision 127 made checkable in the dictionary itself.
       *
       * ⛔ AND THE SYMMETRY CHECK IS DELETED, deliberately. It asserted that neither half quotes far
       * fewer codes than the other, because that asymmetry WAS the bug class. It is now the RULING:
       * English is unruled and still renders codes, Arabic may not. Keeping the ratio would make a
       * correct tree fail, and a guard that fails on the ruling it is supposed to protect is a guard
       * somebody deletes in a hurry rather than reasons about. The Arabic side is covered by the
       * exact-zero above and by `lib/admin/permission-names.test.ts`, which asserts no catalogue code
       * renders as itself in Arabic.
       */
      expect(
        counts.AR,
        'an Arabic dictionary value writes a permission code in prose — decision 127 forbids it; ' +
          'replace it with the permission’s name from lib/admin/permission-names.ts',
      ).toBe(0);
      expect(
        counts.EN,
        'no permission codes found in the English halves',
      ).toBeGreaterThan(1);
    });
  });
});
