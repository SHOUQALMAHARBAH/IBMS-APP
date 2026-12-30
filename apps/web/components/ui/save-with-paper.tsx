'use client';

import { createContext, useContext, type ReactNode } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';

/**
 * OWNER DECISION 241/5 — «ويصير زر الحفظ «احفظ مع الورقة»».
 *
 * `Form` says whether a paper box inside it holds a paper that is not saved yet. The form's save
 * button reads it: `Button` by itself for a `type="submit"` with no `name`, and a hand-written
 * `<button>` through `SaveWithPaperLabel`.
 */
export const SavesWithPaper = createContext(false);

/** The button's own words, or the owner's while the form holds an unsaved paper. */
export function SaveWithPaperLabel({
  children,
  busy = false,
}: {
  children: ReactNode;
  /** While the form is being sent the button says that, whatever it holds. */
  busy?: boolean;
}) {
  const { t } = useLanguage();
  const savesWithPaper = useContext(SavesWithPaper);
  return savesWithPaper && !busy ? t('unsavedPaperSaveWith') : children;
}
