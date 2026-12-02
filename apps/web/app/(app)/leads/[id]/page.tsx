'use client';

import {
  ErrorState,
} from '../../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { ApiError, apiGet } from '../../../../lib/auth/api-client';
import {
  pageStackStyle,
  smallButtonStyle,
} from '../../../../components/lead/lead.styles';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
  profileGridStyle,
} from '../../../../components/prospect/prospect.styles';
import type { LeadSource, LeadStatus } from '../../../../lib/lead/lead-api';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { leadStatusLabelKey } from '../../../../lib/lead/lead-status';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { formatDate } from '../../../../lib/i18n/format';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { hasPermission } from '../../../../lib/auth/permissions';
import { TransferOwnerAction } from '../../../../components/transfer/TransferOwnerAction';
import { transferActionRowStyle } from '../../../../components/transfer/transfer.styles';

// Typed, not `string`: these two are printed to a person, so they go through
// ENUM_LABEL, and that lookup only compiles against the real vocabulary.
interface LeadDetail {
  id: string;
  fullName: string;
  source: LeadSource;
  status: LeadStatus;
  contactPhone?: string | null;
  contactEmail?: string | null;
  marketingConsentGranted: boolean;
  createdAt: string;
  updatedAt: string;
  /** «الموظف المسؤول» — owner decision 183 ruling 1. ⛔ By name; the id is `ownerUserId`. */
  ownerUserId: string;
  ownerName: string | null;
}

export default function LeadDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading2, setIsLoading2] = useState(true);

  const load = useCallback(async () => {
    try {
      setIsLoading2(true);
      const response = await apiGet<LeadDetail>(`/leads/${params.id}`);
      setLead(response);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('leaddNotFound')
          : actionErrorText(err, t, 'leaddPleaseTryAgain'),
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
        <p>{t('leaddLoading')}</p>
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
          onClick={() => router.push('/leads')}
        >
          {t('leaddBackToList')}
        </button>
      </main>
    );
  }

  if (!lead) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        <p>{t('leaddNotFound2')}</p>
      </main>
    );
  }

  // One shared, enum-exact mapping (lib/lead/lead-status.ts). The two local
  // maps this replaced listed only four of the five statuses — DISQUALIFIED
  // was missing, so it rendered as the raw token in both languages.
  const statusKey = leadStatusLabelKey(lead.status);
  const displayStatus = statusKey ? t(statusKey) : lead.status;

  return (
    <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
      <h1>
        {t('leaddLeadDetails')} — <bdi>{lead.fullName}</bdi>
      </h1>
      <p style={{ margin: '0 0 1rem' }}>
        <WorkflowHistoryLink entityType='Lead' entityId={lead.id} />
      </p>

      {/*
        «نقل العميل» — OWNER DECISIONS 185 AND 187. The same component and the same shape as the
        customer file and the prospect (her ruling 2), and ⛔ absent entirely without
        `customer.owner.transfer` rather than disabled.
      */}
      <p style={transferActionRowStyle}>
        <TransferOwnerAction
          kind="LEAD"
          recordId={lead.id}
          canTransfer={hasPermission(user, 'customer.owner.transfer')}
          currentOwnerName={lead.ownerName}
          currentOwnerUserId={lead.ownerUserId}
          onTransferred={() => {
            void load();
          }}
        />
      </p>

      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>
          {t('leaddBasicInformation')}
        </h2>
        <div style={profileGridStyle}>
          <div>
            <div style={profileFieldLabelStyle}>{t('leaddFullName')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>{lead.fullName}</bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('leaddStatus')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>{displayStatus}</bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('leaddSource')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>{t(ENUM_LABEL.LeadSource[lead.source])}</bdi>
            </div>
          </div>

          {lead.contactPhone && (
            <div>
              <div style={profileFieldLabelStyle}>{t('leaddPhone')}</div>
              <div style={profileFieldValueStyle}>
                <bdi dir="ltr">{lead.contactPhone}</bdi>
              </div>
            </div>
          )}

          {lead.contactEmail && (
            <div>
              <div style={profileFieldLabelStyle}>{t('leaddEmail')}</div>
              <div style={profileFieldValueStyle}>
                <bdi dir="ltr">{lead.contactEmail}</bdi>
              </div>
            </div>
          )}

          <div>
            <div style={profileFieldLabelStyle}>
              {t('leaddMarketingConsent')}
            </div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {lead.marketingConsentGranted ? t('leaddYes') : t('leaddNo')}
              </bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('leaddCreated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(lead.createdAt, language)}
              </bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('leaddUpdated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(lead.updatedAt, language)}
              </bdi>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        style={smallButtonStyle}
        onClick={() => router.push('/leads')}
      >
        {t('leaddBack')}
      </button>
    </main>
  );
}
