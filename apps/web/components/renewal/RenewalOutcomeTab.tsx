'use client';

import Link from 'next/link';
import { formatDateTime } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import {
  RENEWAL_NEXT_STATUSES,
  type RenewalCaseRecord,
  type RenewalStatus,
} from '../../lib/renewal/renewal-api';
import {
  RENEWAL_LOST_REASON_WORD,
  RENEWAL_NO_OUTCOME_WORD,
  RENEWAL_OUTCOME_WORD,
} from '../../lib/renewal/renewal-words';
import { Badge, Button, Note } from '../ui';
import { LtrOr } from '../ui/Ltr';
import {
  rrCardStyle,
  rrHeadRowStyle,
  rrHeadingStyle,
  rrLineStyle,
  rrQuietStyle,
  rrRowStyle,
  rrStackStyle,
} from './renewal-record.styles';
import { rwTextLinkStyle } from './renewal-work.styles';

/**
 * ⛔ A renewal never reaches one of these by moving its stage: it ENDS by its outcome, which reads
 * the policy that was issued and opens what a lost renewal opens. The api refuses the move by name
 * (`RENEWAL_ENDS_BY_ITS_OUTCOME`), so the screen does not offer it.
 */
const ENDS_BY_OUTCOME: readonly RenewalStatus[] = [
  'RENEWED',
  'LAPSED',
  'CANCELLED',
];

/** The in-between stages this renewal may move to next. */
export function nextStages(status: RenewalStatus): RenewalStatus[] {
  return RENEWAL_NEXT_STATUSES[status].filter(
    (next) => !ENDS_BY_OUTCOME.includes(next),
  );
}

/**
 * MODULE 18 ITEM 8 — how the work on a renewal moves, and the one way it ends.
 *
 * An open renewal: its in-between stages (for a holder of `renewal.manage`) and the act that
 * records its outcome. A closed one: its outcome FIRST — in words, with its reason, its note, who
 * recorded it and when, and the policy it was renewed by — and no act at all.
 */
