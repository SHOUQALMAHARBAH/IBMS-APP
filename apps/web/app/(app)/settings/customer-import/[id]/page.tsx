'use client';

/*
 * MODULE 3 items 10 and 11 — what happened to one imported file.
 *
 * ⛔ BOTH NUMBERS, ALWAYS: how many rows landed and how many were refused stand first on the page,
 * and there is no word of success beside them. Every refused row is named by its sheet, its line in
 * the file and every reason at once.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';

import { usePublishRecordTrail } from '../../../../../components/app/record-trail';
import { BroughtInPolicies } from '../../../../../components/customer/BroughtInPolicies';
import { CorrectImportRow } from '../../../../../components/customer/CorrectImportRow';
import {
  importActsStyle,
  importHeadlineStyle,
  importLineStyle,
  importQuietStyle,
  importReasonsStyle,
  importRowCardStyle,
  importRowListStyle,
  importRowNameStyle,
  importRowTextStyle,
  importStackStyle,
} from '../../../../../components/customer/customer-import-report.styles';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';
import { RecordPage } from '../../../../../components/templates';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../../../../../components/ui';
import { Pagination } from '../../../../../components/ui/Pagination';
import { ConfirmDialog } from '../../../../../components/ui/ConfirmDialog';
import type { Paginated } from '../../../../../lib/api/paginated';
import { ApiError } from '../../../../../lib/auth/api-client';
import { useAuth } from '../../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../../lib/auth/permissions';
import { missingFieldsInWords } from '../../../../../lib/customer/file-fields';
import {
  downloadRefusedRows,
  dropImportRow,
  getImportBatch,
  IMPORT_ROW_GROUPS,
  listImportRows,
  type ImportBatchReport,
  type ImportRowGroup,
  type ImportRowView,
  type TwoWords,
} from '../../../../../lib/customer/legacy-import-api';
import { saveBlob } from '../../../../../lib/download-blob';
import { actionErrorText } from '../../../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../../../lib/i18n/format';
import { useLanguage } from '../../../../../lib/i18n/language-context';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../../lib/i18n/translations';

const PAGE_SIZE = 25;
/** How often the report is read again while its file is still going in. */
const POLL_MS = 2000;

const GROUP: Readonly<
  Record<
    ImportRowGroup,
    {
      tab: TranslationKey;
      about: TranslationKey;
      none: TranslationKey;
      count: (report: ImportBatchReport) => number;
    }
  >
> = {
  REFUSED: {
    tab: 'm3ImpTabRefused',
    about: 'm3ImpAboutRefused',
    none: 'm3ImpNoneRefused',
    count: (r) => r.refused,
  },
  INCOMPLETE: {
    tab: 'm3ImpTabIncomplete',
    about: 'm3ImpAboutIncomplete',
    none: 'm3ImpNoneIncomplete',
    count: (r) => r.incomplete,
  },
  NEEDS_EMPLOYEE: {
    tab: 'm3ImpTabEmployee',
    about: 'm3ImpAboutEmployee',
    none: 'm3ImpNoneEmployee',
    count: (r) => r.needsEmployee,
  },
  REVIEW: {
    tab: 'm3ImpTabReview',
    about: 'm3ImpAboutReview',
    none: 'm3ImpNoneReview',
    count: (r) => r.review,
  },
  POLICIES: {
    tab: 'm3ImpTabPolicies',
    about: 'm3ImpAboutPolicies',
    none: 'm3ImpNonePolicies',
    count: (r) => r.policiesRead,
  },
};

const RESOLUTION: Readonly<
  Record<
    NonNullable<ImportRowView['resolution']>,
    { word: TranslationKey; tone: 'success' | 'neutral' }
  >
> = {
  CORRECTED: { word: 'm3ImpCorrected', tone: 'success' },
  REUPLOADED: { word: 'm3ImpReturned', tone: 'neutral' },
  DROPPED: { word: 'm3ImpDropped', tone: 'neutral' },
};

/** The two tabs whose rows did not come in. */
const isRefused = (group: ImportRowGroup) =>
  group === 'REFUSED' || group === 'POLICIES';

