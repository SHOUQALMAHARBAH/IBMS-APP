'use client';

import { useCallback, useState } from 'react';
import { askReversal, getEntry, type Entry } from '../../lib/ledger/ledger-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import {
  formatDate,
  formatDateTimeToMinute,
  formatMoney,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import {
  Button,
  DateField,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import {
  AccountLink,
  entryNumberText,
  EntryWhat,
  partLabel,
  PartyLines,
} from './shared';

/** One entry, whole: its lines, what it is of, who wrote it, and the request to reverse it. */
export function EntryPanel({
  entryId,
  canPrepare,
  onClose,
}: {
  entryId: string | null;
  canPrepare: boolean;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const act = useMoneyAct('m14sFailed');
  return (
    <>
      <SidePanel
        open={entryId !== null}
        heading={t('m14sEntryTitle')}
        closeLabel={t('commonClose')}
        onClose={() => {
          act.start();
          onClose();
        }}
        error={act.error}
        testId="ledger-entry-panel"
      >
        {entryId === null ? null : (
          <EntryDetail
            key={entryId}
            entryId={entryId}
            canPrepare={canPrepare}
            busy={act.busy}
            onAsk={(input, done) =>
              void act.run(async () => {
                await askReversal(entryId, input);
                done();
                act.say(t('m14sReversalAsked'));
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </>
  );
}

function EntryDetail({
  entryId,
  canPrepare,
  busy,
  onAsk,
}: {
  entryId: string;
  canPrepare: boolean;
  busy: boolean;
  onAsk: (
    input: { entryDate: string; reason: string },
    done: () => void,
  ) => void;
}) {
  const { t, language } = useLanguage();
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState(false);
  const [entryDate, setEntryDate] = useState('');
  const [reason, setReason] = useState('');
  const fetcher = useCallback(() => getEntry(entryId), [entryId]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  return (
    <div style={cfStackStyle} data-testid="ledger-entry">
      <h3 style={cfHeadingStyle}>{entryNumberText(data, t)}</h3>
      <div style={cfLineStyle}>
        <EntryWhat entry={data} />
      </div>
      <MoneyFacts
        facts={[
          {
            term: t('m14sColDay'),
            value: formatDate(data.entryDate, language),
          },
          data.occurredOn === data.entryDate
            ? null
            : {
                term: t('m14sOccurred'),
                value: formatDate(data.occurredOn, language),
              },
          { term: t('m14sSeries'), value: t(SERIES_LABEL[data.series]) },
          data.customer || data.insurer || data.policy
            ? {
                term: t('m14sColWhose'),
                value: <PartyLines row={data} series={data.series} />,
              }
            : null,
          {
            term: t('m14sRecorded'),
            value: formatDateTimeToMinute(data.recordedAt, language),
          },
          {
            term: t('m14sRecordedBy'),
            value: <bdi>{data.recordedByName ?? t('m14sBySystem')}</bdi>,
          },
        ]}
      />
      {data.reversalReason ? (
        <p style={cfLineStyle}>
          {t('m14sReversalReason')}: <bdi>{data.reversalReason}</bdi>
        </p>
      ) : null}
      <EntryLines entry={data} />
      {data.occurredOn === data.entryDate || data.kind !== 'EVENT' ? null : (
        <p style={cfQuietStyle}>{t('m14sLaterDay')}</p>
      )}
      {asked ? (
        <Note tone="info" role="status" data-testid="ledger-reversal-waits">
          {t('m14sReversalWaits')}
        </Note>
      ) : canPrepare &&
        data.reversedBy === null &&
        (data.kind === 'EVENT' || data.kind === 'MANUAL') ? (
        asking ? (
          <Form
            labels={{
              entryDate: t('m14sReversalDay'),
              reason: t('m14sReversalReason'),
            }}
            style={cfFormStyle}
            onValidSubmit={() =>
              onAsk({ entryDate, reason: reason.trim() }, () => {
                setAsked(true);
              })
            }
          >
            <p style={cfQuietStyle}>
              {t(
                data.kind === 'EVENT'
                  ? 'm14sReversalNoteEvent'
                  : 'm14sReversalNoteManual',
              )}
            </p>
            <DateField
              label={t('m14sReversalDay')}
              name="entryDate"
              required
              notFuture
              min={data.entryDate}
              value={entryDate}
              onChange={setEntryDate}
              testId="ledger-reversal-day"
            />
            <NoteField
              label={t('m14sReversalReason')}
              hint={t('c1ReasonNoNames')}
              name="reason"
              required
              minLength={10}
              value={reason}
              onChange={setReason}
              testId="ledger-reversal-reason"
            />
            <PanelSubmit
              label={t('m14sAskReversal')}
              busy={busy}
              testId="ledger-reversal-submit"
            />
          </Form>
        ) : (
          <div>
            <Button
              variant="secondary"
              onClick={() => setAsking(true)}
              data-testid="ledger-reversal-open"
            >
              {t('m14sAskReversal')}
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}

/** The two sides, line by line, and that they come to the same. */
export function EntryLines({
  entry,
}: {
  entry: {
    lines: readonly {
      account: Entry['lines'][number]['account'];
      part?: string | null;
      debit: string;
      credit: string;
      currency?: string | null;
      foreignAmount?: string | null;
      exchangeRate?: string | null;
    }[];
    total: string;
  };
}) {
  const { t, language } = useLanguage();
  const amount = (value: string) =>
    Number(value) === 0 ? '' : formatMoney(value, language);
  return (
    <Table data-testid="ledger-entry-lines" data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('m14sColAccount')}</Th>
          <Th numeric>{t('m14sDebit')}</Th>
          <Th numeric>{t('m14sCredit')}</Th>
        </tr>
      </thead>
      <tbody>
        {entry.lines.map((line, index) => (
          <Tr key={index} data-line={line.account.code}>
            <Td data-cell-label={t('m14sColAccount')}>
              <AccountLink account={line.account} />
              {line.part ? (
                <p style={cfQuietStyle}>{t(partLabel(line.part))}</p>
              ) : null}
              {line.foreignAmount && line.exchangeRate ? (
                <p style={cfQuietStyle} data-foreign={line.currency ?? ''}>
                  {t('m14sForeign', {
                    المبلغ: ltrIsolate(
                      `${line.foreignAmount} ${line.currency ?? ''}`,
                    ),
                    السعر: ltrIsolate(line.exchangeRate),
                  })}
                </p>
              ) : null}
            </Td>
            <Td numeric data-cell-label={t('m14sDebit')}>
              {amount(line.debit)}
            </Td>
            <Td numeric data-cell-label={t('m14sCredit')}>
              {amount(line.credit)}
            </Td>
          </Tr>
        ))}
        <Tr data-line="total">
          <Td data-cell-label={t('m14sColAccount')}>
            <strong>{t('m14sTotal')}</strong>
          </Td>
          <Td numeric data-cell-label={t('m14sDebit')}>
            <strong>{formatMoney(entry.total, language)}</strong>
          </Td>
          <Td numeric data-cell-label={t('m14sCredit')}>
            <strong>{formatMoney(entry.total, language)}</strong>
          </Td>
        </Tr>
      </tbody>
    </Table>
  );
}
