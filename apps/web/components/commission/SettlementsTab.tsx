'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createCommissionSettlement,
  draftCommissionSettlement,
  listCommissionSettlements,
  type SettlementAsk,
  type SettlementDraft,
  type SettlementFilter,
} from '../../lib/commission/commission-ledger-api';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { SETTLEMENT_CYCLE_LABEL_KEY } from '../../lib/insurer/insurer-agreement-api';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { moneyFigureStyle, moneyHeadStyle } from '../finance/money.styles';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  Note,
  SidePanel,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { EntitySearch } from '../ui/EntitySearch';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import { DraftLines, SETTLEMENT_STATE, useInsurerName } from './shared';

export const SETTLEMENT_FILTERS: readonly SettlementFilter[] = [
  'open',
  'difference',
  'without-invoice',
  'credit-note',
];

/** MODULE 9 items 5 and 14 — the settlements with the insurers, and which wait for money or an invoice. */
export function SettlementsTab({
  series,
  canPrepare,
  startWith,
}: {
  series: NumberSeries;
  canPrepare: boolean;
  startWith: SettlementFilter | 'all';
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const nameOf = useInsurerName();
  const [only, setOnly] = useState<SettlementFilter | 'all'>(startWith);
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(`${series}|${only}|${search}`);
  const [preparing, setPreparing] = useState(false);
  const act = useMoneyAct('m9cDraftFailed');
  const fetcher = useCallback(
    () =>
      listCommissionSettlements({
        series,
        only: only === 'all' ? undefined : only,
        search: search || undefined,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [series, only, search, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm9cLoadError',
  );
  const money = (amount: string) => formatMoney(amount, language);
  const open = () => {
    act.start();
    setPreparing(true);
  };
  const counts = data?.counts;

  return (
    <div style={cfStackStyle}>
      <div style={moneyHeadStyle}>
        <StateButtons
          label={t('m9cTabSettlements')}
          value={only}
          onChange={setOnly}
          options={[
            {
              value: 'all' as const,
              label: t('m9cSFilterAll'),
              count: counts?.all,
            },
            {
              value: 'open' as const,
              label: t('m9cSFilterOpen'),
              count: counts?.open,
            },
            {
              value: 'difference' as const,
              label: t('m9cSFilterDifference'),
              count: counts?.difference,
            },
            {
              value: 'without-invoice' as const,
              label: t('m9cSFilterNoInvoice'),
              count: counts?.withoutInvoice,
            },
            {
              value: 'credit-note' as const,
              label: t('m9cSFilterCredit'),
              count: counts?.creditNote,
            },
          ]}
          testId="commission-settlement-filter"
        />
        {canPrepare ? (
          <Button
            variant="primary"
            onClick={open}
            data-testid="commission-settlement-new"
          >
            {t('m9cNewSettlement')}
          </Button>
        ) : null}
      </div>
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        onSearch={setSearch}
        searchKey="m9cSearchLedger"
        searched={search || (only === 'all' ? '' : only)}
        empty={{
          title: t('m9cSettlementsEmpty'),
          next: t('m9cSettlementsEmptyNext'),
        }}
        testId="commission-settlements"
      >
        {(rows) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m9cColSettlement')}</Th>
                <Th>{t('m8ColInsurer')}</Th>
                <Th>{t('m9cColPeriod')}</Th>
                <Th numeric>{t('m9cColExpected')}</Th>
                <Th numeric>{t('m9cReceived')}</Th>
                <Th numeric>{t('m9cColDifference')}</Th>
                <Th>{t('m9cColInvoice')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr
                  key={row.id}
                  data-settlement={row.id}
                  data-state={row.state}
                >
                  <Td data-cell-label={t('m9cColSettlement')}>
                    <Link href={`/commission/settlements/${row.id}`}>
                      <strong>{invoiceNumberText(row.number, t)}</strong>
                    </Link>
                    <div>
                      <Badge tone={SETTLEMENT_STATE[row.state].tone}>
                        {t(SETTLEMENT_STATE[row.state].label)}
                      </Badge>
                    </div>
                  </Td>
                  <Td data-cell-label={t('m8ColInsurer')}>
                    <bdi>{nameOf(row.insurer)}</bdi>
                    <p style={cfQuietStyle}>
                      {t('m9cPoliciesCount', {
                        العدد: formatNumber(row.policies, language),
                      })}
                    </p>
                  </Td>
                  <Td data-cell-label={t('m9cColPeriod')}>
                    {t('m9cPeriod', {
                      البداية: formatDate(row.periodFrom, language),
                      النهاية: formatDate(row.periodTo, language),
                    })}
                  </Td>
                  <Td numeric data-cell-label={t('m9cColExpected')}>
                    <strong>{money(row.expected)}</strong>
                  </Td>
                  <Td numeric data-cell-label={t('m9cReceived')}>
                    {money(row.received)}
                  </Td>
                  <Td numeric data-cell-label={t('m9cColDifference')}>
                    {row.state === 'WAITING' ? '—' : money(row.difference)}
                  </Td>
                  <Td data-cell-label={t('m9cColInvoice')}>
                    {row.taxInvoice ? (
                      <Ltr>{row.taxInvoice.number}</Ltr>
                    ) : row.invoiceOwed ? (
                      <Badge tone="warning">{t('m9cInvoiceNotYet')}</Badge>
                    ) : (
                      '—'
                    )}
                    {row.creditNoteOwed ? (
                      <div>
                        <Badge tone="warning">{t('m9cSFilterCredit')}</Badge>
                      </div>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>
      <SidePanel
        open={preparing}
        heading={t('m9cNewSettlement')}
        closeLabel={t('commonClose')}
        onClose={() => setPreparing(false)}
        error={act.error}
        testId="commission-settlement-panel"
      >
        {preparing ? (
          <NewSettlement
            series={series}
            act={act}
            onMade={(id) => router.push(`/commission/settlements/${id}`)}
          />
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function NewSettlement({
  series,
  act,
  onMade,
}: {
  series: NumberSeries;
  act: ReturnType<typeof useMoneyAct>;
  onMade: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const [insurerId, setInsurerId] = useState('');
  const [day, setDay] = useState(() => todayForDateInput());
  const [shown, setShown] = useState<{
    ask: SettlementAsk;
    draft: SettlementDraft;
  } | null>(null);
  const money = (amount: string) => formatMoney(amount, language);
  const changed =
    <V,>(set: (next: V) => void) =>
    (next: V) => {
      // What was shown answers another insurer or another day.
      setShown(null);
      set(next);
    };
  const draft = shown?.draft;
  return (
    <div style={cfStackStyle}>
      <Form
        labels={{ insurerId: t('m9cDraftInsurer'), day: t('m9cDraftDay') }}
        style={cfFormStyle}
        onValidSubmit={() => {
          const ask = { series, insurerId, day };
          void act.run(async () =>
            setShown({ ask, draft: await draftCommissionSettlement(ask) }),
          );
        }}
      >
        <EntitySearch
          kind="insurer"
          name="insurerId"
          label={t('m9cDraftInsurer')}
          required
          value={insurerId}
          onChange={changed(setInsurerId)}
        />
        <DateField
          label={t('m9cDraftDay')}
          hint={t('m9cDraftDayHint')}
          name="day"
          value={day}
          onChange={changed(setDay)}
          notFuture
          required
        />
        {shown ? null : (
          <PanelSubmit
            label={t('m9cDraftShow')}
            busy={act.busy}
            testId="commission-draft-show"
          />
        )}
      </Form>
      {shown && draft ? (
        <div style={cfStackStyle} data-commission-draft={draft.expected}>
          <p style={cfQuietStyle}>
            {t('m9cPeriod', {
              البداية: formatDate(draft.periodFrom, language),
              النهاية: formatDate(draft.periodTo, language),
            })}
            {' · '}
            {t('m9cDraftCycle', {
              الدورة: t(SETTLEMENT_CYCLE_LABEL_KEY[draft.cycle]),
            })}
          </p>
          {draft.cycleAgreed ? null : (
            <Note tone="info">{t('m9cDraftCycleDefault')}</Note>
          )}
          {draft.periodRunning ? (
            <Note tone="info">{t('m9cDraftRunning')}</Note>
          ) : null}
          {draft.waitingForFreeLook.length > 0 ? (
            <Note tone="info">
              {t('m9cDraftWaiting', {
                العدد: formatNumber(draft.waitingForFreeLook.length, language),
              })}
            </Note>
          ) : null}
          {draft.canBeMade ? (
            <>
              <h3 style={cfHeadingStyle}>{t('m9cColExpected')}</h3>
              <span style={moneyFigureStyle}>{money(draft.expected)}</span>
              <MoneyFacts
                facts={[
                  {
                    term: t('m9cNet'),
                    value: money(draft.netAmount),
                    key: 'net',
                  },
                  {
                    term: t('m9cTax'),
                    value: money(draft.taxAmount),
                    key: 'tax',
                  },
                  draft.setOffs.length > 0
                    ? {
                        term: t('m9cSetOff'),
                        value: money(draft.setOffAmount),
                        key: 'set-off',
                      }
                    : null,
                ]}
              />
              <DraftLines lines={draft.lines} />
              <div data-act-submit="">
                <Button
                  variant="primary"
                  loading={act.busy}
                  onClick={() =>
                    void act.run(async () => {
                      const made = await createCommissionSettlement({
                        ...shown.ask,
                        expected: draft.expected,
                      });
                      onMade(made.id);
                    })
                  }
                  data-testid="commission-draft-make"
                >
                  {t('m9cDraftMake')}
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              title={t('m9cDraftNone')}
              description={t('m9cDraftNoneNext')}
              data-testid="commission-draft-none"
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
