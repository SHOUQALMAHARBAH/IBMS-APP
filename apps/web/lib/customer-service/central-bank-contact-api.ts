import { apiGet, apiPost } from '../auth/api-client';

/** OWNER DECISION 236 (M12/4) — the Central Bank's complaints contact, the provider's own box. */
export interface CentralBankContactRow {
  id: string;
  /** Null when the provider took the text back: then nothing is printed. */
  text: string | null;
  source: string;
  sourceDate: string;
  recordedByNameShown: string;
  recordedAt: string;
}

export interface CentralBankContactView {
  current: CentralBankContactRow | null;
  /** Newest first, the current one included. */
  history: CentralBankContactRow[];
}

export function getCentralBankContact(): Promise<CentralBankContactView> {
  return apiGet('/central-bank-complaints-contact');
}

export function recordCentralBankContact(input: {
  text: string;
  source: string;
  sourceDate: string;
}): Promise<CentralBankContactView> {
  return apiPost('/central-bank-complaints-contact', input);
}
