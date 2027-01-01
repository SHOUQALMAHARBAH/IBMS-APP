'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  cfFormStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  NoteField,
  PanelSubmit,
  useAct,
} from '../../../components/employee/staff-form';
import { useMoneyData } from '../../../components/finance/money-list';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { FiguresList } from '../../../components/privacy-report/FiguresList';
import {
  Button,
  EmptyState,
  ErrorState,
  Form,
  PageHeader,
  SidePanel,
  Table,
  Tabs,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  getPrivacyReportOverview,
  issuePrivacyReport,
  type PrivacyReportOverview,
} from '../../../lib/privacy-report/privacy-report-api';

/** The state of privacy in the office, twice a year, from its own records. */
export default function PrivacyReportPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'privacy-report.issue') ? (
        <PrivacyReports />
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'c1tReportAct', 'privacy-report.issue')}
          data-testid="privacy-report-refused"
        />
      )}
    </main>
  );
}

function PrivacyReports() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { data, failed, busy } = useMoneyData(
    getPrivacyReportOverview,
    'c1tReportLoadFailed',
  );
  const act = useAct('c1tReportIssueFailed');
  const [tab, setTab] = useState('now');
  const [issuing, setIssuing] = useState(false);
  const [note, setNote] = useState('');
  const day = (value: string) => formatDate(value, language);
  const current = data?.current ?? null;

  return (
    <>
      <PageHeader
        title={t('c1tReportTitle')}
        description={t('c1tReportIntro')}
        actions={
          current ? (
            <Button
              variant="primary"
              onClick={() => {
                act.setError(null);
                setIssuing(true);
              }}
              data-testid="privacy-report-issue-open"
            >
              {t('c1tReportIssue')}
            </Button>
          ) : null
        }
      />
      {data?.dueOn ? (
        <p
          style={cfQuietStyle}
          data-testid="privacy-report-due"
          data-late={data.late}
        >
          {t(data.late ? 'c1tReportLate' : 'c1tReportDue', {
            اليوم: day(data.dueOn),
          })}
        </p>
      ) : null}
      <Tabs
        tabs={[
          { key: 'now', label: t('c1tReportNow'), count: null },
          {
            key: 'issued',
            label: t('c1tReportsIssued'),
            count: data?.reports.length ?? null,
          },
        ]}
        active={tab}
        onSelect={setTab}
        label={t('c1tReportTitle')}
      />
      {tab === 'issued' && data ? (
        <Issued reports={data.reports} />
      ) : data && !current ? (
        <EmptyState
          title={t('c1tReportIssuedToday')}
          description={t('c1tReportIssuedTodayNext')}
        />
      ) : (
        <div style={cfStackStyle}>
          {current ? (
            <p style={cfQuietStyle} data-testid="privacy-report-period">
              {t('c1tReportPeriod', {
                البداية: day(current.periodStart),
                النهاية: day(current.periodEnd),
              })}
            </p>
          ) : null}
          <FiguresList
            figures={current?.figures ?? null}
            failed={failed}
            busy={busy}
          />
        </div>
      )}
      <SidePanel
        open={issuing}
        heading={t('c1tReportIssue')}
        closeLabel={t('commonClose')}
        onClose={() => setIssuing(false)}
        error={act.error}
        testId="privacy-report-issue-panel"
      >
        {issuing && current ? (
          <Form
            labels={{ note: t('c1tReportNote') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                const { id } = await issuePrivacyReport(note.trim());
                router.push(`/privacy-report/${id}`);
              })
            }
          >
            <p style={cfQuietStyle}>
              {t('c1tReportIssueIntro', {
                البداية: day(current.periodStart),
                النهاية: day(current.periodEnd),
              })}
            </p>
            <NoteField
              label={t('c1tReportNote')}
              hint={t('c1tReportNoteHint')}
              name="note"
              value={note}
              onChange={setNote}
              testId="privacy-report-note"
            />
            <PanelSubmit
              label={t('c1tReportIssue')}
              busy={act.busy}
              testId="privacy-report-issue-save"
            />
          </Form>
        ) : null}
      </SidePanel>
    </>
  );
}

function Issued({ reports }: { reports: PrivacyReportOverview['reports'] }) {
  const { t, language } = useLanguage();
  const day = (value: string) => formatDate(value, language);
  if (reports.length === 0)
    return (
      <EmptyState
        title={t('c1tReportsEmpty')}
        description={t('c1tReportsEmptyNext')}
      />
    );
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('c1tColPeriod')}</Th>
          <Th>{t('c1tColReportDay')}</Th>
          <Th>{t('c1tColReportBy')}</Th>
        </tr>
      </thead>
      <tbody>
        {reports.map((r) => (
          <Tr key={r.id} data-privacy-report={r.periodEnd}>
            <Td data-label={t('c1tColPeriod')}>
              <Link href={`/privacy-report/${r.id}`}>
                {t('c1tReportPeriod', {
                  البداية: day(r.periodStart),
                  النهاية: day(r.periodEnd),
                })}
              </Link>
            </Td>
            <Td data-label={t('c1tColReportDay')}>{day(r.issuedAt)}</Td>
            <Td data-label={t('c1tColReportBy')}>{r.issuedByName}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
