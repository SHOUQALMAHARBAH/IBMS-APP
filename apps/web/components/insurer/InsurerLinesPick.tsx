'use client';

import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { PickList } from '../ui/PickList';
import { insurerFieldLabelStyle } from './insurer.styles';

/**
 * The insurance lines a company writes, ticked from the office's own list.
 *
 * MODULE 13 LEFTOVER 2 — this was a native multiple select on the new-insurer form and on the
 * record's edit panel, which asks for Ctrl to choose a second line; a phone has no Ctrl. It is
 * the shared searchable list of check boxes: one press ticks a line, a second unticks it.
 *
 * ONE array of ids, catalogue lines and the office's own additions together — whether a line
 * came from the standard list is the data model's business, not a choice the reader makes; the
 * office's own are marked beside their name.
 */
export function InsurerLinesPick({
  lines,
  value,
  onChange,
}: {
  lines: readonly InsuranceLine[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { t, language } = useLanguage();
  return (
    <div data-lines-picker="">
      <span style={insurerFieldLabelStyle}>{t('insLinesLabel')}</span>
      <PickList
        multiple
        label={t('insLinesLabel')}
        searchLabel={t('commonSearch')}
        searchPlaceholder={t('commonSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={lines.map((line) => ({
          value: line.id,
          label: language === 'AR' ? line.nameAr : line.nameEn,
          detail: line.isStandard ? undefined : t('insOfficeLineBadge'),
        }))}
        selected={value}
        onChange={onChange}
        selectionSummary={t('roleMatrixSelectedCount', {
          count: value.length,
          total: lines.length,
        })}
        visibleRows={6}
        testId="insurer-lines"
      />
    </div>
  );
}
