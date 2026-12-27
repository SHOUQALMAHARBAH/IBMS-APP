'use client';

/*
 * MODULE 3 item 11 — one refused row, corrected on screen.
 *
 * The columns, their words, their lists and what is wrong with each come from the api: they are the
 * template's own, so this form can never ask for a thing the file does not. What needs correcting
 * stands first; the rest of the row follows as it was typed.
 *
 * ⛔ A cell this form cannot draw — a word outside the list, a date nobody can read — is SHOWN as it
 * was written and sent back untouched unless the reader changes it or clears it. It is never dropped
 * in silence.
 */
import { useEffect, useState } from 'react';

import {
  correctImportRow,
  openImportRow,
  type ImportRowColumn,
  type ImportRowForm,
  type TwoWords,
} from '../../lib/customer/legacy-import-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  ActForm,
  Button,
  DateField,
  Field,
  FormCell,
  FormSection,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../ui';
import {
  importCheckStyle,
  importLineStyle,
  importQuietStyle,
  importReasonsStyle,
  importStackStyle,
} from './customer-import-report.styles';
import { CountryField } from './CustomerFileInputs';

/** A longer list is searched, not scrolled. */
const SEARCHED_FROM = 12;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const valuesOf = (form: ImportRowForm) =>
  Object.fromEntries(form.columns.map((c) => [c.field, c.value]));

export function CorrectImportRow({
  rowId,
  name,
  onClose,
  onLanded,
}: {
  rowId: string;
  name: string;
  onClose: () => void;
  onLanded: (name: string) => void;
}) {
  const { t, language } = useLanguage();
  const [form, setForm] = useState<ImportRowForm | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [another, setAnother] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let shown = true;
    void (async () => {
      try {
        const opened = await openImportRow(rowId);
        if (!shown) return;
        setForm(opened);
        setValues(valuesOf(opened));
      } catch (err) {
        if (shown) setError(actionErrorText(err, t, 'm3ImpCorrectOpening'));
      }
    })();
    return () => {
      shown = false;
    };
  }, [rowId, t]);

  const words = (two: TwoWords) => (language === 'AR' ? two.ar : two.en);
  const set = (field: string, value: string) =>
    setValues((before) => ({ ...before, [field]: value }));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const answer = await correctImportRow(rowId, {
        values,
        ...(another ? { differentPerson: true } : {}),
      });
      if (answer.landed) {
        onLanded(name);
        return;
      }
      setForm(answer.row);
      setError(t('m3ImpStillWrong'));
    } catch (err) {
      setError(actionErrorText(err, t, 'm3ImpCorrectFailed'));
    } finally {
      setBusy(false);
    }
  }

  const cell = (column: ImportRowColumn) => (
    <FormCell key={column.field} span={column.kind === 'names' ? 12 : 6}>
      <ColumnField
        column={column}
        value={values[column.field] ?? ''}
        onChange={(value) => set(column.field, value)}
        words={words}
      />
    </FormCell>
  );
  const wrong = form?.columns.filter((c) => c.problems.length > 0) ?? [];
  const rest = form?.columns.filter((c) => c.problems.length === 0) ?? [];

  return (
    <SidePanel
      open
      heading={t('m3ImpCorrectHeading', { name })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="import-correct-panel"
    >
      {form === null ? (
        error ? null : (
          <SkeletonList rows={6} label={t('commonLoading')} />
        )
      ) : (
        <ActForm
          labels={Object.fromEntries(
            form.columns.map((c) => [c.field, words(c)]),
          )}
          onValidSubmit={submit}
          submitLabel={t('m3ImpCorrectSubmit')}
          busyLabel={t('commonWorking')}
          busy={busy}
          variant="primary"
          submitTestId="import-correct-submit"
        >
          <div style={importStackStyle}>
            <p style={importQuietStyle}>
              {t('m3ImpRowAt', {
                sheet: words(form.sheet),
                line: String(form.lineNumber),
              })}
            </p>
            {form.problems.length > 0 ? (
              <Note tone="warning" data-testid="import-row-problems">
                <p style={importLineStyle}>{t('m3ImpRowWrong')}</p>
                <ul style={importReasonsStyle}>
                  {form.problems.map((p) => (
                    <li key={p.ar}>{words(p)}</li>
                  ))}
                </ul>
              </Note>
            ) : null}
            {form.mayBeAnotherPerson ? (
              <div>
                <label style={importCheckStyle}>
                  <input
                    type="checkbox"
                    checked={another}
                    onChange={(e) => setAnother(e.target.checked)}
                    data-testid="import-another-person"
                  />
                  {t('m3ImpAnother')}
                </label>
                <p style={importQuietStyle}>{t('m3ImpAnotherHint')}</p>
              </div>
            ) : null}
            {wrong.length > 0 ? (
              <FormSection title={t('m3ImpFieldsWrong')} data-import-wrong>
                {wrong.map(cell)}
              </FormSection>
            ) : null}
            <FormSection title={t('m3ImpFieldsRest')}>
              {rest.map(cell)}
            </FormSection>
          </div>
        </ActForm>
      )}
    </SidePanel>
  );
}

