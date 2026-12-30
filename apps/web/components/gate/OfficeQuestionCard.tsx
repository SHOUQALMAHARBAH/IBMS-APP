'use client';

import { useState } from 'react';
import type { GateInformationRequest } from '../../lib/gate/gate-api';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { PaperUpload } from '../paper/PaperUpload';
import {
  m6CheckLabelStyle,
  m6ListStyle,
  m6QuietStyle,
  m6StackStyle,
} from '../module6/module6.styles';
import { Button, Field, Form, TextArea, TextInput } from '../ui';
import { GatePapers } from './GatePapers';

export interface InformationAnswer {
  answers: { label: string; value: string }[];
  papers: { label: string; paperId: string; isMedical: boolean }[];
  note?: string;
}

/**
 * ONE QUESTION FROM THE COMPANY, AND ITS ANSWER (part 1 item 10, part 2 item 9). A box is typed and a paper
 * is uploaded, each under the company's own words for it; the office says itself which paper is medical.
 */
export function OfficeQuestionCard({
  rfqId,
  question,
  canAnswer,
  busy,
  onAnswer,
}: {
  rfqId: string;
  question: GateInformationRequest;
  canAnswer: boolean;
  busy: boolean;
  onAnswer: (answer: InformationAnswer) => void;
}) {
  const { t, language } = useLanguage();
  const [boxes, setBoxes] = useState<Record<string, string>>({});
  const [papers, setPapers] = useState<Record<string, UploadedPaper | null>>(
    {},
  );
  const [medical, setMedical] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');

  const items = question.items ?? [];
  // The company's own words are not a box's name: its place in the question is.
  const nameOf = (label: string) =>
    `gate-answer-${question.id}-${items.findIndex((i) => i.label === label)}`;
  const noteName = `gate-answer-note-${question.id}`;

  function send() {
    onAnswer({
      answers: items
        .filter((item) => item.kind === 'BOX')
        .map(({ label }) => ({ label, value: (boxes[label] ?? '').trim() }))
        .filter((a) => a.value !== ''),
      papers: items.flatMap(({ kind, label }) => {
        const paper = kind === 'BOX' ? null : (papers[label] ?? null);
        return paper === null
          ? []
          : [{ label, paperId: paper.id, isMedical: medical[label] ?? false }];
      }),
      note: note.trim() || undefined,
    });
  }

  return (
    <div style={m6StackStyle} data-testid={`rfq-gate-question-${question.id}`}>
      <p>
        {t('m19OfQuestionAsked', {
          الوقت: formatDateTime(question.askedAt, language),
        })}
      </p>
      <ul style={m6ListStyle}>
        {items.map((item) => (
          <li key={`${item.kind}:${item.label}`}>
            {t(item.kind === 'BOX' ? 'm19OfItemBox' : 'm19OfItemDocument')}
            {': '}
            {item.label}
          </li>
        ))}
      </ul>
      {question.note ? <p>{question.note}</p> : null}
      <GatePapers documents={question.documents ?? []} />
      {question.answeredAt ? (
        <p style={m6QuietStyle}>
          {t('m19OfAnswered', {
            الوقت: formatDateTime(question.answeredAt, language),
            الاسم: question.answeredByName ?? '',
          })}
        </p>
      ) : canAnswer ? (
        <Form
          labels={{
            ...Object.fromEntries(
              items.map((item) => [nameOf(item.label), item.label]),
            ),
            [noteName]: t('m19OfAnswerNote'),
          }}
          onValidSubmit={send}
          data-testid={`rfq-gate-answer-form-${question.id}`}
        >
          <p style={m6QuietStyle}>{t('m19OfAnswerHint')}</p>
          {items.map((item) =>
            item.kind === 'BOX' ? (
              <Field
                key={item.label}
                label={item.label}
                name={nameOf(item.label)}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    name={nameOf(item.label)}
                    value={boxes[item.label] ?? ''}
                    onChange={(e) =>
                      setBoxes((prev) => ({
                        ...prev,
                        [item.label]: e.target.value,
                      }))
                    }
                  />
                )}
              </Field>
            ) : (
              <div key={item.label} style={m6StackStyle}>
                <PaperUpload
                  label={t('m19OiAnswerPaper', { الورقة: item.label })}
                  name={nameOf(item.label)}
                  value={papers[item.label] ?? null}
                  onChange={(paper) =>
                    setPapers((prev) => ({ ...prev, [item.label]: paper }))
                  }
                  formAddress={`/rfqs/${rfqId}`}
                  testId={`gate-answer-paper-${question.id}`}
                />
                <label style={m6CheckLabelStyle}>
                  <input
                    type="checkbox"
                    checked={medical[item.label] ?? false}
                    onChange={(e) =>
                      setMedical((prev) => ({
                        ...prev,
                        [item.label]: e.target.checked,
                      }))
                    }
                  />
                  {t('m19OiAnswerPaperMedical', { الورقة: item.label })}
                </label>
                <p style={m6QuietStyle}>{t('m19OiAnswerPaperHint')}</p>
              </div>
            ),
          )}
          <Field label={t('m19OfAnswerNote')} name={noteName}>
            {(props) => (
              <TextArea
                {...props}
                name={noteName}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" name="send" disabled={busy}>
            {t('m19OfAnswer')}
          </Button>
        </Form>
      ) : null}
    </div>
  );
}
