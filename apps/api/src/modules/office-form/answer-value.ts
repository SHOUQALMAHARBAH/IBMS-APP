import type { OfficeFormFieldType } from '@ibms/db';
import {
  refusal,
  type DomainRefusalBody,
} from '../../common/domain-refusal-codes';
import { UnprocessableEntityException } from '@nestjs/common';

export const ANSWER_MAX_LENGTH = 2000;
export const YES = 'نعم';
export const NO = 'لا';

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const WESTERN = (s: string) =>
  s.replace(/[٠-٩]/gu, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const wrong = (body: DomainRefusalBody) =>
  new UnprocessableEntityException(body);

/** Several choices are one stored text, in the order of the paper. */
const SEPARATOR = '\n';

export const choicesOf = (stored: string): string[] =>
  stored === '' ? [] : stored.split(SEPARATOR);

/** What one box holds, as it is stored. Empty means the answer is taken away. */
export function storedAnswer(
  item: {
    label: string;
    dataType: OfficeFormFieldType | null;
    options: readonly string[];
  },
  given: string | readonly string[] | null,
): string {
  if (given === null) return '';
  if (item.dataType === 'CHOICES') {
    const chosen = typeof given === 'string' ? choicesOf(given) : [...given];
    if (chosen.some((c) => !item.options.includes(c)))
      throw wrong(
        refusal(
          'FORM_ANSWER_NOT_A_CHOICE',
          `"${item.label}" is answered with something that is not one of its choices.`,
          { الخانة: item.label },
        ),
      );
    return item.options.filter((o) => chosen.includes(o)).join(SEPARATOR);
  }
  const text = (typeof given === 'string' ? given : given.join('')).trim();
  if (text === '') return '';
  if (text.length > ANSWER_MAX_LENGTH)
    throw wrong(
      refusal('FORM_ANSWER_TOO_LONG', `"${item.label}" is too long.`, {
        الخانة: item.label,
        الأعلى: ANSWER_MAX_LENGTH,
      }),
    );
  switch (item.dataType) {
    case 'DATE': {
      const real =
        DAY.test(text) &&
        !Number.isNaN(Date.parse(text)) &&
        new Date(text).toISOString().startsWith(text);
      if (!real)
        throw wrong(
          refusal('FORM_ANSWER_NOT_A_DAY', `"${item.label}" takes a day.`, {
            الخانة: item.label,
          }),
        );
      return text;
    }
    case 'NUMBER': {
      const number = WESTERN(text)
        .replace(/[,٬\s]/gu, '')
        .replace('٫', '.');
      if (!/^-?\d+(\.\d+)?$/u.test(number))
        throw wrong(
          refusal(
            'FORM_ANSWER_NOT_A_NUMBER',
            `"${item.label}" takes a number.`,
            { الخانة: item.label },
          ),
        );
      return number;
    }
    case 'CHOICE':
    case 'YES_NO':
      if (!item.options.includes(text))
        throw wrong(
          refusal(
            'FORM_ANSWER_NOT_A_CHOICE',
            `"${item.label}" is answered with something that is not one of its choices.`,
            { الخانة: item.label },
          ),
        );
      return text;
    case 'TICK':
      return text === 'true' ? 'true' : '';
    default:
      return text;
  }
}

/** As the paper prints it: a day is written the way Jordan writes one. */
export function printedAnswer(
  dataType: OfficeFormFieldType | null,
  stored: string,
): string | string[] {
  if (dataType === 'CHOICES') return choicesOf(stored);
  if (dataType === 'DATE' && DAY.test(stored))
    return stored.split('-').reverse().join('/');
  return stored;
}
