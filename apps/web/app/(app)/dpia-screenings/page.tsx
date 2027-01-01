'use client';

import { OperationPaperButton } from '../../../components/operation-form/OperationPaperPanel';
import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createDpiaScreening,
  escalateDpiaToFullDpia,
  listDpiaScreenings,
  recordDpiaReview,
  recordDpiaSpotCheck,
  type DpiaScreening,
} from '../../../lib/pdpl/dpia-screening-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  TextInput,
  Form,
} from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const ROLES = [
  'dpia.review',
];


const INITIAL_ANSWERS = {
  qSensitiveData: false,
  qLargeScaleProcessing: false,
  qCrossBorderTransfer: false,
  qNewTechnologyMonitoring: false,
  qNewDigitalChannel: false,
};

// The five screening questions. Module scope has no translator, so each
// carries its label KEY and the component resolves it — the alternative,
// building the list inside the component, would rebuild it every render.
const QUESTIONS: {
  key: keyof typeof INITIAL_ANSWERS;
  labelKey: TranslationKey;
}[] = [
  { key: 'qSensitiveData', labelKey: 'dpiaQSensitive' },
  { key: 'qLargeScaleProcessing', labelKey: 'dpiaQLargeScale' },
  { key: 'qCrossBorderTransfer', labelKey: 'dpiaQCrossBorder' },
  { key: 'qNewTechnologyMonitoring', labelKey: 'dpiaQNewTech' },
  { key: 'qNewDigitalChannel', labelKey: 'dpiaQNewChannel' },
];

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * It opened on a wrapping `<form>` of raw `<label>`/`<input>` pairs with the register it exists to
 * show BELOW it — the shape decision 195 ruling 2 rules out: the data comes first and the create
 * form opens in a side panel.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 *
 * ⛔ NO STAGE STRIP. A register entry is a record of something decided, not a record moving through
 * a path, so `stages` is empty and the stage/days columns switch off by their labels being absent —
 * `Pipeline`'s own mechanism, and the call `/vendors` and `/prospects` already record.
 */
