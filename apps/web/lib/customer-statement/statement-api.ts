import { apiFetchBlob, apiGet, apiPost, apiPut } from '../auth/api-client';
import type { StatementSheet } from '../mandate/customer-page-api';
import type { TranslationKey } from '../i18n/translations';

/** MODULE 17 — the statement of account and the list of what customers were sent, on the office's side. */
export type SentMessageState =
  'SENT' | 'FAILED' | 'SENDING' | 'MAY_HAVE_ARRIVED' | 'SENT_AGAIN';

export interface StatementRow {
  id: string;
  customer: { id: string; name: string; number: number };
  from: string;
  to: string;
  language: 'AR' | 'EN';
  largeType: boolean;
  scheduled: boolean;
  preparedByName: string;
  preparedAt: string;
  preparedDay: string;
  link: {
    expiresAt: string;
    openedAt: string | null;
    /** It opens again until then, from its first opening. */
    readableUntil: string | null;
    closedByWrongAnswers: boolean;
    /** Written for a message that did not leave. */
    neverLeft: boolean;
  } | null;
  handOvers: {
    id: string;
    handedOn: string;
    channel: string;
    recordedByName: string;
  }[];
  messages: {
    id: string;
    at: string;
    state: SentMessageState;
    byName: string;
  }[];
}

export type ConsentTakenBy = 'IN_PERSON' | 'PHONE' | 'SIGNED_FORM';
export type HandOverChannel = 'IN_PERSON' | 'EMAIL' | 'LETTER';

export interface StatementRecord extends StatementRow {
  sheet: StatementSheet;
  sending: {
    mailboxConnected: boolean;
    /** A demo only: nothing leaves, and the link stands on the screen instead. */
    linkIsShownHere: boolean;
    missing: ('EMAIL' | 'IDENTITY')[];
  };
  mayHaveArrived: { at: string; byName: string } | null;
  consent: {
    givenOn: string;
    takenBy: ConsentTakenBy;
    recordedByName: string;
  } | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const query = (of: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(of)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  ).toString();

export type StatementPage = Page<StatementRow>;

export const listCustomerStatements = (of: {
  customerId?: string;
  q?: string;
  page: number;
}) => apiGet<StatementPage>(`/customer-statements?${query(of)}`);

export const prepareStatement = (input: {
  customerId: string;
  from: string;
  to: string;
  largeType: boolean;
}) => apiPost<{ id: string }>('/customer-statements', input);

export const getCustomerStatement = (id: string) =>
  apiGet<StatementRecord>(`/customer-statements/${encodeURIComponent(id)}`);

export const downloadCustomerStatement = (id: string, large: boolean) =>
  apiFetchBlob(
    `/customer-statements/${encodeURIComponent(id)}/file?large=${String(large)}`,
  );

export type SendOutcome =
  'SENT' | 'NOT_CONFIGURED' | 'CREDENTIAL_REJECTED' | 'SEND_FAILED';

export const sendStatement = (id: string, evenIfArrived: boolean) =>
  apiPost<{ outcome: SendOutcome; devLink?: string }>(
    `/customer-statements/${encodeURIComponent(id)}/send`,
    { evenIfArrived },
  );

export const recordHandOver = (
  id: string,
  input: { handedOn: string; channel: HandOverChannel },
) =>
  apiPost<{ id: string }>(
    `/customer-statements/${encodeURIComponent(id)}/hand-overs`,
    input,
  );

export const recordEmailConsent = (
  customerId: string,
  input: { givenOn: string; takenBy: ConsentTakenBy },
) =>
  apiPost<{ id: string }>(
    `/customer-statements/customers/${encodeURIComponent(customerId)}/email-consent`,
    input,
  );

export const withdrawEmailConsent = (customerId: string, withdrawnOn: string) =>
  apiPost<{ withdrawn: true }>(
    `/customer-statements/customers/${encodeURIComponent(customerId)}/email-consent/withdrawal`,
    { withdrawnOn },
  );

export type StatementEvery = 'OFF' | 'MONTHLY' | 'QUARTERLY';
export interface StatementSchedule {
  every: StatementEvery;
  setAt: string | null;
  customersWhoAgreed: number;
  mailboxConnected: boolean;
}
export const getStatementSchedule = () =>
  apiGet<StatementSchedule>('/customer-statements/schedule');
export const saveStatementSchedule = (every: StatementEvery) =>
  apiPut<StatementSchedule>('/customer-statements/schedule', { every });

export const MESSAGE_STAGES = [
  'ALL',
  'FAILED',
  'MAY_HAVE_ARRIVED',
  'SENT',
] as const;
export type MessageStage = (typeof MESSAGE_STAGES)[number];

export interface SentMessage {
  id: string;
  kind: string;
  /** A day alone where a person wrote the day, an instant where the system sent it. */
  at: string;
  channel: string;
  state: SentMessageState;
  byName: string | null;
  customer: { id: string; name: string; number: number };
  about: { type: string; id: string };
}

export type SentMessagePage = Page<SentMessage> & {
  counts: Record<MessageStage, number>;
};

export const listCustomerMessages = (of: {
  stage: MessageStage;
  customerId?: string;
  q?: string;
  page: number;
}) => apiGet<SentMessagePage>(`/customer-messages?${query(of)}`);

export const SENT_STATE_LABEL: Readonly<
  Record<SentMessageState, TranslationKey>
> = {
  SENT: 'm17StStateSent',
  FAILED: 'm17StStateFailed',
  SENDING: 'm17StStateSending',
  MAY_HAVE_ARRIVED: 'm17StStateMayHaveArrived',
  SENT_AGAIN: 'm17StStateSentAgain',
};
export const SENT_STATE_TONE = {
  SENT: 'success',
  FAILED: 'danger',
  SENDING: 'neutral',
  MAY_HAVE_ARRIVED: 'warning',
  SENT_AGAIN: 'neutral',
} as const satisfies Record<SentMessageState, string>;

export const MESSAGE_KIND_LABEL: Readonly<Record<string, TranslationKey>> = {
  customer_statement: 'm17StKindStatement',
  mandate_request: 'm17MsKindMandate',
  mandate_withdrawal_link: 'm17MsKindWithdrawal',
  privacy_notice_change: 'm17MsKindPrivacy',
  policy_end_notice: 'm17MsKindPolicyEnd',
  claim_decision: 'm17MsKindClaim',
};

export const MESSAGE_CHANNEL_LABEL: Readonly<Record<string, TranslationKey>> = {
  EMAIL: 'm17MsChEmail',
  PHONE: 'm17MsChPhone',
  IN_PERSON: 'm17MsChInPerson',
  TEXT_MESSAGE: 'm17MsChText',
  LETTER: 'm17MsChLetter',
  WHATSAPP: 'm17MsChWhatsApp',
};
