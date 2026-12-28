'use client';

import { useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { isFileStored } from '../../lib/paper/paper-api';
import { saveBlob } from '../../lib/download-blob';
import { Button } from '../ui/Button';

/** Opens a stored paper, or says that nothing is stored behind an old row. */
export function PaperOpen({
  doc,
  fetchPaper,
  testId,
}: {
  doc: { id: string; fileName: string; storageRef: string };
  fetchPaper: () => Promise<Blob>;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!isFileStored(doc)) {
    return <span data-paper-not-stored={doc.id}>{t('m7PaperNotStored')}</span>;
  }
  return (
    <span>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={busy}
        data-testid={testId}
        onClick={() => {
          setBusy(true);
          setError(null);
          fetchPaper()
            .then((blob) => saveBlob(blob, doc.fileName))
            .catch((err: unknown) =>
              setError(actionErrorText(err, t, 'm7PaperOpenError')),
            )
            .finally(() => setBusy(false));
        }}
      >
        {t('m7PaperOpen')}
      </Button>
      {error ? <span role="alert"> {error}</span> : null}
    </span>
  );
}
