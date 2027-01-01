import type { TranslationKey } from '../i18n/translations';
import type { Invoice, InvoiceInstalment, MoneyMovement } from './invoice-api';

/** The api's own `MAX_INSTALMENTS`; `finance-instalments.test.ts` compares the two. */
export const MAX_INSTALMENTS = 24;

export type InstalmentStep = 'receipt' | 'reconcile' | 'remittance';

/**
 * What an instalment waits for, or null when nothing can be done on it.
 *
 * An invoice paid at once follows its own status. One paid in parts follows each part: the second may
 * still be uncollected when the first is ready to go to the insurer.
 */
export function stepOf(
  invoice: Pick<Invoice, 'status' | 'instalments' | 'openingBalance'>,
  instalment: InvoiceInstalment,
): InstalmentStep | null {
  const step = nextStep(invoice, instalment);
  // An old debt that names no insurer is collected and matched, and sent to nobody.
  return step === 'remittance' &&
    invoice.openingBalance?.goesToInsurer === false
    ? null
    : step;
}

function nextStep(
  invoice: Pick<Invoice, 'status' | 'instalments'>,
  instalment: InvoiceInstalment,
): InstalmentStep | null {
  if (invoice.status === 'CANCELLED' || invoice.status === 'REMITTED') {
    return null;
  }
  if (invoice.instalments.length === 1) {
    if (invoice.status === 'INVOICED') return 'receipt';
    if (invoice.status === 'COLLECTED') return 'reconcile';
    return invoice.status === 'RECONCILED' ? 'remittance' : null;
  }
  if (instalment.collectedAt === null) {
    return invoice.status === 'INVOICED' ? 'receipt' : null;
  }
  if (instalment.reconciledAt === null) {
    return invoice.status === 'INVOICED' || invoice.status === 'COLLECTED'
      ? 'reconcile'
      : null;
  }
  // A difference with the insurer's statement is still open: the api sends nothing until it is settled.
  if (
    invoice.status === 'EXCEPTION_RAISED' ||
    invoice.status === 'EXCEPTION_RESOLVED'
  ) {
    return null;
  }
  return instalment.remittedAt === null ? 'remittance' : null;
}

/** The instalments waiting for one step, the earliest due first. */
export function waitingFor(
  invoice: Invoice,
  step: InstalmentStep,
): InvoiceInstalment[] {
  return invoice.instalments.filter((n) => stepOf(invoice, n) === step);
}

/** An amount typed in dinars, as fils. Null when it is not one. */
export function toFils(amount: string): number | null {
  const typed = /^(\d{1,12})(?:\.(\d{1,3}))?$/.exec(amount.trim());
  if (!typed) return null;
  return Number(typed[1]) * 1000 + Number((typed[2] ?? '').padEnd(3, '0'));
}

export function fromFils(fils: number): string {
  const whole = Math.floor(Math.abs(fils) / 1000);
  const rest = String(Math.abs(fils) % 1000).padStart(3, '0');
  return `${fils < 0 ? '-' : ''}${whole}.${rest}`;
}

/** The same day `months` later, or that month's last day when it is shorter. */
export function monthsAfter(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return '';
  const inYear = month - 1 + months;
  const y = year + Math.floor(inYear / 12);
  const m = (inYear % 12) + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${y}-${two(m)}-${two(Math.min(day, last))}`;
}

export interface ScheduleRow {
  amount: string;
  dueDate: string;
}

/** Equal parts a month apart; the last one takes the fils the division left. */
export function equalSchedule(
  totalFils: number | null,
  count: number,
  firstDue: string,
): ScheduleRow[] {
  const part = totalFils === null ? null : Math.floor(totalFils / count);
  return Array.from({ length: count }, (_, i) => ({
    amount:
      part === null || totalFils === null
        ? ''
        : fromFils(i === count - 1 ? totalFils - part * (count - 1) : part),
    dueDate: firstDue ? monthsAfter(firstDue, i) : '',
  }));
}

/** What a foreign payment comes to in dinars, half a fils rounded up as the api does it. */
export function inDinars(amount: string, rate: string): string | null {
  const fils = toFils(amount);
  const typed = /^(\d{1,8})(?:\.(\d{1,10}))?$/.exec(rate.trim());
  if (fils === null || !typed) return null;
  const decimals = typed[2] ?? '';
  const scale = BigInt(10) ** BigInt(decimals.length);
  const product = BigInt(fils) * BigInt(`${typed[1]}${decimals}`);
  return fromFils(Number((product * BigInt(2) + scale) / (scale * BigInt(2))));
}

/** What is left of an instalment for the customer to have paid the insurer himself: neither received, nor
 * paid directly already, nor on a cheque the bank has not answered. */
export function leftToPayDirect(
  amount: string,
  covered: readonly { amount: string }[],
): string {
  const fils = (text: string) => toFils(text) ?? 0;
  return fromFils(
    Math.max(
      0,
      covered.reduce((left, c) => left - fils(c.amount), fils(amount)),
    ),
  );
}

export const MOVEMENT_KIND_LABEL: Record<
  MoneyMovement['kind'],
  TranslationKey
> = {
  RECEIPT: 'm7MovReceipt',
  REMITTANCE: 'm7MovRemittance',
  REMITTANCE_RETURNED: 'm9mMovRemittanceBack',
  REFUND: 'm7MovRefund',
  REFUND_RETURNED: 'm9mMovRefundBack',
  REFUND_FROM_INSURER: 'm8MovRefundFromInsurer',
  CLAIM_MONEY_IN: 'm8MovClaimIn',
  CLAIM_MONEY_OUT: 'm8MovClaimOut',
  CLAIM_MONEY_OUT_RETURNED: 'm9mMovClaimBack',
  INSURER_SURPLUS_IN: 'm8MovSurplusIn',
  INSURER_SURPLUS_OUT: 'm8MovSurplusOut',
  OTHER_PURPOSE_IN: 'm8MovOtherIn',
  OTHER_PURPOSE_OUT: 'm8MovOtherOut',
  PREMIUM_TAKEN_TO_OFFICE: 'm14vMovToOffice',
  PREMIUM_TAKEN_TO_OFFICE_CANCELLED: 'm14vMovToOfficeBack',
  RECEIPT_CANCELLED: 'm14vMovReceiptBack',
  REFUND_FROM_INSURER_CANCELLED: 'm14vMovRefundInBack',
  CLAIM_MONEY_IN_CANCELLED: 'm14vMovClaimInBack',
  PARTNER_SHARE_PAID: 'm13sPurposePaid',
  PARTNER_SHARE_PAID_RETURNED: 'm13sMovPaidBack',
  PARTNER_SHARE_GIVEN_BACK: 'm13sPurposeBack',
  PARTNER_SHARE_GIVEN_BACK_CANCELLED: 'm13sMovBackCancelled',
  EXCHANGE_DIFFERENCE: 'c1CurDifference',
  EXCHANGE_DIFFERENCE_CANCELLED: 'c1CurDifferenceBack',
};

export const MONEY_SIDE_LABEL: Record<
  MoneyMovement['fromSide'],
  TranslationKey
> = {
  CUSTOMER: 'm7SideCustomer',
  PARTNER: 'm13sSidePartner',
  INSURER: 'm7SideInsurer',
  TRUST_ACCOUNT: 'm7SideTrust',
  EXCHANGE: 'c1CurSide',
  OFFICE: 'm7SideOffice',
};

/** The calendar day in Jordan of a moment the api sent, as a date box holds it: YYYY-MM-DD. */
export function jordanDayOf(moment: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(moment));
}
