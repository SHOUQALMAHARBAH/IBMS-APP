'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  DPIA_STAGES,
  createDpiaAssessment,
  listDpiaAssessments,
  type DpiaAssessmentPage,
  type DpiaStage,
} from '../../../lib/pdpl/dpia-assessment-api';
import { getDpiaScreening } from '../../../lib/pdpl/dpia-screening-api';
import { UnsavedLeaveDialog } from '../../../components/dpia/UnsavedLeaveGuard';
import {
  DPIA_ROW_COUNT,
  DPIA_STAGE_LABEL,
  DPIA_STAGE_TONE,
} from '../../../components/dpia/dpia-stage';
import {
  ActForm,
  Badge,
  Button,
  ErrorState,
  Field,
  Note,
  TextInput,
} from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { CustomerNameSearch } from '../../../components/broker-relations/shared';

/** Any of the three opens it: who writes or signs an assessment has to be able to read it. */
const READ_CODES = [
  'dpia-assessment.read',
  'dpia-assessment.manage',
  'dpia-assessment.sign',
];

/**
 * MODULE 11 item 9 — the full impact assessments of the office. The short screening
 * (`/dpia-screenings`) says whether one is needed; this is where it is written, signed and printed.
 */
export default function DpiaAssessmentsPage() {
  const router = useRouter();
  const screeningId = useSearchParams().get('screening');
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasAnyPermission(user, READ_CODES);
  const canWrite = hasPermission(user, 'dpia-assessment.manage');
  const readsScreenings = hasPermission(user, 'dpia.review');

  const [stage, setStage] = useState<DpiaStage | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [shown, setShown] = useState<DpiaAssessmentPage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [panelOpen, setPanelOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [origin, setOrigin] = useState<'found' | 'gone' | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  /* OWNER DECISION 242/6 — closing the panel over a subject that was typed asks first. `fetched`
     is what the screening put in the box: text nobody typed is not text to lose. */
  const [fetched, setFetched] = useState('');
  const [askingToClose, setAskingToClose] = useState(false);

  // Only the newest question may answer: an earlier one can arrive after it.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!canRead) return;
    const mine = (asked.current += 1);
    setBusy(true);
    try {
      const answer = await listDpiaAssessments({
        stage: stage ?? undefined,
        search: search || undefined,
        page,
      });
      if (mine !== asked.current) return;
      setShown(answer);
      setLoadError(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setShown(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm11dDpiaRefusalAct', 'dpia-assessment.read')
          : actionErrorText(err, t, 'm11dDpiaLoadError'),
      );
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [canRead, stage, search, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // ⛔ The address carries the screening's id and never its text: an address is kept in histories.
  useEffect(() => {
    if (screeningId === null || !canWrite) return;
    void (async () => {
      let found = '';
      try {
        // The screening is its own permission; without it the subject is written by hand.
        if (readsScreenings)
          found = (await getDpiaScreening(screeningId)).subjectDescription;
      } catch {
        // The panel says the subject could not be fetched and leaves the box to be written.
      }
      setSubject(found.slice(0, SUBJECT_MAX));
      setFetched(found.slice(0, SUBJECT_MAX));
      setOrigin(found === '' ? 'gone' : 'found');
      setPanelOpen(true);
    })();
  }, [screeningId, canWrite, readsScreenings]);

  if (!user) return null;
  if (!canRead)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(
            t,
            'm11dDpiaRefusalAct',
            'dpia-assessment.read',
          )}
        />
      </main>
    );

  const start = async () => {
    setStarting(true);
    setPanelError(null);
    try {
      // OWNER DECISION 242/6 — opened from a screening that was found: each then names the other.
      const made = await createDpiaAssessment(
        subject.trim(),
        origin === 'found' && screeningId !== null ? screeningId : undefined,
      );
      router.push(`/dpia-assessments/${made.id}`);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm11dDpiaActError'));
      setStarting(false);
    }
  };

  const filtered = stage !== null || search !== '';

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('navDpiaAssessments')}
        description={t('m11dDpiaIntro')}
        createAction={
          canWrite ? (
            <Button
              variant="primary"
              onClick={() => {
                setOrigin(null);
                setFetched(subject);
                setPanelError(null);
                setPanelOpen(true);
              }}
              data-testid="dpia-new"
            >
              {t('m11dDpiaNew')}
            </Button>
          ) : null
        }
        list={{
          testId: 'dpia-assessments',
          filters: (
            <CustomerNameSearch
              testId="dpia-search"
              labelKey="m11dDpiaSearch"
              onSearch={(term) => {
                setSearch(term);
                setPage(0);
              }}
            />
          ),
          stages: DPIA_STAGES.map((s) => ({
            key: s,
            label: t(DPIA_STAGE_LABEL[s]),
            count: shown?.stageCounts[s],
          })),
          selected: stage ?? PIPELINE_ALL_OPEN,
          onSelectStage: (picked) => {
            const next = DPIA_STAGES.find((s) => s === picked) ?? null;
            setStage(next === stage ? null : next);
            setPage(0);
          },
          columns: [
            t('m11dDpiaColStage'),
            t('m11dDpiaColSigned'),
            t('m11dDpiaColBy'),
            t('m11dDpiaColOn'),
          ],
          rows:
            shown?.items.map((item) => ({
              id: item.id,
              name: item.subject,
              href: `/dpia-assessments/${item.id}`,
              stage: item.stage,
              cells: [
                <Badge key="stage" tone={DPIA_STAGE_TONE[item.stage]}>
                  {t(DPIA_STAGE_LABEL[item.stage])}
                </Badge>,
                t('m11dDpiaSignedOf', {
                  done: formatNumber(item.signedRows, language),
                  all: formatNumber(DPIA_ROW_COUNT, language),
                }),
                item.createdByName ?? t('commonNameNotResolved'),
                formatDate(item.createdAt, language),
              ],
            })) ?? null,
          loadError,
          page,
          pageSize: shown?.pageSize ?? 25,
          total: shown?.total ?? 0,
          onPageChange: setPage,
          busy,
          labels: {
            name: t('m11dDpiaSubject'),
            empty: t(
              filtered
                ? 'm11dDpiaEmptyFilter'
                : canWrite
                  ? 'm11dDpiaEmptyWrite'
                  : 'm11dDpiaEmptyRead',
            ),
            stripLabel: t('m11dDpiaStrip'),
            terminalStripLabel: t('m11dDpiaStrip'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t('m11dDpiaNew'),
            closeLabel: t('commonClose'),
            onClose: () => {
              if (subject.trim() === fetched.trim() || starting)
                setPanelOpen(false);
              else setAskingToClose(true);
            },
            error: panelError,
            children: (
              <ActForm
                labels={{ subject: t('m11dDpiaSubject') }}
                onValidSubmit={start}
                variant="primary"
                submitLabel={t('m11dDpiaStart')}
                busy={starting}
                submitTestId="dpia-start"
              >
                {origin ? (
                  <Note tone={origin === 'found' ? 'info' : 'warning'}>
                    {t(
                      origin === 'found'
                        ? 'm11dDpiaFromScreening'
                        : 'm11dDpiaScreeningGone',
                    )}
                  </Note>
                ) : null}
                <Field
                  label={t('m11dDpiaSubject')}
                  hint={t('m11dDpiaSubjectHint')}
                  name="subject"
                  required
                >
                  {(p) => (
                    <TextInput
                      {...p}
                      name="subject"
                      dir="auto"
                      required
                      maxLength={SUBJECT_MAX}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      data-testid="dpia-new-subject"
                    />
                  )}
                </Field>
              </ActForm>
            ),
          },
        }}
      />
      <UnsavedLeaveDialog
        open={askingToClose}
        onStay={() => setAskingToClose(false)}
        onLeave={() => {
          setAskingToClose(false);
          setSubject(fetched);
          setPanelOpen(false);
        }}
      />
    </main>
  );
}

/** The api's own limit on the subject. */
const SUBJECT_MAX = 300;
