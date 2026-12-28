'use client';

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  discardPaper,
  uploadPaper,
  type UploadedPaper,
} from '../../lib/paper/paper-api';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { FileChoice } from '../ui/FileChoice';

const PAPER_ACCEPT = 'application/pdf,image/png,image/jpeg';

/**
 * ONE PAPER, UPLOADED THE MOMENT IT IS CHOSEN.
 *
 * The form keeps the answer (an id and a name), so a save refused for another reason never asks
 * for the file again, and the onboarding draft can hold a paper before its customer exists.
 * Choosing another file replaces the one before it, which is removed from the store.
 *
 * ⛔ While a file is on its way, or after it failed, the form it stands in is not sent: a policy issued
 * without the paper its employee chose would say nothing about it.
 */
export function PaperUpload({
  label,
  name,
  required = false,
  value,
  onChange,
  error,
  onBusyChange,
  testId,
}: {
  label: string;
  name: string;
  required?: boolean;
  value: UploadedPaper | null;
  onChange: (paper: UploadedPaper | null) => void;
  /** The server's sentence for this field, where the screen holds one. */
  error?: string;
  /** For a screen that can leave without sending a form. */
  onBusyChange?: (busy: boolean) => void;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Two quick choices: only the last one is the answer.
  const latest = useRef(0);
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  async function choose(file: File | null) {
    if (file === null) return;
    const mine = ++latest.current;
    setBusy(true);
    setFailure(null);
    try {
      const paper = await uploadPaper(file);
      if (mine !== latest.current) {
        void discardPaper(paper.id).catch(() => undefined);
        return;
      }
      if (value) void discardPaper(value.id).catch(() => undefined);
      onChange(paper);
    } catch (err) {
      if (mine === latest.current)
        setFailure(actionErrorText(err, t, 'm7PaperUploadError'));
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  }

  return (
    <Field
      label={label}
      name={name}
      required={required}
      hint={t('m7PaperHint')}
      error={failure ?? error}
    >
      {(props) => (
        <>
          <FileChoice
            control={props as InputHTMLAttributes<HTMLInputElement>}
            name={name}
            accept={PAPER_ACCEPT}
            required={required && value === null}
            file={null}
            chosenName={busy ? t('m7PaperUploading') : value?.fileName}
            forgetAfterChoosing
            waiting={
              busy
                ? t('m7PaperStillUploading')
                : failure !== null
                  ? t('m7PaperFailedWaits')
                  : ''
            }
            onChoose={(file) => void choose(file)}
            testId={testId}
          />
          {failure !== null && !required ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setFailure(null)}
              data-testid={`${testId}-go-on`}
            >
              {t('m7PaperGoOnWithout')}
            </Button>
          ) : null}
        </>
      )}
    </Field>
  );
}
