'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import type { TranslationKey } from '../../lib/i18n/translations';
import { uploadFitnessPaper } from '../../lib/staff/employee-fitness-api';
import { Button, Field, Select, TextArea, TextInput } from '../ui';
import { FieldError } from '../ui/Field';
import { useFieldError } from '../ui/form-errors';
import { sfCheckBoxStyle, sfCheckRowStyle } from './staff-file.styles';

// MODULE 16 — the boxes the panels of an employee's file are built from.

/** One act of a panel: busy while it runs, and its refusal in the panel's own `error=`. */
export function useAct(fallback: TranslationKey) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(act: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await act();
    } catch (err) {
      setError(actionErrorText(err, t, fallback));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

/**
 * Papers go up one at a time and the record then names them by id. A file already sent is not
 * sent twice when the save that follows it is refused and pressed again.
 */
export function usePaperIds(employeeId: string) {
  const sent = useRef(new Map<File, string>());
  return async function idOf(file: File | null): Promise<string | undefined> {
    if (file === null) return undefined;
    const known = sent.current.get(file);
    if (known !== undefined) return known;
    const id = await uploadFitnessPaper(employeeId, file);
    sent.current.set(file, id);
    return id;
  };
}

export function ChoiceField<V extends string>({
  label,
  hint,
  name,
  required = false,
  value,
  onChange,
  options,
  emptyLabel,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  value: V | '';
  onChange: (next: V | '') => void;
  options: readonly { value: V; label: string }[];
  emptyLabel: string;
  testId: string;
}) {
  return (
    <Field label={label} name={name} hint={hint} required={required}>
      {(props) => (
        <Select
          {...props}
          name={name}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value as V | '')}
          data-testid={testId}
        >
          <option value="">{emptyLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function TextField({
  label,
  hint,
  name,
  required = false,
  maxLength,
  value,
  onChange,
  testId,
  dir = 'auto',
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  maxLength: number;
  value: string;
  onChange: (next: string) => void;
  testId: string;
  dir?: 'auto' | 'ltr';
}) {
  return (
    <Field label={label} name={name} hint={hint} required={required}>
      {(props) => (
        <TextInput
          {...props}
          name={name}
          dir={dir}
          required={required}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        />
      )}
    </Field>
  );
}

/** A written reason or a note; a reason is ten characters at the least, as the api asks. */
export function NoteField({
  label,
  hint,
  name,
  required = false,
  minLength,
  maxLength = 1000,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  value: string;
  onChange: (next: string) => void;
  testId: string;
}) {
  return (
    <Field label={label} name={name} hint={hint} required={required}>
      {(props) => (
        <TextArea
          {...props}
          name={name}
          dir="auto"
          rows={3}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        />
      )}
    </Field>
  );
}

export function CheckRow({
  checked,
  onChange,
  name,
  required,
  children,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  name?: string;
  required?: boolean;
  children: ReactNode;
  testId: string;
}) {
  const id = useId();
  const refused = useFieldError(name);
  return (
    <>
      <label style={sfCheckRowStyle}>
        <input
          type="checkbox"
          name={name}
          required={required}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          style={sfCheckBoxStyle}
          data-testid={testId}
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? id : undefined}
        />
        <span>{children}</span>
      </label>
      {refused ? <FieldError id={id}>{refused}</FieldError> : null}
    </>
  );
}

/** The one act of a panel, apart from the last box above it. */
export function PanelSubmit({
  label,
  busy,
  testId,
}: {
  label: string;
  busy: boolean;
  testId: string;
}) {
  return (
    <div data-act-submit="">
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        data-testid={testId}
      >
        {label}
      </Button>
    </div>
  );
}
