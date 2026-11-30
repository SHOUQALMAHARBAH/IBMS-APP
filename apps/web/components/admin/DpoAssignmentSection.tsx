'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  COMBINED_DECLARATION_REASON_MIN_LENGTH,
  getDpoDesignation,
  isCombinedDeclarationRequired,
  recordDpoDesignation,
  type DpoDesignationView,
} from '../../lib/admin/dpo-designation-api';
import {
  buttonStyle,
  errorStyle,
  labelStyle,
  successStyle,
} from '../auth/auth-form.styles';
import { formatDateTime } from '../../lib/i18n/format';
import { actionErrorText } from '../../lib/i18n/action-error';

/**
 * MODULE 0-ب — WHO HOLDS THE DPO ASSIGNMENT, AND THE ACKNOWLEDGEMENT WHEN THAT IS THE MANAGER.
 *
 * ## IT DECLARES. IT DOES NOT REFUSE
 *
 * One person may hold both assignments; an office of one person does not contain two people. This
 * reverses a hard block the repository previously recorded, knowingly — see
 * `dpo-designation.config.ts` for the decision and the recorded departure from the legal adviser's
 * own written answer.
 *
 * So there is no disabled control, no warning styling and no reason box. A notice, a tick, and the
 * save goes through.
 *
 * ## TWO PATHS REVEAL THE NOTICE, AND NEITHER IS A SECOND COPY OF THE SAMENESS TEST
 *
 * 1. OPTIMISTIC, on screen: the typed name equals the manager on record after trimming. That is the
 *    ordinary case — somebody typing the name as it is written on the row — and catching it here is
 *    what keeps the acknowledgement in the SAME request rather than making it a second step.
 * 2. THE SERVER'S 422, identified by its `code`: the canonical fold treats two spellings as one
 *    person. The screen holds no copy of that fold on purpose — `canonicalNameKey` is the api's, and
 *    a second copy of "are these the same person" is a second answer to it.
 *
 * The consequence is stated rather than hidden: in case 2 the reader presses Save, is shown the
 * notice with the server's own sentence, and saves again. That is one extra press in the uncommon
 * case, which is the honest price of not duplicating the fold.
 *
 * ## THE SENTENCE IS THE OWNER'S AND IS SENT FROM HERE
 *
 * Decision 28's rule: the record carries what the office WAS SHOWN, so the sentence travels from the
 * client and the server stores it verbatim. Re-deriving it at submit would answer a different
 * question. `dpo-designation-notice.test.ts` pins the rendered text by hash against the file she
 * supplied.
 */
