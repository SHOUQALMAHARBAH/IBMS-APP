import { Injectable, Logger } from '@nestjs/common';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { ErasureLedgerService } from './erasure-ledger.service';

/**
 * Six cases and no seventh. `LEAD` and `OFFICE_COPY` are OWNER DECISION 242/1 and 242/3 (module 18,
 * left from module 11); `UNSAVED_PAPER` is owner decision 241/5 (module 8); the first three are owner
 * decision 240's.
 */
export type ErasureCase =
  | 'CUSTOMER'
  | 'MEDICAL_REPORT'
  | 'CO_BROKERAGE_PAPER'
  | 'LEAD'
  | 'OFFICE_COPY'
  | 'UNSAVED_PAPER';

export type ErasureRefusal =
  | 'NOT_FOUND'
  | 'ALREADY_DONE'
  | 'CANCELLED'
  | 'NOT_APPROVED'
  | 'SAME_PERSON'
  | 'COURT_HOLD'
  | 'NOT_DUE'
  | 'WAITING_PERIOD'
  | 'IN_FORCE'
  | 'ATTACHED'
  | 'NO_NOTICE'
  | 'NOTICE_TOO_RECENT'
  // A lead (OWNER DECISION 242/1): he is a customer now, or something is still open in his name.
  | 'BECAME_CUSTOMER'
  | 'OPEN'
  | 'UNKNOWN_CASE';

export type ErasureAnswer =
  { erased: true; refused: null } | { erased: false; refused: ErasureRefusal };

/**
 * OWNER DECISION 240/2 — the one door to `erase_under_rule`.
 *
 * This service decides nothing. The database function re-checks the office, the approval or the
 * notice, the period and the court hold inside its own transaction, and what it answers is the answer.
 */
@Injectable()
export class ErasureService {
  private readonly logger = new Logger(ErasureService.name);

  constructor(
    private readonly repo: ErasureRepository,
    private readonly ledger: ErasureLedgerService,
  ) {}

  async run(what: ErasureCase, id: string): Promise<ErasureAnswer> {
    const answer = await this.repo.eraseUnderRule(what, id);
    if (answer.erased !== true) {
      return { erased: false, refused: answer.refused ?? 'NOT_FOUND' };
    }
    // The erasure stands whether or not the list outside the database could be written: the nightly
    // job writes it again from `ErasedRecord`.
    try {
      await this.ledger.writeMissing();
    } catch (err) {
      this.logger.error(
        `The list of erased records could not be written: ${(err as Error).message}`,
      );
    }
    return { erased: true, refused: null };
  }
}
