'use client';

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  discardPaper,
  uploadPaper,
  type UploadedPaper,
} from '../../lib/paper/paper-api';
import { holdUnsavedPaper } from '../../lib/paper/unsaved-papers';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { FileChoice } from '../ui/FileChoice';
import { OfferedPapers } from './OfferedPapers';
import { paperBoxStyle } from './paper.styles';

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
 *
 * ## UPLOADED IS NOT SAVED — owner decision 241/5
 *
 * The paper is in the store before the form that will name it is saved, so the box says so, in her
 * words: «لم تُحفَظ بعد». While it holds one it is on the screen's list of unsaved papers
 * (`lib/paper/unsaved-papers.ts`), which is what makes the form's save button read «احفظ مع الورقة»
 * and what a panel or the shell asks before the form is left. And a paper left behind by a closed
 * browser is offered here again when the bell opens the form (`OfferedPapers`).
 */
export function PaperUpload({
  label,
  name,
  required = false,
  value,
  onChange,
  error,
  onBusyChange,
  formAddress,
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
  /**
   * Where this form is opened inside the app, so that the bell can open it again for a paper left
   * behind. ⛔ Built by the screen from fixed words and record ids alone, never from the address bar:
   * a search may stand there. Without it the paper is still counted, and its notice opens nothing.
   */
  formAddress?: string;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Two quick choices: only the last one is the answer.
  const latest = useRef(0);
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  const box = useRef<HTMLDivElement | null>(null);
  const emptyTheBox = useRef(onChange);
  useEffect(() => {
    emptyTheBox.current = onChange;
  });
  const heldId = value?.id ?? null;
  useEffect(() => {
    if (heldId === null) return;
    return holdUnsavedPaper({
      paperId: heldId,
      node: () => box.current,
      remove: async () => {
        await discardPaper(heldId);
        emptyTheBox.current(null);
      },
    });
  }, [heldId]);

  async function choose(file: File | null) {
    if (file === null) return;
    const mine = ++latest.current;
    setBusy(true);
    setFailure(null);
    try {
      const paper = await uploadPaper(file, {
        formPath: formAddress,
        boxName: name,
      });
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
        <div ref={box} style={paperBoxStyle} data-paper-box={name}>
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
            beside={
              value !== null && !busy ? (
                <Badge tone="warning" data-paper-unsaved="">
                  {t('unsavedPaperNotSavedYet')}
                </Badge>
              ) : null
            }
            onChoose={(file) => void choose(file)}
            testId={testId}
          />
          <OfferedPapers
            boxName={name}
            empty={value === null && !busy}
            onUse={onChange}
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
        </div>
      )}
    </Field>
  );
}
