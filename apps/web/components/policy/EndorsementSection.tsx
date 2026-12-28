'use client';

import { useCallback, useEffect, useState } from 'react';
import { FieldError, Hint } from '../ui/Field';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { sectionIntroStyle } from './policy-section.styles';
import { EmptyState, SkeletonList } from '../ui';
import { endorsementChangeTypeWord } from '../../lib/i18n/stored-value-words';
import {
  advanceEndorsement,
  applyEndorsement,
  approveEndorsementRefund,
  disburseRefund,
  refundIsPayable,
  calculateEndorsementAdjustment,
  listEndorsementsForPolicy,
  notifyEndorsementClient,
  requestCancellation,
  requestEndorsement,
  CANCELLATION_BASIS_OPTIONS,
  ENDORSEMENT_CHANGE_TYPE_OPTIONS,
  type CancellationBasis,
  type Endorsement,
  type EndorsementChangeType,
} from '../../lib/endorsement/endorsement-api';
import {
  listPoliciesForOpportunity,
  type Policy,
} from '../../lib/policy/policy-api';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import { quoteChainCardStyle, quoteFieldStyle } from '../quotation/quotation.styles';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  DiscardControl,
  DiscardedNotice,
} from '../ui/DiscardControl';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatMoney } from '../../lib/i18n/format';
import { actionErrorText } from '../../lib/i18n/action-error';
import { type FormErrors, useFieldErrors } from '../../lib/i18n/use-field-errors';
import { ActForm, DateInput } from '../../components/ui';
import { Select } from '../ui/Select';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';

interface Props {
  opportunityId: string;
  /** Placement — raise / advance / calculate / apply / notify. */
  canManage: boolean;
  /** Manager — approve a return-premium refund above the value threshold. */
  canApproveRefund: boolean;
  /** Finance — pay an approved refund. `refund.disburse`. */
  canDisburseRefund: boolean;
  /**
   * Part 4 — the office's declared mode, from `/auth/me`, and the caller's own id.
   *
   * Both are needed to decide whether to ASK for a combined-duty reason: the field appears only when this
   * office has declared COMBINED and the person approving is the person who raised it. Asking everybody would
   * be noise on every ordinary approval; asking nobody is a 422 with nowhere to type, which is the wall the
   * mode screen must not open onto.
   */
  dutySegregationMode: 'SEGREGATED' | 'COMBINED';
  currentUserId: string;
  /**
   * `endorsement.discard` — its own code, deliberately not implied by `canManage`.
   *
   * This is the control the discard feature exists for: before it, the only exit from a wrongly raised
   * endorsement was to APPLY it, changing a real policy, its premium and its commission, and then correct it
   * with a second endorsement.
   */
  canDiscard: boolean;
}

/** The one action each endorsement status offers, given the caller's role. */
function nextAction(
  e: Endorsement,
  canManage: boolean,
  canApproveRefund: boolean,
  canDisburseRefund: boolean,
  t: (key: TranslationKey) => string,
  /** Part 4 — sent only on the refund approval, and only when the screen asked for it. */
  combinedDutyReason?: string,
):
  | {
      label: string;
      run: (screeningWarningReason?: string) => Promise<unknown>;
      /**
       * Module 12 leftovers — applying an endorsement and paying a refund ask the customer's
       * screening first; the reason written there travels with the act.
       */
      asksScreening?: true;
    }
  | null {
  switch (e.status) {
    case 'REQUESTED':
    case 'SUBMITTED_TO_INSURER':
      return canManage
        ? { label: t('endorsementAdvanceButton'), run: () => advanceEndorsement(e.id) }
        : null;
    case 'INSURER_CONFIRMED':
      return canManage
        ? {
            label: t('endorsementCalculateButton'),
            run: () => calculateEndorsementAdjustment(e.id),
          }
        : null;
    case 'FINANCIAL_ADJUSTMENT_CALCULATED':
      return canManage
        ? {
            label: t('endorsementApplyButton'),
            run: (reason) => applyEndorsement(e.id, reason),
            asksScreening: true,
          }
        : null;
    case 'REFUND_APPROVAL_PENDING': {
      const refundId = e.refund?.id;
      return canApproveRefund && refundId
        ? {
            label: t('endorsementApproveRefundButton'),
            run: () => approveEndorsementRefund(refundId, combinedDutyReason),
          }
        : null;
    }
    case 'APPLIED': {
      // PAY THE APPROVED REFUND — IMPROVEMENTS § 1.44's first closure.
      //
      // `POST /refunds/:id/disburse` had no web caller at all, so money left the office through a route
      // nothing could invoke and an approved refund could not be paid from the application. It takes
      // precedence over "notify the client" here because an unpaid refund is money the office still holds
      // and the client is owed.
      //
      // Offered only when there is something to pay: a refund that exists, is approved (or was cleared
      // below the threshold, where `approvedByUserId` stays null and `needsApproval` is false), and has not
      // been paid. `paidAt` is what stops the button reappearing after a payment; the service refuses a
      // second attempt regardless, because a status-conditional write is the real guard.
      if (canDisburseRefund && refundIsPayable(e.refund)) {
        const refundId = e.refund.id;
        return {
          label: t('endorsementDisburseRefundButton'),
          run: (reason) => disburseRefund(refundId, reason),
          asksScreening: true,
        };
      }
      return canManage
        ? { label: t('endorsementNotifyButton'), run: () => notifyEndorsementClient(e.id) }
        : null;
    }
    default:
      return null;
  }
}

