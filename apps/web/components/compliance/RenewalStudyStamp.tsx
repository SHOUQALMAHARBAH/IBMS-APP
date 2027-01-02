'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { stampStyle } from '../document/document.styles';

/**
 * Decisions 128 and 136: a record issued while the office's licence renewal was under study says so on
 * every screen that shows it, for good. ⛔ Never on a paper the customer receives.
 */
export function RenewalStudyStamp({ stamped }: { stamped?: boolean }) {
  const { t } = useLanguage();
  if (!stamped) return null;
  return (
    <p>
      <span style={stampStyle} data-renewal-stamp="">
        {t('rcRenewalStamp')}
      </span>
    </p>
  );
}
