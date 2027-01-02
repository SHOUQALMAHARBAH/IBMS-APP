'use client';

import { useEffect, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../lib/insurer/insurance-line-api';
import { Field } from '../ui';
import { Select } from '../ui/Select';

/** The type of insurance a board is narrowed to, chosen from the list. A policy stores its English name. */
export function LineFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const { t, language } = useLanguage();
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  useEffect(() => {
    void (async () => {
      setLines(await listInsuranceLines().catch(() => []));
    })();
  }, []);
  return (
    <Field label={label} name="insuranceLine">
      {(props) => (
        <Select
          {...props}
          name="insuranceLine"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{t('c1AllLines')}</option>
          {lines.map((line) => (
            <option key={line.id} value={line.nameEn}>
              {language === 'AR' ? line.nameAr : line.nameEn}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
