'use client';

import { useState } from 'react';
import {
  downloadClaimCompanyPackage,
  type ClaimFile,
} from '../../lib/claim/claim-api';
import {
  saveHandedPackage,
  type PackagePassword,
} from '../../lib/handed-package';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { PackagePasswordWindow } from '../paper/PackagePasswordWindow';
import { ActForm, Button, SidePanel } from '../ui';
import {
  cfCheckLabelStyle,
  cfCheckStyle,
  cfFormStyle,
  cfQuietStyle,
} from './claim-follow.styles';

type Paper = NonNullable<ClaimFile['papers']>['uploaded'][number];

/**
 * ط٢٠٢ — the papers of a claim leave for the company in one locked file. Until this stood, the
 * employee opened them one at a time and sent them as they are, a medical report among them.
 */
export function ClaimCompanyPackage({
  claimId,
  papers,
}: {
  claimId: string;
  /** Those that have a file this reader may open; the others are never offered here. */
  papers: readonly Paper[];
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<PackagePassword | null>(null);

  if (papers.length === 0) return null;

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const handed = await downloadClaimCompanyPackage(
        claimId,
        papers.filter((p) => !left.has(p.id)).map((p) => p.id),
      );
      setOpen(false);
      setShown(saveHandedPackage(handed));
    } catch (err) {
      setError(actionErrorText(err, t, 'c2ZipClaimError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setLeft(new Set());
            setError(null);
            setOpen(true);
          }}
          data-testid="claim-company-package"
        >
          {t('c2ZipClaimOpen')}
        </Button>
      </div>
      <SidePanel
        open={open}
        heading={t('c2ZipClaimOpen')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        error={error}
        testId="claim-company-package-panel"
      >
        <ActForm
          labels={{}}
          style={cfFormStyle}
          submitLabel={t('c2ZipClaimGo')}
          onValidSubmit={download}
          busy={busy}
          submitTestId="claim-company-package-go"
        >
          <p style={cfQuietStyle}>{t('c2ZipClaimIntro')}</p>
          {papers.map((p) => (
            <label key={p.id} style={cfCheckLabelStyle}>
              <input
                type="checkbox"
                style={cfCheckStyle}
                checked={!left.has(p.id)}
                onChange={(e) =>
                  setLeft((now) => {
                    const next = new Set(now);
                    if (e.target.checked) next.delete(p.id);
                    else next.add(p.id);
                    return next;
                  })
                }
                data-claim-package-paper={p.id}
              />
              <span>
                <bdi>{p.title}</bdi>
                {p.isMedical ? ` · ${t('m10PaperMedical')}` : ''}
              </span>
            </label>
          ))}
        </ActForm>
      </SidePanel>
      {shown ? (
        <PackagePasswordWindow shown={shown} onClose={() => setShown(null)} />
      ) : null}
    </>
  );
}
