'use client';

import { memo, type ReactNode } from 'react';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  ANSWER_WORD,
  GRADE_WORD,
  ITEM_KIND_WORD,
  meaningName,
} from '../../lib/office-form/form-words';
import type {
  FormItem,
  OfferedMeaning,
} from '../../lib/office-form/office-form-api';
import {
  isAdded,
  isOpenMark,
  type FormSection,
  type Problem,
} from '../../lib/office-form/review-model';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { Badge, Button, Icon } from '../ui';
import {
  ofChevronStyle,
  ofHeadStyle,
  ofLineFaceStyle,
  ofLineNameClampStyle,
  ofLinesStyle,
  ofLineStyle,
  ofSectionHeadingStyle,
  ofSectionNameStyle,
  ofSectionStyle,
} from './office-form.styles';

/** One line of the form, shut: its words, what it is, and whatever still asks for somebody. */
export const LineRow = memo(function LineRow({
  item,
  meanings,
  open,
  problem,
  onToggle,
  children,
}: {
  item: FormItem;
  meanings: readonly OfferedMeaning[];
  open: boolean;
  problem: Problem | undefined;
  onToggle: (key: string) => void;
  /** Its editor, while it is open. */
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const source = meanings.find((m) => m.meaning === item.meaning);
  const facts = [
    item.kind === 'FIELD'
      ? t(ANSWER_WORD[item.dataType ?? 'TEXT'])
      : t(ITEM_KIND_WORD[item.kind]),
    ...(item.grade ? [t(GRADE_WORD[item.grade])] : []),
    ...(item.required ? [t('c1fRequired')] : []),
    ...(source
      ? [t('c1fFilledFrom', { المصدر: meaningName(language, source) })]
      : []),
    ...(isAdded(item) ? [t('c1fAdded')] : []),
  ];
  return (
    <li
      style={ofLineStyle({ open, column: item.groupKey !== null })}
      data-line={item.key}
    >
      <Button
        variant="ghost"
        type="button"
        style={ofLineFaceStyle}
        aria-expanded={open}
        onClick={() => onToggle(item.key)}
        data-line-face=""
      >
        <span style={ofLineNameClampStyle(item.hidden)}>
          <bdi>{item.label || t('c1fUnnamed')}</bdi>
        </span>
        <span style={cfQuietStyle}>{facts.join(' · ')}</span>
        {isOpenMark(item) ? (
          <Badge tone="warning" data-line-waits="">
            {t('c1fNeedsAnswer')}
          </Badge>
        ) : null}
        {problem ? <Badge tone="danger">{t('c1fHasProblem')}</Badge> : null}
        {item.hidden ? <Badge>{t('c1fHidden')}</Badge> : null}
      </Button>
      {children}
    </li>
  );
});

/** A section of the form: its name, how many fields it holds and how many of them wait for an answer. */
export function SectionBlock({
  section,
  open,
  onToggle,
  children,
  foot,
}: {
  section: FormSection;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  foot?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const all = [
    ...(section.head ? [section.head] : []),
    ...section.lines.flatMap((line) => [line.item, ...line.columns]),
  ];
  const marks = all.filter(isOpenMark).length;
  const fields = all.filter((i) => i.kind === 'FIELD').length;
  return (
    <section style={ofSectionStyle} data-section={section.key}>
      <h2 style={ofSectionHeadingStyle}>
        <Button
          variant="ghost"
          type="button"
          style={ofHeadStyle}
          aria-expanded={open}
          onClick={onToggle}
          data-section-face=""
        >
          <Icon
            name="chevron"
            size={16}
            style={ofChevronStyle(open, language === 'AR')}
          />
          <span style={ofSectionNameStyle}>
            <bdi>
              {section.head
                ? section.head.label || t('c1fUnnamed')
                : t('c1fTopSection')}
            </bdi>
          </span>
          <span style={cfQuietStyle}>
            {t('c1fSectionCount', { العدد: formatNumber(fields, language) })}
          </span>
          {marks > 0 ? (
            <Badge tone="warning">
              {t('c1fSectionMarks', { العدد: formatNumber(marks, language) })}
            </Badge>
          ) : null}
        </Button>
      </h2>
      {open ? (
        <>
          <ul style={ofLinesStyle}>{children}</ul>
          {foot}
        </>
      ) : null}
    </section>
  );
}
