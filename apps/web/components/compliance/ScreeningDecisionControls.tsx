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
 *
 * ## 🔴 AND ON 22 DECEMBER SHE READ THE SAME CELL AGAIN — WALK FINDING Q4, PATTERN ن٣
 *
 *   > «مطابقات العقوبات»: صفّ واحد فيه قائمة إسناد وزرّ ومربّع ملاحظة ومربّع سبب وزرّا قرار، كلها
 *   > داخل الجدول (جملة المشية ٩٩ — لم تُنجَز).
 *
 * ⚠️ «لم تُنجَز» — her own note that walk sentence 99 had NOT been done. Moving the cluster into
 * its own FILE answered «this page is too long»; it did not answer «this is a whole form inside
 * a table cell», because the cell still rendered all of it.
 *
 * ⟶ The cell is ONE named button now (`smReview`, «المراجعة» — ⛔ a SHIPPED word, not one written
 *   here: decision 180 ruling 1 gives the engineer refusals and errors, not labels), and the form
 *   is `ScreeningDecisionPanel` inside the page's `SidePanel`.
 *
 * ⛔ AND THE FIVE CONDITIONS DID NOT MOVE WITH IT. The decided block and the
 * «compliance officer only» line still render IN THE CELL, because they are not a form — they are
 * what the column SAYS, and putting a fact behind a button is how a reader stops seeing it.
 */

import { ApprovalStages } from '../approvals/ApprovalStages';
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

/*
 * ONE PROP TYPE FOR THE CELL AND THE PANEL. The panel takes every member but the two the CELL
 * owns, which `Omit` states rather than a second interface restating nine fields.
 */
export interface ScreeningDecisionControlsProps {
  match: ScreeningMatch;
  reason: string;
  onReason: (value: string) => void;
  canReview: boolean;
  canBeDecided: boolean;
  minReason: number;
  meId: string | null;
  busy: boolean;
  /** Opens the review panel for this match — walk finding Q4. */
  onOpen: (match: ScreeningMatch) => void;
  onClearFalsePositive: (match: ScreeningMatch) => void;
  onWithdrawMine: (id: string) => void;
  onConfirm: (id: string) => void;
}

export function ScreeningDecisionControls({
  match,
  canReview,
  busy,
  onOpen,
}: ScreeningDecisionControlsProps) {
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

  /*
   * ⟶ ONE NAMED BUTTON, AND ITS NAME IS ITS VISIBLE WORD.
   *
   * 🔴 A FIRST DRAFT GAVE IT `aria-label={t('smReviewReasonAria', { name })}` so a screen reader
   * would hear WHICH match — and that string is the REASON BOX's own accessible name, so the
   * trigger and the textarea inside the panel it opens answered to one name. `screening-
   * matches.spec.ts` reported it as a strict-mode violation, which is the accessibility tree
   * saying two controls are indistinguishable.
   *
   * ⚠️ SEVERAL BUTTONS READING «المراجعة» IN ONE TABLE IS THE RIGHT ANSWER, not a compromise:
   * each sits in a row that names its own match, which is how a screen reader reports where it
   * is — the same conclusion `DateBox`'s calendar button reached on the same day.
   */
  return (
    <>
      <ApprovalStages entityId={match.id} compact />
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => onOpen(match)}
        data-testid={`review-match-${match.id}`}
      >
        {t('smReview')}
      </Button>
    </>
  );
}

/**
 * The decision form itself, for the page's `SidePanel`.
 *
 * ⛔ EXTRACTED, NOT COPIED. Every condition below stood in the cell and is unchanged; a second
 * copy written for the panel would be free to disagree with the first the next time one is
 * edited, which is the defect `ScreeningDecisionControls`'s own header already warns about one
 * level up.
 */
export function ScreeningDecisionPanel({
  match,
  reason,
  onReason,
  canBeDecided,
  minReason,
  meId,
  busy,
  onClearFalsePositive,
  onWithdrawMine,
  onConfirm,
}: Omit<ScreeningDecisionControlsProps, 'canReview' | 'onOpen'>) {
  const { t } = useLanguage();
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
