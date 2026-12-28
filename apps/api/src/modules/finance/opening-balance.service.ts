import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { formatMoney, quantizeMoney } from '../../common/money.util';
import { CustomerRepository } from '../../repositories/customer.repository';
import { InsurerRepository } from '../../repositories/insurer.repository';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { parseCalendarDate } from '../policy/policy.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { RecordOpeningBalanceDto } from './dto/record-opening-balance.dto';
import {
  deriveInvoiceListRowView,
  type InvoiceListRowView,
} from './finance.config';

/**
 * Decision 198, built in module 7 — the debts an office arrives with. ⛔ Not an invoice with a past due
 * date: `POST /invoices` goes on refusing one. It takes no number of the series, has no policy and no
 * commission, and every report shows it apart from new business.
 */
@Injectable()
export class OpeningBalanceService {
  constructor(
    private readonly invoices: InvoiceRepository,
    private readonly customers: CustomerRepository,
    private readonly insurers: InsurerRepository,
    private readonly audit: AuditService,
  ) {}

  async record(
    dto: RecordOpeningBalanceDto,
    actor: AuthenticatedUser,
  ): Promise<InvoiceListRowView> {
    const amount = quantizeMoney(dto.amount);
    if (amount.lessThanOrEqualTo(0)) {
      throw new UnprocessableEntityException(
        refusal(
          'OPENING_BALANCE_AMOUNT_ZERO',
          'The amount must be above zero.',
        ),
      );
    }
    const dueDate = parseCalendarDate(dto.dueDate, 'dueDate');
    if (dueDate.getTime() >= todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'OPENING_BALANCE_DUE_DATE_NOT_PAST',
          `dueDate ${dto.dueDate} is not before today — a new debt is an invoice.`,
        ),
      );
    }
    if (!(await this.customers.findById(dto.customerId))) {
      throw new NotFoundException('Customer not found');
    }
    if (dto.insurerId && !(await this.insurers.findById(dto.insurerId))) {
      throw new NotFoundException('Insurer not found');
    }
    const created = await this.invoices.recordOpeningBalance({
      customerId: dto.customerId,
      amount,
      dueDate,
      insurerId: dto.insurerId ?? null,
      oldReference: dto.oldReference ?? null,
      reason: dto.reason,
      recordedByUserId: actor.id,
    });
    if (!created) {
      throw new ConflictException(
        refusal(
          'OPENING_BALANCE_ALREADY_RECORDED',
          'The same debt is already recorded: customer, amount, day and old number.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'OpeningBalance',
      entityId: created.openingBalance?.id ?? created.id,
      afterValue: {
        invoiceId: created.id,
        customerId: created.customerId,
        insurerId: dto.insurerId ?? null,
        amount: formatMoney(amount),
        dueDate: dto.dueDate,
        reason: dto.reason,
      },
    });
    return deriveInvoiceListRowView(created);
  }
}
