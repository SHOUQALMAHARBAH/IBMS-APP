'use client';

import { useCallback, useState } from 'react';
import { ApiError } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';

/** `useGateAct` for the acts that answer with something else than the request. */
export function useCompanyAct<T>(onChanged: (next: T) => void) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const run = useCallback(
    async (
      fallback: TranslationKey,
      work: () => Promise<T>,
    ): Promise<boolean> => {
      setBusy(true);
      setError(null);
      setCode(null);
      try {
        onChanged(await work());
        return true;
      } catch (err) {
        setError(actionErrorText(err, t, fallback));
        setCode(err instanceof ApiError ? (err.code ?? null) : null);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onChanged, t],
  );
  const clearError = useCallback(() => {
    setError(null);
    setCode(null);
  }, []);

  return { busy, error, code, run, clearError };
}