export function EndorsementSection({
  opportunityId,
  canManage,
  canApproveRefund,
  canDisburseRefund,
  canDiscard,
  dutySegregationMode,
  currentUserId,
}: Props) {
  const { language, t } = useLanguage();
  const [policy, setPolicy] = useState<Policy | null | undefined>(undefined);
  const [rows, setRows] = useState<Endorsement[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const screening = useScreeningWarningGate();

  // Request-endorsement form.
  const [type, setType] = useState<'POSITIVE' | 'NEGATIVE'>('POSITIVE');
  const [changeType, setChangeType] =
    useState<EndorsementChangeType>('sum_insured_increase');
  const [premiumAmount, setPremiumAmount] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');

  /*
   * OWNER DECISION 172 — her sentences, UNDER the field. And 176 ruling 2 — the line above.
   *
   * TWO INSTANCES, AND `effectiveFrom` IS WHY. Both the endorsement request and the cancellation
   * request send a field of that name, so one instance would mark the endorsement's date input for
   * a refusal about the cancellation's — two controls that ARE on screen together here, unlike the
   * wizard's steps. ⛔ «{الخانة}» is each input's own printed label.
   */
  const endErrors = useFieldErrors({
    premiumAmount: t('endorsementPremiumUnsigned'),
    effectiveFrom: t('endorsementEffectiveFromInputLabel'),
    changeType: t('endorsementChangeTypeLabel'),
    mandateReason: t('m4ReasonLabel'),
  });
  const cancelErrors = useFieldErrors({
    reason: t('endorsementCancellationReasonLabel'),
    basis: t('endorsementCancellationBasisLabel'),
    mandateReason: t('m4ReasonLabel'),
    effectiveFrom: t('endorsementCoverCeases'),
  });

  // Part 4 — the combined-duty reason, per refund. Keyed by refund id so two rows cannot share one box.
  const [combinedDutyReasons, setCombinedDutyReasons] = useState<
    Record<string, string>
  >({});

  // Cancellation form.
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBasis, setCancelBasis] = useState<CancellationBasis>('pro_rata');
  const [cancelDate, setCancelDate] = useState('');
  // Module 4 item 3 — asked only while the customer has withdrawn his mandate.
  const [mandateReason, setMandateReason] = useState('');
  const [cancelMandateReason, setCancelMandateReason] = useState('');

  const load = useCallback(async () => {
    try {
      const policies = await listPoliciesForOpportunity(opportunityId);
      const p = policies[0] ?? null;
      setPolicy(p);
      setRows(p ? await listEndorsementsForPolicy(p.id) : []);
      setLoadError(null);
    } catch (err) {
      setPolicy(null);
      setRows([]);
      setLoadError(
        actionErrorText(err, t, 'endorsementLoadError'),
      );
    }
  }, [opportunityId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /*
   * `errors` IS A PARAMETER, because this helper serves BOTH forms and a refusal belongs under the
   * box the reader was filling. Passing the wrong one would mark a control on the other form, which
   * is worse than a banner: the reader would see a sentence under a field they did not touch.
   */
  async function run(fn: () => Promise<unknown>, errors?: FormErrors) {
    setBusy(true);
    setFormError(null);
    errors?.clear();
    try {
      await fn();
      await load();
    } catch (err) {
      /*
       * OWNER DECISION 172. This read `err instanceof ApiError ? err.message : t('…')`, so a premium
       * adjustment written with four decimal places printed `premiumAmount must be a decimal string
       * with at most 3 decimal places` on an Arabic screen.
       *
       * ⛔ AND `errors` IS OPTIONAL BECAUSE THE THIRD CALLER HAS NO FIELDS. The per-row approve and
       * apply buttons send a path parameter and nothing else, so there is no box for «{الخانة}» to
       * name and a field map would be a map with nothing to say. Those take the BANNER, which is
       * her section ج.
       */
      if (errors) errors.capture(err, 'endorsementActionError');
      else setFormError(actionErrorText(err, t, 'endorsementActionError'));
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ LOADING IS A SKELETON, NOT `null` (owner decision 197 ruling 1, message 71 item 4). This
   * block is a PANE now, and a pane that renders nothing while its read is in flight is a blank
   * panel -- which is the loading state message 70 dropped on nine screens and found by an unused
   * import. `policy === undefined` is «not read yet»; `null` is «read, and there is none».
   */
  if (policy === undefined) {
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  }
  /*
   * 🔴 AND IT RETURNED `null` HERE, so on an early-stage opportunity the whole block vanished.
   * An endorsement is raised against an ACTIVE policy, or the section carries history -- neither
   * is true yet, and the section now SAYS so. A reader can tell «this does not apply yet» from
   * «this failed to load», which a disappeared block never could.
   */
  if (!policy || (policy.status !== 'ACTIVE' && rows.length === 0)) {
    return <EmptyState title={t('endorsementNoActivePolicyYet')} />;
  }

  const canRaise = canManage && policy.status === 'ACTIVE';

  return (
    <section>
      {/*
        ⛔ NO `<h2>` HERE ANY MORE. This block is a pane of `/opportunities/[id]` and the TAB
        carries `endorsementSectionHeading` -- a panel heading repeating its own tab label is
        decision 153 ruling 1's two copies in one viewport, the call `/retention-disposal` and
        `/bcp-dr-plans` both record for their panes.

        🔴 AND THE INTRO WAS FADED WITH `opacity: 0.7`, which is the defect
        `check:opacity-muting` ratchets: the one sentence saying what an endorsement IS was the
        least legible thing in the block. It takes the declared `--ink-secondary` now.
      */}
      <p style={sectionIntroStyle}>{t('endorsementIntro')}</p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}
      {/*
        OWNER DECISION 176 RULING 2 — the line above the form when two or more fields are wrong, a
        business refusal where the server named no field, and nothing where exactly one is wrong.
        Both forms are coalesced: at most one of them can have been submitted.
      */}
      {formError ?? endErrors.banner ?? cancelErrors.banner ? (
        <p role="alert" style={errorStyle}>
          {formError ?? endErrors.banner ?? cancelErrors.banner}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>{t('endorsementNoneYet')}</p>
      ) : (
        rows.map((e) => {
          // Part 4 — one person approving their own refund in a COMBINED office has to say why, and the
          // field below is where. `selfApproving` is the whole condition: an ordinary approval by a second
          // person sends nothing and is unchanged.
          const selfApproving =
            e.refund != null &&
            e.refund.approvedByUserId === null &&
            e.refund.raisedByUserId === currentUserId;
          const needsDeclaration =
            dutySegregationMode === 'COMBINED' && selfApproving;
          const declaration = e.refund
            ? (combinedDutyReasons[e.refund.id] ?? '')
            : '';
          const action = nextAction(
            e,
            canManage,
            canApproveRefund,
            canDisburseRefund,
            t,
            needsDeclaration ? declaration : undefined,
          );
          const declarationTooShort =
            needsDeclaration && declaration.trim().length < 10;
          return (
            <div key={e.id} style={{ ...quoteChainCardStyle, marginTop: '1rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <strong>
                  {/* 🔴 WHAT CHANGED, IN WORDS. This printed the stored
                      `EndorsementChangeType` (`COVERAGE_INCREASE`…) while the map has
                      carried both languages all along — and this component renders on
                      THREE record screens, so the one raw render reached all three. */}
                  {e.type === 'NEGATIVE' ? '−' : '+'}{' '}
                  {endorsementChangeTypeWord(e.changeType, language)}
                </strong>
                <span style={rfqBadgeStyle}>{t(ENUM_LABEL.EndorsementStatus[e.status])}</span>
              </div>
              <p style={{ margin: '0.4rem 0' }}>
                {t('endorsementPremiumAdjustmentLabel')}{' '}
                {formatMoney(e.premiumAdjustment, language)}
                {/* OWNER DECISION 153 §٢ row ٩-ب. The « · » separator stays. */}
                {e.commissionReversal
                  ? ` · ${t('endorsementCommissionReversalLabel')} ${formatMoney(e.commissionReversal.amount, language)}`
                  : ''}
              </p>
              {e.cancellation ? (
                <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
                  {t('endorsementCancellationLabel')} ({e.cancellation.basis}) · return premium{' '}
                  {formatMoney(e.cancellation.returnPremium, language)}
                </p>
              ) : null}
              {/* The SHARED renderer. This was four inline lines here, and it is now one component
                  because there are sixteen maker/checker pairs and sixteen copies is sixteen chances
                  for one of them to say less than the others. It renders nothing when there is no
                  act, which is every ordinary two-person approval. */}
              <CombinedDutyOnRecord
                act={e.refund?.combinedDutyAct}
                testId={`combined-duty-${e.refund?.id ?? 'none'}`}
              />
              {e.refund ? (
                <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
                  {t('endorsementRefundLabel')} {formatMoney(e.refund.amount, language)} ·{' '}
                  {e.refund.approvedByUserId
                    ? t('endorsementRefundApprovedBy', { user: e.refund.approvedByUserId })
                    : e.refund.needsApproval
                      ? t('endorsementRefundAwaiting')
                      : t('endorsementRefundAutoCleared')}
                </p>
              ) : null}
              <p style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', margin: '0.4rem 0' }}>
                {e.scheduleVersioned
                  ? t('endorsementNewVersionOpened')
                  : t('endorsementNoVersionYet')}
              </p>
              <DiscardedNotice discard={e.discard} />
              {needsDeclaration && e.refund ? (
                <div style={{ margin: '0.5rem 0', maxWidth: '32rem' }}>
                  <label htmlFor={`cd-reason-${e.refund.id}`}>
                    {t('combinedDutyReasonLabel')}
                  </label>
                  <textarea
                    id={`cd-reason-${e.refund.id}`}
                    data-testid={`combined-duty-reason-${e.refund.id}`}
                    value={declaration}
                    rows={2}
                    onChange={(ev) => {
                      const refundId = e.refund?.id;
                      if (!refundId) return;
                      setCombinedDutyReasons((prev) => ({
                        ...prev,
                        [refundId]: ev.target.value,
                      }));
                    }}
                    style={{ width: '100%', marginTop: '0.25rem' }}
                  />
                  <p
                    style={{
                      color: 'var(--ink-secondary)',
                      fontSize: '0.8rem',
                      margin: '0.2rem 0',
                    }}
                  >
                    {t('combinedDutyReasonHint')}
                  </p>
                </div>
              ) : null}
              {action && !e.discard ? (
                <button
                  type="button"
                  disabled={busy || screening.asking || declarationTooShort}
                  style={{ ...buttonStyle, width: 'auto', marginTop: 0 }}
                  onClick={() => {
                    if (!action.asksScreening) {
                      void run(() => action.run());
                      return;
                    }
                    // Decision 235/3 — the warning is shown BEFORE the act, in its own panel;
                    // with nothing wrong the act runs at once, as it always did.
                    void screening.ask(policy.customerId, (reason) => {
                      void run(() => action.run(reason));
                    });
                  }}
                >
                  {busy ? t('endorsementWorkingButton') : action.label}
                </button>
              ) : null}
              <DiscardControl
                collection="endorsements"
                id={e.id}
                canDiscard={canDiscard}
                // Everything up to APPLIED, matching `discard.config.ts`. SUBMITTED_TO_INSURER is
                // deliberately still discardable: the insurer has been told, which a discard cannot retract,
                // so whoever withdraws it has to tell them — and the mandatory reason is where that is
                // recorded. Refusing here instead would leave applying it as the only exit, which is the trap.
                discardable={
                  !e.discard &&
                  e.status !== 'APPLIED' &&
                  e.status !== 'CLIENT_NOTIFIED'
                }
                onDiscarded={load}
              />
            </div>
          );
        })
      )}

      {canRaise ? (
        /*
         * 🔴 WALK 2 ROW 14 — TWO RAW SILENT SUBMITS IN ONE SECTION, and both screens'
         * per-field server sentences are already rendered under their boxes. ⟶ `ActForm` adds the
         * BROWSER half and hands its own `serverError` resolver in, so the two order by
         * `useFieldError`'s stated precedence rather than by which one rendered.
         *
         * ⚠️ NESTED FORMS ARE INVALID, so the cancellation block below is its OWN `ActForm` and
         * this one closes before it — the two acts are siblings, not parent and child.
         */
        <ActForm
          labels={{
            premiumAmount: t('endorsementPremiumUnsigned'),
            effectiveFrom: t('endorsementEffectiveFromInputLabel'),
            mandateReason: t('m4ReasonLabel'),
          }}
          serverError={endErrors.fieldError}
          onValidSubmit={() =>
            void run(
              () =>
                requestEndorsement(policy.id, {
                  type,
                  changeType,
                  premiumAmount: premiumAmount.trim(),
                  effectiveFrom,
                  mandateReason: mandateReason.trim() || undefined,
                }),
              endErrors,
            )
          }
          submitLabel={t('endorsementCreateButton')}
          busyLabel={t('endorsementRequesting')}
          busy={busy}
          style={{ marginTop: '1.5rem', maxWidth: '32rem' }}
          submitTestId="endorsement-request"
        >
          <strong>{t('endorsementRequestHeading')}</strong>
          <div style={quoteFieldStyle}>
            <label htmlFor="end-type">{t('policyTypeLabel')}</label>
            <Select
              id="end-type"
              value={type}
              onChange={(ev) =>
                setType(ev.target.value as 'POSITIVE' | 'NEGATIVE')
              }
            >
              <option value="POSITIVE">{t('endorsementTypePositive')}</option>
              <option value="NEGATIVE">{t('endorsementTypeNegative')}</option>
            </Select>
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="end-change-type">{t('endorsementChangeTypeLabel')}</label>
            <Select
              {...endErrors.fieldProps('changeType', 'end-change-type-error')}
              id="end-change-type"
              value={changeType}
              onChange={(ev) =>
                setChangeType(ev.target.value as EndorsementChangeType)
              }
            >
              {ENDORSEMENT_CHANGE_TYPE_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {t(ENUM_LABEL.EndorsementChangeType[c])}
                </option>
              ))}
            </Select>
            {endErrors.fieldError('changeType') ? (
              <FieldError id="end-change-type-error">{endErrors.fieldError('changeType')}</FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="end-premium">{t('endorsementPremiumUnsigned')}</label>
            <input
              {...endErrors.fieldProps('premiumAmount', 'end-premium-error')}
              id="end-premium"
              inputMode="decimal"
              name="premiumAmount"
              required
              /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
              value={premiumAmount}
              onChange={(ev) => setPremiumAmount(ev.target.value)}
            />
            {endErrors.fieldError('premiumAmount') ? (
              <FieldError id="end-premium-error">{endErrors.fieldError('premiumAmount')}</FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="end-effective">{t('endorsementEffectiveFromInputLabel')}</label>
            <DateInput
              {...endErrors.fieldProps('effectiveFrom', 'end-effective-error')}
              id="end-effective"
              name="effectiveFrom"
              required
              aria-describedby="end-effective-hint"
              value={effectiveFrom}
              onChange={(ev) => setEffectiveFrom(ev.target.value)}
            />
            {endErrors.fieldError('effectiveFrom') ? (
              <FieldError id="end-effective-error">{endErrors.fieldError('effectiveFrom')}</FieldError>
            ) : null}
            <Hint id="end-effective-hint">
              {t('endorsementEffectiveFromHint')}
            </Hint>
          </div>
          <MandateReasonField
            operation="REQUEST_ENDORSEMENT"
            subjectId={policy.id}
            value={mandateReason}
            onChange={setMandateReason}
          />
        </ActForm>
      ) : null}
      {canRaise ? (
        /* 🔴 WALK 2 ROW 14 — the second act, its own form (nested forms are invalid). */
        <ActForm
          labels={{
            reason: t('endorsementCancellationReasonLabel'),
            effectiveFrom: t('endorsementCoverCeases'),
            mandateReason: t('m4ReasonLabel'),
          }}
          serverError={cancelErrors.fieldError}
          onValidSubmit={() =>
            void run(
              () =>
                requestCancellation(policy.id, {
                  reason: cancelReason.trim(),
                  basis: cancelBasis,
                  effectiveFrom: cancelDate,
                  mandateReason: cancelMandateReason.trim() || undefined,
                }),
              cancelErrors,
            )
          }
          submitLabel={t('endorsementCancelButton')}
          busyLabel={t('endorsementRequesting')}
          busy={busy}
          style={{ marginTop: '1.5rem', maxWidth: '32rem' }}
          submitTestId="endorsement-cancel"
        >
          <div style={{ marginTop: '1.5rem' }}>
            <strong>{t('endorsementRequestCancellation')}</strong>
            <div style={quoteFieldStyle}>
              <label htmlFor="cancel-reason">{t('endorsementCancellationReasonLabel')}</label>
              <input
                {...cancelErrors.fieldProps('reason', 'cancel-reason-error')}
                id="cancel-reason"
                name="reason"
                required
                /* ⚠️ The same three-character floor the button used. */
                minLength={3}
                maxLength={2000}
                value={cancelReason}
                onChange={(ev) => setCancelReason(ev.target.value)}
              />
              {cancelErrors.fieldError('reason') ? (
                <FieldError id="cancel-reason-error">{cancelErrors.fieldError('reason')}</FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="cancel-basis">{t('endorsementCancellationBasisLabel')}</label>
              <Select
                {...cancelErrors.fieldProps('basis', 'cancel-basis-error')}
                id="cancel-basis"
                value={cancelBasis}
                onChange={(ev) =>
                  setCancelBasis(ev.target.value as CancellationBasis)
                }
              >
                {CANCELLATION_BASIS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.labelKey)}
                  </option>
                ))}
              </Select>
              {cancelErrors.fieldError('basis') ? (
                <FieldError id="cancel-basis-error">{cancelErrors.fieldError('basis')}</FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="cancel-date">{t('endorsementCoverCeases')}</label>
              {/*
                HER SENTENCE, and the measurement is what made it safe to print. «تتوقّف التغطية»
                is one day ambiguous and one day decides whether a claim is paid, so the behaviour
                was measured end to end before a word was written: `cancelDate` is submitted as the
                endorsement's `effectiveFrom`, `versionScheduleForEndorsement` closes the schedule
                at `effectiveTo := effectiveFrom` with NO successor for a cancellation,
                `claim.config.ts` reads `effectiveFrom <= lossDate < effectiveTo`, and
                `cancellationReturnPremium` counts `unexpiredDays` FROM that date so the client is
                refunded for it. Both halves agree: day D is the FIRST day not covered.

                The hint and the assertion were written together — `claim.config.spec.ts` pins a
                loss ON the cancellation date as NOT covered. A hint that contradicts the behaviour
                is worse than no hint, because it is believed; this one cannot drift silently.
              */}
              <DateInput
                {...cancelErrors.fieldProps('effectiveFrom', 'cancel-date-error')}
                id="cancel-date"
                name="effectiveFrom"
                required
                aria-describedby="cancel-date-hint"
                value={cancelDate}
                onChange={(ev) => setCancelDate(ev.target.value)}
              />
              {cancelErrors.fieldError('effectiveFrom') ? (
                <FieldError id="cancel-date-error">{cancelErrors.fieldError('effectiveFrom')}</FieldError>
              ) : null}
              <Hint id="cancel-date-hint">{t('endorsementCoverCeasesHint')}</Hint>
            </div>
            <MandateReasonField
              operation="REQUEST_ENDORSEMENT"
              subjectId={policy.id}
              value={cancelMandateReason}
              onChange={setCancelMandateReason}
            />
          </div>
        </ActForm>
      ) : null}
      {screening.panel}
    </section>
  );
}
