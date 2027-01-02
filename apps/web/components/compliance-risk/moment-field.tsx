'use client';

import { Field, TextInput } from '../ui';

/** A day with its hour. A day alone is `DateField`. */
export function MomentField({
  label,
  hint,
  name,
  required = false,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  testId: string;
}) {
  return (
    <Field label={label} name={name} hint={hint} required={required}>
      {(props) => (
        <TextInput
          {...props}
          name={name}
          type="datetime-local"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        />
      )}
    </Field>
  );
}
