'use client';

import { useState } from 'react';
import { saveBlob } from '../../lib/download-blob';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { Button } from '../ui';

/**
 * A file that is handed over only to somebody who proved who he is a short while ago. The question
 * itself belongs to the app shell (`IdentityWindow`); here is only the button and what went wrong.
 */
interface Wanted {
  fetchFile: () => Promise<Blob>;
  fileName: string;
  after?: () => void | Promise<void>;
}

export function useConfirmedDownload() {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download(wanted: Wanted): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      saveBlob(await wanted.fetchFile(), wanted.fileName);
      await wanted.after?.();
    } catch (err) {
      setError(actionErrorText(err, t, 'drDownloadError'));
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, download };
}

/** The usual case: one button, one file. */
export function ConfirmedDownloadButton({
  label,
  testId,
  ...wanted
}: Wanted & { label: string; testId: string }) {
  const { busy, error, download } = useConfirmedDownload();
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => void download(wanted)}
        data-testid={testId}
      >
        {label}
      </Button>
      {error ? <span role="alert"> {error}</span> : null}
    </>
  );
}
