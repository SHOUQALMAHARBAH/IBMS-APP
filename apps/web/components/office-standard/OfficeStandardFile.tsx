'use client';

import { useCallback, useState, type CSSProperties } from 'react';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import {
  acknowledgeStandard,
  getStandard,
  getStandardReaders,
  issueStandards,
  printStandard,
  versionText,
  type Standard,
} from '../../lib/office-standard/office-standard-api';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import { RecordPage } from '../templates';
import {
  ActionStatus,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { IssueStandardsForm } from './IssueStandardsForm';

const differsStyle = { margin: 0, paddingInlineStart: '1.1rem' } as const;
const paperStyle: CSSProperties = {
  width: '100%',
  height: '75vh',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: 'var(--radius-md, 8px)',
};

/** One paper of the office: read here, printed from here, and acknowledged by whoever read it. */
export function OfficeStandardFile({ paperKey }: { paperKey: string }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  const reads = hasPermission(user, 'office-standard.read');
  return reads || hasPermission(user, 'office-standard.manage') ? (
    <PaperFile key={paperKey} paperKey={paperKey} reads={reads} />
  ) : (
    <ErrorState
      title={permissionRefusal(t, 'c1tStandardsAct', 'office-standard.read')}
      data-testid="office-standard-refused"
    />
  );
}

function PaperFile({ paperKey, reads }: { paperKey: string; reads: boolean }) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getStandard(paperKey), [paperKey]);
  const { data, failed, reload } = useMoneyData(
    fetcher,
    'c1tStandardLoadFailed',
  );
  const act = useMoneyAct('c1tStandardActFailed');
  const [tab, setTab] = useState('text');
  const [issuing, setIssuing] = useState(false);
  const day = (value: string) => formatDate(value, language);

  if (!data)
    return failed ? (
      <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
    ) : (
      <SkeletonList label={t('commonLoading')} />
    );

  const { inForce } = data;
  const toRead = reads && inForce !== null && data.acknowledgedAt === null;
  const issueLabel = t(inForce ? 'c1tIssueNext' : 'c1tIssueOpen');
  const status = !inForce
    ? { label: t('c1tStateNotIssued'), tone: 'neutral' as const }
    : toRead
      ? { label: t('c1tStateToRead'), tone: 'warning' as const }
      : {
          label: t(data.acknowledgedAt ? 'c1tStateRead' : 'c1tStateInForce'),
          tone: 'success' as const,
        };
  const facts = [
    {
      label: null,
      value: t(data.kind === 'STANDARD' ? 'c1tStandard' : 'c1tProcedure'),
    },
    ...(inForce
      ? [
          { label: t('c1tColVersion'), value: versionText(inForce.version) },
          { label: t('c1tColIssuedOn'), value: day(inForce.issuedOn) },
        ]
      : []),
    ...(inForce?.nextReviewOn
      ? [{ label: t('c1tNextReview'), value: day(inForce.nextReviewOn) }]
      : []),
  ];

  return (
    <div style={cfStackStyle} data-testid="office-standard">
      <RecordPage
        monogram={data.title.slice(0, 2)}
        name={data.title}
        status={status}
        facts={facts}
        primaryAction={
          toRead ? (
            <Button
              variant="primary"
              loading={act.busy}
              onClick={() =>
                void act.run(async () => {
                  await acknowledgeStandard(data.key, inForce.id);
                  act.say(t('c1tAcknowledged'));
                  await reload();
                })
              }
              data-testid="standard-acknowledge"
            >
              {t('c1tAcknowledge')}
            </Button>
          ) : null
        }
        moreActions={
          <span style={cfRowStyle}>
            {inForce ? (
              <PrintVersion paper={data} version={inForce.version} />
            ) : null}
            {data.mayManage ? (
              <Button
                variant={inForce ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => {
                  act.start();
                  setIssuing(true);
                }}
                data-testid="standard-issue-open"
              >
                {issueLabel}
              </Button>
            ) : null}
          </span>
        }
        journey={[]}
        journeyLabels={null}
        alerts={<ActionStatus error={issuing ? null : act.error} />}
        tabs={[
          { key: 'text', label: t('c1tTabText'), count: null },
          {
            key: 'versions',
            label: t('c1tTabVersions'),
            count: data.versions.length,
          },
          ...(data.mayManage
            ? [{ key: 'readers', label: t('c1tColReaders'), count: null }]
            : []),
        ]}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={data.title}
      >
        {tab === 'versions' ? (
          <Versions paper={data} />
        ) : tab === 'readers' ? (
          <Readers key={inForce?.id} paperKey={data.key} />
        ) : (
          <PaperText paper={data} />
        )}
      </RecordPage>
      <SidePanel
        open={issuing}
        heading={issueLabel}
        closeLabel={t('commonClose')}
        onClose={() => setIssuing(false)}
        error={act.error}
        testId="standard-issue-panel"
      >
        {issuing ? (
          <IssueStandardsForm
            papers={[data]}
            approvers={inForce?.approvers}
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
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function PaperText({ paper }: { paper: Standard }) {
  const { t } = useLanguage();
  return (
    <div style={cfStackStyle}>
      {paper.inForce ? null : (
        <p style={cfLineStyle} data-testid="standard-not-issued">
          {t(paper.mayManage ? 'c1tNotIssuedManage' : 'c1tNotIssuedRead')}
        </p>
      )}
      {paper.differs.length > 0 ? (
        <section style={cfCardStyle} data-testid="standard-differs">
          <h2 style={cfHeadingStyle}>{t('c1tDiffers')}</h2>
          <ul style={differsStyle}>
            {paper.differs.map((line) => (
              <li key={line} style={cfLineStyle}>
                {line}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <iframe
        title={paper.title}
        // The paper is a page of its own, with nothing in it that runs.
        sandbox=""
        srcDoc={paper.page}
        style={paperStyle}
        data-testid="standard-text"
      />
    </div>
  );
}

function PrintVersion({
  paper,
  version,
}: {
  paper: Standard;
  version: number;
}) {
  const { t } = useLanguage();
  return (
    <StoredFileButton
      label={t('c1tPrint')}
      fileName={`${paper.title} ${versionText(version)}`}
      fetchFile={() => printStandard(paper.key, version)}
      testId={`standard-print-${version}`}
    />
  );
}

function Versions({ paper }: { paper: Standard }) {
  const { t, language } = useLanguage();
  if (paper.versions.length === 0)
    return (
      <EmptyState
        title={t('c1tVersionsEmpty')}
        description={t('c1tVersionsEmptyNext')}
      />
    );
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('c1tColVersion')}</Th>
          <Th>{t('c1tColIssuedOn')}</Th>
          <Th>{t('c1tApprovedName')}</Th>
          <Th>{t('c1tPrint')}</Th>
        </tr>
      </thead>
      <tbody>
        {paper.versions.map((v) => (
          <Tr key={v.id} data-standard-version={v.version}>
            <Td data-label={t('c1tColVersion')}>{versionText(v.version)}</Td>
            <Td data-label={t('c1tColIssuedOn')}>
              {formatDate(v.issuedOn, language)}
            </Td>
            <Td data-label={t('c1tApprovedName')}>
              {v.approvers.at(-1)?.name}
            </Td>
            <Td data-label={t('c1tPrint')}>
              <PrintVersion paper={paper} version={v.version} />
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function Readers({ paperKey }: { paperKey: string }) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getStandardReaders(paperKey), [paperKey]);
  const { data, failed, reload } = useMoneyData(
    fetcher,
    'c1tReadersLoadFailed',
  );
  if (!data)
    return failed ? (
      <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
    ) : (
      <SkeletonList label={t('commonLoading')} />
    );
  if (data.inForce === null || data.people.length === 0)
    return (
      <EmptyState
        title={t('c1tReadersEmpty')}
        description={t('c1tReadersEmptyNext')}
      />
    );
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('c1tColPerson')}</Th>
          <Th>{t('c1tColReadVersion')}</Th>
          <Th>{t('c1tColReadOn')}</Th>
          <Th>{t('c1tColState')}</Th>
        </tr>
      </thead>
      <tbody>
        {data.people.map((p) => (
          <Tr key={p.id} data-standard-reader={p.upToDate}>
            <Td data-label={t('c1tColPerson')}>{p.name}</Td>
            <Td data-label={t('c1tColReadVersion')}>
              {p.version === null ? '' : versionText(p.version)}
            </Td>
            <Td data-label={t('c1tColReadOn')}>
              {p.acknowledgedAt ? formatDate(p.acknowledgedAt, language) : ''}
            </Td>
            <Td data-label={t('c1tColState')}>
              <Badge tone={p.upToDate ? 'success' : 'warning'}>
                {t(
                  p.upToDate
                    ? 'c1tReaderDone'
                    : p.version === null
                      ? 'c1tReaderNever'
                      : 'c1tReaderOld',
                )}
              </Badge>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
