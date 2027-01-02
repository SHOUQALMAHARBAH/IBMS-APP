'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  daysOfMonth,
  reportPeriod,
} from '../../lib/management-reporting/report-period';
import { Field } from '../ui';
import { MonthInput } from '../ui/DateField';

/** A month writes the period's two days; two days that are a whole month show as that month. */
export function PeriodMonth({
  first,
  last,
  onChange,
}: {
  first: string;
  last: string;
  onChange: (period: { first: string; last: string }) => void;
}) {
  const { t } = useLanguage();
  const named = reportPeriod(first, last)?.periodLabel ?? '';
  return (
    <Field label={t('c1PeriodMonth')} name="periodMonth">
      {(props) => (
        <MonthInput
          {...props}
          name="periodMonth"
          value={/^\d{4}-\d{2}$/.test(named) ? named : ''}
          onChange={(e) => onChange(daysOfMonth(e.target.value))}
        />
      )}
    </Field>
  );
}
