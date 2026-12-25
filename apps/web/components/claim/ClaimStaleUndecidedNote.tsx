'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { getClaimStaleLimit } from '../../lib/claim/claim-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { Note } from '../ui/Panels';

/**
 * DECISION 229 ANSWER 10 — WHILE THE OFFICE HAS SET NO «راكد» LIMIT, THE LIST OF VALUES AN
 * OFFICE MUST DECIDE (DECISION 138) SAYS SO.
 *
 * The limit is the office's own and starts empty; no claim is marked stale until it is written.
 * That is right, and it is also invisible: an office that never opens the claims settings never
 * learns there is something for it to decide. So the screen that lists what an office decides
 * carries one line while the limit is empty, with the way to the setting.
 *
 * ⛔ It asks ONLY for a reader the stale-limit route admits (`claim.read` or
 * `claim.followup.manage`) — for anybody else it requests nothing and draws nothing, rather than
 * drawing a refusal about a setting that reader has no part in. A failed read draws nothing too:
 * this line is a reminder, and the claims settings screen is where that failure is worded.
 */
export function ClaimStaleUndecidedNote() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const mayAsk =
    hasPermission(user, 'claim.read') ||
    hasPermission(user, 'claim.followup.manage');
  const [undecided, setUndecided] = useState(false);

  useEffect(() => {
    if (!mayAsk) return;
    let live = true;
    void getClaimStaleLimit()
      .then((answer) => {
        if (live) setUndecided((answer?.days ?? null) === null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [mayAsk]);

  if (!mayAsk || !undecided) return null;
  return (
    <Note tone="warning" role="status" data-testid="claim-stale-undecided">
      {t('m10StaleUndecided')}{' '}
      <a href="/settings/claims">{t('navClaimSettings')}</a>
    </Note>
  );
}
