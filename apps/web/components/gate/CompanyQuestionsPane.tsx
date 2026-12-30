'use client';

import { useState } from 'react';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyAskInformation,
  type CompanyGateDetail,
  type GateInformationItem,
} from '../../lib/gate/gate-api';
import {
  Button,
  EmptyState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import {
  cgCardStyle,
  cgListStyle,
  cgPairStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  cgStackStyle,
  cgVerbatimStyle,
} from './company-gate.styles';
import { CompanyPapers } from './CompanyPapers';
import { useGateAct } from './use-gate-act';

/** States in which the company may still ask — the api's `CAN_ASK_INFORMATION`, mirrored. */
const CAN_ASK: readonly string[] = [
  'NEW',
  'UNDER_REVIEW',
  'UNDERWRITING',
  'SELECTED',
  'ISSUANCE_PENDING',
];
/** After the customer's choice the request stays where it is while the office answers. */
const STAYS: readonly string[] = ['SELECTED', 'ISSUANCE_PENDING'];

/**
 * 🔴 MODULE 19 ITEM 12 — «Information required names the missing boxes or documents, goes back to
 * the office, and the answer returns to the same request.»
 *
 * So the question is a LIST OF NAMES, never a free paragraph: each line is a box or a document
 * with its name, and the office answers box by box against those names. The optional note rides
 * beside the list and is not a substitute for it — the api refuses an empty list.
 *
 * ⚠️ The form is in a side panel opened from a button whose name says its act (decision 195
 * ruling 2), and the button exists only for a holder of `gate.request.handle` while the request
 * is still in a state the api accepts a question in.
 */
export function CompanyQuestionsPane({
  detail,
  canHandle,
  canOpenPapers,
  canOpenMedical,
  onChanged,
}: {
  detail: CompanyGateDetail;
  canHandle: boolean;
  canOpenPapers: boolean;
  canOpenMedical: boolean;
  onChanged: (next: CompanyGateDetail) => void;
}) {
  const { t, language } = useLanguage();
  const act = useGateAct(onChanged);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<GateInformationItem[]>([]);
  const [kind, setKind] = useState<GateInformationItem['kind']>('BOX');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');

  const questions = detail?.informationRequests ?? [];
  const mayAsk = canHandle && CAN_ASK.includes(detail.state);
  const kindWord = (k: GateInformationItem['kind']): string =>
    t(k === 'BOX' ? 'm19CoAskKindBox' : 'm19CoAskKindDocument');
  const itemLine = (item: GateInformationItem): string =>
    t('m19CoAskItem', { النوع: kindWord(item.kind), الاسم: item.label });

  function start() {
    act.clearError();
    setItems([]);
    setKind('BOX');
    setLabel('');
    setNote('');
    setOpen(true);
  }
  function add() {
    const name = label.trim();
    if (name === '') return;
    setItems((prev) => [...prev, { kind, label: name }]);
    setLabel('');
  }
  async function send() {
    const ok = await act.run('m19CoAskError', () =>
      companyAskInformation(detail.id, {
        items,
        note: note.trim() || undefined,
      }),
    );
    if (ok) setOpen(false);
  }

  return (
    <section style={cgStackStyle} data-testid="company-gate-questions">
      {mayAsk ? (
        <div>
          <Button
            variant="primary"
            onClick={start}
            data-testid="company-gate-ask"
          >
            {t('m19CoAsk')}
          </Button>
        </div>
      ) : null}
      {questions.length === 0 ? (
        <EmptyState title={t('m19CoQNone')} />
      ) : (
        questions.map((question) => {
          const answered = (question?.answeredAt ?? null) !== null;
          const answers = question?.answerBoxes ?? [];
          return (
            <article
              key={question.id}
              style={cgCardStyle}
              data-gate-question={question.id}
              data-gate-question-answered={answered ? 'true' : 'false'}
            >
              <p style={cgQuietStyle}>
                {t('m19CoQAsked', {
                  الاسم: question?.askedByName ?? t('commonEmptyField'),
                  الوقت: formatDateTime(question.askedAt, language),
                })}
              </p>
              <ul style={cgListStyle}>
                {(question?.items ?? []).map((item, index) => (
                  <li key={`${item.label}-${String(index)}`}>
                    <bdi>{itemLine(item)}</bdi>
                  </li>
                ))}
              </ul>
              {(question?.note ?? null) !== null ? (
                <p style={cgVerbatimStyle}>
                  <bdi>
                    {t('m19CoQYourNote', { النص: question.note ?? '' })}
                  </bdi>
                </p>
              ) : null}
              {answered ? (
                <>
                  <p style={cgPlainTextStyle}>
                    <strong>
                      {t('m19CoQAnswered', {
                        الوقت: formatDateTime(
                          question.answeredAt ?? '',
                          language,
                        ),
                      })}
                    </strong>
                  </p>
                  {answers.length > 0 ? (
                    <ul style={cgListStyle} data-gate-answer={question.id}>
                      {answers.map((answer, index) => (
                        <li key={`${answer.label}-${String(index)}`}>
                          <bdi>{answer.label}</bdi>: <bdi>{answer.value}</bdi>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {(question?.answerNote ?? null) !== null ? (
                    <p style={cgVerbatimStyle}>
                      <bdi>
                        {t('m19CoQAnswerNote', {
                          النص: question.answerNote ?? '',
                        })}
                      </bdi>
                    </p>
                  ) : null}
                  <CompanyPapers
                    documents={question?.documents ?? []}
                    canOpen={canOpenPapers}
                    canOpenMedical={canOpenMedical}
                  />
                </>
              ) : (
                <p style={cgQuietStyle}>{t('m19CoQWaiting')}</p>
              )}
            </article>
          );
        })
      )}

      <SidePanel
        open={open}
        heading={t('m19CoAsk')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        testId="company-gate-ask-panel"
      >
        <div style={cgPanelFormStyle}>
          <p style={cgQuietStyle}>
            {t(
              STAYS.includes(detail.state)
                ? 'm19CiAskIntroStays'
                : 'm19CoAskIntro',
            )}
          </p>
          {/*
            TWO FORMS, AND THEY ARE SIBLINGS: «add to the list» has a required name, and nesting
            it inside the form that sends would make the parser drop it — and would make an empty
            name box refuse the send of a list that is already complete.
          */}
          <Form
            labels={{
              itemKind: t('m19CoAskKind'),
              itemLabel: t('m19CoAskLabel'),
            }}
            onValidSubmit={add}
            style={cgPanelFormStyle}
            data-testid="company-gate-ask-add"
          >
            <div style={cgPairStyle}>
              <Field label={t('m19CoAskKind')} name="itemKind">
                {(fp) => (
                  <Select
                    {...fp}
                    name="itemKind"
                    value={kind}
                    onChange={(e) =>
                      setKind(e.target.value as GateInformationItem['kind'])
                    }
                  >
                    <option value="BOX">{t('m19CoAskKindBox')}</option>
                    <option value="DOCUMENT">
                      {t('m19CoAskKindDocument')}
                    </option>
                  </Select>
                )}
              </Field>
              <Field label={t('m19CoAskLabel')} name="itemLabel" required>
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="itemLabel"
                    required
                    maxLength={200}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <div>
              <Button type="submit" variant="secondary">
                {t('m19CoAskAdd')}
              </Button>
            </div>
          </Form>

          <strong>{t('m19CoAskList')}</strong>
          {items.length === 0 ? (
            <p style={cgQuietStyle}>{t('m19CoAskListEmpty')}</p>
          ) : (
            <ul style={cgListStyle} data-testid="company-gate-ask-list">
              {items.map((item, index) => (
                <li key={`${item.label}-${String(index)}`}>
                  <span style={cgRowStyle}>
                    <bdi>{itemLine(item)}</bdi>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('m19CoAskRemove', { الاسم: item.label })}
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      {t('commonDelete')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Form
            labels={{ note: t('m19CoAskNote') }}
            onValidSubmit={() => void send()}
            style={cgPanelFormStyle}
            data-testid="company-gate-ask-form"
          >
            <Field label={t('m19CoAskNote')} name="note">
              {(fp) => (
                <TextArea
                  {...fp}
                  name="note"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
            </Field>
            {act.error ? (
              <Note tone="warning" role="alert">
                {act.error}
              </Note>
            ) : null}
            <div>
              {/*
                🔴 WALK 2 ROW 14 — AND THIS ONE IS THE OTHER KIND OF REASON, NOT A DEFECT.
                `items.length === 0` is not a field being empty: the list is ASSEMBLED by the
                reader from the form above, and no control holds it — so `required` cannot
                express it and `ActForm` has nothing to attach the constraint to. ⟶ The control
                says why instead, which is what `disabledReason` is for, and it renders as
                `aria-disabled` so a keyboard reader can reach the sentence.

                ⛔ AND NO SENTENCE WAS WRITTEN FOR IT. «لم تُضِف شيئاً بعد.» is already on this
                screen, two lines up, as the list's own empty state — the same fact in the same
                words, which is cheaper than a second sentence that could drift from the first.
              */}
              <Button
                type="submit"
                variant="primary"
                disabled={act.busy || items.length === 0}
                disabledReason={
                  items.length === 0 ? t('m19CoAskListEmpty') : undefined
                }
                data-testid="company-gate-ask-send"
              >
                {t('m19CoAskSend')}
              </Button>
            </div>
          </Form>
        </div>
      </SidePanel>
    </section>
  );
}
