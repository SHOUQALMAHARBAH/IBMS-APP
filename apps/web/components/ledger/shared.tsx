'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import type { Language, TranslationKey } from '../../lib/i18n/translations';
import type {
  Account,
  AccountKind,
  AccountRef,
  CommissionBasis,
  Entry,
  EntryKind,
  EntryNumber,
  Parties,
  ReportFilter,
} from '../../lib/ledger/ledger-api';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { ChoiceField } from '../employee/staff-form';
import { StateButtons } from '../finance/money-list';
import { Note } from '../ui';
import { Ltr } from '../ui/Ltr';

export const ACCOUNT_KIND_LABEL: Record<AccountKind, TranslationKey> = {
  ASSET: 'm14sKindAsset',
  LIABILITY: 'm14sKindLiability',
  EQUITY: 'm14sKindEquity',
  INCOME: 'm14sKindIncome',
  EXPENSE: 'm14sKindExpense',
};
/** Which of the two the income of commission is, in one financial year. */
export const BASIS_LABEL: Record<CommissionBasis, TranslationKey> = {
  EARNED: 'm14sBasisEarned',
  RECEIVED: 'm14sBasisReceived',
};
const ENTRY_KIND_LABEL: Record<EntryKind, TranslationKey> = {
  EVENT: 'm14sEntryEvent',
  MANUAL: 'm14sEntryManual',
  REVERSAL: 'm14sEntryReversal',
  YEAR_CLOSE: 'm14sEntryYearClose',
};

/** What the ledger calls a kind of movement, and one part of it. `ledger-words.test.ts` holds every one. */
export const eventLabel = (kind: string): TranslationKey =>
  `m14lEvent_${kind}` as TranslationKey;
export const partLabel = (part: string): TranslationKey =>
  `m14lPart_${part}` as TranslationKey;

export const accountName = (a: AccountRef, language: Language): string =>
  language === 'AR' ? a.nameAr : (a.nameEn ?? a.nameAr);
/** «1100 الصندوق», in a list or a sentence. */
export const accountText = (a: AccountRef, language: Language): string =>
  `${ltrIsolate(a.code)} ${accountName(a, language)}`;

export function reportHref(
  tab: string,
  values: Record<string, string | null | undefined>,
): string {
  const address = new URLSearchParams({ tab });
  for (const [name, value] of Object.entries(values)) {
    if (value) address.set(name, value);
  }
  return `/ledger/reports?${address.toString()}`;
}

/** An account, opening its own entries for the days and the type it was read with. */
export function AccountLink({
  account,
  filter = {},
  children,
}: {
  account: AccountRef;
  filter?: ReportFilter;
  /** The figure that opens it, in place of its name. */
  children?: ReactNode;
}) {
  const { language } = useLanguage();
  const { user } = useAuth();
  const words = children ?? (
    <>
      <Ltr>{account.code}</Ltr> <bdi>{accountName(account, language)}</bdi>
    </>
  );
  if (!hasPermission(user, 'ledger.read'))
    return <span data-account={account.code}>{words}</span>;
  return (
    <Link
      href={reportHref('account', {
        account: account.id,
        from: filter.from,
        to: filter.to,
        series: filter.series,
        closing: filter.afterClosing === false ? '0' : null,
      })}
      data-account={account.code}
    >
      {words}
    </Link>
  );
}

/** The accounts an entry can be written on: in force, with nothing under them. */
export const takesEntries = (a: Account): boolean =>
  a.retiredOn === null && !a.gathers;

/** The ledger's wire names a company as the register does; a screen shows the one name of the reader's language. */
export const ledgerInsurerName = (
  i: { legalName: string; legalNameAr: string | null },
  language: Language,
) => insurerDisplayName({ name: i.legalName, nameAr: i.legalNameAr }, language);

export function AccountField({
  accounts,
  label,
  hint,
  name,
  value,
  onChange,
  required = true,
  testId,
}: {
  accounts: readonly Account[];
  label: string;
  hint?: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  testId: string;
}) {
  const { t, language } = useLanguage();
  return (
    <ChoiceField
      label={label}
      hint={hint}
      name={name}
      required={required}
      value={value}
      onChange={onChange}
      options={accounts.map((a) => ({
        value: a.id,
        label: accountText(a, language),
      }))}
      emptyLabel={t('m14sChooseAccount')}
      testId={testId}
    />
  );
}

export type SeriesPick = NumberSeries | 'ALL';
/** Art. 17/د: general and life can always be told apart. Both together is the whole office. */
export function SeriesChoice({
  value,
  onChange,
  all = true,
}: {
  value: SeriesPick;
  onChange: (next: SeriesPick) => void;
  all?: boolean;
}) {
  const { t } = useLanguage();
  const each = (['GENERAL', 'LIFE'] as const).map((series) => ({
    value: series as SeriesPick,
    label: t(SERIES_LABEL[series]),
  }));
  return (
    <StateButtons
      label={t('m14sSeries')}
      value={value}
      onChange={onChange}
      options={
        all ? [{ value: 'ALL', label: t('m14sSeriesAll') }, ...each] : each
      }
      testId="ledger-series"
    />
  );
}

