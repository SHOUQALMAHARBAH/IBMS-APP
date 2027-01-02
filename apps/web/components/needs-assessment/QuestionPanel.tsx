'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  QUESTION_TYPES,
  type EditableQuestion,
} from '../../lib/needs-assessment/questionnaire-api';
import type { QuestionType } from '../../lib/needs-assessment/needs-assessment-api';
import { Button, Form, SidePanel } from '../ui';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
} from '../employee/staff-form';

export const TYPE_WORD: Record<QuestionType, TranslationKey> = {
  boolean: 'c1QTypeBoolean',
  choice: 'c1QTypeChoice',
  choices: 'c1QTypeChoices',
  text: 'c1QTypeText',
  number: 'c1QTypeNumber',
  date: 'c1QTypeDate',
  money: 'c1QTypeMoney',
};

const PROMPT_MAX = 300;

/** One question: the system's is reworded here, the office's is written here whole. */
export function QuestionPanel({
  question,
  onClose,
  onKeep,
}: {
  question: EditableQuestion | null;
  onClose: () => void;
  onKeep: (question: EditableQuestion) => void;
}) {
  const { t } = useLanguage();
  const ofSystem = question?.source === 'SYSTEM';
  const [promptAr, setPromptAr] = useState(question?.promptAr ?? '');
  const [prompt, setPrompt] = useState(
    question && question.prompt !== question.promptAr ? question.prompt : '',
  );
  const [type, setType] = useState<QuestionType | ''>(question?.type ?? '');
  const [options, setOptions] = useState(
    (question?.options ?? []).map((o) => o.labelAr).join('\n'),
  );
  const [optional, setOptional] = useState(question?.optional ?? false);
  const [error, setError] = useState<string | null>(null);
  const listed = type === 'choice' || type === 'choices';

  function keep() {
    const labels = [
      ...new Set(
        options
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== ''),
      ),
    ];
    if (listed && labels.length < 2) {
      setError(t('c1DrOptions'));
      return;
    }
    const words = {
      promptAr: promptAr.trim(),
      prompt:
        prompt.trim() || (ofSystem ? question.systemPrompt! : promptAr.trim()),
    };
    if (ofSystem) {
      onKeep({ ...question, ...words });
      return;
    }
    onKeep({
      id: question?.id ?? null,
      source: 'OFFICE',
      stopped: false,
      systemPromptAr: null,
      systemPrompt: null,
      ...words,
      type: type as QuestionType,
      optional,
      ...(listed
        ? {
            options: labels.map((labelAr, at) => {
              // An option that is only reworded in its place keeps what it was answered as.
              const before = question?.options ?? [];
              const inPlace =
                before.length === labels.length ? before[at] : undefined;
              const same =
                before.find((o) => o.labelAr === labelAr) ??
                // Not one that only moved: it is in the list still, under its own word.
                (inPlace && !labels.includes(inPlace.labelAr)
                  ? inPlace
                  : undefined);
              return {
                value: same?.value ?? `o${at}_${Date.now().toString(36)}`,
                labelAr,
                label: same?.labelAr === labelAr ? same.label : labelAr,
              };
            }),
          }
        : {}),
    });
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t(question === null ? 'c1QNewHeading' : 'c1QEditHeading')}
      closeLabel={t('commonClose')}
      error={error}
      testId="question-panel"
    >
      <Form
        labels={{
          promptAr: t('c1QPromptAr'),
          prompt: t('c1QPrompt'),
          type: t('c1QType'),
          options: t('c1QOptions'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={keep}
      >
        <NoteField
          label={t('c1QPromptAr')}
          hint={
            ofSystem
              ? t('c1QSystemHint', { السؤال: question.systemPromptAr! })
              : t('c1QHealthHint')
          }
          name="promptAr"
          required
          maxLength={PROMPT_MAX}
          value={promptAr}
          onChange={setPromptAr}
          testId="question-prompt-ar"
        />
        <TextField
          label={t('c1QPrompt')}
          hint={
            ofSystem
              ? t('c1QSystemHint', { السؤال: question.systemPrompt! })
              : t('c1QPromptHint')
          }
          name="prompt"
          dir="ltr"
          maxLength={PROMPT_MAX}
          value={prompt}
          onChange={setPrompt}
          testId="question-prompt-en"
        />
        {ofSystem ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPromptAr(question.systemPromptAr!);
              setPrompt(question.systemPrompt!);
            }}
            data-testid="question-own-words"
          >
            {t('c1QOwnWords')}
          </Button>
        ) : (
          <>
            <ChoiceField
              label={t('c1QType')}
              name="type"
              required
              value={type}
              onChange={(next) => {
                setError(null);
                setType(next);
              }}
              options={QUESTION_TYPES.map((value) => ({
                value,
                label: t(TYPE_WORD[value]),
              }))}
              emptyLabel={t('c1QChooseType')}
              testId="question-type"
            />
            {listed ? (
              <NoteField
                label={t('c1QOptions')}
                hint={t('c1QOptionsHint')}
                name="options"
                required
                value={options}
                onChange={(next) => {
                  setError(null);
                  setOptions(next);
                }}
                testId="question-options"
              />
            ) : null}
            <CheckRow
              checked={optional}
              onChange={setOptional}
              testId="question-optional"
            >
              {t('c1QOptional')}
            </CheckRow>
          </>
        )}
        <PanelSubmit
          label={t(question === null ? 'c1QPut' : 'c1QKeep')}
          busy={false}
          testId="question-keep"
        />
      </Form>
    </SidePanel>
  );
}
