import { Injectable } from '@nestjs/common';
import { MoneyAlertRepository } from '../../repositories/money-alert.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { jordanDayOf } from '../../repositories/money-paper';
import { addDays } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { CHEQUE_DUE_ALERT } from './cheque.config';
import type { MoneyAlertKind } from './money-alert.config';
import { MoneyDeadlineService } from './money-deadline.service';

/** MODULE 8 items 6, 7, 12 and 13 — one number for each, for the bell and the finance home. */
@Injectable()
export class MoneyAlertService {
  constructor(
    private readonly repo: MoneyAlertRepository,
    private readonly deadlines: MoneyDeadlineService,
    private readonly durations: SlaPolicyRepository,
  ) {}

  count(kind: MoneyAlertKind): Promise<number> {
    switch (kind) {
      case 'remittance_due':
        return this.remittancesDue();
      case 'cheque_due':
        return this.chequesDue();
      case 'cheque_returned':
        return this.repo.chequesReturned();
      case 'claim_money_held':
        return this.repo.claimMoneyHeld();
      case 'refund_to_pay':
        return this.repo.refundsToPay();
      case 'money_difference_open':
        return this.repo.differencesOpen();
      case 'debt_closure_waiting':
        return this.repo.debtClosuresWaiting();
      case 'voucher_cancellation_waiting':
        return this.repo.voucherCancellationsWaiting();
      case 'claim_money_above':
        return this.repo.claimMoneyAboveDecision();
      case 'carried_payment_waiting':
        return this.repo.carriedPayments(false);
      case 'carried_payment_to_make':
        return this.repo.carriedPayments(true);
      case 'ledger_request_waiting':
        return this.repo.ledgerRequestsWaiting();
    }
  }

  private async remittancesDue(): Promise<number> {
    const rows = await this.repo.waitingForRemittance();
    const deadlines = await this.deadlines.remittanceDeadlines(
      rows.map((n) => ({
        id: n.id,
        collectedOn: jordanDayOf(n.collectedAt),
        insurerId: n.insurerId,
      })),
      todayInJordan(),
    );
    return [...deadlines.values()].filter((d) => d.pressing).length;
  }

  /** From as many days before its day as the office asked for, and on after it. */
  private async chequesDue(): Promise<number> {
    const row = await this.durations.findActiveFor(CHEQUE_DUE_ALERT, null);
    return this.repo.chequesDueBy(
      addDays(todayInJordan(), row?.durationValue ?? 0),
    );
  }
}
