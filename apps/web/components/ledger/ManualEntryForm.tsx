'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import type { NumberSeries } from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { askEntry, listAccounts } from '../../lib/ledger/ledger-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
} from '../employee/staff-form';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { typedLineStyle } from '../finance/money.styles';
import { entryAccountStyle } from './ledger.styles';
import {
  Button,
  DateField,
  EmptyState,
  Field,
  Form,
  SkeletonList,
  TextInput,
} from '../ui';
import { AccountField, takesEntries } from './shared';

interface TypedLine {
  row: number;
  accountId: string;
  debit: string;
  credit: string;
}
const blank = (row: number): TypedLine => ({
  row,
  accountId: '',
  debit: '',
  credit: '',
});
/** Thousandths, so that two sums of typed figures are compared as they are written. */
const fils = (typed: string): number => {
  const n = Number(typed.trim());
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
};

/** MODULE 14 item 4 — rent, salaries: an entry a person writes, on the office's own accounts. */
export function ManualEntryForm({
  busy,
  onSend,
}: {
  busy: boolean;
  onSend: (send: () => Promise<unknown>) => void;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => listAccounts(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  const [series, setSeries] = useState<NumberSeries | 'SHARED' | ''>('');
  const [percent, setPercent] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState([blank(1), blank(2)]);
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  const accounts = data.items.filter(takesEntries);
  if (accounts.length < 2) {
    return (
      <EmptyState
        title={t('m14sNeedsAccounts')}
        action={
          <Link href="/ledger/setup?tab=accounts">{t('m14sOpenChart')}</Link>
        }
      />
    );
  }
  const change = (row: number, next: Partial<TypedLine>) =>
    setLines((now) =>
      now.map((line) => (line.row === row ? { ...line, ...next } : line)),
    );
  const debit = lines.reduce((sum, l) => sum + fils(l.debit), 0);
  const credit = lines.reduce((sum, l) => sum + fils(l.credit), 0);
  const share = Number(percent.trim());
  // As the system cuts it: life's part rounded once, on the total, and the rest is general's.
  const ofLife =
    series === 'SHARED' && debit === credit && share > 0 && share < 100
      ? Math.round((debit * Math.round(share * 100)) / 10_000)
      : null;
  const money = (amount: number) =>
    formatMoney((amount / 1000).toFixed(3), language);

  return (
    <Form
      labels={{
        series: t('m14sSeries'),
        lifePercent: t('c1LedPercent'),
        entryDate: t('m14sColDay'),
        description: t('m14sDescription'),
        ...Object.fromEntries(
          lines.map((l) => [`account-${String(l.row)}`, t('m14sColAccount')]),
        ),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend(() =>
          askEntry({
            ...(series === 'SHARED'
              ? { lifePercent: percent.trim() }
              : { series: series as NumberSeries }),
            entryDate,
            description: description.trim(),
            lines: lines.map((l) => ({
              accountId: l.accountId,
              ...(l.debit.trim() ? { debit: l.debit.trim() } : {}),
              ...(l.credit.trim() ? { credit: l.credit.trim() } : {}),
            })),
          }),
        )
      }
    >
      <p style={cfQuietStyle}>{t('m14sWriteIntro')}</p>
      <ChoiceField
        label={t('m14sSeries')}
        hint={t('m14sSeriesHint')}
        name="series"
        required
        value={series}
        onChange={setSeries}
        options={[
          ...(['GENERAL', 'LIFE'] as const).map((value) => ({
            value,
            label: t(SERIES_LABEL[value]),
          })),
          { value: 'SHARED' as const, label: t('c1LedShared') },
        ]}
        emptyLabel={t('m10ChooseOne')}
        testId="ledger-entry-series"
      />
      {series === 'SHARED' ? (
        <TextField
          label={t('c1LedPercent')}
          hint={t('c1LedPercentHint')}
          name="lifePercent"
          required
          maxLength={5}
          dir="ltr"
          value={percent}
          onChange={setPercent}
          testId="ledger-entry-percent"
        />
      ) : null}
      <DateField
        label={t('m14sColDay')}
        name="entryDate"
        required
        notFuture
        value={entryDate}
        onChange={setEntryDate}
        testId="ledger-entry-day"
      />
      <NoteField
        label={t('m14sDescription')}
        hint={t('m14sDescriptionHint')}
        name="description"
        required
        minLength={10}
        value={description}
        onChange={setDescription}
        testId="ledger-entry-description"
      />
      {lines.map((line) => (
        <div
          key={line.row}
          style={typedLineStyle}
          data-entry-line={String(line.row)}
        >
          <div style={entryAccountStyle}>
            <AccountField
              accounts={accounts}
              label={t('m14sColAccount')}
              name={`account-${String(line.row)}`}
              value={line.accountId}
              onChange={(accountId) => change(line.row, { accountId })}
              testId={`entry-account-${String(line.row)}`}
            />
          </div>
          {(
            [
              ['debit', 'm14sDebit'],
              ['credit', 'm14sCredit'],
            ] as const satisfies readonly (readonly [string, TranslationKey])[]
          ).map(([side, label]) => (
            <Field
              key={side}
              label={t(label)}
              name={`${side}-${String(line.row)}`}
            >
              {(props) => (
                <TextInput
                  {...props}
                  name={`${side}-${String(line.row)}`}
                  inputMode="decimal"
                  dir="ltr"
                  value={line[side]}
                  onChange={(e) => change(line.row, { [side]: e.target.value })}
                  data-testid={`entry-${side}-${String(line.row)}`}
                />
              )}
            </Field>
          ))}
          {lines.length > 2 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setLines((now) => now.filter((l) => l.row !== line.row))
              }
            >
              {t('m14sRemoveLine')}
            </Button>
          ) : null}
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            setLines((now) => [
              ...now,
              blank(Math.max(...now.map((l) => l.row)) + 1),
            ])
          }
          data-testid="ledger-entry-add-line"
        >
          {t('m14sAddLine')}
        </Button>
      </div>
      <p
        style={cfLineStyle}
        role="status"
        data-testid="ledger-entry-sums"
        data-balances={debit === credit && debit > 0 ? 'yes' : 'no'}
      >
        {t(debit === credit ? 'm14sSums' : 'm14sSumsDiffer', {
          المدين: money(debit),
          الدائن: money(credit),
          الفرق: money(Math.abs(debit - credit)),
        })}
      </p>
      {ofLife === null ? null : (
        <p style={cfLineStyle} role="status" data-testid="ledger-entry-shares">
          {t('c1LedTwoEntries', {
            العامة: money(debit - ofLife),
            الحياة: money(ofLife),
          })}
        </p>
      )}
      <PanelSubmit
        label={t('m14sSendEntry')}
        busy={busy}
        testId="ledger-entry-submit"
      />
    </Form>
  );
}
