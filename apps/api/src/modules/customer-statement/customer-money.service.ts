import { Injectable, NotFoundException } from '@nestjs/common';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import { subtractMoney, sumMoney } from '../../common/money.util';
import {
  claimMoneyStanding,
  ClaimMoneyRepository,
} from '../../repositories/claim-money.repository';
import { CustomerStatementRepository } from '../../repositories/customer-statement.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CLAIM_TERMINAL_STATUSES } from '../claim/claim.config';
import { isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { customerMoney, type ClaimMoneyOfPolicy } from './customer-money';

/** Whoever may open a claim, or the money of one. */
const SEES_CLAIM_MONEY = ['claim.read', 'claim-money.record'] as const;

/** ط٢١٦ — the money of one customer by insurance, read from the same rows as his statement of account. */
@Injectable()
export class CustomerMoneyService {
  constructor(
    private readonly rows: CustomerStatementRepository,
    private readonly claimMoney: ClaimMoneyRepository,
  ) {}

  async of(customerId: string, actor: AuthenticatedUser) {
    const customer = await this.rows.findCustomer(customerId);
    // The accounts of customers are one book for the whole office to whoever reads them, and this is a row of it opened.
    const readsTheBook = actor.permissions.has('client-accounting.read');
    if (
      customer === null ||
      !(readsTheBook || isCustomerVisibleTo(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
    const seesClaims = SEES_CLAIM_MONEY.some((c) => actor.permissions.has(c));
    const [rows, claims] = await Promise.all([
      this.rows.rowsOf(customerId),
      seesClaims ? this.claims(customerId) : null,
    ]);
    const today = todayInJordan();
    return {
      customerId,
      customerName: customer.legalName,
      asOf: isoDay(today),
      ...customerMoney(rows, claims, today),
    };
  }

  private async claims(customerId: string): Promise<ClaimMoneyOfPolicy[]> {
    const claims = await this.claimMoney.ofCustomer(customerId);
    return claims.map((claim) => {
      const { decided, moved, left } = claimMoneyStanding(claim);
      const held = sumMoney(
        claim.claimMoney
          .filter((p) => p.receivedOn !== null && p.handedOverOn === null)
          .map((p) => p.amount),
      );
      return {
        policyId: claim.policyId,
        open: !CLAIM_TERMINAL_STATUSES.includes(claim.status),
        decided,
        paid: subtractMoney(moved, held),
        held,
        left,
      };
    });
  }
}
