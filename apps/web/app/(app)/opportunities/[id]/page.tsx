'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getOpportunity,
  type OpportunityStatus,
  type OpportunityWithDetailContext,
} from '../../../../lib/opportunity/opportunity-api';
import { listRfqs, type Rfq, type RfqInsurerStatus } from '../../../../lib/rfq/rfq-api';
import { ApiError } from '../../../../lib/auth/api-client';
import { buttonStyle } from '../../../../components/auth/auth-form.styles';
import {
  EmptyState,
  ErrorState,
  SkeletonList,
} from '../../../../components/ui';
import { cardMetaStyle, pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  rfqActionsStyle,
  rfqBadgeStyle,
  rfqCardStyle,
} from '../../../../components/rfq/rfq.styles';
import { RecommendationSection } from '../../../../components/recommendation/RecommendationSection';
import { ClientDecisionSection } from '../../../../components/client-decision/ClientDecisionSection';
import { PolicySection } from '../../../../components/policy/PolicySection';
import { EndorsementSection } from '../../../../components/policy/EndorsementSection';
import { ClaimSection } from '../../../../components/policy/ClaimSection';
import { FinanceSection } from '../../../../components/policy/FinanceSection';
import { CommissionSection } from '../../../../components/policy/CommissionSection';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  getOpportunityFile,
  type FileTabKind,
  type JourneyStage,
  type RecordFile,
} from '../../../../lib/record-file/record-file-api';
import {
  CountedTabs,
  JourneyBar,
  NextStepButton,
  ResponsibleEmployee,
} from '../../../../components/record/RecordFileFrame';
import { oppStatusLineStyle } from '../../../../components/record/record-file.styles';
import { formatDate } from '../../../../lib/i18n/format';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { hasPermission } from '../../../../lib/auth/permissions';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { lineDisplayName } from '../../../../lib/i18n/names';
import { actionErrorText } from '../../../../lib/i18n/action-error';


const OPPORTUNITY_STATUS_LABEL_KEY: Record<OpportunityStatus, TranslationKey> = {
  NEEDS_CONFIRMED: 'oppStatusNeedsConfirmed',
  RFQ_ISSUED: 'oppStatusRfqIssued',
  QUOTES_RECEIVED: 'oppStatusQuotesReceived',
  COMPARISON_BUILT: 'oppStatusComparisonBuilt',
  RECOMMENDATION_DRAFTED: 'oppStatusRecommendationDrafted',
  SENT_TO_CLIENT: 'oppStatusSentToClient',
  CLIENT_DECISION: 'oppStatusClientDecision',
  PLACEMENT: 'oppStatusPlacement',
  RENEGOTIATE: 'oppStatusRenegotiate',
  CLOSED_LOST: 'oppStatusClosedLost',
};

const RFQ_INSURER_STATUS_LABEL_KEY: Record<RfqInsurerStatus, TranslationKey> = {
  // OWNER DECISION 167/11 — «جاهز للإرسال». The union is CLOSED and this is a `Record<...>`, so
  // the COMPILER demanded this member rather than a blank cell appearing on the screen
  // (decision 148). Three maps asked, in three files, which is why the union being closed matters.
  READY_TO_SEND: 'rfqInsurerStatusReadyToSend',
  SENT: 'rfqInsurerStatusSent',
  VIEWED: 'rfqInsurerStatusViewed',
  QUOTED: 'rfqInsurerStatusQuoted',
  DECLINED: 'rfqInsurerStatusDeclined',
  NO_RESPONSE: 'rfqInsurerStatusNoResponse',
};

