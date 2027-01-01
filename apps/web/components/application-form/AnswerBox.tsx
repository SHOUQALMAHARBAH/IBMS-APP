'use client';

import { useId } from 'react';
import type { FilledFormItem } from '../../lib/application-forms/application-forms-api';
import {
  answerAt,
  savedText,
  type OpenedAnswers,
} from '../../lib/application-forms/form-draft';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, ChoiceField } from '../employee/staff-form';
import { Badge, Button, Field, TextArea, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { RequiredMark } from '../ui/Field';
import {
  afBoxStyle,
  afChoiceStyle,
  afLabelStyle,
  afWideBoxStyle,
} from './application-form.styles';

/** Mirrors the api: these days have come already, and it refuses one that has not. */
const DAY_THAT_HAS_COME = /\.(birthDate|issuedOn)$/u;
const FEW_CHOICES = 4;
const ANSWER_MAX = 2000;

export interface AnswerBoxProps {
  item: FilledFormItem;
  /** Its line in the saved table; `0` for a box of its own, `null` in a line just added. */
  row: number | null;
  typed: string | undefined;
  opened: OpenedAnswers;
  readOnly: boolean;
  /** Whether this reader may open, and so replace, what is of the top grade. */
  mayReplaceTop: boolean;
  showSource: boolean;
  onType: (value: string) => void;
  onKeep: () => void;
}

/** One box of the paper, with the control its kind of answer asks for. */
export function AnswerBox(props: AnswerBoxProps) {
  const { item, row, typed, opened, readOnly, showSource } = props;
  const { t, language } = useLanguage();
  const answer = answerAt(item, row);
  const saved = savedText(item, row, opened);
  const hidden = saved === null && typed === undefined;
  const wide = item.dataType === 'LONG_TEXT' || item.dataType === 'CHOICES';
  const source =
    answer === null || !showSource || typed !== undefined
      ? null
      : t(answer.source === 'FILE' ? 'c1aFromFile' : 'c1aTypedBy', {
          الاسم: answer.filledByName ?? t('c1aNobody'),
          التاريخ: formatDate(answer.filledAt, language),
        });
  return (
    <div
      id={row === null ? undefined : `box-${item.id}-${row}`}
      style={wide ? afWideBoxStyle : afBoxStyle}
      data-box={item.id}
      data-box-key={item.key}
      data-empty={hidden || (typed ?? saved ?? '') !== '' ? undefined : ''}
    >
      {hidden ? (
        <HiddenAnswer {...props} />
      ) : readOnly ? (
        <ReadAnswer item={item} value={saved ?? ''} />
      ) : (
        <>
          <AnswerControl {...props} value={typed ?? saved ?? ''} />
          {saved === null ? (
            <span>
              <Button variant="ghost" size="sm" onClick={props.onKeep}>
                {t('c1aKeepSaved')}
              </Button>
            </span>
          ) : null}
        </>
      )}
      {source === null ? null : (
        <p style={cfQuietStyle} data-answer-source={answer?.source}>
          {source}
        </p>
      )}
    </div>
  );
}

function BoxLabel({ item, id }: { item: FilledFormItem; id?: string }) {
  return (
    <span id={id} style={afLabelStyle}>
      {item.label}
      {item.required ? <RequiredMark /> : null}
    </span>
  );
}

/** Of a number only its last digits; of an answer of the top grade only that it is written. */
function HiddenAnswer({
  item,
  row,
  readOnly,
  mayReplaceTop,
  onType,
}: AnswerBoxProps) {
  const { t } = useLanguage();
  const answer = answerAt(item, row);
  if (answer === null) return null;
  return (
    <>
      <BoxLabel item={item} />
      <span style={cfRowStyle}>
        {answer.sealed ? (
          <Badge tone="warning" data-sealed="">
            {t('c1aSealed')}
          </Badge>
        ) : (
          <span data-masked="">
            {t('c1aMaskedNow', { الرقم: ltrIsolate(answer.value ?? '') })}
          </span>
        )}
        {readOnly || (answer.sealed && !mayReplaceTop) ? null : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onType('')}
            data-testid={`replace-${item.key}`}
          >
            {t('c1aReplace')}
          </Button>
        )}
      </span>
    </>
  );
}

