'use client';

import {
  fromFils,
  toFils,
  type ScheduleRow,
} from '../../lib/finance/instalments';
import type { FieldLabels } from '../../lib/i18n/field-error';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { DateField } from '../ui/DateField';
import { Field, TextInput } from '../ui/Field';
import { cardLinesStyle, scheduleRowStyle } from './invoice.styles';

type Translate = ReturnType<typeof useLanguage>['t'];

const amountName = (index: number) => `instalmentAmount${index + 1}`;
const dueName = (index: number) => `instalmentDue${index + 1}`;

/** The names a refusal uses for the boxes below. */
export function scheduleLabels(count: number, t: Translate): FieldLabels {
  return Object.fromEntries(
    Array.from({ length: count }, (_, i) => {
      const at = { الرقم: String(i + 1) };
      return [
        [amountName(i), t('m7InsAmountOf', at)],
        [dueName(i), t('m7InsDueOf', at)],
      ];
    }).flat(),
  );
}

/** Why the invoice cannot be issued in these parts yet, or null. The api and the database refuse too. */
export function scheduleProblem(
  rows: readonly ScheduleRow[],
  totalFils: number | null,
  money: (fils: number) => string,
  t: Translate,
): string | null {
  const amounts = rows.map((row) => toFils(row.amount));
  if (totalFils === null || amounts.some((fils) => fils === null)) {
    return t('m7InsNoAmount');
  }
  const sum = amounts.reduce((all: number, fils) => all + (fils ?? 0), 0);
  return sum === totalFils
    ? null
    : t('m7InsOff', { المجموع: money(sum), الفاتورة: money(totalFils) });
}

/** The parts of an invoice being raised: equal and a month apart until the office changes one. */
export function InstalmentSchedule({
  rows,
  totalFils,
  currency,
  onFirstDue,
  onEdit,
}: {
  rows: readonly ScheduleRow[];
  totalFils: number | null;
  currency: string;
  /** The first day moves the others with it, except those already changed by hand. */
  onFirstDue: (date: string) => void;
  onEdit: (index: number, change: Partial<ScheduleRow>) => void;
}) {
  const { t, language } = useLanguage();
  const money = (fils: number) =>
    formatMoney(fromFils(fils), language, currency);
  const problem = scheduleProblem(rows, totalFils, money, t);
  return (
    <div style={cardLinesStyle} data-instalment-schedule={String(rows.length)}>
      {rows.map((row, i) => (
        <div key={i} style={scheduleRowStyle}>
          <Field
            label={t('m7InsAmountOf', { الرقم: String(i + 1) })}
            name={amountName(i)}
            required
          >
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name={amountName(i)}
                value={row.amount}
                onChange={(e) => onEdit(i, { amount: e.target.value })}
                inputMode="decimal"
                required
              />
            )}
          </Field>
          <DateField
            label={t('m7InsDueOf', { الرقم: String(i + 1) })}
            name={dueName(i)}
            value={row.dueDate}
            onChange={(next) =>
              i === 0 ? onFirstDue(next) : onEdit(i, { dueDate: next })
            }
            required
          />
        </div>
      ))}
      <p role="status" data-schedule-sum>
        {problem ?? t('m7InsAddsUp', { المبلغ: money(totalFils ?? 0) })}
      </p>
    </div>
  );
}
