'use client';

import { listDepartments } from '../../lib/admin/user-admin-api';
import { useLanguage } from '../../lib/i18n/language-context';
import type { Language } from '../../lib/i18n/translations';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { ChoiceField } from '../employee/staff-form';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';

export interface OwnerDepartment {
  id: string;
  name: string | null;
  nameAr: string | null;
}

export const departmentWord = (
  department: Omit<OwnerDepartment, 'id'>,
  language: Language,
): string =>
  (language === 'AR'
    ? (department.nameAr ?? department.name)
    : (department.name ?? department.nameAr)) ?? '';

/** The department that owns a line of a privacy register. An office without departments is told so. */
export function DepartmentField({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const { data, failed, reload } = useMoneyData(
    listDepartments,
    'c1vDepartmentsFailed',
  );
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data?.length === 0)
    return (
      <p style={cfQuietStyle} data-testid="no-departments">
        {t('c1vNoDepartments')}
      </p>
    );
  return (
    <ChoiceField
      label={t('c1vOwnerDepartment')}
      name="ownerDepartmentId"
      required
      value={value}
      onChange={onChange}
      options={(data ?? []).map((d) => ({
        value: d.id,
        label: departmentWord(d, language),
      }))}
      emptyLabel={data === null ? t('commonLoading') : t('m10ChooseOne')}
      testId="owner-department"
    />
  );
}
