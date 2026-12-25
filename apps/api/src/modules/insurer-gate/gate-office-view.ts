import type { GateRequestState } from '@ibms/db';

/**
 * 🔴 OWNER DECISION 222 RULING 1 — «المكتب لا يرى «العرض جاهز». يبقى يرى «قيد الاكتتاب» حتى يصله
 * السعر المعتمَد.»
 *
 * A price that is prepared and waits for the company's own approval is the company's business:
 * the office is sent nothing of it — not the state, not the event, and not the TIME either, since
 * a state that reads «قيد الاكتتاب» with a change time of a minute ago says that something
 * happened a minute ago. So the office's view is computed from the events the office may see and
 * from nothing else.
 *
 * ONE implementation, used by every route an office reads a gate request through.
 */
export function officeState(state: GateRequestState): GateRequestState {
  return state === 'QUOTATION_PREPARED' ? 'UNDERWRITING' : state;
}

export interface OfficeVisibleEvent {
  fromState: GateRequestState | null;
  toState: GateRequestState;
  occurredAt: Date;
}

/**
 * The events an office is shown. An event INTO «prepared» reads as one into «underwriting»; an
 * event OUT of it reads as one out of «underwriting»; and whatever is then a move from a state
 * to itself — the preparation of a price already in underwriting, or its return for rework — is
 * not an event the office has, and is dropped. A NOTE (an event with no `fromState`) is kept
 * unless it was written while the price waited.
 */
export function officeEvents<T extends OfficeVisibleEvent>(events: T[]): T[] {
  const shown: T[] = [];
  for (const event of events) {
    const fromState =
      event.fromState === null ? null : officeState(event.fromState);
    const toState = officeState(event.toState);
    if (fromState === toState) continue;
    if (fromState === null && event.toState === 'QUOTATION_PREPARED') continue;
    shown.push({ ...event, fromState, toState });
  }
  return shown;
}

/**
 * When the state the office is shown last changed, AS THE OFFICE SEES IT: the time of the last
 * event it is shown that moved the request, or the send when there is none. ⛔ Never the stored
 * `stateChangedAt`, which moves when a price is prepared and again when it is returned.
 */
export function officeStateChangedAt(
  events: OfficeVisibleEvent[],
  sentAt: Date,
): Date {
  const moves = officeEvents(events).filter((e) => e.fromState !== null);
  return moves.length === 0 ? sentAt : moves[moves.length - 1].occurredAt;
}
