'use client';

import {
  ErrorState,
} from '../../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { PolicyCheckingBlock } from '../../../../components/policy/PolicyCheckingBlock';
import { PolicyCheckResult } from '../../../../components/policy/PolicyCheckResult';
import { NotifyClaimForm } from '../../../../components/claim/NotifyClaimForm';
import { hasAnyPermission } from '../../../../lib/auth/permissions';
import type {
  PolicyChecking,
  PolicyDetail as SharedPolicyDetail,
  PolicyStatus,
} from '../../../../lib/policy/policy-api';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate, formatMoney } from '../../../../lib/i18n/format';
import { policyStatusLabelKey } from '../../../../lib/policy/policy-status';
import { ApiError, apiGet } from '../../../../lib/auth/api-client';
import {
  pageStackStyle,
  smallButtonStyle,
} from '../../../../components/lead/lead.styles';
import {
  detailSectionStyle,
  profileFieldLabelStyle,
  profileFieldValueStyle,
  profileGridStyle,
} from '../../../../components/prospect/prospect.styles';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { insurerDisplayName } from '../../../../lib/i18n/names';

/**
 * DERIVED from the API client's own `Policy`, not re-declared beside it.
 *
 * This interface used to list its fields by hand, and twice that cost the page a capability the endpoint
 * was already returning: `checking` (recorded in the comment that used to sit here) and then
 * `issuanceComplete`, which the claim-notify control needs to know whether a policy has been issued. An
 * interface that merely LACKS a field the payload carries is not a type error, so nothing fails — the
 * field simply never arrives. The comment recording the first instance did not prevent the second, which
 * is the shape this codebase keeps retiring: a note where a structure was needed.
 *
 * Deriving makes the page unable to CONTRADICT the API on any shared field, and unable to miss one. The
 * same move the insurer work made for the same reason, which is what caught the nameless-insurer case.
 *
 * `recommendation` is intersected because it is genuinely absent from `Policy` — this detail read returns
 * it and the list read does not. That is the only field this page may declare for itself.
 */
/*
 * 🔴 MEASURED, MESSAGE 60 §1 — `recommendation` HAS NEVER BEEN SENT BY ANY ROUTE, so the
 * "Commercial Terms" block below has been dead since it was written.
 *
 * `PolicyView` (api `policy.service.ts`) lists 28 fields and `recommendation` is not among them;
 * `PolicyService.present`/`toView` never sets one; and this page's only read is
 * `GET /policies/:id`. The header above says this is "the only field this page may declare for
 * itself" — and declaring a field the server does not send is not a type error either, which is
 * the SAME blindness the header was written about, one direction over.
 *
 * ⛔ NOT REPAIRED HERE. What a policy screen should say about the accepted quotation's commercial
 * terms is a decision about a screen, and this batch's §1 is a form's prefill; removing a section
 * an owner has not been shown would be deciding it. Reported in the batch report instead, with the
 * block left exactly as it stands.
 */
type PolicyDetail = SharedPolicyDetail & {
  recommendation?: {
    id: string;
    recommendedQuotation?: {
      premium: string;
      insurer?: { name: string };
      deductible?: string;
      commission?: string;
    };
  };
};

