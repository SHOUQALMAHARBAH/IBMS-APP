// Part F — Bilingual UI (backlog Part 11), item #1 built the switch
// mechanism against a deliberately small 6-key dictionary (language switcher
// + nav account footer only). This file now merges that dictionary with the
// growing set of full-app translations, split into namespaced files under
// ./translations/ (one per screen/domain — common.ts for shared strings,
// nav.ts for the sidebar, leads.ts, customers.ts, ...). Splitting by domain
// avoids one unmanageable file and cuts merge-conflict risk when several
// screens are translated in the same round; this file's only job is
// re-exporting the merged, flat `TranslationKey` union every consumer
// already imports.
//
// Key naming: semantic key names (e.g. `leadsAddButton`), never the English
// phrase itself — unchanged from the original convention. Each domain file
// prefixes its own keys (`nav*`, `leads*`, `customers*`, ...) so the merged
// flat namespace never collides.
import { isolateDates } from './bidi';
import { companyWording } from './company-wording';
import { COMMON } from './translations/common';
import { AUTH } from './translations/auth';
import { NAV } from './translations/nav';
import { LEADS } from './translations/leads';
import { CUSTOMERS } from './translations/customers';
import { RFQ } from './translations/rfq';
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
import { MODULE13_SHARES } from './translations/module13Shares';
import { CLOSING1_FORMS } from './translations/closing1Forms';
import { CLOSING1_APPLICATIONS } from './translations/closing1Applications';
import { CLOSING1_ROUNDS } from './translations/closing1Rounds';
import { CLOSING1_PAPERS } from './translations/closing1Papers';
import { CLOSING1_RECORDS } from './translations/closing1Records';
import { CLOSING1_TOOLS } from './translations/closing1Tools';
import { MODULE6 } from './translations/module6';
import { MODULE10 } from './translations/module10';
import { MODULE13 } from './translations/module13';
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
import { DASHBOARDS } from './translations/dashboards';
import { OPERATIONS } from './translations/operations';
import { DETAIL_PAGES } from './translations/detail-pages';
import { ENUMS } from './translations/enums';
import { INSURERS } from './translations/insurers';
import { EMAIL } from './translations/email';
import { PERMISSIONS } from './translations/permissions';
import { PROVIDER } from './translations/provider';
import { COMPANY } from './translations/company';
import { ERRORS } from './translations/errors';

export type Language = 'AR' | 'EN';

export const LANGUAGES: readonly Language[] = ['AR', 'EN'];

