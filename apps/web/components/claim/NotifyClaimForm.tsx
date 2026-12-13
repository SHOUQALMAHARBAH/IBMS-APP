'use client';

import { useMemo, useState } from 'react';
import { notifyClaim } from '../../lib/claim/claim-api';
/*
 * ⛔ `ApiError` IS NO LONGER IMPORTED HERE, AND THAT IS THE POINT — OWNER DECISION 172.
 *
 * This file used to hold `err instanceof ApiError ? err.message : t('claimCreateError')`, which is
 * the idiom that puts the server's English on an Arabic screen. `fieldErrors` and `refusalSentence`
 * discriminate the error themselves, by CODE, so no screen needs to reach for `err.message` again —
 * and a screen that cannot name the type cannot render its message by accident.
 */
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { quoteFieldStyle } from '../quotation/quotation.styles';
import { useLanguage } from '../../lib/i18n/language-context';
import { fieldErrors, fieldSummaryLine, refusalSentence } from '../../lib/i18n/field-error';
import { useFocusFirstFieldError } from '../../lib/i18n/use-field-errors';
import { FieldError, todayForDateInput } from '../ui/Field';
import { DateInput } from '../../components/ui';

/**
 * RECORD A CLAIM NOTIFICATION — one implementation, two mount points.
 *
 * ## Why this is extracted rather than duplicated
 *
 * This is the SECOND time this move has been made out of `ClaimSection`, for the same reason and against
 * the same permission gate. The first was `ClaimCard`, and that file's header states it:
 *
 *   > the per-claim card and every Process 24-29 sub-block moved to `components/claim/ClaimCard.tsx` so
 *   > the Claims desk can reach the same card from `/claims/[id]`, a route that does not need
 *   > `opportunity.read`.
 *
 * `claim.notify` was measured (IMPROVEMENTS § 1.84) as reachable from `/opportunities/[id]` and nowhere
 * else — a screen gated on an `opportunity.read` a CLAIMS_OFFICER does not hold. **So a Claims Officer
 * could not raise a claim from anywhere they could navigate to.**
 *
 * ## Two mount points is the design, not a redundancy
 *
 * `claim.notify` is held by TWO roles with different views of the world: SALES_RELATIONSHIP_OFFICER holds
 * `opportunity.read` and works in the pipeline; CLAIMS_OFFICER does not and works from the policy. So this
 * control mounts on `/opportunities/[id]` (via `ClaimSection`, unchanged) and on `/policies/[id]` — one
 * implementation meeting each role where they actually work, which is the frontend directive § 5 rule
 * applied rather than an exception to it.
 *
 * ## The contract
 *
 * Two props beyond the permission, and both already existed at the new mount site:
 *
 *   `policy`  — needs `id` (the payload) and `issuanceComplete` (a claim cannot be notified against a
 *               policy that was never issued). Structurally typed, so any caller holding a policy-shaped
 *               object satisfies it without importing a type it does not otherwise need.
 *   `onDone`  — the refetch after a successful notification. The SAME contract `ClaimCard` and its
 *               sub-blocks already take in this codebase, which is why nothing new had to be invented.
 *
 * Nothing else crossed the boundary: measured before extracting, the block referenced only its own eight
 * field states, `busy`, `submit` and the `canRecord` condition.
 */
interface Props {
  /** `id` for the payload, `issuanceComplete` because an unissued policy cannot have a claim raised. */
  policy: { id: string; issuanceComplete: boolean };
  /** Sales / Claims — `claim.notify`. */
  canNotify: boolean;
  /**
   * Refetch whatever list the caller shows. Awaited, so the caller's rows reflect the new claim before the
   * form clears — the same reason `ClaimCard` takes a promise-returning `onDone` rather than a void one.
   */
  onDone: () => Promise<void>;
}

