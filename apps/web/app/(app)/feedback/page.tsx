'use client';

import { useCallback, useEffect, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  FEEDBACK_CONTEXTS,
  createFeedback,
  listFeedback,
  type Feedback,
} from '../../../lib/customer-service/feedback-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  Select,
  TextInput,
  Form,
} from '../../../components/ui';
import { CONTROL } from '../../../components/ui/Field';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

/** Feedback context values are plain lowercase strings, not a Prisma enum. */
const CONTEXT_LABEL_KEY: Record<string, TranslationKey> = {
  post_issuance: 'fbContextPostIssuance',
  post_claim: 'fbContextPostClaim',
  post_renewal: 'fbContextPostRenewal',
};

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WAS ON NO BOARD AT ALL.
 *
 * It opened on a bare `<form>` of four raw `<label>`/`<select>`/`<input>` pairs, inline-styled to
 * a 30rem column, with the feedback it exists to show BELOW it — the exact shape decision 195
 * ruling 2 rules out: the data comes first and the create form opens in a side panel.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes and this was not one of them, so «76 of 76» was true while thirty-five screens — this one
 * among them — wore no board and were not on the list that would have said so. That gate reads the
 * FILESYSTEM now, which is what makes this conversion findable rather than remembered.
 *
 * ⛔ NO STAGE STRIP. A piece of feedback is an event that already happened, not a record moving
 * through a path, so `stages` is empty and the stage/days columns are switched off by their labels
 * being absent — `Pipeline`'s own mechanism, and the call `/vendors` and `/prospects` record.
 */
export default function FeedbackPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canLog = hasPermission(user, 'feedback.log');

  const [rows, setRows] = useState<Feedback[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [context, setContext] = useState<string>(FEEDBACK_CONTEXTS[0]);
  const [score, setScore] = useState('');
  const [comments, setComments] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await listFeedback());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'fbRefusalAct', 'feedback.log')
          : actionErrorText(err, t, 'fbLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      await createFeedback({
        customerId: customerId.trim(),
        context,
        ...(score.trim() ? { score: Number(score) } : {}),
        ...(comments.trim() ? { comments: comments.trim() } : {}),
      });
      setCustomerId('');
      setScore('');
      setComments('');
      setPanelOpen(false);
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'fbSubmitError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('fbHeading')}
        description={t('fbIntro')}
        createAction={
          /*
           * ⛔ `null` WHERE THE READER MAY NOT LOG ONE — the frontend directive's rule that a
           * control a role cannot use does not exist on their screen. The old form was wrapped in
           * the same test and this keeps it.
           */
          canLog ? (
            <Button onClick={() => setPanelOpen(true)} data-new-feedback="">
              {t('fbLogButton')}
            </Button>
          ) : null
        }
        above={
          /*
           * ⚠️ THE ACT'S OWN FAILURE, WHICH IS NOT THE LOAD FAILING. `list.loadError` says «the
           * feedback could not be read»; this says «what you just submitted was refused», and the
           * list below it is still good. The `/leads` and `/incidents` precedent.
           */
          actionError ? <ErrorState title={actionError} /> : null
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('fbColContext'),
            t('fbColScore'),
            t('fbColComments'),
            t('fbColSubmitted'),
          ],
          rows:
            rows?.map((r) => ({
              id: r.id,
              /* RULE 2 — the name, never the id. */
              name: r.customerName,
              cells: [
                CONTEXT_LABEL_KEY[r.context]
                  ? t(CONTEXT_LABEL_KEY[r.context])
                  : r.context,
                r.score ?? '—',
                r.comments ?? '—',
                formatDate(r.submittedAt, language),
              ],
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('fbColCustomer'),
            empty: t('fbNone'),
            stripLabel: t('fbHeading'),
            terminalStripLabel: t('fbHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('fbLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t('fbLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{ comments: t('fbCommentsLabel'), score: t('fbScoreLabel'), context: t('fbContextLabel') }}
                onValidSubmit={submit} style={feedbackFormStyle}>
                <EntitySearch
                  kind="customer"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('fbCustomerIdLabel')}
                  required
                />
                <Field label={t('fbContextLabel')} name="context">
                  {(p) => (
                    <Select
                      {...p}
                      name="context"
                      value={context}
                      onChange={(e) => setContext(e.target.value)}
                    >
                      {FEEDBACK_CONTEXTS.map((c) => (
                        <option key={c} value={c}>
                          {t(ENUM_LABEL.FeedbackContext[c])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('fbScoreLabel')} name="score">
                  {(p) => (
                    <TextInput
                      {...p}
                      name="score"
                      type="number"
                      min={1}
                      max={5}
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t('fbCommentsLabel')} name="comments">
                  {(p) => (
                    <textarea
                      {...p}
                      name="comments"
                      style={CONTROL}
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      rows={3}
                    />
                  )}
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t('fbSavingButton') : t('fbLogButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'feedback',
        }}
      />
    </main>
  );
}

/** The panel's own column. One declaration, where the old screen had four. */
const feedbackFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
