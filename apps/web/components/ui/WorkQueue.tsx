'use client';

import type { CSSProperties } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import {
  queueAbout,
  queueAct,
  queueAge,
  queueBody,
  queueCount,
  queueFill,
  queueItem,
  queueList,
  queueRow,
  queueTrack,
  queueWhat,
} from './design-system.styles';

/*
 * WHAT IS WAITING ON THIS PERSON. Owner decision 183 ruling 5; the design system's own
 * `WorkQueue`, and the top layer of owner decision 182 ruling 1.
 *
 * Its README: *«what it is, the record it belongs to, and how close it is to its limit — a thin
 * bar from 0 to the follow-up threshold (working days elapsed / «حد المتابعة»)»*, *«Use on every
 * role's home instead of section cards. One click opens the record. Ordered by nearest to its
 * limit.»*
 *
 * ## ⛔ IT DOES NOT SORT, AND THAT IS DELIBERATE
 *
 * «Ordered by nearest to its limit» is the CALLER's job, because the caller is the only thing
 * that knows what «nearest» means across rows of different KINDS. An RFQ waiting 9 of 10 working
 * days and a draft assessment with no limit at all are not comparable by any arithmetic this
 * component could do, and a sort invented here would silently reorder a list the server had
 * already ranked. `sortByUrgency` is exported for the common case and the caller applies it.
 *
 * ## ⛔ AND A ROW IS NOT RENDERED FOR SOMETHING THE READER CANNOT OPEN
 *
 * Owner decision 182 ruling 1: «ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول». The caller
 * filters by permission BEFORE building rows — this component has no permission knowledge and
 * must not grow any, or the check ends up in two places and the screen's own gate stops being
 * the authority.
 *
 * ## ⚠️ THE BAR IS A PROPORTION OF A REAL LIMIT, NEVER OF A GUESS
 *
 * `elapsed` and `limit` are both working-day counts the server computed. A row with no limit
 * shows its age in words and NO bar: a bar with an invented denominator reads as «80% of the way
 * to something» when there is no something.
 */

export type QueueTone = 'normal' | 'warning' | 'danger';

export interface QueueRow {
  /** Stable key, and the hook a test finds the row by. */
  id: string;
  /** What is waiting — the kind, from the dictionary. */
  what: string;
  /** Which record it is about: a customer name, a policy number. ⛔ Never an id. */
  about: string;
  /** Where it opens. ⛔ Required: a row that opens nothing is not work. */
  /**
   * 🔴 `null` FOR A ROW THAT OPENS NOTHING — WALK FINDING S3, and the owner's rule in message 77:
   * *«every home item and every «ابدأ جديد» opens the exact record or a list filtered to exactly
   * the counted rows, OR IT IS NOT SHOWN»*.
   *
   * ⚠️ The row that forced it is `legal_value_changed`, and its `href: '/'` was a CONSIDERED
   * choice, argued at length in `notification.service.ts`: `/provider-legal-values` carries a
   * PLATFORM code no office role holds, and `GET /legal-values` has zero grants across all twelve
   * seeded roles — so there is no screen to send the reader to. The reasoning was right and the
   * conclusion was wrong: it made the row PRESSABLE and pointed it at the page the reader is
   * already on. «يُضغَط ولا يحدث شيء.»
   *
   * ⟶ With `null` the row renders as a plain block — no anchor, no act label, no hover lift. It
   *   still carries its whole content, which for this row is the figure, the old value, the new
   *   one, the date and the article.
   */
  href: string | null;
  /** Working days elapsed, and the threshold it is measured against. */
  elapsed?: number;
  limit?: number;
  /** The age in words, from the dictionary, e.g. «٩ أيام عمل». Shown beside the bar. */
  ageLabel?: string;
  /**
   * 🔴 WHAT PRESSING THIS ROW DOES, IN WORDS — owner §0b of message 73: *«one action button that
   * opens the filtered list («افتح» is not enough: name the act, e.g. «أسنِد دوراً»)»*.
   *
   * ⛔ IT IS DRAWN INSIDE THE ROW'S OWN LINK, NOT AS A SECOND CONTROL. «The whole row is a link»
   * and «an action button» cannot both be literally true — a `<button>` or `<a>` nested in an
   * `<a>` is invalid HTML and gives a keyboard reader two stops for one destination. ⟶ So it is
   * the link's trailing element, drawn as a button: one click target, and the act is the last
   * thing in the link's accessible name.
   *
   * ⚠️ Optional, because the caller decides. A row whose destination has no single act to name is
   * better with no word than with «افتح», which is the thing §0b rules out.
   */
  actLabel?: string;
  tone?: QueueTone;
}

/**
 * Nearest to its limit first; a row with no limit sorts last.
 *
 * Exported and pure so the ordering can be pinned without rendering. ⚠️ The tie-break is the
 * row's own `id`, so two rows at the same fraction keep a STABLE order — without it the list
 * reorders itself between renders, which is the under-specified-selection defect this repository
 * has already paid for in a paginated query.
 */