export function NotifyClaimForm({ policy, canNotify, onDone }: Props) {
  const { t } = useLanguage();

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  /*
   * OWNER DECISION 172, her answer «أ» to question 1: the error goes UNDER THE FIELD that is wrong.
   * Keyed by the field path the server reports, which is DOTTED for the nested third-party group.
   */
  const [fieldErrorsByName, setFieldErrorsByName] = useState<Record<string, string>>({});
  /* OWNER DECISION 176 RULING 2 — focus moves to the first wrong field after a refusal. */
  useFocusFirstFieldError(fieldErrorsByName);

  /*
   * «{الخانة}» IS THIS FORM'S OWN WORD FOR THE FIELD — her ruling in as many words. ⛔ Not a central
   * glossary and ⛔ never the DTO property name humanised; a path with no entry here falls to a
   * sentence that names no field, so this map can never produce an English column name.
   */
  const fieldLabels = useMemo(
    () => ({
      lossDate: t('claimLossDueDateLabel'),
      causeOfLoss: t('claimCauseOfLossLabel'),
      lossLocation: t('claimLocationLabel'),
      estimatedLoss: t('claimEstimatedLossLabel'),
      'thirdParty.fullName': t('claimThirdPartyName'),
      'thirdParty.contactDetails': t('claimThirdPartyContact'),
    }),
    [t],
  );

  const [lossDate, setLossDate] = useState('');
  const [causeOfLoss, setCauseOfLoss] = useState('');
  const [lossLocation, setLossLocation] = useState('');
  const [estimatedLoss, setEstimatedLoss] = useState('');
  const [thirdParty, setThirdParty] = useState(false);
  const [tpName, setTpName] = useState('');
  const [tpContact, setTpContact] = useState('');
  const [tpSubrogation, setTpSubrogation] = useState(false);

  async function submit() {
    setBusy(true);
    setFormError(null);
    setFieldErrorsByName({});
    try {
      await notifyClaim({
        policyId: policy.id,
        lossDate,
        causeOfLoss: causeOfLoss.trim(),
        lossLocation: lossLocation.trim() || undefined,
        estimatedLoss: estimatedLoss.trim(),
        isThirdPartyInvolved: thirdParty || undefined,
        thirdParty: thirdParty
          ? {
              fullName: tpName.trim() || undefined,
              contactDetails: tpContact.trim() || undefined,
              subrogationRecoveryFlag: tpSubrogation || undefined,
            }
          : undefined,
      });
      setLossDate('');
      setCauseOfLoss('');
      setLossLocation('');
      setEstimatedLoss('');
      setThirdParty(false);
      setTpName('');
      setTpContact('');
      setTpSubrogation(false);
      await onDone();
    } catch (err) {
      /*
       * OWNER DECISION 172 — her sentences, under the fields, never the server's English.
       *
       * This read `err instanceof ApiError ? err.message : t('claimCreateError')`. A future loss
       * date therefore printed «lossDate cannot be in the future — it is a record of something that
       * already happened» on an Arabic screen: our own column name, in English, from a 422 whose
       * prose was hand-written for a developer.
       */
      const perField = fieldErrors(err, t, fieldLabels);
      setFieldErrorsByName(perField);
      setFormError(
        Object.keys(perField).length > 0
          ? /*
             * OWNER DECISION 176 RULING 2 — «بعض الخانات تحتاج تصحيحاً.», above the form, and ONLY
             * when two or more fields are wrong; with one, the sentence under it already names it.
             */
            fieldSummaryLine(perField, t)
          : (refusalSentence(err, t) ?? t('claimCreateError')),
      );
    } finally {
      setBusy(false);
    }
  }

  // A claim cannot be raised against a policy that was never issued. Held here rather than at each call
  // site so the rule cannot be stated differently on two screens.
  const canRecord = canNotify && policy.issuanceComplete;

  return (
    <>
      {formError ? (
        <p role="alert" style={errorStyle}>
          {formError}
        </p>
      ) : null}
      {canRecord ? (
        <div style={{ marginTop: '1.5rem', maxWidth: '32rem' }}>
          <strong>{t('claimNotifyButton')}</strong>
          <div style={quoteFieldStyle}>
            <label htmlFor="claim-loss-date">
              {t('claimLossDueDateLabel')}
            </label>
            <DateInput
              id="claim-loss-date"
              value={lossDate}
              onChange={(ev) => setLossDate(ev.target.value)}
              max={todayForDateInput()}
              aria-invalid={Boolean(fieldErrorsByName['lossDate'])}
              aria-describedby={fieldErrorsByName['lossDate'] ? 'claim-loss-date-error' : undefined}
            />
            {fieldErrorsByName['lossDate'] ? (
              <FieldError id="claim-loss-date-error">{fieldErrorsByName['lossDate']}</FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="claim-cause">{t('claimCauseOfLossLabel')}</label>
            <input
              id="claim-cause"
              maxLength={2000}
              dir="auto"
              value={causeOfLoss}
              onChange={(ev) => setCauseOfLoss(ev.target.value)}
              aria-invalid={Boolean(fieldErrorsByName['causeOfLoss'])}
              aria-describedby={fieldErrorsByName['causeOfLoss'] ? 'claim-cause-error' : undefined}
            />
            {fieldErrorsByName['causeOfLoss'] ? (
              <FieldError id="claim-cause-error">{fieldErrorsByName['causeOfLoss']}</FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="claim-location">{t('claimLocationLabel')}</label>
            <input
              id="claim-location"
              maxLength={500}
              dir="auto"
              value={lossLocation}
              onChange={(ev) => setLossLocation(ev.target.value)}
              aria-invalid={Boolean(fieldErrorsByName['lossLocation'])}
              aria-describedby={fieldErrorsByName['lossLocation'] ? 'claim-location-error' : undefined}
            />
            {fieldErrorsByName['lossLocation'] ? (
              <FieldError id="claim-location-error">{fieldErrorsByName['lossLocation']}</FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="claim-estimate">
              {t('claimEstimatedLossLabel')}
            </label>
            <input
              id="claim-estimate"
              inputMode="decimal"
              placeholder="20000.000"
              value={estimatedLoss}
              onChange={(ev) => setEstimatedLoss(ev.target.value)}
              aria-invalid={Boolean(fieldErrorsByName['estimatedLoss'])}
              aria-describedby={fieldErrorsByName['estimatedLoss'] ? 'claim-estimate-error' : undefined}
            />
            {fieldErrorsByName['estimatedLoss'] ? (
              <FieldError id="claim-estimate-error">{fieldErrorsByName['estimatedLoss']}</FieldError>
            ) : null}
          </div>
          <label style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0' }}>
            <input
              type="checkbox"
              checked={thirdParty}
              onChange={(ev) => setThirdParty(ev.target.checked)}
            />
            {t('claimThirdPartyInvolved')}
          </label>
          {thirdParty ? (
            <>
              <div style={quoteFieldStyle}>
                <label htmlFor="claim-tp-name">
                  {t('claimThirdPartyName')}
                </label>
                <input
                  id="claim-tp-name"
                  maxLength={200}
                  dir="auto"
                  value={tpName}
                  onChange={(ev) => setTpName(ev.target.value)}
                  aria-invalid={Boolean(fieldErrorsByName['thirdParty.fullName'])}
                  aria-describedby={fieldErrorsByName['thirdParty.fullName'] ? 'claim-tp-name-error' : undefined}
                />
                {fieldErrorsByName['thirdParty.fullName'] ? (
                  <FieldError id="claim-tp-name-error">{fieldErrorsByName['thirdParty.fullName']}</FieldError>
                ) : null}
              </div>
              <div style={quoteFieldStyle}>
                <label htmlFor="claim-tp-contact">
                  {t('claimThirdPartyContact')}
                </label>
                <input
                  id="claim-tp-contact"
                  maxLength={500}
                  value={tpContact}
                  onChange={(ev) => setTpContact(ev.target.value)}
                  aria-invalid={Boolean(fieldErrorsByName['thirdParty.contactDetails'])}
                  aria-describedby={fieldErrorsByName['thirdParty.contactDetails'] ? 'claim-tp-contact-error' : undefined}
                />
                {fieldErrorsByName['thirdParty.contactDetails'] ? (
                  <FieldError id="claim-tp-contact-error">{fieldErrorsByName['thirdParty.contactDetails']}</FieldError>
                ) : null}
              </div>
              <label
                style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0' }}
              >
                <input
                  type="checkbox"
                  checked={tpSubrogation}
                  onChange={(ev) => setTpSubrogation(ev.target.checked)}
                />
                {t('claimSubrogationFlag')}
              </label>
            </>
          ) : null}
          <button
            type="button"
            disabled={
              busy ||
              lossDate.trim().length === 0 ||
              causeOfLoss.trim().length < 3 ||
              estimatedLoss.trim().length === 0
            }
            style={{ ...buttonStyle, width: 'auto' }}
            onClick={() => void submit()}
          >
            {busy ? t('claimNotifyingButton') : t('claimNotifySubmitButton')}
          </button>
        </div>
      ) : null}
    </>
  );
}
