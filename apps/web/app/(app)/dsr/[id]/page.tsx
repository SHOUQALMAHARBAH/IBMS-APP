'use client';

import { ExtendedByOfficeHoliday } from '../../../../components/sla/ExtendedByOfficeHoliday';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { formatDate } from '../../../../lib/i18n/format';
import { ltrIsolate } from '../../../../lib/i18n/bidi';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  getDsrHandling,
  startDsr,
  verifyDsrIdentity,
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
import { DsrOutcomeCard } from '../../../../components/pdpl/DsrOutcomeCard';

/*
 * MODULE 11 item 12 — one data-subject request, opened: what he asked, what the system can do about
 * it today, and what was decided. The list stays the place where a request is logged, assigned,
 * extended and closed by a second person.
 */
export default function DsrRequestPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const allowed = hasPermission(user, 'dsr.handle');
  const [request, setRequest] = useState<DsrHandling | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
        tabs={[]}
        description={t('drDsrPageWhat')}
        activeTab=""
        onSelectTab={() => undefined}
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
                  { term: t('drDsrFrom'), value: whoAsked(request, t) },
                  {
                    term: t('drDsrReceived'),
                    value: formatDate(request.receivedAt, language),
                  },
                  {
                    term: t('drDsrDue'),
                    value: (
                      <>
                        {formatDate(request.slaDueAt, language)}
                        <ExtendedByOfficeHoliday extended={request.extendedByOfficeHoliday} />
                      </>
                    ),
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
            </Card>
            {request.status === 'RECEIVED' ? (
              <Note tone="warning" data-testid="dsr-next-step">
                <span style={cfLineStyle}>{t('drDsrVerifyFirst')}</span>{' '}
                <Button
                  size="sm"
                  loading={act.busy}
                  onClick={() =>
                    void act.run(async () => {
                      await verifyDsrIdentity(id);
                      await load();
                    })
                  }
                  data-testid="dsr-verify"
                >
                  {t('dsrVerifyIdentity')}
                </Button>
              </Note>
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
            <DsrOutcomeCard request={request} onRecorded={load} />
          </div>
        )}
      </SettingsPage>
    </main>
  );
}

function whoAsked(
  request: DsrHandling,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
) {
  const { customer } = request;
  if (!customer) {
    return (
      <>
        <bdi>{request.insuredPersonName ?? t('commonNameNotResolved')}</bdi>
        {' — '}
        {t('drDsrInsured')}
      </>
    );
  }
  const number = t('drDsrCustomerNumber', {
    الرقم: ltrIsolate(String(customer.customerNumber)),
  });
  return customer.erased ? (
    `${number} — ${t('drDsrCustomerErased')}`
  ) : (
    <>
      <bdi>{customer.legalName}</bdi>
      {` — ${number}`}
    </>
  );
}
