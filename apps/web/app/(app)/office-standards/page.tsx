'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { cfQuietStyle } from '../../../components/claim/claim-follow.styles';
import { useMoneyAct } from '../../../components/finance/money-act';
import { useMoneyData } from '../../../components/finance/money-list';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { IssueStandardsForm } from '../../../components/office-standard/IssueStandardsForm';
import { ListPage } from '../../../components/templates';
import { Badge, Button, ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import {
  issueStandards,
  listStandards,
  versionText,
  type StandardRow,
} from '../../../lib/office-standard/office-standard-api';

/** The office's standards and procedures, in its own name, and who read them. */
export default function OfficeStandardsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasAnyPermission(user, [
        'office-standard.read',
        'office-standard.manage',
      ]) ? (
        <Suspense fallback={null}>
          <OfficeStandards
            reads={hasPermission(user, 'office-standard.read')}
          />
        </Suspense>
      ) : (
        <ErrorState
          title={permissionRefusal(
            t,
            'c1tStandardsAct',
            'office-standard.read',
          )}
          data-testid="office-standards-refused"
        />
      )}
    </main>
  );
}

type Stage = 'ALL' | 'TO_READ' | 'NOT_ISSUED';
const IN_STAGE: Record<Stage, (row: StandardRow) => boolean> = {
  ALL: () => true,
  TO_READ: (row) => row.inForce !== null && row.acknowledgedAt === null,
  NOT_ISSUED: (row) => row.inForce === null,
};
/** All fourteen stand on one page. */
const PAPERS = 14;

function OfficeStandards({ reads }: { reads: boolean }) {
  const { t, language } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<Stage>();
  const stage: Stage =
    picked ?? (reads && address.get('state') === 'to-read' ? 'TO_READ' : 'ALL');
  const { data, failed, busy, reload } = useMoneyData(
    listStandards,
    'c1tStandardsLoadFailed',
  );
  const act = useMoneyAct('c1tIssueFailed');
  const [issuing, setIssuing] = useState(false);
  const all = data?.items ?? [];
  const rows = all.filter(IN_STAGE[stage]);
  const day = (value: string) => formatDate(value, language);
  const mayManage = data?.mayManage ?? false;
  const stages: { key: Stage; label: string }[] = [
    { key: 'ALL', label: t('c1tStandardsAll') },
    ...(reads
      ? [{ key: 'TO_READ' as const, label: t('c1tStandardsToRead') }]
      : []),
    { key: 'NOT_ISSUED', label: t('c1tStandardsNotIssued') },
  ];

  function reviewed(): string {
    if (!data?.lastReviewOn) return t('c1tNeverReviewed');
    const last = { اليوم: day(data.lastReviewOn) };
    return data.nextReviewOn
      ? t('c1tReviewedAndNext', { ...last, القادمة: day(data.nextReviewOn) })
      : t('c1tReviewedLast', last);
  }
  function stateOf(row: StandardRow) {
    if (!row.inForce)
      return <Badge tone="neutral">{t('c1tStateNotIssued')}</Badge>;
    if (!reads) return <Badge tone="success">{t('c1tStateInForce')}</Badge>;
    return row.acknowledgedAt ? (
      <Badge tone="success">{t('c1tStateRead')}</Badge>
    ) : (
      <Badge tone="warning">{t('c1tStateToRead')}</Badge>
    );
  }
  function readersOf({ inForce, readers }: StandardRow): string {
    if (!inForce || !readers) return '';
    return t('c1tReadersOf', {
      العدد: formatNumber(readers.acknowledged, language),
      المجموع: formatNumber(readers.of, language),
    });
  }

  return (
    <>
      <ListPage
        title={t('c1tStandardsTitle')}
        description={t('c1tStandardsIntro')}
        createAction={
          mayManage ? (
            <Button
              variant="primary"
              onClick={() => {
                act.start();
                setIssuing(true);
              }}
              data-testid="standards-issue-open"
            >
              {t('c1tIssueOpen')}
            </Button>
          ) : null
        }
        above={
          data ? (
            <p style={cfQuietStyle} data-testid="standards-last-review">
              {reviewed()}
            </p>
          ) : null
        }
        list={{
          testId: 'office-standards',
          stages: stages.map(({ key, label }) => ({
            key,
            label,
            count: data ? all.filter(IN_STAGE[key]).length : undefined,
          })),
          selected: stage,
          onSelectStage: (next) =>
            setPicked(stages.find(({ key }) => key === next)?.key ?? 'ALL'),
          columns: [
            t('c1tColVersion'),
            t('c1tColIssuedOn'),
            ...(mayManage ? [t('c1tColReaders')] : []),
          ],
          rows:
            data &&
            rows.map((row) => ({
              id: row.key,
              name: row.title,
              href: `/office-standards/${row.key}`,
              meta: t(row.kind === 'STANDARD' ? 'c1tStandard' : 'c1tProcedure'),
              cells: [
                row.inForce ? versionText(row.inForce.version) : '',
                row.inForce ? day(row.inForce.issuedOn) : '',
                ...(mayManage ? [readersOf(row)] : []),
              ],
              stage: stateOf(row),
            })),
          loadError: failed,
          page: 0,
          pageSize: PAPERS,
          total: rows.length,
          onPageChange: () => undefined,
          busy,
          panel: {
            open: issuing,
            heading: t('c1tIssueOpen'),
            closeLabel: t('commonClose'),
            onClose: () => setIssuing(false),
            error: act.error,
            children:
              issuing && data ? (
                <IssueStandardsForm
                  papers={data.items}
                  approvers={
                    data.items.find((row) => row.inForce)?.inForce?.approvers
                  }
                  busy={act.busy}
                  onSend={(input) =>
                    void act.run(async () => {
                      await issueStandards(input);
                      setIssuing(false);
                      act.say(t('c1tIssued'));
                      await reload();
                    })
                  }
                />
              ) : null,
          },
          labels: {
            name: t('c1tColPaper'),
            stage: t('c1tColState'),
            empty: t(
              stage === 'TO_READ' ? 'c1tNothingToRead' : 'c1tAllAreIssued',
            ),
            stripLabel: t('c1tStandardsTitle'),
            terminalStripLabel: t('c1tStandardsTitle'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      {act.toast}
    </>
  );
}
