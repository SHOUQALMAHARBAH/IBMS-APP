'use client';

import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { cfGridStyle } from '../claim/claim-follow.styles';
import { FigureCard } from './FigureCard';

/** The figures above a register: how many lines, and what each of them still needs. */
export function RegisterFigures({
  figures,
}: {
  figures: readonly { title: TranslationKey; count: number; testId: string }[];
}) {
  const { t, language } = useLanguage();
  return (
    <div style={cfGridStyle}>
      {figures.map(({ title, count, testId }) => (
        <FigureCard
          key={testId}
          title={t(title)}
          figure={formatNumber(count, language)}
          beside={null}
          testId={testId}
        />
      ))}
    </div>
  );
}
