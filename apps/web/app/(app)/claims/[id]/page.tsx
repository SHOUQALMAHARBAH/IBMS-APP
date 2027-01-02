'use client';

import { ClaimMoney } from '../../../../components/claim/ClaimMoney';
import { LtrOr } from '../../../../components/ui/Ltr';
import {
  claimNumberOrReference,
  claimStateKey,
} from '../../../../lib/claim/claim-name';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { getClaimFile, type ClaimFile } from '../../../../lib/claim/claim-api';
import { ErrorState, SkeletonList } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { claimJourney } from '../../../../lib/claim/claim-journey';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  ClaimFollowRecord,
  type ClaimFollowTab,
} from '../../../../components/claim/ClaimFollowRecord';
import { nullableLegalDisplayName } from '../../../../lib/i18n/names';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate } from '../../../../lib/i18n/format';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/**
 * One claim, on a route the Claims desk can actually reach.
 *
 * The claim work surface — register, document, assess, follow up, settle,
 * close — existed only inside `ClaimSection` on `/opportunities/[id]`, behind
 * an `opportunity.read` a CLAIMS_OFFICER does not hold. This page renders the
 * SAME `ClaimCard` that screen does, so the two can never drift into two
 * different claim UIs.
 *
 * What it deliberately does NOT offer is `claim.notify`: raising a new claim
 * starts from the policy it is being raised against, and a notify form with no
 * policy in hand would have to make the user find one first. Notification
 * stays where the policy already is.
 *
 * ~~Notification stays where the policy already is.~~ **THAT SENTENCE POINTS AT A SCREEN THAT DOES NOT
 * HAVE THE CONTROL.** Measured 2026-09-29 by `scripts/measurements/permission-reachability.py`: the only
 * surface offering `claim.notify` is `/opportunities/[id]`, behind an `opportunity.read` a CLAIMS_OFFICER
 * does not hold — and neither `/policies` nor `/policies/[id]` offers it either. So **a Claims Officer
 * cannot raise a claim from anywhere they can navigate to**, and the reasoning above described an
 * intention rather than a state.
 *
 * Left as a stated defect rather than fixed here, because the fix is not a line: `ClaimSection` is keyed
 * on `opportunityId` and carries the whole claim lifecycle in nine capability props, so putting
 * notification on the policy screen means either re-keying that component or extracting a notify-only
 * control — and the form collects `estimatedLoss`, a monetary figure. Both are decisions. Raised for the
 * owner with the measurement attached; do not quietly duplicate the claims UI on a second screen, which
 * is the thing the paragraph above this one exists to prevent.
 */
