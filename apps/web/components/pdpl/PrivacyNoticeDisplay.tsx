'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import {
  currentPrivacyNotice,
  type PrivacyNotice,
} from '../../lib/pdpl/privacy-notice-api';
import { actionErrorText } from '../../lib/i18n/action-error';

// Notices (backlog Part D §5.1) — "bilingual, version-controlled text
// displayed at every touchpoint." Mounted alongside ConsentCaptureWidget at
// the same 5 touchpoints Consent already reaches (onboarding/KYC, needs &
// risk assessment, RFQ/market placement, cross-sell, up-sell) plus lead
// capture. Claims and Group Medical/Life & Motor Fleet remain the SAME
// documented gap Consent already has — no web UI/CRUD exists for either
// yet, so there is nowhere for a display widget to mount.

interface Props {
  touchpoint: string;
  canRead: boolean;
}

export function PrivacyNoticeDisplay({ touchpoint, canRead }: Props) {
  const { t, language } = useLanguage();
  const [notice, setNotice] = useState<PrivacyNotice | null | undefined>(
    undefined,
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setNotice(await currentPrivacyNotice(touchpoint));
      setError(null);
    } catch (err) {
      setNotice(null);
      setError(actionErrorText(err, t, 'pnLoadError'));
    }
  }, [touchpoint, t]);

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      await load();
    })();
  }, [canRead, load]);

  if (!canRead) return null;

  return (
    <section
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: 8,
        padding: '0.75rem 1rem',
        margin: '0.75rem 0',
        fontSize: '0.85rem',
      }}
    >
      <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem' }}>
        {t('pnHeading')}
      </h3>
      {error ? (
        <p role="alert" style={{ color: 'var(--danger-ink)' }}>
          {error}
        </p>
      ) : notice === undefined ? (
        <p style={{ color: 'var(--ink-secondary)' }}>{t('consLoading')}</p>
      ) : notice === null ? (
        <p style={{ color: 'var(--ink-secondary)' }}>
          {t('pnNoneForTouchpoint')}
        </p>
      ) : (
        <details>
          <summary>
            {t('m3NoticeVersion', {
              version: String(notice.versionNumber),
              date: formatDate(notice.publishedAt, language),
            })}
          </summary>
          <p style={{ marginTop: '0.5rem' }}>{notice.textEn}</p>
          <p dir="rtl" style={{ marginTop: '0.5rem' }}>
            {notice.textAr}
          </p>
        </details>
      )}
    </section>
  );
}
