'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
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
import { PickList } from '../ui/PickList';
import { ActForm } from '../ui/ActForm';
import {
  listLossCauses,
  type ReferenceRow,
} from '../../lib/provider/office-registration-api';
import {
  fieldErrors,
  fieldSummaryLine,
  refusalSentence,
} from '../../lib/i18n/field-error';
import { useFocusFirstFieldError } from '../../lib/i18n/use-field-errors';
import { FieldError, todayForDateInput } from '../ui/Field';
import { useFieldError } from '../ui/form-errors';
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

/**
 * 🔴 A HAND-ROLLED BOX THAT CLAIMS ITS OWN NAME — OWNER MESSAGE 79, AND HER RULING IS «تحت الخانة
 * الغلط نفسها» (decisions 172 #3 and 176).
 *
 * Walk 2 row 14 made this form an `ActForm`, so the BROWSER refuses a future loss date before the
 * request leaves and the server's 422 — which used to carry decision 172's sentence #20 into this
 * box's own `FieldError` — never arrives. The sentence was still hers and still reached the
 * reader; it reached them in `Form`'s FORM-LEVEL note, because `Form` renders the sentences no
 * `Field` claimed, and these three boxes are hand-rolled `<label>` + control pairs that claim
 * nothing. ⟶ Her ruling is about the PLACEMENT, so the placement is what this fixes.
 *
 * ⛔ AND IT IS NOT `Field`. That was tried in the row-14 pass and reverted, for a reason that has
 * not changed: `Field` mints its own `useId`, so `#claim-loss-date`, `#claim-cause` and
 * `#claim-estimate` — which three fixture tests and the api's own 422 wiring name — would all
 * become generated ids, and `getByLabel('تاريخ وقوع الخسارة')` would point at a different element
 * than `aria-describedby` does. ⟶ This claims the name the way `Field` does, through
 * `useFieldError`, and keeps every id the screen already published.
 *
 * ⚠️ THE SERVER STILL WINS, with no branch here: `ActForm` hands `serverError` to `Form`, and
 * `useFieldError`'s own precedence returns the server's sentence over the browser's. So the 422
 * path (`policies.spec.ts`'s decision-176 test) renders exactly what it rendered before.
 *
 * ⚠️ AND THE SUMMARY LINE IS UNTOUCHED. Registration empties `Form`'s ORPHAN note, which is a
 * different element from the summary — the summary appears from the SECOND failing field
 * (decision 176) and does not care who claimed what.
 */
function ClaimedBox({
  id,
  name,
  label,
  children,
}: {
  id: string;
  name: string;
  label: string;
  children: (wiring: {
    id: string;
    name: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}) {
  const sentence = useFieldError(name);
  const errorId = `${id}-error`;
  return (
    <div style={quoteFieldStyle}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        name,
        'aria-invalid': Boolean(sentence),
        'aria-describedby': sentence ? errorId : undefined,
      })}
      {sentence ? <FieldError id={errorId}>{sentence}</FieldError> : null}
    </div>
  );
}

