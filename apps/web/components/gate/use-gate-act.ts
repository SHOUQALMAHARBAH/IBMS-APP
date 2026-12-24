'use client';

import { useCallback, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { CompanyGateDetail } from '../../lib/gate/gate-api';

/**
 * One act on a request, the same way in every pane: every `company-gate` write answers with the
 * request as it now stands, so the pane hands that to the page instead of asking again.
 *
 * ⚠️ THE ERROR IS THE PANE'S OWN, and is shown where the act was made — inside the side panel
 * when the act is made from one. A refusal drawn at page level sits behind a panel's scrim
 * (message 77, and module 5 found the next caller).
 */
export function useGateAct(onChanged: (next: CompanyGateDetail) => void) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (
      fallback: TranslationKey,
      work: () => Promise<CompanyGateDetail>,
    ): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        onChanged(await work());
        return true;
      } catch (err) {
        setError(actionErrorText(err, t, fallback));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [onChanged, t],
  );

  return { busy, error, run, clearError: () => setError(null) };
}

/** A written reason — for a decline, a return, an amendment, a refusal — is at least this long. */
export const GATE_REASON_MIN_LENGTH = 10;
