'use client';

import type { ReactNode } from 'react';
import { DateField } from '../ui/DateField';
import { FieldError } from '../ui/Field';
import { useClearFieldError, useFieldError } from '../ui/form-errors';
import { useLanguage } from '../../lib/i18n/language-context';
import { isBlank } from '../../lib/needs-assessment/answers';
import type {
  NeedsAssessmentQuestion,
  QuestionnaireAnswer,
} from '../../lib/needs-assessment/needs-assessment-api';
import { inputStyle, labelStyle } from '../auth/auth-form.styles';
import {
  answerFieldStyle,
  optionRowStyle,
  optionStyle,
  questionBlockStyle,
  questionHintStyle,
  questionLegendStyle,
} from './needs-assessment.styles';

const MONEY = /^\d{1,12}(\.\d{1,3})?$/;

/**
 * One question of any kind, drawn from what the api says about it — module 3 item 0.
 *
 * An unanswered question is refused on the CONTROL through `setCustomValidity`, so `Form` words it
 * and moves the focus. «{الخانة} مطلوبة.» is not used: the label here is a whole question, and the
 * sentence built from one does not read.
 */
export function QuestionField({
  question,
  value,
  onChange,
  children,
}: {
  question: NeedsAssessmentQuestion;
  value: QuestionnaireAnswer | undefined;
  onChange: (next: QuestionnaireAnswer) => void;
  /** The boxes that belong to this question. */
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const error = useFieldError(question.id);
  const clear = useClearFieldError();
  const prompt = language === 'AR' ? question.promptAr : question.prompt;
  const errorId = `q-${question.id}-error`;
  const missing = isBlank(value) && !question.optional ? t('m3AnswerThis') : '';
  const change = (next: QuestionnaireAnswer) => {
    clear(question.id);
    onChange(next);
  };
  const refuse = (sentence: string) => (el: HTMLInputElement | null) =>
    el?.setCustomValidity(sentence);
  const described = {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  };
  const shownError = error ? (
    <FieldError id={errorId}>{error}</FieldError>
  ) : null;

  if (question.type === 'date') {
    return (
      <DateField
        label={prompt}
        name={question.id}
        value={typeof value === 'string' ? value : ''}
        onChange={change}
        required={!question.optional}
        testId={`q-${question.id}`}
      />
    );
  }

  if (
    question.type === 'text' ||
    question.type === 'money' ||
    question.type === 'number'
  ) {
    const text = value === undefined ? '' : String(value);
    const badAmount =
      question.type === 'money' &&
      text.trim() !== '' &&
      !MONEY.test(text.trim());
    const shared = {
      id: `q-${question.id}`,
      name: question.id,
      ref: refuse(badAmount ? t('m3AnswerAmount') : missing),
      value: text,
      style: inputStyle,
      ...described,
    };
    const box =
      question.type === 'number' ? (
        <input
          type="number"
          min={0}
          dir="ltr"
          onChange={(e) =>
            change(Math.max(0, Math.floor(Number(e.target.value) || 0)))
          }
          {...shared}
        />
      ) : (
        <input
          type="text"
          inputMode={question.type === 'money' ? 'decimal' : undefined}
          dir={question.type === 'text' ? 'auto' : 'ltr'}
          maxLength={question.type === 'text' ? 200 : 16}
          onChange={(e) => change(e.target.value)}
          {...shared}
        />
      );
    const label = (
      <label
        htmlFor={`q-${question.id}`}
        style={question.partOf ? labelStyle : questionLegendStyle}
      >
        {prompt}
        {question.optional ? (
          <span style={questionHintStyle}>{t('m3Optional')}</span>
        ) : null}
      </label>
    );
    return question.partOf ? (
      <div>
        {label}
        {box}
        {shownError}
      </div>
    ) : (
      <div style={questionBlockStyle} data-question={question.id}>
        {label}
        <div style={answerFieldStyle}>{box}</div>
        {shownError}
      </div>
    );
  }

  const many = question.type === 'choices';
  const chosen = Array.isArray(value) ? value : [];
  const options =
    question.type === 'boolean'
      ? [
          { key: 'yes', label: t('commonYes'), on: value === true, next: true },
          { key: 'no', label: t('commonNo'), on: value === false, next: false },
        ]
      : (question.options ?? []).map((o) => ({
          key: o.value,
          label: language === 'AR' ? o.labelAr : o.label,
          on: many ? chosen.includes(o.value) : value === o.value,
          next: many
            ? chosen.includes(o.value)
              ? chosen.filter((v) => v !== o.value)
              : [...chosen, o.value]
            : o.value,
        }));
  return (
    <fieldset style={questionBlockStyle} data-question={question.id}>
      <legend style={questionLegendStyle}>
        {prompt}
        {many ? (
          <span style={questionHintStyle}>{t('m3ChooseAny')}</span>
        ) : null}
      </legend>
      <div style={optionRowStyle}>
        {options.map((option, i) => {
          const control = {
            ref: i === 0 ? refuse(missing) : undefined,
            name: question.id,
            checked: option.on,
            onChange: () => change(option.next),
            'data-answer': option.key,
            ...described,
          };
          return (
            <label key={option.key} style={optionStyle}>
              {many ? (
                <input type="checkbox" {...control} />
              ) : (
                <input type="radio" {...control} />
              )}
              {option.label}
            </label>
          );
        })}
      </div>
      {shownError}
      {children}
    </fieldset>
  );
}
