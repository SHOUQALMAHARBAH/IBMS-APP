import { Prisma } from '@ibms/db';
import { formatMoney, quantizeMoney, sumMoney } from '../../common/money.util';
import { insurerNamePair } from '../../repositories/insurer-identity';
import {
  insuranceLineGroupName,
  insuranceLineNameAr,
} from '../../repositories/insurance-line-names';
import type { StatementPolicyRow } from '../../repositories/regulatory-returns.repository';
import { unanimousGroupName } from '../../common/group-name.util';
import {
  buildCommissionRollup,
  type CommissionRollupEntryRow,
} from '../finance/finance.config';
import {
  concentrationStanding,
  contractDay,
  contractYear,
  isoDay,
} from './regulatory-returns.config';

/**
 * MODULE 12 item 9 — the yearly statement of brokerage business (art. 18/أ/2).
 *
 * ⚠️ THE LAYOUT IS OURS. The article says the statement is given «وفقاً للمواعيد والنماذج المحددة
 * بقرار من البنك المركزي»; that form is not among the papers this repository holds, so nothing
 * here imitates one, and the page says so in its first line.
 *
 * 🔴 AND IT ADDS NOTHING UP ITS OWN WAY. The contracts and premiums are the set the portfolio
 * analysis counts (a policy that carries an issued premium); the commission is the rows the
 * financial report rolls up, run through the SAME `buildCommissionRollup`. Summed over every
 * year the statement equals those two reports — `module-12.e2e-spec.ts` holds that equality.
 */

export const STATEMENT_LAYOUT_NOTICE_AR =
  'هذا الكشف من إعداد النظام وبتنسيقه، وليس نموذجاً صادراً عن البنك المركزي الأردني.';
export const STATEMENT_BASIS_AR =
  'يُحسب العقد في السنة التي تبدأ فيها تغطيته، فإن لم يُسجَّل تاريخ بدايتها ففي السنة التي أُدخل فيها.';

export type StatementType = 'GENERAL' | 'LIFE' | 'UNCLASSIFIED';

export const STATEMENT_TYPE_AR: Record<StatementType, string> = {
  GENERAL: 'التأمينات العامة',
  LIFE: 'تأمينات الحياة',
  UNCLASSIFIED: 'غير مصنَّف',
};

export interface StatementContract {
  policyId: string;
  policyNumber: string | null;
  customerId: string;
  customerName: string;
  insurerId: string;
  insurerName: string;
  insurerNameAr: string | null;
  /** One line of insurance, whatever text its policies were written under: the key the portfolio analysis groups by. */
  line: string;
  lineNameAr: string | null;
  type: StatementType;
  day: string;
  year: number;
  /** Null when the policy carries no issued premium: it is then no «contract» of the count. */
  premium: Prisma.Decimal | null;
  commissionEntries: CommissionRollupEntryRow[];
}

function typeOf(policy: StatementPolicyRow): StatementType {
  const category =
    policy.officeInsuranceLine?.category ??
    policy.insuranceLine_managed?.category ??
    null;
  return category ?? 'UNCLASSIFIED';
}

export function statementContract(
  policy: StatementPolicyRow,
  commissionEntries: CommissionRollupEntryRow[],
): StatementContract {
  const names = insurerNamePair(policy.insurer);
  return {
    policyId: policy.id,
    policyNumber: policy.policyNumber,
    customerId: policy.customerId,
    customerName: policy.customer.legalName,
    insurerId: policy.insurerId,
    insurerName: names.legalName,
    insurerNameAr: names.legalNameAr,
    line: insuranceLineGroupName(policy),
    lineNameAr: insuranceLineNameAr(policy),
    type: typeOf(policy),
    day: isoDay(contractDay(policy.inceptionDate, policy.createdAt)),
    year: contractYear(policy.inceptionDate, policy.createdAt),
    premium: policy.issuedPremium,
    commissionEntries,
  };
}

export interface Figures {
  contracts: number;
  premium: string;
  commissionEarned: string;
  commissionNetEarned: string;
}

function figures(rows: readonly StatementContract[]): Figures {
  const counted = rows.filter((row) => row.premium !== null);
  const rollup = buildCommissionRollup(
    rows.flatMap((row) => row.commissionEntries),
  );
  return {
    contracts: counted.length,
    premium: formatMoney(sumMoney(counted.map((row) => row.premium!))),
    commissionEarned: rollup.earned,
    commissionNetEarned: rollup.netEarned,
  };
}