const translations = {
  AR: { ...COMMON.AR, ...AUTH.AR, ...NAV.AR, ...LEADS.AR, ...CUSTOMERS.AR, ...RFQ.AR, ...MODULE3.AR, ...MODULE4.AR, ...MODULE6.AR, ...MODULE7.AR, ...MODULE8.AR, ...MODULE9.AR, ...MODULE9_COMMISSION.AR, ...MODULE9_MONEY.AR, ...MODULE9_PAPER.AR, ...MODULE14_LEFT.AR, ...MODULE14_LEDGER.AR, ...MODULE14_LEDGER_SCREENS.AR, ...MODULE10.AR, ...MODULE13.AR, ...MODULE13_SHARES.AR, ...CLOSING1_FORMS.AR, ...CLOSING1_APPLICATIONS.AR, ...CLOSING1_ROUNDS.AR, ...CLOSING1_RECORDS.AR, ...CLOSING1_PAPERS.AR, ...CLOSING1_TOOLS.AR, ...MODULE15.AR, ...MODULE15_PROGRAM.AR, ...MODULE12_LEFT.AR, ...MODULE12.AR, ...MODULE12_B.AR, ...MODULE12_C.AR, ...MODULE16_EMPLOYEE.AR, ...MODULE16_OFFICE.AR, ...MODULE19_PART0.AR, ...MODULE19_OFFICE.AR, ...MODULE19_OFFICE_ISSUING.AR, ...MODULE19_COMPANY.AR, ...MODULE19_COMPANY_ISSUING.AR, ...POLICY.AR, ...COMPLAINTS.AR, ...CUSTOMER_SERVICE.AR, ...PDPL.AR, ...FINANCE.AR, ...COMPLIANCE_SCREENING.AR, ...COMPLIANCE_RISK.AR, ...DASHBOARDS.AR, ...OPERATIONS.AR, ...DETAIL_PAGES.AR, ...ENUMS.AR, ...INSURERS.AR, ...EMAIL.AR, ...PERMISSIONS.AR, ...PROVIDER.AR, ...COMPANY.AR, ...ERRORS.AR, ...MODULE11.AR, ...MODULE11_AUDIT.AR, ...MODULE11_DPIA.AR, ...MODULE11_RIGHTS.AR, ...MODULE11_STAFF.AR, ...MODULE18_LEFT_B.AR, ...MODULE18_LEFT_C.AR, ...MODULE18_LEFT_A.AR, ...MODULE18_RENEWAL.AR, ...MODULE18_RENEWAL_WORK.AR, ...MODULE18_RENEWAL_RECORD.AR, ...UNSAVED_PAPER.AR, ...MODULE17_TRANSFER.AR, ...MODULE17_NOTICE.AR, ...MODULE17_CUSTOMER.AR, ...MODULE17_STATEMENT.AR, ...CLOSING_1.AR },
  EN: { ...COMMON.EN, ...AUTH.EN, ...NAV.EN, ...LEADS.EN, ...CUSTOMERS.EN, ...RFQ.EN, ...MODULE3.EN, ...MODULE4.EN, ...MODULE6.EN, ...MODULE7.EN, ...MODULE8.EN, ...MODULE9.EN, ...MODULE9_COMMISSION.EN, ...MODULE9_MONEY.EN, ...MODULE9_PAPER.EN, ...MODULE14_LEFT.EN, ...MODULE14_LEDGER.EN, ...MODULE14_LEDGER_SCREENS.EN, ...MODULE10.EN, ...MODULE13.EN, ...MODULE13_SHARES.EN, ...CLOSING1_FORMS.EN, ...CLOSING1_APPLICATIONS.EN, ...CLOSING1_ROUNDS.EN, ...CLOSING1_RECORDS.EN, ...CLOSING1_PAPERS.EN, ...CLOSING1_TOOLS.EN, ...MODULE15.EN, ...MODULE15_PROGRAM.EN, ...MODULE12_LEFT.EN, ...MODULE12.EN, ...MODULE12_B.EN, ...MODULE12_C.EN, ...MODULE16_EMPLOYEE.EN, ...MODULE16_OFFICE.EN, ...MODULE19_PART0.EN, ...MODULE19_OFFICE.EN, ...MODULE19_OFFICE_ISSUING.EN, ...MODULE19_COMPANY.EN, ...MODULE19_COMPANY_ISSUING.EN, ...POLICY.EN, ...COMPLAINTS.EN, ...CUSTOMER_SERVICE.EN, ...PDPL.EN, ...FINANCE.EN, ...COMPLIANCE_SCREENING.EN, ...COMPLIANCE_RISK.EN, ...DASHBOARDS.EN, ...OPERATIONS.EN, ...DETAIL_PAGES.EN, ...ENUMS.EN, ...INSURERS.EN, ...EMAIL.EN, ...PERMISSIONS.EN, ...PROVIDER.EN, ...COMPANY.EN, ...ERRORS.EN, ...MODULE11.EN, ...MODULE11_AUDIT.EN, ...MODULE11_DPIA.EN, ...MODULE11_RIGHTS.EN, ...MODULE11_STAFF.EN, ...MODULE18_LEFT_B.EN, ...MODULE18_LEFT_C.EN, ...MODULE18_LEFT_A.EN, ...MODULE18_RENEWAL.EN, ...MODULE18_RENEWAL_WORK.EN, ...MODULE18_RENEWAL_RECORD.EN, ...UNSAVED_PAPER.EN, ...MODULE17_TRANSFER.EN, ...MODULE17_NOTICE.EN, ...MODULE17_CUSTOMER.EN, ...MODULE17_STATEMENT.EN, ...CLOSING_1.EN },
} as const;

export type TranslationKey = keyof (typeof translations)['EN'];

/** `params`, when given, substitutes `{name}`-style placeholders in the
 * resolved string — e.g. `t('leadsAddedMessage', { name: lead.fullName })`
 * for `Lead "{name}" added to your pipeline.` A key with no placeholders
 * ignores `params` entirely, so existing zero-arg call sites need no
 * change. */
/**
 * A lookup for a key built at RUNTIME, which `translate` deliberately cannot take.
 *
 * `translate` accepts only a `TranslationKey`, so a compile-time typo cannot reach it — that is the point
 * of the union and it should not be widened. But a permission description's key is `perm:` + a code that
 * arrives from the API, so it cannot be in the union by construction. This returns `undefined` for a key
 * the dictionary does not hold, rather than the `string` a cast would claim.
 *
 * Use it only where the key genuinely cannot be known at compile time. Everywhere else, `translate`.
 */
export function lookupOptional(
  language: Language,
  key: string,
): string | undefined {
  return (
    companyWording(language, key) ??
    (translations[language] as Record<string, string | undefined>)[key]
  );
}

export function translate(
  language: Language,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  /*
   * MODULE 19 ITEM 9 — an insurance company reads «شركتك» where a brokerage reads «مكتبك». Asked
   * HERE, where a key is resolved, so no screen has to know who is reading it. For every other
   * reader `companyWording` answers `undefined` and this line is the dictionary, as before.
   */
  const raw: string = companyWording(language, key) ?? translations[language][key];
  const text = params
    ? Object.entries(params).reduce(
        (acc, [name, value]) => acc.replaceAll(`{${name}}`, String(value)),
        raw,
      )
    : raw;
  // MODULE 4 — «2001-05-17» in a right-to-left line is drawn «17-05-2001». Here, so no sentence can
  // forget it. ⚠️ `text` is undefined for a value the dictionary does not know (a new enum member
  // from the api): the screen shows nothing for it, and must not go down.
  return language === 'AR' && text ? isolateDates(text) : text;
}
