'use client';

import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  DRAFTS_CHANGED,
  forgetDraft,
  keptDrafts,
  VAULT_OPENED,
  type KeptDraft,
} from '../../lib/drafts/draft-store';
import { Button } from '../ui/Button';
import { Note } from '../ui/Panels';
import { isOfferedByItsForm } from './TypedDraft';
import { draftOfferActions, pendingDrafts } from './typed-draft.styles';

/**
 * OWNER DECISION 253, ط١٥ — he signs in again and lands elsewhere: the shell says what he was writing and takes
 * him back to it. On the screen itself it names the form to open, and is silent once the form offers it.
 */
export function PendingDrafts() {
  const { user } = useAuth();
  const path = usePathname();
  const { t } = useLanguage();
  const [drafts, setDrafts] = useState<KeptDraft[]>([]);
  const userId = user?.id;

  useEffect(() => {
    let gone = false;
    const look = () => {
      void keptDrafts().then((found) => {
        // What is being typed now on this screen is not «left behind».
        if (!gone)
          setDrafts(
            found.filter(
              (d) => d.savedAt < openedAt && !isOfferedByItsForm(d.formKey),
            ),
          );
      });
    };
    const openedAt = Date.now();
    look();
    window.addEventListener(VAULT_OPENED, look);
    window.addEventListener(DRAFTS_CHANGED, look);
    return () => {
      gone = true;
      window.removeEventListener(VAULT_OPENED, look);
      window.removeEventListener(DRAFTS_CHANGED, look);
    };
  }, [userId, path]);

  if (drafts.length === 0) return null;
  return (
    <div style={pendingDrafts} data-pending-drafts={drafts.length}>
      {drafts.map((draft) => {
        const here = draft.path.split('?')[0] === path;
        const place = draft.screen || draft.form;
        return (
          <Note key={draft.formKey} tone="info" role="status">
            <span>
              {here
                ? t('c2DraftOpenForm', { form: draft.form })
                : t('c2DraftElsewhere', { screen: place })}
            </span>
            <span style={draftOfferActions}>
              {here ? null : (
                <Link
                  href={draft.path}
                  style={rwTextLinkStyle}
                  data-draft-go=""
                >
                  {t('c2DraftGo')}
                </Link>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void forgetDraft(draft.formKey).then(() =>
                    setDrafts((all) => all.filter((d) => d !== draft)),
                  );
                }}
              >
                {t('c2DraftDiscard')}
              </Button>
            </span>
          </Note>
        );
      })}
    </div>
  );
}
