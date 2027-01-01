import { Injectable } from '@nestjs/common';
import { LedgerPartiesRepository } from '../../repositories/ledger-parties.repository';
import { insurerNamePair } from '../../repositories/insurer-identity';

export interface Named {
  customerId: string | null;
  insurerId: string | null;
  policyId: string | null;
}

/** Whose an entry is. ⛔ An entry stores a number and never a name: an erased customer is his number alone. */
@Injectable()
export class LedgerPartiesService {
  constructor(private readonly repo: LedgerPartiesRepository) {}

  async of(rows: readonly Named[]) {
    const ids = (key: keyof Named) => [
      ...new Set(rows.flatMap((r) => r[key] ?? [])),
    ];
    const found = await this.repo.named({
      customers: ids('customerId'),
      insurers: ids('insurerId'),
      policies: ids('policyId'),
    });
    return (row: Named) => {
      const customer = found.customers.get(row.customerId ?? '');
      const insurer = found.insurers.get(row.insurerId ?? '');
      const policy = found.policies.get(row.policyId ?? '');
      return {
        customer: customer
          ? {
              id: customer.id,
              number: customer.customerNumber,
              // A blocked file is not opened from here either: its number stands for it.
              name:
                customer.identityErasedAt === null &&
                customer.blockedOn === null
                  ? customer.legalName
                  : null,
            }
          : null,
        insurer: insurer
          ? { id: insurer.id, ...insurerNamePair(insurer) }
          : null,
        policy: policy
          ? { id: policy.id, policyNumber: policy.policyNumber }
          : null,
      };
    };
  }
}