export function RenewalOutcomeTab({
  record,
  canManage,
  canOpenPolicy,
  canOpenRetention,
  busy,
  error,
  onMove,
  onOutcome,
}: {
  record: RenewalCaseRecord;
  canManage: boolean;
  canOpenPolicy: boolean;
  canOpenRetention: boolean;
  busy: boolean;
  /** What the api said when a move was refused — drawn beside the stages. */
  error: string | null;
  onMove: (to: RenewalStatus) => void;
  onOutcome: () => void;
}) {
  const { language, t } = useLanguage();

  if (!record.open) {
    const renewed = record.renewedPolicy;
    return (
      <section
        style={rrCardStyle}
        aria-labelledby="renewal-outcome-heading"
        data-testid="renewal-outcome"
      >
        <h2 id="renewal-outcome-heading" style={rrHeadingStyle}>
          {t('m18kOutcomeHeading')}
        </h2>
        <div style={rrRowStyle}>
          <Badge
            tone={
              record.outcome === 'RENEWED_SAME_INSURER' ||
              record.outcome === 'RENEWED_OTHER_INSURER'
                ? 'success'
                : 'neutral'
            }
            data-testid="renewal-outcome-word"
          >
            {record.outcome !== null
              ? t(RENEWAL_OUTCOME_WORD[record.outcome])
              : t(RENEWAL_NO_OUTCOME_WORD)}
          </Badge>
        </div>
        {record.outcomeReason !== null ? (
          <p style={rrLineStyle} data-testid="renewal-outcome-reason-line">
            {t('m18kOutcomeReasonLine', {
              السبب: t(RENEWAL_LOST_REASON_WORD[record.outcomeReason]),
            })}
          </p>
        ) : null}
        {record.outcomeNote !== null && record.outcomeNote !== '' ? (
          <p style={rrLineStyle} data-testid="renewal-outcome-note-line">
            {t('m18kFieldOutcomeNote')}
            {': '}
            <bdi dir="auto">{record.outcomeNote}</bdi>
          </p>
        ) : null}
        {record.notRemarketedReason !== null &&
        record.notRemarketedReason !== '' ? (
          <p
            style={rrLineStyle}
            data-testid="renewal-outcome-not-remarketed-line"
          >
            {t('m18kFieldNotRemarketed')}
            {': '}
            <bdi dir="auto">{record.notRemarketedReason}</bdi>
          </p>
        ) : null}
        {renewed !== null ? (
          <p style={rrLineStyle} data-testid="renewal-outcome-renewed-policy">
            {t('m18kOutcomeNewPolicy')}
            {': '}
            {canOpenPolicy ? (
              <Link href={`/policies/${renewed.id}`} style={rwTextLinkStyle}>
                <LtrOr
                  value={renewed.policyNumber}
                  fallback={t('m18kPolicyNoNumber')}
                />
              </Link>
            ) : (
              <LtrOr
                value={renewed.policyNumber}
                fallback={t('m18kPolicyNoNumber')}
              />
            )}
            {' — '}
            <bdi>
              {insurerDisplayName(
                { name: renewed.insurerName, nameAr: renewed.insurerNameAr },
                language,
              )}
            </bdi>
          </p>
        ) : null}
        {record.outcomeAt !== null ? (
          <p style={rrQuietStyle} data-testid="renewal-outcome-by">
            {t('m18kOutcomeByLine', {
              الاسم: record.outcomeByName ?? t('commonNameNotResolved'),
              الوقت: formatDateTime(record.outcomeAt, language),
            })}
          </p>
        ) : null}
        {record.outcome === 'LOST' && canOpenRetention ? (
          <p style={rrLineStyle}>
            <Link
              href="/retention-cases"
              style={rwTextLinkStyle}
              data-testid="renewal-outcome-retention"
            >
              {t('m18kOutcomeOpenRetention')}
            </Link>
          </p>
        ) : null}
        <Note tone="neutral" data-testid="renewal-closed-note">
          {t('m18kClosedNoActs')}
        </Note>
      </section>
    );
  }

  const stages = nextStages(record.status);

  return (
    <div style={rrStackStyle}>
      {canManage ? (
        <section
          style={rrCardStyle}
          aria-labelledby="renewal-move-heading"
          data-testid="renewal-move"
        >
          <h2 id="renewal-move-heading" style={rrHeadingStyle}>
            {t('m18kMoveHeading')}
          </h2>
          <div style={rrRowStyle}>
            <Badge tone="info" data-testid="renewal-stage-word">
              {t(ENUM_LABEL.RenewalStatus[record.status])}
            </Badge>
          </div>
          <p style={rrQuietStyle}>{t('m18kMoveIntro')}</p>
          {stages.length > 0 ? (
            <div style={rrRowStyle}>
              {stages.map((next) => (
                <Button
                  key={next}
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => onMove(next)}
                  data-testid="renewal-move-to"
                  data-move-to={t(ENUM_LABEL.RenewalStatus[next])}
                >
                  {t('m18kMoveTo', {
                    المرحلة: t(ENUM_LABEL.RenewalStatus[next]),
                  })}
                </Button>
              ))}
            </div>
          ) : (
            <p style={rrLineStyle} data-testid="renewal-move-last">
              {t('m18kMoveLast')}
            </p>
          )}
          {error !== null ? (
            <Note tone="warning" role="alert" data-testid="renewal-move-error">
              {error}
            </Note>
          ) : null}
        </section>
      ) : null}

      <section
        style={rrCardStyle}
        aria-labelledby="renewal-outcome-heading"
        data-testid="renewal-outcome"
      >
        <div style={rrHeadRowStyle}>
          <h2 id="renewal-outcome-heading" style={rrHeadingStyle}>
            {t('m18kOutcomeHeading')}
          </h2>
          {canManage ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOutcome}
              data-testid="renewal-outcome-record"
            >
              {t('m18rStepRecordOutcome')}
            </Button>
          ) : null}
        </div>
        <p style={rrLineStyle} data-testid="renewal-outcome-not-yet">
          {t('m18kOutcomeNotYet')}
        </p>
        {record.newPolicy !== null ? (
          <p style={rrLineStyle} data-testid="renewal-new-policy">
            {t('m18kOutcomeNewPolicy')}
            {': '}
            {canOpenPolicy ? (
              <Link
                href={`/policies/${record.newPolicy.id}`}
                style={rwTextLinkStyle}
              >
                <LtrOr
                  value={record.newPolicy.policyNumber}
                  fallback={t('m18kPolicyNoNumber')}
                />
              </Link>
            ) : (
              <LtrOr
                value={record.newPolicy.policyNumber}
                fallback={t('m18kPolicyNoNumber')}
              />
            )}
          </p>
        ) : (
          <p style={rrQuietStyle} data-testid="renewal-no-new-policy">
            {t('m18kOutcomeRenewedNotOffered')}
          </p>
        )}
        <p style={rrQuietStyle}>{t('m18kOutcomeFinal')}</p>
      </section>
    </div>
  );
}
