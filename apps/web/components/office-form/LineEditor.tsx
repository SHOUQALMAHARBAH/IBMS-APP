'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  ANSWER_WORD,
  GRADE_WORD,
  ITEM_KIND_WORD,
  meaningGroup,
  meaningName,
  PROBLEM_WORD,
} from '../../lib/office-form/form-words';
import type {
  AnswerType,
  FormGrade,
  FormItem,
  ItemKind,
  OfferedMeaning,
} from '../../lib/office-form/office-form-api';
import {
  canMove,
  gradesAllowed,
  hasChoices,
  isAdded,
  isGraded,
  withKind,
  type Problem,
} from '../../lib/office-form/review-model';
import { cfQuietStyle, cfRowStyle } from '../claim/claim-follow.styles';
import { ChoiceField, CheckRow } from '../employee/staff-form';
import { Button, Field, PickList, Select, TextArea, TextInput } from '../ui';
import { DoubtBox } from './DoubtBox';
import { ofEditorStyle, ofPairStyle } from './office-form.styles';

const KINDS: readonly ItemKind[] = [
  'FIELD',
  'GROUP',
  'ATTACHMENT',
  'SIGNATURE',
  'TEXT',
  'DECLARATION',
  'SECTION',
];
const TYPES: readonly AnswerType[] = [
  'TEXT',
  'LONG_TEXT',
  'NUMBER',
  'DATE',
  'YES_NO',
  'CHOICE',
  'CHOICES',
  'TICK',
];

export interface EditorActs {
  /** Any change of the whole list. */
  change: (next: (items: FormItem[]) => FormItem[]) => void;
  /** The words or the kind changed: the system says what grade they carry. */
  propose: (key: string) => void;
  move: (key: string, step: -1 | 1) => void;
  remove: (key: string) => void;
  addColumn: (tableKey: string) => void;
  next: () => void;
  showPlace: () => void;
}

