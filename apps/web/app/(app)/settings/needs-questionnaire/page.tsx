'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNewestAnswer } from '../../../../lib/navigation/search-as-typed';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { formatDate, formatNumber } from '../../../../lib/i18n/format';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  mainQuestions,
  movedQuestion,
  publishQuestionnaire,
  readQuestionnaire,
  readQuestionnaireVersion,
  type EditableQuestion,
  type OfficeQuestionnaire,
  type QuestionnaireKind,
  type QuestionnaireVersion,
} from '../../../../lib/needs-assessment/questionnaire-api';
import {
  dropUnsaved,
  keepUnsaved,
  takeUnsaved,
} from '../../../../lib/needs-assessment/unsaved-questionnaire';
import type {
  NeedsAssessmentQuestion,
  QuestionType,
} from '../../../../lib/needs-assessment/needs-assessment-api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  Note,
  SidePanel,
  SkeletonList,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  cfHeadingStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import { m12bNameStyle } from '../../../../components/module12/module12b.styles';
import { useAct } from '../../../../components/employee/staff-form';
import {
  sfTitleRowStyle,
  sfTitleWordsStyle,
} from '../../../../components/employee/staff-file.styles';
import {
  QuestionPanel,
  TYPE_WORD,
} from '../../../../components/needs-assessment/QuestionPanel';

const KINDS: readonly QuestionnaireKind[] = ['INDIVIDUAL', 'CORPORATE'];

/**
 * `/settings/needs-questionnaire` — owner decision 252 item 1: what the office asks a customer before it suggests
 * a cover. The system's questions are reworded and moved and never removed, because the suggested cover is derived
 * from them; the office's own are written, moved and stopped. Every save is a version, and an assessment stays on
 * the one it was asked.
 */