function statusBreakdown(rfq: Rfq, t: (key: TranslationKey) => string): string {
  if (rfq.insurerSubmissions.length === 0) return t('oppRfqNoInsurersYet');
  const counts = new Map<RfqInsurerStatus, number>();
  for (const s of rfq.insurerSubmissions) {
    counts.set(s.status, (counts.get(s.status) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([k, v]) => `${v} ${t(RFQ_INSURER_STATUS_LABEL_KEY[k])}`)
    .join(' · ');
}

export default function OpportunityDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t, tPlural } = useLanguage();

  /*
   * THE FILE — owner decisions 182 and 183. Its own state and its own effect, so a failure
   * here cannot replace the opportunity's own detail with an error: the frame is an ADDITION
   * to a screen that worked without it.
   */
  const [file, setFile] = useState<RecordFile | null>(null);
  const [activeTab, setActiveTab] = useState<FileTabKind | null>(null);
  const [opportunity, setOpportunity] = useState<OpportunityWithDetailContext | null>(
    null,
  );
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const opp = await getOpportunity(params.id);
      setOpportunity(opp);
      setLoadError(null);
      try {
        setRfqs(await listRfqs({ opportunityId: opp.id }));
      } catch {
        // rfq.read may be missing even when opportunity.read is held — show
        // the header without the RFQ list rather than erroring the page.
        setRfqs([]);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError && (err.status === 403 || err.status === 404)
          ? t('oppDetailNotFound')
          : actionErrorText(err, t, 'oppDetailLoadError'),
      );
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await getOpportunityFile(params.id);
        if (cancelled) return;
        setFile(next);
        // The first tab THIS reader holds — the api's order, filtered by their codes.
        setActiveTab((current) => current ?? next.tabs[0]?.kind ?? null);
      } catch {
        // ⛔ Swallowed: see the state's own note. The frame does not render; the detail does.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, params.id]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  // §10.4 — one permission per control, named after what the endpoint behind
  // that control actually enforces. The role flags this replaces were coarse
  // in both directions: `isClaims` gated six different claim permissions and
  // `isFinance` four finance ones, so granting any single one of them to
  // another role updated the API and left this screen unchanged.
  const canCaptureQuotation = hasPermission(user, 'quotation.capture');
  // The two controls in RecommendationSection are guarded by two DIFFERENT endpoints, so they
  // read two permissions. They were one prop bound to `quotation.negotiate`, which is PLACEMENT's
  // alone: the placement officer saw both controls and both calls 403'd, the manager saw
  // neither, and an over-threshold recommendation could be neither approved nor sent by
  // anybody. `hasPermission` takes a plain `string`, so a typo here grants nothing SILENTLY
  // and `tsc` cannot see it — both codes are asserted against the seeded catalogue by
  // `packages/db/prisma/recommendation-approval-permissions.spec.ts`.
  const canSetThreshold = hasPermission(user, 'opportunity.set-target-threshold');
  const canApproveRecommendation = hasPermission(user, 'recommendation.approve');
  /* ROW 12 — added 2026-11-06 (module 0-c batch 6b). `RecommendationSection`'s draft form and send
   * button were both gated on `isPlacement={canCaptureQuotation}`, a code neither route enforces.
   * Named after what each endpoint actually requires, which is this screen's own stated rule. */
  const canDraftRecommendation = hasPermission(user, 'recommendation.draft');
  const canSendRecommendation = hasPermission(user, 'recommendation.send');
  const canDiscloseCoi = hasPermission(user, 'conflict-of-interest.disclose');
  const canCaptureDecision = hasPermission(user, 'client-decision.capture');
  const canPlacePolicy = hasPermission(user, 'policy.create');
  const canCheckPolicy = hasPermission(user, 'policy.check');
  const canDeliverPolicy = hasPermission(user, 'policy.deliver');
  const canManageEndorsement = hasPermission(user, 'endorsement.create');
  const canApproveRefund = hasPermission(user, 'refund.approve');
  // Finance pays the approved refund. Separate from the approval on purpose and by grant: `refund.approve`
  // goes to Manager or Finance, `refund.disburse` to Finance alone — so approving and paying are not one
  // capability, which is the whole point of a maker/checker pair having a payment step after it.
  const canDisburseRefund = hasPermission(user, 'refund.disburse');
  const canInvoice = hasPermission(user, 'invoice.create');
  const canCollect = hasPermission(user, 'receipt.record');
  /*
   * 🔴 DECISION 167/13 — `remittance.record` IS ITS OWN CODE, and this screen used to gate the
   * remit button on `canCollect` above.
   *
   * `POST /invoices/:id/remittance` requires `remittance.record`; the receipt and the reconcile
   * step require `receipt.record`. Measured 2026-11-28: the demo seed's FINANCE role holds both, so
   * it never bit there — and a real new office holds NEITHER until it grants them (decision 131),
   * so a custom role with one and not the other reaches it the day an office defines one, and sees
   * a button that can only 403.
   */
  const canRemit = hasPermission(user, 'remittance.record');
  const canCalculateCommission = hasPermission(user, 'commission.calculate');
  const canApproveOverride = hasPermission(user, 'commission-override.approve');
  const canNotifyClaim = hasPermission(user, 'claim.notify');
  const canRegisterClaim = hasPermission(user, 'claim.register');
  const canDocumentClaim = hasPermission(user, 'claim.document');
  const canAssessClaim = hasPermission(user, 'claim.assess');
  const canFollowUpClaim = hasPermission(user, 'claim.followup.manage');
  const canSettleClaim = hasPermission(user, 'claim.settle.approve');
  const canSecondApproveSettlement = hasPermission(
    user,
    'claim.settle.second-approve',
  );
  const canCloseClaim = hasPermission(user, 'claim.close');
  // Four separate codes, one per entity — a discard is its own action in the four-action scheme, and the
  // roles that can raise each record are the ones that can withdraw it. Never derived from the create
  // ability: an office that wants somebody to record placements without being able to unpick them is a state
  // the Role screen can express, so this screen has to express it too.
  const canDiscardRecommendation = hasPermission(user, 'recommendation.discard');
  const canDiscardPolicy = hasPermission(user, 'policy.discard');
  const canDiscardEndorsement = hasPermission(user, 'endorsement.discard');
  const canDiscardClaim = hasPermission(user, 'claim.discard');

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() =>
          router.push(
            opportunity
              ? `/opportunities?customerId=${opportunity.customerId}`
              : '/opportunities',
          )
        }
        style={{ cursor: 'pointer' }}
      >
        {t('oppDetailBackButton')}
      </button>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {opportunity ? (
        <>
          {/* 🔴 OWNER DECISION 163 RULING 1 — the customer's name, not eight characters of a
              uuid. ⛔ The name travels with the record (`context.customerLegalName`), so this
              screen writes its own title without a second read it could be refused. */}
          <h1>
            {t('oppDetailHeading', {
              customer: opportunity.context.customerLegalName,
            })}
          </h1>
          <p style={{ margin: '0 0 1rem' }}>
            <WorkflowHistoryLink entityType='Opportunity' entityId={opportunity.id} />
          </p>
          {/*
            ⚠️ `opacity: 0.8` IS GONE FROM THIS LINE. It is the status — the second of the «two most
            important facts» owner decision 182 ruling 4 asks a head to carry — and muting it is
            the opacity-as-information defect `check:opacity-muting` ratchets. `--ink-secondary`
            is the token for a secondary line and it passes contrast; 0.8 of `--ink-primary` is a
            colour this product never declared.
          */}
          <p style={oppStatusLineStyle}>
            {t('oppDetailStatusLine', { status: t(OPPORTUNITY_STATUS_LABEL_KEY[opportunity.status]) })}
          </p>

          {/*
            THE RECORD FILE'S FRAME — owner decisions 182 and 183.

            ⚠️ AND THE CUSTOMER IS A LINK BACK, which is 182 ruling 4's own «(link back at the
            top)». ⛔ Plain text when the reader cannot open it (ruling 6): the journey's own
            `customer` step carries a null href in that case and `Stepper` renders it as a
            `<span>`, so there is no second place this decision is made.
          */}
          {file ? (
            <>
              <ResponsibleEmployee name={file.ownerName} />
              <JourneyBar journey={file.journey} />
              <NextStepButton
                stage={file.nextStep}
                onStart={(stage: JourneyStage) => {
                  const start: Record<JourneyStage, string> = {
                    customer: `/customers/${opportunity.customerId}`,
                    needs_assessment: '/needs-assessments',
                    opportunity: `/opportunities/${opportunity.id}`,
                    rfq: `/rfqs/new?opportunityId=${opportunity.id}`,
                    /*
                     * 🔴 CORRECTED — THESE TWO POINTED AT SCREENS THAT DO NOT EXIST. There is no
                     * `/quotations` and no `/comparisons` under `apps/web/app/(app)/`: a quotation
                     * is read inside `/opportunities/[id]`'s own `QuotationsSection` and a
                     * comparison inside its `ComparisonSection`. ⚠️ Pressing «الخطوة التالية» for
                     * either stage gave the reader Next's 404, which reads as a MISSING RECORD
                     * rather than a missing screen — so it was never reported as a bug in the
                     * button. `scripts/measurements/api-hrefs-resolve.py` covers this file now.
                     */
                    quotations: `/opportunities/${opportunity.id}`,
                    comparison: `/opportunities/${opportunity.id}`,
                  };
                  router.push(start[stage]);
                }}
              />
              <CountedTabs tabs={file.tabs} active={activeTab} onSelect={setActiveTab} />
            </>
          ) : null}
          {opportunity.context.insuranceProgramId ? (
            <div style={cardMetaStyle}>
              {t('oppDetailFromProgramPrefix')}{' '}
              <button
                type="button"
                style={{
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  color: 'inherit',
                }}
                onClick={() =>
                  router.push(
                    `/insurance-programs/${opportunity.context.insuranceProgramId}`,
                  )
                }
              >
                {/* Decision 163 ruling 1 — the programme's own name. `insuranceProgramName` is
                    non-null exactly when `insuranceProgramId` is, so inside this branch there
                    is nothing to fall back to. */}
                {opportunity.context.insuranceProgramName}
              </button>
            </div>
          ) : null}

          <div style={rfqActionsStyle}>
            {canCaptureQuotation ? (
              <button
                type="button"
                style={buttonStyle}
                onClick={() =>
                  router.push(`/rfqs/new?opportunityId=${opportunity.id}`)
                }
              >
                {t('oppCreateRfqButton')}
              </button>
            ) : null}
          </div>

          <h2 style={{ marginTop: '2rem' }}>{t('oppRfqsHeading')}</h2>
          {rfqs === null ? (
            <SkeletonList rows={4} label={t('commonLoading')} />
          ) : rfqs.length === 0 ? (
            <EmptyState title={t('oppRfqsNone')} />
          ) : (
            <div style={{ marginTop: '1rem' }}>
              {rfqs.map((rfq) => (
                <button
                  key={rfq.id}
                  type="button"
                  style={rfqCardStyle}
                  onClick={() => router.push(`/rfqs/${rfq.id}`)}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 'var(--space-4)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>
                      <bdi>{lineDisplayName(rfq, language)}</bdi>
                    </strong>
                    <span style={rfqBadgeStyle}>
                      {/* Decision 163 ruling 3 — see `/rfqs`: one entry, six forms. */}
                      {tPlural('rfqInsurerCount', rfq.insurerSubmissions.length)}
                    </span>
                  </div>
                  <div style={cardMetaStyle}>
                    {t('oppRfqIssuedMeta', {
                      date: formatDate(rfq.issuedAt, language),
                      breakdown: statusBreakdown(rfq, t),
                    })}
                  </div>
                </button>
              ))}
            </div>
          )}

          <RecommendationSection
            opportunity={opportunity}
            canDraft={canDraftRecommendation}
            canSend={canSendRecommendation}
            canSetThreshold={canSetThreshold}
            canApprove={canApproveRecommendation}
            canDiscloseCoi={canDiscloseCoi}
            canDiscard={canDiscardRecommendation}
            onOpportunityChanged={() => void load()}
          />

          <ClientDecisionSection
            opportunity={opportunity}
            canCapture={canCaptureDecision}
            onOpportunityChanged={() => void load()}
          />

          <PolicySection
            opportunity={opportunity}
            isPlacement={canPlacePolicy}
            canCheck={canCheckPolicy}
            canDeliver={canDeliverPolicy}
            canDiscard={canDiscardPolicy}
            onOpportunityChanged={() => void load()}
          />

          <EndorsementSection
            opportunityId={opportunity.id}
            canManage={canManageEndorsement}
            canApproveRefund={canApproveRefund}
            canDisburseRefund={canDisburseRefund}
            canDiscard={canDiscardEndorsement}
            // Part 4 — from `/auth/me`, so the section can decide whether to ask the approver for a reason.
            dutySegregationMode={user.dutySegregationMode ?? 'SEGREGATED'}
            currentUserId={user.id}
          />

          <FinanceSection
            opportunityId={opportunity.id}
            canInvoice={canInvoice}
            canCollect={canCollect}
            canRemit={canRemit}
          />

          <CommissionSection
            opportunityId={opportunity.id}
            canCalculate={canCalculateCommission}
            canApproveOverride={canApproveOverride}
          />

          <ConsentCaptureWidget
            customerId={opportunity.customerId}
            purpose="CLAIMS"
            label={t('oppClaimsConsentLabel')}
            defaultConsentTextVersion="claims-notice-v1"
          />

          <ClaimSection
            opportunityId={opportunity.id}
            canNotify={canNotifyClaim}
            canDiscard={canDiscardClaim}
            canRegister={canRegisterClaim}
            canDocument={canDocumentClaim}
            canAssess={canAssessClaim}
            canFollowUp={canFollowUpClaim}
            canSettle={canSettleClaim}
            canSecondApproveSettlement={canSecondApproveSettlement}
            canClose={canCloseClaim}
          />
        </>
      ) : null}
    </main>
  );
}