/** Everything the office may change of one line. One of these is open at a time. */
export function LineEditor({
  item,
  items,
  meanings,
  problem,
  marksLeft,
  hasPaper,
  acts,
}: {
  item: FormItem;
  items: readonly FormItem[];
  meanings: readonly OfferedMeaning[];
  problem: Problem | undefined;
  marksLeft: number;
  hasPaper: boolean;
  acts: EditorActs;
}) {
  const { t, language } = useLanguage();
  const set = (over: Partial<FormItem>) =>
    acts.change((all) =>
      all.map((i) => (i.key === item.key ? { ...i, ...over } : i)),
    );
  const isField = item.kind === 'FIELD';
  const isColumn = item.groupKey !== null;
  const notRead = item.kind === 'NOT_READ';
  const added = isAdded(item);
  const error = (...of: Problem[]) =>
    problem && of.includes(problem) ? t(PROBLEM_WORD[problem]) : undefined;
  const takenBy = new Map(
    items.flatMap((i) =>
      i.meaning === null || i.hidden || i.key === item.key
        ? []
        : [[i.meaning, i.label] as const],
    ),
  );

  return (
    <div style={ofEditorStyle} data-line-editor={item.key}>
      <DoubtBox
        item={item}
        marksLeft={marksLeft}
        onAnswer={(over, kind) => {
          acts.change((all) =>
            (kind ? withKind(all, item.key, kind) : all).map((i) =>
              i.key === item.key ? { ...i, ...over } : i,
            ),
          );
          if (kind) acts.propose(item.key);
        }}
        onNext={acts.next}
      />
      {notRead ? null : (
        <>
          <Field
            label={t('c1fLineLabel')}
            error={error('NO_NAME', 'TABLE_WITHOUT_COLUMNS')}
            required
          >
            {(props) => (
              <TextArea
                {...props}
                dir="auto"
                rows={item.label.length > 90 ? 4 : 2}
                maxLength={8000}
                value={item.label}
                onChange={(e) => set({ label: e.target.value })}
                onBlur={() => acts.propose(item.key)}
                data-testid="line-label"
              />
            )}
          </Field>
          <div style={ofPairStyle}>
            {isColumn ? null : (
              <ChoiceField
                label={t('c1fLineKind')}
                name="line-kind"
                value={item.kind}
                onChange={(kind) => {
                  if (kind === '') return;
                  acts.change((all) => withKind(all, item.key, kind));
                  acts.propose(item.key);
                }}
                options={KINDS.map((kind) => ({
                  value: kind,
                  label: t(ITEM_KIND_WORD[kind]),
                }))}
                emptyLabel={t('m3Choose')}
                testId="line-kind"
              />
            )}
            {isField ? (
              <ChoiceField
                label={t('c1fType')}
                name="line-type"
                value={item.dataType ?? 'TEXT'}
                onChange={(dataType) => {
                  if (dataType === '') return;
                  set({ dataType });
                  acts.propose(item.key);
                }}
                options={TYPES.map((type) => ({
                  value: type,
                  label: t(ANSWER_WORD[type]),
                }))}
                emptyLabel={t('m3Choose')}
                testId="line-type"
              />
            ) : null}
          </div>
          {item.optionsOnPaper ? (
            <p style={cfQuietStyle}>
              {t('c1fOptionsOnPaper', {
                الاختيارات: item.options.join('، '),
              })}
            </p>
          ) : isField && hasChoices(item.dataType) ? (
            <Field
              label={t('c1fOptions')}
              hint={t('c1fOptionsHint')}
              error={error('TOO_FEW_CHOICES')}
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  dir="auto"
                  rows={4}
                  value={item.options.join('\n')}
                  onChange={(e) => set({ options: e.target.value.split('\n') })}
                  data-testid="line-options"
                />
              )}
            </Field>
          ) : null}
          {isGraded(item.kind) ? (
            <GradeBox
              item={item}
              error={error('NO_GRADE')}
              onChange={(grade) => set({ grade })}
            />
          ) : null}
          {isField ? (
            <Field
              label={t('c1fMeaning')}
              hint={t('c1fMeaningHint')}
              error={error('SAME_MEANING')}
            >
              {(props) => (
                <PickList
                  label={t('c1fMeaning')}
                  describedBy={props['aria-describedby']}
                  invalid={problem === 'SAME_MEANING'}
                  options={[
                    { value: '', label: t('c1fMeaningNone') },
                    ...meanings
                      .filter((m) => m.inTable === isColumn)
                      .map((m) => {
                        const group = meaningGroup(m.meaning);
                        const taken = takenBy.get(m.meaning);
                        return {
                          value: m.meaning,
                          label: meaningName(language, m),
                          detail: taken
                            ? t('c1fMeaningTaken', { الخانة: taken })
                            : group && t(group),
                        };
                      }),
                  ]}
                  selected={[item.meaning ?? '']}
                  onChange={([meaning]) => set({ meaning: meaning || null })}
                  testId="line-meaning"
                />
              )}
            </Field>
          ) : null}
          {isGraded(item.kind) ? (
            <Field label={t('c1fLineHint')}>
              {(props) => (
                <TextInput
                  {...props}
                  dir="auto"
                  maxLength={1000}
                  value={item.hint ?? ''}
                  onChange={(e) => set({ hint: e.target.value || null })}
                  data-testid="line-hint"
                />
              )}
            </Field>
          ) : null}
          {isField || item.kind === 'ATTACHMENT' ? (
            <CheckRow
              checked={item.required}
              onChange={(required) => set({ required })}
              testId="line-required"
            >
              {t('c1fRequiredTick')}
            </CheckRow>
          ) : null}
          {hasPaper && isField && !item.hasPlace && !isColumn ? (
            <p style={cfQuietStyle}>{t('c1fNoPlace')}</p>
          ) : null}
        </>
      )}
      {item.hidden ? <p style={cfQuietStyle}>{t('c1fHiddenNote')}</p> : null}
      <div style={cfRowStyle}>
        {item.kind === 'GROUP' && added ? (
          <Button
            size="sm"
            onClick={() => acts.addColumn(item.key)}
            data-testid="line-add-column"
          >
            {t('c1fAddColumn')}
          </Button>
        ) : null}
        {hasPaper && item.places.length > 0 ? (
          <span data-review-narrow="">
            <Button size="sm" onClick={acts.showPlace}>
              {t('c1fShowPlace')}
            </Button>
          </span>
        ) : null}
        {added ? (
          <>
            {canMove(items, item.key, -1) ? (
              <Button size="sm" onClick={() => acts.move(item.key, -1)}>
                {t('c1fMoveLineUp')}
              </Button>
            ) : null}
            {canMove(items, item.key, 1) ? (
              <Button size="sm" onClick={() => acts.move(item.key, 1)}>
                {t('c1fMoveLineDown')}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="danger"
              onClick={() => acts.remove(item.key)}
              data-testid="line-remove"
            >
              {t('c1fRemove')}
            </Button>
          </>
        ) : null}
        <Button
          size="sm"
          onClick={() => set({ hidden: !item.hidden })}
          data-testid="line-hide"
        >
          {t(item.hidden ? 'c1fUnhide' : 'c1fHide')}
        </Button>
      </div>
    </div>
  );
}

function GradeBox({
  item,
  error,
  onChange,
}: {
  item: FormItem;
  error: string | undefined;
  onChange: (grade: FormGrade) => void;
}) {
  const { t } = useLanguage();
  const said = [
    item.gradeFloor === null
      ? t('c1fGradeProposed')
      : t('c1fGradeFloor', { الدرجة: t(GRADE_WORD[item.gradeFloor]) }),
    ...(item.grade === 'HIGHLY_CONFIDENTIAL' ? [t('c1fGradeTopHint')] : []),
  ];
  return (
    <Field label={t('c1fGrade')} hint={said.join(' ')} error={error} required>
      {(props) => (
        <Select
          {...props}
          value={item.grade ?? ''}
          onChange={(e) => onChange(e.target.value as FormGrade)}
          data-testid="line-grade"
        >
          <option value="" disabled>
            {t('c1fGradeChoose')}
          </option>
          {gradesAllowed(item.gradeFloor).map((grade) => (
            <option key={grade} value={grade}>
              {t(GRADE_WORD[grade])}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
