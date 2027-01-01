'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getRfqLineForm,
  saveRfqLineForm,
  type PackageFormField,
  type RfqLineForm,
} from '../../lib/rfq/module-6-api';
import {
  Button,
  DateInput,
  Field,
  Select,
  SidePanel,
  Spinner,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import { m6QuietStyle, m6StackStyle } from './module6.styles';

/**
 * 🔴 OWNER DECISION 204 RULING 2 — the company's form, filled inside the request.
 *
 * The fields are the company's own (or the office's form when the company has none), on the
 * VERSION this request began with; what the system already knows arrives filled and the
 * employee completes the rest. Once the request went to this company the answers are read-only:
 * what was sent is what was sent.
 */
export function RfqLineFormPanel({
  submissionId,
  companyName,
  onClose,
  onSaved,
}: {
  submissionId: string | null;
  companyName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [form, setForm] = useState<RfqLineForm | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (submissionId === null) return;
    let cancelled = false;
    void (async () => {
      setForm(null);
      setError(null);
      setSaved(false);
      try {
        const view = await getRfqLineForm(submissionId);
        if (cancelled) return;
        setForm(view);
        // A saved answer wins over what the system would pre-fill: the employee's word is later.
        setValues({ ...(view.prefilled ?? {}), ...(view.answers ?? {}) });
      } catch (err) {
        if (!cancelled) setError(actionErrorText(err, t, 'm6FormLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [submissionId, t]);

  async function save() {
    if (submissionId === null) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      // A closed box left empty was not answered anew: what it holds stays.
      const closed = new Set(form?.sealed ?? []);
      const view = await saveRfqLineForm(
        submissionId,
        Object.fromEntries(
          Object.entries(values).filter(([k, v]) => v !== '' || !closed.has(k)),
        ),
      );
      setForm(view);
      setValues({ ...(view.prefilled ?? {}), ...(view.answers ?? {}) });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(actionErrorText(err, t, 'm6FormSaveError'));
    } finally {
      setBusy(false);
    }
  }

  function label(field: PackageFormField): string {
    return (
      (language === 'AR' ? field.labelAr : field.labelEn) ??
      field.labelAr ??
      field.labelEn ??
      field.fieldKey
    );
  }

  function control(field: PackageFormField, locked: boolean) {
    const value = values[field.fieldKey] ?? '';
    const hint = form?.sealed?.includes(field.fieldKey)
      ? t(locked ? 'm6SealedHere' : 'm6SealedHereKept')
      : undefined;
    const set = (next: string) =>
      setValues((prev) => ({ ...prev, [field.fieldKey]: next }));
    if (field.dataType === 'DATE') {
      return (
        <DateField
          key={field.fieldKey}
          label={label(field)}
          value={value}
          onChange={set}
          disabled={locked}
          testId={`rfq-form-field-${field.fieldKey}`}
          hint={hint}
        />
      );
    }
    return (
      <Field key={field.fieldKey} label={label(field)} hint={hint}>
        {(props) =>
          field.dataType === 'ENUM' || field.dataType === 'BOOLEAN' ? (
            <Select
              {...props}
              value={value}
              disabled={locked}
              onChange={(e) => set(e.target.value)}
              data-testid={`rfq-form-field-${field.fieldKey}`}
            >
              <option value="">{t('m6FormChoose')}</option>
              {field.dataType === 'BOOLEAN' ? (
                <>
                  <option value="true">{t('m6Yes')}</option>
                  <option value="false">{t('m6No')}</option>
                </>
              ) : (
                field.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))
              )}
            </Select>
          ) : field.dataType === 'DATE' ? (
            // The product's own date box (decision 125 / walk pattern ن٧), never a typed date.
            <DateInput
              {...props}
              value={value}
              disabled={locked}
              onChange={(e) => set(e.target.value)}
              data-testid={`rfq-form-field-${field.fieldKey}`}
            />
          ) : field.dataType === 'NUMBER' ? (
            <TextInput
              {...props}
              type="number"
              value={value}
              disabled={locked}
              onChange={(e) => set(e.target.value)}
              data-testid={`rfq-form-field-${field.fieldKey}`}
            />
          ) : (
            <TextInput
              {...props}
              value={value}
              disabled={locked}
              onChange={(e) => set(e.target.value)}
              data-testid={`rfq-form-field-${field.fieldKey}`}
            />
          )
        }
      </Field>
    );
  }

  return (
    <SidePanel
      open={submissionId !== null}
      heading={t('m6FormPanelTitle', { الشركة: companyName })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      testId="rfq-form-panel"
      footer={
        form && !form.locked && form.source !== 'OFFICE_APPLICATION' ? (
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void save()}
            data-testid="rfq-form-save"
          >
            {t('commonSave')}
          </Button>
        ) : null
      }
    >
      {error ? <p role="alert">{error}</p> : null}
      {form === null && !error ? <Spinner label={t('commonLoading')} /> : null}
      {form ? (
        <div style={m6StackStyle}>
          {form.source === 'OFFICE_APPLICATION' ? null : (
            <p style={m6QuietStyle}>
              {t(form.locked ? 'm6FormLocked' : 'm6FormPrefilledHint')}
            </p>
          )}
          {form.application ? (
            <div style={m6StackStyle} data-testid="rfq-form-application">
              <p>
                {t(
                  form.source === 'OFFICE_APPLICATION'
                    ? form.locked
                      ? 'm6ApplicationWent'
                      : 'm6ApplicationGoes'
                    : form.application.state !== 'DRAFT'
                      ? 'm6ApplicationFills'
                      : form.source === 'OFFICE_FORM'
                        ? 'm6ApplicationIsDraft'
                        : 'm6ApplicationNotFinished',
                  {
                    الرقم: form.application.number,
                    التاريخ: formatDate(form.application.date, language),
                  },
                )}
              </p>
              {hasPermission(user, 'office-application.read') ? (
                <Link href={`/insurance-applications/forms/${form.application.id}`}>
                  {t('m6ApplicationOpen')}
                </Link>
              ) : null}
            </div>
          ) : null}
          {form.templateVersion !== null ? (
            <p style={m6QuietStyle} data-testid="rfq-form-version">
              {t('m6FormVersion', { الإصدار: form.templateVersion })}
            </p>
          ) : null}
          {[...form.fields]
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((field) => control(field, form.locked))}
          {saved ? (
            <p role="status" data-testid="rfq-form-saved">
              {t('m6FormSaved')}
            </p>
          ) : null}
        </div>
      ) : null}
    </SidePanel>
  );
}
