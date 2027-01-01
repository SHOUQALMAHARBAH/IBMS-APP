'use client';

import type { CSSProperties } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatNumber } from '../../lib/i18n/format';

/*
 * The page control for the five lists that grow without bound — customers,
 * policies, claims, invoices, the audit trail.
 *
 * One component, so those five behave identically. Previous/Next rather than
 * numbered pages: the endpoints are offset-paginated and ordered newest-first,
 * and a person working a queue moves through it rather than jumping to page
 * 47. Numbered pages can be added here later without touching five screens.
 *
 * The range reads "1–50 of 312" rather than "312 results", which avoids a
 * plural entirely — a count would need all six Arabic forms, and a range needs
 * none. Numbers go through `formatNumber` so they are grouped the way every
 * other figure in the app is.
 */

const barStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  marginTop: 'var(--space-3)',
  flexWrap: 'wrap',
};

/*
 * THE SAME CONTROL, ABOVE THE TABLE — and the only difference is the margin.
 *
 * Owner decision 195 ruling 2 puts the range above the rows: «عرض ١–٢٥ من …» فوق الجدول. Her walk
 * asked for it twice by name, on two different screens — *«هذا القسم "عرض 1–50 من 256 السابق
 * التالي" خليه فوق الجدول مش اخر الشاشة»* — because the range answers "how much is there", and a
 * reader asks that BEFORE reading the rows, not after scrolling past them.
 *
 * ⛔ Not a second component and ⛔ not a copy of the range arithmetic: a second home for
 * «١–٥٠ من ٢٥٦» is a second thing to get wrong, and the arithmetic is the half that would drift.
 * `marginTop` is dropped because above the table the gap belongs to the strip that holds it, and
 * a `space-between` row with no top margin is exactly the template's last filter cell.
 */
const barStyleAbove: CSSProperties = { ...barStyle, marginTop: 0 };

const buttonStyle: CSSProperties = {
  fontFamily: 'inherit',
  fontSize: 'var(--text-sm)',
  padding: 'var(--space-1) var(--space-3)',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--border-default)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  cursor: 'pointer',
};

const disabledStyle: CSSProperties = {
  ...buttonStyle,
  // Matches components/ui/Button.tsx's inert treatment. `opacity` is correct
  // here and nowhere else: axe exempts disabled controls from contrast,
  // precisely because they are not actionable.
  opacity: 0.55,
  cursor: 'not-allowed',
};

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  busy = false,
  placement = 'below',
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: number) => void;
  busy?: boolean;
  /**
   * Where the control sits relative to the rows it pages. `'above'` is the template's position
   * (decision 195 ruling 2) and drops the top margin; `'below'` is the historical one and stays
   * the default so no existing caller moves without deciding to.
   */
  placement?: 'above' | 'below';
}) {
  const { language, t } = useLanguage();

  /*
   * 🔴 A FIGURE THAT IS NOT A NUMBER DRAWS NOTHING — message 72 item 19, found by LOOKING at a
   * screenshot. `/customers` rendered «عرض ليس رقما-ليس رقما من ٥»: `apiGet<T>` is a CAST and not
   * a check, so a response missing `page` or `pageSize` reaches here as `undefined`, and
   * `0 <= undefined` is FALSE — the early return below did not fire, and `undefined * undefined
   * + 1` is `NaN`, which `formatNumber` renders in Arabic as the WORDS «ليس رقما».
   *
   * ⚠️ It takes a malformed response to produce, and that is exactly why it must fail quietly: a
   * paging bar is a convenience over a list the reader can already see, so the honest answer to
   * «I cannot compute this range» is to draw no range — the same decision the line below already
   * makes for a single page. ⛔ Not a thrown error, which would replace the whole tree over a
   * caption.
   */
  if (
    !Number.isFinite(page) ||
    !Number.isFinite(pageSize) ||
    !Number.isFinite(total) ||
    pageSize <= 0
  ) {
    return null;
  }

  // Nothing to page through: one page of results needs no control, and an
  // empty list already says so in its own empty state.
  if (total <= pageSize) return null;

  const from = page * pageSize + 1;
  const to = Math.min((page + 1) * pageSize, total);
  const isFirst = page === 0;
  const isLast = to >= total;

  return (
    <nav
      aria-label={t('pagingAria')}
      style={placement === 'above' ? barStyleAbove : barStyle}
    >
      <span
        aria-live="polite"
        style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)' }}
      >
        {t('pagingRange', {
          from: formatNumber(from, language),
          to: formatNumber(to, language),
          total: formatNumber(total, language),
        })}
      </span>
      <span style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={isFirst || busy}
          style={isFirst || busy ? disabledStyle : buttonStyle}
        >
          {t('pagingPrevious')}
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={isLast || busy}
          style={isLast || busy ? disabledStyle : buttonStyle}
        >
          {t('pagingNext')}
        </button>
      </span>
    </nav>
  );
}