export const entryNumberText = (
  n: EntryNumber,
  t: ReturnType<typeof useLanguage>['t'],
): string => t('m14sEntryNo', { الرقم: invoiceNumberText(n, t) });

export function EntryLink({ entry }: { entry: EntryNumber }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  if (!hasPermission(user, 'ledger.read'))
    return <span data-entry={entry.id}>{entryNumberText(entry, t)}</span>;
  return (
    <Link href={`/ledger?tab=entries&entry=${entry.id}`} data-entry={entry.id}>
      {entryNumberText(entry, t)}
    </Link>
  );
}

/** What happened, in one line: the kind of movement, or what a person wrote. */
export function EntryWhat({
  entry,
}: {
  entry: Pick<
    Entry,
    | 'kind'
    | 'opening'
    | 'eventKind'
    | 'description'
    | 'reverses'
    | 'reversedBy'
    | 'yearEndsOn'
  >;
}) {
  const { t, language } = useLanguage();
  return (
    <>
      {entry.eventKind ? (
        t(eventLabel(entry.eventKind))
      ) : entry.description ? (
        <bdi>{entry.description}</bdi>
      ) : entry.yearEndsOn ? (
        t('m14sClosingOf', { التاريخ: formatDate(entry.yearEndsOn, language) })
      ) : (
        t(ENTRY_KIND_LABEL[entry.kind])
      )}
      {entry.kind !== 'EVENT' &&
      (entry.eventKind !== null || entry.description !== null) ? (
        <p style={cfQuietStyle}>
          {t(entry.opening ? 'c1LedOpening' : ENTRY_KIND_LABEL[entry.kind])}
        </p>
      ) : null}
      {entry.reverses ? (
        <p style={cfQuietStyle}>
          {t('m14sReverses')} <EntryLink entry={entry.reverses} />
        </p>
      ) : null}
      {entry.reversedBy ? (
        <p style={cfQuietStyle}>
          {t('m14sReversedBy')} <EntryLink entry={entry.reversedBy} />
        </p>
      ) : null}
    </>
  );
}

/** Whose it is. A link stands only where this reader may open what it leads to. */
export function PartyLines({
  row,
  series,
}: {
  row: Pick<Parties, 'customer' | 'policy'> & Partial<Parties>;
  series?: NumberSeries;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const { customer, insurer, policy } = row;
  if (!customer && !insurer && !policy) return <>—</>;
  const numbered = customer
    ? t('m11sCustomerNumbered', { الرقم: String(customer.number) })
    : '';
  return (
    <>
      {customer ? (
        <p>
          {customer.name === null ? (
            numbered
          ) : hasPermission(user, 'customer.360-view.read') ? (
            <Link href={`/customers/${customer.id}`}>
              <bdi>{customer.name}</bdi>
            </Link>
          ) : (
            <bdi>{customer.name}</bdi>
          )}
        </p>
      ) : null}
      {insurer ? (
        <p>
          <Link href={reportHref('insurer', { insurer: insurer.id, series })}>
            <bdi>{ledgerInsurerName(insurer, language)}</bdi>
          </Link>
        </p>
      ) : null}
      {policy ? (
        <p style={cfQuietStyle}>
          {hasPermission(user, 'policy.read') ? (
            <Link href={`/policies/${policy.id}`}>
              {policy.policyNumber ? (
                <Ltr>{policy.policyNumber}</Ltr>
              ) : (
                t('m9cColPolicy')
              )}
            </Link>
          ) : policy.policyNumber ? (
            <Ltr>{policy.policyNumber}</Ltr>
          ) : (
            t('m9cColPolicy')
          )}
        </p>
      ) : null}
    </>
  );
}

/** ⛔ A statement never hides what is not in it: how many movements still wait for an account. */
export function StillWaiting({
  waiting,
  noEntry,
}: {
  waiting: number;
  noEntry: number;
}) {
  const { t } = useLanguage();
  return (
    <>
      {waiting > 0 ? (
        <Note tone="warning" data-testid="ledger-still-waiting">
          {t('m14sStillWaiting', { العدد: String(waiting) })}{' '}
          <Link href="/ledger?tab=waiting">{t('m14sSeeWaiting')}</Link>
        </Note>
      ) : null}
      {noEntry > 0 ? (
        <p style={cfQuietStyle} data-testid="ledger-no-entry">
          {t('m14sNoEntryCount', { العدد: String(noEntry) })}
        </p>
      ) : null}
    </>
  );
}
