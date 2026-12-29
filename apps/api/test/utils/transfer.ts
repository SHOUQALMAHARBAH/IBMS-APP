import { randomUUID } from 'node:crypto';

/**
 * Module 8 (owner decision 241/3) — a transfer to an insurer says the REAL day the money left and
 * the transfer's own reference. For a test that sends one today: the office's day (Jordan's) and a
 * reference of its own. Call it ONCE for a transfer that is sent twice on purpose — the same
 * reference is what makes the second sending the same transfer.
 */
export function transferToday(reference?: string): {
  transferredOn: string;
  reference: string;
} {
  return {
    transferredOn: jordanDay(),
    reference: reference ?? `TRF-${randomUUID().slice(0, 12)}`,
  };
}

/** A calendar day in Jordan, `offsetDays` from today, as YYYY-MM-DD. */
export function jordanDay(offsetDays = 0): string {
  const at = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}
