import { Injectable } from '@nestjs/common';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  groupMedicalYearsLeft,
  RENEWAL_LEGAL_CODES,
  renewalChain,
  type ChainBreak,
} from './renewal-rules.config';

/** The longest chain the art. 15/د/2 count ever needs to read back. */
export const CHAIN_READ_LIMIT = 12;

export interface RenewalChainReading {
  /** Consecutive contract years with the same insurer, the one now ending included. */
  consecutiveYears: number;
  stoppedBy: ChainBreak;
  /** Renewals in a row, up to this policy, that rested on the group-medical exemption. */
  exemptRenewalsInARow: number;
  /** Art. 15/د/2 — renewals in a row still open to that exemption. NULL with no figure. */
  groupMedicalYearsLeft: number | null;
  maxYears: number | null;
  article: string | null;
}

/**
 * MODULE 18 ITEM 7 — the chain of consecutive years behind a policy, as the register can PROVE
 * it. Two callers: the renewal record, which shows it, and the request for quotes, which no
 * longer offers the group-medical exemption once its years in a row are used up.
 *
 * A reader over two repositories that each take the Prisma client alone, so a module provides it
 * with its two repositories and imports nothing.
 */
@Injectable()
export class RenewalChainReader {
  constructor(
    private readonly cases: RenewalCaseRepository,
    private readonly legalValues: LegalValueRepository,
  ) {}

  async forPolicy(policyId: string): Promise<RenewalChainReading> {
    const [links, row] = await Promise.all([
      this.cases.findChain(policyId, CHAIN_READ_LIMIT),
      this.legalValues.findInForce(
        RENEWAL_LEGAL_CODES.groupMedicalYears,
        todayInJordan(),
      ),
    ]);
    const chain = renewalChain(links);
    const maxYears = row?.numericValue?.toNumber() ?? null;
    return {
      ...chain,
      groupMedicalYearsLeft: groupMedicalYearsLeft(chain, maxYears),
      maxYears,
      article: row?.sourceArticle ?? null,
    };
  }

  /** NULL where the opportunity is not the renewal of a policy of this office. */
  async forOpportunity(
    opportunityId: string,
  ): Promise<RenewalChainReading | null> {
    const policyId =
      await this.cases.findRenewedPolicyOfOpportunity(opportunityId);
    return policyId === null ? null : this.forPolicy(policyId);
  }
}
