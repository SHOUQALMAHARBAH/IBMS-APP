'use client';

import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { sectionIntroStyle } from './policy-section.styles';
import { Button, EmptyState, SkeletonList } from '../ui';
import { CancellationRequestPanel } from './CancellationRequestPanel';
import {
  contractActionsStyle,
  contractCardActionsStyle,
  contractQuietStyle,
} from './contract.styles';
import { EndorsementRequestPanel } from './EndorsementRequestPanel';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { endorsementChangeTypeWord } from '../../lib/i18n/stored-value-words';
import {
  advanceEndorsement,
  applyEndorsement,
  approveEndorsementRefund,
  calculateEndorsementAdjustment,
  listEndorsementsForPolicy,
  notifyEndorsementClient,
  CANCELLATION_BASIS_OPTIONS,
  type Endorsement,
} from '../../lib/endorsement/endorsement-api';
import {
  listPoliciesForOpportunity,
  type Policy,
} from '../../lib/policy/policy-api';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import { RenewalStudyStamp } from '../compliance/RenewalStudyStamp';
import { quoteChainCardStyle } from '../quotation/quotation.styles';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  DiscardControl,
  DiscardedNotice,
} from '../ui/DiscardControl';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { sharePercentText } from '../../lib/policy/policy-issuance-form';
import { actionErrorText } from '../../lib/i18n/action-error';
import { OfficeChangeAnswer } from '../gate/OfficeChangeAnswer';
import {
  officeSendChange,
  officeStatedOnPolicy,
  type OfficeGateChange,
} from '../../lib/gate/gate-policy-office-api';
import { NewApplicationButton } from '../application-form/NewApplication';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';

interface Props {
  opportunityId: string;
  /** Placement — raise / advance / calculate / apply / notify. */
  canManage: boolean;
  /** Manager — approve a return-premium refund above the value threshold. */
  canApproveRefund: boolean;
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

/** The word for a stored cancellation basis; a value the list does not know reads as itself. */
function basisWord(basis: string, t: (key: TranslationKey) => string): string {
  const known = CANCELLATION_BASIS_OPTIONS.find((o) => o.value === basis);
  return known ? t(known.labelKey) : basis;
}

/** The one action each endorsement status offers, given the caller's role. */
function nextAction(
  e: Endorsement,
  canManage: boolean,
  canApproveRefund: boolean,
  t: (key: TranslationKey) => string,
  /** Part 4 — sent only on the refund approval, and only when the screen asked for it. */
  combinedDutyReason?: string,
  /** Module 19 part 2 — the company issued this policy through the portal, and answers there. */
  throughPortal = false,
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
      if (throughPortal) {
        return canManage && e.status === 'REQUESTED'
          ? { label: t('m19OiSendChange'), run: () => officeSendChange(e.id) }
          : null;
      }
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
    // Paying the refund is finance's, on `/refunds` (module 8 item 11).
    case 'APPLIED':
      return canManage
        ? { label: t('endorsementNotifyButton'), run: () => notifyEndorsementClient(e.id) }
        : null;
    default:
      return null;
  }
}

