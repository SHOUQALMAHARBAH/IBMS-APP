import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { CustomerPepDeclaration } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import type { RecordPepDeclarationDto } from './module15.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/**
 * MODULE 15 item 8 (owner decision 224/2) — THE CUSTOMER IS ASKED; THE SYSTEM CHECKS NOTHING.
 *
 * No list of politically exposed persons is consulted anywhere in this system, and nothing here
 * says one is. The file ASKS the customer whether he, a first-degree relative or a close
 * associate holds or held a prominent public position — in Jordan, abroad, or in an
 * international organization — and records what he answered, when, and who wrote it down.
 *
 *   • «Yes» puts the customer's file under enhanced due diligence.
 *   • No row at all means UNANSWERED. It is shown as unanswered and is never read as «no».
 *   • Every answer is a new row; the earlier ones stay.
 */
@Injectable()
export class PepDeclarationService {
  private readonly logger = new Logger(PepDeclarationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async forCustomer(customerId: string, actor: AuthenticatedUser) {
    await this.visibleCustomer(customerId, actor);
    const rows = await this.prisma.client.customerPepDeclaration.findMany({
      where: { customerId },
      orderBy: { recordedAt: 'desc' },
    });
    const names = await this.userNames(rows.map((r) => r.recordedByUserId));
    return {
      customerId,
      /** null = the customer has not been asked, or his answer was never recorded. */
      current: rows[0] ? this.view(rows[0], names) : null,
      history: rows.slice(1).map((row) => this.view(row, names)),
    };
  }

  async record(dto: RecordPepDeclarationDto, actor: AuthenticatedUser) {
    await this.visibleCustomer(dto.customerId, actor);
    const answeredOn = new Date(`${dto.answeredOn}T00:00:00.000Z`);
    if (
      Number.isNaN(answeredOn.getTime()) ||
      answeredOn.getTime() > todayInJordan().getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PEP_DECLARATION_DATE_IN_FUTURE',
          'The day the customer answered cannot be after today.',
        ),
      );
    }
    const yes = dto.answer === 'YES';
    const who = {
      isSelf: yes && dto.isSelf === true,
      isFirstDegreeRelative: yes && dto.isFirstDegreeRelative === true,
      isCloseAssociate: yes && dto.isCloseAssociate === true,
    };
    const where = {
      inJordan: yes && dto.inJordan === true,
      abroad: yes && dto.abroad === true,
      inInternationalOrganization:
        yes && dto.inInternationalOrganization === true,
    };
    if (
      yes &&
      (!Object.values(who).some(Boolean) ||
        !Object.values(where).some(Boolean) ||
        typeof dto.current !== 'boolean')
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PEP_DECLARATION_YES_NEEDS_WHO_AND_WHERE',
          'A «yes» says who holds or held the position, where, and whether it is held now or was held before.',
        ),
      );
    }

    const row = await this.prisma.client.customerPepDeclaration.create({
      data: {
        customerId: dto.customerId,
        answer: dto.answer,
        ...who,
        ...where,
        current: yes ? dto.current : null,
        position: yes ? dto.position?.trim() || null : null,
        answeredOn,
        recordedByUserId: actor.id,
      },
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerPepDeclaration',
      entityId: row.id,
      isSensitiveDataAccess: true,
      afterValue: { customerId: dto.customerId, answer: dto.answer },
    });

    // «Yes» → enhanced due diligence on the customer's file. It only ever goes ON here: a later
    // «no» does not take a file out of enhanced due diligence — that is a person's review.
    if (yes) {
      const kyc = await this.prisma.client.kYCRecord.findFirst({
        where: { customerId: dto.customerId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, isEdd: true },
      });
      if (kyc && !kyc.isEdd) {
        await this.prisma.client.kYCRecord.update({
          where: { id: kyc.id },
          data: { isEdd: true },
        });
        await this.safeAudit({
          userId: actor.id,
          action: 'UPDATE',
          entityType: 'KYCRecord',
          entityId: kyc.id,
          beforeValue: { isEdd: false },
          afterValue: { isEdd: true, because: 'CustomerPepDeclaration' },
        });
      }
    }
    return this.forCustomer(dto.customerId, actor);
  }

  /** True when the customer's LATEST recorded answer is «yes». Read by the screening run. */
  async latestIsYes(customerId: string): Promise<boolean> {
    const latest = await this.prisma.client.customerPepDeclaration.findFirst({
      where: { customerId },
      orderBy: { recordedAt: 'desc' },
      select: { answer: true },
    });
    return latest?.answer === 'YES';
  }

  private view(row: CustomerPepDeclaration, names: Map<string, string>) {
    return {
      id: row.id,
      answer: row.answer,
      isSelf: row.isSelf,
      isFirstDegreeRelative: row.isFirstDegreeRelative,
      isCloseAssociate: row.isCloseAssociate,
      inJordan: row.inJordan,
      abroad: row.abroad,
      inInternationalOrganization: row.inInternationalOrganization,
      current: row.current,
      position: row.position,
      answeredOn: row.answeredOn.toISOString().slice(0, 10),
      recordedBy: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
    };
  }

  private async visibleCustomer(id: string, actor: AuthenticatedUser) {
    const customer = await this.prisma.client.customer.findUnique({
      where: { id },
      select: { id: true, ownerUserId: true },
    });
    if (customer === null || !isCustomerVisibleTo(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  private async userNames(
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `PEP declaration: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }
}
