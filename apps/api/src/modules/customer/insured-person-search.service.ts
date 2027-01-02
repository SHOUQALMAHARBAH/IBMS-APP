import { workScope } from '../../common/work-cover';
import { Injectable } from '@nestjs/common';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { PICKER_MAX_RESULTS } from '../../common/picker-search.config';
import type { SearchInsuredPersonsDto } from '../../common/picker-search.dto';
import { canReadAllCustomerOwners } from '../../common/rbac-visibility.util';
import type { AuthenticatedUser } from '../auth/auth.types';

/** What the picker displays and nothing else: never a birth date, a nationality or a number. */
export interface InsuredPersonPickerResult {
  id: string;
  fullName: string;
  /** The customer this person is covered under, which tells two people of one name apart. */
  customerName: string;
}

/** Decision 232 ruling 2 — an insured person is chosen by name, never by an internal id. */
@Injectable()
export class InsuredPersonSearchService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
  ) {}

  async search(
    dto: SearchInsuredPersonsDto,
    actor: AuthenticatedUser,
  ): Promise<InsuredPersonPickerResult[]> {
    const rows = await this.customers.searchInsuredPersonsForPicker(
      dto.q,
      PICKER_MAX_RESULTS.insuredPerson,
      canReadAllCustomerOwners(actor)
        ? undefined
        : workScope(actor, 'customers'),
    );
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'InsuredPersonSearch',
      // The actor: this row is about a person SEARCHING, as every other picker search records it.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedInsuredPersonIds: rows.map((r) => r.id),
        matchCount: rows.length,
        truncated: rows.length === PICKER_MAX_RESULTS.insuredPerson,
      },
      isSensitiveDataAccess: true,
    });
    return rows.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      customerName: r.customer.legalName,
    }));
  }
}
