'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  listOperationWarnings,
  listScreeningCoverage,
  recordScreeningNotDoneReason,
  screenCustomerNow,
  type CoverageFilter,
  type CoveragePage,
  type CoverageRow,
  type OperationWarningPage,
} from '../../../lib/module15/module15-api';
import {
  listAgeSentences,
  listVersionText,
  operationConditionText,
  operationText,
} from '../../../lib/module15/wording';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextArea,
} from '../../../components/ui';
import { Ltr } from '../../../components/ui/Ltr';
import { Pagination } from '../../../components/ui/Pagination';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  CustomerNameSearch,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 15 part 0 item 3 — every customer is screened against the sanctions lists, with the
 * list generation and the date, or carries a written reason why not. This is the one list of
 * those who are not. And item 7 — the warnings recorded before an operation for a customer
 * whose screening was not valid; a warning never stopped the operation.
 *
 * ⛔ ONLY «فحص العقوبات» IS CLAIMED HERE (item 1). Nothing on this screen says a customer was
 * checked for anything else.
 *
 * The server filters, searches, counts and pages; pages are counted from ZERO.
 */

const PAGE_SIZE = 25;

type Tab = CoverageFilter | 'warnings';

const TAB_LABEL: Record<Tab, TranslationKey> = {
  unscreened: 'm15CovTabUnscreened',
  'no-reason': 'm15CovTabNoReason',
  all: 'm15CovTabAll',
  warnings: 'm15CovTabWarnings',
};

const EMPTY: Record<CoverageFilter, [TranslationKey, TranslationKey]> = {
  unscreened: ['m15CovUnscreenedEmpty', 'm15CovUnscreenedEmptyNext'],
  'no-reason': ['m15CovNoReasonEmpty', 'm15CovNoReasonEmptyNext'],
  all: ['m15CovAllEmpty', 'm15CovAllEmptyNext'],
};

/**
 * Where a warned record is opened. A policy has a screen of its own. An amendment and a refund
 * do not: both are read on the «endorsements» pane of the policy's opportunity file, which is
 * where the link goes (module 12 leftovers — the tab used to link policies alone).
 */
function recordHref(
  entityType: string,
  entityId: string,
  opportunityId: string | null | undefined,
): string | null {
  if (entityType === 'Policy') return `/policies/${entityId}`;
  if (
    (entityType === 'Endorsement' || entityType === 'Refund') &&
    opportunityId
  ) {
    return `/opportunities/${opportunityId}?pane=endorsements`;
  }
  return null;
}

