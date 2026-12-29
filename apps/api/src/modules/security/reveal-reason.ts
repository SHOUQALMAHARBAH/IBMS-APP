import { BadRequestException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';

/** A reveal justification shorter than this is not a real justification. */
export const REVEAL_REASON_MIN_LENGTH = 10;
export const REVEAL_REASON_MAX_LENGTH = 1000;

/**
 * The written reason a drill-down needs, checked before anything is decrypted or served. One check for
 * a number and for the picture that shows it (owner decision 241/6).
 */
export function requireRevealReason(reason: string, what: string): void {
  if (reason && reason.trim().length >= REVEAL_REASON_MIN_LENGTH) return;
  throw new BadRequestException(
    refusal(
      'REVEAL_NEEDS_A_JUSTIFICATION',
      `A drill-down reveal of ${what} requires a written justification of at least ${REVEAL_REASON_MIN_LENGTH} characters (Part 10.6)`,
      { الأدنى: REVEAL_REASON_MIN_LENGTH },
    ),
  );
}
