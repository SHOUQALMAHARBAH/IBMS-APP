'use client';

import { permissionDisplayName } from '../../lib/admin/permission-names';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatNumber, formatWholeDay } from '../../lib/i18n/format';
import { DateField, Field, PickList } from '../ui';
import { todayForDateInput } from '../ui/Field';

/** The permissions, by their names, and the last day they are held. */
export function PermissionsPick({
  codes,
  selected,
  onSelect,
  untilDay,
  onUntilDay,
  lastDay,
  hint,
}: {
  codes: readonly string[];
  selected: readonly string[];
  onSelect: (next: string[]) => void;
  untilDay: string;
  onUntilDay: (next: string) => void;
  lastDay: string;
  hint?: string;
}) {
  const { t, language } = useLanguage();
  return (
    <>
      <Field
        label={t('c1rFieldPermissions')}
        name="permissionCodes"
        hint={hint}
        required
      >
        {(props) => (
          <PickList
            label={t('c1rFieldPermissions')}
            name="permissionCodes"
            required
            multiple
            options={codes.map((code) => ({
              value: code,
              label: permissionDisplayName(code, language),
            }))}
            selected={selected}
            onChange={onSelect}
            selectionSummary={t('c1rPicked', {
              العدد: formatNumber(selected.length, language),
            })}
            invalid={props['aria-invalid']}
            describedBy={props['aria-describedby']}
            testId="access-permissions"
          />
        )}
      </Field>
      <DateField
        label={t('c1rFieldUntil')}
        name="untilDay"
        value={untilDay}
        onChange={onUntilDay}
        min={todayForDateInput()}
        max={lastDay}
        required
        hint={t('c1rFieldUntilHint', {
          التاريخ: formatWholeDay(lastDay, language),
        })}
        testId="access-until"
      />
    </>
  );
}
