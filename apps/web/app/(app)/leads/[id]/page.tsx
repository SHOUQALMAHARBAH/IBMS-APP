'use client';

import {
  ErrorState,
} from '../../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { Button } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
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

/*
 * 🔴 §5 — THIS SCREEN IS A ملف سجل, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 *
 * ⛔ `tabs={[]}` — the template's own documented way to say «this record has one pane».
 */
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
      <RecordPage
        monogram={lead.fullName.trim().slice(0, 2)}
        name={<bdi>{lead.fullName}</bdi>}
        /*
         * ⚠️ THE STATUS IS THE RECORD'S BADGE, NOT A FIELD IN THE GRID. It was one of nine
         * label/value pairs, indistinguishable from the phone number — on a screen whose first
         * question is «where has this lead got to».
         */
        status={{ label: displayStatus, tone: 'neutral' }}
        /*
         * 🔴 NINE `<div>`-OF-`<div>`s BECAME NINE FACTS. Every pair was a hand-built
         * `profileFieldLabelStyle`/`profileFieldValueStyle` couple inside a grid declared on the
         * page, under an `<h2>` reading «المعلومات الأساسية» — a heading over the only block
         * there was.
         */
        facts={[
          { label: t('leaddFullName'), value: <bdi>{lead.fullName}</bdi> },
          {
            label: t('leaddSource'),
            value: <bdi>{t(ENUM_LABEL.LeadSource[lead.source])}</bdi>,
          },
          ...(lead.contactPhone
            ? [
                {
                  label: t('leaddPhone'),
                  value: (
                    <bdi dir="ltr">{lead.contactPhone}</bdi>
                  ),
                },
              ]
            : []),
          ...(lead.contactEmail
            ? [
                {
                  label: t('leaddEmail'),
                  value: <bdi dir="ltr">{lead.contactEmail}</bdi>,
                },
              ]
            : []),
          {
            label: t('leaddMarketingConsent'),
            value: (
              <bdi>{lead.marketingConsentGranted ? t('leaddYes') : t('leaddNo')}</bdi>
            ),
          },
          {
            label: t('leaddCreated'),
            value: <bdi>{formatDate(lead.createdAt, language)}</bdi>,
          },
          {
            label: t('leaddUpdated'),
            value: <bdi>{formatDate(lead.updatedAt, language)}</bdi>,
          },
        ]}
        /*
         * «نقل العميل» — OWNER DECISIONS 185 AND 187. The same component and the same shape as the
         * customer file and the prospect (her ruling 2), and ⛔ absent entirely without
         * `customer.owner.transfer` rather than disabled.
         *
         * ⚠️ IT IS THE RECORD'S PRIMARY ACT NOW rather than a paragraph wedged between the
         * heading and the fields, which is where the board puts a record's one step.
         */
        primaryAction={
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
        }
        moreActions={null}
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={lead.fullName}
      >
        <p>
          <WorkflowHistoryLink entityType="Lead" entityId={lead.id} />
        </p>
        <Button variant="secondary" onClick={() => router.push('/leads')}>
          {t('leaddBack')}
        </Button>
      </RecordPage>
    </main>
  );
}
