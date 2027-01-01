'use client';

import { type CSSProperties, useCallback, useState } from 'react';
import {
  addScreeningCaseNote,
  assignScreeningCase,
  caseCanBeDecided,
  escalateScreeningCase,
  ESCALATION_REASON_MIN_LENGTH,
  getScreeningCase,
  startScreeningReview,
  type ScreeningCaseNote,
  type ScreeningCaseStatus,
  type ScreeningMatch,
  type ScreeningReviewer,
} from '../../lib/screening/screening-match-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { ActForm } from '../ui/ActForm';
import { formatDate } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import { errorStyle } from '../auth/auth-form.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { Select } from '../ui/Select';

/*
 * THE WORKFLOW AROUND A SANCTIONS MATCH — assign, pick up, escalate, annotate.
 *
 * Five API routes had no web caller at all (IMPROVEMENTS § 1.44, § 1.62), and the
 * consequence was not five missing conveniences. The API refuses a DECISION
 * unless the case is UNDER_REVIEW or ESCALATED, and the only ways to reach either
 * are the routes nothing could call — so every match sat at OPEN and the one
 * control the queue screen did offer returned 422 every time, telling the officer
 * to "assign it and start the review" with nothing able to do either.
 *
 * A component rather than more rows of JSX in the page: the states are a small
 * machine (`CASE_TRANSITIONS` on the API side) and which controls are offered
 * follows from the state, which is a decision that should live in one place.
 *
 * The regulation is why the notes exist at all, not decoration: "the entity must
 * keep the verification mechanism and actions taken regarding the case in
 * internal records" — https://amlu.gov.jo/EN/Pages/Frequently_Asked_Questions.
 * A decision reason records the conclusion; a note records what was actually
 * checked, which is the half that evidences the conclusion.
 */

/**
 * 🔴 PROMOTED 2026-11-19 — `/screening-health` renders these same five states and printed
 * them AS STORED, which `check:raw-values` found as its shape-C site (the destructured key
 * of an `Object.entries(...)` walk).
 *
 * ⛔ EXPORTED RATHER THAN COPIED. A second map would be a second home for one vocabulary,
 * and the two would disagree the first time a member moved — the rule `insurerIdentity`
 * learned the hard way and this repository keeps re-learning. ⚠️ And the MAP is exported
 * beside `screeningCaseStatusKey` because that function takes a `ScreeningCaseStatus`,
 * while `caseWorkload` is a `Record<string, number>` whose keys are plain strings: the
 * caller has to be able to ASK whether a key is known before it can render it, and
 * decision 49's rule is that a key with no label renders as stored, never blank.
 */
export const CASE_STATUS_KEY: Record<ScreeningCaseStatus, TranslationKey> = {
  OPEN: 'smCaseOpen',
  ASSIGNED: 'smCaseAssigned',
  UNDER_REVIEW: 'smCaseUnderReview',
  ESCALATED: 'smCaseEscalated',
  CLOSED: 'smCaseClosed',
};

const stack: CSSProperties = { display: 'grid', gap: '0.35rem' };
const row: CSSProperties = { display: 'flex', gap: '0.3rem', flexWrap: 'wrap' };
const muted: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
};

export function screeningCaseStatusKey(
  status: ScreeningCaseStatus,
): TranslationKey {
  return CASE_STATUS_KEY[status];
}

