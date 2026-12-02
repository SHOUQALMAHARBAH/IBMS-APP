// «نقل العميل لموظف آخر» — owner decisions 185 and 187.
//
// `POST /owner-transfers/:kind/:id` and `GET /owner-transfers/:kind/:id`, both on
// `customer.owner.transfer`. ONE route pair for the three records, because her ruling 2 is one
// code and one button in the same shape on all three.

import { apiGet, apiPost } from '../auth/api-client';

/**
 * ⚠️ THE THREE WIRE VALUES, AND THEY ARE THE PRISMA ENUM'S OWN MEMBERS.
 *
 * `owner-transfer-wire-value.test.ts` pins them against `schema.prisma` and `transfer.config.ts`,
 * because this file cannot import from the api and a renamed member here would compile and then
 * 400 on one of three paths — the quietest failure of the three, since the other two keep working.
 */
export type OwnerTransferRecordKind = 'CUSTOMER' | 'LEAD' | 'PROSPECT';

export interface TransferResult {
  recordKind: OwnerTransferRecordKind;
  recordId: string;
  fromUserId: string;
  toUserId: string;
  at: string;
}

/** One line of a record's transfer history. ⚠️ IDS, not names — see `TransferService.history`. */
export interface OwnerTransferView {
  id: string;
  fromUserId: string;
  toUserId: string;
  transferredByUserId: string;
  reason: string;
  at: string;
}

export function transferOwner(
  kind: OwnerTransferRecordKind,
  recordId: string,
  body: { toUserId: string; reason: string },
): Promise<TransferResult> {
  return apiPost(`/owner-transfers/${kind}/${recordId}`, body);
}

export function listOwnerTransfers(
  kind: OwnerTransferRecordKind,
  recordId: string,
): Promise<OwnerTransferView[]> {
  return apiGet(`/owner-transfers/${kind}/${recordId}`);
}