export function NotifyClaimForm({ policy, canNotify, onDone }: Props) {
  const { t, language } = useLanguage();

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  /*
   * OWNER DECISION 172, her answer «أ» to question 1: the error goes UNDER THE FIELD that is wrong.
   * Keyed by the field path the server reports, which is DOTTED for the nested third-party group.
   */
  const [fieldErrorsByName, setFieldErrorsByName] = useState<
    Record<string, string>
  >({});
  /* OWNER DECISION 176 RULING 2 — focus moves to the first wrong field after a refusal. */
  useFocusFirstFieldError(fieldErrorsByName, (left) => {
    setFieldErrorsByName(left);
    setFormError(fieldSummaryLine(left, t));
  });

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
  const [causeOfLossCode, setCauseOfLossCode] = useState('');

  /** MESSAGE 74 ROW 7g — the reporting categories. `null` is «not asked yet». */
  const [lossCauses, setLossCauses] = useState<ReferenceRow[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setLossCauses(await listLossCauses());
      } catch {
        // ⛔ SILENT, AND THE FIELD SIMPLY IS NOT THERE. The category is optional and the
        // narrative carries the record, so an error over a register that failed to answer would
        // raise an alarm about something nobody has to fill in.
        setLossCauses([]);
      }
    })();
  }, []);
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
        causeOfLossCode: causeOfLossCode || undefined,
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
        /*
         * 🔴 WALK 2 ROW 14 — «الإبلاغ عن مطالبة» WAS THE FIRST OF HER FOUR.
         *
         *   > «زرّ معطَّل بشكل زرّ شغّال، وبلا سبب … تُضغَط ولا يحدث شيء ولا جملة. والنمط عام»
         *
         * The submit carried `disabled={busy || lossDate.trim().length === 0 || …}` on a RAW
         * `<button>`, which paints no inert shape at all — so it looked exactly like a button
         * that works, and pressing it did nothing and said nothing.
         *
         * ⟶ `ActForm`: the button WORKS, each empty box earns «{الخانة} مطلوبة.» and focus goes
         *   to the first. The emptiness is stated as `required` on the control, where the browser
         *   can see it, instead of as an expression only the button can see.
         *
         * ⚠️ THE SERVER'S SENTENCES ARE UNTOUCHED. This screen already renders a 422's per-field
         * sentence under each box from `fieldErrorsByName`, and `serverError` hands the same
         * resolver to `Form` so the two halves order by `useFieldError`'s own precedence: a
         * server refusal WINS over anything the browser could know.
         */
        <ActForm
          labels={{
            lossDate: t('claimLossDueDateLabel'),
            causeOfLoss: t('claimCauseOfLossLabel'),
            estimatedLoss: t('claimEstimatedLossLabel'),
          }}
          serverError={(field) => fieldErrorsByName[field]}
          onValidSubmit={() => void submit()}
          submitLabel={t('claimNotifySubmitButton')}
          busyLabel={t('claimNotifyingButton')}
          busy={busy}
          style={{ marginTop: '1.5rem', maxWidth: '32rem' }}
          submitTestId="claim-notify-submit"
        >
          <strong>{t('claimNotifyButton')}</strong>
          <ClaimedBox
            id="claim-loss-date"
            name="lossDate"
            label={t('claimLossDueDateLabel')}
          >
            {(wiring) => (
              <DateInput
                {...wiring}
                /* 🔴 WALK 2 ROW 14 — the requirement is HERE, where the browser reads it. */
                required
                value={lossDate}
                onChange={(ev) => setLossDate(ev.target.value)}
                max={todayForDateInput()}
                boundsLabel={t('claimLossDueDateLabel')}
              />
            )}
          </ClaimedBox>
          {/*
            🔴 MESSAGE 74 ROW 7g — THE CATEGORY IS BESIDE THE NARRATIVE, NOT INSTEAD OF IT.

            `Claim.causeOfLoss` is HIGHLY_CONFIDENTIAL by classification — the api's own
            `claim.config.ts` records that it «may describe a medical event or name an injured
            person», which is why the audit snapshot stores its PRESENCE and never its content.
            No closed list can hold that sentence, so the narrative stays, stays required, and is
            where a cause nobody listed goes.

            ⟶ This is the thing a REPORT groups by. ⚠️ And it is OPTIONAL where the narrative is
              required, which is the right way round: a required category would turn a reporting
              convenience into a reason a loss cannot be notified at all.
          */}
          {lossCauses !== null && lossCauses.length > 0 ? (
            <div style={quoteFieldStyle}>
              <span id="claim-cause-category">
                {t('claimCauseCategoryLabel')}
              </span>
              <PickList
                label={t('claimCauseCategoryLabel')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonNoMatches')}
                options={lossCauses.map((c) => ({
                  value: c.code,
                  label: language === 'AR' ? c.nameAr : c.nameEn,
                  // ⚠️ THE DESCRIPTION IS SHOWN, which is the whole reason this route carries it:
                  // each row's sentence says the category is for reporting and decides no
                  // coverage question, and a claim form is where a reader could believe otherwise.
                  detail: c.descriptionAr ?? undefined,
                }))}
                selected={causeOfLossCode ? [causeOfLossCode] : []}
                onChange={(next) => setCauseOfLossCode(next[0] ?? '')}
                testId="claim-cause-category"
              />
            </div>
          ) : null}
          <ClaimedBox
            id="claim-cause"
            name="causeOfLoss"
            label={t('claimCauseOfLossLabel')}
          >
            {(wiring) => (
              <input
                {...wiring}
                required
                /* ⚠️ THE SAME FLOOR THE BUTTON USED — three characters — stated as a constraint
                   the browser enforces rather than as an expression only the button could see. */
                minLength={3}
                maxLength={2000}
                dir="auto"
                value={causeOfLoss}
                onChange={(ev) => setCauseOfLoss(ev.target.value)}
              />
            )}
          </ClaimedBox>
          <div style={quoteFieldStyle}>
            <label htmlFor="claim-location">{t('claimLocationLabel')}</label>
            <input
              id="claim-location"
              maxLength={500}
              dir="auto"
              value={lossLocation}
              onChange={(ev) => setLossLocation(ev.target.value)}
              aria-invalid={Boolean(fieldErrorsByName['lossLocation'])}
              aria-describedby={
                fieldErrorsByName['lossLocation']
                  ? 'claim-location-error'
                  : undefined
              }
            />
            {fieldErrorsByName['lossLocation'] ? (
              <FieldError id="claim-location-error">
                {fieldErrorsByName['lossLocation']}
              </FieldError>
            ) : null}
          </div>
          <ClaimedBox
            id="claim-estimate"
            name="estimatedLoss"
            label={t('claimEstimatedLossLabel')}
          >
            {(wiring) => (
              <input
                {...wiring}
                required
                inputMode="decimal"
                /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
                value={estimatedLoss}
                onChange={(ev) => setEstimatedLoss(ev.target.value)}
              />
            )}
          </ClaimedBox>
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
                  aria-invalid={Boolean(
                    fieldErrorsByName['thirdParty.fullName'],
                  )}
                  aria-describedby={
                    fieldErrorsByName['thirdParty.fullName']
                      ? 'claim-tp-name-error'
                      : undefined
                  }
                />
                {fieldErrorsByName['thirdParty.fullName'] ? (
                  <FieldError id="claim-tp-name-error">
                    {fieldErrorsByName['thirdParty.fullName']}
                  </FieldError>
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
                  aria-invalid={Boolean(
                    fieldErrorsByName['thirdParty.contactDetails'],
                  )}
                  aria-describedby={
                    fieldErrorsByName['thirdParty.contactDetails']
                      ? 'claim-tp-contact-error'
                      : undefined
                  }
                />
                {fieldErrorsByName['thirdParty.contactDetails'] ? (
                  <FieldError id="claim-tp-contact-error">
                    {fieldErrorsByName['thirdParty.contactDetails']}
                  </FieldError>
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
        </ActForm>
      ) : null}
    </>
  );
}