export function sortByUrgency(rows: readonly QueueRow[]): QueueRow[] {
  const fraction = (r: QueueRow): number =>
    r.limit && r.limit > 0 && r.elapsed !== undefined ? r.elapsed / r.limit : -1;
  return [...rows].sort((a, b) => {
    const d = fraction(b) - fraction(a);
    return d !== 0 ? d : a.id.localeCompare(b.id);
  });
}

export interface WorkQueueProps extends DataAttributes {
  rows: readonly QueueRow[];
  /** Names the list, e.g. «شغلي اليوم». */
  label: string;
  /** Read out beside the bar, naming what the proportion is of, e.g. «من حد المتابعة». */
  limitLabel?: string;
  style?: CSSProperties;
}

export function WorkQueue({ rows, label, limitLabel, style, ...dataAttributes }: WorkQueueProps) {
  return (
    <ul aria-label={label} style={style ? { ...queueList, ...style } : queueList} {...dataAttributes}>
      {rows.map((row, i) => {
        const tone = row.tone ?? 'normal';
        const hasBar = row.limit !== undefined && row.limit > 0 && row.elapsed !== undefined;
        /* ⚠️ The element is chosen once, by the row's own `href`. See the prop's note. */
        const Tag = row.href === null ? 'div' : 'a';
        // Clamped: an overdue row is at the end of its bar, not past it.
        const pct = hasBar
          ? Math.min(100, Math.max(0, ((row.elapsed as number) / (row.limit as number)) * 100))
          : 0;
        return (
          <li key={row.id} style={queueItem}>
            {/*
              ⚠️ `className` CARRIES THE HOVER AND FOCUS LAYER, exactly as `Button` does for its
              fill: the inline declaration reads `var(--queue-ground)` / `var(--queue-shadow)` and
              `globals.css` moves those two values on `:hover` and `:focus-visible`. ⛔ Never an
              `onMouseEnter` with state, which would make every card re-render the list.
            */}
            {/*
              ⚠️ AN ANCHOR OR A BLOCK, DECIDED BY `href` — walk finding S3. ⛔ Not an anchor with
              `href={undefined}`: that renders an `<a>` with no destination, which is still focusable
              in some browsers, still shows a pointer in none, and tells a screen reader «link».
            */}
            <Tag
              {...(row.href === null
                ? {}
                : { href: row.href, className: 'ws-queue-row' })}
              data-queue-row={row.id}
              style={queueRow(tone)}
            >
              {/*
                🔴 THE COUNT LEADS, AND READING THE PICTURE IS WHAT SAID SO. The first
                redesign put `ageLabel` in the figure slot and left `about` as a quiet line — and
                `about` is `String(w.count)`, a bare NUMBER, while `ageLabel` is a SENTENCE
                («أقدمها منذ ٧ أيام عمل»). So the prose was set at `--text-xl` semibold and
                shouted over the subject, and the one real figure on the card was the smallest
                thing on it. The two were simply the wrong way round.

                ⚠️ The count is `aria-hidden` here because the row's accessible name already
                reads it in order — subject, count, age, act — and a figure repeated twice reads
                as two different numbers to somebody who cannot see the layout.
              */}
              <span style={queueCount} data-queue-count={row.id}>
                {row.about}
              </span>
              <span style={queueBody}>
                <strong style={queueWhat}>{row.what}</strong>
                {row.ageLabel ? (
                  <span style={queueAbout}>{row.ageLabel}</span>
                ) : null}
              </span>
              <span style={queueAge}>
                {/*
                  🔴 THE ELAPSED FIGURE IS THE FIGURE NOW, NOT A CAPTION UNDER A STRIP. It was
                  `--text-xs` in the same muted ink as everything else on the row, so «٦ أيام
                  عمل» — the thing that decides which card a broker picks up first — was the
                  smallest text on the screen.
                */}

                {hasBar ? (
                  <>
                    <span aria-hidden="true" data-queue-bar={row.id} style={queueTrack}>
                      <span style={queueFill(pct, tone)} />
                    </span>
                    {/* ⛔ THE BAR IS NOT THE ONLY STATEMENT OF THE FIGURE. A proportion drawn as
                        a 5rem strip tells a screen-reader user nothing; the sentence does. */}
                    <span style={VISUALLY_HIDDEN}>
                      {`${row.elapsed} / ${row.limit}${limitLabel ? ` ${limitLabel}` : ''}`}
                    </span>
                  </>
                ) : null}
              </span>
              {/*
                THE ACT, LAST IN THE ROW AND LAST IN ITS ACCESSIBLE NAME. ⛔ `aria-hidden` is NOT
                set on it: it is the only thing on the row that says what pressing it does, and
                hiding that from a screen reader would leave «12 · 6 working days» and no verb.
              */}
              {/* ⛔ NO ACT LABEL ON A ROW THAT OPENS NOTHING. «راجِع القيمة» beside a block that
                  cannot be pressed is the defect S3 is, one layer up. */}
              {row.actLabel && row.href !== null ? (
                <span data-queue-act={row.id} style={queueAct(tone)}>
                  {row.actLabel}
                </span>
              ) : null}
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}
