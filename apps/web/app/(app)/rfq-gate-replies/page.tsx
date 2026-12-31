'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDateTime } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  officeGateAttention,
  type OfficeGateAttention,
} from '../../../lib/gate/gate-api';
import { ListPage } from '../../../components/templates';
import { OfficeCompanyNotices } from '../../../components/gate/OfficeCompanyNotices';
import { PageHeader, Tabs } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';

/**
 * 🔴 MODULE 19 ITEM 10 AND OWNER DECISION 212/أ — «the employee who sent the request is notified»
 * when a quotation, a question or a decline comes back. This is where that notice lands: the
 * requests THIS reader sent through the portal that have something unread on them.
 *
 * ⛔ Only the sender's own. The api counts by `sentByUserId`, so a colleague's replies are not
 * here and opening one of these does not clear anybody else's notice. A row leaves the list when
 * its request is opened, which is what «read» means for it.
 */
export default function GateRepliesPage() {
  return (
    <Suspense fallback={null}>
      <GateReplies />
    </Suspense>
  );
}

type Tab = 'replies' | 'notices';

function GateReplies() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const [rows, setRows] = useState<OfficeGateAttention[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canReplies = hasAnyPermission(user, ['rfq.read', 'rfq.insurer.update']);
  // MODULE 17 — what a company began itself, for whoever records an endorsement or a cancellation.
  const canNotices = hasAnyPermission(user, [
    'endorsement.create',
    'cancellation.create',
  ]);
  const address = useSearchParams();
  const [picked, setTab] = usePickedSinceArrival<Tab>();
  const wanted = picked ?? (address.get('tab') as Tab | null) ?? 'replies';
  const tab: Tab =
    canNotices && (wanted === 'notices' || !canReplies) ? 'notices' : 'replies';

  const load = useCallback(async () => {
    try {
      const list = await officeGateAttention();
      setRows(Array.isArray(list) ? list : []);
      setError(null);
    } catch (err) {
      setRows([]);
      setError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm19RepliesRefusalAct', 'rfq.read')
          : actionErrorText(err, t, 'm19RepliesLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    // Who holds neither code still asks: the refusal is what tells him which one is missing.
    if (!user || (!canReplies && canNotices)) return;
    void (async () => {
      await load();
    })();
  }, [user, load, canReplies, canNotices]);

  if (isLoading || !user) return null;

  const strip =
    canReplies && canNotices ? (
      <Tabs
        label={t('m19RepliesTitle')}
        tabs={[
          {
            key: 'replies',
            label: t('m17OnTabReplies'),
            count: rows?.length ?? null,
          },
          { key: 'notices', label: t('m17OnTab'), count: null },
        ]}
        active={tab}
        onSelect={(key) => setTab(key as Tab)}
      />
    ) : null;

  if (tab === 'notices') {
    return (
      <main style={pageStackStyle}>
        <PageHeader
          title={t('m19RepliesTitle')}
          description={t('m17OnDescription')}
        />
        {strip}
        <OfficeCompanyNotices />
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      <ListPage
        above={strip ?? undefined}
        title={t('m19RepliesTitle')}
        description={t('m19RepliesDescription')}
        createAction={null}
        list={{
          testId: 'gate-replies',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [t('m19RepliesColState'), t('m19RepliesColSince')],
          rows:
            rows === null
              ? null
              : rows.map((row) => ({
                  id: row.rfqInsurerId,
                  name: row.requestNumber,
                  ltr: true,
                  cells: [
                    row.stateLabelAr,
                    formatDateTime(row.since, language),
                  ],
                  action: (
                    <Link href={`/rfqs/${row.rfqId}`}>
                      {t('m19RepliesOpen')}
                    </Link>
                  ),
                })),
          loadError: error,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('m19RepliesColRequest'),
            action: t('m6AppColAction'),
            stripLabel: t('m19RepliesTitle'),
            terminalStripLabel: t('m19RepliesTitle'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('m6DtLoading'),
            empty: t('m19RepliesEmpty'),
          },
        }}
      />
    </main>
  );
}