export function DpoAssignmentSection({ canDeclare }: { canDeclare: boolean }) {
  const { language, t } = useLanguage();

  const [view, setView] = useState<DpoDesignationView | null>(null);
  const [name, setName] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  // OWNER DECISION 167/2 — «وسبب يُسجَّل».
  const [reason, setReason] = useState('');
  const [serverAsked, setServerAsked] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await getDpoDesignation();
      setView(next);
      setName(next.dataProtectionOfficerName ?? '');
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(
        actionErrorText(err, t, 'dpoAssignLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const manager = view?.generalManagerName?.trim() ?? '';
  const typed = name.trim();

  // The notice is shown when the office is being asked. Three ways in: the optimistic comparison,
  // the server having asked, and the designation ALREADY stored as combined but not yet
  // acknowledged — which is the state an office is left in if the column was filled by any other
  // path.
  const looksCombined = typed !== '' && manager !== '' && typed === manager;
  const asking = looksCombined || serverAsked || (view?.declarationRequired ?? false);

  // ALREADY ACKNOWLEDGED, for this person: show what was agreed and stop asking.
  const settled =
    (view?.combinedWithManager ?? false) &&
    !(view?.declarationRequired ?? false) &&
    view?.acknowledgedAt != null;

  /*
   * OWNER DECISION 167/2 — THE WARNING JOINS THE STORED SENTENCE, and the order is the order a
   * reader meets them in.
   *
   * `noticeShown` is THE SENTENCE THE OFFICE WAS SHOWN, carried verbatim (decision 28's rule), so
   * when a line is added above the notice on screen the stored record has to carry it too —
   * otherwise the register holds a sentence nobody was shown and omits the one they read first.
   */
  const notice = `${t('dpoAssignCombinedWarning')}\n\n${t('dpoAssignNotice')}\n\n${t('dpoAssignAcknowledge')}`;
  /*
   * OWNER DECISION 167/2 — «وسبب يُسجَّل». The save is blocked until BOTH are given.
   *
   * ⚠️ The floor is mirrored from the api rather than guessed, and `dpo-combined-warning.test.ts`
   * compares the two. A screen more LENIENT than the service shows a reader an enabled button and
   * then a refusal; a screen STRICTER than it refuses something the server would accept. Neither
   * is a nicety — this is the control's own precondition.
   */
  const reasonIsLongEnough =
    reason.trim().length >= COMBINED_DECLARATION_REASON_MIN_LENGTH;
  const blocked = asking && (!acknowledged || !reasonIsLongEnough);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setSaved(false);
    try {
      const next = await recordDpoDesignation({
        dataProtectionOfficerName: typed,
        ...(asking && acknowledged && reasonIsLongEnough
          ? {
              declaration: {
                noticeShown: notice,
                acknowledged: true,
                // OWNER DECISION 167/2 — TRIMMED, because the stored text IS the record and
                // leading whitespace is not part of what anybody wrote.
                reason: reason.trim(),
              },
            }
          : {}),
      });
      setView(next);
      setName(next.dataProtectionOfficerName ?? '');
      setAcknowledged(false);
      setReason('');
      setServerAsked(false);
      setSaved(true);
    } catch (err) {
      /*
       * THE SERVER ASKED. Reveal the notice — and ⛔ SAY NOTHING ELSE.
       *
       * 🔴 THE COMMENT HERE USED TO READ «Reveal the notice and keep its own sentence, which says
       * the arrangement is permitted — a generic failure here would read as a refusal of the thing
       * it explicitly allows.» Both halves were right, and owner decision 172 takes the first away:
       * the api's sentence is English on an Arabic screen, so it cannot be kept. ⟶ Which leaves the
       * second half as a live warning rather than a settled point — her #32 «حدث خطأ ما — حاول مرة
       * أخرى.» over a control that is about to tell the reader the arrangement IS permitted is
       * exactly the contradiction that comment predicted.
       *
       * ⟶ So the banner is CLEARED rather than worded. `serverAsked` renders
       * `dpoAssignNotice` + `dpoAssignAcknowledge` directly below — her own ratified Arabic, pinned
       * by hash in `dpo-designation-notice.test.ts` — and that says everything there is to say. ⛔ No
       * new word was invented and nothing was composed: a sentence was REMOVED, which is the one
       * repair that needs none.
       *
       * ⚠️ And this is NOT a refusal being swallowed: the notice is the louder half, it names the
       * arrangement, and the save really did not happen until the reader acknowledges it.
       */
      if (isCombinedDeclarationRequired(err)) {
        setServerAsked(true);
        setFormError(null);
      } else {
        setFormError(actionErrorText(err, t, 'dpoAssignSaveError'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="dpo-assign" style={{ marginTop: '2.5rem' }}>
      <h2>{t('dpoAssignHeading')}</h2>
      <p style={{ color: 'var(--ink-secondary)', maxWidth: '44rem' }}>
        {t('dpoAssignIntro')}
      </p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {view ? (
        <p
          data-testid="dpo-assign-manager"
          style={{ margin: '0.6rem 0', fontSize: '0.9rem' }}
        >
          <strong>{t('dpoAssignManagerLabel')}</strong>{' '}
          {manager === '' ? (
            <span style={{ color: 'var(--ink-secondary)' }}>
              {t('dpoAssignManagerUnset')}
            </span>
          ) : (
            <bdi>{manager}</bdi>
          )}
        </p>
      ) : null}

      {settled ? (
        <p
          data-testid="dpo-assign-acknowledged"
          role="status"
          style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0.3rem 0' }}
        >
          {t('dpoAssignAcknowledgedOn', {
            who: view?.acknowledgedByName ?? t('commonNameNotResolved'),
            when: formatDateTime(view?.acknowledgedAt ?? '', language),
          })}
        </p>
      ) : null}

      {/*
        OWNER DECISION 167/2 — THE REASON ON RECORD, shown to the office that wrote it.
        ⚠️ The audit row deliberately records only THAT a reason exists (it is free text on a
        compliance path). This is the office's own register of its own arrangement, read by the
        holder of `duty-segregation.mode.declare` in that office — hiding it from them would make
        the record unreadable to the only people it is for.
      */}
      {settled && (view?.reason ?? '') !== '' ? (
        <p
          data-testid="dpo-assign-reason-on-record"
          style={{
            color: 'var(--ink-secondary)',
            fontSize: '0.9rem',
            margin: '0.3rem 0',
            maxWidth: '44rem',
          }}
        >
          <strong>{t('dpoAssignReasonOnRecord')}</strong>{' '}
          <bdi>{view?.reason}</bdi>
        </p>
      ) : null}

      {canDeclare && view ? (
        <form
          onSubmit={(e) => void submit(e)}
          style={{ marginTop: '1rem', maxWidth: '44rem' }}
        >
          <label htmlFor="dpo-assign-name" style={labelStyle}>
            {t('dpoAssignNameLabel')}
          </label>
          <input
            id="dpo-assign-name"
            data-testid="dpo-assign-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ width: '100%' }}
          />
          <p
            style={{
              color: 'var(--ink-secondary)',
              fontSize: '0.8rem',
              margin: '0.25rem 0',
            }}
          >
            {t('dpoAssignNameHint')}
          </p>

          {asking ? (
            <p
              data-testid="dpo-assign-combined-warning"
              /*
               * 🔴 OWNER DECISION 167/2 — «مسموح بتنبيه أصفر»: A YELLOW WARNING, and `role="alert"`
               * rather than `status`.
               *
               * ⚠️ THAT IS A DEPARTURE FROM THE CALL THE NOTICE BELOW MAKES, and it is deliberate.
               * The notice is the BASIS of a thing the system permits, so it is a `status`. This
               * line is her ruling's own «تنبيه» — a warning, which is what she chose over a
               * block — and a warning a screen-reader user is never told about is not a warning.
               * The two are different claims and they carry different roles.
               *
               * ⛔ AND IT IS NOT COLOUR ALONE (decision 176 ruling 2's rule): the WORDS say the
               * arrangement is permitted and that a reason is wanted, and the `borderInlineStart`
               * bar is a SHAPE. A reader who cannot see the yellow loses nothing.
               */
              role="alert"
              style={{
                marginTop: '1rem',
                padding: '0.7rem 0.9rem',
                background: 'var(--warning-bg)',
                color: 'var(--warning-ink)',
                border: '1px solid var(--warning-border)',
                borderInlineStart: '4px solid var(--warning-ink)',
                borderRadius: '0.4rem',
                maxWidth: '44rem',
                margin: '1rem 0 0',
              }}
            >
              {t('dpoAssignCombinedWarning')}
            </p>
          ) : null}

          {asking ? (
            <div
              data-testid="dpo-assign-notice"
              /*
               * `role="status"`, NEVER `alert`. This is the basis of a thing the system PERMITS, not
               * a refusal — the same call the art. 3/a basis note made, and for the same reason: an
               * `alert` would tell an office of one person that something is wrong with an
               * arrangement the owner specifically decided to allow.
               */
              role="status"
              style={{
                marginTop: '1rem',
                padding: '0.9rem 1rem',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.4rem',
                /*
                 * was `--surface-raised`, which `globals.css` defines nowhere — so THIS block, the
                 * one carrying the owner's own Arabic notice, rendered with no surface behind it
                 * from the day it shipped. See the surfaces note in globals.css.
                 */
                background: 'var(--surface-sunken)',
                whiteSpace: 'pre-line',
                maxWidth: '44rem',
              }}
            >
              {t('dpoAssignNotice')}
            </div>
          ) : null}

          {asking ? (
            <div style={{ margin: '0.8rem 0' }}>
              <label htmlFor="dpo-assign-reason" style={labelStyle}>
                {t('dpoAssignReasonLabel')}
              </label>
              <textarea
                id="dpo-assign-reason"
                data-testid="dpo-assign-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: '100%' }}
              />
              <p
                style={{
                  color: 'var(--ink-secondary)',
                  fontSize: '0.8rem',
                  margin: '0.25rem 0',
                }}
              >
                {t('dpoAssignReasonHint', {
                  min: COMBINED_DECLARATION_REASON_MIN_LENGTH,
                })}
              </p>
            </div>
          ) : null}

          {asking ? (
            <label
              style={{ display: 'block', margin: '0.8rem 0' }}
              htmlFor="dpo-assign-acknowledge"
            >
              <input
                id="dpo-assign-acknowledge"
                data-testid="dpo-assign-acknowledge"
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />{' '}
              {t('dpoAssignAcknowledge')}
            </label>
          ) : null}

          {formError ? (
            <p role="alert" style={errorStyle}>
              {formError}
            </p>
          ) : null}
          {saved ? (
            <p role="status" style={successStyle}>
              {t('dpoAssignSaved')}
            </p>
          ) : null}

          <button
            type="submit"
            data-testid="dpo-assign-save"
            disabled={busy || blocked}
            style={{ ...buttonStyle, width: 'auto' }}
          >
            {busy ? t('dpoAssignWorkingButton') : t('dpoAssignSaveButton')}
          </button>
        </form>
      ) : null}
    </section>
  );
}
