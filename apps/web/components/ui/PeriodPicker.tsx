'use client';

import type { CSSProperties } from 'react';

import { Button } from './Button';
import type { DataAttributes } from './data-attributes';
import { DateField } from './DateField';
import {
  periodDateField,
  periodGroup,
  periodRow,
} from './design-system.styles';

/*
 * «هذا الشهر · الشهر الماضي · مخصّص». Owner message 65 §2.
 *
 * ## THE TWO NAMED PERIODS ARE COMPUTED FROM THE READER'S OWN CALENDAR
 *
 * ⛔ NEVER FROM `toISOString()`. «This month» east of Greenwich on the 1st at 01:00 is the
 * PREVIOUS month in UTC, so a reader opening a dashboard at breakfast on the first of the month
 * would be shown last month's figures under a label saying «هذا الشهر». `monthRange` below uses
 * `getFullYear`/`getMonth`, which are local, and the dates it produces are `yyyy-mm-dd` strings
 * built by hand rather than sliced out of an ISO instant — the same rule `todayForDateInput`
 * already states one file over, and the defect `check:date-formatting` exists to catch.
 *
 * ## ⛔ AND IT DOES NOT DECIDE WHAT THE FIGURES MEAN
 *
 * It emits a `{ from, to }` pair and nothing else. Which figures a period filters, and whether a
 * report's provenance line follows it, belong to the screen — `FigurePeriod` already renders the
 * api's own `metricScope` clause and ⛔ this must not become a second source of that sentence.
 *
 * ## ⚠️ `to` IS INCLUSIVE, WHICH IS A CHOICE AND IS STATED
 *
 * «This month» ends on the last day of this month, not on the first of next. `periodEndInclusive`
 * exists in `lib/i18n/format.ts` because this product has already had to be explicit about it
 * once. A caller passing these to a query that treats `to` as exclusive loses the last day —
 * which is a whole day of premium on a month-end report.
 */

export interface PeriodRange {
  /** `yyyy-mm-dd`, inclusive. */
  from: string;
  /** `yyyy-mm-dd`, INCLUSIVE. See the note above. */
  to: string;
}

export type PeriodChoice = 'this-month' | 'last-month' | 'custom';

const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * The first and last day of a month, `offset` months from the one `now` sits in.
 *
 * Exported pure so the month-boundary arithmetic can be pinned without rendering — which is the
 * part worth pinning: January minus one is December of the previous YEAR, and the last day of a
 * month is day 0 of the next.
 */
export function monthRange(
  offset: number,
  now: Date = new Date(),
): PeriodRange {
  const year = now.getFullYear();
  const month = now.getMonth() + offset;
  // `new Date(y, m, d)` normalises an out-of-range month, so December of last year and January
  // of next both fall out of the arithmetic rather than needing a branch.
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  return {
    from: `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(first.getDate())}`,
    to: `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`,
  };
}

export interface PeriodPickerProps extends DataAttributes {
  choice: PeriodChoice;
  range: PeriodRange;
  onChange: (choice: PeriodChoice, range: PeriodRange) => void;
  /** The three words. ⛔ From the dictionary — never written in this file. */
  labels: Record<PeriodChoice, string>;
  /** The two custom-range field labels. */
  fromLabel: string;
  toLabel: string;
  /** Names the whole control for a screen reader. */
  groupLabel: string;
  /** Caps both custom fields at the reader's own today. */
  notFuture?: boolean;
  testId?: string;
  style?: CSSProperties;
}

export function PeriodPicker({
  choice,
  range,
  onChange,
  labels,
  fromLabel,
  toLabel,
  groupLabel,
  notFuture = false,
  testId = 'period-picker',
  style,
  ...dataAttributes
}: PeriodPickerProps) {
  const pick = (next: PeriodChoice) => {
    if (next === 'this-month') onChange(next, monthRange(0));
    else if (next === 'last-month') onChange(next, monthRange(-1));
    // CUSTOM KEEPS WHATEVER IS ALREADY THERE. Resetting the two dates on the way into custom
    // would discard a range the reader had typed and then stepped away from.
    else onChange(next, range);
  };

  return (
    <div
      role="group"
      aria-label={groupLabel}
      style={style ? { ...periodGroup, ...style } : periodGroup}
      data-testid={testId}
      {...dataAttributes}
    >
      <div style={periodRow}>
        {(['this-month', 'last-month', 'custom'] as const).map((option) => (
          <Button
            key={option}
            size="sm"
            variant={choice === option ? 'primary' : 'secondary'}
            onClick={() => pick(option)}
            /* `aria-pressed` rather than a selected colour alone: which period is in force is
               information, and a reader who cannot see the fill has to be told. */
            aria-pressed={choice === option}
            data-period={option}
          >
            {labels[option]}
          </Button>
        ))}
      </div>
      {choice === 'custom' ? (
        <div style={periodRow} data-period-custom="true">
          <DateField
            label={fromLabel}
            value={range.from}
            onChange={(from) => onChange('custom', { ...range, from })}
            notFuture={notFuture}
            /* The floor of the other field: a range whose end precedes its start is not a range,
               and the browser can refuse it without a sentence being needed. */
            max={range.to || undefined}
            testId="period-from"
            style={periodDateField}
          />
          <DateField
            label={toLabel}
            value={range.to}
            onChange={(to) => onChange('custom', { ...range, to })}
            notFuture={notFuture}
            min={range.from || undefined}
            testId="period-to"
            style={periodDateField}
          />
        </div>
      ) : null}
    </div>
  );
}
