'use client';

import { LtrOr } from '../../../components/ui/Ltr';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import {
  listCoverNotes,
  listInsuranceApplications,
  type CoverNote,
  type InsuranceApplication,
} from '../../../lib/rfq/module-6-api';
import { nullableLegalDisplayName } from '../../../lib/i18n/names';
import { ListPage } from '../../../components/templates';
import { ErrorState, Tabs } from '../../../components/ui';
import { useApplicationFormsList } from '../../../components/application-form/ApplicationFormsList';
import { NewApplicationButton } from '../../../components/application-form/NewApplication';
import { mayReadApplications } from '../../../components/application-form/words';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { APPLICATION_STATE_KEY } from '../../../components/module6/ApplicationStanding';
import { COVER_NOTE_STANDING_KEY } from '../../../components/module6/PlacementFollowUpSection';

const PANES = ['forms', 'applications', 'cover-notes'] as const;
type Pane = (typeof PANES)[number];
const TAB_LABEL = {
  forms: 'c1aTabForms',
  applications: 'c1aTabAfterChoice',
  'cover-notes': 'm6AppTabCoverNotes',
} as const satisfies Record<Pane, TranslationKey>;
/**
 * The application forms the office fills with its customers (closing stage 1), and beside them
 * MODULE 6 PART 3 — every formal application and every cover note, across the office. The two
 * notifications land on the last two by `?tab=`: «طلبات تأمين صارت مقبولة حكماً» and «مذكرات تغطية
 * تنتهي قريباً». Each of their rows opens the opportunity it belongs to, which is where the acts are.
 */
export default function InsuranceApplicationsPage() {
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <InsuranceApplications />
      </Suspense>
    </main>
  );
}

function InsuranceApplications() {
  const router = useRouter();
  const address = useSearchParams();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const canApps =
    hasPermission(user, 'insurance-application.read') ||
    hasPermission(user, 'insurance-application.manage');
  const canNotes =
    hasPermission(user, 'cover-note.read') ||
    hasPermission(user, 'cover-note.manage');
  const canForms = mayReadApplications(user);
  const allowed = PANES.filter(
    (key) =>
      ({ forms: canForms, applications: canApps, 'cover-notes': canNotes })[
        key
      ],
  );
  const [picked, setPicked] = usePickedSinceArrival<Pane>();
  const asked = picked ?? address.get('tab');
  const activePane = allowed.find((key) => key === asked) ?? allowed[0];
  const forms = useApplicationFormsList(canForms);
  const [applications, setApplications] = useState<
    InsuranceApplication[] | null
  >(null);
  const [notes, setNotes] = useState<CoverNote[] | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    try {
      setApplications(await listInsuranceApplications());
      setAppError(null);
    } catch (err) {
      setApplications([]);
      setAppError(
        isPermissionRefused(err)
          ? permissionRefusal(
              t,
              'm6AppRefusalAct',
              'insurance-application.read',
            )
          : actionErrorText(err, t, 'm6AppLoadError'),
      );
    }
  }, [t]);
  const loadNotes = useCallback(async () => {
    try {
      setNotes(await listCoverNotes());
      setNoteError(null);
    } catch (err) {
      setNotes([]);
      setNoteError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm6AppRefusalAct', 'cover-note.read')
          : actionErrorText(err, t, 'm6CnLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    void (async () => {
      if (canApps) await loadApplications();
      if (canNotes) await loadNotes();
    })();
  }, [canApps, canNotes, loadApplications, loadNotes]);

  if (isLoading || !user) return null;

  if (activePane === undefined)
    return (
      <ErrorState
        title={permissionRefusalAnyOf(t, 'c1aReadAct', [
          'office-application.read',
          'insurance-application.read',
          'insurance-application.manage',
          'cover-note.read',
          'cover-note.manage',
        ])}
        data-testid="insurance-applications-refused"
      />
    );
  const company = (
    insurer: Parameters<typeof nullableLegalDisplayName>[0],
  ): string =>
    nullableLegalDisplayName(insurer, language) || t('commonEmptyField');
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
    <ListPage
      title={t('m6AppTitle')}
      description={t(
        activePane === 'forms' ? 'c1aListIntro' : 'm6AppDescription',
      )}
      createAction={
        activePane === 'forms' ? (
          <NewApplicationButton variant="primary" />
        ) : null
      }
      above={
        <Tabs
          label={t('m6AppTitle')}
          tabs={allowed.map((key) => ({
            key,
            label: t(TAB_LABEL[key]),
            count: {
              forms: forms.total,
              applications: applications?.length ?? 0,
              'cover-notes': notes?.length ?? 0,
            }[key],
          }))}
          active={activePane}
          onSelect={(key) => setPicked(key as Pane)}
        />
      }
      list={
        activePane === 'forms'
          ? forms.list
          : activePane === 'applications'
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
                          t(
                            row.hasPolicy
                              ? 'm6CnPolicyIssued'
                              : 'm6CnPolicyNotYet',
                          ),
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
  );
}
