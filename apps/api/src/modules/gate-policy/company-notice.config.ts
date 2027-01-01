import {
  codesNotOffered,
  coverageTermsForLine,
} from '../quotation/coverage-terms.config';
import { NO_FULL_ACCOUNT_NUMBER } from '../../common/dto.util';
import { NOTICE_TERM_NAME_MAX } from '../renewal/renewal-rules.config';
import {
  CANCELLATION_CHANGE_TYPE,
  ENDORSEMENT_CHANGE_TYPES,
} from '../endorsement/endorsement.config';
import type { CoverFigure } from './gate-issue.config';

/**
 * MODULE 17 (owner decision 247/1) — what a company may begin: a cancellation, or any change of the
 * office's own list. ⛔ Not a new beneficiary: that is the insured's own act, by his written notice.
 */
export const COMPANY_NOTICE_KINDS = [
  CANCELLATION_CHANGE_TYPE,
  ...ENDORSEMENT_CHANGE_TYPES.filter((kind) => kind !== 'change_beneficiary'),
];
export type CompanyNoticeKind = (typeof COMPANY_NOTICE_KINDS)[number];

const AMOUNT = /^\d{1,15}(\.\d{1,3})?$/;

/** The cover a company states after issue: figures and names from the lists of the policy's own line. */
export function coverFromTheLinesLists(
  insuranceLineCode: string | null,
  cover: {
    sumsInsured: readonly CoverFigure[];
    limits: readonly CoverFigure[];
    namedPerils: readonly string[];
    extensions: readonly string[];
  },
): boolean {
  const lists = coverageTermsForLine(insuranceLineCode);
  return (
    cover.sumsInsured.length > 0 &&
    cover.limits.length > 0 &&
    [...cover.sumsInsured, ...cover.limits].every(
      (f) =>
        f.code !== '' &&
        AMOUNT.test(f.amount) &&
        // The office's record of it takes no name with an account or a telephone in it.
        NO_FULL_ACCOUNT_NUMBER.test(f.code) &&
        f.code.length <= NOTICE_TERM_NAME_MAX,
    ) &&
    codesNotOffered(
      cover.sumsInsured.map((s) => s.code),
      lists.sumInsuredKinds,
    ).length === 0 &&
    codesNotOffered([...cover.namedPerils], lists.namedPerils).length === 0 &&
    codesNotOffered([...cover.extensions], lists.extensions).length === 0
  );
}