export default function CustomerImportReportPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canImport = hasPermission(user, 'customer.bulk-import');
  const holdsCorrect = hasPermission(user, 'customer-import.correct');
  const mayWriteCustomer =
    hasPermission(user, 'customer.create') ||
    hasPermission(user, 'customer.update');
  const canCorrect = holdsCorrect && mayWriteCustomer;
  // Whoever answers for the policies of a file opens that tab alone: a refused row is not theirs to read.
  const readsRows = canImport || holdsCorrect;
  const canRead = readsRows || hasPermission(user, 'policy.check');
  const canOpenCustomer = hasPermission(user, 'customer.360-view.read');

  const [report, setReport] = useState<ImportBatchReport | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const asked = useSearchParams().get('group');
  const [group, setGroup] = useState<ImportRowGroup>(() =>
    !readsRows || asked === 'POLICIES' ? 'POLICIES' : 'REFUSED',
  );
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Paginated<ImportRowView> | null>(null);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<ImportRowView | null>(null);
  const [dropping, setDropping] = useState<ImportRowView | null>(null);
  const [busy, setBusy] = useState(false);

  usePublishRecordTrail([
    { label: t('impHeading'), href: '/settings/customer-import' },
    ...(report ? [{ label: report.fileName }] : []),
  ]);

  const lastRead = useRef(0);
  const loadReport = useCallback(async () => {
    if (!canRead) return;
    try {
      setReport(await getImportBatch(id));
      setReportError(null);
    } catch (err) {
      setReportError(
        err instanceof ApiError && err.status === 404
          ? t('m3ImpReportMissing')
          : actionErrorText(err, t, 'm3ImpReportError'),
      );
    }
  }, [canRead, id, t]);

  const loadRows = useCallback(async () => {
    if (!readsRows) return;
    // Two quick presses on two tabs: only the last one asked for may be drawn.
    const asked = ++lastRead.current;
    try {
      const answer = await listImportRows(id, group, page, PAGE_SIZE);
      if (asked !== lastRead.current) return;
      setRows(answer);
      setRowsError(null);
    } catch (err) {
      if (asked === lastRead.current)
        setRowsError(actionErrorText(err, t, 'm3ImpReportError'));
    }
  }, [readsRows, id, group, page, t]);

  useEffect(() => {
    void (async () => {
      await loadReport();
    })();
  }, [loadReport]);
  useEffect(() => {
    void (async () => {
      await loadRows();
    })();
  }, [loadRows]);

  // The file goes in on the server while this page is open; both lists follow it until it ends.
  const running = report?.state === 'RUNNING';
  useEffect(() => {
    if (!running) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const again = () => {
      timer = setTimeout(() => {
        void (async () => {
          await loadReport();
          await loadRows();
          if (!gone) again();
        })();
      }, POLL_MS);
    };
    again();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [running, loadReport, loadRows]);

  if (!user) return null;
  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm3ImpAct', [
            'customer.bulk-import',
            'customer-import.correct',
            'policy.check',
          ])}
        />
      </main>
    );
  }
  if (reportError) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={reportError}
          action={
            <Link href="/settings/customer-import">{t('m3ImpBack')}</Link>
          }
        />
      </main>
    );
  }
  if (report === null) {
    return (
      <main style={pageStackStyle}>
        <SkeletonList rows={5} label={t('commonLoading')} />
      </main>
    );
  }

  const n = (value: number) => formatNumber(value, language);
  const words = (two: TwoWords) => (language === 'AR' ? two.ar : two.en);
  const nameOf = (row: ImportRowView) =>
    row.customer?.legalName ??
    row.rowName ??
    t(row.resolution === 'DROPPED' ? 'm3ImpNameGone' : 'm3ImpNoName');

  function choose(next: string) {
    setGroup(next as ImportRowGroup);
    setPage(0);
    setRows(null);
    setMessage(null);
    setActError(null);
  }

  async function decided(sentence: string) {
    setCorrecting(null);
    setDropping(null);
    setActError(null);
    setMessage(sentence);
    // Each keeps its own failure, so one that does not arrive leaves the other on the screen.
    await loadReport();
    await loadRows();
  }

  async function takeRefused() {
    setActError(null);
    setBusy(true);
    try {
      saveBlob(await downloadRefusedRows(id), t('m3ImpRefusedFile'));
    } catch (err) {
      setActError(actionErrorText(err, t, 'm3ImpDownloadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function drop(row: ImportRowView) {
    setBusy(true);
    try {
      await dropImportRow(row.id);
      await decided(t('m3ImpDropDone'));
    } catch (err) {
      setDropping(null);
      setMessage(null);
      setActError(actionErrorText(err, t, 'm3ImpCorrectFailed'));
      await loadRows();
    } finally {
      setBusy(false);
    }
  }

  const badge = (row: ImportRowView) => {
    if (row.resolution !== null) {
      const { word, tone } = RESOLUTION[row.resolution];
      return <Badge tone={tone}>{t(word)}</Badge>;
    }
    if (row.deletedAt !== null) {
      return (
        <Badge tone="neutral">
          {t('m11ImpRowDeleted', {
            التاريخ: formatDate(row.deletedAt, language),
          })}
        </Badge>
      );
    }
    if (group === 'INCOMPLETE' && row.settled) {
      return <Badge tone="success">{t('m3ImpNowComplete')}</Badge>;
    }
    if (group === 'NEEDS_EMPLOYEE' && row.withEmployee) {
      return (
        <Badge tone={row.settled ? 'success' : 'warning'}>
          {t(row.settled ? 'm3ImpMoved' : 'm3ImpWith', {
            name: row.withEmployee,
          })}
        </Badge>
      );
    }
    return null;
  };

  const { about, none } = GROUP[group];
  const read = report.imported + report.refused;
  const allRead = read === report.totalDataRows;

  return (
    <main style={pageStackStyle}>
      <RecordPage
        data-import-report={report.id}
        monogram={n(report.totalDataRows)}
        name={report.fileName}
        status={
          report.state === 'RUNNING'
            ? { label: t('m3ImpRunning'), tone: 'info' }
            : report.state === 'STOPPED'
              ? { label: t('m3ImpStopped'), tone: 'danger' }
              : report.waiting > 0
                ? {
                    label: t('m3ImpWaiting', { count: n(report.waiting) }),
                    tone: 'warning',
                  }
                : {
                    label: t(
                      report.refused === 0 ? 'm3ImpAllIn' : 'm3ImpNoneWaiting',
                    ),
                    tone: 'success',
                  }
        }
        facts={[
          { label: t('m3ImpBy'), value: report.importedBy ?? '—' },
          {
            label: t('m3ImpOn'),
            value: formatDate(report.startedAt, language),
          },
          { label: t('m3ImpPoliciesRead'), value: n(report.policiesRead) },
        ]}
        primaryAction={
          report.waiting > 0 && !running && readsRows ? (
            <Button
              variant={canCorrect ? 'secondary' : 'primary'}
              onClick={() => void takeRefused()}
              disabled={busy}
              data-testid="import-download-refused"
            >
              {t('m3ImpDownloadRefused')}
            </Button>
          ) : null
        }
        moreActions={null}
        journey={[]}
        journeyLabels={null}
        alerts={
          <Note
            tone={
              report.state === 'STOPPED' || report.refused > 0
                ? 'warning'
                : 'info'
            }
            role="status"
          >
            {report.state === 'RUNNING' ? (
              <p style={importHeadlineStyle} data-testid="import-progress">
                {t(allRead ? 'm3ImpChecking' : 'm3ImpReading', {
                  read: n(read),
                  total: n(report.totalDataRows),
                  screened: n(report.screened),
                })}
              </p>
            ) : (
              <p style={importHeadlineStyle} data-testid="import-headline">
                {t('m3ImpHeadline', {
                  imported: n(report.imported),
                  total: n(report.totalDataRows),
                  refused: n(report.refused),
                })}
              </p>
            )}
            {report.state === 'FINISHED' ? null : (
              <p style={importLineStyle}>
                {t(
                  report.state === 'RUNNING'
                    ? 'm3ImpRunningNote'
                    : 'm3ImpStoppedNote',
                )}
              </p>
            )}
            {report.refused > 0 ? (
              <p style={importLineStyle} data-testid="import-after">
                {t('m3ImpAfter', {
                  corrected: n(report.corrected),
                  returned: n(report.returned),
                  dropped: n(report.dropped),
                  waiting: n(report.customersWaiting),
                })}
              </p>
            ) : null}
            {report.waiting > 0 ? (
              <p style={importLineStyle} data-testid="import-deletes-from">
                {t('m11ImpDeletesFrom', {
                  التاريخ: formatDate(report.deletesFrom, language),
                })}
              </p>
            ) : null}
            {report.deleted > 0 ? (
              <p style={importLineStyle} data-testid="import-deleted">
                {t('m11ImpDeleted', { العدد: n(report.deleted) })}
              </p>
            ) : null}
          </Note>
        }
        tabs={IMPORT_ROW_GROUPS.filter(
          (key) => readsRows || key === 'POLICIES',
        ).map((key) => ({
          key,
          label: t(GROUP[key].tab),
          count: GROUP[key].count(report),
        }))}
        activeTab={group}
        onSelectTab={choose}
        tabStripLabel={t('m3ImpTabs')}
      >
        <div style={importStackStyle} data-import-group={group}>
          {actError ? <ErrorState title={actError} /> : null}
          {message ? (
            <Note tone="info" role="status" data-testid="import-message">
              {message}
            </Note>
          ) : null}
          {group === 'POLICIES' ? (
            <BroughtInPolicies
              batchId={id}
              reading={report.policiesWithErrors + report.waiting}
              running={running}
            />
          ) : null}
          {group === 'POLICIES' && readsRows ? (
            <h2 style={importRowNameStyle}>{t('c2BiErrors')}</h2>
          ) : null}
          {readsRows ? (
            <p style={importLineStyle}>
              {t(
                isRefused(group) && !canCorrect
                  ? 'm3ImpAboutRefusedReader'
                  : about,
              )}
            </p>
          ) : null}
          {isRefused(group) && holdsCorrect && !mayWriteCustomer ? (
            <p style={importQuietStyle} data-permission-refusal>
              {permissionRefusal(t, 'm3ImpCorrectAct', 'customer.create')}
            </p>
          ) : null}
          {!readsRows ? null : rowsError ? (
            <ErrorState title={rowsError} />
          ) : rows === null ? (
            <SkeletonList rows={4} label={t('commonLoading')} />
          ) : (rows.items ?? []).length === 0 ? (
            <EmptyState title={t(running ? 'm3ImpRunning' : none)} />
          ) : (
            <>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={rows.total}
                onPageChange={setPage}
                placement="above"
              />
              <ul style={importRowListStyle}>
                {rows.items.map((row) => (
                  <li
                    key={row.id}
                    style={importRowCardStyle}
                    data-import-row={row.lineNumber}
                  >
                    <div style={importRowTextStyle}>
                      <h2 style={importRowNameStyle}>
                        {row.customer?.mayOpen && canOpenCustomer ? (
                          <Link href={`/customers/${row.customer.id}`}>
                            <bdi>{nameOf(row)}</bdi>
                          </Link>
                        ) : (
                          <bdi>{nameOf(row)}</bdi>
                        )}
                      </h2>
                      {row.sheet ? (
                        <p style={importQuietStyle}>
                          {t('m3ImpRowAt', {
                            sheet: words(row.sheet),
                            line: n(row.lineNumber),
                          })}
                        </p>
                      ) : null}
                      {row.reasons.length > 0 ? (
                        <ul style={importReasonsStyle} data-import-reasons>
                          {row.reasons.map((reason) => (
                            <li key={reason.ar}>{words(reason)}</li>
                          ))}
                        </ul>
                      ) : null}
                      {row.missing.length > 0 ? (
                        <p style={importLineStyle}>
                          {t('m3ImpLacks', {
                            fields: missingFieldsInWords(
                              row.missing,
                              t,
                              row.missingKind ?? undefined,
                            ),
                          })}
                        </p>
                      ) : null}
                    </div>
                    <div style={importActsStyle}>
                      {badge(row)}
                      {canCorrect && row.correctable ? (
                        <>
                          <Button
                            onClick={() => {
                              setMessage(null);
                              setCorrecting(row);
                            }}
                            data-testid="import-correct"
                          >
                            {t('m3ImpCorrect')}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setMessage(null);
                              setDropping(row);
                            }}
                            data-testid="import-drop"
                          >
                            {t('m3ImpDrop')}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </RecordPage>
      {correcting ? (
        <CorrectImportRow
          key={correcting.id}
          rowId={correcting.id}
          name={nameOf(correcting)}
          onClose={() => {
            setCorrecting(null);
            // What was still wrong was saved with the row.
            void loadRows();
          }}
          onLanded={(name) => void decided(t('m3ImpCorrectDone', { name }))}
        />
      ) : null}
      <ConfirmDialog
        open={dropping !== null}
        heading={t('m3ImpDropHeading')}
        body={t('m3ImpDropBody', { name: dropping ? nameOf(dropping) : '' })}
        irreversibleNote={t('commonIrreversible')}
        confirmLabel={t('m3ImpDrop')}
        cancelLabel={t('commonCancel')}
        busy={busy}
        onConfirm={() => {
          if (dropping) void drop(dropping);
        }}
        onCancel={() => setDropping(null)}
        testId="import-drop-confirm"
      />
    </main>
  );
}
