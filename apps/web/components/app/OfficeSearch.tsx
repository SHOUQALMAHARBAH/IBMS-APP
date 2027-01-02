'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { invoiceNameText } from '../../lib/finance/invoice-number';
import {
  SEARCH_KIND_CODES,
  foundHref,
  searchTheOffice,
  type FoundRow,
  type SearchAnswer,
  type SearchKind,
} from '../../lib/search/office-search-api';
import { Badge } from '../ui';
import { claimEscape } from '../ui/escape-claim';
import { withWesternDigits } from '../ui/normalize-for-search';
import {
  officeSearchInputStyle,
  officeSearchListStyle,
  officeSearchLineStyle,
  officeSearchNameStyle,
  officeSearchOptionStyle,
  officeSearchStyle,
  officeSearchWordStyle,
  officeSearchWordsStyle,
} from './office-search.styles';

const WAIT_MS = 250;

/**
 * ONE SEARCH ABOVE EVERY SCREEN — owner decision 252 item 2. A customer, a policy, a claim, an invoice or an
 * application, by a name or a number. What a person may not open is never found: the server decides that, kind by
 * kind. A reader who may open none of the five has no box.
 */
export function OfficeSearch() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<{
    of: string;
    said: SearchAnswer | null;
    error: string | null;
  } | null>(null);
  const [active, setActive] = useState(-1);

  const typed = withWesternDigits(term).trim().replace(/\s+/g, ' ');
  const enough = typed.length >= 3 || /^\d+$/.test(typed);

  useEffect(() => {
    if (!enough) return;
    let left = false;
    const timer = setTimeout(() => {
      searchTheOffice(typed)
        .then((said) => {
          if (!left) setAnswer({ of: typed, said, error: null });
        })
        .catch((err: unknown) => {
          if (!left) {
            setAnswer({
              of: typed,
              said: null,
              error: actionErrorText(err, t, 'c1SrError'),
            });
          }
        });
    }, WAIT_MS);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [typed, enough, t]);

  useEffect(() => {
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  if (
    !user ||
    !Object.values(SEARCH_KIND_CODES)
      .flat()
      .some((code) => hasPermission(user, code))
  ) {
    return null;
  }

  // Only the answer to what stands in the box now is shown.
  const now = enough && answer?.of === typed ? answer : null;
  const rows = (now?.said?.found ?? []).flatMap(({ kind, rows: of }) =>
    of.map((row) => ({ kind, row })),
  );
  const more = now?.said?.found.some((f) => f.more) ?? false;

  function go(at: number) {
    const chosen = rows[at];
    if (!chosen) return;
    setOpen(false);
    setTerm('');
    setActive(-1);
    router.push(foundHref(chosen.kind, chosen.row));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && open) {
      claimEscape(event.nativeEvent);
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (rows.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((at) => (at + step + rows.length) % rows.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(active < 0 ? 0 : active);
    }
  }

  /** What tells this one from another of the same kind. */
  function called(kind: SearchKind, row: FoundRow): string {
    if (kind === 'CUSTOMER') {
      return t('c1SrCustomerNumber', {
        الرقم: ltrIsolate(String(row.customerNumber)),
      });
    }
    if (kind === 'INVOICE') {
      return invoiceNameText(
        {
          invoiceNumber: row.invoiceNumber,
          openingBalance: row.invoiceNumber
            ? null
            : { oldReference: row.reference },
        },
        t,
      );
    }
    return row.reference ? ltrIsolate(row.reference) : t('c1SrNoNumber');
  }
  const details = (row: FoundRow) =>
    [
      language === 'AR' ? (row.lineAr ?? row.line) : row.line,
      language === 'AR' ? (row.insurerAr ?? row.insurer) : row.insurer,
      row.on ? formatDate(row.on, language) : null,
    ].filter((part): part is string => !!part);

  const word = !enough
    ? t('c1SrSHORT')
    : now === null
      ? t('c1SrSearching')
      : (now.error ??
        (now.said!.nationalNumber
          ? t('c1SrNational')
          : rows.length === 0
            ? t('c1SrNothing')
            : more
              ? t('c1SrMore')
              : t('c1SrCount', { العدد: String(rows.length) })));

  return (
    <div
      ref={box}
      style={officeSearchStyle}
      data-office-search
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <input
        type="search"
        role="combobox"
        aria-expanded={open && typed !== ''}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        aria-label={t('c1SrLabel')}
        aria-describedby={`${id}-word`}
        placeholder={t('c1SrPlaceholder')}
        autoComplete="off"
        maxLength={120}
        value={term}
        onChange={(event) => {
          setTerm(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        style={officeSearchInputStyle}
        data-testid="office-search"
      />
      {open && typed !== '' ? (
        <div style={officeSearchListStyle} data-testid="office-search-found">
          <div role="listbox" id={`${id}-list`} aria-label={t('c1SrLabel')}>
            {rows.map(({ kind, row }, at) => (
              <div
                key={`${kind}-${row.id}`}
                id={`${id}-${at}`}
                role="option"
                aria-selected={at === active}
                style={officeSearchOptionStyle(at === active)}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(at)}
                onClick={() => go(at)}
                data-found-kind={kind}
              >
                <div style={officeSearchWordsStyle}>
                  <span style={officeSearchNameStyle}>
                    <bdi>{row.customerName}</bdi>
                  </span>
                  <span style={officeSearchLineStyle}>
                    <bdi>{called(kind, row)}</bdi>
                    {details(row).map((part) => (
                      <span key={part}>
                        {' · '}
                        <bdi>{part}</bdi>
                      </span>
                    ))}
                  </span>
                </div>
                <Badge tone={kind === 'CUSTOMER' ? 'info' : 'neutral'}>
                  {t(`c1SrKind${kind}`)}
                </Badge>
              </div>
            ))}
          </div>
          <p
            id={`${id}-word`}
            role="status"
            style={officeSearchWordStyle}
            data-testid="office-search-word"
          >
            {word}
          </p>
        </div>
      ) : null}
    </div>
  );
}
