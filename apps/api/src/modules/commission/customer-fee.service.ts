import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { formatMoney } from '../../common/money.util';
import {
  CustomerFeeRepository,
  type CustomerFeeRow,
} from '../../repositories/customer-fee.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { MoneyDeclarationService } from '../finance/money-declaration.service';
import { positive } from '../finance/money-amount';
import { isoDay, moneyDay } from '../finance/money-day';
import type { RecordCustomerFeeDto } from './dto/customer-fee.dto';

/**
 * MODULE 9 item 10 — art. 16/ي/٧ forbids a payment from the insurer and from the customer for the same
 * insurance. The office is not stopped (owner decision 126): it reads the article, writes its reason and
 * acknowledges, and the declaration is kept with the fee and in the register.
 */
@Injectable()
export class CustomerFeeService {
  private readonly logger = new Logger(CustomerFeeService.name);

  constructor(
    private readonly fees: CustomerFeeRepository,
    private readonly declarations: MoneyDeclarationService,
    private readonly audit: AuditService,
  ) {}

  async ofPolicy(policyId: string) {
    const items = (await this.fees.ofPolicy(policyId)).map(feeView);
    return { items, total: items.length };
  }

  async record(
    dto: RecordCustomerFeeDto,
    actor: AuthenticatedUser,
    networkAddress: string | null,
  ) {
    const policy = await this.fees.policy(dto.policyId);
    if (!policy) throw new NotFoundException('Policy not found.');
    const amount = positive(dto.amount);
    const agreedOn = moneyDay(dto.agreedOn);
    const declaration = await this.declarations.ready(
      'fee-and-commission',
      {
        reason: dto.declarationReason,
        acknowledged: dto.declarationAcknowledged,
        networkAddress,
      },
      actor,
    );
    const written = await this.fees.create({
      policyId: policy.id,
      customerId: policy.customerId,
      amount,
      forWhat: dto.forWhat,
      agreedOn,
      recordedByUserId: actor.id,
      declared: await this.declarations.row(declaration, actor),
      transactionRef: policy.policyNumber ?? policy.id,
    });
    if (!written) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_FEE_LOOKS_REPEATED',
          'The same fee, of the same day and amount, is recorded on this policy already.',
        ),
      );
    }
    try {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'CustomerFee',
        entityId: written.id,
        afterValue: {
          policyId: policy.id,
          amount: formatMoney(amount),
          agreedOn: dto.agreedOn,
          forWhat: dto.forWhat,
          articleRef: declaration.act.articleRef,
        },
      });
    } catch (err) {
      this.logger.error(
        `CustomerFee ${written.id}: the audit row failed after the write committed: ${(err as Error).message}`,
      );
    }
    return this.ofPolicy(policy.id);
  }
}

function feeView(row: CustomerFeeRow) {
  return {
    id: row.id,
    amount: formatMoney(row.amount),
    forWhat: row.forWhat,
    agreedOn: isoDay(row.agreedOn),
    recordedAt: row.recordedAt.toISOString(),
    declaredByName: row.declaredAct.actorNameShown,
    declarationReason: row.declaredAct.reason,
  };
}
