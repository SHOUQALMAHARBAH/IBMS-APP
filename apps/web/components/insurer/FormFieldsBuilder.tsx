'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  FORM_FIELD_TYPE_LABEL_KEY,
  type InsurerFormFieldType,
  type InsurerFormFieldView,
} from '../../lib/insurer/office-insurer-form-api';
import { blankDraftField, type DraftFormField } from '../../lib/insurer/form-draft';
import { CheckRow, TextField } from '../employee/staff-form';
import { Button, Field, Select } from '../ui';
import {
  formBuilderMoveStyle,
  formBuilderRowStyle,
  formFieldsGridStyle,
  formFieldsHeadStyle,
} from './insurer.styles';

/**
 * The rows an insurance company's form is built from: the office's own form and the general one.
 * ⛔ A field's key is never shown: it is derived from its name when the form is saved (walk A9).
 */
export function FormFieldsBuilder({
  draft,
  onChange,
  testId,
  asksRequired = false,
}: {
  draft: readonly DraftFormField[];
  onChange: (next: (rows: DraftFormField[]) => DraftFormField[]) => void;
  testId: string;
  /** Draws «إلزاميّ» for each field. */
  asksRequired?: boolean;
}) {
  const { t } = useLanguage();
  const put = (index: number, part: Partial<DraftFormField>) =>
    onChange((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...part } : row)),
    );
  const move = (index: number, by: -1 | 1) =>
    onChange((rows) => {
      const target = index + by;
      if (target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  return (
    <>
      {draft.map((field, index) => (
        <div key={index} style={formBuilderRowStyle}>
          <TextField
            label={t('insFormsColLabel')}
            name={`labelAr-${index}`}
            required
            maxLength={200}
            value={field.labelAr ?? ''}
            onChange={(labelAr) => put(index, { labelAr })}
            testId={`${testId}-label-ar-${index}`}
          />
          {/* Optional and never invented: a company's paper may be in one language only. */}
          <TextField
            label={t('insFormsColLabelEn')}
            name={`labelEn-${index}`}
            maxLength={200}
            value={field.labelEn ?? ''}
            onChange={(labelEn) => put(index, { labelEn })}
            testId={`${testId}-label-${index}`}
          />
          <Field label={t('insFormsColType')} name={`dataType-${index}`}>
            {(fieldProps) => (
              <Select
                {...fieldProps}
                value={field.dataType}
                onChange={(e) =>
                  put(index, {
                    dataType: e.target.value as InsurerFormFieldType,
                  })
                }
                data-testid={`${testId}-type-${index}`}
              >
                {(
                  Object.keys(
                    FORM_FIELD_TYPE_LABEL_KEY,
                  ) as InsurerFormFieldType[]
                ).map((type) => (
                  <option key={type} value={type}>
                    {t(FORM_FIELD_TYPE_LABEL_KEY[type])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {field.dataType === 'ENUM' ? (
            <TextField
              label={t('insFormsOptionsLabel')}
              name={`options-${index}`}
              required
              maxLength={2000}
              value={field.optionsText ?? ''}
              onChange={(optionsText) => put(index, { optionsText })}
              testId={`${testId}-options-${index}`}
            />
          ) : null}
          {asksRequired ? (
            <CheckRow
              name={`isRequired-${index}`}
              checked={field.isRequired === true}
              onChange={(next) => put(index, { isRequired: next })}
              testId={`${testId}-required-${index}`}
            >
              {t('insFormsColRequired')}
            </CheckRow>
          ) : null}
          <div style={formBuilderMoveStyle}>
            <Button
              variant="ghost"
              onClick={() => move(index, -1)}
              disabled={index === 0}
              data-testid={`${testId}-up-${index}`}
            >
              {t('insFormsMoveUp')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => move(index, 1)}
              disabled={index === draft.length - 1}
              data-testid={`${testId}-down-${index}`}
            >
              {t('insFormsMoveDown')}
            </Button>
          </div>
          <Button
            variant="ghost"
            onClick={() => onChange((rows) => rows.filter((_, i) => i !== index))}
            disabled={draft.length === 1}
            data-testid={`${testId}-remove-${index}`}
          >
            {t('insFormsRemoveField')}
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        onClick={() => onChange((rows) => [...rows, blankDraftField()])}
        data-testid={`${testId}-add-field`}
      >
        {t('insFormsAddField')}
      </Button>
    </>
  );
}

/** A version's fields, each with its kind of value and whether it must be filled. */
export function FormFieldsTable({
  fields,
}: {
  fields: readonly InsurerFormFieldView[];
}) {
  const { t, language } = useLanguage();
  return (
    <div style={formFieldsGridStyle}>
      <span style={formFieldsHeadStyle}>{t('insFormsColLabel')}</span>
      <span style={formFieldsHeadStyle}>{t('insFormsColType')}</span>
      <span style={formFieldsHeadStyle}>{t('insFormsColRequired')}</span>
      {fields.map((field) => (
        <FieldCells key={field.fieldKey} field={field} language={language} />
      ))}
    </div>
  );
}

function FieldCells({
  field,
  language,
}: {
  field: InsurerFormFieldView;
  language: 'AR' | 'EN';
}) {
  const { t } = useLanguage();
  return (
    <>
      {/* Either name, the other one where the reader's is not written. */}
      <span>
        {(language === 'AR' ? field.labelAr : field.labelEn) ??
          field.labelEn ??
          field.labelAr}
      </span>
      <span>{t(FORM_FIELD_TYPE_LABEL_KEY[field.dataType])}</span>
      <span>
        {field.isRequired ? t('insFormsRequiredYes') : t('insFormsRequiredNo')}
      </span>
    </>
  );
}
