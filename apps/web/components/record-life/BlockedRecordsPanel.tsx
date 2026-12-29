'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import {
  listBlockedRecords,
  openBlockedRecord,
  recordCustomerReturn,
  refreshBlockedRecords,
  type BlockedRecord,
  type BlockedRecordPage,
} from '../../lib/record-life/blocked-records-api';
import {
  ARCHIVE_BASIS_LABEL,
  ARCHIVE_BASIS_MEANING,
} from '../../lib/pdpl/archive-basis-words';
import {
  listArchiveRetrievalBases,
  type ArchiveRetrievalBasisDefinition,
} from '../../lib/pdpl/retention-disposal-api';
import { canReachHref } from '../app/destinations';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import {
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  useAct,
} from '../employee/staff-form';
import { CustomerLine } from './customer-line';

/*
 * MODULE 11 item 4 — the files whose relationship ended. They left every list, search and daily work;
 * here they are read as names, and one is opened for one day by whoever holds the code, with a written
 * reason that nobody can edit.
 */

const PAGE_SIZE = 25;

type Panel = { act: 'open' | 'return'; record: BlockedRecord };

export function BlockedRecordsPanel() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<BlockedRecordPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, setError, run } = useAct('rdActionError');
  const opensFiles = canReachHref(user, '/customers');

  // Only the newest question may answer: an earlier one can arrive after it.
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = (asked.current += 1);
    try {
      const answer = await listBlockedRecords({
        page,
        pageSize: PAGE_SIZE,
        search,
      });
      if (mine !== asked.current) return;
      setList(answer);
      setFailed(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setList(null);
      setFailed(actionErrorText(err, t, 'm11BlockedLoadError'));
    }
  }, [page, search, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  useEffect(() => {
    const wait = setTimeout(() => {
      setSearch(typed.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(wait);
  }, [typed]);

  function show(next: Panel) {
    setError(null);
    setDone(null);
    setPanel(next);
  }

  /** The nightly writing of this list, asked for now. The list is read again after it. */
  function refresh() {
    setDone(null);
    void run(async () => {
      const { blocked } = await refreshBlockedRecords();
      setDone(
        t('m18aBlockedRefreshed', { العدد: formatNumber(blocked, language) }),
      );
      await load();
    });
  }

  return (
    <Card title={t('m11BlockedHeading')} description={t('m11BlockedIntro')}>
      <div style={cfStackStyle} data-testid="blocked-records">
        {done ? (
          <Note role="status" data-testid="blocked-done">
            {done}
          </Note>
        ) : null}
        <div style={cfRowStyle}>
          <Button
            size="sm"
            loading={busy && panel === null}
            onClick={refresh}
            data-testid="blocked-refresh"
          >
            {t('m18aBlockedRefresh')}
          </Button>
          <span style={cfQuietStyle}>{t('m18aBlockedRefreshHint')}</span>
        </div>
        {error && panel === null ? <ErrorState title={error} /> : null}
        <Field label={t('m11BlockedSearch')}>
          {(props) => (
            <TextInput
              {...props}
              type="search"
              dir="auto"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              data-testid="blocked-search"
            />
          )}
        </Field>
        {failed ? (
          <ErrorState title={failed} />
        ) : list === null ? (
          <SkeletonList rows={4} label={t('rdLoading')} />
        ) : list.items.length === 0 ? (
          <EmptyState
            title={t(search ? 'm11BlockedNoMatch' : 'm11BlockedNone')}
            description={t(
              search ? 'm11BlockedNoMatchNext' : 'm11BlockedNoneNext',
            )}
            data-testid="blocked-none"
          />
        ) : (
          <>
            <p style={cfQuietStyle}>
              {t('m11BlockedCount', {
                العدد: formatNumber(list.total, language),
              })}
            </p>
            <Table data-testid="blocked-table" data-pipeline-table="">
              <thead>
                <tr>
                  <Th>{t('m11ColCustomer')}</Th>
                  <Th>{t('m11ColBlockedOn')}</Th>
                  <Th>{t('m11ColAction')}</Th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((r) => (
                  <Tr key={r.customerId} data-blocked={r.customerNumber}>
                    <Td data-cell-label={t('m11ColCustomer')}>
                      <CustomerLine
                        number={r.customerNumber}
                        name={r.customerName}
                      />
                    </Td>
                    <Td data-cell-label={t('m11ColBlockedOn')}>
                      {r.blockedOn ? formatDate(r.blockedOn, language) : '—'}
                    </Td>
                    <Td data-cell-label="">
                      {r.identityErasedOn ? (
                        <Badge tone="neutral">
                          {t('m11ErasedOn', {
                            التاريخ: formatDate(r.identityErasedOn, language),
                          })}
                        </Badge>
                      ) : (
                        <div style={cfRowStyle}>
                          {r.openedByYouToday ? (
                            opensFiles ? (
                              <Link href={`/customers/${r.customerId}`}>
                                {t('m11GoToFile')}
                              </Link>
                            ) : (
                              <Badge tone="info">{t('m11OpenedToday')}</Badge>
                            )
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => show({ act: 'open', record: r })}
                              data-testid={`open-blocked-${r.customerNumber}`}
                            >
                              {t('m11OpenFile')}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => show({ act: 'return', record: r })}
                            data-testid={`return-blocked-${r.customerNumber}`}
                          >
                            {t('m11CameBack')}
                          </Button>
                        </div>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={list.page}
              pageSize={list.pageSize}
              total={list.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <SidePanel
        open={panel !== null}
        heading={t(
          panel?.act === 'return' ? 'm11CameBackHeading' : 'm11OpenHeading',
        )}
        closeLabel={t('commonClose')}
        onClose={() => {
          setPanel(null);
          // A refusal said inside the panel is not said again over the list once the panel is shut.
          setError(null);
        }}
        error={error}
        testId="blocked-panel"
      >
        {panel === null ? null : panel.act === 'open' ? (
          <OpenForm
            key={panel.record.customerId}
            record={panel.record}
            busy={busy}
            onSubmit={(body) =>
              run(async () => {
                await openBlockedRecord(panel.record.customerId, body);
                setPanel(null);
                setDone(
                  t('m11OpenedDone', {
                    الرقم: ltrIsolate(String(panel.record.customerNumber)),
                  }),
                );
                await load();
              })
            }
          />
        ) : (
          <ReturnForm
            key={panel.record.customerId}
            record={panel.record}
            busy={busy}
            onSubmit={(reason) =>
              run(async () => {
                await recordCustomerReturn(panel.record.customerId, reason);
                setPanel(null);
                setDone(
                  t('m11CameBackDone', {
                    الرقم: ltrIsolate(String(panel.record.customerNumber)),
                  }),
                );
                await load();
              })
            }
          />
        )}
      </SidePanel>
    </Card>
  );
}

function OpenForm({
  record,
  busy,
  onSubmit,
}: {
  record: BlockedRecord;
  busy: boolean;
  onSubmit: (body: { basis: string; reason: string }) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [bases, setBases] = useState<ArchiveRetrievalBasisDefinition[] | null>(
    null,
  );
  const [failed, setFailed] = useState<string | null>(null);
  const [basis, setBasis] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => {
    listArchiveRetrievalBases()
      .then(setBases)
      .catch((err: unknown) =>
        setFailed(actionErrorText(err, t, 'm11BlockedLoadError')),
      );
  }, [t]);
  const meaning = basis === '' ? undefined : ARCHIVE_BASIS_MEANING[basis];

  if (failed) return <ErrorState title={failed} />;
  if (bases === null) return <SkeletonList rows={3} label={t('rdLoading')} />;
  return (
    <Form
      labels={{ basis: t('m11OpenBasis'), reason: t('m11ReasonLabel') }}
      onValidSubmit={(e) => {
        e.preventDefault();
        void onSubmit({ basis, reason: reason.trim() });
      }}
      style={cfStackStyle}
    >
      <p style={cfLineStyle}>
        <CustomerLine
          number={record.customerNumber}
          name={record.customerName}
        />
      </p>
      <p style={cfQuietStyle}>{t('m11OpenIntro')}</p>
      <ChoiceField
        label={t('m11OpenBasis')}
        name="basis"
        required
        value={basis}
        onChange={setBasis}
        options={bases.map((b) => {
          const word = ARCHIVE_BASIS_LABEL[b.basis];
          return { value: b.basis, label: word ? t(word) : b.basis };
        })}
        emptyLabel={t('m11Choose')}
        testId="open-blocked-basis"
      />
      {meaning ? (
        <Note tone="neutral" data-testid="open-blocked-meaning">
          {t(meaning.write)} {t(meaning.example)}
        </Note>
      ) : null}
      <NoteField
        label={t('m11ReasonLabel')}
        hint={t('m11ReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="open-blocked-reason"
      />
      <PanelSubmit
        label={t('m11OpenFile')}
        busy={busy}
        testId="open-blocked-submit"
      />
    </Form>
  );
}

function ReturnForm({
  record,
  busy,
  onSubmit,
}: {
  record: BlockedRecord;
  busy: boolean;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m11ReasonLabel') }}
      onValidSubmit={(e) => {
        e.preventDefault();
        void onSubmit(reason.trim());
      }}
      style={cfStackStyle}
    >
      <p style={cfLineStyle}>
        <CustomerLine
          number={record.customerNumber}
          name={record.customerName}
        />
      </p>
      <p style={cfQuietStyle}>{t('m11CameBackIntro')}</p>
      <NoteField
        label={t('m11ReasonLabel')}
        hint={t('m11ReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="return-blocked-reason"
      />
      <PanelSubmit
        label={t('m11CameBack')}
        busy={busy}
        testId="return-blocked-submit"
      />
    </Form>
  );
}
