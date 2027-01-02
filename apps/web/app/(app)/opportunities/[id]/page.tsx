'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getOpportunity,
  type OpportunityStatus,
  type OpportunityWithDetailContext,
} from '../../../../lib/opportunity/opportunity-api';
import {
  listRfqs,
  type Rfq,
  type RfqInsurerStatus,
} from '../../../../lib/rfq/rfq-api';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  Button,
  EmptyState,
  ErrorState,
  SkeletonList,
  type BadgeTone,
} from '../../../../components/ui';
import {
  cardMetaStyle,
  pageStackStyle,
} from '../../../../components/lead/lead.styles';
import {
  rfqBadgeStyle,
  rfqCardStyle,
} from '../../../../components/rfq/rfq.styles';
import { RecommendationSection } from '../../../../components/recommendation/RecommendationSection';
import { ClientDecisionSection } from '../../../../components/client-decision/ClientDecisionSection';
import { QuotationValiditySection } from '../../../../components/module6/QuotationValiditySection';
import { PlacementFollowUpSection } from '../../../../components/module6/PlacementFollowUpSection';
import { PolicySection } from '../../../../components/policy/PolicySection';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { EndorsementSection } from '../../../../components/policy/EndorsementSection';
import { ClaimSection } from '../../../../components/policy/ClaimSection';
import { FinanceSection } from '../../../../components/policy/FinanceSection';
import { CommissionSection } from '../../../../components/policy/CommissionSection';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  getOpportunityFile,
  type FileTabKind,
  type JourneyStep,
  type JourneyStage,
  type RecordFile,
} from '../../../../lib/record-file/record-file-api';
import {
  CountedTabs,
  NextStepButton,
  useJourneySteps,
} from '../../../../components/record/RecordFileFrame';
import { RecordPage } from '../../../../components/templates';
import { initialsFrom } from '../../../../lib/i18n/initials';
import { formatDate } from '../../../../lib/i18n/format';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { hasPermission } from '../../../../lib/auth/permissions';
import { NewApplicationButton } from '../../../../components/application-form/NewApplication';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { lineDisplayName } from '../../../../lib/i18n/names';
import { actionErrorText } from '../../../../lib/i18n/action-error';

