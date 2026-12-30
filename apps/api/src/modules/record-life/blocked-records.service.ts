import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { pageWindow } from '../../common/pagination';
import { refusal } from '../../common/domain-refusal-codes';
import {
  BlockedRecordRepository,
  CUSTOMER_FILE_CATEGORY,
} from '../../repositories/blocked-record.repository';
import type {
  ListBlockedRecordsQueryDto,
  OpenBlockedRecordDto,
} from './dto/record-life.dto';

/** MODULE 11 item 4 — the files whose relationship ended: read as a list, opened with a reason. */
@Injectable()
export class BlockedRecordsService {
  constructor(
    private readonly blocked: BlockedRecordRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListBlockedRecordsQueryDto, actor: AuthenticatedUser) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total } = await this.blocked.list(
      query.search || undefined,
      window.take,
      window.skip,
    );
    const opened = await this.blocked.openedTodayBy(
      actor.id,
      rows.map((r) => r.id),
    );
    return {
      items: rows.map((r) => ({
        customerId: r.id,
        customerNumber: r.customerNumber,
        customerName: r.identityErasedAt === null ? r.legalName : null,
        customerType: r.customerType,
        // Never when it is due, and never why not: that a file is kept longer than its period says is
        // itself something the reader may not learn (owner decision 240/6).
        blockedOn: r.blockedOn?.toISOString().slice(0, 10) ?? null,
        identityErasedOn:
          r.identityErasedAt?.toISOString().slice(0, 10) ?? null,
        openedByYouToday: opened.has(r.id),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /**
   * MODULE 18, LEFT FROM MODULE 11 (OWNER DECISION 242) — «حدِّث القائمة الآن». The same writing the
   * nightly job does, for this office and at once: whoever's relationship ended is blocked, whoever
   * came back is not. It decides nothing of its own, and answers two numbers and no name. Like the
   * nightly run it writes no audit row: nobody's record is opened, and the rule is the database's.
   */
  async refresh(actor: AuthenticatedUser) {
    const changed = await this.blocked.refresh(actor.organizationId);
    const blocked = await this.blocked.countBlocked();
    return { changed, blocked };
  }

  /** One person, one file, until the day ends in Jordan. The reason stays on a record nobody edits. */
  async open(
    customerId: string,
    dto: OpenBlockedRecordDto,
    actor: AuthenticatedUser,
  ) {
    const customer = await this.blockedCustomer(customerId);
    await this.blocked.open({
      customerId,
      basis: dto.basis,
      note: dto.reason,
      userId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'RetentionArchiveRetrieval',
      entityId: customerId,
      customerId,
      afterValue: {
        recordCategory: CUSTOMER_FILE_CATEGORY,
        customerId,
        basis: dto.basis,
        reason: dto.reason,
      },
      isSensitiveDataAccess: true,
    });
    return { customerId, customerNumber: customer.customerNumber };
  }

  /** «عاد إلينا» — his file returns to daily work at once, and his clock starts again when he leaves. */
  async cameBack(customerId: string, reason: string, actor: AuthenticatedUser) {
    const customer = await this.blockedCustomer(customerId);
    if (customer.identityErasedAt !== null) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_IDENTITY_ERASED',
          `Customer number ${customer.customerNumber} had his identity erased. Record him as a new customer.`,
        ),
      );
    }
    await this.blocked.recordReturn(customerId, reason, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Customer',
      entityId: customerId,
      customerId,
      beforeValue: { blocked: true },
      afterValue: { blocked: false, reason },
    });
    return { customerId, customerNumber: customer.customerNumber };
  }

  private async blockedCustomer(customerId: string) {
    const customer = await this.blocked.findCustomer(customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    if (customer.blockedOn === null) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_IS_NOT_BLOCKED',
          `Customer number ${customer.customerNumber} is not blocked. Read his file on its own screen.`,
        ),
      );
    }
    return customer;
  }
}
