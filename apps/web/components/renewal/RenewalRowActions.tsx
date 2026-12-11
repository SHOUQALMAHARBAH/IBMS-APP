'use client';

/**
 * A RENEWAL CASE'S ACTS — lifted out of the page when `/renewal-cases` moved onto `ListPage` in
 * message 70 §5.
 *
 * `Pipeline` takes a row's action as a VALUE, and this one is a workflow-history link, a button per
 * allowed next status, and two one-way flag controls — three groups behind two conditions. That
 * does not belong inside an object literal.
 *
 * ⛔ THE STATE STAYS IN THE PAGE: `busy` and `run` are the page's, because a transition reloads the
 * whole list.
 */

import { Button } from '../ui/Button';
import { WorkflowHistoryLink } from '../ui/WorkflowHistoryLink';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  RENEWAL_NEXT_STATUSES,
  setRenewalFlags,
  transitionRenewalCase,
  type RenewalCase,
} from '../../lib/renewal/renewal-api';
import {
  renewalActionStackStyle,
  renewalActionRowStyle,
} from './renewal.styles';

export function RenewalRowActions({
  row,
  canManage,
  busy,
  run,
}: {
  row: RenewalCase;
  canManage: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { t } = useLanguage();
  return (
    <span style={renewalActionStackStyle}>
      {/* Owner decision 41 — this case's state history, without a pasted uuid. Renders nothing
          without `workflow-history.read`. */}
      <WorkflowHistoryLink entityType="RenewalCase" entityId={row.id} />
      {canManage && row.open ? (
        <span style={renewalActionRowStyle}>
          {/*
            ⚠️ ONE BUTTON PER ALLOWED NEXT STATUS, from `RENEWAL_NEXT_STATUSES` — so the screen
            cannot offer a transition the engine refuses. ⛔ Never a `<select>` of every status: a
            closed control listing states this case cannot reach is a control that 422s.
          */}
          {RENEWAL_NEXT_STATUSES[row.status].map((next) => (
            <Button
              key={next}
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => transitionRenewalCase(row.id, next))
              }
            >
              {t(ENUM_LABEL.RenewalStatus[next])}
            </Button>
          ))}
          {/*
            ⚠️ THE TWO FLAGS ARE ONE-WAY AND EACH DISAPPEARS ONCE SET, which is the shipped
            behaviour and right: both are statements of fact about the renewal («the insurer's terms
            got worse», «the risk changed»), and a control to UNSAY one would invite editing a
            finding rather than recording it.
          */}
          {!row.insurerTermsWorsened ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  setRenewalFlags(row.id, { insurerTermsWorsened: true }),
                )
              }
            >
              {t('renInsurerTermsWorsened')}
            </Button>
          ) : null}
          {!row.riskChangedSinceLastRenewal ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  setRenewalFlags(row.id, {
                    riskChangedSinceLastRenewal: true,
                  }),
                )
              }
            >
              {t('renRiskChanged')}
            </Button>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
