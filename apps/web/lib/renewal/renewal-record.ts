/*
 * MODULE 18 — what one renewal's record and a policy's end notices send and receive, as the api
 * really answers them.
 *
 * Three things here differ from `renewal-api.ts`, each read off the api and its e2e spec:
 *
 *   · the kind of an end notice is `INSURER_WISHES_TO_RENEW` on the wire (the database's own enum);
 *   · `/policies/:id/end-notices` answers `{ expiryDate, notices }`, on the read and on the write;
 *   · the renewal request carries the answer that was recorded and «unless agreed otherwise»
 *     whatever its state reads, so the form that corrects them opens with what is stored.
 */
import { apiGet, apiPost } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';
import {
  getRenewalCase,
  type RenewalCaseRecord,
  type RenewalNoticeChannel,
} from './renewal-api';

/** What the customer was told: the day his policy ends (16/م), or that the insurer wishes to renew (15/ن). */
export type EndNoticeKind = 'END_DATE' | 'INSURER_WISHES_TO_RENEW';

export interface EndNotice {
  id: string;
  kind: string;
  toldOn: string;
  channel: string;
  recordedByName: string | null;
  recordedAt: string;
}

export interface PolicyEndNotices {
  /** `null`: the policy has no end date, so there is nothing a customer could have been told. */
  expiryDate: string | null;
  notices: EndNotice[];
}

const enc = encodeURIComponent;

export function readPolicyEndNotices(
  policyId: string,
): Promise<PolicyEndNotices> {
  return apiGet(`/policies/${enc(policyId)}/end-notices`);
}

export function writePolicyEndNotice(
  policyId: string,
  body: { kind: EndNoticeKind; toldOn: string; channel: RenewalNoticeChannel },
): Promise<PolicyEndNotices> {
  return apiPost(`/policies/${enc(policyId)}/end-notices`, body);
}

/** A stored kind in words. An unknown one reads as the end date's, which every policy has. */
export function endNoticeKindWord(kind: string): TranslationKey {
  return kind === 'END_DATE'
    ? 'm18rNoticeKindEndDate'
    : 'm18rNoticeKindInsurerIntent';
}

const CHANNEL_WORD: Record<string, TranslationKey> = {
  PHONE: 'm10ChPhone',
  IN_PERSON: 'm10ChInPerson',
  EMAIL: 'm10ChEmail',
  TEXT_MESSAGE: 'm10ChText',
  LETTER: 'm10ChLetter',
  // Not offered any more, and an old row still reads as what it was.
  WHATSAPP: 'm10ChWhatsapp',
};

/** A stored channel in words; `null` for one this screen does not know. */
export function noticeChannelWord(channel: string): TranslationKey | null {
  return CHANNEL_WORD[channel] ?? null;
}

/** The renewal's record, with the request as the api sends it. */
export type RenewalRecord = Omit<RenewalCaseRecord, 'request' | 'endNotices'> & {
  request: RenewalCaseRecord['request'] & {
    answer: 'ACCEPTED' | 'REFUSED' | null;
    agreedOtherwise: boolean;
  };
  endNotices: EndNotice[];
};

export async function readRenewalRecord(id: string): Promise<RenewalRecord> {
  return (await getRenewalCase(id)) as unknown as RenewalRecord;
}

/**
 * Two routes of the record are typed as answering the list's row. They answer the whole record
 * today; this reads it again where one does not, so the screen never draws half a record.
 */
export async function wholeRecord(
  id: string,
  answer: unknown,
): Promise<RenewalRecord> {
  const row = answer as Partial<RenewalRecord> | null;
  if (row && Array.isArray(row.terms) && Array.isArray(row.insurerNotices)) {
    return row as RenewalRecord;
  }
  return readRenewalRecord(id);
}

/** `"1234.500"` is an amount; «حسب الجدول» is not. */
export function isAmount(value: string): boolean {
  return /^\d+(\.\d+)?$/.test(value.trim());
}
