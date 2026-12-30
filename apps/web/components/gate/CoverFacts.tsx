'use client';

import { formatCoverTerm, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  contractQuietStyle,
  contractStackStyle,
} from '../policy/contract.styles';
import { m6LetterStyle } from '../module6/module6.styles';
import { CompanyFacts } from './CompanyFacts';
import { coverFigures, coverWord, type CoverageLists } from './company-words';

export interface StatedCover {
  sumsInsured?: unknown;
  limits?: unknown;
  namedPerils?: readonly string[] | null;
  extensions?: readonly string[] | null;
  deductible?: string | null;
  exclusions?: string | null;
  conditions?: string | null;
}

/** The cover a company stated, on a price or on a policy: what is not stated is not drawn. */
export function CoverFacts({
  cover,
  lists,
  currency,
}: {
  cover: StatedCover;
  lists: CoverageLists;
  currency?: string;
}) {
  const { t, language } = useLanguage();
  const word = (code: string) => coverWord(code, lists, language, t);
  const figures = (stored: unknown, named: (code: string) => string) =>
    coverFigures(stored).map((f) => ({
      term: named(f.code),
      value: <bdi>{formatCoverTerm(f.amount, language)}</bdi>,
    }));
  const rows = [
    ...figures(cover.sumsInsured, word),
    ...figures(cover.limits, (name) => name),
    {
      term: t('m19CoPrPerils'),
      value: (cover.namedPerils ?? []).map(word).join('، '),
    },
    {
      term: t('m19CoPrExtensions'),
      value: (cover.extensions ?? []).map(word).join('، '),
    },
    {
      term: t('m19CoPrDeductible'),
      value: cover.deductible
        ? formatMoney(cover.deductible, language, currency)
        : '',
    },
  ].filter((row) => row.value !== '');
  const written = [
    { term: t('m19CoPrExclusions'), text: cover.exclusions ?? '' },
    { term: t('m19CoPrConditions'), text: cover.conditions ?? '' },
  ].filter((row) => row.text !== '');
  return (
    <div style={contractStackStyle} data-cover-facts="">
      <CompanyFacts rows={rows} />
      {written.map((row) => (
        <div key={row.term}>
          <span style={contractQuietStyle}>{row.term}</span>
          <p style={m6LetterStyle} dir="auto">
            {row.text}
          </p>
        </div>
      ))}
    </div>
  );
}
