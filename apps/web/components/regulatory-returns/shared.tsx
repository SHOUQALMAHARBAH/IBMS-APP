'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatNumber } from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { legalFigureText } from '../../lib/legal-value/legal-value-unit';
import { saveBlob } from '../../lib/download-blob';
import type { Language } from '../../lib/i18n/translations';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { LegalFigure } from '../../lib/regulatory-returns/regulatory-returns-api';
import { Button, ErrorState, Field, Select } from '../ui';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import {
  rrFigureStyle,
  rrFigureTermStyle,
  rrFigureValueStyle,
  rrYearFieldStyle,
} from './regulatory-returns.styles';

/*
 * MODULE 12 part 3 — what the five tabs of `/regulator-returns` share.
 *
 * Each tab is its own component and reads its own route: a tab that is not open asks for nothing,
 * and one tab's refusal never empties another.
 */

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

/**
 * Each tab words its own refusal, with its codes as literals: `screen-copy.test.ts` reads every call
 * and cannot follow a code held in a variable. Declared at module level so the read is not repeated.
 */
export type TabRefusal = (t: Translate) => string;

/** A refused read names what was refused; anything else is the load sentence, with what to do. */
export function loadErrorText(
  err: unknown,
  t: Translate,
  refusal: TabRefusal,
): string {
  return isPermissionRefused(err)
    ? refusal(t)
    : actionErrorText(err, t, 'm12cLoadError');
}

/**
 * One tab's one read. `fetcher` changes when what is asked for changes (the year), and the last
 * question asked is the only answer kept — an older answer arriving late is dropped.
 */
export function useTabData<T>(fetcher: () => Promise<T>, refusal: TabRefusal) {
  const { t } = useLanguage();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++asked.current;
    setBusy(true);
    try {
      const answer = await fetcher();
      if (mine !== asked.current) return;
      setData(answer);
      setError(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setError(loadErrorText(err, t, refusal));
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [fetcher, t, refusal]);

  useEffect(() => {
    void (async () => {
      await reload();
    })();
  }, [reload]);

  return { data, setData, error, busy, reload };
}

/** The load failed: the sentence, and the button that asks again. */
export function LoadFailed({
  message,
  onRetry,
  testId,
}: {
  message: string;
  onRetry: () => void;
  testId: string;
}) {
  const { t } = useLanguage();
  return (
    <ErrorState
      title={message}
      data-testid={testId}
      action={
        <Button
          variant="secondary"
          onClick={onRetry}
          data-testid={`${testId}-retry`}
        >
          {t('m12cRetry')}
        </Button>
      }
    />
  );
}

export function YearSelect({
  years,
  value,
  onChange,
  testId,
}: {
  years: readonly number[];
  value: number;
  onChange: (year: number) => void;
  testId: string;
}) {
  const { t } = useLanguage();
  const offered = years.includes(value) ? years : [value, ...years];
  return (
    <Field label={t('m12cYear')} name="year" style={rrYearFieldStyle}>
      {(props) => (
        <Select
          {...props}
          name="year"
          value={String(value)}
          onChange={(e) => onChange(Number(e.target.value))}
          data-testid={testId}
        >
          {offered.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** A percentage, read left to right inside an Arabic sentence. */
export function percentText(value: number, language: Language): string {
  return ltrIsolate(`${formatNumber(value, language)}%`);
}

/** One figure with its name over it. */
export function FigureBox({
  term,
  children,
  testId,
}: {
  term: string;
  children: ReactNode;
  testId: string;
}) {
  return (
    <div style={rrFigureStyle} data-testid={testId}>
      <dt style={rrFigureTermStyle}>{term}</dt>
      <dd style={rrFigureValueStyle}>{children}</dd>
    </div>
  );
}

/**
 * A figure the instructions state, as the legal-values register names it: the register's own
 * name, the number, and the article by the string the api sends. Nothing of the text is reworded.
 */
export function LegalFigureLine({
  figure,
  testId,
}: {
  figure: LegalFigure | null;
  testId: string;
}) {
  const { t, language } = useLanguage();
  if (figure === null) {
    return (
      <p style={cfQuietStyle} data-testid={testId} data-figure="none">
        {t('m12cFigureMissing')}
      </p>
    );
  }
  return (
    <p style={cfQuietStyle} data-testid={testId} data-figure={figure.code}>
      {t('m12cFigureLine', {
        الاسم: figure.nameAr,
        الرقم: legalFigureText(figure.value, figure.kind, language),
      })}
      {figure.article ? (
        <>
          {' — '}
          <bdi>{figure.article}</bdi>
        </>
      ) : null}
    </p>
  );
}

/** A long list shows its first rows and a button for the rest, so a tab stays near one screen. */
export function useShownRows<T>(rows: readonly T[], first: number) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, first);
  return { shown, all, setAll, hidden: rows.length - shown.length };
}

export function ShowAllButton({
  total,
  all,
  hidden,
  onToggle,
  testId,
}: {
  total: number;
  all: boolean;
  hidden: number;
  onToggle: () => void;
  testId: string;
}) {
  const { t } = useLanguage();
  if (!all && hidden === 0) return null;
  return (
    <div>
      <Button variant="ghost" size="sm" onClick={onToggle} data-testid={testId}>
        {all ? t('m12cShowFewer') : t('m12cShowAll', { العدد: total })}
      </Button>
    </div>
  );
}

const EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/**
 * Opens a stored paper. Where the record kept the file's own name it is saved under it; where
 * it did not, the name is the screen's word for the paper with the extension of what arrived.
 */
export function OpenPaperButton({
  label,
  fileName,
  fallbackName,
  fetchPaper,
  testId,
}: {
  label: string;
  fileName: string | null;
  fallbackName: string;
  fetchPaper: () => Promise<Blob>;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          fetchPaper()
            .then((blob) => {
              const extension = EXTENSION[blob.type];
              saveBlob(
                blob,
                fileName ??
                  (extension ? `${fallbackName}.${extension}` : fallbackName),
              );
            })
            .catch((err: unknown) =>
              setError(actionErrorText(err, t, 'm12cDownloadError')),
            )
            .finally(() => setBusy(false));
        }}
        data-testid={testId}
      >
        {label}
      </Button>
      {error ? <span role="alert"> {error}</span> : null}
    </span>
  );
}