export default function NeedsQuestionnairePage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const allowed = hasPermission(user, 'needs-questionnaire.manage');
  const [kind, setKind] = useState<QuestionnaireKind>('INDIVIDUAL');
  const [read, setRead] = useState<OfficeQuestionnaire | null>(null);
  const [draft, setDraft] = useState<EditableQuestion[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [panel, setPanel] = useState<'NEW' | EditableQuestion | null>(null);
  const [version, setVersion] = useState<QuestionnaireVersion | null>(null);
  const act = useAct('c1QSaveError');
  const ask = useNewestAnswer();
  const userId = user?.id ?? '';

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(
    async (of: QuestionnaireKind) => {
      const mine = ask();
      try {
        const now = await readQuestionnaire(of);
        if (!mine()) return;
        const kept = takeUnsaved(of, { userId, current: now.current.number });
        if (kept.newerVersion) setMessage(t('c1QNewerVersion'));
        setRead(now);
        setDraft(kept.questions);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setRead(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'c1QRefusal', 'needs-questionnaire.manage')
            : actionErrorText(err, t, 'c1QLoadError'),
        );
      }
    },
    [t, ask, userId],
  );

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      await load(kind);
    })();
  }, [allowed, kind, load]);

  useEffect(() => {
    if (draft === null) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [draft]);

  if (isLoading || !user) return null;

  const title = t('navNeedsQuestionnaire');
  if (!allowed) {
    return (
      <main style={pageStackStyle}>
        <SettingsPage
          title={title}
          tabs={[]}
          activeTab=""
          onSelectTab={() => undefined}
          tabStripLabel={title}
        >
          <ErrorState
            title={permissionRefusal(
              t,
              'c1QRefusal',
              'needs-questionnaire.manage',
            )}
            data-testid="questionnaire-refused"
          />
        </SettingsPage>
      </main>
    );
  }

  const questions = draft ?? read?.questions ?? [];
  const words = (q: Pick<NeedsAssessmentQuestion, 'prompt' | 'promptAr'>) =>
    language === 'AR' ? q.promptAr : q.prompt;

  function change(next: EditableQuestion[]) {
    // What is being saved is what was sent: a change made meanwhile would be dropped with it.
    if (act.busy) return;
    setMessage(null);
    keepUnsaved(kind, {
      userId,
      basedOn: read!.current.number,
      questions: next,
    });
    setDraft(next);
  }

  function keep(question: EditableQuestion) {
    change(
      panel === 'NEW'
        ? [
            ...questions.filter((q) => !q.stopped),
            question,
            ...questions.filter((q) => q.stopped),
          ]
        : questions.map((q) => (q === panel ? question : q)),
    );
    setPanel(null);
  }

  function setStopped(question: EditableQuestion, stopped: boolean) {
    const rest = questions.filter((q) => q !== question);
    const moved = { ...question, stopped };
    // A question written and never saved simply goes.
    if (stopped && question.id === null) return change(rest);
    change([
      ...rest.filter((q) => !q.stopped),
      ...(stopped ? [] : [moved]),
      ...rest.filter((q) => q.stopped),
      ...(stopped ? [moved] : []),
    ]);
  }

  function row(question: EditableQuestion, place: number) {
    const up = movedQuestion(questions, question, -1);
    const down = movedQuestion(questions, question, 1);
    const opener = question.showWhen
      ? questions.find((q) => q.id === question.showWhen!.questionId)
      : undefined;
    return (
      <li
        key={question.id ?? question.promptAr}
        style={cfListRowStyle}
        data-question={question.id ?? 'new'}
        data-question-source={question.source}
      >
        <div style={sfTitleRowStyle}>
          <div style={sfTitleWordsStyle}>
            <h3 style={m12bNameStyle}>
              {place > 0 ? `${formatNumber(place, language)}. ` : ''}
              <bdi>{words(question)}</bdi>
            </h3>
            {questions
              .filter((q) => q.partOf && q.partOf === question.id)
              .map((q) => (
                <p key={q.id} style={cfQuietStyle}>
                  <bdi>{words(q)}</bdi>
                </p>
              ))}
            <p style={cfQuietStyle}>
              {t(TYPE_WORD[question.type])}
              {question.options
                ? `: ${question.options
                    .map((o) => (language === 'AR' ? o.labelAr : o.label))
                    .join(language === 'AR' ? '، ' : ', ')}`
                : null}
            </p>
            {opener ? (
              <p style={cfQuietStyle}>
                {t('c1QOpens', { السؤال: words(opener) })}
              </p>
            ) : null}
            <div style={cfRowStyle}>
              <Badge tone={question.source === 'OFFICE' ? 'info' : 'neutral'}>
                {t(
                  question.source === 'OFFICE'
                    ? 'c1QFromOffice'
                    : 'c1QFromSystem',
                )}
              </Badge>
              {question.source === 'SYSTEM' &&
              question.promptAr !== question.systemPromptAr ? (
                <Badge tone="neutral">{t('c1QReworded')}</Badge>
              ) : null}
              {question.optional ? (
                <Badge tone="neutral">{t('c1QOptionalBadge')}</Badge>
              ) : null}
            </div>
          </div>
          <div style={cfRowStyle}>
            {question.stopped ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setStopped(question, false)}
                data-testid="question-return"
              >
                {t('c1QReturn')}
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={up === null}
                  aria-label={t('c1QUp', { السؤال: words(question) })}
                  onClick={() => change(up!)}
                  data-testid="question-up"
                >
                  <Icon name="move-up" size={18} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={down === null}
                  aria-label={t('c1QDown', { السؤال: words(question) })}
                  onClick={() => change(down!)}
                  data-testid="question-down"
                >
                  <Icon name="move-down" size={18} />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPanel(question)}
                  data-testid="question-edit"
                >
                  {t('c1QEdit')}
                </Button>
                {question.source === 'OFFICE' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStopped(question, true)}
                    data-testid="question-stop"
                  >
                    {t('c1QStop')}
                  </Button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </li>
    );
  }

  const main = mainQuestions(questions);
  const stopped = questions.filter((q) => q.stopped);

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={title}
        description={t('c1QIntro')}
        tabs={KINDS.map((k) => ({
          key: k,
          label: t(`c1QKind${k}`),
          count: null,
        }))}
        activeTab={kind}
        onSelectTab={(next) => {
          setRead(null);
          setDraft(null);
          setMessage(null);
          act.setError(null);
          setKind(next as QuestionnaireKind);
        }}
        tabStripLabel={t('c1QKinds')}
        createAction={
          read ? (
            <Button
              variant="primary"
              onClick={() => setPanel('NEW')}
              data-testid="question-new"
            >
              {t('c1QNew')}
            </Button>
          ) : null
        }
      >
        <div style={cfStackStyle}>
          {message ? (
            <Note tone="info" role="status" data-testid="questionnaire-message">
              {message}
            </Note>
          ) : null}
          {loadError ? (
            <ErrorState title={loadError} data-testid="questionnaire-error" />
          ) : read === null ? (
            <SkeletonList rows={6} label={t('commonLoading')} />
          ) : (
            <>
              {draft ? (
                <Note tone="warning" data-testid="questionnaire-unsaved">
                  <div style={cfStackStyle}>
                    <span>{t('c1QUnsaved')}</span>
                    {act.error ? <ErrorState title={act.error} /> : null}
                    <div style={cfRowStyle}>
                      <Button
                        variant="primary"
                        loading={act.busy}
                        onClick={() =>
                          void act.run(async () => {
                            const saved = await publishQuestionnaire(
                              kind,
                              read.current.number,
                              draft,
                            );
                            dropUnsaved(kind);
                            setDraft(null);
                            setRead(saved);
                            setMessage(
                              t('c1QSaved', { الرقم: saved.current.number }),
                            );
                          })
                        }
                        data-testid="questionnaire-save"
                      >
                        {t('c1QSave')}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          dropUnsaved(kind);
                          act.setError(null);
                          setDraft(null);
                        }}
                        data-testid="questionnaire-discard"
                      >
                        {t('c1QDiscard')}
                      </Button>
                    </div>
                  </div>
                </Note>
              ) : null}
              <section style={cfStackStyle} data-testid="questionnaire-asked">
                <h2 style={cfHeadingStyle}>
                  {t('c1QCount', {
                    العدد: formatNumber(main.length, language),
                  })}
                </h2>
                <ul style={cfListStyle}>
                  {main.map((q, at) => row(q, at + 1))}
                </ul>
              </section>
              {questions.some((q) => q.source === 'OFFICE') ? null : (
                <EmptyState
                  title={t('c1QNoneTitle')}
                  description={t('c1QNoneBody')}
                />
              )}
              {stopped.length > 0 ? (
                <section
                  style={cfStackStyle}
                  data-testid="questionnaire-stopped"
                >
                  <h2 style={cfHeadingStyle}>
                    {t('c1QStoppedHeading', {
                      العدد: formatNumber(stopped.length, language),
                    })}
                  </h2>
                  <ul style={cfListStyle}>{stopped.map((q) => row(q, 0))}</ul>
                </section>
              ) : null}
              <section
                style={cfStackStyle}
                data-testid="questionnaire-versions"
              >
                <h2 style={cfHeadingStyle}>{t('c1QVersions')}</h2>
                <ul style={cfListStyle}>
                  {read.versions.map((v, at) => (
                    <li
                      key={v.id}
                      style={cfListRowStyle}
                      data-version={v.number}
                    >
                      <div style={sfTitleRowStyle}>
                        <div style={sfTitleWordsStyle}>
                          <h3 style={m12bNameStyle}>
                            {t('c1QVersion', {
                              الرقم: formatNumber(v.number, language),
                            })}{' '}
                            {at === 0 ? (
                              <Badge tone="success">
                                {t('c1QVersionCurrent')}
                              </Badge>
                            ) : null}
                          </h3>
                          <p style={cfQuietStyle}>
                            {v.bySystem
                              ? t('c1QVersionBySystem', {
                                  التاريخ: formatDate(v.publishedAt, language),
                                })
                              : t('c1QVersionBy', {
                                  الموظف:
                                    v.publishedByName ??
                                    t('commonNameNotResolved'),
                                  التاريخ: formatDate(v.publishedAt, language),
                                })}
                          </p>
                          <p style={cfQuietStyle}>
                            {v.assessments === 0
                              ? t('c1QVersionUnused')
                              : t('c1QVersionUsed', {
                                  العدد: formatNumber(v.assessments, language),
                                })}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setVersion(v)}
                          data-testid="version-open"
                        >
                          {t('c1QVersionOpen')}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>
      </SettingsPage>
      {panel === null ? null : (
        <QuestionPanel
          question={panel === 'NEW' ? null : panel}
          onClose={() => setPanel(null)}
          onKeep={keep}
        />
      )}
      {version ? (
        <VersionPanel version={version} onClose={() => setVersion(null)} />
      ) : null}
    </main>
  );
}

function VersionPanel({
  version,
  onClose,
}: {
  version: QuestionnaireVersion;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const [questions, setQuestions] = useState<NeedsAssessmentQuestion[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let left = false;
    readQuestionnaireVersion(version.id)
      .then((v) => {
        if (!left) setQuestions(v.questions);
      })
      .catch((err: unknown) => {
        if (!left) setError(actionErrorText(err, t, 'c1QLoadError'));
      });
    return () => {
      left = true;
    };
  }, [version.id, t]);
  const typeWord = (type: QuestionType): TranslationKey => TYPE_WORD[type];
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('c1QVersion', {
        الرقم: formatNumber(version.number, language),
      })}
      closeLabel={t('commonClose')}
      error={error}
      testId="version-panel"
    >
      {questions === null ? (
        error ? null : (
          <SkeletonList rows={6} label={t('commonLoading')} />
        )
      ) : (
        <ol style={cfListStyle}>
          {questions.map((q) => (
            <li key={q.id} style={cfListRowStyle}>
              <div style={sfTitleWordsStyle}>
                <span>
                  <bdi>{language === 'AR' ? q.promptAr : q.prompt}</bdi>
                </span>
                <span style={cfQuietStyle}>{t(typeWord(q.type))}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </SidePanel>
  );
}
