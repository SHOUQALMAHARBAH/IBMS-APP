'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { ApiError } from '../../../../lib/auth/api-client';
import { getClaim, type Claim } from '../../../../lib/claim/claim-api';
import {
  ErrorState,
  SkeletonList,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { ClaimCard } from '../../../../components/claim/ClaimCard';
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

  const [claim, setClaim] = useState<Claim | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setClaim(await getClaim(params.id));
      setLoadError(null);
    } catch (err) {
      setClaim(null);
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('claimsDetailNotFound')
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

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() => router.push('/claims')}
        style={{ cursor: 'pointer' }}
      >
        {t('claimsDetailBackButton')}
      </button>

      {claim === null && !loadError ? <SkeletonList rows={4} label={t('commonLoading')} /> : null}

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {claim ? (
        <>
          {/*
            Was `claim.id.slice(0, 8)` as the last fallback — a uuid fragment in a page HEADING. Rule 2:
            what identifies a record to a person must be something the person recognises.
            
            This state is REACHABLE, unlike the risk-profile one: a claim that has been notified but not
            yet registered has neither a claim number nor an insurer reference. So the field could not
            simply be required — the heading needed a readable answer for that state, and the loss date is
            it. There is nothing to disambiguate against on a detail page, and a person recognises a date.
          */}
          <h1>
            {(claim.claimNumber ?? claim.insurerClaimReference)
              ? t('claimsDetailHeading', {
                  name: claim.claimNumber ?? claim.insurerClaimReference ?? '',
                })
              : t('claimsDetailHeadingByLoss', {
                  at: formatDate(claim.lossDate, language),
                })}
          </h1>
          <p style={{ margin: '0 0 1rem' }}>
            <WorkflowHistoryLink entityType='Claim' entityId={claim.id} />
          </p>
          <ClaimCard
            claim={claim}
            abilities={{
              canDiscard: hasPermission(user, 'claim.discard'),
              canRegister: hasPermission(user, 'claim.register'),
              canDocument: hasPermission(user, 'claim.document'),
              canAssess: hasPermission(user, 'claim.assess'),
              canFollowUp: hasPermission(user, 'claim.followup.manage'),
              canSettle: hasPermission(user, 'claim.settle.approve'),
              canSecondApproveSettlement: hasPermission(
                user,
                'claim.settle.second-approve',
              ),
              canClose: hasPermission(user, 'claim.close'),
            }}
            onChanged={load}
          />
        </>
      ) : null}
    </main>
  );
}
