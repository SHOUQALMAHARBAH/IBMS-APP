'use client';

import { useCallback, useState } from 'react';
import {
  closeTrustAccount,
  getTrustSummary,
  openTrustAccount,
  type TrustAccount,
  type TrustHolder,
} from '../../lib/finance/money-api';
import {
  accountText,
  HOLDER_LABEL,
  SERVES_LABEL,
} from '../../lib/finance/money-words';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit, TextField } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { moneyHeadStyle } from '../finance/money.styles';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Tile,
  Tiles,
} from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { HeldCurrencies } from './HeldCurrencies';

/**
 * MODULE 8 item 1 — whose money the trust account holds. The balance first; under it, how much of it is
 * the customers', the insurers' and what the office put in for a declared purpose. The three come to the
 * balance at every moment, and the screen says so rather than assuming it.
 */
export function BalanceTab({
  canManage,
  onOpenHolder,
}: {
  canManage: boolean;
  onOpenHolder: (holder: TrustHolder) => void;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getTrustSummary(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm8TaLoadError');
  const act = useMoneyAct('m8TaActFailed');
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState<TrustAccount | null>(null);
  const [bankName, setBankName] = useState('');
  const [iban, setIban] = useState('');
  const [openedOn, setOpenedOn] = useState(() => todayForDateInput());
  const [serves, setServes] = useState<TrustAccount['serves'] | ''>('BOTH');
  const [closedOn, setClosedOn] = useState(() => todayForDateInput());

  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  const money = (amount: string) => formatMoney(amount, language);
  const askToOpen = () => {
    act.setError(null);
    setOpening(true);
  };

  return (
    <div style={cfStackStyle} data-testid="trust-balance">
      <Tiles>
        <Tile
          icon="safe"
          value={money(data.trustBalance)}
          label={t('m8TaBalance')}
          meta={t('m8TaBalanceMeta')}
          data-trust-balance={data.trustBalance}
        />
        {data.holders
          .filter((h) => h.holder !== 'OFFICE' || Number(h.balance) !== 0)
          .map((h) => (
            <Tile
              key={h.holder}
              icon={h.holder === 'CUSTOMER' ? 'users' : 'building'}
              value={money(h.balance)}
              label={t(HOLDER_LABEL[h.holder])}
              meta={
                h.below > 0
                  ? t('m8TaBelow', { العدد: formatNumber(h.below, language) })
                  : h.holder === 'OFFICE'
                    ? t('m8TaOfficeMeta')
                    : t('m8TaParties', {
                        العدد: formatNumber(h.parties, language),
                      })
              }
              tone={h.below > 0 ? 'alarm' : 'plain'}
              onOpen={() => onOpenHolder(h.holder)}
              openLabel={t('m8TaOpenHolder', {
                لمن: t(HOLDER_LABEL[h.holder]),
              })}
              data-trust-holder={h.holder}
            />
          ))}
      </Tiles>
      {data.agrees ? (
        <p style={cfQuietStyle} data-trust-agrees="true">
          {t('m8TaAgrees')}
        </p>
      ) : (
        <Note tone="warning" role="alert" data-trust-agrees="false">
          {t('m8TaDisagrees')}
        </Note>
      )}

      <HeldCurrencies
        currencies={data.currencies}
        canManage={canManage}
        onChanged={reload}
      />

      <div style={moneyHeadStyle}>
        <h2 style={cfHeadingStyle}>{t('m8TaAccounts')}</h2>
        {canManage && data.accounts.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={askToOpen}
            data-testid="trust-account-open"
          >
            {t('m8TaOpenAnother')}
          </Button>
        ) : null}
      </div>
      {data.accounts.length === 0 ? (
        <EmptyState
          title={t('m8TaNoAccount')}
          description={t(canManage ? 'm8TaNoAccountNext' : 'm8TaNoAccountAsk')}
          action={
            canManage ? (
              <Button
                variant="primary"
                onClick={askToOpen}
                data-testid="trust-account-open"
              >
                {t('m8TaOpenAccount')}
              </Button>
            ) : undefined
          }
          data-testid="trust-account-none"
        />
      ) : (
        <div style={cfGridStyle}>
          {data.accounts.map((a) => (
            <section key={a.id} style={cfCardStyle} data-trust-account={a.id}>
              <div style={moneyHeadStyle}>
                <h3 style={cfHeadingStyle}>
                  <bdi>{accountText(a)}</bdi>
                </h3>
                <Badge tone={a.closedOn === null ? 'success' : 'neutral'}>
                  {t(a.closedOn === null ? 'm8TaInUse' : 'm8TaClosed')}
                </Badge>
              </div>
              <MoneyFacts
                facts={[
                  { term: t('m8TaServes'), value: t(SERVES_LABEL[a.serves]) },
                  {
                    term: t('m8TaOpenedOn'),
                    value: formatDate(a.openedOn, language),
                  },
                  a.closedOn === null
                    ? null
                    : {
                        term: t('m8TaClosedOn'),
                        value: formatDate(a.closedOn, language),
                      },
                  {
                    term: t('m8TaStatements'),
                    value: formatNumber(a.statementCount, language),
                  },
                ]}
              />
              {canManage && a.closedOn === null ? (
                <div style={cfRowStyle}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      act.setError(null);
                      setClosing(a);
                    }}
                    data-close-account={a.id}
                  >
                    {t('m8TaCloseAccount')}
                  </Button>
                </div>
              ) : null}
            </section>
          ))}
        </div>
      )}

      <SidePanel
        open={opening}
        heading={t('m8TaOpenAccount')}
        closeLabel={t('commonClose')}
        onClose={() => setOpening(false)}
        error={act.error}
        testId="trust-account-panel"
      >
        <Form
          labels={{
            bankName: t('m8TaBank'),
            iban: t('m8TaIban'),
            openedOn: t('m8TaOpenedOn'),
            serves: t('m8TaServes'),
          }}
          style={cfFormStyle}
          onValidSubmit={() =>
            void act.run(async () => {
              await openTrustAccount({
                bankName: bankName.trim(),
                iban: iban.trim(),
                openedOn,
                serves: serves || 'BOTH',
              });
              setOpening(false);
              setBankName('');
              setIban('');
              act.say(t('m8TaOpened'));
              await reload();
            })
          }
        >
          <TextField
            label={t('m8TaBank')}
            name="bankName"
            required
            maxLength={120}
            value={bankName}
            onChange={setBankName}
            testId="trust-bank"
          />
          <TextField
            label={t('m8TaIban')}
            hint={t('m8TaIbanHint')}
            name="iban"
            required
            maxLength={42}
            dir="ltr"
            value={iban}
            onChange={setIban}
            testId="trust-iban"
          />
          <DateField
            label={t('m8TaOpenedOn')}
            name="openedOn"
            value={openedOn}
            onChange={setOpenedOn}
            notFuture
            required
          />
          <ChoiceField
            label={t('m8TaServes')}
            hint={t('m8TaServesHint')}
            name="serves"
            required
            value={serves}
            onChange={setServes}
            options={(['BOTH', 'GENERAL', 'LIFE'] as const).map((value) => ({
              value,
              label: t(SERVES_LABEL[value]),
            }))}
            emptyLabel={t('m10ChooseOne')}
            testId="trust-serves"
          />
          <PanelSubmit
            label={t('m8TaOpenSubmit')}
            busy={act.busy}
            testId="trust-account-submit"
          />
        </Form>
      </SidePanel>

      <SidePanel
        open={closing !== null}
        heading={t('m8TaCloseAccount')}
        closeLabel={t('commonClose')}
        onClose={() => setClosing(null)}
        error={act.error}
        testId="trust-account-close-panel"
      >
        {closing === null ? null : (
          <Form
            labels={{ closedOn: t('m8TaClosedOn') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                await closeTrustAccount(closing.id, closedOn);
                setClosing(null);
                act.say(t('m8TaClosedDone'));
                await reload();
              })
            }
          >
            <p style={cfQuietStyle}>
              {t('m8TaCloseIntro', { الحساب: accountText(closing) })}
            </p>
            <DateField
              label={t('m8TaClosedOn')}
              name="closedOn"
              value={closedOn}
              onChange={setClosedOn}
              min={closing.openedOn}
              notFuture
              required
            />
            <PanelSubmit
              label={t('m8TaCloseAccount')}
              busy={act.busy}
              testId="trust-account-close-submit"
            />
          </Form>
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}
