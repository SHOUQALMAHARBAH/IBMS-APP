'use client';

/**
 * A SCREENING MATCH'S DECISION COLUMN — lifted out of `app/(app)/screening-matches/page.tsx` when
 * that screen moved onto `ListPage` in message 70 §5.
 *
 * Her note names this cell exactly: «الجدول تاعها بخزي و عمود حالة الملف فيه الف زر». It really is
 * a reason box, a clearance-proposal block and three controls behind five conditions — and
 * `Pipeline` takes a row's action as a VALUE, so it cannot live inside an object literal.
 *
 * ⛔ EVERY CONDITION IS CARRIED OVER UNCHANGED, with its reason. They were argued once on that
 * page, and re-deriving them here would be a second set of rules free to disagree with the api.
 */

import { Button } from '../ui/Button';
import { TextArea } from '../ui/Field';
import { useLanguage } from '../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import type { ScreeningMatch } from '../../lib/screening/screening-match-api';
import {
  clearanceProposalLineStyle,
  complianceOnlyStyle,
  decidedBlockStyle,
  decisionRowStyle,
  decisionStackStyle,
  matchQuietLineStyle,
  reasonBoxStyle,
} from './screening-match.styles';

export function ScreeningDecisionControls({
  match,
  reason,
  onReason,
  canReview,
  canBeDecided,
  minReason,
  meId,
  busy,
  onClearFalsePositive,
  onWithdrawMine,
  onConfirm,
}: {
  match: ScreeningMatch;
  reason: string;
  onReason: (value: string) => void;
  canReview: boolean;
  canBeDecided: boolean;
  minReason: number;
  meId: string | null;
  busy: boolean;
  onClearFalsePositive: (match: ScreeningMatch) => void;
  onWithdrawMine: (id: string) => void;
  onConfirm: (id: string) => void;
}) {
  const { t } = useLanguage();

  /* A match already decided shows the verdict and WHY — ⚠️ and the reason is `--ink-secondary`
     rather than `opacity: 0.75`, which is what it shipped as: on a sanctions queue the sentence
     saying why a name was cleared is not decoration. */
  if (match.status !== 'pending') {
    return (
      <div style={decidedBlockStyle}>
        <strong>{t(ENUM_LABEL.ScreeningMatchStatus[match.status])}</strong>
        <div style={matchQuietLineStyle}>{match.reviewReason}</div>
      </div>
    );
  }

  if (!canReview) {
    return <span style={complianceOnlyStyle}>{t('smComplianceOfficerOnly')}</span>;
  }

  const tooShort = reason.trim().length < minReason;

  return (
    <div style={decisionStackStyle}>
      <TextArea
        aria-label={t('smReviewReasonAria', { name: match.subjectName })}
        value={reason}
        onChange={(e) => onReason(e.target.value)}
        rows={2}
        placeholder={t('smReasonForTheDecisionMin')}
        style={reasonBoxStyle}
      />
      {/*
       * OWNER DECISION 167/6 — WHERE THIS CLEARANCE HAS GOT TO.
       *
       * ⛔ The screen states the position; it does NOT decide it. Whether one person may do both
       * halves is the office's declared duty-segregation mode, read in exactly one place on the
       * api, and the refusal is what a reader sees. A screen that re-derived it would be a
       * seventeenth copy of a rule that must have exactly one answer — and would disagree with the
       * api the first time an office changed the setting mid-session.
       */}
      {match.clearanceProposedByUserId !== null && (
        <div
          style={clearanceProposalLineStyle}
          data-testid={`clearance-state-${match.id}`}
        >
          <p>
            {match.clearanceProposedByUserId === meId
              ? t('smClearanceWaitingForASecondPerson')
              : t('smClearanceProposedByColleague')}
          </p>
          {match.clearanceProposalReason !== null && (
            <p data-testid={`clearance-basis-${match.id}`}>
              {t('smClearanceProposalBasis')}: {match.clearanceProposalReason}
            </p>
          )}
        </div>
      )}
      <div style={decisionRowStyle}>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || !canBeDecided || tooShort}
          onClick={() => onClearFalsePositive(match)}
        >
          {t('smClearFalsePositive')}
        </Button>
        {/* Only the person who recorded it may withdraw it, so only they are offered the control —
          * the frontend directive's rule that a control a reader cannot use does not exist on
          * their screen. */}
        {match.clearanceProposedByUserId === meId && (
          <Button
            variant="secondary"
            size="sm"
            data-testid={`clearance-withdraw-${match.id}`}
            disabled={busy}
            onClick={() => onWithdrawMine(match.id)}
          >
            {t('smClearanceWithdrawMine')}
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || !canBeDecided || tooShort}
          onClick={() => onConfirm(match.id)}
        >
          {t('smConfirmMatch')}
        </Button>
      </div>
    </div>
  );
}
