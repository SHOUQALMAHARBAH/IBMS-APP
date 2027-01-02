'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  boxName,
  type FormAnswer,
  type FormBox,
  type FormTemplate,
  type FormValues,
} from '../../lib/operation-form/operation-form';
import {
  cfHeadingStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  TextField,
} from '../employee/staff-form';
import { MoneyFacts } from '../finance/money-list';
import { DateField } from '../ui/DateField';
import { numberIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ANSWER_MAX_LENGTH = 2000;

/** The boxes of the office's own form, in its own words and order. */
export function OperationFormFields({
  template,
  values,
  onChange,
}: {
  template: FormTemplate;
  values: FormValues;
  onChange: (key: string, value: string) => void;
}) {
  const { t } = useLanguage();
  const sections = [...new Set(template.boxes.map((b) => b.section))];
  return (
    <>
      {sections.map((section) => (
        <section key={section ?? ''} style={cfTightStackStyle}>
          {section === null ? null : <h3 style={cfHeadingStyle}>{section}</h3>}
          {template.boxes
            .filter((box) => box.section === section)
            .map((box) => (
              <Box
                key={box.key}
                box={box}
                value={values[box.key] ?? ''}
                onChange={(value) => onChange(box.key, value)}
              />
            ))}
        </section>
      ))}
      {template.byHand.length > 0 ? (
        <p style={cfQuietStyle}>
          {t('c1vFormByHand', { الخانات: template.byHand.join('، ') })}
        </p>
      ) : null}
    </>
  );
}

function Box({
  box,
  value,
  onChange,
}: {
  box: FormBox;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useLanguage();
  const name = boxName(box.key);
  const shared = {
    label: box.label,
    hint: box.hint ?? undefined,
    name,
    required: box.required,
    value,
    onChange,
    testId: name,
  };
  switch (box.dataType) {
    case 'CHOICE':
    case 'YES_NO':
      return (
        <ChoiceField
          {...shared}
          options={box.options.map((o) => ({ value: o, label: o }))}
          emptyLabel={t('m10ChooseOne')}
        />
      );
    case 'CHOICES': {
      const chosen = value === '' ? [] : value.split('\n');
      return (
        <fieldset data-testid={name}>
          <legend>{box.label}</legend>
          {box.options.map((option) => (
            <CheckRow
              key={option}
              checked={chosen.includes(option)}
              onChange={(on) =>
                onChange(
                  box.options
                    .filter((o) => (o === option ? on : chosen.includes(o)))
                    .join('\n'),
                )
              }
              testId={`${name}-${box.options.indexOf(option)}`}
            >
              {option}
            </CheckRow>
          ))}
        </fieldset>
      );
    }
    case 'TICK':
      return (
        <CheckRow
          name={name}
          required={box.required}
          checked={value === 'true'}
          onChange={(on) => onChange(on ? 'true' : '')}
          testId={name}
        >
          {box.label}
        </CheckRow>
      );
    case 'DATE':
      return (
        <DateField
          label={box.label}
          name={name}
          required={box.required}
          value={value}
          onChange={onChange}
          testId={name}
        />
      );
    case 'LONG_TEXT':
      return <NoteField {...shared} />;
    default:
      return <TextField {...shared} maxLength={ANSWER_MAX_LENGTH} />;
  }
}

/** A filled form as it reads: the label the office wrote, and the answer beside it. */
export function OperationFormAnswers({
  answers,
  leaveOut = [],
}: {
  answers: readonly FormAnswer[];
  /** What the screen already says elsewhere, by its meaning. */
  leaveOut?: readonly string[];
}) {
  const { t, language } = useLanguage();
  return (
    <MoneyFacts
      facts={answers
        .filter((a) => a.meaning === null || !leaveOut.includes(a.meaning))
        .map((a) => ({
          term: a.label,
          key: a.key,
          value: a.covered
            ? t('c1vFormCovered')
            : a.value === null || a.value === ''
              ? t('c1vFormEmpty')
              : DAY.test(a.value)
                ? formatDate(a.value, language)
                : a.value.split('\n').map(numberIsolate).join('، '),
        }))}
    />
  );
}