export function ScreeningCasePanel({
  match,
  reviewers,
  onChanged,
}: {
  match: ScreeningMatch;
  /** Active holders of `sanctions.screen`. Empty is a real state in a
   * one-officer office, and it is SAID rather than rendered as a dead control. */
  reviewers: ScreeningReviewer[];
  onChanged: () => void | Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [assignee, setAssignee] = useState('');
  const [escalateTo, setEscalateTo] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState<ScreeningCaseNote[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (work: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await work();
        await onChanged();
      } catch (err) {
        setError(actionErrorText(err, t, 'smCaseActionFailed'));
      } finally {
        setBusy(false);
      }
    },
    [onChanged, t],
  );

  const loadNotes = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setNotes((await getScreeningCase(match.id)).notes);
    } catch (err) {
      setError(actionErrorText(err, t, 'smCaseActionFailed'));
    } finally {
      setBusy(false);
    }
  }, [match.id, t]);

  const closed = match.caseStatus === 'CLOSED';
  const nobodyToAssignTo = reviewers.length === 0;

  // Resolved from the reviewer list rather than printed raw: an assignee whose
  // permission has since been revoked is a STRANDED case, which is worth saying
  // in words. Rendering the uuid instead is the defect the audit screen had.
  const assigneeName =
    match.assignedToUserId == null
      ? null
      : (reviewers.find((r) => r.id === match.assignedToUserId)?.fullName ??
        null);

  return (
    <div style={stack} data-testid={`case-panel-${match.id}`}>
      <div>
        <strong data-testid={`case-status-${match.id}`}>
          {t(CASE_STATUS_KEY[match.caseStatus])}
        </strong>
        {match.assignedToUserId != null && (
          <div style={muted} data-testid={`case-assignee-${match.id}`}>
            {t('smCaseAssignee')}: {assigneeName ?? t('smCaseUnknownReviewer')}
          </div>
        )}
        {match.escalationReason != null && (
          <div style={muted}>{match.escalationReason}</div>
        )}
      </div>

      {error && (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      )}

      {!closed && (
        <>
          {nobodyToAssignTo ? (
            <p style={muted}>{t('smCaseNoReviewers')}</p>
          ) : (
            /* 🔴 WALK 2 ROW 14 — a raw silent submit on the act that assigns a case. */
            <ActForm
              labels={{ assignee: t('smCaseReviewerLabel') }}
              onValidSubmit={() =>
                void run(() => assignScreeningCase(match.id, assignee))
              }
              submitLabel={
                match.assignedToUserId == null
                  ? t('smCaseAssign')
                  : t('smCaseReassign')
              }
              busy={busy}
              style={row}
              submitTestId={`case-assign-${match.id}`}
            >
              <label style={{ display: 'contents' }}>
                <span style={{ position: 'absolute', left: '-9999px' }}>
                  {t('smCaseReviewerLabel')}
                </span>
                <Select
                  aria-label={t('smCaseReviewerLabel')}
                  data-testid={`case-assignee-select-${match.id}`}
                  name="assignee"
                  required
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                >
                  <option value="">{t('smCaseReviewerLabel')}</option>
                  {reviewers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName}
                    </option>
                  ))}
                </Select>
              </label>
            </ActForm>
          )}

          {match.caseStatus === 'ASSIGNED' && (
            <button
              type="button"
              data-testid={`case-start-${match.id}`}
              disabled={busy}
              onClick={() => void run(() => startScreeningReview(match.id))}
            >
              {t('smCaseStartReview')}
            </button>
          )}

          {match.caseStatus !== 'OPEN' &&
            match.caseStatus !== 'ESCALATED' &&
            !nobodyToAssignTo && (
              /*
               * 🔴 WALK 2 ROW 14 — and the ten-character floor on the reason moves onto
               * the box itself, so an empty one earns its own sentence under it.
               */
              <ActForm
                labels={{
                  escalateTo: t('smCaseEscalate'),
                  escalateReason: t('smCaseEscalateReason'),
                }}
                onValidSubmit={() =>
                  void run(() =>
                    escalateScreeningCase(match.id, escalateTo, escalateReason),
                  )
                }
                submitLabel={t('smCaseEscalate')}
                busy={busy}
                style={stack}
                submitTestId={`case-escalate-${match.id}`}
              >
                <div style={row}>
                  <Select
                    aria-label={t('smCaseEscalate')}
                    data-testid={`case-escalate-to-${match.id}`}
                    name="escalateTo"
                    required
                    value={escalateTo}
                    onChange={(e) => setEscalateTo(e.target.value)}
                  >
                    <option value="">{t('smCaseEscalate')}</option>
                    {reviewers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </Select>
                </div>
                <textarea
                  aria-label={t('smCaseEscalateReason')}
                  data-testid={`case-escalate-reason-${match.id}`}
                  placeholder={t('smCaseEscalateReason')}
                  rows={2}
                  name="escalateReason"
                  required
                  /*
                   * ⚠️ THE FLOOR THE BUTTON HELD, declared where the browser reads it.
                   * `minlength` counts the raw value where `escalationReasonIsValid` trims, so ten
                   * spaces pass here and the SERVER refuses them with its own sentence — one rule
                   * in one place, rather than a second copy of it written in the markup.
                   */
                  minLength={ESCALATION_REASON_MIN_LENGTH}
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                />
              </ActForm>
            )}

          <div style={stack}>
            {/*
              🔴 WALK 2 ROW 14 — THE SAME DEFECT WEARING A PREDICATE'S NAME.
              `!caseNoteIsValid(note)` reads as a rule rather than as an emptiness test, which is
              why the gate's first draft could not see it; it is the identical silent button, and
              the floor is one character — so `required` says all of it.
            */}
            <ActForm
              labels={{ note: t('smCaseAddNote') }}
              onValidSubmit={() =>
                void run(async () => {
                  await addScreeningCaseNote(match.id, note);
                  setNote('');
                  if (notes != null) await loadNotes();
                })
              }
              submitLabel={t('smCaseAddNote')}
              busy={busy}
              style={stack}
              submitTestId={`case-note-add-${match.id}`}
            >
              <textarea
                aria-label={t('smCaseAddNote')}
                data-testid={`case-note-${match.id}`}
                placeholder={t('smCaseNotePlaceholder')}
                rows={2}
                name="note"
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </ActForm>
            <div style={row}>
              <button
                type="button"
                data-testid={`case-notes-toggle-${match.id}`}
                disabled={busy}
                onClick={() => {
                  if (notes != null) {
                    setNotes(null);
                    return;
                  }
                  void loadNotes();
                }}
              >
                {notes == null ? t('smCaseShowNotes') : t('smCaseHideNotes')}
              </button>
            </div>
          </div>

          {notes != null && (
            <div data-testid={`case-notes-${match.id}`}>
              <div style={muted}>{t('smCaseNotes')}</div>
              {notes.length === 0 ? (
                <p style={muted}>{t('smCaseNoNotes')}</p>
              ) : (
                <ul style={{ margin: 0, paddingInlineStart: '1.1rem' }}>
                  {notes.map((n) => (
                    <li key={n.id} style={{ fontSize: '0.85rem' }}>
                      {n.note}
                      <span style={muted}>
                        {' '}
                        · {formatDate(n.createdAt, language)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Said, not merely implied by a disabled button: the officer needs to
           * know WHY the decision is unavailable, and the sentence is the API's
           * own refusal text. */}
          {!caseCanBeDecided(match.caseStatus) && (
            <p style={muted} data-testid={`case-not-decidable-${match.id}`}>
              {t('smCaseDecideAfterReview')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
