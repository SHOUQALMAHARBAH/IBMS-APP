'use client';

import { useLanguage } from '../../lib/i18n/language-context';

/**
 * «العميل رقم 50 · سامر …» — the number first, because it is what stays. After his erasure the number
 * stands alone beside «عميل مُحيت بياناته» (owner decision 240).
 */
export function CustomerLine({
  number,
  name,
}: {
  number: number;
  name: string | null;
}) {
  const { t } = useLanguage();
  return (
    <bdi data-customer-number={number}>
      {t('m11CustomerLine', {
        الرقم: number,
        الاسم: name ?? t('m11CustomerErased'),
      })}
    </bdi>
  );
}
