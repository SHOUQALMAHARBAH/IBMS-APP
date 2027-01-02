'use client';

import type { UnpaidPremium } from '../../lib/finance/money-api';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfLineStyle } from '../claim/claim-follow.styles';

/** Which instalment the form is about, the first line of each panel. */
export function About({ row }: { row: UnpaidPremium }) {
  const { t, language } = useLanguage();
  return (
    <p style={cfLineStyle}>
      {t('m8UpAbout', {
        العميل: row.customerName,
        الرقم: String(row.sequence),
        المبلغ: formatMoney(row.left, language, row.currency),
      })}
    </p>
  );
}