function ReadAnswer({ item, value }: { item: FilledFormItem; value: string }) {
  const { t, language } = useLanguage();
  const shown =
    value === ''
      ? t('c1aNoAnswer')
      : item.dataType === 'DATE'
        ? formatDate(value, language)
        : item.dataType === 'TICK'
          ? t('c1aTickYes')
          : item.dataType === 'CHOICES'
            ? value.split('\n').join('، ')
            : value;
  return (
    <>
      <span style={afLabelStyle}>{item.label}</span>
      <p style={value === '' ? cfQuietStyle : cfLineStyle}>
        <bdi>{shown}</bdi>
      </p>
    </>
  );
}

function AnswerControl({
  item,
  value,
  onType,
}: AnswerBoxProps & { value: string }) {
  const { t } = useLanguage();
  const testId = `answer-${item.key}`;
  const hint = item.hint ?? undefined;
  switch (item.dataType) {
    case 'DATE':
      return (
        <DateField
          label={item.label}
          hint={hint}
          value={value}
          onChange={onType}
          required={item.required}
          notFuture={DAY_THAT_HAS_COME.test(item.meaning ?? '')}
          testId={testId}
        />
      );
    case 'LONG_TEXT':
      return (
        <Field label={item.label} hint={hint} required={item.required}>
          {(props) => (
            <TextArea
              {...props}
              dir="auto"
              rows={3}
              maxLength={ANSWER_MAX}
              value={value}
              onChange={(e) => onType(e.target.value)}
              data-testid={testId}
            />
          )}
        </Field>
      );
    case 'TICK':
      return (
        <CheckRow
          checked={value === 'true'}
          onChange={(on) => onType(on ? 'true' : '')}
          testId={testId}
        >
          {item.label}
          {item.required ? <RequiredMark /> : null}
        </CheckRow>
      );
    case 'CHOICE':
      if (item.options.length > FEW_CHOICES)
        return (
          <ChoiceField
            label={item.label}
            hint={hint}
            name={item.key}
            required={item.required}
            value={value}
            onChange={onType}
            options={item.options.map((o) => ({ value: o, label: o }))}
            emptyLabel={t('c1aChoose')}
            testId={testId}
          />
        );
      return <Choices item={item} value={value} onType={onType} />;
    case 'YES_NO':
    case 'CHOICES':
      return <Choices item={item} value={value} onType={onType} />;
    default:
      return (
        <Field label={item.label} hint={hint} required={item.required}>
          {(props) => (
            <TextInput
              {...props}
              dir={item.dataType === 'NUMBER' ? 'ltr' : 'auto'}
              inputMode={item.dataType === 'NUMBER' ? 'decimal' : undefined}
              maxLength={ANSWER_MAX}
              value={value}
              onChange={(e) => onType(e.target.value)}
              data-testid={testId}
            />
          )}
        </Field>
      );
  }
}

/** The choices as the paper prints them, side by side. Pressing a chosen one takes it back. */
function Choices({
  item,
  value,
  onType,
}: {
  item: FilledFormItem;
  value: string;
  onType: (value: string) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const many = item.dataType === 'CHOICES';
  const chosen = value === '' ? [] : value.split('\n');
  const press = (option: string) => {
    const without = chosen.filter((c) => c !== option);
    const was = without.length < chosen.length;
    if (!many) return onType(was ? '' : option);
    const next = was ? without : [...chosen, option];
    onType(item.options.filter((o) => next.includes(o)).join('\n'));
  };
  return (
    <div
      role="group"
      aria-labelledby={id}
      style={afBoxStyle}
      data-testid={`answer-${item.key}`}
    >
      <BoxLabel item={item} id={id} />
      <span style={cfRowStyle}>
        {item.options.map((option) => (
          <Button
            key={option}
            size="sm"
            aria-pressed={chosen.includes(option)}
            style={afChoiceStyle(chosen.includes(option))}
            onClick={() => press(option)}
          >
            {option}
          </Button>
        ))}
      </span>
      {many ? <p style={cfQuietStyle}>{t('c1aPickMany')}</p> : null}
      {item.hint ? <p style={cfQuietStyle}>{item.hint}</p> : null}
    </div>
  );
}