export function EndorsementSection({
  opportunityId,
  canManage,
  canApproveRefund,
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

  const [asking, setAsking] = useState<'endorsement' | 'cancellation' | null>(
    null,
  );

  // Part 4 — the combined-duty reason, per refund. Keyed by refund id so two rows cannot share one box.
  const [combinedDutyReasons, setCombinedDutyReasons] = useState<
    Record<string, string>
  >({});

  /* What the company answered. Its own read: without it the endorsements are shown as they were. */
  const [changes, setChanges] = useState<OfficeGateChange[]>([]);
  const [changesError, setChangesError] = useState(false);

  const load = useCallback(async () => {
    try {
      const policies = await listPoliciesForOpportunity(opportunityId);
      const p = policies[0] ?? null;
      setPolicy(p);
      setRows(p ? await listEndorsementsForPolicy(p.id) : []);
      setLoadError(null);
      if (p?.gatePolicyId) {
        try {
          setChanges((await officeStatedOnPolicy(p.id))?.changes ?? []);
          setChangesError(false);
        } catch {
          setChangesError(true);
        }
      }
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

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setFormError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setFormError(actionErrorText(err, t, 'endorsementActionError'));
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
  const fromPortal = Boolean(policy.gatePolicyId);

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
      {/* Opened from the bell for a paper left behind in the endorsement's panel: the same panel. */}
      {canRaise ? (
        <OpenForUnsavedPaper onArrive={() => setAsking('endorsement')} />
      ) : null}
      {canRaise ? (
        <div style={contractActionsStyle}>
          <Button
            variant="primary"
            onClick={() => setAsking('endorsement')}
            data-testid="endorsement-open"
          >
            {t('endorsementCreateButton')}
          </Button>
          <Button
            onClick={() => setAsking('cancellation')}
            data-testid="cancellation-open"
          >
            {t('endorsementCancelButton')}
          </Button>
        </div>
      ) : null}

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}
      {changesError ? (
        <p role="alert" style={errorStyle}>
          {t('m19OiLoadError')}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" style={errorStyle}>
          {formError}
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
            t,
            needsDeclaration ? declaration : undefined,
            fromPortal,
          );
          const change = changes.find((c) => c.officeEndorsementId === e.id);
          const declarationTooShort =
            needsDeclaration && declaration.trim().length < 10;
          return (
            <div key={e.id} style={{ ...quoteChainCardStyle, marginTop: '1rem' }}>
              <RenewalStudyStamp stamped={e.issuedUnderRenewalStudy} />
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
              {e.effectiveFrom || e.newBeneficiaries?.length ? (
                <p style={contractQuietStyle}>
                  {[
                    e.effectiveFrom
                      ? t('m7EndFrom', {
                          التاريخ: formatDate(e.effectiveFrom, language),
                        })
                      : null,
                    e.newBeneficiaries?.length
                      ? t('m7EndNewBeneficiary', {
                          الأسماء: e.newBeneficiaries
                            .map((person) =>
                              person.sharePercent
                                ? `${person.fullName} (${ltrIsolate(sharePercentText(person.sharePercent))})`
                                : person.fullName,
                            )
                            .join('، '),
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : null}
              {e.cancellation ? (
                <p style={{ margin: '0.4rem 0', fontSize: '0.9rem' }}>
                  {t('endorsementCancellationLabel')} ({basisWord(e.cancellation.basis, t)}) ·{' '}
                  {t('m7EndReturnPremium')}{' '}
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
                    ? t('endorsementRefundApprovedBy', {
                        user:
                          e.refund.approvedByName ?? t('commonNameNotResolved'),
                      })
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
              {change ? (
                <OfficeChangeAnswer change={change} />
              ) : fromPortal && e.status === 'SUBMITTED_TO_INSURER' ? (
                <p style={contractQuietStyle}>{t('m19OiChangeWaits')}</p>
              ) : null}
              {e.discard ? null : (
                <NewApplicationButton
                  start={{
                    customer: policy.customer ?? undefined,
                    kind: e.cancellation ? 'CANCELLATION' : 'CHANGE',
                    endorsementId: e.id,
                  }}
                  labelKey={
                    e.cancellation ? 'c1aNewCancellation' : 'c1aNewChange'
                  }
                  size="sm"
                  testId={`endorsement-application-${e.id}`}
                />
              )}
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
              <div style={contractCardActionsStyle}>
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
            </div>
          );
        })
      )}

      {asking === 'endorsement' ? (
        <EndorsementRequestPanel
          policy={policy}
          onClose={() => setAsking(null)}
          onDone={async () => {
            setAsking(null);
            await load();
          }}
        />
      ) : null}
      {asking === 'cancellation' ? (
        <CancellationRequestPanel
          policy={policy}
          onClose={() => setAsking(null)}
          onDone={async () => {
            setAsking(null);
            await load();
          }}
        />
      ) : null}
      {screening.panel}
    </section>
  );
}
