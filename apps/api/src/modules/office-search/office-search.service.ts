import { workScope } from '../../common/work-cover';
import { Injectable } from '@nestjs/common';
import {
  canReadAllClaimOwners,
  canReadAllCustomerFileOwners,
  canReadAllCustomerOwners,
  canReadAllPolicyOwners,
} from '../../common/rbac-visibility.util';
import {
  OfficeSearchRepository,
  type FoundRow,
} from '../../repositories/office-search.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  MAX_PER_KIND,
  SEARCH_KINDS,
  isNationalNumber,
  type SearchKind,
} from './office-search.config';

export interface FoundKind {
  kind: SearchKind;
  rows: FoundRow[];
  /** More were found than are shown: one more word finds them. */
  more: boolean;
}

const opens = (kind: SearchKind, actor: AuthenticatedUser): boolean =>
  SEARCH_KINDS[kind].some((code) => actor.permissions.has(code)) &&
  (kind !== 'APPLICATION' || actor.permissions.has('opportunity.read'));

/** Owner decision 252 item 2 — one box that finds a customer, a policy, a claim, an invoice or an application. */
@Injectable()
export class OfficeSearchService {
  constructor(
    private readonly repo: OfficeSearchRepository,
    private readonly audit: AuditService,
  ) {}

  async search(
    term: string,
    actor: AuthenticatedUser,
  ): Promise<{ found: FoundKind[]; nationalNumber: boolean }> {
    const nationalNumber = isNationalNumber(term);
    const kinds = (Object.keys(SEARCH_KINDS) as SearchKind[]).filter((kind) =>
      opens(kind, actor),
    );
    const found = nationalNumber
      ? []
      : await Promise.all(
          kinds.map(async (kind): Promise<FoundKind> => {
            const rows = await this.find(kind, term, actor);
            return {
              kind,
              rows: rows.slice(0, MAX_PER_KIND),
              more: rows.length > MAX_PER_KIND,
            };
          }),
        );
    const withRows = found.filter((f) => f.rows.length > 0);
    // Every search is recorded, and a search that could not be recorded is not answered.
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'OfficeSearch',
      entityId: actor.id,
      afterValue: {
        term,
        matchedIds: withRows.flatMap((f) => f.rows.map((r) => r.id)),
      },
      isSensitiveDataAccess: true,
    });
    return { found: withRows, nationalNumber };
  }

  /** ⛔ Each kind under its own read code and its own scope, decided here and never by the screen. */
  private find(
    kind: SearchKind,
    term: string,
    actor: AuthenticatedUser,
  ): Promise<FoundRow[]> {
    const own = (all: boolean) => (all ? null : workScope(actor, 'customers'));
    const take = MAX_PER_KIND + 1;
    switch (kind) {
      case 'CUSTOMER':
        return this.repo.customers(
          term,
          own(canReadAllCustomerOwners(actor)),
          take,
        );
      case 'POLICY':
        return this.repo.policies(
          term,
          own(canReadAllPolicyOwners(actor)),
          take,
        );
      case 'CLAIM':
        return this.repo.claims(term, own(canReadAllClaimOwners(actor)), take);
      case 'INVOICE':
        return this.repo.invoices(term, take);
      case 'REQUEST':
        return this.repo.requests(
          term,
          own(canReadAllCustomerFileOwners(actor)),
          take,
        );
      case 'APPLICATION':
        return this.repo.applications(
          term,
          own(canReadAllCustomerFileOwners(actor)),
          take,
        );
    }
  }
}
