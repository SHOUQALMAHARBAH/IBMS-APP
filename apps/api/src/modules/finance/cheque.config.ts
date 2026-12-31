import type { ChequeDirection, ChequeStatus } from '@ibms/db';

/**
 * MODULE 8 items 5 and 6 — A CHEQUE IS A SYSTEM, NOT A FIELD.
 *
 * In: received, deposited, collected or returned. Out: written, handed over, cashed; or voided, when it was
 * written and never used for a payment; or returned by the bank, and then what it paid is owed again. ⛔ A cheque that was
 * received is not money until the bank collected it: its receipt is written that day and not before.
 *
 * A returned one may be presented again, so it may be deposited or collected afterwards; what was collected
 * or cashed has moved money and goes nowhere.
 */
export const CHEQUE_STEPS: Record<ChequeStatus, readonly ChequeStatus[]> = {
  RECEIVED: ['DEPOSITED', 'COLLECTED', 'RETURNED'],
  DEPOSITED: ['COLLECTED', 'RETURNED'],
  RETURNED: ['DEPOSITED', 'COLLECTED'],
  COLLECTED: [],
  WRITTEN: ['HANDED_OVER', 'VOIDED'],
  HANDED_OVER: ['CASHED', 'RETURNED', 'VOIDED'],
  CASHED: [],
  VOIDED: [],
};

/** Where a cheque may go next. ⛔ One the office wrote and the bank returned goes nowhere: what it paid is
 * paid again by another. */
export function nextStepsOf(cheque: {
  direction: ChequeDirection;
  status: ChequeStatus;
}): readonly ChequeStatus[] {
  return cheque.direction === 'OUTGOING' && cheque.status === 'RETURNED'
    ? []
    : CHEQUE_STEPS[cheque.status];
}

export const FIRST_STEP: Record<ChequeDirection, ChequeStatus> = {
  INCOMING: 'RECEIVED',
  OUTGOING: 'WRITTEN',
};

/** Still to become money, or still to leave the account: what the report of cheques due counts. */
export const CHEQUES_STILL_WAITING: readonly ChequeStatus[] = [
  'RECEIVED',
  'DEPOSITED',
  'WRITTEN',
  'HANDED_OVER',
];

export type ChequeDue = 'OVERDUE' | 'TODAY' | 'SOON' | 'LATER';

/** Where a waiting cheque stands against its day. `soonDays` is the office's own duration. */
export function chequeDue(
  dueDate: Date,
  today: Date,
  soonDays: number,
): ChequeDue {
  const days = Math.round((dueDate.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return 'OVERDUE';
  if (days === 0) return 'TODAY';
  return days <= soonDays ? 'SOON' : 'LATER';
}

/** `due` — still waiting and its day is near, today or past; `waiting` — not money yet, nearest first. */
export const CHEQUE_LIST_STATES = [
  'due',
  'waiting',
  'returned',
  'done',
] as const;
export type ChequeListState = (typeof CHEQUE_LIST_STATES)[number];

/** The office's own duration row: how many days before its day a cheque starts to ring. */
export const CHEQUE_DUE_ALERT = 'cheque_due_alert';
