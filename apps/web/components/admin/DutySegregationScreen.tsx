'use client';

import { Button } from '../ui/Button';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { hasPermission } from '../../lib/auth/permissions';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import { isPermissionRefused } from '../../lib/auth/api-client';
import {
  declareDutySegregationMode,
  getDutySegregationMode,
  MODE_REASON_MIN_LENGTH,
  type DutySegregationMode,
  type DutySegregationModeView,
} from '../../lib/admin/duty-segregation-api';
import {
  ErrorState,
} from '../ui';
import {
  labelStyle,
  successStyle,
} from '../auth/auth-form.styles';
import { formatDateTime } from '../../lib/i18n/format';
import { DpoAssignmentSection } from '../admin/DpoAssignmentSection';
import { LeadStaleThresholdSection } from '../admin/LeadStaleThresholdSection';
import { QuotationValidityDaysSection } from '../module6/QuotationValidityDaysSection';
import { Decision221SettingsSection } from '../module6/Decision221SettingsSection';
import { m6PairStyle } from '../module6/module6.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { TypedDraft } from '../drafts/TypedDraft';

/**
 * Does this office separate the two halves of an approval?
 *
 * ## Why this screen is not a checkbox
 *
 * The setting weakens a control. So it asks for a REASON, records who declared it and when, and shows that
 * back — because the question a regulator asks is not "is this office combined" but "who decided that, and
 * when". The reason field is the confirmation step: there is no separate "are you sure" to click through
 * without reading.
 *
 * ## Two audiences, two screens from one page
 *
 * `duty-segregation.mode.declare` is the office administrator's. `internal-controls.view` — Compliance,
 * Executive Management, the external auditor — opens the same page READ-ONLY, with a sentence saying why.
 * That is the separation the API enforces: whoever declares the mode is not whoever reviews the acts it
 * permits, and hiding the office's own posture from the reviewers would be the wrong half to close.
 *
 * ## COMBINED is refused for now, and the screen says so rather than hiding it
 *
 * The API refuses COMBINED while the self-approval report does not exist — a commitment, not a bug. The option
 * stays visible with the reason beside it, because an option that silently vanishes teaches nothing, and the
 * administrator reading this is entitled to know what has to exist first.
 */
/*
 * ONE OF THE THREE PANELS OF `/settings/roles` — owner message 70 §5: «merge users + roles +
 * duty segregation on ONE page».
 *
 * ⚠️ IT MOVED HERE UNCHANGED, AND THAT IS THE POINT. This was a page of its own; what the merge
 * changed is that it no longer draws its own `<main>` or its own `PageHeader` — the merged screen
 * draws one of each, and this panel's old title is now its TAB LABEL, which is the nav's own word
 * for it. ⛔ Nothing about what it DOES moved: the same reads, the same permission checks and the
 * same refusals, which is what `AccessAdministration` relies on to gate per tab.
 *
 * ⚠️ AND ITS INTRO PARAGRAPH STAYED. A tab strip over the three subjects already names them, so a
 * second heading inside the panel would be decision 153 ruling 1's two copies — but the intro says
 * something the label does not, and that is exactly the test `Card`'s own rule applies.
 */
