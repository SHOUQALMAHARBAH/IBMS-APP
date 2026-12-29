import { SetMetadata } from '@nestjs/common';

export const REACHES_BLOCKED_RECORDS_KEY = 'reaches-blocked-records';

/**
 * Module 11 item 4 — this route may name a record whose customer is blocked, and `why` says so.
 *
 * `BlockedRecordGuard` refuses every other route that carries such an id. The reasons are read back by
 * `blocked-record.inventory.spec.ts`, so a route cannot pass quietly.
 */
export const ReachesBlockedRecords = (why: string) =>
  SetMetadata(REACHES_BLOCKED_RECORDS_KEY, why);