export default function DpiaScreeningsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasAnyPermission(user, ROLES);
  // MODULE 11 item 9 — the full form is written on its own screen, under its own code.
  const canStartFull = hasAnyPermission(user, ['dpia-assessment.manage']);
  // OWNER DECISION 242/6 — a screening names the full assessment opened from it, to whoever may
  // open that assessment.
  const opensFull = hasAnyPermission(user, [
    'dpia-assessment.read',
    'dpia-assessment.manage',
    'dpia-assessment.sign',
  ]);

  const [rows, setRows] = useState<DpiaScreening[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const [subjectDescription, setSubjectDescription] = useState('');
  const [answers, setAnswers] = useState(INITIAL_ANSWERS);

  const load = useCallback(async () => {
    try {
      setRows(await listDpiaScreenings());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dpiaRefusalAct', 'dpia.review')
          : actionErrorText(err, t, 'dpiaLoadError'),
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

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'dpiaActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await createDpiaScreening({ subjectDescription: subjectDescription.trim(), ...answers });
      setSubjectDescription('');
      setAnswers(INITIAL_ANSWERS);
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('dpiaHeading')}
        description={t('dpiaIntro')}
        createAction={
          canManage ? (
            <Button onClick={() => setPanelOpen(true)} data-new-screening="">
              {t('dpiaSubmitButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [t('dpiaColOutcome'), t('dpiaColReviewDue')],
          rows:
            rows?.map((r) => ({
              id: r.id,
              name: r.subjectDescription,
              cells: [
                opensFull && r.assessments.length > 0 ? (
                  <span key="outcome" data-screening-assessments={r.id}>
                    {t(ENUM_LABEL.DpiaOutcome[r.outcome])}
                    {r.assessments.map((a) => (
                      <span key={a.id}>
                        {' · '}
                        <Link href={`/dpia-assessments/${a.id}`}>
                          {t('m18bScreeningAssessment', {
                            التاريخ: formatDate(a.createdAt, language),
                          })}
                        </Link>
                      </span>
                    ))}
                  </span>
                ) : (
                  t(ENUM_LABEL.DpiaOutcome[r.outcome])
                ),
                r.dpoReviewDueAt ? formatDate(r.dpoReviewDueAt, language) : '—',
              ],
              /*
               * ⚠️ THE ROW'S OWN STEP GOES IN `action`, NOT IN A CELL. `Pipeline` heads that
               * column with `labels.action` and heads the cells with `columns` — so leaving it
               * among the cells would have given this register two columns under one heading,
               * which is the fourth eye-gate's own subject.
               */
              action: !canManage ? undefined : (
                <>
                  {r.outcome === 'AUTO_APPROVED' &&
                !r.dpoSpotCheckedAt ? (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(() => recordDpiaSpotCheck(r.id))}
                >
                  {t('dpiaSpotCheckButton')}
                </Button>
              ) : r.outcome === 'DPO_REVIEW_REQUIRED' && !r.dpoReviewedAt ? (
                <>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void run(() => recordDpiaReview(r.id))}
                  >
                    {t('dpiaRecordReviewButton')}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void run(() => escalateDpiaToFullDpia(r.id))}
                  >
                    {t('dpiaEscalateButton')}
                  </Button>
                </>
              ) : r.outcome === 'ESCALATED_FULL_DPIA' && canStartFull ? (
                <Button
                  variant="ghost"
                  onClick={() =>
                    router.push(`/dpia-assessments?screening=${r.id}`)
                  }
                  data-full-assessment={r.id}
                >
                  {t('m11dDpiaFullNeeded')}
                </Button>
              ) : null}
                  <OperationPaperButton
                    operation="IMPACT_ASSESSMENT"
                    recordId={r.id}
                    address="/dpia-screenings"
                    size="sm"
                  />
                </>
              ),
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('dpiaColSubject'),
            /*
             * 🔴 WITHOUT THIS THE ROW'S BUTTONS NEVER RENDER, AND THE a11y SPEC IS WHAT CAUGHT
             * IT. `Pipeline` switches its action COLUMN off when `labels.action` is absent — that
             * is the documented mechanism, and it is what a stage-less register wants for the
             * stage and days columns — so a row carrying an `action` with no label is a control
             * the product builds and never draws. ⚠️ Every assertion about the list still passed:
             * the rows were there, the subjects were there, and the two acts a DPO opens this
             * screen to perform were simply not on it.
             */
            action: t('dpiaColAction'),
            empty: t('dpiaNone'),
            stripLabel: t('dpiaHeading'),
            terminalStripLabel: t('dpiaHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('dpiaLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t('dpiaSubmitButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{ subjectDescription: t('dpiaSubjectLabel') }}
                onValidSubmit={(ev) => void submit(ev)} style={panelFormStyle}>
                <Field label={t('dpiaSubjectLabel')} name="subjectDescription" required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="subjectDescription"
                      dir="auto"
                      value={subjectDescription}
                      onChange={(e) => setSubjectDescription(e.target.value)}
                      required
                    />
                  )}
                </Field>
                {QUESTIONS.map((q) => (
                  <label key={q.key} style={dpiaQuestionStyle}>
                    <input
                      type="checkbox"
                      checked={answers[q.key]}
                      onChange={(e) =>
                        setAnswers((a) => ({ ...a, [q.key]: e.target.checked }))
                      }
                    />
                    {t(q.labelKey)}
                  </label>
                ))}
                <Button type="submit" disabled={busy}>
                  {busy ? t('dpiaSavingButton') : t('dpiaSubmitButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'dpia-screenings',
        }}
      />
    </main>
  );
}

/** A checkbox and its words on one line — the one shape a `Field` column cannot express. */
const dpiaQuestionStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
} as const;

/** The panel's own column. One declaration, where the old screen had one per field. */
const panelFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
