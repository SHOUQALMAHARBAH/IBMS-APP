'use client';

import {
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  importFileNameStyle,
  importFileRowStyle,
  visuallyHiddenFileInput,
} from '../customer/customer-import.styles';
import { Button } from './Button';
import { useClearFieldError } from './form-errors';

/**
 * CHOOSING A FILE, IN THE READER'S LANGUAGE.
 *
 * `<input type="file">` draws the BROWSER'S OWN button with the BROWSER'S OWN English words —
 * «Choose File · No file chosen» — and no stylesheet can reach them. The customer import answered
 * that first: the native input stays in the DOM and stays the control (so `required` still
 * refuses an empty form and a test still sets files on it), it is hidden from sight, and a
 * `Button` opens it beside the chosen file's name.
 *
 * This is that answer as one component, because the claim's two panels and the cover note each
 * drew the native control again and a picture of an Arabic panel showed the English.
 *
 * ⛔ Inside a `Field`, hand the field's own props to `control` — the id and the description link
 * belong on the INPUT, which is what the label names and what the refusal sentence is about.
 */
export function FileChoice({
  control,
  name,
  accept,
  required = false,
  file,
  onChoose,
  chosenName,
  forgetAfterChoosing = false,
  waiting = '',
  beside,
  testId,
}: {
  control?: InputHTMLAttributes<HTMLInputElement>;
  name: string;
  accept: string;
  required?: boolean;
  file: File | null;
  onChoose: (file: File | null) => void;
  /** Drawn in place of the chosen file's name, by a caller that uploads the file at once. */
  chosenName?: string;
  /** Empties the native input after each choice, so choosing the same file again is a choice. */
  forgetAfterChoosing?: boolean;
  /** Why the form cannot be sent yet, as the sentence under this box. Empty when nothing holds it. */
  waiting?: string;
  /** A mark that stands beside the chosen file's name. */
  beside?: ReactNode;
  testId: string;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLInputElement | null>(null);
  const clearError = useClearFieldError();
  useEffect(() => ref.current?.setCustomValidity(waiting), [waiting]);
  return (
    <div style={importFileRowStyle}>
      <input
        {...control}
        ref={ref}
        name={name}
        type="file"
        accept={accept}
        required={required}
        onChange={(e) => {
          clearError(name);
          onChoose(e.target.files?.[0] ?? null);
          if (forgetAfterChoosing) e.target.value = '';
        }}
        data-testid={testId}
        style={visuallyHiddenFileInput}
        tabIndex={-1}
      />
      <Button
        type="button"
        variant="secondary"
        onClick={() => ref.current?.click()}
        data-testid={`${testId}-choose`}
      >
        {t('impFileChoose')}
      </Button>
      <span style={importFileNameStyle} data-testid={`${testId}-name`}>
        {(file?.name ?? chosenName) ? (
          <bdi>{file?.name ?? chosenName}</bdi>
        ) : (
          t('impFileNone')
        )}
      </span>
      {beside}
    </div>
  );
}
