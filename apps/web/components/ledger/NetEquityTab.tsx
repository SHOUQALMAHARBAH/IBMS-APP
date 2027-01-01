'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getNetEquity,
  recordRequiredCapital,
} from '../../lib/ledger/ledger-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { LegalFigureLine } from '../regulatory-returns/shared';
import {
  Button,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../ui';
import { reportHref } from './shared';

/**
 * MODULE 14 item 8 — net equity beside the required capital, with the article that speaks of it. ⛔ No verdict:
 * the required capital is the office's own figure, and the audited accounts are what the article reads.
 */
export function NetEquityTab({ canRecord }: { canRecord: boolean }) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(() => getNetEquity(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  const { figure, required, last } = data;
  return (
    <div style={cfStackStyle} data-testid="ledger-net-equity">
      <section style={cfCardStyle}>
        <h2 style={cfHeadingStyle}>{t('m14sEquityLaw')}</h2>
        <LegalFigureLine figure={figure} testId="ledger-equity-figure" />
        <p style={cfQuietStyle}>{t('m14sEquityNoVerdict')}</p>
      </section>
      <section style={cfCardStyle}>
        <h2 style={cfHeadingStyle}>{t('m14sEquityFigures')}</h2>
        <MoneyFacts
          facts={[
            {
              term: t('m14sNetEquity'),
              key: 'net-equity',
              value: last ? (
                <Link href={reportHref('balance', { to: last.endsOn })}>
                  <strong>{formatMoney(last.netEquity, language)}</strong>
                </Link>
              ) : (
                '—'
              ),
            },
            {
              term: t('m14sRequiredCapital'),
              key: 'required',
              value: required
                ? formatMoney(required.amount, language)
                : t('m14sNotEntered'),
            },
            last?.percentOfRequired
              ? {
                  term: t('m14sEquityPercent'),
                  key: 'percent',
                  value: ltrIsolate(`${last.percentOfRequired}%`),
                }
              : null,
          ]}
        />
        {last ? (
          <p style={cfLineStyle}>
            {t('m14sEquityYear', {
              التاريخ: formatDate(last.endsOn, language),
            })}
          </p>
        ) : (
          <Note tone="info">{t('m14sEquityNoYear')}</Note>
        )}
        {last ? (
          <p style={cfQuietStyle} data-accounts-sent={last.sentOn ?? ''}>
            {last.sentOn
              ? t('m14sEquitySent', {
                  التاريخ: formatDate(last.sentOn, language),
                })
              : t('m14sEquityNotSent')}
          </p>
        ) : null}
        <p style={cfQuietStyle}>
          {t('m14sRequiredOwn')}{' '}
          {required
            ? t('m14sRequiredRecorded', {
                التاريخ: formatDate(required.recordedAt, language),
              })
            : null}
        </p>
        {canRecord ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                act.start();
                setAmount('');
                setOpen(true);
              }}
              data-testid="ledger-required-open"
            >
              {t('m14sRequiredEnter')}
            </Button>
          </div>
        ) : null}
      </section>
      <SidePanel
        open={open}
        heading={t('m14sRequiredEnter')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        error={act.error}
        testId="ledger-required-panel"
      >
        {open ? (
          <Form
            labels={{ amount: t('m14sRequiredCapital') }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                await recordRequiredCapital(amount.trim());
                setOpen(false);
                act.say(t('m14sRequiredSaved'));
                await reload();
              })
            }
          >
            <p style={cfQuietStyle}>{t('m14sRequiredOwn')}</p>
            <Field label={t('m14sRequiredCapital')} name="amount" required>
              {(props) => (
                <TextInput
                  {...props}
                  name="amount"
                  required
                  inputMode="decimal"
                  dir="ltr"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  data-testid="ledger-required-amount"
                />
              )}
            </Field>
            <PanelSubmit
              label={t('m14sSave')}
              busy={act.busy}
              testId="ledger-required-save"
            />
          </Form>
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}
