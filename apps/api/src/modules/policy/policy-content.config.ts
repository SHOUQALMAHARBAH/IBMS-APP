import { Prisma, type PolicyPartyRole } from '@ibms/db';
import {
  COVERAGE_EXTENSIONS,
  NAMED_PERILS,
  SUM_INSURED_KINDS,
  coverageFamilyOf,
} from '../quotation/coverage-terms.config';

/**
 * MODULE 7 ITEMS 9 TO 14 — what a contract contains, who is in it, and which policies it resembles.
 *
 * The Insurance Contracts Law 11/2026: art. 7 (the minimum content), art. 2 (the three persons),
 * art. 8 (an endorsement is part of the contract and wins over it from its date).
 */

export const LOSS_REPORTING_UNITS = ['HOURS', 'DAYS', 'WORKING_DAYS'] as const;
export type LossReportingUnit = (typeof LOSS_REPORTING_UNITS)[number];

export interface ContractContentInput {
  insurerAddress: string | null;
  subjectMatter: string | null;
  natureOfRisks: string | null;
  concludedOn: Date | null;
  inceptionTime: string | null;
  lossReportingPeriod: number | null;
  lossReportingUnit: LossReportingUnit | null;
  insurerSignedOn: Date | null;
  insuredSignedOn: Date | null;
  otherData: string | null;
}

export interface PolicyPartyInput {
  role: PolicyPartyRole;
  fullName: string;
  address: string | null;
  /** A beneficiary's share in per cent, as it was typed. Null where none was written. */
  sharePercent: string | null;
}

/** More than nothing and at most the whole, to two places: `0.01` … `100`. */
export const BENEFICIARY_SHARE_PATTERN =
  /^(?!0+(\.0+)?$)(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/;

export type BeneficiarySharesFault = 'SOME_WITHOUT_A_SHARE' | 'NOT_THE_WHOLE';

/**
 * OWNER DECISION 241/4 — «لكل مستفيد حصة بالمئة، اختيارية. إن كُتبت لأحدهم كُتبت للكل، ومجموعها مئة.»
 * The shares of the beneficiaries who stand together, one entry each. The database holds the same rule
 * (`beneficiary_shares_add_up`).
 */
export function beneficiarySharesFault(
  shares: readonly (string | null)[],
): BeneficiarySharesFault | null {
  const written = shares.filter((share): share is string => share !== null);
  if (written.length === 0) return null;
  if (written.length !== shares.length) return 'SOME_WITHOUT_A_SHARE';
  const total = written.reduce(
    (sum, share) => sum.plus(share),
    new Prisma.Decimal(0),
  );
  return total.equals(100) ? null : 'NOT_THE_WHOLE';
}

/**
 * What art. 7 names and a policy may still lack at issue. The premium, the days and the sums insured are
 * not here because a policy is never issued without them; «any other data» is not here because the law
 * gives no list of it; a beneficiary is not here because art. 7 says «if there is one» — once there is
 * one, his address is.
 */
export const CONTRACT_CONTENT_KEYS = [
  'INSURER_ADDRESS',
  'INSURED_NAME',
  'INSURED_ADDRESS',
  'BENEFICIARY_ADDRESS',
  'SUBJECT_MATTER',
  'NATURE_OF_RISKS',
  'CONCLUDED_ON',
  'INCEPTION_TIME',
  'LOSS_REPORTING_PERIOD',
  'INSURER_SIGNATURE',
  'INSURED_SIGNATURE',
] as const;
export type ContractContentKey = (typeof CONTRACT_CONTENT_KEYS)[number];

export function missingContractContent(
  content: ContractContentInput,
  parties: readonly PolicyPartyInput[],
): ContractContentKey[] {
  const insured = parties.filter((p) => p.role === 'INSURED');
  const lacks: Record<ContractContentKey, boolean> = {
    INSURER_ADDRESS: !content.insurerAddress,
    INSURED_NAME: insured.length === 0,
    INSURED_ADDRESS: insured.length === 0 || insured.some((p) => !p.address),
    BENEFICIARY_ADDRESS: parties.some(
      (p) => p.role === 'BENEFICIARY' && !p.address,
    ),
    SUBJECT_MATTER: !content.subjectMatter,
    NATURE_OF_RISKS: !content.natureOfRisks,
    CONCLUDED_ON: content.concludedOn === null,
    INCEPTION_TIME: !content.inceptionTime,
    LOSS_REPORTING_PERIOD: content.lossReportingPeriod === null,
    INSURER_SIGNATURE: content.insurerSignedOn === null,
    INSURED_SIGNATURE: content.insuredSignedOn === null,
  };
  return CONTRACT_CONTENT_KEYS.filter((key) => lacks[key]);
}

/**
 * Art. 2 — «المؤمَّن عليه» exists in insurance of persons only. ⚠️ A line the office added itself has no
 * platform code, so nothing here can say it is not one: it is allowed.
 */
export function mayHaveAnInsuredLife(lineCode: string | null): boolean {
  return lineCode === null || coverageFamilyOf(lineCode) === 'PERSON';
}

const LIFE_LINE = /^LIFE_/;

/** Art. 31/a/2 — on a life policy a new beneficiary needs the customer's written notice. */
export function isLifeLine(
  lineCode: string | null,
  category: string | null,
): boolean {
  return category === 'LIFE' || (lineCode !== null && LIFE_LINE.test(lineCode));
}

const WORD_OF = (list: readonly { code: string; nameAr: string }[]) => {
  const byCode = new Map(list.map((term) => [term.code, term.nameAr]));
  return (code: string): string => byCode.get(code) ?? code;
};
export const sumInsuredWord = WORD_OF(SUM_INSURED_KINDS);
export const perilWord = WORD_OF(NAMED_PERILS);
export const extensionWord = WORD_OF(COVERAGE_EXTENSIONS);

/** The same words the quotation is read back in, so the policy check compares like with like. */
export function scheduleInWords(schedule: {
  sumsInsured: Prisma.InputJsonObject;
  namedPerils?: string[];
  extensions?: string[];
}): {
  sumsInsured: Prisma.InputJsonObject;
  namedPerils: string[];
  extensions: string[];
} {
  return {
    sumsInsured: Object.fromEntries(
      Object.entries(schedule.sumsInsured).map(([key, value]) => [
        sumInsuredWord(key),
        value,
      ]),
    ),
    namedPerils: (schedule.namedPerils ?? []).map(perilWord),
    extensions: (schedule.extensions ?? []).map(extensionWord),
  };
}

/** Is a row with a first and a last day the one that counts on `day`? The last day is not included. */
export function inForceOn(
  row: { effectiveFrom: Date; effectiveTo: Date | null },
  day: Date,
): boolean {
  return (
    row.effectiveFrom.getTime() <= day.getTime() &&
    (row.effectiveTo === null || day.getTime() < row.effectiveTo.getTime())
  );
}

/**
 * Art. 8 — the terms that count today. An endorsement dated ahead is already written and does not count
 * yet; a policy that has not started, or has ended, shows its nearest terms.
 */
export function scheduleInForce<
  T extends { effectiveFrom: Date; effectiveTo: Date | null },
>(newestFirst: readonly T[], day: Date): T | null {
  const current = newestFirst.find((row) => inForceOn(row, day));
  if (current) return current;
  const started = newestFirst.find(
    (row) => row.effectiveFrom.getTime() <= day.getTime(),
  );
  return started ?? newestFirst[newestFirst.length - 1] ?? null;
}
