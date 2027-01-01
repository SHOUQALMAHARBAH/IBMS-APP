'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasAnyPermission } from '../../../../lib/auth/permissions';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { formatDate } from '../../../../lib/i18n/format';
import { ltrIsolate } from '../../../../lib/i18n/bidi';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import {
  getDsrHandling,
  startDsr,
  type DsrHandling,
} from '../../../../lib/pdpl/dsr-api';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KeyValue,
  Note,
  SkeletonList,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfLineStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import { useAct } from '../../../../components/employee/staff-form';
import { DsrAnswer } from '../../../../components/pdpl/DsrAnswer';
import {
  DsrIdentityForm,
  DsrReplyTab,
  DsrSubject,
  DsrWhoTab,
} from '../../../../components/pdpl/DsrRequestSections';
import { OperationPaperButton } from '../../../../components/operation-form/OperationPaperPanel';
import type { PaperOperation } from '../../../../lib/operation-form/operation-paper-api';
import { DsrOutcomeCard } from '../../../../components/pdpl/DsrOutcomeCard';

/** The office's own form of each kind of request that has one. */
const PAPER_OF_TYPE: Partial<Record<string, PaperOperation>> = {
  ACCESS: 'ACCESS_REQUEST',
  CORRECTION: 'CORRECTION_REQUEST',
  DELETION: 'ERASURE_REQUEST',
};

/*
 * MODULE 11 item 12 — one data-subject request, opened: what he asked, what the system can do about
 * it today, and what was decided. The list stays the place where a request is logged, referred
 * and assigned.
 */
export default function DsrRequestPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canHandle = hasAnyPermission(user, ['dsr.handle']);
  const allowed = canHandle || hasAnyPermission(user, ['dsr.close']);
  const opened = useSearchParams().get('tab');
  const [tab, setTab] = useState(
    opened === 'who' || opened === 'reply' ? opened : 'work',
  );
  const [request, setRequest] = useState<DsrHandling | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const paper = request ? PAPER_OF_TYPE[request.type] : undefined;
  const act = useAct('drDsrActError');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setRequest(await getDsrHandling(id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'drDsrRefusalAct', 'dsr.handle')
          : actionErrorText(err, t, 'drDsrLoadError'),
      );
    }
  }, [id, t]);

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      await load();
    })();
  }, [allowed, load]);

  if (isLoading || !user) return null;

  const title = request ? t(ENUM_LABEL.DsrType[request.type]) : t('navDsr');

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={title}
        tabs={
          request
            ? [
                { key: 'work', label: t('c1pDsrTabWork'), count: null },
                { key: 'who', label: t('c1pDsrTabWho'), count: null },
                { key: 'reply', label: t('c1pDsrTabReply'), count: null },
              ]
            : []
        }
        description={t('drDsrPageWhat')}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={title}
        createAction={
          <Link href="/dsr" data-testid="dsr-back">
            {t('drDsrBack')}
          </Link>
        }
      >
        {!allowed ? (
          <ErrorState
            title={permissionRefusal(t, 'drDsrRefusalAct', 'dsr.handle')}
            data-testid="dsr-request-refused"
          />
        ) : loadError ? (
          <ErrorState title={loadError} data-testid="dsr-request-error" />
        ) : request === null ? (
          <SkeletonList rows={5} label={t('commonLoading')} />
        ) : (
          <div style={cfStackStyle} data-dsr-type={request.type}>
            {act.error ? <ErrorState title={act.error} /> : null}
            <Card data-testid="dsr-request-head">
              <KeyValue
                rows={[
                  {
                    term: t('c1pDsrNumber'),
                    value: request.recordNumber
                      ? ltrIsolate(request.recordNumber)
                      : t('c1pNotRecorded'),
                  },
                  {
                    term: t('drDsrFrom'),
                    value: <DsrSubject request={request} />,
                  },
                  {
                    term: t('drDsrReceived'),
                    value: formatDate(request.receivedAt, language),
                  },
                  {
                    term: t('drDsrDue'),
                    value: formatDate(request.slaDueAt, language),
                  },
                  {
                    term: t('drDsrStatus'),
                    value: (
                      <Badge tone="info">
                        {t(ENUM_LABEL.DsrStatus[request.status])}
                      </Badge>
                    ),
                  },
                  ...(request.requestText
                    ? [
                        {
                          term: t('dsrRequestTextLabel'),
                          value: <span dir="auto">{request.requestText}</span>,
                        },
                      ]
                    : []),
                ]}
              />
              {paper && canHandle ? (
                <div>
                  <OperationPaperButton
                    operation={paper}
                    recordId={request.id}
                    address={`/dsr/${request.id}`}
                  />
                </div>
              ) : null}
            </Card>
            {tab === 'who' ? (
              <DsrWhoTab
                request={request}
                canHandle={canHandle}
                onSaved={load}
              />
            ) : tab === 'reply' ? (
              <DsrReplyTab
                request={request}
                canHandle={canHandle}
                onSaved={load}
              />
            ) : (
              <>
                {!canHandle ? null : request.status === 'RECEIVED' ? (
                  <DsrIdentityForm id={id} onSaved={load} />
                ) : request.status === 'IDENTITY_VERIFIED' ? (
                  <Note tone="info" data-testid="dsr-next-step">
                    <span style={cfLineStyle}>{t('drDsrStartNext')}</span>{' '}
                    <Button
                      size="sm"
                      loading={act.busy}
                      onClick={() =>
                        void act.run(async () => {
                          await startDsr(id);
                          await load();
                        })
                      }
                      data-testid="dsr-start"
                    >
                      {t('dsrStartButton')}
                    </Button>
                  </Note>
                ) : null}
                <DsrAnswer request={request} onChanged={load} />
                <DsrOutcomeCard
                  request={request}
                  canRecord={canHandle}
                  onRecorded={load}
                />
              </>
            )}
          </div>
        )}
      </SettingsPage>
    </main>
  );
}
