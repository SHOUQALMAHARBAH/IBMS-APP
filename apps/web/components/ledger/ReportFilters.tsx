'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { LedgerYear, ReportFilter } from '../../lib/ledger/ledger-api';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import { cfStackStyle } from '../claim/claim-follow.styles';
import { ChoiceField } from '../employee/staff-form';
import { DateField } from '../ui';
import { ledgerFiltersStyle } from './ledger.styles';
import { SeriesChoice, type SeriesPick } from './shared';

export interface RangePick {
  from: string;
  to: string;
  series: SeriesPick;
}

/** The days a statement is read for: what the address says, and until then the year that is running. */
export function useReportRange(
  years: readonly LedgerYear[],
  today: string,
): [RangePick, (next: RangePick) => void] {
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<RangePick>();
  const running = years.find((y) => y.startsOn <= today && today <= y.endsOn);
  const series = address.get('series');
  const arrived: RangePick = {
    // An address that names a day speaks of its own range, and an absent first day is «from the beginning».
    from:
      address.get('from') ??
      (address.has('to') || address.has('account')
        ? ''
        : (running?.startsOn ?? '')),
    to: address.get('to') ?? '',
    series: series === 'GENERAL' || series === 'LIFE' ? series : 'ALL',
  };
  return [picked ?? arrived, setPicked];
}

export const filterOf = (range: RangePick): ReportFilter => ({
  from: range.from || undefined,
  to: range.to || undefined,
  series: range.series === 'ALL' ? undefined : range.series,
});

export function ReportFilters({
  years,
  today,
  value,
  onChange,
  untilOnly = false,
  bothSeries = true,
}: {
  years: readonly LedgerYear[];
  today: string;
  value: RangePick;
  onChange: (next: RangePick) => void;
  /** A balance sheet stands on one day. */
  untilOnly?: boolean;
  bothSeries?: boolean;
}) {
  const { t, language } = useLanguage();
  const [other, setOther] = useState(false);
  const year = other
    ? ''
    : (years.find(
        (y) =>
          // An empty last day is «until today», which is the year that is running.
          (value.to === y.endsOn ||
            (value.to === '' && y.startsOn <= today && today <= y.endsOn)) &&
          (untilOnly || value.from === y.startsOn),
      )?.id ?? '');
  return (
    <div style={cfStackStyle} data-testid="ledger-report-filters">
      <SeriesChoice
        all={bothSeries}
        value={bothSeries || value.series !== 'ALL' ? value.series : 'GENERAL'}
        onChange={(series) => onChange({ ...value, series })}
      />
      <div style={ledgerFiltersStyle}>
        {years.length === 0 ? null : (
          <ChoiceField
            label={t('m14sYear')}
            name="year"
            value={year}
            onChange={(id) => {
              const chosen = years.find((y) => y.id === id);
              setOther(chosen === undefined);
              if (chosen) {
                onChange({
                  ...value,
                  from: chosen.startsOn,
                  to: chosen.endsOn,
                });
              }
            }}
            options={years.map((y) => ({
              value: y.id,
              label: t('m14sYearSpan', {
                من: formatDate(y.startsOn, language),
                إلى: formatDate(y.endsOn, language),
              }),
            }))}
            emptyLabel={t('m14sOtherDays')}
            testId="ledger-report-year"
          />
        )}
        {untilOnly ? null : (
          <DateField
            label={t('m14sFrom')}
            value={value.from}
            onChange={(from) => onChange({ ...value, from })}
            max={value.to || undefined}
            testId="ledger-report-from"
          />
        )}
        <DateField
          label={t(untilOnly ? 'm14sOnDay' : 'm14sTo')}
          hint={t('m14sToHint')}
          value={value.to}
          onChange={(to) => onChange({ ...value, to })}
          min={untilOnly ? undefined : value.from || undefined}
          testId="ledger-report-to"
        />
      </div>
    </div>
  );
}
