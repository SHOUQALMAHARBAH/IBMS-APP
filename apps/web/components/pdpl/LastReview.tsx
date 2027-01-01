'use client';

import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfTightStackStyle } from '../claim/claim-follow.styles';
import { Badge } from '../ui';

/** The day a line was last looked over, and that its year has passed. */
export function LastReview({ on, due }: { on: string | null; due: boolean }) {
  const { t, language } = useLanguage();
  return (
    <div style={cfTightStackStyle}>
      <span>{on ? formatDate(on, language) : t('c1vNeverReviewed')}</span>
      {due ? (
        <span>
          <Badge tone="warning">{t('c1vYearDue')}</Badge>
        </span>
      ) : null}
    </div>
  );
}
