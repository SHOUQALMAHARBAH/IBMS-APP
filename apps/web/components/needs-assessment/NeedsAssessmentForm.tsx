'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  createNeedsAssessment,
  getQuestionnaire,
  updateNeedsAssessment,
  type NeedsAssessment,
  type NeedsAssessmentQuestion,
  type QuestionnaireAnswer,
  type QuestionnaireAnswers,
} from '../../lib/needs-assessment/needs-assessment-api';
import { answersToSend, isAsked } from '../../lib/needs-assessment/answers';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { sectionStyle } from '../lead/lead.styles';
import { Form } from '../ui/Form';
import { Note } from '../ui';
import { QuestionField } from './QuestionField';
import { followUpGridStyle } from './needs-assessment.styles';
import { actionErrorText } from '../../lib/i18n/action-error';

interface NeedsAssessmentFormProps {
  /** 'create' needs a riskProfileId; 'edit' needs assessmentId + initialAnswers. */
  mode: 'create' | 'edit';
  riskProfileId?: string;
  assessmentId?: string;
  initialAnswers?: QuestionnaireAnswers;
  onSaved: (assessment: NeedsAssessment) => void;
}

/**
 * What the form starts with. The business survey starts with every answer «No» and every number 0,
 * and the officer flips what applies, as it always has. An individual's eight start UNANSWERED:
 * «هل قدّمت مطالبة…؟» already ticked «No» is an answer nobody gave. So does a question the office wrote.
 *
 * A stored draft keeps only the answers this set asks for — one captured before the individual's
 * questions existed holds the business survey, and sending it back would be refused.
 */
function startingAnswers(
  questions: readonly NeedsAssessmentQuestion[],
  stored: QuestionnaireAnswers,
): QuestionnaireAnswers {
  const answers: QuestionnaireAnswers = {};
  for (const q of questions) {
    if (q.id in stored) answers[q.id] = stored[q.id];
    else if (!q.appliesTo?.includes('INDIVIDUAL') && q.source !== 'OFFICE') {
      if (q.type === 'number') answers[q.id] = 0;
      if (q.type === 'boolean') answers[q.id] = false;
    }
  }
  return answers;
}

export function NeedsAssessmentForm({
  mode,
  riskProfileId,
  assessmentId,
  initialAnswers,
  onSaved,
}: NeedsAssessmentFormProps) {
  const { t } = useLanguage();
  const [questions, setQuestions] = useState<NeedsAssessmentQuestion[] | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<QuestionnaireAnswers>({});
  const [applicationNumber, setApplicationNumber] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        // The record travels and the api decides which questions its customer is asked.
        const {
          questions: qs,
          versionId: asked,
          fromApplication,
        } = await getQuestionnaire(
          mode === 'edit'
            ? { needsAssessmentId: assessmentId }
            : { riskProfileId },
        );
        if (cancelled) return;
        setQuestions(qs);
        setApplicationNumber(fromApplication?.number ?? null);
        setVersionId(asked);
        setAnswers((current) =>
          startingAnswers(
            qs,
            Object.keys(current).length > 0
              ? current
              : (initialAnswers ?? fromApplication?.answers ?? {}),
          ),
        );
      } catch (err) {
        if (!cancelled)
          setError(actionErrorText(err, t, 'nadQuestionnaireLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
    // `initialAnswers` is what the draft held when the form opened; a later save must not reset it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, mode, riskProfileId, assessmentId]);

  function setAnswer(id: string, value: QuestionnaireAnswer) {
    setAnswers((current) => ({ ...current, [id]: value }));
  }

  async function handleSubmit() {
    setError(null);
    setIsSubmitting(true);
    try {
      const sent = answersToSend(questions ?? [], answers);
      const saved =
        mode === 'create'
          ? await createNeedsAssessment({
              riskProfileId: riskProfileId as string,
              questionnaireVersionId: versionId ?? undefined,
              questionnaireAnswers: sent,
            })
          : await updateNeedsAssessment(assessmentId as string, sent);
      onSaved(saved);
    } catch (err) {
      setError(actionErrorText(err, t, 'nadSaveError'));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!questions && !error) return <p>{t('nadLoadingQuestionnaire')}</p>;

  const asked = (questions ?? []).filter((q) => isAsked(q, answers));
  const field = (q: NeedsAssessmentQuestion) => (
    <QuestionField
      key={q.id}
      question={q}
      value={answers[q.id]}
      onChange={(next) => setAnswer(q.id, next)}
    >
      {asked.some((f) => f.partOf === q.id) ? (
        <div style={followUpGridStyle}>
          {asked.filter((f) => f.partOf === q.id).map(field)}
        </div>
      ) : null}
    </QuestionField>
  );

  return (
    <section style={sectionStyle}>
      <h2 style={{ marginTop: 0 }}>{t('nadRiskQuestionnaire')}</h2>
      {applicationNumber ? (
        <Note tone="neutral" data-testid="needs-from-application">
          {t('naFromApplication', { الرقم: applicationNumber })}
        </Note>
      ) : null}
      <Form
        labels={{}}
        onValidSubmit={() => void handleSubmit()}
        data-testid="needs-questionnaire"
      >
        {asked.filter((q) => !q.partOf).map(field)}

        <button type="submit" disabled={isSubmitting || !questions} style={buttonStyle}>
          {isSubmitting
            ? t('usrSaving')
            : mode === 'create'
              ? /* DECISION 157 table ج row ٩-ب. */ t('naFormSaveDraftButton')
              : /* row ٩-ج. */ t('naFormSaveQuestionnaireButton')}
        </button>
        {error ? (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        ) : null}
      </Form>
    </section>
  );
}