export default function PolicyDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [policy, setPolicy] = useState<PolicyDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading2, setIsLoading2] = useState(true);

  const load = useCallback(async () => {
    try {
      setIsLoading2(true);
      const response = await apiGet<PolicyDetail>(`/policies/${params.id}`);
      setPolicy(response);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('poldNotFound')
          : err instanceof ApiError
            ? err.message
            : t('poldPleaseTryAgain'),
      );
    } finally {
      setIsLoading2(false);
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    // Deferred through an async IIFE so the first `setIsLoading` inside
    // `load` does not run synchronously in the effect body — the same
    // shape every other data-loading screen here uses (see
    // `app/(app)/customers/page.tsx`).
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  if (isLoading2) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        <p>{t('poldLoading')}</p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        {/*
          `<p role="alert">`, not a bare `<div>`. This screen rendered its load failure in a div with no
          role, so a sighted reader saw the error and a screen-reader user was never told — the screen
          lying by omission to one class of user, and the affected reader has no way to notice. Every
          other screen in this app announces it; `test/load-error-alert.test.ts` now fails a load-error
          branch that does not.
        */}
        <ErrorState title={loadError} />
        <button
          type="button"
          style={smallButtonStyle}
          onClick={() => router.push('/opportunities')}
        >
          {t('poldBackToList')}
        </button>
      </main>
    );
  }

  if (!policy) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        <p>{t('poldNotFound2')}</p>
      </main>
    );
  }

  // One shared, enum-exact mapping (lib/policy/policy-status.ts) rather than
  // the two local Record<string, string> maps this page used to carry. Those
  // listed PLACEMENT_REQUESTED and CHECKED — neither is a real PolicyStatus —
  // and omitted CHECKING_IN_PROGRESS, DISCREPANCY, VERIFIED and ACTIVE, so a
  // completed policy showed the literal token "ACTIVE" in both languages.
  const statusKey = policyStatusLabelKey(policy.status);
  const displayStatus = statusKey ? t(statusKey) : policy.status;

  return (
    <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
      <h1>
        {t('poldPolicyDetails')}{' '}
        {policy.policyNumber && `— ${policy.policyNumber}`}
      </h1>
      <p style={{ margin: '0 0 1rem' }}>
        <WorkflowHistoryLink entityType='Policy' entityId={policy.id} />
      </p>

      {/* Core Policy Information */}
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>
          {t('poldBasicInformation')}
        </h2>
        <div style={profileGridStyle}>
          {policy.policyNumber && (
            <div>
              <div style={profileFieldLabelStyle}>{t('poldPolicyNumber')}</div>
              <div style={profileFieldValueStyle}>
                <bdi dir="ltr">{policy.policyNumber}</bdi>
              </div>
            </div>
          )}

          <div>
            <div style={profileFieldLabelStyle}>{t('poldStatus')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>{displayStatus}</bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('poldInceptionDate')}</div>
            <div style={profileFieldValueStyle}>
              {/*
                `inceptionDate` is NULLABLE on the API and this page rendered it as though it were not —
                found by deriving `PolicyDetail` from `Policy` rather than re-declaring it. A policy that
                is PLACED but not yet ISSUED has none, and `new Date(null)` formats as "Invalid Date",
                which tells the reader the system is broken rather than that the date is not set yet.
              */}
              <bdi>
                {policy.inceptionDate
                  ? formatDate(policy.inceptionDate, language)
                  : t('poldInceptionNotSet')}
              </bdi>
            </div>
          </div>

          {policy.customer && (
            <div>
              <div style={profileFieldLabelStyle}>{t('poldCustomer')}</div>
              <div style={profileFieldValueStyle}>
                <bdi>{policy.customer.legalName}</bdi>
              </div>
            </div>
          )}

          <div>
            <div style={profileFieldLabelStyle}>{t('poldCreated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(policy.createdAt, language)}
              </bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('poldUpdated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(policy.updatedAt, language)}
              </bdi>
            </div>
          </div>
        </div>
      </div>

      {/* THE POLICY'S OWN PREMIUM, OUTSIDE THE RECOMMENDATION GUARD — moved 2026-11-06.
           Both premium rows were inside `{policy.recommendation?.recommendedQuotation && …}`, so on
           a policy with no recommendation chain the screen showed NO premium at all. These two
           figures are `Policy`'s own always-present wire fields; only the insurer, deductible and
           commission below genuinely belong to the quotation, and they stay inside the guard. */}
      <div style={detailSectionStyle}>
        <div style={profileGridStyle}>
          {/* ROWS 16 AND 71 — fixed 2026-11-06 (module 0-c batch 6).
               This read `policy.recommendation.recommendedQuotation.premium` RAW: the QUOTED
               premium, unformatted, with no currency and no thousands separator, on the screen a
               person opens to see what a policy costs. `formatMoney` was used ZERO times in this
               whole file.
               It now reads the POLICY'S OWN fields. `requestedPremium` is the same figure the
               quotation carried — `PlacePolicyDto` takes it from the accepted recommendation — so
               nothing is lost by sourcing it from the policy, and the optional `recommendation`
               chain stops being load-bearing for the one number that must always render.
               `issuedPremium` is the premium the insurer actually issued, has been on this wire
               all along, and appeared NOWHERE on this screen. It renders only once issued, under
               the shipping `policyIssuedPremiumLabel` («القسط الصادر»), so no word was invented.
               STILL OWED AND NOT GUESSED: `policy.premiumVariance` is on the wire too and is the
               figure a checker actually acts on, and NO shipping Arabic names a premium variance.
               One word is owed; it is the owner's, and inventing it here is exactly what this
               batch may not do. `poldPremium` («القسط») is likewise unqualified beside an issued
               premium — a second word of hers would settle it. */}
          <div>
            <div style={profileFieldLabelStyle}>{t('poldPremium')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatMoney(policy.requestedPremium, language, policy.currency)}
              </bdi>
            </div>
          </div>

          {policy.issuedPremium !== null && (
            <div>
              <div style={profileFieldLabelStyle}>
                {t('policyIssuedPremiumLabel')}
              </div>
              <div style={profileFieldValueStyle}>
                <bdi>
                  {formatMoney(policy.issuedPremium, language, policy.currency)}
                </bdi>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recommendation & Commercial Terms */}
      {policy.recommendation?.recommendedQuotation && (
        <div style={{ marginBottom: '2rem' }}>
          <h2
            style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}
          >
            {t('poldCommercialTerms')}
          </h2>
          <div style={profileGridStyle}>
            {policy.recommendation.recommendedQuotation.insurer && (
              <div>
                <div style={profileFieldLabelStyle}>{t('poldInsurer')}</div>
                <div style={profileFieldValueStyle}>
                  <bdi>
                    {insurerDisplayName(policy.recommendation.recommendedQuotation.insurer, language)}
                  </bdi>
                </div>
              </div>
            )}

            {policy.recommendation.recommendedQuotation.deductible && (
              <div>
                <div style={profileFieldLabelStyle}>{t('poldDeductible')}</div>
                <div style={profileFieldValueStyle}>
                  <bdi>
                    {formatMoney(
                      policy.recommendation.recommendedQuotation.deductible,
                      language,
                      policy.currency,
                    )}
                  </bdi>
                </div>
              </div>
            )}

            {policy.recommendation.recommendedQuotation.commission && (
              <div>
                <div style={profileFieldLabelStyle}>{t('poldCommission')}</div>
                <div style={profileFieldValueStyle}>
                  <bdi>
                    {formatMoney(
                      policy.recommendation.recommendedQuotation.commission,
                      language,
                      policy.currency,
                    )}
                  </bdi>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Process 20. This is the screen a Policy Checking Officer can
          actually reach: their three permissions do not include
          `opportunity.read`, so the copy of this block on /opportunities/[id]
          was unreachable for the one role whose job it is. */}
      {/*
        MESSAGE 60 §1 ITEM 2 — THE RESULT, ON THE SCREEN THAT OFFERS THE CHECK.
        This page mounted the form and rendered NO result at all: a Policy Checking Officer could
        record a check here and then had to reach `/opportunities/[id]` to see what it found — a
        screen their role cannot open, needing `opportunity.read`. So the one reader of this form
        was the one reader who could never see its answer.
      */}
      {policy.checking ? (
        <PolicyCheckResult
          checklist={policy.checking.checklist}
          testId="policy-check-result"
        />
      ) : null}

      <PolicyCheckingBlock
        policy={policy}
        acceptedCoverage={policy.acceptedCoverage}
        canCheck={hasAnyPermission(user, ['policy.check'])}
        onChecked={load}
      />

      {/*
        IMPROVEMENTS § 1.84 — the same argument as the block above, for a different role, and this page is
        now the third instance of it. `claim.notify` is held by SALES_RELATIONSHIP_OFFICER and
        CLAIMS_OFFICER; Sales holds `opportunity.read` and works in the pipeline, Claims does not and works
        from the policy. The only surface offering the notify form was `/opportunities/[id]`, so a Claims
        Officer could not raise a claim from anywhere they could navigate to.

        ONE implementation, two mount points — `ClaimSection` on the opportunity consumes the same
        component. Not a second place claim notification is written.
      */}
      <NotifyClaimForm
        policy={policy}
        canNotify={hasAnyPermission(user, ['claim.notify'])}
        onDone={load}
      />

      <button
        type="button"
        style={smallButtonStyle}
        onClick={() => router.push('/policies')}
      >
        {t('poldBack')}
      </button>
    </main>
  );
}
