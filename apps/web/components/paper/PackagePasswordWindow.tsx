'use client';

import { useState } from 'react';
import type { PackagePassword } from '../../lib/handed-package';
import { useLanguage } from '../../lib/i18n/language-context';
import { Button, Ltr } from '../ui';
import { ShellDialog } from '../ui/ShellDialog';
import {
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { ppPasswordStyle } from './package-password.styles';

/**
 * ط٢٠٢ — the password of a package that leaves by hand, shown once. It lives in the state of the
 * screen that opened this window and is gone when the window closes: a lost one is answered by
 * downloading the package again, which makes another.
 */
export function PackagePasswordWindow({
  shown,
  onClose,
}: {
  shown: PackagePassword;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown.password);
      setCopied('yes');
    } catch {
      setCopied('no');
    }
  }

  return (
    <ShellDialog
      heading={t('c2ZipHeading')}
      busy={false}
      onClose={onClose}
      testId="package-password"
    >
      <p style={cfLineStyle}>
        {t(
          shown.mailed === undefined
            ? 'c2ZipFileIs'
            : shown.mailed.mayHaveArrived
              ? 'c2MailWindowMayHave'
              : 'c2MailWindowSent',
        )}{' '}
        <bdi>{shown.mailed?.to ?? shown.fileName}</bdi>
      </p>
      <p style={ppPasswordStyle}>
        <Ltr data-testid="package-password-value">{shown.password}</Ltr>
      </p>
      <p style={cfLineStyle}>
        {t(shown.mailed === undefined ? 'c2ZipSendApart' : 'c2MailSendApart')}
      </p>
      <p style={cfQuietStyle}>
        {t(shown.mailed === undefined ? 'c2ZipOnce' : 'c2MailOnce')}
      </p>
      <p style={cfQuietStyle}>{t('c2ZipOpensWith')}</p>
      {copied === null ? null : (
        <p role="status" style={cfQuietStyle}>
          {t(copied === 'yes' ? 'c2ZipCopied' : 'c2ZipNotCopied')}
        </p>
      )}
      <div style={cfRowStyle}>
        <Button
          variant="primary"
          onClick={onClose}
          data-testid="package-password-close"
        >
          {t('c2ZipDone')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => void copy()}
          data-testid="package-password-copy"
        >
          {t('c2ZipCopy')}
        </Button>
      </div>
    </ShellDialog>
  );
}
