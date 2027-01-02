import { Injectable } from '@nestjs/common';
import type { InvoiceSeries, Prisma } from '@ibms/db';
import {
  compareMoney,
  formatMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import {
  InsurerDifferenceRepository,
  type HeldForInsurerRow,
} from '../../repositories/insurer-difference.repository';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import { invoiceNumberOf } from './finance.config';
import { insurerShareLeft } from './insurer-share';
import { isoDay, reportDay } from './money-day';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Why the insurer's statement counts an amount that the list «حسابات شركات التأمين» does not:
 *
 *   PART_PAID        the instalment is not whole yet; the list counts it on the day it becomes so
 *   OPENING_BALANCE  a debt from before the system, which the list shows apart
 *   FOR_THE_OFFICE   the company took it off the commission, or the office had paid it itself, so it is the office's own, waiting to leave the trust account
 *   INSURER_MONEY    money of the company that no invoice explains
 *   OTHER            none of them, and it is said rather than hidden
 */
export type DifferenceCause =
  | 'PART_PAID'
  | 'OPENING_BALANCE'
  | 'FOR_THE_OFFICE'
  | 'INSURER_MONEY'
  | 'OTHER';

/** OWNER DECISION 252/14-ب — «رقمان مختلفان لنفس الشركة: تقول كل شاشة ماذا تعدّ، وتعرض الفرق وسببه برابط إليه». */
@Injectable()
export class InsurerDifferenceService {
  constructor(
    private readonly repo: InsurerDifferenceRepository,
    private readonly invoices: InvoiceRepository,
  ) {}

  async differences(q: {
    insurerId?: string;
    series?: InvoiceSeries;
    asOf?: string;
  }) {
    const to = reportDay(q.asOf);
    const [held, obligations] = await Promise.all([
      this.repo.held({ insurerId: q.insurerId, series: q.series, to }),
      this.invoices.loadInsurerObligations({
        insurerId: q.insurerId,
        asOfExclusiveUpper: new Date(to.getTime() + DAY_MS),
      }),
    ]);
    const listed = obligations
      .filter((o) => q.series === undefined || o.series === q.series)
      .map((o) => ({
        ...o,
        left: insurerShareLeft(o.insurerShareRule, o).total,
      }));
    const leftOf = new Map(listed.map((o) => [o.instalmentId, o.left]));
    const ids = [
      ...new Set([...held, ...listed].map((r) => r.insurerId)),
    ].sort();
    const names = await this.repo.names(ids);
    const items = ids.map((insurerId) => {
      const mine = held.filter((h) => h.insurerId === insurerId);
      const inList = listed.filter(
        (o) => o.insurerId === insurerId && !o.isOpeningBalance,
      );
      const seen = new Set(mine.map((h) => h.instalmentId));
      const causes = [
        ...mine.flatMap((h) => {
          const left =
            h.instalmentId && !h.isOpeningBalance
              ? (leftOf.get(h.instalmentId) ?? '0')
              : '0';
          return causeOf(h, subtractMoney(h.held, left));
        }),
        // Counted by the list, and no movement of the trust account stands behind it.
        ...inList
          .filter((o) => !seen.has(o.instalmentId))
          .map((o) => ({
            cause: 'OTHER' as const,
            amount: formatMoney(subtractMoney('0', o.left)),
            invoice: null,
          })),
      ];
      const inStatement = sumMoney(mine.map((h) => h.held));
      const ofList = sumMoney(inList.map((o) => o.left));
      return {
        insurer: {
          id: insurerId,
          legalName: names.get(insurerId)?.legalName ?? '',
          legalNameAr: names.get(insurerId)?.legalNameAr ?? null,
        },
        inStatement: formatMoney(inStatement),
        inList: formatMoney(ofList),
        difference: formatMoney(subtractMoney(inStatement, ofList)),
        causes,
      };
    });
    return { asOf: isoDay(to), series: q.series ?? null, items };
  }
}

function causeOf(h: HeldForInsurerRow, by: Prisma.Decimal) {
  if (compareMoney(by, '0') === 0) return [];
  const cause: DifferenceCause =
    h.instalmentId === null
      ? 'INSURER_MONEY'
      : h.isOpeningBalance
        ? 'OPENING_BALANCE'
        : h.forTheOffice
          ? 'FOR_THE_OFFICE'
          : h.whole
            ? 'OTHER'
            : 'PART_PAID';
  return [
    {
      cause,
      amount: formatMoney(by),
      invoice: h.invoiceId && {
        id: h.invoiceId,
        number: invoiceNumberOf(h),
        oldReference: h.oldReference,
        instalment: h.sequence,
        instalments: h.instalments,
      },
    },
  ];
}
