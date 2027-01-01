'use client';

import { useId } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { StaffPerson } from '../../lib/staff/office-staff-api';
import { Button, Select, Field } from '../ui';
import { FieldError } from '../ui/Field';
import { useClearFieldError, useFieldError } from '../ui/form-errors';
import { vwAckBoxStyle, vwAckStyle } from './office-staff.styles';
import type { ReactNode } from 'react';

/* What the forms of module 16 share: the save button, a person by name, a sentence to tick. */

export function SaveButton({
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

/** Somebody working in the office, by name; the job title tells two of the same name apart. */
export function PersonField({
  label,
  hint,
  name,
  required = false,
  emptyLabel,
  people,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  emptyLabel: string;
  people: readonly (Pick<StaffPerson, 'id' | 'fullName'> & {
    position?: string | null;
  })[];
  value: string;
  onChange: (id: string) => void;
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
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        >
          <option value="">{emptyLabel}</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.position
                ? `${person.fullName} — ${person.position}`
                : person.fullName}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** A sentence the reader ticks by hand. Never ticked for him, and refused in words under it. */
export function TickedSentence({
  name,
  refusal,
  children,
  checked,
  onChange,
  testId,
}: {
  name: string;
  /** What stands under the box when it was left: «enter …» fits a text box and not a tick. */
  refusal: string;
  children: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId: string;
}) {
  const id = useId();
  const error = useFieldError(name);
  const clearError = useClearFieldError();
  return (
    <div>
      <label style={vwAckStyle}>
        <input
          type="checkbox"
          name={name}
          required
          checked={checked}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            clearError(name);
            onChange(e.target.checked);
          }}
          style={vwAckBoxStyle}
          data-testid={testId}
        />
        <span>{children}</span>
      </label>
      {error ? <FieldError id={`${id}-error`}>{refusal}</FieldError> : null}
    </div>
  );
}

/** Who recorded a row and when, in the reader's own words for an unknown person. */
export function usePersonName(): (name: string | null) => string {
  const { t } = useLanguage();
  return (name) => name ?? t('m16oUnknownPerson');
}
