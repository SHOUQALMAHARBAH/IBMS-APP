import { apiGet } from '../auth/api-client';

/** ط٢١٦ — the money of one customer, by insurance. */
export interface MoneyOfOne {
  currency: string;
  asked: string;
  paid: string;
  left: string;
  late: string;
}
export interface ClaimFigures {
  open: number;
  finished: number;
  decided: string;
  paid: string;
  held: string;
  left: string;
}
interface TwoNames {
  ar: string | null;
  en: string;
}
export interface CustomerMoneySummary {
  customerId: string;
  customerName: string;
  asOf: string;
  policies: {
    policyId: string;
    number: string | null;
    line: TwoNames;
    insurer: TwoNames;
    money: MoneyOfOne[];
    claims: ClaimFigures | null;
  }[];
  other: MoneyOfOne[];
  total: {
    money: MoneyOfOne[];
    claims: ClaimFigures | null;
    keptForHim: string;
    toBePaidToHim: string;
  };
}

export const getCustomerMoney = (customerId: string) =>
  apiGet<CustomerMoneySummary>(
    `/customer-money/${encodeURIComponent(customerId)}`,
  );
