import type { InvoiceSeries } from '@ibms/db';
import type {
  CarriedPremium,
  LedgerMovement,
} from '../../repositories/commission-settlement.repository';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import {
  resolveInsurerNamePair,
  type InsurerIdentity,
} from '../../repositories/insurer-identity';
import { formatMoney } from '../../common/money.util';
import { isoDay } from '../finance/money-day';
import type { DueLine, DueWithItsSource } from './commission-due.service';
import {
  grossOf,
  standingOfLines,
  type LineStanding,
} from './commission-settlement.config';

/** A number of one of the two ledgers, as the web words it: «عام 2026/14». */
export interface BookNumber {
  series: InvoiceSeries;
  year: number;
  sequence: number;
}
export const bookNumber = (r: {
  series: InvoiceSeries;
  year: number;
  number: number;
}): BookNumber => ({ series: r.series, year: r.year, sequence: r.number });

export function insurerView(insurer: InsurerIdentity) {
  return { id: insurer.id, ...resolveInsurerNamePair(insurer) };
}

type LedgerPolicy = LedgerMovement['policy'];
export function policyView(policy: LedgerPolicy) {
  return {
    id: policy.id,
    policyNumber: policy.policyNumber,
    insuranceLine: policy.insuranceLine,
    insuranceLineAr: insuranceLineNameAr(policy),
    issuedOn: policy.issuedOn && isoDay(policy.issuedOn),
  };
}

export const dueLineOf = (m: LedgerMovement): DueLine => ({
  id: m.id,
  insurerId: m.insurerId,
  occurredOn: m.occurredOn,
  lineCode: m.policy.insuranceLine_managed?.code ?? null,
  concludedOn: m.policy.contractContent?.concludedOn ?? m.policy.issuedOn,
});

/** The settlement a line stands in now: a withdrawn one let it go. */
export const settlementOf = (m: Pick<LedgerMovement, 'settlementLines'>) =>
  m.settlementLines[0]?.settlement ?? null;

/** What came of every line, settlement by settlement. ⚠️ `lines` holds the whole of each settlement. */
export function standingsOf(
  lines: readonly LedgerMovement[],
): Map<string, LineStanding> {
  const settlements = new Map<string, LedgerMovement[]>();
  for (const l of lines) {
    const id = settlementOf(l)?.id;
    if (id) settlements.set(id, [...(settlements.get(id) ?? []), l]);
  }
  const out = new Map<string, LineStanding>();
  for (const of of settlements.values()) {
    const s = settlementOf(of[0]);
    const standing = standingOfLines(of, {
      setOffAmount: s.setOffAmount,
      closed: s.closedAt !== null,
      receipts: s.receipts,
    });
    for (const [id, value] of standing) out.set(id, value);
  }
  return out;
}

export function dueView(due: DueWithItsSource | undefined) {
  return {
    dueOn: due?.dueOn ? isoDay(due.dueOn) : null,
    lawDueOn: due?.lawDueOn ? isoDay(due.lawDueOn) : null,
    agreementDueOn: due?.agreementDueOn ? isoDay(due.agreementDueOn) : null,
    lawWorkingDays: due?.lawWorkingDays ?? null,
    agreedDays: due?.agreedDays ?? null,
    freeLookDays: due?.freeLookDays ?? null,
    freeLookSource: due?.freeLookSource ?? null,
    freeLookEndsOn: due?.freeLookEndsOn ? isoDay(due.freeLookEndsOn) : null,
    freeLookNotEntered: due?.freeLookNotEntered ?? false,
  };
}
export type DueView = ReturnType<typeof dueView>;

export function movementView(m: LedgerMovement) {
  const settlement = settlementOf(m);
  return {
    id: m.id,
    number: bookNumber(m),
    kind: m.kind,
    occurredOn: isoDay(m.occurredOn),
    recordedOn: m.recordedAt.toISOString(),
    insurer: insurerView(m.insurer),
    policy: policyView(m.policy),
    instalment: m.instalment && {
      sequence: m.instalment.sequence,
      count: m.instalment.invoice._count.instalments,
      invoiceId: m.instalment.invoiceId,
    },
    original: m.original && bookNumber(m.original),
    netAmount: formatMoney(m.amount),
    taxAmount: formatMoney(m.taxAmount),
    totalAmount: formatMoney(grossOf(m)),
    settlement: settlement && {
      id: settlement.id,
      number: bookNumber(settlement),
    },
  };
}
export type MovementView = ReturnType<typeof movementView>;

export function carriedView(
  c: Pick<CarriedPremium, 'id' | 'occurredOn' | 'instalment'>,
  amount: Parameters<typeof formatMoney>[0],
) {
  return {
    id: c.id,
    occurredOn: isoDay(c.occurredOn),
    policy: policyView(c.instalment.invoice.policy!),
    invoiceId: c.instalment.invoice.id,
    instalmentSequence: c.instalment.sequence,
    amount: formatMoney(amount),
  };
}