const OPPORTUNITY_STATUS_LABEL_KEY: Record<OpportunityStatus, TranslationKey> =
  {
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

/**
 * THE STATUS AS A BADGE TONE — owner decision 182 ruling 4's second «most important fact».
 *
 * ⛔ `CLOSED_LOST` IS THE ONLY `danger` AND `RENEGOTIATE` THE ONLY `warning`: the eight others are
 * positions in a placement that is still running, and a warning on one would tell a broker
 * something is wrong with a deal that is simply mid-chain. `PLACEMENT` is the `success`, being the
 * state the whole chain exists to reach.
 *
 * A TOTAL `Record` over the closed union, so an eleventh status is a compile error rather than a
 * head carrying no state — the mechanism `OPPORTUNITY_STATUS_LABEL_KEY`'s own header relies on.
 */
const STATUS_TONE: Record<OpportunityStatus, BadgeTone> = {
  NEEDS_CONFIRMED: 'neutral',
  RFQ_ISSUED: 'info',
  QUOTES_RECEIVED: 'info',
  COMPARISON_BUILT: 'info',
  RECOMMENDATION_DRAFTED: 'info',
  SENT_TO_CLIENT: 'info',
  CLIENT_DECISION: 'info',
  PLACEMENT: 'success',
  RENEGOTIATE: 'warning',
  CLOSED_LOST: 'danger',
};

/**
 * ⚠️ A STABLE EMPTY ARRAY, because `useJourneySteps` is a hook and cannot be called conditionally
 * while the file is still loading.
 */
const NO_JOURNEY: readonly JourneyStep[] = [];

/**
 * THE EIGHT PANES — owner decision 197 ruling 1, message 71 item 4.
 *
 * Her note on this row: *«بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت»* — and measured, eight
 * `<h2>` sections stacked in one column, every one of which a reader scrolled past to reach the
 * next.
 *
 * ## 🔴 WHAT HAD BLOCKED THIS, AND WHAT UNBLOCKED IT
 *
 * The measurement recorded here in message 70 was real: FOUR of the eight sections decided
 * whether to render from a POLICY they read THEMSELVES — `FinanceSection` and `CommissionSection`
 * on `issuedPremium != null`, `EndorsementSection` on `status`, `ClaimSection` on
 * `issuanceComplete` — and this page holds no policy, so it could not know which panes would have
 * content. On an early-stage opportunity a reader would have met four tabs opening onto nothing,
 * which is decision 170's defect in another costume.
 *
 * ⟶ So that is what was fixed FIRST: each of the four now renders its own empty state instead of
 * `null`, saying what is absent and what makes it appear. A tab is then honest whatever stage the
 * opportunity is at, and the page still does not need to know. ⛔ The alternative — the page
 * reading the policy itself to decide which tabs to draw — would be a fifth reader of a record
 * four components already own, free to disagree with all of them.
 *
 * ## ⛔ AND NO ARABIC WAS WRITTEN FOR A SINGLE LABEL
 *
 * All eight are the headings those sections already shipped, byte for byte — which is also why
 * each section's own `<h2>` had to GO: a panel heading repeating its own tab label is decision
 * 153 ruling 1's two copies in one viewport.
 *
 * ⚠️ AND THEY ARE NOT GROUPED INTO FEWER, which message 70 refused for a reason that still
 * stands: a word over «the policy and its endorsements» is an assertion about what belongs with
 * what that nobody has made, and decision 125 forbids composing one.
 */
const PANE_KEYS = [
  'rfqs',
  'recommendation',
  'decision',
  'policy',
  'endorsements',
  'finance',
  'commission',
  'claims',
] as const;

type PaneKey = (typeof PANE_KEYS)[number];

/**
 * Each pane's heading — the key its own section already shipped, byte for byte.
 *
 * ⚠️ A TOTAL `Record` OVER THE CLOSED UNION, which is this screen's own convention twice over
 * (`OPPORTUNITY_STATUS_LABEL_KEY` and `STATUS_TONE` are both one, and the second's header records
 * the compiler demanding a member rather than a blank cell appearing on screen). ⟶ A ninth pane
 * is a COMPILE error here rather than a tab with no word on it.
 *
 * ⛔ And the labels are DERIVED from `PANE_KEYS` below rather than written out a second time: two
 * hand-kept lists in one file are two things to keep in step, and the order of the strip is then
 * the order of the panes by construction.
 */
const PANE_LABEL: Record<PaneKey, TranslationKey> = {
  rfqs: 'oppRfqsHeading',
  recommendation: 'recSectionHeading',
  decision: 'cdSectionHeading',
  policy: 'policySectionHeading',
  endorsements: 'endorsementSectionHeading',
  finance: 'financeSectionHeading',
  commission: 'commissionSectionHeading',
  claims: 'claimSectionHeading',
};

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
  /*
   * WHICH OF THE EIGHT PANES IS OPEN — owner decision 197 ruling 1, message 71 item 4.
   *
   * ⚠️ TWO PIECES OF TAB STATE, AND THEY ARE NOT THE SAME THING, which is the distinction
   * `/customers/[id]` already records: `pane` is which of THIS record's eight sections is on
   * screen, and `activeTab` belongs to the api's counted strip, every one of whose tabs now
   * addresses another route.
   */
  /*
   * Module 12 leftovers — `?pane=` OPENS a pane, as on `/customers/[id]`: the screening-warnings
   * tab links an amendment and a refund to the pane they are read in. It is read once and is
   * not a controlled address; an unknown value opens the first pane.
   */
  const searchParams = useSearchParams();
  const [pane, setPane] = useState<PaneKey>(() => {
    const asked = searchParams.get('pane');
    return asked !== null && (PANE_KEYS as readonly string[]).includes(asked)
      ? (asked as PaneKey)
      : 'rfqs';
  });
  const [opportunity, setOpportunity] =
    useState<OpportunityWithDetailContext | null>(null);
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
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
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

  /*
   * The journey's own steps, mapped by the piece that owns the stage words.
   *
   * ⚠️ ABOVE THE EARLY RETURN — a hook called after one is called in a different order on the
   * render that takes it, and `react-hooks/rules-of-hooks` names it by line.
   */
  const journeySteps = useJourneySteps(file?.journey ?? NO_JOURNEY);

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
  const canSetThreshold = hasPermission(
    user,
    'opportunity.set-target-threshold',
  );
  const canApproveRecommendation = hasPermission(
    user,
    'recommendation.approve',
  );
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
  // Four separate codes, one per entity — a discard is its own action in the four-action scheme, and the
  // roles that can raise each record are the ones that can withdraw it. Never derived from the create
  // ability: an office that wants somebody to record placements without being able to unpick them is a state
  // the Role screen can express, so this screen has to express it too.
  const canDiscardRecommendation = hasPermission(
    user,
    'recommendation.discard',
  );
  const canDiscardPolicy = hasPermission(user, 'policy.discard');
  const canDiscardEndorsement = hasPermission(user, 'endorsement.discard');

  /*
   * THE EIGHT TAB LABELS — every one a heading its own section already shipped, byte for byte.
   *
   * ⛔ `count: null` ON ALL EIGHT, and that is a measurement rather than laziness. The api's
   * counts belong to `file.tabs`, which addresses OTHER routes; a figure taken from one and shown
   * against the other would be a count of a different list. ⚠️ And the one tab that could carry a
   * real count — `rfqs`, where this page holds the rows — is left `null` with its siblings,
   * because `/customers/[id]` records the same call for the same reason and one counted tab among
   * seven blank ones reads as the other seven having none.
   */
  const paneTabs = PANE_KEYS.map((key) => ({
    key,
    label: t(PANE_LABEL[key]),
    count: null,
  }));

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

      {loadError ? <ErrorState title={loadError} /> : null}

      {opportunity ? (
        <>
          {/*
           * `RecordPage` — owner decision 195 ruling 1. The pieces this screen mounted one by one
           * map onto the template's slots: the owner line is a head FACT, the journey is
           * `journey`, the ONE next step is `primaryAction`, and the acts are `moreActions`.
           *
           * ## ✅ AND THE EIGHT PANES ARE BUILT (owner decision 197 ruling 1, message 71 item 4)
           *
           * Her note on this row is «بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت». Message 70
           * measured why panes were blocked and the measurement was right: FOUR of the eight
           * sections decided whether to render from a POLICY they read THEMSELVES, so this page
           * could not know which panes would have content and an early-stage opportunity would
           * have shown four tabs opening onto nothing.
           *
           * ⟶ That is what was fixed first — see `PANE_KEYS` above. Each of the four now renders
           * its own empty state instead of `null`, which makes its tab honest at any stage and
           * keeps the policy's four readers at four rather than five.
           */}
          <RecordPage
            /* The CUSTOMER's initials, by the helper the navbar already uses. */
            monogram={initialsFrom(opportunity.context.customerLegalName)}
            /* 🔴 OWNER DECISION 163 RULING 1 — the customer's name, not eight characters of a
               uuid. ⛔ The name travels with the record (`context.customerLegalName`), so this
               screen writes its own title without a second read it could be refused. */
            name={t('oppDetailHeading', {
              customer: opportunity.context.customerLegalName,
            })}
            /*
              ⚠️ THE STATUS WAS A SENTENCE IN A MUTED PARAGRAPH, `oppDetailStatusLine`, and it is
              decision 182 ruling 4's second «most important fact» — so it is the head's BADGE.
              ⛔ The sentence no longer renders: two copies of one status in one viewport is
              decision 153 ruling 1, the same call `/customers/[id]` and `/company-record` made.

              ⛔ AND `CLOSED_LOST` IS THE ONLY `danger`, with `RENEGOTIATE` a `warning` and the
              eight working states `info` or `success`: a placement in progress is the ordinary
              path, and a warning on it would tell a broker something is wrong with a deal that is
              simply mid-chain. A TOTAL `Record` over the closed union, so a eleventh status is a
              compile error rather than a head with no state on it.
            */
            status={{
              label: t(OPPORTUNITY_STATUS_LABEL_KEY[opportunity.status]),
              tone: STATUS_TONE[opportunity.status],
            }}
            /*
              ⚠️ OMITTED WHEN THE OWNER IS GONE rather than filled with an em dash —
              `record-file.spec.ts` asserts that absence by name, and `data-responsible-employee`
              is read at four spec sites, so the hook travels with the fact.
            */
            facts={
              file?.ownerName
                ? [
                    {
                      label: t('commonResponsibleEmployee'),
                      value: (
                        <bdi data-responsible-employee={file.ownerName}>
                          {file.ownerName}
                        </bdi>
                      ),
                    },
                  ]
                : []
            }
            primaryAction={
              file ? (
                <NextStepButton
                  stage={file.nextStep}
                  onStart={(stage: JourneyStage) => {
                    const start: Record<JourneyStage, string> = {
                      /*
                       * 🛔 OWNER DECISION 204 RULING 4 — THE LEAD STAGE IS NEVER THE NEXT
                       * STEP ON THIS SCREEN, so this entry is unreachable by construction: a
                       * customer either came from a lead (`done`) or was added directly
                       * (`skipped`), and neither is `current`. It is here because the map is TOTAL
                       * over the union, which is what made adding a stage a compile error in four
                       * files rather than four silent gaps.
                       *
                       * ⚠️ `/leads` AND NOT A LEAD'S OWN PAGE: there is no id to point at
                       * when there is no lead, and this map answers «where does the act that
                       * creates this stage happen».
                       */
                      lead: '/leads',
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
                      recommendation: `/opportunities/${opportunity.id}?pane=recommendation`,
                      decision: `/opportunities/${opportunity.id}?pane=decision`,
                      /*
                       * 🔴 WALK FINDING M19's THREE — the chain's new tail.
                       *
                       * This map answers «where does the act that creates this stage happen».
                       * ⚠️ A RENEWAL CASE OPENS BY ITSELF (`/renewal-cases` says so in its own
                       * shipped sentence), so the honest destination is the screen where a reader
                       * can run the sweep — ⛔ not a create form that does not exist.
                       */
                      policy: `/policies?opportunityId=${opportunity.id}`,
                      claim: `/claims`,
                      renewal: '/renewal-cases',
                    };
                    router.push(start[stage]);
                  }}
                />
              ) : null
            }
            /*
              EVERYTHING ELSE THE READER MAY DO — decision 182 ruling 5 keeps ONE primary act, and
              on this screen that is «الخطوة التالية». ⟶ The state-history link (decision 41) and
              the create-RFQ act ride here instead of standing as a second primary button.

              ⛔ The RFQ control still renders only for a holder of `rfq.create`, exactly as it
              did: a reader without the code meets no control rather than one that refuses.
            */
            moreActions={
              <>
                <WorkflowHistoryLink
                  entityType="Opportunity"
                  entityId={opportunity.id}
                />
                {opportunity.status === 'CLOSED_LOST' ? null : (
                <NewApplicationButton
                  start={{
                    customer: {
                      id: opportunity.customerId,
                      legalName: opportunity.context.customerLegalName,
                    },
                    opportunityId: opportunity.id,
                  }}
                  testId="opportunity-application-new"
                />
                )}
                {canCaptureQuotation ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      router.push(`/rfqs/new?opportunityId=${opportunity.id}`)
                    }
                  >
                    {t('oppCreateRfqButton')}
                  </Button>
                ) : null}
              </>
            }
            journey={journeySteps}
            journeyLabels={{
              pathLabel: t('commonNextStep'),
              stageStates: {
                done: t('commonStageDone'),
                current: t('commonStageCurrent'),
                todo: t('commonStageTodo'),
              },
            }}
            tabs={paneTabs}
            activeTab={pane}
            onSelectTab={(key) => setPane(key as PaneKey)}
            tabStripLabel={opportunity.context.customerLegalName}
          >
            {/*
            THE API'S COUNTED LINKS — ✅ LIVE since owner decision 197 ruling 1. They were DEAD
            (measured 2026-12-12: nothing read `activeTab`).

            🔴 AND THE API WAS SENDING THREE HREFS THAT POINTED AT THIS PAGE WHILE THIS PAGE HELD
            NONE OF THEIR RECORDS. `quotations` and `comparison` said `/opportunities/:id` — and
            measured, `<QuotationsSection` and `<ComparisonSection` are rendered at exactly TWO
            sites and both are `/rfqs/[id]`. This screen's own source already carried that
            correction for its next-step map while the api config still described it the other
            way: one fact, two homes, disagreeing. Both now address this opportunity's RFQs.

            ⛔ AND `activity` IS GONE FROM THE API ENTIRELY — its count was a literal zero, an
            opportunity having no interaction log of its own, so it was a tab that could never
            show anything and led to the page the reader was on. ⟶ All four surviving tabs
            navigate, so this screen hands `onSelect` nothing to do.
          */}
            {file ? (
              <CountedTabs
                tabs={file.tabs}
                active={activeTab}
                currentPath={`/opportunities/${opportunity.id}`}
                label={opportunity.context.customerLegalName}
                onSelect={setActiveTab}
              />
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

            {/*
            ⛔ THE CREATE-RFQ CONTROL IS IN THE HEAD'S ACTIONS NOW, not here as well. Owner
            decision 195 ruling 2 puts an act at the top edge, and two buttons on one screen
            opening the same form is decision 153 ruling 1's two copies in one viewport. ⚠️ It was
            a raw `<button>` carrying `buttonStyle`; it is a `Button variant="secondary"`, because
            «الخطوة التالية» is this screen's ONE primary act (182/5).
          */}

            {/*
              ⛔ THE `<h2>` IS GONE WITH THE SEVEN OTHERS: the tab carries `oppRfqsHeading`, and a
              panel heading repeating its own tab label is decision 153 ruling 1's two copies in
              one viewport (owner decision 197 ruling 1).
            */}
            {pane === 'rfqs' ? (
              <div data-testid="opportunity-pane-rfqs">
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
                    className="ws-lift"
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
                        {tPlural(
                          'rfqInsurerCount',
                          rfq.insurerSubmissions.length,
                        )}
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
              </div>
            ) : null}

            {pane === 'recommendation' ? (
              <div data-testid="opportunity-pane-recommendation">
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
              </div>
            ) : null}

            {pane === 'decision' ? (
              <div data-testid="opportunity-pane-decision">
            {/*
              🔴 MODULE 6 (owner decision 218 ruling 5) — VALIDITY IS READ BESIDE THE DECISION,
              because that is the moment it matters: a quotation whose validity ended can still
              be accepted, and the reader is told and asked for the company's confirmation.
              ⛔ It is a sibling ABOVE the form, not a gate around it.
            */}
            <QuotationValiditySection
              opportunityId={opportunity.id}
              canConfirm={
                canCaptureDecision || hasPermission(user, 'quotation.capture')
              }
            />
            <ClientDecisionSection
              opportunity={opportunity}
              canCapture={canCaptureDecision}
              onOpportunityChanged={() => void load()}
            />
            {/* Part 3 — re-keyed on the status so it re-reads the moment the customer accepts. */}
            <PlacementFollowUpSection
              key={opportunity.status}
              opportunityId={opportunity.id}
            />
              </div>
            ) : null}

            {/* The bell opens this record for a paper left behind in one of its panes: that pane comes
                forward, whichever one was open. */}
            <OpenForUnsavedPaper
              onArrive={(address) => {
                const asked = address.get('pane');
                if (asked !== null && (PANE_KEYS as readonly string[]).includes(asked))
                  setPane(asked as PaneKey);
              }}
            />
            {pane === 'policy' ? (
              <div data-testid="opportunity-pane-policy">
            <PolicySection
              opportunity={opportunity}
              isPlacement={canPlacePolicy}
              canCheck={canCheckPolicy}
              canDeliver={canDeliverPolicy}
              canDiscard={canDiscardPolicy}
              onOpportunityChanged={() => void load()}
            />
              </div>
            ) : null}

            {pane === 'endorsements' ? (
              <div data-testid="opportunity-pane-endorsements">
            <EndorsementSection
              opportunityId={opportunity.id}
              canManage={canManageEndorsement}
              canApproveRefund={canApproveRefund}
              canDiscard={canDiscardEndorsement}
              // Part 4 — from `/auth/me`, so the section can decide whether to ask the approver for a reason.
              dutySegregationMode={user.dutySegregationMode ?? 'SEGREGATED'}
              currentUserId={user.id}
            />
              </div>
            ) : null}

            {pane === 'finance' ? (
              <div data-testid="opportunity-pane-finance">
            <FinanceSection
              opportunityId={opportunity.id}
              canInvoice={canInvoice}
              canCollect={canCollect}
              canRemit={canRemit}
            />
              </div>
            ) : null}

            {pane === 'commission' ? (
              <div data-testid="opportunity-pane-commission">
            <CommissionSection
              opportunityId={opportunity.id}
              canCalculate={canCalculateCommission}
              canApproveOverride={canApproveOverride}
            />
              </div>
            ) : null}

            {pane === 'claims' ? (
              <div data-testid="opportunity-pane-claims">
            {/*
              ⚠️ THE CLAIMS CONSENT GOES IN THE CLAIMS PANE, not above the strip. It is
              `purpose="CLAIMS"` — a consent captured in order to handle a claim — so it belongs
              beside the claims it governs. Leaving it outside would put a control about claims on
              screen while a reader is reading the commission.
            */}
            <ConsentCaptureWidget
              customerId={opportunity.customerId}
              formAddress={`/opportunities/${opportunity.id}?pane=claims`}
              purpose="CLAIMS"
              label={t('oppClaimsConsentLabel')}
            />

            <ClaimSection
              opportunityId={opportunity.id}
              canNotify={canNotifyClaim}
            />
              </div>
            ) : null}
          </RecordPage>
        </>
      ) : null}
    </main>
  );
}
