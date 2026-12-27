import { randomInt } from 'node:crypto';

/** A ten-digit national number no other test customer holds — an office refuses the second customer
 * with the same one (owner decision 234). It ends in `lastFour` where a test reads the masked form. */
export function nationalNumber(lastFour = '0001'): string {
  return `${randomInt(100_000, 1_000_000)}${lastFour}`;
}