export default function ScreeningCoveragePage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRead = hasPermission(user, 'sanctions.screen');
  const canWriteReason = canRead;
  const canScreen = hasPermission(user, 'screening.run');

  const [tab, setTab] = useState<Tab>('unscreened');
  const [page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [coverage, setCoverage] = useState<{
    filter: CoverageFilter;
    view: CoveragePage;
  } | null>(null);
  const [warnings, setWarnings] = useState<OperationWarningPage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(
    null,
  );
  const [screening, setScreening] = useState<string | null>(null);
  const [target, setTarget] = useState<CoverageRow | null>(null);
  const [reason, setReason] = useState('');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canRead) return;
    setListBusy(true);
    try {
      if (tab === 'warnings') {
        setWarnings(await listOperationWarnings({ page, pageSize: PAGE_SIZE }));
      } else {
        const view = await listScreeningCoverage({
          filter: tab,
          search: searchTerm || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        setCoverage({ filter: tab, view });
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'm15CovRefusalAct', ['sanctions.screen'])
          : actionErrorText(err, t, 'm15LoadError'),
      );
    } finally {
      setListBusy(false);
    }
  }, [canRead, tab, searchTerm, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm15CovRefusalAct', [
            'sanctions.screen',
          ])}
          data-testid="screening-coverage-refused"
        />
      </main>
    );
  }

  function openReason(row: CoverageRow) {
    setPanelError(null);
    setMessage(null);
    setRowError(null);
    setReason('');
    setTarget(row);
  }

  async function saveReason() {
    if (target === null) return;
    setBusy(true);
    setPanelError(null);
    try {
      await recordScreeningNotDoneReason(target.customer.id, reason.trim());
      // The answer is ONE row; the page on screen is a filter of many, so it is read again.
      await load();
      setTarget(null);
      setMessage(t('m15Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm15ActionError'));
    } finally {
      setBusy(false);
    }
  }

  async function screenNow(row: CoverageRow) {
    setScreening(row.customer.id);
    setRowError(null);
    setMessage(null);
    try {
      await screenCustomerNow(row.customer.id);
      await load();
      setMessage(t('m15CovScreenedNow'));
    } catch (err) {
      setRowError({
        id: row.customer.id,
        text: actionErrorText(err, t, 'm15ActionError'),
      });
    } finally {
      setScreening(null);
    }
  }

  // A page belongs to the tab on screen only once ITS answer has arrived.
  const shown =
    tab !== 'warnings' && coverage !== null && coverage.filter === tab
      ? coverage.view
      : null;
  const summary = coverage?.view?.summary ?? null;

  const coverageBody =
    shown === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : (shown.items ?? []).length === 0 && searchTerm ? (
      <EmptyState
        title={t('commonNoMatches')}
        data-testid="screening-coverage-no-match"
      />
    ) : (shown.items ?? []).length === 0 ? (
      <EmptyState
        title={t(EMPTY[tab as CoverageFilter][0])}
        description={t(EMPTY[tab as CoverageFilter][1])}
        data-testid="screening-coverage-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="screening-coverage-list">
        {(shown.items ?? []).map((row) => {
          const ageLines = listAgeSentences(t, row.listAge);
          return (
            <li
              key={row.customer.id}
              style={cfCardStyle}
              data-coverage-row={row.customer.id}
              data-screened={row.screened ? 'yes' : 'no'}
            >
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>
                  <Link href={`/customers/${row.customer.id}?pane=kyc`}>
                    <bdi>{row.customer.name}</bdi>
                  </Link>
                </h3>
                <Badge tone={row.screened ? 'success' : 'warning'}>
                  {t(
                    row.screened
                      ? 'm15CovBadgeScreened'
                      : 'm15CovBadgeNotScreened',
                  )}
                </Badge>
                {!row.screened && row.reason ? (
                  <Badge tone="neutral">{t('m15CovBadgeReason')}</Badge>
                ) : null}
              </div>
              {row.screened ? (
                <p style={cfLineStyle} data-coverage-screened-at="">
                  {t('m15CovScreenedOn', {
                    التاريخ: row.lastScreenedAt
                      ? formatDate(row.lastScreenedAt, language)
                      : t('m15NotRecorded'),
                  })}
                  {' · '}
                  {t('m15CovDataset')}{' '}
                  {row.datasetVersion
                    ? /* Module 12 leftovers — the list's name and date, never its raw label. */
                      (listVersionText(t, language, row.datasetVersion) ?? (
                        <Ltr>{row.datasetVersion}</Ltr>
                      ))
                    : t('m15NotRecorded')}
                </p>
              ) : (
                <p style={cfLineStyle}>
                  {t(
                    row.attemptedWithoutAList
                      ? 'm15CovAttemptedNoList'
                      : 'm15CovNeverScreened',
                  )}
                </p>
              )}
              {ageLines.map((line) => (
                <p
                  key={line.source}
                  style={cfQuietStyle}
                  data-list-age={line.state}
                  data-list-source={line.source}
                >
                  {line.text}
                </p>
              ))}
              {row.kycRecordId === null ? (
                <p style={cfQuietStyle} data-coverage-no-file="">
                  {t('m15CovNoFile')}
                </p>
              ) : null}
              {!row.screened ? (
                row.reason ? (
                  <div data-coverage-reason="">
                    <p style={cfLineStyle}>
                      {t('m15CovReasonLine', { السبب: row.reason.text })}
                    </p>
                    <p style={cfQuietStyle}>
                      {t('m15CovReasonBy', {
                        الاسم: row.reason.recordedBy ?? t('m15NotRecorded'),
                        التاريخ: formatDate(row.reason.recordedAt, language),
                      })}
                    </p>
                  </div>
                ) : (
                  <p style={cfQuietStyle} data-coverage-no-reason="">
                    {t('m15CovNoReason')}
                  </p>
                )
              ) : null}
              {canWriteReason || canScreen ? (
                <div style={cfRowStyle}>
                  {canWriteReason && !row.screened ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openReason(row)}
                      data-testid={`coverage-reason-${row.customer.id}`}
                    >
                      {t('m15CovAddReason')}
                    </Button>
                  ) : null}
                  {canScreen ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={screening === row.customer.id}
                      onClick={() => void screenNow(row)}
                      data-testid={`coverage-screen-${row.customer.id}`}
                    >
                      {t('m15CovScreenNow')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {rowError?.id === row.customer.id ? (
                <Note
                  tone="warning"
                  role="alert"
                  data-testid={`coverage-row-error-${row.customer.id}`}
                >
                  {rowError.text}
                </Note>
              ) : null}
            </li>
          );
        })}
      </ul>
    );

  const warningsBody =
    warnings === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : (warnings.items ?? []).length === 0 ? (
      <EmptyState
        title={t('m15WarnEmpty')}
        description={t('m15WarnEmptyNext')}
        data-testid="operation-warnings-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="operation-warnings-list">
        {(warnings.items ?? []).map((w) => {
          const href = recordHref(w.entityType, w.entityId, w.opportunityId);
          return (
            <li key={w.id} style={cfCardStyle} data-operation-warning={w.id}>
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>
                  {operationText(t, w.operation)}
                  {' — '}
                  <Link href={`/customers/${w.customer.id}?pane=kyc`}>
                    <bdi>{w.customer.name}</bdi>
                  </Link>
                </h3>
                {href ? (
                  <Link href={href} data-warning-record="">
                    {t('m15WarnOpenRecord')}
                  </Link>
                ) : null}
              </div>
              <p style={cfQuietStyle}>{t('m15WarnWhat')}</p>
              <ul style={cfListStyle}>
                {(w.conditions ?? []).map((condition) => (
                  <li
                    key={condition}
                    style={cfLineStyle}
                    data-warning-condition={condition}
                  >
                    {operationConditionText(t, condition)}
                  </li>
                ))}
              </ul>
              {/* Module 12 leftovers — what the employee wrote before going on. */}
              <p style={cfLineStyle} data-warning-reason="">
                {w.reason
                  ? t('m12lWarnReason', { السبب: w.reason })
                  : t('m12lWarnNoReason')}
              </p>
              <p style={cfQuietStyle}>
                {t('m15WarnBy', {
                  الاسم: w.recordedBy ?? t('m15NotRecorded'),
                  التاريخ: formatDateTime(w.recordedAt, language),
                })}
              </p>
            </li>
          );
        })}
      </ul>
    );

  const pager = tab === 'warnings' ? warnings : shown;

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m15CovHeading')}
        description={t('m15CovIntro')}
        tabs={(['unscreened', 'no-reason', 'all', 'warnings'] as const).map(
          (key) => ({
            key,
            label: t(TAB_LABEL[key]),
            count:
              summary === null
                ? null
                : key === 'unscreened'
                  ? summary.unscreened
                  : key === 'no-reason'
                    ? summary.unscreenedNoReason
                    : key === 'all'
                      ? summary.customers
                      : null,
          }),
        )}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setRowError(null);
          setPage(0);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m15CovHeading')}
        data-testid="screening-coverage"
      >
        <div style={brPanelStackStyle} data-testid="screening-coverage-body">
          {summary !== null && tab !== 'warnings' ? (
            <Note tone="neutral" data-testid="screening-coverage-summary">
              {t('m15CovSummary', {
                العملاء: summary.customers,
                المتروكون: summary.unscreened,
                بلاسبب: summary.unscreenedNoReason,
              })}
            </Note>
          ) : null}
          {tab === 'warnings' ? (
            <Note tone="info">{t('m15WarnIntro')}</Note>
          ) : null}
          {message ? (
            <Note
              tone="info"
              role="status"
              data-testid="screening-coverage-message"
            >
              {message}
            </Note>
          ) : null}
          {tab !== 'warnings' && !loadError ? (
            <CustomerNameSearch
              onSearch={(term) => {
                setPage(0);
                setSearchTerm(term);
              }}
              testId="screening-coverage-search"
            />
          ) : null}
          {pager !== null && !loadError ? (
            <Pagination
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={setPage}
              busy={listBusy}
              placement="above"
            />
          ) : null}
          {loadError ? (
            <ErrorState
              title={loadError}
              data-testid="screening-coverage-error"
            />
          ) : tab === 'warnings' ? (
            warningsBody
          ) : (
            coverageBody
          )}
        </div>
      </SettingsPage>

      <SidePanel
        open={target !== null}
        heading={withoutPlusSign(t('m15CovAddReason'))}
        closeLabel={t('commonClose')}
        onClose={() => setTarget(null)}
        testId="coverage-reason-panel"
        error={panelError}
      >
        {target ? (
          <Form
            labels={{ reason: t('m15CovReasonLabel') }}
            style={cfFormStyle}
            onValidSubmit={() => void saveReason()}
          >
            <p style={cfLineStyle}>
              <bdi>{target.customer.name}</bdi>
            </p>
            <Field
              label={t('m15CovReasonLabel')}
              name="reason"
              hint={t('m15CovReasonHint')}
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="reason"
                  dir="auto"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="coverage-reason-box"
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="coverage-reason-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </main>
  );
}
