'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  closeMonth,
  closeYear,
  declareYear,
  getPeriods,
  listAccounts,
  reopenMonth,
  withdrawYear,
  type Account,
  type CommissionBasis,
  type LedgerYear,
} from '../../lib/ledger/ledger-api';
import {
  formatDate,
  formatDateTimeToMinute,
  formatPeriodLabel,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { moneyHeadStyle } from '../finance/money.styles';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { ReportFiles } from './ReportFiles';
import { AccountField, BASIS_LABEL, takesEntries } from './shared';

type Open =
  | { what: 'declare' }
  | { what: 'closeMonth'; month: string; waiting: number }
  | { what: 'closeYear'; year: LedgerYear; waiting: number }
  | { what: 'reopen'; month: string };
const HEADING: Record<Open['what'], TranslationKey> = {
  declare: 'm14sDeclareYear',
  closeMonth: 'm14sCloseMonth',
  closeYear: 'm14sCloseYear',
  reopen: 'm14sReopenMonth',
};

/** MODULE 14 items 5 and 7 — financial years, the months closed one after the other, and the last one reopened. */
export function PeriodsTab({
  canManage,
  canClose,
  canReopen,
  canAnswer,
}: {
  canManage: boolean;
  canClose: boolean;
  canReopen: boolean;
  /** He may open the requests, where a reopening is answered. */
  canAnswer: boolean;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState<Open | null>(null);
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(
    async () => ({
      periods: await getPeriods(),
      accounts: (await listAccounts()).items,
    }),
    [],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  const { periods, accounts } = data;
  const until = periods.closedThrough;
  const monthName = (month: string) => formatPeriodLabel(month, language);
  const waitingThrough = (month: string) =>
    periods.months
      .filter((m) => m.month <= month && !m.closed)
      .reduce((sum, m) => sum + m.waiting, 0);
  // The months stand newest first: the next to close is the oldest that is still open.
  const next = periods.months.filter((m) => !m.closed).at(-1)?.month ?? null;
  const last = until?.slice(0, 7) ?? null;
  const show = (what: Open) => {
    act.start();
    setOpen(what);
  };
  const save = (work: () => Promise<unknown>, said: TranslationKey) =>
    void act.run(async () => {
      await work();
      setOpen(null);
      act.say(t(said));
      await reload();
    });
  const declare = canManage ? (
    <Button
      variant="primary"
      onClick={() => show({ what: 'declare' })}
      data-testid="ledger-declare-year"
    >
      {t('m14sDeclareYear')}
    </Button>
  ) : null;

  return (
    <div style={cfStackStyle} data-testid="ledger-periods">
      <p style={cfLineStyle} data-closed-through={until ?? ''}>
        {until
          ? t('m14sClosedThrough', { التاريخ: formatDate(until, language) })
          : t('m14sNothingClosed')}
      </p>
      {periods.reopening ? (
        <Note tone="warning" data-testid="ledger-reopening-waits">
          {t('c1LedReopenWaits', {
            الاسم: periods.reopening.askedByName ?? t('m7InvUnknownPerson'),
            الشهر: monthName(periods.reopening.month),
          })}{' '}
          <bdi>{periods.reopening.reason}</bdi>{' '}
          {canAnswer ? (
            <Link href="/ledger?tab=requests">{t('c1LedReopenSee')}</Link>
          ) : null}
        </Note>
      ) : null}
      <h2 style={cfHeadingStyle}>{t('m14sYears')}</h2>
      {periods.years.length === 0 ? (
        <EmptyState
          title={t('m14sNoYears')}
          description={t(canManage ? 'm14sNoYearsNext' : 'm14sNoYearsReader')}
          action={declare}
        />
      ) : (
        <>
          {declare === null ? null : <div style={cfRowStyle}>{declare}</div>}
          {periods.years.map((year) => (
            <article
              key={year.id}
              style={cfCardStyle}
              data-ledger-year={year.endsOn}
            >
              <div style={moneyHeadStyle}>
                <h3 style={cfHeadingStyle}>
                  {t('m14sYearSpan', {
                    من: formatDate(year.startsOn, language),
                    إلى: formatDate(year.endsOn, language),
                  })}
                </h3>
                <Badge
                  tone={
                    year.closed ? 'success' : year.ended ? 'warning' : 'neutral'
                  }
                >
                  {t(
                    year.closed
                      ? 'm14sYearClosed'
                      : year.ended
                        ? 'm14sYearToClose'
                        : 'm14sYearRunning',
                  )}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                {t('m14sBasisOf')}: {t(BASIS_LABEL[year.commissionBasis])}
              </p>
              <p style={cfQuietStyle}>
                {t('m14sDeclaredBy', {
                  الاسم: year.declaredByName ?? t('m7InvUnknownPerson'),
                })}
              </p>
              {year.ended ? (
                <>
                  <p style={cfQuietStyle}>{t('m14sFinalAccountsNote')}</p>
                  <ReportFiles
                    report="final-accounts"
                    filter={{ from: year.startsOn, to: year.endsOn }}
                  />
                </>
              ) : null}
              <div style={cfRowStyle}>
                {canClose && year.ended && !year.closed ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      show({
                        what: 'closeYear',
                        year,
                        waiting: waitingThrough(year.endsOn.slice(0, 7)),
                      })
                    }
                    data-testid="ledger-close-year"
                  >
                    {t('m14sCloseYear')}
                  </Button>
                ) : null}
                {canManage && year.canBeWithdrawn ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={act.busy}
                    onClick={() =>
                      save(() => withdrawYear(year.id), 'm14sYearWithdrawn')
                    }
                    data-testid="ledger-withdraw-year"
                  >
                    {t('m14sWithdrawYear')}
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
        </>
      )}
      {act.error && open === null ? (
        <Note tone="warning" role="alert">
          {act.error}
        </Note>
      ) : null}
      <h2 style={cfHeadingStyle}>{t('m14sMonths')}</h2>
      <Table data-pipeline-table="">
        <thead>
          <tr>
            <Th>{t('m14sColMonth')}</Th>
            <Th numeric>{t('m14sColEntries')}</Th>
            <Th numeric>{t('m14sColWaiting')}</Th>
            <Th>{t('m14sColStanding')}</Th>
            {canClose || canReopen ? <Th>{t('m14sColDo')}</Th> : null}
          </tr>
        </thead>
        <tbody>
          {periods.months.map((m) => (
            <Tr
              key={m.month}
              data-ledger-month={m.month}
              data-closed={m.closed ? 'yes' : 'no'}
            >
              <Td data-cell-label={t('m14sColMonth')}>{monthName(m.month)}</Td>
              <Td numeric data-cell-label={t('m14sColEntries')}>
                {m.entries}
              </Td>
              <Td numeric data-cell-label={t('m14sColWaiting')}>
                {m.waiting}
              </Td>
              <Td data-cell-label={t('m14sColStanding')}>
                <Badge tone={m.closed ? 'success' : 'neutral'}>
                  {t(
                    m.closed
                      ? 'm14sMonthClosed'
                      : m.ended
                        ? 'm14sMonthOpen'
                        : 'm14sMonthRunning',
                  )}
                </Badge>
                {!m.closed && m.closesYearId ? (
                  <p style={cfQuietStyle}>{t('m14sClosesWithYear')}</p>
                ) : null}
              </Td>
              {canClose || canReopen ? (
                <Td data-cell-label={t('m14sColDo')}>
                  {canClose &&
                  !m.closed &&
                  m.ended &&
                  m.closesYearId === null &&
                  (until === null || m.month === next) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        show({
                          what: 'closeMonth',
                          month: m.month,
                          waiting: waitingThrough(m.month),
                        })
                      }
                      data-close-month={m.month}
                    >
                      {t('m14sCloseMonth')}
                    </Button>
                  ) : m.month === last && periods.reopening === null ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => show({ what: 'reopen', month: m.month })}
                      data-reopen-month={m.month}
                    >
                      {t('m14sReopenMonth')}
                    </Button>
                  ) : (
                    '—'
                  )}
                </Td>
              ) : null}
            </Tr>
          ))}
        </tbody>
      </Table>
      {periods.history.length === 0 ? null : (
        <section style={cfStackStyle} data-testid="ledger-period-history">
          <h2 style={cfHeadingStyle}>{t('m14sHistory')}</h2>
          {periods.history.map((e) => (
            <div key={e.id} style={cfCardStyle} data-period-act={e.action}>
              <p style={cfLineStyle}>
                {t(
                  e.action === 'CLOSE'
                    ? 'm14sWasClosed'
                    : e.askedByName
                      ? 'c1LedWasReopened'
                      : 'm14sWasReopened',
                  {
                    الطالب: e.askedByName ?? '',
                    الشهر: monthName(e.month),
                    الاسم: e.actedByName ?? t('m7InvUnknownPerson'),
                    الوقت: formatDateTimeToMinute(e.actedAt, language),
                  },
                )}
              </p>
              {e.reason ? (
                <p style={cfQuietStyle}>
                  {t('m8Reason')}: <bdi>{e.reason}</bdi>
                </p>
              ) : null}
            </div>
          ))}
        </section>
      )}
      <SidePanel
        open={open !== null}
        heading={t(open ? HEADING[open.what] : 'm14sDeclareYear')}
        closeLabel={t('commonClose')}
        onClose={() => {
          act.start();
          setOpen(null);
        }}
        error={act.error}
        testId="ledger-period-panel"
      >
        {open === null ? null : open.what === 'declare' ? (
          <DeclareForm
            busy={act.busy}
            onSave={(input) => save(() => declareYear(input), 'm14sYearSaved')}
          />
        ) : open.what === 'reopen' ? (
          <ReasonForm
            busy={act.busy}
            subject={monthName(open.month)}
            note={t('m14sReopenNote')}
            waiting={0}
            required
            submit={t('m14sReopenMonth')}
            onSave={(reason) =>
              save(
                () => reopenMonth({ month: open.month, reason: reason ?? '' }),
                'c1LedReopenSent',
              )
            }
          />
        ) : open.what === 'closeMonth' ? (
          <ReasonForm
            busy={act.busy}
            subject={monthName(open.month)}
            note={t(until === null ? 'm14sCloseFirstNote' : 'm14sCloseNote')}
            waiting={open.waiting}
            required={open.waiting > 0 || act.asked.length > 0}
            submit={t('m14sCloseMonth')}
            onSave={(reason) =>
              save(
                () => closeMonth({ month: open.month, reason }),
                'm14sMonthSaved',
              )
            }
          />
        ) : (
          <CloseYearForm
            busy={act.busy}
            year={open.year}
            waiting={open.waiting}
            accounts={accounts.filter(
              (a) => a.kind === 'EQUITY' && takesEntries(a),
            )}
            onSave={(input) =>
              save(() => closeYear(open.year.id, input), 'm14sYearClosedDone')
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function StillWaits({ waiting }: { waiting: number }) {
  const { t } = useLanguage();
  return waiting > 0 ? (
    <Note tone="warning" data-testid="ledger-close-waiting">
      {t('m14sCloseWaiting', { العدد: String(waiting) })}
    </Note>
  ) : null;
}

function ReasonForm({
  busy,
  subject,
  note,
  waiting,
  required,
  submit,
  onSave,
}: {
  busy: boolean;
  subject: string;
  note: string;
  waiting: number;
  required: boolean;
  submit: string;
  onSave: (reason: string | undefined) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() => onSave(reason.trim() || undefined)}
    >
      <h3 style={cfHeadingStyle}>{subject}</h3>
      <p style={cfLineStyle}>{note}</p>
      <StillWaits waiting={waiting} />
      <NoteField
        label={t('m8Reason')}
        name="reason"
        required={required}
        minLength={required || reason !== '' ? 10 : undefined}
        value={reason}
        onChange={setReason}
        testId="ledger-period-reason"
      />
      <PanelSubmit label={submit} busy={busy} testId="ledger-period-submit" />
    </Form>
  );
}

function CloseYearForm({
  busy,
  year,
  waiting,
  accounts,
  onSave,
}: {
  busy: boolean;
  year: LedgerYear;
  waiting: number;
  accounts: readonly Account[];
  onSave: (input: { equityAccountId: string; reason?: string }) => void;
}) {
  const { t, language } = useLanguage();
  const [equityAccountId, setEquityAccountId] = useState('');
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{
        equityAccountId: t('m14sEquityAccount'),
        reason: t('m8Reason'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSave({
          equityAccountId,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        })
      }
    >
      <h3 style={cfHeadingStyle}>
        {t('m14sYearSpan', {
          من: formatDate(year.startsOn, language),
          إلى: formatDate(year.endsOn, language),
        })}
      </h3>
      <p style={cfLineStyle}>{t('m14sCloseYearNote')}</p>
      <StillWaits waiting={waiting} />
      <AccountField
        accounts={accounts}
        label={t('m14sEquityAccount')}
        hint={t(
          accounts.length === 0 ? 'm14sEquityNone' : 'm14sEquityAccountHint',
        )}
        name="equityAccountId"
        value={equityAccountId}
        onChange={setEquityAccountId}
        testId="ledger-equity-account"
      />
      <NoteField
        label={t('m8Reason')}
        name="reason"
        required={waiting > 0}
        minLength={waiting > 0 || reason !== '' ? 10 : undefined}
        value={reason}
        onChange={setReason}
        testId="ledger-period-reason"
      />
      <PanelSubmit
        label={t('m14sCloseYear')}
        busy={busy}
        testId="ledger-period-submit"
      />
    </Form>
  );
}

function DeclareForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (input: Parameters<typeof declareYear>[0]) => void;
}) {
  const { t } = useLanguage();
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [basis, setBasis] = useState<CommissionBasis | ''>('');
  return (
    <Form
      labels={{
        startsOn: t('m14sYearStarts'),
        endsOn: t('m14sYearEnds'),
        commissionBasis: t('m14sBasisOf'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSave({ startsOn, endsOn, commissionBasis: basis as CommissionBasis })
      }
    >
      <DateField
        label={t('m14sYearStarts')}
        name="startsOn"
        required
        value={startsOn}
        onChange={setStartsOn}
        testId="ledger-year-starts"
      />
      <DateField
        label={t('m14sYearEnds')}
        name="endsOn"
        required
        min={startsOn || undefined}
        value={endsOn}
        onChange={setEndsOn}
        testId="ledger-year-ends"
      />
      <ChoiceField
        label={t('m14sBasisOf')}
        hint={t('m14sBasisHint')}
        name="commissionBasis"
        required
        value={basis}
        onChange={setBasis}
        options={(['EARNED', 'RECEIVED'] as const).map((value) => ({
          value,
          label: t(BASIS_LABEL[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="ledger-year-basis"
      />
      <PanelSubmit
        label={t('m14sSave')}
        busy={busy}
        testId="ledger-year-save"
      />
    </Form>
  );
}