function ColumnField({
  column,
  value,
  onChange,
  words,
}: {
  column: ImportRowColumn;
  value: string;
  onChange: (value: string) => void;
  words: (two: TwoWords) => string;
}) {
  const { t } = useLanguage();
  const label = words(column);
  const testId = `import-cell-${column.field}`;
  const problem = column.problems.map(words).join(' ') || undefined;
  const options = column.options;
  const drawn =
    value === '' ||
    (options !== null
      ? options.some((o) => o.ar === value)
      : column.kind !== 'date' || ISO_DATE.test(value));
  // What was written and cannot be drawn in the control.
  const written = drawn ? null : (
    <p style={importQuietStyle} data-testid={`${testId}-written`}>
      {t('m3ImpInFile', { value })}{' '}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onChange('')}
      >
        {t('m3ImpClear')}
      </Button>
    </p>
  );

  if (column.kind === 'date') {
    return (
      <>
        <DateField
          label={label}
          name={column.field}
          value={drawn ? value : ''}
          onChange={onChange}
          error={problem}
          testId={testId}
        />
        {written}
      </>
    );
  }
  if (options !== null && options.length >= SEARCHED_FROM) {
    return (
      <>
        <CountryField
          label={label}
          lists={{
            countries: options.map((o) => ({
              code: o.ar,
              nameAr: o.ar,
              nameEn: o.en,
            })),
            legalForms: null,
            failed: false,
          }}
          value={drawn ? value : ''}
          onChange={onChange}
          error={problem}
          emptyLabel={t('m3NoChoice')}
          testId={testId}
        />
        {written}
      </>
    );
  }
  return (
    <>
      <Field
        label={label}
        name={column.field}
        error={problem}
        hint={column.kind === 'names' ? t('m3ImpNamesHint') : undefined}
      >
        {(fp) =>
          options !== null ? (
            <Select
              {...fp}
              name={column.field}
              value={drawn ? value : ''}
              onChange={(e) => onChange(e.target.value)}
              data-testid={testId}
            >
              <option value="">{t('m3NoChoice')}</option>
              {options.map((o) => (
                <option key={o.ar} value={o.ar}>
                  {words(o)}
                </option>
              ))}
            </Select>
          ) : column.kind === 'names' ? (
            <TextArea
              {...fp}
              name={column.field}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              data-testid={testId}
            />
          ) : (
            <TextInput
              {...fp}
              name={column.field}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              inputMode={
                column.kind === 'amount' || column.kind === 'percent'
                  ? 'decimal'
                  : undefined
              }
              data-testid={testId}
            />
          )
        }
      </Field>
      {written}
    </>
  );
}
