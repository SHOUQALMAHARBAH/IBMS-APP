import type { TranslationKey } from '../i18n/translations';
import type { LegalValueKind } from './legal-value-api';

/**
 * 🔴 THE THREE FIGURES THE INSTRUMENT DEFERS TO THE OFFICE — OWNER DECISIONS 123 and 138.
 *
 * «أسسُ احتسابِ العمولةِ وسقوفُها م(٢٢/ز) · شروطُ عقدِ المسؤوليةِ المهنية م(١٠/أ/٤) · قائمةُ
 * العقودِ محدَّدةِ المنافعِ والتغطيات م(٢/أ)» — decision 123's own line, and decision 173 row 9
 * says to take all three names from it «بحرفها … ولا يُركَّب اسم جديد».
 *
 * ## WHY THIS LIST EXISTS AT ALL, AND WHY IT IS A LIST OF CODES RATHER THAN OF ROWS
 *
 * MEASURED on dev, 2 December 2026: thirteen `LegalValue` rows, every one `INSTRUMENT`, and **all
 * three office codes have no row**. They are catalogue entries — declared so the system knows the
 * code exists and is DORMANT, which is a different statement from the code not existing, and the
 * one a reader needs (`legal-values.ts`'s own words).
 *
 * ⟶ So `/office-legal-values` cannot render a list of what the office has: it renders these three,
 *   each either filled or marked «لم يُعبَّأ بعد». A screen driven by rows would show an office
 *   that has decided nothing an EMPTY TABLE — and an empty table says «nothing applies here»,
 *   which is the opposite of decision 138's whole point.
 *
 * ## ⚠️ IT IS A THIRD HOME FOR THIS SET, AND THE DUPLICATION IS STATED
 *
 * The catalogue (`packages/db/prisma/seed-data/legal-values.ts`) is the one home. The api mirrors
 * it in `legal-value-names.config.ts` because `packages/db` is unreachable from `apps/api`; this
 * mirrors it again because `apps/web` depends on neither. ⟶ `legal-value-strings.spec.ts` reads
 * the catalogue and decision 123's paper as TEXT and asserts all three agree — the
 * `email-gap-code.test.ts` and `domain-refusal-codes.test.ts` pattern, which exists for exactly
 * this: a workspace boundary that cannot be crossed by an import can still be crossed by a test.
 *
 * ⛔ AND NOT ONE WORD OF ARABIC IS HERE. The names are `TranslationKey`s into
 * `translations/compliance-risk.ts`, where the AR/EN parity guard already reaches them.
 */
export interface OfficeSuppliedCode {
  /** The stable code, quoted in governance documents. */
  code: string;
  /** Her name for it, as a dictionary key — sliced from decision 123's paper at test time. */
  labelKey: TranslationKey;
  /**
   * The ENGLISH name the POST must send.
   *
   * ⚠️ Byte-identical to the catalogue's own `name` for each code, which is what makes the row
   * this screen writes indistinguishable from one the seed would have written. ⛔ Not her Arabic:
   * the column is documented «English only», and putting Arabic in it would give the screen two
   * sources for one name.
   */
  englishName: string;
  kind: LegalValueKind;
}

export const OFFICE_SUPPLIED_CODES: readonly OfficeSuppliedCode[] = [
  {
    code: 'COMMISSION_BASIS_AND_CEILING',
    labelKey: 'officeValueCommission',
    englishName: 'Commission bases and ceilings',
    kind: 'TEXT_LIST',
  },
  {
    code: 'PROFESSIONAL_INDEMNITY_CONDITIONS',
    labelKey: 'officeValueProfessionalIndemnity',
    englishName: 'Professional indemnity cover conditions',
    kind: 'TEXT_LIST',
  },
  {
    code: 'DEFINED_BENEFIT_CONTRACT_LIST',
    labelKey: 'officeValueDefinedBenefit',
    englishName: 'Contracts with defined benefits and coverages',
    kind: 'TEXT_LIST',
  },
];

export type { LegalValueKind };
