import { SetMetadata } from '@nestjs/common';

export const READS_A_RECORD_KEY = 'readsARecord';

/**
 * This route gives back what a record says and changes nothing on it, and is a POST only because a written
 * reason travels in its body. `BlockedRecordGuard` holds it to the rule of a GET: a blocked customer's record is
 * read by whoever opened it today. Each is named in `blocked-record.inventory.spec.ts`.
 */
export const ReadsARecord = () => SetMetadata(READS_A_RECORD_KEY, true);
