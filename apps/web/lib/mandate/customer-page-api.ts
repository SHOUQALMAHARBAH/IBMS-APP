/**
 * MODULE 4 items 6–10 — the calls of the page a CUSTOMER opens.
 *
 * ⛔ It does not use the employees' client: no session cookie and no `Authorization` header ever
 * leaves this page, and the api refuses either by name. The token travels in the body, never in an
 * address, so no server log and no proxy holds it.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface CustomerPageMandate {
  purpose: 'CONFIRM' | 'WITHDRAW';
  officeName: string;
  customerName: string;
  text: string;
  lines: string[];
  startsOn: string;
  endsOn: string | null;
  /** Module 12 item 3 — how he may complain; `null` when it could not be read. */
  complaints?: CustomerPageComplaints | null;
}

export interface CustomerPageComplaints {
  title: string;
  lead: string;
  levels: { level: string; heading: string; lines: string[] }[];
}

/** Why a call did not go through, as the page words it. */
export type CustomerPageFailure =
  | { kind: 'NOT_USABLE' }
  | { kind: 'WRONG_DIGITS'; left: number }
  | { kind: 'TOO_MANY' }
  | { kind: 'FAILED' };

export type CustomerPageAnswer<T> =
  { ok: true; value: T } | { ok: false; failure: CustomerPageFailure };

// Each path is written whole at its call, where `check:unreachable-routes` can read it.
async function request<T>(
  path: string,
  body: Record<string, string>,
): Promise<CustomerPageAnswer<T>> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true, value: (await response.json()) as T };
    if (response.status === 410)
      return { ok: false, failure: { kind: 'NOT_USABLE' } };
    if (response.status === 429)
      return { ok: false, failure: { kind: 'TOO_MANY' } };
    const refusal = (await response.json().catch(() => null)) as {
      code?: string;
      params?: Record<string, unknown>;
    } | null;
    if (refusal?.code === 'CUSTOMER_LINK_DIGITS_WRONG') {
      return {
        ok: false,
        failure: {
          kind: 'WRONG_DIGITS',
          left: Number(refusal.params?.['العدد'] ?? 0),
        },
      };
    }
    return { ok: false, failure: { kind: 'FAILED' } };
  } catch {
    return { ok: false, failure: { kind: 'FAILED' } };
  }
}

export const openCustomerPage = (token: string) =>
  request<{ officeName: string }>('/customer-page/open', { token });

export const viewCustomerPage = (token: string, digits: string) =>
  request<CustomerPageMandate>('/customer-page/view', { token, digits });

export const answerCustomerPage = (
  token: string,
  digits: string,
  answer: 'AGREE' | 'DISAGREE',
) =>
  request<{ withdrawalLinkSent?: boolean }>('/customer-page/answer', {
    token,
    digits,
    answer,
  });

export const withdrawFromCustomerPage = (token: string, digits: string) =>
  request<{ withdrawn: true; stillInForce?: string[] }>(
    '/customer-page/withdrawal',
    { token, digits },
  );

/** MODULE 17 — the statement of account, exactly as the paper says it. The words are the api's. */
export interface StatementTable {
  key: string;
  caption: string;
  heads: string[];
  figures: boolean[];
  rows: string[][];
  notes: string[];
}
export interface StatementSheet {
  language: 'ar' | 'en';
  largeType: boolean;
  title: string;
  office: { name: string; lines: string[] };
  customer: string[];
  period: string;
  preparedOn: string;
  summary: {
    heading: string;
    groups: {
      caption: string;
      lines: { label: string; value: string; strong: boolean }[];
    }[];
  };
  sections: {
    key: string;
    heading: string;
    empty: string;
    tables: StatementTable[];
  }[];
  complaints: CustomerPageComplaints;
}

export interface CustomerPageStatement {
  officeName: string;
  sheet: StatementSheet;
  /** The link opens again until then. */
  readableUntil: string;
  /** The two papers, so that he keeps one. */
  files: { regular: string; large: string };
}

export const openStatementPage = (token: string) =>
  request<{ officeName: string }>('/customer-page/statement/open', { token });

export const viewStatementPage = (token: string, digits: string) =>
  request<CustomerPageStatement>('/customer-page/statement/view', {
    token,
    digits,
  });
