'use client';

import { useCallback, useState } from 'react';
import {
  decideJournalRequest,
  listJournalRequests,
  type JournalRequest,
} from '../../lib/ledger/ledger-api';
import { useAuth } from '../../lib/auth/auth-context';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { moneyHeadStyle, moneyNameStyle } from '../finance/money.styles';
import { Badge, Button, Form, Note, SidePanel } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { EntryLines } from './EntryPanel';
import { ManualEntryForm } from './ManualEntryForm';
import { EntryLink, EntryWhat } from './shared';

type Decision = 'APPROVED' | 'REFUSED';

/** MODULE 14 item 4 — what a person wrote by hand waits for a second person, and enters the ledger only then. */
export function RequestsTab({
  canPrepare,
  canDecide,
}: {
  canPrepare: boolean;
  canDecide: boolean;
}) {
  const { t, language } = useLanguage();
  const [state, setState] = useState<'waiting' | 'answered'>('waiting');
  const [page, setPage] = usePageOf(state);
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState<{
    row: JournalRequest;
    decision: Decision;
  } | null>(null);
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(
    () => listJournalRequests({ state, page, pageSize: MONEY_PAGE_SIZE }),
    [state, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  const person = (name: string | null) => name ?? t('m7InvUnknownPerson');
  const write = canPrepare ? (
    <Button
      variant="primary"
      onClick={() => {
        act.start();
        setWriting(true);
      }}
      data-testid="ledger-write-entry"
    >
      {t('m14sWriteEntry')}
    </Button>
  ) : null;

  return (
    <div style={cfStackStyle}>
      {write === null ? null : <div style={cfRowStyle}>{write}</div>}
      <StateButtons
        label={t('m14vShow')}
        value={state}
        onChange={setState}
        options={[
          {
            value: 'waiting',
            label: t('m14vStateWaiting'),
            count: data?.counts.waiting,
          },
          {
            value: 'answered',
            label: t('m14vStateAnswered'),
            count: data?.counts.answered,
          },
        ]}
        testId="ledger-requests-state"
      />
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          state === 'waiting'
            ? { title: t('m14sNoRequests'), next: t('m14sNoRequestsNext') }
            : { title: t('m14sNoRequestsAnswered') }
        }
        testId="ledger-requests"
      >
        {(items) =>
          items.map((row) => (
            <article
              key={row.id}
              style={cfCardStyle}
              data-ledger-request={row.id}
              data-decision={row.decision ?? 'WAITING'}
            >
              <div style={moneyHeadStyle}>
                <h2 style={moneyNameStyle}>
                  {t(
                    row.kind === 'MANUAL'
                      ? 'm14sRequestManual'
                      : 'm14sRequestReversal',
                  )}
                </h2>
                <Badge
                  tone={
                    row.decision === null
                      ? 'warning'
                      : row.decision === 'APPROVED'
                        ? 'success'
                        : 'neutral'
                  }
                >
                  {t(
                    row.decision === null
                      ? 'm14vStateWaiting'
                      : row.decision === 'APPROVED'
                        ? 'm14sApproved'
                        : 'm14vRefused',
                  )}
                </Badge>
              </div>
              <p style={cfLineStyle} data-request-description="">
                <bdi>{row.description}</bdi>
              </p>
              <p style={cfQuietStyle}>
                {t('m14sRequestOn', {
                  التاريخ: formatDate(row.entryDate, language),
                  النوع: t(SERIES_LABEL[row.series]),
                })}
              </p>
              {row.reversesEntry ? (
                <>
                  <p style={cfLineStyle}>
                    <EntryLink entry={row.reversesEntry} />{' '}
                    {formatDate(row.reversesEntry.entryDate, language)}
                  </p>
                  <div style={cfLineStyle}>
                    <EntryWhat
                      entry={{ ...row.reversesEntry, reversedBy: null }}
                    />
                  </div>
                  <EntryLines entry={row.reversesEntry} />
                </>
              ) : (
                <EntryLines entry={row} />
              )}
              <p style={cfQuietStyle}>
                {t('m14sWrittenBy', {
                  الاسم: person(row.requestedByName),
                  التاريخ: formatDate(row.requestedAt, language),
                })}
              </p>
              {row.decidedAt === null ? null : (
                <p style={cfQuietStyle}>
                  {t('m14vAnsweredBy', {
                    الاسم: person(row.decidedByName),
                    التاريخ: formatDate(row.decidedAt, language),
                  })}{' '}
                  <bdi>{row.decisionReason}</bdi>
                </p>
              )}
              {row.entries.map((entry) => (
                <p key={entry.id} style={cfLineStyle}>
                  <EntryLink entry={entry} />
                </p>
              ))}
              <CombinedDutyOnRecord
                act={row.combinedDutyAct}
                testId={`ledger-request-combined-${row.id}`}
              />
              {canDecide && row.decision === null ? (
                <div style={cfRowStyle}>
                  {(['APPROVED', 'REFUSED'] as const).map((decision) => (
                    <Button
                      key={decision}
                      variant={
                        decision === 'APPROVED' ? 'primary' : 'secondary'
                      }
                      size="sm"
                      onClick={() => {
                        act.start();
                        setOpen({ row, decision });
                      }}
                      data-decide={decision}
                    >
                      {t(
                        decision === 'APPROVED' ? 'm14sApprove' : 'm14vRefuse',
                      )}
                    </Button>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        }
      </MoneyList>
      <SidePanel
        open={open !== null || writing}
        heading={t(
          writing
            ? 'm14sWriteEntry'
            : open?.decision === 'REFUSED'
              ? 'm14vRefuse'
              : 'm14sApprove',
        )}
        closeLabel={t('commonClose')}
        onClose={() => {
          setOpen(null);
          setWriting(false);
        }}
        error={act.error}
        testId="ledger-request-panel"
      >
        {writing ? (
          <ManualEntryForm
            busy={act.busy}
            onSend={(send) =>
              void act.run(async () => {
                await send();
                setWriting(false);
                act.say(t('m14sEntrySent'));
                if (state === 'waiting') await reload();
                else setState('waiting');
              })
            }
          />
        ) : open === null ? null : (
          <DecideForm
            key={`${open.row.id}-${open.decision}`}
            row={open.row}
            decision={open.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await decideJournalRequest(open.row.id, {
                  decision: open.decision,
                  ...input,
                });
                setOpen(null);
                act.say(
                  t(
                    open.decision === 'APPROVED'
                      ? 'm14sApprovedDone'
                      : 'm14vRefusedDone',
                  ),
                );
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function DecideForm({
  row,
  decision,
  busy,
  onSend,
}: {
  row: JournalRequest;
  decision: Decision;
  busy: boolean;
  onSend: (input: {
    decisionReason?: string;
    combinedDutyReason?: string;
  }) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const mine = row.requestedByUserId === user?.id;
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: row.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: row.decision !== null,
  });
  return (
    <Form
      labels={{ decisionReason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          ...(reason.trim() ? { decisionReason: reason.trim() } : {}),
          ...(declares ? { combinedDutyReason: declared.trim() } : {}),
        })
      }
    >
      <p style={cfLineStyle}>
        <bdi>{row.description}</bdi>
        {' · '}
        {formatMoney(row.reversesEntry?.total ?? row.total, language)}
      </p>
      <p style={cfQuietStyle}>
        {t(
          refused
            ? 'm14sRefuseNote'
            : row.kind === 'REVERSAL' && row.reversesEntry?.kind === 'EVENT'
              ? 'm14sApproveReversalNote'
              : 'm14sApproveNote',
        )}
      </p>
      {mine && !declares ? (
        <Note tone="warning" data-testid="ledger-second-person">
          {t('m14sSecondPerson')}
        </Note>
      ) : (
        <>
          <NoteField
            label={t('m8Reason')}
            name="decisionReason"
            required={refused}
            minLength={refused || reason !== '' ? 10 : undefined}
            value={reason}
            onChange={setReason}
            testId="ledger-decision-reason"
          />
          {declares ? (
            <CombinedDutyReasonField
              id={row.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(refused ? 'm14vRefuse' : 'm14sApprove')}
              busy={busy}
              testId="ledger-decide-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
