// MODULE 4 item 15 — telling customers that the office changed how it handles their data.

import { apiGet, apiPost } from '../auth/api-client';
import type { PrivacyNoticeTouchpoint } from './privacy-notice-api';

export interface ChangedNotice {
  id: string;
  touchpoint: PrivacyNoticeTouchpoint;
  versionNumber: number;
  publishedAt: string;
  told: number;
  notTold: number;
  /** Among those not told: the ones with no e-mail on file, whom sending cannot reach. */
  noEmail: number;
}

export interface NoticeCustomer {
  id: string;
  name: string;
  hasEmail: boolean;
  /** SENDING is being sent this minute; INTERRUPTED was, and nobody knows whether it arrived. */
  delivery: 'NONE' | 'SENDING' | 'INTERRUPTED' | 'FAILED' | 'TOLD';
  toldAt: string | null;
  toldBy: 'EMAIL' | ToldChannel | null;
  toldByName: string | null;
}

/** ⛔ No WhatsApp: it is not an approved way of telling a customer (owner decision 132). */
export const TOLD_CHANNELS = [
  'PHONE',
  'IN_PERSON',
  'TEXT_MESSAGE',
  'LETTER',
] as const;
export type ToldChannel = (typeof TOLD_CHANNELS)[number];

/** He was told by a call, a meeting or a letter. */
export function recordToldAnotherWay(
  noticeId: string,
  customerId: string,
  input: { channel: ToldChannel; toldOn: string },
): Promise<{ customerId: string; toldAt: string }> {
  return apiPost(
    `/privacy-notice-deliveries/${encodeURIComponent(noticeId)}/customers/${encodeURIComponent(customerId)}/told`,
    input,
  );
}

export type ToldView = 'NOT_TOLD' | 'TOLD';

export function listChangedNotices(): Promise<{
  emailConnected: boolean;
  notices: ChangedNotice[];
}> {
  return apiGet('/privacy-notice-deliveries');
}

export function listNoticeCustomers(
  noticeId: string,
  view: ToldView,
  page: number,
): Promise<{
  items: NoticeCustomer[];
  total: number;
  page: number;
  pageSize: number;
}> {
  return apiGet(
    `/privacy-notice-deliveries/${encodeURIComponent(noticeId)}/customers?view=${view}&page=${page}`,
  );
}

export interface SendResult {
  sent: number;
  failed: number;
  /** The mailbox stopped answering, so nobody after this was tried. */
  stopped: boolean;
  /** Where the next request starts; `null` when everybody was tried. */
  next: string | null;
}

/** One request tells a handful, so that it answers; the screen asks again with `next`. */
export function sendNoticeToCustomers(
  noticeId: string,
  after: string | null,
): Promise<SendResult> {
  return apiPost(
    `/privacy-notice-deliveries/${encodeURIComponent(noticeId)}/send`,
    after === null ? {} : { after },
  );
}
