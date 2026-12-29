'use client';

import {
  CUSTOMER_PAPER_KINDS,
  type CustomerPaperKind,
} from '../../lib/customer/customer-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { Field, Select } from '../ui';

/**
 * WHAT A PAPER OF THE FILE IS — asked where the paper is uploaded (module 8, decision 241/6).
 *
 * Nothing is chosen until the employee chooses: an identity card and a passport open differently
 * from the other papers, so a kind the form picked for him would be a rule nobody decided.
 */
export function CustomerPaperKindField({
  value,
  onChange,
  hint,
  error,
  testId,
}: {
  value: CustomerPaperKind | '';
  onChange: (kind: CustomerPaperKind | '') => void;
  hint?: string;
  error?: string;
  testId: string;
}) {
  const { t } = useLanguage();
  return (
    <Field
      label={t('customerPaperKindLabel')}
      name="kind"
      required
      hint={hint}
      error={error}
    >
      {(props) => (
        <Select
          {...props}
          name="kind"
          required
          value={value}
          onChange={(e) => onChange(e.target.value as CustomerPaperKind | '')}
          data-testid={testId}
        >
          <option value="">{t('m3NoChoice')}</option>
          {CUSTOMER_PAPER_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(ENUM_LABEL.CustomerPaperKind[kind])}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
