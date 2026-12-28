'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { saveBlob } from '../../lib/download-blob';
import { Button } from '../ui';

// MODULE 12 — what the training register and the Central Bank's letters both need.

/** The stored kinds, as the upload accepts them. The store names no file, so the kind does. */
const EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

/**
 * Opens a stored file. It is asked for only on the press, and a refusal is said beside the
 * button — never as a page that stops working.
 *
 * The api sends the bytes and no name, so the file is saved under a word for what it is and the
 * extension of the kind that arrived.
 */
export function StoredFileButton({
  label,
  fileName,
  fetchFile,
  testId,
}: {
  label: string;
  /** Without an extension: the arriving kind supplies it. */
  fileName: string;
  fetchFile: () => Promise<Blob>;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          fetchFile()
            .then((blob) =>
              saveBlob(blob, `${fileName}${EXTENSION[blob.type] ?? ''}`),
            )
            .catch((err: unknown) =>
              setError(actionErrorText(err, t, 'm12bDownloadError')),
            )
            .finally(() => setBusy(false));
        }}
        data-testid={testId}
      >
        {label}
      </Button>
      {error ? (
        <span role="alert" data-testid={`${testId}-error`}>
          {' '}
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** An instant's hour and minute on the reader's own clock, twenty-four hours: «09:05». */
export function hourAndMinute(instant: string): string {
  const d = new Date(instant);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
