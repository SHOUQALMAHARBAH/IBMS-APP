'use client';

import { useCallback, useState } from 'react';
import {
  getPartyLedger,
  listLedger,
  type TrustHolder,
} from '../../lib/finance/money-api';
import { HOLDER_LABEL, voucherText } from '../../lib/finance/money-words';
import { MOVEMENT_KIND_LABEL } from '../../lib/finance/instalments';
import { meansText } from '../../lib/finance/payment-means';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import {
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyList,
  MoneyLoadFailed,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import {
  Badge,
  Button,
  EmptyState,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { Ltr } from '../ui/Ltr';

const HOLDERS = ['CUSTOMER', 'INSURER', 'OFFICE'] as const;

/** MODULE 8 item 1 — the account every customer and every insurer has inside the one bank account. */
export function LedgerTab({
  holder,
  onHolder,
}: {
  holder: TrustHolder;
  onHolder: (next: TrustHolder) => void;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfStackStyle}>
      <StateButtons
        label={t('m8TaLedgerOf')}
        value={holder}
        onChange={onHolder}
        options={HOLDERS.map((value) => ({
          value,
          label: t(HOLDER_LABEL[value]),
        }))}
        testId="ledger-of"
      />
      {holder === 'OFFICE' ? (
        <PartyMovements holder="OFFICE" />
      ) : (
        <Parties key={holder} holder={holder} />
      )}
    </div>
  );
}

function Parties({ holder }: { holder: 'CUSTOMER' | 'INSURER' }) {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const fetcher = useCallback(
    () => listLedger({ holder, search, page, pageSize: MONEY_PAGE_SIZE }),
    [holder, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(
    fetcher,
    'm8TaLedgerLoadError',
  );
  const party = t(holder === 'CUSTOMER' ? 'm8TrColCustomer' : 'm8ColInsurer');

  return (
    <>
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        onSearch={(term) => {
          setPage(0);
          setSearch(term);
        }}
        searchKey={
          holder === 'CUSTOMER' ? 'm8SearchCustomer' : 'm8SearchInsurer'
        }
        searched={search}
        empty={{ title: t('m8TaLedgerEmpty'), next: t('m8TaLedgerEmptyNext') }}
        testId="trust-ledger"
      >
        {(items) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{party}</Th>
                <Th numeric>{t('m8TaHeld')}</Th>
                <Th numeric>{t('m8TaMovements')}</Th>
                <Th>{t('m8ColActions')}</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const name = insurerDisplayName(row, language);
                return (
                  <Tr key={row.partyId} data-ledger-party={row.partyId}>
                    <Td data-cell-label={party}>
                      <bdi>{name}</bdi>
                    </Td>
                    <Td numeric data-cell-label={t('m8TaHeld')}>
                      <strong data-balance={row.balance}>
                        {formatMoney(row.balance, language)}
                      </strong>
                      {row.below ? (
                        <>
                          {' '}
                          <Badge tone="warning">{t('m8TaBelowZero')}</Badge>
                        </>
                      ) : null}
                    </Td>
                    <Td numeric data-cell-label={t('m8TaMovements')}>
                      {formatNumber(row.movements, language)}
                    </Td>
                    <Td data-cell-label={t('m8ColActions')}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setOpen({ id: row.partyId, name })}
                        aria-label={t('m8TaOpenHolder', { لمن: name })}
                        data-open-party={row.partyId}
                      >
                        {t('m8TaShowMovements')}
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </MoneyList>
      <SidePanel
        open={open !== null}
        heading={open?.name ?? ''}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        testId="party-ledger-panel"
      >
        {open === null ? null : (
          <PartyMovements holder={holder} partyId={open.id} />
        )}
      </SidePanel>
    </>
  );
}

function PartyMovements({
  holder,
  partyId,
}: {
  holder: TrustHolder;
  partyId?: string;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(
    () => getPartyLedger(holder, partyId),
    [holder, partyId],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'm8TaLedgerLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  if (data.movements.length === 0) {
    return (
      <EmptyState
        title={t('m8TaNoMovements')}
        description={t(
          holder === 'OFFICE'
            ? 'm8TaNoOfficeMovementsNext'
            : 'm8TaLedgerEmptyNext',
        )}
        data-testid="party-ledger-empty"
      />
    );
  }
  const money = (amount: string) => formatMoney(amount, language);
  return (
    <div style={cfStackStyle} data-testid="party-ledger">
      <p style={cfLineStyle}>
        {t('m8TaHeldNow')}{' '}
        <strong style={moneyFigureStyle} data-party-balance={data.balance}>
          {money(data.balance)}
        </strong>
      </p>
      <ul style={cfListStyle}>
        {data.movements.map((m) => (
          <li key={m.id} style={cfTightStackStyle} data-party-movement={m.kind}>
            <div style={moneyHeadStyle}>
              <p style={moneyNameStyle}>{t(MOVEMENT_KIND_LABEL[m.kind])}</p>
              <strong>
                {t(m.into ? 'm8TaInto' : 'm8TaOutOf', {
                  المبلغ: money(m.amount),
                })}
              </strong>
            </div>
            <p style={cfQuietStyle}>
              {formatDate(m.occurredOn, language)}
              {' · '}
              {voucherText(t, {
                book: m.book,
                series: m.series,
                number: m.voucherNumber,
              })}
              {m.means ? ` · ${meansText(t, m.means)}` : ''}
              {m.reference ? (
                <>
                  {' · '}
                  <Ltr>{m.reference}</Ltr>
                </>
              ) : null}
            </p>
            {m.policyNumber || m.claimNumber ? (
              <p style={cfQuietStyle}>
                {t(m.policyNumber ? 'm8OnPolicy' : 'm8OnClaim')}{' '}
                <Ltr>{m.policyNumber ?? m.claimNumber ?? ''}</Ltr>
                {m.instalmentSequence
                  ? ` · ${t('m7InsOne', { الرقم: String(m.instalmentSequence) })}`
                  : ''}
              </p>
            ) : null}
            <p style={cfQuietStyle}>
              {t('m8TaAfterIt', { المبلغ: money(m.balanceAfter) })}
              {m.recordedByName ? (
                <>
                  {' · '}
                  <bdi>{m.recordedByName}</bdi>
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
