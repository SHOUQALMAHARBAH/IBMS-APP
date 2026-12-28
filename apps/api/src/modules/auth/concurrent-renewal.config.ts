import type { RefreshToken } from '@ibms/db';

/**
 * How long after its rotation a refresh token may still be presented by the SAME browser.
 *
 * Two tabs (or two page loads in a fraction of a second) send the one cookie the browser holds,
 * and the second arrives after the first has rotated it. Reading that as theft signed the person
 * out and lost their work. Outside this window a rotated token still ends every session.
 */
export const CONCURRENT_RENEWAL_SECONDS = 30;

/**
 * True when a rotated-out token is a second tab renewing at the same moment, and not a replay.
 *
 * All three must hold: it names a session (whose own standing is checked next, so a signed-out
 * session is never renewed), it was retired seconds ago, and it comes from the browser it was
 * issued to. A token with no session, or one retired earlier, is a replay.
 */
export function isConcurrentRenewal(
  token: Pick<RefreshToken, 'revokedAt' | 'sessionId' | 'userAgent'>,
  userAgent: string | undefined,
  now: number,
): boolean {
  if (!token.revokedAt || !token.sessionId) return false;
  if (now - token.revokedAt.getTime() > CONCURRENT_RENEWAL_SECONDS * 1000)
    return false;
  return (token.userAgent ?? null) === (userAgent ?? null);
}