export function DutySegregationScreen() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [view, setView] = useState<DutySegregationModeView | null>(null);
  const [mode, setMode] = useState<DutySegregationMode>('SEGREGATED');
  const [reason, setReason] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await getDutySegregationMode();
      setView(next);
      setMode(next.mode);
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(
        // THE ONLY SCREEN IN THE APP WITHOUT A 403 BRANCH, found in batch 6. The nav entry is gated on
        // either code, so the eight roles holding neither never see the link — but a reader who types the
        // URL got the API's own English message, which is written for the caller and names no way forward.
        //
        // `anyOf`, because the READ genuinely accepts either code: this is the one place `PermissionsGuard`'s
        // OR semantics are what you want, and telling a Compliance Officer they need the DECLARE permission
        // would send them to ask for the control this screen deliberately withholds from them.
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'dutyModeRefusalAct', [
              'duty-segregation.mode.declare',
              'internal-controls.view',
            ])
          : actionErrorText(err, t, 'dutyModeLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const canDeclare = hasPermission(user, 'duty-segregation.mode.declare');
  const tooShort = reason.trim().length < MODE_REASON_MIN_LENGTH;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setSaved(false);
    try {
      const next = await declareDutySegregationMode(mode, reason.trim());
      setView(next);
      setReason('');
      setSaved(true);
    } catch (err) {
      setFormError(
        actionErrorText(err, t, 'dutyModeSaveError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p style={{ color: 'var(--ink-secondary)', maxWidth: '44rem' }}>
        {t('dutyModeIntro')}
      </p>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {view ? (
        <section style={{ marginTop: '1.5rem' }}>
          <strong>{t('dutyModeCurrentLabel')}</strong>
          <p data-testid="duty-mode-current" style={{ margin: '0.3rem 0' }}>
            {view.mode === 'COMBINED'
              ? t('dutyModeCombined')
              : t('dutyModeSegregated')}
          </p>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: 0 }}>
            {view.declaredAt
              ? t('dutyModeDeclaredBy', {
                  // The same `?? id` fallback as /internal-controls, found beside it.
                  who: view.declaredByName ?? t('commonNameNotResolved'),
                  when: formatDateTime(view.declaredAt, language),
                })
              : t('dutyModeNeverDeclared')}
          </p>
        </section>
      ) : null}

      {!canDeclare && view ? (
        <p
          data-testid="duty-mode-read-only"
          style={{ marginTop: '1.5rem', color: 'var(--ink-secondary)', maxWidth: '44rem' }}
        >
          {t('dutyModeReadOnly')}
        </p>
      ) : null}

      {canDeclare ? (
        <form onSubmit={(e) => void submit(e)} style={{ marginTop: '1.5rem', maxWidth: '34rem' }}>
          <TypedDraft />
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            {/*
              * 🔴 «الوضع الحالي» SAID ONCE — owner decision 199 ruling 2, item 8: «Duty segregation
              * tab: «الوضع الحالي» appears twice; say it once.»
              *
              * It was this legend AND the `<strong>` above that reports what the office has
              * actually declared, so one viewport carried the same four words twice with
              * different meanings — one a STATE, one a QUESTION. Decision 153 ruling 1.
              *
              * ⛔ NO NEW ARABIC: `dutyModeDeclareButton` is «إعلان الوضع», this form's own act,
              * already shipped on its submit. A legend naming the act is what a fieldset's legend
              * is for, and it cannot be confused with the reading above it.
              */}
            <legend style={labelStyle}>{t('dutyModeDeclareButton')}</legend>
            <label style={{ display: 'block', margin: '0.4rem 0' }}>
              <input
                type="radio"
                name="mode"
                value="SEGREGATED"
                data-testid="duty-mode-segregated"
                checked={mode === 'SEGREGATED'}
                onChange={() => setMode('SEGREGATED')}
              />{' '}
              {t('dutyModeSegregated')}
            </label>
            <label style={{ display: 'block', margin: '0.4rem 0' }}>
              <input
                type="radio"
                name="mode"
                value="COMBINED"
                data-testid="duty-mode-combined"
                checked={mode === 'COMBINED'}
                onChange={() => setMode('COMBINED')}
              />{' '}
              {t('dutyModeCombined')}
            </label>
            {/*
              THE "CANNOT BE DECLARED YET" SENTENCE IS GONE, AND ITS REMOVAL IS THE FIX RATHER THAN A
              TIDY-UP. It said COMBINED could not be declared because the self-approval report did
              not exist. That gate was LIFTED on 2026-09-26 in the commit that shipped
              `GET /internal-controls/combined-duty-acts`, so the sentence had been a FALSE statement
              on this screen ever since — telling an administrator they could not do something the
              API accepts. Found while adding the designation section below it.
            */}
          </fieldset>

          <label htmlFor="duty-mode-reason" style={{ ...labelStyle, marginTop: '1rem' }}>
            {t('dutyModeReasonLabel')}
          </label>
          <textarea
            id="duty-mode-reason"
            data-testid="duty-mode-reason"
            value={reason}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            style={{ width: '100%' }}
          />
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', margin: '0.25rem 0' }}>
            {t('dutyModeReasonHint', { min: String(MODE_REASON_MIN_LENGTH) })}
          </p>

          {/*
            ⚠️ NAMED, because this screen holds THREE independent sections now — the mode, the DPO
            designation and (owner message 66 §2) the «راكد» threshold — and each renders its own
            error. A spec reaching for `main`'s `role="alert"` resolves to more than one, which is
            what CI caught here as a strict-mode violation rather than as a wrong assertion.
          */}
          {formError ? (
            <div data-duty-mode-section="">
              <ErrorState title={formError} />
            </div>
          ) : null}
          {saved ? (
            <p role="status" style={successStyle}>
              {t('dutyModeSaved')}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            data-testid="duty-mode-declare"
            disabled={busy || tooShort}
            disabledReason={
              tooShort
                ? t('dutyModeReasonHint', { min: String(MODE_REASON_MIN_LENGTH) })
                : undefined
            }
          >
            {busy ? t('dutyModeWorkingButton') : t('dutyModeDeclareButton')}
          </Button>
        </form>
      ) : null}

      {/*
        MODULE 0-ب — the DPO designation, on THIS screen rather than a new one.
        
        The page's subject is already *may one person perform both halves of a thing, and what must be
        recorded when they do*. Who holds the DPO assignment beside who manages the office is that
        question one level up: not two halves of one approval, but two assignments in one office. A
        separate screen would be a second place somebody reads the office's posture from.
        
        It takes `canDeclare` rather than reading the permission again, so the two controls on this
        page cannot disagree about who may write.
      */}
      <DpoAssignmentSection canDeclare={canDeclare} />

      {/*
        🔴 OWNER DECISION 167/15 — the office's «راكد» threshold for the leads pipeline.

        A THIRD office-wide setting on this screen, and it is the LEAST related of the three. The
        component's own docblock carries the measurement that put it here rather than on decision
        138's office-values screen (not built, both its codes at zero grants) or on the leads
        screen itself (OFFICE_ADMINISTRATOR does not hold `lead.list.read`). ⚠️ Reported as a
        stated judgement rather than presented as the obvious home.
      */}
      {/* Module 6 — the office's own quotation validity, BESIDE the other office-wide figure:
          stacked, the pane passed a screen and a half (decision 199 item 17). */}
      <div style={m6PairStyle}>
        <LeadStaleThresholdSection canDeclare={canDeclare} />
        <QuotationValidityDaysSection canDeclare={canDeclare} />
        {/* Owner decision 221 rulings 1 and 2 — in the SAME grid, one card for both, so the
            pane does not grow a row it has no budget for. */}
        <Decision221SettingsSection canDeclare={canDeclare} />
      </div>
    </>
  );
}