export default function ClaimDetailPage() {
  const router = useRouter();
  // `useParams`, not the `params` prop: in Next 16 that prop is a Promise, and
  // every other dynamic route in this app already reads the hook.
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  /* MODULE 10 — the page reads the claim's FILE: the claim, its papers, its periods, its
     adjuster. One request, and every act on the record is followed by reading it again. */
  const [file, setFile] = useState<ClaimFile | null>(null);
  const [tab, setTab] = useState<ClaimFollowTab>('follow');
  const claim = file?.claim ?? null;
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFile(await getClaimFile(params.id));
      setLoadError(null);
    } catch (err) {
      setFile(null);
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('claimsDetailNotFound')
          : isPermissionRefused(err)
            ? permissionRefusal(t, 'm10RecordRefusalAct', 'claim.read')
            : actionErrorText(err, t, 'claimsDetailLoadError'),
      );
    }
  }, [params.id, t]);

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
   * 🔴 THE BACK BUTTON IS THE SHELL'S BREADCRUMB NOW — the `/rfqs/[id]` precedent.
   *
   * This drew its own raw `<button>`, and `AppNavbar` renders a `Breadcrumb` fed by
   * `RecordTrailProvider` on every screen, so the control was a second navigation affordance
   * beside one the product already draws. ⚠️ The crumb NAMES its destination rather than
   * saying «back»: `navClaims` is the nav's own word for it. ⛔ No new Arabic, and
   * `claimsDetailBackButton` stays in the dictionary unrendered.
   *
   * 🔴 THE TRAIL ENDS WITH THIS RECORD, AND THAT IS LOAD-BEARING. `Breadcrumb` renders a
   * crumb as a LINK only while `crumb.href && i < crumbs.length - 1` — the last crumb is
   * the page the reader is on, and a link to here is a link to nowhere (182 ruling 6). So a
   * ONE-crumb trail is rendered as plain text and the reader gets no link at all, which is
   * what my first version shipped and what this screen's own spec caught.
   */
  usePublishRecordTrail(
    claim
      ? [
          { label: t('navClaims'), href: '/claims' },
          {
            label:
              claimNumberOrReference(claim) ??
              formatDate(claim.lossDate, language),
          },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {claim === null && !loadError ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : null}

      {loadError ? <ErrorState title={loadError} /> : null}

      {claim ? (
        /*
         * `RecordPage` — owner decision 195 ruling 1. This was a raw back `<button>`, a bare
         * `<h1>` and a `<p>` carrying one link, over the card.
         *
         * ⛔ NO STATUS BADGE AND NO HEAD FACTS, AND THAT IS A MEASUREMENT RATHER THAN A THIN
         * HEAD: `ClaimCard` draws this claim's status badge and its loss date in its own header
         * (`ClaimCard.tsx`, the `rfqBadgeStyle` span), so lifting either into the record head
         * would be decision 153 ruling 1's two copies in one viewport.
         *
         * ⛔ And the card's header is NOT stripped to make room, because the card has FOUR other
         * callers — `NotifyClaimForm`, `ClaimSection` and `PolicySection` — where its own badge
         * is the only one on screen. A template is not a reason to change what a shared component
         * renders somewhere else.
         *
         * ⛔ AND NO JOURNEY AND NO TABS: the card IS the one pane, and a claim's progress is
         * drawn inside it by the controls its own status allows.
         */
        <RecordPage
          /*
            Was `claim.id.slice(0, 8)` as the last fallback — a uuid fragment in a page HEADING.
            Rule 2: what identifies a record to a person must be something the person recognises.

            This state is REACHABLE, unlike the risk-profile one: a claim that has been notified
            but not yet registered has neither a claim number nor an insurer reference. So the
            field could not simply be required — the heading needed a readable answer for that
            state, and the loss date is it. There is nothing to disambiguate against on a detail
            page, and a person recognises a date.
          */
          monogram={(claimNumberOrReference(claim) ?? '—').trim().slice(0, 2)}
          name={
            claimNumberOrReference(claim) !== null
              ? t('claimsDetailHeading', {
                  name: claimNumberOrReference(claim) ?? '',
                })
              : t('claimsDetailHeadingByLoss', {
                  at: formatDate(claim.lossDate, language),
                })
          }
          status={{
            label: t(claimStateKey(claim)),
            tone: claim.follow?.late
              ? 'warning'
              : claim.status === 'CLOSED'
                ? 'neutral'
                : 'info',
          }}
          facts={[
            {
              label: t('m10ColCompany'),
              value: claim.follow
                ? (nullableLegalDisplayName(
                    {
                      legalName: claim.follow.insurerLegalName,
                      legalNameAr: claim.follow.insurerLegalNameAr,
                    },
                    language,
                  ) ?? t('commonNameNotResolved'))
                : t('commonNameNotResolved'),
            },
            {
              label: t('policiesCustomerLabel'),
              value: (
                <a href={`/customers/${claim.customerId}`}>
                  {/* WALK 2 ROW 15 (first engineer) — the record names WHOSE claim it is; his
                      attribute is kept so his live act reads this board. */}
                  <bdi data-claim-customer={claim.customerLegalName ?? ''}>
                    {claim.customerLegalName ?? t('commonNameNotResolved')}
                  </bdi>
                </a>
              ),
            },
            {
              label: t('claimsQueuePolicyLabel'),
              value: (
                <a href={`/policies/${claim.policyId}`}>
                  <LtrOr
                    data-claim-policy-number={claim.policyNumber ?? ''}
                    value={claim.policyNumber}
                    fallback={t('commonNameNotResolved')}
                  />
                </a>
              ),
            },
            {
              label: t('claimsQueueLossDateLabel'),
              value: formatDate(claim.lossDate, language),
            },
            {
              label: t('m10ColResponsible'),
              value: claim.follow?.responsible?.name ?? t('m10NoResponsible'),
            },
            {
              label: t('c1ClaimMoney'),
              value: <ClaimMoney claim={claim} />,
            },
          ]}
          primaryAction={null}
          /* Owner decision 41 — this claim's state history, without a pasted uuid. Renders
             nothing without `workflow-history.read`. ⚠️ It loses its own margin `<p>`: the
             template owns the spacing of its action area. */
          moreActions={
            <WorkflowHistoryLink entityType="Claim" entityId={claim.id} />
          }
          /*
           * 🔴 WALK FINDING K4 — THE CHAIN. This was `journey={[]}` with `journeyLabels={null}`:
           * the record board with none of its parts, so a reader opening a claim could not see
           * where it had got to without reading the status word and knowing what follows it.
           *
           * ⛔ SIX STAGES, because three of `ClaimStatus`'s nine are the assessment's OUTCOME
           * rather than a step — `claim-journey.ts`'s own header argues that, and the outcome
           * rides on the assessment stage as its note.
           *
           * ⛔ AND NOT ONE WORD IS WRITTEN HERE: each stage's label is the status's own shipped
           * word from `ENUM_LABEL.ClaimStatus`, and the three state words are the shared
           * `commonStage*` keys every other board uses.
           */
          journey={claimJourney(claim.status).map((step) => ({
            label: t(ENUM_LABEL.ClaimStatus[step.stage]),
            state: step.state,
            note: step.within
              ? t(ENUM_LABEL.ClaimStatus[step.within])
              : undefined,
            /* ⛔ NO `href` — a claim's stages are not places to go; a link here would point
               at the page the reader is already on — walk finding S3's dead control exactly. */
            href: undefined,
            testId: `claim-journey-${step.stage}`,
          }))}
          journeyLabels={{
            pathLabel: t('commonNextStep'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
          }}
          tabs={[
            { key: 'follow', label: t('m10TabFollow'), count: null },
            {
              key: 'papers',
              label: t('m10TabPapers'),
              count: file?.papers?.uploaded?.length ?? 0,
            },
            { key: 'history', label: t('m10TabHistory'), count: null },
          ]}
          activeTab={tab}
          onSelectTab={(key) => setTab(key as ClaimFollowTab)}
          tabStripLabel={claimNumberOrReference(claim) ?? claim.id}
        >
          {file ? (
            <ClaimFollowRecord
              file={file}
              tab={tab}
              abilities={{
                canSend: hasPermission(user, 'claim.register'),
                canPapers: hasPermission(user, 'claim.document'),
                canDecide: hasPermission(user, 'claim.decision.record'),
                canTell: hasPermission(user, 'claim.customer.inform'),
                canReassign: hasPermission(user, 'claim.reassign'),
                canAdjuster: hasPermission(user, 'claim.adjuster.record'),
                canClose: hasPermission(user, 'claim.close'),
                canDiscard: hasPermission(user, 'claim.discard'),
                canEditRequiredPapers: hasPermission(
                  user,
                  'claim.required-papers.manage',
                ),
                canOpenMedical: hasPermission(
                  user,
                  'claim.medical-document.read',
                ),
              }}
              onChanged={load}
            />
          ) : null}
        </RecordPage>
      ) : null}
    </main>
  );
}
