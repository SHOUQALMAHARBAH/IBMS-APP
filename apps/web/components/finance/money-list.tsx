'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ReadonlyURLSearchParams } from 'next/navigation';
import type { Paged } from '../../lib/finance/money-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { CustomerNameSearch } from '../broker-relations/shared';
import { cfRowStyle, cfStackStyle } from '../claim/claim-follow.styles';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { Button, EmptyState, ErrorState, SkeletonList } from '../ui';
import { Pagination } from '../ui/Pagination';
import {
  moneyFactStyle,
  moneyFactsStyle,
  moneyFactTermStyle,
} from './money.styles';

export const MONEY_PAGE_SIZE = 25;

/** The page a list stands on; another tab of the same list starts at its first page. */
export function usePageOf(tab: string): [number, (next: number) => void] {
  const [at, setAt] = useState({ tab, page: 0 });
  return [
    at.tab === tab ? at.page : 0,
    (next: number) => setAt({ tab, page: next }),
  ];
}

/** What a money screen shows, read again after every act. Only the newest question may answer. */
export function useMoneyData<T>(
  fetcher: () => Promise<T>,
  failKey: TranslationKey,
) {
  const { t } = useLanguage();
  const [answer, setAnswer] = useState<{
    fetcher: () => Promise<T>;
    data: T;
  } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);
  // An act that ends after another tab was opened reads that tab, and not the one it began on.
  const newest = useRef(fetcher);

  const reload = useCallback(async () => {
    const mine = ++asked.current;
    const ask = newest.current;
    setBusy(true);
    try {
      const data = await ask();
      if (mine !== asked.current) return;
      setAnswer({ fetcher: ask, data });
      setFailed(null);
    } catch (err) {
      if (mine === asked.current) setFailed(actionErrorText(err, t, failKey));
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [t, failKey]);

  useEffect(() => {
    newest.current = fetcher;
    void (async () => {
      await reload();
    })();
  }, [fetcher, reload]);

  return {
    data: answer?.data ?? null,
    /** The figures on screen answer the question asked now, and not the one before it. */
    current: answer !== null && answer.fetcher === fetcher,
    failed,
    busy,
    reload,
  };
}

/**
 * The bell opened a list for ONE record's form. The record is read by itself, whatever page of the list
 * it stands on, and handed to the screen, which keeps it: the address forgets the paper the moment it is
 * used, and the form stays open all the same. `null` says that it does not wait for that act any more.
 */
export function OpenForRecord<T>({
  read,
  onFound,
}: {
  /** `null` where the address names no record of this list. */
  read: (address: ReadonlyURLSearchParams) => Promise<{ items: T[] }> | null;
  onFound: (record: T | null, address: ReadonlyURLSearchParams) => void;
}) {
  const newest = useRef(0);
  return (
    <OpenForUnsavedPaper
      onArrive={(address) => {
        const mine = ++newest.current;
        void read(address)?.then(
          (found) => {
            if (mine === newest.current)
              onFound(found.items[0] ?? null, address);
          },
          // Not answered: the list stands, and the bell still rings for the paper.
          () => undefined,
        );
      }}
    />
  );
}

/** A failed read, with the button that asks again. */
export function MoneyLoadFailed({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  const { t } = useLanguage();
  return (
    <ErrorState
      title={title}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('m8Retry')}
        </Button>
      }
      data-testid="money-load-failed"
    />
  );
}

/** Search, pages, and the four states of a list. The rows are the caller's. */
export function MoneyList<T>({
  page,
  failed,
  busy,
  onRetry,
  onPage,
  onSearch,
  searchKey,
  searched,
  empty,
  testId,
  children,
}: {
  page: Paged<T> | null;
  failed: string | null;
  busy: boolean;
  onRetry: () => void;
  onPage: (next: number) => void;
  onSearch?: (term: string) => void;
  searchKey?: TranslationKey;
  searched?: string;
  empty: { title: string; next?: string; action?: ReactNode };
  testId: string;
  children: (items: T[]) => ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfStackStyle} data-testid={testId}>
      {onSearch ? (
        <CustomerNameSearch
          onSearch={onSearch}
          testId={`${testId}-search`}
          labelKey={searchKey}
        />
      ) : null}
      {failed ? (
        <MoneyLoadFailed title={failed} onRetry={onRetry} />
      ) : page === null ? (
        <SkeletonList rows={5} label={t('commonLoading')} />
      ) : page.items.length === 0 ? (
        <EmptyState
          title={searched ? t('m8NothingFound') : empty.title}
          description={searched ? t('m8NothingFoundNext') : empty.next}
          action={searched ? undefined : empty.action}
          data-testid={`${testId}-empty`}
        />
      ) : (
        <>
          <Pagination
            page={page.page}
            pageSize={page.pageSize}
            total={page.total}
            onPageChange={onPage}
            busy={busy}
            placement="above"
          />
          {children(page.items)}
        </>
      )}
    </div>
  );
}

/** The facts of one card, each under its own name. An absent one is left out. */
export function MoneyFacts({
  facts,
}: {
  facts: readonly ({ term: string; value: ReactNode; key?: string } | null)[];
}) {
  return (
    <dl style={moneyFactsStyle}>
      {facts.map((fact) =>
        fact === null ? null : (
          <div key={fact.term} style={moneyFactStyle} data-fact={fact.key}>
            <dt style={moneyFactTermStyle}>{fact.term}</dt>
            <dd style={moneyFactStyle}>{fact.value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

/** Which part of a list is shown: one pressed button among a few, each with its count where known. */
export function StateButtons<K extends string>({
  label,
  value,
  onChange,
  options,
  testId,
}: {
  label: string;
  value: K;
  onChange: (next: K) => void;
  options: readonly { value: K; label: string; count?: number }[];
  testId: string;
}) {
  const { language } = useLanguage();
  return (
    <div
      role="group"
      aria-label={label}
      style={cfRowStyle}
      data-testid={testId}
    >
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="sm"
          variant={option.value === value ? 'primary' : 'secondary'}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          data-state={option.value}
        >
          {option.label}
          {option.count === undefined
            ? ''
            : ` (${formatNumber(option.count, language)})`}
        </Button>
      ))}
    </div>
  );
}