function grouped<K extends string>(
  rows: readonly StatementContract[],
  keyOf: (row: StatementContract) => K,
): Map<K, StatementContract[]> {
  const groups = new Map<K, StatementContract[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return groups;
}

const byPremiumThenName = (
  a: { row: { premium: string }; sortName: string },
  b: { row: { premium: string }; sortName: string },
) =>
  new Prisma.Decimal(b.row.premium).comparedTo(a.row.premium) ||
  a.sortName.localeCompare(b.sortName);

export function buildStatement(
  all: readonly StatementContract[],
  year: number,
  thresholdPercent: number | null,
  minInsurers: number | null,
) {
  const rows = all.filter((row) => row.year === year);
  const counted = rows.filter((row) => row.premium !== null);

  const concentration = concentrationStanding(
    [...grouped(counted, (row) => row.insurerId).entries()].map(
      ([insurerId, list]) => ({
        insurerId,
        premium: sumMoney(list.map((row) => quantizeMoney(row.premium!))),
      }),
    ),
    thresholdPercent,
    minInsurers,
  );
  const shareOf = new Map(
    concentration.shares.map((s) => [s.insurerId, s.sharePercent]),
  );

  const byInsurer = [...grouped(rows, (row) => row.insurerId).entries()]
    .map(([insurerId, list]) => ({
      sortName: list[0].insurerNameAr ?? list[0].insurerName,
      row: {
        insurerId,
        insurerName: list[0].insurerName,
        insurerNameAr: list[0].insurerNameAr,
        sharePercent: shareOf.get(insurerId) ?? null,
        ...figures(list),
      },
    }))
    .sort(byPremiumThenName)
    .map((sorted) => sorted.row);

  const byLine = [...grouped(rows, (row) => row.line).entries()]
    .map(([line, list]) => ({
      sortName: line,
      row: {
        line,
        lineNameAr: unanimousGroupName(list.map((row) => row.lineNameAr)),
        ...figures(list),
      },
    }))
    .sort(byPremiumThenName)
    .map((sorted) => sorted.row);

  const byType = (['GENERAL', 'LIFE', 'UNCLASSIFIED'] as const)
    .map((type) => ({
      type,
      list: rows.filter((row) => row.type === type),
    }))
    .filter((group) => group.list.length > 0)
    .map((group) => ({
      type: group.type,
      typeAr: STATEMENT_TYPE_AR[group.type],
      ...figures(group.list),
    }));

  return {
    year,
    years: [...new Set(all.map((row) => row.year))].sort((a, b) => b - a),
    layoutNotice: STATEMENT_LAYOUT_NOTICE_AR,
    basisNotice: STATEMENT_BASIS_AR,
    totals: { ...figures(rows), insurers: concentration.insurerCount },
    byInsurer,
    byLine,
    byType,
    concentration,
  };
}

export type Statement = ReturnType<typeof buildStatement>;

export interface StatementFilter {
  insurerId?: string;
  line?: string;
  type?: StatementType;
}

/** The records one figure counted — the same rows, so the figure and its records cannot differ. */
export function statementRecords(
  all: readonly StatementContract[],
  year: number,
  filter: StatementFilter,
) {
  const rows = all.filter(
    (row) =>
      row.year === year &&
      (filter.insurerId === undefined || row.insurerId === filter.insurerId) &&
      (filter.line === undefined || row.line === filter.line) &&
      (filter.type === undefined || row.type === filter.type),
  );
  return {
    year,
    totals: figures(rows),
    records: rows
      .map((row) => ({
        policyId: row.policyId,
        policyNumber: row.policyNumber,
        customerId: row.customerId,
        customerName: row.customerName,
        insurerName: row.insurerName,
        insurerNameAr: row.insurerNameAr,
        line: row.line,
        lineNameAr: row.lineNameAr,
        type: row.type,
        day: row.day,
        /** False: the policy carries no issued premium — it is here for its commission only. */
        countedAsContract: row.premium !== null,
        premium: row.premium === null ? null : formatMoney(row.premium),
        commissionEarned: buildCommissionRollup(row.commissionEntries).earned,
      }))
      .sort(
        (a, b) =>
          a.day.localeCompare(b.day) || a.policyId.localeCompare(b.policyId),
      ),
  };
}
