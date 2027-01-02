'use client';

import type { ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  Doubt,
  FormItem,
  ItemKind,
} from '../../lib/office-form/office-form-api';
import { cfRowStyle } from '../claim/claim-follow.styles';
import { Button } from '../ui';
import { ofDoubtStyle, ofDoubtTextStyle } from './office-form.styles';

const QUESTION: Record<Doubt, TranslationKey> = {
  ONE_OR_MANY: 'c1fDoubtOneOrMany',
  NO_PLACE_FOR_ANSWER: 'c1fDoubtNoPlace',
  NO_LABEL: 'c1fDoubtNoLabel',
  TABLE_SHAPE: 'c1fDoubtTable',
  HEALTH_QUESTION: 'c1fDoubtHealth',
  NOT_READ: 'c1fDoubtNotRead',
};
interface Answer {
  word: TranslationKey;
  over: Partial<FormItem>;
  kind?: ItemKind;
}
const ANSWERS: Record<Doubt, readonly Answer[]> = {
  ONE_OR_MANY: [
    { word: 'c1fDoubtOne', over: { dataType: 'CHOICE' } },
    { word: 'c1fDoubtMany', over: { dataType: 'CHOICES' } },
  ],
  NO_PLACE_FOR_ANSWER: [
    { word: 'c1fDoubtIsField', over: {}, kind: 'FIELD' },
    { word: 'c1fDoubtIsText', over: {}, kind: 'TEXT' },
  ],
  NO_LABEL: [
    { word: 'c1fDoubtNamed', over: {} },
    { word: 'c1fDoubtHide', over: { hidden: true } },
  ],
  TABLE_SHAPE: [{ word: 'c1fDoubtFine', over: {} }],
  HEALTH_QUESTION: [
    {
      word: 'c1fDoubtIsHealth',
      over: { grade: 'HIGHLY_CONFIDENTIAL', aboutHealth: true },
    },
    { word: 'c1fDoubtNotHealth', over: { aboutHealth: false } },
  ],
  NOT_READ: [{ word: 'c1fDoubtFine', over: {} }],
};

/** What the reader was not sure of, asked as a question a person answers with one press. */
export function DoubtBox({
  item,
  marksLeft,
  onAnswer,
  onNext,
}: {
  item: FormItem;
  marksLeft: number;
  onAnswer: (over: Partial<FormItem>, kind?: ItemKind) => void;
  onNext: () => void;
}) {
  const { t } = useLanguage();
  const { doubt } = item;
  if (doubt === null) return null;
  // A saved «yes, about his health» stands until the question is written in other words.
  const isSettled =
    doubt === 'HEALTH_QUESTION' && item.gradeFloor === 'HIGHLY_CONFIDENTIAL';
  const text = (words: ReactNode) => <p style={ofDoubtTextStyle}>{words}</p>;
  if (item.doubtAnswered) {
    return (
      <div style={cfRowStyle} role="status" data-doubt-answered={doubt}>
        {text(t('c1fDoubtDone'))}
        {isSettled ? null : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onAnswer({ doubtAnswered: false })}
          >
            {t('c1fDoubtAgain')}
          </Button>
        )}
        {marksLeft > 0 ? (
          <Button size="sm" onClick={onNext} data-testid="doubt-next">
            {t('c1fMarkNext')}
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <div style={ofDoubtStyle} data-doubt={doubt}>
      {text(<strong>{t('c1fNeedsAnswer')}</strong>)}
      {text(t(QUESTION[doubt]))}
      {doubt === 'NOT_READ' ? (
        <>
          {text(
            item.label
              ? t('c1fDoubtNotReadWords', { الكلام: item.label })
              : t('c1fDoubtNotReadPicture'),
          )}
          {text(t('c1fDoubtNotReadHelp'))}
        </>
      ) : null}
      <div style={cfRowStyle}>
        {ANSWERS[doubt].map(({ word, over, kind }) => (
          <Button
            key={word}
            size="sm"
            onClick={() => onAnswer({ ...over, doubtAnswered: true }, kind)}
            data-answer={word}
          >
            {t(word)}
          </Button>
        ))}
      </div>
    </div>
  );
}
