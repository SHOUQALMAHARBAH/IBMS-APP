'use client';

import { LtrOr } from '../../../components/ui/Ltr';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ApiError } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  listCoverNotes,
  listInsuranceApplications,
  type CoverNote,
  type InsuranceApplication,
} from '../../../lib/rfq/module-6-api';
import { nullableLegalDisplayName } from '../../../lib/i18n/names';
import { ListPage } from '../../../components/templates';
import { Tabs } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { APPLICATION_STATE_KEY } from '../../../components/module6/ApplicationStanding';
import { COVER_NOTE_STANDING_KEY } from '../../../components/module6/PlacementFollowUpSection';

type Pane = 'applications' | 'cover-notes';

/**
 * 🔴 MODULE 6, PART 3 — every formal application and every cover note, across the office.
 *
 * This is where the two notifications land: «طلبات تأمين صارت مقبولة حكماً» and «مذكرات تغطية
 * تنتهي قريباً». Each row opens the opportunity it belongs to, which is where the acts are —
 * recording the company's answer, issuing a letter, uploading a cover note.
 */
export default function InsuranceApplicationsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const canApps =
    hasPermission(user, 'insurance-application.read') ||
    hasPermission(user, 'insurance-application.manage');
  const canNotes =
    hasPermission(user, 'cover-note.read') ||
    hasPermission(user, 'cover-note.manage');
  const [pane, setPane] = useState<Pane>('applications');
  const [applications, setApplications] = useState<
    InsuranceApplication[] | null
  >(null);
  const [notes, setNotes] = useState<CoverNote[] | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setApplications(await listInsuranceApplications());
      setAppError(null);
    } catch (err) {
      setApplications([]);
      setAppError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm6AppRefusalAct', 'insurance-application.read')
          : actionErrorText(err, t, 'm6AppLoadError'),
      );
    }
    try {
      setNotes(await listCoverNotes());
      setNoteError(null);
    } catch (err) {
      setNotes([]);
      setNoteError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm6AppRefusalAct', 'cover-note.read')
          : actionErrorText(err, t, 'm6CnLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const activePane: Pane = !canApps && canNotes ? 'cover-notes' : pane;
  const company = (
    insurer: Parameters<typeof nullableLegalDisplayName>[0],
  ): string => nullableLegalDisplayName(insurer, language) || t('commonEmptyField');
  const open = (opportunityId: string | null) =>
    opportunityId ? (
      <Link href={`/opportunities/${opportunityId}`}>{t('m6AppOpen')}</Link>
    ) : null;
  const labels = {
    name: t('m6AppColCustomer'),
    action: t('m6AppColAction'),
    stripLabel: t('m6AppTitle'),
    terminalStripLabel: t('m6AppTitle'),
    stageStates: {
      done: t('commonStageDone'),
      current: t('commonStageCurrent'),
      todo: t('commonStageTodo'),
    },
    busy: t('m6DtLoading'),
  };

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('m6AppTitle')}
        description={t('m6AppDescription')}
        createAction={null}
        above={
          <Tabs
            label={t('m6AppTitle')}
            tabs={[
              {
                key: 'applications',
                label: t('m6AppTabApplications'),
                count: applications?.length ?? 0,
              },
              {
                key: 'cover-notes',
                label: t('m6AppTabCoverNotes'),
                count: notes?.length ?? 0,
              },
            ]}
            active={activePane}
            onSelect={(key) => setPane(key as Pane)}
          />
        }
        list={
          activePane === 'applications'
            ? {
                testId: 'insurance-applications',
                stages: [],
                selected: '',
                onSelectStage: () => undefined,
                columns: [
                  t('m6AppColRequest'),
                  t('m6AppColCompany'),
                  t('m6AppColReceived'),
                  t('m6AppColLastDay'),
                  t('m6AppColState'),
                ],
                rows:
                  applications === null
                    ? null
                    : applications.map((row) => ({
                        id: row.id,
                        name: row.customer.legalName,
                        cells: [
                          row.requestNumber,
                          company(row.insurer),
                          formatDate(row.receivedByInsurerOn, language),
                          row.lastDayToRefuse === null
                            ? t('m6AppNoPeriod')
                            : formatDate(row.lastDayToRefuse, language),
                          t(APPLICATION_STATE_KEY[row.state]),
                        ],
                        action: open(row.opportunityId),
                      })),
                loadError: appError,
                page: 0,
                pageSize: applications?.length ?? 0,
                total: applications?.length ?? 0,
                onPageChange: () => undefined,
                labels: { ...labels, empty: t('m6AppEmpty') },
              }
            : {
                testId: 'cover-notes',
                stages: [],
                selected: '',
                onSelectStage: () => undefined,
                columns: [
                  t('m6CnColNumber'),
                  t('m6AppColCompany'),
                  t('m6CnColStarts'),
                  t('m6CnColEnds'),
                  t('m6CnColState'),
                  t('m6CnColPolicy'),
                ],
                rows:
                  notes === null
                    ? null
                    : notes.map((row) => ({
                        id: row.id,
                        name: row.customer?.legalName ?? t('commonEmptyField'),
                        cells: [
                          <LtrOr
                            key="cover-note"
                            value={row.coverNoteNumber}
                            fallback={t('commonEmptyField')}
                          />,
                          company(row.insurer),
                          formatDateTime(row.startsAt, language),
                          formatDateTime(row.endsAt, language),
                          t(COVER_NOTE_STANDING_KEY[row.standing]),
                          t(row.hasPolicy ? 'm6CnPolicyIssued' : 'm6CnPolicyNotYet'),
                        ],
                        action: open(row.opportunityId),
                      })),
                loadError: noteError,
                page: 0,
                pageSize: notes?.length ?? 0,
                total: notes?.length ?? 0,
                onPageChange: () => undefined,
                labels: { ...labels, empty: t('m6CnEmpty') },
              }
        }
      />
    </main>
  );
}
